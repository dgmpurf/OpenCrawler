import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';
import { afterEach, test } from 'node:test';

import { extractCaixinPublicContent, matchUrl, caixinPublicAdapter } from '../src/adapters/caixin_public.mjs';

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

test('Caixin Public / 财新公开页 matchUrl accepts configured hosts and rejects unrelated domains', () => {
  assert.equal(matchUrl('https://caixin.com/article/synthetic-article.html'), true);
  assert.equal(matchUrl('https://www.caixin.com/article/synthetic-article.html'), true);
  assert.equal(matchUrl('https://news.caixin.com/synthetic-article.html'), true);
  assert.equal(matchUrl('https://example.com/synthetic-article.html'), false);
  assert.equal(matchUrl('http://127.0.0.1/synthetic-article.html'), false);
});

test('Caixin Public / 财新公开页 fixture extraction returns normalized public article fields', async () => {
  mockFetchHtml(await fixture('caixin_public_article_basic.html'));
  const result = await extractCaixinPublicContent('https://caixin.com/article/synthetic-article.html', {});

  assert.equal(result.success, true);
  assert.equal(Boolean(result.title), true);
  assert.equal(result.text.length > 120, true);
  assert.equal(Boolean(result.publishedAt), true);
  assert.equal(Boolean(result.canonicalUrl), true);
  assert.equal(result.quality >= 0.7, true);
  assert.equal(result.metadata.publicMode, true);
  assert.equal(result.metadata.requiresCredentials, false);
});

test('Caixin Public / 财新公开页 JSON-LD fixture extracts structured metadata', async () => {
  mockFetchHtml(await fixture('caixin_public_article_jsonld.html'));
  const result = await extractCaixinPublicContent('https://caixin.com/article/synthetic-article.html', {});

  assert.equal(Boolean(result.title), true);
  assert.equal(Boolean(result.author), true);
  assert.equal(Boolean(result.publishedAt), true);
  assert.equal(Array.isArray(result.metadata.structuredData.json_ld), true);
});

test('Caixin Public / 财新公开页 boilerplate noise is removed', async () => {
  mockFetchHtml(await fixture('caixin_public_article_noise.html'));
  const result = await extractCaixinPublicContent('https://caixin.com/article/synthetic-article.html', {});

  assert.equal(result.text.includes('Synthetic placeholder content'), true);
  assert.equal(result.text.includes('Advertisement'), false);
  assert.equal(result.text.includes('Copyright'), false);
});

test('Caixin Public / 财新公开页 adapter metadata is public-safe and comment-free', () => {
  assert.equal(caixinPublicAdapter.mode, 'public_safe');
  assert.equal(caixinPublicAdapter.selectableForReal, true);
  assert.equal(caixinPublicAdapter.capabilities.detail, true);
  assert.equal(caixinPublicAdapter.capabilities.comments, false);
  assert.equal(caixinPublicAdapter.capabilities.mock, false);
  assert.equal(caixinPublicAdapter.capabilities.publicMode, true);
  assert.equal(caixinPublicAdapter.capabilities.requiresCredentials, false);
  assert.equal(caixinPublicAdapter.safetyStatus.noLogin, true);
  assert.equal(caixinPublicAdapter.safetyStatus.noCookies, true);
  assert.equal(caixinPublicAdapter.safetyStatus.noCaptchaBypass, true);
  assert.equal(caixinPublicAdapter.safetyStatus.noProxyRotation, true);
  assert.equal(caixinPublicAdapter.safetyStatus.noPrivateNetworkAccess, true);
});
