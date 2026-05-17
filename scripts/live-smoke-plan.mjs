#!/usr/bin/env node
import {
  buildLiveSmokePlan,
  isLiveSmokeEnabled,
  listLiveSmokeCandidates,
  loadLiveSmokeCandidates,
} from '../src/live/live-smoke-candidates.mjs';

function parseArgs(argv = []) {
  const args = {
    adapter_ids: [],
    max_urls: undefined,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--adapter' || arg === '--adapter-id') {
      args.adapter_ids.push(argv[index + 1] || '');
      index += 1;
    } else if (arg === '--adapters') {
      args.adapter_ids.push(...String(argv[index + 1] || '').split(','));
      index += 1;
    } else if (arg === '--max-urls') {
      args.max_urls = argv[index + 1];
      index += 1;
    }
  }
  args.adapter_ids = args.adapter_ids.map((id) => id.trim()).filter(Boolean);
  return args;
}

function printCandidate(candidate) {
  const urlLabel = candidate.sample_urls.length > 0 ? candidate.sample_urls.join(', ') : '(manual URL required)';
  console.log(`- ${candidate.adapter_id}: enabled=${candidate.enabled}, risk=${candidate.risk_level}, urls=${urlLabel}`);
}

const config = await loadLiveSmokeCandidates();
const args = parseArgs(process.argv.slice(2));
const plan = buildLiveSmokePlan(args, config, process.env);

console.log('OpenCrawler live smoke candidate plan');
console.log(`Enabled now: ${isLiveSmokeEnabled(process.env)}`);
console.log(`Required env: ${config.requires_env}`);
console.log(`Max URLs per run: ${config.max_urls_per_run}`);
console.log('Candidates:');
for (const candidate of listLiveSmokeCandidates(config)) {
  printCandidate(candidate);
}
console.log('Plan:');
console.log(JSON.stringify(plan, null, 2));
console.log('Manual examples:');
console.log('PowerShell: $env:OPENCRAWLER_LIVE_TEST="1"; python -m pytest tests/live');
console.log('CMD: set OPENCRAWLER_LIVE_TEST=1 && python -m pytest tests/live');
console.log('This planner performs no network requests.');
