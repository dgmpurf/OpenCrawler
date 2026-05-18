# OpenCrawler

OpenCrawler is a lightweight Node.js ESM crawler for public web pages and public comment endpoints.

## License

OpenCrawler is dual-licensed:

- Community License: AGPL-3.0-or-later.
- Commercial License: available separately for closed-source products,
  proprietary SaaS, commercial crawler services, or enterprise deployments that
  do not want AGPL obligations.

For commercial licensing, contact: msjpurf@gmail.com.

OpenCrawler preserves third-party notices, including upstream MIT attribution for
OpenClaw-derived or OpenClaw-inspired material. See `NOTICE.md`,
`THIRD_PARTY_LICENSES.md`, `third_party_licenses/OpenClaw-MIT-LICENSE.txt`, and
`docs/license_strategy.md`.

Do not commit credentials, API keys, cookies, tokens, or secrets. GitHub Actions
CI remains intentionally disabled and must not be restored as part of crawler or
license maintenance.

It currently keeps the existing behavior for:

- Bilibili video and dynamic comments
- Reddit post comments
- Weibo post comments
- Generic web page extraction with optional DeepSeek-assisted skeleton repair

## Install

```bash
npm install
```

## Usage

```bash
node openclaw-crawler.mjs --url "https://example.com/article"
node openclaw-crawler.mjs --url "https://www.bilibili.com/video/BV1..." --comment-pages 10
node openclaw-crawler.mjs --url "https://www.reddit.com/r/news/comments/..." --only-comments
node openclaw-crawler.mjs --url "https://m.weibo.cn/detail/..." --only-comments
node openclaw-crawler.mjs --query "AI news" --max-pages 10 --max-depth 2
```

Useful options:

- `--url <URL>`: one or more seed URLs, comma separated
- `--query <keyword>`: search DuckDuckGo for seed URLs
- `--url-file <path>`: read seed URLs from a text file
- `--max-pages <num>`: maximum pages to crawl, default `20`
- `--max-depth <num>`: link expansion depth, default `1`
- `--timeout-ms <num>`: request timeout in milliseconds, default `20000`
- `--delay-ms <num>`: crawl delay in milliseconds, default `450`
- `--only-comments`: skip generic page extraction and focus on supported comment adapters
- `--no-comments`: disable comment extraction
- `--comment-pages <num>`: maximum comment pages per target, default `6`
- `--comments-per-page <num>`: comments per request, default `20`
- `--no-deepseek`: disable LLM-assisted skeleton repair

## DeepSeek Skeleton Repair

Generic page extraction can optionally use DeepSeek to infer extraction skeletons when the built-in patterns score poorly.

Set these only if you want that fallback:

- `DEEPSEEK_API_KEY`
- `DEEPSEEK_BASE_URL`, default `https://api.deepseek.com/v1/chat/completions`
- `DEEPSEEK_MODEL`, default `deepseek-chat`
- `UNIVERSAL_SKELETON_FILE`, default `universal-skeletons.json`

No real LLM API is called by the automated tests.

## Adapter System

OpenCrawler uses a small adapter contract so each website is handled by one adapter.

- Each adapter declares:
  - `id`
  - `name`
  - `matchUrl(url)` to decide whether it owns a URL
  - optional `extractContent(url, context)` for page extraction
  - optional `extractComments(url, context)` for comment extraction
- The crawler loop resolves adapters via `findAdapter(url)` and delegates scraping to the matched adapter.
- A platform adapter can implement content extraction, comment extraction, or both.
- Adding a new website should add a new adapter module and register it, without changing the main crawler branching logic.

## Adapter capability API

`GET /api/v1/adapters` returns adapter metadata for runtime discovery:

- `id`, `name`, `display_name`
- `mode`, `status`, `selectable`, `selectable_for_mock`, `selectable_for_real`
- `real_mode_available`, `real_mode_enabled`, `official_api_planned`, `requires_credentials`
- normalized `capabilities` and `safety` blocks

`GET /api/v1/adapters/{adapter_id}` returns one adapter detail record.

`ADAPTER_NOT_FOUND` is returned when the adapter id does not exist.

Example:

```bash
curl http://127.0.0.1:8787/api/v1/adapters/bilibili
```

This allows frontend, tool, and future Agent runtime callers to discover capabilities
without hardcoded platform assumptions.

## Platform task model

OpenCrawler now separates crawler behavior by platform task types:

- `search`: keyword-based discovery on a platform.
- `detail`: extract one or more target detail pages.
- `comments`: fetch comment trees for a target.
- `creator`: crawl creator-owned pages and metadata.
- `feed`: planned.
- `sitemap`: planned.
- `generic_web`: default safe public HTML extraction fallback.

Generic web keeps the Firecrawl-like safe public HTTP/HTML path.

Platform adapters now expose capability metadata and are selected by `platform` id or URL before execution.

Current task support:

