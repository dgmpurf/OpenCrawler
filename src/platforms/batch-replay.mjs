import crypto from 'node:crypto';
import path from 'node:path';

import { readJsonl, safeReadJson } from '../storage/jsonl.mjs';

const DEFAULT_SNAPSHOT_DIR = path.resolve('tests', 'fixtures', 'platform_batches', 'snapshots');
const MOCK_REPLAY_PLATFORMS = new Set(['bilibili', 'reddit', 'weibo', 'zhihu', 'tieba']);
const DANGEROUS_METADATA_KEYS = new Set([
  'authorization',
  'cookie',
  'cookies',
  'credential',
  'credentials',
  'password',
  'api_key',
  'apiKey',
]);

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function normalizeSnapshotName(value) {
  return typeof value === 'string' && /^[a-z0-9_-]+$/i.test(value) ? value : '';
}

function compactHash(value) {
  return crypto.createHash('sha256').update(String(value || '').replace(/\s+/g, ' ').trim()).digest('hex').slice(0, 16);
}

function fingerprintRecord(record = {}) {
  return compactHash([
    record.id || '',
    record.platform || '',
    record.url || '',
    record.title || '',
    record.text || '',
    record.user || record.author || '',
  ].join('|'));
}

async function loadSnapshot(snapshotName, snapshotDir = DEFAULT_SNAPSHOT_DIR) {
  if (!snapshotName) {
    return null;
  }
  const safeName = normalizeSnapshotName(snapshotName);
  if (!safeName) {
    const error = new Error('SNAPSHOT_NOT_FOUND');
    error.code = 'SNAPSHOT_NOT_FOUND';
    throw error;
  }
  const snapshot = await safeReadJson(path.join(snapshotDir, `${safeName}.snapshot.json`), null);
  if (!snapshot) {
    const error = new Error(`Snapshot not found: ${safeName}`);
    error.code = 'SNAPSHOT_NOT_FOUND';
    throw error;
  }
  return snapshot;
}

export async function loadBatchForReplay(batchId, store) {
  if (!store || typeof store.getBatchResult !== 'function') {
    throw new Error('Platform batch store is required for replay.');
  }
  return store.getBatchResult(batchId);
}

export function validateReplayBatch(batch = {}) {
  const checks = [];
  checks.push(metadataSchemaCheck(batch));
  checks.push(postsSchemaCheck(batch));
  checks.push(detailsSchemaCheck(batch));
  checks.push(commentsSchemaCheck(batch));
  checks.push(mockSafetyCheck(batch));
  checks.push(noRealModeCheck(batch));
  checks.push(noCredentialsCheck(batch));
  checks.push(exportCompatibilityCheck(batch));
  checks.push(dedupeConsistencyCheck(batch));
  return checks;
}

function makeCheck(name, passed, errors = [], warnings = []) {
  return {
    name,
    passed: Boolean(passed),
    errors,
    warnings,
  };
}

function hasOwn(record, field) {
  return record && typeof record === 'object' && Object.prototype.hasOwnProperty.call(record, field);
}

function missingFields(records, requiredFields) {
  const errors = [];
  records.forEach((record, index) => {
    for (const field of requiredFields) {
      if (!hasOwn(record, field) || record[field] === '' || record[field] === null || record[field] === undefined) {
        errors.push(`record[${index}] missing required field "${field}"`);
      }
    }
  });
  return errors;
}

function metadataSchemaCheck(batch = {}) {
  const metadata = batch.metadata || {};
  const errors = [];
  for (const field of ['batch_id', 'platform', 'mode', 'counts']) {
    if (!hasOwn(metadata, field)) {
      errors.push(`metadata missing required field "${field}"`);
    }
  }
  return makeCheck('metadata_schema', errors.length === 0, errors);
}

function postsSchemaCheck(batch = {}) {
  const errors = missingFields(asArray(batch.posts), ['id', 'platform', 'url', 'title']);
  return makeCheck('posts_schema', errors.length === 0, errors);
}

function detailsSchemaCheck(batch = {}) {
  const errors = missingFields(asArray(batch.details), ['id', 'platform', 'url', 'title', 'text']);
  return makeCheck('details_schema', errors.length === 0, errors);
}

function commentsSchemaCheck(batch = {}) {
  const errors = missingFields(asArray(batch.comments), ['id', 'platform', 'post_id', 'text', 'user']);
  return makeCheck('comments_schema', errors.length === 0, errors);
}

