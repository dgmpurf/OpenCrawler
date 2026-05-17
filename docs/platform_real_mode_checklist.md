# Platform Real Mode Checklist

Use this checklist before enabling real mode for any platform adapter. Passing this checklist is required before setting `real_mode_available=true` or `selectable_for_real=true`.

- License and Terms of Service reviewed.
- Official API or public-safe access method identified.
- No login scraping.
- No cookie scraping.
- No QR login.
- No captcha bypass.
- No proxy rotation.
- No anti-bot evasion.
- No stealth browser plugins.
- No private-data scraping.
- Rate limits defined.
- Robots and public access expectations considered where applicable.
- Request volume caps defined.
- Error taxonomy integration complete.
- Observability integration complete.
- Cache and dedup integration complete.
- Live smoke remains optional and disabled by default.
- Credentials are stored only in env or secret storage, never committed.
- Tests use mocks by default.
- Real tests require an explicit env flag.
- Documentation updated.
- `real_mode_available` set true only after review.
- `real_mode_enabled` set true only after explicit opt-in behavior exists.
- `selectable_for_real` set true only after safe implementation and review.

## Bilibili-specific gate

Bilibili cannot advance beyond contract-only status until `docs/bilibili_official_api_contract.md` is reviewed, the credential contract is defined, the rate limit policy is defined, mock-first tests are expanded, and a separate implementation phase adds an approved official/public API path.

## Phase 30 review gate

Before any real API prototype is implemented, consult `docs/real_api_readiness_review.md` and `config/real_api_readiness_review.json`. The current recommendation is Reddit official/public API contract design only. Real mode must remain blocked until a later phase completes contract docs, rate-limit policy, credentials policy, mock-first tests, optional disabled live smoke, and safety review.

Bilibili, Weibo, Zhihu, and Tieba real modes remain blocked.
