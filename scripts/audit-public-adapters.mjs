#!/usr/bin/env node
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { defaultAdapters } from '../src/adapters/registry.mjs';
import { loadPlatformReadiness } from '../src/platforms/readiness.mjs';

const PUBLIC_ADAPTER_IDS = Object.freeze([
  'generic_web',
  'the_paper',
  'jiemian',
  '36kr',
  'huxiu',
  'caixin_public',
  'sina_news',
]);

const HIGH_RISK_BLOCKED_IDS = Object.freeze(['bilibili', 'weibo', 'zhihu', 'tieba']);

const REGISTRY_ID_ALIASES = Object.freeze({
  generic_web: ['generic-web'],
  the_paper: ['the-paper'],
});

const PROFILE_ALIASES = Object.freeze({
  generic_web: ['generic.json', 'generic_web.json'],
});

const FIXTURE_ALIASES = Object.freeze({
  generic_web: ['generic_article', 'generic_web'],
});

const TEST_ALIASES = Object.freeze({
  generic_web: ['generic_web', 'public-mode.hardening'],
  '36kr': ['36kr', 'public-news-adapters'],
  huxiu: ['huxiu', 'public-news-adapters'],
  caixin_public: ['caixin_public', 'public-news-adapters'],
  sina_news: ['sina_news', 'public-news-adapters'],
});

function bool(value) {
  return value === true;
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function toSnakeSafety(safety = {}) {
  return {
    no_login: bool(safety.no_login ?? safety.noLogin),
    no_cookies: bool(safety.no_cookies ?? safety.noCookies),
    no_captcha_bypass: bool(safety.no_captcha_bypass ?? safety.noCaptchaBypass),
    no_proxy_rotation: bool(safety.no_proxy_rotation ?? safety.noProxyRotation),
    no_private_network: bool(safety.no_private_network ?? safety.noPrivateNetworkAccess),
  };
}

function toCapabilityFacts(adapter = {}) {
  const capabilities = adapter.capabilities || {};
  const supportedTasks = asArray(adapter.supportedTasks);
  return {
    detail: bool(capabilities.detail) || supportedTasks.includes('detail'),
    comments: bool(capabilities.comments),
    mock: bool(capabilities.mock),
    public_mode: bool(capabilities.public_mode ?? capabilities.publicMode),
    requires_credentials: bool(capabilities.requires_credentials ?? capabilities.requiresCredentials),
  };
}

async function listFiles(root, relativeDir) {
  const dir = path.join(root, relativeDir);
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    const files = [];
    for (const entry of entries) {
      const relativePath = path.join(relativeDir, entry.name).replaceAll('\\', '/');
      if (entry.isDirectory()) {
        files.push(...await listFiles(root, relativePath));
      } else {
        files.push(relativePath);
      }
    }
    return files;
  } catch {
    return [];
  }
}

async function readTestIndex(root) {
  const files = await listFiles(root, 'test');
  const tests = [];
  for (const file of files.filter((name) => name.endsWith('.test.mjs'))) {
    try {
      tests.push({
        file,
        content: await readFile(path.join(root, file), 'utf8'),
      });
    } catch {
      tests.push({ file, content: '' });
    }
  }
  return tests;
}

function hasNameMatch(files, needles = []) {
  return files.some((file) => needles.some((needle) => file.toLowerCase().includes(needle.toLowerCase())));
}

function hasTestMatch(tests, id) {
  const needles = [id, ...(TEST_ALIASES[id] || [])];
  return tests.some((testFile) =>
    needles.some((needle) => testFile.file.toLowerCase().includes(needle.toLowerCase()) || testFile.content.includes(needle)));
}

function profileNamesFor(id) {
  return [`${id}.json`, ...(PROFILE_ALIASES[id] || [])];
}

function fixtureNeedlesFor(id) {
  return [id, ...(FIXTURE_ALIASES[id] || [])];
}

function expectedNeedlesFor(id) {
  return [id];
}

function readinessFor(readinessById, id) {
  return readinessById[id] || readinessById[id.replaceAll('-', '_')] || null;
}

function adapterFor(adaptersById, id) {
  if (adaptersById.has(id)) return adaptersById.get(id);
  for (const alias of REGISTRY_ID_ALIASES[id] || []) {
    if (adaptersById.has(alias)) return adaptersById.get(alias);
  }
  return null;
}

function addIssue(adapterResult, code, message) {
  adapterResult.issues.push({ code, message });
}

function addWarning(adapterResult, code, message) {
  adapterResult.warnings.push({ code, message });
}

