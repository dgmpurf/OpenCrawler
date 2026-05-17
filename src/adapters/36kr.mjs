import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { TASK_DETAIL } from './task-types.mjs';
import {
  createPublicNewsCapabilities,
  createPublicNewsSafety,
  extractPublicNewsArticle,
  matchPublicNewsHost,
} from './public-news-adapter.mjs';

const DEFAULT_36KR_PROFILE_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../site_profiles/36kr.json',
);

const THIRTY_SIX_KR_SAFETY = createPublicNewsSafety(['Public article content extraction only.']);

export function matchUrl(rawUrl) {
  return matchPublicNewsHost(rawUrl, ['36kr.com']);
}

export async function extract36KrContent(url, context = {}) {
  return extractPublicNewsArticle(url, {
    id: '36kr',
    profileSite: '36kr',
    profilePath: DEFAULT_36KR_PROFILE_PATH,
    safety: THIRTY_SIX_KR_SAFETY,
  }, context);
}

const thirtySixKrCapabilities = createPublicNewsCapabilities();

export const thirtySixKrAdapter = {
  id: '36kr',
  name: '36Kr',
  displayName: '36Kr',
  mode: 'public_safe',
  selectableForReal: true,
  supportedTasks: [TASK_DETAIL],
  safetyStatus: THIRTY_SIX_KR_SAFETY,
  capabilities: thirtySixKrCapabilities,
  matchUrl,
  extractContent: (url, context) => extract36KrContent(url, context),
};
