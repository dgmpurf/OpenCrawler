# OpenCrawler Progress

## Platform Adapter Capability v2

Status: implemented.

- Added platform task contract and task type constants.
- Added task-capability registry APIs.
- Added task router and task result normalization.
- Added platform record shapes for posts, comments, and creators.
- Added capability metadata to all default adapters.
- Kept Bilibili task execution in mock mode without enabling real platform APIs.
- Safety constraints remain unchanged: no login, cookies, captcha, proxy rotation,
  anti-bot evasion, or private-data scraping.
- GitHub Actions CI remains intentionally deleted.

## Platform Adapter Capability v3.1

Status: implemented.

- Added normalized adapter metadata exposure through API.
- `/api/v1/adapters` now returns capability, safety, mode, and selectability flags in a
  normalized schema.
- Added `/api/v1/adapters/{adapter_id}` detail endpoint.
- Preserved unchanged crawl/start behavior and mock-first constraints.
- Bilibili remains mock-only (`mode=mock`, `real_mode_available=false`,
  `selectable_for_real=false`, `official_api_planned=true`).
- Added API tests for metadata exposure, adapter detail, and unknown adapter errors.
- GitHub Actions CI remains intentionally deleted.

## Validation notes

- New task-capability and router tests were added and pass in local validation runs.
- No live network calls are required by task routing tests.

## Firecrawl-like Map / Discovery v2

- Added `/api/v1/map` public endpoint.
- Discovery now combines:
  - `/sitemap.xml`
  - `robots.txt` sitemap hints
  - RSS/Atom `<link>` tags
  - HTML anchors
  - canonical links
  - OpenGraph URL
- Added fixture-first discovery tests and map API tests.
- Security checks reuse existing safe URL validation for discovered entries.
- Added discovery seed helper coverage through `discoverSitemapUrls` and `classifyDiscoveredUrl`.
- GitHub Actions remains intentionally deleted.

### Changed files

- `src/discovery/site-map.mjs`
- `src/api/server.mjs`
- `test/discovery.site-map.test.mjs`
- `test/api.map.test.mjs`
- `test/api.validation.test.mjs`
- `docs/crawler_capability_matrix.md`
- `docs/platform_capability_matrix.md`
- `docs/platform_sources.md`
- `docs/development_plan.md`
- `docs/implementation_backlog.md`
- `README.md`

### Validation notes

- `npm test` (map/discovery tests included).
- `npm run check`.
- `python -m pytest`.

### Known limitations

- Frontend discovery UI flow is not yet connected.
- Seed generation is currently consumed by tests and future crawler start plumbing.
- Existing crawl behavior remains mock/public-safe as before.
- No real Bilibili API or credentials are enabled.

## Crawler Capability Phase 5: Discover-and-start integration

- Added crawl seed builder in `src/discovery/seed-builder.mjs`:
  - priority rules by source/type
  - `include_types` / `exclude_types` filters
  - same-domain/external filtering
  - dedupe and max cap handling
  - unsafe URL rejection via existing security validation path
- Added `POST /api/v1/crawl/discover-and-start` integration endpoint:
  - `start_crawl=false` returns discovery and seed payload only
  - `start_crawl=true` starts crawl from built seeds and returns run info
- Added API + seed + map-discovery tests covering:
  - prioritization and dedupe
  - unsafe URL filtering
  - external filtering
  - dry-run seed return
  - crawl launch path
- Updated capability docs and demo notes to include bootstrap workflow.
- Kept crawl/start behavior backward compatible.

## Crawler Capability Phase 7: Content Extraction v2

- Added normalized extracted article model in `src/parser/extracted-article.mjs`.
- Added structured data extraction for JSON-LD Article/NewsArticle/BlogPosting, OpenGraph, Twitter card, canonical URL, meta description, and HTML language.
- Added lightweight readability-style extraction for public HTML pages.
- Added boilerplate cleaning and extraction quality scoring.
- Updated generic web extraction to prefer Content Extraction v2 output when it improves quality.
- Added `POST /api/v1/extract/preview` for fixture-first extraction preview.
- Added fixture-only parser and API tests; no live network tests are required.
- Safety constraints remain unchanged: no login, cookies, credentials, captcha bypass, proxy rotation, anti-bot evasion, private-data scraping, or real Bilibili API.

