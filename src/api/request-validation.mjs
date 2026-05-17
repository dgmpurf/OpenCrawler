import { normalizeAndValidateUrl } from '../core/security.mjs';
import { normalizeTaskType } from '../adapters/task-types.mjs';

const DANGEROUS_TOP_LEVEL_FIELDS = new Set([
  'cookie',
  'cookies',
  'credentials',
  'proxy',
  'login',
  'captcha',
  'browserAutomation',
  'browser_profile',
  'authorization',
  'stealth',
]);

const DEFAULT_MAX_DISCOVERED_URLS = 500;
const MAX_DISCOVERED_URLS = 500;
const DEFAULT_MAX_CRAWL_URLS = 100;
const MAX_CRAWL_URLS = 100;

const SAFE_CRAWL_START_PLATFORMS = new Set(['bilibili']);
const SAFE_PLATFORM_BATCH_PLATFORMS = new Set(['bilibili', 'reddit', 'weibo', 'zhihu', 'tieba']);

function normalizeBoolean(value, defaultValue) {
  return value === true || value === false ? value : defaultValue;
}

function normalizeStringArray(value) {
  const out = [];
  for (const item of value) {
    if (typeof item === 'string') {
      const normalized = item.trim();
      if (normalized) {
        out.push(normalized);
      }
    }
  }
  return out;
}

function normalizeUnsignedInteger(value, fallback, max) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }
  const rounded = Math.floor(parsed);
  if (max && rounded > max) {
    return max;
  }
  return rounded;
}

function normalizeMapInteger(value, fallback, max) {
  return normalizeUnsignedInteger(value, fallback, max);
}

function normalizeHeaders(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  return value;
}

function parseBoolean(value, fallback = false) {
  if (value === true || value === false) {
    return value;
  }
  if (typeof value === 'string') {
    return ['1', 'true', 'yes', 'on'].includes(value.trim().toLowerCase());
  }
  return fallback;
}

function parseDiscoverInt(value, fallback, max) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  const rounded = Math.floor(parsed);
  if (rounded <= 0) {
    return fallback;
  }
  if (max && rounded > max) {
    return max;
  }
  return rounded;
}

function normalizeCacheTtl(value, fallback = 86400, max = 604800) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }
  const rounded = Math.floor(parsed);
  return Math.min(rounded, max);
}

function isObjectPayload(body, allowArray = false) {
  return body && typeof body === 'object' && (allowArray || !Array.isArray(body));
}

function rejectDangerousFields(body) {
  for (const key of Object.keys(body)) {
    if (DANGEROUS_TOP_LEVEL_FIELDS.has(key)) {
      return {
        ok: false,
        error: `Rejected dangerous field: ${key}.`,
        value: null,
      };
    }
    if (key === 'headers') {
      if (!normalizeHeaders(body.headers)) {
        return {
          ok: false,
          error: 'Request field "headers" must be an object.',
          value: null,
        };
      }
      const hasAuthHeader = Object.keys(body.headers).some((key) => ['authorization', 'proxy-authorization'].includes(String(key).toLowerCase()));
      if (hasAuthHeader) {
        return {
          ok: false,
          error: 'Rejected dangerous field: headers.Authorization.',
          value: null,
        };
      }
    }
  }
  return null;
}

function validateOptionalBoolean(body, snakeName, camelName = '') {
  for (const key of [snakeName, camelName].filter(Boolean)) {
    if (
      body[key] !== undefined &&
      typeof body[key] !== 'boolean' &&
      !(typeof body[key] === 'string' && ['1', '0', 'true', 'false', 'yes', 'no', 'on', 'off'].includes(body[key].trim().toLowerCase()))
    ) {
      return {
        ok: false,
        error: `Field "${key}" must be a boolean when provided.`,
        value: null,
      };
    }
  }
  return null;
}

