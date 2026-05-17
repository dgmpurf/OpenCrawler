# Platform Real Mode Matrix

| Platform | Current mode | Mock available | Public-safe candidate | Official API candidate | Real mode available | Selectable for real | Requires credentials | Risk level | Blockers | Next action |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `generic_web` | `public_safe` | false | true | false | true | true | false | medium | none | Continue extraction and renderer QA |
| `the_paper` | `public_safe` | false | true | false | true | true | false | medium | none | Maintain fixture benchmark coverage |
| `jiemian` | `public_safe` | false | true | false | true | true | false | medium | none | Maintain fixture benchmark coverage |
| `36kr` | `public_safe` | false | true | false | true | true | false | medium | none | Maintain public article fixture tests |
| `huxiu` | `public_safe` | false | true | false | true | true | false | medium | none | Maintain public article fixture tests |
| `reddit` | `mock` plus legacy public comments where preserved | true | true | true | false | false | false | medium | real-mode safety review required | Design official/public-safe contract separately |
| `weibo` | `mock` plus legacy public comments where preserved | true | limited | unclear | false | false | false | high | real-mode safety review required | Keep mock-only until safe path is reviewed |
| `bilibili` | `mock` | true | false unless reviewed | true | false | false | false | high | official API not implemented, credentials not configured, safety review required | Design official API contract |
| `zhihu` | `mock` | true | false unless reviewed | unclear | false | false | false | high | real-mode safety review required | Keep mock-only |
| `tieba` | `mock` | true | limited | unclear | false | false | false | medium/high | real-mode safety review required | Keep mock-only and evaluate public-safe constraints |

The machine-readable source of truth is `config/platform_readiness.json`. API metadata merges this readiness state into `/api/v1/adapters` and exposes it through `/api/v1/platforms/readiness`.

## Bilibili contract update

Bilibili now has `status=contract_only` in `config/bilibili_official_api_contract.json`. Planned tasks are `search`, `detail`, `comments`, and `creator`; all remain `implemented=false` and `enabled=false`.

## Phase 22 public-mode hardening note

Generic public web, The Paper, and Jiemian are the allowed public-safe path. Bilibili, Weibo, Zhihu, Tieba, and other high-risk social platform real modes remain blocked unless a separate public/official API implementation passes the readiness checklist.

| caixin_public | public_safe | false | true | false | true | true | false | medium | Maintain public article fixture tests | Maintain fixture benchmark coverage |
| sina_news | public_safe | false | true | false | true | true | false | medium | Maintain public article fixture tests | Maintain fixture benchmark coverage |

## Public adapter quality review

Phase 26 confirms public-safe real-mode readiness for article adapters while keeping high-risk platform real modes blocked. `bilibili`, `weibo`, `zhihu`, and `tieba` remain unavailable for real mode.

## Phase 30 real API readiness review

The platform real-mode matrix is supplemented by `docs/real_api_readiness_review.md` and `config/real_api_readiness_review.json`.

Current conclusion:

- Reddit is the recommended next contract-design candidate.
- Generic public web and RSS/sitemap remain safe public-mode infrastructure, not platform official API prototypes.
- Bilibili is not recommended as the first real API prototype and remains contract-only.
- Weibo, Zhihu, and Tieba remain blocked.
