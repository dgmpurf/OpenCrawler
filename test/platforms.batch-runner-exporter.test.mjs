import { mkdtemp, readFile, rm } from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { after, before, test } from 'node:test';

import { runPlatformBatch } from '../src/platforms/batch-runner.mjs';
import { createPlatformBatchStore } from '../src/platforms/batch-store.mjs';
import { exportBatchResult } from '../src/platforms/batch-exporter.mjs';

let tmpDir;
let exportDir;

before(async () => {
  tmpDir = await mkdtemp(path.join(tmpdir(), 'opencrawler-platform-batch-runner-'));
  exportDir = await mkdtemp(path.join(tmpdir(), 'opencrawler-platform-batch-export-'));
});

after(async () => {
  await rm(tmpDir, { recursive: true, force: true });
  await rm(exportDir, { recursive: true, force: true });
});

test('runPlatformBatch save=false does not store result', async () => {
  const store = createPlatformBatchStore({ dataDir: tmpDir });
  const result = await runPlatformBatch({
    platform: 'bilibili',
    mode: 'mock',
    keyword: 'AI',
    tasks: ['search', 'detail', 'comments'],
    limit: 2,
    save: false,
  }, { batchStore: store });

  assert.equal(result.ok, true);
  assert.equal(result.saved, false);
  assert.equal(result.batch_id, undefined);
  assert.equal(result.posts.length, 2);
  assert.equal(result.details.length, 2);
  assert.equal(result.comments.length > 0, true);
  assert.deepEqual(await store.listBatchResults(), []);
});

test('runPlatformBatch save=true stores batch result with batch_id', async () => {
  const store = createPlatformBatchStore({ dataDir: tmpDir });
  const result = await runPlatformBatch({
    platform: 'bilibili',
    mode: 'mock',
    keyword: 'AI',
    tasks: ['search', 'detail', 'comments'],
    limit: 2,
    save: true,
  }, { batchStore: store });

  assert.equal(result.ok, true);
  assert.equal(result.saved, true);
  assert.equal(typeof result.batch_id, 'string');
  const loaded = await store.getBatchResult(result.batch_id);
  assert.equal(loaded.metadata.platform, 'bilibili');
  assert.equal(loaded.metadata.mock, true);
  assert.equal(loaded.posts.length, 2);
});

test('exportBatchResult writes JSONL files and summary', async () => {
  const store = createPlatformBatchStore({ dataDir: tmpDir });
  const saved = await store.saveBatchResult({
    batch_id: 'batch-20260515-130000-bb1122',
    platform: 'bilibili',
    mode: 'mock',
    tasks: ['search', 'detail', 'comments'],
    posts: [{ id: 'p1', platform: 'bilibili', title: 'Post' }],
    details: [{ id: 'p1', platform: 'bilibili', text: 'Detail' }],
    comments: [{ id: 'c1', platform: 'bilibili', post_id: 'p1', text: 'Comment' }],
  });
  const batch = await store.getBatchResult(saved.batch_id);
  const exported = await exportBatchResult(batch, {
    outputDir: exportDir,
    overwrite: true,
  });

  assert.equal(exported.ok, true);
  assert.equal(exported.counts.posts, 1);
  assert.equal(exported.counts.details, 1);
  assert.equal(exported.counts.comments, 1);
  assert.equal(exported.counts.combined, 3);

  const combined = await readFile(exported.files.combined, 'utf8');
  const summary = JSON.parse(await readFile(exported.files.summary, 'utf8'));
  assert.equal(combined.includes('"record_type":"post"'), true);
  assert.equal(combined.includes('"record_type":"comment"'), true);
  assert.equal(summary.batch_id, saved.batch_id);

  await assert.rejects(
    () => exportBatchResult(batch, { outputDir: exportDir, overwrite: false }),
    /Export already exists/,
  );
  await assert.rejects(
    () => exportBatchResult({ batch_id: '../bad' }, { outputDir: exportDir }),
    /INVALID_BATCH_ID/,
  );
});

test('runPlatformBatch keeps real Bilibili mode disabled', async () => {
  const result = await runPlatformBatch({
    platform: 'bilibili',
    mode: 'real',
    keyword: 'AI',
  });

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'REAL_MODE_DISABLED');
});

