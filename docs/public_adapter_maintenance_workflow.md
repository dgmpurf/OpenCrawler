# Public adapter maintenance workflow

Use this workflow to add, update, validate, document, and optionally tag public-safe news/article adapters. It is local-only and does not rely on GitHub Actions.

This workflow does not enable high-risk platform real modes. Bilibili remains mock-only for real platform behavior, with official API mode contract-only and disabled.

## Add a new public adapter

1. Run a scaffold dry run.

```bash
npm run scaffold:news-adapter -- --id <adapter_id> --display-name "<Display name>" --domains "<domain.example,www.domain.example>" --url-patterns "/article/,/.html" --public-safe --dry-run
```

2. Review the planned files before writing.

Confirm the id, domains, URL patterns, generated site profile, generated fixtures, generated adapter skeleton, and generated test path are all public-safe.

3. Write the scaffold.

```bash
npm run scaffold:news-adapter -- --id <adapter_id> --display-name "<Display name>" --domains "<domain.example,www.domain.example>" --url-patterns "/article/,/.html" --public-safe
```

4. Inspect generated files.

Check that generated fixtures are synthetic, comments/search/creator are disabled, `requiresCredentials=false`, `mode=public_safe`, and no login, cookies, captcha bypass, proxy rotation, anti-bot evasion, stealth, or private-data behavior appears.

5. Register the adapter manually.

Add the adapter to `src/adapters/registry.mjs` before `generic_web` so site-specific profiles run before the generic fallback.

6. Add readiness metadata manually.

Add a `public_safe` entry in `config/platform_readiness.json` with `real_mode_available=true`, `real_mode_enabled=true`, `selectable_for_real=true`, `requires_credentials=false`, and no blockers.

7. Update benchmark expected outputs.

Add or update fixture benchmark expectations only after confirming fixture output is stable. Do not lower thresholds only to remove warnings.

8. Run focused adapter tests.

```bash
npm test -- test/<adapter_id>.adapter.test.mjs
```

9. Run public adapter validation.

```bash
npm run audit:public-adapters
npm run benchmark:fixtures
npm run validate:public-adapters
python -m pytest
```

10. Update documentation.

Update public-mode docs, capability matrices, scaffold docs, demo checklist, and progress notes.

11. Commit and push when ready.

Commit only the intended adapter, fixture, test, config, and docs changes.

12. Optionally create a tag.

Tag only after local validation passes. Push a single tag rather than all local tags.

## Update an existing public adapter

1. Update the fixture first to describe the new expected public page layout.
2. Update the selector profile or adapter extraction path.
3. Update expected benchmark output only when the fixture output is stable.
4. Run the adapter-specific tests.
5. Run `npm run benchmark:fixtures`.
6. Run `npm run audit:public-adapters`.
7. Update docs and progress notes with the reason for the change.

Keep changes fixture-first so selector changes are explainable and reproducible without live network calls.

## Remove or deprecate an adapter

1. Mark readiness as `deprecated` before removing behavior.
2. Update the capability matrix and public mode readiness docs.
3. Remove the registry entry only after documentation and tests describe the deprecation.
4. Keep fixtures when they remain useful regression history.
5. Run benchmark and audit after the registry/readiness change.

## Local validation

Recommended full local path:

```bash
npm run validate:public-adapters
python -m pytest
```

`validate:public-adapters` runs:

```bash
npm run check && npm test && npm run benchmark:fixtures && npm run audit:public-adapters
```

Python tests remain separate because they cover backend/live-smoke configuration and should stay explicit.

## Maintenance reports

Generate a local markdown report after validation:

```bash
node scripts/generate-maintenance-report.mjs
```

The report is written to `reports/maintenance/latest_public_adapter_report.md`, which is ignored by git.

## Safety rules

- Public pages only.
- No login.
- No cookies.
- No credentials.
- No QR login.
- No captcha bypass.
- No proxy rotation.
- No anti-bot evasion.
- No stealth browser plugins.
- No private-data scraping.
- No Bilibili real API enablement.
- No Sentigraph integration.
- GitHub Actions must not be restored or added for this workflow.

## Live smoke candidates

Optional live smoke candidates are documented in `docs/public_adapter_live_smoke_candidates.md`. The candidate framework is disabled by default and planning-only unless `OPENCRAWLER_LIVE_TEST=1` is set manually.

Do not add live smoke to `validate:public-adapters`, `npm test`, `python -m pytest`, or GitHub Actions.

## Manual live smoke runner

Use the Phase 29 runner only after local fixture validation, benchmark, and audit are green.

Dry-run first:

```bash
npm run smoke:live -- --dry-run
```

Actual live smoke is manual and adapter-scoped:

```bash
OPENCRAWLER_LIVE_TEST=1 npm run smoke:live -- --adapter generic_web
```

Windows CMD:

```cmd
set OPENCRAWLER_LIVE_TEST=1
npm run smoke:live -- --dry-run
set OPENCRAWLER_LIVE_TEST=1
npm run smoke:live -- --adapter generic_web
```

PowerShell:

```powershell
$env:OPENCRAWLER_LIVE_TEST="1"
npm run smoke:live -- --dry-run
$env:OPENCRAWLER_LIVE_TEST="1"
npm run smoke:live -- --adapter generic_web
```

`npm run smoke:live` is not part of normal validation. It remains local-only, requires `OPENCRAWLER_LIVE_TEST=1` for actual network requests, and keeps high-risk platform real modes excluded.
