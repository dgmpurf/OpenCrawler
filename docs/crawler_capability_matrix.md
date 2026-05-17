# Crawler Capability Matrix (Platform Adapter Capability v2)

This is the working matrix for task-oriented adapter capability checks.

| platform | search | detail | comments | nested_comments | creator | mock | public_mode | official_api_planned | discovery | safety_notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| generic_web | no | yes | no | no | no | no | yes | no | yes | Safe HTTP/HTML extraction and Firecrawl-like map discovery. |
| bilibili | yes (mock) | yes (mock) | yes (mock) | yes (mock) | yes (mock) | yes | no | yes | no | Mock-only platform task flow for search/detail/comments/creator. |
| reddit | yes (mock) | yes (mock) | yes (mock/public) | yes (mock/public) | yes (mock) | yes | yes | yes | no | Mock task flow added; legacy public comment extraction remains available. |
| weibo | yes (mock) | yes (mock) | yes (mock/public) | yes (mock/public) | yes (mock) | yes | yes | yes | no | Mock task flow added; legacy public comment extraction remains available. |
| zhihu | yes (mock) | yes (mock) | yes (mock) | yes (mock) | yes (mock) | yes | no | yes | no | Synthetic mock task flow only. |
| tieba | yes (mock) | yes (mock) | yes (mock) | yes (mock) | yes (mock) | yes | no | yes | no | Synthetic mock task flow only. |
| the_paper | no | yes | no | no | no | no | yes | no | no | Article profile extraction only. |
| jiemian | no | yes | no | no | no | no | yes | no | no | Article profile extraction only. |

## Platform batch storage and export

Phase 17 adds mock-first batch persistence for platform tasks.

- `POST /api/v1/platforms/batch` can run `search -> detail -> comments` for Bilibili, Reddit, Weibo, Zhihu, and Tieba in mock mode and save only when `save=true`.
- Saved results are local runtime data under `data/platform_batches/`.
- `GET /api/v1/platforms/batches` and `GET /api/v1/platforms/batches/<batch_id>` inspect saved batch metadata and results.
- `POST /api/v1/platforms/batches/<batch_id>/export` writes JSONL exports under `exports/platform_batches/`.
- Real mode, credentials, login, cookies, captcha solving, proxy rotation, anti-bot evasion, private-data scraping, and Sentigraph integration remain out of scope.

## Platform batch replay and regression QA

- Saved platform batches can be replayed through `POST /api/v1/platforms/batches/<batch_id>/replay`.
- `GET /api/v1/platforms/batches/<batch_id>/qa-report` returns a compact local QA report.
- Replay snapshots cover Bilibili, Reddit, Weibo, Zhihu, and Tieba mock basics.
- Checks validate schema, counts, mock safety metadata, disabled real mode, no credentials/cookies, export compatibility, and dedupe consistency.

## Discovery capability meaning

- `discovery`: route/source-level URL discovery with `sitemap`, `robots`, RSS/Atom, anchors, canonical, and OpenGraph.
- `detail`: generic web detail extraction now uses Content Extraction v2 with JSON-LD, OpenGraph, selector profiles, readability, and fallback parsing.

### Discovery seed integration

- Discovery items now carry `type` and `source`, then pass through seed building for crawl planning.
- `POST /api/v1/crawl/discover-and-start` can:
  - return dry-run seed plans when `start_crawl=false`;
  - run crawl immediately when `start_crawl=true`;
  - return both discovery result and crawl summary in one response.
- Safe defaults for seed launch remain strict: same-domain only and external filtering enabled unless explicitly overridden.
- Unknown and external types are still excluded unless explicitly allowed.

## Capability meaning

- `mock`: adapter can run without live platform network.
- `public_mode`: adapter currently exposes safe public content/comments logic.
- `official_api_planned`: planned real-mode work is documented but not active.
- `nested_comments`: returned comments may contain nested replies in `replies`.

## Content Extraction v2