## Crawler Capability Phase 9: Optional live smoke tests

- Added local-only live smoke configuration and safe target fixtures under `tests/live/`.
- Added normal pytest coverage for safe defaults, unsafe target rejection, and absence of Bilibili real targets.
- Added a Windows-friendly `npm run smoke:live` wrapper that refuses to run unless `OPENCRAWLER_LIVE_TEST=1`.
- Live smoke tests are skipped by default and are not part of normal local validation.
- Bilibili remains mock-only; no real Bilibili API calls, credentials, cookies, login, captcha, proxy, stealth, anti-bot, or private-data behavior was added.
- GitHub Actions CI remains intentionally deleted.

## Crawler Capability Phase 10: Cache / Dedup / Fingerprint v2

- Added URL normalization for dedupe/cache keys.
- Added deterministic fingerprints for text, JSON, URL, content, and comments.
- Added local file-based crawl cache with TTL, capped body storage, stats, and clear support.
- Integrated optional cache metadata into the fetch pipeline.
- Added seed, URL, article, and comment dedup helpers.
- Integrated normalized URL dedupe into the crawl runner and discovery seed builder.
- Added comment dedup metadata for comment packs.
- Added `/api/v1/cache/stats` and `/api/v1/cache/clear`.
- Updated request validation for `use_cache`, `cache_ttl_seconds`, and `dedupe`.
- Added fixture/local tests for URL normalization, fingerprints, cache, dedup, fetch cache, crawl dedup stats, and cache API endpoints.
- Added `.opencrawler_cache/` and `cache/` to ignored runtime paths.
- Bilibili remains mock-only and real Bilibili API remains disabled.
- GitHub Actions CI remains intentionally deleted.

## Crawler Capability Phase 12: Error Taxonomy / Observability v2

- Added normalized error taxonomy and safe error normalization helpers.
- Added warning taxonomy with metadata sanitization.
- Added crawl event model and in-memory observability collector.
- Integrated fetch results with normalized error details, cache/retry warnings, and fetch lifecycle events.
- Integrated crawl runner with crawl lifecycle, URL enqueue/skip, duplicate, adapter, and observability summary metadata.
- Integrated generic extraction with low-quality/template-change warnings and extraction lifecycle events.
- Added API endpoints for observability summary, errors, events, and saved run debug reports.
- Added tests for taxonomy, warnings, events, collector behavior, fetch integration, crawl stats, API endpoints, and debug reports.
- Metadata sanitization redacts cookies, auth headers, tokens, secrets, credentials, API keys, and proxy fields.
- Bilibili remains mock-only; no real Bilibili API, credentials, login, cookies, captcha solving, proxy rotation, stealth, anti-bot evasion, private data scraping, or GitHub Actions CI workflow was added.

## Crawler Capability Phase 13: Adapter Quality Benchmark / Fixture Benchmark Suite

- Added local synthetic benchmark fixtures for generic web, The Paper, Jiemian, RSS, Atom, sitemap, and mock platform comment paths.
- Added expected-output JSON thresholds for required fields, content length, boilerplate exclusions, quality minimums, accepted extraction methods, and parser/comment counts.
- Added compact benchmark snapshot support using fingerprints, counts, quality, methods, and warnings instead of full article text.
- Added `scripts/benchmark-extraction.mjs` and `npm run benchmark:fixtures`.
- Added benchmark tests for fixture loading, expectation validation, quality grade calculation, deterministic snapshots, adapter coverage reporting, and no-network behavior.
- Adjusted Content Extraction v2 text selection so clean profile/readability/fallback content is preferred before plain whole-page text.
- Validation:
  - `npm test`: 220 passed.
  - `npm run check`: checked 46 crawler files.
  - `python -m pytest`: 15 passed, 5 skipped.
  - `npm run benchmark:fixtures`: 16/16 benchmark fixtures passed, 0 failed, 3 quality warnings.
