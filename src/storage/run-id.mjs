import crypto from 'node:crypto';

function pad(number, length) {
  return String(number).padStart(length, '0');
}

function buildTimestamp(date = new Date()) {
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1, 2)}${pad(date.getUTCDate(), 2)}-${pad(date.getUTCHours(), 2)}${pad(date.getUTCMinutes(), 2)}${pad(date.getUTCSeconds(), 2)}`;
}

export function createRunId(date = new Date()) {
  const safeDate = buildTimestamp(date);
  const random = crypto.randomBytes(3).toString('hex');
  return `${safeDate}-${random}`;
}

export function isValidRunId(runId) {
  return /^[0-9]{8}-[0-9]{6}-[a-f0-9]{6}$/.test(runId || '');
}

