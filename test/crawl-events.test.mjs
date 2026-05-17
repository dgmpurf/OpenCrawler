import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createCrawlEvent, isSafeEventId } from '../src/core/crawl-events.mjs';

test('event IDs are safe and event shape is normalized', () => {
  const event = createCrawlEvent('fetch_started', {
    run_id: '20260515-213045-a1b2c3',
    url: 'https://example.com',
    adapter_id: 'generic-web',
  });

  assert.equal(isSafeEventId(event.event_id), true);
  assert.equal(event.type, 'fetch_started');
  assert.equal(event.level, 'info');
  assert.equal(event.run_id, '20260515-213045-a1b2c3');
});

test('event metadata is sanitized', () => {
  const event = createCrawlEvent('fetch_failed', {
    metadata: {
      token: 'secret',
      headers: {
        Authorization: 'secret',
      },
      safe: true,
    },
  });

  assert.equal(event.metadata.token, '[redacted]');
  assert.equal(event.metadata.headers.Authorization, '[redacted]');
  assert.equal(event.metadata.safe, true);
});
