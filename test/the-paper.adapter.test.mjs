import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';

import { extractThePaperContent, matchUrl, thePaperAdapter } from '../src/adapters/the-paper.mjs';
import { findAdapter } from '../src/adapters/registry.mjs';

const fixtureDir = path.join(process.cwd(), 'test', 'fixtures', 'the_paper');
const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

async function loadFixture(fileName) {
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

test('matchUrl accepts www.thepaper.cn article URL', () => {
  assert.equal(matchUrl('https://www.thepaper.cn/newsDetail_forward_123456'), true);
});

test('matchUrl accepts m.thepaper.cn article URL', () => {
  assert.equal(matchUrl('https://m.thepaper.cn/newsDetail_forward_123456'), true);
});

test('matchUrl rejects unrelated domains', () => {
  assert.equal(matchUrl('https://example.com/news'), false);
});

test('extractContent returns title', async () => {
  const fixture = await loadFixture('article-basic.html');
  mockFetchHtml(fixture);
  const result = await extractThePaperContent('https://www.thepaper.cn/newsDetail_forward_123456', {});
  assert.equal(result.success, true);
  assert.equal(result.title, 'The Paper Demo: Product Launch');
});

test('extractContent returns non-empty text', async () => {
  const fixture = await loadFixture('article-basic.html');
  mockFetchHtml(fixture);
  const result = await extractThePaperContent('https://www.thepaper.cn/newsDetail_forward_123456', {});
  assert.equal(result.text.includes('first paragraph'), true);
  assert.equal(result.text.length > 0, true);
});

test('extractContent returns publishedAt when available', async () => {
  const fixture = await loadFixture('article-basic.html');
  mockFetchHtml(fixture);
  const result = await extractThePaperContent('https://m.thepaper.cn/newsDetail_forward_123456', {});
  assert.equal(result.publishedAt, '2026-01-02T10:00:00Z');
});

test('extractContent records matched selectors', async () => {
  const fixture = await loadFixture('article-basic.html');
  mockFetchHtml(fixture);
  const result = await extractThePaperContent('https://www.thepaper.cn/newsDetail_forward_123456', {});
  assert.equal(result.metadata.matchedSelectors.title, "meta[property='og:title']");
  assert.equal(typeof result.metadata.matchedSelectors.content, 'string');
});

test('extractContent records missing fields', async () => {
  const fixture = await loadFixture('article-alternative.html');
  mockFetchHtml(fixture);
  const result = await extractThePaperContent('https://www.thepaper.cn/newsDetail_forward_654321', {});
  assert.equal(result.metadata.missingFields.includes('author'), true);
  assert.equal(result.metadata.missingFields.includes('publishedAt'), true);
});

test('change detector metadata exists', async () => {
  const fixture = await loadFixture('article-basic.html');
  mockFetchHtml(fixture);
  const result = await extractThePaperContent('https://www.thepaper.cn/newsDetail_forward_123456', {});
  assert.equal(typeof result.metadata.templateChanged, 'boolean');
  assert.equal(typeof result.metadata.templateConfidence, 'number');
  assert.equal(Array.isArray(result.metadata.templateReasons), true);
  assert.equal(['low', 'medium', 'high'].includes(result.metadata.templateSeverity), true);
});

test('generic adapter is not chosen before the paper for thepaper.cn URL', () => {
  const matched = findAdapter('https://www.thepaper.cn/newsDetail_forward_123456');
  assert.equal(matched?.id, thePaperAdapter.id);
  assert.equal(matched?.id === 'generic-web', false);
});