function validateOptionalNumber(body, snakeName, camelName = '') {
  for (const key of [snakeName, camelName].filter(Boolean)) {
    if (body[key] !== undefined && body[key] !== null && !Number.isFinite(Number(body[key]))) {
      return {
        ok: false,
        error: `Field "${key}" must be a number when provided.`,
        value: null,
      };
    }
  }
  return null;
}

function validateCacheAndDedupeFields(body) {
  return (
    validateOptionalBoolean(body, 'use_cache', 'useCache') ||
    validateOptionalBoolean(body, 'dedupe') ||
    validateOptionalNumber(body, 'cache_ttl_seconds', 'cacheTtlSeconds')
  );
}

export function normalizeCrawlRequest(body = {}) {
  const raw = body || {};
  return {
    urls: Array.isArray(raw.urls) ? normalizeStringArray(raw.urls) : [],
    query: typeof raw.query === 'string' ? raw.query.trim() : '',
    maxPages: normalizeUnsignedInteger(raw.maxPages, 5, 50),
    maxDepth: normalizeUnsignedInteger(raw.maxDepth, 1, 3),
    delayMs: (() => {
      const parsed = Number(raw.delayMs);
      if (!Number.isFinite(parsed)) {
        return 500;
      }
      const rounded = Math.floor(parsed);
      if (rounded < 0) {
        return 0;
      }
      if (rounded > 10000) {
        return 10000;
      }
      return rounded;
    })(),
    allowedDomains: Array.isArray(raw.allowedDomains) ? normalizeStringArray(raw.allowedDomains) : [],
    includeSubdomain: normalizeBoolean(raw.includeSubdomain, false),
    scrapeContent: normalizeBoolean(raw.scrapeContent, true),
    grabComments: normalizeBoolean(raw.grabComments, true),
    onlyComments: normalizeBoolean(raw.onlyComments, false),
    useRobots: normalizeBoolean(raw.useRobots, false),
    useTemplateRepair: normalizeBoolean(raw.useTemplateRepair, false),
    useCache: normalizeBoolean(raw.use_cache ?? raw.useCache, false),
    cacheTtlSeconds: normalizeCacheTtl(raw.cache_ttl_seconds ?? raw.cacheTtlSeconds),
    dedupe: normalizeBoolean(raw.dedupe, true),
    save: normalizeBoolean(raw.save, false),
  };
}

export function normalizeMapRequest(body = {}) {
  const raw = body || {};
  return {
    url: typeof raw.url === 'string' ? raw.url.trim() : '',
    max_urls: normalizeMapInteger(raw.max_urls ?? raw.maxUrls, 50, 200),
    include_external: parseBoolean(raw.include_external ?? raw.includeExternal, false),
    include_feeds: parseBoolean(raw.include_feeds ?? raw.includeFeeds, true),
    include_sitemaps: parseBoolean(raw.include_sitemaps ?? raw.includeSitemaps, true),
    use_cache: parseBoolean(raw.use_cache ?? raw.useCache, false),
    cache_ttl_seconds: normalizeCacheTtl(raw.cache_ttl_seconds ?? raw.cacheTtlSeconds),
    dedupe: parseBoolean(raw.dedupe, true),
  };
}

