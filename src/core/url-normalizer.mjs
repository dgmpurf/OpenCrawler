import { normalizeAndValidateUrl } from './security.mjs';

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'msclkid',
  'spm',
]);

function toSafeUrl(rawUrl) {
  return new URL(normalizeAndValidateUrl(rawUrl));
}

export function normalizeHost(hostname = '') {
  return String(hostname || '').trim().toLowerCase().replace(/\.$/, '');
}

export function normalizePath(pathname = '/') {
  const raw = String(pathname || '/');
  const normalized = raw.replace(/\/{2,}/g, '/');
  if (normalized.length > 1 && normalized.endsWith('/')) {
    return normalized.slice(0, -1);
  }
  return normalized || '/';
}

export function stripTrackingParams(url) {
  const parsed = toSafeUrl(url);
  const kept = [];
  for (const [name, value] of parsed.searchParams.entries()) {
    if (!TRACKING_PARAMS.has(String(name).toLowerCase())) {
      kept.push([name, value]);
    }
  }

  kept.sort(([leftName, leftValue], [rightName, rightValue]) => {
    const nameOrder = leftName.localeCompare(rightName);
    return nameOrder === 0 ? leftValue.localeCompare(rightValue) : nameOrder;
  });

  parsed.search = '';
  for (const [name, value] of kept) {
    parsed.searchParams.append(name, value);
  }
  return parsed.toString();
}

export function canonicalizeUrl(url) {
  const parsed = toSafeUrl(url);
  parsed.protocol = parsed.protocol.toLowerCase();
  parsed.hostname = normalizeHost(parsed.hostname);
  if ((parsed.protocol === 'http:' && parsed.port === '80') || (parsed.protocol === 'https:' && parsed.port === '443')) {
    parsed.port = '';
  }
  parsed.hash = '';
  parsed.pathname = normalizePath(parsed.pathname);
  return stripTrackingParams(parsed);
}

export function normalizeUrlForDedupe(url) {
  return canonicalizeUrl(url);
}

export const normalize_url_for_dedupe = normalizeUrlForDedupe;
export const canonicalize_url = canonicalizeUrl;
export const strip_tracking_params = stripTrackingParams;
export const normalize_host = normalizeHost;
export const normalize_path = normalizePath;
