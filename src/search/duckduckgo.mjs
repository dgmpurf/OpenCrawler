import { sanitizeHtmlText } from '../utils/text.mjs';
import { requestUniversalHtml } from '../core/fetcher.mjs';
import { DEFAULT_REQUEST_TIMEOUT_MS } from '../core/retry.mjs';

export const DEFAULT_DUCKDUCKGO_SEARCH_BASE = (process.env.DUCKDUCKGO_SEARCH_BASE ?? 'https://duckduckgo.com').replace(
  /\/$/,
  '',
);

function decodeDuckDuckGoSearchUrl(rawUrl, searchBase = DEFAULT_DUCKDUCKGO_SEARCH_BASE) {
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
    const parsed = new URL(`${searchBase}${candidate}`);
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

export function parseDuckDuckGoSearchResults(html, limit) {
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

export async function searchSeedByDuckduckgo(query, count = 5, options = {}) {
  const keyword = String(query || '').trim();
  if (!keyword) {
    return [];
  }

  const maxCount = Number.isFinite(Number(count)) ? Math.max(1, Number(count)) : 5;
  const searchBase = options.searchBase || DEFAULT_DUCKDUCKGO_SEARCH_BASE;
  const result = await requestUniversalHtml(`${searchBase}/html/?q=${encodeURIComponent(keyword)}&s=0`, {
    userAgent: options.userAgent || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
    timeoutMs: options.timeoutMs || DEFAULT_REQUEST_TIMEOUT_MS,
    retries: options.retries || 2,
    retryDelayMs: options.retryDelayMs || 600,
  });

  if (!result.ok) {
    throw new Error(`DuckDuckGo search failed: ${result.statusText || result.error || 'unknown'}`);
  }

  return parseDuckDuckGoSearchResults(result.raw, maxCount);
}