- Public article extraction now normalizes title, description, text, author, timestamps, canonical URL, images, links, content blocks, metadata, and extraction diagnostics.
- Extraction priority is JSON-LD, OpenGraph/meta, selector profile, readability, universal fallback, then plain text fallback.
- Boilerplate cleaning removes duplicate and common recommendation/footer/login noise while avoiding over-cleaning short valid content.
- `POST /api/v1/extract/preview` accepts fixture/raw HTML by default and only fetches live pages when `use_live_fetch=true` is explicitly set.
- No login, cookies, credentials, captcha bypass, proxy rotation, anti-bot evasion, or private network access is added.

## Optional live smoke tests

- Live smoke tests are local-only and disabled unless `OPENCRAWLER_LIVE_TEST=1`.
- Normal `npm test` and `python -m pytest` runs do not crawl public websites.
- `tests/live/live_targets.json` contains a tiny safe target list and excludes Bilibili real URLs.
- Live smoke checks cover local API health, generic public extraction, map discovery, and optional browser rendering when explicitly enabled.
- Browser rendering smoke stays disabled unless `OPENCRAWLER_LIVE_ALLOW_BROWSER_RENDERING=true` and the local renderer is available.
- The live path keeps the same safety model: no login, cookies, credentials, captcha bypass, proxy rotation, stealth plugins, anti-bot evasion, or private-data scraping.

## Cache / Dedup / Fingerprint v2

- URL normalization now strips common tracking parameters, removes fragments, sorts query parameters, removes default ports, and keeps meaningful query parameters.
- Fingerprints cover URLs, text content, JSON payloads, and comments with deterministic hashes and whitespace-stable text normalization.
- Discovery seed building dedupes normalized URLs and records duplicate source provenance in seed metadata.
- Crawl runs expose `stats.dedup` with input, unique, and duplicate URL counts plus article/comment duplicate counters.
- Comment extraction paths dedupe returned comments and attach `comments_metadata` with original and deduped counts.
- Optional local fetch caching stores only capped public response bodies and excludes sensitive metadata.
- Cache endpoints expose local stats and clear operations through `/api/v1/cache/stats` and `/api/v1/cache/clear`.
- Generated cache directories are ignored by git, and GitHub Actions CI remains intentionally deleted.

## Error Taxonomy and Observability v2

- Crawl failures are normalized into stable error codes across safety, network, HTTP, parse, adapter, cache, dedup, render, policy, and unknown categories.
- Warning codes cover cache hits/misses, duplicate skips, low-quality extraction, template changes, retry scheduling, Retry-After handling, robots availability, and host cooldowns.
- Crawl events cover crawl lifecycle, fetch lifecycle, extraction lifecycle, adapter selection/failure, duplicate detection, cache hits/stores, and optional render lifecycle events.
- `stats.observability` summarizes event counts, error codes, warning codes, adapters, hosts, fetch outcomes, cache hits, and extraction outcomes.
- API visibility is available through `/api/v1/observability/summary`, `/api/v1/observability/errors`, `/api/v1/observability/events`, and `/api/v1/runs/<runId>/debug-report`.
- Metadata sanitization redacts cookies, auth headers, tokens, secrets, credentials, API keys, and proxy fields before events or reports are returned.
- No login, cookies, credentials, captcha bypass, proxy rotation, stealth, anti-bot evasion, private-data scraping, or real Bilibili mode was added.

## Fixture Benchmark Suite

- Adapter and parser quality can now be checked with local synthetic fixtures under `test/fixtures/benchmark/`.
- Covered paths include generic web extraction, The Paper, Jiemian, RSS, Atom, sitemap urlsets, sitemap indexes, and mock comment normalizers.
- Expected-output files define required title/text/metadata thresholds and boilerplate text that must not leak into extracted results.
- Compact snapshots use hashes and counts instead of full article text to avoid storing copyrighted long-form content.
- `npm run benchmark:fixtures` runs the suite without live network calls, browser rendering, credentials, or real platform APIs.
- Live smoke remains a separate manual path, and GitHub Actions CI remains intentionally deleted.

## Next step

