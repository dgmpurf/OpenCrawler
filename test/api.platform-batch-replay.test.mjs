import { mkdtemp, rm } from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { after, before, test } from 'node:test';

import { createApiServer } from '../src/api/server.mjs';

let dataDir;
let exportDir;
const snapshotDir = path.resolve('tests', 'fixtures', 'platform_batches', 'snapshots');

before(async () => {
  dataDir = await mkdtemp(path.join(tmpdir(), 'opencrawler-api-platform-replay-'));
  exportDir = await mkdtemp(path.join(tmpdir(), 'opencrawler-api-platform-replay-exports-'));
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
    platformBatchSnapshotDir: snapshotDir,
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

async function createSavedMockBatch() {
  const { response, payload } = await withServer({
    method: 'POST',
    route: '/api/v1/platforms/batch',
    body: {
      platform: 'bilibili',
      mode: 'mock',
      keyword: 'AI',
      tasks: ['search', 'detail', 'comments'],
      limit: 1,
      save: true,
    },
  });

  assert.equal(response.status, 200);
  assert.equal(payload.ok, true);
  assert.equal(payload.result.saved, true);
  return payload.result.batch_id;
}

test('POST /api/v1/platforms/batches/:batch_id/replay replays saved batch', async () => {
  const batchId = await createSavedMockBatch();

  const { response, payload } = await withServer({
    method: 'POST',
    route: `/api/v1/platforms/batches/${batchId}/replay`,
    body: {
      snapshot: 'bilibili_mock_basic',
      strict: false,
    },
  });

  assert.equal(response.status, 200);
  assert.equal(payload.ok, true);
  assert.equal(payload.replay.ok, true);
  assert.equal(payload.replay.batch_id, batchId);
  assert.equal(payload.replay.platform, 'bilibili');
  assert.equal(payload.replay.mode, 'mock');
  assert.equal(payload.replay.summary.failed, 0);
  assert.equal(payload.replay.checks.some((check) => check.name === 'mock_safety'), true);
});

test('GET /api/v1/platforms/batches/:batch_id/qa-report returns generated report', async () => {
  const batchId = await createSavedMockBatch();

  const { response, payload } = await withServer({
    route: `/api/v1/platforms/batches/${batchId}/qa-report`,
  });

  assert.equal(response.status, 200);
  assert.equal(payload.ok, true);
  assert.equal(payload.replay.ok, true);
  assert.equal(payload.replay.batch_id, batchId);
  assert.equal(payload.replay.summary.failed, 0);
  assert.equal(payload.replay.checks.some((check) => check.name === 'no_real_mode'), true);
});

test('platform batch replay returns SNAPSHOT_NOT_FOUND for missing snapshot', async () => {
  const batchId = await createSavedMockBatch();

  const { response, payload } = await withServer({
    method: 'POST',
    route: `/api/v1/platforms/batches/${batchId}/replay`,
    body: {
      snapshot: 'missing_snapshot',
    },
  });

  assert.equal(response.status, 404);
  assert.equal(payload.ok, false);
  assert.equal(payload.error.code, 'SNAPSHOT_NOT_FOUND');
});

test('platform batch replay returns BATCH_NOT_FOUND for missing batch', async () => {
  const { response, payload } = await withServer({
    method: 'POST',
    route: '/api/v1/platforms/batches/batch-20260515-000000-abcdef/replay',
    body: {
      snapshot: 'bilibili_mock_basic',
    },
  });

  assert.equal(response.status, 404);
  assert.equal(payload.ok, false);
  assert.equal(payload.error.code, 'BATCH_NOT_FOUND');
});

test('platform batch replay API does not call external network', async () => {
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = async (url, init) => {
    fetchCalls += 1;
    assert.match(String(url), /^http:\/\/127\.0\.0\.1:/);
    return originalFetch(url, init);
  };

  try {
    const batchId = await createSavedMockBatch();
    const { response, payload } = await withServer({
      method: 'POST',
      route: `/api/v1/platforms/batches/${batchId}/replay`,
      body: {
        snapshot: 'bilibili_mock_basic',
      },
    });

    assert.equal(response.status, 200);
    assert.equal(payload.ok, true);
    assert.equal(fetchCalls, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
