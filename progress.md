# Crawler Capability Phase 2 Progress

## Platform Adapter Capability v2 Progress

- Added platform task contract and task types.
- Added task-capability registry APIs (`getPlatformAdapters`, `findAdapterForTask`,
  `findAdaptersByTask`, `listPlatformCapabilities`).
- Added task router and normalized task results.
- Added platform record normalization for posts/comments/creators.
- Added capability metadata to all default adapters.
- Kept Bilibili in mock-only task mode.
- Kept safe-mode constraints (no login, no cookies, no captcha bypass, no proxy
  rotation, no anti-bot evasion, no private data scraping).

## Next recommended step

- Expose capability-aware API/docs surfaces and keep task routing on safe mock/public
  paths.

## Summary

- Reviewed MediaCrawler as an architecture reference for multi-platform crawler
  planning.
- Added documentation for the license/safety boundary and recorded that no
  MediaCrawler source code was copied, imported, vendored, or adapted.
- Defined OpenCrawler's own platform capability model and task vocabulary.
- Added a platform capability matrix for current adapters and future planning
  placeholders.
- Extended adapter contract JSDoc with optional non-breaking capability,
  safety, mode, task, and output schema metadata.
- Sentigraph integration remains paused.
- Current focus is crawler capability strengthening.

## Changed files

- `docs/reference_mediacrawler.md`
- `docs/crawler_platform_model.md`
- `docs/platform_capability_matrix.md`
- `src/adapters/contract.mjs`
- `README.md`
- `progress.md`

## Tests run

- `npm test` - 127 passed
- `npm run check` - checked 28 crawler files
- `python -m pytest` - 12 passed

## Known limitations

- This phase does not implement any new platform crawler.
- Future XHS, Douyin, Kuaishou, Tieba, and Zhihu rows are roadmap placeholders
  only.
- Login, cookies, QR login, CDP browser state, proxy pools, captcha solving,
  anti-bot evasion, and private-data scraping remain out of scope.

## Next recommended step

- Platform Adapter Capability v2: expose adapter capability metadata from the
- Registry/API/frontend surfaces without enabling unsafe real modes.

## Platform Adapter Capability v3.1

- Exposed platform capability and safety metadata via API.
- Added `/api/v1/adapters/{adapter_id}` lookup endpoint with `ADAPTER_NOT_FOUND` error.
- Added API tests for normalized capability metadata and bilibili mock-only flags.
- Kept existing crawl/start behavior unchanged.
- Frontend mock preview workflow remains intact; API-based platform list discovery is
  a backlog item.

### Changed files

- `src/api/server.mjs`
- `test/api.server.test.mjs`
- `docs/platform_capability_matrix.md`
- `docs/platform_sources.md`
- `docs/crawler_platform_model.md`
- `docs/platform_sources.md`
- `docs/demo_checklist.md`
- `docs/development_plan.md`
- `docs/implementation_backlog.md`
- `docs/progress.md`
- `progress.md`
- `README.md`

### Validation notes

- `npm test`: passing in the project's current local test baseline.
- `npm run check`: local checks pass for touched API/docs surface files.
- `python -m pytest`: existing backend checks pass.

### Known limitations

- Frontend still uses curated static platform sources; dynamic adapter rendering from
  `/api/v1/adapters` is still pending.
- Existing crawls remain mock/public-safe first with no real platform credentials.
- No live network calls are required in API metadata tests.

### Next recommended step

- Consume adapter metadata in frontend source lists and keep planner/task compatibility in sync.

# Phase 13 Progress

## Changed Files

- `src/agent/agent-contract.mjs`
- `src/agent/session-store.mjs`
- `src/agent/agent-runtime.mjs`
- `src/agent/planners/rule-based-planner.mjs`
- `src/agent/url-detection.mjs`
- `src/agent/response-builder.mjs`
- `src/api/server.mjs`
- `src/cli/main.mjs`
- `test/agent.url-detection.test.mjs`
- `test/agent.session-store.test.mjs`
- `test/agent.rule-based-planner.test.mjs`
- `test/agent.runtime.test.mjs`
- `test/api.agent.test.mjs`
- `docs/tools.md`
- `docs/agent-runtime.md`
- `README.md`
- `package.json`

