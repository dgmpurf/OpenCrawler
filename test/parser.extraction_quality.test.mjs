import { test } from 'node:test';
import assert from 'node:assert/strict';

import { scoreArticleExtraction } from '../src/parser/extraction-quality.mjs';

test('returns high score for complete article', () => {
  const result = scoreArticleExtraction({
    title: 'Complete title',
    description: 'Useful description',
    text: `${'Useful paragraph text. '.repeat(40)}\n\n${'Second paragraph text. '.repeat(30)}`,
    author: 'Reporter',
    published_at: '2026-01-02T10:00:00Z',
    extraction: {
      method: 'json_ld',
      paragraph_count: 3,
      boilerplate_removed: true,
    },
  });
  assert.equal(result.grade, 'high');
  assert.equal(result.quality >= 0.75, true);
});

test('returns low score for empty content', () => {
  const result = scoreArticleExtraction({ title: '', text: '', extraction: { paragraph_count: 0 } });
  assert.equal(result.grade, 'failed');
  assert.equal(result.reasons.includes('missing title'), true);
  assert.equal(result.reasons.includes('content too short'), true);
});

test('penalizes mostly navigation text and records reasons', () => {
  const result = scoreArticleExtraction({
    title: 'Nav page',
    text: 'home menu login share next previous subscribe more',
    extraction: { paragraph_count: 1 },
  });
  assert.equal(result.reasons.includes('content looks like navigation text'), true);
  assert.equal(result.quality < 0.5, true);
});
