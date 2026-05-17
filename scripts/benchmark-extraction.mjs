#!/usr/bin/env node

import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { extractBilibiliMockComments, normalizeBilibiliReply } from '../src/adapters/bilibili.mjs';
import { extract36KrContent } from '../src/adapters/36kr.mjs';
import { extractCaixinPublicContent } from '../src/adapters/caixin_public.mjs';
import { extractHuxiuContent } from '../src/adapters/huxiu.mjs';
import { extractJiemianContent } from '../src/adapters/jiemian.mjs';
import { normalizeRedditComment } from '../src/adapters/reddit.mjs';
import { extractSinaNewsContent } from '../src/adapters/sina_news.mjs';
import { extractThePaperContent } from '../src/adapters/the-paper.mjs';
import { normalizeWeiboComment } from '../src/adapters/weibo.mjs';
import { dedupeComments } from '../src/core/dedup.mjs';
import { createContentFingerprint, createCommentFingerprint } from '../src/core/fingerprint.mjs';
import { parseAtomFeed, parseRssFeed, parseSitemapIndex, parseSitemapUrlset } from '../src/discovery/feed-models.mjs';
import { extractArticleContentV2 } from '../src/parser/content-extractor-v2.mjs';
import { loadDefaultProfile } from '../src/parser/profile-loader.mjs';

const DEFAULT_FIXTURE_ROOT = path.join(process.cwd(), 'test', 'fixtures', 'benchmark');

