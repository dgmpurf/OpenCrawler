import { readFile } from 'node:fs/promises';

import { normalizeAndValidateUrl } from './security.mjs';
import { createCrawlCache } from '../cache/crawl-cache.mjs';
import {
  DEFAULT_REQUEST_TIMEOUT_MS,
  MAX_RETRY_DELAY_MS,
  REQUEST_RETRY_STATUS,
  parseRetryAfter,
  pickUserAgent,
  resolveRetryDelay,
} from './retry.mjs';
import { normalizeError, normalizeResultError } from './error-taxonomy.mjs';
import { createWarning, normalizeWarnings } from './warnings.mjs';

export const DEFAULT_MAX_BYTES = 2 * 1024 * 1024;

const HTML_CONTENT_TYPES = new Set([
  'text/html',
  'application/xhtml+xml',
  'text/plain',
]);

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function emptyResult(url, error) {
  return {
    ok: false,
    url: String(url ?? ''),
    finalUrl: '',
    status: 0,
    statusText: '',
    headers: {},
    body: '',
    error,
    fetchedAt: new Date().toISOString(),
    metadata: {
      cache: {
        hit: false,
        key: '',
        expires_at: '',
        stored: false,
      },
    },
  };
}

function headersToObject(headers) {
  const output = {};
  if (!headers || typeof headers.forEach !== 'function') {
    return output;
  }

  headers.forEach((value, key) => {
    output[key.toLowerCase()] = value;
  });
  return output;
}

function normalizeContentType(headers) {
  const raw = headers.get('content-type') || '';
  return raw.split(';')[0].trim().toLowerCase();
}

function isAllowedContentType(headers, allowedTypes) {
  const contentType = normalizeContentType(headers);
  return !contentType || allowedTypes.has(contentType);
}

function isRedirectStatus(status) {
  return status >= 300 && status < 400;
}

async function readBodyWithLimit(response, maxBytes) {
  const contentLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    return {
      ok: false,
      body: '',
      error: `Response exceeds maxBytes (${contentLength} > ${maxBytes}).`,
    };
  }

  if (!response.body || typeof response.body.getReader !== 'function') {
    const body = await response.text();
    const size = new TextEncoder().encode(body).byteLength;
    return size <= maxBytes
      ? { ok: true, body, error: '' }
      : { ok: false, body: '', error: `Response exceeds maxBytes (${size} > ${maxBytes}).` };
  }

  const decoder = new TextDecoder();
  const reader = response.body.getReader();
  let received = 0;
  let body = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    received += value.byteLength;
    if (received > maxBytes) {
      await reader.cancel();
      return {
        ok: false,
        body: '',
        error: `Response exceeds maxBytes (${received} > ${maxBytes}).`,
      };
    }
    body += decoder.decode(value, { stream: true });
  }

  body += decoder.decode();
  return { ok: true, body, error: '' };
}

function buildFetchResult({
  ok,
  requestedUrl,
  finalUrl,
  response,
  headers,
  body = '',
  error = '',
  metadata = {},
}) {
  return {
    ok,
    url: requestedUrl,
    finalUrl,
    status: response?.status || 0,
    statusText: response?.statusText || '',
    headers: headers || {},
    body,
    error,
    fetchedAt: new Date().toISOString(),
    metadata,
  };
}

function resolveCache(options = {}) {
  if (options.cache && typeof options.cache.get === 'function') {
    return options.cache;
  }
  if (options.useCache === true || options.use_cache === true) {
    return createCrawlCache({
      cacheDir: options.cacheDir || options.cache_dir,
      ttlSeconds: options.cacheTtlSeconds ?? options.cache_ttl_seconds,
      maxBodyChars: options.cacheMaxBodyChars ?? options.cache_max_body_chars,
    });
  }
  return null;
}

function withCacheMetadata(result, cacheMetadata) {
  return {
    ...result,
    metadata: {
      ...(result.metadata || {}),
      cache: cacheMetadata,
    },
  };
}

function emitFetchEvent(observability, type, input = {}) {
  if (!observability || typeof observability.emit !== 'function') {
    return null;
  }
  try {
    return observability.emit({
      type,
      ...input,
    });
  } catch {
    return null;
  }
}

