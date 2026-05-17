import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { TASK_DETAIL } from './task-types.mjs';
import {
  createPublicNewsCapabilities,
  createPublicNewsSafety,
  extractPublicNewsArticle,
  matchPublicNewsHost,
} from './public-news-adapter.mjs';

const DEFAULT_HUXIU_PROFILE_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../site_profiles/huxiu.json',
);

const HUXIU_SAFETY = createPublicNewsSafety(['Public article content extraction only.']);

export function matchUrl(rawUrl) {
  return matchPublicNewsHost(rawUrl, ['huxiu.com']);
}

export async function extractHuxiuContent(url, context = {}) {
  return extractPublicNewsArticle(url, {
    id: 'huxiu',
    profileSite: 'huxiu',
    profilePath: DEFAULT_HUXIU_PROFILE_PATH,
    safety: HUXIU_SAFETY,
  }, context);
}

const huxiuCapabilities = createPublicNewsCapabilities();

export const huxiuAdapter = {
  id: 'huxiu',
  name: 'Huxiu',
  displayName: 'Huxiu',
  mode: 'public_safe',
  selectableForReal: true,
  supportedTasks: [TASK_DETAIL],
  safetyStatus: HUXIU_SAFETY,
  capabilities: huxiuCapabilities,
  matchUrl,
  extractContent: (url, context) => extractHuxiuContent(url, context),
};
