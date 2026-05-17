import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeCrawlRequest,
  normalizeMapRequest,
  normalizeDiscoverAndStartRequest,
  validateCrawlRequest,
  validateMapRequest,
  validateDiscoverAndStartRequest,
} from '../src/api/request-validation.mjs';

test('accepts valid urls request', () => {
  const result = validateCrawlRequest({
    urls: ['https://example.com/a', 'https://example.com/b'],
    maxPages: 3,
    maxDepth: 2,
  });
  assert.equal(result.ok, true);
  assert.equal(result.value.urls.length, 2);
  assert.equal(result.value.maxPages, 3);
  assert.equal(result.value.maxDepth, 2);
});

test('accepts valid query request', () => {
  const result = validateCrawlRequest({
    query: 'openclaw crawler',
    delayMs: 800,
  });
  assert.equal(result.ok, true);
  assert.equal(result.value.query, 'openclaw crawler');
  assert.equal(result.value.delayMs, 800);
});

test('rejects missing urls/query', () => {
  const result = validateCrawlRequest({
    maxPages: 2,
  });
  assert.equal(result.ok, false);
  assert.equal(result.error.includes('At least one of "urls" or "query"'), true);
});

test('caps maxPages', () => {
  const validated = validateCrawlRequest({ urls: ['https://example.com'], maxPages: 999, maxDepth: 1 });
  assert.equal(validated.ok, true);
  assert.equal(validated.value.maxPages, 50);
});

test('caps maxDepth', () => {
  const validated = validateCrawlRequest({ urls: ['https://example.com'], maxDepth: 9 });
  assert.equal(validated.ok, true);
  assert.equal(validated.value.maxDepth, 3);
});

test('rejects dangerous fields', () => {
  const withCookies = validateCrawlRequest({
    urls: ['https://example.com'],
    cookies: { a: 1 },
  });
  assert.equal(withCookies.ok, false);
  assert.equal(withCookies.error.includes('Rejected dangerous field: cookies'), true);

  const withAuthHeader = validateCrawlRequest({
    query: 'news',
    headers: { authorization: 'secret' },
  });
  assert.equal(withAuthHeader.ok, false);
  assert.equal(withAuthHeader.error.includes('headers.Authorization'), true);

  const withBrowserProfile = validateCrawlRequest({
    query: 'news',
    browser_profile: 'default',
  });
  assert.equal(withBrowserProfile.ok, false);
  assert.match(withBrowserProfile.error, /browser_profile/);
});

test('normalizes booleans', () => {
  const normalized = normalizeCrawlRequest({
    urls: ['https://example.com'],
    scrapeContent: false,
    grabComments: true,
    onlyComments: true,
    useRobots: true,
    useTemplateRepair: false,
    includeSubdomain: true,
  });
  assert.equal(normalized.scrapeContent, false);
  assert.equal(normalized.grabComments, true);
  assert.equal(normalized.onlyComments, true);
  assert.equal(normalized.useRobots, true);
  assert.equal(normalized.useTemplateRepair, false);
  assert.equal(normalized.includeSubdomain, true);
});

test('accepts cache and dedupe request options', () => {
  const result = validateCrawlRequest({
    urls: ['https://example.com'],
    use_cache: true,
    cache_ttl_seconds: 120,
    dedupe: false,
  });

  assert.equal(result.ok, true);
  assert.equal(result.value.useCache, true);
  assert.equal(result.value.cacheTtlSeconds, 120);
  assert.equal(result.value.dedupe, false);
});

test('rejects dangerous cache-adjacent fields', () => {
  const withCredentials = validateCrawlRequest({
    urls: ['https://example.com'],
    credentials: { token: 'secret' },
  });
  assert.equal(withCredentials.ok, false);
  assert.match(withCredentials.error, /credentials/);

  const withStealth = validateCrawlRequest({
    urls: ['https://example.com'],
    stealth: true,
  });
  assert.equal(withStealth.ok, false);
  assert.match(withStealth.error, /stealth/);
});

test('accepts valid map request', () => {
  const result = validateMapRequest({
    url: 'https://example.com',
    max_urls: 80,
    include_external: true,
    include_feeds: false,
    include_sitemaps: true,
  });
  assert.equal(result.ok, true);
  assert.equal(result.value.url, 'https://example.com');
  assert.equal(result.value.max_urls, 80);
  assert.equal(result.value.include_external, true);
});

