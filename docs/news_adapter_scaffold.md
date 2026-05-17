# Public news adapter scaffold

Use `scripts/scaffold-news-adapter.mjs` to create the first draft of a public-safe article adapter. The scaffold is for public news pages only. It does not enable platform real modes, credentials, private data access, login flows, cookies, captcha bypass, proxy rotation, or anti-bot behavior.

## Quickstart

Run a dry run first:

```bash
npm run scaffold:news-adapter -- --id caixin --display-name "Caixin public pages" --domains "caixin.com,www.caixin.com" --url-patterns "/article/,/.html" --public-safe --dry-run
```

Write the scaffold after reviewing the planned files:

```bash
npm run scaffold:news-adapter -- --id caixin --display-name "Caixin public pages" --domains "caixin.com,www.caixin.com" --url-patterns "/article/,/.html" --public-safe
```

## Required inputs

- `--id`: Lowercase adapter id using letters, numbers, and underscores only.
- `--display-name`: Human-readable name shown in docs and generated adapter metadata.
- `--domains`: Comma-separated public hostnames the adapter can match.
- `--url-patterns`: Comma-separated article URL hints for fixture and test generation.
- `--public-safe`: Required guard that confirms the scaffold is for public article pages only.

Optional flags:

- `--dry-run`: Print the planned files and readiness draft without writing.
- `--force`: Allow overwriting existing generated files.
- `--output`: Write into a different project root, mainly for tests or review.

## Generated files

The scaffold writes:

- `site_profiles/<id>.json`
- `src/adapters/<id>.mjs`
- `tests/fixtures/public_mode/<id>_article_basic.html`
- `tests/fixtures/public_mode/<id>_article_jsonld.html`
- `tests/fixtures/public_mode/<id>_article_noise.html`
- `test/<id>.adapter.test.mjs`

The generated adapter uses the shared public news extraction helper, Content Extraction v2, selector profiles, JSON-LD/OpenGraph/canonical metadata, and readability fallback.

## Manual follow-up

- Register the generated adapter in `src/adapters/registry.mjs` before `generic_web`.
- Add the generated test file to the `npm test` script if it should run in the default suite.
- Add a readiness entry to `config/platform_readiness.json` using the printed draft.
- Add benchmark fixtures and expected JSON when the adapter fixture output is stable.
- Update public-mode docs and demo checklist for the new adapter.

## Safety rules

- Public pages only.
- No login.
- No cookies.
- No credentials.
- No captcha bypass.
- No proxy rotation.
- No anti-bot evasion.
- No private-data scraping.
- No Bilibili real API changes.
- No Sentigraph integration.

## Validation

Run local validation after completing the manual registration steps:

```bash
npm test
npm run check
python -m pytest
```

Live smoke tests remain optional and disabled by default.

## Scaffolded public news adapters

Phase 25 used this scaffold workflow to add:

- `caixin_public`: Caixin Public / 财新公开页, public article pages only.
- `sina_news`: Sina News / 新浪新闻公开页, public article pages only.

Both adapters are registered manually after scaffold generation, use synthetic fixtures, expose `public_safe` metadata, and keep comments/search/creator disabled.

Windows npm note: some npm/PowerShell combinations normalize or withhold argv flags from `npm run`. The scaffold also reads `npm_config_*` values so inline flag form works:

```bash
npm run scaffold:news-adapter -- --id=caixin_public --display-name="Caixin Public / 财新公开页" --domains=caixin.com,www.caixin.com --url-patterns=/article/,/.html --public-safe --dry-run
```

If non-ASCII display names are mangled by shell argv encoding, run `node scripts/scaffold-news-adapter.mjs` directly from a UTF-8 capable shell or use the exported scaffold helpers from a small Node script.

## Quality review follow-up

After using the scaffold, run:

```bash
npm run audit:public-adapters
npm run benchmark:fixtures
```

The audit verifies that generated adapters were manually registered, received readiness metadata, kept comments disabled, and preserved public-safe safety flags.

## Maintenance workflow

After a scaffolded adapter is registered, use the public adapter maintenance workflow in `docs/public_adapter_maintenance_workflow.md`.

Recommended local validation:

```bash
npm run validate:public-adapters
python -m pytest
```

The workflow requires scaffold review, focused tests, fixture benchmark, public adapter audit, documentation updates, and an explicit check that GitHub Actions workflow files were not restored.
