import { createCrawlEvent } from './crawl-events.mjs';

function getHost(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

function bump(map, key) {
  if (!key) {
    return;
  }
  map[key] = (map[key] || 0) + 1;
}

function eventError(event) {
  const error = event?.metadata?.error || event?.metadata?.normalized_error || null;
  return error && typeof error === 'object' ? error : null;
}

function eventWarnings(event) {
  const warnings = event?.metadata?.warnings;
  return Array.isArray(warnings) ? warnings.filter((warning) => warning && typeof warning === 'object') : [];
}

export function createObservabilityCollector(options = {}) {
  const maxEvents = Number.isFinite(Number(options.maxEvents)) ? Math.max(1, Number(options.maxEvents)) : 1000;
  const events = [];

  function emit(input) {
    const event = createCrawlEvent(input?.type || input, input || {});
    events.push(event);
    while (events.length > maxEvents) {
      events.shift();
    }
    return event;
  }

  function getEvents(filter = {}) {
    const limit = Number.isFinite(Number(filter.limit)) ? Math.max(1, Number(filter.limit)) : events.length;
    return events
      .filter((event) => {
        if (filter.run_id && event.run_id !== filter.run_id) {
          return false;
        }
        if (filter.runId && event.run_id !== filter.runId) {
          return false;
        }
        if (filter.type && event.type !== filter.type) {
          return false;
        }
        if (filter.level && event.level !== filter.level) {
          return false;
        }
        return true;
      })
      .slice(-limit);
  }

  function getErrors() {
    return events.map(eventError).filter(Boolean);
  }

  function getWarnings() {
    return events.flatMap(eventWarnings);
  }

  function getSummary() {
    const by_error_code = {};
    const by_warning_code = {};
    const by_adapter = {};
    const by_host = {};
    const fetch = {
      started: 0,
      succeeded: 0,
      failed: 0,
      cache_hits: 0,
    };
    const extraction = {
      succeeded: 0,
      failed: 0,
      low_quality: 0,
    };

    for (const event of events) {
      bump(by_adapter, event.adapter_id);
      bump(by_host, getHost(event.url));

      if (event.type === 'fetch_started') {
        fetch.started += 1;
      } else if (event.type === 'fetch_finished') {
        fetch.succeeded += 1;
      } else if (event.type === 'fetch_failed') {
        fetch.failed += 1;
      } else if (event.type === 'cache_hit') {
        fetch.cache_hits += 1;
      } else if (event.type === 'extraction_finished') {
        extraction.succeeded += 1;
      } else if (event.type === 'extraction_failed') {
        extraction.failed += 1;
      }

      const error = eventError(event);
      if (error) {
        bump(by_error_code, error.code);
      }

      for (const warning of eventWarnings(event)) {
        bump(by_warning_code, warning.code);
        if (warning.code === 'low_quality_extraction') {
          extraction.low_quality += 1;
        }
      }
    }

    return {
      events_total: events.length,
      errors_total: getErrors().length,
      warnings_total: getWarnings().length,
      by_error_code,
      by_warning_code,
      by_adapter,
      by_host,
      fetch,
      extraction,
    };
  }

  function clear() {
    events.length = 0;
  }

  return {
    emit,
    get_events: getEvents,
    getEvents,
    get_summary: getSummary,
    getSummary,
    get_errors: getErrors,
    getErrors,
    get_warnings: getWarnings,
    getWarnings,
    clear,
  };
}

export const create_observability_collector = createObservabilityCollector;
