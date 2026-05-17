import { readFile } from 'node:fs/promises';
import path from 'node:path';

const DEFAULT_CONTRACT_PATH = path.resolve('config', 'bilibili_official_api_contract.json');
const TASKS = ['search', 'detail', 'comments', 'creator'];

function cloneContract(contract = {}) {
  return JSON.parse(JSON.stringify(contract));
}

function normalizeTaskNames(tasks = {}, field) {
  return TASKS.filter((task) => tasks?.[task]?.[field] === true);
}

export function validateBilibiliOfficialApiContract(contract = {}) {
  const errors = [];
  if (!contract || typeof contract !== 'object' || Array.isArray(contract)) {
    return { ok: false, errors: ['contract must be an object'] };
  }
  if (contract.version !== 1) {
    errors.push('version must be 1');
  }
  if (contract.platform !== 'bilibili') {
    errors.push('platform must be bilibili');
  }
  if (contract.status !== 'contract_only') {
    errors.push('status must remain contract_only');
  }
  for (const field of ['real_mode_available', 'real_mode_enabled', 'selectable_for_real']) {
    if (contract[field] !== false) {
      errors.push(`${field} must be false`);
    }
  }
  if (contract.official_api_planned !== true) {
    errors.push('official_api_planned must be true');
  }
  if (contract.requires_credentials !== false) {
    errors.push('requires_credentials must be false while contract-only');
  }
  for (const task of TASKS) {
    const taskConfig = contract.tasks?.[task];
    if (!taskConfig) {
      errors.push(`missing task ${task}`);
      continue;
    }
    if (taskConfig.planned !== true || taskConfig.implemented !== false || taskConfig.enabled !== false) {
      errors.push(`${task} must be planned=true implemented=false enabled=false`);
    }
  }
  for (const field of ['no_login', 'no_cookies', 'no_qr_login', 'no_captcha_bypass', 'no_proxy_rotation', 'no_anti_bot_evasion', 'no_private_data']) {
    if (contract.safety?.[field] !== true) {
      errors.push(`safety.${field} must be true`);
    }
  }
  if (!Array.isArray(contract.blockers) || contract.blockers.length === 0) {
    errors.push('blockers must be a non-empty array');
  }
  return {
    ok: errors.length === 0,
    errors,
  };
}

export async function loadBilibiliOfficialApiContract(configPath = DEFAULT_CONTRACT_PATH) {
  const raw = await readFile(configPath, 'utf8');
  const contract = JSON.parse(raw.replace(/^\uFEFF/, ''));
  const validation = validateBilibiliOfficialApiContract(contract);
  if (!validation.ok) {
    throw new Error(`Invalid Bilibili official API contract: ${validation.errors.join('; ')}`);
  }
  return contract;
}

export function getBilibiliPlannedTasks(contract = {}) {
  return normalizeTaskNames(contract.tasks, 'planned');
}

export function getBilibiliContractStatus(contract = {}) {
  return {
    platform: contract.platform || 'bilibili',
    status: contract.status || 'contract_only',
    real_mode_available: contract.real_mode_available === true,
    real_mode_enabled: contract.real_mode_enabled === true,
    selectable_for_real: contract.selectable_for_real === true,
    official_api_planned: contract.official_api_planned === true,
    requires_credentials: contract.requires_credentials === true,
    planned_tasks: getBilibiliPlannedTasks(contract),
    implemented_tasks: normalizeTaskNames(contract.tasks, 'implemented'),
    enabled_tasks: normalizeTaskNames(contract.tasks, 'enabled'),
    blockers: Array.isArray(contract.blockers) ? [...contract.blockers] : [],
  };
}

export function mergeBilibiliContractIntoReadiness(readiness, contract = null) {
  if (!readiness || typeof readiness !== 'object') {
    return readiness;
  }
  const platformId = readiness.platform_id || readiness.id || '';
  if (platformId !== 'bilibili') {
    return readiness;
  }
  const effectiveContract = contract || {};
  return {
    ...readiness,
    official_api_contract: {
      status: effectiveContract.status || 'contract_only',
      planned_tasks: getBilibiliPlannedTasks(effectiveContract),
      implemented_tasks: normalizeTaskNames(effectiveContract.tasks, 'implemented'),
      enabled_tasks: normalizeTaskNames(effectiveContract.tasks, 'enabled'),
      blockers: Array.isArray(effectiveContract.blockers) ? [...effectiveContract.blockers] : [],
    },
  };
}

export function cloneBilibiliOfficialApiContract(contract = {}) {
  return cloneContract(contract);
}

export const load_bilibili_official_api_contract = loadBilibiliOfficialApiContract;
export const get_bilibili_planned_tasks = getBilibiliPlannedTasks;
export const get_bilibili_contract_status = getBilibiliContractStatus;
export const merge_bilibili_contract_into_readiness = mergeBilibiliContractIntoReadiness;
