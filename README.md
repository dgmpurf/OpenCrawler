# OpenCrawler

OpenCrawler is a lightweight Node.js ESM crawler for public web pages and public comment endpoints.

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
- Bilibili: `detail` and `comments` in mock mode
- Reddit: `comments`
- Weibo: `comments`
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

When `save` is set to `true`, the response includes a `runId` that can be passed to run-inspection endpoints.

Notes:
- Local development defaults run with no required API key.
- Bind to `127.0.0.1` unless intentionally exposing the service.
- Enable API key auth with `OPENCRAWLER_REQUIRE_API_KEY=true` and `OPENCRAWLER_API_KEY`.
- No login, captcha bypass, proxy rotation, or private-data scraping is supported.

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

## Output

Each run writes JSON and Markdown summaries to `crawl_output` by default. Use `--out <dir>` to change the output directory.

## Development

```bash
npm test
npm run check
```
