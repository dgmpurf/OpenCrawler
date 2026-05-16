import { createRecordId } from './hash.mjs';

function toText(value) {
  if (value === null || value === undefined) {
    return '';
  }
  return typeof value === 'string' ? value.trim() : String(value).trim();
}

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function toBoolean(value, fallback = false) {
  return typeof value === 'boolean' ? value : fallback;
}

function toArray(value) {
  return Array.isArray(value)
    ? value.filter((entry) => typeof entry === 'string' && entry.trim()).map((entry) => entry.trim())
    : [];
}

function toMetadata(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  return value;
}

function parseRunId(raw) {
  return toText(raw) || 'local-run';
}

function hasUsefulMetadataForSentigraph(record = {}) {
  if (record.error) {
    return true;
  }

  const metadata = toMetadata(record?.metadata);
  return Object.keys(metadata).length > 0;
}

function pickSource(context = {}, item = {}) {
  return toText(context.source || item.source || context.platform || context.kind || '');
}

function pickPlatform(context = {}, item = {}) {
  return toText(context.platform || item.platform || context.source || item.source || '');
}

function normalizeCommentLike(comment = {}) {
  return {
    user: toText(comment.user),
    uid: toText(comment.uid),
    text: toText(comment.text),
    likes: toNumber(comment.likes, 0),
    repliesCount: toNumber(comment.repliesCount, 0),
    createdAt: toText(comment.createdAt),
    rpid: toText(comment.rpid),
    level: Number.isFinite(Number(comment.level)) ? Math.max(0, Math.floor(Number(comment.level))) : 0,
    replies: Array.isArray(comment.replies) ? comment.replies : [],
    metadata: toMetadata(comment.metadata),
  };
}

export function normalizeRawItemForExport(item = {}, context = {}) {
  const runId = parseRunId(context.runId);
  const itemIndex = Number.isFinite(Number(context.itemIndex)) ? Math.max(0, Math.floor(Number(context.itemIndex))) : 0;
  const rawUrl = toText(item.url);
  const finalUrl = toText(item.finalUrl || rawUrl);
  const source = pickSource(context, item);
  const adapterId = toText(context.adapterId || source || item.source || '');
  const itemSeed = `${runId}|${itemIndex}|${rawUrl}|${finalUrl}`;
  const itemId = toText(context.itemId) || createRecordId('item', itemSeed);

  return {
    runId,
    itemId,
    url: rawUrl,
    finalUrl: finalUrl || rawUrl,
    adapterId,
    source,
    depth: toNumber(item.depth, 0),
    from: toText(item.from),
    fetchedAt: toText(item.fetchedAt) || new Date().toISOString(),
    status: item.status,
    success: toBoolean(item.success, !Boolean(item.error)),
    error: item.error || null,
    title: toText(item.title),
    text: toText(item.text),
    author: toText(item.author),
    publishedAt: toText(item.publishedAt),
    metadata: {
      ...toMetadata(item.metadata),
      rawSource: source,
      itemStatusText: toText(item.statusText),
    },
  };
}

export function normalizeArticleForExport(item = {}, context = {}) {
  const raw = normalizeRawItemForExport(item, context);
  const language = toText(context.language || item.language || item.metadata?.language);
  const extractionQuality = toNumber(context.extractionQuality, toNumber(item.quality, toNumber(item.metadata?.extractionQuality, 0)));
  const templateChanged = context.templateChanged || item.metadata?.templateChanged;
  const templateSeverity = toText(
    context.templateSeverity || item.metadata?.templateSeverity || (templateChanged ? 'medium' : 'low'),
  );

  return {
    ...raw,
    description: toText(item.description || item.metadata?.description),
    images: toArray(item.images || item.metadata?.images),
    links: toArray(item.links || item.metadata?.links),
    contentChars: raw.text.length,
    language,
    extractionQuality,
    templateChanged: Boolean(templateChanged),
    templateSeverity,
  };
}