function withFetchDiagnostics(result, options = {}) {
  const warnings = normalizeWarnings(options.warnings || []);
  const normalizedError = result.ok
    ? null
    : normalizeResultError(result, {
        url: result.url,
        phase: 'fetch',
        adapterId: options.adapterId,
      });
  const next = withCacheMetadata(result, options.cacheMetadata || {
    hit: false,
    key: '',
    expires_at: '',
    stored: false,
  });

  const output = {
    ...next,
    warnings,
    metadata: {
      ...(next.metadata || {}),
      warnings,
      ...(normalizedError ? { error: normalizedError } : {}),
    },
    ...(normalizedError ? { errorDetail: normalizedError } : {}),
  };

  if (options.eventType) {
    emitFetchEvent(options.observability, options.eventType, {
      run_id: options.runId || '',
      adapter_id: options.adapterId || '',
      url: output.url,
      level: output.ok ? 'info' : 'error',
      message: output.ok ? 'Fetch completed.' : 'Fetch failed.',
      metadata: {
        status: output.status,
        final_url: output.finalUrl,
        error: normalizedError,
        warnings,
        cache: output.metadata.cache,
      },
    });
  }

  return output;
}

async function fetchTextOnce(url, options) {
  const {
    headers,
    timeoutMs,
    maxBytes,
    maxRedirects,
    allowedContentTypes,
  } = options;

  const requestedUrl = normalizeAndValidateUrl(url);
  let currentUrl = requestedUrl;

  for (let redirectCount = 0; redirectCount <= maxRedirects; redirectCount += 1) {
    const response = await fetch(currentUrl, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(timeoutMs),
      redirect: 'manual',
    });
    const responseHeaders = headersToObject(response.headers);

    if (isRedirectStatus(response.status)) {
      const location = response.headers.get('location');
      if (!location) {
        return buildFetchResult({
          ok: false,
          requestedUrl,
          finalUrl: currentUrl,
          response,
          headers: responseHeaders,
          error: 'Redirect response is missing a Location header.',
        });
      }

      const nextUrl = normalizeAndValidateUrl(new URL(location, currentUrl));
      currentUrl = nextUrl;
      continue;
    }

    if (!isAllowedContentType(response.headers, allowedContentTypes)) {
      const contentType = response.headers.get('content-type') || 'unknown';
      return buildFetchResult({
        ok: false,
        requestedUrl,
        finalUrl: response.url || currentUrl,
        response,
        headers: responseHeaders,
        error: `Unsupported content-type "${contentType}".`,
      });
    }

    const bodyResult = await readBodyWithLimit(response, maxBytes);
    const ok = response.ok && bodyResult.ok;
    const error = bodyResult.error || (response.ok ? '' : `${response.status} ${response.statusText}`);
    return buildFetchResult({
      ok,
      requestedUrl,
      finalUrl: response.url || currentUrl,
      response,
      headers: responseHeaders,
      body: bodyResult.body,
      error,
    });
  }

  return {
    ok: false,
    url: requestedUrl,
    finalUrl: currentUrl,
    status: 0,
    statusText: '',
    headers: {},
    body: '',
    error: `Too many redirects; maximum is ${maxRedirects}.`,
    fetchedAt: new Date().toISOString(),
  };
}

