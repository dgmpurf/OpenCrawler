import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createApiServer } from '../src/api/server.mjs';
import {
  buildLiveSmokePlan,
  getLiveSmokeCandidate,
  isLiveSmokeEnabled,
  listLiveSmokeCandidates,
  loadLiveSmokeCandidates,
  validateLiveSmokeCandidateConfig,
} from '../src/live/live-smoke-candidates.mjs';

async function withServer({ path = '/api/v1/live-smoke/candidates', method = 'GET', body, options = {} } = {}) {
  const server = await createApiServer({
    port: 0,
    host: '127.0.0.1',
    runner: async () => ({ ok: true }),
    liveSmokeEnv: {},
    ...options,
    logger: {
      info() {},
      error() {},
    },
  });
  try {
    const response = await fetch(`http://127.0.0.1:${server.port}${path}`, {
      method,
      headers: { 'content-type': 'application/json' },
      body,
    });
    return response;
  } finally {
    await server.close();
  }
}

test('live smoke candidate config loads with disabled defaults', async () => {
  const config = await loadLiveSmokeCandidates();
  const validation = validateLiveSmokeCandidateConfig(config);

  assert.equal(validation.ok, true);
  assert.equal(config.enabled_by_default, false);
  assert.equal(config.requires_env, 'OPENCRAWLER_LIVE_TEST=1');
  assert.equal(config.max_urls_per_run, 3);
});

test('OPENCRAWLER_LIVE_TEST controls enabled state', () => {
  assert.equal(isLiveSmokeEnabled({}), false);
  assert.equal(isLiveSmokeEnabled({ OPENCRAWLER_LIVE_TEST: '0' }), false);
  assert.equal(isLiveSmokeEnabled({ OPENCRAWLER_LIVE_TEST: '1' }), true);
});

test('high-risk platforms are rejected from candidate config', () => {
  const validation = validateLiveSmokeCandidateConfig({
    version: 1,
    enabled_by_default: false,
    requires_env: 'OPENCRAWLER_LIVE_TEST=1',
    max_urls_per_run: 3,
    candidates: {
      bilibili: {
        enabled: false,
        adapter_id: 'bilibili',
        risk_level: 'high',
        sample_urls: [],
        checks: ['fetch'],
      },
    },
  });

  assert.equal(validation.ok, false);
  assert.equal(validation.errors.some((error) => error.includes('cannot be a live smoke candidate')), true);
});

test('unsafe private candidate URLs are rejected', () => {
  const validation = validateLiveSmokeCandidateConfig({
    version: 1,
    enabled_by_default: false,
    requires_env: 'OPENCRAWLER_LIVE_TEST=1',
    max_urls_per_run: 3,
    candidates: {
      generic_web: {
        enabled: false,
        adapter_id: 'generic_web',
        risk_level: 'low',
        sample_urls: ['http://127.0.0.1/private'],
        checks: ['fetch'],
      },
    },
  });

  assert.equal(validation.ok, false);
  assert.equal(validation.errors.some((error) => error.includes('unsafe sample URL')), true);
});

test('generic_web candidate is allowed and site-specific candidates can require manual URLs', async () => {
  const config = await loadLiveSmokeCandidates();
  const generic = getLiveSmokeCandidate('generic_web', config);
  const thePaper = getLiveSmokeCandidate('the_paper', config);

  assert.equal(generic.adapter_id, 'generic_web');
  assert.equal(generic.sample_urls.includes('https://example.com/'), true);
  assert.equal(generic.manual_required, false);
  assert.equal(thePaper.manual_required, true);
});

test('bilibili weibo zhihu and tieba real modes are not live smoke candidates', async () => {
  const config = await loadLiveSmokeCandidates();
  const ids = listLiveSmokeCandidates(config).map((candidate) => candidate.adapter_id);

  for (const id of ['bilibili', 'weibo', 'zhihu', 'tieba']) {
    assert.equal(ids.includes(id), false);
  }
});

test('buildLiveSmokePlan reports disabled state without network calls', async () => {
  const config = await loadLiveSmokeCandidates();
  let calls = 0;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    calls += 1;
    throw new Error('network should not be used');
  };
  try {
    const plan = buildLiveSmokePlan({ adapter_ids: ['generic_web'], max_urls: 3 }, config, {});
    assert.equal(plan.ok, true);
    assert.equal(plan.enabled, false);
    assert.equal(plan.will_run, false);
    assert.equal(plan.reason, 'OPENCRAWLER_LIVE_TEST is not enabled');
    assert.equal(plan.plan.length, 1);
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('GET /api/v1/live-smoke/candidates returns metadata only', async () => {
  const response = await withServer();
  assert.equal(response.status, 200);
  const payload = await response.json();

  assert.equal(payload.ok, true);
  assert.equal(payload.enabled, false);
  assert.equal(payload.requires_env, 'OPENCRAWLER_LIVE_TEST=1');
  assert.equal(payload.candidates.some((candidate) => candidate.adapter_id === 'generic_web'), true);
});

test('GET /api/v1/live-smoke/candidates/:adapter_id returns one candidate', async () => {
  const response = await withServer({ path: '/api/v1/live-smoke/candidates/generic_web' });
  assert.equal(response.status, 200);
  const payload = await response.json();

  assert.equal(payload.ok, true);
  assert.equal(payload.candidate.adapter_id, 'generic_web');
});

test('GET /api/v1/live-smoke/candidates/:adapter_id returns not found for unknown adapter', async () => {
  const response = await withServer({ path: '/api/v1/live-smoke/candidates/unknown' });
  assert.equal(response.status, 404);
  const payload = await response.json();

  assert.equal(payload.ok, false);
  assert.equal(payload.error.code, 'LIVE_SMOKE_CANDIDATE_NOT_FOUND');
});

test('POST /api/v1/live-smoke/plan does not perform network calls and reports will_run=false', async () => {
  let calls = 0;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    if (String(url).includes('/api/v1/live-smoke/plan')) {
      return originalFetch(url, options);
    }
    calls += 1;
    throw new Error('network should not be used');
  };
  try {
    const response = await withServer({
      path: '/api/v1/live-smoke/plan',
      method: 'POST',
      body: JSON.stringify({ adapter_ids: ['generic_web'], max_urls: 3 }),
    });
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.ok, true);
    assert.equal(payload.enabled, false);
    assert.equal(payload.will_run, false);
    assert.equal(payload.reason, 'OPENCRAWLER_LIVE_TEST is not enabled');
    assert.equal(payload.plan[0].adapter_id, 'generic_web');
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('POST /api/v1/live-smoke/plan returns not found for unknown candidate', async () => {
  const response = await withServer({
    path: '/api/v1/live-smoke/plan',
    method: 'POST',
    body: JSON.stringify({ adapter_ids: ['bilibili'] }),
  });
  assert.equal(response.status, 404);
  const payload = await response.json();

  assert.equal(payload.ok, false);
  assert.equal(payload.error.code, 'LIVE_SMOKE_CANDIDATE_NOT_FOUND');
});

test('GitHub Actions workflow remains absent', async () => {
  await assert.rejects(import('node:fs/promises').then(({ readFile }) => readFile('.github/workflows/ci.yml', 'utf8')), /ENOENT/);
});
