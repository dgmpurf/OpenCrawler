import { mkdtemp, rm } from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { after, before, test } from 'node:test';

import { createApiServer } from '../src/api/server.mjs';

let dataDir;
let exportDir;

before(async () => {
  dataDir = await mkdtemp(path.join(tmpdir(), 'opencrawler-api-access-inventory-data-'));
  exportDir = await mkdtemp(path.join(tmpdir(), 'opencrawler-api-access-inventory-exports-'));
});

after(async () => {
  await rm(dataDir, { recursive: true, force: true });
  await rm(exportDir, { recursive: true, force: true });
});

async function withServer({ route = '/api/v1/platforms/access-inventory', method = 'GET' } = {}) {
  const server = await createApiServer({
    port: 0,
    host: '127.0.0.1',
    dataDir,
    platformBatchExportDir: exportDir,
    runner: async () => ({}),
    logger: {
      info() {},
      error() {},
    },
  });

  try {
    const response = await fetch(`http://127.0.0.1:${server.port}${route}`, {
      method,
      headers: {
        'content-type': 'application/json',
      },
    });
    return {
      response,
      payload: await response.json(),
    };
  } finally {
    await server.close();
  }
}

test('GET /api/v1/platforms/access-inventory returns all access records', async () => {
  const { response, payload } = await withServer();

  assert.equal(response.status, 200);
  assert.equal(payload.ok, true);
  assert.equal(payload.platforms.some((platform) => platform.platform_id === 'douyin'), true);
  assert.equal(payload.platforms.some((platform) => platform.platform_id === 'xiaohongshu'), true);
});

test('GET /api/v1/platforms/access-inventory/douyin returns approved search and unconfirmed comments', async () => {
  const { response, payload } = await withServer({
    route: '/api/v1/platforms/access-inventory/douyin',
  });

  assert.equal(response.status, 200);
  assert.equal(payload.ok, true);
  assert.equal(payload.access.platform_id, 'douyin');
  assert.equal(payload.access.developer_access_status, 'approved');
  assert.equal(payload.access.search_api_status, 'documented');
  assert.equal(payload.access.comment_api_status, 'not_confirmed');
});

test('GET /api/v1/platforms/access-inventory/youtube returns documented comments but not applied access', async () => {
  const { response, payload } = await withServer({
    route: '/api/v1/platforms/access-inventory/youtube',
  });

  assert.equal(response.status, 200);
  assert.equal(payload.ok, true);
  assert.equal(payload.access.developer_access_status, 'not_applied');
  assert.equal(payload.access.comment_api_status, 'documented');
});

test('GET /api/v1/platforms/access-inventory unknown platform returns PLATFORM_NOT_FOUND', async () => {
  const { response, payload } = await withServer({
    route: '/api/v1/platforms/access-inventory/not-a-platform',
  });

  assert.equal(response.status, 404);
  assert.equal(payload.ok, false);
  assert.equal(payload.error.code, 'PLATFORM_NOT_FOUND');
});

test('GET /api/v1/adapters merges access inventory metadata where platform ids match', async () => {
  const { response, payload } = await withServer({
    route: '/api/v1/adapters',
  });

  assert.equal(response.status, 200);
  assert.equal(payload.ok, true);
  const bilibili = payload.adapters.find((adapter) => adapter.id === 'bilibili');
  const reddit = payload.adapters.find((adapter) => adapter.id === 'reddit');

  assert.equal(bilibili.access_inventory.developer_access_status, 'pending');
  assert.equal(bilibili.access_inventory.real_mode_available, false);
  assert.equal(reddit.access_inventory.developer_access_status, 'pending');
  assert.equal(reddit.access_inventory.real_mode_enabled, false);
});

test('access inventory endpoint does not call external network', async () => {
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
    const { response, payload } = await withServer();
    assert.equal(response.status, 200);
    assert.equal(payload.ok, true);
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
