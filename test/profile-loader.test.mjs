import { rm, mkdtemp, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import test from 'node:test';

import { loadDefaultProfile, loadSiteProfile, validateSiteProfile } from '../src/parser/profile-loader.mjs';

test('loads valid generic profile', async () => {
  const profile = await loadDefaultProfile();

  assert.equal(profile.site, 'generic');
  assert.equal(profile.version, 1);
  assert.equal(typeof profile.article, 'object');
  assert.equal(Array.isArray(profile.article.title.selectors), true);
  assert.equal(profile.article.title.selectors.length > 0, true);
});

test('rejects missing article section', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'profile-loader-'));
  const badPath = path.join(root, 'missing-article.json');
  try {
    await writeFile(
      badPath,
      JSON.stringify({
        site: 'generic',
        version: 1,
      }),
      'utf8',
    );

    await assert.rejects(() => loadSiteProfile(badPath), /article/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('rejects field without selectors', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'profile-loader-'));
  const badPath = path.join(root, 'bad-selectors.json');
  try {
    await writeFile(
      badPath,
      JSON.stringify(
        {
          site: 'generic',
          version: 1,
          article: {
            title: {
              attr: 'content',
            },
          },
        },
        null,
        2,
      ),
      'utf8',
    );

    await assert.rejects(() => loadSiteProfile(badPath), /selectors/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('validateSiteProfile validates required fields', () => {
  assert.throws(() => validateSiteProfile({}), /site/);
  assert.throws(
    () =>
      validateSiteProfile({
        site: 'generic',
        version: 1,
        article: {
          title: { attr: 'text' },
        },
      }),
    /selectors/,
  );
});
