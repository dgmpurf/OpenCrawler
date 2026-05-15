import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeCrawlRequest,
  validateCrawlRequest,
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
    headers: { Authorization: 'secret' },
  });
  assert.equal(withAuthHeader.ok, false);
  assert.equal(withAuthHeader.error.includes('headers.Authorization'), true);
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
