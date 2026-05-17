import { readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const roots = [
  'openclaw-crawler.mjs',
  'src/adapters',
  'src/cache',
  'src/cli',
  'src/core',
  'src/parser',
  'src/search',
  'src/utils',
];

async function collectMjsFiles(target) {
  const absolute = path.resolve(target);
  const name = path.basename(absolute);
  if (name.endsWith('.mjs')) {
    return [absolute];
  }

  const entries = await readdir(absolute, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const child = path.join(absolute, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectMjsFiles(child)));
    } else if (entry.isFile() && entry.name.endsWith('.mjs')) {
      files.push(child);
    }
  }
  return files;
}

const files = [];
for (const root of roots) {
  files.push(...(await collectMjsFiles(root)));
}

for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], {
    stdio: 'inherit',
  });
  if (result.status !== 0) {
    process.exit(result.status || 1);
  }
}

console.log(`Checked ${files.length} crawler files.`);
