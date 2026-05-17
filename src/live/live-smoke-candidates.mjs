import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { normalizeAndValidateUrl } from '../core/security.mjs';

const HIGH_RISK_PLATFORM_IDS = Object.freeze(['bilibili', 'weibo', 'zhihu', 'tieba']);
const DEFAULT_CONFIG_PATH = 'config/live_smoke_candidates.json';

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function normalizeAdapterId(value) {
  return String(value || '').trim();
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function dangerousCandidateFlags(candidate = {}) {
  const safety = isPlainObject(candidate.safety) ? candidate.safety : {};
  const checks = [
    ['requires_credentials', candidate.requires_credentials === true || candidate.requiresCredentials === true],
    ['login', candidate.login === true || candidate.uses_login === true || safety.no_login === false],
    ['cookies', candidate.cookies === true || candidate.uses_cookies === true || safety.no_cookies === false],
    ['proxy', candidate.proxy === true || candidate.uses_proxy === true || safety.no_proxy_rotation === false],
    ['captcha', candidate.captcha === true || candidate.uses_captcha === true || safety.no_captcha_bypass === false],
    ['stealth', candidate.stealth === true || candidate.uses_stealth === true || safety.no_stealth === false],
    ['browser_profile', candidate.browser_profile === true || candidate.uses_browser_profile === true],
  ];
  return checks.filter(([, active]) => active).map(([name]) => name);
}

function validateCandidate(id, candidate) {
  const errors = [];
  const warnings = [];
  const adapterId = normalizeAdapterId(candidate?.adapter_id || id);
  const sampleUrls = asArray(candidate?.sample_urls);
  const safeUrls = [];
  const blockedUrls = [];
  const dangerousFields = dangerousCandidateFlags(candidate);

  if (!adapterId) {
    errors.push(`${id} missing adapter_id.`);
  }
  if (HIGH_RISK_PLATFORM_IDS.includes(adapterId)) {
    errors.push(`${adapterId} cannot be a live smoke candidate.`);
  }
  if (candidate?.enabled === true) {
    warnings.push(`${adapterId} is marked enabled in config, but live smoke still requires OPENCRAWLER_LIVE_TEST=1.`);
  }

  for (const url of sampleUrls) {
    try {
      safeUrls.push(normalizeAndValidateUrl(url));
    } catch (error) {
      blockedUrls.push({ url: String(url || ''), reason: error.message });
    }
  }

  if (blockedUrls.length > 0) {
    errors.push(`${adapterId} contains unsafe sample URL candidates.`);
  }
  if (dangerousFields.length > 0) {
    errors.push(`${adapterId} contains disallowed live smoke fields: ${dangerousFields.join(', ')}.`);
  }

  return {
    errors,
    warnings,
    candidate: {
      enabled: candidate?.enabled === true,
      adapter_id: adapterId,
      risk_level: String(candidate?.risk_level || 'medium'),
      sample_urls: safeUrls,
      blocked_urls: blockedUrls,
      checks: asArray(candidate?.checks).filter((item) => typeof item === 'string' && item.trim()),
      notes: asArray(candidate?.notes).filter((item) => typeof item === 'string'),
      manual_required: safeUrls.length === 0,
      requires_credentials: candidate?.requires_credentials === true || candidate?.requiresCredentials === true,
      dangerous_fields: dangerousFields,
      safety: isPlainObject(candidate?.safety) ? { ...candidate.safety } : {},
    },
  };
}

export function validateLiveSmokeCandidateConfig(config) {
  const errors = [];
  const warnings = [];
  const candidates = {};

  if (!isPlainObject(config)) {
    return { ok: false, errors: ['Config must be an object.'], warnings: [], candidates: {} };
  }
  if (config.version !== 1) {
    errors.push('version must be 1.');
  }
  if (config.enabled_by_default !== false) {
    errors.push('enabled_by_default must be false.');
  }
  if (config.requires_env !== 'OPENCRAWLER_LIVE_TEST=1') {
    errors.push('requires_env must be OPENCRAWLER_LIVE_TEST=1.');
  }
  if (!Number.isInteger(config.max_urls_per_run) || config.max_urls_per_run < 1 || config.max_urls_per_run > 10) {
    errors.push('max_urls_per_run must be an integer from 1 to 10.');
  }
  if (!isPlainObject(config.candidates)) {
    errors.push('candidates must be an object.');
  }

  for (const [id, candidate] of Object.entries(config.candidates || {})) {
    const result = validateCandidate(id, candidate);
    candidates[id] = result.candidate;
    errors.push(...result.errors);
    warnings.push(...result.warnings);
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    candidates,
  };
}

export async function loadLiveSmokeCandidates(configPath = DEFAULT_CONFIG_PATH) {
  const fullPath = path.resolve(process.cwd(), configPath || DEFAULT_CONFIG_PATH);
  const parsed = JSON.parse(await readFile(fullPath, 'utf8'));
  const validation = validateLiveSmokeCandidateConfig(parsed);
  if (!validation.ok) {
    const error = new Error(`Invalid live smoke candidate config: ${validation.errors.join('; ')}`);
    error.code = 'INVALID_LIVE_SMOKE_CANDIDATES';
    error.validation = validation;
    throw error;
  }
  return {
    ...parsed,
    candidates: validation.candidates,
    warnings: validation.warnings,
  };
}

export function isLiveSmokeEnabled(env = process.env) {
  return String(env?.OPENCRAWLER_LIVE_TEST || '') === '1';
}

export function listLiveSmokeCandidates(config) {
  return Object.entries(config?.candidates || {}).map(([id, candidate]) => ({
    id,
    ...candidate,
  }));
}

export function getLiveSmokeCandidate(adapterId, config) {
  const id = normalizeAdapterId(adapterId);
  const candidate = config?.candidates?.[id];
  return candidate ? { id, ...candidate } : null;
}

export function buildLiveSmokePlan(input = {}, config, env = process.env) {
  const enabled = isLiveSmokeEnabled(env);
  const maxFromConfig = Number.isInteger(config?.max_urls_per_run) ? config.max_urls_per_run : 3;
  const maxUrls = Math.max(1, Math.min(Number.parseInt(input.max_urls ?? input.maxUrls ?? maxFromConfig, 10) || maxFromConfig, maxFromConfig));
  const requestedIds = asArray(input.adapter_ids || input.adapterIds).map(normalizeAdapterId).filter(Boolean);
  const allCandidates = listLiveSmokeCandidates(config);
  const selected = requestedIds.length > 0
    ? requestedIds.map((id) => getLiveSmokeCandidate(id, config)).filter(Boolean)
    : allCandidates;

  const missing = requestedIds.filter((id) => !getLiveSmokeCandidate(id, config));
  const plan = selected.map((candidate) => {
    const sampleUrls = asArray(candidate.sample_urls).slice(0, maxUrls);
    return {
      adapter_id: candidate.adapter_id,
      risk_level: candidate.risk_level,
      checks: candidate.checks,
      sample_urls: sampleUrls,
      manual_required: candidate.manual_required || sampleUrls.length === 0,
      will_run: enabled && candidate.enabled === true && sampleUrls.length > 0,
      reason: enabled
        ? candidate.enabled === true
          ? sampleUrls.length > 0
            ? 'Candidate is enabled and has safe sample URLs.'
            : 'Candidate requires a manual public URL override.'
          : 'Candidate is disabled in config.'
        : 'OPENCRAWLER_LIVE_TEST is not enabled',
    };
  });

  return {
    ok: missing.length === 0,
    enabled,
    will_run: enabled && plan.some((entry) => entry.will_run),
    reason: enabled ? 'OPENCRAWLER_LIVE_TEST is enabled' : 'OPENCRAWLER_LIVE_TEST is not enabled',
    missing,
    plan,
  };
}
