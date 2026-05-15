#!/usr/bin/env node
// openclaw-crawler.mjs
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';
const USER_AGENTS = [
  DEFAULT_USER_AGENT,
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36 Edg/123.0.0.0',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
];

const BILI_COMMENT_TYPES_VIDEO = [1];
const BILI_COMMENT_TYPES_DYNAMIC = [17, 11, 1];
const BILI_DEFAULT_COMMENT_RETRIES = 3;
const BILI_DEFAULT_COMMENT_RETRY_DELAY_MS = 800;
const REDDIT_COMMENT_DEPTH_LIMIT = 6;
const REQUEST_RETRY_STATUS = new Set([408, 429, 500, 502, 503, 504]);
const DEFAULT_REQUEST_TIMEOUT_MS = 20000;
const MAX_RETRY_DELAY_MS = 10000;
const DEEPSEEK_API_URL = (process.env.DEEPSEEK_BASE_URL ?? 'https://api.deepseek.com/v1/chat/completions').replace(/\/$/, '');
const DEEPSEEK_MODEL = process.env.DEEPSEEK_MODEL ?? 'deepseek-chat';
const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY ?? '';
const DUCKDUCKGO_SEARCH_BASE = (process.env.DUCKDUCKGO_SEARCH_BASE ?? 'https://duckduckgo.com').replace(/\\/$/, '');
const UNIVERSAL_MIN_SCORE = Number(process.env.UNIVERSAL_MIN_SCORE ?? '0.55');
const UNIVERSAL_MAX_CONTENT_CHARS = Number(process.env.UNIVERSAL_MAX_CONTENT_CHARS ?? '12000');
const UNIVERSAL_SKELETON_FILE = path.resolve(process.env.UNIVERSAL_SKELETON_FILE ?? 'universal-skeletons.json');
const DEFAULT_UNIVERSAL_SKELETON = {
  titlePatterns: [
    '<meta[^>]+property=["\\\']og:title["\\\'][^>]+content=["\\\']([^"\\\']+)',
    '<meta[^>]+name=["\\\']twitter:title["\\\'][^>]+content=["\\\']([^"\\\']+)',
    '<meta[^>]+name=["\\\']title["\\\'][^>]+content=["\\\']([^"\\\']+)',
    '<title>([^<]+)</title>',
  ],
  contentPatterns: [
    '<article[\\s\\S]*?</article>',
    '<main[\\s\\S]*?</main>',
    '<section[^>]+aria-label=["\\\']main["\\\'][\\s\\S]*?</section>',
    '<div[^>]+class=["\\\']?[^"\'<>]*?(?:post|article|content)[^"\'<>]*["\\\']?[\\s\\S]*?</div>',
    '<meta[^>]+name=["\\\']description["\\\'][^>]+content=["\\\']([^"\\\']+)',
    '<meta[^>]+property=["\\\']og:description["\\\'][^>]+content=["\\\']([^"\\\']+)',
  ],
  authorPatterns: [
    'author["\\\']?\\s*:\\s*["\\\']([^"\\\']+)',
    '<meta[^>]+name=["\\\']author["\\\'][^>]+content=["\\\']([^"\\\']+)',
    '<span[^>]*class=["\\\'][^"\'<>]*author[^"\'<>]*["\\\'][^>]*>([^<]+)</span>',
    '<a[^>]*rel=["\\\']author["\\\'][^>]*>([^<]+)</a>',
  ],
  publishedPatterns: [
    '\"datePublished\"\\s*:\\s*\"([^\"]+)\"',
    '\"dateCreated\"\\s*:\\s*\"([^\"]+)\"',
    '<time[^>]+datetime=["\\\']([^"\\\']+)',
    '<meta[^>]+property=["\\\']article:published_time["\\\'][^>]+content=["\\\']([^"\\\']+)',
  ],
  score: 0.45,
};

