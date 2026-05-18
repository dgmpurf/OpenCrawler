# Implementation Backlog

## Done

- Added platform task contract and type constants.
- Added platform capability metadata to existing adapters.
- Added task-based registry API methods.
- Added task router and normalized platform record converters.
- Added capability matrices and reference planning docs.
- Kept Bilibili in mock-only mode without adding real API credentials.
- Exposed adapter capability metadata through `/api/v1/adapters` and
  `/api/v1/adapters/{adapter_id}` for discoverability.
- Added Firecrawl-like discovery route (`/api/v1/map`) with fixture-based parser tests.
- Added URL classification and map seed helper wiring in discovery module.
- Added seed builder and `/api/v1/crawl/discover-and-start`:
  - maps discovered URL candidates into crawl seeds with prioritization
  - applies safe filters (same-domain, external, unsafe URL rejection)
  - supports dry-run seed plans (`start_crawl=false`)
  - supports immediate crawl launch (`start_crawl=true`).
- Added Content Extraction v2:
  - JSON-LD, OpenGraph, Twitter card, canonical, and language extraction
  - selector profile and readability extraction
  - boilerplate cleaning
  - extraction quality scoring
  - `/api/v1/extract/preview` for fixture-first preview checks.
- Added optional live smoke framework:
  - disabled by default via `OPENCRAWLER_LIVE_TEST`
  - safe target list in `tests/live/live_targets.json`
  - local-only smoke wrapper `npm run smoke:live`
  - normal pytest coverage for default skip/safety behavior.
- Added Cache / Dedup / Fingerprint v2:
  - URL normalization for dedupe/cache keys
  - deterministic text, JSON, URL, content, and comment fingerprints
  - local file cache with TTL, capped bodies, stats, and clear API
  - seed, article, and comment dedup helpers
  - fetch cache metadata and crawl `stats.dedup`
  - `.opencrawler_cache/` and `cache/` ignored as runtime data.
- Added Error Taxonomy / Observability v2:
  - normalized error codes and warning codes
  - sanitized crawl event model
  - in-memory observability collector and `stats.observability`
  - fetch/crawl/extraction observability integration
  - observability API endpoints and saved run debug reports.
- Added Fixture Benchmark Suite:
  - synthetic benchmark fixtures for generic web, The Paper, Jiemian, feeds, sitemaps, and mock platform comments
  - expected-output threshold files for extraction quality and adapter behavior
  - compact fingerprint snapshots instead of full article text
  - `scripts/benchmark-extraction.mjs` and `npm run benchmark:fixtures`
  - benchmark tests that verify no live network calls are performed.
- Added Local Crawler Debug Dashboard:
  - `/crawler-debug` route in Control UI
  - adapter capability table backed by `/api/v1/adapters`
  - map and extract preview panels
  - cache stats and guarded clear-cache action
  - observability summary plus compact recent errors/events
  - benchmark command note for fixture-based QA.
- Added Platform Batch Replay / Regression QA:
  - replay module for saved platform batches
  - compact Bilibili mock snapshot fixture
  - synthetic saved batch replay fixture
  - replay and QA report API endpoints
  - CLI replay command
  - schema, count, safety, no-real-mode, no-credential, export compatibility, and dedupe consistency checks.
- Added Multi-platform Mock Expansion:
  - Reddit, Weibo, Zhihu, and Tieba mock task flows
  - mock search/detail/comments/creator support
  - batch save/export/replay support for each new mock platform
  - synthetic platform fixtures and compact replay snapshots
  - real modes remain disabled.

## Backlog

- Add benchmark trend reporting once historical local reports are useful.
- Add persisted benchmark report loading if a future safe API exposes benchmark summaries.
- Add UI flow for map-driven crawl previews and user-guided seed review.
- Extend `/api/v1/platforms/task` beyond Bilibili mock only when a safe public or official API mode is designed.
- Add frontend presets for more platform task fixture cases as adapters gain mock coverage.
- Add frontend extraction preview UI using `/api/v1/extract/preview`.
- Add strict capability checks for unsupported task routing.
- Add more fixture-based platform task test coverage.
- Add safe public examples for `search` and `creator` tasks before any implementation.
- Add richer live smoke targets only after they are proven stable and low-risk.
- Add frontend display for cache hit/miss and dedup stats.
- Add richer frontend drill-down for normalized warnings and debug report recommendations.
- Add cache pruning policy if local cache growth becomes an issue.
- Add operator-facing cache TTL presets after real usage patterns are clear.
- Add frontend debug controls for replaying saved platform batches if local dashboard batch inspection becomes useful.
- Add additional compact replay snapshots when more mock platform batch fixtures exist.
- Add frontend presets for Reddit, Weibo, Zhihu, and Tieba mock platform task demos if the debug dashboard needs one-click examples.

## Not planned for this milestone

- Real Bilibili API integration.
- Real platform credentials.
- Login or cookie-based scraping.
- Captcha solving.
- Proxy rotation or anti-bot evasion.
- Private-data scraping.
## After Platform Batch Storage and Export

- Add frontend debug controls for saved platform batches if the local dashboard needs batch inspection.
- Add more mock platform batch fixtures before enabling any new platform adapter.
- Keep Sentigraph export integration paused until crawler capability work resumes that track.
- Real Bilibili official API remains planned but not implemented or enabled.

## Backlog: real-mode readiness follow-up

