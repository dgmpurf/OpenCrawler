# Demo Checklist

## Bilibili mock crawl preview

Use this checklist for local demos only.

- Start the local API/frontend stack.
- Open the frontend Crawl tab.
- Confirm Bilibili appears as mock-enabled.
- Confirm the UI says: "Bilibili is currently mock-only. Real official API mode is planned but not enabled."
- Confirm real Bilibili mode is visibly unavailable.
- Start the Bilibili mock crawl.
- Confirm the frontend calls `/api/v1/crawl/start` with `platforms: ["bilibili"]`.
- Confirm `GET /api/v1/adapters/bilibili` reports `mode: mock` and safety metadata.
- Confirm mock RawPost rows render with title, text, user, time, platform, mode, and engagement fields.
- Confirm mock RawComment rows render with text, user, time, likes, replies, platform, mode, and post linkage where present.
- Confirm developer metadata shows `platform=bilibili`, `mode=mock`, `real_mode_available=false`, and `official_api_planned=true`.

Do not demo:

- Real Bilibili API crawling.
- Login, cookies, captcha solving, proxy rotation, or anti-bot evasion.
- GitHub Actions CI.

## Demo: Bilibili mock crawl

Steps:

- Start the backend locally.
- Start the frontend locally.
- Open the Crawl page.
- Select platform: Bilibili.
- Confirm Bilibili is marked mock-enabled.
- Confirm real mode is unavailable and official API mode is planned.
- Start crawl.
- Verify the request uses `/api/v1/crawl/start`.
- Verify the request body includes `platforms: ["bilibili"]`.
- Verify `GET /api/v1/adapters/bilibili` is available and reports `mode=mock`.
- Verify mock posts are shown.
- Verify mock comments are shown.
- Verify metadata shows `platform=bilibili`.
- Verify metadata shows `mode=mock`.
- Verify metadata shows `real_mode_available=false`.
- Verify metadata shows `official_api_planned=true`.
- Verify no credentials are required.
- Verify no real Bilibili API calls are made.

Expected result:

- Crawl completes successfully.
- Mock posts and comments appear in normalized format.
- The UI clearly states Bilibili is mock-only.
- Real Bilibili crawling is not implied or enabled.

## Demo: Platform task model smoke check

- Confirm adapter task capabilities are visible and aligned with the registry.
- Confirm `bilibili` is `mock` and `real_mode_available=false`.
- Confirm generic web exposes `generic_web` and `detail`.
- Confirm `the-paper` and `jiemian` expose `detail` only.
- Confirm `reddit` and `weibo` expose `comments` only.
- Confirm unsupported task requests return a safe failure result.

## Demo: Map discovery smoke check

- Start the API server.
- Call `/api/v1/map` for a public page URL.
- Verify discovery returns `ok: true`.
- Verify all discovered item records include `url`, `type`, and `source`.
- Verify `metadata` includes `sitemap_checked`, `rss_checked`, and `robots_checked`.
- Verify `counts` totals include `article`, `feed`, and `sitemap`.
- Verify external filtering is safe by default (`include_external=false`).
- Verify no live network calls are required in local fixture/unit tests.

## Demo: Discover-and-start workflow

- Start the API server.
- Call:

```bash
curl -s http://127.0.0.1:8787/api/v1/crawl/discover-and-start \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://example.com",
    "max_discovered_urls": 60,
    "max_crawl_urls": 20,
    "include_types": ["article", "feed"],
    "exclude_types": ["external", "unknown"],
    "same_domain_only": true,
    "start_crawl": false
  }'
```

- Verify response contains:
  - `discovery` section with safe-filtered discovered URLs
  - `seeds` list (prioritized and deduped)
  - each seed has `url`, `type`, `source`, and `priority`
- Re-run with `start_crawl=true` and verify `crawl.started` and `crawl.run_id`.
- Verify `POST /api/v1/crawl/discover-and-start` still rejects malformed or unsafe input URLs.

## Demo: Content Extraction v2 preview

