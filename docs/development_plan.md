# Development Plan

## Current milestone

Crawler Capability Phase 14 is implemented for a minimal local crawler debug dashboard.

Completed in this milestone:

- Added platform task types: `search`, `detail`, `comments`, `creator`, `feed`,
  `sitemap`, `generic_web`.
- Added platform adapter contract and capability metadata.
- Added task-based registry methods and task router.
- Added normalized platform records for posts and comments.
- Added mock-first Bilibili task methods without enabling real platform mode.
- Added capability matrix and reference documents for Phase 3 planning.
- Exposed capability metadata through `/api/v1/adapters` and `/api/v1/adapters/{adapter_id}`.
- Added Content Extraction v2 with structured data, readability extraction,
  boilerplate cleaning, quality scoring, and `/api/v1/extract/preview`.
- Added optional live smoke configuration under `tests/live/`.
- Added a safe public target list for manual live checks.
- Added `npm run smoke:live`, which requires `OPENCRAWLER_LIVE_TEST=1`.
- Kept live smoke checks out of normal test runs.
- Added URL normalization for dedupe keys and cache keys.
- Added deterministic fingerprints for text, JSON, URLs, content, and comments.
- Added local file-based crawl cache with TTL, capped bodies, stats, and clear support.
- Added seed, URL, article, and comment dedup helpers.
- Integrated optional fetch cache metadata into the fetch pipeline.
- Added dedup stats to crawl results.
- Added `/api/v1/cache/stats` and `/api/v1/cache/clear`.
- Kept generated cache data ignored by git.
- Added normalized error taxonomy for safety, network, HTTP, parse, adapter, cache, dedup, render, policy, and unknown failures.
- Added warning taxonomy for cache, duplicate, extraction quality, template change, retry, robots, and host cooldown signals.
- Added crawl event model and in-memory observability collector.
- Integrated fetch, crawl runner, generic extraction, and saved run debug reports with sanitized observability metadata.
- Added `/api/v1/observability/summary`, `/api/v1/observability/errors`, `/api/v1/observability/events`, and `/api/v1/runs/<runId>/debug-report`.
- Added synthetic benchmark fixtures for generic web, The Paper, Jiemian, RSS, Atom, sitemap, and mock comment paths.
- Added expected-output threshold files for required title/text fields, boilerplate exclusions, quality minimums, and adapter/parser counts.
- Added compact benchmark snapshots that store fingerprints and metrics instead of full article text.
- Added `scripts/benchmark-extraction.mjs` and `npm run benchmark:fixtures` for local fixture-only regression checks.
- Added benchmark tests for fixture loading, expected-output validation, quality grades, deterministic snapshots, adapter coverage stats, and no-network behavior.
- Added `/crawler-debug` in Control UI for local crawler QA.
- Added `/api/v1/platforms/task` for mock-first platform tasks.
- Added a crawler debug API helper for adapters, map preview, extraction preview, cache stats, cache clear, observability summary, errors, and events.
- Added dashboard sections for adapter capabilities, map/discovery preview, extract preview, cache stats, observability, recent errors/events, and benchmark command guidance.
- Added frontend tests for the debug view and API helper.

## Next recommended work

- Use fixture benchmark results as the first regression signal before changing adapters or extraction heuristics.
- Use `/crawler-debug` for manual QA before changing crawler adapters, extraction heuristics, or observability wiring.
- Use Platform Task Preview in `/crawler-debug` to verify mock search/detail/comments/creator flows before adding real platform integrations.
- Use observability summaries to tune future crawler planning and retry decisions.
- Expose dedup/cache metadata in frontend developer preview views when the UI consumes crawl stats.
- Expose normalized errors, warnings, and debug reports in frontend developer preview views.
- Run manual live smoke only when explicitly validating public crawler behavior.
- Keep map discovery results provenance-safe when generating crawler seeds for future crawl runs.
- Use extraction quality metadata to decide when future optional rendering or template repair is worth attempting.
- Add frontend preview/approval flow for discovered seeds before auto-start.
- Add frontend UX hooks for `/api/v1/map` when we expose seeded discovery in the UI.
- Add frontend consumption of `/api/v1/adapters` for dynamic platform source rendering.
- Add explicit API validation examples for unsupported task requests.
- Add `search` and `creator` safe behavior for public sources where feasible.
- Keep safe-mode defaults and avoid real platform mode unless explicitly approved.

