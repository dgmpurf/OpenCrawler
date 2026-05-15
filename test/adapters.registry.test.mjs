import assert from 'node:assert/strict';
import test from 'node:test';

import { findAdapter, findAdapters, getAdapters, defaultAdapters } from '../src/adapters/registry.mjs';

test('registry returns registered adapters', () => {
  const adapters = getAdapters();
  const ids = adapters.map((adapter) => adapter.id);

  assert.equal(adapters.length >= defaultAdapters.length, true);
  assert.equal(ids.includes('bilibili'), true);
  assert.equal(ids.includes('reddit'), true);
  assert.equal(ids.includes('weibo'), true);
  assert.equal(ids.includes('the-paper'), true);
  assert.equal(ids.includes('jiemian'), true);
  assert.equal(ids.includes('generic-web'), true);
});

test('findAdapter matches bilibili URL', () => {
  const adapter = findAdapter('https://www.bilibili.com/video/BV1xx411c7mD');
  assert.equal(adapter?.id, 'bilibili');
});

test('findAdapter matches reddit URL', () => {
  const adapter = findAdapter('https://www.reddit.com/r/news/comments/abc123/comment');
  assert.equal(adapter?.id, 'reddit');
});

test('findAdapter matches weibo URL', () => {
  const adapter = findAdapter('https://m.weibo.cn/detail/1234567890123');
  assert.equal(adapter?.id, 'weibo');
});

test('findAdapter matches jiemian URL', () => {
  const adapter = findAdapter('https://www.jiemian.com/article/123456.html');
  assert.equal(adapter?.id, 'jiemian');
});

test('generic adapter handles ordinary safe https URL', () => {
  const adapter = findAdapter('https://example.com/article');
  assert.equal(adapter?.id, 'generic-web');
});

test('unsafe URL does not get processed', () => {
  const adapters = findAdapters('http://localhost/');
  assert.equal(adapters.length, 0);
});
