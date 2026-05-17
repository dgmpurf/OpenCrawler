#!/usr/bin/env node
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { auditPublicAdapters } from './audit-public-adapters.mjs';

const DEFAULT_OUTPUT = 'reports/maintenance/latest_public_adapter_report.md';
const DEFAULT_BENCHMARK_SUMMARY_PATHS = Object.freeze([
  'reports/benchmark/latest.json',
  'reports/benchmark/latest_fixture_benchmark.json',
  'benchmark-report.json',
]);

async function readJsonIfExists(filePath) {
  try {
    return JSON.parse(await readFile(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function status(value) {
  return value ? 'present' : 'missing';
}

function summarizePackageScripts(scripts = {}) {
  return {
    test: scripts.test || '',
    check: scripts.check || '',
    benchmark: scripts['benchmark:fixtures'] || '',
    audit: scripts['audit:public-adapters'] || '',
    validate: scripts['validate:public-adapters'] || '',
  };
}

async function loadPackageJson(root) {
  const packagePath = path.join(root, 'package.json');
  return await readJsonIfExists(packagePath) || { scripts: {} };
}

async function loadBenchmarkSummary(root, explicitPath) {
  const paths = explicitPath ? [explicitPath] : DEFAULT_BENCHMARK_SUMMARY_PATHS;
  for (const candidate of paths) {
    const fullPath = path.isAbsolute(candidate) ? candidate : path.join(root, candidate);
    const value = await readJsonIfExists(fullPath);
    if (value) {
      return {
        source: path.relative(root, fullPath).replaceAll('\\', '/'),
        total: value.total ?? value.summary?.total ?? null,
        passed: value.passed ?? value.summary?.passed ?? null,
        failed: value.failed ?? value.summary?.failed ?? null,
        warnings: value.warnings ?? value.summary?.warnings ?? null,
        warning_summary: value.warning_summary || value.warningSummary || null,
      };
    }
  }
  return null;
}

function renderAudit(auditSummary) {
  if (!auditSummary) return '- Public adapter audit: not collected by this report run.';
  return [
    `- Public adapter audit: ${auditSummary.ok ? 'passed' : 'failed'}`,
    `- Total adapters: ${auditSummary.total_adapters ?? 'unknown'}`,
    `- Public-safe adapters: ${auditSummary.public_safe_adapters ?? 'unknown'}`,
    `- Audit issues: ${auditSummary.issues?.length ?? 0}`,
    `- Audit warnings: ${auditSummary.warnings?.length ?? 0}`,
  ].join('\n');
}

function renderBenchmark(benchmarkSummary) {
  if (!benchmarkSummary) return '- Fixture benchmark summary: not found. Run `npm run benchmark:fixtures` and paste the result into the validation report template.';
  return [
    `- Fixture benchmark source: ${benchmarkSummary.source || 'provided'}`,
    `- Total: ${benchmarkSummary.total ?? 'unknown'}`,
    `- Passed: ${benchmarkSummary.passed ?? 'unknown'}`,
    `- Failed: ${benchmarkSummary.failed ?? 'unknown'}`,
    `- Warnings: ${benchmarkSummary.warnings ?? 'unknown'}`,
    `- Warning summary: ${benchmarkSummary.warning_summary ? JSON.stringify(benchmarkSummary.warning_summary) : 'not recorded'}`,
  ].join('\n');
}

export function buildMaintenanceReport(input = {}) {
  const generatedAt = input.generatedAt || new Date().toISOString();
  const packageScripts = summarizePackageScripts(input.packageJson?.scripts || input.scripts || {});
  const auditSummary = input.auditSummary || null;
  const benchmarkSummary = input.benchmarkSummary || null;
  const gitStatusSummary = input.gitStatusSummary || 'Not collected. The generator avoids git by default to keep report creation side-effect free.';

  return `# Public adapter maintenance report\n\nGenerated at: ${generatedAt}\n\n## Package scripts\n\n- \`npm test\`: ${status(packageScripts.test)}\n- \`npm run check\`: ${status(packageScripts.check)}\n- \`npm run benchmark:fixtures\`: ${status(packageScripts.benchmark)}\n- \`npm run audit:public-adapters\`: ${status(packageScripts.audit)}\n- \`npm run validate:public-adapters\`: ${status(packageScripts.validate)}\n\n## Public adapter audit\n\n${renderAudit(auditSummary)}\n\n## Fixture benchmark\n\n${renderBenchmark(benchmarkSummary)}\n\n## Git status\n\n${gitStatusSummary}\n\n## Safety notes\n\n- GitHub Actions must not be restored for public adapter maintenance.\n- High-risk platform real modes remain blocked.\n- Bilibili official API mode remains contract-only and disabled.\n- No login, cookies, credentials, captcha bypass, proxy rotation, anti-bot evasion, stealth browser plugins, or private-data scraping are part of this workflow.\n`;
}

export async function generateMaintenanceReport(options = {}) {
  const root = path.resolve(options.root || process.cwd());
  const outputPath = path.resolve(root, options.outputPath || DEFAULT_OUTPUT);
  const packageJson = options.packageJson || await loadPackageJson(root);
  let auditSummary = options.auditSummary || null;

  if (!auditSummary && options.includeAudit !== false) {
    try {
      auditSummary = await auditPublicAdapters({ root });
    } catch (error) {
      auditSummary = {
        ok: false,
        total_adapters: null,
        public_safe_adapters: null,
        issues: [{ code: 'AUDIT_UNAVAILABLE', message: error.message }],
        warnings: [],
      };
    }
  }

  const benchmarkSummary = options.benchmarkSummary || await loadBenchmarkSummary(root, options.benchmarkPath);
  const report = buildMaintenanceReport({
    packageJson,
    auditSummary,
    benchmarkSummary,
    gitStatusSummary: options.gitStatusSummary,
    generatedAt: options.generatedAt,
  });

  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, report, 'utf8');

  return {
    ok: true,
    outputPath,
    report,
    auditSummary,
    benchmarkSummary,
  };
}

function parseArgs(argv = []) {
  const args = {
    outputPath: DEFAULT_OUTPUT,
    includeAudit: true,
    benchmarkPath: null,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--output') {
      args.outputPath = argv[index + 1] || DEFAULT_OUTPUT;
      index += 1;
    } else if (arg === '--no-audit') {
      args.includeAudit = false;
    } else if (arg === '--benchmark') {
      args.benchmarkPath = argv[index + 1] || null;
      index += 1;
    }
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const result = await generateMaintenanceReport(args);
  console.log(`Wrote ${path.relative(process.cwd(), result.outputPath).replaceAll('\\', '/')}`);
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (invokedPath === fileURLToPath(import.meta.url)) {
  await main();
}