function parseArgs(argv) {
  const args = {
    query: '',
    inputUrls: [],
    maxPages: 20,
    maxDepth: 1,
    maxChars: 12000,
    perPage: 5,
    delayMs: 450,
    requestTimeoutMs: DEFAULT_REQUEST_TIMEOUT_MS,
    allowedDomains: [],
    includeSubdomain: false,
    outputDir: 'crawl_output',
    help: false,
    mode: 'default',
    onlyComments: false,
    urlFiles: [],
    grabComments: true,
    commentPages: 6,
    commentsPerPage: 20,
    commentSort: '2',
    commentRetries: BILI_DEFAULT_COMMENT_RETRIES,
    commentRetryDelayMs: BILI_DEFAULT_COMMENT_RETRY_DELAY_MS,
    dedupeComments: true,
    userAgent: process.env.CRAWLER_USER_AGENT || DEFAULT_USER_AGENT,
    useDeepSeekFallback: true,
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
    } else if (arg === '--timeout-ms') {
      args.requestTimeoutMs = Number.parseInt(argv[++i] ?? `${args.requestTimeoutMs}`, 10);
    } else if (arg === '--comment-pages') {
      args.commentPages = Number.parseInt(argv[++i] ?? `${args.commentPages}`, 10);
    } else if (arg === '--comment-retries') {
      args.commentRetries = Number.parseInt(argv[++i] ?? `${args.commentRetries}`, 10);
    } else if (arg === '--comment-retry-delay-ms') {
      args.commentRetryDelayMs = Number.parseInt(argv[++i] ?? `${args.commentRetryDelayMs}`, 10);
    } else if (arg === '--comments-per-page') {
      args.commentsPerPage = Number.parseInt(argv[++i] ?? `${args.commentsPerPage}`, 10);
    } else if (arg === '--comment-sort') {
      args.commentSort = argv[++i] ?? args.commentSort;
    } else if (arg === '--mode') {
      args.mode = (argv[++i] ?? args.mode).toLowerCase();
    } else if (arg === '--ua') {
      args.userAgent = argv[++i] ?? args.userAgent;
    } else if (arg === '--url-file') {
      const filePath = argv[++i] ?? '';
      if (filePath) {
        args.urlFiles.push(filePath);
      }
    } else if (arg === '--only-comments') {
      args.onlyComments = true;
    } else if (arg === '--allow') {
      args.allowedDomains = (argv[++i] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    } else if (arg === '--include-subdomain') {
      args.includeSubdomain = true;
    } else if (arg === '--out') {
      args.outputDir = argv[++i] ?? args.outputDir;
    } else if (arg === '--help' || arg === '-h') {
      args.help = true;
    } else if (arg === '--no-comments') {
      args.grabComments = false;
    } else if (arg === '--no-dedupe-comments') {
      args.dedupeComments = false;
    } else if (arg === '--no-deepseek') {
      args.useDeepSeekFallback = false;
    } else if (!arg.startsWith('--') && !args.query) {
      args.query = arg;
    } else {
      throw new Error(`未知参数: ${arg}`);
    }
  }

  if (args.query) {
    args.query = args.query.trim();
  }

  if (!args.help) {
    if (!args.query && args.inputUrls.length === 0 && args.urlFiles.length === 0) {
      throw new Error(
        '必须提供抓取入口：使用 --query "关键词" 或 --url "https://..."（可重复使用）。例如: --query "openclaw" --url "https://www.bilibili.com/video/BV1..."',
      );
    }
    if (!['default', 'bilibili-comment', 'universal', 'hybrid'].includes(args.mode)) {
      throw new Error('--mode 仅支持: default / bilibili-comment / universal / hybrid');
    }
    if (!Number.isFinite(args.maxPages) || args.maxPages <= 0) {
      throw new Error('--max-pages 必须是正整数，且 > 0');
    }
    if (!Number.isFinite(args.maxDepth) || args.maxDepth < 0) {
      throw new Error('--max-depth 必须是整数，且 >= 0');
    }
    if (!Number.isFinite(args.maxChars) || args.maxChars < 50) {
      throw new Error('--max-chars 必须是数字，且 >= 50');
    }
    if (!Number.isFinite(args.delayMs) || args.delayMs < 0) {
      throw new Error('--delay-ms 必须是数字，且 >= 0');
    }
    if (!Number.isFinite(args.requestTimeoutMs) || args.requestTimeoutMs <= 0) {
      throw new Error('--timeout-ms 必须是数字，且 > 0');
    }
    if (!Number.isFinite(args.commentRetries) || args.commentRetries < 0) {
      throw new Error('--comment-retries 必须是整数，且 >= 0');
    }
    if (!Number.isFinite(args.commentRetryDelayMs) || args.commentRetryDelayMs < 0) {
      throw new Error('--comment-retry-delay-ms 必须是数字，且 >= 0');
    }
    if (!Number.isFinite(args.commentPages) || args.commentPages < 0) {
      throw new Error('--comment-pages 必须是整数，且 >= 0');
    }
    if (!Number.isFinite(args.commentsPerPage) || args.commentsPerPage <= 0) {
      throw new Error('--comments-per-page 必须是整数，且 > 0');
    }
    if (!['0', '1', '2'].includes(String(args.commentSort))) {
      throw new Error('--comment-sort 仅支持 0/1/2');
    }
  }

  return args;
}

function printUsage() {
  const usage = [
    'openclaw-crawler 使用说明:',
    '  node openclaw-crawler.mjs --query "openclaw" --max-pages 20 --max-depth 1',
    '参数:',
    '  --query                 关键词搜索（可替代 --url）',
    '  --url                   一个或多个抓取入口（逗号分隔）',
    '  --url-file              从文本文件加载 URL，每行一个',
    '  --max-pages             最多抓取页面数量，默认 20',
    '  --max-depth             抓取深度，默认 1',
    '  --max-chars             文本截断长度上限，默认 12000',
    '  --per-page              每页搜索结果数量，默认 5',
    '  --delay-ms              抓取间隔，默认 450ms',
    '  --timeout-ms            请求超时，默认 20000ms',
    '  --ua                    指定 User-Agent',
    '  --allow                 允许抓取的域名（英文逗号分隔）',
    '  --include-subdomain     允许抓取子域名',
    '  --out                   输出目录，默认 crawl_output',
    '  --mode                  default / universal / hybrid（默认）; bilibili-comment（仅评论）',
    '  --only-comments         只抓评论，不抓正文',
    '  --no-dedupe-comments    不去重重复评论',
    '  --no-comments           不抓任何评论',
    '  --comment-pages         每个目标最大抓取评论页数，默认 6',
    '  --comments-per-page     每页抓取评论数量，默认 20',
    '  --comment-sort          评论排序：0=hot, 1=new, 2=top',
    '  --comment-retries        每次评论请求重试次数，默认 3',
    '  --comment-retry-delay-ms 每次重试延迟，默认 800ms',
    '  --no-deepseek           关闭 DeepSeek 骨架自动学习',
    '',
    '示例:',
    '  node openclaw-crawler.mjs --query "AI 新闻" --max-pages 10 --max-depth 2',
    '  node openclaw-crawler.mjs --url "https://www.bilibili.com/video/BV1..." --comment-pages 10',
    '  node openclaw-crawler.mjs --url "https://www.reddit.com/r/news/comments/..."',
    '  node openclaw-crawler.mjs --url "https://m.weibo.cn/detail/..."',
  ];
  console.log(usage.join('\n'));
}
function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sanitizeHtmlText(rawHtml) {
  return sanitizeText(rawHtml);
}

