import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { TASK_DETAIL } from './task-types.mjs';
import {
  createPublicNewsCapabilities,
  createPublicNewsSafety,
  extractPublicNewsArticle,
  matchPublicNewsHost,
} from './public-news-adapter.mjs';

const DEFAULT_CAIXIN_PUBLIC_PROFILE_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../site_profiles/caixin_public.json',
);

const caixinPublicDomains = [
  "caixin.com",
  "www.caixin.com"
];
const caixinPublicUrlPatterns = [
  "/article/",
  "/.html"
];
const CaixinPublicSafety = createPublicNewsSafety(['Public article content extraction only.']);

export function matchUrl(rawUrl) {
  return matchPublicNewsHost(rawUrl, caixinPublicDomains);
}

export async function extractCaixinPublicContent(url, context = {}) {
  return extractPublicNewsArticle(url, {
    id: 'caixin_public',
    profileSite: 'caixin_public',
    profilePath: DEFAULT_CAIXIN_PUBLIC_PROFILE_PATH,
    safety: CaixinPublicSafety,
  }, context);
}

const caixinPublicCapabilities = createPublicNewsCapabilities();

export const caixinPublicAdapter = {
  id: 'caixin_public',
  name: "Caixin Public / 财新公开页",
  displayName: "Caixin Public / 财新公开页",
  mode: 'public_safe',
  selectableForReal: true,
  supportedTasks: [TASK_DETAIL],
  safetyStatus: CaixinPublicSafety,
  capabilities: caixinPublicCapabilities,
  metadata: {
    domains: caixinPublicDomains,
    urlPatterns: caixinPublicUrlPatterns,
  },
  matchUrl,
  extractContent: (url, context) => extractCaixinPublicContent(url, context),
};
