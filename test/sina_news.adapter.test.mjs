import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';
import { afterEach, test } from 'node:test';

import { extractSinaNewsContent, matchUrl, sinaNewsAdapter } from '../src/adapters/sina_news.mjs';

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

test('Sina News / 新浪新闻公开页 matchUrl accepts configured hosts and rejects unrelated domains', () => {
  assert.equal(matchUrl('https://sina.com.cn/news/synthetic-article.html'), true);
  assert.equal(matchUrl('https://news.sina.com.cn/synthetic-article.html'), true);
  assert.equal(matchUrl('https://www.sina.com.cn/news/synthetic-article.html'), true);
  assert.equal(matchUrl('https://example.com/synthetic-article.html'), false);
  assert.equal(matchUrl('http://127.0.0.1/synthetic-article.html'), false);
});

test('Sina News / 新浪新闻公开页 fixture extraction returns normalized public article fields', async () => {
  mockFetchHtml(await fixture('sina_news_article_basic.html'));
  const result = await extractSinaNewsContent('https://sina.com.cn/news/synthetic-article.html', {});

  assert.equal(result.success, true);
  assert.equal(Boolean(result.title), true);
  assert.equal(result.text.length > 120, true);
  assert.equal(Boolean(result.publishedAt), true);
  assert.equal(Boolean(result.canonicalUrl), true);
  assert.equal(result.quality >= 0.7, true);
  assert.equal(result.metadata.publicMode, true);
  assert.equal(result.metadata.requiresCredentials, false);
});

test('Sina News / 新浪新闻公开页 JSON-LD fixture extracts structured metadata', async () => {
  mockFetchHtml(await fixture('sina_news_article_jsonld.html'));
  const result = await extractSinaNewsContent('https://sina.com.cn/news/synthetic-article.html', {});

  assert.equal(Boolean(result.title), true);
  assert.equal(Boolean(result.author), true);
  assert.equal(Boolean(result.publishedAt), true);
  assert.equal(Array.isArray(result.metadata.structuredData.json_ld), true);
});

test('Sina News / 新浪新闻公开页 boilerplate noise is removed', async () => {
  mockFetchHtml(await fixture('sina_news_article_noise.html'));
  const result = await extractSinaNewsContent('https://sina.com.cn/news/synthetic-article.html', {});

  assert.equal(result.text.includes('Synthetic placeholder content'), true);
  assert.equal(result.text.includes('Advertisement'), false);
  assert.equal(result.text.includes('Copyright'), false);
});

test('Sina News / 新浪新闻公开页 adapter metadata is public-safe and comment-free', () => {
  assert.equal(sinaNewsAdapter.mode, 'public_safe');
  assert.equal(sinaNewsAdapter.selectableForReal, true);
  assert.equal(sinaNewsAdapter.capabilities.detail, true);
  assert.equal(sinaNewsAdapter.capabilities.comments, false);
  assert.equal(sinaNewsAdapter.capabilities.mock, false);
  assert.equal(sinaNewsAdapter.capabilities.publicMode, true);
  assert.equal(sinaNewsAdapter.capabilities.requiresCredentials, false);
  assert.equal(sinaNewsAdapter.safetyStatus.noLogin, true);
  assert.equal(sinaNewsAdapter.safetyStatus.noCookies, true);
  assert.equal(sinaNewsAdapter.safetyStatus.noCaptchaBypass, true);
  assert.equal(sinaNewsAdapter.safetyStatus.noProxyRotation, true);
  assert.equal(sinaNewsAdapter.safetyStatus.noPrivateNetworkAccess, true);
});
