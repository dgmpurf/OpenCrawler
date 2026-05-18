# Official Platform Access Inventory

This inventory records verified platform access and official API capability status. It is a planning and safety document only. It does not implement real platform APIs, add credentials, or enable real modes.

## Safety rules

- No real API calls are added by this inventory.
- No credentials are committed or configured.
- No login, cookies, QR login, captcha solving, proxy rotation, anti-bot evasion, stealth browser plugins, or private-data scraping is allowed.
- High-risk platform real modes remain disabled.
- GitHub Actions CI remains deleted.

## Status fields

| Field | Meaning |
| --- | --- |
| `developer_access_status` | Current access state: approved, pending, blocked, not_applied, or unknown. |
| `credential_status` | Whether credentials exist in the local project. Current inventory keeps credentials not added. |
| `search_api_status` | Whether official search API capability is documented, unknown, blocked, pending, or not confirmed. |
| `detail_api_status` | Whether detail/content API capability is documented. |
| `comment_api_status` | Whether comment-list API capability is documented. |
| `creator_api_status` | Whether creator/profile API capability is documented. |
| `real_mode_available` | Whether real mode is available now. This remains false for high-risk platforms. |
| `real_mode_enabled` | Whether real mode is enabled now. This remains false. |

## Current inventory summary

| Platform | Developer access | Search | Comments | Real mode | Notes |
| --- | --- | --- | --- | --- | --- |
| Xiaohongshu | approved | unknown | not_confirmed | disabled | Access approved, but comment API is not confirmed. |
| Douyin | approved | documented | not_confirmed | disabled | Video search documented; fan hot comment data is not confirmed as per-video comments. |
| Weibo | blocked | blocked | blocked | disabled | Company one-year requirement is not met. |
| Bilibili | pending | unknown | unknown | disabled | Developer access pending; official API remains contract-only. |
| Reddit | pending | unknown | unknown | disabled | Student application pending. |
| YouTube | not_applied | documented | documented | disabled | `commentThreads.list` is documented for video comments, but access is not applied/configured. |
| TikTok | not_applied | unknown | unknown | disabled | No implementation work until access and scopes are documented. |
| Kuaishou | not_applied | unknown | unknown | disabled | No implementation work until access and scopes are documented. |
| Zhihu | not_applied | unknown | unknown | disabled | Mock-only; real mode blocked. |
| Tieba | not_applied | unknown | unknown | disabled | Mock-only; real mode blocked. |

## API endpoints

List inventory:

```bash
curl http://127.0.0.1:8787/api/v1/platforms/access-inventory
```

Inspect one platform:

```bash
curl http://127.0.0.1:8787/api/v1/platforms/access-inventory/douyin
```

Unknown platforms return `PLATFORM_NOT_FOUND`.

## Real-mode guard behavior

The real-mode guard can receive access inventory context. When a future caller requests real-mode comments and `comment_api_status` is not `documented`, the guard blocks the request with `REAL_MODE_COMMENT_API_NOT_DOCUMENTED`.

This currently blocks Douyin and Xiaohongshu comments because their comment API status is not confirmed from current access.

## Next actions

- For Douyin, design only the official video search contract first; separately verify per-video comment support.
- For Xiaohongshu, verify approved OpenAPI scopes and whether comments are available.
- For YouTube, apply for API access and design a contract around documented `commentThreads.list` before implementation.
- Keep Weibo, Bilibili, Reddit, TikTok, Kuaishou, Zhihu, and Tieba real modes blocked until access and scopes are verified.
