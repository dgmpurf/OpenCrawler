#!/usr/bin/env node
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadLiveSmokeCandidates } from '../src/live/live-smoke-candidates.mjs';
import { extractArticleContentV2 } from '../src/parser/content-extractor-v2.mjs';
import { fetchHtml } from '../src/core/fetcher.mjs';
import { normalizeAndValidateUrl } from '../src/core/security.mjs';
import { loadPlatformReadiness } from '../src/platforms/readiness.mjs';

const HIGH_RISK_PLATFORM_IDS = Object.freeze(['bilibili', 'weibo', 'zhihu', 'tieba']);
const DEFAULT_CONFIG_PATH = 'config/live_smoke_candidates.json';
const DEFAULT_READINESS_PATH = 'config/platform_readiness.json';
const DEFAULT_MAX_DELAY_MS = 10_000;
const DEFAULT_MAX_TIMEOUT_MS = 60_000;
const SAFETY_CONSTRAINTS = Object.freeze([
  'public-safe adapters only',
  'no login',
  'no cookies',
  'no credentials',
  'no captcha bypass',
  'no proxy rotation',
  'no anti-bot evasion',
  'no stealth browser plugins',
  'no private network URLs',
  'high-risk platform real modes excluded',
]);

function parseArgs(argv = []) {
  const out = {
    adapterIds: [],
    dryRun: false,
    maxUrls: undefined,
    delayMs: undefined,
    timeoutMs: undefined,
    out: '',
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = String(argv[index] || '');
    if (arg === '--dry-run') {
      out.dryRun = true;
    } else if (arg === '--adapter') {
      const value = String(argv[index + 1] || '').trim();
      if (value) {
        out.adapterIds = value.split(',').map((item) => item.trim()).filter(Boolean);
      }
      index += 1;
    } else if (arg === '--adapters') {
      const value = String(argv[index + 1] || '').trim();
      if (value) {
        out.adapterIds = value.split(',').map((item) => item.trim()).filter(Boolean);
      }
      index += 1;
    } else if (arg === '--max-urls') {
      out.maxUrls = Number.parseInt(argv[index + 1], 10);
      index += 1;
    } else if (arg === '--timeout-ms') {
      out.timeoutMs = Number.parseInt(argv[index + 1], 10);
      index += 1;
    } else if (arg === '--delay-ms') {
      out.delayMs = Number.parseInt(argv[index + 1], 10);
      index += 1;
    } else if (arg === '--out') {
      out.out = String(argv[index + 1] || '').trim();
      index += 1;
    }
  }

  return out;
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function normalizeOptionalInt(value, fallback, min, max) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, parsed));
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildError(code, message, metadata = {}) {
  return { code, message, metadata };
}

function hasDangerousCandidateBehavior(candidate = {}) {
  const safety = candidate.safety && typeof candidate.safety === 'object' ? candidate.safety : {};
  const checks = [
    ['requires credentials', candidate.requires_credentials === true || candidate.requiresCredentials === true],
    ['login', candidate.login === true || candidate.uses_login === true || safety.no_login === false],
    ['cookies', candidate.cookies === true || candidate.uses_cookies === true || safety.no_cookies === false],
    ['proxy', candidate.proxy === true || candidate.uses_proxy === true || safety.no_proxy_rotation === false],
    ['captcha', candidate.captcha === true || candidate.uses_captcha === true || safety.no_captcha_bypass === false],
    ['stealth', candidate.stealth === true || candidate.uses_stealth === true || safety.no_stealth === false],
    ['browser profile', candidate.browser_profile === true || candidate.uses_browser_profile === true],
  ];
  return checks.filter(([, enabled]) => enabled).map(([label]) => label);
}

function evaluateCandidate(candidate, readinessMap, maxUrls, options = {}) {
  const id = String(candidate?.adapter_id || '').trim();
  const reasons = [];
  const isHighRisk = HIGH_RISK_PLATFORM_IDS.includes(id);
  const readiness = readinessMap.get(id) || {};
  const isPublicSafe = String(readiness.current_mode || 'mock') === 'public_safe';
  const requiresCredentials = readiness.requires_credentials === true || candidate.requires_credentials === true;
  const sampleUrls = asArray(candidate?.sample_urls).slice(0, Math.max(0, maxUrls));
  const dangerous = hasDangerousCandidateBehavior(candidate);

  if (isHighRisk) {
    reasons.push('high-risk platform excluded');
  }
  if (!isPublicSafe) {
    reasons.push(`platform ${id} is not public_safe`);
  }
  if (requiresCredentials) {
    reasons.push('candidate requires credentials');
  }
  if (dangerous.length > 0) {
    reasons.push(`candidate uses disallowed behavior: ${dangerous.join(', ')}`);
  }
  if (candidate.enabled !== true && options.explicitAdapterFilter !== true) {
    reasons.push('candidate disabled in config; pass --adapter to run explicitly');
  }
  if (sampleUrls.length === 0) {
    reasons.push('no sample URLs configured (manual URL required)');
  }

  return {
    candidate,
    id,
    sampleUrls,
    reasons,
    reasonsCount: reasons.length,
    shouldRun: reasons.length === 0 && sampleUrls.length > 0,
  };
}

