import crypto from 'node:crypto';

import { normalizeUrlForDedupe } from './url-normalizer.mjs';

function sortJson(value) {
  if (Array.isArray(value)) {
    return value.map(sortJson);
  }
  if (!value || typeof value !== 'object') {
    return value;
  }
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, sortJson(value[key])]),
  );
}

export function normalizeTextForFingerprint(text = '') {
  return String(text ?? '')
    .normalize('NFC')
    .replace(/\s+/gu, ' ')
    .trim()
    .toLowerCase();
}

export function hashText(text = '') {
  return crypto.createHash('sha256').update(normalizeTextForFingerprint(text), 'utf8').digest('hex');
}

export function hashJson(value = null) {
  return crypto.createHash('sha256').update(JSON.stringify(sortJson(value)), 'utf8').digest('hex');
}

export function createContentFingerprint(input = {}) {
  if (typeof input === 'string') {
    return hashText(input);
  }
  return hashText([input.title, input.text, input.content, input.author, input.publishedAt || input.published_at].filter(Boolean).join('\n'));
}

export function createUrlFingerprint(url) {
  return hashText(normalizeUrlForDedupe(url));
}

export function createCommentFingerprint(comment = {}, context = {}) {
  const platformId = comment.rpid || comment.id || comment.commentId || comment.comment_id || comment.cid;
  if (platformId) {
    return hashText(`${context.platform || comment.platform || ''}|${context.postId || comment.postId || ''}|id:${platformId}`);
  }
  return hashText(
    [
      context.platform || comment.platform || '',
      context.postId || comment.postId || '',
      comment.user || comment.uid || comment.userId || '',
      comment.createdAt || comment.created_at || comment.time || '',
      comment.text || '',
    ].join('|'),
  );
}

export const normalize_text_for_fingerprint = normalizeTextForFingerprint;
export const hash_text = hashText;
export const hash_json = hashJson;
export const create_content_fingerprint = createContentFingerprint;
export const create_url_fingerprint = createUrlFingerprint;
export const create_comment_fingerprint = createCommentFingerprint;