export function normalizeDiscoverAndStartRequest(body = {}) {
  const raw = body || {};
  return {
    url: typeof raw.url === 'string' ? raw.url.trim() : '',
    max_discovered_urls: parseDiscoverInt(
      raw.max_discovered_urls ?? raw.maxDiscoveredUrls,
      DEFAULT_MAX_DISCOVERED_URLS,
      MAX_DISCOVERED_URLS,
    ),
    max_crawl_urls: parseDiscoverInt(
      raw.max_crawl_urls ?? raw.maxCrawlUrls,
      DEFAULT_MAX_CRAWL_URLS,
      MAX_CRAWL_URLS,
    ),
    include_types: normalizeStringArray(raw.include_types || raw.includeTypes || []),
    exclude_types: normalizeStringArray(raw.exclude_types || raw.excludeTypes || []),
    same_domain_only: parseBoolean(raw.same_domain_only ?? raw.sameDomainOnly, true),
    include_external: parseBoolean(raw.include_external ?? raw.includeExternal, false),
    start_crawl: parseBoolean(raw.start_crawl ?? raw.startCrawl, true),
    platforms: Array.isArray(raw.platforms) ? normalizeStringArray(raw.platforms) : [],
    include_feeds: parseBoolean(raw.include_feeds ?? raw.includeFeeds, true),
    include_sitemaps: parseBoolean(raw.include_sitemaps ?? raw.includeSitemaps, true),
    use_cache: parseBoolean(raw.use_cache ?? raw.useCache, false),
    cache_ttl_seconds: normalizeCacheTtl(raw.cache_ttl_seconds ?? raw.cacheTtlSeconds),
    dedupe: parseBoolean(raw.dedupe, true),
  };
}

export function normalizeExtractPreviewRequest(body = {}) {
  const raw = body || {};
  return {
    url: typeof raw.url === 'string' ? raw.url.trim() : '',
    html: typeof raw.html === 'string' ? raw.html : '',
    profile: typeof raw.profile === 'string' && raw.profile.trim() ? raw.profile.trim() : 'generic',
    use_live_fetch: parseBoolean(raw.use_live_fetch ?? raw.useLiveFetch, false),
    use_cache: parseBoolean(raw.use_cache ?? raw.useCache, false),
    cache_ttl_seconds: normalizeCacheTtl(raw.cache_ttl_seconds ?? raw.cacheTtlSeconds),
  };
}

export function validateCrawlRequest(body) {
  if (!isObjectPayload(body)) {
    return {
      ok: false,
      error: 'Request body must be a JSON object.',
      value: null,
    };
  }

  const danger = rejectDangerousFields(body);
  if (danger) {
    return danger;
  }
  const cacheOptions = validateCacheAndDedupeFields(body);
  if (cacheOptions) {
    return cacheOptions;
  }

  if (body.query !== undefined && typeof body.query !== 'string') {
    return {
      ok: false,
      error: 'Field "query" must be a string when provided.',
      value: null,
    };
  }

  if (body.urls !== undefined) {
    if (!Array.isArray(body.urls)) {
      return {
        ok: false,
        error: 'Field "urls" must be an array of strings when provided.',
        value: null,
      };
    }
    for (const item of body.urls) {
      if (typeof item !== 'string') {
        return {
          ok: false,
          error: 'Field "urls" must contain only strings.',
          value: null,
        };
      }
    }
  }

  if (body.allowedDomains !== undefined) {
    if (!Array.isArray(body.allowedDomains)) {
      return {
        ok: false,
        error: 'Field "allowedDomains" must be an array of strings when provided.',
        value: null,
      };
    }
    for (const item of body.allowedDomains) {
      if (typeof item !== 'string') {
        return {
          ok: false,
          error: 'Field "allowedDomains" must contain only strings.',
          value: null,
        };
      }
    }
  }

  if (body.save !== undefined && typeof body.save !== 'boolean') {
    return {
      ok: false,
      error: 'Field "save" must be a boolean when provided.',
      value: null,
    };
  }

  const normalized = normalizeCrawlRequest(body);
  if (!normalized.urls.length && !normalized.query) {
    return {
      ok: false,
      error: 'At least one of "urls" or "query" must be provided.',
      value: null,
    };
  }

  return { ok: true, value: normalized };
}

