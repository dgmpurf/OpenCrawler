import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, test } from 'node:test';

import { createCrawlCache } from '../src/cache/crawl-cache.mjs';
import { createObservabilityCollector } from '../src/core/observability.mjs';
import { fetchHtml } from '../src/core/fetcher.mjs';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('returns ok true for text/html', async () => {
  globalThis.fetch = async () =>
    new Response('<html><title>ok</title></html>', {
      status: 200,
      statusText: 'OK',
      headers: { 'content-type': 'text/html; charset=utf-8' },
    });

  const result = await fetchHtml('https://example.com/a');

  assert.equal(result.ok, true);
  assert.equal(result.status, 200);
  assert.match(result.body, /<title>ok<\/title>/);
});

test('rejects unsafe URL before fetch', async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return new Response('should not fetch');
  };

  const result = await fetchHtml('http://localhost/');

  assert.equal(result.ok, false);
  assert.equal(calls, 0);
  assert.match(result.error, /unsafe/i);
});

test('handles timeout or fetch error as ok false', async () => {
  globalThis.fetch = async () => {
    throw new Error('network timeout');
  };

  const result = await fetchHtml('https://example.com/a', { retries: 0 });

  assert.equal(result.ok, false);
  assert.match(result.error, /network timeout/);
});

test('enforces maxBytes', async () => {
  globalThis.fetch = async () =>
    new Response('too large', {
      status: 200,
      headers: {
        'content-type': 'text/plain',
        'content-length': '9',
      },
    });

  const result = await fetchHtml('https://example.com/a', { maxBytes: 4 });

  assert.equal(result.ok, false);
  assert.match(result.error, /maxBytes/);
});

test('cache miss calls fetch and includes stored metadata', async () => {
  const cacheDir = await mkdtemp(path.join(tmpdir(), 'opencrawler-fetch-cache-'));
  try {
    const cache = createCrawlCache({ cacheDir });
    let calls = 0;
    globalThis.fetch = async () => {
      calls += 1;
      return new Response('<html><title>cached</title></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      });
    };

    const result = await fetchHtml('https://example.com/cache?utm_source=x&id=1#frag', { cache });

    assert.equal(result.ok, true);
    assert.equal(calls, 1);
    assert.equal(result.metadata.cache.hit, false);
    assert.equal(result.metadata.cache.stored, true);
  } finally {
    await rm(cacheDir, { recursive: true, force: true });
  }
});

test('cache hit does not call fetch', async () => {
  const cacheDir = await mkdtemp(path.join(tmpdir(), 'opencrawler-fetch-cache-'));
  try {
    const cache = createCrawlCache({ cacheDir });
    let calls = 0;
    globalThis.fetch = async () => {
      calls += 1;
      return new Response('<html><title>cached</title></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      });
    };

    await fetchHtml('https://example.com/cache?utm_medium=email&id=1', { cache });
    const second = await fetchHtml('https://EXAMPLE.com/cache?id=1#comments', { cache });

    assert.equal(calls, 1);
    assert.equal(second.ok, true);
    assert.equal(second.metadata.cache.hit, true);
    assert.equal(second.metadata.cache.stored, false);
    assert.match(second.body, /cached/);
  } finally {
    await rm(cacheDir, { recursive: true, force: true });
  }
});

test('successful fetch emits observability started and finished events', async () => {
  const observability = createObservabilityCollector();
  globalThis.fetch = async () =>
    new Response('<html><title>ok</title></html>', {
      status: 200,
      statusText: 'OK',
      headers: { 'content-type': 'text/html' },
    });

  const result = await fetchHtml('https://example.com/observed', { observability });

  assert.equal(result.ok, true);
  const summary = observability.getSummary();
  assert.equal(summary.fetch.started, 1);
  assert.equal(summary.fetch.succeeded, 1);
});

test('failed fetch includes normalized error and emits failed event', async () => {
  const observability = createObservabilityCollector();
  globalThis.fetch = async () => {
    throw new Error('network timeout');
  };

  const result = await fetchHtml('https://example.com/fail', { retries: 0, observability });

  assert.equal(result.ok, false);
  assert.equal(result.errorDetail.code, 'timeout');
  assert.equal(result.metadata.error.code, 'timeout');
  assert.equal(observability.getSummary().fetch.failed, 1);
});

test('cache hit emits cache warning metadata', async () => {
  const cacheDir = await mkdtemp(path.join(tmpdir(), 'opencrawler-fetch-cache-'));
  try {
    const cache = createCrawlCache({ cacheDir });
    const observability = createObservabilityCollector();
    let calls = 0;
    globalThis.fetch = async () => {
      calls += 1;
      return new Response('<html><title>cached</title></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      });
    };

    await fetchHtml('https://example.com/observed-cache', { cache, observability });
    const second = await fetchHtml('https://example.com/observed-cache', { cache, observability });

    assert.equal(calls, 1);
    assert.equal(second.warnings.some((warning) => warning.code === 'cache_hit'), true);
    assert.equal(observability.getSummary().fetch.cache_hits, 1);
  } finally {
    await rm(cacheDir, { recursive: true, force: true });
  }
});

test('retryable failure emits retry warning', async () => {
  const observability = createObservabilityCollector();
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    if (calls === 1) {
      return new Response('try later', {
        status: 503,
        statusText: 'Service Unavailable',
        headers: { 'content-type': 'text/plain' },
      });
    }
    return new Response('<html><title>ok</title></html>', {
      status: 200,
      statusText: 'OK',
      headers: { 'content-type': 'text/html' },
    });
  };

  const result = await fetchHtml('https://example.com/retry', {
    retries: 1,
    retryDelayMs: 0,
    observability,
  });

  assert.equal(result.ok, true);
  assert.equal(calls, 2);
  assert.equal(result.warnings.some((warning) => warning.code === 'retry_scheduled'), true);
  assert.equal(observability.getSummary().by_warning_code.retry_scheduled >= 1, true);
});
