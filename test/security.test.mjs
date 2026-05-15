import assert from 'node:assert/strict';
import test from 'node:test';

import { normalizeAndValidateUrl } from '../src/core/security.mjs';

test('rejects file:// URLs', () => {
  assert.throws(() => normalizeAndValidateUrl('file:///etc/passwd'), /protocol/i);
});

test('rejects localhost', () => {
  assert.throws(() => normalizeAndValidateUrl('http://localhost/'), /hostname/i);
});

test('rejects 127.0.0.1', () => {
  assert.throws(() => normalizeAndValidateUrl('http://127.0.0.1/'), /hostname/i);
});

test('rejects 192.168.1.1', () => {
  assert.throws(() => normalizeAndValidateUrl('http://192.168.1.1/'), /hostname/i);
});

test('allows https://example.com/a', () => {
  assert.equal(normalizeAndValidateUrl('https://example.com/a'), 'https://example.com/a');
});
