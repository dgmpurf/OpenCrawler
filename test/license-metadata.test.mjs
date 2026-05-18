import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';

import { auditLicenseMetadata } from '../scripts/audit-license-metadata.mjs';

const ROOT = process.cwd();

async function read(relativePath) {
  return readFile(path.join(ROOT, relativePath), 'utf8');
}

test('license files exist and describe the dual-license model', async () => {
  const license = await read('LICENSE');
  const agpl = await read('COPYING.AGPL');
  const commercial = await read('COMMERCIAL-LICENSE.md');

  assert.match(license, /AGPL-3\.0-or-later/);
  assert.match(license, /Commercial License/);
  assert.match(license, /Copyright \(c\) 2026 Ke Ma \/ OpenCrawler contributors/);
  assert.match(agpl, /GNU AFFERO GENERAL PUBLIC LICENSE/);
  assert.match(commercial, /separate signed agreement/);
  assert.match(commercial, /not itself a commercial license grant/);
});

test('package metadata identifies OpenCrawler instead of OpenClaw', async () => {
  const pkg = JSON.parse(await read('package.json'));

  assert.equal(pkg.name, 'opencrawler');
  assert.equal(pkg.description, 'Public web and platform crawler framework with safe public crawling, adapter metadata, mock platform workflows, and local QA tooling');
  assert.equal(pkg.homepage, 'https://github.com/dgmpurf/OpenCrawler#readme');
  assert.equal(pkg.repository.url, 'git+https://github.com/dgmpurf/OpenCrawler.git');
  assert.equal(pkg.bugs.url, 'https://github.com/dgmpurf/OpenCrawler/issues');
  assert.equal(pkg.license, 'SEE LICENSE IN LICENSE');
  assert.deepEqual(pkg.bin, { opencrawler: 'src/cli/main.mjs' });
});

test('upstream OpenClaw MIT attribution is preserved', async () => {
  const notice = await read('NOTICE.md');
  const thirdParty = await read('THIRD_PARTY_LICENSES.md');
  const upstreamMit = await read('third_party_licenses/OpenClaw-MIT-LICENSE.txt');

  assert.match(notice, /OpenClaw/);
  assert.match(notice, /MIT-licensed/);
  assert.match(thirdParty, /OpenClaw/);
  assert.match(thirdParty, /License: MIT/);
  assert.match(thirdParty, /TODO: verify the exact upstream OpenClaw copyright notice/);
  assert.match(upstreamMit, /MIT License/);
  assert.match(upstreamMit, /Copyright \(c\) 2025 Peter Steinberger/);
});

test('license audit passes and GitHub Actions CI remains absent', async () => {
  const result = await auditLicenseMetadata({ root: ROOT });

  assert.equal(result.ok, true, JSON.stringify(result.issues, null, 2));
  await assert.rejects(read(' .github/workflows/ci.yml'.trim()), /ENOENT/);
});

test('license docs do not contain obvious committed credentials', async () => {
  const files = [
    'LICENSE',
    'COMMERCIAL-LICENSE.md',
    'NOTICE.md',
    'THIRD_PARTY_LICENSES.md',
    'docs/license_strategy.md',
  ];
  const secretPatterns = [
    /\bsk-[A-Za-z0-9_-]{20,}\b/,
    /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/,
    /\bAKIA[0-9A-Z]{16}\b/,
    /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/,
    /\bSESSDATA=[^;\s]+/i,
  ];

  for (const file of files) {
    const content = await read(file);
    for (const pattern of secretPatterns) {
      assert.equal(pattern.test(content), false, `${file} matched ${pattern}`);
    }
  }
});