## Tests Run

- `npm test`
- `npm run check`

## Known Limitations

- Agent planning is rule-based only.
- No real LLM provider calls are included.
- Sessions are in-memory only and are lost when the process exits.
- Tool execution is limited to registered tools.
- No browser automation, shell execution, database, frontend, new websites, login scraping, captcha bypass, proxy rotation, anti-bot evasion, cookie scraping, or private-data scraping was added.
- Tests use fake tool/runtime implementations and do not perform live network requests.

## Next Recommended Step

- Add a real model-provider planning interface behind the same planner contract, keeping rule-based planner as the deterministic test provider.

# Phase 14: Firecrawl-like Map / Discovery v2

## Changed Files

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
- `docs/demo_checklist.md`
- `docs/progress.md`
- `README.md`
- `progress.md`

## Validation Notes

- `npm test` (map/discovery surface tests added and included)
- `npm run check`
- `python -m pytest`

## Known limitations

- Discovery uses safe URL validation and conservative defaults.
- Frontend consumption of `/api/v1/map` is still a follow-up task.
- No real web access is required by discovery tests.
- Bilibili remains mock-only and no real Bilibili API mode was introduced.

# Crawler Capability Phase 5: discover-and-start seed workflow

## Changed files

- `src/discovery/seed-builder.mjs`
- `src/discovery/site-map.mjs`
- `src/api/request-validation.mjs`
- `src/api/server.mjs`
- `test/discovery.seed-builder.test.mjs`
- `test/discovery.site-map.test.mjs`
- `test/api.discover-and-start.test.mjs`
- `test/api.validation.test.mjs`
- `docs/crawler_capability_matrix.md`
- `docs/platform_capability_matrix.md`
- `docs/platform_sources.md`
- `docs/development_plan.md`
- `docs/implementation_backlog.md`
- `docs/demo_checklist.md`
- `docs/progress.md`
- `README.md`

## Validation notes

- `npm test` (phase 5 discovery/crawl/bootstrap tests added)
- `npm run check`
- `python -m pytest`

## Known limitations

- Seed building is currently API-level bootstrap only and not yet wired to frontend UI.
- Crawl/start compatibility is preserved by adding a wrapper endpoint instead of changing existing `/api/v1/crawl/start`.
- External/private/unsafe URL protections are inherited and kept strict.
- Bilibili remains mock-only.

# Crawler Capability Phase 7: Content Extraction v2

## Changed files

- `src/parser/extracted-article.mjs`
- `src/parser/structured-data.mjs`
- `src/parser/readability-extractor.mjs`
- `src/parser/boilerplate-cleaner.mjs`
- `src/parser/extraction-quality.mjs`
- `src/parser/content-extractor-v2.mjs`
- `src/adapters/generic-web.mjs`
- `src/api/request-validation.mjs`
- `src/api/server.mjs`
- `test/parser.structured_data.test.mjs`
- `test/parser.readability_extractor.test.mjs`
- `test/parser.boilerplate_cleaner.test.mjs`
- `test/parser.extraction_quality.test.mjs`
- `test/api.extract_preview.test.mjs`
- `package.json`
- `README.md`
- `docs/crawler_capability_matrix.md`
- `docs/development_plan.md`
- `docs/implementation_backlog.md`
- `docs/demo_checklist.md`
- `docs/progress.md`

## Validation notes

- Added fixture-only parser and extraction preview tests.
- Full requested validation remains local only.

## Known limitations

- Content Extraction v2 is HTML-only and does not add browser rendering.
- Live preview fetch is disabled by default and must pass existing safe URL validation when enabled.
- No real Bilibili API, credentials, login, cookies, captcha solving, proxy rotation, anti-bot evasion, or private-data scraping was added.

# Crawler Capability Phase 9: optional live smoke framework

## Changed files

- `tests/live/live_config.py`
- `tests/live/live_targets.json`
- `tests/live/test_live_smoke.py`
- `tests/test_live_config.py`
- `scripts/live-smoke.mjs`
- `package.json`
- `README.md`
- `docs/crawler_capability_matrix.md`
- `docs/development_plan.md`
- `docs/implementation_backlog.md`
- `docs/demo_checklist.md`
- `docs/progress.md`
- `progress.md`

