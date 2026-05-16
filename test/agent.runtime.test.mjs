import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createAgentRuntime } from '../src/agent/agent-runtime.mjs';
import { createSessionStore } from '../src/agent/session-store.mjs';

function makeSessionStore() {
  let counter = 0;
  return createSessionStore({
    now: () => '2026-05-16T00:00:00.000Z',
    createSessionId: () => {
      counter += 1;
      return `sess-20260516-000000-a1b2c${counter}`;
    },
  });
}

function makeToolRegistry(result = { ok: true, tool: 'opencrawler.run', output: { summary: { total: 1, succeeded: 1, failed: 0, items: [] } } }) {
  return {
    getTools() {
      return [{ manifest: { name: 'opencrawler.run' } }];
    },
    getTool(name) {
      return name === 'opencrawler.run' ? { manifest: { name } } : null;
    },
    async invokeTool(name, input) {
      return {
        ...result,
        tool: name,
        output: {
          ...(result.output || {}),
          input,
        },
      };
    },
  };
}

test('runs one tool call with fake tool registry', async () => {
  const runtime = createAgentRuntime({
    sessionStore: makeSessionStore(),
    toolRegistry: makeToolRegistry(),
    planner: {
      calls: 0,
      async plan(context) {
        this.calls += 1;
        if (context.toolResults.length > 0) {
          return { type: 'final', finalText: 'done' };
        }
        return { type: 'tool_call', toolCall: { id: 'call-1', tool: 'opencrawler.run', input: { urls: ['https://example.com'] }, reason: 'test' } };
      },
    },
    now: () => '2026-05-16T00:00:00.000Z',
  });
  const result = await runtime.runAgent({ input: 'crawl https://example.com' });
  assert.equal(result.ok, true);
  assert.equal(result.toolCalls.length, 1);
  assert.equal(result.finalText, 'done');
});

test('stops at maxToolCalls', async () => {
  const runtime = createAgentRuntime({
    sessionStore: makeSessionStore(),
    toolRegistry: makeToolRegistry(),
    planner: {
      async plan() {
        return { type: 'tool_call', toolCall: { id: 'call-x', tool: 'opencrawler.run', input: {}, reason: 'loop' } };
      },
    },
    maxToolCalls: 1,
  });
  const result = await runtime.runAgent({ input: 'crawl https://example.com', maxToolCalls: 1 });
  assert.equal(result.ok, true);
  assert.equal(result.toolCalls.length, 1);
  assert.equal(result.metadata.stoppedByMaxToolCalls, true);
});

test('records toolCalls and toolResults', async () => {
  const runtime = createAgentRuntime({
    sessionStore: makeSessionStore(),
    toolRegistry: makeToolRegistry(),
    planner: {
      async plan(context) {
        if (context.toolResults.length) {
          return { type: 'final', finalText: 'recorded' };
        }
        return { type: 'tool_call', toolCall: { id: 'call-1', tool: 'opencrawler.run', input: {}, reason: 'test' } };
      },
    },
  });
  const result = await runtime.runAgent({ input: 'crawl https://example.com' });
  assert.equal(result.toolCalls.length, 1);
  assert.equal(result.toolResults.length, 1);
});

test('handles tool error', async () => {
  const runtime = createAgentRuntime({
    sessionStore: makeSessionStore(),
    toolRegistry: makeToolRegistry({ ok: false, error: { code: 'BAD', message: 'bad tool' }, output: null }),
    planner: {
      async plan(context) {
        if (context.toolResults.length) {
          return { type: 'final', finalText: 'tool failed' };
        }
        return { type: 'tool_call', toolCall: { id: 'call-1', tool: 'opencrawler.run', input: {}, reason: 'test' } };
      },
    },
  });
  const result = await runtime.runAgent({ input: 'crawl https://example.com' });
  assert.equal(result.ok, true);
  assert.equal(result.toolResults[0].ok, false);
  assert.equal(result.finalText, 'tool failed');
});

test('appends session messages', async () => {
  const store = makeSessionStore();
  const runtime = createAgentRuntime({
    sessionStore: store,
    toolRegistry: makeToolRegistry(),
    planner: {
      async plan() {
        return { type: 'final', finalText: 'fallback' };
      },
    },
  });
  const result = await runtime.runAgent({ input: 'hello' });
  const messages = runtime.listMessages(result.sessionId);
  assert.equal(messages.length, 2);
  assert.equal(messages[0].role, 'user');
  assert.equal(messages[1].role, 'assistant');
});