- Generic web: `generic_web`, `detail`
- Bilibili: `search`, `detail`, `comments`, and `creator` in mock mode
- Reddit: `search`, `detail`, `comments`, and `creator` in mock mode; legacy safe public comment extraction remains available
- Weibo: `search`, `detail`, `comments`, and `creator` in mock mode; legacy safe public comment extraction remains available
- Zhihu: `search`, `detail`, `comments`, and `creator` in mock mode
- Tieba: `search`, `detail`, `comments`, and `creator` in mock mode
- The Paper / 澎湃新闻: `detail`
- Jiemian / 界面新闻: `detail`

Safety and limits:

- No login collection.
- No cookies or private account scraping.
- No captcha solving.
- No proxy rotation or anti-bot evasion.
- No private data scraping.
- Real modes are explicit and limited to safe/public or mock behavior.
- Bilibili real mode is not enabled and remains planned only.

## Supported adapters

- `generic-web`: public generic web content extraction
- `bilibili`: public content and comment extraction through Bilibili endpoints
- `reddit`: public comment extraction
- `weibo`: public comment extraction
- `zhihu`: synthetic mock platform task flow
- `tieba`: synthetic mock platform task flow
- `the-paper`: public article content extraction for 澎湃新闻
- `jiemian`: public article content extraction for 界面新闻

Notes:

- `the-paper` currently supports public article content only.
- comment extraction is not implemented for `the-paper` yet.
- `jiemian` currently supports public article content only.
- comment extraction is not implemented for `jiemian` yet.
- test coverage for this adapter is fixture-based and uses mocked `fetch`.

## Reference projects

OpenCrawler uses external projects as architecture references only:

- Firecrawl is a reference for generic web scrape, crawl, and map workflows.
- MediaCrawler is a reference for multi-platform social media crawler
  architecture.
- OpenCrawler does not copy restricted source code from reference projects.
- OpenCrawler keeps a public-web-only safety model: no login scraping, captcha
  bypass, proxy rotation, cookie scraping, anti-bot evasion, or private-data
  scraping.

## Local API server

OpenCrawler includes a small local HTTP API so other systems can call the crawler programmatically.

Start server:

```bash
node src/cli/main.mjs serve --host 127.0.0.1 --port 8787

# or
npm start -- serve --host 127.0.0.1 --port 8787
```

Health check:

```bash
curl http://127.0.0.1:8787/health
```

Run crawl:

```bash
curl -s http://127.0.0.1:8787/api/v1/crawl/run \
  -H "Content-Type: application/json" \
  -d '{
    "urls": ["https://example.com"],
    "save": true,
    "maxPages": 1,
    "maxDepth": 0,
    "scrapeContent": true,
    "grabComments": false
  }'
```

## Firecrawl-like map/discovery

OpenCrawler now exposes a map endpoint to discover crawlable URLs from an entry page.

Supported discovery sources:

- `/sitemap.xml`
- `robots.txt` sitemap entries
- RSS/Atom link tags in HTML
- HTML anchor links
- canonical link
- OpenGraph URL (`og:url`)

Request a discovery run:

```bash
curl -s http://127.0.0.1:8787/api/v1/map \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://example.com",
    "max_urls": 50,
    "include_external": false,
    "include_feeds": true,
    "include_sitemaps": true
  }'
```

Or use query parameters:

```bash
curl "http://127.0.0.1:8787/api/v1/map?url=https://example.com&max_urls=50&include_external=false&include_feeds=true&include_sitemaps=true"
```

Response shape:

```json
{
  "ok": true,
  "url": "https://example.com",
  "final_url": "https://example.com/",
  "discovered": [
    {
      "url": "https://example.com/article/1",
      "type": "article",
      "source": "html_link",
      "depth": 0,
      "title": "Example"
    }
  ],
  "counts": {
    "total": 1,
    "article": 1,
    "feed": 0,
    "sitemap": 0,
    "external": 0
  },
  "metadata": {
    "sitemap_checked": true,
    "rss_checked": true,
    "robots_checked": true
  }
}
```

Map output is safe by default:

- same-origin filtering when `include_external` is false
- URL normalization and unsafe URL rejection through the same URL security layer used for crawling

Discovery is fixture-testable with no live network requirement in unit tests; API tests can inject a mock fetcher.

## Discovery to crawl workflow

`POST /api/v1/crawl/discover-and-start` is the integration endpoint that links URL discovery to crawl execution.

- The server first runs `/api/v1/map`-style discovery from one start URL.
- Discovery results are filtered by safe defaults:
  - `same_domain_only=true`
  - `include_external=false`
  - `same_domain_only` and `include_external` can be overridden in request body.
- Discovery items are converted into crawl seeds with source/type-aware priority.
- If `start_crawl=false`, the response returns:
  - `discovery`: the map result
  - `seeds`: planned crawl seeds only
- If `start_crawl=true`, the same request also launches the crawler and adds:
  - `crawl.started: true`
  - `crawl.run_id`
  - `crawl.items`

Example dry-run:

