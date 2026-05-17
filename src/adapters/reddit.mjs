import { sanitizeText } from '../utils/text.mjs';
import { requestJson } from '../core/fetcher.mjs';
import { pickUserAgent } from '../core/retry.mjs';
import { normalizeAndValidateUrl } from '../core/security.mjs';
import { TASK_COMMENTS, TASK_CREATOR, TASK_DETAIL, TASK_SEARCH } from './task-types.mjs';
import {
  createMockPlatformCapabilities,
  createMockPlatformSafetyStatus,
  extractMockPlatformComments,
  extractMockPlatformCreator,
  extractMockPlatformDetail,
  extractMockPlatformSearch,
} from './platform-mock-utils.mjs';

export const REDDIT_COMMENT_DEPTH_LIMIT = 6;

export function isRedditHost(hostname) {
  const host = hostname.toLowerCase();
  return (
    host === 'reddit.com' ||
    host === 'www.reddit.com' ||
    host === 'old.reddit.com' ||
    host === 'redd.it' ||
    host.endsWith('.reddit.com')
  );
}

export function matchUrl(rawUrl) {
  try {
    const parsed = new URL(normalizeAndValidateUrl(rawUrl));
    return isRedditHost(parsed.hostname);
  } catch {
    return false;
  }
}

function buildRedditHeaders(target, userAgent) {
  const refererPath = target.subreddit
    ? `/r/${target.subreddit}/comments/${target.id}/`
    : `/comments/${target.id}/`;
  return {
    'User-Agent': pickUserAgent(userAgent),
    Accept: 'application/json',
    Referer: `https://www.reddit.com${refererPath}`,
  };
}

export function extractRedditTarget(rawUrl) {
  try {
    const parsed = new URL(normalizeAndValidateUrl(rawUrl));
    if (!isRedditHost(parsed.hostname)) {
      return null;
    }

    const redditShortId = parsed.pathname.match(/^\/([A-Za-z0-9]+)\/?$/);
    if (redditShortId && parsed.hostname.toLowerCase() === 'redd.it') {
      return {
        kind: 'post',
        id: redditShortId[1],
        subreddit: '',
        url: rawUrl,
      };
    }

    const segments = parsed.pathname.split('/').filter(Boolean);
    const idx = segments.lastIndexOf('comments');
    if (idx === -1 || !segments[idx + 1] || !/^[A-Za-z0-9]+$/i.test(segments[idx + 1])) {
      return null;
    }

    const id = segments[idx + 1];
    const subreddit = segments[idx - 1] ?? '';
    return { kind: 'post', id, subreddit, url: rawUrl };
  } catch {
    return null;
  }
}

export function normalizeRedditComment(comment, depth) {
  if (!comment || typeof comment !== 'object') {
    return null;
  }

  const createdAt =
    typeof comment.created_utc === 'number'
      ? new Date(comment.created_utc * 1000).toISOString()
      : '';

  const rawReplies =
    comment.replies &&
    comment.replies.data &&
    Array.isArray(comment.replies.data.children)
      ? comment.replies.data.children
      : [];

  const replies = [];
  for (const item of rawReplies) {
    if (!item || item.kind !== 't1') {
      continue;
    }
    if (depth + 1 >= REDDIT_COMMENT_DEPTH_LIMIT) {
      continue;
    }
    const norm = normalizeRedditComment(item.data, depth + 1);
    if (norm) {
      replies.push(norm);
    }
  }

  return {
    user: typeof comment.author === 'string' ? comment.author : '',
    uid: typeof comment.author_fullname === 'string' ? comment.author_fullname : '',
    text: sanitizeText(typeof comment.body === 'string' ? comment.body : ''),
    likes: Number(comment.score) || 0,
    repliesCount: Number(comment.replies?.data?.dist) || 0,
    createdAt,
    rpid: typeof comment.id === 'string' ? comment.id : '',
    level: Number(depth) || 0,
    replies,
  };
}

function mapRedditSort(sortValue) {
  if (String(sortValue) === '0') {
    return 'hot';
  }
  if (String(sortValue) === '1') {
    return 'new';
  }
  return 'top';
}