- No live network calls, browser rendering, credentials, cookies, login, captcha solving, proxy rotation, stealth, anti-bot evasion, private-data scraping, real Bilibili API, or GitHub Actions workflow was added.

## Crawler Capability Phase 14: Minimal Crawler Dashboard / Debug UI

- Added `/crawler-debug` in Control UI for local crawler development and QA.
- Added `crawler-debug-api` helper functions for adapters, map preview, extraction preview, cache stats, cache clear, observability summary, normalized errors, and events.
- Added dashboard sections for:
  - adapter capabilities and Bilibili mock-only status
  - map/discovery preview
  - Content Extraction v2 preview
  - cache stats and guarded cache clear
  - observability summary
  - recent normalized errors/events
  - fixture benchmark command guidance.
- Added frontend tests for the dashboard view and API helper.
- Updated manual QA checklist for `/crawler-debug`.
- No real Bilibili API, credentials, login, cookies, captcha solving, proxy rotation, stealth, anti-bot evasion, private-data scraping, live-smoke default enablement, or GitHub Actions workflow was added.

## Crawler Capability Phase 15: Platform Search Mock v2

- Added mock-first `POST /api/v1/platforms/task` endpoint.
- Added Bilibili mock task implementations for `search`, `detail`, `comments`, and `creator`.
- Updated Bilibili capability metadata so search/detail/comments/creator are visible as mock-supported.
- Added synthetic Bilibili mock fixtures for search, detail, comments, and creator records.
- Extended `/crawler-debug` with Platform Task Preview backed by `/api/v1/platforms/task`.
- Updated platform source docs and capability matrices for Bilibili mock task coverage.
- Kept Bilibili real official API unavailable and disabled.
- No real platform API, credentials, login, cookies, captcha solving, proxy rotation, stealth, anti-bot evasion, private-data scraping, live-smoke default enablement, or GitHub Actions workflow was added.

## Crawler Capability Phase 17: Platform Batch Storage and Export

- Added local platform batch storage under `data/platform_batches/<batch_id>/`.
- Added JSONL export support under `exports/platform_batches/<batch_id>/`.
- Added Bilibili mock batch runner for `search -> detail -> comments`.
- Added API endpoints:
  - `POST /api/v1/platforms/batch`
  - `GET /api/v1/platforms/batches`
  - `GET /api/v1/platforms/batches/<batch_id>`
  - `DELETE /api/v1/platforms/batches/<batch_id>`
  - `POST /api/v1/platforms/batches/<batch_id>/export`
- Added CLI commands:
  - `node src/cli/main.mjs platform-batch --platform bilibili --keyword AI --tasks search,detail,comments --save`
  - `node src/cli/main.mjs platform-batch-export --batch-id <batch_id>`
- Sentigraph integration remains paused.
- Bilibili remains mock-only; real mode remains unavailable and disabled.
- No real platform API, credentials, login, cookies, captcha solving, proxy rotation, stealth, anti-bot evasion, private-data scraping, live-smoke default enablement, or GitHub Actions workflow was added.

## Crawler Capability Phase 18: Platform Batch Replay / Regression QA

- Added saved platform batch replay and regression QA support.
- Added replay checks for metadata schema, posts schema, details schema, comments schema, counts, Bilibili mock safety, real-mode claims, credentials/cookies, export compatibility, and dedupe consistency.
- Added compact Bilibili mock snapshot fixture under `tests/fixtures/platform_batches/snapshots/`.
- Added synthetic saved batch fixture under `tests/fixtures/platform_batches/bilibili_mock_basic/`.
- Added API endpoints:
  - `POST /api/v1/platforms/batches/<batch_id>/replay`
  - `GET /api/v1/platforms/batches/<batch_id>/qa-report`
