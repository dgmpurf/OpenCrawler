import { mkdtemp, rm } from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { after, before, test } from 'node:test';

import { createApiServer } from '../src/api/server.mjs';

let dataDir;
let exportDir;

before(async () => {
  dataDir = await mkdtemp(path.join(tmpdir(), 'opencrawler-api-platform-batches-'));
  exportDir = await mkdtemp(path.join(tmpdir(), 'opencrawler-api-platform-exports-'));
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

test('POST /api/v1/platforms/batch with save=true stores result', async () => {
  const { response, payload } = await withServer({
    method: 'POST',
    route: '/api/v1/platforms/batch',
    body: {
      platform: 'bilibili',
      mode: 'mock',
      keyword: 'AI',
      tasks: ['search', 'detail', 'comments'],
      limit: 2,
      save: true,
    },
  });

  assert.equal(response.status, 200);
  assert.equal(payload.ok, true);
  assert.equal(payload.result.saved, true);
  assert.equal(typeof payload.result.batch_id, 'string');
  assert.equal(payload.result.metadata.real_mode_available, false);
  assert.equal(payload.result.posts.length, 2);
});

test('GET /api/v1/platforms/batches lists saved batches', async () => {
  const { response, payload } = await withServer({
    route: '/api/v1/platforms/batches',
  });

  assert.equal(response.status, 200);
  assert.equal(payload.ok, true);
  assert.equal(Array.isArray(payload.batches), true);
  assert.equal(payload.batches.some((entry) => entry.platform === 'bilibili'), true);
});

test('GET/export/DELETE platform batch by id', async () => {
  const created = await withServer({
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
  const batchId = created.payload.result.batch_id;

  const loaded = await withServer({
    route: `/api/v1/platforms/batches/${batchId}`,
  });
  assert.equal(loaded.response.status, 200);
  assert.equal(loaded.payload.ok, true);
  assert.equal(loaded.payload.batch.metadata.batch_id, batchId);
  assert.equal(loaded.payload.batch.posts.length, 1);

  const exported = await withServer({
    method: 'POST',
    route: `/api/v1/platforms/batches/${batchId}/export`,
    body: {
      format: 'jsonl',
      include_posts: true,
      include_details: true,
      include_comments: true,
      overwrite: true,
    },
  });
  assert.equal(exported.response.status, 200);
  assert.equal(exported.payload.ok, true);
  assert.equal(exported.payload.export.batch_id, batchId);
  assert.equal(exported.payload.export.counts.combined > 0, true);

  const deleted = await withServer({
    method: 'DELETE',
    route: `/api/v1/platforms/batches/${batchId}`,
  });
  assert.equal(deleted.response.status, 200);
  assert.equal(deleted.payload.deleted, true);
});

test('platform batch endpoints reject invalid and missing batch ids safely', async () => {
  const invalid = await withServer({
    route: '/api/v1/platforms/batches/..%2Fsecret',
  });
  assert.equal(invalid.response.status, 400);
  assert.equal(invalid.payload.error.code, 'INVALID_BATCH_ID');

  const missing = await withServer({
    route: '/api/v1/platforms/batches/batch-20260515-000000-abcdef',
  });
  assert.equal(missing.response.status, 404);
  assert.equal(missing.payload.error.code, 'BATCH_NOT_FOUND');
});

test('POST /api/v1/platforms/batch keeps Bilibili real mode blocked', async () => {
  const { response, payload } = await withServer({
    method: 'POST',
    route: '/api/v1/platforms/batch',
    body: {
      platform: 'bilibili',
      mode: 'real',
      keyword: 'AI',
      save: true,
    },
  });

  assert.equal(response.status, 400);
  assert.equal(payload.ok, false);
  assert.equal(payload.error.message.includes('real mode is not available'), true);
});

test('POST /api/v1/platforms/batch does not call real Bilibili APIs', async () => {
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = async (url, init) => {
    fetchCalls += 1;
    return originalFetch(url, init);
  };

  try {
    const { response, payload } = await withServer({
      method: 'POST',
      route: '/api/v1/platforms/batch',
      body: {
        platform: 'bilibili',
        mode: 'mock',
        keyword: 'AI',
        limit: 1,
        save: false,
      },
    });
    assert.equal(response.status, 200);
    assert.equal(payload.ok, true);
    assert.equal(fetchCalls, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

