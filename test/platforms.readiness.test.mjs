import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  getPlatformReadiness,
  listPlatformReadiness,
  loadPlatformReadiness,
  mergeReadinessIntoAdapterMetadata,
  validatePlatformReadinessConfig,
} from '../src/platforms/readiness.mjs';
import { assertRealModeAllowed } from '../src/platforms/real-mode-guard.mjs';

test('platform readiness config loads and validates required fields', async () => {
  const config = await loadPlatformReadiness();
  const validation = validatePlatformReadinessConfig(config);

  assert.equal(validation.ok, true);
  assert.equal(config.version, 1);
  assert.equal(typeof config.platforms.bilibili, 'object');
});

test('platform readiness config rejects missing required fields', () => {
  const validation = validatePlatformReadinessConfig({
    version: 1,
    platforms: {
      bilibili: {
        current_mode: 'mock',
      },
    },
  });

  assert.equal(validation.ok, false);
  assert.equal(validation.errors.some((error) => error.includes('missing mock_available')), true);
});

test('platform readiness lookup exposes Bilibili blocked mock state', async () => {
  const readiness = await getPlatformReadiness('bilibili');

  assert.equal(readiness.current_mode, 'mock');
  assert.equal(readiness.risk_level, 'high');
  assert.equal(readiness.mock_available, true);
  assert.equal(readiness.real_mode_available, false);
  assert.equal(readiness.real_mode_enabled, false);
  assert.equal(readiness.selectable_for_real, false);
  assert.equal(readiness.official_api_candidate, true);
  assert.equal(readiness.blockers.includes('official_api_not_implemented'), true);
});

test('platform readiness supports adapter id aliases', async () => {
  const readiness = await getPlatformReadiness('the-paper');

  assert.equal(readiness.platform_id, 'the_paper');
  assert.equal(readiness.current_mode, 'public_safe');
});

test('listPlatformReadiness returns all configured platforms', async () => {
  const platforms = await listPlatformReadiness();
  const ids = platforms.map((platform) => platform.platform_id).sort();

  assert.deepEqual(ids, [
    '36kr',
    'bilibili',
    'caixin_public',
    'generic_web',
    'huxiu',
    'jiemian',
    'reddit',
    'sina_news',
    'the_paper',
    'tieba',
    'weibo',
    'zhihu',
  ]);
});

test('mergeReadinessIntoAdapterMetadata adds readiness without breaking existing fields', async () => {
  const config = await loadPlatformReadiness();
  const adapter = mergeReadinessIntoAdapterMetadata(
    {
      id: 'bilibili',
      display_name: 'Bilibili',
      mode: 'mock',
      real_mode_available: false,
    },
    config,
  );

  assert.equal(adapter.id, 'bilibili');
  assert.equal(adapter.display_name, 'Bilibili');
  assert.equal(adapter.readiness.current_mode, 'mock');
  assert.equal(adapter.readiness.real_mode_available, false);
});

test('real mode guard allows mock mode for mock platforms', async () => {
  const readiness = await getPlatformReadiness('bilibili');
  const result = assertRealModeAllowed('bilibili', 'mock', readiness, {
    capabilities: {
      mock: true,
    },
  });

  assert.equal(result.ok, true);
});

for (const platform of ['bilibili', 'zhihu', 'tieba', 'reddit']) {
  test(`real mode guard blocks ${platform} real mode`, async () => {
    const readiness = await getPlatformReadiness(platform);
    const result = assertRealModeAllowed(platform, 'real', readiness, {
      real_mode_available: false,
      real_mode_enabled: false,
      selectable_for_real: false,
      capabilities: {
        mock: true,
      },
    });

    assert.equal(result.ok, false);
    assert.equal(result.error.code.startsWith('REAL_MODE_'), true);
  });
}