- Start the API server.
- Call `POST /api/v1/extract/preview` with a fixture/raw HTML payload.
- Verify the response contains `article.title`, `article.text`, `article.metadata`, and `extraction.quality`.
- Verify JSON-LD or OpenGraph metadata is reflected when present.
- Verify boilerplate cleaning does not remove valid short article text.
- Verify `use_live_fetch=false` works without any live network call.
- Verify `use_live_fetch=true` rejects unsafe URLs such as `file://` or localhost.
- Verify no login, cookies, credentials, captcha bypass, proxy rotation, or anti-bot behavior is involved.

## Demo: Optional live smoke tests

- Confirm GitHub Actions CI remains deleted and no workflow is restored for this demo.
- Start the API server locally.
- Confirm normal validation does not run live smoke tests.
- PowerShell:

```powershell
$env:OPENCRAWLER_LIVE_TEST="1"
python -m pytest tests/live
```

- CMD:

```cmd
set OPENCRAWLER_LIVE_TEST=1
python -m pytest tests/live
```

- Verify `/health` returns `ok=true` if the local API is running.
- Verify generic public extraction uses the safe public page target.
- Verify `/api/v1/map` runs against the safe public page target with a small URL cap.
- Verify browser rendering smoke is skipped unless `OPENCRAWLER_LIVE_ALLOW_BROWSER_RENDERING=true`.
- Verify Bilibili is not included as a real live target.
- Verify no credentials, cookies, login, captcha, proxy, stealth, anti-bot, or private-data behavior is used.

## Demo: Cache and dedup smoke check

- Start the API server locally.
- Call:

```bash
curl http://127.0.0.1:8787/api/v1/cache/stats
```

- Verify the response contains `ok=true` and a `stats` object.
- Run a small crawl or extract preview with `use_cache=true`.
- Re-run the same request and verify cache metadata can report a hit where the fetch path uses cache.
- Call:

```bash
curl -X POST http://127.0.0.1:8787/api/v1/cache/clear
```

- Verify the response contains `cleared=true`.
- Run a crawl request with duplicate URLs that differ only by tracking params or fragments.
- Verify `stats.dedup.input_urls`, `stats.dedup.unique_urls`, and `stats.dedup.duplicate_urls` are present.
- Verify no credentials, cookies, login, captcha, proxy, stealth, anti-bot, private URL, or private network behavior is cached.
- Confirm `.opencrawler_cache/` and `cache/` remain ignored runtime directories.

## Demo: Error taxonomy and observability

- Start the API server locally.
- Run a small saved crawl or use an existing saved `runId`.
- Check the in-memory observability summary:

```bash
curl http://127.0.0.1:8787/api/v1/observability/summary
```

- Check recent normalized errors:

```bash
curl http://127.0.0.1:8787/api/v1/observability/errors
```

- Filter recent events:

```bash
curl "http://127.0.0.1:8787/api/v1/observability/events?level=error&limit=20"
```

- Inspect a saved run debug report:

```bash
curl http://127.0.0.1:8787/api/v1/runs/<runId>/debug-report
```

- Verify errors have stable `code`, `category`, `severity`, `retryable`, `user_message`, and `debug_message` fields.
- Verify warnings include safe metadata and no cookies, Authorization headers, credentials, tokens, secrets, API keys, proxy data, or private data.
- Confirm GitHub Actions CI remains deleted and live smoke remains disabled unless explicitly enabled.

## Demo: Fixture benchmark suite

- Confirm benchmark fixtures are local and synthetic under `test/fixtures/benchmark/`.
- Run:

```bash
npm run benchmark:fixtures
```

- Verify the report shows total, passed, failed, warnings, and per-adapter coverage.
- Verify covered adapters/parsers include `generic_web`, `the_paper`, `jiemian`, `feeds`, `sitemaps`, and mock platform comments.
- Verify expected-output failures would catch missing titles, too-short text, boilerplate leakage, low quality, or missing parser counts.
- Verify snapshots contain compact hashes and metrics rather than full article text.
- Verify no live network calls, browser rendering, credentials, cookies, login, captcha, proxy, stealth, anti-bot, private-data behavior, or real Bilibili API is used.
- Confirm GitHub Actions CI remains deleted and live smoke remains disabled unless explicitly enabled.

## Crawler Debug Dashboard QA