export async function fetchHtml(url, options = {}) {
  const {
    headers = {},
    retries = 0,
    retryDelayMs = 500,
    timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
    maxBytes = DEFAULT_MAX_BYTES,
    maxRedirects = 5,
    userAgent,
  } = options;
  const observability = options.observability || options.observabilityCollector || null;
  const runId = options.runId || options.run_id || '';
  const adapterId = options.adapterId || options.adapter_id || '';
  const fetchWarnings = [];

  let normalizedUrl;
  try {
    normalizedUrl = normalizeAndValidateUrl(url);
  } catch (error) {
    return withFetchDiagnostics(emptyResult(url, error?.message || String(error)), {
      observability,
      runId,
      adapterId,
      eventType: 'fetch_failed',
    });
  }

  const cache = resolveCache(options);
  let cacheKey = '';
  if (cache) {
    try {
      const entry = await cache.get(normalizedUrl);
      cacheKey = entry?.key || '';
      if (entry) {
        const warning = createWarning('cache_hit', {
          url: normalizedUrl,
          cache_key: entry.key,
        });
        emitFetchEvent(observability, 'cache_hit', {
          run_id: runId,
          adapter_id: adapterId,
          url: normalizedUrl,
          level: 'debug',
          message: 'Fetch served from cache.',
          metadata: {
            warnings: [warning],
            cache: {
              hit: true,
              key: entry.key,
              expires_at: entry.expires_at,
              stored: false,
            },
          },
        });
        return withFetchDiagnostics({
          ok: true,
          url: normalizedUrl,
          finalUrl: entry.normalized_url || normalizedUrl,
          status: entry.status || 200,
          statusText: 'OK',
          headers: entry.content_type ? { 'content-type': entry.content_type } : {},
          body: entry.body || '',
          error: '',
          fetchedAt: entry.fetched_at,
          metadata: {
            cache: {
              hit: true,
              key: entry.key,
              expires_at: entry.expires_at,
              stored: false,
            },
          },
        }, {
          observability,
          runId,
          adapterId,
          warnings: [warning],
          cacheMetadata: {
            hit: true,
            key: entry.key,
            expires_at: entry.expires_at,
            stored: false,
          },
        });
      }
      fetchWarnings.push(createWarning('cache_miss', { url: normalizedUrl }));
    } catch {
      fetchWarnings.push(createWarning('cache_miss', { url: normalizedUrl }, {
        message: 'Local cache lookup failed or missed.',
      }));
      cacheKey = '';
    }
  }

  const mergedHeaders = {
    'User-Agent': pickUserAgent(userAgent),
    Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9,zh-CN;q=0.8',
    ...headers,
  };

  let lastResult = null;
  emitFetchEvent(observability, 'fetch_started', {
    run_id: runId,
    adapter_id: adapterId,
    url: normalizedUrl,
    level: 'info',
    message: 'Fetch started.',
    metadata: {
      max_bytes: maxBytes,
      retries,
    },
  });

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      lastResult = await fetchTextOnce(normalizedUrl, {
        headers: mergedHeaders,
        timeoutMs,
        maxBytes,
        maxRedirects,
        allowedContentTypes: HTML_CONTENT_TYPES,
      });

      if (!REQUEST_RETRY_STATUS.has(lastResult.status) || attempt >= retries) {
        if (cache && lastResult.ok) {
          try {
            const entry = await cache.set(normalizedUrl, {
              url: normalizedUrl,
              status: lastResult.status,
              headers: lastResult.headers,
              body: lastResult.body,
              fetchedAt: lastResult.fetchedAt,
            }, {
              finalUrl: lastResult.finalUrl,
            });
            const cacheMetadata = {
              hit: false,
              key: entry?.key || cacheKey,
              expires_at: entry?.expires_at || '',
              stored: Boolean(entry),
            };
            if (cacheMetadata.stored) {
              emitFetchEvent(observability, 'cache_stored', {
                run_id: runId,
                adapter_id: adapterId,
                url: normalizedUrl,
                level: 'debug',
                message: 'Fetch response stored in cache.',
                metadata: {
                  cache: cacheMetadata,
                },
              });
            }
            return withFetchDiagnostics(lastResult, {
              observability,
              runId,
              adapterId,
              cacheMetadata,
              warnings: fetchWarnings,
              eventType: lastResult.ok ? 'fetch_finished' : 'fetch_failed',
            });
          } catch {
            return withFetchDiagnostics(lastResult, {
              observability,
              runId,
              adapterId,
              warnings: [
                ...fetchWarnings,
                createWarning('cache_miss', { url: normalizedUrl }, { message: 'Local cache write failed.' }),
              ],
              eventType: lastResult.ok ? 'fetch_finished' : 'fetch_failed',
              cacheMetadata: {
              hit: false,
              key: cacheKey,
              expires_at: '',
              stored: false,
              },
            });
          }
        }
        return withFetchDiagnostics(lastResult, {
          observability,
          runId,
          adapterId,
          warnings: fetchWarnings,
          eventType: lastResult.ok ? 'fetch_finished' : 'fetch_failed',
          cacheMetadata: {
          hit: false,
          key: cacheKey,
          expires_at: '',
          stored: false,
          },
        });
      }
    } catch (error) {
      lastResult = emptyResult(normalizedUrl, error?.message || String(error));
      if (attempt >= retries) {
        const normalizedError = normalizeError(error, {
          url: normalizedUrl,
          phase: 'fetch',
          adapterId,
        });
        return withFetchDiagnostics({
          ...lastResult,
          errorDetail: normalizedError,
          metadata: {
            ...(lastResult.metadata || {}),
            error: normalizedError,
          },
        }, {
          observability,
          runId,
          adapterId,
          warnings: fetchWarnings,
          eventType: 'fetch_failed',
          cacheMetadata: {
          hit: false,
          key: cacheKey,
          expires_at: '',
          stored: false,
          },
        });
      }
    }

    const retryAfter = parseRetryAfter(lastResult?.headers?.['retry-after']);
    const retryAfterUsed = retryAfter != null;
    const delayMs =
      retryAfterUsed ? Math.min(MAX_RETRY_DELAY_MS, retryAfter) : resolveRetryDelay(lastResult?.status || 0, attempt, retryDelayMs);
    const retryWarnings = [
      createWarning('retry_scheduled', {
        url: normalizedUrl,
        status: lastResult?.status || 0,
        attempt: attempt + 1,
        delay_ms: delayMs,
      }),
    ];
    if (retryAfterUsed) {
      retryWarnings.push(createWarning('retry_after_respected', {
        url: normalizedUrl,
        status: lastResult?.status || 0,
        delay_ms: delayMs,
      }));
    }
    fetchWarnings.push(...retryWarnings);
    emitFetchEvent(observability, 'retry_scheduled', {
      run_id: runId,
      adapter_id: adapterId,
      url: normalizedUrl,
      level: 'warning',
      message: 'Fetch retry scheduled.',
      metadata: {
        status: lastResult?.status || 0,
        attempt: attempt + 1,
        delay_ms: delayMs,
        warnings: retryWarnings,
      },
    });
    await wait(delayMs);
  }

  return withFetchDiagnostics(lastResult || emptyResult(normalizedUrl, 'Fetch failed.'), {
    observability,
    runId,
    adapterId,
    warnings: fetchWarnings,
    eventType: 'fetch_failed',
    cacheMetadata: {
    hit: false,
    key: cacheKey,
    expires_at: '',
    stored: false,
    },
  });
}

