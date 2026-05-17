import crypto from 'node:crypto';

function pad(value, length) {
  return String(value).padStart(length, '0');
}

function timestamp(date = new Date()) {
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1, 2)}${pad(date.getUTCDate(), 2)}-${pad(date.getUTCHours(), 2)}${pad(date.getUTCMinutes(), 2)}${pad(date.getUTCSeconds(), 2)}`;
}

export function createPlatformBatchId(date = new Date()) {
  return `batch-${timestamp(date)}-${crypto.randomBytes(3).toString('hex')}`;
}

export function isValidPlatformBatchId(batchId) {
  return /^batch-[0-9]{8}-[0-9]{6}-[a-f0-9]{6}$/.test(batchId || '');
}

export const create_platform_batch_id = createPlatformBatchId;
export const is_valid_platform_batch_id = isValidPlatformBatchId;

