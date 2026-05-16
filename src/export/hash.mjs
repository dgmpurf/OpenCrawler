import crypto from 'node:crypto';

function stableStringify(value) {
  if (value === null || value === undefined) {
    return String(value);
  }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((entry) => stableStringify(entry)).join(',')}]`;
  }
  if (typeof value === 'object') {
    const keys = Object.keys(value).sort();
    return `{${keys
      .map((key) => {
        return `${JSON.stringify(key)}:${stableStringify(value[key])}`;
      })
      .join(',')}}`;
  }

  return JSON.stringify(String(value));
}

export function stableHash(value) {
  const normalized = typeof value === 'string' ? value : stableStringify(value);
  return crypto.createHash('sha256').update(normalized, 'utf8').digest('hex');
}

export function createRecordId(prefix, value) {
  const safePrefix = String(prefix || 'item').trim() || 'item';
  const digest = stableHash(value);
  return `${safePrefix}-${digest.slice(0, 16)}`;
}