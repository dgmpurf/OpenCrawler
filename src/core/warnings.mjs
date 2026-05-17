import { sanitizeMetadata } from './error-taxonomy.mjs';

const WARNING_DEFINITIONS = {
  cache_hit: 'Response was served from the local cache.',
  cache_miss: 'No valid local cache entry was available.',
  duplicate_skipped: 'A duplicate item was skipped.',
  low_quality_extraction: 'Extraction quality was low.',
  template_changed: 'The page template appears to have changed.',
  browser_rendering_disabled: 'Browser rendering is disabled.',
  browser_rendering_unavailable: 'Browser rendering is unavailable.',
  feed_empty: 'Feed parsing returned no items.',
  sitemap_empty: 'Sitemap parsing returned no entries.',
  robots_unavailable: 'Robots policy could not be loaded.',
  retry_scheduled: 'A retry was scheduled.',
  retry_after_respected: 'The Retry-After header was respected.',
  host_cooldown_applied: 'A host cooldown was applied.',
};

export function createWarning(code, metadata = {}, overrides = {}) {
  const normalizedCode = Object.prototype.hasOwnProperty.call(WARNING_DEFINITIONS, code)
    ? code
    : 'low_quality_extraction';
  return {
    code: normalizedCode,
    level: overrides.level || 'warning',
    message: overrides.message || WARNING_DEFINITIONS[normalizedCode],
    metadata: sanitizeMetadata(metadata),
  };
}

export function normalizeWarnings(warnings = []) {
  return (Array.isArray(warnings) ? warnings : [warnings])
    .filter(Boolean)
    .map((warning) => {
      if (typeof warning === 'string') {
        return createWarning(warning);
      }
      return createWarning(warning.code, warning.metadata || {}, warning);
    });
}

export function appendWarning(target = {}, warning) {
  const warnings = normalizeWarnings([...(target.warnings || []), warning]);
  return {
    ...target,
    warnings,
    metadata: {
      ...(target.metadata || {}),
      warnings,
    },
  };
}

export const warningDefinitions = WARNING_DEFINITIONS;
export const create_warning = createWarning;
export const normalize_warnings = normalizeWarnings;
export const append_warning = appendWarning;
