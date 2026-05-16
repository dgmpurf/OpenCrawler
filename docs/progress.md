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