```bash
curl -s http://127.0.0.1:8787/api/v1/crawl/discover-and-start \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://example.com",
    "max_discovered_urls": 100,
    "max_crawl_urls": 20,
    "include_types": ["article", "feed"],
    "exclude_types": ["external", "unknown"],
    "same_domain_only": true,
    "start_crawl": false
  }'
```

Example one-shot crawl:

```bash
curl -s http://127.0.0.1:8787/api/v1/crawl/discover-and-start \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://example.com",
    "max_discovered_urls": 100,
    "max_crawl_urls": 20,
    "include_types": ["article", "feed"],
    "exclude_types": ["external", "unknown"],
    "same_domain_only": true,
    "start_crawl": true,
    "platforms": ["generic_web"]
  }'
```

Safety reminders:

- URLs are still validated by the same URL safety layer used by crawl and map.
- Localhost, file/ftp, private IP ranges, and malformed URLs are rejected.
- External URLs are excluded by default.
- This flow is discovery+public-crawl only.

When `save` is set to `true`, the crawl response includes a `runId` that can be passed to the run inspection endpoints.

When `save` is set to `true`, the response includes a `runId` that can be passed to run-inspection endpoints.

Notes:
- Local development defaults run with no required API key.
- Bind to `127.0.0.1` unless intentionally exposing the service.
- Enable API key auth with `OPENCRAWLER_REQUIRE_API_KEY=true` and `OPENCRAWLER_API_KEY`.
- No login, captcha bypass, proxy rotation, or private-data scraping is supported.

## Discovery to crawl workflow

OpenCrawler now supports a single endpoint to close the loop from discovery to crawl:

`POST /api/v1/crawl/discover-and-start`

How it works:

- Discover URLs from a start URL (`/api/v1/crawl/discover-and-start`).
- Run safe filtering (`same_domain_only`, `include_external`) and seed prioritization.
- Optionally launch crawl immediately from discovered seeds when `start_crawl=true`.
- If `start_crawl=false`, return discovery + seeds only for dry-run review.

Example:

```bash
curl -s http://127.0.0.1:8787/api/v1/crawl/discover-and-start \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://example.com",
    "max_discovered_urls": 80,
    "max_crawl_urls": 20,
    "include_types": ["article", "feed"],
    "exclude_types": ["external", "unknown"],
    "same_domain_only": true,
    "include_external": false,
    "start_crawl": true
  }'
```

Response summary:

```json
{
  "ok": true,
  "discovery": {
    "url": "https://example.com",
    "final_url": "https://example.com/",
    "discovered": []
  },
  "seeds": [
    {
      "url": "https://example.com/article/1",
      "type": "article",
      "source": "sitemap",
      "priority": 10,
      "depth": 0,
      "title": "..."
    }
  ],
  "crawl": {
    "started": true,
    "run_id": "..."
  }
}
```

Discovery and seed input are validated by the same URL safety checks used by crawl and discovery:

- no localhost / private IP ranges
- only `http` and `https`
- no file/ftp/internal hostnames
- no malformed URLs

## Content Extraction v2

OpenCrawler now extracts public article pages with a structured, explainable pipeline:

- JSON-LD `Article`, `NewsArticle`, and `BlogPosting` data
- OpenGraph, Twitter card, canonical, meta description, and page language metadata
- selector profiles from `site_profiles/`
- lightweight readability-style extraction
- existing universal parser fallback
- plain text fallback

The extractor normalizes each article into a stable shape with title, description, text, author, published and updated timestamps, canonical URL, images, links, content blocks, metadata, and extraction diagnostics.

Boilerplate cleaning removes duplicate lines and common recommendation/footer/login noise while keeping the original text when cleaning would remove too much content. Each extraction also receives a quality score and grade so callers can decide whether to trust, retry, or inspect the result.

Preview extraction without live network access:

```bash
curl -s http://127.0.0.1:8787/api/v1/extract/preview \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://example.com/article",
    "html": "<html><head><meta property=\"og:title\" content=\"Example\"></head><body><article><p>Article text.</p></article></body></html>"
  }'
```

Live preview fetch is disabled by default. If `use_live_fetch=true` is set manually, the same safe URL checks still reject localhost, private networks, non-HTTP protocols, and malformed URLs.

## Optional live smoke tests

OpenCrawler includes an optional local live smoke framework for checking a very small number of safe public crawl paths.

Live smoke tests are disabled by default and are not part of normal `npm test` or `python -m pytest` validation. They only run when `OPENCRAWLER_LIVE_TEST=1` is set.

The target list lives in `tests/live/live_targets.json` and intentionally excludes Bilibili, Weibo, login-required pages, captcha pages, private/internal URLs, and high-risk platform targets. Bilibili remains mock-only and is not live-tested against a real API.

PowerShell:

```powershell
$env:OPENCRAWLER_LIVE_TEST="1"
python -m pytest tests/live
npm run smoke:live
```

CMD:

```cmd
set OPENCRAWLER_LIVE_TEST=1
python -m pytest tests/live
npm run smoke:live
```

Unix-like shells:

```bash
OPENCRAWLER_LIVE_TEST=1 npm run smoke:live
```

