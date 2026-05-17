import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createApiServer } from '../src/api/server.mjs';

function discoverMapFixtureFetcher() {
  const store = new Map([
    [
      'https://example.com',
      {
        ok: true,
        status: 200,
        finalUrl: 'https://example.com/',
        body:
          '<!doctype html><html><head><title>Home</title><link rel="canonical" href="/canonical-page"><meta property="og:url" content="https://example.com/og"><link rel="alternate" type="application/rss+xml" href="/feed.xml" title="RSS"><link rel="alternate" type="application/atom+xml" href="https://example.com/atom.xml" title="Atom"></head><body><a href="/article/first">A</a><a href="https://external.example/outsider">B</a></body></html>',
      },
    ],
    [
      'https://example.com/',
      {
        ok: true,
        status: 200,
        finalUrl: 'https://example.com/',
        body:
          '<!doctype html><html><head><title>Home</title><link rel="canonical" href="/canonical-page"><meta property="og:url" content="https://example.com/og"><link rel="alternate" type="application/rss+xml" href="/feed.xml" title="RSS"><link rel="alternate" type="application/atom+xml" href="https://example.com/atom.xml" title="Atom"></head><body><a href="/article/first">A</a><a href="https://external.example/outsider">B</a></body></html>',
      },
    ],
    [
      'https://example.com/robots.txt',
      {
        ok: true,
        status: 200,
        finalUrl: 'https://example.com/robots.txt',
        body: 'Sitemap: https://example.com/sitemap.xml',
      },
    ],
    [
      'https://example.com/sitemap.xml',
      {
        ok: true,
        status: 200,
        finalUrl: 'https://example.com/sitemap.xml',
        body:
          '<?xml version="1.0"?><urlset><url><loc>https://example.com/article/sitemap</loc></url><url><loc>https://example.com/article/sitemap2</loc></url></urlset>',
      },
    ],
  ]);
  return async (url) =>
    store.get(String(url)) || {
      ok: false,
      status: 404,
      finalUrl: String(url || ''),
      statusText: 'not found',
      body: '',
    };
}

async function withServer({ options = {}, body, method = 'GET', path = '/health' }) {
  const server = await createApiServer({
    port: 0,
    host: '127.0.0.1',
    ...options,
    logger: {
      info() {},
      error() {},
    },
    discoveryFetcher: discoverMapFixtureFetcher(),
  });
  try {
    const url = `http://127.0.0.1:${server.port}${path}`;
    const response = await fetch(url, {
      method,
      headers: {
        'content-type': 'application/json',
      },
      body,
    });
    return { server, response };
  } finally {
    await server.close();
  }
}

test('GET /api/v1/map returns discovery result', async () => {
  const { response } = await withServer({
    path: '/api/v1/map?url=https%3A%2F%2Fexample.com&max_urls=8&include_feeds=true&include_sitemaps=true&include_external=false',
  });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.ok, true);
  assert.equal(payload.url, 'https://example.com/');
  assert.equal(payload.final_url, 'https://example.com/');
  assert.equal(Array.isArray(payload.discovered), true);
  assert.equal(payload.discovered.length > 0, true);
  assert.equal(typeof payload.counts.total, 'number');
  assert.equal(payload.metadata.sitemap_checked, true);
  assert.equal(payload.metadata.rss_checked, true);
  assert.equal(payload.metadata.robots_checked, true);
  assert.equal(payload.discovered.some((entry) => entry.url === 'https://example.com/feed.xml'), true);
  assert.equal(payload.discovered.some((entry) => entry.url === 'https://example.com/sitemap.xml'), false);
});

test('POST /api/v1/map supports same payload and include_external', async () => {
  const { response } = await withServer({
    method: 'POST',
    path: '/api/v1/map',
    body: JSON.stringify({
      url: 'https://example.com',
      include_external: true,
      include_feeds: true,
      include_sitemaps: false,
      max_urls: 5,
    }),
  });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.ok, true);
  assert.equal(payload.discovered.some((entry) => entry.url === 'https://external.example/outsider'), true);
});

test('POST /api/v1/map rejects invalid JSON', async () => {
  const { response } = await withServer({
    method: 'POST',
    path: '/api/v1/map',
    body: '{invalid-json',
  });
  assert.equal(response.status, 400);
  const payload = await response.json();
  assert.equal(payload.ok, false);
  assert.equal(payload.error.code, 'INVALID_REQUEST');
});

test('POST /api/v1/map rejects missing url', async () => {
  const { response } = await withServer({
    method: 'POST',
    path: '/api/v1/map',
    body: JSON.stringify({ include_external: true }),
  });
  assert.equal(response.status, 400);
  const payload = await response.json();
  assert.equal(payload.ok, false);
  assert.equal(payload.error.code, 'INVALID_REQUEST');
});
