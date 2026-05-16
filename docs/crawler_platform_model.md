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

## Migration notes

- Existing adapters keep compatibility with legacy `extractContent`/`extractComments`.
- Main routing remains compatible with existing crawler flow while allowing task-based platform expansion.
- This model keeps Bilibili mock behavior explicit (`mock`, `real_mode_available=false`) and avoids implying real-mode availability.
