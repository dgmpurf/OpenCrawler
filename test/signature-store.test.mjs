import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  getSignature,
  loadSignatureStore,
  saveSignatureStore,
  updateSignature,
} from '../src/parser/signature-store.mjs';

test('load empty store when file missing', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'signature-store-'));
  const missing = path.join(root, 'no-store.json');
  const store = await loadSignatureStore(missing);

  assert.equal(store.version, 1);
  assert.deepEqual(store.signatures, {});
  await rm(root, { recursive: true, force: true });
});

test('update and retrieve signature', () => {
  const store = {
    version: 1,
    signatures: {},
  };

  const signature = {
    profileSite: 'generic',
    profileVersion: 1,
    titleLength: 10,
    contentLength: 120,
    paragraphCount: 4,
    matchedSelectors: { title: 'h1', content: 'article' },
    missingFields: [],
  };

  const result = updateSignature(store, 'https://example.com', signature);
  const loaded = getSignature(store, 'https://example.com');

  assert.equal(result.updated, true);
  assert.equal(loaded.profileSite, 'generic');
  assert.equal(loaded.contentLength, 120);
  assert.equal(Array.isArray(loaded.missingFields), true);
});

test('save and reload signature store using temp file', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'signature-store-'));
  const target = path.join(root, 'template-signatures.json');
  const source = {
    version: 1,
    signatures: {
      'https://example.com': {
        profileSite: 'generic',
        profileVersion: 1,
        titleLength: 12,
        contentLength: 250,
        paragraphCount: 5,
        matchedSelectors: {
          title: 'h1',
        },
        missingFields: [],
      },
    },
  };

  await saveSignatureStore(target, source);
  const loaded = await loadSignatureStore(target);

  assert.deepEqual(loaded.version, source.version);
  assert.deepEqual(loaded.signatures['https://example.com'], source.signatures['https://example.com']);
  await rm(root, { recursive: true, force: true });
});