The live framework uses conservative defaults:

- `OPENCRAWLER_LIVE_MAX_URLS=3`
- `OPENCRAWLER_LIVE_TIMEOUT_MS=15000`
- `OPENCRAWLER_LIVE_DELAY_MS=1500`
- `OPENCRAWLER_LIVE_ALLOW_BROWSER_RENDERING=false`

Browser rendering smoke checks only run when `OPENCRAWLER_LIVE_ALLOW_BROWSER_RENDERING=true`, the renderer endpoint is available, and the target is a safe public page. No login, cookies, credentials, captcha bypass, proxy rotation, stealth browser plugins, anti-bot evasion, or private-data scraping is added.

## Fixture Benchmark Suite

OpenCrawler includes a fixture-based benchmark suite for extraction and adapter regression checks.

- Benchmarks run only against synthetic local fixtures under `test/fixtures/benchmark/`.
- No live network calls, browser rendering, credentials, cookies, or real platform APIs are required.
- The suite measures generic web extraction, The Paper and Jiemian article adapters, RSS/Atom parsing, sitemap parsing, and comment normalization/dedup paths.
- Expected outputs define required fields, minimum text length, boilerplate exclusions, minimum quality, and accepted extraction methods.
- Snapshots store compact fingerprints, counts, quality scores, methods, and warnings instead of full article text.
- Live smoke remains separate and disabled by default.
- GitHub Actions CI remains intentionally deleted.

Run the local fixture benchmark:

```bash
npm run benchmark:fixtures
```

Refresh compact benchmark snapshots only when expected fixture behavior intentionally changes:

```bash
npm run benchmark:fixtures -- --update-snapshots
```

## Local Crawler Debug Dashboard

OpenCrawler Control UI includes a local debug dashboard at:

```text
/crawler-debug
```

The dashboard is for local development and QA only. It uses existing safe crawler APIs and does not enable new crawler behavior.

It can inspect:

- adapter capability metadata from `/api/v1/adapters`
- map/discovery previews from `/api/v1/map`
- extraction previews from `/api/v1/extract/preview`
- cache stats from `/api/v1/cache/stats`
- cache clearing through `/api/v1/cache/clear` after local confirmation
- observability summaries from `/api/v1/observability/summary`
- recent normalized errors and events
- fixture benchmark command guidance
- platform task previews through `/api/v1/platforms/task`

Safety reminders:

- public-web-only
- no login
- no cookies
- no captcha bypass
- no proxy rotation
- no private network crawling
- no real Bilibili API mode
- Bilibili remains mock-only
- live smoke remains manual and disabled by default
- GitHub Actions CI remains intentionally deleted

## Platform Search Mock v2

OpenCrawler exposes a mock-first platform task endpoint for safe end-to-end
testing without real platform crawling:

```bash
curl -s http://127.0.0.1:8787/api/v1/platforms/task \
  -H "Content-Type: application/json" \
  -d '{
    "platform": "bilibili",
    "task_type": "search",
    "mode": "mock",
    "input": {
      "keyword": "AI",
      "limit": 5
    }
  }'
```

Supported task types are `search`, `detail`, `comments`, and `creator`.

Current Bilibili support is synthetic mock data only:

- `search`: returns mock platform search records.
- `detail`: returns one mock post/detail record.
- `comments`: returns mock comments, including a nested reply fixture.
- `creator`: returns a mock creator profile.

The response includes safe metadata such as `mock=true`, `mode=mock`,
`real_mode_available=false`, `real_mode_enabled=false`,
`official_api_planned=true`, and `requires_credentials=false`.

Real Bilibili official API mode is planned but not implemented or enabled. This
phase adds no login, cookies, credentials, QR login, captcha solving, proxy
rotation, stealth browser plugins, anti-bot evasion, private-data scraping, live
tests, or GitHub Actions workflow.

## Platform Batch Storage and Export

OpenCrawler can run a mock-first platform batch, save the result locally, list it later, and export JSONL files.

Run and save a Bilibili mock batch:

```bash
curl -s http://127.0.0.1:8787/api/v1/platforms/batch \
  -H "Content-Type: application/json" \
  -d '{
    "platform": "bilibili",
    "mode": "mock",
    "keyword": "AI",
    "tasks": ["search", "detail", "comments"],
    "limit": 5,
    "save": true
  }'
```

Saved batches live under `data/platform_batches/<batch_id>/`:

- `metadata.json`
- `result.json`
- `posts.jsonl`
- `details.jsonl`
- `comments.jsonl`
- `errors.jsonl`
- `events.jsonl`

Inspect and export saved batches:

```bash
curl http://127.0.0.1:8787/api/v1/platforms/batches
curl http://127.0.0.1:8787/api/v1/platforms/batches/<batch_id>
curl -X POST http://127.0.0.1:8787/api/v1/platforms/batches/<batch_id>/export \
  -H "Content-Type: application/json" \
  -d '{"format":"jsonl","overwrite":true}'
```

Exports are written under `exports/platform_batches/<batch_id>/`:

