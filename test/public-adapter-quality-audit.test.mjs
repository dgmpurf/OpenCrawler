import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { auditPublicAdapters } from '../scripts/audit-public-adapters.mjs';

function fakeAdapter(overrides = {}) {
  return {
    id: 'fake_news',
    name: 'Fake News',
    displayName: 'Fake News',
    mode: 'public_safe',
    selectableForReal: true,
    supportedTasks: ['detail'],
    capabilities: {
      detail: true,
      comments: false,
      mock: false,
      publicMode: true,
      requiresCredentials: false,
    },
    safetyStatus: {
      noLogin: true,
      noCookies: true,
      noCaptchaBypass: true,
      noProxyRotation: true,
      noPrivateNetworkAccess: true,
    },
    ...overrides,
  };
}

function readiness(overrides = {}) {
  return {
    fake_news: {
      current_mode: 'public_safe',
      real_mode_available: true,
      real_mode_enabled: true,
      selectable_for_real: true,
      requires_credentials: false,
      ...overrides,
    },
  };
}

async function withTempProject(fn) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'opencrawler-public-audit-'));
  try {
    await mkdir(path.join(root, 'site_profiles'), { recursive: true });
    await mkdir(path.join(root, 'tests', 'fixtures', 'public_mode'), { recursive: true });
    await mkdir(path.join(root, 'test', 'fixtures', 'benchmark', 'expected'), { recursive: true });
    await mkdir(path.join(root, 'test'), { recursive: true });
    await writeFile(path.join(root, 'site_profiles', 'fake_news.json'), '{"site":"fake_news"}\n', 'utf8');
    await writeFile(path.join(root, 'tests', 'fixtures', 'public_mode', 'fake_news_article_basic.html'), '<article>synthetic</article>\n', 'utf8');
    await writeFile(path.join(root, 'test', 'fixtures', 'benchmark', 'expected', 'fake_news.article_basic.json'), '{"title_required":true}\n', 'utf8');
    await writeFile(path.join(root, 'test', 'fake_news.adapter.test.mjs'), "test('fake_news adapter test', () => {});\n", 'utf8');
    return await fn(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function runFakeAudit(root, options = {}) {
  return auditPublicAdapters({
    root,
    adapters: [options.adapter || fakeAdapter()],
    readinessById: options.readinessById || readiness(),
    publicAdapterIds: ['fake_news'],
    highRiskIds: [],
  });
}

test('audit script passes current public-safe adapters', async () => {
  const result = await auditPublicAdapters();

  assert.equal(result.ok, true);
  for (const id of ['generic_web', 'the_paper', 'jiemian', '36kr', 'huxiu', 'caixin_public', 'sina_news']) {
    assert.equal(result.adapters.some((adapter) => adapter.id === id), true);
  }
});

test('audit script detects missing profile', async () => {
  await withTempProject(async (root) => {
    await rm(path.join(root, 'site_profiles', 'fake_news.json'), { force: true });
    const result = await runFakeAudit(root);

    assert.equal(result.ok, false);
    assert.equal(result.issues.some((issue) => issue.code === 'MISSING_PROFILE'), true);
  });
});

test('audit script detects missing readiness entry', async () => {
  await withTempProject(async (root) => {
    const result = await runFakeAudit(root, { readinessById: {} });

    assert.equal(result.ok, false);
    assert.equal(result.issues.some((issue) => issue.code === 'MISSING_READINESS'), true);
  });
});

test('audit script detects comments enabled unexpectedly', async () => {
  await withTempProject(async (root) => {
    const adapter = fakeAdapter({
      capabilities: {
        detail: true,
        comments: true,
        mock: false,
        publicMode: true,
        requiresCredentials: false,
      },
    });
    const result = await runFakeAudit(root, { adapter });

    assert.equal(result.ok, false);
    assert.equal(result.issues.some((issue) => issue.code === 'COMMENTS_UNEXPECTEDLY_ENABLED'), true);
  });
});

test('audit script rejects adapter with credentials required', async () => {
  await withTempProject(async (root) => {
    const adapter = fakeAdapter({
      capabilities: {
        detail: true,
        comments: false,
        mock: false,
        publicMode: true,
        requiresCredentials: true,
      },
    });
    const result = await runFakeAudit(root, { adapter });

    assert.equal(result.ok, false);
    assert.equal(result.issues.some((issue) => issue.code === 'CREDENTIALS_UNEXPECTEDLY_REQUIRED'), true);
  });
});

test('audit script does not require live network', async () => {
  await withTempProject(async (root) => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      throw new Error('network should not be used');
    };
    try {
      const result = await runFakeAudit(root);
      assert.equal(result.ok, true);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

test('audit script does not touch GitHub Actions files', async () => {
  await withTempProject(async (root) => {
    const workflowPath = path.join(root, '.github', 'workflows', 'ci.yml');
    await mkdir(path.dirname(workflowPath), { recursive: true });
    await writeFile(workflowPath, 'disabled: true\n', 'utf8');

    const result = await runFakeAudit(root);
    const workflow = await readFile(workflowPath, 'utf8');

    assert.equal(result.ok, true);
    assert.equal(workflow, 'disabled: true\n');
  });
});
