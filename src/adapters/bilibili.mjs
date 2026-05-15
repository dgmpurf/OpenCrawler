import { sanitizeText } from '../utils/text.mjs';
import { requestJson } from '../core/fetcher.mjs';
import { pickUserAgent } from '../core/retry.mjs';
import { normalizeAndValidateUrl } from '../core/security.mjs';

export const BILI_COMMENT_TYPES_VIDEO = [1];
export const BILI_COMMENT_TYPES_DYNAMIC = [17, 11, 1];
export const BILI_DEFAULT_COMMENT_RETRIES = 3;
export const BILI_DEFAULT_COMMENT_RETRY_DELAY_MS = 800;
export const DEFAULT_REQUEST_TIMEOUT_MS = 20000;

export function isBilibiliHost(hostname) {
  const host = hostname.toLowerCase();
  return (
    host === 'bilibili.com' ||
    host === 'www.bilibili.com' ||
    host === 'm.bilibili.com' ||
    host === 't.bilibili.com' ||
    host.endsWith('.bilibili.com')
  );
}

export function matchUrl(rawUrl) {
  try {
    const parsed = new URL(normalizeAndValidateUrl(rawUrl));
    return isBilibiliHost(parsed.hostname);
  } catch {
    return false;
  }
}

function buildBilibiliHeaders(userAgent) {
  return {
    'User-Agent': pickUserAgent(userAgent),
    Accept: 'application/json,text/plain,*/*',
    Referer: 'https://www.bilibili.com/',
    Origin: 'https://www.bilibili.com',
    'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
    'Cache-Control': 'no-cache',
  };
}

function isBilibiliApiOk(payload) {
  return payload && typeof payload === 'object' && payload.code === 0 && payload.data !== undefined;
}

export function extractBilibiliTarget(rawUrl) {
  try {
    const parsed = new URL(normalizeAndValidateUrl(rawUrl));
    if (!isBilibiliHost(parsed.hostname)) {
      return null;
    }

    const pathname = parsed.pathname.replace(/\/+$/, '');

    const videoMatch = pathname.match(/\/video\/(BV[0-9A-Za-z]{6,})/i);
    if (videoMatch) {
      return { kind: 'video', idType: 'bvid', id: videoMatch[1], url: rawUrl };
    }

    const avMatch = pathname.match(/\/video\/av(\d+)/i);
    if (avMatch) {
      return { kind: 'video', idType: 'aid', id: avMatch[1], url: rawUrl };
    }

    const dynamicMatch = parsed.hostname.includes('t.bilibili.com') && pathname.match(/\/(\d+)/);
    if (dynamicMatch) {
      return { kind: 'dynamic', idType: 'did', id: dynamicMatch[1], url: rawUrl };
    }

    const opusMatch = pathname.match(/\/opus\/(\d+)/);
    if (opusMatch) {
      return { kind: 'dynamic', idType: 'did', id: opusMatch[1], url: rawUrl };
    }
  } catch {
    return null;
  }

  return null;
}

export function normalizeBilibiliReply(reply, depth) {
  if (!reply || typeof reply !== 'object') {
    return null;
  }

  const member = reply.member || {};
  const content = reply.content || {};
  const ctime = Number(reply.ctime);
  const createdAt = Number.isFinite(ctime) ? new Date(ctime * 1000).toISOString() : '';

  const nestedReplies = [];
  const nested = Array.isArray(reply.replies) ? reply.replies : [];
  for (const nestedItem of nested.slice(0, 3)) {
    const norm = normalizeBilibiliReply(nestedItem, depth + 1);
    if (norm) {
      nestedReplies.push(norm);
    }
  }

  return {
    user: typeof member.uname === 'string' ? member.uname : '',
    uid: typeof member.mid === 'number' || typeof member.mid === 'string' ? String(member.mid) : '',
    text: sanitizeText(
      typeof content.message === 'string'
        ? content.message
        : typeof reply.content === 'string'
          ? reply.content
          : '',
    ),
    likes: Number(reply.like) || 0,
    repliesCount: Number(reply.rcount) || 0,
    createdAt,
    rpid: typeof reply.rpid === 'number' || typeof reply.rpid === 'string' ? String(reply.rpid) : '',
    level: Number(depth) || 0,
    replies: nestedReplies,
  };
}

