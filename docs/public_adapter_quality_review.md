# Public adapter quality review

This review covers fixture-based quality checks for the public-safe crawling path. It does not enable new adapters, high-risk platform real modes, credentials, login, cookies, captcha bypass, proxy rotation, anti-bot behavior, private-data scraping, browser stealth, or Sentigraph integration.

## Scope

Reviewed surfaces:

- Adapter registry metadata.
- Platform readiness metadata.
- Site profiles.
- Synthetic public-mode fixtures.
- Adapter and API tests.
- Fixture benchmark expected outputs.
- Benchmark warning classification.

## Public-safe adapters reviewed

| Adapter | Mode | Detail | Comments | Public mode | Requires credentials | Selectable for real |
| --- | --- | --- | --- | --- | --- | --- |
| `generic_web` | `public_safe` | yes | no | yes | no | yes |
| `the_paper` | `public_safe` | yes | no | yes | no | yes |
| `jiemian` | `public_safe` | yes | no | yes | no | yes |
| `36kr` | `public_safe` | yes | no | yes | no | yes |
| `huxiu` | `public_safe` | yes | no | yes | no | yes |
| `caixin_public` | `public_safe` | yes | no | yes | no | yes |
| `sina_news` | `public_safe` | yes | no | yes | no | yes |

High-risk platform real modes remain blocked for `bilibili`, `weibo`, `zhihu`, and `tieba`.

## Adapter metadata consistency

The audit command checks that each public-safe adapter has:

- Registry coverage.
- `mode=public_safe`.
- `capabilities.detail=true`.
- `capabilities.publicMode=true`.
- `capabilities.comments=false`.
- `capabilities.mock=false`.
- `requiresCredentials=false`.
- `selectableForReal=true`.
- Safety flags for no login, no cookies, no captcha bypass, no proxy rotation, and no private network access.

Current audit summary:

```json
{
  "ok": true,
  "total_adapters": 12,
  "public_safe_adapters": 7,
  "issues": [],
  "warnings": []
}
```

## Readiness metadata consistency

Each reviewed public-safe adapter has a readiness entry. Public-safe adapters are selectable for safe real public article extraction. High-risk platforms remain unavailable for real mode.

## Fixture coverage

Each reviewed public-safe adapter has fixture coverage through either adapter-specific public-mode fixtures or generic public-mode fixtures:

- `generic_web`: generic public article fixtures.
- `the_paper`: The Paper public article fixtures.
- `jiemian`: Jiemian public article fixtures.
- `36kr`: 36Kr public article fixtures.
- `huxiu`: Huxiu public article fixtures.
- `caixin_public`: Caixin Public synthetic fixtures.
- `sina_news`: Sina News synthetic fixtures.

All fixture content is synthetic or minimal and does not include credentials, cookies, private data, or copyrighted full article text.

## Benchmark result summary

Latest fixture benchmark:

- Total: 24.
- Passed: 24.
- Failed: 0.
- Warnings: 11.

Warning summary:

```json
{
  "quality_borderline": 3,
  "accepted_fixture_limitation": 8
}
```

## Warning analysis

Actionable warnings:

- `generic_web/article_basic.html`: quality grade is weak.
- `generic_web/article_with_opengraph.html`: quality grade is weak.
- `generic_web/article_boilerplate_noise.html`: quality grade is weak.

These are fixture-level quality-borderline warnings. The fixtures still pass required extraction thresholds, but the generic benchmark quality score is lower than the site-specific adapter fixtures.

Accepted warnings:

- 36Kr, Huxiu, Caixin Public, and Sina News public news fixtures currently have missing compact benchmark snapshots.
- Snapshot warnings are retained instead of hidden. Add snapshots only after fixture outputs are accepted as stable.

## Known limitations

- Public news adapters are detail/article-only.
- Comments, search, and creator tasks are not implemented for public news adapters.
- Generic fixture quality is weaker than site-specific public news fixtures.
- Newer public news adapters do not yet have compact benchmark snapshots.
- Live smoke remains optional and disabled by default.
- Sentigraph integration remains paused.

## Recommended follow-up fixes

- Add compact snapshots for 36Kr, Huxiu, Caixin Public, and Sina News after output review.
- Review the generic benchmark quality scorer to determine whether `generic_web` weak grades are expected for minimal HTML fixtures.
- Keep public news adapter additions scaffold-first and fixture-first.
- Keep high-risk platform real modes blocked until a separate readiness review explicitly changes them.

## Maintenance workflow link

Phase 27 added a repeatable local maintenance workflow for public-safe adapters. Use `docs/public_adapter_maintenance_workflow.md` before adding, updating, deprecating, or tagging a public adapter.

The quality audit remains the gate for metadata consistency. The maintenance workflow adds the operator sequence around it: scaffold review, tests, benchmark, audit, docs, optional report generation, and optional single-tag publishing.

## Live smoke candidate follow-up

Phase 28 added a metadata-only live smoke candidate framework for public-safe adapters. The public adapter quality audit remains fixture-based; live smoke candidates are optional, disabled by default, and excluded from normal validation.

High-risk platform real modes are not candidates.
