import { mkdtemp, readFile, rm } from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { after, before, test } from 'node:test';

import { createPlatformBatchStore } from '../src/platforms/batch-store.mjs';
import { createPlatformBatchId, isValidPlatformBatchId } from '../src/platforms/batch-id.mjs';

let tmpDir;

before(async () => {
  tmpDir = await mkdtemp(path.join(tmpdir(), 'opencrawler-platform-batches-'));
});

after(async () => {
  await rm(tmpDir, { recursive: true, force: true });
});

test('createPlatformBatchId returns valid safe id', () => {
  const batchId = createPlatformBatchId(new Date('2026-05-15T12:00:00.000Z'));
  assert.equal(isValidPlatformBatchId(batchId), true);
  assert.equal(isValidPlatformBatchId('../secret'), false);
  assert.equal(isValidPlatformBatchId('batch/20260515'), false);
});

test('saveBatchResult creates metadata/result/posts/details/comments/errors files', async () => {
  const store = createPlatformBatchStore({ dataDir: tmpDir });
  const batchId = 'batch-20260515-120000-a1b2c3';
  await store.saveBatchResult({
    batch_id: batchId,
    platform: 'bilibili',
    mode: 'mock',
    tasks: ['search', 'detail', 'comments'],
    keyword: 'AI',
    posts: [{ id: 'p1', title: 'Post' }],
    details: [{ id: 'p1', text: 'Detail' }],
    comments: [{ id: 'c1', post_id: 'p1', text: 'Comment' }],
    errors: [{ message: 'sample' }],
  });

  const baseDir = path.join(tmpDir, 'platform_batches', batchId);
  const metadata = JSON.parse(await readFile(path.join(baseDir, 'metadata.json'), 'utf8'));
  const result = JSON.parse(await readFile(path.join(baseDir, 'result.json'), 'utf8'));
  const posts = await readFile(path.join(baseDir, 'posts.jsonl'), 'utf8');
  const details = await readFile(path.join(baseDir, 'details.jsonl'), 'utf8');
  const comments = await readFile(path.join(baseDir, 'comments.jsonl'), 'utf8');
  const errors = await readFile(path.join(baseDir, 'errors.jsonl'), 'utf8');

  assert.equal(metadata.batch_id, batchId);
  assert.equal(metadata.counts.posts, 1);
  assert.equal(result.batch_id, batchId);
  assert.equal(posts.includes('Post'), true);
  assert.equal(details.includes('Detail'), true);
  assert.equal(comments.includes('Comment'), true);
  assert.equal(errors.includes('sample'), true);
});

test('get/list/delete/append batch result works', async () => {
  const store = createPlatformBatchStore({ dataDir: tmpDir });
  const saved = await store.saveBatchResult({
    platform: 'bilibili',
    mode: 'mock',
    tasks: ['search'],
    keyword: 'saved',
    posts: [{ id: 'p2' }],
  });

  const loaded = await store.getBatchResult(saved.batch_id);
  assert.equal(loaded.metadata.batch_id, saved.batch_id);
  assert.equal(loaded.posts.length, 1);

  await store.appendBatchEvent(saved.batch_id, { type: 'batch.saved' });
  const withEvent = await store.getBatchResult(saved.batch_id);
  assert.equal(withEvent.events.length >= 1, true);

  const listed = await store.listBatchResults();
  assert.equal(listed.some((entry) => entry.batch_id === saved.batch_id), true);

  assert.equal(await store.getBatchResult('../bad'), null);
  assert.equal(await store.deleteBatchResult(saved.batch_id), true);
  assert.equal(await store.getBatchResult(saved.batch_id), null);
});