async function bilibiliResolveVideoMeta(target, requestJsonImpl, options = {}) {
  const params = new URLSearchParams();
  if (target.idType === 'bvid') {
    params.set('bvid', target.id);
  }
  if (target.idType === 'aid') {
    params.set('aid', target.id);
  }

  const url = `https://api.bilibili.com/x/web-interface/view?${params.toString()}`;
  const result = await requestJsonImpl(url, {
    headers: buildBilibiliHeaders(options.userAgent),
    retries: BILI_DEFAULT_COMMENT_RETRIES,
    retryDelayMs: BILI_DEFAULT_COMMENT_RETRY_DELAY_MS,
    timeoutMs: options.requestTimeoutMs || DEFAULT_REQUEST_TIMEOUT_MS,
    requestUserAgent: options.userAgent,
  });
  if (!result.ok) {
    throw new Error(`Bilibili API failed: HTTP ${result.status} ${result.statusText}`);
  }
  if (!isBilibiliApiOk(result.payload)) {
    const msg = typeof result.payload?.message === 'string' ? result.payload.message : '';
    throw new Error(`Bilibili API returned error code=${result.payload?.code} ${msg}`);
  }

  const data = result.payload.data;
  return {
    aid: String(data.aid || ''),
    bvid: String(data.bvid || target.id || ''),
    title: typeof data.title === 'string' ? data.title : '',
    desc: typeof data.desc === 'string' ? data.desc : '',
  };
}

