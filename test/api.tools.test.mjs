import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createApiServer } from '../src/api/server.mjs';

const safety = {
  publicWebOnly: true,
  noLogin: true,
  noCaptchaBypass: true,
  noProxyRotation: true,
  noPrivateNetworkAccess: true,
  requiresApproval: false,
};

function makeFakeTool() {
  return {
    manifest: {
      name: 'opencrawler.run',
      title: 'Fake OpenCrawler Run',
      description: 'fake tool',
      version: '1.0.0',
      inputSchema: {
        type: 'object',
        required: ['urls'],
        properties: {
          urls: { type: 'array', items: { type: 'string' } },
          maxPages: { type: 'number', minimum: 1, maximum: 50, default: 1 },
        },
        additionalProperties: false,
      },
      outputSchema: { type: 'object' },
      safety,
      examples: [],
    },
    async invoke(input) {
      return {
        received: input,
      };
    },
  };
}

async function withServer() {
  return createApiServer({
    port: 0,
    host: '127.0.0.1',
    runner: async () => ({ ok: true }),
    adapters: [],
    tools: [makeFakeTool()],
    logger: {
      info() {},
      error() {},
    },
  });
}

test('GET /api/v1/tools returns manifests', async () => {
  const server = await withServer();
  try {
    const response = await fetch(`http://127.0.0.1:${server.port}/api/v1/tools`);
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.ok, true);
    assert.equal(payload.tools[0].name, 'opencrawler.run');
  } finally {
    await server.close();
  }
});

test('GET /api/v1/tools/opencrawler.run returns one manifest', async () => {
  const server = await withServer();
  try {
    const response = await fetch(`http://127.0.0.1:${server.port}/api/v1/tools/opencrawler.run`);
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.ok, true);
    assert.equal(payload.tool.name, 'opencrawler.run');
  } finally {
    await server.close();
  }
});

test('POST /api/v1/tools/opencrawler.run/invoke validates input', async () => {
  const server = await withServer();
  try {
    const response = await fetch(`http://127.0.0.1:${server.port}/api/v1/tools/opencrawler.run/invoke`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        input: {
          urls: ['https://example.com'],
        },
        requestId: 'req-1',
      }),
    });
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.ok, true);
    assert.equal(payload.result.ok, true);
    assert.deepEqual(payload.result.output.received.urls, ['https://example.com']);
  } finally {
    await server.close();
  }
});

test('invalid tool name returns TOOL_NOT_FOUND', async () => {
  const server = await withServer();
  try {
    const response = await fetch(`http://127.0.0.1:${server.port}/api/v1/tools/nope/invoke`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ input: {} }),
    });
    assert.equal(response.status, 404);
    const payload = await response.json();
    assert.equal(payload.ok, false);
    assert.equal(payload.error.code, 'TOOL_NOT_FOUND');
  } finally {
    await server.close();
  }
});

test('invalid input returns INVALID_TOOL_INPUT', async () => {
  const server = await withServer();
  try {
    const response = await fetch(`http://127.0.0.1:${server.port}/api/v1/tools/opencrawler.run/invoke`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        input: {
          urls: 'https://example.com',
        },
      }),
    });
    assert.equal(response.status, 400);
    const payload = await response.json();
    assert.equal(payload.ok, false);
    assert.equal(payload.error.code, 'INVALID_TOOL_INPUT');
  } finally {
    await server.close();
  }
});