The next expansion phase should use benchmark results, cache/dedup metadata, and
observability summaries to improve crawl planning, retry decisions, and frontend
preview explainability without enabling unsafe platform modes.

## Phase 20: Public and Official API Readiness

OpenCrawler now separates mock, public-safe, official-api-planned, official-api-ready, disabled, and config-blocked platform modes. This adds API-visible readiness metadata without enabling real platform crawling. Social platforms remain mock-first, Bilibili remains mock-only, and real-mode requests are blocked by a shared guard until a separate reviewed implementation exists.

## Phase 22: Generic Public Mode Hardening

- `generic_web`, The Paper, and Jiemian now explicitly represent the safe public real-mode path.
- Public-mode fixture coverage exercises JSON-LD, OpenGraph, readability fallback, boilerplate cleaning, canonical URLs, RSS-to-seed, sitemap-to-seed, and public article adapters.
- Extract preview responses include public-safe mode, adapter, credential, extraction, and safety metadata without breaking the existing shape.
- Map responses include public-safe mode, same-domain default, blocked unsafe URL count, and discovery source metadata.
- Fixture benchmarks now include a `public_mode` group with total, pass/fail, average quality, and low-quality counts.
- High-risk platform real modes remain disabled, and Bilibili official API mode remains contract-only.

## Phase 23: Public News Adapter Expansion

- Added fixture-first public article adapters for 36Kr and Huxiu.
- Both adapters are `public_safe`, `detail=true`, `comments=false`, `requires_credentials=false`, and `selectable_for_real=true` for public article pages only.
- Added selector profiles, synthetic fixtures, benchmark cases, and registry/API tests for both adapters.
- Discovery classification now treats 36Kr `/p/` URLs and Huxiu `/article/*.html` URLs as article-like without enabling social-platform real modes.
- No login, cookies, credentials, captcha bypass, proxy rotation, anti-bot evasion, private-data scraping, Sentigraph integration, or GitHub Actions workflow was added.

## Phase 24 - Public news adapter scaffold

The crawler capability matrix now includes a scaffold workflow for adding fixture-first public news adapters. The scaffold generates selector profiles, adapter skeletons, synthetic fixtures, tests, and readiness metadata drafts for public-safe article extraction only.

Scope:
- Public HTML article pages.
- Selector profile extraction plus Content Extraction v2 fallback.
- Local fixture tests and local validation only.
- No login, cookies, credentials, captcha bypass, proxy rotation, anti-bot behavior, private-data scraping, Bilibili real API, or Sentigraph integration.

## Phase 25 - Scaffolded public news adapters

Added public-safe article adapters generated through `npm run scaffold:news-adapter`:

| Adapter | Mode | Detail | Comments | Search | Creator | Public mode | Requires credentials |
| --- | --- | --- | --- | --- | --- | --- | --- |
| caixin_public | public_safe | yes | no | no | no | yes | no |
| sina_news | public_safe | yes | no | no | no | yes | no |

Both use synthetic fixtures, selector profiles, Content Extraction v2, and benchmark coverage. High-risk platform real modes remain blocked.

## Phase 26 - Public Adapter Quality Review

Added `npm run audit:public-adapters` to inspect public-safe adapter registry coverage, metadata, readiness entries, site profiles, fixtures, tests, and benchmark expected outputs.

Current audit:
- public_safe adapters: 7
- issues: 0
- warnings: 0

Benchmark warnings are classified by type. Current benchmark warnings are 3 `quality_borderline` generic fixture warnings and 8 accepted missing-snapshot warnings for newer public news adapters.

## Optional live smoke candidate planning

Public-safe adapters now have an optional live smoke candidate framework. It adds candidate metadata and dry-run planning only:

- `config/live_smoke_candidates.json` stores disabled-by-default candidates.
- `GET /api/v1/live-smoke/candidates` exposes metadata.
- `POST /api/v1/live-smoke/plan` returns a dry-run plan without fetching network resources.
- `npm run smoke:live:plan` prints the same local planning information.

Live smoke remains manual and is not part of default tests or validation.
