import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { createApiServer } from '../src/api/server.mjs';
import { createObservabilityCollector } from '../src/core/observability.mjs';
import { normalizeError } from '../src/core/error-taxonomy.mjs';
import { createWarning } from '../src/core/warnings.mjs';

function makeResultTracker() {
  return {
    lastArgs: null,
    async run(args) {
      this.lastArgs = args;
      return {
        ok: true,
        args,
      };
    },
  };
}

function makeAdapters() {
  return [
    {
      id: 'generic-web',
      name: 'Generic Web',
      matchUrl: () => true,
      displayName: 'Generic Web',
      mode: 'public',
      extractContent: async () => ({ ok: true }),
      capabilities: {
        search: true,
        detail: true,
        creator: true,
        comments: false,
        nestedComments: false,
        feed: false,
        sitemap: false,
        genericWeb: true,
        mock: false,
        publicMode: true,
        officialApiPlanned: false,
        realModeAvailable: false,
        realModeEnabled: false,
        requiresCredentials: false,
      },
      safetyStatus: {
        publicWebOnly: true,
        noLogin: true,
        noCookies: true,
        noCaptchaBypass: true,
        noProxyRotation: true,
        noPrivateNetworkAccess: true,
        notes: ['Public web'],
      },
    },
    {
      id: 'bilibili',
      name: 'Bilibili',
      displayName: 'Bilibili',
      mode: 'mock',
      matchUrl: () => false,
      capabilities: {
        search: true,
        detail: true,
        creator: true,
        comments: true,
        nestedComments: true,
        feed: false,
        sitemap: false,
        genericWeb: false,
        mock: true,
        publicMode: false,
        officialApiPlanned: true,
        realModeAvailable: false,
        realModeEnabled: false,
        requiresCredentials: false,
      },
      extractComments: async () => [],
      safetyStatus: {
        publicWebOnly: false,
        noLogin: true,
        noCookies: true,
        noCaptchaBypass: true,
        noProxyRotation: true,
        noPrivateNetworkAccess: true,
        notes: ['Mock only'],
      },
    },
  ];
}

async function withServer({ options = {}, runner, body, method = 'GET', path = '/health' }) {
  const server = await createApiServer({
    port: 0,
    host: '127.0.0.1',
    runner,
    adapters: makeAdapters(),
    ...options,
    logger: {
      info() {},
      error() {},
    },
  });
  try {
    const url = `http://127.0.0.1:${server.port}${path}`;
    const response = await fetch(url, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(options.apiKeyHeader || {}),
      },
      body,
    });
    return { server, response };
  } finally {
    await server.close();
  }
}

test('GET /health returns ok', async () => {
  const { response } = await withServer({
    runner: async () => ({}),
    path: '/health',
  });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.ok, true);
  assert.equal(payload.service, 'opencrawler');
});

test('GET /api/v1/adapters returns adapters', async () => {
  const runner = async () => ({});
  const { response } = await withServer({ runner, path: '/api/v1/adapters' });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.ok, true);
  assert.equal(Array.isArray(payload.adapters), true);
  assert.equal(payload.adapters.some((entry) => entry.id === 'generic-web'), true);
});

test('GET /api/v1/adapters exposes normalized capability metadata', async () => {
  const runner = async () => ({});
  const { response } = await withServer({ runner, path: '/api/v1/adapters' });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.ok, true);

  const bilibili = payload.adapters.find((entry) => entry.id === 'bilibili');
  assert.equal(Boolean(bilibili), true);
  assert.equal(bilibili.mode, 'mock');
  assert.equal(bilibili.display_name, 'Bilibili');
  assert.equal(bilibili.selectable, true);
  assert.equal(bilibili.selectable_for_mock, true);
  assert.equal(bilibili.selectable_for_real, false);
  assert.equal(bilibili.real_mode_available, false);
  assert.equal(bilibili.real_mode_enabled, false);
  assert.equal(bilibili.official_api_planned, true);
  assert.equal(bilibili.requires_credentials, false);
  assert.equal(bilibili.capabilities.comments, true);
  assert.equal(bilibili.capabilities.search, true);
  assert.equal(bilibili.capabilities.detail, true);
  assert.equal(bilibili.capabilities.creator, true);
  assert.equal(bilibili.capabilities.nested_comments, true);
  assert.equal(bilibili.capabilities.mock, true);
  assert.equal(bilibili.safety.no_login, true);
  assert.equal(bilibili.safety.no_cookies, true);
  assert.equal(bilibili.safety.no_captcha_bypass, true);
  assert.equal(bilibili.safety.no_proxy_rotation, true);
});

