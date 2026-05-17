import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createApiServer } from '../src/api/server.mjs';

function createFixtureFetcher() {
  const store = new Map([
    [
      'https://example.com',
      {
        ok: true,
        status: 200,
        finalUrl: 'https://example.com/',
        body:
          '<!doctype html><html><head>'
          + '<link rel="canonical" href="/canonical-page">'
          + '<meta property="og:url" content="https://example.com/og-page">'
          + '<link rel="alternate" type="application/rss+xml" href="/feed.xml" title="RSS">'
          + '</head>'
          + '<body><a href="/article/one">One</a><a href="/feed">Feed</a></body></html>',
      },
    ],
    [
      'https://example.com/',
      {
        ok: true,
        status: 200,
        finalUrl: 'https://example.com/',
        body:
          '<!doctype html><html><head>'
          + '<meta property="og:url" content="https://example.com/og-page">'
          + '</head>'
          + '<body><a href="/article/one">One</a><a href="/article/two">Two</a></body></html>',
      },
    ],
    [
      'https://example.com/robots.txt',
      {
        ok: true,
        status: 200,
        finalUrl: 'https://example.com/robots.txt',
        body: '',
      },
    ],
    [
      'https://example.com/sitemap.xml',
      {
        ok: true,
        status: 200,
        finalUrl: 'https://example.com/sitemap.xml',
        body:
          '<?xml version="1.0"?>'
          + '<urlset><url><loc>https://example.com/article/sitemap</loc></url></urlset>',
      },
    ],
    [
      'https://example.com/feed.xml',
      {
        ok: true,
        status: 200,
        finalUrl: 'https://example.com/feed.xml',
        body: '',
      },
    ],
    [
      'https://example.com/article/sitemap',
      {
        ok: true,
        status: 200,
        finalUrl: 'https://example.com/article/sitemap',
        body: '<html></html>',
      },
    ],
  ]);

  return async (url) => store.get(String(url)) || {
    ok: false,
    status: 404,
    finalUrl: String(url),
    statusText: 'not found',
    body: '',
  };
}

async function withServer({ options = {}, method = 'POST', path = '/api/v1/crawl/discover-and-start', runner, body }) {
  const server = await createApiServer({
    port: 0,
    host: '127.0.0.1',
    runner,
    discoveryFetcher: createFixtureFetcher(),
    ...options,
    logger: {
      info() {},
      error() {},
    },
  });

  try {
    const url = `http://127.0.0.1:${server.port}${path}`;
    const response = await fetch(url, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(options.apiKeyHeader || {}),
      },
      body: body !== undefined ? body : undefined,
    });
    return { server, response };
  } finally {
    await server.close();
  }
}

test('POST /api/v1/crawl/discover-and-start returns discovery and seeds when start_crawl=false', async () => {
  const { response } = await withServer({
    body: JSON.stringify({
      url: 'https://example.com',
      max_discovered_urls: 20,
      max_crawl_urls: 5,
      start_crawl: false,
      include_types: ['sitemap', 'article', 'feed'],
      include_external: false,
      same_domain_only: true,
    }),
  });

  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.ok, true);
  assert.equal(typeof payload.discovery, 'object');
  assert.equal(Array.isArray(payload.seeds), true);
  assert.equal(payload.seeds.length > 0, true);
  assert.equal(payload.discovery.discovered.length > 0, true);
  assert.equal(payload.seeds[0].url.includes('http'), true);
});

test('POST /api/v1/crawl/discover-and-start rejects unsafe start url', async () => {
  const { response } = await withServer({
    body: JSON.stringify({
      url: 'file:///etc/passwd',
      start_crawl: false,
    }),
  });
  assert.equal(response.status, 400);
  const payload = await response.json();
  assert.equal(payload.ok, false);
  assert.equal(payload.error.code, 'INVALID_REQUEST');
});

test('POST /api/v1/crawl/discover-and-start does not require runner when start_crawl=false', async () => {
  const { response } = await withServer({
    runner: undefined,
    body: JSON.stringify({
      url: 'https://example.com',
      start_crawl: false,
    }),
  });

  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.ok, true);
  assert.equal(Array.isArray(payload.seeds), true);
});

test('POST /api/v1/crawl/discover-and-start calls runner when start_crawl=true', async () => {
  let called = false;
  let calledArgs = null;
  const runner = async (args) => {
    called = true;
    calledArgs = args;
    return {
      ok: true,
      runId: 'run-123',
      items: [{ url: 'https://example.com/article/one' }],
    };
  };

  const { response } = await withServer({
    runner,
    body: JSON.stringify({
      url: 'https://example.com',
      start_crawl: true,
      max_crawl_urls: 5,
    }),
  });

  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.ok, true);
  assert.equal(called, true);
  assert.equal(payload.crawl.started, true);
  assert.equal(payload.crawl.run_id, 'run-123');
  assert.equal(Array.isArray(calledArgs.urls), true);
  assert.equal(calledArgs.maxPages, 5);
  assert.equal(calledArgs.maxDepth, 0);
  assert.equal(calledArgs.scrapeContent, true);
});

test('POST /api/v1/crawl/discover-and-start rejects missing urls and invalid input', async () => {
  const { response } = await withServer({
    body: JSON.stringify({
      start_crawl: false,
      max_crawl_urls: 'bad',
    }),
  });
  assert.equal(response.status, 400);
  const payload = await response.json();
  assert.equal(payload.ok, false);
  assert.equal(payload.error.code, 'INVALID_REQUEST');
});