- Start the backend locally.
- Start the frontend locally.
- Open `/crawler-debug`.
- Confirm the safety banner says this is public-web-only with no login, cookies, captcha bypass, proxy rotation, or private network crawling.
- Confirm Bilibili is clearly shown as mock-only.
- Confirm adapter capabilities load from `/api/v1/adapters`.
- Confirm Bilibili shows `mode=mock`, `selectable_for_real=false`, and `real_mode_available=false`.
- Run map preview with a safe public URL.
- Confirm discovered URLs show `url`, `type`, `source`, `depth`, and `title` when available.
- Run extract preview with a safe URL or fixture HTML.
- Confirm title, text preview, quality, method, missing fields, and warnings render.
- Refresh cache stats.
- If clearing cache, confirm the browser asks for local confirmation before calling `/api/v1/cache/clear`.
- Refresh observability summary.
- Confirm recent errors/events are compact and do not dump raw stack traces or sensitive metadata.
- Confirm benchmark section points to `npm run benchmark:fixtures`.
- Confirm no real Bilibili API calls occur.
- Confirm no credentials are required.
- Confirm live smoke remains disabled unless explicitly enabled.
- Confirm GitHub Actions CI remains deleted.

## Platform Search Mock v2 QA

- Start the backend locally.
- Start the frontend locally.
- Open `/crawler-debug`.
- Confirm Bilibili is clearly shown as mock-only.
- In Platform Task Preview, select platform `bilibili`.
- Select task `search` and use input JSON `{ "keyword": "AI", "limit": 5 }`.
- Run the task and confirm normalized mock records render.
- Select task `detail` with input `{ "id": "bilibili-mock-post-1" }`.
- Select task `comments` with input `{ "id": "bilibili-mock-post-1", "includeNested": true }`.
- Select task `creator` with input `{ "id": "bilibili-mock-post-1" }`.
- Verify each response shows `mode=mock`.
- Verify metadata shows `real_mode_available=false`.
- Verify metadata shows `official_api_planned=true`.
- Verify no credentials are required.
- Verify no real Bilibili API calls are made.
- Confirm GitHub Actions CI remains deleted.
## Platform Batch Storage and Export QA

- Start backend locally.
- Run `POST /api/v1/platforms/batch` with `platform=bilibili`, `mode=mock`, `tasks=["search","detail","comments"]`, and `save=true`.
- Verify the response includes `saved=true` and a `batch_id`.
- Call `GET /api/v1/platforms/batches` and confirm the saved batch appears.
- Call `GET /api/v1/platforms/batches/<batch_id>` and confirm posts, details, and comments are present.
- Call `POST /api/v1/platforms/batches/<batch_id>/export` with `format=jsonl`.
- Verify export metadata includes posts, details, comments, and combined JSONL files.
- Confirm Bilibili remains mock-only and no credentials or real Bilibili API calls are required.
- Confirm Sentigraph integration remains paused.
- Confirm GitHub Actions CI remains deleted.

## Platform Batch Replay and Regression QA

- Start backend locally.
- Create or use a saved Bilibili mock batch under `data/platform_batches/`.
- Run:

```bash
curl -X POST http://127.0.0.1:8787/api/v1/platforms/batches/<batch_id>/replay \
  -H "Content-Type: application/json" \
  -d '{"snapshot":"bilibili_mock_basic","strict":false}'
```

- Verify the replay response has `ok=true`.
- Verify checks include metadata schema, posts schema, details schema, comments schema, counts, mock safety, no real mode, no credentials, export compatibility, and dedupe consistency.
- Verify summary `failed=0` for the synthetic Bilibili mock fixture.
- Run:

```bash
curl http://127.0.0.1:8787/api/v1/platforms/batches/<batch_id>/qa-report
```

- Verify the generated QA report is compact and does not require a live network call.
- Confirm Bilibili remains mock-only.
- Confirm no credentials, cookies, login, captcha, proxy, stealth, anti-bot, private-data behavior, or real Bilibili API is used.
- Confirm Sentigraph integration remains paused.
- Confirm GitHub Actions CI remains deleted.

## Multi-platform Mock Expansion QA

