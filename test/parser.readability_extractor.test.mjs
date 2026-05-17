import { test } from 'node:test';
import assert from 'node:assert/strict';

import { extractReadableContent } from '../src/parser/readability-extractor.mjs';

test('extracts article paragraphs and prefers article content', () => {
  const html = `<main><p>Short nav</p></main>
    <article class="article-content">
      <h1>Main headline</h1>
      <p>First useful paragraph with enough detail for scoring.</p>
      <p>Second useful paragraph with more article body content.</p>
    </article>`;
  const result = extractReadableContent(html);
  assert.equal(result.method, 'readability');
  assert.equal(result.text.includes('First useful paragraph'), true);
  assert.equal(result.text.includes('Second useful paragraph'), true);
  assert.equal(result.content_blocks.some((block) => block.type === 'heading'), true);
});

test('ignores nav header footer sidebar and removes script style', () => {
  const html = `<header><p>Header noise</p></header>
    <aside><p>Sidebar noise</p></aside>
    <article><script>bad()</script><style>.x{}</style><p>Clean public article paragraph.</p></article>
    <footer><p>Footer noise</p></footer>`;
  const result = extractReadableContent(html);
  assert.equal(result.text.includes('Clean public article paragraph'), true);
  assert.equal(result.text.includes('Header noise'), false);
  assert.equal(result.text.includes('bad()'), false);
});

test('preserves blockquotes and list items while deduping duplicate paragraphs', () => {
  const html = `<article>
    <p>Duplicate paragraph with useful content.</p>
    <p>Duplicate paragraph with useful content.</p>
    <blockquote>Quoted public statement.</blockquote>
    <ul><li>List point one</li></ul>
  </article>`;
  const result = extractReadableContent(html);
  assert.equal(result.content_blocks.filter((block) => block.text === 'Duplicate paragraph with useful content.').length, 1);
  assert.equal(result.content_blocks.some((block) => block.type === 'blockquote'), true);
  assert.equal(result.content_blocks.some((block) => block.type === 'list_item'), true);
});