## Validation notes

- Live smoke tests are skipped unless `OPENCRAWLER_LIVE_TEST=1`.
- Normal pytest coverage verifies safe defaults, unsafe target rejection, and that Bilibili real targets are not configured.
- The live smoke target list uses only safe public URLs and small limits.

## Known limitations

- Live smoke tests require a local OpenCrawler API server for API endpoint checks.
- Browser rendering smoke is opt-in and skips when the renderer endpoint is unavailable.
- No GitHub Actions workflow was added or restored.

# Crawler Capability Phase 10: Cache / Dedup / Fingerprint v2

## Changed files

- `src/core/url-normalizer.mjs`
- `src/core/fingerprint.mjs`
- `src/core/dedup.mjs`
- `src/cache/crawl-cache.mjs`
- `src/core/fetcher.mjs`
- `src/discovery/seed-builder.mjs`
- `src/cli/crawl-runner.mjs`
- `src/adapters/generic-web.mjs`
- `src/api/request-validation.mjs`
- `src/api/server.mjs`
- `test/url-normalizer.test.mjs`
- `test/fingerprint.test.mjs`
- `test/cache.crawl-cache.test.mjs`
- `test/dedup.test.mjs`
- `test/fetcher.test.mjs`
- `test/discovery.seed-builder.test.mjs`
- `test/crawl-runner.dedup.test.mjs`
- `test/api.validation.test.mjs`
- `test/api.server.test.mjs`
- `scripts/check-crawler.mjs`
- `.gitignore`
- `package.json`
- `README.md`
- `docs/crawler_capability_matrix.md`
- `docs/development_plan.md`
- `docs/implementation_backlog.md`
- `docs/demo_checklist.md`
- `docs/progress.md`
- `progress.md`

## Validation notes

- Local validation only.
- Live smoke remains skipped unless explicitly enabled with `OPENCRAWLER_LIVE_TEST=1`.
- Cache tests use temp directories and no live network requests.

## Known limitations

- Cache is local JSON data, not a database.
- Cache pruning beyond TTL and manual clear is not yet implemented.
- Cache hit/miss and dedup stats are backend-visible but not yet surfaced in frontend UI.
- No real Bilibili API, credentials, login, cookies, captcha solving, proxy rotation, stealth, anti-bot evasion, or private-data scraping was added.

## Next recommended step

- Surface cache and dedup metadata in frontend/debug previews and use it to improve crawl planning decisions.

# Crawler Capability Phase 12: Error Taxonomy / Observability v2

## Changed files

- `src/core/error-taxonomy.mjs`
- `src/core/warnings.mjs`
- `src/core/crawl-events.mjs`
- `src/core/observability.mjs`
- `src/core/fetcher.mjs`
- `src/cli/crawl-runner.mjs`
- `src/adapters/generic-web.mjs`
- `src/api/request-validation.mjs`
- `src/api/server.mjs`
- `test/error-taxonomy.test.mjs`
- `test/warnings.test.mjs`
- `test/crawl-events.test.mjs`
- `test/observability.test.mjs`
- `test/fetcher.test.mjs`
- `test/crawl-runner.dedup.test.mjs`
- `test/api.server.test.mjs`
- `package.json`
- `README.md`
- `docs/crawler_capability_matrix.md`
- `docs/development_plan.md`
- `docs/implementation_backlog.md`
- `docs/demo_checklist.md`
- `docs/progress.md`
- `progress.md`

## Validation notes

- Local validation only.
- Live smoke remains skipped unless explicitly enabled with `OPENCRAWLER_LIVE_TEST=1`.
- Observability tests use fake fetch, fake storage, fixture metadata, and no live network requests.

## Known limitations

- Observability events are in-memory unless a crawl result is saved through local storage.
- Debug report recommendations are simple rule-based hints.
- No frontend observability view is connected yet.
- GitHub Actions CI remains intentionally deleted.

## Next recommended step

