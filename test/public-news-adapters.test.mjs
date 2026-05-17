import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';
import { afterEach, test } from 'node:test';

import { extract36KrContent, matchUrl as match36KrUrl, thirtySixKrAdapter } from '../src/adapters/36kr.mjs';
import { extractHuxiuContent, matchUrl as matchHuxiuUrl, huxiuAdapter } from '../src/adapters/huxiu.mjs';
import { caixinPublicAdapter } from '../src/adapters/caixin_public.mjs';
import { sinaNewsAdapter } from '../src/adapters/sina_news.mjs';
import { findAdapter, getAdapterCapabilities } from '../src/adapters/registry.mjs';
import { createApiServer } from '../src/api/server.mjs';
import { validateExtractPreviewRequest } from '../src/api/request-validation.mjs';
import { classifyDiscoveredUrl } from '../src/discovery/site-map.mjs';
import { getPlatformReadiness } from '../src/platforms/readiness.mjs';
import { assertRealModeAllowed } from '../src/platforms/real-mode-guard.mjs';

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

async function getApi(pathname) {
  const server = await createApiServer({
    port: 0,
    host: '127.0.0.1',
    logger: {
      info() {},
      error() {},
    },
  });
  try {
    const response = await fetch(`http://127.0.0.1:${server.port}${pathname}`);
    return {
      status: response.status,
      payload: await response.json(),
    };
  } finally {
    await server.close();
  }
}

test('36Kr matchUrl accepts public article hosts and rejects unrelated domains', () => {
  assert.equal(match36KrUrl('https://www.36kr.com/p/123456'), true);
  assert.equal(match36KrUrl('https://m.36kr.com/p/123456'), true);
  assert.equal(match36KrUrl('https://news.36kr.com/p/123456'), true);
  assert.equal(match36KrUrl('https://example.com/p/123456'), false);
  assert.equal(match36KrUrl('http://127.0.0.1/p/123456'), false);
});

test('Huxiu matchUrl accepts public article hosts and rejects unrelated domains', () => {
  assert.equal(matchHuxiuUrl('https://www.huxiu.com/article/123456.html'), true);
  assert.equal(matchHuxiuUrl('https://m.huxiu.com/article/123456.html'), true);
  assert.equal(matchHuxiuUrl('https://news.huxiu.com/article/123456.html'), true);
  assert.equal(matchHuxiuUrl('https://example.com/article/123456.html'), false);
  assert.equal(matchHuxiuUrl('http://192.168.1.25/article/123456.html'), false);
});

test('36Kr fixture extraction returns normalized public article fields', async () => {
  mockFetchHtml(await fixture('36kr_article_basic.html'));
  const result = await extract36KrContent('https://www.36kr.com/p/300001', {});

  assert.equal(result.success, true);
  assert.equal(result.title, '36Kr Public Basic Fixture');
  assert.equal(result.text.includes('synthetic 36Kr fixture validates safe article extraction'), true);
  assert.equal(result.publishedAt, '2026-03-07T08:15:00Z');
  assert.equal(result.canonicalUrl, 'https://www.36kr.com/p/300001');
  assert.equal(result.quality >= 0.7, true);
  assert.equal(result.metadata.publicMode, true);
  assert.equal(result.metadata.requiresCredentials, false);
});

test('36Kr JSON-LD fixture preserves structured metadata and canonical URL', async () => {
  mockFetchHtml(await fixture('36kr_article_jsonld.html'));
  const result = await extract36KrContent('https://www.36kr.com/p/300002', {});

  assert.equal(result.title, '36Kr JSON-LD Fixture');
  assert.equal(result.author, '36Kr JSON Reporter');
  assert.equal(result.publishedAt, '2026-03-08T09:20:00Z');
  assert.equal(result.canonicalUrl, 'https://www.36kr.com/p/300002');
  assert.equal(Array.isArray(result.metadata.structuredData.json_ld), true);
  assert.equal(result.metadata.structuredData.json_ld.length >= 1, true);
});

test('36Kr boilerplate noise is removed', async () => {
  mockFetchHtml(await fixture('36kr_article_noise.html'));
  const result = await extract36KrContent('https://www.36kr.com/p/300003', {});

  assert.equal(result.text.includes('meaningful first paragraph'), true);
  assert.equal(result.text.includes('Advertisement'), false);
  assert.equal(result.text.includes('Copyright'), false);
});

test('Huxiu fixture extraction returns normalized public article fields', async () => {
  mockFetchHtml(await fixture('huxiu_article_basic.html'));
  const result = await extractHuxiuContent('https://www.huxiu.com/article/400001.html', {});

  assert.equal(result.success, true);
  assert.equal(result.title, 'Huxiu Public Basic Fixture');
  assert.equal(result.text.includes('synthetic Huxiu fixture validates safe article extraction'), true);
  assert.equal(result.publishedAt, '2026-03-10T07:45:00Z');
  assert.equal(result.canonicalUrl, 'https://www.huxiu.com/article/400001.html');
  assert.equal(result.quality >= 0.7, true);
  assert.equal(result.metadata.publicMode, true);
});

test('Huxiu OpenGraph fixture preserves OpenGraph fields', async () => {
  mockFetchHtml(await fixture('huxiu_article_opengraph.html'));
  const result = await extractHuxiuContent('https://www.huxiu.com/article/400002.html', {});

  assert.equal(result.title, 'Huxiu OpenGraph Fixture');
  assert.equal(result.description, 'Synthetic OpenGraph description for Huxiu public adapter tests.');
  assert.equal(result.metadata.structuredData.opengraph['og:image'], 'https://www.huxiu.com/images/opengraph-fixture.jpg');
  assert.equal(result.canonicalUrl, 'https://www.huxiu.com/article/400002.html');
});