- `posts.jsonl`
- `details.jsonl`
- `comments.jsonl`
- `combined.jsonl`
- `export_summary.json`

CLI:

```bash
node src/cli/main.mjs platform-batch --platform bilibili --keyword AI --tasks search,detail,comments --save
node src/cli/main.mjs platform-batch-export --batch-id <batch_id>
```

Bilibili batch remains mock-only. Real Bilibili official API mode is not implemented or enabled. This does not integrate Sentigraph and does not add login, cookies, credentials, QR login, captcha solving, proxy rotation, stealth browser plugins, anti-bot evasion, private-data scraping, live tests, or GitHub Actions workflow.

## Platform Batch Replay and Regression QA

Saved platform batches can be replayed locally for deterministic QA and demos.

Replay validates:

- metadata, post, detail, and comment schemas
- expected counts from compact snapshots
- Bilibili mock safety metadata
- absence of real-mode claims, credentials, cookies, and real API metadata
- export compatibility and dedupe consistency

Run replay through the API:

```bash
curl -X POST http://127.0.0.1:8787/api/v1/platforms/batches/<batch_id>/replay \
  -H "Content-Type: application/json" \
  -d '{
    "snapshot": "bilibili_mock_basic",
    "strict": false
  }'
```

Get a generated QA report:

```bash
curl http://127.0.0.1:8787/api/v1/platforms/batches/<batch_id>/qa-report
```

CLI:

```bash
node src/cli/main.mjs platform-batch-replay --batch-id <batch_id> --snapshot bilibili_mock_basic
```

Replay snapshots live under `tests/fixtures/platform_batches/snapshots/` and store compact expectations/fingerprints instead of large raw text. Demo replay fixtures are synthetic and local-only. Bilibili remains mock-only, real Bilibili official API mode remains disabled, Sentigraph integration remains paused, and GitHub Actions CI remains intentionally deleted.

## Multi-platform Mock Expansion

OpenCrawler now has a unified mock-first task flow for multiple platforms:

- `bilibili`
- `reddit`
- `weibo`
- `zhihu`
- `tieba`

Each mock platform supports:

- `search`
- `detail`
- `comments`
- `creator`
- platform batch flow: `search -> detail -> comments`
- saved batch export and replay QA

Example task request:

```bash
curl -s http://127.0.0.1:8787/api/v1/platforms/task \
  -H "Content-Type: application/json" \
  -d '{
    "platform": "reddit",
    "task_type": "search",
    "mode": "mock",
    "input": {
      "keyword": "AI",
      "limit": 2
    }
  }'
```

Example batch request:

```bash
curl -s http://127.0.0.1:8787/api/v1/platforms/batch \
  -H "Content-Type: application/json" \
  -d '{
    "platform": "zhihu",
    "mode": "mock",
    "keyword": "AI",
    "tasks": ["search", "detail", "comments"],
    "limit": 2,
    "save": true
  }'
```

All new records are synthetic mock data. Real platform API modes remain disabled unless explicitly documented later. This phase adds no login, cookies, credentials, captcha solving, proxy rotation, anti-bot evasion, private-data scraping, live tests, Sentigraph integration, or GitHub Actions workflow.

## Cache, Deduplication, and Fingerprints

OpenCrawler now includes a local cache and deduplication layer for public crawl work.

- URL normalization lowercases scheme/host, removes default ports, removes fragments, sorts query parameters, and strips common tracking parameters such as `utm_*`, `fbclid`, `gclid`, `msclkid`, and `spm`.
- URL safety validation still runs first; unsafe URLs are rejected instead of being normalized into safe-looking URLs.
- Content, URL, JSON, and comment fingerprints are deterministic and stable across whitespace changes.
- Discovery seeds are deduped by normalized URL while preserving duplicate source metadata such as RSS, sitemap, and HTML link provenance.
- Crawl runs track dedup stats under `stats.dedup`.
- Comment packs include `comments_metadata` with original, deduped, and removed duplicate counts where comment extraction runs.
- Fetch caching is optional and local file based. It stores capped public response bodies only and strips sensitive metadata keys.
- `.opencrawler_cache/` and `cache/` are ignored by git.

Request options:

```json
{
  "use_cache": true,
  "cache_ttl_seconds": 86400,
  "dedupe": true
}
```

Cache API:

```bash
curl http://127.0.0.1:8787/api/v1/cache/stats
curl -X POST http://127.0.0.1:8787/api/v1/cache/clear
```

Cache safety:

- no credentials or cookies are cached
- private, localhost, internal, file, and malformed URLs are not cached
- cache files are local runtime data and should not be committed
- GitHub Actions CI remains intentionally disabled

## Tool service

OpenCrawler can also be called as a structured tool service.

- `GET /api/v1/tools` lists tool manifests.
- `GET /api/v1/tools/<toolName>` returns one manifest.
- `POST /api/v1/tools/<toolName>/invoke` validates input and invokes the tool.
- The tool layer does not require an LLM.
- A future Agent/Gateway should call `/api/v1/tools/:toolName/invoke`.
- Tools enforce public-web-only safety rules.

