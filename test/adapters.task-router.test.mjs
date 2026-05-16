import assert from 'node:assert/strict';
import test from 'node:test';

import { TASK_COMMENTS, TASK_DETAIL, TASK_SEARCH } from '../src/adapters/task-types.mjs';
import { routePlatformTask } from '../src/adapters/task-router.mjs';

test('routePlatformTask routes Bilibili comments to detail comments method', async () => {
  const mockBilibili = {
    id: 'bilibili',
    name: 'Bilibili',
    matchUrl: (url) => url.includes('bilibili.com'),
    supportedTasks: [TASK_COMMENTS],
    capabilities: {
      comments: true,
      nestedComments: true,
      detail: true,
    },
    comments: async () => ({
      source: 'bilibili',
      kind: 'video',
      targetId: { id: 'BV1xx411c7mD' },
      total: 1,
      pagesFetched: 1,
      comments: [
        {
          user: 'MockUser',
          uid: '10001',
          text: 'Great vid',
          likes: 3,
          repliesCount: 0,
          createdAt: '2026-01-01T00:00:00.000Z',
          rpid: 'c1',
          level: 0,
          replies: [],
        },
      ],
      api: 'mock',
      success: true,
      error: null,
    }),
  };

  const result = await routePlatformTask(
    {
      taskType: TASK_COMMENTS,
      url: 'https://www.bilibili.com/video/BV1xx411c7mD',
      platform: 'bilibili',
    },
    { adapters: [mockBilibili] },
  );

  assert.equal(result.ok, true);
  assert.equal(result.taskType, TASK_COMMENTS);
  assert.equal(result.adapterId, 'bilibili');
  assert.equal(result.platform, 'bilibili');
  assert.equal(Array.isArray(result.records), true);
  assert.equal(result.records.length, 1);
  assert.equal(result.records[0].platform, 'bilibili');
  assert.equal(result.records[0].user, 'MockUser');
});

test('routePlatformTask rejects unsupported task for selected adapter', async () => {
  const mockAdapter = {
    id: 'generic-web',
    name: 'Generic Web',
    matchUrl: (url) => url.includes('example.com'),
    supportedTasks: [TASK_DETAIL],
    capabilities: { detail: true },
    extractContent: async () => ({
      source: 'generic-web',
      kind: 'web',
      url: 'https://example.com',
      finalUrl: 'https://example.com',
      title: 'Example',
      text: 'example body',
      status: 200,
      statusText: 'ok',
      chars: 12,
      quality: 0.8,
      metadata: {},
      success: true,
      error: null,
    }),
  };

  const result = await routePlatformTask(
    {
      taskType: TASK_SEARCH,
      url: 'https://example.com',
    },
    { adapters: [mockAdapter] },
  );

  assert.equal(result.ok, false);
  assert.equal(result.error.includes('does not support task "search"'), true);
});

test('routePlatformTask falls back detail to extractContent when needed', async () => {
  const adapterWithFallback = {
    id: 'fallback-web',
    name: 'Fallback Web',
    matchUrl: (url) => url.includes('fallback.example'),
    supportedTasks: [TASK_DETAIL],
    capabilities: { detail: true },
    extractContent: async () => ({
      source: 'fallback-web',
      kind: 'web',
      url: 'https://fallback.example/page',
      finalUrl: 'https://fallback.example/page',
      title: 'Fallback',
      text: 'fallback body',
      status: 200,
      statusText: 'ok',
      chars: 13,
      quality: 0.7,
      metadata: {},
      success: true,
      error: null,
    }),
  };

  const result = await routePlatformTask(
    {
      taskType: TASK_DETAIL,
      url: 'https://fallback.example/page',
    },
    { adapters: [adapterWithFallback] },
  );

  assert.equal(result.ok, true);
  assert.equal(result.platform, 'fallback-web');
  assert.equal(result.records.length, 1);
  assert.equal(result.records[0].platform, 'fallback-web');
});

test('routePlatformTask does not perform live network calls', async () => {
  const fakeAdapter = {
    id: 'offline',
    name: 'Offline Mock',
    matchUrl: () => true,
    supportedTasks: [TASK_DETAIL],
    capabilities: { detail: true },
    detail: async () => ({
      source: 'offline',
      kind: 'web',
      url: 'https://offline.local/',
      finalUrl: 'https://offline.local/',
      title: 'Offline',
      text: 'offline body',
      status: 200,
      statusText: 'ok',
      chars: 11,
      quality: 0.6,
      metadata: {},
      success: true,
      error: null,
    }),
  };

  const originalFetch = globalThis.fetch;
  let fetchCalled = 0;
  globalThis.fetch = async () => {
    fetchCalled += 1;
    throw new Error('network call should not happen');
  };

  try {
    const result = await routePlatformTask(
      {
        taskType: TASK_DETAIL,
        url: 'https://offline.local',
      },
      { adapters: [fakeAdapter] },
    );

    assert.equal(result.ok, true);
    assert.equal(fetchCalled, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
