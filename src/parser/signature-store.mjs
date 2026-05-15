import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export const DEFAULT_SIGNATURE_STORE = {
  version: 1,
  signatures: {},
};

export async function loadSignatureStore(storePath) {
  if (!storePath) {
    return structuredClone(DEFAULT_SIGNATURE_STORE);
  }

  try {
    const raw = await readFile(storePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return structuredClone(DEFAULT_SIGNATURE_STORE);
    }
    return {
      version: Number(parsed.version) || 1,
      signatures: parsed.signatures && typeof parsed.signatures === 'object' ? parsed.signatures : {},
    };
  } catch (error) {
    if (error?.code === 'ENOENT') {
      return structuredClone(DEFAULT_SIGNATURE_STORE);
    }
    throw new Error(`Failed to load signature store: ${error?.message || String(error)}`);
  }
}

export async function saveSignatureStore(storePath, store) {
  if (!storePath) {
    return;
  }

  const dir = dirname(storePath);
  await mkdir(dir, { recursive: true });
  const serializable = {
    version: Number(store?.version) || 1,
    signatures: store?.signatures && typeof store.signatures === 'object' ? store.signatures : {},
  };
  await writeFile(storePath, `${JSON.stringify(serializable, null, 2)}\n`, 'utf8');
}

export function getSignature(store, key) {
  if (!store || !key) {
    return null;
  }
  const signatures = store.signatures;
  if (!signatures || typeof signatures !== 'object') {
    return null;
  }
  return signatures[key] || null;
}

export function updateSignature(store, key, signature) {
  if (!store || !key) {
    return {
      updated: false,
      signature: null,
    };
  }
  if (!store.signatures || typeof store.signatures !== 'object') {
    store.signatures = {};
  }
  const next = { ...(signature || {}), updatedAt: new Date().toISOString() };
  store.signatures[key] = next;
  return {
    updated: true,
    signature: next,
  };
}
