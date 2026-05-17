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

test('POST /api/v1/platforms/task search mock returns normalized records', async () => {
  const { response, payload } = await withServer({
    path: '/api/v1/platforms/task',
    body: {
      platform: 'bilibili',
      task_type: 'search',
      mode: 'mock',
      input: {
        keyword: 'AI',
        limit: 2,
      },
    },
  });

  assert.equal(response.status, 200);
  assert.equal(payload.ok, true);
  assert.equal(payload.platform, 'bilibili');
  assert.equal(payload.task_type, 'search');
  assert.equal(payload.mode, 'mock');
  assert.equal(payload.records.length, 2);
  assert.equal(payload.records[0].platform, 'bilibili');
  assert.equal(typeof payload.records[0].title, 'string');
  assert.equal('published_at' in payload.records[0], true);
  assert.equal(payload.metadata.mock, true);
  assert.equal(payload.metadata.real_mode_available, false);
  assert.equal(payload.metadata.official_api_planned, true);
});

test('POST /api/v1/platforms/task detail mock returns normalized detail', async () => {
  const { response, payload } = await withServer({
    path: '/api/v1/platforms/task',
    body: {
      platform: 'bilibili',
      task_type: 'detail',
      mode: 'mock',
      input: {
        id: 'bilibili-mock-post-1',
      },
    },
  });

  assert.equal(response.status, 200);
  assert.equal(payload.ok, true);
  assert.equal(payload.records.length, 1);
  assert.equal(payload.records[0].id, 'bilibili-mock-post-1');
  assert.equal(payload.records[0].platform, 'bilibili');
  assert.equal(payload.records[0].metadata.mode, 'mock');
});

test('POST /api/v1/platforms/task comments mock returns comments', async () => {
  const { response, payload } = await withServer({
    path: '/api/v1/platforms/task',
    body: {
      platform: 'bilibili',
      task_type: 'comments',
      mode: 'mock',
      input: {
        id: 'bilibili-mock-post-1',
        includeNested: true,
      },
    },
  });

  assert.equal(response.status, 200);
  assert.equal(payload.ok, true);
  assert.equal(payload.records.length, 2);
  assert.equal(payload.records[0].platform, 'bilibili');
  assert.equal(payload.records[0].post_id, 'bilibili-mock-post-1');
  assert.equal(payload.records[0].replies.length, 1);
  assert.equal(payload.records[0].replies[0].parent_id, payload.records[0].id);
});

test('POST /api/v1/platforms/task creator mock returns profile', async () => {
  const { response, payload } = await withServer({
    path: '/api/v1/platforms/task',
    body: {
      platform: 'bilibili',
      task_type: 'creator',
      mode: 'mock',
      input: {
        id: 'bilibili-mock-post-1',
      },
    },
  });

  assert.equal(response.status, 200);
  assert.equal(payload.ok, true);
  assert.equal(payload.records.length, 1);
  assert.equal(payload.records[0].platform, 'bilibili');
  assert.equal(payload.records[0].name.length > 0, true);
  assert.equal(typeof payload.records[0].posts_count, 'number');
});

test('POST /api/v1/platforms/task rejects unknown platform', async () => {
  const { response, payload } = await withServer({
    path: '/api/v1/platforms/task',
    body: {
      platform: 'unknown-platform',
      task_type: 'search',
      mode: 'mock',
      input: {
        keyword: 'AI',
      },
    },
  });

  assert.equal(response.status, 404);
  assert.equal(payload.ok, false);
  assert.equal(payload.error.code, 'PLATFORM_NOT_FOUND');
});

test('POST /api/v1/platforms/task rejects unsupported task', async () => {
  const { response, payload } = await withServer({
    path: '/api/v1/platforms/task',
    body: {
      platform: 'the-paper',
      task_type: 'comments',
      mode: 'mock',
      input: {
        url: 'https://www.thepaper.cn/newsDetail_forward_123456',
      },
    },
  });

  assert.equal(response.status, 400);
  assert.equal(payload.ok, false);
  assert.equal(payload.error.code, 'PLATFORM_TASK_NOT_SUPPORTED');
});

test('POST /api/v1/platforms/task keeps Bilibili real mode disabled', async () => {
  const { response, payload } = await withServer({
    path: '/api/v1/platforms/task',
    body: {
      platform: 'bilibili',
      task_type: 'search',
      mode: 'real',
      input: {
        keyword: 'AI',
      },
    },
  });

  assert.equal(response.status, 400);
  assert.equal(payload.ok, false);
  assert.equal(payload.error.message.includes('Real platform task mode is not available'), true);
});

test('POST /api/v1/platforms/task does not call real Bilibili APIs', async () => {
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = async (url, init) => {
    fetchCalls += 1;
    return originalFetch(url, init);
  };

  try {
    const { response, payload } = await withServer({
      path: '/api/v1/platforms/task',
      body: {
        platform: 'bilibili',
        task_type: 'search',
        mode: 'mock',
        input: {
          keyword: 'AI',
        },
      },
    });

    assert.equal(response.status, 200);
    assert.equal(payload.ok, true);
    assert.equal(fetchCalls, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
