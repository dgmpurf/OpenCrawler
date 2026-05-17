import { mkdtemp, rm } from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { after, before, test } from 'node:test';

import { createApiServer } from '../src/api/server.mjs';

let dataDir;
let exportDir;

before(async () => {
  dataDir = await mkdtemp(path.join(tmpdir(), 'opencrawler-api-real-readiness-data-'));
  exportDir = await mkdtemp(path.join(tmpdir(), 'opencrawler-api-real-readiness-exports-'));
});

after(async () => {
  await rm(dataDir, { recursive: true, force: true });
  await rm(exportDir, { recursive: true, force: true });
});

async function withServer({ route = '/api/v1/platforms/real-api-readiness', method = 'GET' } = {}) {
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

test('GET /api/v1/platforms/real-api-readiness returns review', async () => {
  const { response, payload } = await withServer();

  assert.equal(response.status, 200);
  assert.equal(payload.ok, true);
  assert.equal(payload.review.version, 1);
  assert.equal(payload.review.recommended_first_prototype.platform_id, 'reddit');
  assert.equal(payload.review.candidates.some((candidate) => candidate.platform_id === 'bilibili'), true);
});

test('GET /api/v1/platforms/real-api-readiness/reddit returns candidate', async () => {
  const { response, payload } = await withServer({
    route: '/api/v1/platforms/real-api-readiness/reddit',
  });

  assert.equal(response.status, 200);
  assert.equal(payload.ok, true);
  assert.equal(payload.candidate.platform_id, 'reddit');
  assert.equal(payload.candidate.recommended_for_first_prototype, true);
  assert.equal(payload.candidate.real_mode_available, false);
});

test('GET /api/v1/platforms/real-api-readiness/bilibili is contract-only and not recommended', async () => {
  const { response, payload } = await withServer({
    route: '/api/v1/platforms/real-api-readiness/bilibili',
  });

  assert.equal(response.status, 200);
  assert.equal(payload.ok, true);
  assert.equal(payload.candidate.platform_id, 'bilibili');
  assert.equal(payload.candidate.recommended_for_first_prototype, false);
  assert.equal(payload.candidate.real_mode_available, false);
});

test('GET /api/v1/platforms/real-api-readiness unknown platform returns PLATFORM_NOT_FOUND', async () => {
  const { response, payload } = await withServer({
    route: '/api/v1/platforms/real-api-readiness/not-a-platform',
  });

  assert.equal(response.status, 404);
  assert.equal(payload.ok, false);
  assert.equal(payload.error.code, 'PLATFORM_NOT_FOUND');
});

test('real API readiness endpoint does not call external network', async () => {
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
