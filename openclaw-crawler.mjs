#!/usr/bin/env node
// openclaw-crawler.mjs
// 用 OpenClaw 生态里的 Firecrawl 工具能力实现关键词抓取（search + scrape）

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const FIRECRAWL_BASE_URL = (process.env.FIRECRAWL_BASE_URL ?? 'https://api.firecrawl.dev').replace(/\/$/, '');
const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

function parseArgs(argv) {
  const args = {
    query: '',
    inputUrls: [],
    maxPages: 20,
    maxDepth: 1,
    maxChars: 12000,
    perPage: 5,
    delayMs: 450,
    allowedDomains: [],
    includeSubdomain: false,
    outputDir: 'crawl_output',
    help: false,
    grabComments: true,
    commentPages: 6,
    commentsPerPage: 20,
    commentSort: '2',
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--query') {
      args.query = argv[++i] ?? '';
    } else if (arg === '--url') {
      const values = argv[++i] ?? '';
      values
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((url) => {
          args.inputUrls.push(url);
        });
    } else if (arg === '--max-pages') {
      args.maxPages = Number.parseInt(argv[++i] ?? `${args.maxPages}`, 10);
    } else if (arg === '--max-depth') {
      args.maxDepth = Number.parseInt(argv[++i] ?? `${args.maxDepth}`, 10);
    } else if (arg === '--max-chars') {
      args.maxChars = Number.parseInt(argv[++i] ?? `${args.maxChars}`, 10);
    } else if (arg === '--per-page') {
      args.perPage = Number.parseInt(argv[++i] ?? `${args.perPage}`, 10);
    } else if (arg === '--delay-ms') {
      args.delayMs = Number.parseInt(argv[++i] ?? `${args.delayMs}`, 10);
    } else if (arg === '--allow') {
      args.allowedDomains = (argv[++i] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    } else if (arg === '--include-subdomain') {
      args.includeSubdomain = true;
    } else if (arg === '--out') {
      args.outputDir = argv[++i] ?? args.outputDir;
    } else if (arg === '--no-comments') {
      args.grabComments = false;
    } else if (arg === '--comment-pages') {
      args.commentPages = Number.parseInt(argv[++i] ?? `${args.commentPages}`, 10);
    } else if (arg === '--comments-per-page') {
      args.commentsPerPage = Number.parseInt(argv[++i] ?? `${args.commentsPerPage}`, 10);
    } else if (arg === '--comment-sort') {
      args.commentSort = argv[++i] ?? args.commentSort;
    } else if (arg === '--help' || arg === '-h') {
      args.help = true;
    } else if (!arg.startsWith('--') && !args.query) {
      args.query = arg;
    } else {
      throw new Error(`不支持的参数: ${arg}`);
    }
  }

  if (args.query) {
    args.query = args.query.trim();
  }

  if (!args.help) {
    if (!args.query && args.inputUrls.length === 0) {
      throw new Error('请提供搜索关键词或至少一个 URL。示例: --query "openclaw" 或 --url "https://www.bilibili.com/video/BV1..."');
    }
    if (!Number.isFinite(args.maxPages) || args.maxPages <= 0) {
      throw new Error('--max-pages 必须是大于 0 的整数');
    }
    if (!Number.isFinite(args.maxDepth) || args.maxDepth < 0) {
      throw new Error('--max-depth 必须是 >= 0 的整数');
    }
    if (!Number.isFinite(args.maxChars) || args.maxChars < 50) {
      throw new Error('--max-chars 必须是 >= 50 的整数');
    }
    if (!Number.isFinite(args.delayMs) || args.delayMs < 0) {
      throw new Error('--delay-ms 必须是 >= 0 的整数');
    }
    if (!Number.isFinite(args.commentPages) || args.commentPages < 0) {
      throw new Error('--comment-pages 必须是 >= 0 的整数');
    }
    if (!Number.isFinite(args.commentsPerPage) || args.commentsPerPage <= 0) {
      throw new Error('--comments-per-page 必须是 > 0 的整数');
    }
    if (!['0', '1', '2'].includes(String(args.commentSort))) {
      throw new Error('--comment-sort 仅支持 0/1/2');
    }
  }

  return args;
}