## Out of scope

- Real Bilibili API implementation.
- Bilibili credentials.
- Login or cookie-based scraping.
- Captcha solving.
- Proxy rotation or anti-bot evasion.
- Private-data scraping.
- GitHub Actions CI restoration.
## Crawler Capability Phase 17: Platform Batch Storage and Export

- Added local JSON/JSONL storage for platform batch results under `data/platform_batches/`.
- Added JSONL export under `exports/platform_batches/`.
- Added `/api/v1/platforms/batch` for Bilibili mock `search -> detail -> comments` batch runs.
- Added saved batch list, detail, delete, and export endpoints.
- Added CLI commands for running and exporting platform batches.
- Kept Sentigraph integration paused.
- Kept Bilibili real mode unavailable and disabled.

## Crawler Capability Phase 18: Platform Batch Replay / Regression QA

- Added replay support for saved platform batch results.
- Added compact Bilibili mock regression snapshot support under `tests/fixtures/platform_batches/snapshots/`.
- Added synthetic saved batch fixtures for deterministic replay tests.
- Added `/api/v1/platforms/batches/<batch_id>/replay`.
- Added `/api/v1/platforms/batches/<batch_id>/qa-report`.
- Added CLI replay command for saved platform batches.
- Replay checks validate schemas, counts, mock safety metadata, no-real-mode metadata, no credentials/cookies, export compatibility, and dedupe consistency.
- Kept Sentigraph integration paused.
- Kept Bilibili real mode unavailable and disabled.

## Crawler Capability Phase 19: Multi-platform Mock Expansion

- Added mock task support for Reddit, Weibo, Zhihu, and Tieba.
- Preserved existing Reddit and Weibo safe public comment extraction compatibility.
- Added new registered mock adapters for Zhihu and Tieba.
- Extended `/api/v1/platforms/task` coverage across search, detail, comments, and creator for the new mock platforms.
- Extended `/api/v1/platforms/batch` to support mock `search -> detail -> comments` batches for Reddit, Weibo, Zhihu, and Tieba.
- Added synthetic fixtures and platform-specific replay snapshots.
- Verified saved batch storage, export, and replay QA across the new mock platforms.
- Kept Sentigraph integration paused.
- Kept all real platform modes unavailable and disabled.

## Phase 20 update: Public Mode Readiness Design

Added a design-only readiness layer for future public and official API work. The new docs and config define mode levels, a real-mode checklist, a platform real-mode matrix, API-visible readiness metadata, and a shared real-mode guard. No real platform crawling was implemented or enabled.

Next recommended step: review the readiness model against one low-risk public-safe candidate before designing any real social-platform API contract.

## Phase 21 update: Bilibili Official API Contract Design

Added a contract-only Bilibili official/public API design. The contract defines future search, detail, comments, and creator task shapes, required configuration, safety constraints, error states, testing strategy, and rollout gates. Real Bilibili API calls remain unimplemented and disabled.

## Phase 22 update: Generic Public Mode Hardening

- Harden the safe public crawling path instead of enabling high-risk real platform modes.
- Keep `generic_web` as the generic public owner for public HTML, RSS/Atom, sitemap, discovery, seed generation, and extraction preview.
- Keep The Paper and Jiemian as public-safe detail-only article adapters.
- Use fixture-only public-mode regression tests and the `public_mode` benchmark group as the default quality signal.
- Keep Bilibili official API contract-only, Sentigraph paused, and GitHub Actions CI deleted.

## Phase 23 update: Public News Adapter Expansion