test('GET /api/v1/adapters/:adapter_id returns one adapter', async () => {
  const runner = async () => ({});
  const { response } = await withServer({
    runner,
    path: '/api/v1/adapters/bilibili',
  });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.ok, true);
  assert.equal(payload.adapter.id, 'bilibili');
  assert.equal(payload.adapter.mode, 'mock');
});

test('GET /api/v1/adapters/:adapter_id returns ADAPTER_NOT_FOUND', async () => {
  const runner = async () => ({});
  const { response } = await withServer({
    runner,
    path: '/api/v1/adapters/does-not-exist',
  });
  assert.equal(response.status, 404);
  const payload = await response.json();
  assert.equal(payload.ok, false);
  assert.equal(payload.error.code, 'ADAPTER_NOT_FOUND');
  assert.equal(payload.error.message.includes('Adapter not found'), true);
});

test('POST /api/v1/crawl/preview calls fake runner', async () => {
  const tracker = makeResultTracker();
  const { response } = await withServer({
    runner: tracker.run.bind(tracker),
    path: '/api/v1/crawl/preview',
    method: 'POST',
    body: JSON.stringify({
      urls: ['https://example.com/article'],
      query: 'news',
    }),
  });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.ok, true);
  assert.equal(typeof payload.result, 'object');
  assert.equal(tracker.lastArgs.maxPages, 1);
  assert.equal(tracker.lastArgs.maxDepth, 0);
  assert.equal(tracker.lastArgs.scrapeContent, true);
  assert.equal(tracker.lastArgs.grabComments, false);
});

test('POST /api/v1/crawl/run validates request', async () => {
  const tracker = makeResultTracker();
  const { response } = await withServer({
    runner: tracker.run.bind(tracker),
    path: '/api/v1/crawl/run',
    method: 'POST',
    body: JSON.stringify({
      urls: ['https://example.com/article'],
    }),
  });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.ok, true);
  assert.equal(Array.isArray(tracker.lastArgs.urls), true);
});

test('rejects invalid JSON', async () => {
  const { response } = await withServer({
    runner: async () => ({}),
    path: '/api/v1/crawl/run',
    method: 'POST',
    body: '{invalid-json',
  });
  assert.equal(response.status, 400);
  const payload = await response.json();
  assert.equal(payload.ok, false);
  assert.equal(payload.error.code, 'INVALID_REQUEST');
});

test('rejects large payload', async () => {
  const payload = {
    query: 'x'.repeat(120),
    urls: ['https://example.com'],
  };
  const { response } = await withServer({
    runner: async () => ({}),
    path: '/api/v1/crawl/run',
    method: 'POST',
    body: JSON.stringify(payload),
    options: {
      maxRequestBytes: 10,
    },
  });
  assert.equal(response.status, 413);
  const json = await response.json();
  assert.equal(json.ok, false);
  assert.equal(json.error.code, 'PAYLOAD_TOO_LARGE');
});

test('rejects unknown route', async () => {
  const { response } = await withServer({
    runner: async () => ({}),
    path: '/unknown',
  });
  assert.equal(response.status, 404);
  const payload = await response.json();
  assert.equal(payload.ok, false);
  assert.equal(payload.error.code, 'NOT_FOUND');
});

test('optional API key rejects missing key', async () => {
  const tracker = makeResultTracker();
  const { response } = await withServer({
    runner: tracker.run.bind(tracker),
    path: '/api/v1/crawl/preview',
    method: 'POST',
    body: JSON.stringify({ urls: ['https://example.com/article'] }),
    options: {
      requireApiKey: true,
      apiKey: 'abc',
    },
  });
  assert.equal(response.status, 401);
  const payload = await response.json();
  assert.equal(payload.error.code, 'UNAUTHORIZED');
});

test('optional API key accepts correct key', async () => {
  const tracker = makeResultTracker();
  const { response } = await withServer({
    runner: tracker.run.bind(tracker),
    path: '/api/v1/crawl/preview',
    method: 'POST',
    body: JSON.stringify({ urls: ['https://example.com/article'] }),
    options: {
      requireApiKey: true,
      apiKey: 'abc',
      apiKeyHeader: {
        'x-opencrawler-api-key': 'abc',
      },
    },
  });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.ok, true);
  assert.equal(tracker.lastArgs.scrapeContent, true);
});

