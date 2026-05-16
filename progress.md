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
