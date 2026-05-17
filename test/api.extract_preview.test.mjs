import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createApiServer } from '../src/api/server.mjs';

const ARTICLE_HTML = `<html lang="en"><head>
  <meta property="og:title" content="Preview title">
  <meta property="og:description" content="Preview description">
  <link rel="canonical" href="https://example.com/article/preview">
</head><body>
  <article><p>Preview article paragraph one with enough text.</p><p>Preview article paragraph two with enough text.</p></article>
</body></html>`;

async function withServer(body) {
  const server = await createApiServer({
    port: 0,
    host: '127.0.0.1',
    logger: {
      info() {},
      error() {},
    },
    discoveryFetcher: async () => {
      throw new Error('live fetch should not run in this test');
    },
  });
  try {
    const response = await fetch(`http://127.0.0.1:${server.port}/api/v1/extract/preview`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    return response;
  } finally {
    await server.close();
  }
}

test('preview accepts raw html and returns normalized article', async () => {
  const response = await withServer({
    url: 'https://example.com/article/preview',
    html: ARTICLE_HTML,
  });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.ok, true);
  assert.equal(payload.article.title, 'Preview title');
  assert.equal(payload.article.description, 'Preview description');
  assert.equal(payload.article.canonical_url, 'https://example.com/article/preview');
  assert.equal(payload.article.text.includes('Preview article paragraph one'), true);
});

test('preview returns extraction quality', async () => {
  const response = await withServer({
    url: 'https://example.com/article/preview',
    html: ARTICLE_HTML,
  });
  const payload = await response.json();
  assert.equal(typeof payload.extraction.quality, 'number');
  assert.equal(payload.article.metadata.extraction_quality.grade.length > 0, true);
});

test('preview rejects unsafe URL when live fetch requested', async () => {
  const response = await withServer({
    url: 'file:///etc/passwd',
    use_live_fetch: true,
  });
  assert.equal(response.status, 400);
  const payload = await response.json();
  assert.equal(payload.ok, false);
  assert.equal(payload.error.code, 'INVALID_REQUEST');
});
