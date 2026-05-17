import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  getBilibiliContractStatus,
  getBilibiliPlannedTasks,
  loadBilibiliOfficialApiContract,
  mergeBilibiliContractIntoReadiness,
  validateBilibiliOfficialApiContract,
} from '../src/platforms/bilibili_contract.mjs';
import { getPlatformReadiness } from '../src/platforms/readiness.mjs';
import { assertRealModeAllowed } from '../src/platforms/real-mode-guard.mjs';

test('Bilibili official API contract config loads as contract-only', async () => {
  const contract = await loadBilibiliOfficialApiContract();
  const validation = validateBilibiliOfficialApiContract(contract);

  assert.equal(validation.ok, true);
  assert.equal(contract.platform, 'bilibili');
  assert.equal(contract.status, 'contract_only');
  assert.equal(contract.real_mode_available, false);
  assert.equal(contract.real_mode_enabled, false);
  assert.equal(contract.selectable_for_real, false);
});

test('Bilibili official API contract planned tasks remain disabled', async () => {
  const contract = await loadBilibiliOfficialApiContract();

  assert.deepEqual(getBilibiliPlannedTasks(contract), ['search', 'detail', 'comments', 'creator']);
  for (const task of Object.values(contract.tasks)) {
    assert.equal(task.planned, true);
    assert.equal(task.implemented, false);
    assert.equal(task.enabled, false);
  }
});

test('Bilibili contract status exposes safe summary', async () => {
  const contract = await loadBilibiliOfficialApiContract();
  const status = getBilibiliContractStatus(contract);

  assert.equal(status.status, 'contract_only');
  assert.deepEqual(status.implemented_tasks, []);
  assert.deepEqual(status.enabled_tasks, []);
  assert.equal(status.requires_credentials, false);
  assert.equal(status.blockers.includes('official_api_not_implemented'), true);
});

test('Bilibili readiness includes official API contract metadata', async () => {
  const readiness = await getPlatformReadiness('bilibili');

  assert.equal(readiness.current_mode, 'mock');
  assert.equal(readiness.official_api_contract.status, 'contract_only');
  assert.deepEqual(readiness.official_api_contract.planned_tasks, ['search', 'detail', 'comments', 'creator']);
  assert.deepEqual(readiness.official_api_contract.implemented_tasks, []);
  assert.deepEqual(readiness.official_api_contract.enabled_tasks, []);
});

test('mergeBilibiliContractIntoReadiness leaves other platforms unchanged', async () => {
  const contract = await loadBilibiliOfficialApiContract();
  const readiness = mergeBilibiliContractIntoReadiness(
    {
      platform_id: 'reddit',
      current_mode: 'mock',
    },
    contract,
  );

  assert.equal(readiness.official_api_contract, undefined);
});

test('Bilibili real mode returns REAL_MODE_CONTRACT_ONLY', async () => {
  const readiness = await getPlatformReadiness('bilibili');
  const result = assertRealModeAllowed('bilibili', 'real', readiness, {
    real_mode_available: false,
    real_mode_enabled: false,
    selectable_for_real: false,
  });

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'REAL_MODE_CONTRACT_ONLY');
  assert.equal(result.error.metadata.platform, 'bilibili');
  assert.equal(result.error.metadata.real_mode_available, false);
});