function metadataValue(batch, key) {
  return batch.metadata?.[key] ?? batch.result?.metadata?.[key] ?? batch.result?.[key] ?? batch[key];
}

function mockSafetyCheck(batch = {}) {
  const errors = [];
  const platform = metadataValue(batch, 'platform');
  if (!MOCK_REPLAY_PLATFORMS.has(platform)) {
    errors.push(`platform must be one of: ${[...MOCK_REPLAY_PLATFORMS].join(', ')}.`);
  }
  if (metadataValue(batch, 'mode') !== 'mock') {
    errors.push('mode must be mock.');
  }
  if (metadataValue(batch, 'mock') !== true) {
    errors.push('mock must be true.');
  }
  if (metadataValue(batch, 'real_mode_available') !== false) {
    errors.push('real_mode_available must be false.');
  }
  if (metadataValue(batch, 'official_api_planned') !== true) {
    errors.push('official_api_planned must be true.');
  }
  return makeCheck('mock_safety', errors.length === 0, errors);
}

function noRealModeCheck(batch = {}) {
  const errors = [];
  if (metadataValue(batch, 'mode') === 'real') {
    errors.push('real mode metadata is not allowed.');
  }
  if (metadataValue(batch, 'real_mode_enabled') === true) {
    errors.push('real_mode_enabled must not be true.');
  }
  if (metadataValue(batch, 'real_mode_available') === true) {
    errors.push('real_mode_available must not be true.');
  }
  return makeCheck('no_real_mode', errors.length === 0, errors);
}

function scanDangerousKeys(value, pathParts = []) {
  const errors = [];
  if (!value || typeof value !== 'object') {
    return errors;
  }
  for (const [key, nested] of Object.entries(value)) {
    const currentPath = [...pathParts, key];
    if (DANGEROUS_METADATA_KEYS.has(key)) {
      errors.push(`dangerous metadata key present: ${currentPath.join('.')}`);
      continue;
    }
    if (nested && typeof nested === 'object') {
      errors.push(...scanDangerousKeys(nested, currentPath));
    }
  }
  return errors;
}

function noCredentialsCheck(batch = {}) {
  const errors = scanDangerousKeys({
    metadata: batch.metadata,
    result_metadata: batch.result?.metadata,
    posts: batch.posts,
    details: batch.details,
    comments: batch.comments,
  });
  return makeCheck('no_credentials', errors.length === 0, errors);
}

function exportCompatibilityCheck(batch = {}) {
  const errors = [];
  for (const [type, records] of Object.entries({
    posts: asArray(batch.posts),
    details: asArray(batch.details),
    comments: asArray(batch.comments),
  })) {
    records.forEach((record, index) => {
      if (!record || typeof record !== 'object') {
        errors.push(`${type}[${index}] is not an object`);
      } else if (!record.id || !record.platform) {
        errors.push(`${type}[${index}] cannot be exported without id/platform`);
      }
    });
  }
  return makeCheck('export_compatibility', errors.length === 0, errors);
}

function dedupeConsistencyCheck(batch = {}) {
  const warnings = [];
  for (const [type, records] of Object.entries({
    posts: asArray(batch.posts),
    details: asArray(batch.details),
    comments: asArray(batch.comments),
  })) {
    const seen = new Set();
    for (const record of records) {
      if (!record?.id) {
        continue;
      }
      if (seen.has(record.id)) {
        warnings.push(`${type} duplicate id: ${record.id}`);
      }
      seen.add(record.id);
    }
  }
  return makeCheck('dedupe_consistency', true, [], warnings);
}