function checkPublicAdapter(adapter, context) {
  const id = context.canonicalId || adapter.id;
  const capabilities = toCapabilityFacts(adapter);
  const readiness = readinessFor(context.readinessById, id);
  const safety = toSnakeSafety(adapter.safetyStatus || adapter.safety || {});
  const profileNames = profileNamesFor(id).map((name) => `site_profiles/${name}`);
  const fixtureNeedles = fixtureNeedlesFor(id);
  const expectedNeedles = expectedNeedlesFor(id);

  const result = {
    id,
    public_safe: adapter.mode === 'public_safe',
    has_profile: profileNames.some((name) => context.files.has(name)),
    has_fixtures: hasNameMatch(context.publicFixtureFiles, fixtureNeedles),
    has_tests: hasTestMatch(context.tests, id),
    has_readiness: Boolean(readiness),
    has_benchmark_expected: hasNameMatch(context.benchmarkExpectedFiles, expectedNeedles),
    comments_enabled: capabilities.comments,
    requires_credentials: capabilities.requires_credentials || bool(readiness?.requires_credentials),
    selectable_for_real: bool(adapter.selectableForReal ?? adapter.selectable_for_real) && bool(readiness?.selectable_for_real),
    issues: [],
    warnings: [],
  };

  if (!result.public_safe) addIssue(result, 'PUBLIC_MODE_MISMATCH', `${id} must use mode=public_safe.`);
  if (!capabilities.detail) addIssue(result, 'DETAIL_NOT_ENABLED', `${id} must support detail extraction.`);
  if (!capabilities.public_mode) addIssue(result, 'PUBLIC_MODE_NOT_ENABLED', `${id} must expose capabilities.publicMode=true.`);
  if (capabilities.comments) addIssue(result, 'COMMENTS_UNEXPECTEDLY_ENABLED', `${id} must keep comments disabled.`);
  if (capabilities.mock) addIssue(result, 'MOCK_UNEXPECTEDLY_ENABLED', `${id} must not expose mock mode.`);
  if (result.requires_credentials) addIssue(result, 'CREDENTIALS_UNEXPECTEDLY_REQUIRED', `${id} must not require credentials.`);
  if (!result.selectable_for_real) addIssue(result, 'SELECTABLE_FOR_REAL_DISABLED', `${id} must be selectable for safe public real mode.`);
  if (!result.has_profile) addIssue(result, 'MISSING_PROFILE', `${id} is missing a site profile.`);
  if (!result.has_fixtures) addIssue(result, 'MISSING_FIXTURES', `${id} is missing public-mode fixtures.`);
  if (!result.has_tests) addIssue(result, 'MISSING_TESTS', `${id} is missing adapter or public-mode tests.`);
  if (!result.has_readiness) addIssue(result, 'MISSING_READINESS', `${id} is missing readiness metadata.`);
  if (!result.has_benchmark_expected) addWarning(result, 'MISSING_BENCHMARK_EXPECTED', `${id} is missing benchmark expected output.`);

  for (const [flag, value] of Object.entries(safety)) {
    if (!value) addIssue(result, 'SAFETY_FLAG_DISABLED', `${id} must expose safety.${flag}=true.`);
  }

  return result;
}

function checkHighRiskReadiness(readinessById, highRiskIds = HIGH_RISK_BLOCKED_IDS) {
  const issues = [];
  for (const id of highRiskIds) {
    const readiness = readinessFor(readinessById, id);
    if (!readiness) {
      issues.push({ code: 'HIGH_RISK_READINESS_MISSING', message: `${id} is missing readiness metadata.` });
      continue;
    }
    if (readiness.real_mode_available || readiness.real_mode_enabled || readiness.selectable_for_real) {
      issues.push({ code: 'HIGH_RISK_REAL_MODE_ENABLED', message: `${id} real mode must remain blocked.` });
    }
  }
  return issues;
}

async function defaultReadinessById() {
  const config = await loadPlatformReadiness();
  return config.platforms || {};
}

export async function auditPublicAdapters(options = {}) {
  const root = path.resolve(options.root || process.cwd());
  const adapters = options.adapters || defaultAdapters;
  const readinessById = options.readinessById || await defaultReadinessById();
  const publicAdapterIds = options.publicAdapterIds || PUBLIC_ADAPTER_IDS;
  const highRiskIds = options.highRiskIds || HIGH_RISK_BLOCKED_IDS;
  const files = new Set([
    ...await listFiles(root, 'site_profiles'),
    ...await listFiles(root, 'tests/fixtures/public_mode'),
    ...await listFiles(root, 'test/fixtures/benchmark/expected'),
  ]);
  const publicFixtureFiles = await listFiles(root, 'tests/fixtures/public_mode');
  const benchmarkExpectedFiles = await listFiles(root, 'test/fixtures/benchmark/expected');
  const tests = options.tests || await readTestIndex(root);

  const adaptersById = new Map(adapters.map((adapter) => [adapter.id, adapter]));
  const issues = [];
  const warnings = [];
  const adapterResults = [];

  for (const id of publicAdapterIds) {
    if (!adapterFor(adaptersById, id)) {
      issues.push({ code: 'REGISTRY_ENTRY_MISSING', message: `${id} is missing from the adapter registry.` });
    }
  }

  for (const id of publicAdapterIds) {
    const adapter = adapterFor(adaptersById, id);
    if (!adapter) continue;
    const result = checkPublicAdapter(adapter, {
      canonicalId: id,
      files,
      publicFixtureFiles,
      benchmarkExpectedFiles,
      tests,
      readinessById,
    });
    adapterResults.push(result);
    issues.push(...result.issues.map((issue) => ({ adapter: result.id, ...issue })));
    warnings.push(...result.warnings.map((warning) => ({ adapter: result.id, ...warning })));
  }

  issues.push(...checkHighRiskReadiness(readinessById, highRiskIds));

  const summary = {
    ok: issues.length === 0,
    total_adapters: adapters.length,
    public_safe_adapters: adapterResults.length,
    issues,
    warnings,
    adapters: adapterResults,
  };
  return summary;
}

function parseArgs(argv = []) {
  const args = {
    json: false,
    root: process.cwd(),
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--json') {
      args.json = true;
    } else if (arg === '--root') {
      args.root = path.resolve(argv[index + 1] || process.cwd());
      index += 1;
    }
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const result = await auditPublicAdapters({ root: args.root });
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) {
    process.exitCode = 1;
  }
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (invokedPath === fileURLToPath(import.meta.url)) {
  await main();
}