List tools from CLI:

```bash
node src/cli/main.mjs tools
```

Invoke a tool from CLI:

```bash
node src/cli/main.mjs invoke opencrawler.run --input-json '{"urls":["https://example.com"],"maxPages":1}'
```

Invoke through API:

```bash
curl -s http://127.0.0.1:8787/api/v1/tools/opencrawler.run/invoke \
  -H "Content-Type: application/json" \
  -d '{
    "input": {
      "urls": ["https://example.com"],
      "maxPages": 1,
      "maxDepth": 0,
      "scrapeContent": true,
      "grabComments": false
    }
  }'
```

## Minimal Agent Runtime

OpenCrawler includes a minimal rule-based Agent Runtime that can receive a user message, choose a registered tool, call it, and return a concise final response.

This runtime is deterministic for now:

- no real LLM provider calls
- no browser automation
- no shell tools
- in-memory sessions only
- public-web-only crawler tools

CLI:

```bash
node src/cli/main.mjs agent "帮我抓这个B站视频评论 https://www.bilibili.com/video/BVxxxx"
```

API:

```bash
curl -s http://127.0.0.1:8787/api/v1/agent/run \
  -H "Content-Type: application/json" \
  -d '{
    "input": "帮我抓这个B站视频评论 https://www.bilibili.com/video/BVxxxx"
  }'
```

## Local result storage

OpenCrawler can persist crawl results to local JSON/JSONL files.

- Runs are stored under `data/runs/<runId>/`.
- Storage is local-only and does not require a database.
- Each successful crawl receives a deterministic-safe `runId`.
- `result.json` stores the full crawl summary and extracted items.
- `items.jsonl` stores item-level records.
- `errors.jsonl` stores item-level errors.
- `events.jsonl` stores lifecycle events (currently used by the local runner for start/finish hooks).
- `metadata.json` stores the run-level metadata index.
- `data/` is ignored by git for local workspace safety.

Example:

```bash
node src/cli/main.mjs --url https://example.com --save
```

List saved runs:

```bash
curl http://127.0.0.1:8787/api/v1/runs
```

Load one saved run:

```bash
curl http://127.0.0.1:8787/api/v1/runs/<runId>
```

## Async crawl jobs

OpenCrawler supports asynchronous job-based crawl execution through the API.

- `POST /api/v1/crawl/jobs` submits a job.
- `GET /api/v1/jobs` lists jobs.
- `GET /api/v1/jobs/:jobId` gets status.
- `GET /api/v1/jobs/:jobId/result` gets crawl result after completion.
- `POST /api/v1/jobs/:jobId/cancel` requests cancellation.

Notes:

- `/api/v1/crawl/run` is kept for quick synchronous requests.
- Job states are stored in memory and not persisted across server restarts.
- Job cancellation is cooperative.
- Use `save: true` in the request body to persist completed crawl results.

Submit job:

```bash
curl -s http://127.0.0.1:8787/api/v1/crawl/jobs \
  -H "Content-Type: application/json" \
  -d '{
    "urls": ["https://example.com"],
    "maxPages": 5,
    "maxDepth": 1,
    "scrapeContent": true,
    "grabComments": false,
    "save": true
  }'
```

Check status:

```bash
curl http://127.0.0.1:8787/api/v1/jobs/<jobId>
```

Get result:

```bash
curl http://127.0.0.1:8787/api/v1/jobs/<jobId>/result
```

Cancel job:

```bash
curl -X POST http://127.0.0.1:8787/api/v1/jobs/<jobId>/cancel
```

## Template profiles and change detection

OpenCrawler uses selector profiles for generic web extraction.

- The generic profile lives in `site_profiles/generic.json`.
- Each field contains multiple fallback selectors and optional selector attributes.
- Generic extraction records which selector matched for each field so template changes are visible.
- A page signature is built from extracted length/metadata and selector hits.
- When a baseline signature exists, current extraction is compared to it to detect likely template shifts.
- Detections return a confidence score and severity (`low`, `medium`, `high`).
- Signature files are stored locally as runtime data; they are optional and not required.
- Default extraction does not call LLM APIs; DeepSeek remains optional fallback when explicitly enabled.

## Safety Model

OpenCrawler is designed for public web crawling only.

- It does not log in to websites.
- It does not bypass captcha or access controls.
- It does not rotate proxies or implement anti-bot evasion.
- It does not scrape private data.
- It rejects non-HTTP protocols such as `file://`.
- It rejects localhost, loopback, link-local, private IPv4 ranges, and obvious internal hostnames.
- It applies a default response size limit of `2 MB` for fetched text content.
- It supports timeout and retry options so failed requests return structured errors instead of crashing normal crawls.
- It includes an optional robots.txt helper for callers that want to check public crawl rules before fetching.

The Bilibili, Reddit, and Weibo adapters still use their existing public JSON endpoints. Robots handling is currently available as a helper and is not forced onto those adapters yet.

## Error Taxonomy and Observability

