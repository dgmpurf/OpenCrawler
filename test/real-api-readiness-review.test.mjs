import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

import { getPlatformReadiness } from '../src/platforms/readiness.mjs';
import {
  getRealApiCandidate,
  getRecommendedFirstPrototype,
  listRealApiCandidates,
  loadRealApiReadinessReview,
  validateRealApiReadinessReview,
} from '../src/platforms/real-api-readiness-review.mjs';

test('real API readiness review config loads and validates', async () => {
  const config = await loadRealApiReadinessReview();
  const validation = validateRealApiReadinessReview(config);

  assert.equal(validation.ok, true);
  assert.equal(config.version, 1);
  assert.equal(typeof config.reviewed_at, 'string');
  assert.equal(Object.hasOwn(config.candidates, 'reddit'), true);
});

test('real API readiness review validation rejects missing fields', () => {
  const validation = validateRealApiReadinessReview({
    version: 1,
    reviewed_at: '2026-05-17',
    candidates: {
      reddit: {
        recommended_for_first_prototype: true,
      },
    },
  });

  assert.equal(validation.ok, false);
  assert.equal(validation.errors.some((error) => error.includes('missing readiness_score')), true);
});

test('recommended first prototype is reddit', async () => {
  const config = await loadRealApiReadinessReview();
  const recommended = getRecommendedFirstPrototype(config);

  assert.equal(recommended.platform_id, 'reddit');
  assert.equal(recommended.recommended_for_first_prototype, true);
  assert.equal(recommended.real_mode_available, false);
});

test('Bilibili is not recommended for first prototype', async () => {
  const config = await loadRealApiReadinessReview();
  const bilibili = getRealApiCandidate('bilibili', config);

  assert.equal(bilibili.recommended_for_first_prototype, false);
  assert.equal(bilibili.current_mode, 'contract_only');
  assert.equal(bilibili.real_mode_available, false);
});

test('review lists all expected candidates', async () => {
  const config = await loadRealApiReadinessReview();
  const ids = listRealApiCandidates(config).map((candidate) => candidate.platform_id).sort();

  assert.deepEqual(ids, [
    'bilibili',
    'generic_web',
    'reddit',
    'rss_sitemap',
    'tieba',
    'weibo',
    'zhihu',
  ]);
});

test('high-risk platforms remain real_mode_available=false in readiness config', async () => {
  for (const platform of ['bilibili', 'weibo', 'zhihu', 'tieba']) {
    const readiness = await getPlatformReadiness(platform);
    assert.equal(readiness.real_mode_available, false);
    assert.equal(readiness.real_mode_enabled, false);
    assert.equal(readiness.selectable_for_real, false);
  }
});

test('real API readiness review does not perform network calls', async () => {
  let calls = 0;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    const target = String(url);
    if (target.startsWith('http://127.0.0.1:') || target.startsWith('http://localhost:')) {
      return originalFetch(url, options);
    }
    calls += 1;
    throw new Error('network should not be used');
  };
  try {
    const config = await loadRealApiReadinessReview();
    assert.equal(getRecommendedFirstPrototype(config).platform_id, 'reddit');
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('GitHub Actions workflow remains absent', async () => {
  await assert.rejects(readFile('.github/workflows/ci.yml', 'utf8'), /ENOENT/);
});
