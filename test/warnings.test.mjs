import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appendWarning, createWarning, normalizeWarnings } from '../src/core/warnings.mjs';

test('creates warning objects', () => {
  const warning = createWarning('cache_hit', { url: 'https://example.com' });
  assert.equal(warning.code, 'cache_hit');
  assert.equal(warning.level, 'warning');
  assert.equal(warning.metadata.url, 'https://example.com');
});

test('warnings sanitize sensitive metadata', () => {
  const warning = createWarning('retry_scheduled', {
    Authorization: 'secret',
    cookie: 'session',
    delay_ms: 100,
  });
  assert.equal(warning.metadata.Authorization, '[redacted]');
  assert.equal(warning.metadata.cookie, '[redacted]');
  assert.equal(warning.metadata.delay_ms, 100);
});

test('normalizes strings and appends warnings', () => {
  const warnings = normalizeWarnings(['cache_miss']);
  assert.equal(warnings[0].code, 'cache_miss');

  const target = appendWarning({ metadata: { source: 'test' } }, createWarning('duplicate_skipped'));
  assert.equal(target.warnings.length, 1);
  assert.equal(target.metadata.source, 'test');
  assert.equal(target.metadata.warnings[0].code, 'duplicate_skipped');
});
