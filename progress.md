# Phase 8 Progress

## Changed Files

- `src/api/server.mjs`
- `src/cli/main.mjs`
- `test/api.validation.test.mjs`
- `test/api.server.test.mjs`
- `README.md`
- `progress.md`
- `package.json` (test + start scripts)
- `.env.example`

## Tests Run

- `npm test`
- `npm run check`

## Known Limitations

- API requests are synchronous (no background job queue yet).
- API route handlers are local-first; no hardened deployment controls yet.
- API auth defaults to disabled unless `OPENCRAWLER_REQUIRE_API_KEY=true`.
- Preview and run responses are request-scoped and return JSON only.

## Next Recommended Step

- Add asynchronous crawl queue + task persistence for long-running crawl jobs.