- Added CLI command:
  - `node src/cli/main.mjs platform-batch-replay --batch-id <batch_id> --snapshot bilibili_mock_basic`
- Sentigraph integration remains paused.
- Bilibili remains mock-only; real mode remains unavailable and disabled.
- No real platform API, credentials, login, cookies, QR login, captcha solving, proxy rotation, stealth, anti-bot evasion, private-data scraping, live-smoke default enablement, or GitHub Actions workflow was added.

## Crawler Capability Phase 19: Multi-platform Mock Expansion

- Added synthetic mock task flows for Reddit, Weibo, Zhihu, and Tieba.
- Extended Reddit and Weibo adapters with mock `search`, `detail`, `comments`, and `creator` task methods while preserving existing safe public comment extraction methods.
- Added Zhihu and Tieba mock-only adapters.
- Updated adapter capability metadata so the new mock platforms expose mock support, disabled real mode, official API planned flags, and safety metadata.
- Extended platform batch execution so Reddit, Weibo, Zhihu, and Tieba support mock `search -> detail -> comments` batches.
- Added synthetic platform fixtures under `tests/fixtures/platforms/<platform>/`.
- Added replay snapshots for `reddit_mock_basic`, `weibo_mock_basic`, `zhihu_mock_basic`, and `tieba_mock_basic`.
- Added API tests covering task, batch, storage/export/replay, real-mode blocking, safety flags, and no external network calls.
- Sentigraph integration remains paused.
- Real platform APIs remain not implemented and disabled.
- No credentials, login, cookies, QR login, captcha solving, proxy rotation, stealth, anti-bot evasion, private-data scraping, live-smoke default enablement, or GitHub Actions workflow was added.

## Phase 20: Public Mode Readiness Design

Changed files:

- Added `docs/public_mode_readiness.md`.
- Added `docs/platform_real_mode_checklist.md`.
- Added `docs/platform_real_mode_matrix.md`.
- Added `config/platform_readiness.json`.
- Added readiness loader and real-mode guard modules.
- Extended `/api/v1/adapters` and added `/api/v1/platforms/readiness` endpoints.
- Added tests for readiness config, API visibility, and real-mode blocking.

Known limitations:

- This is a readiness design and guard layer only.
- Real platform crawling remains disabled.
- Bilibili official API mode remains not implemented.
- Sentigraph integration remains paused.
- Live smoke remains manual and disabled by default.

Next recommended step: choose one low-risk candidate for a reviewed public-safe contract design before enabling any real mode.

Validation run for Phase 20:

- `npm test`: 285 passed.
- `npm run check`: Checked 49 crawler files.
- `python -m pytest`: 15 passed, 5 skipped.
- `npm run build`: not run because no frontend files changed.
- `.github/workflows/ci.yml`: absent.

## Phase 21: Bilibili Official API Contract Design

Changed files:

- Added `docs/bilibili_official_api_contract.md`.
- Added `config/bilibili_official_api_contract.json`.
- Added `src/platforms/bilibili_contract.mjs`.
- Extended Bilibili readiness metadata with `official_api_contract`.
- Added `GET /api/v1/platforms/bilibili/official-api-contract`.
- Added `REAL_MODE_CONTRACT_ONLY` mapping for Bilibili real-mode requests.
- Added contract and API tests.

Known limitations:

- Bilibili official API remains contract-only.
- No real Bilibili API calls were added.
- No credentials, login, cookies, QR login, captcha bypass, proxy rotation, anti-bot evasion, stealth, or private-data scraping were added.
- Sentigraph integration remains paused.

Next recommended step: review the Bilibili official API contract before planning any implementation phase.

Validation run for Phase 21:

