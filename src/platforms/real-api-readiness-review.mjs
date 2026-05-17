import { readFile } from 'node:fs/promises';
import path from 'node:path';

const DEFAULT_REVIEW_PATH = path.resolve('config', 'real_api_readiness_review.json');
const REQUIRED_CANDIDATE_FIELDS = Object.freeze([
  'recommended_for_first_prototype',
  'readiness_score',
  'risk_level',
  'current_mode',
  'real_mode_available',
  'recommended_next_action',
  'blockers',
  'scores',
]);
const REQUIRED_SCORE_FIELDS = Object.freeze([
  'official_api_availability',
  'public_safe_access_path',
  'requires_credentials',
  'login_cookie_requirement',
  'captcha_risk',
  'rate_limit_clarity',
  'tos_api_policy_clarity',
  'data_sensitivity',
  'implementation_complexity',
  'testability_with_mocks',
  'live_smoke_safety',
  'business_value',
]);

function normalizePlatformId(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function cloneCandidate(platformId, candidate = {}) {
  return {
    platform_id: platformId,
    recommended_for_first_prototype: candidate.recommended_for_first_prototype === true,
    readiness_score: Number(candidate.readiness_score) || 0,
    risk_level: String(candidate.risk_level || 'unknown'),
    current_mode: String(candidate.current_mode || ''),
    real_mode_available: candidate.real_mode_available === true,
    recommended_next_action: String(candidate.recommended_next_action || ''),
    blockers: Array.isArray(candidate.blockers) ? candidate.blockers.filter((item) => typeof item === 'string') : [],
    scores: { ...(candidate.scores || {}) },
  };
}

export function validateRealApiReadinessReview(config = {}) {
  const errors = [];
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    return { ok: false, errors: ['review config must be an object'] };
  }
  if (config.version !== 1) {
    errors.push('version must be 1');
  }
  if (typeof config.reviewed_at !== 'string' || !config.reviewed_at) {
    errors.push('reviewed_at is required');
  }
  if (!config.candidates || typeof config.candidates !== 'object' || Array.isArray(config.candidates)) {
    errors.push('candidates must be an object');
    return { ok: false, errors };
  }

  for (const [platformId, candidate] of Object.entries(config.candidates)) {
    if (!normalizePlatformId(platformId)) {
      errors.push('candidate platform id must be non-empty');
      continue;
    }
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
      errors.push(`${platformId}: candidate must be an object`);
      continue;
    }
    for (const field of REQUIRED_CANDIDATE_FIELDS) {
      if (!Object.prototype.hasOwnProperty.call(candidate, field)) {
        errors.push(`${platformId}: missing ${field}`);
      }
    }
    if (!Array.isArray(candidate.blockers)) {
      errors.push(`${platformId}: blockers must be an array`);
    }
    if (!candidate.scores || typeof candidate.scores !== 'object' || Array.isArray(candidate.scores)) {
      errors.push(`${platformId}: scores must be an object`);
      continue;
    }
    for (const field of REQUIRED_SCORE_FIELDS) {
      const score = candidate.scores[field];
      if (!Number.isInteger(score) || score < 0 || score > 3) {
        errors.push(`${platformId}: score ${field} must be an integer from 0 to 3`);
      }
    }
  }

  const recommended = Object.entries(config.candidates)
    .filter(([, candidate]) => candidate?.recommended_for_first_prototype === true)
    .map(([platformId]) => platformId);
  if (recommended.length !== 1) {
    errors.push('exactly one candidate must be recommended_for_first_prototype');
  }
  if (config.candidates.bilibili?.recommended_for_first_prototype === true) {
    errors.push('bilibili must not be recommended for first prototype');
  }

  return {
    ok: errors.length === 0,
    errors,
  };
}

export async function loadRealApiReadinessReview(reviewPath = DEFAULT_REVIEW_PATH) {
  const raw = await readFile(reviewPath, 'utf8');
  const config = JSON.parse(raw);
  const validation = validateRealApiReadinessReview(config);
  if (!validation.ok) {
    const error = new Error(`Invalid real API readiness review config: ${validation.errors.join('; ')}`);
    error.code = 'INVALID_REAL_API_READINESS_REVIEW';
    error.validation = validation;
    throw error;
  }
  return config;
}

export function listRealApiCandidates(config = {}) {
  return Object.entries(config.candidates || {}).map(([platformId, candidate]) => cloneCandidate(platformId, candidate));
}

export function getRealApiCandidate(platformId, config = {}) {
  const normalized = normalizePlatformId(platformId);
  const candidate = config.candidates?.[normalized];
  return candidate ? cloneCandidate(normalized, candidate) : null;
}

export function getRecommendedFirstPrototype(config = {}) {
  return listRealApiCandidates(config).find((candidate) => candidate.recommended_for_first_prototype) || null;
}

export const load_real_api_readiness_review = loadRealApiReadinessReview;
export const list_real_api_candidates = listRealApiCandidates;
export const get_real_api_candidate = getRealApiCandidate;
export const get_recommended_first_prototype = getRecommendedFirstPrototype;
export const validate_real_api_readiness_review = validateRealApiReadinessReview;
