import crypto from 'node:crypto';

function pad(number, length) {
  return String(number).padStart(length, '0');
}

function buildTimestamp(date = new Date()) {
  return `job-${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1, 2)}${pad(date.getUTCDate(), 2)}-${pad(
    date.getUTCHours(),
    2,
  )}${pad(date.getUTCMinutes(), 2)}${pad(date.getUTCSeconds(), 2)}`;
}

export function createJobId(date = new Date()) {
  return `${buildTimestamp(date)}-${crypto.randomBytes(3).toString('hex')}`;
}

export function isValidJobId(jobId) {
  return /^job-[0-9]{8}-[0-9]{6}-[a-f0-9]{6}$/.test(jobId || '');
}
