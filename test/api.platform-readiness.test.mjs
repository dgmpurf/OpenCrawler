import { mkdtemp, rm } from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { after, before, test } from 'node:test';

import { createApiServer } from '../src/api/server.mjs';

let dataDir;
let exportDir;

before(async () => {
  dataDir = await mkdtemp(path.join(tmpdir(), 'opencrawler-api-readiness-data-'));
  exportDir = await mkdtemp(path.join(tmpdir(), 'opencrawler-api-readiness-exports-'));
});

after(async () => {
  await rm(dataDir, { recursive: true, force: true });
  await rm(exportDir, { recursive: true, force: true });
});

async function withServer({ method = 'GET', route = '/health', body } = {}) {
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
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return {
      response,
      payload: await response.json(),
    };
  } finally {
    await server.close();
  }
}

test('GET /api/v1/platforms/readiness returns configured platform readiness', async () => {
  const { response, payload } = await withServer({
    route: '/api/v1/platforms/readiness',
  });

  assert.equal(response.status, 200);
  assert.equal(payload.ok, true);
  assert.equal(payload.platforms.some((platform) => platform.platform_id === 'bilibili'), true);
  assert.equal(payload.platforms.some((platform) => platform.platform_id === 'reddit'), true);
});

test('GET /api/v1/platforms/readiness/bilibili returns blocked mock readiness', async () => {
  const { response, payload } = await withServer({
    route: '/api/v1/platforms/readiness/bilibili',
  });

  assert.equal(response.status, 200);
  assert.equal(payload.ok, true);
  assert.equal(payload.readiness.platform_id, 'bilibili');
  assert.equal(payload.readiness.current_mode, 'mock');
  assert.equal(payload.readiness.risk_level, 'high');
  assert.equal(payload.readiness.real_mode_available, false);
  assert.equal(payload.readiness.selectable_for_real, false);
});

test('GET /api/v1/platforms/readiness unknown platform returns PLATFORM_NOT_FOUND', async () => {
  const { response, payload } = await withServer({
    route: '/api/v1/platforms/readiness/not-a-platform',
  });

  assert.equal(response.status, 404);
  assert.equal(payload.ok, false);
  assert.equal(payload.error.code, 'PLATFORM_NOT_FOUND');
});

test('GET /api/v1/adapters includes readiness metadata', async () => {
  const { response, payload } = await withServer({
    route: '/api/v1/adapters',
  });

  assert.equal(response.status, 200);
  const bilibili = payload.adapters.find((adapter) => adapter.id === 'bilibili');
  assert.equal(bilibili.mode, 'mock');
  assert.equal(bilibili.real_mode_available, false);
  assert.equal(bilibili.selectable_for_real, false);
  assert.equal(bilibili.readiness.current_mode, 'mock');
  assert.equal(bilibili.readiness.official_api_candidate, true);
});

for (const platform of ['bilibili', 'zhihu', 'tieba', 'reddit']) {
  test(`POST /api/v1/platforms/task blocks ${platform} real mode`, async () => {
    const { response, payload } = await withServer({
      method: 'POST',
      route: '/api/v1/platforms/task',
      body: {
        platform,
        task_type: 'search',
        mode: 'real',
        input: {
          keyword: 'AI',
          limit: 1,
        },
      },
    });

    assert.equal(response.status, 400);
    assert.equal(payload.ok, false);
    assert.equal(payload.error.code.startsWith('REAL_MODE_'), true);
  });
}

test('POST /api/v1/platforms/batch blocks real mode before batch execution', async () => {
  const { response, payload } = await withServer({
    method: 'POST',
    route: '/api/v1/platforms/batch',
    body: {
      platform: 'bilibili',
      mode: 'real',
      keyword: 'AI',
      tasks: ['search', 'detail', 'comments'],
    },
  });

  assert.equal(response.status, 400);
  assert.equal(payload.ok, false);
  assert.equal(payload.error.code.startsWith('REAL_MODE_'), true);
});
