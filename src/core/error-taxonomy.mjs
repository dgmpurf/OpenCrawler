const ERROR_DEFINITIONS = {
  unsafe_url: {
    category: 'safety',
    severity: 'error',
    retryable: false,
    user_message: 'The URL is not allowed.',
    debug_message: 'URL failed the public HTTP safety checks.',
  },
  private_network_blocked: {
    category: 'safety',
    severity: 'error',
    retryable: false,
    user_message: 'Private, local, or internal network access is blocked.',
    debug_message: 'The target hostname resolved to a blocked private or local network target.',
  },
  invalid_url: {
    category: 'safety',
    severity: 'error',
    retryable: false,
    user_message: 'The URL is invalid.',
    debug_message: 'URL parsing failed.',
  },
  robots_disallowed: {
    category: 'policy',
    severity: 'warning',
    retryable: false,
    user_message: 'Robots policy disallowed this URL.',
    debug_message: 'The URL was blocked by robots.txt policy.',
  },
  timeout: {
    category: 'network',
    severity: 'error',
    retryable: true,
    user_message: 'The request timed out.',
    debug_message: 'The fetch timed out before a response completed.',
  },
  dns_error: {
    category: 'network',
    severity: 'error',
    retryable: true,
    user_message: 'The hostname could not be resolved.',
    debug_message: 'DNS lookup failed.',
  },
  connection_error: {
    category: 'network',
    severity: 'error',
    retryable: true,
    user_message: 'The network connection failed.',
    debug_message: 'The request failed before receiving a usable response.',
  },
  tls_error: {
    category: 'network',
    severity: 'error',
    retryable: true,
    user_message: 'The TLS connection failed.',
    debug_message: 'TLS or certificate validation failed.',
  },
  http_4xx: {
    category: 'http',
    severity: 'warning',
    retryable: false,
    user_message: 'The server rejected the request.',
    debug_message: 'The server returned a non-retryable 4xx response.',
  },
  http_5xx: {
    category: 'http',
    severity: 'error',
    retryable: true,
    user_message: 'The server returned an error.',
    debug_message: 'The server returned a retryable 5xx response.',
  },
  rate_limited: {
    category: 'policy',
    severity: 'warning',
    retryable: true,
    user_message: 'The server rate limited the request.',
    debug_message: 'The response indicates the crawler should slow down or retry later.',
  },
  retry_exhausted: {
    category: 'policy',
    severity: 'error',
    retryable: false,
    user_message: 'Retry attempts were exhausted.',
    debug_message: 'The request remained unsuccessful after the configured retry attempts.',
  },
  host_cooldown: {
    category: 'policy',
    severity: 'warning',
    retryable: true,
    user_message: 'The host is temporarily cooling down after repeated failures.',
    debug_message: 'Host failure cooldown prevented another immediate request.',
  },
  unsupported_content_type: {
    category: 'parse',
    severity: 'warning',
    retryable: false,
    user_message: 'The response content type is not supported.',
    debug_message: 'The fetch response did not contain supported HTML, XHTML, or text content.',
  },
  parse_error: {
    category: 'parse',
    severity: 'error',
    retryable: false,
    user_message: 'The content could not be parsed.',
    debug_message: 'Parser failed while processing the fetched content.',
  },
  empty_content: {
    category: 'parse',
    severity: 'warning',
    retryable: false,
    user_message: 'No useful content was found.',
    debug_message: 'Extraction produced empty content.',
  },
  extraction_low_quality: {
    category: 'parse',
    severity: 'warning',
    retryable: false,
    user_message: 'Extraction quality was low.',
    debug_message: 'The extracted article did not meet the expected quality threshold.',
  },
  adapter_not_found: {
    category: 'adapter',
    severity: 'error',
    retryable: false,
    user_message: 'No adapter matched this URL.',
    debug_message: 'Adapter registry could not select a matching adapter.',
  },
  adapter_unsupported_task: {
    category: 'adapter',
    severity: 'error',
    retryable: false,
    user_message: 'The selected adapter does not support this task.',
    debug_message: 'The requested task is not in the adapter capability set.',
  },
  duplicate_url: {
    category: 'dedup',
    severity: 'info',
    retryable: false,
    user_message: 'The URL was skipped as a duplicate.',
    debug_message: 'The normalized URL had already been seen.',
  },
  duplicate_content: {
    category: 'dedup',
    severity: 'info',
    retryable: false,
    user_message: 'Duplicate content was detected.',
    debug_message: 'The content fingerprint matched another item.',
  },
  cache_error: {
    category: 'cache',
    severity: 'warning',
    retryable: false,
    user_message: 'The local cache could not be used.',
    debug_message: 'A cache read or write operation failed.',
  },
  renderer_unavailable: {
    category: 'render',
    severity: 'warning',
    retryable: false,
    user_message: 'Browser rendering is unavailable.',
    debug_message: 'The optional browser renderer is not installed or not available.',
  },
  browser_render_failed: {
    category: 'render',
    severity: 'error',
    retryable: true,
    user_message: 'Browser rendering failed.',
    debug_message: 'The optional public-page browser renderer failed.',
  },
  unknown: {
    category: 'unknown',
    severity: 'error',
    retryable: false,
    user_message: 'An unknown error occurred.',
    debug_message: 'No specific taxonomy rule matched this error.',
  },
};

