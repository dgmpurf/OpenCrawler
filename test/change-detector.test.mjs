import assert from 'node:assert/strict';
import test from 'node:test';

import { detectTemplateChange } from '../src/parser/change-detector.mjs';

function createArticle(overrides = {}) {
  const base = {
    title: 'Sample post title',
    text: 'Paragraph one.\n\nParagraph two.\n\nParagraph three.',
    extraction: {
      profileSite: 'generic',
      profileVersion: 1,
      matchedSelectors: {
        title: 'meta[property=\'og:title\']',
        content: 'article',
        author: 'meta[name=\'author\']',
        publishedAt: 'time[datetime]',
      },
      missingFields: [],
      contentLength: 120,
      paragraphCount: 3,
    },
  };
  return { ...base, ...overrides };
}

test('no change when signature is similar', () => {
  const baseline = createArticle({
    title: 'Base title',
    text: 'A short content used for baseline.',
  });
  const current = createArticle({
    title: 'Base title',
    text: 'A short content used for baseline.',
    extraction: {
      ...baseline.extraction,
    },
  });

  const result = detectTemplateChange(current, baseline);

  assert.equal(result.changed, false);
  assert.equal(result.severity, 'low');
  assert.equal(result.reasons.length, 0);
});

test('detects missing content', () => {
  const baseline = createArticle({
    text: 'some baseline text that used to exist',
    extraction: {
      ...createArticle().extraction,
      contentLength: 32,
    },
  });
  const current = createArticle({
    text: '',
    extraction: {
      ...createArticle().extraction,
      contentLength: 0,
      missingFields: ['content'],
    },
  });

  const result = detectTemplateChange(current, baseline);

  assert.equal(result.changed, true);
  assert.equal(result.reasons.includes('content missing'), true);
});

test('detects large content length drop', () => {
  const baseline = createArticle({
    text: 'A'.repeat(2000),
    extraction: {
      ...createArticle().extraction,
      contentLength: 2000,
      paragraphCount: 40,
    },
  });
  const current = createArticle({
    text: 'tiny',
    extraction: {
      ...createArticle().extraction,
      contentLength: 4,
      paragraphCount: 1,
    },
  });

  const result = detectTemplateChange(current, baseline, { contentLengthDropRatio: 0.45 });

  assert.equal(result.changed, true);
  assert.equal(result.reasons.includes('content length changed too much'), true);
  assert.equal(result.severity === 'medium' || result.severity === 'high', true);
});

test('detects selector miss', () => {
  const baseline = createArticle({
    extraction: {
      ...createArticle().extraction,
      matchedSelectors: {
        title: 'meta[property=\'og:title\']',
        content: 'article',
        author: 'meta[name=\'author\']',
        publishedAt: 'time[datetime]',
      },
    },
  });
  const current = createArticle({
    extraction: {
      ...createArticle().extraction,
      matchedSelectors: {},
      missingFields: ['title', 'content', 'author'],
    },
  });

  const result = detectTemplateChange(current, baseline);

  assert.equal(result.changed, true);
  assert.equal(result.reasons.includes('selector miss for title'), true);
  assert.equal(result.reasons.includes('selector miss for content'), true);
});

test('returns high severity for missing title and content', () => {
  const baseline = createArticle({
    title: 'Still there',
    text: 'some existing content',
    extraction: {
      ...createArticle().extraction,
    },
  });
  const current = createArticle({
    title: '',
    text: '',
    extraction: {
      ...createArticle().extraction,
      contentLength: 0,
      missingFields: ['title', 'content'],
    },
  });

  const result = detectTemplateChange(current, baseline);

  assert.equal(result.changed, true);
  assert.equal(result.severity, 'high');
  assert.equal(result.reasons.includes('title missing'), true);
  assert.equal(result.reasons.includes('content missing'), true);
});
