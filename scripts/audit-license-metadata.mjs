#!/usr/bin/env node
import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REQUIRED_FILES = Object.freeze([
  'LICENSE',
  'COPYING.AGPL',
  'COMMERCIAL-LICENSE.md',
  'NOTICE.md',
  'THIRD_PARTY_LICENSES.md',
  'docs/license_strategy.md',
  'third_party_licenses/OpenClaw-MIT-LICENSE.txt',
]);

const SCANNED_TEXT_FILES = Object.freeze([
  'LICENSE',
  'COMMERCIAL-LICENSE.md',
  'NOTICE.md',
  'THIRD_PARTY_LICENSES.md',
  'docs/license_strategy.md',
]);

const SECRET_PATTERNS = Object.freeze([
  { code: 'OPENAI_KEY', pattern: /\bsk-[A-Za-z0-9_-]{20,}\b/ },
  { code: 'GITHUB_TOKEN', pattern: /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/ },
  { code: 'AWS_ACCESS_KEY', pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  { code: 'PRIVATE_KEY', pattern: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/ },
  { code: 'BILIBILI_COOKIE', pattern: /\bSESSDATA=[^;\s]+/i },
]);

async function exists(root, relativePath) {
  try {
    await access(path.join(root, relativePath));
    return true;
  } catch {
    return false;
  }
}

function addIssue(issues, code, message, metadata = {}) {
  issues.push({ code, message, metadata });
}

async function readJson(root, relativePath) {
  const text = await readFile(path.join(root, relativePath), 'utf8');
  return JSON.parse(text);
}

async function checkRequiredFiles(root, issues) {
  for (const file of REQUIRED_FILES) {
    if (!await exists(root, file)) {
      addIssue(issues, 'LICENSE_FILE_MISSING', `${file} is required for OpenCrawler license metadata.`);
    }
  }
}

async function checkPackageMetadata(root, issues) {
  const pkg = await readJson(root, 'package.json');
  if (pkg.name !== 'opencrawler') {
    addIssue(issues, 'PACKAGE_NAME_NOT_OPENCrawLER', 'package.json name must be opencrawler.', { actual: pkg.name });
  }
  if (pkg.license !== 'SEE LICENSE IN LICENSE') {
    addIssue(issues, 'PACKAGE_LICENSE_MISMATCH', 'package.json license must point to LICENSE for dual licensing.', {
      actual: pkg.license,
    });
  }
  if (pkg.homepage !== 'https://github.com/dgmpurf/OpenCrawler#readme') {
    addIssue(issues, 'PACKAGE_HOMEPAGE_MISMATCH', 'package.json homepage must point to dgmpurf/OpenCrawler.', {
      actual: pkg.homepage,
    });
  }
  if (pkg.repository?.url !== 'git+https://github.com/dgmpurf/OpenCrawler.git') {
    addIssue(issues, 'PACKAGE_REPOSITORY_MISMATCH', 'package.json repository must point to dgmpurf/OpenCrawler.', {
      actual: pkg.repository?.url,
    });
  }
  if (pkg.bugs?.url !== 'https://github.com/dgmpurf/OpenCrawler/issues') {
    addIssue(issues, 'PACKAGE_BUGS_MISMATCH', 'package.json bugs URL must point to dgmpurf/OpenCrawler issues.', {
      actual: pkg.bugs?.url,
    });
  }
  if (pkg.bin?.opencrawler !== 'src/cli/main.mjs') {
    addIssue(issues, 'PACKAGE_BIN_MISMATCH', 'package.json bin must expose opencrawler.', { actual: pkg.bin });
  }
  for (const [field, value] of Object.entries({
    homepage: pkg.homepage,
    repository: pkg.repository?.url,
    bugs: pkg.bugs?.url,
  })) {
    if (String(value || '').includes('openclaw/openclaw')) {
      addIssue(issues, 'OLD_OPENCLAW_METADATA', `${field} still points to openclaw/openclaw.`, { actual: value });
    }
  }
  if (pkg.scripts?.['audit:license'] !== 'node scripts/audit-license-metadata.mjs') {
    addIssue(issues, 'AUDIT_SCRIPT_MISSING', 'package.json must expose npm run audit:license.');
  }
}

async function checkGitHubActions(root, issues) {
  if (await exists(root, '.github/workflows/ci.yml')) {
    addIssue(issues, 'GITHUB_ACTIONS_CI_RESTORED', '.github/workflows/ci.yml must remain absent.');
  }
}

async function checkGitignore(root, issues) {
  const gitignore = await readFile(path.join(root, '.gitignore'), 'utf8');
  const lines = gitignore.split(/\r?\n/).map((line) => line.trim());
  if (!lines.includes('.env')) {
    addIssue(issues, 'ENV_NOT_IGNORED', '.env must remain ignored.');
  }
}

async function checkSecrets(root, issues) {
  for (const file of SCANNED_TEXT_FILES) {
    if (!await exists(root, file)) continue;
    const text = await readFile(path.join(root, file), 'utf8');
    for (const { code, pattern } of SECRET_PATTERNS) {
      if (pattern.test(text)) {
        addIssue(issues, 'POSSIBLE_SECRET_IN_LICENSE_DOCS', `${file} contains a possible ${code} secret.`);
      }
    }
  }
}

async function checkLicenseContent(root, issues) {
  const license = await readFile(path.join(root, 'LICENSE'), 'utf8');
  const commercial = await readFile(path.join(root, 'COMMERCIAL-LICENSE.md'), 'utf8');
  const notice = await readFile(path.join(root, 'NOTICE.md'), 'utf8');
  const thirdParty = await readFile(path.join(root, 'THIRD_PARTY_LICENSES.md'), 'utf8');
  const strategy = await readFile(path.join(root, 'docs/license_strategy.md'), 'utf8');

  if (!license.includes('AGPL-3.0-or-later') || !license.includes('Commercial License')) {
    addIssue(issues, 'LICENSE_DUAL_MODEL_MISSING', 'LICENSE must explain AGPL community and commercial license paths.');
  }
  if (!commercial.includes('separate signed agreement') || !commercial.includes('not itself a commercial license grant')) {
    addIssue(issues, 'COMMERCIAL_LICENSE_GRANT_AMBIGUOUS', 'COMMERCIAL-LICENSE.md must require a separate signed agreement.');
  }
  if (!notice.includes('OpenClaw') || !notice.includes('MIT')) {
    addIssue(issues, 'NOTICE_UPSTREAM_ATTRIBUTION_MISSING', 'NOTICE.md must include upstream OpenClaw MIT attribution.');
  }
  if (!thirdParty.includes('OpenClaw') || !thirdParty.includes('MIT')) {
    addIssue(issues, 'THIRD_PARTY_OPENCLAW_ENTRY_MISSING', 'THIRD_PARTY_LICENSES.md must include OpenClaw MIT attribution.');
  }
  if (!strategy.includes('not final legal advice') && !strategy.includes('Legal-review TODOs')) {
    addIssue(issues, 'LEGAL_REVIEW_TODO_MISSING', 'docs/license_strategy.md must not claim legal review is complete.');
  }
}

export async function auditLicenseMetadata(options = {}) {
  const root = path.resolve(options.root || process.cwd());
  const issues = [];

  await checkRequiredFiles(root, issues);
  await checkPackageMetadata(root, issues);
  await checkGitHubActions(root, issues);
  await checkGitignore(root, issues);
  await checkSecrets(root, issues);
  await checkLicenseContent(root, issues);

  return {
    ok: issues.length === 0,
    checked_files: REQUIRED_FILES.length,
    issues,
  };
}

async function main() {
  const result = await auditLicenseMetadata();
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) {
    process.exitCode = 1;
  }
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (invokedPath === fileURLToPath(import.meta.url)) {
  await main();
}
