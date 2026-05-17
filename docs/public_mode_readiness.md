# Public Mode Readiness

OpenCrawler uses explicit platform mode levels so future public or official API work can be reviewed before any real platform crawling is enabled. This document is design guidance only. It does not enable real Bilibili, Reddit, Weibo, Zhihu, Tieba, or other platform modes.

## Mode levels

| Mode | Meaning |
| --- | --- |
| `mock` | Synthetic data only. No network is required. Safe for local tests, demos, frontend previews, and regression QA. |
| `public_safe` | Public endpoint or public page access only. No login, cookies, private data, captcha bypass, proxy rotation, or anti-bot evasion. Must be rate limited, observable, cache/dedup aware, and live-smoke optional only. |
| `official_api_planned` | An official API path is identified, but implementation is not present. Credentials are not required yet and real mode remains unavailable. |
| `official_api_ready` | Official API integration is implemented, credentials are explicitly configured, safe tests exist, rate limits are documented, and users must opt in. |
| `real_disabled` | Real mode is intentionally disabled even if mock mode exists. |
| `real_blocked_config_error` | Real mode was requested but blocked because required config, safety review, or approval is missing. |
| `deprecated` | Platform mode is retained for compatibility but should not be used for new work. |

## Public safe requirements

A `public_safe` platform may only access public pages or public endpoints. It must not use login, cookies, QR login, saved browser profiles, captcha solving, proxy rotation, stealth plugins, anti-bot evasion, or private-data scraping. It must respect request volume caps, rate limits, retry policy, cache/dedup behavior, error taxonomy, observability, and optional live smoke tests that are disabled by default.

## Official API readiness

`official_api_ready` is reserved for a separate explicit implementation phase. Before setting `real_mode_available=true`, the platform must pass the real-mode checklist, document credentials and rate limits, keep tests mock-first by default, and require an explicit environment flag for any live API smoke.

## Current policy

High-risk social platforms remain `mock` or `official_api_planned` until a safe official API contract is designed and reviewed. Bilibili remains mock-only. Real Bilibili API mode is not implemented or enabled.

## Bilibili contract-only status

Bilibili now has a dedicated official API contract document and machine-readable contract config. This does not change runtime capability: Bilibili remains `mock`, `real_mode_available=false`, `real_mode_enabled=false`, and `selectable_for_real=false`.

If a user requests Bilibili real mode, the API returns `REAL_MODE_CONTRACT_ONLY` because the official API path is documented but not implemented.

## Generic public mode is the allowed real path

`generic_web`, The Paper, Jiemian, RSS/Atom, sitemap, and public HTML article extraction are the current safe real-mode surfaces. They are marked `public_safe`, require no credentials, and keep login, cookies, captcha bypass, proxy rotation, anti-bot evasion, and private-data scraping out of scope.

High-risk social platform modes do not inherit generic public mode. Bilibili remains `mock` with official API status `contract_only` until a separate reviewed implementation is added.

## Public news adapters

36Kr and Huxiu join The Paper and Jiemian as public-safe article detail adapters. They are fixture-first, credential-free, comment-free, and use the public extraction pipeline. Their real-mode availability means only public article page extraction is selectable; it does not imply social-platform crawling, login, cookies, or private-data access.

## Scaffold-generated public news adapters

`caixin_public` and `sina_news` are public-safe article adapters generated from the news adapter scaffold. They are allowed public real-mode adapters because they target public HTML article pages, require no credentials, and keep comments/search/creator disabled.

High-risk platform modes, including Bilibili official API mode, remain blocked unless a separate readiness review and implementation explicitly changes that state.

## Quality audit command

Use `npm run audit:public-adapters` to verify public-safe adapter readiness before adding another public news adapter. The command checks registry entries, readiness metadata, profiles, fixtures, tests, benchmark expected outputs, and safety flags.

## Phase 30 update: Real API Readiness Review

The readiness model now includes a formal review for possible future real/public API prototypes. The review recommends Reddit official/public API contract design as the next contract-only step and explicitly does not approve implementation. Bilibili remains contract-only and disabled. Weibo, Zhihu, and Tieba remain blocked.

No real APIs, credentials, login, cookies, captcha bypass, proxy rotation, anti-bot evasion, private-data scraping, Sentigraph integration, or GitHub Actions workflow were added.