- Start backend locally.
- Confirm `GET /api/v1/adapters` includes `reddit`, `weibo`, `zhihu`, and `tieba`.
- Confirm each new mock platform shows `mode=mock`, `selectable_for_mock=true`, `selectable_for_real=false`, `real_mode_available=false`, and `official_api_planned=true`.
- For each platform, run `POST /api/v1/platforms/task` with `task_type=search`, `detail`, `comments`, and `creator`.
- Verify returned records are normalized and synthetic.
- Run `POST /api/v1/platforms/batch` with `platform=<platform>`, `mode=mock`, `tasks=["search","detail","comments"]`, `limit=2`, and `save=true`.
- Verify the response includes posts, details, comments, counts, `saved=true`, and a `batch_id`.
- Export the saved batch with `POST /api/v1/platforms/batches/<batch_id>/export`.
- Replay the saved batch with `POST /api/v1/platforms/batches/<batch_id>/replay` and snapshot `<platform>_mock_basic`.
- Verify replay summary has `failed=0`.
- Confirm real mode requests are rejected.
- Confirm no credentials are required.
- Confirm no real Reddit, Weibo, Zhihu, Tieba, or Bilibili API calls are made.
- Confirm Sentigraph integration remains paused.
- Confirm GitHub Actions CI remains deleted.

## Public readiness API demo

- Start the backend locally.
- Call `GET /api/v1/platforms/readiness`.
- Confirm all platforms appear with `current_mode`, `risk_level`, blockers, and next action.
- Call `GET /api/v1/platforms/readiness/bilibili`.
- Confirm Bilibili reports `current_mode=mock`, `real_mode_available=false`, `real_mode_enabled=false`, and `selectable_for_real=false`.
- Call `/api/v1/adapters` and confirm each adapter includes a `readiness` object.
- Submit a platform task with `mode=real` for Bilibili and confirm the API returns a normalized `REAL_MODE_*` error.
- Confirm no credentials are required and no real platform API calls occur.

## Bilibili official API contract demo

- Start the backend locally.
- Call `GET /api/v1/platforms/bilibili/official-api-contract`.
- Confirm `status=contract_only`.
- Confirm `real_mode_available=false` and `real_mode_enabled=false`.
- Confirm planned tasks are search, detail, comments, and creator.
- Call `GET /api/v1/platforms/readiness/bilibili`.
- Confirm readiness includes `official_api_contract`.
- Submit a Bilibili platform task with `mode=real`.
- Confirm the API returns `REAL_MODE_CONTRACT_ONLY`.
- Confirm mock Bilibili task flow still works.
- Confirm no credentials are required and no real Bilibili API calls occur.

## Generic public mode QA

- Start backend locally.
- Call `POST /api/v1/extract/preview` with a safe public URL and fixture HTML.
- Confirm the response includes `mode=public_safe`, `adapter_id=generic_web`, `public_mode=true`, `requires_credentials=false`, extraction quality, warnings, and safety flags.
- Call `GET /api/v1/map?url=https://example.com` or the equivalent POST form with a safe public URL.
- Confirm the response includes `mode=public_safe`, `same_domain_only=true`, `unsafe_urls_blocked`, and discovery sources.
- Confirm generic public fixtures cover JSON-LD, OpenGraph, readability fallback, canonical URLs, RSS seeds, sitemap seeds, The Paper, and Jiemian.
- Confirm Bilibili real mode remains disabled and contract-only.
- Confirm no login, cookies, credentials, captcha bypass, proxy rotation, anti-bot evasion, private-data scraping, Sentigraph integration, or GitHub Actions workflow is added.

## Public news adapter QA

- Start backend locally.
- Call `GET /api/v1/adapters/36kr` and `GET /api/v1/adapters/huxiu`.
- Confirm each adapter reports `mode=public_safe`, `detail=true`, `comments=false`, `selectable_for_real=true`, and `requires_credentials=false`.
- Run fixture extraction tests for 36Kr and Huxiu public article pages.
- Confirm synthetic fixtures cover title, text, author/source, published time, canonical URL, images, links, JSON-LD/OpenGraph metadata, and boilerplate cleanup.
- Confirm Bilibili official API remains contract-only and disabled.
- Confirm no credentials, login, cookies, captcha bypass, proxy rotation, anti-bot evasion, private-data scraping, Sentigraph integration, or GitHub Actions workflow is added.

## Public News Adapter Scaffold QA

