import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { createCrawlCache } from '../src/cache/crawl-cache.mjs';

async function withTempCache(fn) {
  const dir = await mkdtemp(path.join(tmpdir(), 'opencrawler-cache-'));
  try {
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test('set/get cache entry', async () => {
  await withTempCache(async (cacheDir) => {
    const cache = createCrawlCache({ cacheDir });
    const entry = await cache.set(
      'https://example.com/a?utm_source=x&id=1#frag',
      {
        url: 'https://example.com/a?id=1',
        status: 200,
        contentType: 'text/html',
        body: '<html>ok</html>',
      },
      { source: 'test', Cookie: 'secret' },
    );

    assert.equal(entry.normalized_url, 'https://example.com/a?id=1');
    assert.equal(entry.metadata.source, 'test');
    assert.equal(entry.metadata.Cookie, undefined);

    const cached = await cache.get('https://EXAMPLE.com/a?id=1');
    assert.equal(cached.status, 200);
    assert.equal(cached.body, '<html>ok</html>');
  });
});

test('expired entry is not returned', async () => {
  await withTempCache(async (cacheDir) => {
    const cache = createCrawlCache({ cacheDir });
    await cache.set('https://example.com/old', {
      url: 'https://example.com/old',
      status: 200,
      body: 'old',
      expiresAt: '2000-01-01T00:00:00.000Z',
    });

    assert.equal(await cache.get('https://example.com/old'), null);
  });
});

test('cache stats tracks entries and hits', async () => {
  await withTempCache(async (cacheDir) => {
    const cache = createCrawlCache({ cacheDir });
    await cache.set('https://example.com/a', { url: 'https://example.com/a', body: 'a', status: 200 });
    await cache.get('https://example.com/a');

    const stats = await cache.getStats();
    assert.equal(stats.entries, 1);
    assert.equal(stats.active_entries, 1);
    assert.equal(stats.hits, 1);
  });
});

test('max body chars cap works', async () => {
  await withTempCache(async (cacheDir) => {
    const cache = createCrawlCache({ cacheDir, maxBodyChars: 4 });
    await cache.set('https://example.com/large', {
      url: 'https://example.com/large',
      body: 'abcdef',
      status: 200,
    });

    const cached = await cache.get('https://example.com/large');
    assert.equal(cached.body, 'abcd');
  });
});

test('unsafe URL is not cached', async () => {
  await withTempCache(async (cacheDir) => {
    const cache = createCrawlCache({ cacheDir });
    const entry = await cache.set('http://127.0.0.1/private', {
      url: 'http://127.0.0.1/private',
      body: 'nope',
      status: 200,
    });

    assert.equal(entry, null);
    assert.equal(await cache.has('http://127.0.0.1/private'), false);
  });
});