export function validateMapRequest(body) {
  if (!isObjectPayload(body)) {
    return {
      ok: false,
      error: 'Request body must be a JSON object.',
      value: null,
    };
  }

  const danger = rejectDangerousFields(body);
  if (danger) {
    return danger;
  }
  const cacheOptions = validateCacheAndDedupeFields(body);
  if (cacheOptions) {
    return cacheOptions;
  }

  if (body.url !== undefined && typeof body.url !== 'string') {
    return {
      ok: false,
      error: 'Field "url" must be a string.',
      value: null,
    };
  }
  if (body.max_urls !== undefined && body.max_urls !== null && !Number.isFinite(Number(body.max_urls))) {
    return {
      ok: false,
      error: 'Field "max_urls" must be a number when provided.',
      value: null,
    };
  }
  if (body.maxUrls !== undefined && body.maxUrls !== null && !Number.isFinite(Number(body.maxUrls))) {
    return {
      ok: false,
      error: 'Field "maxUrls" must be a number when provided.',
      value: null,
    };
  }

  const normalized = normalizeMapRequest(body);
  if (!normalized.url) {
    return {
      ok: false,
      error: 'Field "url" is required for map requests.',
      value: null,
    };
  }

  try {
    normalizeAndValidateUrl(normalized.url);
  } catch (error) {
    return {
      ok: false,
      error: error?.message || 'Invalid map URL.',
      value: null,
    };
  }

  return { ok: true, value: normalized };
}

export function validateDiscoverAndStartRequest(body) {
  if (!isObjectPayload(body)) {
    return {
      ok: false,
      error: 'Request body must be a JSON object.',
      value: null,
    };
  }

  const danger = rejectDangerousFields(body);
  if (danger) {
    return danger;
  }
  const cacheOptions = validateCacheAndDedupeFields(body);
  if (cacheOptions) {
    return cacheOptions;
  }

  if (body.url !== undefined && typeof body.url !== 'string') {
    return {
      ok: false,
      error: 'Field "url" must be a string.',
      value: null,
    };
  }
  if (body.platforms !== undefined && !Array.isArray(body.platforms)) {
    return {
      ok: false,
      error: 'Field "platforms" must be an array of strings when provided.',
      value: null,
    };
  }
  for (const item of body.platforms || []) {
    if (typeof item !== 'string') {
      return {
        ok: false,
        error: 'Field "platforms" must contain only strings.',
        value: null,
      };
    }
  }

  if (
    body.max_discovered_urls !== undefined &&
    body.max_discovered_urls !== null &&
    !Number.isFinite(Number(body.max_discovered_urls))
  ) {
    return {
      ok: false,
      error: 'Field "max_discovered_urls" must be a number when provided.',
      value: null,
    };
  }

  if (
    body.max_crawl_urls !== undefined &&
    body.max_crawl_urls !== null &&
    !Number.isFinite(Number(body.max_crawl_urls))
  ) {
    return {
      ok: false,
      error: 'Field "max_crawl_urls" must be a number when provided.',
      value: null,
    };
  }
  if (
    body.maxDiscoveredUrls !== undefined &&
    body.maxDiscoveredUrls !== null &&
    !Number.isFinite(Number(body.maxDiscoveredUrls))
  ) {
    return {
      ok: false,
      error: 'Field "maxDiscoveredUrls" must be a number when provided.',
      value: null,
    };
  }
  if (
    body.maxCrawlUrls !== undefined &&
    body.maxCrawlUrls !== null &&
    !Number.isFinite(Number(body.maxCrawlUrls))
  ) {
    return {
      ok: false,
      error: 'Field "maxCrawlUrls" must be a number when provided.',
      value: null,
    };
  }
  if (body.start_crawl !== undefined && typeof body.start_crawl !== 'boolean') {
    return {
      ok: false,
      error: 'Field "start_crawl" must be a boolean when provided.',
      value: null,
    };
  }
  if (body.startCrawl !== undefined && typeof body.startCrawl !== 'boolean') {
    return {
      ok: false,
      error: 'Field "startCrawl" must be a boolean when provided.',
      value: null,
    };
  }
  if (body.include_types !== undefined && !Array.isArray(body.include_types)) {
    return {
      ok: false,
      error: 'Field "include_types" must be an array of strings.',
      value: null,
    };
  }
  if (body.includeTypes !== undefined && !Array.isArray(body.includeTypes)) {
    return {
      ok: false,
      error: 'Field "includeTypes" must be an array of strings.',
      value: null,
  };
  }
  if (body.exclude_types !== undefined && !Array.isArray(body.exclude_types)) {
    return {
      ok: false,
      error: 'Field "exclude_types" must be an array of strings.',
      value: null,
    };
  }
  if (body.excludeTypes !== undefined && !Array.isArray(body.excludeTypes)) {
    return {
      ok: false,
      error: 'Field "excludeTypes" must be an array of strings.',
      value: null,
    };
  }

  for (const item of body.include_types || body.includeTypes || []) {
    if (typeof item !== 'string') {
      return {
        ok: false,
        error: 'Field "include_types" must contain only strings.',
        value: null,
      };
    }
  }
  for (const item of body.exclude_types || body.excludeTypes || []) {
    if (typeof item !== 'string') {
      return {
        ok: false,
        error: 'Field "exclude_types" must contain only strings.',
        value: null,
      };
    }
  }

  const normalized = normalizeDiscoverAndStartRequest(body);
  if (!normalized.url) {
    return {
      ok: false,
      error: 'Field "url" is required.',
      value: null,
    };
  }

  try {
    normalizeAndValidateUrl(normalized.url);
  } catch (error) {
    return {
        ok: false,
        error: error?.message || 'Invalid URL.',
        value: null,
    };
  }

  return { ok: true, value: normalized };
}