OpenCrawler normalizes crawler failures into stable error codes and safe debug metadata.

- Fetch, crawl, extraction, cache, dedup, adapter, render, and policy failures use normalized codes such as `unsafe_url`, `timeout`, `http_4xx`, `http_5xx`, `rate_limited`, `parse_error`, `duplicate_url`, and `extraction_low_quality`.
- Warnings such as `cache_hit`, `duplicate_skipped`, `low_quality_extraction`, `template_changed`, and `retry_scheduled` can be attached to crawl items and run metadata.
- Crawl events record key lifecycle points including crawl start/finish, URL enqueue/skip, fetch start/finish/failure, cache hits, extraction completion, adapter selection, and duplicate detection.
- Metadata is sanitized before it is stored or returned; cookies, authorization headers, tokens, secrets, credentials, API keys, and proxy fields are redacted.
- Observability endpoints are in-memory by default:

```bash
curl http://127.0.0.1:8787/api/v1/observability/summary
curl http://127.0.0.1:8787/api/v1/observability/errors
curl "http://127.0.0.1:8787/api/v1/observability/events?level=error&limit=20"
```

- Saved runs can produce a compact debug report:

```bash
curl http://127.0.0.1:8787/api/v1/runs/<runId>/debug-report
```

GitHub Actions CI remains intentionally deleted; observability validation is local-only.

## Output

Each run writes JSON and Markdown summaries to `crawl_output` by default. Use `--out <dir>` to change the output directory.

## Development

```bash
npm test
npm run check
npm run audit:license
```

## Public and Official API Readiness

OpenCrawler now has a design-only readiness model for future public and official API modes. Adapter metadata from `/api/v1/adapters` includes a `readiness` object, and `/api/v1/platforms/readiness` exposes the same platform readiness matrix for frontend, tool, and future agent discovery.

Real platform modes are not enabled by default. High-risk platforms such as Bilibili, Weibo, Zhihu, and Tieba remain mock-only until they pass the real-mode checklist in `docs/platform_real_mode_checklist.md`. Bilibili real official API mode is not implemented or enabled. No login, cookies, captcha bypass, proxy rotation, anti-bot evasion, or private-data scraping is supported.

Examples:

```bash
curl http://127.0.0.1:8787/api/v1/platforms/readiness
curl http://127.0.0.1:8787/api/v1/platforms/readiness/bilibili
```

## Bilibili Official API Contract

OpenCrawler now includes a contract-only design for future Bilibili official/public API integration. The contract lives in `docs/bilibili_official_api_contract.md` and `config/bilibili_official_api_contract.json`.

Bilibili remains mock-only. Real Bilibili official API mode is not implemented, not enabled, and not selectable. Real-mode requests return `REAL_MODE_CONTRACT_ONLY` with safe metadata that points to the required safety review and implementation work.

Example:

```bash
curl http://127.0.0.1:8787/api/v1/platforms/bilibili/official-api-contract
```

## Generic Public Mode Hardening

Generic public crawling is the safe real-mode path for OpenCrawler. `generic_web`, The Paper, Jiemian, RSS/Atom, sitemap, public HTML article extraction, JSON-LD/OpenGraph/canonical metadata, selector profiles, readability extraction, quality scoring, and map-to-seed-to-extract flows are hardened with fixture-only tests.

`/api/v1/extract/preview` now exposes public-safe metadata such as `mode=public_safe`, `adapter_id=generic_web`, `public_mode=true`, `requires_credentials=false`, extraction quality, warnings, and safety flags. `/api/v1/map` now exposes public-safe discovery metadata such as `same_domain_only=true`, blocked unsafe URL count, and discovery sources.

High-risk platform real modes remain disabled. Bilibili official API mode remains contract-only. No login, cookies, credentials, captcha bypass, proxy rotation, anti-bot evasion, private-data scraping, Sentigraph integration, or GitHub Actions workflow was added.

## Public News Adapter Expansion

OpenCrawler now includes fixture-first public article adapters for 36Kr and Huxiu. They use the same safe public extraction path as generic public mode: public fetch safety checks, selector profiles, Content Extraction v2, JSON-LD/OpenGraph/canonical metadata, readability fallback, boilerplate cleanup, and extraction quality metadata.

Both adapters are `public_safe` detail-only article adapters. They do not implement comments, search, creator crawling, login, cookies, credentials, captcha bypass, proxy rotation, anti-bot evasion, private-data scraping, Sentigraph export, or high-risk platform real modes.

Examples:

```bash
curl http://127.0.0.1:8787/api/v1/adapters/36kr
curl http://127.0.0.1:8787/api/v1/adapters/huxiu
```

Bilibili official API mode remains contract-only and disabled.

## Public News Adapter Template Generator

OpenCrawler includes a public-safe scaffold command for new news article adapters:

```bash
npm run scaffold:news-adapter -- --id caixin --display-name "Caixin public pages" --domains "caixin.com,www.caixin.com" --url-patterns "/article/,/.html" --public-safe --dry-run
```

