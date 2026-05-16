export const JOB_STATUSES = ['queued', 'running', 'succeeded', 'failed', 'cancelled'];

const TERMINAL_STATUSES = new Set(['succeeded', 'failed', 'cancelled']);

export function isTerminalJobStatus(status) {
  return TERMINAL_STATUSES.has(String(status || '').toLowerCase());
}

export function normalizeJobStatus(status) {
  const value = String(status || '').toLowerCase();
  return JOB_STATUSES.includes(value) ? value : 'queued';
}
