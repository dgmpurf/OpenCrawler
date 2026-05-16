import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createApiServer } from '../src/api/server.mjs';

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
        search: false,
        detail: true,
        creator: false,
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
        search: false,
        detail: true,
        creator: false,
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