export function validateExtractPreviewRequest(body) {
  if (!isObjectPayload(body)) {
    return {
      ok: false,
      error: 'Request body must be a JSON object.',
      value: null,
    };
  }

  const danger = rejectDangerousFields(body);
  if (danger) {
    return danger;
  }
  const cacheOptions = validateCacheAndDedupeFields(body);
  if (cacheOptions) {
    return cacheOptions;
  }

  if (body.url !== undefined && typeof body.url !== 'string') {
    return {
      ok: false,
      error: 'Field "url" must be a string when provided.',
      value: null,
    };
  }
  if (body.html !== undefined && typeof body.html !== 'string') {
    return {
      ok: false,
      error: 'Field "html" must be a string when provided.',
      value: null,
    };
  }
  if (body.use_live_fetch !== undefined && typeof body.use_live_fetch !== 'boolean') {
    return {
      ok: false,
      error: 'Field "use_live_fetch" must be a boolean when provided.',
      value: null,
    };
  }
  if (body.useLiveFetch !== undefined && typeof body.useLiveFetch !== 'boolean') {
    return {
      ok: false,
      error: 'Field "useLiveFetch" must be a boolean when provided.',
      value: null,
    };
  }

  const normalized = normalizeExtractPreviewRequest(body);
  if (!normalized.url) {
    return {
      ok: false,
      error: 'Field "url" is required.',
      value: null,
    };
  }

  if (normalized.use_live_fetch) {
    try {
      normalizeAndValidateUrl(normalized.url);
    } catch (error) {
      return {
        ok: false,
        error: error?.message || 'Invalid URL.',
        value: null,
      };
    }
  } else if (!normalized.html) {
    return {
      ok: false,
      error: 'Field "html" is required when use_live_fetch is false.',
      value: null,
    };
  }

  return { ok: true, value: normalized };
}

export function normalizeCrawlStartRequest(body = {}) {
  const raw = body || {};
  return {
    platforms: Array.isArray(raw.platforms) ? normalizeStringArray(raw.platforms) : [],
    mode: typeof raw.mode === 'string' && raw.mode.trim() ? raw.mode.trim().toLowerCase() : 'mock',
  };
}

