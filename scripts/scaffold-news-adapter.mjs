#!/usr/bin/env node
import { constants as fsConstants } from 'node:fs';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_SELECTORS = {
  title: {
    selectors: [
      "meta[property='og:title']",
      "meta[name='twitter:title']",
      'h1',
      'title',
      '.article-title',
      '.title',
    ],
    attr: 'content',
    fallbackAttr: 'text',
  },
  content: {
    selectors: [
      'article',
      'main',
      "[role='main']",
      '.article-content',
      '.article-detail',
      '.post-content',
      '.content',
      '.article-body',
      '.news-content',
    ],
    attr: 'text',
  },
  author: {
    selectors: ["meta[name='author']", '.author', '.byline', '.article-author', '.source'],
    attr: 'content',
    fallbackAttr: 'text',
  },
  publishedAt: {
    selectors: [
      'time[datetime]',
      "meta[property='article:published_time']",
      "meta[name='date']",
      '.date',
      '.time',
      '.published',
      '.article-time',
    ],
    attr: 'datetime',
    fallbackAttr: 'content',
  },
  updatedAt: {
    selectors: ["meta[property='article:modified_time']", 'time[datetime]', '.updated', '.modified'],
    attr: 'content',
    fallbackAttr: 'datetime',
  },
  description: {
    selectors: ["meta[name='description']", "meta[property='og:description']"],
    attr: 'content',
  },
  images: {
    selectors: ["meta[property='og:image']", 'article img', 'main img'],
    attr: 'content',
    fallbackAttr: 'src',
  },
  links: {
    selectors: ['article a[href]', 'main a[href]'],
    attr: 'href',
  },
  canonicalUrl: {
    selectors: ["link[rel='canonical']", "meta[property='og:url']"],
    attr: 'href',
    fallbackAttr: 'content',
  },
};

const BLOCKED_IDS = new Set(['node_modules', 'env', 'data', 'exports', 'cache']);

export class ScaffoldError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'ScaffoldError';
    this.code = code;
  }
}

function splitCsv(value) {
  return String(value || '')
    .split(/[,\s]+/)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function requireValue(argv, index, flag) {
  const inlinePrefix = `${flag}=`;
  const current = argv[index];
  if (current.startsWith(inlinePrefix)) {
    return { value: current.slice(inlinePrefix.length), nextIndex: index };
  }
  const value = argv[index + 1];
  if (!value || value.startsWith('--')) {
    throw new ScaffoldError('MISSING_ARGUMENT', `Missing value for ${flag}`);
  }
  return { value, nextIndex: index + 1 };
}

function npmConfigValue(env, key) {
  return env[`npm_config_${key}`] ?? env[`npm_config_${key.replaceAll('-', '_')}`];
}

function npmConfigFlag(env, key) {
  const value = npmConfigValue(env, key);
  return value === true || value === 'true' || value === '1';
}

export function parseArgs(argv = [], env = process.env) {
  const options = {
    id: npmConfigValue(env, 'id'),
    displayName: npmConfigValue(env, 'display-name'),
    domains: splitCsv(npmConfigValue(env, 'domains')),
    urlPatterns: splitCsv(npmConfigValue(env, 'url-patterns')),
    dryRun: npmConfigFlag(env, 'dry-run'),
    force: npmConfigFlag(env, 'force'),
    publicSafe: npmConfigFlag(env, 'public-safe'),
    output: npmConfigValue(env, 'output') || process.cwd(),
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg === '--force') {
      options.force = true;
    } else if (arg === '--public-safe') {
      options.publicSafe = true;
    } else if (arg === '--id' || arg.startsWith('--id=')) {
      const parsed = requireValue(argv, index, '--id');
      options.id = parsed.value;
      index = parsed.nextIndex;
    } else if (arg === '--display-name' || arg.startsWith('--display-name=')) {
      const parsed = requireValue(argv, index, '--display-name');
      options.displayName = parsed.value;
      index = parsed.nextIndex;
    } else if (arg === '--domains' || arg.startsWith('--domains=')) {
      const parsed = requireValue(argv, index, '--domains');
      options.domains = splitCsv(parsed.value);
      index = parsed.nextIndex;
    } else if (arg === '--url-patterns' || arg.startsWith('--url-patterns=')) {
      const parsed = requireValue(argv, index, '--url-patterns');
      options.urlPatterns = splitCsv(parsed.value);
      index = parsed.nextIndex;
    } else if (arg === '--output' || arg.startsWith('--output=')) {
      const parsed = requireValue(argv, index, '--output');
      options.output = parsed.value;
      index = parsed.nextIndex;
    } else {
      throw new ScaffoldError('UNKNOWN_ARGUMENT', `Unknown argument: ${arg}`);
    }
  }

  return options;
}

