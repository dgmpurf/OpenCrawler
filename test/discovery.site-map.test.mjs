import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  classifyDiscoveredUrl,
  discoverHtmlLinks,
  discoverMapPage,
  discoverRssUrls,
  discoverSitemapUrls,
  generateCrawlSeeds,
  normalizeDiscoveredUrl,
} from '../src/discovery/site-map.mjs';

const SAMPLE_XML = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset>\n  <url><loc>https://example.com/article/alpha</loc></url>\n  <url><loc>https://example.com/article/beta</loc></url>\n  <url><loc>https://external.example/ignored</loc></url>\n</urlset>`;

const SAMPLE_SITEMAP_HTML = `<!doctype html>\n<html>\n<head>\n  <link rel=\"canonical\" href=\"/canonical-page\">\n  <meta property=\"og:url\" content=\"https://example.com/og\" />\n  <link rel=\"alternate\" type=\"application/rss+xml\" href=\"/feed.xml\" title=\"RSS\" />\n</head>\n<body>\n  <a href=\"https://example.com/article/first\">Article</a>\n  <a href=\"/tag/news\">Tag</a>\n  <a href=\"https://external.example/outsider\">External</a>\n</body>\n</html>`;

function buildFakeFetcher() {
  const store = new Map([
    [
      'https://example.com',
      {
        ok: true,
        status: 200,
        finalUrl: 'https://example.com/',
        body: SAMPLE_SITEMAP_HTML,
      },
    ],
    [
      'https://example.com/',
      {
        ok: true,
        status: 200,
        finalUrl: 'https://example.com/',
        body: SAMPLE_SITEMAP_HTML,
      },
    ],
    [
      'https://example.com/robots.txt',
      {
        ok: true,
        status: 200,
        finalUrl: 'https://example.com/robots.txt',
        body: 'Sitemap: https://example.com/robots-sitemap.xml',
      },
    ],
    [
      'https://example.com/robots-sitemap.xml',
      {
        ok: true,
        status: 200,
        finalUrl: 'https://example.com/robots-sitemap.xml',
        body: '<?xml version="1.0"?>\\n<urlset><url><loc>https://example.com/robots-discovered</loc></url></urlset>',
      },
    ],
    [
      'https://example.com/sitemap.xml',
      {
        ok: true,
        status: 200,
        finalUrl: 'https://example.com/sitemap.xml',
        body: SAMPLE_XML,
      },
    ],
  ]);

  return async (url) => {
    const normalized = String(url || '');
    return (
      store.get(normalized) || {
        ok: false,
        status: 404,
        finalUrl: normalized,
        body: '',
        error: 'not found in fixture',
      }
    );
  };
}

test('sitemap xml parsing returns discovered sitemap urls', async () => {
  const result = await discoverSitemapUrls('https://example.com', {
    sitemapText: SAMPLE_XML,
    maxUrls: 10,
    includeExternal: false,
    baseUrl: 'https://example.com',
  });

  assert.equal(Array.isArray(result), true);
  assert.equal(result.length, 2);
  assert.equal(result.every((entry) => entry.source === 'sitemap' || entry.type === 'sitemap' || entry.type === 'unknown'), true);
  assert.equal(result[0].type, 'sitemap');
});

test('robots sitemap extraction and map merge', async () => {
  const result = await discoverMapPage('https://example.com', {
    maxUrls: 20,
    includeSitemaps: true,
    includeFeeds: false,
    fetcher: buildFakeFetcher(),
  });

  assert.equal(result.ok, undefined);
  assert.equal(result.finalUrl, 'https://example.com/');
  assert.equal(Array.isArray(result.discovered), true);
  const found = result.discovered.some((item) => item.url === 'https://example.com/robots-discovered');
  assert.equal(found, true);
  assert.equal(result.metadata.sitemap_checked, true);
  assert.equal(result.metadata.robots_checked, true);
});

test('RSS/Atom link discovery from HTML', () => {
  const results = discoverRssUrls('https://example.com', {
    html: SAMPLE_SITEMAP_HTML,
    includeFeeds: true,
    includeExternal: false,
    baseUrl: 'https://example.com',
    maxUrls: 20,
  });

  const feed = results.find((item) => item.url === 'https://example.com/feed.xml');
  assert.equal(Boolean(feed), true);
  assert.equal(feed.type, 'feed');
  assert.equal(feed.source, 'html_rss');
});

