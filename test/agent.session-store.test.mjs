import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createSessionStore } from '../src/agent/session-store.mjs';

function makeStore(maxMessages = 100) {
  return createSessionStore({
    maxMessages,
    now: () => '2026-05-16T00:00:00.000Z',
    createSessionId: () => 'sess-20260516-000000-a1b2c3',
  });
}

test('creates session', () => {
  const store = makeStore();
  const session = store.createSession({ userId: 'u1' });
  assert.equal(session.sessionId, 'sess-20260516-000000-a1b2c3');
});

test('appends messages', () => {
  const store = makeStore();
  const session = store.createSession();
  store.appendMessage(session.sessionId, { role: 'user', content: 'hello' });
  const messages = store.listMessages(session.sessionId);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].content, 'hello');
});

test('limits max messages', () => {
  const store = makeStore(2);
  const session = store.createSession();
  store.appendMessage(session.sessionId, { role: 'user', content: 'one' });
  store.appendMessage(session.sessionId, { role: 'assistant', content: 'two' });
  store.appendMessage(session.sessionId, { role: 'user', content: 'three' });
  const messages = store.listMessages(session.sessionId);
  assert.equal(messages.length, 2);
  assert.equal(messages[0].content, 'two');
});

test('clears session', () => {
  const store = makeStore();
  const session = store.createSession();
  assert.equal(store.clearSession(session.sessionId), true);
  assert.equal(store.getSession(session.sessionId), null);
});

test('rejects invalid sessionId', () => {
  const store = makeStore();
  assert.throws(() => store.getSession('../../bad'));
});