- Add 36Kr and Huxiu as fixture-first public article adapters on the safe public-mode path.
- Keep adapters detail-only and comment-free until a separate public-safe requirement exists.
- Maintain synthetic fixtures and benchmark coverage before expanding selectors or adding more public news sources.
- Keep high-risk social platform real modes blocked and Bilibili official API contract-only.

## Phase 24 - Public News Adapter Template Generator

Status: implemented.

The project now has `npm run scaffold:news-adapter` for creating public-safe news adapter drafts. The script validates adapter ids and domains, supports dry-run planning, refuses overwrites without `--force`, generates synthetic fixtures, prints a readiness metadata draft, and leaves registry/readiness review as explicit manual follow-up.

Next planning item:
- Add benchmark snapshot generation for scaffolded adapters once their synthetic fixtures are accepted as stable.

## Phase 25 - Add more public news adapters via scaffold

Status: implemented.

`caixin_public` and `sina_news` were generated through the public news scaffold, reviewed, registered, added to readiness metadata, wired into adapter API tests, and added to fixture benchmark coverage.

Next planning item:
- Add compact benchmark snapshots for scaffold-generated public news adapters after outputs stabilize.

## Phase 26 - Public Adapter Quality Review

Status: implemented.

Added a public-safe adapter audit script and benchmark warning summary. The audit checks registry, readiness, profiles, fixtures, tests, benchmark expected outputs, capabilities, and safety flags for current public-safe adapters.

Next planning item:
- Add compact snapshots for new public news fixtures after reviewing stable outputs.

## Public adapter maintenance workflow

OpenCrawler now has a local maintenance workflow for public-safe adapters:

- `docs/public_adapter_maintenance_workflow.md` documents add, update, deprecate, validate, document, and tag paths.
- `docs/templates/public_adapter_checklist.md` captures per-adapter review state.
- `docs/templates/local_validation_report.md` captures local validation evidence.
- `docs/release_tagging.md` documents single-tag local release checkpoints.
- `scripts/generate-maintenance-report.mjs` writes a local ignored report under `reports/maintenance/`.

This workflow intentionally does not use GitHub Actions.

## Live smoke candidate planning

Crawler capability now includes a disabled-by-default live smoke candidate framework. This gives maintainers a safe planning surface for optional public adapter live checks without adding live network calls to normal validation.

## Phase 29 - Live Smoke Manual Runner

Status: implemented.

Added a manual local live smoke runner for public-safe adapters. `npm run smoke:live -- --dry-run` performs no network calls, while actual runs require `OPENCRAWLER_LIVE_TEST=1` and should be scoped with `--adapter <adapter_id>`. The runner excludes high-risk platform real modes, rejects unsafe/private URLs and credential/cookie/login/proxy/captcha/stealth behavior, writes optional local reports under ignored `reports/live-smoke/`, and remains outside normal validation.

## Phase 30 - Real API Readiness Review

Status: implemented.

Added a formal, machine-readable real API readiness review and read-only API endpoints. The review recommends Reddit official/public API contract design as the next contract-only candidate. No real API implementation or enablement was added. High-risk platform real modes remain blocked, and Bilibili remains contract-only.

## Official platform access inventory

The crawler now has a machine-readable access inventory for Xiaohongshu, Douyin, Weibo, Bilibili, Reddit, YouTube, TikTok, Kuaishou, Zhihu, and Tieba. This inventory is metadata only and keeps real modes disabled until access, scopes, credentials policy, rate limits, and safety review are complete.

## License cleanup phase

Status: implemented.

OpenCrawler now has a dual-license project identity: AGPL-3.0-or-later for community/open use and commercial licensing by separate written agreement. The root package metadata now points to `dgmpurf/OpenCrawler`, the root license routes readers to `COPYING.AGPL` and `COMMERCIAL-LICENSE.md`, and upstream OpenClaw MIT attribution is preserved under third-party notices.

Next planning item:
- Complete legal review of copyright ownership, upstream attribution, dependency licenses, and the actual commercial license agreement before offering signed commercial terms.