- Surface normalized errors, warnings, and debug report recommendations in frontend developer/debug previews.

# Crawler Capability Phase 13: Adapter Quality Benchmark / Fixture Benchmark Suite

## Changed files

- `scripts/benchmark-extraction.mjs`
- `src/parser/content-extractor-v2.mjs`
- `test/benchmark-extraction.test.mjs`
- `test/fixtures/benchmark/**`
- `package.json`
- `README.md`
- `docs/crawler_capability_matrix.md`
- `docs/development_plan.md`
- `docs/implementation_backlog.md`
- `docs/demo_checklist.md`
- `docs/progress.md`
- `progress.md`

## Validation notes

- Local validation only.
- Benchmark fixtures are synthetic and fixture-only.
- Benchmark command: `npm run benchmark:fixtures`.
- Snapshot refresh command: `npm run benchmark:fixtures -- --update-snapshots`.
- The benchmark runner is designed not to call live network APIs.
- `npm test`: 220 passed.
- `npm run check`: checked 46 crawler files.
- `python -m pytest`: 15 passed, 5 skipped.
- `npm run benchmark:fixtures`: 16/16 benchmark fixtures passed, 0 failed, 3 quality warnings.

## Known limitations

- Benchmark thresholds are intentionally lightweight and fixture-driven.
- Benchmark reports are local only and not uploaded to CI.
- Snapshot history is compact but does not yet include trend analysis.
- Live smoke remains separate and disabled by default.
- No real Bilibili API, credentials, login, cookies, captcha solving, proxy rotation, stealth, anti-bot evasion, private-data scraping, or GitHub Actions workflow was added.

## Next recommended step

- Use fixture benchmark results as the default regression signal before changing extraction heuristics or platform adapters.

# Crawler Capability Phase 14: Minimal Crawler Dashboard / Debug UI

## Changed files

- `ui/src/ui/crawler-debug-api.ts`
- `ui/src/ui/controllers/crawler-debug.ts`
- `ui/src/ui/views/crawler-debug.ts`
- `ui/src/ui/crawler-debug-api.test.ts`
- `ui/src/ui/views/crawler-debug.test.ts`
- `ui/src/ui/navigation.ts`
- `ui/src/ui/navigation.test.ts`
- `ui/src/ui/app.ts`
- `ui/src/ui/app-view-state.ts`
- `ui/src/ui/app-settings.ts`
- `ui/src/ui/app-render.ts`
- `ui/src/i18n/locales/en.ts`
- `README.md`
- `docs/demo_checklist.md`
- `docs/development_plan.md`
- `docs/implementation_backlog.md`
- `docs/progress.md`
- `progress.md`

## Validation notes

- Local validation only.
- New dashboard route: `/crawler-debug`.
- API endpoints used:
  - `GET /api/v1/adapters`
  - `POST /api/v1/map`
  - `POST /api/v1/extract/preview`
  - `GET /api/v1/cache/stats`
  - `POST /api/v1/cache/clear`
  - `GET /api/v1/observability/summary`
  - `GET /api/v1/observability/errors`
  - `GET /api/v1/observability/events`

## Known limitations

- The dashboard is local debug/QA UI, not a production crawler product surface.
- Benchmark summary is currently shown as a local command note because no benchmark summary API exists.
- Live smoke remains manual and disabled by default.
- Bilibili remains mock-only.
- No real Bilibili API, credentials, login, cookies, captcha solving, proxy rotation, stealth, anti-bot evasion, private-data scraping, or GitHub Actions workflow was added.

# Crawler Capability Phase 15: Platform Search Mock v2

## Changed files

- `src/api/request-validation.mjs`
- `src/api/server.mjs`
- `src/adapters/bilibili.mjs`
- `src/adapters/task-router.mjs`
- `src/adapters/platform-records.mjs`
- `src/api/bilibili-mock.mjs`
- `test/api.crawl-start.test.mjs`
- `test/api.server.test.mjs`
- `tests/fixtures/platforms/bilibili/*.json`
- `ui/src/ui/crawler-debug-api.ts`
- `ui/src/ui/controllers/crawler-debug.ts`
- `ui/src/ui/views/crawler-debug.ts`
- `ui/src/ui/crawler-debug-api.test.ts`
- `ui/src/ui/views/crawler-debug.test.ts`
- `README.md`
- `docs/crawler_capability_matrix.md`
- `docs/platform_capability_matrix.md`
- `docs/crawler_platform_model.md`
- `docs/demo_checklist.md`
- `docs/development_plan.md`
- `docs/implementation_backlog.md`
- `docs/progress.md`
- `progress.md`

