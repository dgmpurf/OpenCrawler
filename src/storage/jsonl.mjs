import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

function normalizeRows(items) {
  if (!Array.isArray(items)) {
    return [];
  }
  return items.map((entry) => (typeof entry === 'undefined' ? null : entry));
}

export async function writeJsonl(filePath, items) {
  await mkdir(path.dirname(filePath), { recursive: true });

  const rows = normalizeRows(items)
    .map((entry) => JSON.stringify(entry))
    .join('\n');
  await writeFile(filePath, rows ? `${rows}\n` : '', 'utf8');
}

export async function appendJsonl(filePath, item) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(item)}\n`, { flag: 'a', encoding: 'utf8' });
}

export async function readJsonl(filePath) {
  try {
    const raw = await readFile(filePath, 'utf8');
    if (!raw.trim()) {
      return [];
    }
    return raw
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        try {
          return JSON.parse(line);
        } catch {
          return null;
        }
      })
      .filter((entry) => entry !== null);
  } catch (error) {
    if (error?.code === 'ENOENT') {
      return [];
    }
    throw error;
  }
}

export async function safeReadJson(filePath, fallback = null) {
  try {
    const raw = await readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch (error) {
    if (error?.code === 'ENOENT') {
      return fallback;
    }
    return fallback;
  }
}

export async function safeWriteJson(filePath, data) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(data, null, 2), 'utf8');
}

