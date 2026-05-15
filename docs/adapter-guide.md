# Adapter Guide

This crawler uses adapter modules so each web source is isolated behind the same minimal contract.

## How a new adapter is built

1. Create an adapter file under `src/adapters/`.
2. Export at least:
   - `id`
   - `name`
   - `matchUrl(url)`
   - optional `extractContent(url, context)` and/or `extractComments(url, context)`
3. Use existing safe URL validation helpers from `src/core/security.mjs`.
4. Use `fetchHtml` from `src/core/fetcher.mjs` for network access.
5. Register the adapter in `src/adapters/registry.mjs`.

## How to create a site profile

1. Add a JSON profile under `site_profiles/`.
2. Describe fields and fallback selectors, e.g. `title`, `content`, `author`, `publishedAt`, `description`, `images`, `links`.
3. Keep multiple selectors for each field; the first matching selector is used.
4. Add the profile field version and extraction metadata in `article`.

Example minimal profile section:

```json
{
  "article": {
    "title": {
      "selectors": ["meta[property='og:title']", "h1", "title"],
      "attr": "content",
      "fallbackAttr": "text"
    }
  }
}
```

## How to add fixtures

1. Add HTML fixtures under `test/fixtures/<adapter-id>/`.
2. Keep them small and synthetic.
3. Include representative structure: title, body text, author/source, published time, links, and images where needed.
4. Use fixtures instead of live network HTML in unit tests.

## How to add tests

1. Add a new adapter test file under `test/`.
2. Mock `globalThis.fetch` so no live network is needed.
3. Assert:
   - domain matching
   - selector extraction
   - metadata outputs (including matches and missing fields)
   - adapter selection order
4. Keep tests deterministic.

## How to register the adapter

1. Import your adapter in `src/adapters/registry.mjs`.
2. Add it to `defaultAdapters` before `generic-web` when it has priority.
3. Keep fallback behavior so generic web still handles unknown safe sites.

## How the second adapter reused the same profile system

The second website adapter in this repository (Jiemian) reuses the existing profile pipeline:

1. Add a site profile in `site_profiles/`.
2. Use `extractArticleByProfile` + `normalizeExtractedArticle` in the adapter.
3. Use `detectTemplateChange` against a local signature baseline.
4. Fall back to universal parser only when profile extraction quality is low.

This keeps behavior consistent with The Paper and avoids a second parsing approach.

## Why site-specific adapters must run before generic-web

`generic-web` is the fallback adapter for all other safe URLs.
For domain-specific structures, registry ordering ensures:

1. specific adapters get first match.
2. domain-specific extraction runs with tuned selectors.
3. generic parser is used only when no site adapter matches.

The `defaultAdapters` order is therefore:

- bilibili
- reddit
- weibo
- the-paper
- jiemian
- generic-web

## Why fixture tests are required before live crawling

- Fixtures define the expected extraction shape before any live trial.
- They make schema and metadata assertions deterministic.
- They prevent false positives from unstable network pages and layout drift.
- They protect CI from brittle live-site changes.

## What not to do

- No login scraping.
- No captcha bypass.
- No proxy rotation.
- No anti-bot evasion.
- No private data scraping.
- No mandatory live network tests.