export function compareBatchToSnapshot(batch = {}, snapshot = {}, options = {}) {
  const checks = [];
  const metadataErrors = [];
  if (snapshot.platform && metadataValue(batch, 'platform') !== snapshot.platform) {
    metadataErrors.push(`platform must match snapshot platform ${snapshot.platform}`);
  }
  if (snapshot.mode && metadataValue(batch, 'mode') !== snapshot.mode) {
    metadataErrors.push(`mode must match snapshot mode ${snapshot.mode}`);
  }
  checks.push(makeCheck('snapshot_metadata', metadataErrors.length === 0, metadataErrors));

  const counts = snapshot.expected_counts || {};
  const countErrors = [];
  if (asArray(batch.posts).length < Number(counts.posts_min || 0)) {
    countErrors.push(`posts count below minimum ${counts.posts_min}`);
  }
  if (asArray(batch.details).length < Number(counts.details_min || 0)) {
    countErrors.push(`details count below minimum ${counts.details_min}`);
  }
  if (asArray(batch.comments).length < Number(counts.comments_min || 0)) {
    countErrors.push(`comments count below minimum ${counts.comments_min}`);
  }
  checks.push(makeCheck('counts', countErrors.length === 0, countErrors));

  const required = snapshot.required_fields || {};
  checks.push(makeCheck('snapshot_posts_required_fields', missingFields(asArray(batch.posts), asArray(required.posts)).length === 0, missingFields(asArray(batch.posts), asArray(required.posts))));
  checks.push(makeCheck('snapshot_details_required_fields', missingFields(asArray(batch.details), asArray(required.details)).length === 0, missingFields(asArray(batch.details), asArray(required.details))));
  checks.push(makeCheck('snapshot_comments_required_fields', missingFields(asArray(batch.comments), asArray(required.comments)).length === 0, missingFields(asArray(batch.comments), asArray(required.comments))));

  const fingerprintWarnings = [];
  const expectedPostFingerprints = asArray(snapshot.fingerprints?.posts);
  const expectedCommentFingerprints = asArray(snapshot.fingerprints?.comments);
  if (expectedPostFingerprints.length > 0) {
    const actual = new Set(asArray(batch.posts).map(fingerprintRecord));
    for (const fingerprint of expectedPostFingerprints) {
      if (!actual.has(fingerprint)) {
        fingerprintWarnings.push(`missing post fingerprint ${fingerprint}`);
      }
    }
  }
  if (expectedCommentFingerprints.length > 0) {
    const actual = new Set(asArray(batch.comments).map(fingerprintRecord));
    for (const fingerprint of expectedCommentFingerprints) {
      if (!actual.has(fingerprint)) {
        fingerprintWarnings.push(`missing comment fingerprint ${fingerprint}`);
      }
    }
  }
  checks.push(makeCheck('snapshot_fingerprints', options.strict ? fingerprintWarnings.length === 0 : true, options.strict ? fingerprintWarnings : [], options.strict ? [] : fingerprintWarnings));

  return checks;
}

export function buildReplayReport(batch = {}, checks = [], metadata = {}) {
  const warnings = checks.reduce((total, check) => total + asArray(check.warnings).length, 0);
  const failed = checks.filter((check) => !check.passed).length;
  return {
    ok: failed === 0,
    batch_id: batch.batch_id || batch.metadata?.batch_id || '',
    platform: batch.metadata?.platform || batch.result?.platform || '',
    mode: batch.metadata?.mode || batch.result?.mode || '',
    checks,
    summary: {
      total_checks: checks.length,
      passed: checks.length - failed,
      failed,
      warnings,
    },
    metadata,
  };
}

export async function replayPlatformBatch(batchId, options = {}, context = {}) {
  const batch = await loadBatchForReplay(batchId, context.store);
  if (!batch) {
    const error = new Error(`Batch not found: ${batchId}`);
    error.code = 'BATCH_NOT_FOUND';
    throw error;
  }

  const checks = validateReplayBatch(batch);
  let snapshot = null;
  if (options.snapshot) {
    snapshot = await loadSnapshot(options.snapshot, context.snapshotDir);
    checks.push(...compareBatchToSnapshot(batch, snapshot, { strict: options.strict === true }));
  }

  return buildReplayReport(batch, checks, {
    snapshot: options.snapshot || '',
    strict: options.strict === true,
    snapshot_loaded: Boolean(snapshot),
  });
}

export async function loadFixtureBatch(fixtureDir) {
  return {
    batch_id: path.basename(fixtureDir),
    metadata: await safeReadJson(path.join(fixtureDir, 'metadata.json'), null),
    result: await safeReadJson(path.join(fixtureDir, 'result.json'), null),
    posts: await readJsonl(path.join(fixtureDir, 'posts.jsonl')),
    details: await readJsonl(path.join(fixtureDir, 'details.jsonl')),
    comments: await readJsonl(path.join(fixtureDir, 'comments.jsonl')),
    errors: await readJsonl(path.join(fixtureDir, 'errors.jsonl')),
    events: await readJsonl(path.join(fixtureDir, 'events.jsonl')),
  };
}

export const replay_platform_batch = replayPlatformBatch;
export const load_batch_for_replay = loadBatchForReplay;
export const validate_replay_batch = validateReplayBatch;
export const compare_batch_to_snapshot = compareBatchToSnapshot;
export const build_replay_report = buildReplayReport;
