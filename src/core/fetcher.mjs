import { readFile } from 'node:fs/promises';

import { normalizeAndValidateUrl } from './security.mjs';
import {
  DEFAULT_REQUEST_TIMEOUT_MS,
  MAX_RETRY_DELAY_MS,
  REQUEST_RETRY_STATUS,
  parseRetryAfter,
  pickUserAgent,
  resolveRetryDelay,
} from './retry.mjs';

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
  };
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

  let normalizedUrl;
  try {
    normalizedUrl = normalizeAndValidateUrl(url);
  } catch (error) {
    return emptyResult(url, error?.message || String(error));
  }

  const mergedHeaders = {
    'User-Agent': pickUserAgent(userAgent),
    Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9,zh-CN;q=0.8',
    ...headers,
  };

  let lastResult = null;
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
        return lastResult;
      }
    } catch (error) {
      lastResult = emptyResult(normalizedUrl, error?.message || String(error));
      if (attempt >= retries) {
        return lastResult;
      }
    }

    await wait(resolveRetryDelay(lastResult?.status || 0, attempt, retryDelayMs));
  }

  return lastResult || emptyResult(normalizedUrl, 'Fetch failed.');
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
