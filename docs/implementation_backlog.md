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

## Backlog

- Add task-aware API surface for `routePlatformTask`.
- Add frontend dynamic platform source discovery from `/api/v1/adapters`.
- Add strict capability checks for unsupported task routing.
- Add more fixture-based platform task test coverage.
- Add safe public examples for `search` and `creator` tasks before any implementation.

## Not planned for this milestone

- Real Bilibili API integration.
- Real platform credentials.
- Login or cookie-based scraping.
- Captcha solving.
- Proxy rotation or anti-bot evasion.
- Private-data scraping.
