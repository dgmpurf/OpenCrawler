import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { TASK_DETAIL } from './task-types.mjs';
import {
  createPublicNewsCapabilities,
  createPublicNewsSafety,
  extractPublicNewsArticle,
  matchPublicNewsHost,
} from './public-news-adapter.mjs';

const DEFAULT_SINA_NEWS_PROFILE_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../site_profiles/sina_news.json',
);

const sinaNewsDomains = [
  "sina.com.cn",
  "news.sina.com.cn",
  "www.sina.com.cn"
];
const sinaNewsUrlPatterns = [
  "/news/",
  "/.shtml",
  "/.html"
];
const SinaNewsSafety = createPublicNewsSafety(['Public article content extraction only.']);

export function matchUrl(rawUrl) {
  return matchPublicNewsHost(rawUrl, sinaNewsDomains);
}

export async function extractSinaNewsContent(url, context = {}) {
  return extractPublicNewsArticle(url, {
    id: 'sina_news',
    profileSite: 'sina_news',
    profilePath: DEFAULT_SINA_NEWS_PROFILE_PATH,
    safety: SinaNewsSafety,
  }, context);
}

const sinaNewsCapabilities = createPublicNewsCapabilities();

export const sinaNewsAdapter = {
  id: 'sina_news',
  name: "Sina News / 新浪新闻公开页",
  displayName: "Sina News / 新浪新闻公开页",
  mode: 'public_safe',
  selectableForReal: true,
  supportedTasks: [TASK_DETAIL],
  safetyStatus: SinaNewsSafety,
  capabilities: sinaNewsCapabilities,
  metadata: {
    domains: sinaNewsDomains,
    urlPatterns: sinaNewsUrlPatterns,
  },
  matchUrl,
  extractContent: (url, context) => extractSinaNewsContent(url, context),
};