- `node --test test/bilibili.contract.test.mjs test/api.bilibili-contract.test.mjs test/platforms.readiness.test.mjs test/api.platform-readiness.test.mjs test/api.crawl-start.test.mjs test/api.platform-batches.test.mjs test/platforms.mock-expansion.test.mjs`: 61 passed.
- `npm test`: 297 passed.
- `npm run check`: Checked 49 crawler files.
- `python -m pytest`: 15 passed, 5 skipped.
- `npm run build`: not run because no frontend files changed.
- `.github/workflows/ci.yml`: absent.

## Phase 22: Generic Public Mode Hardening

Changed files:

- `src/adapters/generic-web.mjs`
- `src/adapters/the-paper.mjs`
- `src/adapters/jiemian.mjs`
- `src/api/server.mjs`
- `src/discovery/feed_seed_builder.mjs`
- `src/parser/boilerplate-cleaner.mjs`
- `config/platform_readiness.json`
- `scripts/benchmark-extraction.mjs`
- `test/adapters.registry.test.mjs`
- `test/benchmark-extraction.test.mjs`
- `test/public-mode.hardening.test.mjs`
- `tests/fixtures/public_mode/*.html`
- `tests/fixtures/public_mode/*.xml`
- `package.json`
- `README.md`
- `docs/generic_public_mode_audit.md`
- `docs/crawler_capability_matrix.md`
- `docs/platform_capability_matrix.md`
- `docs/platform_real_mode_matrix.md`
- `docs/public_mode_readiness.md`
- `docs/demo_checklist.md`
- `docs/development_plan.md`
- `docs/implementation_backlog.md`
- `docs/progress.md`
- `progress.md`

Summary:

- Hardened the safe public crawling path for `generic_web`, The Paper, Jiemian, RSS/Atom, sitemap, public HTML article extraction, discovery metadata, and extraction preview metadata.
- Marked generic public mode and public article adapters as `public_safe` and selectable for the allowed public real path while keeping high-risk platform real modes blocked.
- Added public-mode fixtures for JSON-LD, OpenGraph, readability fallback, boilerplate noise, canonical URL, RSS article seeds, sitemap article seeds, The Paper, and Jiemian.
- Added public-mode regression tests for extraction quality, seed generation, safety validation, preview metadata, and map metadata.
- Fixed feed/sitemap seed exclusion filtering so empty exclude patterns no longer reject every seed.
- Improved boilerplate cleanup for inline public-page noise such as recommendation labels, advertisement labels, and copyright labels.
- Added a `public_mode` benchmark group with total, pass/fail, average quality, and low-quality counts.

Known limitations:

- Public HTML extraction remains heuristic and fixture-driven by default.
- Optional browser rendering remains disabled by default.
- The Paper and Jiemian remain detail-only public adapters; comments are unsupported.
- Live smoke remains manual and skipped by default.
- Sentigraph integration remains paused.
- Bilibili official API mode remains contract-only and disabled.

Validation run for Phase 22:

- `node --test test/public-mode.hardening.test.mjs test/benchmark-extraction.test.mjs`: 26 passed.
- `npm test`: 315 passed.
- `npm run check`: Checked 49 crawler files.
- `python -m pytest`: 15 passed, 5 skipped.
- `npm run build`: not run because no frontend files changed.
- `.github/workflows/ci.yml`: absent.

Next recommended step: use the public-mode benchmark group and audit findings to add more safe synthetic article layouts before expanding any additional public-source adapters.

## Crawler Capability Phase 23 - Public News Adapter Expansion

Changed files:
- Added fixture-first public article adapters for 36Kr and Huxiu.
- Added selector profiles under site_profiles/36kr.json and site_profiles/huxiu.json.
- Registered 36Kr and Huxiu before generic_web so site-specific extraction wins when URLs match.
- Added public-mode synthetic fixtures, adapter/API tests, readiness metadata, URL classification coverage, and benchmark cases.
- Updated public-mode and platform documentation to describe 36Kr/Huxiu as public_safe article adapters.

