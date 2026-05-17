import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { runLiveSmoke } from '../scripts/live-smoke-runner.mjs';

function readinessRecord(overrides = {}) {
  return {
    current_mode: 'public_safe',
    mock_available: false,
    public_safe_candidate: true,
    official_api_candidate: false,
    real_mode_available: true,
    real_mode_enabled: true,
    selectable_for_real: true,
    requires_credentials: false,
    risk_level: 'low',
    blockers: [],
    next_action: 'maintain_public_article_fixture_tests',
    ...overrides,
  };
}

async function withTempLiveSmokeProject(fn, overrides = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'opencrawler-live-smoke-runner-'));
  try {
    await mkdir(path.join(root, 'config'), { recursive: true });
    const candidates = {
      version: 1,
      enabled_by_default: false,
      requires_env: 'OPENCRAWLER_LIVE_TEST=1',
      max_urls_per_run: 3,
      default_timeout_ms: 15000,
      default_delay_ms: 0,
      candidates: {
        generic_web: {
          enabled: false,
          adapter_id: 'generic_web',
          risk_level: 'low',
          sample_urls: ['https://example.com'],
          checks: ['fetch', 'extract'],
          notes: [],
        },
        the_paper: {
          enabled: false,
          adapter_id: 'the_paper',
          risk_level: 'medium',
          sample_urls: [],
          checks: ['fetch', 'extract'],
          notes: ['Manual URL required.'],
        },
      },
      ...(overrides.candidatesConfig || {}),
    };
    const readiness = {
      version: 1,
      platforms: {
        generic_web: readinessRecord(),
        the_paper: readinessRecord({ risk_level: 'medium' }),
      },
      ...(overrides.readinessConfig || {}),
    };
    const candidatesPath = path.join(root, 'config', 'live_smoke_candidates.json');
    const readinessPath = path.join(root, 'config', 'platform_readiness.json');
    await writeFile(candidatesPath, `${JSON.stringify(candidates, null, 2)}\n`, 'utf8');
    await writeFile(readinessPath, `${JSON.stringify(readiness, null, 2)}\n`, 'utf8');
    return await fn({ root, candidatesPath, readinessPath });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

test('runner refuses actual live run without OPENCRAWLER_LIVE_TEST=1', async () => {
  await withTempLiveSmokeProject(async ({ candidatesPath, readinessPath }) => {
    const result = await runLiveSmoke({
      args: ['--adapter', 'generic_web'],
      candidatesPath,
      readinessPath,
      env: {},
    });

    assert.equal(result.ok, false);
    assert.equal(result.live_enabled, false);
    assert.equal(result.error.code, 'LIVE_SMOKE_DISABLED');
  });
});

test('dry-run performs no network calls and reports safety constraints', async () => {
  await withTempLiveSmokeProject(async ({ candidatesPath, readinessPath }) => {
    let fetchCalls = 0;
    const result = await runLiveSmoke({
      args: ['--dry-run', '--adapter', 'generic_web'],
      candidatesPath,
      readinessPath,
      env: {},
      fetcher: async () => {
        fetchCalls += 1;
        throw new Error('network should not be used');
      },
    });

    assert.equal(result.ok, true);
    assert.equal(result.dry_run, true);
    assert.equal(result.live_enabled, false);
    assert.equal(result.will_run, false);
    assert.equal(result.skipped, 1);
    assert.equal(result.skipped_items[0].adapter_id, 'generic_web');
    assert.equal(result.requires_env, 'OPENCRAWLER_LIVE_TEST=1');
    assert.equal(result.safety_constraints.includes('no cookies'), true);
    assert.equal(fetchCalls, 0);
  });
});

test('adapter filter runs only the requested safe candidate when live env is set', async () => {
  await withTempLiveSmokeProject(async ({ candidatesPath, readinessPath }) => {
    const fetchedUrls = [];
    const result = await runLiveSmoke({
      args: ['--adapter', 'generic_web', '--max-urls', '2'],
      candidatesPath,
      readinessPath,
      env: { OPENCRAWLER_LIVE_TEST: '1' },
      fetcher: async (url, options) => {
        fetchedUrls.push({ url, timeoutMs: options.timeoutMs });
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          finalUrl: url,
          body: '<html><title>Smoke</title><article><h1>Smoke</h1><p>Public article body for smoke.</p></article></html>',
        };
      },
      extractor: async () => ({
        title: 'Smoke',
        text: 'Public article body for smoke.',
        extraction: {
          quality: 0.82,
          warnings: [],
        },
      }),
    });

    assert.equal(result.ok, true);
    assert.equal(result.live_enabled, true);
    assert.equal(result.total, 1);
    assert.equal(result.passed, 1);
    assert.equal(result.failed, 0);
    assert.equal(result.skipped, 0);
    assert.equal(result.results[0].adapter_id, 'generic_web');
    assert.equal(result.results[0].quality, 0.82);
    assert.equal(fetchedUrls.length, 1);
    assert.equal(fetchedUrls[0].url, 'https://example.com/');
    assert.equal(fetchedUrls[0].timeoutMs, 15000);
  });
});

