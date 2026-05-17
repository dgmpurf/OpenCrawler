# Platform Capability Matrix

This matrix tracks current and planned platform capability support in
OpenCrawler (safe public/mock-first scope).

| platform | search | detail | comments | nested_comments | creator | mock_available | public_mode_available | official_api_planned | real_mode_enabled | requires_credentials | discovery | safety_notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| generic_web | no | yes | no | no | no | no | yes | no | yes | no | yes | Public-safe generic web mode; supports public HTML detail extraction, feeds, sitemaps, and discovery. |
| bilibili | yes (mock) | yes (mock) | yes (mock) | yes (mock nested replies) | yes (mock) | yes | no | yes | no | no | yes (mock map not enabled) | Mock mode only; real official API remains disabled. |
| reddit | yes (mock) | yes (mock) | yes (mock/public) | yes (mock/public) | yes (mock) | yes | yes | yes | no | no | no | Mock task flow plus legacy safe public comment extraction. |
| weibo | yes (mock) | yes (mock) | yes (mock/public) | yes (mock/public) | yes (mock) | yes | yes | yes | no | no | no | Mock task flow plus legacy safe public comment extraction. |
| zhihu | yes (mock) | yes (mock) | yes (mock) | yes (mock) | yes (mock) | yes | no | yes | no | no | no | Synthetic mock task flow only; real API disabled. |
| tieba | yes (mock) | yes (mock) | yes (mock) | yes (mock) | yes (mock) | yes | no | yes | no | no | no | Synthetic mock task flow only; real API disabled. |
| the_paper | no | yes | no | no | no | no | yes | no | yes | no | no | Public-safe article detail adapter; comments unsupported. |
| jiemian | no | yes | no | no | no | no | yes | no | yes | no | no | Public-safe article detail adapter; comments unsupported. |
| 36kr | no | yes | no | no | no | no | yes | no | yes | no | no | Public-safe article detail adapter; comments unsupported. |
| huxiu | no | yes | no | no | no | no | yes | no | yes | no | no | Public-safe article detail adapter; comments unsupported. |
| future_xhs | planned | planned | planned | planned | planned | planned | no | no | no | planned | planned | Placeholder only; no credentialed or anti-bot modes. |
| future_douyin | planned | planned | planned | planned | planned | planned | no | no | no | planned | planned | Placeholder only; no credentialed or anti-bot modes. |
| future_kuaishou | planned | planned | planned | planned | planned | planned | no | no | no | planned | planned | Placeholder only; no credentialed or anti-bot modes. |

## Notes

- `real_mode_enabled` is currently `no` for all existing adapters.
- `public_mode_available` marks safe public extraction/comment modes currently available.
- `official_api_planned` is intentionally explicit and does not imply implementation.
- No adapter currently enables login, cookie, captcha, proxy, or private-data modes.
- Capability metadata is now exposed through `GET /api/v1/adapters` and
  `GET /api/v1/adapters/{adapter_id}` for programmatic discovery.

## Batch storage and export

Mock task batches can now be saved, exported, and replayed without enabling real platform crawling.

- Storage: `data/platform_batches/<batch_id>/`
- Export: `exports/platform_batches/<batch_id>/`
- Formats: `posts.jsonl`, `details.jsonl`, `comments.jsonl`, and `combined.jsonl`
- API: `POST /api/v1/platforms/batch`, `GET /api/v1/platforms/batches`, `GET /api/v1/platforms/batches/<batch_id>`, `DELETE /api/v1/platforms/batches/<batch_id>`, `POST /api/v1/platforms/batches/<batch_id>/export`, `POST /api/v1/platforms/batches/<batch_id>/replay`, and `GET /api/v1/platforms/batches/<batch_id>/qa-report`
- Supported mock batch platforms: Bilibili, Reddit, Weibo, Zhihu, and Tieba.
- Real platform modes remain unavailable and disabled unless separately documented.

### Crawl seed integration

- `generic_web` is the platform owner for map-to-crawl bootstrap in this phase:
  - discovery via `/api/v1/map` returns candidate URLs and metadata.
  - `/api/v1/crawl/discover-and-start` builds crawl seeds from discovery results.
- Other current adapters keep their existing safe platform behavior and are not
  auto-discovered through map seeds yet.

## Public mode readiness overlay

Capability metadata should be read together with `config/platform_readiness.json`. The readiness overlay records current mode, risk level, public-safe candidacy, official API candidacy, blockers, and next action. `/api/v1/adapters` includes this overlay under `readiness`, while `/api/v1/platforms/readiness` exposes the full matrix.

Bilibili, Weibo, Zhihu, Tieba, and the mock Reddit platform task flow remain non-real by default. `selectable_for_real=false` unless a reviewed public-safe or official API implementation is added in a later phase.

## Bilibili official API contract overlay

Bilibili capability metadata remains mock-only, but readiness now includes `official_api_contract`. The contract records planned tasks and blockers without enabling real mode. Frontend and tooling should treat this as design metadata, not runtime capability.

| caixin_public | no | yes | no | no | no | no | yes | false | true | false | Public-safe article extraction only; no comments/search/creator. |
| sina_news | no | yes | no | no | no | no | yes | false | true | false | Public-safe article extraction only; no comments/search/creator. |

## Quality review status

The public adapter quality audit passes all current public-safe adapters: `generic_web`, `the_paper`, `jiemian`, `36kr`, `huxiu`, `caixin_public`, and `sina_news`.

All reviewed adapters keep comments disabled, require no credentials, expose public mode, and remain selectable only for safe public article extraction.