Validation run:
- npm test: 330 passed.
- npm run check: Checked 52 crawler files.
- python -m pytest: 15 passed, 5 skipped.
- npm run benchmark:fixtures: 20/20 passed, 0 failed, 7 warnings.

Known limitations:
- 36Kr and Huxiu comments are not implemented.
- Fixture benchmark snapshots for the new 36Kr/Huxiu cases are intentionally missing for now and reported as warnings only.
- Extraction remains public HTML/metadata/selector/readability based; no login, cookies, proxy, captcha, or anti-bot behavior was added.
- Bilibili official API remains contract-only and disabled.
- Sentigraph integration remains paused.

Next recommended step:
- Add compact benchmark snapshots for 36Kr/Huxiu once the synthetic fixture outputs are accepted as stable, then consider the next public_safe news adapter candidate.

## Crawler Capability Phase 24 - Public News Adapter Template Generator

Changed files:
- Added scripts/scaffold-news-adapter.mjs for public-safe news adapter scaffolding.
- Added test/scaffold-news-adapter.test.mjs and wired it into npm test.
- Added npm run scaffold:news-adapter.
- Added docs/news_adapter_scaffold.md and updated README, crawler capability, development plan, backlog, and demo checklist docs.

Validation run:
- node --test test/scaffold-news-adapter.test.mjs: 9 passed.
- npm test: 339 passed.
- npm run check: Checked 52 crawler files.
- python -m pytest: 15 passed, 5 skipped.

Known limitations:
- The scaffold prints a readiness metadata draft instead of editing config/platform_readiness.json automatically.
- Generated adapters still require manual registry wiring and benchmark follow-up.
- The scaffold only supports public-safe article adapters; it does not support comments, login, cookies, credentials, captcha bypass, proxy rotation, anti-bot behavior, private data, Bilibili real API, or Sentigraph integration.

Next recommended step:
- Use the scaffold in a temporary output directory for the next candidate public news adapter, then promote only the reviewed profile, fixtures, readiness entry, and registry changes.

## Crawler Capability Phase 25 - More Public News Adapters via Scaffold

Changed files:
- Added scaffold-generated public article adapters for caixin_public and sina_news.
- Added site profiles under site_profiles/caixin_public.json and site_profiles/sina_news.json.
- Added synthetic public-mode fixtures and adapter tests for both adapters.
- Registered both adapters before generic_web and added public_safe readiness entries.
- Added adapter API, readiness, URL classification, and benchmark coverage for both adapters.
- Hardened scripts/scaffold-news-adapter.mjs for npm_config argument forwarding and stronger generated fixture quality.
- Updated scaffold and public-mode docs to record the workflow and Windows/npm argument note.

Scaffold commands run:
- npm run scaffold:news-adapter -- --id=caixin_public --display-name="Caixin Public / 财新公开页" --domains=caixin.com,www.caixin.com --url-patterns=/article/,/.html --public-safe --dry-run
- npm run scaffold:news-adapter -- --id=sina_news --display-name="Sina News / 新浪新闻公开页" --domains=sina.com.cn,news.sina.com.cn,www.sina.com.cn --url-patterns=/news/,/.shtml,/.html --public-safe --dry-run
- npm run scaffold:news-adapter -- --id=caixin_public --display-name="Caixin Public / 财新公开页" --domains=caixin.com,www.caixin.com --url-patterns=/article/,/.html --public-safe
- npm run scaffold:news-adapter -- --id=sina_news --display-name="Sina News / 新浪新闻公开页" --domains=sina.com.cn,news.sina.com.cn,www.sina.com.cn --url-patterns=/news/,/.shtml,/.html --public-safe

Validation run:
- node --test test/caixin_public.adapter.test.mjs test/sina_news.adapter.test.mjs test/public-news-adapters.test.mjs test/platforms.readiness.test.mjs test/benchmark-extraction.test.mjs test/scaffold-news-adapter.test.mjs: 54 passed.
- npm run benchmark:fixtures: 24/24 passed, 0 failed, 11 warnings.
- npm test: 350 passed.
- npm run check: Checked 54 crawler files.
- python -m pytest: 15 passed, 5 skipped.

