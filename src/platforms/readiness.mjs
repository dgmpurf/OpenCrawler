import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { loadBilibiliOfficialApiContract, mergeBilibiliContractIntoReadiness } from './bilibili_contract.mjs';

const DEFAULT_READINESS_PATH = path.resolve('config', 'platform_readiness.json');
const REQUIRED_FIELDS = [
  'current_mode',
  'mock_available',
  'public_safe_candidate',
  'official_api_candidate',
  'real_mode_available',
  'real_mode_enabled',
  'selectable_for_real',
  'requires_credentials',
  'risk_level',
  'blockers',
  'next_action',
];

const VALID_MODES = new Set([
  'mock',
  'public_safe',
  'official_api_planned',
  'official_api_ready',
  'real_disabled',
  'real_blocked_config_error',
  'deprecated',
]);

function normalizePlatformId(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function alternatePlatformIds(value) {
  const id = normalizePlatformId(value);
  if (!id) {
    return [];
  }
  const out = [id];
  if (id.includes('-')) {
    out.push(id.replaceAll('-', '_'));
  }
  if (id.includes('_')) {
    out.push(id.replaceAll('_', '-'));
  }
  return [...new Set(out)];
}

function cloneReadinessRecord(platformId, record = {}, config = {}) {
  const base = {
    platform_id: platformId,
    current_mode: record.current_mode || 'mock',
    mock_available: record.mock_available === true,
    public_safe_candidate: record.public_safe_candidate,
    official_api_candidate: record.official_api_candidate,
    real_mode_available: record.real_mode_available === true,
    real_mode_enabled: record.real_mode_enabled === true,
    selectable_for_real: record.selectable_for_real === true,
    requires_credentials: record.requires_credentials === true,
    risk_level: typeof record.risk_level === 'string' ? record.risk_level : 'unknown',
    blockers: Array.isArray(record.blockers) ? record.blockers.filter((item) => typeof item === 'string') : [],
    next_action: typeof record.next_action === 'string' ? record.next_action : '',
  };
  return mergeBilibiliContractIntoReadiness(base, config?.official_api_contracts?.bilibili);
}

function findReadinessEntry(config = {}, platformId = '') {
  const platforms = config?.platforms || {};
  for (const candidate of alternatePlatformIds(platformId)) {
    if (platforms[candidate]) {
      return [candidate, platforms[candidate]];
    }
  }
  return null;
}

export async function loadPlatformReadiness(configPath = DEFAULT_READINESS_PATH) {
  const raw = await readFile(configPath, 'utf8');
  const config = JSON.parse(raw);
  if (!config.official_api_contracts?.bilibili) {
    config.official_api_contracts = {
      ...(config.official_api_contracts || {}),
      bilibili: await loadBilibiliOfficialApiContract(),
    };
  }
  const validated = validatePlatformReadinessConfig(config);
  if (!validated.ok) {
    throw new Error(`Invalid platform readiness config: ${validated.errors.join('; ')}`);
  }
  return config;
}

export function validatePlatformReadinessConfig(config = {}) {
  const errors = [];
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    return { ok: false, errors: ['config must be an object'] };
  }
  if (config.version === undefined) {
    errors.push('version is required');
  }
  if (!config.platforms || typeof config.platforms !== 'object' || Array.isArray(config.platforms)) {
    errors.push('platforms must be an object');
    return { ok: false, errors };
  }

  for (const [platformId, record] of Object.entries(config.platforms)) {
    if (!normalizePlatformId(platformId)) {
      errors.push('platform id must be non-empty');
      continue;
    }
    if (!record || typeof record !== 'object' || Array.isArray(record)) {
      errors.push(`${platformId}: readiness record must be an object`);
      continue;
    }
    for (const field of REQUIRED_FIELDS) {
      if (!Object.prototype.hasOwnProperty.call(record, field)) {
        errors.push(`${platformId}: missing ${field}`);
      }
    }
    if (record.current_mode && !VALID_MODES.has(record.current_mode)) {
      errors.push(`${platformId}: invalid current_mode ${record.current_mode}`);
    }
    if (!Array.isArray(record.blockers)) {
      errors.push(`${platformId}: blockers must be an array`);
    }
  }

  return {
    ok: errors.length === 0,
    errors,
  };
}

export async function getPlatformReadiness(platformId, options = {}) {
  const config = options.config || await loadPlatformReadiness(options.configPath);
  const entry = findReadinessEntry(config, platformId);
  if (!entry) {
    return null;
  }
  const [matchedId, record] = entry;
  return cloneReadinessRecord(matchedId, record, config);
}

export async function listPlatformReadiness(options = {}) {
  const config = options.config || await loadPlatformReadiness(options.configPath);
  return Object.entries(config.platforms || {}).map(([platformId, record]) => cloneReadinessRecord(platformId, record, config));
}

export function mergeReadinessIntoAdapterMetadata(adapterMetadata, config = {}) {
  if (Array.isArray(adapterMetadata)) {
    return adapterMetadata.map((entry) => mergeReadinessIntoAdapterMetadata(entry, config));
  }
  if (!adapterMetadata || typeof adapterMetadata !== 'object') {
    return adapterMetadata;
  }
  const entry = findReadinessEntry(config, adapterMetadata.id);
  if (!entry) {
    return {
      ...adapterMetadata,
      readiness: null,
    };
  }
  const [platformId, record] = entry;
  return {
    ...adapterMetadata,
    readiness: cloneReadinessRecord(platformId, record, config),
  };
}

export const load_platform_readiness = loadPlatformReadiness;
export const get_platform_readiness = getPlatformReadiness;
export const list_platform_readiness = listPlatformReadiness;
export const merge_readiness_into_adapter_metadata = mergeReadinessIntoAdapterMetadata;
export const validate_platform_readiness_config = validatePlatformReadinessConfig;
