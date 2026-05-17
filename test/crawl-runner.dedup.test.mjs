import assert from 'node:assert/strict';
import { test } from 'node:test';

import { runCrawl } from '../src/cli/crawl-runner.mjs';
import { createObservabilityCollector } from '../src/core/observability.mjs';

const silentLogger = {
  info() {},
  warn() {},
  error() {},
};

test('crawl runner dedupes duplicate input URLs and reports stats', async () => {
  const observability = createObservabilityCollector();
  const result = await runCrawl(
    {
      urls: ['https://example.com/article?utm_source=x&id=1#frag', 'https://EXAMPLE.com/article?id=1'],
      maxPages: 2,
      maxDepth: 0,
      scrapeContent: false,
      grabComments: false,
      delayMs: 0,
      dedupe: true,
    },
    {
      writeOutput: false,
      logger: silentLogger,
      observability,
    },
  );

  assert.equal(result.stats.dedup.input_urls, 2);
  assert.equal(result.stats.dedup.unique_urls, 1);
  assert.equal(result.stats.dedup.duplicate_urls, 1);
  assert.equal(result.stats.observability.events_total >= 3, true);
  assert.equal(result.stats.observability.by_warning_code.duplicate_skipped, 1);
  assert.equal(observability.getEvents({ type: 'crawl_finished' }).length, 1);
});
