import assert from 'node:assert/strict';
import test from 'node:test';

import { findAdapter, findAdapterForTask, findAdapters, findAdaptersByTask, getAdapterCapabilities, getAdapters, defaultAdapters } from '../src/adapters/registry.mjs';
import { TASK_COMMENTS, TASK_DETAIL, TASK_GENERIC_WEB } from '../src/adapters/task-types.mjs';

test('registry returns registered adapters', () => {
  const adapters = getAdapters();
  const ids = adapters.map((adapter) => adapter.id);

  assert.equal(adapters.length >= defaultAdapters.length, true);
  assert.equal(ids.includes('bilibili'), true);
  assert.equal(ids.includes('reddit'), true);
  assert.equal(ids.includes('weibo'), true);
  assert.equal(ids.includes('the-paper'), true);
  assert.equal(ids.includes('jiemian'), true);
  assert.equal(ids.includes('36kr'), true);
  assert.equal(ids.includes('huxiu'), true);
  assert.equal(ids.includes('generic-web'), true);
});

test('adapter contract metadata exists for all default adapters', () => {
  const requiredCaps = [
    'search',
    'detail',
    'comments',
    'nestedComments',
    'creator',
    'feed',
    'sitemap',
    'genericWeb',
    'mock',
    'publicMode',
    'officialApiPlanned',
    'realModeAvailable',
    'realModeEnabled',
    'requiresCredentials',
  ];

  for (const adapter of defaultAdapters) {
    const caps = adapter.capabilities || {};
    for (const cap of requiredCaps) {
      assert.equal(typeof caps[cap], 'boolean', `${adapter.id}: missing capability ${cap}`);
    }

    assert.equal(typeof adapter.matchUrl, 'function', `${adapter.id}: matchUrl required`);
    assert.equal(typeof adapter.id, 'string');
    assert.equal(typeof adapter.name, 'string');
    assert.equal(adapter.id.trim().length > 0, true);
  }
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

test('findAdapter matches public news adapters before generic fallback', () => {
  assert.equal(findAdapter('https://www.36kr.com/p/123456')?.id, '36kr');
  assert.equal(findAdapter('https://www.huxiu.com/article/123456.html')?.id, 'huxiu');
});

test('unsafe URL does not get processed', () => {
  const adapters = findAdapters('http://localhost/');
  assert.equal(adapters.length, 0);
});

test('findAdapterForTask routes by platform id', () => {
  const adapter = findAdapterForTask('bilibili', TASK_COMMENTS);
  assert.equal(adapter?.id, 'bilibili');
});

test('findAdapterForTask routes by URL and task type', () => {
  const adapter = findAdapterForTask('https://www.jiemian.com/article/123456.html', TASK_DETAIL);
  assert.equal(adapter?.id, 'jiemian');
});

test('findAdaptersByTask includes task-capable adapters', () => {
  const commentAdapters = findAdaptersByTask(TASK_COMMENTS).map((adapter) => adapter.id).sort();
  const detailAdapters = findAdaptersByTask(TASK_DETAIL).map((adapter) => adapter.id).sort();
  const genericWebAdapters = findAdaptersByTask(TASK_GENERIC_WEB).map((adapter) => adapter.id).sort();

  assert.equal(commentAdapters.includes('bilibili'), true);
  assert.equal(commentAdapters.includes('reddit'), true);
  assert.equal(commentAdapters.includes('weibo'), true);
  assert.equal(detailAdapters.includes('generic-web'), true);
  assert.equal(detailAdapters.includes('the-paper'), true);
  assert.equal(detailAdapters.includes('jiemian'), true);
  assert.equal(detailAdapters.includes('36kr'), true);
  assert.equal(detailAdapters.includes('huxiu'), true);
  assert.equal(genericWebAdapters.includes('generic-web'), true);
  assert.equal(genericWebAdapters.includes('bilibili'), false);
});

test('getAdapterCapabilities returns normalized metadata', () => {
  const caps = getAdapterCapabilities('the-paper');
  assert.equal(caps?.detail, true);
  assert.equal(caps?.comments, false);
  assert.equal(caps?.publicMode, true);
  assert.equal(caps?.mock, false);
  assert.equal(caps?.realModeEnabled, true);
});