Manual QA flow:
- Run `npm run scaffold:news-adapter -- --id caixin --display-name "Caixin public pages" --domains "caixin.com,www.caixin.com" --url-patterns "/article/,/.html" --public-safe --dry-run`.
- Confirm the planned files include `site_profiles/caixin.json`, `src/adapters/caixin.mjs`, public-mode fixtures, and `test/caixin.adapter.test.mjs`.
- Confirm dry-run writes no files.
- Run the command without `--dry-run` in a disposable branch or temporary output directory before copying into the main adapter registry.
- Confirm the generated fixtures are synthetic and contain no credentials, cookies, or private data.
- Confirm the generated adapter stays public-safe and comments remain disabled.

## Caixin Public and Sina News adapter QA

Manual QA flow:
- Confirm `/api/v1/adapters` lists `caixin_public` and `sina_news`.
- Confirm both adapters show `mode=public_safe`, `selectable_for_real=true`, `requires_credentials=false`, and `comments=false`.
- Run fixture extraction tests for both adapters.
- Confirm Bilibili remains `selectable_for_real=false`.
- Confirm Weibo, Zhihu, and Tieba real modes remain blocked.
- Confirm no real network calls are required for tests.

## Public Adapter Quality Review QA

Manual QA flow:
- Run `npm run audit:public-adapters`.
- Confirm `ok=true`.
- Confirm all 7 public-safe adapters are listed.
- Confirm `bilibili`, `weibo`, `zhihu`, and `tieba` real modes remain blocked.
- Run `npm run benchmark:fixtures`.
- Confirm warning summary separates actionable warnings from accepted fixture limitations.

## Public adapter maintenance QA

Use this local QA path for public-safe adapter maintenance:

1. Review `docs/public_adapter_maintenance_workflow.md`.
2. If adding an adapter, run scaffold dry-run and inspect planned files.
3. Confirm fixtures are synthetic and no login/cookie/captcha/proxy/private-data behavior appears.
4. Run focused adapter tests.
5. Run `npm run benchmark:fixtures`.
6. Run `npm run audit:public-adapters`.
7. Run `npm run validate:public-adapters`.
8. Run `python -m pytest`.
9. Generate `reports/maintenance/latest_public_adapter_report.md` if a local handoff artifact is useful.
10. Confirm `.github/workflows/ci.yml` remains absent.

## Public adapter live smoke candidates

Manual QA may inspect live smoke candidates without running them:

1. Run `npm run smoke:live:plan`.
2. Confirm `enabled=false` unless `OPENCRAWLER_LIVE_TEST=1` was set intentionally.
3. Confirm high-risk platforms are absent.
4. Confirm site-specific candidates with no stable URL show `manual_required=true`.
5. Do not run live smoke during normal demo validation.

## Manual Live Smoke Runner QA

Use this only when an operator explicitly wants a local manual smoke check:

1. Run `npm run smoke:live -- --dry-run`.
2. Confirm the output says no network requests were made.
3. Confirm skipped candidates and required env flags are visible.
4. Confirm `npm test`, `python -m pytest`, `npm run benchmark:fixtures`, `npm run audit:public-adapters`, and `npm run validate:public-adapters` do not run live smoke.
5. If an actual run is approved, set `OPENCRAWLER_LIVE_TEST=1`.
6. Run `npm run smoke:live -- --adapter generic_web`.
7. Confirm high-risk platform real modes are excluded.
8. Confirm no login, cookies, credentials, captcha bypass, proxy rotation, stealth, anti-bot behavior, or private-data behavior is used.
9. Confirm GitHub Actions CI remains deleted.

## Real API Readiness Review QA

Manual QA flow:

1. Start backend locally.
2. Call `GET /api/v1/platforms/real-api-readiness`.
3. Confirm the recommended first prototype is `reddit`.
4. Call `GET /api/v1/platforms/real-api-readiness/reddit`.
5. Confirm Reddit `real_mode_available=false` and blockers are present.
6. Call `GET /api/v1/platforms/real-api-readiness/bilibili`.
7. Confirm Bilibili is not recommended and remains `contract_only` with `real_mode_available=false`.
8. Confirm Weibo, Zhihu, and Tieba real modes remain blocked through readiness and task real-mode requests.
9. Confirm no credentials, login, cookies, captcha bypass, proxy rotation, anti-bot behavior, private-data behavior, Sentigraph integration, or GitHub Actions workflow is used.