test('canonical link extraction', () => {
  const results = discoverHtmlLinks('https://example.com', {
    html: SAMPLE_SITEMAP_HTML,
    includeCanonical: true,
    includeOpenGraph: false,
    includeAnchors: false,
    includeExternal: false,
    baseUrl: 'https://example.com',
  });
  assert.equal(results.some((item) => item.url === 'https://example.com/canonical-page'), true);
  const canonical = results.find((item) => item.url === 'https://example.com/canonical-page');
  assert.equal(canonical?.source, 'canonical');
});

test('OpenGraph URL extraction', () => {
  const results = discoverHtmlLinks('https://example.com', {
    html: SAMPLE_SITEMAP_HTML,
    includeOpenGraph: true,
    includeCanonical: false,
    includeAnchors: false,
    includeExternal: false,
    baseUrl: 'https://example.com',
  });
  const og = results.find((item) => item.url === 'https://example.com/og');
  assert.equal(Boolean(og), true);
  assert.equal(og?.source, 'opengraph');
});

test('anchor link extraction', () => {
  const results = discoverHtmlLinks('https://example.com', {
    html: SAMPLE_SITEMAP_HTML,
    includeAnchors: true,
    includeCanonical: false,
    includeOpenGraph: false,
    includeExternal: false,
    baseUrl: 'https://example.com',
    maxUrls: 20,
  });
  const article = results.find((item) => item.url === 'https://example.com/article/first');
  const tag = results.find((item) => item.url === 'https://example.com/tag/news');
  assert.equal(Boolean(article), true);
  assert.equal(article.source, 'html_link');
  assert.equal(Boolean(tag), true);
  assert.equal(tag.type, 'tag_page');
});

test('same-domain filtering removes external items', async () => {
  const result = await discoverMapPage('https://example.com', {
    maxUrls: 20,
    includeExternal: false,
    includeFeeds: false,
    includeSitemaps: false,
    fetcher: buildFakeFetcher(),
  });
  assert.equal(result.discovered.some((item) => item.url === 'https://external.example/outsider'), false);
});

test('same-domain-only filtering removes external items from sitemap and links', async () => {
  const result = await discoverMapPage('https://example.com', {
    maxUrls: 20,
    includeExternal: true,
    sameDomainOnly: true,
    includeFeeds: false,
    includeSitemaps: true,
    fetcher: buildFakeFetcher(),
  });
  assert.equal(
    result.discovered.every((item) => new URL(item.url).hostname === 'example.com'),
    true,
  );
  assert.equal(result.discovered.some((item) => item.url === 'https://external.example/outsider'), false);
});

test('generateCrawlSeeds filters by include/exclude type and safe URL options', () => {
  const result = generateCrawlSeeds(
    {
      finalUrl: 'https://example.com/',
      discovered: [
        { url: 'https://example.com/article/1', type: 'article' },
        { url: 'https://example.com/feed', type: 'feed' },
        { url: 'https://external.example/article/2', type: 'external' },
      ],
    },
    {
      include_types: ['article'],
      include_external: false,
      same_domain_only: true,
      max_urls: 3,
    },
  );
  assert.equal(Array.isArray(result), true);
  assert.equal(result.length, 1);
  assert.equal(result[0], 'https://example.com/article/1');
});

test('classification heuristic works for key path types', () => {
  assert.equal(classifyDiscoveredUrl('https://example.com/article/abc'), 'article');
  assert.equal(classifyDiscoveredUrl('https://example.com/list/all'), 'list_page');
  assert.equal(classifyDiscoveredUrl('https://example.com/tag/world'), 'tag_page');
  assert.equal(classifyDiscoveredUrl('https://example.com/author/john'), 'author_page');
  assert.equal(classifyDiscoveredUrl('https://example.com/feed'), 'feed');
  assert.equal(classifyDiscoveredUrl('https://example.com/sitemap.xml'), 'sitemap');
  assert.equal(classifyDiscoveredUrl('https://example.com/assets/a.mp4'), 'media_page');
});

test('unsafe urls are rejected in discovered item normalization', () => {
  const normalized = normalizeDiscoveredUrl('javascript:alert(1)', { baseUrl: 'https://example.com' });
  assert.equal(normalized, null);
});