test('accepts legacy camelCase map keys', () => {
  const result = validateMapRequest({
    url: 'https://example.com',
    maxUrls: 120,
    includeExternal: true,
    includeFeeds: false,
    includeSitemaps: false,
  });
  assert.equal(result.ok, true);
  assert.equal(result.value.max_urls, 120);
  assert.equal(result.value.include_external, true);
  assert.equal(result.value.include_feeds, false);
  assert.equal(result.value.include_sitemaps, false);
});

test('rejects map request without url', () => {
  const result = validateMapRequest({});
  assert.equal(result.ok, false);
  assert.equal(result.error.includes('is required'), true);
});

test('normalizes map booleans', () => {
  const normalized = normalizeMapRequest({
    url: 'https://example.com',
    include_external: true,
    include_feeds: '0',
    include_sitemaps: '1',
    use_cache: '1',
    dedupe: '0',
    max_urls: 0,
  });
  assert.equal(normalized.include_external, true);
  assert.equal(normalized.include_feeds, false);
  assert.equal(normalized.include_sitemaps, true);
  assert.equal(normalized.use_cache, true);
  assert.equal(normalized.dedupe, false);
  assert.equal(normalized.max_urls, 50);
});

test('accepts valid discover-and-start request', () => {
  const result = validateDiscoverAndStartRequest({
    url: 'https://example.com',
    max_discovered_urls: 120,
    max_crawl_urls: 30,
    include_types: ['article', 'feed'],
    exclude_types: ['external'],
    include_external: false,
    same_domain_only: true,
    start_crawl: false,
    platforms: ['generic_web'],
  });
  assert.equal(result.ok, true);
  assert.equal(result.value.max_discovered_urls, 120);
  assert.equal(result.value.max_crawl_urls, 30);
  assert.equal(result.value.include_external, false);
  assert.equal(result.value.same_domain_only, true);
  assert.equal(result.value.start_crawl, false);
  assert.equal(result.value.platforms.includes('generic_web'), true);
});

test('rejects discover-and-start unsafe url', () => {
  const result = validateDiscoverAndStartRequest({
    url: 'file:///etc/passwd',
    start_crawl: false,
  });
  assert.equal(result.ok, false);
  assert.equal(result.error.includes('protocol') || result.error.includes('Invalid'), true);
});

test('accepts legacy discover-and-start camelCase keys', () => {
  const result = validateDiscoverAndStartRequest({
    url: 'https://example.com',
    maxDiscoveredUrls: 120,
    maxCrawlUrls: 30,
    includeTypes: ['article'],
    excludeTypes: ['unknown'],
    includeExternal: false,
    sameDomainOnly: true,
    startCrawl: false,
    includeFeeds: false,
    includeSitemaps: false,
  });
  assert.equal(result.ok, true);
  assert.equal(result.value.max_discovered_urls, 120);
  assert.equal(result.value.max_crawl_urls, 30);
  assert.equal(result.value.include_external, false);
  assert.equal(result.value.same_domain_only, true);
  assert.equal(result.value.include_feeds, false);
  assert.equal(result.value.include_sitemaps, false);
  assert.equal(result.value.start_crawl, false);
});

test('caps discover-and-start max values', () => {
  const result = validateDiscoverAndStartRequest({
    url: 'https://example.com',
    max_discovered_urls: 99999,
    max_crawl_urls: 999,
  });
  assert.equal(result.ok, true);
  assert.equal(result.value.max_discovered_urls, 500);
  assert.equal(result.value.max_crawl_urls, 100);
});

test('normalizes discover-and-start booleans', () => {
  const normalized = normalizeDiscoverAndStartRequest({
    url: 'https://example.com',
    include_external: '1',
    same_domain_only: '0',
    start_crawl: '0',
    include_feeds: 'yes',
    include_sitemaps: false,
    use_cache: 'yes',
    dedupe: 'no',
  });
  assert.equal(normalized.include_external, true);
  assert.equal(normalized.same_domain_only, false);
  assert.equal(normalized.start_crawl, false);
  assert.equal(normalized.include_feeds, true);
  assert.equal(normalized.include_sitemaps, false);
  assert.equal(normalized.use_cache, true);
  assert.equal(normalized.dedupe, false);
});

test('rejects discover-and-start invalid type fields', () => {
  const invalid = validateDiscoverAndStartRequest({
    url: 'https://example.com',
    max_discovered_urls: 'bad',
  });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.error.includes('max_discovered_urls'), true);

  const invalidBool = validateDiscoverAndStartRequest({
    url: 'https://example.com',
    start_crawl: 'yes',
  });
  assert.equal(invalidBool.ok, false);
  assert.equal(invalidBool.error.includes('start_crawl'), true);
});
