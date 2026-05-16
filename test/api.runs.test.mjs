import { mkdtemp, rm } from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, beforeEach, test } from 'node:test';

import { createApiServer } from '../src/api/server.mjs';

function createMockRunner() {
  return {
    async run(args, context) {
      const runId = '20260515-213045-a1b2c3';
      if (context.storage) {
        await context.storage.saveRun({
          runId,
          query: args.query || '',
          startedAt: '2026-05-15T21:30:00.000Z',
          finishedAt: '2026-05-15T21:30:01.000Z',
          durationMs: 1000,
          total: 1,
          succeeded: 1,
          failed: 0,
          skipped: 0,
          items: [{ url: 'https://example.com' }],
          adapters: ['generic-web'],
        });
      }
      return {
        ok: true,
        query: args.query || '',
        runId: context.storage ? runId : undefined,
      };
    },
  };
}

function makeStore() {
  const runMap = new Map();
  return {
    async saveRun(result) {
      const run = { ...result, runId: result.runId || '20260515-000000-aabbcc' };
      runMap.set(run.runId, { metadata: { ...run }, result: { ...run }, items: [], errors: [], events: [] });
      return { runId: run.runId, metadata: run };
    },
    async getRun(runId) {
      return runMap.get(runId) || null;
    },
    async listRuns() {
      return [...runMap.values()].map((value) => value.metadata);
    },
    async deleteRun(runId) {
      return runMap.delete(runId);
    },
    async appendRunEvent() {
      return true;
    },
  };
}

function createServerFixture({ store, runner }) {
  const safeRunner = runner || (async () => ({ ok: false }));
  return createApiServer({
    port: 0,
    host: '127.0.0.1',
    runner: safeRunner.run ? safeRunner.run.bind(safeRunner) : safeRunner,
    adapters: [],
    logger: {
      info() {},
      error() {},
    },
    storage: store,
    dataDir: store ? null : path.join(tmpdir(), 'unused'),
  });
}

let tmpDir;

beforeEach(async () => {
  tmpDir = await mkdtemp(path.join(tmpdir(), 'opencrawler-api-runs-'));
});

afterEach(async () => {
  if (tmpDir) {
    await rm(tmpDir, { recursive: true, force: true });
  }
});

test('GET /api/v1/runs returns list', async () => {
  const store = makeStore();
  store.listRuns = async () => [{ runId: '20260515-213045-a1b2c3', query: 'q', createdAt: '2026-05-15T21:30:00.000Z' }];

  const server = await createServerFixture({ store });
  try {
    const response = await fetch(`http://127.0.0.1:${server.port}/api/v1/runs`);
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.ok, true);
    assert.equal(Array.isArray(payload.runs), true);
    assert.equal(payload.runs[0].runId, '20260515-213045-a1b2c3');
  } finally {
    await server.close();
  }
});

test('GET /api/v1/runs/:runId returns saved run', async () => {
  const store = makeStore();
  store.getRun = async (runId) => ({
    runId,
    result: { runId, total: 1 },
    metadata: { runId, query: 'news', createdAt: '2026-05-15T21:30:00.000Z' },
  });

  const server = await createServerFixture({ store });
  try {
    const response = await fetch(`http://127.0.0.1:${server.port}/api/v1/runs/20260515-213045-a1b2c3`);
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.ok, true);
    assert.equal(payload.run.runId, '20260515-213045-a1b2c3');
  } finally {
    await server.close();
  }
});

test('DELETE /api/v1/runs/:runId deletes run', async () => {
  const store = makeStore();
  store.deleteRun = async () => true;

  const server = await createServerFixture({ store });
  try {
    const response = await fetch(`http://127.0.0.1:${server.port}/api/v1/runs/20260515-213045-a1b2c3`, {
      method: 'DELETE',
    });
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.ok, true);
    assert.equal(payload.deleted, true);
  } finally {
    await server.close();
  }
});

test('invalid runId is rejected', async () => {
  const store = makeStore();
  const server = await createServerFixture({ store });
  try {
    const response = await fetch(`http://127.0.0.1:${server.port}/api/v1/runs/%2e%2e%2fbad`);
    assert.equal(response.status, 400);
    const payload = await response.json();
    assert.equal(payload.ok, false);
    assert.equal(payload.error.code, 'INVALID_REQUEST');
  } finally {
    await server.close();
  }
});

test('POST /api/v1/crawl/run with save uses storage', async () => {
  const store = makeStore();
  const runner = createMockRunner();
  const server = await createServerFixture({ store, runner });

  try {
    const response = await fetch(`http://127.0.0.1:${server.port}/api/v1/crawl/run`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        urls: ['https://example.com/article'],
        save: true,
      }),
    });
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.ok, true);
    assert.equal(payload.result.runId, '20260515-213045-a1b2c3');
  } finally {
    await server.close();
  }
});
