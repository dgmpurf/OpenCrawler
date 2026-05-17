import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createObservabilityCollector } from '../src/core/observability.mjs';
import { createWarning } from '../src/core/warnings.mjs';
import { normalizeError } from '../src/core/error-taxonomy.mjs';

test('collector emits, filters, summarizes, and clears events', () => {
  const collector = createObservabilityCollector();
  collector.emit({
    type: 'fetch_started',
    run_id: 'run-a',
    url: 'https://example.com/a',
    adapter_id: 'generic-web',
  });
  collector.emit({
    type: 'fetch_failed',
    run_id: 'run-a',
    url: 'https://example.com/a',
    adapter_id: 'generic-web',
    metadata: {
      error: normalizeError('network timeout'),
      warnings: [createWarning('retry_scheduled')],
    },
  });
  collector.emit({
    type: 'extraction_finished',
    run_id: 'run-b',
    url: 'https://example.org/b',
    metadata: {
      warnings: [createWarning('low_quality_extraction')],
    },
  });

  assert.equal(collector.getEvents({ run_id: 'run-a' }).length, 2);
  assert.equal(collector.getEvents({ type: 'fetch_failed' }).length, 1);
  assert.equal(collector.getErrors()[0].code, 'timeout');
  assert.equal(collector.getWarnings().length, 2);

  const summary = collector.getSummary();
  assert.equal(summary.events_total, 3);
  assert.equal(summary.errors_total, 1);
  assert.equal(summary.warnings_total, 2);
  assert.equal(summary.by_error_code.timeout, 1);
  assert.equal(summary.by_warning_code.retry_scheduled, 1);
  assert.equal(summary.fetch.started, 1);
  assert.equal(summary.fetch.failed, 1);
  assert.equal(summary.extraction.low_quality, 1);

  collector.clear();
  assert.equal(collector.getSummary().events_total, 0);
});
