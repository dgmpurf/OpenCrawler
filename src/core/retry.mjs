export const DEFAULT_REQUEST_TIMEOUT_MS = 20000;
export const MAX_RETRY_DELAY_MS = 10000;
export const REQUEST_RETRY_STATUS = new Set([408, 429, 500, 502, 503, 504]);

export const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36 Edg/123.0.0.0',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
];

export function pickUserAgent(preferred) {
  if (typeof preferred === 'string' && preferred.trim()) {
    return preferred.trim();
  }

  const index = Math.floor(Math.random() * USER_AGENTS.length);
  return USER_AGENTS[index];
}

export function resolveRetryDelay(status, attempt, retryDelayMs) {
  const exponential = retryDelayMs * 2 ** attempt;
  const jitter = Math.floor(Math.random() * Math.min(250, retryDelayMs));
  const capped = Math.min(MAX_RETRY_DELAY_MS, exponential + jitter);
  if (status === 429 && retryDelayMs < 1000) {
    return Math.max(capped, 1000);
  }
  return capped;
}

export function parseRetryAfter(headerValue) {
  if (!headerValue) {
    return null;
  }

  const asNumber = Number(headerValue);
  if (Number.isFinite(asNumber) && asNumber > 0) {
    return asNumber * 1000;
  }

  const asDate = Date.parse(headerValue);
  if (Number.isFinite(asDate)) {
    return Math.max(0, asDate - Date.now());
  }
  return null;
}

