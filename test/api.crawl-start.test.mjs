import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createApiServer } from '../src/api/server.mjs';

async function withServer({ body, path = '/api/v1/crawl/start' } = {}) {
  const server = await createApiServer({
    port: 0,
    host: '127.0.0.1',
    runner: async () => ({}),
    logger: {
      info() {},
      error() {},
    },
  });
  try {
    const response = await fetch(`http://127.0.0.1:${server.port}${path}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
      },
      body: JSON.stringify(body ?? { platforms: ['bilibili'] }),
    });
    return { response, payload: await response.json() };
  } finally {
    await server.close();
  }
}

test('POST /api/v1/crawl/start returns Bilibili mock posts and comments', async () => {
  const { response, payload } = await withServer();

  assert.equal(response.status, 200);
  assert.equal(payload.ok, true);
  assert.equal(payload.result.platform, 'bilibili');
  assert.equal(payload.result.mode, 'mock');
  assert.equal(payload.result.posts.length, 3);
  assert.equal(payload.result.comments.length, 3);
  assert.equal(payload.result.metadata.platform, 'bilibili');
  assert.equal(payload.result.metadata.real_mode_available, false);
  assert.equal(payload.result.metadata.selectable_for_real, false);
  assert.equal(payload.result.metadata.official_api_planned, true);
});

test('POST /api/v1/crawl/start rejects missing platforms', async () => {
  const { response, payload } = await withServer({ body: {} });

  assert.equal(response.status, 400);
  assert.equal(payload.ok, false);
  assert.equal(payload.error.code, 'INVALID_REQUEST');
  assert.equal(payload.error.message.includes('platforms'), true);
});

test('POST /api/v1/crawl/start rejects real Bilibili mode', async () => {
  const { response, payload } = await withServer({
    body: {
      platforms: ['bilibili'],
      mode: 'real',
    },
  });

  assert.equal(response.status, 400);
  assert.equal(payload.ok, false);
  assert.equal(payload.error.message.includes('real mode is not available'), true);
});
