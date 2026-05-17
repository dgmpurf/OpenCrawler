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

export function isWeiboHost(hostname) {
  const host = hostname.toLowerCase();
  return (
    host === 'weibo.com' ||
    host === 'www.weibo.com' ||
    host === 'm.weibo.cn' ||
    host === 'weibo.cn' ||
    host.endsWith('.weibo.cn')
  );
}

export function matchUrl(rawUrl) {
  try {
    const parsed = new URL(normalizeAndValidateUrl(rawUrl));
    return isWeiboHost(parsed.hostname);
  } catch {
    return false;
  }
}

function buildWeiboHeaders(userAgent) {
  return {
    'User-Agent': pickUserAgent(userAgent),
    Accept: 'application/json, text/plain, */*',
    'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
    Referer: 'https://m.weibo.cn/',
  };
}

export function extractWeiboTarget(rawUrl) {
  try {
    const parsed = new URL(normalizeAndValidateUrl(rawUrl));
    if (!isWeiboHost(parsed.hostname)) {
      return null;
    }

    const queryId = parsed.searchParams.get('id') || parsed.searchParams.get('idstr') || parsed.searchParams.get('mblogid');
    if (queryId && /^\d{10,}$/.test(queryId)) {
      return { kind: 'post', id: queryId, url: rawUrl };
    }

    const detailMatch = parsed.pathname.match(/\/detail\/(\d{10,})/);
    if (detailMatch) {
      return { kind: 'post', id: detailMatch[1], url: rawUrl };
    }

    const statusMatch = parsed.pathname.match(/\/status\/(\d{10,})/i);
    if (statusMatch) {
      return { kind: 'post', id: statusMatch[1], url: rawUrl };
    }

    const found = parsed.pathname
      .split('/')
      .map((segment) => segment.trim())
      .filter(Boolean)
      .reverse()
      .find((segment) => /^\d{10,}$/.test(segment));

    if (found) {
      return { kind: 'post', id: found, url: rawUrl };
    }
  } catch {
    return null;
  }

  return null;
}

export function normalizeWeiboComment(comment, depth) {
  if (!comment || typeof comment !== 'object') {
    return null;
  }

  const user = comment.user && typeof comment.user === 'object' ? comment.user : null;
  const createdAt =
    typeof comment.created_at === 'number'
      ? new Date(comment.created_at).toISOString()
      : typeof comment.created_at === 'string'
        ? new Date(comment.created_at).toISOString()
        : typeof comment.created_at_ms === 'string' || typeof comment.created_at_ms === 'number'
          ? new Date(Number(comment.created_at_ms)).toISOString()
          : '';

  const nested =
    Array.isArray(comment.reply_comments) ? comment.reply_comments :
    Array.isArray(comment.comments) ? comment.comments :
    [];

  const replies = [];
  for (const item of nested.slice(0, 3)) {
    const norm = normalizeWeiboComment(item, depth + 1);
    if (norm) {
      replies.push(norm);
    }
  }

  return {
    user:
      typeof user?.screen_name === 'string'
        ? user.screen_name
        : typeof user?.name === 'string'
          ? user.name
          : '',
    uid: typeof user?.id === 'number' || typeof user?.id === 'string' ? String(user.id) : '',
    text: sanitizeText(typeof comment.text === 'string' ? comment.text : ''),
    likes: Number(comment.like_count) || Number(comment.attitudes_count) || 0,
    repliesCount: Number(comment.total_number) || 0,
    createdAt,
    rpid: typeof comment.id === 'number' || typeof comment.id === 'string' ? String(comment.id) : '',
    level: Number(depth) || 0,
    replies,
  };
}

function parseWeiboCommentsList(payload) {
  const candidates = [
    payload?.data?.data,
    payload?.data?.comments,
    payload?.comments,
    payload?.data?.data?.data,
    payload?.data?.replies,
  ];

  return candidates.find((candidate) => Array.isArray(candidate)) || [];
}

function readWeiboNextCursor(payload) {
  return payload?.data?.max_id ?? payload?.data?.max_id_str ?? null;
}

