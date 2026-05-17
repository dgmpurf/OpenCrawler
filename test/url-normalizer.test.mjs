import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  canonicalizeUrl,
  normalizeHost,
  normalizePath,
  normalizeUrlForDedupe,
  stripTrackingParams,
} from '../src/core/url-normalizer.mjs';

test('normalizeUrlForDedupe strips tracking params, fragments, and sorts query params', () => {
  const normalized = normalizeUrlForDedupe(
    'https://EXAMPLE.com:443/article/?utm_source=newsletter&b=2&a=1#comments',
  );

  assert.equal(normalized, 'https://example.com/article?a=1&b=2');
});

test('canonicalizeUrl preserves meaningful query params', () => {
  const normalized = canonicalizeUrl('https://example.com/search?q=%E9%BE%99%E8%99%BE&page=2');

  assert.equal(normalized, 'https://example.com/search?page=2&q=%E9%BE%99%E8%99%BE');
});

test('stripTrackingParams removes common click identifiers', () => {
  const stripped = stripTrackingParams('https://example.com/a?id=42&fbclid=x&gclid=y&spm=z');

  assert.equal(stripped, 'https://example.com/a?id=42');
});

test('normalizes host casing and path trailing slash safely', () => {
  assert.equal(normalizeHost('WWW.Example.COM'), 'www.example.com');
  assert.equal(normalizePath('/news/'), '/news');
  assert.equal(normalizePath('/'), '/');
});

test('rejects unsafe private URLs instead of normalizing them', () => {
  assert.throws(() => normalizeUrlForDedupe('http://127.0.0.1/admin'), /unsafe|private|localhost/i);
  assert.throws(() => normalizeUrlForDedupe('file:///tmp/data'), /protocol|unsafe/i);
});
