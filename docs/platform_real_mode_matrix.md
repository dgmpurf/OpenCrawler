# Platform Real Mode Matrix

| Platform | Current mode | Mock available | Public-safe candidate | Official API candidate | Real mode available | Selectable for real | Requires credentials | Risk level | Blockers | Next action |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `generic_web` | `public_safe` | false | true | false | true | true | false | medium | JS-heavy pages may need optional renderer | Continue extraction and renderer QA |
| `the_paper` | `public_safe` | false | true | false | true | true | false | medium | Comments not supported | Maintain fixture benchmark coverage |
| `jiemian` | `public_safe` | false | true | false | true | true | false | medium | Comments not supported | Maintain fixture benchmark coverage |
| `reddit` | `mock` plus legacy public comments where preserved | true | true | true | false | false | false | medium | real-mode safety review required | Design official/public-safe contract separately |
| `weibo` | `mock` plus legacy public comments where preserved | true | limited | unclear | false | false | false | high | real-mode safety review required | Keep mock-only until safe path is reviewed |
| `bilibili` | `mock` | true | false unless reviewed | true | false | false | false | high | official API not implemented, credentials not configured, safety review required | Design official API contract |
| `zhihu` | `mock` | true | false unless reviewed | unclear | false | false | false | high | real-mode safety review required | Keep mock-only |
| `tieba` | `mock` | true | limited | unclear | false | false | false | medium/high | real-mode safety review required | Keep mock-only and evaluate public-safe constraints |

The machine-readable source of truth is `config/platform_readiness.json`. API metadata merges this readiness state into `/api/v1/adapters` and exposes it through `/api/v1/platforms/readiness`.

## Bilibili contract update

Bilibili now has `status=contract_only` in `config/bilibili_official_api_contract.json`. Planned tasks are `search`, `detail`, `comments`, and `creator`; all remain `implemented=false` and `enabled=false`.
