import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';
import { afterEach, test } from 'node:test';

import { genericWebAdapter } from '../src/adapters/generic-web.mjs';
import { jiemianAdapter, extractJiemianContent } from '../src/adapters/jiemian.mjs';
import { thePaperAdapter, extractThePaperContent } from '../src/adapters/the-paper.mjs';
import { assertRealModeAllowed } from '../src/platforms/real-mode-guard.mjs';
import { getPlatformReadiness } from '../src/platforms/readiness.mjs';
import { createApiServer } from '../src/api/server.mjs';
import { parseRssFeed, parseSitemapUrlset } from '../src/discovery/feed-models.mjs';
import { buildSeedsFromFeedItems, buildSeedsFromSitemapEntries } from '../src/discovery/feed_seed_builder.mjs';
import { extractArticleContentV2 } from '../src/parser/content-extractor-v2.mjs';
import { loadDefaultProfile } from '../src/parser/profile-loader.mjs';
import { validateExtractPreviewRequest, validateMapRequest } from '../src/api/request-validation.mjs';

const fixtureDir = path.join(process.cwd(), 'tests', 'fixtures', 'public_mode');
const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

async function fixture(fileName) {
  return readFile(path.join(fixtureDir, fileName), 'utf8');
}

function mockFetchHtml(html) {
  globalThis.fetch = async () =>
    new Response(html, {
      status: 200,
      statusText: 'OK',
      headers: { 'content-type': 'text/html; charset=utf-8' },
    });
}

