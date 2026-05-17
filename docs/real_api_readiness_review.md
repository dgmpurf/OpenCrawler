# Real API Readiness Review

## Purpose

This review decides which platform, if any, is safe enough to become the first real/public API prototype in a later phase. It is a design and readiness artifact only. It does not implement or enable real platform APIs.

## Scope

Reviewed paths:

- `generic_web`
- RSS/sitemap
- Reddit
- Bilibili
- Weibo
- Zhihu
- Tieba

Out of scope:

- Real platform API implementation.
- Bilibili real API enablement.
- Weibo, Zhihu, or Tieba real mode enablement.
- Credentials, login, cookies, QR login, captcha solving, proxy rotation, anti-bot evasion, stealth browser plugins, private-data scraping, Sentigraph integration, or GitHub Actions CI.

## Scoring criteria

Scores use this scale:

- `0`: blocked
- `1`: high risk
- `2`: medium risk
- `3`: low risk / ready

Categories:

| Category | Meaning |
| --- | --- |
| official API availability | Whether a documented official/public API path exists. |
| public-safe access path | Whether safe public access exists without account state. |
| requires credentials | Whether credentials are required and whether policy exists. |
| login/cookie requirement | Whether implementation would need login or cookies. |
| captcha risk | Likelihood of captcha or access-control friction. |
| rate-limit clarity | Whether rate limits and request caps are clear. |
| ToS/API policy clarity | Whether acceptable use can be documented. |
| data sensitivity | Sensitivity of reachable data. |
| implementation complexity | Effort and operational risk. |
| testability with mocks | Ability to test with deterministic fixtures. |
| live smoke safety | Whether tiny manual live smoke can be safe. |
| business value | Product value of a future prototype. |

## Candidate ranking

| Candidate | Current mode | Score | Risk | First prototype? | Recommendation |
| --- | --- | ---: | --- | --- | --- |
| RSS/sitemap | public_safe | 34 | low | no | Continue hardening as public infrastructure. |
| generic_web | public_safe | 33 | medium | no | Continue safe public-mode hardening. |
| Reddit | mock + legacy public | 26 | medium | yes | Design Reddit official/public API contract next. |
| Tieba | mock | 17 | medium/high | no | Keep real mode blocked. |
| Bilibili | contract_only | 17 | high | no | Keep contract-only and disabled. |
| Weibo | mock + legacy public | 15 | high | no | Keep real mode blocked. |
| Zhihu | mock | 14 | high | no | Keep real mode blocked. |

## Safety requirements

Any future real platform prototype must satisfy:

- No login scraping.
- No cookie scraping.
- No QR login.
- No captcha bypass.
- No proxy rotation.
- No anti-bot evasion.
- No stealth browser plugins.
- No private-data scraping.
- Credentials only through env/secrets when explicitly scoped in a later phase.
- Mocks remain the default test path.
- Real tests remain optional and disabled by default.
- Rate limits, retry, cache, dedupe, and observability are documented before enablement.

## Blockers

Reddit blockers before any real prototype:

- Official/public API contract not defined.
- Credentials policy not defined.
- Rate-limit policy not finalized.
- Real-mode safety review not completed.
- Tests must remain mock-first.

Bilibili blockers:

- Official API is contract-only and not implemented.
- Credentials contract is not defined.
- Rate-limit policy is not defined.
- Safety review is required.
- Platform risk is high.

Weibo/Zhihu/Tieba blockers:

- Official/public API path is unclear or not identified.
- Public-safe scope is unclear.
- Platform risk remains medium/high or high.
- Real-mode safety review is required.

## Recommendation

The recommended next real API readiness phase is **Reddit official/public API contract design**. This is a contract-design recommendation only, not an implementation approval.

Alternative if real API work should stay paused: continue public news adapter expansion and public-mode fixture quality improvements.

Bilibili is explicitly not recommended as the first real API prototype. It remains contract-only and disabled.

## Next phase proposal

A future phase may create `docs/reddit_official_api_contract.md` and a machine-readable Reddit contract config. That phase should still avoid real network calls, credentials, login, cookies, captcha bypass, proxy rotation, anti-bot evasion, private-data scraping, and CI workflows unless explicitly approved later.