## Summary

- Added `POST /api/v1/platforms/task` for mock-first platform task execution.
- Implemented Bilibili mock `search`, `detail`, `comments`, and `creator` tasks.
- Added normalized task records with snake_case fields while preserving existing camelCase compatibility.
- Updated Bilibili capability metadata to show mock support for search/detail/comments/creator.
- Added Platform Task Preview to `/crawler-debug`.
- Bilibili real official API remains not implemented and disabled.

## Known limitations

- Only Bilibili has full mock task coverage in this phase.
- Platform task endpoint is mock-only.
- Real platform APIs, login, cookies, credentials, captcha solving, proxy rotation, stealth, anti-bot evasion, private-data scraping, live-smoke default enablement, and GitHub Actions CI remain out of scope.

# Crawler Capability Phase 17: Platform Batch Storage and Export

## Changed files

- `src/platforms/batch-id.mjs`
- `src/platforms/batch-store.mjs`
- `src/platforms/batch-exporter.mjs`
- `src/platforms/batch-runner.mjs`
- `src/api/request-validation.mjs`
- `src/api/server.mjs`
- `src/cli/main.mjs`
- `test/platforms.batch-store.test.mjs`
- `test/platforms.batch-runner-exporter.test.mjs`
- `test/api.platform-batches.test.mjs`
- `README.md`
- `docs/crawler_capability_matrix.md`
- `docs/platform_capability_matrix.md`
- `docs/crawler_platform_model.md`
- `docs/demo_checklist.md`
- `docs/development_plan.md`
- `docs/implementation_backlog.md`
- `docs/progress.md`
- `progress.md`

## Summary

- Added safe platform batch IDs and local JSON/JSONL storage.
- Added Bilibili mock batch runner for `search -> detail -> comments`.
- Added saved batch list/detail/delete API endpoints.
- Added JSONL export for posts, details, comments, and combined records.
- Added CLI commands for running and exporting mock platform batches.

## Known limitations

- Bilibili remains mock-only.
- Real platform APIs, login, cookies, credentials, QR login, captcha solving, proxy rotation, stealth, anti-bot evasion, private-data scraping, Sentigraph integration, live-smoke default enablement, and GitHub Actions CI remain out of scope.

# Crawler Capability Phase 18: Platform Batch Replay / Regression QA

## Changed files

- `src/platforms/batch-replay.mjs`
- `src/api/server.mjs`
- `src/cli/main.mjs`
- `test/platforms.batch-replay.test.mjs`
- `test/api.platform-batch-replay.test.mjs`
- `tests/fixtures/platform_batches/bilibili_mock_basic/metadata.json`
- `tests/fixtures/platform_batches/bilibili_mock_basic/result.json`
- `tests/fixtures/platform_batches/bilibili_mock_basic/posts.jsonl`
- `tests/fixtures/platform_batches/bilibili_mock_basic/details.jsonl`
- `tests/fixtures/platform_batches/bilibili_mock_basic/comments.jsonl`
- `tests/fixtures/platform_batches/bilibili_mock_basic/errors.jsonl`
- `tests/fixtures/platform_batches/bilibili_mock_basic/events.jsonl`
- `tests/fixtures/platform_batches/snapshots/bilibili_mock_basic.snapshot.json`
- `package.json`
- `README.md`
- `docs/demo_checklist.md`
- `docs/development_plan.md`
- `docs/implementation_backlog.md`
- `docs/progress.md`
- `progress.md`

## Summary

- Added local replay and regression QA for saved platform batch results.
- Added compact snapshot comparison for Bilibili mock batches.
- Added synthetic saved batch fixture data for deterministic replay tests.
- Added API endpoints for replay and QA reports.
- Added CLI command for replaying a saved platform batch.
- Replay validates schemas, counts, mock safety metadata, no-real-mode metadata, no credentials/cookies, export compatibility, and dedupe consistency.