const SENSITIVE_KEY_PATTERN = /authorization|cookie|token|secret|password|credential|api[-_]?key|proxy/i;

function statusToCode(status) {
  const value = Number(status);
  if (!Number.isFinite(value) || value <= 0) {
    return '';
  }
  if (value === 408) {
    return 'timeout';
  }
  if (value === 429) {
    return 'rate_limited';
  }
  if (value >= 400 && value < 500) {
    return 'http_4xx';
  }
  if (value >= 500 && value < 600) {
    return 'http_5xx';
  }
  return '';
}

function messageToCode(message = '') {
  const text = String(message || '').toLowerCase();
  if (!text) {
    return '';
  }
  if (text.includes('local, private, or internal') || text.includes('private network')) {
    return 'private_network_blocked';
  }
  if (text.includes('unsafe url protocol') || text.includes('unsafe url hostname')) {
    return 'unsafe_url';
  }
  if (text.includes('invalid url')) {
    return 'invalid_url';
  }
  if (text.includes('unsupported content-type')) {
    return 'unsupported_content_type';
  }
  if (text.includes('robots')) {
    return 'robots_disallowed';
  }
  if (text.includes('timeout') || text.includes('timed out') || text.includes('abort')) {
    return 'timeout';
  }
  if (text.includes('enotfound') || text.includes('dns')) {
    return 'dns_error';
  }
  if (text.includes('certificate') || text.includes('tls') || text.includes('ssl')) {
    return 'tls_error';
  }
  if (text.includes('econn') || text.includes('network') || text.includes('fetch failed')) {
    return 'connection_error';
  }
  if (text.includes('parse') || text.includes('json')) {
    return 'parse_error';
  }
  return '';
}

export function sanitizeMetadata(value, depth = 0) {
  if (value == null) {
    return value;
  }
  if (depth > 5) {
    return '[truncated]';
  }
  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => sanitizeMetadata(item, depth + 1));
  }
  if (typeof value !== 'object') {
    return value;
  }

  const output = {};
  for (const [key, item] of Object.entries(value)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      output[key] = '[redacted]';
      continue;
    }
    output[key] = sanitizeMetadata(item, depth + 1);
  }
  return output;
}

export function createNormalizedError(code = 'unknown', overrides = {}) {
  const normalizedCode = ERROR_DEFINITIONS[code] ? code : 'unknown';
  const base = ERROR_DEFINITIONS[normalizedCode];
  return {
    code: normalizedCode,
    category: overrides.category || base.category,
    severity: overrides.severity || base.severity,
    retryable: typeof overrides.retryable === 'boolean' ? overrides.retryable : base.retryable,
    user_message: overrides.user_message || base.user_message,
    debug_message: overrides.debug_message || base.debug_message,
    metadata: sanitizeMetadata(overrides.metadata || {}),
  };
}

export function normalizeError(error, context = {}) {
  if (error && typeof error === 'object' && ERROR_DEFINITIONS[error.code]) {
    return createNormalizedError(error.code, {
      ...error,
      metadata: {
        ...(error.metadata || {}),
        ...(context.metadata || {}),
      },
    });
  }

  const message =
    typeof error === 'string'
      ? error
      : error?.message || error?.statusText || context.message || context.statusText || '';
  const statusCode = statusToCode(error?.status ?? context.status);
  const explicitCode = context.code && ERROR_DEFINITIONS[context.code] ? context.code : '';
  const code = explicitCode || statusCode || messageToCode(message) || 'unknown';

  return createNormalizedError(code, {
    debug_message: message || ERROR_DEFINITIONS[code]?.debug_message,
    metadata: {
      status: error?.status ?? context.status,
      url: context.url,
      phase: context.phase,
      adapter_id: context.adapterId || context.adapter_id,
      ...(context.metadata || {}),
    },
  });
}

export function normalizeResultError(result = {}, context = {}) {
  if (result?.ok) {
    return null;
  }
  return normalizeError(result.error || result.statusText || '', {
    ...context,
    status: result.status,
    statusText: result.statusText,
    url: result.url || context.url,
    metadata: {
      final_url: result.finalUrl || result.final_url,
      ...(context.metadata || {}),
    },
  });
}

export function isRetryableError(error) {
  const normalized = normalizeError(error);
  return Boolean(normalized.retryable);
}

export function isSafetyError(error) {
  const normalized = normalizeError(error);
  return normalized.category === 'safety';
}

export function isUserVisibleError(error) {
  const normalized = normalizeError(error);
  return normalized.severity === 'warning' || normalized.severity === 'error';
}

export const errorDefinitions = ERROR_DEFINITIONS;

export const normalize_error = normalizeError;
export const normalize_result_error = normalizeResultError;
export const is_retryable_error = isRetryableError;
export const is_safety_error = isSafetyError;
export const is_user_visible_error = isUserVisibleError;