The generator creates a site profile, adapter skeleton, synthetic public-mode fixtures, a test skeleton, and a readiness metadata draft. It is public-web-only: no login, cookies, credentials, captcha bypass, proxy rotation, anti-bot behavior, private-data scraping, Bilibili real API, or Sentigraph integration is added.

See `docs/news_adapter_scaffold.md` for the full workflow.

## Public news adapters generated via scaffold

Phase 25 adds two scaffold-generated public-safe article adapters:

- `caixin_public` for Caixin public pages.
- `sina_news` for Sina News public pages.

Both are public article adapters only. They do not implement comments, search, creator profiles, login, cookies, credentials, captcha bypass, proxy rotation, anti-bot behavior, private-data scraping, Bilibili real API, or Sentigraph integration.

## Public Adapter Quality Review

Phase 26 adds a local audit command for public-safe adapter consistency:

```bash
npm run audit:public-adapters
```

The audit checks registry coverage, site profiles, synthetic fixtures, adapter tests, readiness entries, benchmark expected outputs, public-safe capabilities, safety flags, and high-risk platform blocks. The latest audit passes 7 public-safe adapters with no issues or warnings. Benchmark warnings are now classified instead of hidden.

See `docs/public_adapter_quality_review.md` for the review summary.

## Public Adapter Maintenance

Public-safe news adapters should be maintained with the local scaffold, fixture, benchmark, and audit workflow.

Recommended path:

1. Use `npm run scaffold:news-adapter` for new public news adapters.
2. Register adapters manually and add readiness metadata.
3. Keep fixtures synthetic and fixture-first.
4. Run `npm run validate:public-adapters` locally.
5. Run `python -m pytest` for backend/live-smoke configuration coverage.
6. Update docs and progress notes.
7. Optionally tag stable phases manually after validation passes.

GitHub Actions is intentionally not used for this workflow. Public-safe adapters require fixture tests, benchmark coverage, public adapter audit coverage, and documentation updates before handoff.

## Public adapter live smoke candidates

OpenCrawler keeps optional live smoke candidates separate from normal validation. Candidate planning is metadata-only and disabled by default:

```bash
npm run smoke:live:plan
```

Live smoke must not run unless `OPENCRAWLER_LIVE_TEST=1` is set manually. `npm test`, `python -m pytest`, and `npm run validate:public-adapters` do not run live smoke.

## Manual Live Smoke Runner

Phase 29 adds a manual local runner for public-safe adapter smoke checks:

```bash
npm run smoke:live -- --dry-run
```

Actual live requests require an explicit environment flag and should be scoped to a public-safe adapter:

```powershell
$env:OPENCRAWLER_LIVE_TEST="1"
npm run smoke:live -- --adapter generic_web
```

```cmd
set OPENCRAWLER_LIVE_TEST=1
npm run smoke:live -- --adapter generic_web
```

The runner is not part of `npm test`, `python -m pytest`, `npm run benchmark:fixtures`, `npm run audit:public-adapters`, or `npm run validate:public-adapters`. It rejects unsafe/private URLs, high-risk platform real modes, credential/cookie/login/proxy/captcha/stealth behavior, and keeps GitHub Actions CI deleted.

## Real API Readiness Review

Phase 30 adds a formal real API readiness review without implementing or enabling any real platform APIs.

Review artifacts:

- `docs/real_api_readiness_review.md`
- `config/real_api_readiness_review.json`
- `GET /api/v1/platforms/real-api-readiness`
- `GET /api/v1/platforms/real-api-readiness/reddit`

Recommendation: the next real API readiness phase should be Reddit official/public API contract design. This is not implementation approval. Reddit real mode remains blocked until a future phase defines the contract, credentials policy, rate-limit policy, tests, and safety review.

Bilibili remains contract-only and disabled. Weibo, Zhihu, and Tieba real modes remain blocked. No credentials, login, cookies, QR login, captcha solving, proxy rotation, anti-bot evasion, stealth browser plugins, private-data scraping, Sentigraph integration, or GitHub Actions workflow was added.

## Official Platform Access Inventory

OpenCrawler now tracks official platform access and capability status in `config/platform_access_inventory.json` and `docs/platform_access_inventory.md`.

Read-only API endpoints:

```bash
curl http://127.0.0.1:8787/api/v1/platforms/access-inventory
curl http://127.0.0.1:8787/api/v1/platforms/access-inventory/douyin
```

Current access notes:

- Xiaohongshu developer access is approved, but comment API access is not confirmed.
- Douyin developer access is approved and video search is documented, but per-video comment list access is not confirmed.
- Weibo access is blocked by the company one-year requirement.
- Bilibili developer access is pending and official API remains contract-only.
- Reddit access is pending via student application.
- YouTube access is not applied, though video comments via `commentThreads.list` are documented.

The inventory is metadata only. No real API calls, credentials, login, cookies, captcha solving, proxy rotation, anti-bot evasion, stealth browser plugins, private-data scraping, Sentigraph integration, or GitHub Actions workflow were added. High-risk real modes remain disabled.
