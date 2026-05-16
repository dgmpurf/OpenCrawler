import { mkdtemp, rm, readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { after, before, test } from 'node:test';

import { createLocalStore } from '../src/storage/local-store.mjs';

let tmpDir;

before(async () => {
  tmpDir = await mkdtemp(path.join(tmpdir(), 'opencrawler-local-store-'));
});

after(async () => {
  await rm(tmpDir, { recursive: true, force: true });
});

test('saveRun creates metadata/result/items/errors files', async () => {
  const store = createLocalStore({ dataDir: tmpDir });
  const fixedRunId = '20260515-120000-a1b2c3';
  await store.saveRun({
    runId: fixedRunId,
    query: 'example',
    startedAt: '2026-05-15T12:00:00.000Z',
    finishedAt: '2026-05-15T12:00:01.000Z',
    durationMs: 1000,
    total: 2,
    succeeded: 1,
    failed: 1,
    skipped: 0,
    adapters: ['generic_web', 'bilibili'],
    items: [{ url: 'https://example.com/a' }, { url: 'https://example.com/b', error: 'bad' }],
  });
  const baseDir = path.join(tmpDir, 'runs', fixedRunId);
  const resultRaw = await readFile(path.join(baseDir, 'result.json'), 'utf8');
  const metadataRaw = await readFile(path.join(baseDir, 'metadata.json'), 'utf8');
  const itemsRaw = await readFile(path.join(baseDir, 'items.jsonl'), 'utf8');
  const errorsRaw = await readFile(path.join(baseDir, 'errors.jsonl'), 'utf8');

  const metadata = JSON.parse(metadataRaw);
  const result = JSON.parse(resultRaw);
  assert.equal(metadata.runId, fixedRunId);
  assert.equal(result.runId, fixedRunId);
  assert.equal(metadata.total, 2);
  assert.equal(metadata.failed, 1);
  assert.equal(result.items.length, 2);
  assert.equal(itemsRaw.includes('example.com/a'), true);
  assert.equal(errorsRaw.includes('bad'), true);
});

test('getRun reads saved run', async () => {
  const store = createLocalStore({ dataDir: tmpDir });
  const run = await store.saveRun({
    query: 'saved',
    startedAt: '2026-05-15T12:00:00.000Z',
    finishedAt: '2026-05-15T12:00:00.500Z',
    durationMs: 500,
    total: 1,
    succeeded: 1,
    failed: 0,
    skipped: 0,
    items: [{ url: 'https://example.com' }],
  });
  const loaded = await store.getRun(run.runId);
  assert.equal(loaded.metadata.runId, run.runId);
  assert.equal(loaded.result.runId, run.runId);
  assert.equal(Array.isArray(loaded.items), true);
  assert.equal(loaded.items.length, 1);
});

test('listRuns returns metadata', async () => {
  const store = createLocalStore({ dataDir: tmpDir });
  const oldRun = await store.saveRun({
    runId: '20260515-100000-aaa111',
    createdAt: '2026-05-15T10:00:00.000Z',
    startedAt: '2026-05-15T10:00:00.000Z',
    finishedAt: '2026-05-15T10:00:00.500Z',
    durationMs: 500,
    total: 1,
    succeeded: 1,
    failed: 0,
    skipped: 0,
    items: [],
  });
  const newRun = await store.saveRun({
    runId: '20260515-120000-bbb222',
    createdAt: '2026-05-15T12:00:00.000Z',
    startedAt: '2026-05-15T12:00:00.000Z',
    finishedAt: '2026-05-15T12:00:00.500Z',
    durationMs: 500,
    total: 1,
    succeeded: 1,
    failed: 0,
    skipped: 0,
    items: [],
  });
  const runs = await store.listRuns();
  assert.equal(Array.isArray(runs), true);
  const tracked = runs.filter((entry) => entry?.runId === oldRun.runId || entry?.runId === newRun.runId);
  assert.equal(tracked.length, 2);
  const ordered = [...tracked].sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime());
  assert.equal(ordered[0].runId, newRun.runId);
  assert.equal(ordered[1].runId, oldRun.runId);
});

test('deleteRun removes run directory', async () => {
  const store = createLocalStore({ dataDir: tmpDir });
  const { runId } = await store.saveRun({
    query: 'delete',
    startedAt: '2026-05-15T12:00:00.000Z',
    finishedAt: '2026-05-15T12:00:00.500Z',
    durationMs: 500,
    total: 1,
    succeeded: 1,
    failed: 0,
    skipped: 0,
    items: [],
  });
  const before = await store.getRun(runId);
  assert.equal(before?.runId, runId);
  const deleted = await store.deleteRun(runId);
  assert.equal(deleted, true);
  const after = await store.getRun(runId);
  assert.equal(after, null);
});

test('appendRunEvent writes event', async () => {
  const store = createLocalStore({ dataDir: tmpDir });
  const { runId } = await store.saveRun({
    query: 'event',
    startedAt: '2026-05-15T12:00:00.000Z',
    finishedAt: '2026-05-15T12:00:00.500Z',
    durationMs: 500,
    total: 1,
    succeeded: 1,
    failed: 0,
    skipped: 0,
    items: [],
  });
  await store.appendRunEvent(runId, {
    type: 'crawl.finished',
    extra: 'ok',
  });
  const loaded = await store.getRun(runId);
  assert.equal(Array.isArray(loaded.events), true);
  assert.equal(loaded.events.length >= 1, true);
  assert.equal(typeof loaded.events[0].type, 'string');
});
