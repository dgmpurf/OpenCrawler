import { test } from 'node:test';
import assert from 'node:assert/strict';

import { cleanBoilerplate } from '../src/parser/boilerplate-cleaner.mjs';

test('removes duplicate lines', () => {
  const result = cleanBoilerplate('Real paragraph one.\nReal paragraph one.\nReal paragraph two.');
  assert.equal(result.text.includes('Real paragraph one'), true);
  assert.equal(result.removed_count, 1);
});

test('removes recommendation and footer noise', () => {
  const result = cleanBoilerplate('Article body.\n相关推荐\n责任编辑：Editor\nCopyright 2026\nMore article body.');
  assert.equal(result.text.includes('相关推荐'), false);
  assert.equal(result.text.includes('责任编辑'), false);
  assert.equal(result.text.includes('Article body'), true);
});

test('does not over-clean short valid article', () => {
  const result = cleanBoilerplate('A short but valid public article.');
  assert.equal(result.text, 'A short but valid public article.');
  assert.equal(result.removed_count, 0);
});