function buildSafeReport({ liveEnabled, results, skipped = [] }) {
  const total = results.length + skipped.length;
  const passed = results.filter((entry) => entry.passed).length;
  const failed = results.length - passed;
  return {
    ok: true,
    live_enabled: liveEnabled,
    total,
    passed,
    failed,
    skipped: skipped.length,
    results,
    skipped_items: skipped,
  };
}

export async function runLiveSmoke(input = {}) {
  const parsedArgs = parseArgs(input.args || []);
  const options = {
    ...parsedArgs,
    candidatesPath: input.candidatesPath || DEFAULT_CONFIG_PATH,
    readinessPath: input.readinessPath || DEFAULT_READINESS_PATH,
    env: input.env || process.env,
    fetcher: input.fetcher || fetchHtml,
    extractor: input.extractor || extractArticleContentV2,
    candidateFetcher: input.candidateFetcher || null,
    adapterIds: input.adapterIds || parsedArgs.adapterIds,
    dryRun: input.dryRun ?? parsedArgs.dryRun,
    maxUrls: input.maxUrls ?? parsedArgs.maxUrls,
    delayMs: input.delayMs ?? parsedArgs.delayMs,
    timeoutMs: input.timeoutMs ?? parsedArgs.timeoutMs,
    out: input.out ?? parsedArgs.out,
  };
  const liveEnabled = String(options.env?.OPENCRAWLER_LIVE_TEST || '') === '1';
  const config = await loadLiveSmokeCandidates(options.candidatesPath);
  const readiness = await loadPlatformReadiness(options.readinessPath);

  const readinessMap = new Map(
    Object.entries(readiness?.platforms || {}).map(([id, record]) => [id, record]),
  );
  const configuredMaxUrls = Math.max(1, Math.min(Number.isInteger(config.max_urls_per_run) ? config.max_urls_per_run : 3, 20));
  const maxUrls = normalizeOptionalInt(
    Number.isInteger(options.maxUrls) ? options.maxUrls : config.max_urls_per_run,
    configuredMaxUrls,
    1,
    configuredMaxUrls,
  );
  const delayMs = normalizeOptionalInt(
    Number.isInteger(options.delayMs) ? options.delayMs : config.default_delay_ms,
    1500,
    0,
    DEFAULT_MAX_DELAY_MS,
  );
  const timeoutMs = normalizeOptionalInt(
    Number.isInteger(options.timeoutMs) ? options.timeoutMs : config.default_timeout_ms,
    Number.isInteger(config.default_timeout_ms) ? config.default_timeout_ms : 15_000,
    250,
    DEFAULT_MAX_TIMEOUT_MS,
  );
  const candidateFilter = asArray(options.adapterIds).map((id) => String(id || '').trim().toLowerCase());

  if (!liveEnabled && !options.dryRun) {
    return {
      ok: false,
      live_enabled: false,
      reason: 'OPENCRAWLER_LIVE_TEST is not enabled',
      error: buildError(
        'LIVE_SMOKE_DISABLED',
        'Live smoke is disabled. Set OPENCRAWLER_LIVE_TEST=1 to run.',
      ),
      report: buildSafeReport({ liveEnabled: false, results: [], skipped: [] }),
    };
  }

  const candidates = Object.entries(config.candidates || {})
    .map(([_, candidate]) => candidate)
    .filter(Boolean)
    .filter((candidate) => (candidateFilter.length === 0 ? true : candidateFilter.includes(String(candidate.adapter_id || ''))));

  if (candidateFilter.length > 0 && candidates.length === 0) {
    return {
      ok: false,
      live_enabled: true,
      reason: `Unknown adapter: ${candidateFilter.join(',')}`,
      error: buildError('LIVE_SMOKE_CANDIDATE_NOT_FOUND', 'Requested live smoke adapter not found.', {
        requested_adapters: candidateFilter,
      }),
      report: buildSafeReport({ liveEnabled: true, results: [], skipped: [] }),
    };
  }

  const toRun = [];
  const skipped = [];
  for (const candidate of candidates) {
    const detail = evaluateCandidate(candidate, readinessMap, maxUrls, {
      explicitAdapterFilter: candidateFilter.length > 0,
    });
    if (!detail.shouldRun || options.dryRun) {
      skipped.push({
        adapter_id: detail.id,
        reason: detail.reasons,
        safe: detail.reasonsCount === 0,
        manual_required: detail.sampleUrls.length === 0,
        sample_urls: detail.sampleUrls,
      });
      if (options.dryRun || !detail.shouldRun) {
        continue;
      }
    }
    toRun.push(detail);
  }

  if (options.dryRun) {
    const report = buildSafeReport({ liveEnabled, results: [], skipped });
    return {
      ...report,
      dry_run: true,
      requires_env: config.requires_env,
      will_run: false,
      reason: liveEnabled
        ? 'Dry run only; no network requests were made.'
        : 'Dry run only; OPENCRAWLER_LIVE_TEST is not enabled.',
      safety_constraints: [...SAFETY_CONSTRAINTS],
      max_urls: maxUrls,
      delay_ms: delayMs,
      timeout_ms: timeoutMs,
    };
  }

  const results = [];
  for (const detail of toRun) {
    for (const sampleUrl of detail.sampleUrls.slice(0, maxUrls)) {
      if (options.dryRun) {
        break;
      }

      const safeUrl = normalizeAndValidateUrl(sampleUrl);
      const runResult = {
        adapter_id: detail.id,
        url: safeUrl,
        passed: false,
        status: 0,
        quality: 0,
        warnings: [],
        errors: [],
      };
      try {
        const fetched = await options.fetcher(safeUrl, {
          timeoutMs,
          maxRedirects: 3,
        });
        runResult.status = fetched.status || 0;
        if (!fetched.ok) {
          runResult.errors.push({
            code: 'FETCH_FAILED',
            message: fetched.error || fetched.statusText || 'Fetch failed.',
          });
        } else {
          const article = await options.extractor(fetched.body || '', {
            url: safeUrl,
            finalUrl: fetched.finalUrl || safeUrl,
          });
          runResult.quality = Number(article?.extraction?.quality ?? 0);
          const text = typeof article?.text === 'string' ? article.text : '';
          const title = typeof article?.title === 'string' ? article.title : '';
          runResult.warnings = asArray(article?.extraction?.warnings);
          runResult.passed = fetched.status >= 200 && fetched.status < 300 && text.length > 0 && !!title;
          if (!runResult.passed) {
            runResult.errors.push({
              code: 'LOW_QUALITY',
              message: 'Fetched page did not produce a passing article extraction.',
            });
          }
        }
      } catch (error) {
        runResult.errors.push({
          code: error?.code || 'SMOKE_RUN_ERROR',
          message: error?.message || String(error),
        });
      }
      if (delayMs > 0) {
        await delay(delayMs);
      }
      results.push(runResult);
    }
  }

  const report = buildSafeReport({
    liveEnabled,
    results,
    skipped,
  });
  return {
    ...report,
    reason: `Planned ${results.length} live candidate runs.`,
    dry_run: false,
    requires_env: config.requires_env,
    safety_constraints: [...SAFETY_CONSTRAINTS],
    max_urls: maxUrls,
    delay_ms: delayMs,
    timeout_ms: timeoutMs,
  };
}