export async function requestUniversalHtml(url, options = {}) {
  const result = await fetchHtml(url, {
    retries: 2,
    retryDelayMs: 600,
    ...options,
  });

  return {
    ...result,
    raw: result.body,
  };
}

export async function requestJson(url, options = {}) {
  const {
    headers = {},
    retries = 0,
    retryDelayMs = 500,
    timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
    maxBytes = DEFAULT_MAX_BYTES,
    requestUserAgent,
  } = options;

  let normalizedUrl;
  try {
    normalizedUrl = normalizeAndValidateUrl(url);
  } catch (error) {
    return {
      ok: false,
      status: 0,
      statusText: error?.message || String(error),
      payload: null,
      raw: '',
    };
  }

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
      const response = await fetch(normalizedUrl, {
        headers: mergedHeaders,
        signal: AbortSignal.timeout(timeoutMs),
      });
      const bodyResult = await readBodyWithLimit(response, maxBytes);
      lastRaw = bodyResult.body;
      try {
        lastPayload = JSON.parse(lastRaw);
      } catch {
        lastPayload = null;
      }
      lastStatusText = bodyResult.error || response.statusText;

      if (!response.ok || !bodyResult.ok) {
        if (REQUEST_RETRY_STATUS.has(response.status) && attempt < retries) {
          const retryAfter = parseRetryAfter(response.headers.get('retry-after'));
          const delayMs =
            retryAfter != null ? Math.min(MAX_RETRY_DELAY_MS, retryAfter) : resolveRetryDelay(response.status, attempt, retryDelayMs);

          await wait(delayMs);
          continue;
        }

        return {
          ok: false,
          status: response.status,
          statusText: lastStatusText,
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

export async function loadUrlList(filePath) {
  const raw = await readFile(filePath, 'utf8');
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));
}
