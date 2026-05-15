import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export async function loadUniversalSkeletonCatalog(skeletonFile) {
  const filePath = skeletonFile || path.resolve('universal-skeletons.json');
  try {
    const raw = await readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    const entries = parsed?.entries && typeof parsed.entries === 'object' ? parsed.entries : {};
    if (!entries || typeof entries !== 'object') {
      return { version: 1, entries: {} };
    }
    return {
      version: Number(parsed.version) || 1,
      entries,
    };
  } catch (error) {
    if (error?.code === 'ENOENT') {
      return { version: 1, entries: {} };
    }
    return { version: 1, entries: {} };
  }
}

export async function saveUniversalSkeletonCatalog(catalog, skeletonFile) {
  const filePath = skeletonFile || path.resolve('universal-skeletons.json');
  const payload = {
    version: catalog?.version || 1,
    updatedAt: new Date().toISOString(),
    entries: catalog?.entries || {},
  };
  await writeFile(filePath, JSON.stringify(payload, null, 2), 'utf8');
}

