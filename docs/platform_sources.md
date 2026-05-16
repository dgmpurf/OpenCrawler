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

## Generic web

Platform id: `generic-web`

Current state: public-safe generic HTML extraction.

- `mode=public`
- `tasks=generic_web,detail`
- `publicMode=true`

## Reddit

Platform id: `reddit`

Current state: comments-only public endpoint.

- `mode=public`
- `tasks=comments`
- `publicMode=true`

## Weibo

Platform id: `weibo`

Current state: comments-only public endpoint.

- `mode=public`
- `tasks=comments`
- `publicMode=true`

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
- Frontend currently uses a curated platform selection path for the mock workflow;
  dynamic consumption of `/api/v1/adapters` is a backlog item.
