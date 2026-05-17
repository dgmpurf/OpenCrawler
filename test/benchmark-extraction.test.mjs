import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';

import {
  benchmarkGroup,
  buildBenchmarkWarningSummary,
  classifyBenchmarkWarning,
  createBenchmarkSnapshot,
  loadBenchmarkCases,
  qualityGrade,
  runBenchmark,
  validateExpectedOutput,
} from '../scripts/benchmark-extraction.mjs';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('benchmark runner loads fixture list', async () => {
  const cases = await loadBenchmarkCases();
  assert.equal(cases.length >= 10, true);
  assert.equal(cases.some((entry) => entry.adapter === 'generic_web'), true);
  assert.equal(cases.some((entry) => entry.adapter === 'bilibili'), true);
});

test('expected output validation catches missing title', () => {
  const result = validateExpectedOutput({ title: '', text: 'Enough text for this small validation.' }, {
    title_required: true,
  });
  assert.equal(result.passed, false);
  assert.match(result.errors.join('\n'), /Missing required title/);
});

test('expected output validation catches low content length', () => {
  const result = validateExpectedOutput({ title: 'Title', text: 'short' }, {
    text_min_chars: 100,
  });
  assert.equal(result.passed, false);
  assert.match(result.errors.join('\n'), /below required/);
});

test('expected output validation catches boilerplate leakage', () => {
  const result = validateExpectedOutput({ title: 'Title', text: 'Main text\n广告' }, {
    must_not_contain: ['广告'],
  });
  assert.equal(result.passed, false);
  assert.match(result.errors.join('\n'), /blocked text/);
});

test('quality grade calculation works', () => {
  assert.equal(qualityGrade(0.9), 'excellent');
  assert.equal(qualityGrade(0.75), 'good');
  assert.equal(qualityGrade(0.55), 'weak');
  assert.equal(qualityGrade(0.1), 'failed');
});

test('public-mode benchmark group is assigned to public sources', () => {
  assert.equal(benchmarkGroup({ adapter: 'generic_web' }), 'public_mode');
  assert.equal(benchmarkGroup({ adapter: 'the_paper' }), 'public_mode');
  assert.equal(benchmarkGroup({ adapter: 'jiemian' }), 'public_mode');
  assert.equal(benchmarkGroup({ adapter: '36kr' }), 'public_mode');
  assert.equal(benchmarkGroup({ adapter: 'huxiu' }), 'public_mode');
  assert.equal(benchmarkGroup({ adapter: 'caixin_public' }), 'public_mode');
  assert.equal(benchmarkGroup({ adapter: 'sina_news' }), 'public_mode');
  assert.equal(benchmarkGroup({ adapter: 'rss' }), 'public_mode');
  assert.equal(benchmarkGroup({ adapter: 'sitemap' }), 'public_mode');
  assert.equal(benchmarkGroup({ adapter: 'bilibili' }), 'platform_mock');
});

test('snapshot hash is deterministic', () => {
  const first = createBenchmarkSnapshot({
    title: 'Stable',
    text: 'Stable text with whitespace.',
    quality: 0.81234,
    method: 'readability',
  });
  const second = createBenchmarkSnapshot({
    title: 'Stable',
    text: 'Stable   text\nwith whitespace.',
    quality: 0.81234,
    method: 'readability',
  });
  assert.equal(first.text_hash, second.text_hash);
  assert.equal(first.quality, 0.8123);
});

test('benchmark warning summary classifies warnings', () => {
  assert.equal(classifyBenchmarkWarning('Snapshot is missing.'), 'accepted_fixture_limitation');
  assert.equal(classifyBenchmarkWarning('Quality grade is weak.'), 'quality_borderline');

  const summary = buildBenchmarkWarningSummary([
    {
      adapter: '36kr',
      fixture: '36kr/article_basic.html',
      warnings: ['Snapshot is missing.'],
    },
    {
      adapter: 'generic_web',
      fixture: 'generic_web/article_basic.html',
      warnings: ['Quality grade is weak.'],
    },
  ]);

  assert.deepEqual(summary.warnings_by_adapter, {
    '36kr': 1,
    generic_web: 1,
  });
  assert.equal(summary.warnings_by_type.accepted_fixture_limitation, 1);
  assert.equal(summary.warnings_by_type.quality_borderline, 1);
  assert.equal(summary.accepted_warnings.length, 1);
  assert.equal(summary.actionable_warnings.length, 1);
});

test('benchmark report includes by_adapter stats', async () => {
  const report = await runBenchmark({
    cases: [
      {
        id: 'feeds.rss_basic',
        type: 'feed',
        adapter: 'rss',
        fixture: 'feeds/rss_basic.xml',
        expected: 'expected/feeds.rss_basic.json',
      },
    ],
  });

  assert.equal(report.ok, true);
  assert.equal(report.total, 1);
  assert.equal(report.by_adapter.rss.total, 1);
  assert.equal(report.by_adapter.rss.passed, 1);
  assert.equal(report.by_adapter.rss.avg_quality, 1);
  assert.equal(report.by_group.public_mode.total, 1);
  assert.equal(report.by_group.public_mode.passed, 1);
  assert.equal(report.by_group.public_mode.low_quality_count, 0);
});

test('benchmark runner does not perform network calls', async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    throw new Error('network should not be used by fixture benchmark');
  };

  const report = await runBenchmark();
  assert.equal(report.ok, true);
  assert.equal(report.failed, 0);
  assert.equal(calls, 0);
});
