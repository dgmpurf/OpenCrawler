# Phase 10 Progress

## Changed Files

- `src/storage/run-id.mjs`
- `src/storage/jsonl.mjs`
- `src/storage/local-store.mjs`
- `src/cli/crawl-runner.mjs`
- `src/cli/main.mjs`
- `src/api/server.mjs`
- `test/storage.run-id.test.mjs`
- `test/storage.jsonl.test.mjs`
- `test/storage.local-store.test.mjs`
- `test/api.runs.test.mjs`
- `.gitignore`
- `.env.example`
- `README.md`
- `src/jobs/job-status.mjs`
- `src/jobs/job-id.mjs`
- `src/jobs/in-memory-queue.mjs`
- `src/jobs/job-runner.mjs`
- `src/api/errors.mjs`
- `src/api/server.mjs`
- `src/cli/main.mjs`
- `src/cli/crawl-runner.mjs`

## Tests Run

- `npm test`
- `npm run check`
- `test/storage.run-id.test.mjs`
- `test/storage.jsonl.test.mjs`
- `test/storage.local-store.test.mjs`
- `test/api.runs.test.mjs`
- `test/jobs.job-id.test.mjs`
- `test/jobs.queue.test.mjs`
- `test/jobs.runner.test.mjs`
- `test/api.jobs.test.mjs`

## Known Limitations

- Storage writes are local file based only; no async queue and no retention policy yet.
- `events.jsonl` is currently reserved for local run lifecycle events.
- Runs are always stored in plain JSON/JSONL under the configured `dataDir`.
- API requests can be synchronous or asynchronous; async jobs are currently in-memory only.
- No login, captcha bypass, proxy rotation, or private-data scraping behavior was added in this phase.
- In-memory job state is not persisted across server restarts.

## Next Recommended Step

- Add job persistence for queued/running jobs and cancellation status checks with worker heartbeat.
