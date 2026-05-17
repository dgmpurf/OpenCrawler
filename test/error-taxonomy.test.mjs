import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  isRetryableError,
  isSafetyError,
  normalizeError,
  normalizeResultError,
} from '../src/core/error-taxonomy.mjs';

test('unsafe URL maps to unsafe_url', () => {
  const error = normalizeError('Unsafe URL protocol "file:". Only http: and https: are allowed.');
  assert.equal(error.code, 'unsafe_url');
  assert.equal(error.category, 'safety');
  assert.equal(error.retryable, false);
});

test('private network maps to private_network_blocked', () => {
  const error = normalizeError('Unsafe URL hostname "127.0.0.1" is local, private, or internal.');
  assert.equal(error.code, 'private_network_blocked');
  assert.equal(isSafetyError(error), true);
});

test('404 maps to http_4xx and retryable false', () => {
  const error = normalizeResultError({ ok: false, status: 404, error: '404 Not Found', url: 'https://example.com' });
  assert.equal(error.code, 'http_4xx');
  assert.equal(error.retryable, false);
});

test('503 maps to http_5xx and retryable true', () => {
  const error = normalizeResultError({ ok: false, status: 503, error: 'Service Unavailable', url: 'https://example.com' });
  assert.equal(error.code, 'http_5xx');
  assert.equal(isRetryableError(error), true);
});

test('timeout and parse errors are classified', () => {
  assert.equal(normalizeError(new Error('network timeout')).code, 'timeout');
  assert.equal(normalizeError(new Error('parse failure while reading HTML')).code, 'parse_error');
});

test('metadata is sanitized', () => {
  const error = normalizeError('fetch failed', {
    metadata: {
      Authorization: 'secret',
      nested: {
        cookie: 'abc',
        safe: 'ok',
      },
    },
  });
  assert.equal(error.metadata.Authorization, '[redacted]');
  assert.equal(error.metadata.nested.cookie, '[redacted]');
  assert.equal(error.metadata.nested.safe, 'ok');
});
