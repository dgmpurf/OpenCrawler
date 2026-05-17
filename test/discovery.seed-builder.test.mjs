import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  buildCrawlSeedsFromDiscovery,
  dedupeCrawlSeeds,
  prioritizeDiscoveredUrls,
  filterDiscoveredUrls,
} from '../src/discovery/seed-builder.mjs';

const BASE_URL = 'https://example.com/';

test('seed builder prioritizes sitemap article above html link and unknown', () => {
  const seeds = buildCrawlSeedsFromDiscovery(
    {
      finalUrl: BASE_URL,
      discovered: [
        {
          url: 'https://example.com/article/from-html',
          source: 'html_link',
          type: 'article',
        },
        {
          url: 'https://example.com/article/from-sitemap',
          source: 'sitemap',
          type: 'article',
        },
        {
          url: 'https://example.com/list/page',
          source: 'html_link',
          type: 'list_page',
        },
      ],
    },
    {
      base_url: BASE_URL,
      max_discovered_urls: 20,
      max_crawl_urls: 10,
    },
  );

  assert.equal(Array.isArray(seeds), true);
  assert.equal(seeds.length, 3);
  assert.equal(seeds[0].source, 'sitemap');
  assert.equal(seeds[1].url, 'https://example.com/article/from-sitemap');
  assert.equal(seeds[2].url, 'https://example.com/article/from-html');
});

test('seed builder excludes external URLs by default', () => {
  const seeds = buildCrawlSeedsFromDiscovery(
    {
      finalUrl: BASE_URL,
      discovered: [
        {
          url: 'https://example.com/article/inside',
          type: 'article',
          source: 'html_link',
        },
        {
          url: 'https://external.example/article/outsider',
          type: 'article',
          source: 'html_link',
        },
      ],
    },
    {
      same_domain_only: true,
      base_url: BASE_URL,
      max_discovered_urls: 20,
      max_crawl_urls: 10,
    },
  );

  assert.equal(Array.isArray(seeds), true);
  assert.equal(seeds.length, 1);
  assert.equal(seeds[0].url, 'https://example.com/article/inside');
});

test('seed builder respects include_types filter', () => {
  const seeds = buildCrawlSeedsFromDiscovery(
    {
      finalUrl: BASE_URL,
      discovered: [
        { url: 'https://example.com/article/1', type: 'article', source: 'html_link' },
        { url: 'https://example.com/feed', type: 'feed', source: 'rss' },
      ],
    },
    {
      include_types: ['feed'],
      base_url: BASE_URL,
      max_discovered_urls: 20,
      max_crawl_urls: 10,
    },
  );

  assert.equal(seeds.length, 1);
  assert.equal(seeds[0].type, 'feed');
});

test('seed builder respects exclude_types filter', () => {
  const seeds = buildCrawlSeedsFromDiscovery(
    {
      finalUrl: BASE_URL,
      discovered: [
        { url: 'https://example.com/article/1', type: 'article', source: 'html_link' },
        { url: 'https://example.com/tag/top', type: 'tag_page', source: 'html_link' },
      ],
    },
    {
      exclude_types: ['tag_page'],
      base_url: BASE_URL,
      max_discovered_urls: 20,
      max_crawl_urls: 10,
    },
  );

  assert.equal(seeds.length, 1);
  assert.equal(seeds[0].type, 'article');
  assert.deepEqual([...seeds[0].metadata.duplicate_sources].sort(), ['html_link', 'rss', 'sitemap']);
  assert.equal(typeof seeds[0].metadata.dedupe_key, 'string');
});

test('seed builder dedupes same URL', () => {
  const seeds = buildCrawlSeedsFromDiscovery(
    {
      finalUrl: BASE_URL,
      discovered: [
        { url: 'https://example.com/article/1', type: 'article', source: 'html_link' },
        { url: 'https://example.com/article/1', type: 'article', source: 'rss' },
        { url: 'https://example.com/article/1', type: 'sitemap', source: 'sitemap' },
      ],
    },
    {
      max_discovered_urls: 20,
      max_crawl_urls: 10,
      base_url: BASE_URL,
    },
  );

  assert.equal(seeds.length, 1);
  assert.equal(seeds[0].type, 'article');
});

test('seed builder caps max_crawl_urls', () => {
  const seeds = buildCrawlSeedsFromDiscovery(
    {
      finalUrl: BASE_URL,
      discovered: [
        { url: 'https://example.com/article/1', type: 'article', source: 'html_link' },
        { url: 'https://example.com/article/2', type: 'article', source: 'html_link' },
        { url: 'https://example.com/article/3', type: 'article', source: 'html_link' },
      ],
    },
    {
      max_crawl_urls: 2,
      max_discovered_urls: 20,
      base_url: BASE_URL,
    },
  );

  assert.equal(seeds.length, 2);
});

test('seed builder rejects malformed URLs', () => {
  const seeds = buildCrawlSeedsFromDiscovery(
    {
      finalUrl: BASE_URL,
      discovered: [
        { url: 'javascript:alert(1)', type: 'article', source: 'html_link' },
        { url: 'https://example.com/article/1', type: 'article', source: 'html_link' },
      ],
    },
    {
      max_discovered_urls: 20,
      max_crawl_urls: 10,
      base_url: BASE_URL,
    },
  );

  assert.equal(seeds.length, 1);
  assert.equal(seeds[0].url, 'https://example.com/article/1');
});

test('prioritizeDiscoveredUrls keeps stable order for same priorities', () => {
  const ordered = prioritizeDiscoveredUrls([
    { priority: 3, url: 'https://example.com/b' },
    { priority: 1, url: 'https://example.com/a' },
    { priority: 1, url: 'https://example.com/c' },
  ]);
  assert.equal(ordered[0].url, 'https://example.com/a');
  assert.equal(ordered[1].url, 'https://example.com/c');
  assert.equal(ordered[2].url, 'https://example.com/b');
});

test('filterDiscoveredUrls dedupes discovered URLs while respecting max', () => {
  const filtered = filterDiscoveredUrls(
    [
      { url: 'https://example.com/a', type: 'article', source: 'html_link' },
      { url: 'https://example.com/b', type: 'article', source: 'html_link' },
      { url: 'https://example.com/b', type: 'article', source: 'html_link' },
      { url: 'https://example.com/c', type: 'external', source: 'html_link' },
      { url: 'https://example.com/d', type: 'unknown', source: 'html_link' },
    ],
    {
      max_discovered_urls: 3,
      base_url: BASE_URL,
    },
  );
  assert.equal(filtered.length <= 3, true);
  assert.equal(filtered.some((entry) => entry.url === 'https://example.com/c'), false);
});

test('dedupeCrawlSeeds removes duplicate URLs', () => {
  const deduped = dedupeCrawlSeeds([
    { url: 'https://example.com/a', type: 'article' },
    { url: 'https://example.com/a', type: 'sitemap' },
    { url: 'https://example.com/b', type: 'feed' },
  ]);
  assert.equal(deduped.length, 2);
  assert.deepEqual([...deduped[0].metadata.duplicate_sources].sort(), ['article', 'sitemap']);
});