Known limitations:
- caixin_public and sina_news are public article adapters only; comments, search, and creator tasks are not implemented.
- Benchmark snapshots for new public news fixtures remain missing and are warning-only.
- No login, cookies, credentials, captcha bypass, proxy rotation, anti-bot behavior, private-data scraping, Bilibili real API, or Sentigraph integration was added.
- Bilibili, Weibo, Zhihu, and Tieba real modes remain blocked.

Next recommended step:
- Add compact benchmark snapshots for 36Kr, Huxiu, Caixin Public, and Sina News once the synthetic fixture outputs are accepted as stable.

## 2026-05-17 - Crawler Capability Phase 26: Public Adapter Quality Review

- Added public adapter quality review for `generic_web`, `the_paper`, `jiemian`, `36kr`, `huxiu`, `caixin_public`, and `sina_news`.
- Added `npm run audit:public-adapters` to verify registry entries, site profiles, fixtures, tests, readiness metadata, benchmark expectations, capability metadata, and safety flags.
- Extended the fixture benchmark report with warning classification; current warning summary is `quality_borderline=3` and `accepted_fixture_limitation=8`.
- No new adapters were added, no warnings were hidden, and benchmark thresholds were not weakened.
- Bilibili official API remains contract-only and disabled; Bilibili, Weibo, Zhihu, and Tieba real modes remain blocked.
- Sentigraph integration remains paused, and GitHub Actions CI remains deleted.
- Validation: `npm test` 358 passed; `npm run check` checked 54 crawler files; `python -m pytest` 15 passed, 5 skipped; `npm run benchmark:fixtures` 24/24 passed with 11 classified warnings; `npm run audit:public-adapters` passed with 7 public-safe adapters and 0 issues.

## 2026-05-17 - Crawler Capability Phase 27: Public Adapter Maintenance Workflow

- Added `docs/public_adapter_maintenance_workflow.md` as the local workflow for adding, updating, deprecating, validating, documenting, and optionally tagging public-safe adapters.
- Added maintenance templates for adapter checklist and local validation reports under `docs/templates/`.
- Added `docs/release_tagging.md` with single-tag local tagging guidance and warnings against broad `git push --tags` use.
- Added `scripts/generate-maintenance-report.mjs`, which writes ignored local reports under `reports/maintenance/` without using git by default.
- Added `validate:public-adapters` to run local check, test, fixture benchmark, and public adapter audit without GitHub Actions.
- No new adapters were added. High-risk platform real modes remain blocked, and Bilibili official API remains contract-only and disabled.
- Sentigraph integration remains paused, and GitHub Actions CI remains deleted.
- Validation: focused maintenance tests 5 passed; `npm test` 363 passed; `npm run check` checked 54 crawler files; `python -m pytest` 15 passed, 5 skipped; `npm run benchmark:fixtures` 24/24 passed with 11 classified warnings; `npm run audit:public-adapters` passed with 7 public-safe adapters and 0 issues; `npm run validate:public-adapters` passed.

## 2026-05-17 - Crawler Capability Phase 28: Public Adapter Live Smoke Candidates

