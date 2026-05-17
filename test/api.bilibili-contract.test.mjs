import { mkdtemp, rm } from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { after, before, test } from 'node:test';

import { createApiServer } from '../src/api/server.mjs';

let dataDir;

before(async () => {
  dataDir = await mkdtemp(path.join(tmpdir(), 'opencrawler-api-bilibili-contract-'));
});

after(async () => {
  await rm(dataDir, { recursive: true, force: true });
});

async function withServer({ method = 'GET', route = '/health', body, fetchImpl = fetch } = {}) {
  const server = await createApiServer({
    port: 0,
    host: '127.0.0.1',
    dataDir,
    runner: async () => ({}),
    logger: {
      info() {},
      error() {},
    },
  });

  try {
    const response = await fetchImpl(`http://127.0.0.1:${server.port}${route}`, {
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

test('GET /api/v1/platforms/bilibili/official-api-contract returns contract-only config', async () => {
  const { response, payload } = await withServer({
    route: '/api/v1/platforms/bilibili/official-api-contract',
  });

  assert.equal(response.status, 200);
  assert.equal(payload.ok, true);
  assert.equal(payload.contract.platform, 'bilibili');
  assert.equal(payload.contract.status, 'contract_only');
  assert.equal(payload.contract.real_mode_available, false);
  assert.equal(payload.contract.real_mode_enabled, false);
  assert.equal(payload.contract.selectable_for_real, false);
  assert.equal(payload.contract.requires_credentials, false);
  assert.equal(payload.contract.safety.no_login, true);
});

test('GET /api/v1/platforms/readiness/bilibili includes official API contract summary', async () => {
  const { response, payload } = await withServer({
    route: '/api/v1/platforms/readiness/bilibili',
  });

  assert.equal(response.status, 200);
  assert.equal(payload.readiness.current_mode, 'mock');
  assert.equal(payload.readiness.real_mode_available, false);
  assert.equal(payload.readiness.official_api_contract.status, 'contract_only');
  assert.deepEqual(payload.readiness.official_api_contract.planned_tasks, ['search', 'detail', 'comments', 'creator']);
  assert.deepEqual(payload.readiness.official_api_contract.enabled_tasks, []);
});

test('Bilibili real platform task request returns REAL_MODE_CONTRACT_ONLY', async () => {
  const { response, payload } = await withServer({
    method: 'POST',
    route: '/api/v1/platforms/task',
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
  assert.equal(payload.error.code, 'REAL_MODE_CONTRACT_ONLY');
  assert.equal(payload.error.message, 'Bilibili official API mode is contract-only and not implemented.');
  assert.equal(payload.error.metadata.platform, 'bilibili');
  assert.equal(payload.error.metadata.official_api_planned, true);
});

test('Bilibili real platform batch request returns REAL_MODE_CONTRACT_ONLY', async () => {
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
  assert.equal(payload.error.code, 'REAL_MODE_CONTRACT_ONLY');
  assert.equal(payload.error.metadata.next_action, 'complete official API safety review and implementation');
});

test('Bilibili mock platform task still works', async () => {
  const { response, payload } = await withServer({
    method: 'POST',
    route: '/api/v1/platforms/task',
    body: {
      platform: 'bilibili',
      task_type: 'search',
      mode: 'mock',
      input: {
        keyword: 'AI',
        limit: 1,
      },
    },
  });

  assert.equal(response.status, 200);
  assert.equal(payload.ok, true);
  assert.equal(payload.mode, 'mock');
  assert.equal(payload.records.length, 1);
  assert.equal(payload.metadata.real_mode_available, false);
});

test('Bilibili contract API does not call external network', async () => {
  let fetchCalls = 0;
  const localFetch = async (url, init) => {
    fetchCalls += 1;
    assert.match(String(url), /^http:\/\/127\.0\.0\.1:/);
    return fetch(url, init);
  };

  const { response, payload } = await withServer({
    route: '/api/v1/platforms/bilibili/official-api-contract',
    fetchImpl: localFetch,
  });

  assert.equal(response.status, 200);
  assert.equal(payload.ok, true);
  assert.equal(fetchCalls, 1);
});