export function validateAdapterId(id) {
  const value = String(id || '').trim();
  if (!value) {
    throw new ScaffoldError('INVALID_ADAPTER_ID', 'Adapter id is required.');
  }
  if (!/^[a-z0-9]+(?:_[a-z0-9]+)*$/.test(value)) {
    throw new ScaffoldError('INVALID_ADAPTER_ID', `Invalid adapter id: ${value}`);
  }
  if (BLOCKED_IDS.has(value)) {
    throw new ScaffoldError('INVALID_ADAPTER_ID', `Adapter id is reserved: ${value}`);
  }
  return value;
}

function validateHostname(domain) {
  const value = String(domain || '').trim().toLowerCase();
  if (!value || value.includes('/') || value.includes(':') || value.includes('..')) {
    throw new ScaffoldError('INVALID_DOMAIN', `Invalid domain: ${domain}`);
  }
  if (value === 'localhost' || value.endsWith('.localhost') || value.endsWith('.local')) {
    throw new ScaffoldError('INVALID_DOMAIN', `Local/internal domains are not allowed: ${domain}`);
  }
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(value)) {
    throw new ScaffoldError('INVALID_DOMAIN', `IP address domains are not allowed: ${domain}`);
  }
  const hostnamePattern = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
  if (!hostnamePattern.test(value)) {
    throw new ScaffoldError('INVALID_DOMAIN', `Invalid domain: ${domain}`);
  }
  return value;
}

function validateDisplayName(displayName) {
  const value = String(displayName || '').trim();
  if (!value) {
    throw new ScaffoldError('INVALID_DISPLAY_NAME', 'Display name is required.');
  }
  return value;
}

function validateUrlPatterns(patterns = []) {
  return patterns.map((pattern) => {
    const value = String(pattern || '').trim();
    if (!value || value.includes('\n') || value.includes('\r')) {
      throw new ScaffoldError('INVALID_URL_PATTERN', `Invalid URL pattern: ${pattern}`);
    }
    return value;
  });
}

export function normalizeScaffoldOptions(input = {}) {
  const id = validateAdapterId(input.id);
  const domains = Array.isArray(input.domains) ? input.domains.map(validateHostname) : [];
  if (domains.length === 0) {
    throw new ScaffoldError('INVALID_DOMAIN', 'At least one domain is required.');
  }
  if (input.publicSafe !== true) {
    throw new ScaffoldError('PUBLIC_SAFE_REQUIRED', 'Only public-safe news adapter scaffolds are supported. Pass --public-safe.');
  }

  return {
    id,
    displayName: validateDisplayName(input.displayName),
    domains: [...new Set(domains)],
    urlPatterns: validateUrlPatterns(input.urlPatterns || []),
    outputRoot: path.resolve(input.output || process.cwd()),
    force: input.force === true,
    dryRun: input.dryRun === true,
    publicSafe: true,
  };
}

function pascalIdentifier(id) {
  const pascal = id
    .split('_')
    .filter(Boolean)
    .map((part) => `${part.slice(0, 1).toUpperCase()}${part.slice(1)}`)
    .join('');
  return /^[A-Za-z_]/.test(pascal) ? pascal : `Adapter${pascal}`;
}

function camelIdentifier(id) {
  const pascal = pascalIdentifier(id);
  return `${pascal.slice(0, 1).toLowerCase()}${pascal.slice(1)}`;
}

function js(value) {
  return JSON.stringify(value, null, 2);
}

export function readinessDraft(options) {
  return {
    current_mode: 'public_safe',
    mock_available: false,
    public_safe_candidate: true,
    official_api_candidate: false,
    real_mode_available: true,
    real_mode_enabled: true,
    selectable_for_real: true,
    requires_credentials: false,
    risk_level: 'medium',
    blockers: [],
    next_action: 'maintain_public_article_fixture_tests',
  };
}

export function renderSiteProfile(options) {
  return `${JSON.stringify(
    {
      site: options.id,
      version: 1,
      kind: 'article',
      article: DEFAULT_SELECTORS,
    },
    null,
    2,
  )}\n`;
}