test('unknown adapter returns a safe normalized error', async () => {
  await withTempLiveSmokeProject(async ({ candidatesPath, readinessPath }) => {
    const result = await runLiveSmoke({
      args: ['--adapter', 'unknown'],
      candidatesPath,
      readinessPath,
      env: { OPENCRAWLER_LIVE_TEST: '1' },
    });

    assert.equal(result.ok, false);
    assert.equal(result.error.code, 'LIVE_SMOKE_CANDIDATE_NOT_FOUND');
    assert.deepEqual(result.error.metadata.requested_adapters, ['unknown']);
  });
});

test('high-risk platform candidates are rejected before network use', async () => {
  await withTempLiveSmokeProject(
    async ({ candidatesPath, readinessPath }) => {
      await assert.rejects(
        runLiveSmoke({
          args: ['--dry-run', '--adapter', 'bilibili'],
          candidatesPath,
          readinessPath,
          env: {},
          fetcher: async () => {
            throw new Error('network should not be used');
          },
        }),
        /Invalid live smoke candidate config/,
      );
    },
    {
      candidatesConfig: {
        candidates: {
          bilibili: {
            enabled: false,
            adapter_id: 'bilibili',
            risk_level: 'high',
            sample_urls: [],
            checks: ['fetch'],
          },
        },
      },
      readinessConfig: {
        platforms: {
          bilibili: readinessRecord({
            current_mode: 'mock',
            mock_available: true,
            public_safe_candidate: false,
            real_mode_available: false,
            real_mode_enabled: false,
            selectable_for_real: false,
            risk_level: 'high',
            blockers: ['real_mode_disabled'],
          }),
        },
      },
    },
  );
});

test('unsafe candidate URLs are rejected before network use', async () => {
  await withTempLiveSmokeProject(
    async ({ candidatesPath, readinessPath }) => {
      await assert.rejects(
        runLiveSmoke({
          args: ['--dry-run', '--adapter', 'generic_web'],
          candidatesPath,
          readinessPath,
          env: {},
          fetcher: async () => {
            throw new Error('network should not be used');
          },
        }),
        /unsafe sample URL/,
      );
    },
    {
      candidatesConfig: {
        candidates: {
          generic_web: {
            enabled: false,
            adapter_id: 'generic_web',
            risk_level: 'low',
            sample_urls: ['http://127.0.0.1/private'],
            checks: ['fetch'],
          },
        },
      },
    },
  );
});

test('candidate disallowed behavior such as cookies is rejected', async () => {
  await withTempLiveSmokeProject(
    async ({ candidatesPath, readinessPath }) => {
      await assert.rejects(
        runLiveSmoke({
          args: ['--dry-run', '--adapter', 'generic_web'],
          candidatesPath,
          readinessPath,
          env: {},
        }),
        /disallowed live smoke fields/,
      );
    },
    {
      candidatesConfig: {
        candidates: {
          generic_web: {
            enabled: false,
            adapter_id: 'generic_web',
            risk_level: 'low',
            sample_urls: ['https://example.com'],
            checks: ['fetch'],
            cookies: true,
          },
        },
      },
    },
  );
});

test('package script exists and live smoke is not part of default validation', async () => {
  const pkg = JSON.parse(await readFile(path.join(process.cwd(), 'package.json'), 'utf8'));

  assert.equal(pkg.scripts['smoke:live'], 'node scripts/live-smoke-runner.mjs');
  assert.equal(pkg.scripts.test.includes('smoke:live'), false);
  assert.equal(pkg.scripts['validate:public-adapters'].includes('smoke:live'), false);
});

test('GitHub Actions workflow remains absent', async () => {
  await assert.rejects(
    readFile(path.join(process.cwd(), '.github', 'workflows', 'ci.yml'), 'utf8'),
    /ENOENT/,
  );
});