export const BENCHMARK_CASES = [
  {
    id: 'generic_web.article_basic',
    type: 'article',
    adapter: 'generic_web',
    fixture: 'generic_web/article_basic.html',
    expected: 'expected/generic_web.article_basic.json',
    url: 'https://example.com/news/generic-basic',
  },
  {
    id: 'generic_web.article_with_jsonld',
    type: 'article',
    adapter: 'generic_web',
    fixture: 'generic_web/article_with_jsonld.html',
    expected: 'expected/generic_web.article_with_jsonld.json',
    url: 'https://example.com/news/jsonld',
  },
  {
    id: 'generic_web.article_with_opengraph',
    type: 'article',
    adapter: 'generic_web',
    fixture: 'generic_web/article_with_opengraph.html',
    expected: 'expected/generic_web.article_with_opengraph.json',
    url: 'https://example.com/news/opengraph',
  },
  {
    id: 'generic_web.article_boilerplate_noise',
    type: 'article',
    adapter: 'generic_web',
    fixture: 'generic_web/article_boilerplate_noise.html',
    expected: 'expected/generic_web.article_boilerplate_noise.json',
    url: 'https://example.com/news/noise',
  },
  {
    id: 'generic_web.article_low_quality',
    type: 'article',
    adapter: 'generic_web',
    fixture: 'generic_web/article_low_quality.html',
    expected: 'expected/generic_web.article_low_quality.json',
    url: 'https://example.com/news/short-note',
  },
  {
    id: 'the_paper.article_basic',
    type: 'article',
    adapter: 'the_paper',
    fixture: 'the_paper/article_basic.html',
    expected: 'expected/the_paper.article_basic.json',
    url: 'https://www.thepaper.cn/newsDetail_forward_100001',
  },
  {
    id: 'the_paper.article_alt_layout',
    type: 'article',
    adapter: 'the_paper',
    fixture: 'the_paper/article_alt_layout.html',
    expected: 'expected/the_paper.article_alt_layout.json',
    url: 'https://www.thepaper.cn/newsDetail_forward_100003',
  },
  {
    id: 'jiemian.article_basic',
    type: 'article',
    adapter: 'jiemian',
    fixture: 'jiemian/article_basic.html',
    expected: 'expected/jiemian.article_basic.json',
    url: 'https://www.jiemian.com/article/100001.html',
  },
  {
    id: 'jiemian.article_alt_layout',
    type: 'article',
    adapter: 'jiemian',
    fixture: 'jiemian/article_alt_layout.html',
    expected: 'expected/jiemian.article_alt_layout.json',
    url: 'https://www.jiemian.com/article/100003.html',
  },
  {
    id: '36kr.article_basic',
    type: 'article',
    adapter: '36kr',
    group: 'public_mode',
    fixture: '36kr/article_basic.html',
    expected: 'expected/36kr.article_basic.json',
    url: 'https://www.36kr.com/p/300001',
  },
  {
    id: '36kr.article_jsonld',
    type: 'article',
    adapter: '36kr',
    group: 'public_mode',
    fixture: '36kr/article_jsonld.html',
    expected: 'expected/36kr.article_jsonld.json',
    url: 'https://www.36kr.com/p/300002',
  },
  {
    id: 'huxiu.article_basic',
    type: 'article',
    adapter: 'huxiu',
    group: 'public_mode',
    fixture: 'huxiu/article_basic.html',
    expected: 'expected/huxiu.article_basic.json',
    url: 'https://www.huxiu.com/article/400001.html',
  },
  {
    id: 'huxiu.article_opengraph',
    type: 'article',
    adapter: 'huxiu',
    group: 'public_mode',
    fixture: 'huxiu/article_opengraph.html',
    expected: 'expected/huxiu.article_opengraph.json',
    url: 'https://www.huxiu.com/article/400002.html',
  },
  {
    id: 'caixin_public.article_basic',
    type: 'article',
    adapter: 'caixin_public',
    group: 'public_mode',
    fixture: 'caixin_public/article_basic.html',
    expected: 'expected/caixin_public.article_basic.json',
    url: 'https://www.caixin.com/article/synthetic-article.html',
  },
  {
    id: 'caixin_public.article_jsonld',
    type: 'article',
    adapter: 'caixin_public',
    group: 'public_mode',
    fixture: 'caixin_public/article_jsonld.html',
    expected: 'expected/caixin_public.article_jsonld.json',
    url: 'https://www.caixin.com/article/synthetic-article.html',
  },
  {
    id: 'sina_news.article_basic',
    type: 'article',
    adapter: 'sina_news',
    group: 'public_mode',
    fixture: 'sina_news/article_basic.html',
    expected: 'expected/sina_news.article_basic.json',
    url: 'https://news.sina.com.cn/news/synthetic-article.shtml',
  },
  {
    id: 'sina_news.article_jsonld',
    type: 'article',
    adapter: 'sina_news',
    group: 'public_mode',
    fixture: 'sina_news/article_jsonld.html',
    expected: 'expected/sina_news.article_jsonld.json',
    url: 'https://news.sina.com.cn/news/synthetic-article.shtml',
  },
  {
    id: 'feeds.rss_basic',
    type: 'feed',
    adapter: 'rss',
    fixture: 'feeds/rss_basic.xml',
    expected: 'expected/feeds.rss_basic.json',
  },
  {
    id: 'feeds.atom_basic',
    type: 'feed',
    adapter: 'atom',
    fixture: 'feeds/atom_basic.xml',
    expected: 'expected/feeds.atom_basic.json',
  },
  {
    id: 'sitemaps.sitemap_urlset',
    type: 'sitemap',
    adapter: 'sitemap',
    fixture: 'sitemaps/sitemap_urlset.xml',
    expected: 'expected/sitemaps.sitemap_urlset.json',
  },
  {
    id: 'sitemaps.sitemap_index',
    type: 'sitemap',
    adapter: 'sitemap',
    fixture: 'sitemaps/sitemap_index.xml',
    expected: 'expected/sitemaps.sitemap_index.json',
  },
  {
    id: 'platforms.bilibili_mock_comments',
    type: 'comments',
    adapter: 'bilibili',
    fixture: 'platforms/bilibili_mock_comments.json',
    expected: 'expected/platforms.bilibili_mock_comments.json',
  },
  {
    id: 'platforms.reddit_mock_comments',
    type: 'comments',
    adapter: 'reddit',
    fixture: 'platforms/reddit_mock_comments.json',
    expected: 'expected/platforms.reddit_mock_comments.json',
  },
  {
    id: 'platforms.weibo_mock_comments',
    type: 'comments',
    adapter: 'weibo',
    fixture: 'platforms/weibo_mock_comments.json',
    expected: 'expected/platforms.weibo_mock_comments.json',
  },
];

function asNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function textOf(result = {}) {
  return String(result.text || result.summary || result.title || '');
}

function normalizeArticleOutput(article = {}, adapter) {
  const method = article.extraction?.method || article.metadata?.engine || 'selector_profile';
  const publishedAt = article.published_at || article.publishedAt || '';
  return {
    adapter,
    title: article.title || '',
    text: article.text || '',
    author: article.author || '',
    published_at: publishedAt,
    images: Array.isArray(article.images) ? article.images : [],
    links: Array.isArray(article.links) ? article.links : [],
    quality: asNumber(article.extraction?.quality ?? article.quality, 0),
    method,
    warnings: article.warnings || article.metadata?.warnings || article.extraction?.warnings || [],
    content_chars: asNumber(article.extraction?.content_chars ?? article.chars ?? String(article.text || '').length, 0),
    paragraph_count: asNumber(article.extraction?.paragraph_count ?? article.signature?.paragraphCount, 0),
  };
}

function makeFixtureFetch(html, url) {
  return async () => ({
    ok: true,
    url,
    finalUrl: url,
    status: 200,
    statusText: 'OK',
    headers: { 'content-type': 'text/html; charset=utf-8' },
    body: html,
    error: '',
    fetchedAt: '2026-03-01T00:00:00.000Z',
    metadata: {},
  });
}

export function qualityGrade(quality) {
  const score = asNumber(quality, 0);
  if (score >= 0.85) {
    return 'excellent';
  }
  if (score >= 0.7) {
    return 'good';
  }
  if (score >= 0.5) {
    return 'weak';
  }
  return 'failed';
}

export function benchmarkGroup(testCase = {}) {
  if (testCase.group) {
    return testCase.group;
  }
  if ([
    'generic_web',
    'the_paper',
    'jiemian',
    '36kr',
    'huxiu',
    'caixin_public',
    'sina_news',
    'rss',
    'atom',
    'sitemap',
  ].includes(testCase.adapter)) {
    return 'public_mode';
  }
  return 'platform_mock';
}

export function classifyBenchmarkWarning(warning = '') {
  const text = String(warning);
  const lower = text.toLowerCase();
  if (lower.includes('snapshot is missing')) {
    return 'accepted_fixture_limitation';
  }
  if (lower.includes('snapshot text hash changed') || lower.includes('snapshot extraction method changed')) {
    return 'unknown';
  }
  if (lower.includes('quality grade is weak')) {
    return 'quality_borderline';
  }
  if (lower.includes('text') || lower.includes('length') || lower.includes('chars')) {
    return 'low_text_length';
  }
  if (lower.includes('boilerplate') || lower.includes('noise')) {
    return 'boilerplate_possible';
  }
  if (lower.includes('missing') || lower.includes('metadata') || lower.includes('field')) {
    return 'metadata_missing';
  }
  return 'unknown';
}

export function buildBenchmarkWarningSummary(results = []) {
  const summary = {
    warnings_by_adapter: {},
    warnings_by_type: {},
    actionable_warnings: [],
    accepted_warnings: [],
  };

  for (const result of results) {
    for (const warning of result.warnings || []) {
      const type = classifyBenchmarkWarning(warning);
      summary.warnings_by_adapter[result.adapter] = (summary.warnings_by_adapter[result.adapter] || 0) + 1;
      summary.warnings_by_type[type] = (summary.warnings_by_type[type] || 0) + 1;
      const entry = {
        adapter: result.adapter,
        fixture: result.fixture,
        warning,
        type,
      };
      if (type === 'accepted_fixture_limitation') {
        summary.accepted_warnings.push(entry);
      } else {
        summary.actionable_warnings.push(entry);
      }
    }
  }

  return summary;
}

