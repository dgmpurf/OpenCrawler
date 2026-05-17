import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';

import {
  compareBatchToSnapshot,
  loadFixtureBatch,
  replayPlatformBatch,
  validateReplayBatch,
} from '../src/platforms/batch-replay.mjs';

const fixtureDir = path.resolve('tests', 'fixtures', 'platform_batches', 'bilibili_mock_basic');
const snapshotDir = path.resolve('tests', 'fixtures', 'platform_batches', 'snapshots');

function fixtureStore() {
  return {
    async getBatchResult(batchId) {
      if (batchId !== 'bilibili_mock_basic') {
        return null;
      }
      return loadFixtureBatch(fixtureDir);
    },
  };
}

test('replay loads saved batch fixture and validates schema', async () => {
  const replay = await replayPlatformBatch(
    'bilibili_mock_basic',
    { snapshot: 'bilibili_mock_basic' },
    { store: fixtureStore(), snapshotDir },
  );

  assert.equal(replay.ok, true);
  assert.equal(replay.platform, 'bilibili');
  assert.equal(replay.mode, 'mock');
  assert.equal(replay.summary.failed, 0);
  assert.equal(replay.checks.some((check) => check.name === 'metadata_schema' && check.passed), true);
  assert.equal(replay.checks.some((check) => check.name === 'posts_schema' && check.passed), true);
  assert.equal(replay.checks.some((check) => check.name === 'details_schema' && check.passed), true);
  assert.equal(replay.checks.some((check) => check.name === 'comments_schema' && check.passed), true);
});

test('validateReplayBatch detects missing required field', async () => {
  const batch = await loadFixtureBatch(fixtureDir);
  const checks = validateReplayBatch({
    ...batch,
    posts: [{ ...batch.posts[0], title: '' }],
  });
  const posts = checks.find((check) => check.name === 'posts_schema');
  assert.equal(posts.passed, false);
  assert.equal(posts.errors.some((error) => error.includes('title')), true);
});

test('replay verifies Bilibili mock safety metadata', async () => {
  const batch = await loadFixtureBatch(fixtureDir);
  const checks = validateReplayBatch(batch);
  assert.equal(checks.find((check) => check.name === 'mock_safety').passed, true);
  assert.equal(checks.find((check) => check.name === 'no_real_mode').passed, true);
  assert.equal(checks.find((check) => check.name === 'no_credentials').passed, true);
});

test('replay flags real mode metadata', async () => {
  const batch = await loadFixtureBatch(fixtureDir);
  const checks = validateReplayBatch({
    ...batch,
    metadata: {
      ...batch.metadata,
      mode: 'real',
      real_mode_available: true,
      real_mode_enabled: true,
    },
  });
  assert.equal(checks.find((check) => check.name === 'mock_safety').passed, false);
  assert.equal(checks.find((check) => check.name === 'no_real_mode').passed, false);
});

test('snapshot comparison works with fixture snapshot', async () => {
  const batch = await loadFixtureBatch(fixtureDir);
  const snapshot = {
    expected_counts: {
      posts_min: 1,
      details_min: 1,
      comments_min: 1,
    },
    required_fields: {
      posts: ['id', 'platform', 'url', 'title'],
      details: ['id', 'platform', 'url', 'title', 'text'],
      comments: ['id', 'platform', 'post_id', 'text', 'user'],
    },
    fingerprints: {
      posts: [],
      comments: [],
    },
  };
  const checks = compareBatchToSnapshot(batch, snapshot);
  assert.equal(checks.every((check) => check.passed), true);
});

test('missing snapshot and missing batch return normalized errors', async () => {
  await assert.rejects(
    () => replayPlatformBatch('bilibili_mock_basic', { snapshot: 'missing_snapshot' }, { store: fixtureStore(), snapshotDir }),
    (error) => error.code === 'SNAPSHOT_NOT_FOUND',
  );

  await assert.rejects(
    () => replayPlatformBatch('missing_batch', {}, { store: fixtureStore(), snapshotDir }),
    (error) => error.code === 'BATCH_NOT_FOUND',
  );
});

test('replay does not perform live network calls', async () => {
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = async () => {
    fetchCalls += 1;
    throw new Error('network calls are not allowed in replay tests');
  };

  try {
    const replay = await replayPlatformBatch('bilibili_mock_basic', {}, { store: fixtureStore(), snapshotDir });
    assert.equal(replay.ok, true);
    assert.equal(fetchCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

