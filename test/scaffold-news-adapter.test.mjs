import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import {
  buildScaffoldPlan,
  runScaffold,
  ScaffoldError,
  writeScaffoldPlan,
} from '../scripts/scaffold-news-adapter.mjs';

function baseOptions(extra = {}) {
  return {
    id: 'caixin',
    displayName: 'Caixin Public Fixture',
    domains: ['caixin.com', 'www.caixin.com'],
    urlPatterns: ['/article/', '/.html'],
    publicSafe: true,
    ...extra,
  };
}

async function withTempDir(fn) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'opencrawler-news-scaffold-'));
  try {
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test('dry-run produces expected file list without writing', async () => {
  await withTempDir(async (dir) => {
    let output = '';
    const result = await runScaffold([
      '--id',
      'caixin',
      '--display-name',
      'Caixin Public Fixture',
      '--domains',
      'caixin.com,www.caixin.com',
      '--url-patterns',
      '/article/,/.html',
      '--public-safe',
      '--dry-run',
      '--output',
      dir,
    ], {
      stdout: { write(text) { output += text; } },
      stderr: { write() {} },
    });

    assert.equal(result.ok, true);
    assert.equal(result.wrote, false);
    assert.equal(output.includes('site_profiles/caixin.json'), true);
    assert.equal(output.includes('src/adapters/caixin.mjs'), true);
    assert.equal(output.includes('test/caixin.adapter.test.mjs'), true);

    await assert.rejects(readFile(path.join(dir, 'site_profiles', 'caixin.json'), 'utf8'));
  });
});

test('invalid id and path traversal id are rejected', () => {
  for (const id of ['../evil', 'caixin/evil', 'caixin.js', '.env', 'node_modules', 'Caixin']) {
    assert.throws(
      () => buildScaffoldPlan(baseOptions({ id })),
      (error) => error instanceof ScaffoldError && error.code === 'INVALID_ADAPTER_ID',
    );
  }
});

test('parse supports npm_config values when npm does not forward argv flags', async () => {
  let output = '';
  const result = await runScaffold([], {
    stdout: { write(text) { output += text; } },
    stderr: { write() {} },
    env: {
      npm_config_id: 'caixin',
      npm_config_display_name: 'Caixin Public Fixture',
      npm_config_domains: 'caixin.com www.caixin.com',
      npm_config_url_patterns: '/article/ /.html',
      npm_config_public_safe: 'true',
      npm_config_dry_run: 'true',
    },
  });

  assert.equal(result.ok, true);
  assert.equal(result.wrote, false);
  assert.equal(output.includes('site_profiles/caixin.json'), true);
});

test('invalid domains are rejected', () => {
  for (const domain of ['http://caixin.com', 'localhost', '127.0.0.1', 'bad_domain']) {
    assert.throws(
      () => buildScaffoldPlan(baseOptions({ domains: [domain] })),
      (error) => error instanceof ScaffoldError && error.code === 'INVALID_DOMAIN',
    );
  }
});

test('existing file is not overwritten without --force', async () => {
  await withTempDir(async (dir) => {
    const plan = buildScaffoldPlan(baseOptions({ output: dir }));
    const profilePath = path.join(dir, 'site_profiles', 'caixin.json');
    await mkdir(path.dirname(profilePath), { recursive: true });
    await writeFile(profilePath, '{"existing":true}\n', 'utf8');

    await assert.rejects(
      writeScaffoldPlan(plan),
      (error) => error instanceof ScaffoldError && error.code === 'SCAFFOLD_FILE_EXISTS',
    );

    const existing = await readFile(profilePath, 'utf8');
    assert.equal(existing, '{"existing":true}\n');
  });
});

test('force writes generated files and profile JSON is valid', async () => {
  await withTempDir(async (dir) => {
    const plan = buildScaffoldPlan(baseOptions({ output: dir, force: true }));
    await writeScaffoldPlan(plan);

    const profile = JSON.parse(await readFile(path.join(dir, 'site_profiles', 'caixin.json'), 'utf8'));
    assert.equal(profile.site, 'caixin');
    assert.equal(profile.article.title.selectors.includes("meta[property='og:title']"), true);
    assert.equal(profile.article.content.selectors.includes('.news-content'), true);
  });
});

test('generated adapter contains public_safe metadata and safety constraints', () => {
  const plan = buildScaffoldPlan(baseOptions());
  const adapter = plan.files.find((file) => file.relativePath === 'src/adapters/caixin.mjs');

  assert.equal(adapter.content.includes("mode: 'public_safe'"), true);
  assert.equal(adapter.content.includes('selectableForReal: true'), true);
  assert.equal(adapter.content.includes('createPublicNewsCapabilities'), true);
  assert.equal(adapter.content.includes('createPublicNewsSafety'), true);
  assert.equal(adapter.content.includes('comments'), false);
});

test('generated fixtures contain synthetic content only', () => {
  const plan = buildScaffoldPlan(baseOptions());
  const fixtures = plan.files.filter((file) => file.relativePath.includes('tests/fixtures/public_mode/'));

  assert.equal(fixtures.length, 3);
  for (const fixture of fixtures) {
    assert.equal(fixture.content.includes('Synthetic placeholder content'), true);
    assert.equal(fixture.content.includes('login'), false);
    assert.equal(fixture.content.includes('cookie'), false);
    assert.equal(fixture.content.includes('credential'), false);
  }
});

test('generated test file references adapter id and safety expectations', () => {
  const plan = buildScaffoldPlan(baseOptions());
  const testFile = plan.files.find((file) => file.relativePath === 'test/caixin.adapter.test.mjs');

  assert.equal(testFile.content.includes("../src/adapters/caixin.mjs"), true);
  assert.equal(testFile.content.includes("fixture('caixin_article_basic.html')"), true);
  assert.equal(testFile.content.includes('capabilities.comments, false'), true);
});

test('generated output does not modify GitHub Actions', () => {
  const plan = buildScaffoldPlan(baseOptions());

  assert.equal(plan.files.some((file) => file.relativePath.startsWith('.github/')), false);
});
