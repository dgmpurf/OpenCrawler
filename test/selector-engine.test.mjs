import assert from 'node:assert/strict';
import test from 'node:test';

import { loadDefaultProfile } from '../src/parser/profile-loader.mjs';
import { extractArticleByProfile } from '../src/parser/selector-engine.mjs';

const EXAMPLE_HTML = `
  <html>
    <head>
      <meta property="og:title" content="Open Crawler">
      <meta name="twitter:title" content="Fallback Title">
      <meta name="author" content="Jane Doe">
      <meta property="article:published_time" content="2026-01-02T10:00:00Z">
      <meta name="description" content="meta description">
      <title>Document title</title>
    </head>
    <body>
      <main>
        <p>First paragraph.</p>
        <p>Second paragraph.</p>
      </main>
      <a href="/hello">hello</a>
      <a href="/about">about</a>
    </body>
  </html>
`;

test('extracts title from og:title', async () => {
  const profile = await loadDefaultProfile();
  const result = extractArticleByProfile(EXAMPLE_HTML, profile, 'https://example.com');

  assert.equal(result.title, 'Open Crawler');
  assert.equal(result.extraction.matchedSelectors.title, "meta[property='og:title']");
});

test('extracts h1 fallback title when meta title is missing', async () => {
  const profile = await loadDefaultProfile();
  const html = `
    <html>
      <head><title>Fallback doc title</title></head>
      <body><h1>Fallback heading</h1><main>Body text</main></body>
    </html>
  `;
  const result = extractArticleByProfile(html, profile, 'https://example.com');

  assert.equal(result.title, 'Fallback heading');
  assert.equal(result.extraction.matchedSelectors.title, 'h1');
});

test('extracts article text', async () => {
  const profile = await loadDefaultProfile();
  const result = extractArticleByProfile(EXAMPLE_HTML, profile, 'https://example.com');

  assert.equal(result.text.includes('First paragraph.'), true);
  assert.equal(result.text.includes('Second paragraph.'), true);
});

test('extracts author', async () => {
  const profile = await loadDefaultProfile();
  const result = extractArticleByProfile(EXAMPLE_HTML, profile, 'https://example.com');

  assert.equal(result.author, 'Jane Doe');
  assert.equal(result.extraction.matchedSelectors.author, 'meta[name=\'author\']');
});

test('extracts publishedAt', async () => {
  const profile = await loadDefaultProfile();
  const result = extractArticleByProfile(EXAMPLE_HTML, profile, 'https://example.com');

  assert.equal(result.publishedAt, '2026-01-02T10:00:00Z');
  assert.equal(result.extraction.matchedSelectors.publishedAt, "meta[property='article:published_time']");
});

test('extracts links with base URL', async () => {
  const profile = await loadDefaultProfile();
  const result = extractArticleByProfile(EXAMPLE_HTML, profile, 'https://example.com/blog');

  assert.equal(result.links.includes('https://example.com/hello'), true);
  assert.equal(result.links.includes('https://example.com/about'), true);
  assert.equal(result.links.length, 2);
});

test('records matchedSelectors and missingFields', async () => {
  const profile = await loadDefaultProfile();
  const html = `
    <html>
      <head><title>Incomplete</title></head>
      <body><article>Has content.</article></body>
    </html>
  `;
  const result = extractArticleByProfile(html, profile, 'https://example.com');

  assert.equal(result.extraction.matchedSelectors.title, 'title');
  assert.equal(result.extraction.matchedSelectors.content, 'article');
  assert.equal(result.extraction.missingFields.includes('author'), true);
  assert.equal(result.extraction.missingFields.includes('publishedAt'), true);
  assert.equal(result.extraction.missingFields.includes('description'), true);
});
