import crypto from 'node:crypto';

import { sanitizeMetadata } from './error-taxonomy.mjs';

export const CRAWL_EVENT_TYPES = new Set([
  'crawl_started',
  'crawl_finished',
  'url_discovered',
  'url_enqueued',
  'url_skipped',
  'fetch_started',
  'fetch_finished',
  'fetch_failed',
  'retry_scheduled',
  'cache_hit',
  'cache_stored',
  'extraction_started',
  'extraction_finished',
  'extraction_failed',
  'adapter_selected',
  'adapter_failed',
  'duplicate_detected',
  'host_cooldown',
  'browser_render_started',
  'browser_render_finished',
  'browser_render_failed',
]);

const DEFAULT_LEVEL_BY_TYPE = {
  fetch_failed: 'error',
  extraction_failed: 'error',
  adapter_failed: 'error',
  browser_render_failed: 'error',
  url_skipped: 'warning',
  retry_scheduled: 'warning',
  host_cooldown: 'warning',
  duplicate_detected: 'info',
  cache_hit: 'debug',
};

function createEventId() {
  return `evt-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
}

export function createCrawlEvent(type, input = {}) {
  const normalizedType = CRAWL_EVENT_TYPES.has(type) ? type : 'fetch_failed';
  const level = ['debug', 'info', 'warning', 'error'].includes(input.level)
    ? input.level
    : DEFAULT_LEVEL_BY_TYPE[normalizedType] || 'info';

  return {
    event_id: input.event_id || input.eventId || createEventId(),
    run_id: input.run_id || input.runId || '',
    type: normalizedType,
    url: input.url || '',
    adapter_id: input.adapter_id || input.adapterId || '',
    timestamp: input.timestamp || new Date().toISOString(),
    level,
    message: input.message || normalizedType.replaceAll('_', ' '),
    metadata: sanitizeMetadata(input.metadata || {}),
  };
}

export function isSafeEventId(eventId) {
  return /^evt-[a-z0-9]+-[a-f0-9]{8}$/.test(String(eventId || ''));
}

export const create_crawl_event = createCrawlEvent;
export const is_safe_event_id = isSafeEventId;