function decodeDuckDuckGoSearchUrl(rawUrl) {
  if (!rawUrl) {
    return '';
  }

  const candidate = String(rawUrl).trim();
  if (!candidate) {
    return '';
  }

  if (!candidate.startsWith('/')) {
    return candidate;
  }

  try {
    const parsed = new URL(`${DUCKDUCKGO_SEARCH_BASE}${candidate}`);
    if (!parsed.pathname.startsWith('/l/')) {
      return '';
    }
    const target = parsed.searchParams.get('uddg');
    if (!target) {
      return '';
    }
    return decodeURIComponent(target);
  } catch {
    return '';
  }
}

function parseDuckDuckGoSearchResults(html, limit) {
  const source = String(html || '');
  const results = [];
  const seen = new Set();
  const pattern = /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g;

  for (const match of source.matchAll(pattern)) {
    const rawUrl = decodeDuckDuckGoSearchUrl(match[1] || '');
    if (!rawUrl.startsWith('http://') && !rawUrl.startsWith('https://')) {
      continue;
    }
    if (seen.has(rawUrl)) {
      continue;
    }
    seen.add(rawUrl);

    const rawTitle = match[2] || '';
    const title = sanitizeHtmlText(rawTitle).slice(0, 200);
    results.push({
      url: rawUrl,
      title: title || rawUrl,
    });

    if (results.length >= limit) {
      break;
    }
  }

  return results;
}

async function searchSeedByDuckduckgo(query, count = 5) {
  const keyword = String(query || '').trim();
  if (!keyword) {
    return [];
  }

  const maxCount = Number.isFinite(Number(count)) ? Math.max(1, Number(count)) : 5;
  const result = await requestUniversalHtml(`${DUCKDUCKGO_SEARCH_BASE}/html/?q=${encodeURIComponent(keyword)}&s=0`, {
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
    timeoutMs: DEFAULT_REQUEST_TIMEOUT_MS,
    retries: 2,
    retryDelayMs: 600,
  });

  if (!result.ok) {
    throw new Error(`DuckDuckGo search failed: ${result.statusText || result.error || 'unknown'}`);
  }

  const items = parseDuckDuckGoSearchResults(result.raw, maxCount);
  return items;
}
function extractLinksFromText(text) {
  const links = new Set();

  const md = /\[[^\]]+\]\((https?:\/\/[^\s)]+)\)/g;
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