async function weiboFetchComments(target, args, requestJsonImpl) {
  const comments = [];
  let pagesFetched = 0;
  let cursor = '';
  let total = 0;
  let lastResult = null;

  for (let page = 1; page <= args.commentPages; page += 1) {
    const candidates = [
      `https://m.weibo.cn/comments/hotflow?id=${encodeURIComponent(
        target.id,
      )}&mid=${encodeURIComponent(target.id)}&max_id=${encodeURIComponent(cursor || '0')}&max_id_type=0`,
      `https://m.weibo.cn/api/comments/show?id=${encodeURIComponent(target.id)}&page=${page}`,
    ];

    let result = null;
    let chosenApi = '';
    for (const endpoint of candidates) {
      const current = await requestJsonImpl(endpoint, {
        headers: buildWeiboHeaders(args.userAgent),
        retries: args.commentRetries,
        retryDelayMs: args.commentRetryDelayMs,
        timeoutMs: args.requestTimeoutMs,
        requestUserAgent: args.userAgent,
      });
      chosenApi = endpoint;
      if (!current.ok) {
        continue;
      }

      const list = parseWeiboCommentsList(current.payload);
      if (!Array.isArray(list) || list.length === 0) {
        result = { payload: current.payload, list: [], cursor: readWeiboNextCursor(current.payload), api: endpoint };
        break;
      }
      result = { payload: current.payload, list, cursor: readWeiboNextCursor(current.payload), api: endpoint };
      break;
    }

    if (!result) {
      return {
        ok: false,
        error: `Weibo comment request failed on page ${page}.`,
        api: chosenApi,
        comments,
        total,
        pagesFetched,
      };
    }
    lastResult = result;
    pagesFetched = page;

    for (const item of result.list) {
      const norm = normalizeWeiboComment(item, 0);
      if (norm) {
        comments.push(norm);
      }
    }

    if (result.list.length === 0) {
      break;
    }

    const next = result.cursor && String(result.cursor) !== '0' ? String(result.cursor) : '';
    if (!next || next === cursor) {
      break;
    }
    cursor = next;

    if (page < args.commentPages) {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }

  const totalNumber = Number(lastResult?.payload?.data?.total_number);
  if (Number.isFinite(totalNumber)) {
    total = totalNumber;
  }

  return {
    ok: true,
    comments,
    total: Number.isFinite(total) ? total : comments.length,
    pagesFetched,
    api: lastResult?.api || '',
  };
}

export async function extractWeiboComments(url, args, helpers = {}, context = {}) {
  const target = extractWeiboTarget(url);
  if (!target) {
    return null;
  }

  const dedupeComments = helpers.dedupeComments || ((value) => value);
  const requestJsonImpl = context.requestJson || requestJson;
  const result = await weiboFetchComments(target, args, requestJsonImpl);
  return {
    source: 'weibo',
    kind: 'post',
    title: '',
    targetId: { id: target.id },
    total: result.total,
    pagesFetched: result.pagesFetched,
    comments: args.dedupeComments ? dedupeComments(result.comments || []) : result.comments || [],
    api: result.api,
    success: result.ok,
    error: result.ok ? null : result.error,
  };
}

const weiboCapabilities = createMockPlatformCapabilities('weibo');

export const weiboAdapter = {
  id: 'weibo',
  name: 'Weibo',
  displayName: 'Weibo',
  mode: 'mock',
  supportedTasks: [TASK_SEARCH, TASK_DETAIL, TASK_COMMENTS, TASK_CREATOR],
  safetyStatus: createMockPlatformSafetyStatus('weibo'),
  capabilities: weiboCapabilities,
  matchUrl,
  search: (input, context = {}) => extractMockPlatformSearch('weibo', input, context),
  detail: (input, context = {}) => extractMockPlatformDetail('weibo', input, context),
  comments: (input, context = {}) => extractMockPlatformComments('weibo', input, context),
  creator: (input, context = {}) => extractMockPlatformCreator('weibo', input, context),
  extractComments: (url, args, helpers, context) => extractWeiboComments(url, args, helpers, context),
};
