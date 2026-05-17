function normalizeMode(value) {
  return typeof value === 'string' && value.trim() ? value.trim().toLowerCase() : 'mock';
}

function readinessValue(readiness = {}, key, fallback) {
  if (readiness && Object.prototype.hasOwnProperty.call(readiness, key)) {
    return readiness[key];
  }
  return fallback;
}

function adapterRealValue(adapterMetadata = {}, snakeKey, camelKey) {
  if (!adapterMetadata || typeof adapterMetadata !== 'object') {
    return false;
  }
  if (Object.prototype.hasOwnProperty.call(adapterMetadata, snakeKey)) {
    return adapterMetadata[snakeKey] === true;
  }
  if (adapterMetadata.capabilities && Object.prototype.hasOwnProperty.call(adapterMetadata.capabilities, camelKey)) {
    return adapterMetadata.capabilities[camelKey] === true;
  }
  return false;
}

export function buildRealModeBlockedError(platformId, reason) {
  const normalizedReason = reason || 'REAL_MODE_NOT_AVAILABLE';
  const messages = {
    REAL_MODE_CONTRACT_ONLY: 'Bilibili official API mode is contract-only and not implemented.',
    REAL_MODE_DISABLED: 'Real mode is disabled for this platform.',
    REAL_MODE_NOT_AVAILABLE: 'Real mode is not available for this platform.',
    REAL_MODE_CONFIG_ERROR: 'Real mode is blocked by missing or unsafe configuration.',
    REAL_MODE_REVIEW_REQUIRED: 'Real mode requires an explicit safety review before use.',
  };
  const error = {
    code: normalizedReason,
    message:
      normalizedReason === 'REAL_MODE_CONTRACT_ONLY'
        ? messages.REAL_MODE_CONTRACT_ONLY
        : `${messages[normalizedReason] || messages.REAL_MODE_NOT_AVAILABLE} Platform: ${platformId || 'unknown'}.`,
    platform: platformId || '',
    reason: normalizedReason,
  };
  if (normalizedReason === 'REAL_MODE_CONTRACT_ONLY') {
    error.metadata = {
      platform: platformId || '',
      real_mode_available: false,
      official_api_planned: true,
      next_action: 'complete official API safety review and implementation',
    };
  }
  return error;
}

export function assertRealModeAllowed(platformId, requestedMode = 'mock', readiness = null, adapterMetadata = {}) {
  const mode = normalizeMode(requestedMode);
  const mockAvailable =
    readinessValue(readiness, 'mock_available', false) === true ||
    adapterMetadata?.capabilities?.mock === true ||
    adapterMetadata?.capabilities?.mock_available === true;

  if (mode === 'mock') {
    if (mockAvailable) {
      return {
        ok: true,
        mode,
      };
    }
    return {
      ok: false,
      error: buildRealModeBlockedError(platformId, 'REAL_MODE_NOT_AVAILABLE'),
    };
  }

  if (mode !== 'real') {
    return {
      ok: false,
      error: buildRealModeBlockedError(platformId, 'REAL_MODE_NOT_AVAILABLE'),
    };
  }

  const blockers = Array.isArray(readiness?.blockers) ? readiness.blockers : [];
  if (platformId === 'bilibili' && readiness?.official_api_contract?.status === 'contract_only') {
    return {
      ok: false,
      error: buildRealModeBlockedError(platformId, 'REAL_MODE_CONTRACT_ONLY'),
    };
  }
  const realModeAvailable =
    readinessValue(readiness, 'real_mode_available', adapterRealValue(adapterMetadata, 'real_mode_available', 'realModeAvailable')) === true;
  const realModeEnabled =
    readinessValue(readiness, 'real_mode_enabled', adapterRealValue(adapterMetadata, 'real_mode_enabled', 'realModeEnabled')) === true;
  const selectableForReal =
    readinessValue(readiness, 'selectable_for_real', adapterMetadata?.selectable_for_real === true) === true;

  if (!realModeAvailable) {
    return {
      ok: false,
      error: buildRealModeBlockedError(platformId, 'REAL_MODE_NOT_AVAILABLE'),
    };
  }
  if (!realModeEnabled) {
    return {
      ok: false,
      error: buildRealModeBlockedError(platformId, 'REAL_MODE_DISABLED'),
    };
  }
  if (blockers.some((blocker) => String(blocker).includes('credentials') || String(blocker).includes('config'))) {
    return {
      ok: false,
      error: buildRealModeBlockedError(platformId, 'REAL_MODE_CONFIG_ERROR'),
    };
  }
  if (!selectableForReal || blockers.length > 0) {
    return {
      ok: false,
      error: buildRealModeBlockedError(platformId, 'REAL_MODE_REVIEW_REQUIRED'),
    };
  }

  return {
    ok: true,
    mode,
  };
}

export const assert_real_mode_allowed = assertRealModeAllowed;
export const build_real_mode_blocked_error = buildRealModeBlockedError;
