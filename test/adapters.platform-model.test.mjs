import assert from 'node:assert/strict';
import test from 'node:test';

import { getAdapterCapabilities, defaultAdapters } from '../src/adapters/registry.mjs';
import { findAdapterForTask } from '../src/adapters/registry.mjs';
import { TASK_COMMENTS, TASK_DETAIL, TASK_GENERIC_WEB } from '../src/adapters/task-types.mjs';

test('platform contract metadata validates for mock/public/disabled modes', () => {
  const bilibili = getAdapterCapabilities('bilibili');
  const reddit = getAdapterCapabilities('reddit');
  const weibo = getAdapterCapabilities('weibo');
  const genericWeb = getAdapterCapabilities('generic-web');
  const thePaper = getAdapterCapabilities('the-paper');
  const jiemian = getAdapterCapabilities('jiemian');

  assert.equal(bilibili.publicMode, false);
  assert.equal(bilibili.mock, true);
  assert.equal(bilibili.search, true);
  assert.equal(bilibili.detail, true);
  assert.equal(bilibili.comments, true);
  assert.equal(bilibili.creator, true);
  assert.equal(bilibili.realModeAvailable, false);
  assert.equal(bilibili.officialApiPlanned, true);

  assert.equal(reddit.publicMode, true);
  assert.equal(reddit.comments, true);
  assert.equal(reddit.detail, false);
  assert.equal(weibo.publicMode, true);
  assert.equal(weibo.comments, true);

  assert.equal(genericWeb.genericWeb, true);
  assert.equal(genericWeb.detail, true);
  assert.equal(genericWeb.comments, false);

  assert.equal(thePaper.detail, true);
  assert.equal(thePaper.comments, false);
  assert.equal(thePaper.publicMode, true);

  assert.equal(jiemian.detail, true);
  assert.equal(jiemian.comments, false);
  assert.equal(jiemian.publicMode, true);
});

test('registry can route tasks for ordered platform resolution', () => {
  const bilibiliByPlatform = findAdapterForTask('bilibili', TASK_COMMENTS);
  const genericByPlatform = findAdapterForTask('generic-web', TASK_GENERIC_WEB);
  const jiemianByUrl = findAdapterForTask('https://www.jiemian.com/article/123456.html', TASK_DETAIL);

  assert.equal(bilibiliByPlatform?.id, 'bilibili');
  assert.equal(genericByPlatform?.id, 'generic-web');
  assert.equal(jiemianByUrl?.id, 'jiemian');
});

test('default adapters expose complete capability keys', () => {
  const requiredKeys = [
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
    const caps = getAdapterCapabilities(adapter.id);
    assert.equal(typeof caps, 'object');
    for (const key of requiredKeys) {
      assert.equal(typeof caps?.[key], 'boolean', `${adapter.id} missing ${key}`);
    }
  }
});

test('unknown adapter capabilities lookup is safe', () => {
  const missing = getAdapterCapabilities('does-not-exist');
  assert.equal(missing, null);
});