export function createBenchmarkSnapshot(result = {}) {
  const comments = Array.isArray(result.comments) ? result.comments : [];
  return {
    title: result.title || '',
    text_hash: createContentFingerprint(textOf(result)),
    content_chars: asNumber(result.content_chars ?? textOf(result).length, 0),
    paragraph_count: asNumber(result.paragraph_count, 0),
    quality: Number(asNumber(result.quality, 0).toFixed(4)),
    method: result.method || '',
    warnings: Array.isArray(result.warnings) ? result.warnings.map((warning) => warning.code || warning).sort() : [],
    comments_hash: comments.length
      ? createContentFingerprint(comments.map((comment) => createCommentFingerprint(comment, { platform: result.adapter })).join('\n'))
      : '',
  };
}

export function validateExpectedOutput(actual = {}, expected = {}) {
  const errors = [];
  const warnings = [];
  const text = String(actual.text || '');

  if (expected.title_required && !actual.title) {
    errors.push('Missing required title.');
  }
  if (Number.isFinite(Number(expected.text_min_chars)) && text.length < Number(expected.text_min_chars)) {
    errors.push(`Text length ${text.length} is below required ${expected.text_min_chars}.`);
  }
  for (const value of expected.must_contain || []) {
    if (!text.includes(value) && !String(actual.title || '').includes(value)) {
      errors.push(`Expected output to contain "${value}".`);
    }
  }
  for (const value of expected.must_not_contain || []) {
    if (text.includes(value)) {
      errors.push(`Output leaked blocked text "${value}".`);
    }
  }
  if (expected.expected_author && actual.author !== expected.expected_author) {
    errors.push(`Expected author "${expected.expected_author}", got "${actual.author || ''}".`);
  }
  if (expected.expected_published_at_present && !actual.published_at) {
    errors.push('Expected published_at to be present.');
  }
  if (Number.isFinite(Number(expected.expected_images_min)) && (actual.images || []).length < Number(expected.expected_images_min)) {
    errors.push(`Expected at least ${expected.expected_images_min} images.`);
  }
  if (Number.isFinite(Number(expected.expected_links_min)) && (actual.links || []).length < Number(expected.expected_links_min)) {
    errors.push(`Expected at least ${expected.expected_links_min} links.`);
  }
  if (Number.isFinite(Number(expected.expected_quality_min)) && asNumber(actual.quality, 0) < Number(expected.expected_quality_min)) {
    errors.push(`Quality ${actual.quality} is below required ${expected.expected_quality_min}.`);
  }
  if (Array.isArray(expected.expected_method_one_of) && expected.expected_method_one_of.length > 0) {
    if (!expected.expected_method_one_of.includes(actual.method)) {
      errors.push(`Expected method one of ${expected.expected_method_one_of.join(', ')}, got ${actual.method || 'unknown'}.`);
    }
  }
  if (Number.isFinite(Number(expected.items_min)) && asNumber(actual.items_count, 0) < Number(expected.items_min)) {
    errors.push(`Expected at least ${expected.items_min} feed items.`);
  }
  if (Number.isFinite(Number(expected.entries_min)) && asNumber(actual.entries_count, 0) < Number(expected.entries_min)) {
    errors.push(`Expected at least ${expected.entries_min} sitemap entries.`);
  }
  if (Number.isFinite(Number(expected.comments_min)) && asNumber(actual.comments_count, 0) < Number(expected.comments_min)) {
    errors.push(`Expected at least ${expected.comments_min} comments.`);
  }
  if (Number.isFinite(Number(expected.nested_comments_min)) && asNumber(actual.nested_comments_count, 0) < Number(expected.nested_comments_min)) {
    errors.push(`Expected at least ${expected.nested_comments_min} nested comments.`);
  }
  if (expected.expected_first_title && actual.first_title !== expected.expected_first_title) {
    errors.push(`Expected first title "${expected.expected_first_title}", got "${actual.first_title || ''}".`);
  }

  if (qualityGrade(actual.quality) === 'weak') {
    warnings.push('Quality grade is weak.');
  }
  if (qualityGrade(actual.quality) === 'failed' && expected.allow_failed_grade !== true) {
    warnings.push('Quality grade is failed.');
  }

  return {
    passed: errors.length === 0,
    errors,
    warnings,
  };
}