function sanitizeText(input) {
  if (typeof input !== 'string') {
    return '';
  }
  return input
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number.parseInt(code, 10);
      return Number.isFinite(n) ? String.fromCharCode(n) : '';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function getUrlSkeletonKey(rawUrl) {
  try {
    const { hostname } = new URL(rawUrl);
    return hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

function normalizeRegexPattern(raw) {
  if (typeof raw !== 'string') {
    return null;
  }
  const pattern = raw.trim();
  return pattern || null;
}

function toArrayOfPatterns(value) {
  if (!Array.isArray(value)) {
    return [];
  }
  const out = [];
  for (const item of value) {
    const normalized = normalizeRegexPattern(item);
    if (!normalized) {
      continue;
    }
    out.push(normalized);
  }
  return [...new Set(out)];
}

function parseStringOrJson(rawText) {
  if (typeof rawText !== 'string') {
    return null;
  }

  const cleaned = rawText
    .replace(/```json/gim, '')
    .replace(/```/g, '')
    .trim();
  const left = cleaned.indexOf('{');
  const right = cleaned.lastIndexOf('}');
  if (left === -1 || right === -1 || right <= left) {
    return null;
  }

  try {
    return JSON.parse(cleaned.slice(left, right + 1));
  } catch {
    return null;
  }
}

function coerceSkeleton(rawSkeleton) {
  if (!rawSkeleton || typeof rawSkeleton !== 'object') {
    return null;
  }

  const skeleton = {
    titlePatterns: toArrayOfPatterns(rawSkeleton.titlePatterns).slice(0, 10),
    contentPatterns: toArrayOfPatterns(rawSkeleton.contentPatterns).slice(0, 10),
    authorPatterns: toArrayOfPatterns(rawSkeleton.authorPatterns).slice(0, 10),
    publishedPatterns: toArrayOfPatterns(rawSkeleton.publishedPatterns).slice(0, 10),
    score: Number.isFinite(Number(rawSkeleton.score))
      ? Math.max(0, Math.min(1, Number(rawSkeleton.score)))
      : DEFAULT_UNIVERSAL_SKELETON.score,
  };

  if (skeleton.titlePatterns.length === 0) {
    skeleton.titlePatterns = [...DEFAULT_UNIVERSAL_SKELETON.titlePatterns];
  }
  if (skeleton.contentPatterns.length === 0) {
    skeleton.contentPatterns = [...DEFAULT_UNIVERSAL_SKELETON.contentPatterns];
  }
  if (skeleton.authorPatterns.length === 0) {
    skeleton.authorPatterns = [...DEFAULT_UNIVERSAL_SKELETON.authorPatterns];
  }
  if (skeleton.publishedPatterns.length === 0) {
    skeleton.publishedPatterns = [...DEFAULT_UNIVERSAL_SKELETON.publishedPatterns];
  }

  return skeleton;
}

async function loadUniversalSkeletonCatalog() {
  try {
    const raw = await readFile(UNIVERSAL_SKELETON_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    const entries = parsed?.entries && typeof parsed.entries === 'object' ? parsed.entries : {};
    if (!entries || typeof entries !== 'object') {
      return { version: 1, entries: {} };
    }
    return {
      version: Number(parsed.version) || 1,
      entries,
    };
  } catch (error) {
    if (error?.code === 'ENOENT') {
      return { version: 1, entries: {} };
    }
    return { version: 1, entries: {} };
  }
}

async function saveUniversalSkeletonCatalog(catalog) {
  const payload = {
    version: catalog?.version || 1,
    updatedAt: new Date().toISOString(),
    entries: catalog?.entries || {},
  };
  await writeFile(UNIVERSAL_SKELETON_FILE, JSON.stringify(payload, null, 2), 'utf8');
}

function selectByPatterns(html, patterns, { limit = 1 } = {}) {
  const source = String(html || '');
  const matched = [];

  for (const pattern of patterns) {
    let regex;
    try {
      regex = new RegExp(pattern, 'is');
    } catch {
      continue;
    }

    const all = [];
    if (limit === 1) {
      const hit = source.match(regex);
      if (hit && (hit[0] || hit[1])) {
        matched.push(hit[1] ? hit[1] : hit[0]);
      }
    } else {
      for (const hit of source.matchAll(regex)) {
        if (hit && (hit[1] || hit[0])) {
          all.push(hit[1] ? hit[1] : hit[0]);
          if (all.length >= limit) {
            break;
          }
        }
      }
      matched.push(...all);
    }

    if (matched.length > 0) {
      break;
    }
  }

  return matched[0] || '';
}

function extractUniversalBySkeleton(html, skeleton) {
  const source = String(html || '');
  const title = sanitizeText(selectByPatterns(source, skeleton?.titlePatterns || []));
  const contentRaw = selectByPatterns(source, skeleton?.contentPatterns || [], { limit: 1 });
  const content = sanitizeText(contentRaw) || sanitizeText(source);
  const author = sanitizeText(selectByPatterns(source, skeleton?.authorPatterns || []));
  const publishedAtRaw = selectByPatterns(source, skeleton?.publishedPatterns || []);
  const publishedAt = sanitizeText(publishedAtRaw);

  return {
    title,
    content,
    author,
    publishedAt,
  };
}

function universalQualityScore({ title, content }) {
  let score = 0;
  if (typeof title === 'string' && title.trim()) {
    score += 0.2;
  }
  if (typeof content === 'string') {
    const len = content.trim().length;
    if (len > 120) {
      score += 0.5;
    } else {
      score += len / 240;
    }
    if (len >= 600) {
      score += 0.15;
    }
    const ratio = len / Math.max(1, content.replace(/\s+/g, '').length);
    if (ratio > 0.2) {
      score += 0.15;
    }
  }

  return Math.max(0, Math.min(1, score));
}

async function requestUniversalHtml(url, options = {}) {
  const {
    headers = {},
    retries = 2,
    retryDelayMs = 600,
    timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
    userAgent,
  } = options;

  const mergedHeaders = {
    'User-Agent': pickUserAgent(userAgent),
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9,zh-CN;q=0.8',
    ...headers,
  };

  let lastError = '';
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: mergedHeaders,
        signal: AbortSignal.timeout(timeoutMs),
        redirect: 'follow',
      });
      const raw = await response.text();

      if (!response.ok) {
        lastError = `${response.status} ${response.statusText}`;
        if (attempt < retries && (response.status === 429 || response.status >= 500)) {
          await wait(resolveRetryDelay(response.status, attempt, retryDelayMs));
          continue;
        }
        return {
          ok: false,
          error: lastError,
          status: response.status,
          statusText: response.statusText,
          raw,
          finalUrl: response.url,
        };
      }

      return {
        ok: true,
        status: response.status,
        statusText: response.statusText,
        raw,
        finalUrl: response.url,
      };
    } catch (error) {
      lastError = error?.message || String(error);
      if (attempt < retries) {
        await wait(resolveRetryDelay(0, attempt, retryDelayMs));
        continue;
      }
      return { ok: false, status: 0, statusText: lastError, raw: '', finalUrl: url, error: lastError };
    }
  }

  return { ok: false, status: 0, statusText: lastError || 'unknown', raw: '', finalUrl: url };
}

async function inferSkeletonByDeepSeek(url, sampleText) {
  if (!DEEPSEEK_API_KEY) {
    return null;
  }

  const body = {
    model: DEEPSEEK_MODEL,
    temperature: 0.1,
    max_tokens: 1200,
    messages: [
      {
        role: 'system',
        content:
          'You are a web extractor assistant. Return only strict JSON without markdown. Keys: titlePatterns, contentPatterns, authorPatterns, publishedPatterns, score. Patterns are JavaScript regular expressions that capture target fields from page HTML (group 1 should be captured content).',
      },
      {
        role: 'user',
        content: `Analyze this HTML and return extractor regexes for this page:
URL: ${url}
HTML sample (trimmed):
${sampleText}`,
      },
    ],
  };

  const response = await fetch(DEEPSEEK_API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${DEEPSEEK_API_KEY}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
  });

  const text = await response.text();
  if (!response.ok) {
    throw new Error(`DeepSeek API error: ${response.status} ${response.statusText}`);
  }

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = null;
  }

  const content =
    (parsed?.choices?.[0]?.message?.content && typeof parsed.choices[0].message.content === 'string'
      ? parsed.choices[0].message.content
      : '') ||
    (typeof parsed?.content === 'string' ? parsed.content : '');
  const candidate = parseStringOrJson(content);
  const skeleton = coerceSkeleton(candidate);
  return skeleton;
}