export function renderAdapter(options) {
  const pascal = pascalIdentifier(options.id);
  const camel = camelIdentifier(options.id);
  const domains = js(options.domains);
  const patterns = js(options.urlPatterns);
  return `import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { TASK_DETAIL } from './task-types.mjs';
import {
  createPublicNewsCapabilities,
  createPublicNewsSafety,
  extractPublicNewsArticle,
  matchPublicNewsHost,
} from './public-news-adapter.mjs';

const DEFAULT_${options.id.toUpperCase()}_PROFILE_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../site_profiles/${options.id}.json',
);

const ${camel}Domains = ${domains};
const ${camel}UrlPatterns = ${patterns};
const ${pascal}Safety = createPublicNewsSafety(['Public article content extraction only.']);

export function matchUrl(rawUrl) {
  return matchPublicNewsHost(rawUrl, ${camel}Domains);
}

export async function extract${pascal}Content(url, context = {}) {
  return extractPublicNewsArticle(url, {
    id: '${options.id}',
    profileSite: '${options.id}',
    profilePath: DEFAULT_${options.id.toUpperCase()}_PROFILE_PATH,
    safety: ${pascal}Safety,
  }, context);
}

const ${camel}Capabilities = createPublicNewsCapabilities();

export const ${camel}Adapter = {
  id: '${options.id}',
  name: ${JSON.stringify(options.displayName)},
  displayName: ${JSON.stringify(options.displayName)},
  mode: 'public_safe',
  selectableForReal: true,
  supportedTasks: [TASK_DETAIL],
  safetyStatus: ${pascal}Safety,
  capabilities: ${camel}Capabilities,
  metadata: {
    domains: ${camel}Domains,
    urlPatterns: ${camel}UrlPatterns,
  },
  matchUrl,
  extractContent: (url, context) => extract${pascal}Content(url, context),
};
`;
}

function sampleArticleUrl(options) {
  const pathPattern = options.urlPatterns.find((pattern) => pattern.startsWith('/')) || '/article/';
  const suffix = pathPattern.endsWith('/') ? 'synthetic-article.html' : '';
  return `https://${options.domains[0]}${pathPattern}${suffix}`;
}