function printHelp() {
  const lines = [
    'Usage: node scripts/live-smoke-runner.mjs [options]',
    '  --dry-run                build a plan without network calls',
    '  --adapter <id>           limit to one adapter id',
    '  --max-urls <n>           override max urls per adapter',
    '  --timeout-ms <n>         override request timeout ms',
    '  --delay-ms <n>           delay between requests ms',
    '  --out <path>             write report JSON to path',
    '',
    'Safety:',
    '- actual live runs require OPENCRAWLER_LIVE_TEST=1',
    '- --dry-run performs no network requests and may be run without the env flag',
    '- public-safe adapters only',
    '- excludes high-risk platform real modes',
    '- rejects unsafe/private URLs automatically',
    '- no login/cookie/proxy/captcha/anti-bot behavior',
  ];
  console.log(lines.join('\n'));
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
const modulePath = path.resolve(fileURLToPath(import.meta.url));
if (invokedPath === modulePath) {
  const args = parseArgs(process.argv.slice(2));
  if (args.dryRun || process.argv.includes('--help')) {
    printHelp();
  }
  const result = await runLiveSmoke({
    args: process.argv.slice(2),
  });
  const output = {
    ok: result.ok,
    live_enabled: result.live_enabled,
    dry_run: result.dry_run === true,
    total: Number(result.total || 0),
    passed: Number(result.passed || 0),
    failed: Number(result.failed || 0),
    skipped: Number(result.skipped || 0),
    results: result.results || [],
    skipped_items: result.skipped_items || [],
    reason: result.reason || '',
    requires_env: result.requires_env || 'OPENCRAWLER_LIVE_TEST=1',
    safety_constraints: result.safety_constraints || SAFETY_CONSTRAINTS,
    error: result.error || null,
  };

  console.log(JSON.stringify(output, null, 2));
  if (args.out) {
    const outputPath = path.resolve(process.cwd(), args.out);
    await mkdir(path.dirname(outputPath), { recursive: true });
    await writeFile(outputPath, JSON.stringify(output, null, 2), 'utf8');
  }
  if (!result.ok) {
    process.exit(1);
  }
}
