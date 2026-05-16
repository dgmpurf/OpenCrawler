import { test } from 'node:test';
import assert from 'node:assert/strict';

import { extractBilibiliUrls, extractUrlsFromText, normalizeDetectedUrls } from '../src/agent/url-detection.mjs';

test('extracts one URL', () => {
  assert.deepEqual(extractUrlsFromText('crawl https://example.com/a'), ['https://example.com/a']);
});

test('strips trailing punctuation', () => {
  assert.deepEqual(extractUrlsFromText('抓取 https://example.com/a。'), ['https://example.com/a']);
});

test('dedupes URLs', () => {
  assert.deepEqual(extractUrlsFromText('https://example.com/a https://example.com/a'), ['https://example.com/a']);
});

test('extracts Bilibili URL', () => {
  assert.deepEqual(
    extractBilibiliUrls('评论 https://www.bilibili.com/video/BV1234567890'),
    ['https://www.bilibili.com/video/BV1234567890'],
  );
});

test('rejects invalid URL', () => {
  assert.deepEqual(normalizeDetectedUrls(['not-a-url', 'file:///etc/passwd']), []);
});