function pickUserAgent(preferred) {
  if (typeof preferred === 'string' && preferred.trim()) {
    return preferred.trim();
  }
  const index = Math.floor(Math.random() * USER_AGENTS.length);
  return USER_AGENTS[index];
}

function resolveRetryDelay(status, attempt, retryDelayMs) {
  const exponential = retryDelayMs * 2 ** attempt;
  const jitter = Math.floor(Math.random() * Math.min(250, retryDelayMs));
  const capped = Math.min(MAX_RETRY_DELAY_MS, exponential + jitter);
  if (status === 429 && retryDelayMs < 1000) {
    return Math.max(capped, 1000);
  }
  return capped;
}

function parseRetryAfter(headerValue) {
  if (!headerValue) {
    return null;
  }
  const asNumber = Number(headerValue);
  if (Number.isFinite(asNumber) && asNumber > 0) {
    return asNumber * 1000;
  }
  const asDate = Date.parse(headerValue);
  if (Number.isFinite(asDate)) {
    return Math.max(0, asDate - Date.now());
  }
  return null;
}

function dedupeComments(comments) {
  if (!Array.isArray(comments)) {
    return comments;
  }
  const seen = new Set();
  const output = [];
  for (let i = 0; i < comments.length; i += 1) {
    const c = comments[i];
    if (!c || typeof c !== 'object') {
      output.push(c);
      continue;
    }
    const key =
      c.id !== undefined
        ? `id:${String(c.id)}`
        : c.cid !== undefined
          ? `cid:${String(c.cid)}`
          : c.comment_id !== undefined
            ? `comment_id:${String(c.comment_id)}`
            : `${c.user || ''}|${c.createdAt || c.time || ''}|${String(c.text || '').slice(0, 120)}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    output.push(c);
  }
  return output;
}

async function loadUrlList(filePath) {
  const raw = await readFile(filePath, 'utf8');
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));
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

function isRedditHost(hostname) {
  const host = hostname.toLowerCase();
  return (
    host === 'reddit.com' ||
    host === 'www.reddit.com' ||
    host === 'old.reddit.com' ||
    host === 'redd.it' ||
    host.endsWith('.reddit.com')
  );
}

function isWeiboHost(hostname) {
  const host = hostname.toLowerCase();
  return (
    host === 'weibo.com' ||
    host === 'www.weibo.com' ||
    host === 'm.weibo.cn' ||
    host === 'weibo.cn' ||
    host.endsWith('.weibo.cn')
  );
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

function buildWeiboHeaders(userAgent) {
  return {
    'User-Agent': pickUserAgent(userAgent),
    Accept: 'application/json, text/plain, */*',
    'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
    Referer: 'https://m.weibo.cn/',
  };
}

function isBilibiliApiOk(payload) {
  return payload && typeof payload === 'object' && payload.code === 0 && payload.data !== undefined;
}

async function requestJson(url, options = {}) {
  const {
    headers = {},
    retries = 0,
    retryDelayMs = 500,
    timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
    requestUserAgent,
  } = options;
  const mergedHeaders = {
    'User-Agent': pickUserAgent(requestUserAgent),
    Accept: 'application/json,text/plain,*/*',
    ...headers,
  };

  let lastPayload = null;
  let lastRaw = '';
  let lastStatusText = '';

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const response = await fetch(url, { headers: mergedHeaders, signal: AbortSignal.timeout(timeoutMs) });
      lastRaw = await response.text();
      try {
        lastPayload = JSON.parse(lastRaw);
      } catch {
        lastPayload = null;
      }
      lastStatusText = response.statusText;

      if (!response.ok) {
        if (REQUEST_RETRY_STATUS.has(response.status) && attempt < retries) {
          const retryAfter = parseRetryAfter(response.headers.get('retry-after'));
          const delayMs =
            retryAfter != null
              ? Math.min(MAX_RETRY_DELAY_MS, retryAfter)
              : resolveRetryDelay(response.status, attempt, retryDelayMs);
          await wait(delayMs);
          continue;
        }

        return {
          ok: false,
          status: response.status,
          statusText: response.statusText,
          payload: lastPayload,
          raw: lastRaw,
        };
      }

      return {
        ok: true,
        status: response.status,
        statusText: response.statusText,
        payload: lastPayload,
        raw: lastRaw,
      };
    } catch (error) {
      lastStatusText = error?.message || String(error);
      if (attempt < retries) {
        await wait(resolveRetryDelay(0, attempt, retryDelayMs));
        continue;
      }
      return {
        ok: false,
        status: 0,
        statusText: lastStatusText,
        payload: lastPayload,
        raw: lastRaw,
      };
    }
  }

  return {
    ok: false,
    status: 0,
    statusText: lastStatusText || 'unknown error',
    payload: lastPayload,
    raw: lastRaw,
  };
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

function extractRedditTarget(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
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

function extractWeiboTarget(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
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

function normalizeBilibiliReply(reply, depth) {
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
    level: depth,
    replies: nestedReplies,
  };
}

function normalizeRedditComment(comment, depth) {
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
    level: depth,
    replies,
  };
}

function normalizeWeiboComment(comment, depth) {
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
    level: depth,
    replies,
  };
}

async function bilibiliResolveVideoMeta(target, options = {}) {
  const params = new URLSearchParams();
  if (target.idType === 'bvid') {
    params.set('bvid', target.id);
  }
  if (target.idType === 'aid') {
    params.set('aid', target.id);
  }

  const url = `https://api.bilibili.com/x/web-interface/view?${params.toString()}`;
  const result = await requestJson(url, {
    headers: buildBilibiliHeaders(options.userAgent),
    retries: BILI_DEFAULT_COMMENT_RETRIES,
    retryDelayMs: BILI_DEFAULT_COMMENT_RETRY_DELAY_MS,
    timeoutMs: options.requestTimeoutMs || DEFAULT_REQUEST_TIMEOUT_MS,
  });
  if (!result.ok) {
    throw new Error(`Bilibili 视频元数据请求失败 HTTP ${result.status} ${result.statusText}`);
  }
  if (!isBilibiliApiOk(result.payload)) {
    const msg = typeof result.payload?.message === 'string' ? result.payload.message : '';
    throw new Error(`Bilibili 视频元数据接口返回异常 code=${result.payload?.code} ${msg}`);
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
    const result = await requestJson(api, {
      headers: buildBilibiliHeaders(options.userAgent),
      retries: options.commentRetries,
      retryDelayMs: options.commentRetryDelayMs,
      timeoutMs: options.requestTimeoutMs,
    });
    pagesFetched = page;

    if (!result.ok) {
      return {
        ok: false,
        error: `Bilibili 评论接口请求失败 HTTP ${result.status} ${result.statusText}`,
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
        error: `Bilibili 评论接口返回异常 code=${result.payload?.code} ${msg}`,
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
      await wait(200);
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

async function bilibiliFetchDynamicTitle(dynamicId, options = {}) {
  const detailUrl = `https://api.bilibili.com/x/polymer/web-dynamic/v1/detail?id=${encodeURIComponent(
    dynamicId,
  )}&timezone_offset=-480&platform=web`;
  const result = await requestJson(detailUrl, {
    headers: buildBilibiliHeaders(options.userAgent),
    retries: BILI_DEFAULT_COMMENT_RETRIES,
    retryDelayMs: BILI_DEFAULT_COMMENT_RETRY_DELAY_MS,
    timeoutMs: options.requestTimeoutMs || DEFAULT_REQUEST_TIMEOUT_MS,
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

async function extractBilibiliComments(url, args) {
  const target = extractBilibiliTarget(url);
  if (!target) {
    return null;
  }

  const fetchOptions = {
    commentPages: args.commentPages,
    commentsPerPage: args.commentsPerPage,
    commentSort: args.commentSort,
    commentRetries: args.commentRetries,
    commentRetryDelayMs: args.commentRetryDelayMs,
    requestTimeoutMs: args.requestTimeoutMs,
    userAgent: args.userAgent,
  };

  if (target.kind === 'video') {
    try {
      const meta = await bilibiliResolveVideoMeta(target, fetchOptions);
      const reply = await bilibiliFetchReplyComments(meta.aid, BILI_COMMENT_TYPES_VIDEO[0], fetchOptions);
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
      const reply = await bilibiliFetchReplyComments(target.id, type, fetchOptions);
      if (!chosen || (reply.ok && (reply.comments || []).length > 0)) {
        chosen = { reply, type };
      }
      if (reply.ok && (reply.comments || []).length > 0) {
        break;
      }
    }

    const title = (await bilibiliFetchDynamicTitle(target.id, fetchOptions)) || '';
    const used = chosen || {
      reply: {
        ok: false,
        api: `https://api.bilibili.com/x/v2/reply?type=${BILI_COMMENT_TYPES_DYNAMIC[0]}&oid=${target.id}`,
        comments: [],
        total: 0,
        pagesFetched: 0,
        error: '未命中动态评论可用类型',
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

function mapRedditSort(sortValue) {
  if (String(sortValue) === '0') {
    return 'hot';
  }
  if (String(sortValue) === '1') {
    return 'new';
  }
  return 'top';
}

async function redditFetchComments(target, args) {
  const comments = [];
  let pagesFetched = 0;
  let after = '';
  let total = 0;
  let title = '';
  const hostPaths = target.subreddit
    ? [
        `https://www.reddit.com/r/${encodeURIComponent(target.subreddit)}/comments/${encodeURIComponent(target.id)}.json`,
        `https://old.reddit.com/r/${encodeURIComponent(target.subreddit)}/comments/${encodeURIComponent(target.id)}.json`,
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
      result = await requestJson(endpoint, {
        headers: buildRedditHeaders(target, args.userAgent),
        retries: args.commentRetries,
        retryDelayMs: args.commentRetryDelayMs,
        timeoutMs: args.requestTimeoutMs,
        requestUserAgent: args.userAgent,
      });

      if (result.ok) {
        break;
      }
    }

    pagesFetched = page;

    if (!result?.ok) {
      return {
        ok: false,
        error: `Reddit 评论请求失败 HTTP ${result?.status} ${result?.statusText}`,
        api: endpoint,
        comments: comments,
        total,
        pagesFetched,
      };
    }

    if (!Array.isArray(result.payload) || result.payload.length < 2) {
      return {
        ok: false,
        error: 'Reddit 响应格式不符合预期',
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
      await wait(250);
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

async function extractRedditComments(url, args) {
  const target = extractRedditTarget(url);
  if (!target) {
    return null;
  }

  const result = await redditFetchComments(target, args);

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

async function weiboFetchComments(target, args) {
  const comments = [];
  let pagesFetched = 0;
  let cursor = '';
  let total = 0;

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
      const current = await requestJson(endpoint, {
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
        error: `Weibo 评论抓取失败（第 ${page} 页）`,
        api: chosenApi,
        comments: comments,
        total,
        pagesFetched,
      };
    }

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
      await wait(500);
    }
  }

  const totalNumber = Number(result?.payload?.data?.total_number);
  if (Number.isFinite(totalNumber)) {
    total = totalNumber;
  }

  return {
    ok: true,
    comments,
    total: Number.isFinite(total) ? total : comments.length,
    pagesFetched,
    api: result?.api || '',
  };
}

async function extractWeiboComments(url, args) {
  const target = extractWeiboTarget(url);
  if (!target) {
    return null;
  }

  const result = await weiboFetchComments(target, args);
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

async function extractWithUniversalEngine(rawUrl, args, catalog, touchedSkeletons) {
  const skeletonKey = getUrlSkeletonKey(rawUrl);
  if (!skeletonKey) {
    throw new Error(`Invalid URL for universal extraction: ${rawUrl}`);
  }

  const key = `host:${skeletonKey}`;
  const existing = (catalog?.entries?.[key] && typeof catalog.entries[key] === 'object'
    ? catalog.entries[key]
    : null) || {};

  const finalSkeleton = coerceSkeleton({
    titlePatterns: [...toArrayOfPatterns(existing.titlePatterns), ...DEFAULT_UNIVERSAL_SKELETON.titlePatterns],
    contentPatterns: [...toArrayOfPatterns(existing.contentPatterns), ...DEFAULT_UNIVERSAL_SKELETON.contentPatterns],
    authorPatterns: [...toArrayOfPatterns(existing.authorPatterns), ...DEFAULT_UNIVERSAL_SKELETON.authorPatterns],
    publishedPatterns: [
      ...toArrayOfPatterns(existing.publishedPatterns),
      ...DEFAULT_UNIVERSAL_SKELETON.publishedPatterns,
    ],
    score: Number.isFinite(Number(existing.score)) ? Number(existing.score) : DEFAULT_UNIVERSAL_SKELETON.score,
  });

  const fetched = await requestUniversalHtml(rawUrl, {
    userAgent: args.userAgent,
    timeoutMs: args.requestTimeoutMs,
    retries: 2,
    retryDelayMs: args.commentRetryDelayMs || 600,
  });
  if (!fetched.ok) {
    return {
      ok: false,
      error: `Universal fetch failed: ${fetched.statusText || fetched.error || 'unknown'}`,
      status: fetched.status,
      finalUrl: rawUrl,
      title: '',
      content: '',
      author: '',
      publishedAt: '',
      chars: 0,
      skeletonKey,
    };
  }

  const sourceHtml = fetched.raw || '';
  const result = extractUniversalBySkeleton(sourceHtml, finalSkeleton);
  let quality = universalQualityScore({
    title: result.title,
    content: result.content,
  });
  let usedSkeletonSource = 'cache';
  let usedSkeleton = finalSkeleton;

  const shouldImprove =
    (args.useDeepSeekFallback && Number.isFinite(UNIVERSAL_MIN_SCORE) && quality < UNIVERSAL_MIN_SCORE) ||
    !result.content ||
    !result.title;

  if (shouldImprove) {
    try {
      const sample = sanitizeText(sourceHtml).slice(0, 8000);
      const inferred = await inferSkeletonByDeepSeek(rawUrl, sample);
      if (inferred) {
        const merged = coerceSkeleton({
          titlePatterns: [...inferred.titlePatterns, ...finalSkeleton.titlePatterns],
          contentPatterns: [...inferred.contentPatterns, ...finalSkeleton.contentPatterns],
          authorPatterns: [...inferred.authorPatterns, ...finalSkeleton.authorPatterns],
          publishedPatterns: [...inferred.publishedPatterns, ...finalSkeleton.publishedPatterns],
          score: inferred.score,
        });
        const retried = extractUniversalBySkeleton(sourceHtml, merged);
        const retriedQuality = universalQualityScore({ title: retried.title, content: retried.content });
        if (retriedQuality > quality) {
          usedSkeleton = merged;
          result.title = retried.title;
          result.content = retried.content;
          result.author = retried.author;
          result.publishedAt = retried.publishedAt;
          quality = retriedQuality;
          usedSkeletonSource = 'deepseek';
        }
      }
    } catch (error) {
      result.content = result.content || sanitizeText(sourceHtml).slice(0, UNIVERSAL_MAX_CONTENT_CHARS);
      result.error = error?.message || String(error);
    }
  }

  const content = sanitizeText(result.content).slice(0, UNIVERSAL_MAX_CONTENT_CHARS);
  const title = result.title ? sanitizeText(result.title) : '';
  const author = result.author ? sanitizeText(result.author) : '';
  const publishedAt = result.publishedAt ? sanitizeText(result.publishedAt) : '';

  if (usedSkeletonSource === 'deepseek' && catalog?.entries && typeof catalog.entries === 'object') {
    catalog.entries[key] = {
      ...(catalog.entries[key] || {}),
      ...usedSkeleton,
      lastUsedAt: new Date().toISOString(),
      source: 'deepseek',
    };
    if (touchedSkeletons) {
      touchedSkeletons.add(key);
    }
  }

  return {
    ok: true,
    status: fetched.status,
    finalUrl: fetched.finalUrl || rawUrl,
    title,
    content,
    author,
    publishedAt,
    chars: content.length,
    quality,
    skeletonKey,
    skeletonSource: usedSkeletonSource,
    extractedAt: new Date().toISOString(),
  };
}

async function extractComments(url, args) {
  if (!args.grabComments) {
    return null;
  }

  let host = '';
  try {
    host = new URL(url).hostname;
  } catch {
    return null;
  }

  if (args.mode === 'bilibili-comment' && !isBilibiliHost(host)) {
    return null;
  }

  if (isBilibiliHost(host)) {
    return extractBilibiliComments(url, args);
  }
  if (isRedditHost(host)) {
    return extractRedditComments(url, args);
  }
  if (isWeiboHost(host)) {
    return extractWeiboComments(url, args);
  }

  return null;
}

function buildCommentSummaryLines(commentPack) {
  if (!commentPack) {
    return [];
  }

  const comments = Array.isArray(commentPack.comments) ? commentPack.comments : [];
  const total = Number.isFinite(commentPack.total) ? Math.max(0, Math.trunc(commentPack.total)) : comments.length;

  const lines = [
    `  - 评论抓取：${commentPack.success ? '成功' : '失败'}`,
    `    - 来源：${commentPack.source || 'unknown'}/${commentPack.kind || 'unknown'}`,
    `    - 总数：${total}，已抓取：${comments.length}`,
    `    - 接口：${commentPack.api || '未命中'}`,
  ];

  if (commentPack.error) {
    lines.push(`    - 错误：${commentPack.error}`);
  }

  const preview = comments.slice(0, 3);
  if (preview.length > 0) {
    lines.push('    - 评论预览');
    for (const c of preview) {
      const text = pruneText(c.text).slice(0, 70) || '[空内容]';
      lines.push(`      - ${c.user || '匿名用户'}: ${text}`);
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
  const isUniversalMode = args.mode !== 'bilibili-comment';
  const universalCatalog = isUniversalMode ? await loadUniversalSkeletonCatalog() : null;
  const touchedSkeletons = isUniversalMode ? new Set() : null;

  const startItems = [];
  if (args.query) {
    startItems.push(...(await searchSeedByDuckduckgo(args.query, args.perPage)));
  }
  for (const url of args.inputUrls) {
    if (url) {
      startItems.push({ url, title: '' });
    }
  }
  for (const urlFile of args.urlFiles) {
    const list = await loadUrlList(urlFile);
    for (const url of list) {
      if (url) {
        startItems.push({ url, title: '' });
      }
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
    console.log('未找到可抓取的 URL，请设置 --query / --url / --url-file');
    return;
  }

  const queue = [...initItems];
  const seen = new Set();
  const results = [];
  const shouldScrapeContent = !args.onlyComments && isUniversalMode;

  while (queue.length > 0 && results.length < args.maxPages) {
    const job = queue.shift();
    if (seen.has(job.url)) {
      continue;
    }
    seen.add(job.url);

    console.log(`[抓取] ${job.url}`);
    try {
      const scraped = shouldScrapeContent
        ? await extractWithUniversalEngine(job.url, args, universalCatalog, touchedSkeletons)
        : null;

      if (shouldScrapeContent && !scraped.ok) {
        results.push({
          url: job.url,
          depth: job.depth,
          from: job.from,
          fetchedAt: new Date().toISOString(),
          status: scraped.status,
          finalUrl: scraped.finalUrl || job.url,
          error: scraped.error || '抓取正文失败',
        });
        continue;
      }

      const rawText = shouldScrapeContent ? (scraped?.content || '') : '';
      const content = shouldScrapeContent ? truncateText(rawText, args.maxChars) : '';
      const sourceUrl = shouldScrapeContent ? (scraped?.finalUrl || job.url) : job.url;

      const commentPack = await extractComments(sourceUrl, args);

      const record = {
        url: job.url,
        finalUrl: sourceUrl,
        title: shouldScrapeContent ? scraped?.title || '' : '',
        depth: job.depth,
        from: job.from,
        status: shouldScrapeContent ? scraped?.status : undefined,
        fetchedAt: new Date().toISOString(),
        chars: content.length,
        truncated: shouldScrapeContent ? rawText.length > args.maxChars : false,
        text: content,
      };

      if (isUniversalMode) {
        record.engine = 'universal';
        record.universal = {
          skeletonKey: scraped?.skeletonKey || null,
          skeletonSource: scraped?.skeletonSource || 'cache',
          quality: Number.isFinite(scraped?.quality) ? scraped.quality : null,
          author: scraped?.author || '',
          publishedAt: scraped?.publishedAt || '',
        };
      }

      if (commentPack) {
        record.comments = commentPack;
      }

      results.push(record);

      if (!shouldScrapeContent) {
        continue;
      }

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

  if (isUniversalMode && universalCatalog && touchedSkeletons && touchedSkeletons.size > 0) {
    await saveUniversalSkeletonCatalog(universalCatalog);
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
        mode: args.mode,
        onlyComments: args.onlyComments,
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

  const mdLines = [
    `# 抓取结果 ${args.query || safeQuerySlug(args.query || 'batch')}`,
    `抓取数量 ${results.length}`,
    '',
  ];
  for (const item of results) {
    mdLines.push(`- [${item.title || item.url}](${item.url})`);
    if (item.error) {
      mdLines.push(`  - 错误: ${item.error}`);
    } else {
      mdLines.push(`  - 深度: ${item.depth}, 字符: ${item.chars}`);
      if (item.finalUrl && item.finalUrl !== item.url) {
        mdLines.push(`  - 跳转到: ${item.finalUrl}`);
      }
      mdLines.push(`  - 摘要: ${pruneText(item.text || '').slice(0, 120)}...`);
      if (item.comments) {
        mdLines.push(...buildCommentSummaryLines(item.comments));
      }
    }
    mdLines.push('');
  }

  await writeFile(mdPath, `${mdLines.join('\n')}\n`);
  console.log(`完成，输出文件：\n${jsonPath}\n${mdPath}`);
}
main().catch((err) => {
  console.error(`运行失败: ${err?.message || err}`);
  process.exitCode = 1;
});