export function normalizePlatformTaskRequest(body = {}) {
  const raw = body || {};
  const input = isObjectPayload(raw.input) ? raw.input : {};
  return {
    platform: typeof raw.platform === 'string' ? raw.platform.trim().toLowerCase() : '',
    task_type: normalizeTaskType(raw.task_type ?? raw.taskType),
    mode: typeof raw.mode === 'string' && raw.mode.trim() ? raw.mode.trim().toLowerCase() : 'mock',
    input: {
      ...input,
      platform: typeof input.platform === 'string' && input.platform.trim() ? input.platform.trim().toLowerCase() : undefined,
    },
  };
}

export function validatePlatformTaskRequest(body) {
  if (!isObjectPayload(body)) {
    return {
      ok: false,
      error: 'Request body must be a JSON object.',
      value: null,
    };
  }

  const danger = rejectDangerousFields(body);
  if (danger) {
    return danger;
  }

  if (body.input !== undefined && !isObjectPayload(body.input)) {
    return {
      ok: false,
      error: 'Field "input" must be a JSON object when provided.',
      value: null,
    };
  }

  const inputDanger = body.input && isObjectPayload(body.input) ? rejectDangerousFields(body.input) : null;
  if (inputDanger) {
    return inputDanger;
  }

  if (body.platform !== undefined && typeof body.platform !== 'string') {
    return {
      ok: false,
      error: 'Field "platform" must be a string.',
      value: null,
    };
  }

  if (body.task_type === undefined && body.taskType === undefined) {
    return {
      ok: false,
      error: 'Field "task_type" is required.',
      value: null,
    };
  }

  const normalized = normalizePlatformTaskRequest(body);
  if (!normalized.platform) {
    return {
      ok: false,
      error: 'Field "platform" is required.',
      value: null,
    };
  }

  if (!normalized.task_type) {
    return {
      ok: false,
      error: 'Unsupported platform task_type.',
      value: null,
    };
  }

  if (normalized.mode !== 'mock') {
    return {
      ok: false,
      error: 'Real platform task mode is not available. Use mode="mock".',
      value: null,
    };
  }

  if (normalized.input.url !== undefined && typeof normalized.input.url !== 'string') {
    return {
      ok: false,
      error: 'Field "input.url" must be a string when provided.',
      value: null,
    };
  }

  if (typeof normalized.input.url === 'string' && normalized.input.url.trim()) {
    try {
      normalizeAndValidateUrl(normalized.input.url);
    } catch (error) {
      return {
        ok: false,
        error: error?.message || 'Invalid platform task URL.',
        value: null,
      };
    }
  }

  return { ok: true, value: normalized };
}

export function normalizePlatformBatchRequest(body = {}) {
  const raw = body || {};
  const input = isObjectPayload(raw.input) ? raw.input : {};
  const rawTasks = Array.isArray(raw.tasks)
    ? raw.tasks
    : Array.isArray(raw.task_types)
      ? raw.task_types
      : Array.isArray(raw.taskTypes)
        ? raw.taskTypes
        : ['search', 'detail', 'comments'];
  return {
    platform: typeof raw.platform === 'string' ? raw.platform.trim().toLowerCase() : '',
    mode: typeof raw.mode === 'string' && raw.mode.trim() ? raw.mode.trim().toLowerCase() : 'mock',
    keyword: typeof raw.keyword === 'string' ? raw.keyword.trim() : typeof input.keyword === 'string' ? input.keyword.trim() : '',
    tasks: rawTasks.map((task) => normalizeTaskType(task)).filter(Boolean),
    limit: normalizeUnsignedInteger(raw.limit ?? input.limit, 5, 20),
    pages: normalizeUnsignedInteger(raw.pages ?? input.pages, 1, 10),
    save: parseBoolean(raw.save, false),
    input,
  };
}

