import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';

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
