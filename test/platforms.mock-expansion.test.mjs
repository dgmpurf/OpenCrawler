import { mkdtemp, rm } from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { after, before, test } from 'node:test';

import { getAdapters } from '../src/adapters/registry.mjs';
import { createApiServer } from '../src/api/server.mjs';

const mockPlatforms = ['reddit', 'weibo', 'zhihu', 'tieba'];
const snapshotDir = path.resolve('tests', 'fixtures', 'platform_batches', 'snapshots');
let dataDir;
let exportDir;

before(async () => {
  dataDir = await mkdtemp(path.join(tmpdir(), 'opencrawler-mock-expansion-data-'));
  exportDir = await mkdtemp(path.join(tmpdir(), 'opencrawler-mock-expansion-exports-'));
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

test('mock expansion adapters expose task capabilities and safety metadata', async () => {
  const adapters = getAdapters();
  for (const platform of mockPlatforms) {
    const adapter = adapters.find((entry) => entry.id === platform);
    assert.equal(Boolean(adapter), true, `${platform} adapter is registered`);
    assert.equal(adapter.mode, 'mock');
    assert.equal(adapter.capabilities.search, true);
    assert.equal(adapter.capabilities.detail, true);
    assert.equal(adapter.capabilities.comments, true);
    assert.equal(adapter.capabilities.creator, true);
    assert.equal(adapter.capabilities.mock, true);
    assert.equal(adapter.capabilities.realModeAvailable, false);
    assert.equal(adapter.capabilities.realModeEnabled, false);
    assert.equal(adapter.capabilities.requiresCredentials, false);
    assert.equal(adapter.safetyStatus.noLogin, true);
    assert.equal(adapter.safetyStatus.noCookies, true);
    assert.equal(adapter.safetyStatus.noCaptchaBypass, true);
    assert.equal(adapter.safetyStatus.noProxyRotation, true);
    assert.equal(adapter.safetyStatus.noPrivateNetworkAccess, true);
  }
});

test('GET /api/v1/adapters exposes new mock platform metadata', async () => {
  const { response, payload } = await withServer({ route: '/api/v1/adapters' });

  assert.equal(response.status, 200);
  assert.equal(payload.ok, true);
  for (const platform of mockPlatforms) {
    const adapter = payload.adapters.find((entry) => entry.id === platform);
    assert.equal(Boolean(adapter), true, `${platform} appears in /api/v1/adapters`);
    assert.equal(adapter.mode, 'mock');
    assert.equal(adapter.selectable_for_mock, true);
    assert.equal(adapter.selectable_for_real, false);
    assert.equal(adapter.real_mode_available, false);
    assert.equal(adapter.real_mode_enabled, false);
    assert.equal(adapter.official_api_planned, true);
    assert.equal(adapter.requires_credentials, false);
    assert.equal(adapter.capabilities.search, true);
    assert.equal(adapter.capabilities.detail, true);
    assert.equal(adapter.capabilities.comments, true);
    assert.equal(adapter.capabilities.creator, true);
    assert.equal(adapter.capabilities.mock, true);
    assert.equal(adapter.safety.public_web_only, true);
    assert.equal(adapter.safety.no_login, true);
    assert.equal(adapter.safety.no_cookies, true);
    assert.equal(adapter.safety.no_captcha_bypass, true);
    assert.equal(adapter.safety.no_proxy_rotation, true);
    assert.equal(adapter.safety.no_private_network, true);
  }
});

for (const platform of mockPlatforms) {
  test(`${platform} mock search/detail/comments/creator task API works`, async () => {
    const search = await withServer({
      method: 'POST',
      route: '/api/v1/platforms/task',
      body: {
        platform,
        task_type: 'search',
        mode: 'mock',
        input: {
          keyword: 'AI',
          limit: 2,
        },
      },
    });
    assert.equal(search.response.status, 200);
    assert.equal(search.payload.ok, true);
    assert.equal(search.payload.platform, platform);
    assert.equal(search.payload.records.length, 2);
    assert.equal(search.payload.metadata.real_mode_available, false);

    const firstId = search.payload.records[0].id;
    const detail = await withServer({
      method: 'POST',
      route: '/api/v1/platforms/task',
      body: {
        platform,
        task_type: 'detail',
        mode: 'mock',
        input: {
          id: firstId,
        },
      },
    });
    assert.equal(detail.response.status, 200);
    assert.equal(detail.payload.ok, true);
    assert.equal(detail.payload.records[0].id, firstId);
    assert.equal(detail.payload.records[0].platform, platform);

    const comments = await withServer({
      method: 'POST',
      route: '/api/v1/platforms/task',
      body: {
        platform,
        task_type: 'comments',
        mode: 'mock',
        input: {
          id: firstId,
          includeNested: true,
        },
      },
    });
    assert.equal(comments.response.status, 200);
    assert.equal(comments.payload.ok, true);
    assert.equal(comments.payload.records.length >= 1, true);
    assert.equal(comments.payload.records[0].platform, platform);
    assert.equal(comments.payload.records[0].post_id, firstId);

    const creator = await withServer({
      method: 'POST',
      route: '/api/v1/platforms/task',
      body: {
        platform,
        task_type: 'creator',
        mode: 'mock',
        input: {
          id: firstId,
        },
      },
    });
    assert.equal(creator.response.status, 200);
    assert.equal(creator.payload.ok, true);
    assert.equal(creator.payload.records.length, 1);
    assert.equal(creator.payload.records[0].platform, platform);
    assert.equal(typeof creator.payload.records[0].posts_count, 'number');
  });
}

test('mock platform task API returns normalized unsupported and real-mode errors', async () => {
  const unsupported = await withServer({
    method: 'POST',
    route: '/api/v1/platforms/task',
    body: {
      platform: 'reddit',
      task_type: 'feed',
      mode: 'mock',
      input: {},
    },
  });
  assert.equal(unsupported.response.status, 400);
  assert.equal(unsupported.payload.error.code, 'PLATFORM_TASK_NOT_SUPPORTED');

  const realMode = await withServer({
    method: 'POST',
    route: '/api/v1/platforms/task',
    body: {
      platform: 'reddit',
      task_type: 'search',
      mode: 'real',
      input: {
        keyword: 'AI',
      },
    },
  });
  assert.equal(realMode.response.status, 400);
  assert.equal(realMode.payload.error.message.includes('Real platform task mode is not available'), true);
});

for (const platform of mockPlatforms) {
  test(`${platform} mock batch save export and replay works`, async () => {
    const batch = await withServer({
      method: 'POST',
      route: '/api/v1/platforms/batch',
      body: {
        platform,
        mode: 'mock',
        keyword: 'AI',
        tasks: ['search', 'detail', 'comments'],
        limit: 2,
        save: true,
      },
    });
    assert.equal(batch.response.status, 200);
    assert.equal(batch.payload.ok, true);
    assert.equal(batch.payload.result.platform, platform);
    assert.equal(batch.payload.result.saved, true);
    assert.equal(batch.payload.result.posts.length, 2);
    assert.equal(batch.payload.result.details.length, 2);
    assert.equal(batch.payload.result.comments.length >= 2, true);
    assert.equal(typeof batch.payload.result.counts.duplicates_removed, 'number');
    assert.equal(batch.payload.result.metadata.mock, true);
    assert.equal(batch.payload.result.metadata.real_mode_available, false);

    const batchId = batch.payload.result.batch_id;
    const loaded = await withServer({
      route: `/api/v1/platforms/batches/${batchId}`,
    });
    assert.equal(loaded.response.status, 200);
    assert.equal(loaded.payload.batch.metadata.platform, platform);

    const exported = await withServer({
      method: 'POST',
      route: `/api/v1/platforms/batches/${batchId}/export`,
      body: {
        format: 'jsonl',
        overwrite: true,
      },
    });
    assert.equal(exported.response.status, 200);
    assert.equal(exported.payload.ok, true);
    assert.equal(exported.payload.export.counts.combined > 0, true);

    const replay = await withServer({
      method: 'POST',
      route: `/api/v1/platforms/batches/${batchId}/replay`,
      body: {
        snapshot: `${platform}_mock_basic`,
        strict: false,
      },
    });
    assert.equal(replay.response.status, 200);
    assert.equal(replay.payload.ok, true);
    assert.equal(replay.payload.replay.ok, true);
    assert.equal(replay.payload.replay.summary.failed, 0);
  });
}

test('multi-platform mock expansion does not perform external network calls', async () => {
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = async (url, init) => {
    fetchCalls += 1;
    assert.match(String(url), /^http:\/\/127\.0\.0\.1:/);
    return originalFetch(url, init);
  };

  try {
    const { response, payload } = await withServer({
      method: 'POST',
      route: '/api/v1/platforms/task',
      body: {
        platform: 'zhihu',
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
