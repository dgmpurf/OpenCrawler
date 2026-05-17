import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  dedupeArticles,
  dedupeComments,
  dedupeSeeds,
  dedupeUrls,
  detectNearDuplicateText,
  groupDuplicateArticles,
} from '../src/core/dedup.mjs';

test('duplicate URLs are removed after normalization', () => {
  const deduped = dedupeUrls([
    'https://example.com/a?utm_source=x&id=1#frag',
    'https://EXAMPLE.com/a?id=1',
    'https://example.com/b',
  ]);

  assert.deepEqual(deduped, ['https://example.com/a?id=1', 'https://example.com/b']);
});

test('duplicate seeds merge duplicate sources and keep best priority', () => {
  const deduped = dedupeSeeds([
    { url: 'https://example.com/a?utm_source=x', source: 'html_link', priority: 3, metadata: { first: true } },
    { url: 'https://example.com/a', source: 'rss', priority: 1, metadata: { second: true } },
  ]);

  assert.equal(deduped.length, 1);
  assert.equal(deduped[0].priority, 1);
  assert.deepEqual(deduped[0].metadata.duplicate_sources, ['html_link', 'rss']);
  assert.equal(typeof deduped[0].metadata.dedupe_key, 'string');
});

test('duplicate articles are grouped by content fingerprint', () => {
  const articles = [
    { url: 'https://example.com/a', title: 'Same', text: '第一段 第二段' },
    { url: 'https://example.com/b', title: 'Same', text: '第一段   第二段' },
    { url: 'https://example.com/c', title: 'Other', text: '不同内容' },
  ];

  const groups = groupDuplicateArticles(articles);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].items.length, 2);
  assert.equal(dedupeArticles(articles).length, 2);
});

test('duplicate comments removed by ID', () => {
  const comments = dedupeComments(
    [
      { id: 'c1', user: 'a', text: 'hello', replies: [{ id: 'r1', text: 'nested' }] },
      { id: 'c1', user: 'b', text: 'different' },
    ],
    { platform: 'reddit', postId: 'p1' },
  );

  assert.equal(comments.length, 1);
  assert.equal(comments[0].replies.length, 1);
});

test('duplicate comments removed by user text and created_at', () => {
  const comments = dedupeComments(
    [
      { user: 'alice', text: 'same comment', createdAt: '2026-05-16T00:00:00Z' },
      { user: 'alice', text: 'same   comment', createdAt: '2026-05-16T00:00:00Z' },
      { user: 'alice', text: 'different comment', createdAt: '2026-05-16T00:00:00Z' },
    ],
    { platform: 'weibo', postId: 'p2' },
  );

  assert.equal(comments.length, 2);
});

test('near duplicate text uses exact normalized or token overlap heuristic', () => {
  assert.equal(detectNearDuplicateText('A  B C', 'a b c'), true);
  assert.equal(detectNearDuplicateText('alpha beta gamma delta', 'alpha beta gamma'), false);
});
