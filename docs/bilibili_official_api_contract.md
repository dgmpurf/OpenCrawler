# Bilibili Official API Contract

This document defines the future Bilibili official/public API integration contract for OpenCrawler. It is a design artifact only. Bilibili remains mock-only, real mode remains disabled, and no real Bilibili API calls are implemented in this phase.

## Purpose

The contract gives frontend, API, tool, and future agent surfaces a stable target shape for Bilibili search, detail, comments, and creator tasks before any real integration work begins. It also records the safety gates required before `real_mode_available`, `real_mode_enabled`, or `selectable_for_real` can become true.

## Scope

The future integration may support public or official Bilibili API access only after a separate safety review and implementation phase. The contract covers task inputs, normalized outputs, configuration expectations, error states, tests, and rollout gates.

## Explicit non-goals

- No login scraping.
- No cookie scraping.
- No QR login.
- No captcha solving.
- No proxy rotation.
- No anti-bot evasion.
- No stealth browser plugins.
- No private-data scraping.
- No bypassing platform restrictions.
- No real Bilibili API calls in this phase.
- No Bilibili credentials in this phase.

## Supported future tasks

### Search

Input:

```json
{
  "keyword": "AI",
  "limit": 10,
  "cursor": null,
  "sort": "relevance"
}
```

Output:

```json
{
  "records": [
    {
      "id": "...",
      "platform": "bilibili",
      "url": "...",
      "title": "...",
      "text": "...",
      "author": "...",
      "author_id": "...",
      "published_at": "...",
      "engagement": {},
      "metadata": {}
    }
  ],
  "cursor": null,
  "metadata": {}
}
```

### Detail

Input:

```json
{
  "url": "...",
  "id": "BV..."
}
```

Output uses the normalized platform detail record shape with `id`, `platform`, `url`, `title`, `text`, `author`, `author_id`, `published_at`, `engagement`, and `metadata`.

### Comments

Input:

```json
{
  "url": "...",
  "id": "BV...",
  "pages": 3,
  "comments_per_page": 20,
  "sort": "hot",
  "include_nested": true
}
```

Output uses normalized platform comment records with `id`, `platform`, `post_id`, `parent_id`, `url`, `user`, `user_id`, `text`, `likes`, `replies_count`, `created_at`, `level`, and `metadata`.

### Creator

Input:

```json
{
  "url": "...",
  "id": "...",
  "limit": 10
}
```

Output uses the normalized creator profile shape with `id`, `platform`, `url`, `name`, `description`, `followers`, `following`, `posts_count`, and `metadata`.

## Required configuration

No configuration is required while the integration is `contract_only`. A future official API implementation must define credential names, storage location, request signing if needed, rate limit policy, retry policy, observability metadata, and live-smoke gating before real mode can be enabled.

## Safety constraints

A future implementation must remain public/official API only. It must not use login, cookies, QR login, captcha bypass, proxy rotation, stealth, anti-bot evasion, or private-data scraping. It must integrate with URL safety checks, politeness policy, retry policy, error taxonomy, observability, cache, dedup, and optional live smoke tests that are disabled by default.

## Error states

| Code | Meaning |
| --- | --- |
| `REAL_MODE_CONTRACT_ONLY` | Bilibili official API mode is documented but not implemented. |
| `REAL_MODE_NOT_AVAILABLE` | Real mode is unavailable for the requested platform or mode. |
| `REAL_MODE_DISABLED` | Real mode exists conceptually but is disabled. |
| `REAL_MODE_CONFIG_ERROR` | Required safe configuration is missing or invalid. |
| `REAL_MODE_REVIEW_REQUIRED` | A safety or product review is required before enabling real mode. |

## Readiness checklist

Before any Bilibili real mode is enabled:

- License and Terms of Service are reviewed.
- Official API or public-safe method is identified.
- Credential contract is documented.
- Rate limit policy is documented.
- Tests remain mock-first by default.
- Live tests require an explicit environment flag.
- Error taxonomy and observability are integrated.
- Cache and dedup behavior are integrated.
- Documentation is updated.
- `real_mode_available=true` only after review.
- `real_mode_enabled=true` only after explicit opt-in behavior exists.
- `selectable_for_real=true` only after safe implementation and review.

## Testing strategy

Default tests must use mock fixtures only and must not call real Bilibili APIs. Contract tests validate `config/bilibili_official_api_contract.json`, readiness merge behavior, API response shape, and `REAL_MODE_CONTRACT_ONLY` blocking. Optional future live tests must remain disabled unless explicitly enabled by environment variable.

## Rollout plan

1. Keep Bilibili mock mode as the default and only enabled behavior.
2. Use this contract to review task shapes, safety constraints, and configuration needs.
3. Design the official API implementation in a separate phase.
4. Add mock-first tests and optional live smoke gates before any real calls.
5. Enable `real_mode_available`, `real_mode_enabled`, and `selectable_for_real` only after review and explicit opt-in support.

## Phase 30 note

The real API readiness review explicitly does not recommend Bilibili as the first real API prototype. Bilibili official API mode remains contract-only, not implemented, not enabled, and not selectable for real mode.