async function redditFetchComments(target, args, requestJsonImpl) {
  const comments = [];
  let pagesFetched = 0;
  let after = '';
  let total = 0;
  let title = '';
  const hostPaths = target.subreddit
    ? [
        `https://www.reddit.com/r/${encodeURIComponent(target.subreddit)}/comments/${encodeURIComponent(
          target.id,
        )}.json`,
        `https://old.reddit.com/r/${encodeURIComponent(target.subreddit)}/comments/${encodeURIComponent(
          target.id,
        )}.json`,
      ]
    : [
        `https://www.reddit.com/comments/${encodeURIComponent(target.id)}.json`,
        `https://old.reddit.com/comments/${encodeURIComponent(target.id)}.json`,
      ];

  for (let page = 1; page <= args.commentPages; page += 1) {
    const query = new URLSearchParams({
      sort: mapRedditSort(args.commentSort),
      limit: String(Math.min(args.commentsPerPage, 100)),
      raw_json: '1',
      showmore: 'false',
    });
    if (after) {
      query.set('after', after);
    }

    let result = null;
    let endpoint = '';
    for (const base of hostPaths) {
      endpoint = `${base}?${query.toString()}`;
      result = await requestJsonImpl(endpoint, {
        headers: buildRedditHeaders(target, args.userAgent),
        retries: args.commentRetries,
        retryDelayMs: args.commentRetryDelayMs,
        timeoutMs: args.requestTimeoutMs,
        requestUserAgent: args.userAgent,
      });

      if (result?.ok) {
        break;
      }
    }

    pagesFetched = page;
    if (!result?.ok) {
      return {
        ok: false,
        error: `Reddit comments request failed HTTP ${result?.status} ${result?.statusText}`,
        api: endpoint,
        comments,
        total,
        pagesFetched,
      };
    }

    if (!Array.isArray(result.payload) || result.payload.length < 2) {
      return {
        ok: false,
        error: 'Reddit response format is not recognized.',
        api: endpoint,
        comments,
        total,
        pagesFetched,
      };
    }

    const postData = result.payload[0]?.data?.children?.[0]?.data;
    if (page === 1 && typeof postData?.title === 'string') {
      title = postData.title;
    }

    const listing = result.payload[1]?.data;
    const rawChildren = Array.isArray(listing?.children) ? listing.children : [];
    const nextAfter = listing?.after || '';

    for (const item of rawChildren) {
      if (!item || item.kind !== 't1' || !item.data) {
        continue;
      }
      const norm = normalizeRedditComment(item.data, 0);
      if (norm) {
        comments.push(norm);
      }
    }

    if (Number.isFinite(Number(listing?.dist))) {
      total = Number(listing.dist);
    }

    if (!nextAfter || nextAfter === after || rawChildren.length === 0) {
      break;
    }
    after = nextAfter;

    if (page < args.commentPages) {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }

  const summaryApi = target.subreddit
    ? `https://www.reddit.com/r/${encodeURIComponent(target.subreddit)}/comments/${encodeURIComponent(target.id)}.json`
    : `https://www.reddit.com/comments/${encodeURIComponent(target.id)}.json`;

  return {
    ok: true,
    api: summaryApi,
    comments,
    total: total || comments.length,
    pagesFetched,
    title,
  };
}

export async function extractRedditComments(url, args, helpers = {}, context = {}) {
  const target = extractRedditTarget(url);
  if (!target) {
    return null;
  }

  const dedupeComments = helpers.dedupeComments || ((value) => value);
  const requestJsonImpl = context.requestJson || requestJson;
  const result = await redditFetchComments(target, args, requestJsonImpl);

  return {
    source: 'reddit',
    kind: 'post',
    title: result.title || '',
    targetId: { subreddit: target.subreddit, article: target.id },
    total: result.total,
    pagesFetched: result.pagesFetched,
    comments: args.dedupeComments ? dedupeComments(result.comments || []) : result.comments || [],
    api: result.api,
    success: result.ok,
    error: result.ok ? null : result.error,
  };
}

const redditCapabilities = createMockPlatformCapabilities('reddit');

export const redditAdapter = {
  id: 'reddit',
  name: 'Reddit',
  displayName: 'Reddit',
  mode: 'mock',
  supportedTasks: [TASK_SEARCH, TASK_DETAIL, TASK_COMMENTS, TASK_CREATOR],
  safetyStatus: createMockPlatformSafetyStatus('reddit'),
  capabilities: redditCapabilities,
  matchUrl,
  search: (input, context = {}) => extractMockPlatformSearch('reddit', input, context),
  detail: (input, context = {}) => extractMockPlatformDetail('reddit', input, context),
  comments: (input, context = {}) => extractMockPlatformComments('reddit', input, context),
  creator: (input, context = {}) => extractMockPlatformCreator('reddit', input, context),
  extractComments: (url, args, helpers, context) => extractRedditComments(url, args, helpers, context),
};
