import { test } from 'node:test';
import assert from 'node:assert/strict';

import { extractStructuredData } from '../src/parser/structured-data.mjs';

test('extracts JSON-LD NewsArticle title date and author', () => {
  const html = `<html lang="en"><head>
    <script type="application/ld+json">{
      "@context":"https://schema.org",
      "@type":"NewsArticle",
      "headline":"Structured headline",
      "datePublished":"2026-01-02T10:00:00Z",
      "author":{"name":"Reporter One"},
      "image":"https://example.com/img.jpg"
    }</script>
  </head></html>`;
  const result = extractStructuredData(html);
  assert.equal(result.article.title, 'Structured headline');
  assert.equal(result.article.published_at, '2026-01-02T10:00:00Z');
  assert.equal(result.article.author, 'Reporter One');
  assert.equal(result.article.images[0], 'https://example.com/img.jpg');
});

test('handles multiple JSON-LD blocks and prefers article types', () => {
  const html = `<script type="application/ld+json">{"@type":"BreadcrumbList","name":"Trail"}</script>
    <script type="application/ld+json">{"@type":"BlogPosting","headline":"Blog title"}</script>`;
  const result = extractStructuredData(html);
  assert.equal(result.article.title, 'Blog title');
  assert.equal(result.metadata.structured_data.json_ld.length, 2);
});

test('ignores malformed JSON-LD without crashing', () => {
  const result = extractStructuredData('<script type="application/ld+json">{bad json</script>');
  assert.equal(result.article.title, '');
  assert.equal(result.warnings.length > 0, true);
});

test('extracts OpenGraph Twitter canonical and language metadata', () => {
  const html = `<html lang="zh-CN"><head>
    <meta property="og:title" content="OG title">
    <meta property="og:description" content="OG desc">
    <meta property="og:image" content="https://example.com/og.jpg">
    <meta name="twitter:title" content="Twitter title">
    <link rel="canonical" href="https://example.com/article/a">
  </head></html>`;
  const result = extractStructuredData(html);
  assert.equal(result.article.title, 'OG title');
  assert.equal(result.article.description, 'OG desc');
  assert.equal(result.article.canonical_url, 'https://example.com/article/a');
  assert.equal(result.article.language, 'zh-CN');
  assert.equal(result.article.images.includes('https://example.com/og.jpg'), true);
});
