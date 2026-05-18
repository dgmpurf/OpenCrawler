import assert from 'node:assert/strict';
import { test } from 'node:test';

import { assertRealModeAllowed } from '../src/platforms/real-mode-guard.mjs';
import {
  getPlatformAccessEntry,
  listPlatformAccessInventory,
  loadPlatformAccessInventory,
  validatePlatformAccessInventory,
} from '../src/platforms/platform-access-inventory.mjs';

test('platform access inventory config loads and validates', async () => {
  const config = await loadPlatformAccessInventory();
  const validation = validatePlatformAccessInventory(config);

  assert.equal(validation.ok, true);
  assert.equal(config.version, 1);
  assert.equal(Object.hasOwn(config.platforms, 'douyin'), true);
});

test('platform access inventory validation rejects missing required fields', () => {
  const validation = validatePlatformAccessInventory({
    version: 1,
    platforms: {
      douyin: {
        developer_access_status: 'approved',
      },
    },
  });

  assert.equal(validation.ok, false);
  assert.equal(validation.errors.some((error) => error.includes('missing credential_status')), true);
});

test('Xiaohongshu access is approved but comments are not confirmed', async () => {
  const config = await loadPlatformAccessInventory();
  const access = getPlatformAccessEntry('xiaohongshu', config);

  assert.equal(access.developer_access_status, 'approved');
  assert.match(access.comment_api_status, /not_confirmed|unknown/);
  assert.equal(access.real_mode_available, false);
  assert.equal(access.real_mode_enabled, false);
});

test('Douyin access is approved and search is documented but comments are not confirmed', async () => {
  const config = await loadPlatformAccessInventory();
  const access = getPlatformAccessEntry('douyin', config);

  assert.equal(access.developer_access_status, 'approved');
  assert.equal(access.search_api_status, 'documented');
  assert.equal(access.comment_api_status, 'not_confirmed');
  assert.equal(access.real_mode_available, false);
});

test('blocked and pending platform statuses are recorded', async () => {
  const config = await loadPlatformAccessInventory();

  assert.equal(getPlatformAccessEntry('weibo', config).developer_access_status, 'blocked');
  assert.equal(getPlatformAccessEntry('bilibili', config).developer_access_status, 'pending');
  assert.equal(getPlatformAccessEntry('reddit', config).developer_access_status, 'pending');
});

test('YouTube comments are documented but developer access is not applied', async () => {
  const config = await loadPlatformAccessInventory();
  const access = getPlatformAccessEntry('youtube', config);

  assert.equal(access.developer_access_status, 'not_applied');
  assert.equal(access.comment_api_status, 'documented');
  assert.equal(access.real_mode_available, false);
});

test('inventory lists all requested platforms', async () => {
  const config = await loadPlatformAccessInventory();
  const ids = listPlatformAccessInventory(config).map((platform) => platform.platform_id).sort();

  assert.deepEqual(ids, [
    'bilibili',
    'douyin',
    'kuaishou',
    'reddit',
    'tieba',
    'tiktok',
    'weibo',
    'xiaohongshu',
    'youtube',
    'zhihu',
  ]);
});

test('real mode guard blocks Douyin comments when comment API is not documented', async () => {
  const config = await loadPlatformAccessInventory();
  const access = getPlatformAccessEntry('douyin', config);
  const guard = assertRealModeAllowed(
    'douyin',
    'real',
    {
      real_mode_available: true,
      real_mode_enabled: true,
      selectable_for_real: true,
      blockers: [],
    },
    {
      selectable_for_real: true,
      real_mode_available: true,
      real_mode_enabled: true,
    },
    {
      task_type: 'comments',
      access_inventory: access,
    },
  );

  assert.equal(guard.ok, false);
  assert.equal(guard.error.code, 'REAL_MODE_COMMENT_API_NOT_DOCUMENTED');
  assert.equal(guard.error.metadata.comment_api_status, 'not_confirmed');
});

test('real mode guard blocks Xiaohongshu comments when comment API is not documented', async () => {
  const config = await loadPlatformAccessInventory();
  const access = getPlatformAccessEntry('xiaohongshu', config);
  const guard = assertRealModeAllowed(
    'xiaohongshu',
    'real',
    {
      real_mode_available: true,
      real_mode_enabled: true,
      selectable_for_real: true,
      blockers: [],
    },
    {
      selectable_for_real: true,
      real_mode_available: true,
      real_mode_enabled: true,
    },
    {
      task_type: 'comments',
      access_inventory: access,
    },
  );

  assert.equal(guard.ok, false);
  assert.equal(guard.error.code, 'REAL_MODE_COMMENT_API_NOT_DOCUMENTED');
  assert.match(guard.error.metadata.comment_api_status, /not_confirmed|unknown/);
});

test('platform access inventory loader does not perform network calls', async () => {
  let calls = 0;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    const target = String(url);
    if (target.startsWith('http://127.0.0.1:') || target.startsWith('http://localhost:')) {
      return originalFetch(url, options);
    }
    calls += 1;
    throw new Error('network should not be used');
  };
  try {
    const config = await loadPlatformAccessInventory();
    assert.equal(getPlatformAccessEntry('douyin', config).developer_access_status, 'approved');
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
