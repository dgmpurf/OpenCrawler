# Development Plan

## Current milestone

Platform Adapter Capability v2 is implemented and wired in the crawler core.

Completed in this milestone:

- Added platform task types: `search`, `detail`, `comments`, `creator`, `feed`,
  `sitemap`, `generic_web`.
- Added platform adapter contract and capability metadata.
- Added task-based registry methods and task router.
- Added normalized platform records for posts and comments.
- Added mock-first Bilibili task methods without enabling real platform mode.
- Added capability matrix and reference documents for Phase 3 planning.
- Exposed capability metadata through `/api/v1/adapters` and `/api/v1/adapters/{adapter_id}`.

## Next recommended work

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