export function normalizeCommentForExport(comment = {}, context = {}) {
  const source = pickSource(context);
  const platform = pickPlatform(context);
  const runId = parseRunId(context.runId);
  const itemId = toText(context.itemId);
  const url = toText(context.url);
  const parentCommentId = toText(context.parentCommentId);

  const normalized = normalizeCommentLike(comment);
  const rpid = normalized.rpid;
  const seed = rpid
    ? `comment|${platform}|${runId}|${itemId}|${rpid}`
    : `comment|${platform}|${runId}|${itemId}|${normalized.user}|${normalized.text}`;
  const commentId = toText(context.commentId) || (rpid ? `cmt-${rpid}` : createRecordId('comment', seed));

  return {
    runId,
    itemId,
    commentId,
    parentCommentId,
    url,
    source,
    platform,
    user: normalized.user,
    uid: normalized.uid,
    text: normalized.text,
    likes: normalized.likes,
    repliesCount: normalized.repliesCount,
    createdAt: normalized.createdAt || new Date().toISOString(),
    level: normalized.level,
    metadata: {
      ...normalized.metadata,
      targetId: context.targetId || null,
      source,
    },
  };
}

export function flattenComments(commentPack = {}, context = {}) {
  const comments = Array.isArray(commentPack.comments) ? commentPack.comments : [];
  const runId = parseRunId(context.runId);
  const source = pickSource(context);
  const platform = pickPlatform(context);
  const url = toText(context.url);
  const itemId = toText(context.itemId);
  const out = [];
  const seen = new Set();

  const walk = (entries, parentId = '') => {
    for (const raw of entries) {
      if (!raw || typeof raw !== 'object') {
        continue;
      }

      const normalized = normalizeCommentForExport(raw, {
        ...context,
        runId,
        source,
        platform,
        url,
        itemId,
        parentCommentId: parentId,
      });

      if (!seen.has(normalized.commentId)) {
        seen.add(normalized.commentId);
        out.push(normalized);
      }

      const nested = Array.isArray(raw.replies) ? raw.replies : [];
      if (nested.length > 0) {
        walk(nested, normalized.commentId);
      }
    }
  };

  walk(comments, '');
  return out;
}

export function normalizeSentigraphRecord(record = {}, context = {}) {
  const runId = parseRunId(context.runId);
  const text = toText(record.text);
  if (!text && !hasUsefulMetadataForSentigraph(record)) {
    return null;
  }

  const source = toText(context.source || record.source || '');
  const platform = toText(context.platform || record.platform || source);
  const url = toText(context.url || record.url);
  const itemId = toText(context.itemId || record.itemId);
  const parentId = toText(record.parentCommentId) || null;
  const recordType = toText(record.commentId) ? 'comment' : 'article';
  const recordSeed = `${runId}|${recordType}|${source}|${itemId}|${text.slice(0, 80)}`;
  const recordId = toText(context.recordId) || createRecordId('sentigraph', recordSeed);

  return {
    runId,
    recordId,
    recordType,
    source,
    platform,
    url,
    title: toText(record.title),
    text,
    author: toText(record.author),
    user: toText(record.user),
    uid: toText(record.uid),
    publishedAt: toText(record.publishedAt),
    collectedAt: toText(record.fetchedAt || record.collectedAt) || new Date().toISOString(),
    engagement: {
      likes: toNumber(record.likes, 0),
      repliesCount: toNumber(record.repliesCount, 0),
    },
    parentId,
    threadId: itemId || null,
    language: toText(context.language || record.language || ''),
    metadata: {
      ...toMetadata(record.metadata),
      recordType,
      itemId: itemId || null,
    },
  };
}

export function buildExportSummary(records = {}, context = {}) {
  return {
    runId: parseRunId(context.runId || records.runId),
    exportedAt: new Date().toISOString(),
    files: records.files || {},
    counts: {
      rawItems: toNumber(records.rawItemsCount, Array.isArray(records.rawItems) ? records.rawItems.length : 0),
      articles: toNumber(records.articlesCount, Array.isArray(records.articles) ? records.articles.length : 0),
      comments: toNumber(records.commentsCount, Array.isArray(records.comments) ? records.comments.length : 0),
      sentigraph: toNumber(records.sentigraphCount, Array.isArray(records.sentigraph) ? records.sentigraph.length : 0),
    },
    options: {
      includeRawItems: toBoolean(context.includeRawItems, true),
      includeArticles: toBoolean(context.includeArticles, true),
      includeComments: toBoolean(context.includeComments, true),
      includeSentigraph: toBoolean(context.includeSentigraph, true),
      overwrite: toBoolean(context.overwrite, false),
    },
    errors: Array.isArray(records.errors) ? records.errors : [],
  };
}
