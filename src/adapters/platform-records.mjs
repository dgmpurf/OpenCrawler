/**
 * @typedef {Object} PlatformPost
 * @property {string} id
 * @property {string} platform
 * @property {string} url
 * @property {string} title
 * @property {string} text
 * @property {string} author
 * @property {string} publishedAt
 * @property {object} engagement
 * @property {object} metadata
 */

/**
 * @typedef {Object} PlatformComment
 * @property {string} id
 * @property {string} platform
 * @property {string} postId
 * @property {string} parentId
 * @property {string} url
 * @property {string} user
 * @property {string} userId
 * @property {string} text
 * @property {number} likes
 * @property {number} repliesCount
 * @property {string} createdAt
 * @property {number} level
 * @property {string|null} createdAtOverride
 * @property {Array} replies
 * @property {object} metadata
 */

/**
 * @typedef {Object} CreatorProfile
 * @property {string} id
 * @property {string} platform
 * @property {string} url
 * @property {string} name
 * @property {string} description
 * @property {number} followers
 * @property {number} following
 * @property {number} postsCount
 * @property {object} metadata
 */

function asNumber(value) {
  return Number.isFinite(Number(value)) ? Number(value) : 0;
}

function normalizeText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function parseLikes(record) {
  const likes = asNumber(record.likes || record.like_count || record.score);
  const repliesCount = asNumber(record.repliesCount || record.reply_count || record.total_number || record.rcount);
  return { likes, repliesCount };
}

function normalizePlatformMetadata(raw = {}, fallback = {}) {
  if (!raw || typeof raw !== 'object') {
    return fallback;
  }
  return {
    ...fallback,
    ...raw,
  };
}

function pickEngagement(record = {}) {
  if (!record || typeof record !== 'object') {
    return { likes: 0, comments: 0, shares: 0 };
  }

  if (record.engagement && typeof record.engagement === 'object') {
    return {
      likes: asNumber(record.engagement.likes),
      comments: asNumber(record.engagement.comments),
      shares: asNumber(record.engagement.shares),
      replies: asNumber(record.engagement.repliesCount ?? record.engagement.replies),
    };
  }

  return {
    likes: asNumber(record.likes),
    comments: asNumber(record.total),
    shares: asNumber(record.shares),
    replies: 0,
  };
}

export function toPlatformPost(contentResult = {}, context = {}) {
  if (!contentResult || typeof contentResult !== 'object') {
    return null;
  }

  const platform = normalizeText(contentResult.source || contentResult.platform || context.platform || '');
  const postUrl = normalizeText(contentResult.finalUrl || contentResult.url || context.url || '');
  const postId = normalizeText(contentResult.id || contentResult.url || contentResult.finalUrl || `${platform}:${postUrl}`);

  return {
    id: postId,
    platform,
    url: postUrl || postId,
    title: normalizeText(contentResult.title || ''),
    text: normalizeText(contentResult.text || ''),
    author: normalizeText(contentResult.author || contentResult.user || ''),
    publishedAt: normalizeText(contentResult.publishedAt || ''),
    engagement: pickEngagement(contentResult),
    metadata: normalizePlatformMetadata(contentResult.metadata, {
      status: contentResult.status,
      statusText: contentResult.statusText,
      source: contentResult.source || platform,
      quality: asNumber(contentResult.quality),
      success: contentResult.success !== false,
      error: contentResult.error || null,
      target: contentResult.targetId || null,
      mode: contentResult.metadata?.mode,
    }),
  };
}

export function toPlatformCommentsFromList(comments = [], context = {}) {
  const platform = normalizeText(context.platform || context.source || '');
  const postId = normalizeText(context.postId || context.id || '');
  const postUrl = normalizeText(context.url || context.finalUrl || '');
  const seen = new Set();

  function normalizeOne(comment, parentId = '') {
    if (!comment || typeof comment !== 'object') {
      return null;
    }
    const { likes, repliesCount } = parseLikes(comment);
    const uid = normalizeText(comment.uid || comment.userId || comment.mid || comment.author_fullname || '');
    const normalizedId = normalizeText(comment.id || comment.rpid || comment.commentId || `${platform}:${uid}:${comments.indexOf(comment)}`);
    const id = normalizedId || `${platform}:${postId}:${postUrl}`;
    const user = normalizeText(comment.user || comment.author || comment.screen_name || '');
    const item = {
      id,
      platform,
      postId,
      parentId,
      url: postUrl || '',
      user,
      userId: uid,
      text: normalizeText(comment.text || ''),
      likes,
      repliesCount,
      createdAt: normalizeText(comment.createdAt || comment.created_at || ''),
      level: Number.isFinite(Number(comment.level)) ? Number(comment.level) : 0,
      replies: [],
      metadata: normalizePlatformMetadata(comment.metadata, {
        rpid: normalizeText(comment.rpid || ''),
        level: comment.level,
        success: comment.success !== false,
        error: comment.error || null,
        mode: comment.mode,
      }),
    };
    if (seen.has(id)) {
      return null;
    }
    seen.add(id);

    const nested = Array.isArray(comment.replies) ? comment.replies : [];
    for (const child of nested) {
      const childRecord = normalizeOne(child, id);
      if (childRecord) {
        item.replies.push(childRecord);
      }
    }

    return item;
  }

  return (Array.isArray(comments) ? comments : []).map((comment) => normalizeOne(comment, '')).filter(Boolean);
}

export function toPlatformComment(comment, context = {}) {
  const items = toPlatformCommentsFromList([comment], context);
  return items[0] || null;
}

export function flattenPlatformComments(comments = [], context = {}) {
  const result = [];
  const queue = [...(Array.isArray(comments) ? comments : [])];
  const seen = new Set();

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) {
      continue;
    }
    if (!current.id || seen.has(current.id)) {
      continue;
    }
    seen.add(current.id);
    result.push(current);
    if (Array.isArray(current.replies)) {
      for (const item of current.replies) {
        queue.push(item);
      }
    }
  }

  return result;
}

export function toCreatorProfile(source = {}, context = {}) {
  if (!source || typeof source !== 'object') {
    return null;
  }

  const platform = normalizeText(source.platform || source.source || context.platform || '');
  const id = normalizeText(source.id || source.uid || `${platform}:${normalizeText(source.name || '')}`);
  return {
    id,
    platform,
    url: normalizeText(source.url || ''),
    name: normalizeText(source.name || ''),
    description: normalizeText(source.description || ''),
    followers: asNumber(source.followers),
    following: asNumber(source.following),
    postsCount: asNumber(source.postsCount || source.posts || source.postCount),
    metadata: normalizePlatformMetadata(source.metadata, {
      source: source.source || platform,
      status: source.status,
      error: source.error || null,
    }),
  };
}