async function bilibiliFetchReplyComments(oid, type, requestJsonImpl, options) {
  const comments = [];
  let pagesFetched = 0;
  let total = null;

  for (let page = 1; page <= options.commentPages; page += 1) {
    const query = new URLSearchParams({
      type: String(type),
      oid: String(oid),
      pn: String(page),
      ps: String(options.commentsPerPage),
      sort: String(options.commentSort),
      nohot: '1',
    });
    const api = `https://api.bilibili.com/x/v2/reply?${query.toString()}`;
    const result = await requestJsonImpl(api, {
      headers: buildBilibiliHeaders(options.userAgent),
      retries: options.commentRetries,
      retryDelayMs: options.commentRetryDelayMs,
      timeoutMs: options.requestTimeoutMs,
      requestUserAgent: options.userAgent,
    });
    pagesFetched = page;

    if (!result.ok) {
      return {
        ok: false,
        error: `Bilibili comments API request failed HTTP ${result.status} ${result.statusText}`,
        api,
        comments: [],
        total: 0,
        pagesFetched,
      };
    }

    if (!isBilibiliApiOk(result.payload)) {
      const msg = typeof result.payload?.message === 'string' ? result.payload.message : '';
      return {
        ok: false,
        error: `Bilibili comments API returned code=${result.payload?.code} ${msg}`,
        api,
        comments: [],
        total: 0,
        pagesFetched,
      };
    }

    const data = result.payload.data;
    const replies = Array.isArray(data.replies) ? data.replies : [];
    for (const reply of replies) {
      const norm = normalizeBilibiliReply(reply, 0);
      if (norm) {
        comments.push(norm);
      }
    }

    const count = Number.isFinite(Number(data?.page?.count)) ? Number(data.page.count) : null;
    if (Number.isFinite(count)) {
      total = count;
    }

    if (replies.length === 0 || replies.length < options.commentsPerPage) {
      break;
    }
    if (Number.isFinite(total) && comments.length >= total) {
      break;
    }

    if (page < options.commentPages) {
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }

  return {
    ok: true,
    api: `https://api.bilibili.com/x/v2/reply?type=${type}&oid=${oid}`,
    comments,
    total: Number.isFinite(total) ? total : comments.length,
    pagesFetched,
  };
}

async function bilibiliFetchDynamicTitle(dynamicId, requestJsonImpl, options = {}) {
  const detailUrl = `https://api.bilibili.com/x/polymer/web-dynamic/v1/detail?id=${encodeURIComponent(
    dynamicId,
  )}&timezone_offset=-480&platform=web`;
  const result = await requestJsonImpl(detailUrl, {
    headers: buildBilibiliHeaders(options.userAgent),
    retries: BILI_DEFAULT_COMMENT_RETRIES,
    retryDelayMs: BILI_DEFAULT_COMMENT_RETRY_DELAY_MS,
    timeoutMs: options.requestTimeoutMs || DEFAULT_REQUEST_TIMEOUT_MS,
    requestUserAgent: options.userAgent,
  });
  if (!result.ok || !isBilibiliApiOk(result.payload)) {
    return null;
  }

  const data = result.payload.data;
  const item = data?.item || data?.data?.item || data?.card || {};
  const title =
    item?.modules?.module_dynamic?.major?.archive?.title ||
    item?.modules?.module_dynamic?.major?.opus?.title ||
    item?.modules?.module_dynamic?.desc?.text ||
    item?.modules?.module_dynamic?.desc?.raw_text ||
    '';

  return typeof title === 'string' && title.trim() ? title.trim() : null;
}

export async function extractBilibiliComments(url, args, helpers = {}, context = {}) {
  const target = extractBilibiliTarget(url);
  if (!target) {
    return null;
  }

  const dedupeComments = helpers.dedupeComments || ((value) => value);
  const requestJsonImpl = context.requestJson || requestJson;
  const fetchOptions = {
    commentPages: args.commentPages,
    commentsPerPage: args.commentsPerPage,
    commentSort: args.commentSort,
    commentRetries: args.commentRetries,
    commentRetryDelayMs: args.commentRetryDelayMs,
    requestTimeoutMs: args.requestTimeoutMs,
    userAgent: args.userAgent,
    requestUserAgent: args.userAgent,
  };

  if (target.kind === 'video') {
    try {
      const meta = await bilibiliResolveVideoMeta(target, requestJsonImpl, fetchOptions);
      const reply = await bilibiliFetchReplyComments(meta.aid, BILI_COMMENT_TYPES_VIDEO[0], requestJsonImpl, fetchOptions);
      return {
        source: 'bilibili',
        kind: 'video',
        title: meta.title,
        targetId: { bvid: meta.bvid, aid: meta.aid },
        total: reply.total,
        pagesFetched: reply.pagesFetched,
        comments: args.dedupeComments ? dedupeComments(reply.comments || []) : reply.comments || [],
        api: reply.api,
        success: reply.ok,
        error: reply.ok ? null : reply.error,
      };
    } catch (error) {
      return {
        source: 'bilibili',
        kind: 'video',
        title: '',
        targetId: { id: target.id },
        total: 0,
        pagesFetched: 0,
        comments: [],
        api: 'https://api.bilibili.com/x/v2/reply',
        success: false,
        error: error?.message || String(error),
      };
    }
  }

  if (target.kind === 'dynamic') {
    let chosen = null;
    for (const type of BILI_COMMENT_TYPES_DYNAMIC) {
      const reply = await bilibiliFetchReplyComments(target.id, type, requestJsonImpl, fetchOptions);
      if (!chosen || (reply.ok && (reply.comments || []).length > 0)) {
        chosen = { reply, type };
      }
      if (reply.ok && (reply.comments || []).length > 0) {
        break;
      }
    }

    const title = (await bilibiliFetchDynamicTitle(target.id, requestJsonImpl, fetchOptions)) || '';
    const used = chosen || {
      reply: {
        ok: false,
        api: `https://api.bilibili.com/x/v2/reply?type=${BILI_COMMENT_TYPES_DYNAMIC[0]}&oid=${target.id}`,
        comments: [],
        total: 0,
        pagesFetched: 0,
        error: 'No dynamic comment payload could be parsed.',
      },
      type: BILI_COMMENT_TYPES_DYNAMIC[0],
    };

    return {
      source: 'bilibili',
      kind: 'dynamic',
      title,
      targetId: { dynamicId: target.id, type: used.type },
      total: used.reply.total,
      pagesFetched: used.reply.pagesFetched,
      comments: args.dedupeComments ? dedupeComments(used.reply.comments || []) : used.reply.comments || [],
      api: used.reply.api,
      success: used.reply.ok,
      error: used.reply.ok ? null : used.reply.error,
    };
  }

  return null;
}

export const bilibiliAdapter = {
  id: 'bilibili',
  name: 'Bilibili',
  matchUrl,
  extractComments: (url, args, helpers, context) => extractBilibiliComments(url, args, helpers, context),
};