- Added disabled-by-default public adapter live smoke candidate framework with `config/live_smoke_candidates.json`.
- Added `src/live/live-smoke-candidates.mjs` for config loading, validation, env gating, candidate lookup, and dry-run plan building.
- Added metadata-only API endpoints: `GET /api/v1/live-smoke/candidates`, `GET /api/v1/live-smoke/candidates/{adapter_id}`, and `POST /api/v1/live-smoke/plan`.
- Added `npm run smoke:live:plan` and `scripts/live-smoke-plan.mjs`; the planner performs no network calls and reports `OPENCRAWLER_LIVE_TEST=1` gating.
- Added `docs/public_adapter_live_smoke_candidates.md` and updated public adapter maintenance, quality, capability, demo, and planning docs.
- Candidate config includes `generic_web`, `the_paper`, `jiemian`, `36kr`, `huxiu`, `caixin_public`, and `sina_news`; all are disabled by default. Site-specific candidates require manual public URLs unless a stable safe URL is later reviewed.
- Bilibili, Weibo, Zhihu, and Tieba real modes are excluded from candidates and remain blocked. Bilibili official API remains contract-only and disabled.
- No live smoke was run, no live network calls were added to tests, Sentigraph remains paused, and GitHub Actions CI remains deleted.
- Validation: focused live-smoke candidate tests 13 passed; `npm test` 376 passed; `npm run check` checked 54 crawler files; `python -m pytest` 15 passed, 5 skipped; `npm run benchmark:fixtures` 24/24 passed with 11 classified warnings; `npm run audit:public-adapters` passed with 7 public-safe adapters and 0 issues; `npm run validate:public-adapters` passed; `npm run smoke:live:plan` showed `Enabled now: false` and no network execution.

## Phase 29 - Live Smoke Manual Runner

- Added `scripts/live-smoke-runner.mjs` hardening for manual public-safe smoke checks.
- Added dry-run behavior with no network calls.
- Added normalized report output and optional ignored report path under `reports/live-smoke/`.
- Added tests for env gating, dry-run safety, adapter filtering, unsafe URL rejection, high-risk platform rejection, package script safety, and GitHub Actions absence.
- Live smoke remains disabled by default and outside normal validation.
- High-risk platform real modes remain blocked.
- Bilibili official API remains contract-only and disabled.
- GitHub Actions CI remains deleted.

## Phase 30 - Real API Readiness Review

- Added `docs/real_api_readiness_review.md`.
- Added `config/real_api_readiness_review.json`.
- Added `src/platforms/real-api-readiness-review.mjs`.
- Added `GET /api/v1/platforms/real-api-readiness` and per-platform candidate endpoint.
- Recommended Reddit official/public API contract design as the next contract-only candidate.
- No real APIs were implemented or enabled.
- Bilibili remains contract-only and disabled.
- Weibo, Zhihu, and Tieba real modes remain blocked.
- GitHub Actions CI remains deleted.

## Phase 30 - Official Platform Access Inventory

- Added `config/platform_access_inventory.json`.
- Added `docs/platform_access_inventory.md`.
- Added `src/platforms/platform-access-inventory.mjs`.
- Added `GET /api/v1/platforms/access-inventory` and per-platform access endpoint.
- Merged matching access status into `/api/v1/adapters` metadata.
- Extended real-mode guard to block real-mode comments when `comment_api_status` is not `documented`.
- Recorded Xiaohongshu and Douyin developer access as approved while keeping comments unconfirmed and real modes disabled.
- Recorded Weibo blocked, Bilibili pending, Reddit pending, and YouTube not applied with documented comments.
- No real APIs, credentials, login/cookie/captcha/proxy/anti-bot behavior, Sentigraph integration, or GitHub Actions workflow were added.

## License cleanup phase - Dual-license OpenCrawler

- Replaced the root license routing notice with an OpenCrawler dual-license model: AGPL-3.0-or-later for community/open use and commercial licensing by separate written agreement.
- Added `COPYING.AGPL`, `COMMERCIAL-LICENSE.md`, `NOTICE.md`, `THIRD_PARTY_LICENSES.md`, and `docs/license_strategy.md`.
- Preserved the upstream OpenClaw MIT license text under `third_party_licenses/OpenClaw-MIT-LICENSE.txt`.
- Updated `package.json` project identity from OpenClaw metadata to OpenCrawler metadata and added `npm run audit:license`.
- Added local license metadata audit coverage and tests.
- No crawler runtime behavior, real platform APIs, credentials, API keys, cookies, tokens, secrets, or GitHub Actions workflow files were added.
- Legal review remains a TODO before using the commercial license path in signed agreements.
