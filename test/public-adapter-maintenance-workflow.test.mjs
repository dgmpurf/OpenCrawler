import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { generateMaintenanceReport } from '../scripts/generate-maintenance-report.mjs';

async function readProjectFile(relativePath) {
  return readFile(path.join(process.cwd(), relativePath), 'utf8');
}

async function withTempProject(fn) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'opencrawler-maintenance-report-'));
  try {
    await mkdir(root, { recursive: true });
    return await fn(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

test('package.json contains public adapter audit and validation scripts', async () => {
  const pkg = JSON.parse(await readProjectFile('package.json'));

  assert.equal(pkg.scripts['audit:public-adapters'], 'node scripts/audit-public-adapters.mjs');
  assert.equal(
    pkg.scripts['validate:public-adapters'],
    'npm run check && npm test && npm run benchmark:fixtures && npm run audit:public-adapters',
  );
});

test('maintenance templates and release tagging doc exist', async () => {
  const checklist = await readProjectFile('docs/templates/public_adapter_checklist.md');
  const validationReport = await readProjectFile('docs/templates/local_validation_report.md');
  const releaseTagging = await readProjectFile('docs/release_tagging.md');

  assert.match(checklist, /Adapter id:/);
  assert.match(checklist, /GitHub Actions not restored:/);
  assert.match(validationReport, /npm run audit:public-adapters/);
  assert.match(releaseTagging, /crawler-phase-XX-short-name-v1/);
});

test('maintenance workflow documents scaffold to docs validation path', async () => {
  const workflow = await readProjectFile('docs/public_adapter_maintenance_workflow.md');

  assert.match(workflow, /scaffold[\s\S]*tests[\s\S]*benchmark[\s\S]*audit[\s\S]*documentation/i);
  assert.match(workflow, /GitHub Actions must not be restored or added/);
});

test('maintenance report generator writes to temp output safely', async () => {
  await withTempProject(async (root) => {
    const outputPath = path.join(root, 'reports', 'maintenance', 'latest_public_adapter_report.md');
    const result = await generateMaintenanceReport({
      root,
      outputPath,
      includeAudit: false,
      packageJson: {
        scripts: {
          test: 'node --test',
          check: 'node scripts/check-crawler.mjs',
          'benchmark:fixtures': 'node scripts/benchmark-extraction.mjs',
          'audit:public-adapters': 'node scripts/audit-public-adapters.mjs',
          'validate:public-adapters': 'npm run check && npm test && npm run benchmark:fixtures && npm run audit:public-adapters',
        },
      },
      auditSummary: {
        ok: true,
        total_adapters: 1,
        public_safe_adapters: 1,
        issues: [],
        warnings: [],
      },
      benchmarkSummary: {
        source: 'provided',
        total: 1,
        passed: 1,
        failed: 0,
        warnings: 0,
        warning_summary: {},
      },
      generatedAt: '2026-05-17T00:00:00.000Z',
    });

    const report = await readFile(outputPath, 'utf8');
    assert.equal(result.ok, true);
    assert.match(report, /Public adapter maintenance report/);
    assert.match(report, /Public adapter audit: passed/);
    assert.match(report, /GitHub Actions must not be restored/);
  });
});

test('maintenance report generator does not create GitHub Actions workflow', async () => {
  await withTempProject(async (root) => {
    const outputPath = path.join(root, 'reports', 'maintenance', 'latest_public_adapter_report.md');
    await generateMaintenanceReport({ root, outputPath, includeAudit: false, packageJson: { scripts: {} } });

    await assert.rejects(
      readFile(path.join(root, '.github', 'workflows', 'ci.yml'), 'utf8'),
      /ENOENT/,
    );
  });
});
