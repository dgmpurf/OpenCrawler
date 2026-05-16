import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createApiServer } from '../src/api/server.mjs';

function makeFakeRuntime() {
  const sessions = new Map();
  return {
    async runAgent(request) {
      const sessionId = request.sessionId || 'sess-20260516-000000-a1b2c3';
      const messages = [
        { role: 'user', content: request.input },
        { role: 'assistant', content: 'done' },
      ];
      sessions.set(sessionId, { sessionId, messages });
      return {
        ok: true,
        sessionId,
        requestId: 'agent-req-1',
        finalText: 'done',
        messages,
        toolCalls: [],
        toolResults: [],
        usage: { toolCalls: 0 },
        error: null,
        metadata: {},
      };
    },
    getSession(sessionId) {
      return sessions.get(sessionId) || null;
    },
    listMessages(sessionId) {
      return sessions.get(sessionId)?.messages || [];
    },
  };
}

async function withServer() {
  return createApiServer({
    port: 0,
    host: '127.0.0.1',
    runner: async () => ({ ok: true }),
    adapters: [],
    tools: [],
    agentRuntime: makeFakeRuntime(),
    logger: {
      info() {},
      error() {},
    },
  });
}

test('POST /api/v1/agent/run works with fake runtime', async () => {
  const server = await withServer();
  try {
    const response = await fetch(`http://127.0.0.1:${server.port}/api/v1/agent/run`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ input: 'crawl https://example.com' }),
    });
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.ok, true);
    assert.equal(payload.result.finalText, 'done');
  } finally {
    await server.close();
  }
});

test('GET /api/v1/agent/sessions/:sessionId returns messages', async () => {
  const server = await withServer();
  try {
    await fetch(`http://127.0.0.1:${server.port}/api/v1/agent/run`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        input: 'hello',
        sessionId: 'sess-20260516-000000-a1b2c3',
      }),
    });
    const response = await fetch(`http://127.0.0.1:${server.port}/api/v1/agent/sessions/sess-20260516-000000-a1b2c3`);
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.ok, true);
    assert.equal(payload.messages.length, 2);
  } finally {
    await server.close();
  }
});

test('invalid input rejected', async () => {
  const server = await withServer();
  try {
    const response = await fetch(`http://127.0.0.1:${server.port}/api/v1/agent/run`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ input: '' }),
    });
    assert.equal(response.status, 400);
    const payload = await response.json();
    assert.equal(payload.ok, false);
  } finally {
    await server.close();
  }
});