async function readJson(filePath, fallback = null) {
  try {
    return JSON.parse(await readFile(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

async function runArticleCase(testCase, content, profile) {
  if (testCase.adapter === 'generic_web') {
    return normalizeArticleOutput(
      extractArticleContentV2(content, {
        url: testCase.url,
        finalUrl: testCase.url,
        profile,
      }),
      testCase.adapter,
    );
  }
  if (testCase.adapter === 'the_paper') {
    return normalizeArticleOutput(
      await extractThePaperContent(testCase.url, {
        fetchHtml: makeFixtureFetch(content, testCase.url),
      }),
      testCase.adapter,
    );
  }
  if (testCase.adapter === 'jiemian') {
    return normalizeArticleOutput(
      await extractJiemianContent(testCase.url, {
        fetchHtml: makeFixtureFetch(content, testCase.url),
      }),
      testCase.adapter,
    );
  }
  if (testCase.adapter === '36kr') {
    return normalizeArticleOutput(
      await extract36KrContent(testCase.url, {
        fetchHtml: makeFixtureFetch(content, testCase.url),
      }),
      testCase.adapter,
    );
  }
  if (testCase.adapter === 'huxiu') {
    return normalizeArticleOutput(
      await extractHuxiuContent(testCase.url, {
        fetchHtml: makeFixtureFetch(content, testCase.url),
      }),
      testCase.adapter,
    );
  }
  if (testCase.adapter === 'caixin_public') {
    return normalizeArticleOutput(
      await extractCaixinPublicContent(testCase.url, {
        fetchHtml: makeFixtureFetch(content, testCase.url),
      }),
      testCase.adapter,
    );
  }
  if (testCase.adapter === 'sina_news') {
    return normalizeArticleOutput(
      await extractSinaNewsContent(testCase.url, {
        fetchHtml: makeFixtureFetch(content, testCase.url),
      }),
      testCase.adapter,
    );
  }
  throw new Error(`Unsupported article adapter: ${testCase.adapter}`);
}

function runFeedCase(testCase, content) {
  const parsed = testCase.adapter === 'atom' ? parseAtomFeed(content) : parseRssFeed(content);
  const items = parsed.items || [];
  return {
    adapter: testCase.adapter,
    title: items[0]?.title || '',
    text: items.map((item) => [item.title, item.summary].filter(Boolean).join(' ')).join('\n'),
    first_title: items[0]?.title || '',
    items_count: items.length,
    quality: items.length > 0 ? 1 : 0,
    method: testCase.adapter,
    warnings: parsed.warnings || [],
  };
}

function runSitemapCase(testCase, content) {
  const parsed = testCase.id.endsWith('sitemap_index') ? parseSitemapIndex(content) : parseSitemapUrlset(content);
  const entries = parsed.entries || [];
  return {
    adapter: testCase.adapter,
    title: entries[0]?.url || '',
    text: entries.map((entry) => entry.url).join('\n'),
    first_title: entries[0]?.url || '',
    entries_count: entries.length,
    quality: entries.length > 0 ? 1 : 0,
    method: parsed.metadata?.parsedType === 'sitemapindex' ? 'sitemap_index' : 'sitemap_urlset',
    warnings: parsed.warnings || [],
  };
}

async function runCommentsCase(testCase, content) {
  const payload = JSON.parse(content);
  let comments = [];
  if (testCase.adapter === 'bilibili') {
    comments = (payload.comments || []).map((comment) => normalizeBilibiliReply(comment, 0)).filter(Boolean);
    const mockPack = await extractBilibiliMockComments({ id: 'bili-mock-1' });
    if (!comments.length && Array.isArray(mockPack.comments)) {
      comments = mockPack.comments;
    }
  } else if (testCase.adapter === 'reddit') {
    comments = (payload.comments || []).map((comment) => normalizeRedditComment(comment, 0)).filter(Boolean);
  } else if (testCase.adapter === 'weibo') {
    comments = (payload.comments || []).map((comment) => normalizeWeiboComment(comment, 0)).filter(Boolean);
  } else {
    throw new Error(`Unsupported comments adapter: ${testCase.adapter}`);
  }

  const deduped = dedupeComments(comments, { platform: testCase.adapter, postId: testCase.id });
  const nestedCount = deduped.reduce((count, comment) => count + (Array.isArray(comment.replies) ? comment.replies.length : 0), 0);
  return {
    adapter: testCase.adapter,
    title: `${testCase.adapter} comments`,
    text: deduped.map((comment) => comment.text).join('\n'),
    comments: deduped,
    comments_count: deduped.length,
    nested_comments_count: nestedCount,
    quality: deduped.length > 0 ? 1 : 0,
    method: 'comment_normalizer',
    warnings: [],
  };
}

async function maybeCompareSnapshot(testCase, actual, fixtureRoot, updateSnapshots) {
  const snapshot = createBenchmarkSnapshot(actual);
  const snapshotPath = path.join(fixtureRoot, 'snapshots', `${testCase.id}.json`);
  if (updateSnapshots) {
    await mkdir(path.dirname(snapshotPath), { recursive: true });
    await writeFile(snapshotPath, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');
    return { snapshot, warnings: [] };
  }

  const expectedSnapshot = await readJson(snapshotPath, null);
  if (!expectedSnapshot) {
    return { snapshot, warnings: ['Snapshot is missing.'] };
  }

  const warnings = [];
  if (expectedSnapshot.text_hash !== snapshot.text_hash) {
    warnings.push('Snapshot text hash changed.');
  }
  if (expectedSnapshot.method !== snapshot.method) {
    warnings.push('Snapshot extraction method changed.');
  }
  return { snapshot, warnings };
}

export async function loadBenchmarkCases(options = {}) {
  const fixtureRoot = options.fixtureRoot || DEFAULT_FIXTURE_ROOT;
  const expectedDir = path.join(fixtureRoot, 'expected');
  const found = [];
  try {
    await readdir(expectedDir);
  } catch {
    return BENCHMARK_CASES;
  }
  for (const testCase of BENCHMARK_CASES) {
    found.push({
      ...testCase,
      fixturePath: path.join(fixtureRoot, testCase.fixture),
      expectedPath: path.join(fixtureRoot, testCase.expected),
    });
  }
  return found;
}

export async function runBenchmark(options = {}) {
  const fixtureRoot = options.fixtureRoot || DEFAULT_FIXTURE_ROOT;
  const updateSnapshots = options.updateSnapshots === true;
  const cases = options.cases || (await loadBenchmarkCases({ fixtureRoot }));
  const profile = await loadDefaultProfile();
  const results = [];

  for (const testCase of cases) {
    const fixturePath = path.join(fixtureRoot, testCase.fixture);
    const expectedPath = path.join(fixtureRoot, testCase.expected);
    const content = await readFile(fixturePath, 'utf8');
    const expected = await readJson(expectedPath, {});
    let actual;

    if (testCase.type === 'article') {
      actual = await runArticleCase(testCase, content, profile);
    } else if (testCase.type === 'feed') {
      actual = runFeedCase(testCase, content);
    } else if (testCase.type === 'sitemap') {
      actual = runSitemapCase(testCase, content);
    } else if (testCase.type === 'comments') {
      actual = await runCommentsCase(testCase, content);
    } else {
      throw new Error(`Unsupported benchmark case type: ${testCase.type}`);
    }

    const validation = validateExpectedOutput(actual, expected);
    const snapshot = await maybeCompareSnapshot(testCase, actual, fixtureRoot, updateSnapshots);
    const warnings = [...validation.warnings, ...snapshot.warnings];
    results.push({
      fixture: testCase.fixture,
      adapter: testCase.adapter,
      group: benchmarkGroup(testCase),
      type: testCase.type,
      passed: validation.passed,
      quality: Number(asNumber(actual.quality, 0).toFixed(4)),
      grade: qualityGrade(actual.quality),
      method: actual.method || '',
      errors: validation.errors,
      warnings,
      snapshot: snapshot.snapshot,
    });
  }

  const byAdapter = {};
  for (const result of results) {
    if (!byAdapter[result.adapter]) {
      byAdapter[result.adapter] = {
        total: 0,
        passed: 0,
        avg_quality: 0,
      };
    }
    byAdapter[result.adapter].total += 1;
    if (result.passed) {
      byAdapter[result.adapter].passed += 1;
    }
    byAdapter[result.adapter].avg_quality += result.quality;
  }
  for (const stats of Object.values(byAdapter)) {
    stats.avg_quality = Number((stats.avg_quality / Math.max(1, stats.total)).toFixed(4));
  }

  const byGroup = {};
  for (const result of results) {
    if (!byGroup[result.group]) {
      byGroup[result.group] = {
        total: 0,
        passed: 0,
        failed: 0,
        avg_quality: 0,
        low_quality_count: 0,
      };
    }
    byGroup[result.group].total += 1;
    if (result.passed) {
      byGroup[result.group].passed += 1;
    } else {
      byGroup[result.group].failed += 1;
    }
    byGroup[result.group].avg_quality += result.quality;
    if (result.quality < 0.5) {
      byGroup[result.group].low_quality_count += 1;
    }
  }
  for (const stats of Object.values(byGroup)) {
    stats.avg_quality = Number((stats.avg_quality / Math.max(1, stats.total)).toFixed(4));
  }

  const failed = results.filter((result) => !result.passed).length;
  const warnings = results.reduce((count, result) => count + result.warnings.length, 0);
  const warningSummary = buildBenchmarkWarningSummary(results);
  return {
    ok: failed === 0,
    total: results.length,
    passed: results.length - failed,
    failed,
    warnings,
    warning_summary: warningSummary,
    by_adapter: byAdapter,
    by_group: byGroup,
    results,
  };
}

function parseArgs(argv = []) {
  const args = {
    json: false,
    updateSnapshots: false,
    fixtureRoot: DEFAULT_FIXTURE_ROOT,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--json') {
      args.json = true;
    } else if (arg === '--update-snapshots') {
      args.updateSnapshots = true;
    } else if (arg === '--fixture-root') {
      args.fixtureRoot = path.resolve(argv[index + 1] || DEFAULT_FIXTURE_ROOT);
      index += 1;
    }
  }
  return args;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const report = await runBenchmark(options);
  if (options.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`Fixture benchmark: ${report.passed}/${report.total} passed, ${report.failed} failed, ${report.warnings} warnings`);
    console.log(`Warning summary: ${JSON.stringify(report.warning_summary.warnings_by_type)}`);
    for (const result of report.results) {
      const marker = result.passed ? 'PASS' : 'FAIL';
      console.log(`${marker} ${result.adapter} ${result.fixture} quality=${result.quality} grade=${result.grade}`);
      for (const error of result.errors) {
        console.log(`  error: ${error}`);
      }
      for (const warning of result.warnings) {
        console.log(`  warning: ${warning}`);
      }
    }
  }
  if (!report.ok) {
    process.exitCode = 1;
  }
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
const modulePath = path.resolve(fileURLToPath(import.meta.url));
if (invokedPath === modulePath) {
  await main();
}