export function validatePlatformBatchRequest(body) {
  if (!isObjectPayload(body)) {
    return {
      ok: false,
      error: 'Request body must be a JSON object.',
      value: null,
    };
  }

  const danger = rejectDangerousFields(body);
  if (danger) {
    return danger;
  }

  if (body.input !== undefined && !isObjectPayload(body.input)) {
    return {
      ok: false,
      error: 'Field "input" must be a JSON object when provided.',
      value: null,
    };
  }

  const inputDanger = body.input && isObjectPayload(body.input) ? rejectDangerousFields(body.input) : null;
  if (inputDanger) {
    return inputDanger;
  }

  if (body.platform !== undefined && typeof body.platform !== 'string') {
    return {
      ok: false,
      error: 'Field "platform" must be a string.',
      value: null,
    };
  }

  const normalized = normalizePlatformBatchRequest(body);
  if (!normalized.platform) {
    return {
      ok: false,
      error: 'Field "platform" is required.',
      value: null,
    };
  }

  if (!SAFE_PLATFORM_BATCH_PLATFORMS.has(normalized.platform)) {
    return {
      ok: false,
      error: `Platform batch is not available for: ${normalized.platform}.`,
      value: null,
    };
  }

  if (normalized.mode !== 'mock') {
    return {
      ok: false,
      error: 'Platform real mode is not available. Use mode="mock".',
      value: null,
    };
  }

  if (!normalized.tasks.length) {
    return {
      ok: false,
      error: 'At least one supported batch task is required.',
      value: null,
    };
  }

  return { ok: true, value: normalized };
}

export function validateCrawlStartRequest(body) {
  if (!isObjectPayload(body)) {
    return {
      ok: false,
      error: 'Request body must be a JSON object.',
      value: null,
    };
  }

  const danger = rejectDangerousFields(body);
  if (danger) {
    return danger;
  }

  if (!Array.isArray(body.platforms)) {
    return {
      ok: false,
      error: 'Field "platforms" must be an array of strings.',
      value: null,
    };
  }
  for (const item of body.platforms) {
    if (typeof item !== 'string') {
      return {
        ok: false,
        error: 'Field "platforms" must contain only strings.',
        value: null,
      };
    }
  }

  const normalized = normalizeCrawlStartRequest(body);
  if (!normalized.platforms.length) {
    return {
      ok: false,
      error: 'At least one platform must be provided.',
      value: null,
    };
  }

  if (normalized.mode !== 'mock') {
    return {
      ok: false,
      error: 'Bilibili real mode is not available. Use mode="mock".',
      value: null,
    };
  }

  const unsupported = normalized.platforms.filter((platform) => !SAFE_CRAWL_START_PLATFORMS.has(platform));
  if (unsupported.length > 0) {
    return {
      ok: false,
      error: `Unsupported platform for crawl start: ${unsupported.join(', ')}.`,
      value: null,
    };
  }

  return { ok: true, value: normalized };
}

export async function parseJsonBody(req, maxBytes = 1024 * 1024) {
  if (!req || typeof req.on !== 'function') {
    return { ok: false, error: 'Invalid request body stream.' };
  }

  const lengthHeader = req.headers && req.headers['content-length'];
  if (lengthHeader) {
    const declared = Number(lengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return {
        ok: false,
        error: `Request body is too large (${declared} > ${maxBytes}).`,
        code: 'PAYLOAD_TOO_LARGE',
      };
    }
  }

  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
      size += buffer.length;
      if (size > maxBytes) {
        return {
          ok: false,
          error: `Request body is too large (${size} > ${maxBytes}).`,
          code: 'PAYLOAD_TOO_LARGE',
        };
      }
      chunks.push(buffer);
    }

    const raw = Buffer.concat(chunks).toString('utf8');
    const parsed = raw ? JSON.parse(raw) : {};
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        ok: false,
        error: 'Invalid JSON body type.',
      };
    }
    return { ok: true, value: parsed };
  } catch (error) {
    return {
      ok: false,
      error: `Invalid JSON: ${error?.message || String(error)}.`,
    };
  }
}
