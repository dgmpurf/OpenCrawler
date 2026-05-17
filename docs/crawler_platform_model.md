# Crawler Platform Model

OpenCrawler uses a task-oriented platform adapter contract for safe, modular crawling.

## Platform adapter contract

Each adapter now declares capabilities in a structured form before crawl execution:

- `id`: canonical platform id
- `name` / `displayName`
- `mode`: one or more `mock`, `public`, `official_api_planned`, `real_disabled`
- `matchUrl(url)`: owns URL detection
- `safetyStatus`: safety flags and notes
- `supportedTasks`: `search`, `detail`, `comments`, `creator`, `feed`, `sitemap`, `generic_web`
- optional `search`, `detail`, `comments`, `creator` methods
- optional legacy `extractContent` / `extractComments` for compatibility

Capability metadata is expected to be present for every default adapter:

- `search`
- `detail`
- `comments`
- `nestedComments`
- `creator`
- `feed`
- `sitemap`
- `genericWeb`
- `mock`
- `publicMode`
- `officialApiPlanned`
- `realModeAvailable`
- `realModeEnabled`
- `requiresCredentials`

## Task model

Current task vocabulary:

- `search`
- `detail`
- `comments`
- `creator`
- `feed` (planned)
- `sitemap` (planned)
- `generic_web`

Runtime routing uses task-first resolution:

1. resolve by `platform` id when provided and valid
2. fallback by URL matcher
3. run the matching task method if supported
4. fallback to legacy `extractContent`/`extractComments` where appropriate

The router returns a normalized task result:

- `ok`
- `taskType`
- `platform`
- `adapterId`
- `input`
- `records` (normalized posts/comments)
- `cursor`
- `metadata`
- `error`

## Safe mode model

OpenCrawler keeps all defaults public-safe:

- no login scraping
- no cookie scraping
- no captcha solving
- no proxy rotation
- no anti-bot evasion
- no private network access
- no private data scraping

## Safety status

`safetyStatus` fields:

- `publicWebOnly`
- `noLogin`
- `noCookies`
- `noCaptchaBypass`
- `noProxyRotation`
- `noPrivateNetworkAccess`
- `notes`

Adapters should expose their limitations explicitly; unsupported real modes are not hidden.

## API visibility

`/api/v1/adapters` exposes normalized metadata for each registered adapter, including:

- `id`, `name`, `display_name`
- `mode`, `status`, `selectable`, `selectable_for_mock`, `selectable_for_real`
- `real_mode_available`, `real_mode_enabled`, `official_api_planned`, `requires_credentials`
- normalized `capabilities` and `safety` with snake_case keys

`/api/v1/adapters/{adapter_id}` returns one record and returns `ADAPTER_NOT_FOUND` when unknown.

This keeps tools, frontend workflows, and future Agent discovery aligned with capability metadata.

## Platform task mock API

`POST /api/v1/platforms/task` runs a platform task through the adapter task
router in mock mode.

Request:

```json
{
  "platform": "bilibili",
  "task_type": "search",
  "mode": "mock",
  "input": {
    "keyword": "AI",
    "limit": 5
  }
}
```

Supported task types are:

- `search`
- `detail`
- `comments`
- `creator`

The mock task flow currently supports Bilibili, Reddit, Weibo, Zhihu, and Tieba.
All records are synthetic mock records only. The response includes safe metadata including `mock=true`,
`real_mode_available=false`, `real_mode_enabled=false`,
`official_api_planned=true`, and `requires_credentials=false`.

Real platform API modes are not implemented or enabled for this mock path. The
mock task flow exists so frontend, tools, and future agent runtime work can
exercise the platform task contract without credentials, cookies, login,
captcha solving, proxy rotation, anti-bot evasion, or private-data scraping.

## Migration notes

- Existing adapters keep compatibility with legacy `extractContent`/`extractComments`.
- Main routing remains compatible with existing crawler flow while allowing task-based platform expansion.
- This model keeps Bilibili mock behavior explicit (`mock`, `real_mode_available=false`) and avoids implying real-mode availability.
## Platform batch storage

`POST /api/v1/platforms/batch` runs a safe mock platform task chain and can save the result locally when `save=true`.

Current mock batch flow for Bilibili, Reddit, Weibo, Zhihu, and Tieba:

1. `search` returns synthetic posts.
2. `detail` resolves synthetic detail records for those posts.
3. `comments` returns synthetic comments and nested comment records.

Saved batch records are stored under `data/platform_batches/<batch_id>/` with metadata, full result JSON, posts/details/comments JSONL, errors JSONL, and events JSONL. Exports are written under `exports/platform_batches/<batch_id>/` as posts/details/comments/combined JSONL plus `export_summary.json`.

The batch layer is intentionally local and mock-first. It does not integrate Sentigraph yet and does not enable real platform APIs, login, cookies, credentials, captcha solving, proxy rotation, anti-bot evasion, or private-data scraping.

## Platform batch replay

Saved platform batches can be replayed for deterministic regression QA:

- `POST /api/v1/platforms/batches/<batch_id>/replay`
- `GET /api/v1/platforms/batches/<batch_id>/qa-report`
- `node src/cli/main.mjs platform-batch-replay --batch-id <batch_id> --snapshot <snapshot_name>`

Replay checks validate normalized metadata, posts, details, comments, expected
counts, mock safety metadata, disabled real mode, absence of credentials/cookies,
export compatibility, and dedupe consistency. Snapshots use compact expectations
and fingerprints instead of storing large raw text.

## Public and official API readiness fields

Platform adapters can expose capability metadata, but real mode availability is governed by readiness metadata. The readiness model adds `current_mode`, `risk_level`, `public_safe_candidate`, `official_api_candidate`, `blockers`, and `next_action`. Real-mode requests must pass the readiness guard before any platform task or batch execution.

Allowed mock mode remains safe and synthetic. Real mode is blocked unless readiness and adapter metadata both declare it available, enabled, selectable, and unblocked.

## Contract-only platform API design

A platform can expose an official API contract before implementation. Contract-only means task shapes, safety rules, blockers, and rollout gates are documented, but `real_mode_available`, `real_mode_enabled`, and `selectable_for_real` stay false. Bilibili is the first platform using this contract-only state.