async function withServer({ route = '/api/v1/extract/preview', body, discoveryFetcher } = {}) {
  const server = await createApiServer({
    port: 0,
    host: '127.0.0.1',
    logger: {
      info() {},
      error() {},
    },
    discoveryFetcher,
  });
  try {
    const response = await fetch(`http://127.0.0.1:${server.port}${route}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    return {
      response,
      payload: await response.json(),
    };
  } finally {
    await server.close();
  }
}

test('generic_web metadata reports public-safe real mode', () => {
  assert.equal(genericWebAdapter.mode, 'public_safe');
  assert.equal(genericWebAdapter.capabilities.detail, true);
  assert.equal(genericWebAdapter.capabilities.genericWeb, true);
  assert.equal(genericWebAdapter.capabilities.feed, true);
  assert.equal(genericWebAdapter.capabilities.sitemap, true);
  assert.equal(genericWebAdapter.capabilities.mock, false);
  assert.equal(genericWebAdapter.capabilities.publicMode, true);
  assert.equal(genericWebAdapter.capabilities.realModeAvailable, true);
  assert.equal(genericWebAdapter.capabilities.realModeEnabled, true);
  assert.equal(genericWebAdapter.capabilities.requiresCredentials, false);
  assert.equal(genericWebAdapter.safetyStatus.noLogin, true);
  assert.equal(genericWebAdapter.safetyStatus.noCookies, true);
  assert.equal(genericWebAdapter.safetyStatus.noPrivateNetworkAccess, true);
});

test('the_paper and jiemian metadata report public-safe article mode', () => {
  for (const adapter of [thePaperAdapter, jiemianAdapter]) {
    assert.equal(adapter.mode, 'public_safe');
    assert.equal(adapter.capabilities.detail, true);
    assert.equal(adapter.capabilities.comments, false);
    assert.equal(adapter.capabilities.mock, false);
    assert.equal(adapter.capabilities.publicMode, true);
    assert.equal(adapter.capabilities.realModeAvailable, true);
    assert.equal(adapter.capabilities.realModeEnabled, true);
    assert.equal(adapter.capabilities.requiresCredentials, false);
    assert.equal(adapter.safetyStatus.noLogin, true);
    assert.equal(adapter.safetyStatus.noCookies, true);
    assert.equal(adapter.safetyStatus.noCaptchaBypass, true);
    assert.equal(adapter.safetyStatus.noProxyRotation, true);
  }
});

test('real mode guard allows generic public web but blocks high-risk Bilibili', async () => {
  const generic = await getPlatformReadiness('generic_web');
  const bilibili = await getPlatformReadiness('bilibili');
  const genericGuard = assertRealModeAllowed('generic_web', 'real', generic, genericWebAdapter);
  const bilibiliGuard = assertRealModeAllowed('bilibili', 'real', bilibili, {
    capabilities: { mock: true },
  });

  assert.equal(genericGuard.ok, true);
  assert.equal(bilibiliGuard.ok, false);
  assert.equal(bilibiliGuard.error.code, 'REAL_MODE_CONTRACT_ONLY');
});

test('generic_web extracts article title and text from JSON-LD page', async () => {
  const html = await fixture('generic_article_jsonld.html');
  mockFetchHtml(html);
  const result = await genericWebAdapter.extractContent('https://example.com/news/public-jsonld', {});

  assert.equal(result.success, true);
  assert.equal(result.title, 'Public JSON-LD Article Fixture');
  assert.equal(result.text.includes('safe crawler hardening path'), true);
  assert.equal(Array.isArray(result.metadata.structuredData.json_ld), true);
  assert.equal(result.metadata.structuredData.json_ld.length >= 1, true);
  assert.equal(result.quality >= 0.7, true);
});

test('generic_web extracts OpenGraph title description and image', async () => {
  const html = await fixture('generic_article_opengraph.html');
  mockFetchHtml(html);
  const result = await genericWebAdapter.extractContent('https://example.com/news/public-og', {});

  assert.equal(result.title, 'Public OpenGraph Article Fixture');
  assert.equal(result.metadata.description, 'Synthetic OpenGraph description for public mode.');
  assert.equal(result.metadata.structuredData.opengraph['og:image'], 'https://example.com/images/opengraph-public.jpg');
  assert.equal(result.metadata.engine === 'opengraph' || result.metadata.engine === 'selector-profile', true);
});

test('generic_web falls back to readability when structured metadata is missing', async () => {
  const html = await fixture('generic_article_readability.html');
  const profile = await loadDefaultProfile();
  const article = extractArticleContentV2(html, {
    url: 'https://example.com/news/readability',
    finalUrl: 'https://example.com/news/readability',
    profile,
  });

  assert.equal(article.text.includes('readability-only fixture'), true);
  assert.equal(article.text.includes('Navigation Home'), false);
  assert.equal(article.extraction.quality >= 0.5, true);
});

test('boilerplate noise is removed without crashing extraction', async () => {
  const html = await fixture('generic_article_noise.html');
  const article = extractArticleContentV2(html, {
    url: 'https://example.com/news/noise',
    finalUrl: 'https://example.com/news/noise',
    profile: await loadDefaultProfile(),
  });

  assert.equal(article.text.includes('meaningful first paragraph'), true);
  assert.equal(article.text.includes('Advertisement'), false);
  assert.equal(article.text.includes('Copyright'), false);
});

test('canonical URL is preserved', async () => {
  const html = await fixture('generic_article_canonical.html');
  const article = extractArticleContentV2(html, {
    url: 'https://example.com/news/canonical-source',
    finalUrl: 'https://example.com/news/canonical-source',
    profile: await loadDefaultProfile(),
  });

  assert.equal(article.canonical_url, 'https://example.com/news/canonical-target');
  assert.equal(article.title, 'Public Canonical Article Fixture');
});

test('low-quality public article produces warning metadata but does not crash', () => {
  const article = extractArticleContentV2('<html><body><nav>Home Search Tags</nav></body></html>', {
    url: 'https://example.com/news/low-quality',
    finalUrl: 'https://example.com/news/low-quality',
  });

  assert.equal(article.extraction.quality < 0.5, true);
  assert.equal(Array.isArray(article.extraction.warnings), true);
});

test('RSS feed becomes article seeds', async () => {
  const parsed = parseRssFeed(await fixture('rss_to_article_seed.xml'));
  const seeds = buildSeedsFromFeedItems(parsed.items, {
    base_url: 'https://example.com',
    same_domain_only: true,
  });

  assert.equal(parsed.items.length, 1);
  assert.equal(seeds.length, 1);
  assert.equal(seeds[0].type, 'article');
  assert.equal(seeds[0].url, 'https://example.com/news/2026/03/06/feed-article-one.html');
});

test('sitemap urlset becomes article seeds', async () => {
  const parsed = parseSitemapUrlset(await fixture('sitemap_to_article_seed.xml'));
  const seeds = buildSeedsFromSitemapEntries(parsed.entries, {
    base_url: 'https://example.com',
    same_domain_only: true,
    include_types: ['article'],
  });

  assert.equal(parsed.entries.length, 1);
  assert.equal(seeds.length, 1);
  assert.equal(seeds[0].type, 'article');
  assert.equal(seeds[0].url, 'https://example.com/news/2026/03/06/public-article-one.html');
});

test('the_paper fixture extracts title text and published_at', async () => {
  mockFetchHtml(await fixture('the_paper_public_article.html'));
  const result = await extractThePaperContent('https://www.thepaper.cn/newsDetail_forward_220001', {});

  assert.equal(result.title, 'The Paper Public Fixture');
  assert.equal(result.text.includes('safe public-mode hardening tests'), true);
  assert.equal(result.publishedAt, '2026-03-04T11:30:00Z');
});

test('jiemian fixture extracts title text and published_at', async () => {
  mockFetchHtml(await fixture('jiemian_public_article.html'));
  const result = await extractJiemianContent('https://www.jiemian.com/article/220001.html', {});

  assert.equal(result.title, 'Jiemian Public Fixture');
  assert.equal(result.text.includes('safe public-mode hardening tests'), true);
  assert.equal(result.publishedAt, '2026-03-05T12:45:00Z');
});

test('unsafe private URLs are still blocked', () => {
  assert.equal(genericWebAdapter.matchUrl('http://127.0.0.1/private'), false);
  assert.equal(genericWebAdapter.matchUrl('http://192.168.1.25/private'), false);
});

test('public-mode request validation rejects login cookie proxy and captcha fields', () => {
  for (const field of ['login', 'cookies', 'proxy', 'captcha']) {
    const extract = validateExtractPreviewRequest({
      url: 'https://example.com/news/public',
      html: '<html></html>',
      [field]: true,
    });
    const map = validateMapRequest({
      url: 'https://example.com',
      [field]: true,
    });
    assert.equal(extract.ok, false);
    assert.equal(map.ok, false);
  }
});

test('extract preview response includes public-safe metadata', async () => {
  const html = await fixture('generic_article_jsonld.html');
  const { response, payload } = await withServer({
    body: {
      url: 'https://example.com/news/public-jsonld',
      html,
    },
  });

  assert.equal(response.status, 200);
  assert.equal(payload.ok, true);
  assert.equal(payload.mode, 'public_safe');
  assert.equal(payload.adapter_id, 'generic_web');
  assert.equal(payload.public_mode, true);
  assert.equal(payload.requires_credentials, false);
  assert.equal(payload.safety.no_login, true);
  assert.equal(typeof payload.extraction.quality, 'number');
});

test('map response includes public-safe discovery metadata', async () => {
  const html = '<html><head><link rel="alternate" type="application/rss+xml" href="/feed.xml"></head><body><a href="/news/public-map">Public map article</a></body></html>';
  const sitemap = await fixture('sitemap_to_article_seed.xml');
  const { response, payload } = await withServer({
    route: '/api/v1/map',
    body: {
      url: 'https://example.com',
      max_urls: 5,
    },
    discoveryFetcher: async (url) => {
      if (String(url).endsWith('/robots.txt')) {
        return { ok: true, body: 'Sitemap: https://example.com/sitemap.xml', finalUrl: String(url) };
      }
      if (String(url).endsWith('/sitemap.xml')) {
        return { ok: true, body: sitemap, finalUrl: String(url) };
      }
      return { ok: true, body: html, finalUrl: 'https://example.com' };
    },
  });

  assert.equal(response.status, 200);
  assert.equal(payload.ok, true);
  assert.equal(payload.mode, 'public_safe');
  assert.equal(payload.metadata.mode, 'public_safe');
  assert.equal(payload.metadata.same_domain_only, true);
  assert.equal(payload.metadata.discovery_sources.includes('sitemap'), true);
  assert.equal(payload.metadata.discovery_sources.includes('rss'), true);
});
