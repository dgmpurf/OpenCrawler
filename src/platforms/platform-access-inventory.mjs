import { readFile } from 'node:fs/promises';
import path from 'node:path';

const DEFAULT_INVENTORY_PATH = path.resolve('config', 'platform_access_inventory.json');
const REQUIRED_FIELDS = Object.freeze([
  'developer_access_status',
  'credential_status',
  'search_api_status',
  'detail_api_status',
  'comment_api_status',
  'creator_api_status',
  'requires_credentials',
  'requires_user_authorization',
  'real_mode_available',
  'real_mode_enabled',
  'risk_level',
  'blockers',
  'next_action',
  'notes',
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

function cloneInventoryRecord(platformId, record = {}) {
  return {
    platform_id: platformId,
    developer_access_status: String(record.developer_access_status || 'unknown'),
    credential_status: String(record.credential_status || 'unknown'),
    search_api_status: String(record.search_api_status || 'unknown'),
    detail_api_status: String(record.detail_api_status || 'unknown'),
    comment_api_status: String(record.comment_api_status || 'unknown'),
    creator_api_status: String(record.creator_api_status || 'unknown'),
    requires_credentials: record.requires_credentials === true,
    requires_user_authorization: record.requires_user_authorization,
    real_mode_available: record.real_mode_available === true,
    real_mode_enabled: record.real_mode_enabled === true,
    risk_level: String(record.risk_level || 'unknown'),
    blockers: Array.isArray(record.blockers) ? record.blockers.filter((item) => typeof item === 'string') : [],
    next_action: String(record.next_action || ''),
    notes: Array.isArray(record.notes) ? record.notes.filter((item) => typeof item === 'string') : [],
  };
}

function findInventoryEntry(config = {}, platformId = '') {
  const platforms = config?.platforms || {};
  for (const candidate of alternatePlatformIds(platformId)) {
    if (platforms[candidate]) {
      return [candidate, platforms[candidate]];
    }
  }
  return null;
}

export function validatePlatformAccessInventory(config = {}) {
  const errors = [];
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    return { ok: false, errors: ['inventory config must be an object'] };
  }
  if (config.version !== 1) {
    errors.push('version must be 1');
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
      errors.push(`${platformId}: access inventory record must be an object`);
      continue;
    }
    for (const field of REQUIRED_FIELDS) {
      if (!Object.prototype.hasOwnProperty.call(record, field)) {
        errors.push(`${platformId}: missing ${field}`);
      }
    }
    if (!Array.isArray(record.blockers)) {
      errors.push(`${platformId}: blockers must be an array`);
    }
    if (!Array.isArray(record.notes)) {
      errors.push(`${platformId}: notes must be an array`);
    }
    if (record.real_mode_enabled === true) {
      errors.push(`${platformId}: real_mode_enabled must remain false in access inventory`);
    }
  }

  return {
    ok: errors.length === 0,
    errors,
  };
}

export async function loadPlatformAccessInventory(inventoryPath = DEFAULT_INVENTORY_PATH) {
  const raw = await readFile(inventoryPath, 'utf8');
  const config = JSON.parse(raw);
  const validation = validatePlatformAccessInventory(config);
  if (!validation.ok) {
    const error = new Error(`Invalid platform access inventory config: ${validation.errors.join('; ')}`);
    error.code = 'INVALID_PLATFORM_ACCESS_INVENTORY';
    error.validation = validation;
    throw error;
  }
  return config;
}

export function listPlatformAccessInventory(config = {}) {
  return Object.entries(config.platforms || {}).map(([platformId, record]) => cloneInventoryRecord(platformId, record));
}

export function getPlatformAccessEntry(platformId, config = {}) {
  const entry = findInventoryEntry(config, platformId);
  if (!entry) {
    return null;
  }
  const [matchedId, record] = entry;
  return cloneInventoryRecord(matchedId, record);
}

export function mergeAccessInventoryIntoAdapterMetadata(adapterMetadata, config = {}) {
  if (Array.isArray(adapterMetadata)) {
    return adapterMetadata.map((entry) => mergeAccessInventoryIntoAdapterMetadata(entry, config));
  }
  if (!adapterMetadata || typeof adapterMetadata !== 'object') {
    return adapterMetadata;
  }
  const access = getPlatformAccessEntry(adapterMetadata.id, config);
  return {
    ...adapterMetadata,
    access_inventory: access,
  };
}

export const load_platform_access_inventory = loadPlatformAccessInventory;
export const list_platform_access_inventory = listPlatformAccessInventory;
export const get_platform_access_entry = getPlatformAccessEntry;
export const merge_access_inventory_into_adapter_metadata = mergeAccessInventoryIntoAdapterMetadata;
export const validate_platform_access_inventory = validatePlatformAccessInventory;