## Known limitations

- Replay is local fixture/storage QA only.
- Snapshot fingerprints are compact regression signals, not full golden-output archives.
- Sentigraph integration remains paused.
- Bilibili remains mock-only.
- Real platform APIs, login, cookies, credentials, QR login, captcha solving, proxy rotation, stealth, anti-bot evasion, private-data scraping, live-smoke default enablement, and GitHub Actions CI remain out of scope.

# Crawler Capability Phase 19: Multi-platform Mock Expansion

## Changed files

- `src/adapters/platform-mock-utils.mjs`
- `src/adapters/reddit.mjs`
- `src/adapters/weibo.mjs`
- `src/adapters/zhihu.mjs`
- `src/adapters/tieba.mjs`
- `src/adapters/registry.mjs`
- `src/api/request-validation.mjs`
- `src/api/server.mjs`
- `src/platforms/batch-runner.mjs`
- `src/platforms/batch-replay.mjs`
- `test/platforms.mock-expansion.test.mjs`
- `test/api.crawl-start.test.mjs`
- `tests/fixtures/platforms/reddit/*.json`
- `tests/fixtures/platforms/weibo/*.json`
- `tests/fixtures/platforms/zhihu/*.json`
- `tests/fixtures/platforms/tieba/*.json`
- `tests/fixtures/platform_batches/snapshots/reddit_mock_basic.snapshot.json`
- `tests/fixtures/platform_batches/snapshots/weibo_mock_basic.snapshot.json`
- `tests/fixtures/platform_batches/snapshots/zhihu_mock_basic.snapshot.json`
- `tests/fixtures/platform_batches/snapshots/tieba_mock_basic.snapshot.json`
- `package.json`
- `README.md`
- `docs/crawler_capability_matrix.md`
- `docs/platform_capability_matrix.md`
- `docs/crawler_platform_model.md`
- `docs/platform_sources.md`
- `docs/demo_checklist.md`
- `docs/development_plan.md`
- `docs/implementation_backlog.md`
- `docs/progress.md`
- `progress.md`

## Summary

- Added Reddit, Weibo, Zhihu, and Tieba mock platform task flows.
- Added mock search, detail, comments, and creator methods for each new mock platform.
- Preserved Reddit and Weibo legacy safe public comment extraction methods.
- Added batch save/export/replay compatibility for the new mock platforms.
- Added synthetic fixtures and compact replay snapshots.
- Standardized unsupported platform task API errors on `PLATFORM_TASK_NOT_SUPPORTED`.

## Known limitations

- Mock data is synthetic and local-only.
- Real Reddit, Weibo, Zhihu, Tieba, and Bilibili APIs remain disabled.
- Sentigraph integration remains paused.
- Frontend debug dashboard was not changed in this phase; it already reads adapter metadata for platform discovery.
- Real platform APIs, login, cookies, credentials, QR login, captcha solving, proxy rotation, stealth, anti-bot evasion, private-data scraping, live-smoke default enablement, and GitHub Actions CI remain out of scope.

## Phase 20: Public Mode Readiness Design

Public and official API readiness is now represented by docs, machine-readable config, API-visible adapter metadata, readiness endpoints, and a real-mode guard. Real platform modes remain disabled, Bilibili remains mock-only, Sentigraph remains paused, and GitHub Actions CI remains deleted.

Validation run for Phase 20:

- `npm test`: 285 passed.
- `npm run check`: Checked 49 crawler files.
- `python -m pytest`: 15 passed, 5 skipped.
- `npm run build`: not run because no frontend files changed.
- `.github/workflows/ci.yml`: absent.

## Phase 21: Bilibili Official API Contract Design

Bilibili now has a contract-only official API design, machine-readable contract config, readiness integration, API endpoint, and `REAL_MODE_CONTRACT_ONLY` guard response. Bilibili remains mock-only, real mode remains disabled, no credentials or real API calls were added, Sentigraph remains paused, and GitHub Actions CI remains deleted.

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
