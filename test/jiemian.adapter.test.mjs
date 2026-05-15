import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';

import { extractJiemianContent, matchUrl, jiemianAdapter } from '../src/adapters/jiemian.mjs';
import { findAdapter } from '../src/adapters/registry.mjs';

const fixtureDir = path.join(process.cwd(), 'test', 'fixtures', 'jiemian');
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

test('matchUrl accepts www.jiemian.com article URL', () => {
  assert.equal(matchUrl('https://www.jiemian.com/article/123456.html'), true);
});

test('matchUrl accepts m.jiemian.com article URL', () => {
  assert.equal(matchUrl('https://m.jiemian.com/article/123456.html'), true);
});

test('matchUrl rejects unrelated domains', () => {
  assert.equal(matchUrl('https://example.com/article/123456'), false);
});

test('extractContent returns title', async () => {
  const fixture = await loadFixture('article-basic.html');
  mockFetchHtml(fixture);
  const result = await extractJiemianContent('https://www.jiemian.com/article/123456.html', {});
  assert.equal(result.success, true);
  assert.equal(result.title, 'Jiemian Demo: Policy Debate');
});

test('extractContent returns non-empty text', async () => {
  const fixture = await loadFixture('article-basic.html');
  mockFetchHtml(fixture);
  const result = await extractJiemianContent('https://www.jiemian.com/article/123456.html', {});
  assert.equal(result.text.includes('first paragraph'), true);
  assert.equal(result.text.length > 0, true);
});

test('extractContent returns author/source when available', async () => {
  const fixture = await loadFixture('article-basic.html');
  mockFetchHtml(fixture);
  const result = await extractJiemianContent('https://www.jiemian.com/article/123456.html', {});
  assert.equal(result.author, 'Jiemian Reporter');
});

test('extractContent returns publishedAt when available', async () => {
  const fixture = await loadFixture('article-basic.html');
  mockFetchHtml(fixture);
  const result = await extractJiemianContent('https://www.jiemian.com/article/123456.html', {});
  assert.equal(result.publishedAt, '2026-02-01T09:30:00Z');
});

test('extractContent records matched selectors', async () => {
  const fixture = await loadFixture('article-basic.html');
  mockFetchHtml(fixture);
  const result = await extractJiemianContent('https://www.jiemian.com/article/123456.html', {});
  assert.equal(result.metadata.matchedSelectors.title, "meta[property='og:title']");
  assert.equal(typeof result.metadata.matchedSelectors.content, 'string');
});

test('extractContent records missing fields', async () => {
  const fixture = await loadFixture('article-alternative.html');
  mockFetchHtml(fixture);
  const result = await extractJiemianContent('https://www.jiemian.com/article/654321.html', {});
  assert.equal(result.metadata.missingFields.includes('author'), true);
  assert.equal(result.metadata.missingFields.includes('publishedAt'), true);
});

test('change detector metadata exists', async () => {
  const fixture = await loadFixture('article-basic.html');
  mockFetchHtml(fixture);
  const result = await extractJiemianContent('https://www.jiemian.com/article/123456.html', {});
  assert.equal(typeof result.metadata.templateChanged, 'boolean');
  assert.equal(typeof result.metadata.templateConfidence, 'number');
  assert.equal(Array.isArray(result.metadata.templateReasons), true);
  assert.equal(['low', 'medium', 'high'].includes(result.metadata.templateSeverity), true);
});

test('generic adapter is not chosen before jiemian for jiemian.com URL', () => {
  const matched = findAdapter('https://www.jiemian.com/article/123456.html');
  assert.equal(matched?.id, jiemianAdapter.id);
  assert.equal(matched?.id === 'generic-web', false);
});
