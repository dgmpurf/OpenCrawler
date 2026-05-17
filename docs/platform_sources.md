# Platform Sources

## Bilibili

Platform id: `bilibili`

Current state: mock-enabled, public-safe only.

- `platform=bilibili`
- `mode=mock`
- `mock_selectable=true`
- `real_mode_available=false`
- `selectable_for_real=false`
- `official_api_planned=true`
- `tasks=search,detail,comments,creator`
- `task_api=/api/v1/platforms/task`

All Bilibili task records are synthetic mock data. Real official API mode is
planned but not implemented or enabled.

## Generic web

Platform id: `generic-web`

Current state: public-safe generic HTML extraction.

- `mode=public`
- `tasks=generic_web,detail`
- `publicMode=true`

## Reddit

Platform id: `reddit`

Current state: mock task flow plus legacy safe public comment extraction.

- `mode=mock`
- `tasks=search,detail,comments,creator`
- `mock_selectable=true`
- `real_mode_available=false`
- `selectable_for_real=false`
- `official_api_planned=true`
- `publicMode=true`

## Weibo

Platform id: `weibo`

Current state: mock task flow plus legacy safe public comment extraction.

- `mode=mock`
- `tasks=search,detail,comments,creator`
- `mock_selectable=true`
- `real_mode_available=false`
- `selectable_for_real=false`
- `official_api_planned=true`
- `publicMode=true`

## Zhihu

Platform id: `zhihu`

Current state: synthetic mock task flow only.

- `mode=mock`
- `tasks=search,detail,comments,creator`
- `mock_selectable=true`
- `real_mode_available=false`
- `selectable_for_real=false`
- `official_api_planned=true`
- `publicMode=false`

## Tieba

Platform id: `tieba`

Current state: synthetic mock task flow only.

- `mode=mock`
- `tasks=search,detail,comments,creator`
- `mock_selectable=true`
- `real_mode_available=false`
- `selectable_for_real=false`
- `official_api_planned=true`
- `publicMode=false`

## The Paper / Thepaper

Platform id: `the-paper`

Current state: article content task only.

- `mode=public`
- `tasks=detail`
- `publicMode=true`

## Jiemian / Jiemian

Platform id: `jiemian`

Current state: article content task only.

- `mode=public`
- `tasks=detail`
- `publicMode=true`

## Shared safety rules

- No login, cookies, captcha bypass, proxy rotation, anti-bot evasion,
  or private-data scraping.
- Real modes are explicitly disabled where not yet approved.

## API discovery

- `GET /api/v1/adapters` now returns capability and safety metadata for all adapters.
- `GET /api/v1/adapters/{adapter_id}` returns one adapter metadata record.
- `POST /api/v1/platforms/task` runs mock-first platform tasks for
  `search`, `detail`, `comments`, and `creator` on Bilibili, Reddit, Weibo,
  Zhihu, and Tieba.
- `POST /api/v1/platforms/batch` runs mock `search -> detail -> comments`
  batches for those same platforms.
- Saved platform batches can be exported and replayed through
  `/api/v1/platforms/batches/<batch_id>/export` and
  `/api/v1/platforms/batches/<batch_id>/replay`.
- Frontend currently uses a curated platform selection path for the mock workflow;
  dynamic consumption of `/api/v1/adapters` is a backlog item.

## URL discovery entrypoint

`GET /api/v1/map` and `POST /api/v1/map` can be used to seed crawl URLs from a
single public webpage entrypoint.

- Supports sitemap.xml and robots.txt sitemap hints.
- Supports RSS/Atom links, anchor links, canonical link, and OpenGraph URL.
- Returns per-item `type` and `source` metadata for future crawl seed planning.

## Discovery bootstrap to crawl

`POST /api/v1/crawl/discover-and-start` links map discovery to crawl execution.

- `start_crawl=false` returns only:
  - `discovery` payload from map stage
  - normalized `seeds` list with priority and metadata
- `start_crawl=true` additionally runs crawl and returns:
  - `crawl.started`
  - `crawl.run_id`
  - `crawl.items`
- Request defaults remain safe:
  - `same_domain_only=true`
  - `include_external=false`
  - `max_discovered_urls` capped by server validation
  - `max_crawl_urls` capped by server validation