test('Huxiu boilerplate noise is removed', async () => {
  mockFetchHtml(await fixture('huxiu_article_noise.html'));
  const result = await extractHuxiuContent('https://www.huxiu.com/article/400003.html', {});

  assert.equal(result.text.includes('meaningful first paragraph'), true);
  assert.equal(result.text.includes('Advertisement'), false);
  assert.equal(result.text.includes('Copyright'), false);
});

test('public news adapter metadata is public-safe and comment-free', async () => {
  for (const adapter of [thirtySixKrAdapter, huxiuAdapter, caixinPublicAdapter, sinaNewsAdapter]) {
    assert.equal(adapter.mode, 'public_safe');
    assert.equal(adapter.selectableForReal, true);
    assert.equal(adapter.capabilities.detail, true);
    assert.equal(adapter.capabilities.comments, false);
    assert.equal(adapter.capabilities.search, false);
    assert.equal(adapter.capabilities.creator, false);
    assert.equal(adapter.capabilities.mock, false);
    assert.equal(adapter.capabilities.publicMode, true);
    assert.equal(adapter.capabilities.realModeAvailable, true);
    assert.equal(adapter.capabilities.realModeEnabled, true);
    assert.equal(adapter.capabilities.requiresCredentials, false);
    assert.equal(adapter.safetyStatus.noLogin, true);
    assert.equal(adapter.safetyStatus.noCookies, true);
    assert.equal(adapter.safetyStatus.noCaptchaBypass, true);
    assert.equal(adapter.safetyStatus.noProxyRotation, true);
    assert.equal(adapter.safetyStatus.noPrivateNetworkAccess, true);

    const readiness = await getPlatformReadiness(adapter.id);
    const guard = assertRealModeAllowed(adapter.id, 'real', readiness, adapter);
    assert.equal(guard.ok, true);
  }
});

test('registry routes 36Kr and Huxiu before generic web fallback', () => {
  assert.equal(findAdapter('https://www.36kr.com/p/123456')?.id, '36kr');
  assert.equal(findAdapter('https://www.huxiu.com/article/123456.html')?.id, 'huxiu');
  assert.equal(findAdapter('https://www.caixin.com/article/synthetic-article.html')?.id, 'caixin_public');
  assert.equal(findAdapter('https://news.sina.com.cn/news/synthetic-article.shtml')?.id, 'sina_news');
  assert.equal(getAdapterCapabilities('36kr')?.comments, false);
  assert.equal(getAdapterCapabilities('huxiu')?.detail, true);
  assert.equal(getAdapterCapabilities('caixin_public')?.comments, false);
  assert.equal(getAdapterCapabilities('sina_news')?.detail, true);
});

test('adapter API exposes public news public-safe metadata', async () => {
  const list = await getApi('/api/v1/adapters');
  assert.equal(list.status, 200);
  const ids = list.payload.adapters.map((entry) => entry.id);
  for (const id of ['36kr', 'huxiu', 'caixin_public', 'sina_news']) {
    assert.equal(ids.includes(id), true);
  }

  for (const id of ['36kr', 'huxiu', 'caixin_public', 'sina_news']) {
    const detail = await getApi(`/api/v1/adapters/${id}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.payload.adapter.mode, 'public_safe');
    assert.equal(detail.payload.adapter.selectable_for_real, true);
    assert.equal(detail.payload.adapter.real_mode_available, true);
    assert.equal(detail.payload.adapter.requires_credentials, false);
    assert.equal(detail.payload.adapter.capabilities.detail, true);
    assert.equal(detail.payload.adapter.capabilities.comments, false);
    assert.equal(detail.payload.adapter.safety.no_login, true);
  }

  const bilibili = await getApi('/api/v1/adapters/bilibili');
  assert.equal(bilibili.payload.adapter.selectable_for_real, false);
  assert.equal(bilibili.payload.adapter.real_mode_available, false);
});

test('high-risk platform real readiness remains blocked', async () => {
  for (const id of ['bilibili', 'weibo', 'zhihu', 'tieba']) {
    const readiness = await getPlatformReadiness(id);
    assert.equal(readiness.real_mode_available, false);
    assert.equal(readiness.selectable_for_real, false);
  }
});

test('public news URLs classify as article-like without overfitting all URLs', () => {
  assert.equal(classifyDiscoveredUrl('https://www.36kr.com/p/123456', { baseUrl: 'https://www.36kr.com' }), 'article');
  assert.equal(classifyDiscoveredUrl('https://www.36kr.com/news/2026/03/10/story.html', { baseUrl: 'https://www.36kr.com' }), 'article');
  assert.equal(classifyDiscoveredUrl('https://www.huxiu.com/article/123456.html', { baseUrl: 'https://www.huxiu.com' }), 'article');
  assert.equal(classifyDiscoveredUrl('https://www.caixin.com/article/synthetic-article.html', { baseUrl: 'https://www.caixin.com' }), 'article');
  assert.equal(classifyDiscoveredUrl('https://news.sina.com.cn/news/synthetic-article.shtml', { baseUrl: 'https://news.sina.com.cn' }), 'article');
});

test('public news request validation rejects dangerous fields', () => {
  for (const field of ['login', 'cookies', 'proxy', 'captcha']) {
    const validation = validateExtractPreviewRequest({
      url: 'https://www.36kr.com/p/300001',
      html: '<html></html>',
      [field]: true,
    });
    assert.equal(validation.ok, false);
  }
});