test('GET /api/v1/cache/stats returns ok', async () => {
  const cacheDir = await mkdtemp(path.join(tmpdir(), 'opencrawler-api-cache-'));
  try {
    const { response } = await withServer({
      runner: async () => ({}),
      path: '/api/v1/cache/stats',
      options: { cacheDir },
    });

    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.ok, true);
    assert.equal(payload.stats.enabled, true);
    assert.equal(typeof payload.stats.entries, 'number');
  } finally {
    await rm(cacheDir, { recursive: true, force: true });
  }
});

test('POST /api/v1/cache/clear clears cache directory', async () => {
  const cacheDir = await mkdtemp(path.join(tmpdir(), 'opencrawler-api-cache-'));
  try {
    const { response } = await withServer({
      runner: async () => ({}),
      path: '/api/v1/cache/clear',
      method: 'POST',
      options: { cacheDir },
    });

    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.ok, true);
    assert.equal(payload.cleared, true);
  } finally {
    await rm(cacheDir, { recursive: true, force: true });
  }
});

test('GET /api/v1/observability/summary returns ok', async () => {
  const observability = createObservabilityCollector();
  observability.emit({
    type: 'fetch_failed',
    url: 'https://example.com',
    metadata: {
      error: normalizeError('network timeout'),
      warnings: [createWarning('retry_scheduled')],
    },
  });

  const { response } = await withServer({
    runner: async () => ({}),
    path: '/api/v1/observability/summary',
    options: { observability },
  });

  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.ok, true);
  assert.equal(payload.summary.errors_total, 1);
  assert.equal(payload.summary.by_error_code.timeout, 1);
});

test('GET /api/v1/observability/errors returns normalized errors', async () => {
  const observability = createObservabilityCollector();
  observability.emit({
    type: 'fetch_failed',
    url: 'https://example.com',
    metadata: {
      error: normalizeError('503 Service Unavailable', { status: 503 }),
    },
  });

  const { response } = await withServer({
    runner: async () => ({}),
    path: '/api/v1/observability/errors',
    options: { observability },
  });

  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.ok, true);
  assert.equal(payload.errors[0].code, 'http_5xx');
});

test('GET /api/v1/observability/events supports filters', async () => {
  const observability = createObservabilityCollector();
  observability.emit({ type: 'fetch_started', run_id: 'run-a', url: 'https://example.com/a' });
  observability.emit({ type: 'fetch_finished', run_id: 'run-b', url: 'https://example.com/b' });

  const { response } = await withServer({
    runner: async () => ({}),
    path: '/api/v1/observability/events?run_id=run-a&type=fetch_started',
    options: { observability },
  });

  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.ok, true);
  assert.equal(payload.events.length, 1);
  assert.equal(payload.events[0].run_id, 'run-a');
});

test('GET /api/v1/runs/:runId/debug-report returns report for fake saved run', async () => {
  const runId = '20260515-213045-a1b2c3';
  const fakeStore = {
    async getRun(id) {
      if (id !== runId) {
        return null;
      }
      return {
        result: {
          runId,
          stats: {
            observability: {
              events_total: 2,
              errors_total: 1,
              warnings_total: 1,
              by_error_code: { rate_limited: 1 },
              by_warning_code: { low_quality_extraction: 1 },
            },
          },
        },
        items: [
          {
            url: 'https://example.com/a',
            error: '429 Too Many Requests',
            errorDetail: normalizeError('429 Too Many Requests', { status: 429 }),
            warnings: [createWarning('low_quality_extraction')],
          },
        ],
        errors: [],
        events: [],
      };
    },
    async listRuns() {
      return [];
    },
  };

  const { response } = await withServer({
    runner: async () => ({}),
    path: `/api/v1/runs/${runId}/debug-report`,
    options: { storage: fakeStore },
  });

  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.ok, true);
  assert.equal(payload.run_id, runId);
  assert.equal(payload.errors[0].code, 'rate_limited');
  assert.equal(payload.warnings[0].code, 'low_quality_extraction');
  assert.equal(payload.failed_items.length, 1);
  assert.equal(payload.recommendations.length >= 1, true);
});

test('GET /api/v1/runs/:runId/debug-report rejects invalid runId', async () => {
  const { response } = await withServer({
    runner: async () => ({}),
    path: '/api/v1/runs/..%2Fsecret/debug-report',
  });

  assert.equal(response.status, 400);
  const payload = await response.json();
  assert.equal(payload.ok, false);
  assert.equal(payload.error.code, 'INVALID_REQUEST');
});
