import crypto from 'node:crypto';

function pad(value, length) {
  return String(value).padStart(length, '0');
}

function buildTimestamp(date = new Date()) {
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1, 2)}${pad(date.getUTCDate(), 2)}-${pad(date.getUTCHours(), 2)}${pad(date.getUTCMinutes(), 2)}${pad(date.getUTCSeconds(), 2)}`;
}

export function createSessionId(date = new Date()) {
  return `sess-${buildTimestamp(date)}-${crypto.randomBytes(3).toString('hex')}`;
}

export function isValidSessionId(sessionId) {
  return /^sess-[0-9]{8}-[0-9]{6}-[a-f0-9]{6}$/.test(String(sessionId || ''));
}

function assertValidSessionId(sessionId) {
  if (!isValidSessionId(sessionId)) {
    throw new Error('Invalid sessionId.');
  }
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function normalizeMessage(message = {}, now) {
  return {
    role: typeof message.role === 'string' ? message.role : 'assistant',
    content: typeof message.content === 'string' ? message.content : '',
    name: typeof message.name === 'string' ? message.name : '',
    toolCallId: typeof message.toolCallId === 'string' ? message.toolCallId : '',
    createdAt: typeof message.createdAt === 'string' ? message.createdAt : now(),
    metadata: isObject(message.metadata) ? { ...message.metadata } : {},
  };
}

export function createSessionStore(options = {}) {
  const sessions = new Map();
  const maxMessages = Math.max(1, Number.parseInt(String(options.maxMessages || 100), 10) || 100);
  const now = typeof options.now === 'function' ? options.now : () => new Date().toISOString();
  const createId = typeof options.createSessionId === 'function' ? options.createSessionId : () => createSessionId();

  function getSession(sessionId) {
    assertValidSessionId(sessionId);
    const session = sessions.get(sessionId);
    if (!session) {
      return null;
    }
    return {
      ...session,
      metadata: { ...session.metadata },
      messages: session.messages.map((message) => ({ ...message, metadata: { ...message.metadata } })),
    };
  }

  function createSession(metadata = {}) {
    const sessionId = typeof metadata.sessionId === 'string' ? metadata.sessionId : createId();
    assertValidSessionId(sessionId);
    const session = {
      sessionId,
      createdAt: now(),
      updatedAt: now(),
      metadata: isObject(metadata) ? { ...metadata, sessionId: undefined } : {},
      messages: [],
    };
    sessions.set(sessionId, session);
    return getSession(sessionId);
  }

  function appendMessage(sessionId, message) {
    assertValidSessionId(sessionId);
    const session = sessions.get(sessionId);
    if (!session) {
      throw new Error(`Session not found: ${sessionId}`);
    }
    const normalized = normalizeMessage(message, now);
    session.messages.push(normalized);
    if (session.messages.length > maxMessages) {
      session.messages.splice(0, session.messages.length - maxMessages);
    }
    session.updatedAt = now();
    return { ...normalized, metadata: { ...normalized.metadata } };
  }

  function listMessages(sessionId, options = {}) {
    assertValidSessionId(sessionId);
    const session = sessions.get(sessionId);
    if (!session) {
      return [];
    }
    const limit = Math.max(1, Number.parseInt(String(options.limit || maxMessages), 10) || maxMessages);
    return session.messages.slice(-limit).map((message) => ({ ...message, metadata: { ...message.metadata } }));
  }

  function clearSession(sessionId) {
    assertValidSessionId(sessionId);
    return sessions.delete(sessionId);
  }

  return {
    getSession,
    createSession,
    appendMessage,
    listMessages,
    clearSession,
  };
}
