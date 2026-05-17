import { createCommentFingerprint, createContentFingerprint, normalizeTextForFingerprint } from './fingerprint.mjs';
import { normalizeUrlForDedupe } from './url-normalizer.mjs';

function safeNormalizeUrl(url) {
  try {
    return normalizeUrlForDedupe(url);
  } catch {
    return '';
  }
}

function articleText(article = {}) {
  return article.text || article.content || article.body || article.description || '';
}

function articleDedupeSignals(article = {}) {
  const signals = [];
  const canonical = article.canonical_url || article.canonicalUrl || article.normalized_url || article.normalizedUrl || article.finalUrl || article.url;
  const normalized = canonical ? safeNormalizeUrl(canonical) : '';
  if (normalized) {
    signals.push(`url:${normalized}`);
  }
  const normalizedText = normalizeTextForFingerprint(articleText(article));
  const content = normalizedText ? createContentFingerprint(normalizedText) : '';
  const title = normalizeTextForFingerprint(article.title || '');
  if (title && content) {
    signals.push(`title-content:${title}|${content}`);
  }
  if (content) {
    signals.push(`content:${content}`);
  }
  if (signals.length === 0) {
    signals.push(`raw:${createContentFingerprint(article)}`);
  }
  return signals;
}

function articleDedupeKey(article = {}) {
  return articleDedupeSignals(article)[0];
}

function tokenSet(text = '') {
  return new Set(
    normalizeTextForFingerprint(text)
      .split(/[\s,.;:!?，。！？；：、]+/u)
      .filter(Boolean),
  );
}

export function dedupeUrls(urls = []) {
  const seen = new Set();
  const out = [];
  for (const url of urls) {
    const normalized = safeNormalizeUrl(url);
    if (!normalized || seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    out.push(normalized);
  }
  return out;
}

export function dedupeSeeds(seeds = []) {
  const byKey = new Map();
  for (const seed of seeds) {
    if (!seed?.url) {
      continue;
    }
    const normalized = safeNormalizeUrl(seed.url);
    if (!normalized) {
      continue;
    }
    const key = normalized;
    const duplicateSource = seed.source || seed.type || 'unknown';
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, {
        ...seed,
        url: normalized,
        metadata: {
          ...(seed.metadata || {}),
          duplicate_sources: [duplicateSource],
          dedupe_key: key,
        },
      });
      continue;
    }

    const existingPriority = Number.isFinite(Number(existing.priority)) ? Number(existing.priority) : Number.POSITIVE_INFINITY;
    const nextPriority = Number.isFinite(Number(seed.priority)) ? Number(seed.priority) : Number.POSITIVE_INFINITY;
    const winner = nextPriority < existingPriority ? { ...existing, ...seed, url: normalized } : existing;
    const duplicateSources = new Set([...(existing.metadata?.duplicate_sources || []), duplicateSource]);
    byKey.set(key, {
      ...winner,
      metadata: {
        ...(winner.metadata || {}),
        duplicate_sources: [...duplicateSources],
        dedupe_key: key,
      },
    });
  }
  return [...byKey.values()];
}

export function groupDuplicateArticles(articles = []) {
  const groups = new Map();
  for (const article of articles) {
    for (const key of articleDedupeSignals(article)) {
      if (!groups.has(key)) {
        groups.set(key, []);
      }
      groups.get(key).push(article);
    }
  }
  const seen = new Set();
  return [...groups.entries()]
    .filter(([, items]) => items.length > 1)
    .map(([key, items]) => ({ key, articles: items, items }))
    .filter((group) => {
      const memberKey = group.articles.map((item) => item.url || item.finalUrl || JSON.stringify(item)).sort().join('|');
      if (seen.has(memberKey)) {
        return false;
      }
      seen.add(memberKey);
      return true;
    });
}

export function dedupeArticles(articles = []) {
  const seen = new Set();
  const out = [];
  for (const article of articles) {
    const signals = articleDedupeSignals(article);
    if (signals.some((key) => seen.has(key))) {
      continue;
    }
    for (const key of signals) {
      seen.add(key);
    }
    out.push(article);
  }
  return out;
}

export function dedupeComments(comments = [], context = {}) {
  if (!Array.isArray(comments)) {
    return comments;
  }
  const seen = new Set();
  const out = [];
  for (const comment of comments) {
    if (!comment || typeof comment !== 'object') {
      out.push(comment);
      continue;
    }
    const key = createCommentFingerprint(comment, context);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    out.push({
      ...comment,
      replies: Array.isArray(comment.replies)
        ? dedupeComments(comment.replies, {
            ...context,
            parentId: comment.rpid || comment.id || comment.commentId || comment.comment_id || context.parentId,
          })
        : comment.replies,
    });
  }
  return out;
}

export function detectNearDuplicateText(textA = '', textB = '') {
  const leftHash = normalizeTextForFingerprint(textA);
  const rightHash = normalizeTextForFingerprint(textB);
  if (!leftHash || !rightHash) {
    return false;
  }
  if (leftHash === rightHash) {
    return true;
  }

  const left = tokenSet(leftHash);
  const right = tokenSet(rightHash);
  if (left.size === 0 || right.size === 0) {
    return false;
  }
  const intersection = [...left].filter((token) => right.has(token)).length;
  const union = new Set([...left, ...right]).size;
  return union > 0 && intersection / union >= 0.9;
}

export const dedupe_urls = dedupeUrls;
export const dedupe_seeds = dedupeSeeds;
export const dedupe_articles = dedupeArticles;
export const dedupe_comments = dedupeComments;
export const group_duplicate_articles = groupDuplicateArticles;
export const detect_near_duplicate_text = detectNearDuplicateText;
