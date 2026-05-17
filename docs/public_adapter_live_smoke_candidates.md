# Public adapter live smoke candidates

OpenCrawler can keep a small, local-only list of optional live smoke candidates for public-safe adapters. The candidate framework is metadata and planning only by default. It does not run live network requests unless a separate manual live smoke command is explicitly enabled.

## Purpose

Use live smoke candidates to decide which public-safe adapters are eligible for a tiny manual live check. The candidate list helps maintainers inspect readiness without adding live tests to normal validation, `npm test`, `python -m pytest`, `validate:public-adapters`, or GitHub Actions.

## Candidate criteria

A candidate must meet all of these requirements:

- Adapter is `public_safe`.
- `requires_credentials=false`.
- No login, cookies, captcha bypass, proxy rotation, anti-bot evasion, stealth browser plugin, or private-data behavior.
- Fixture tests exist.
- Fixture benchmark coverage exists.
- Readiness metadata exists.
- Public adapter audit passes.
- Target URL is a public article page or stable public example.
- Request volume is minimal.
- Candidate can be skipped safely.

## Excluded platforms

These are not live smoke candidates:

- Bilibili real mode.
- Weibo real mode.
- Zhihu real mode.
- Tieba real mode.
- Any login-required page.
- Any captcha page.
- Any private, local, or internal URL.

## Safety rules

- Do not use credentials.
- Do not use login flows.
- Do not use cookies.
- Do not use QR login.
- Do not bypass captcha.
- Do not rotate proxies.
- Do not add anti-bot evasion.
- Do not use stealth browser plugins.
- Do not scrape private data.
- Keep request volume tiny.
- Keep live smoke manual and disabled by default.

## Environment flags

Live smoke is disabled unless this environment variable is set:

```bash
OPENCRAWLER_LIVE_TEST=1
```

The candidate config also records:

- `enabled_by_default=false`.
- `max_urls_per_run=3`.
- `default_timeout_ms=15000`.
- `default_delay_ms=1500`.

## Manual planning

Generate a no-network candidate plan:

```bash
npm run smoke:live:plan
```

Filter to one adapter:

```bash
npm run smoke:live:plan -- --adapter generic_web --max-urls 3
```

The planner prints candidates, enabled state, manual examples, and the plan. It does not fetch pages.

## Manual live smoke runner

Phase 29 adds a manual local runner:

```bash
npm run smoke:live -- --dry-run
```

Dry-run performs no network calls and can be used to inspect candidates, skipped reasons, required environment flags, max URL limits, delay, timeout, and safety constraints.

Actual live smoke requires explicit opt-in:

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

The runner emits a compact JSON report with `ok`, `live_enabled`, `total`, `passed`, `failed`, `skipped`, `results`, and `skipped_items`. Use `--out reports/live-smoke/latest.json` to write a local report; `reports/live-smoke/` is ignored by git.

The runner refuses actual live requests unless `OPENCRAWLER_LIVE_TEST=1` is set. It rejects localhost, private IPs, `file://`, `ftp://`, internal hostnames, high-risk real platform modes, credentials, cookies, login, proxy, captcha, stealth, and browser profile behavior.

## API metadata

List candidates:

```bash
curl http://127.0.0.1:8787/api/v1/live-smoke/candidates
```

Inspect one candidate:

```bash
curl http://127.0.0.1:8787/api/v1/live-smoke/candidates/generic_web
```

Build a dry-run plan:

```bash
curl -s http://127.0.0.1:8787/api/v1/live-smoke/plan \
  -H "Content-Type: application/json" \
  -d '{"adapter_ids":["generic_web"],"max_urls":3}'
```

Expected disabled response:

```json
{
  "ok": true,
  "enabled": false,
  "will_run": false,
  "reason": "OPENCRAWLER_LIVE_TEST is not enabled",
  "plan": [
    {
      "adapter_id": "generic_web",
      "will_run": false,
      "reason": "OPENCRAWLER_LIVE_TEST is not enabled"
    }
  ]
}
```

The plan endpoint is metadata-only and does not perform network requests.

## Skip behavior

Normal validation skips live smoke. Missing sample URLs do not fail candidate validation; those candidates are marked `manual_required=true`.

Site-specific adapters start with disabled candidates and empty `sample_urls` unless a stable public article URL is safe to commit.

## Maintenance workflow

When maintaining live smoke candidates:

1. Confirm the adapter passes `npm run audit:public-adapters`.
2. Confirm fixture benchmark coverage exists.
3. Keep candidate entries disabled by default.
4. Use only safe public article URLs.
5. Prefer empty `sample_urls` when no stable public URL should be committed.
6. Run `npm run smoke:live:plan` to inspect metadata.
7. Do not add live smoke to default validation or GitHub Actions.
8. Use `npm run smoke:live -- --dry-run` before any manual live run.
9. Use `--adapter <adapter_id>` for actual runs so broad candidate sweeps do not happen accidentally.

See `/public_adapter_maintenance_workflow` for the broader public adapter workflow.
