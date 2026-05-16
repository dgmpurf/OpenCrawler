import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { after, before, test } from 'node:test';

import { appendJsonl, readJsonl, safeReadJson, writeJsonl } from '../src/storage/jsonl.mjs';

let tmpDir;

before(async () => {
  tmpDir = await mkdtemp(path.join(tmpdir(), 'opencrawler-storage-jsonl-'));
});

after(async () => {
  await rm(tmpDir, { recursive: true, force: true });
});

test('write/read JSONL', async () => {
  const filePath = path.join(tmpDir, 'items.jsonl');
  await writeJsonl(filePath, [{ name: 'a' }, { name: 'b' }]);
  const rows = await readJsonl(filePath);
  assert.equal(Array.isArray(rows), true);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].name, 'a');
  assert.equal(rows[1].name, 'b');
});

test('append JSONL', async () => {
  const filePath = path.join(tmpDir, 'append.jsonl');
  await writeJsonl(filePath, [{ name: 'first' }]);
  await appendJsonl(filePath, { name: 'second' });
  const rows = await readJsonl(filePath);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].name, 'first');
  assert.equal(rows[1].name, 'second');
});

test('missing file returns empty array', async () => {
  const filePath = path.join(tmpDir, 'missing.jsonl');
  const rows = await readJsonl(filePath);
  assert.equal(Array.isArray(rows), true);
  assert.equal(rows.length, 0);
});

test('safe JSON read fallback works', async () => {
  const jsonPath = path.join(tmpDir, 'missing.json');
  const missingFallback = { ok: false };
  const fallback = await safeReadJson(jsonPath, missingFallback);
  assert.deepEqual(fallback, missingFallback);

  const badJson = path.join(tmpDir, 'bad.json');
  await writeFile(badJson, '{', 'utf8');
  const fallbackForBad = await safeReadJson(badJson, { ok: true });
  assert.deepEqual(fallbackForBad, { ok: true });
});
