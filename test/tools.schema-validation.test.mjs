import { test } from 'node:test';
import assert from 'node:assert/strict';

import { applyDefaults, rejectUnknownFields, validateInput } from '../src/tools/schema-validation.mjs';

test('applies defaults', () => {
  const schema = {
    type: 'object',
    properties: {
      enabled: { type: 'boolean', default: true },
      count: { type: 'number', default: 2 },
    },
  };
  const result = applyDefaults(schema, {});
  assert.equal(result.enabled, true);
  assert.equal(result.count, 2);
});

test('rejects missing required fields', () => {
  const result = validateInput({
    type: 'object',
    required: ['url'],
    properties: {
      url: { type: 'string' },
    },
  }, {});
  assert.equal(result.ok, false);
  assert.equal(result.error.includes('required'), true);
});

test('rejects unknown fields', () => {
  const result = rejectUnknownFields({
    type: 'object',
    properties: {
      url: { type: 'string' },
    },
    additionalProperties: false,
  }, {
    url: 'https://example.com',
    token: 'secret',
  });
  assert.equal(result.ok, false);
  assert.deepEqual(result.unknown, ['token']);
});

test('validates arrays', () => {
  const valid = validateInput({
    type: 'object',
    properties: {
      urls: { type: 'array', items: { type: 'string' } },
    },
  }, {
    urls: ['https://example.com'],
  });
  assert.equal(valid.ok, true);

  const invalid = validateInput({
    type: 'object',
    properties: {
      urls: { type: 'array', items: { type: 'string' } },
    },
  }, {
    urls: [123],
  });
  assert.equal(invalid.ok, false);
});

test('validates enum', () => {
  const result = validateInput({
    type: 'object',
    properties: {
      mode: { type: 'string', enum: ['a', 'b'] },
    },
  }, {
    mode: 'c',
  });
  assert.equal(result.ok, false);
});

test('validates number min/max', () => {
  const schema = {
    type: 'object',
    properties: {
      maxPages: { type: 'number', minimum: 1, maximum: 50 },
    },
  };
  assert.equal(validateInput(schema, { maxPages: 1 }).ok, true);
  assert.equal(validateInput(schema, { maxPages: 0 }).ok, false);
  assert.equal(validateInput(schema, { maxPages: 51 }).ok, false);
});