function renderFixture(options, variant) {
  const title = `${options.displayName} ${variant} Fixture`;
  const canonical = sampleArticleUrl(options);
  const jsonLd = variant === 'jsonld'
    ? `
  <script type="application/ld+json">
    {
      "@context": "https://schema.org",
      "@type": "NewsArticle",
      "headline": "${title}",
      "author": { "@type": "Person", "name": "Synthetic Reporter" },
      "datePublished": "2026-04-01T08:00:00Z",
      "dateModified": "2026-04-01T09:00:00Z",
      "image": "https://${options.domains[0]}/images/${options.id}-fixture.jpg"
    }
  </script>`
    : '';
  const noise = variant === 'noise'
    ? `
      <aside>Advertisement</aside>
      <footer>Copyright synthetic fixture footer</footer>`
    : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${title}</title>
  <meta name="description" content="Synthetic placeholder description for ${options.displayName}.">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="Synthetic OpenGraph description for ${options.displayName}.">
  <meta property="og:url" content="${canonical}">
  <meta property="og:image" content="https://${options.domains[0]}/images/${options.id}-fixture.jpg">
  <meta name="author" content="Synthetic Reporter">
  <link rel="canonical" href="${canonical}">
  ${jsonLd}
</head>
<body>
  <header>Navigation placeholder</header>
  <main>
    <article class="article-content">
      <h1>${title}</h1>
      <p class="byline">Synthetic Reporter</p>
      <time datetime="2026-04-01T08:00:00Z">April 1, 2026</time>
      <p>Synthetic placeholder content for ${options.displayName} validates public-safe article extraction without using real article text.</p>
      <p>This fixture includes enough paragraphs to exercise selector profiles, readability fallback, metadata extraction, and boilerplate cleaning.</p>
      <p>The synthetic article body includes a clear summary, a supporting paragraph, and a follow-up paragraph so extraction quality scoring can evaluate useful public article structure.</p>
      <p>Every sentence is generated for local tests only, which keeps the fixture safe for regression checks without copying publication content.</p>
      <p>Adapters generated from this scaffold must stay public-web-only and avoid restricted access patterns.</p>
      <img src="/images/${options.id}-fixture.jpg" alt="Synthetic fixture image">
      <a href="/related/synthetic-link">Internal synthetic link</a>
      <a href="https://example.com/reference">External synthetic reference</a>
      ${noise}
    </article>
  </main>
</body>
</html>
`;
}

export function renderTest(options) {
  const pascal = pascalIdentifier(options.id);
  const camel = camelIdentifier(options.id);
  const primaryDomain = options.domains[0];
  const subdomain = `news.${primaryDomain}`;
  const articleUrl = sampleArticleUrl(options);

  return `import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';
import { afterEach, test } from 'node:test';

import { extract${pascal}Content, matchUrl, ${camel}Adapter } from '../src/adapters/${options.id}.mjs';

const fixtureDir = path.join(process.cwd(), 'tests', 'fixtures', 'public_mode');
const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

async function fixture(fileName) {
  return readFile(path.join(fixtureDir, fileName), 'utf8');
}

function mockFetchHtml(html) {
  globalThis.fetch = async () =>
    new Response(html, {
      status: 200,
      statusText: 'OK',
      headers: { 'content-type': 'text/html; charset=utf-8' },
    });
}

test('${options.displayName} matchUrl accepts configured hosts and rejects unrelated domains', () => {
  assert.equal(matchUrl('${articleUrl}'), true);
  assert.equal(matchUrl('https://${subdomain}/synthetic-article.html'), true);
  assert.equal(matchUrl('https://example.com/synthetic-article.html'), false);
  assert.equal(matchUrl('http://127.0.0.1/synthetic-article.html'), false);
});

test('${options.displayName} fixture extraction returns normalized public article fields', async () => {
  mockFetchHtml(await fixture('${options.id}_article_basic.html'));
  const result = await extract${pascal}Content('${articleUrl}', {});

  assert.equal(result.success, true);
  assert.equal(Boolean(result.title), true);
  assert.equal(result.text.length > 120, true);
  assert.equal(Boolean(result.publishedAt), true);
  assert.equal(Boolean(result.canonicalUrl), true);
  assert.equal(result.quality >= 0.7, true);
  assert.equal(result.metadata.publicMode, true);
  assert.equal(result.metadata.requiresCredentials, false);
});

test('${options.displayName} JSON-LD fixture extracts structured metadata', async () => {
  mockFetchHtml(await fixture('${options.id}_article_jsonld.html'));
  const result = await extract${pascal}Content('${articleUrl}', {});

  assert.equal(Boolean(result.title), true);
  assert.equal(Boolean(result.author), true);
  assert.equal(Boolean(result.publishedAt), true);
  assert.equal(Array.isArray(result.metadata.structuredData.json_ld), true);
});

test('${options.displayName} boilerplate noise is removed', async () => {
  mockFetchHtml(await fixture('${options.id}_article_noise.html'));
  const result = await extract${pascal}Content('${articleUrl}', {});

  assert.equal(result.text.includes('Synthetic placeholder content'), true);
  assert.equal(result.text.includes('Advertisement'), false);
  assert.equal(result.text.includes('Copyright'), false);
});

test('${options.displayName} adapter metadata is public-safe and comment-free', () => {
  assert.equal(${camel}Adapter.mode, 'public_safe');
  assert.equal(${camel}Adapter.selectableForReal, true);
  assert.equal(${camel}Adapter.capabilities.detail, true);
  assert.equal(${camel}Adapter.capabilities.comments, false);
  assert.equal(${camel}Adapter.capabilities.mock, false);
  assert.equal(${camel}Adapter.capabilities.publicMode, true);
  assert.equal(${camel}Adapter.capabilities.requiresCredentials, false);
  assert.equal(${camel}Adapter.safetyStatus.noLogin, true);
  assert.equal(${camel}Adapter.safetyStatus.noCookies, true);
  assert.equal(${camel}Adapter.safetyStatus.noCaptchaBypass, true);
  assert.equal(${camel}Adapter.safetyStatus.noProxyRotation, true);
  assert.equal(${camel}Adapter.safetyStatus.noPrivateNetworkAccess, true);
});

// TODO: Register ${camel}Adapter in src/adapters/registry.mjs before generic_web.
// TODO: Add a ${options.id} entry to config/platform_readiness.json using the generated readiness draft.
`;
}

export function buildScaffoldPlan(input = {}) {
  const options = normalizeScaffoldOptions(input);
  const files = [
    {
      relativePath: `site_profiles/${options.id}.json`,
      content: renderSiteProfile(options),
    },
    {
      relativePath: `src/adapters/${options.id}.mjs`,
      content: renderAdapter(options),
    },
    {
      relativePath: `tests/fixtures/public_mode/${options.id}_article_basic.html`,
      content: renderFixture(options, 'basic'),
    },
    {
      relativePath: `tests/fixtures/public_mode/${options.id}_article_jsonld.html`,
      content: renderFixture(options, 'jsonld'),
    },
    {
      relativePath: `tests/fixtures/public_mode/${options.id}_article_noise.html`,
      content: renderFixture(options, 'noise'),
    },
    {
      relativePath: `test/${options.id}.adapter.test.mjs`,
      content: renderTest(options),
    },
  ];

  return {
    options,
    files,
    readiness: readinessDraft(options),
    nextSteps: [
      `Register ${options.id} in src/adapters/registry.mjs before generic_web.`,
      `Add ${options.id} to config/platform_readiness.json with the readiness draft.`,
      `Add ${options.id} to package.json test script if the generated test should run in npm test.`,
      'Replace synthetic fixtures only with minimal, license-safe fixture text.',
    ],
  };
}

async function fileExists(filePath) {
  try {
    await access(filePath, fsConstants.F_OK);
    return true;
  } catch {
    return false;
  }
}

function resolveOutputPath(outputRoot, relativePath) {
  const target = path.resolve(outputRoot, relativePath);
  const root = path.resolve(outputRoot);
  if (target !== root && !target.startsWith(`${root}${path.sep}`)) {
    throw new ScaffoldError('UNSAFE_OUTPUT_PATH', `Refusing unsafe output path: ${relativePath}`);
  }
  return target;
}

export async function writeScaffoldPlan(plan) {
  const { options, files } = plan;
  for (const file of files) {
    const target = resolveOutputPath(options.outputRoot, file.relativePath);
    if (!options.force && await fileExists(target)) {
      throw new ScaffoldError('SCAFFOLD_FILE_EXISTS', `Refusing to overwrite existing file without --force: ${file.relativePath}`);
    }
  }

  for (const file of files) {
    const target = resolveOutputPath(options.outputRoot, file.relativePath);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, file.content, 'utf8');
  }
}

export function formatPlan(plan) {
  const lines = [
    'Planned public news adapter scaffold:',
    ...plan.files.map((file) => `- ${file.relativePath}`),
    '',
    'Readiness metadata draft:',
    JSON.stringify({ [plan.options.id]: plan.readiness }, null, 2),
    '',
    'Manual next steps:',
    ...plan.nextSteps.map((step) => `- ${step}`),
  ];
  return `${lines.join('\n')}\n`;
}

export function helpText() {
  return `Usage:
  node scripts/scaffold-news-adapter.mjs --id <adapter_id> --display-name <name> --domains <domain[,domain]> --url-patterns <pattern[,pattern]> --public-safe [--dry-run] [--force] [--output <dir>]

Example:
  node scripts/scaffold-news-adapter.mjs --id caixin --display-name "Caixin / 财新公开页" --domains "caixin.com,www.caixin.com" --url-patterns "/article/,/.html" --public-safe
`;
}

export async function runScaffold(argv = process.argv.slice(2), io = {}) {
  const stdout = io.stdout || process.stdout;
  const stderr = io.stderr || process.stderr;
  const parsed = parseArgs(argv, io.env || process.env);
  if (parsed.help) {
    stdout.write(helpText());
    return { ok: true, wrote: false };
  }

  const plan = buildScaffoldPlan(parsed);
  stdout.write(formatPlan(plan));

  if (plan.options.dryRun) {
    stdout.write('Dry run only. No files were written.\n');
    return { ok: true, wrote: false, plan };
  }

  await writeScaffoldPlan(plan);
  stdout.write(`Wrote ${plan.files.length} scaffold files under ${plan.options.outputRoot}.\n`);
  return { ok: true, wrote: true, plan };
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (invokedPath && invokedPath === fileURLToPath(import.meta.url)) {
  runScaffold().catch((error) => {
    const code = error?.code || 'SCAFFOLD_FAILED';
    process.stderr.write(`${code}: ${error?.message || String(error)}\n`);
    process.exitCode = 1;
  });
}