function printUsage() {
  const usage = [
    'openclaw-crawler.mjs 用法：',
    '  node openclaw-crawler.mjs --query "openclaw" --max-pages 20 --max-depth 1',
    '参数：',
    '  --query           搜索关键词（必须，除非使用 --url）',
    '  --url             直接抓取 URL（可重复；逗号分隔也可）',
    '  --max-pages       总抓取页数上限（默认 20）',
    '  --max-depth       最大抓取深度，0 表示只抓搜索到的列表页（默认 1）',
    '  --max-chars       每页保存的最大字符数（默认 12000）',
    '  --per-page        每次搜索返回条数上限（默认 5）',
    '  --delay-ms        请求间隔（默认 450ms）',
    '  --allow           指定允许域名，英文逗号分隔，例如 example.com,news.ycombinator.com',
    '  --include-subdomain 是否允许子域名',
    '  --out             输出目录（默认 crawl_output）',
    '  --no-comments     不抓评论',
    '  --comment-pages   单独抓取评论时的页数（默认 6）',
    '  --comments-per-page 单次请求评论数（默认 20）',
    '  --comment-sort    评论排序: 0-仅看热门,1-最新,2-按时间（默认 2）',
    '',
    '示例：',
    '  $env:FIRECRAWL_API_KEY="fc-xxx"; node openclaw-crawler.mjs --query "AI 开发" --max-pages 10 --max-depth 2',
    '  $env:FIRECRAWL_API_KEY="fc-xxx"; node openclaw-crawler.mjs --url "https://www.bilibili.com/video/BV1..." --comment-pages 10',
  ];
  console.log(usage.join('\n'));
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function resolveSearchItems(payload) {
  const candidates = [
    payload?.data,
    payload?.results,
    payload?.data?.results,
    payload?.data?.data,
    payload?.data?.web,
    payload?.web?.results,
  ];
  const rawItems = candidates.find((candidate) => Array.isArray(candidate));
  if (!Array.isArray(rawItems)) {
    return [];
  }

  const items = [];
  for (const entry of rawItems) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }
    const metadata =
      entry.metadata && typeof entry.metadata === 'object' ? entry.metadata : undefined;
    const url =
      (typeof entry.url === 'string' && entry.url) ||
      (typeof entry.sourceURL === 'string' && entry.sourceURL) ||
      (typeof entry.sourceUrl === 'string' && entry.sourceUrl) ||
      (typeof metadata?.sourceURL === 'string' && metadata.sourceURL) ||
      '';
    if (!url) {
      continue;
    }

    items.push({
      url,
      title:
        (typeof entry.title === 'string' && entry.title) ||
        (typeof metadata?.title === 'string' && metadata.title) ||
        '',
    });
  }
  return items;
}

