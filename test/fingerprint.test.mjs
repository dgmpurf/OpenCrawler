import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  createCommentFingerprint,
  createContentFingerprint,
  createUrlFingerprint,
  hashJson,
  hashText,
  normalizeTextForFingerprint,
} from '../src/core/fingerprint.mjs';

test('hashText is stable for same normalized text', () => {
  assert.equal(hashText('Hello   World'), hashText('hello world'));
});

test('content fingerprint ignores whitespace-only changes', () => {
  assert.equal(createContentFingerprint('第一段。\n\n第二段。'), createContentFingerprint(' 第一段。 第二段。 '));
});

test('different text produces different fingerprint', () => {
  assert.notEqual(hashText('crawler alpha'), hashText('crawler beta'));
});

test('Unicode and Chinese text normalize safely', () => {
  const normalized = normalizeTextForFingerprint('  龙虾  爬虫\n工具  ');

  assert.equal(normalized, '龙虾 爬虫 工具');
  assert.equal(typeof hashText(normalized), 'string');
  assert.equal(hashText(normalized).length, 64);
});

test('hashJson is deterministic across object key order', () => {
  assert.equal(hashJson({ b: 2, a: 1 }), hashJson({ a: 1, b: 2 }));
});

test('URL fingerprint uses normalized URL form', () => {
  assert.equal(
    createUrlFingerprint('https://EXAMPLE.com/a?utm_source=x&id=1#frag'),
    createUrlFingerprint('https://example.com/a?id=1'),
  );
});

test('comment fingerprint prefers platform comment ID when available', () => {
  const first = createCommentFingerprint({ id: 'c1', text: 'hello' }, { platform: 'reddit', postId: 'p1' });
  const second = createCommentFingerprint({ rpid: 'c1', text: 'different' }, { platform: 'reddit', postId: 'p1' });

  assert.equal(first, second);
});