- Review `config/platform_readiness.json` whenever adapter capabilities change.
- Keep Bilibili, Weibo, Zhihu, Tieba, and mock platform task flows `selectable_for_real=false` until a separate implementation passes `docs/platform_real_mode_checklist.md`.
- Consider a small frontend/debug-dashboard readout for `/api/v1/platforms/readiness` if dynamic adapter discovery is expanded.
- Do not add login, cookies, captcha bypass, proxy rotation, stealth, anti-bot evasion, or private-data scraping.

## Backlog: Bilibili official API contract follow-up

- Review `docs/bilibili_official_api_contract.md` before any implementation.
- Define credential names and safe storage only in a future phase.
- Define rate limits and request volume caps before real mode is considered.
- Keep Bilibili `REAL_MODE_CONTRACT_ONLY` until official/public API implementation and review are complete.
- Do not add login, cookies, QR login, captcha bypass, proxy rotation, stealth, anti-bot evasion, or private-data scraping.

## Backlog: generic public mode hardening follow-up

- Add more synthetic public article fixtures for safe selector/readability regression coverage.
- Add benchmark trend reporting for the `public_mode` group once local reports are useful.
- Surface extract/map public-safe metadata in the debug dashboard if additional frontend work resumes.
- Expand public-safe source adapters only after fixture coverage, rate limits, observability, cache/dedup, and readiness docs are updated.
- Do not let high-risk platform real modes inherit generic public mode automatically.

## Backlog: public news adapter expansion follow-up

- Add more synthetic 36Kr and Huxiu layout variants if fixture benchmark results reveal gaps.
- Add public-safe adapter candidates only after selector profiles, readiness metadata, benchmark fixtures, and API tests are planned together.
- Consider surfacing 36Kr/Huxiu examples in the debug dashboard only if the existing dynamic adapter list is not enough.
- Keep comments, login, cookies, captcha bypass, proxy rotation, anti-bot evasion, private-data scraping, and high-risk platform real modes out of scope.

## Public news adapter scaffold follow-up

- Use `npm run scaffold:news-adapter -- --id <id> --display-name <name> --domains <domains> --url-patterns <patterns> --public-safe --dry-run` for new public news adapter drafts.
- Review generated selectors and synthetic fixtures before registering the adapter.
- Add readiness metadata manually from the printed draft.
- Add benchmark cases and compact snapshots after fixture output stabilizes.
- Keep high-risk platform real modes blocked unless a separate readiness review explicitly enables them.

## Scaffold-generated public news adapter follow-up

- Add compact benchmark snapshots for `caixin_public` and `sina_news` once fixture output is accepted as stable.
- Consider extracting a shared generated-adapter registration checklist for future public-safe news sites.
- Keep comments/search/creator disabled until explicitly scoped for safe public or official API behavior.

## Public adapter quality backlog

- Review generic fixture quality-borderline warnings without lowering thresholds.
- Add compact benchmark snapshots for 36Kr, Huxiu, Caixin Public, and Sina News after output acceptance.
- Keep `npm run audit:public-adapters` in the local QA loop for future public news adapter additions.

## Public adapter maintenance backlog

- Keep `npm run validate:public-adapters` green before public adapter handoff.
- Use `docs/templates/public_adapter_checklist.md` for every new or materially updated public-safe adapter.
- Add compact benchmark snapshots for accepted public news fixtures when outputs stabilize.
- Keep the maintenance report generator local-only and side-effect free.
- Do not restore GitHub Actions CI for adapter maintenance.

## Live smoke candidate backlog

- Keep live smoke candidates disabled by default.
- Add stable public sample URLs only after safety review.
- Keep high-risk platform real modes excluded.
- Keep `npm run smoke:live:plan` metadata-only.
- Do not add live smoke to GitHub Actions.

## Live smoke manual runner backlog

- Keep `npm run smoke:live` manual and excluded from `npm test`, `python -m pytest`, benchmark, audit, and `validate:public-adapters`.
- Require `OPENCRAWLER_LIVE_TEST=1` for actual network checks.
- Prefer `--dry-run` and `--adapter <adapter_id>` before any public-safe manual run.
- Keep high-risk real platform modes excluded.
- Do not restore GitHub Actions for live smoke.

## Real API readiness review backlog

- If real API work resumes, start with Reddit official/public API contract design only.
- Keep Reddit real mode blocked until credentials policy, rate-limit policy, safety review, and mock-first tests are complete.
- Do not use Bilibili as the first real API prototype.
- Keep Weibo, Zhihu, and Tieba real modes blocked.
- Do not restore GitHub Actions for real API validation.

## Official platform access inventory follow-up

- Verify Douyin per-video comment support before any comments contract.
- Verify Xiaohongshu comment API scope before any comments contract.
- Keep Weibo blocked until company eligibility is satisfied.
- Keep Bilibili pending and contract-only until developer access is approved.
- Keep Reddit pending until student application outcome is known.
- Consider YouTube contract design only after API access is applied and credential policy is defined.

## License cleanup follow-up

- Run `npm run audit:license` after package metadata, license docs, or attribution files change.
- Complete legal review before relying on the commercial license path in signed agreements.
- Verify exact upstream OpenClaw notices and preserve any additional notices verbatim.
- Audit npm dependency licenses before commercial redistribution or enterprise deployment.
- Do not add GPL/AGPL-incompatible, non-commercial, source-available, field-of-use restricted, or unclear-license dependencies without review.
- Do not restore GitHub Actions CI as part of license or crawler maintenance.