async function firecrawlRequest(pathname, body) {
  const apiKey = process.env.FIRECRAWL_API_KEY;
  if (!apiKey) {
    throw new Error('缺少 FIRECRAWL_API_KEY。请先导出环境变量。');
  }

  const response = await fetch(`${FIRECRAWL_BASE_URL}${pathname}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
  });

  const text = await response.text();
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    throw new Error(`Firecrawl 返回非 JSON: ${text.slice(0, 180)}`);
  }

  if (!response.ok || payload?.success === false) {
    const detail =
      (typeof payload?.error === 'string' && payload.error) ||
      (typeof payload?.message === 'string' && payload.message) ||
      `${response.status} ${response.statusText}`;
    throw new Error(`Firecrawl API 错误: ${detail}`);
  }

  return payload;
}

async function firecrawlSearch(query, count) {
  const payload = await firecrawlRequest('/v2/search', {
    query,
    limit: count,
  });
  return resolveSearchItems(payload);
}

function parseScrapePayload(payload) {
  const data = payload?.data && typeof payload.data === 'object' ? payload.data : {};
  const text =
    typeof data.markdown === 'string'
      ? data.markdown
      : typeof data.content === 'string'
        ? data.content
        : typeof data.text === 'string'
          ? data.text
          : '';

  const title =
    data?.metadata && typeof data.metadata === 'object' && typeof data.metadata.title === 'string'
      ? data.metadata.title
      : '';

  return {
    title,
    text,
    finalUrl:
      (data.metadata && typeof data.metadata.sourceURL === 'string' && data.metadata.sourceURL) ||
      (typeof data.url === 'string' && data.url) ||
      '',
    status: typeof data.metadata?.statusCode === 'number' ? data.metadata.statusCode : undefined,
  };
}

async function firecrawlScrape(url) {
  const payload = await firecrawlRequest('/v2/scrape', {
    url,
    formats: ['markdown'],
    onlyMainContent: true,
    outputAs: 'markdown',
    timeout: 30,
  });
  return parseScrapePayload(payload);
}

function extractLinksFromText(text) {
  const links = new Set();

  const md = /\[[^\]]+\]\((https?:\/\/[^^\s)]+)\)/g;
  for (const match of text.matchAll(md)) {
    links.add(match[1]);
  }

  const raw = /https?:\/\/[^\s\]\)"'<>\n]+/g;
  for (const match of text.matchAll(raw)) {
    links.add(match[0]);
  }

  return [...links];
}

function normalizeDomain(raw) {
  return raw.toLowerCase().trim().replace(/^\./, '');
}

function shouldVisit(url, allowedDomains, includeSubdomain) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (allowedDomains.length === 0) {
      return true;
    }
    return allowedDomains.some((domain) => {
      if (includeSubdomain) {
        return host === domain || host.endsWith(`.${domain}`);
      }
      return host === domain;
    });
  } catch {
    return false;
  }
}

function truncateText(text, maxChars) {
  return text.length <= maxChars ? text : text.slice(0, maxChars);
}

function safeQuerySlug(query) {
  return query
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 40) || 'crawler';
}

function pruneText(text) {
  return String(text ?? '').replace(/\s+/g, ' ').trim();
}

function isBilibiliHost(hostname) {
  const host = hostname.toLowerCase();
  return (
    host === 'bilibili.com' ||
    host === 'www.bilibili.com' ||
    host === 'm.bilibili.com' ||
    host === 't.bilibili.com' ||
    host.endsWith('.bilibili.com')
  );
}

function extractBilibiliTarget(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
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

function isBilibiliApiOk(payload) {
  return payload && typeof payload === 'object' && payload.code === 0 && payload.data !== undefined;
}

async function requestJson(url) {
  const response = await fetch(url, {
    headers: {
      'User-Agent': DEFAULT_USER_AGENT,
      Accept: 'application/json,text/plain,*/*',
    },
  });

  const raw = await response.text();
  let payload = null;
  try {
    payload = JSON.parse(raw);
  } catch {
    payload = null;
  }

  return {
    ok: response.ok,
    status: response.status,
    statusText: response.statusText,
    payload,
    raw,
  };
}

function normalizeBilibiliReply(reply, depth) {
  if (!reply || typeof reply !== 'object') {
    return null;
  }

  const member = reply.member || {};
  const content = reply.content || {};
  const ctime = Number(reply.ctime);
  const createdAt = Number.isFinite(ctime) ? new Date(ctime * 1000).toISOString() : '';

  const childReplies = [];
  const nested = Array.isArray(reply.replies) ? reply.replies : [];
  for (const nestedItem of nested.slice(0, 3)) {
    const norm = normalizeBilibiliReply(nestedItem, depth + 1);
    if (norm) {
      childReplies.push(norm);
    }
  }

  return {
    user: typeof member.uname === 'string' ? member.uname : '',
    uid: typeof member.mid === 'number' || typeof member.mid === 'string' ? String(member.mid) : '',
    text: typeof content.message === 'string' ? content.message : typeof reply.content === 'string' ? reply.content : '',
    likes: Number(reply.like) || 0,
    repliesCount: Number(reply.rcount) || 0,
    createdAt,
    rpid: typeof reply.rpid === 'number' || typeof reply.rpid === 'string' ? String(reply.rpid) : '',
    level: depth,
    replies: childReplies,
  };
}

async function bilibiliResolveVideoMeta(target) {
  const params = new URLSearchParams();
  if (target.idType === 'bvid') {
    params.set('bvid', target.id);
  }
  if (target.idType === 'aid') {
    params.set('aid', target.id);
  }

  const url = `https://api.bilibili.com/x/web-interface/view?${params.toString()}`;
  const result = await requestJson(url);
  if (!result.ok) {
    throw new Error(`B站视频详情失败: HTTP ${result.status} ${result.statusText}`);
  }
  if (!isBilibiliApiOk(result.payload)) {
    const msg = typeof result.payload?.message === 'string' ? result.payload.message : '';
    throw new Error(`B站视频详情失败: code=${result.payload?.code} ${msg}`);
  }

  const data = result.payload.data;
  return {
    aid: String(data.aid || ''),
    bvid: String(data.bvid || target.id || ''),
    title: typeof data.title === 'string' ? data.title : '',
    desc: typeof data.desc === 'string' ? data.desc : '',
  };
}

async function bilibiliFetchReplyComments(oid, type, options) {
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

    const result = await requestJson(api);
    if (!result.ok) {
      return {
        ok: false,
        error: `B站评论接口失败: HTTP ${result.status} ${result.statusText}`,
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
        error: `B站评论接口失败: code=${result.payload?.code} ${msg}`,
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

    pagesFetched += 1;
    const count = Number.isFinite(Number(data?.page?.count)) ? Number(data.page.count) : null;
    if (Number.isFinite(count)) {
      total = count;
    }

    if (replies.length === 0) {
      break;
    }
    if (Number.isFinite(total) && comments.length >= total) {
      break;
    }
    if (replies.length < options.commentsPerPage) {
      break;
    }

    await wait(200);
  }

  return {
    ok: true,
    api: `https://api.bilibili.com/x/v2/reply?type=${type}&oid=${oid}`,
    comments,
    total: Number.isFinite(total) ? total : comments.length,
    pagesFetched,
  };
}

async function bilibiliFetchDynamicTitle(dynamicId) {
  const detailUrl = `https://api.bilibili.com/x/polymer/web-dynamic/v1/detail?id=${encodeURIComponent(
    dynamicId,
  )}&timezone_offset=-480&platform=web`;
  const result = await requestJson(detailUrl);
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

  if (typeof title === 'string' && title.trim()) {
    return title.trim();
  }

  return null;
}

async function extractBilibiliComments(url, args) {
  const target = extractBilibiliTarget(url);
  if (!target) {
    return null;
  }

  if (target.kind === 'video') {
    try {
      const meta = await bilibiliResolveVideoMeta(target);
      const reply = await bilibiliFetchReplyComments(meta.aid, 1, {
        commentPages: args.commentPages,
        commentsPerPage: args.commentsPerPage,
        commentSort: args.commentSort,
      });

      return {
        source: 'bilibili',
        kind: 'video',
        title: meta.title,
        targetId: { bvid: meta.bvid, aid: meta.aid },
        total: reply.total,
        pagesFetched: reply.pagesFetched,
        comments: reply.comments || [],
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
    const types = [17, 11, 1];
    let chosen = null;

    for (const t of types) {
      const reply = await bilibiliFetchReplyComments(target.id, t, {
        commentPages: args.commentPages,
        commentsPerPage: args.commentsPerPage,
        commentSort: args.commentSort,
      });
      if (!chosen || (reply.ok && (reply.comments || []).length > 0)) {
        chosen = { reply, type: t };
      }
      if (reply.ok && (reply.comments || []).length > 0) {
        break;
      }
    }

    const title = (await bilibiliFetchDynamicTitle(target.id)) || '';
    const used = chosen || {
      reply: {
        ok: false,
        api: `https://api.bilibili.com/x/v2/reply?type=17&oid=${target.id}`,
        comments: [],
        total: 0,
        pagesFetched: 0,
        error: '未返回评论数据',
      },
      type: 17,
    };

    return {
      source: 'bilibili',
      kind: 'dynamic',
      title,
      targetId: { dynamicId: target.id, type: used.type },
      total: used.reply.total,
      pagesFetched: used.reply.pagesFetched,
      comments: used.reply.comments || [],
      api: used.reply.api,
      success: used.reply.ok,
      error: used.reply.ok ? null : used.reply.error,
    };
  }

  return null;
}

function buildCommentSummaryLines(commentPack) {
  if (!commentPack) {
    return [];
  }

  const lines = [
    `  - 评论抓取：${commentPack.success ? '成功' : '失败'}`,
    `    - 来源：${commentPack.source}/${commentPack.kind}`,
    `    - 总数：${commentPack.total ?? commentPack.comments.length}，已抓取 ${commentPack.comments.length} 条`,
    `    - 接口：${commentPack.api}`,
  ];

  if (commentPack.error) {
    lines.push(`    - 错误：${commentPack.error}`);
  }

  const preview = commentPack.comments.slice(0, 3);
  if (preview.length > 0) {
    lines.push('    - 预览：');
    for (const c of preview) {
      const text = pruneText(c.text).slice(0, 70) || '[空]';
      lines.push(`      - ${c.user || '匿名用户'}：${text}`);
    }
  }

  return lines;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printUsage();
    return;
  }

  const allowedDomains = args.allowedDomains.map(normalizeDomain);

  const startItems = [];
  if (args.query) {
    startItems.push(...(await firecrawlSearch(args.query, args.perPage)));
  }
  for (const url of args.inputUrls) {
    if (url) {
      startItems.push({ url, title: '' });
    }
  }

  const initItems = [];
  const seenSeed = new Set();
  for (const item of startItems) {
    if (!item?.url || seenSeed.has(item.url)) {
      continue;
    }
    if (!shouldVisit(item.url, allowedDomains, args.includeSubdomain)) {
      continue;
    }
    seenSeed.add(item.url);
    initItems.push({
      url: item.url,
      depth: 0,
      from: args.query && item.url === startItems[0]?.url ? 'search' : 'seed',
    });
  }

  if (initItems.length === 0) {
    console.log('未找到可抓取的起始项，脚本结束。');
    return;
  }

  const queue = [...initItems];
  const seen = new Set();
  const results = [];

  while (queue.length > 0 && results.length < args.maxPages) {
    const job = queue.shift();
    if (seen.has(job.url)) {
      continue;
    }
    seen.add(job.url);

    console.log(`[抓取] ${job.url}`);
    try {
      const scraped = await firecrawlScrape(job.url);
      const rawText = scraped.text || '';
      const content = truncateText(rawText, args.maxChars);

      const commentPack = args.grabComments
        ? await extractBilibiliComments(scraped.finalUrl || job.url, args)
        : null;

      const record = {
        url: job.url,
        finalUrl: scraped.finalUrl || job.url,
        title: scraped.title || '',
        depth: job.depth,
        from: job.from,
        status: scraped.status,
        fetchedAt: new Date().toISOString(),
        chars: content.length,
        truncated: rawText.length > args.maxChars,
        text: content,
      };

      if (commentPack) {
        record.comments = commentPack;
      }

      results.push(record);

      if (job.depth < args.maxDepth && results.length < args.maxPages) {
        const links = extractLinksFromText(rawText);
        for (const link of links) {
          if (seen.has(link)) {
            continue;
          }
          if (!shouldVisit(link, allowedDomains, args.includeSubdomain)) {
            continue;
          }
          queue.push({ url: link, depth: job.depth + 1, from: job.url });
        }
      }
    } catch (error) {
      results.push({
        url: job.url,
        depth: job.depth,
        from: job.from,
        fetchedAt: new Date().toISOString(),
        error: error?.message || String(error),
      });
    }

    await wait(args.delayMs);
  }

  const safeQuery = safeQuerySlug(args.query);
  const timestamp = new Date().toISOString().replace(/[.:]/g, '-');
  const outDir = path.resolve(args.outputDir);
  const jsonPath = path.join(outDir, `${timestamp}-${safeQuery}-result.json`);
  const mdPath = path.join(outDir, `${timestamp}-${safeQuery}-result.md`);

  await mkdir(outDir, { recursive: true });
  await writeFile(
    jsonPath,
    JSON.stringify(
      {
        query: args.query,
        startedAt: new Date().toISOString(),
        maxPages: args.maxPages,
        maxDepth: args.maxDepth,
        total: results.length,
        items: results,
      },
      null,
      2,
    ),
  );

  const mdLines = [`# 爬虫结果：${args.query || args.inputUrls.join(', ')}`, `抓取页数：${results.length}`, ''];
  for (const item of results) {
    mdLines.push(`- [${item.title || item.url}](${item.url})`);
    if (item.error) {
      mdLines.push(`  - 错误：${item.error}`);
    } else {
      mdLines.push(`  - 深度：${item.depth}, 字符数：${item.chars}`);
      if (item.finalUrl && item.finalUrl !== item.url) {
        mdLines.push(`  - 重定向到：${item.finalUrl}`);
      }
      mdLines.push(`  - 预览：${pruneText(item.text || '').slice(0, 120)}...`);
      if (item.comments) {
        mdLines.push(...buildCommentSummaryLines(item.comments));
      }
    }
    mdLines.push('');
  }

  await writeFile(mdPath, `${mdLines.join('\n')}\n`);
  console.log(`完成。结果文件：\n${jsonPath}\n${mdPath}`);
}

main().catch((err) => {
  console.error(`执行失败: ${err?.message || err}`);
  process.exitCode = 1;
});
