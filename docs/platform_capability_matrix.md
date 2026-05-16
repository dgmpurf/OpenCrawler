# Platform Capability Matrix

This matrix tracks current and planned platform capability support in
OpenCrawler (safe public/mock-first scope).

| platform | search | detail | comments | nested_comments | creator | mock_available | public_mode_available | official_api_planned | real_mode_enabled | requires_credentials | safety_notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| generic_web | no | yes | no | no | no | no | yes | no | no | no | Public HTTP/HTML extraction only. |
| bilibili | no | yes | yes | yes (mock nested replies) | no | yes | no | yes | no | Mock comments/posts are deterministic. Real official API remains planned and disabled. |
| reddit | no | no | yes | yes | no | no | yes | no | no | Public comment endpoint only; limited depth. |
| weibo | no | no | yes | yes | no | no | yes | no | no | Public comment endpoint only; unstable public endpoints are possible. |
| the_paper | no | yes | no | no | no | no | no | no | no | Public article extraction only. |
| jiemian | no | yes | no | no | no | no | no | no | no | Public article extraction only. |
| future_xhs | planned | planned | planned | planned | planned | planned | no | no | no | planned | Placeholder only; no credentialed or anti-bot modes. |
| future_douyin | planned | planned | planned | planned | planned | planned | no | no | no | planned | Placeholder only; no credentialed or anti-bot modes. |
| future_kuaishou | planned | planned | planned | planned | planned | planned | no | no | no | planned | Placeholder only; no credentialed or anti-bot modes. |
| future_tieba | planned | planned | planned | planned | planned | planned | no | no | no | planned | Placeholder only; no credentialed or anti-bot modes. |
| future_zhihu | planned | planned | planned | planned | planned | planned | no | no | no | planned | Placeholder only; no credentialed or anti-bot modes. |

## Notes

- `real_mode_enabled` is currently `no` for all existing adapters.
- `public_mode_available` marks safe public extraction/comment modes currently available.
- `official_api_planned` is intentionally explicit and does not imply implementation.
- No adapter currently enables login, cookie, captcha, proxy, or private-data modes.
- Capability metadata is now exposed through `GET /api/v1/adapters` and
  `GET /api/v1/adapters/{adapter_id}` for programmatic discovery.
