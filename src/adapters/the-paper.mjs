import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { sanitizeText } from '../utils/text.mjs';
import { buildPageSignature, detectTemplateChange } from '../parser/change-detector.mjs';
import { extractArticleByProfile, normalizeExtractedArticle } from '../parser/selector-engine.mjs';
import { getSignature, updateSignature } from '../parser/signature-store.mjs';
import { coerceSkeleton, DEFAULT_UNIVERSAL_SKELETON, extractUniversalBySkeleton, universalQualityScore } from '../parser/universal-parser.mjs';
import { fetchHtml, DEFAULT_MAX_BYTES } from '../core/fetcher.mjs';
import { loadSiteProfile } from '../parser/profile-loader.mjs';
import { normalizeAndValidateUrl } from '../core/security.mjs';
import { TASK_DETAIL } from './task-types.mjs';

const DEFAULT_PAPER_PROFILE_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../site_profiles/the_paper.json',
);
const THE_PAPER_CONTENT_LIMIT = 12000;
const THE_PAPER_PROFILE_MIN_SCORE = Number(process.env.THE_PAPER_PROFILE_MIN_SCORE ?? '0.40');

function isThePaperHost(hostname) {
  const host = hostname.toLowerCase();
  return (
    host === 'thepaper.cn' ||
    host === 'www.thepaper.cn' ||
    host === 'm.thepaper.cn' ||
    host === 'app.thepaper.cn' ||
    host.endsWith('.thepaper.cn')
  );
}

export function matchUrl(rawUrl) {
  try {
    const parsed = new URL(normalizeAndValidateUrl(rawUrl));
    return isThePaperHost(parsed.hostname);
  } catch {
    return false;
  }
}

function buildSignatureKey(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return rawUrl;
  }
}

function calculateProfileScore(profileResult, fallbackScore = 0) {
  const title = typeof profileResult.title === 'string' ? profileResult.title.trim() : '';
  const text = typeof profileResult.text === 'string' ? profileResult.text.trim() : '';
  const extractedCount = Object.keys(profileResult.extraction?.matchedSelectors || {}).length;
  let score = fallbackScore;

  if (title) {
    score += 0.35;
  }
  if (text.length > 80) {
    score += 0.35;
  }
  if (text.length > 600) {
    score += 0.1;
  }
  if (extractedCount) {
    score += Math.min(0.2, extractedCount * 0.04);
  }
  if (profileResult.author) {
    score += 0.05;
  }
  if (profileResult.publishedAt) {
    score += 0.05;
  }

  return Math.max(0, Math.min(1, score));
}

function normalizeUniversalFallback(profileResult, universalResult) {
  const universalContent = sanitizeText(universalResult.content || '');
  return {
    ...profileResult,
    title: sanitizeText(universalResult.title || profileResult.title),
    text: universalContent.slice(0, THE_PAPER_CONTENT_LIMIT),
    author: sanitizeText(universalResult.author || profileResult.author),
    publishedAt: sanitizeText(universalResult.publishedAt || profileResult.publishedAt),
    extraction: {
      ...(profileResult.extraction || {}),
      matchedSelectors: {},
      missingFields: [],
      contentLength: universalContent.trim().length,
      paragraphCount: universalContent.split(/\r?\n+/).filter((line) => line.trim()).length,
    },
  };
}

async function loadPaperProfile(profileOverride) {
  if (profileOverride && typeof profileOverride === 'object') {
    return profileOverride;
  }
  return loadSiteProfile(DEFAULT_PAPER_PROFILE_PATH);
}

export async function extractThePaperContent(url, context = {}) {
  const args = context.args || context;
  const fetchHtmlImpl = context.fetchHtml || fetchHtml;
  const signatureStore = context.signatureStore;
  const touchedSignatures = context.touchedSignatures;
  const signatureKey = context.signatureKey || buildSignatureKey(url);
  const requestTimeoutMs = args?.requestTimeoutMs;
  const profile = await loadPaperProfile(context.profile);

  const fetched = await fetchHtmlImpl(url, {
    timeoutMs: requestTimeoutMs,
    retries: 2,
    retryDelayMs: args?.commentRetryDelayMs || 800,
    maxBytes: Number.isFinite(context.maxBytes) ? context.maxBytes : DEFAULT_MAX_BYTES,
    userAgent: args?.userAgent,
    requestUserAgent: args?.userAgent,
  });

  if (!fetched.ok) {
    return {
      source: 'the-paper',
      kind: 'web',
      url,
      finalUrl: url,
      title: '',
      text: '',
      author: '',
      publishedAt: '',
      status: fetched.status,
      statusText: fetched.statusText,
      chars: 0,
      quality: 0,
      metadata: {
        profileSite: 'the_paper',
        profileVersion: profile?.version || 1,
        matchedSelectors: {},
        missingFields: ['title', 'content'],
        templateChanged: false,
        templateConfidence: 0,
        templateReasons: ['fetch failed'],
        templateSeverity: 'high',
      },
      success: false,
      error: `Fetch failed: ${fetched.statusText || fetched.error || 'unknown'}`,
    };
  }

  const sourceHtml = fetched.body || '';
  const article = extractArticleByProfile(sourceHtml, profile, fetched.finalUrl || url);
  const profileScore = calculateProfileScore(article);
  const baseline = signatureStore && signatureKey ? getSignature(signatureStore, signatureKey) : null;
  const template = detectTemplateChange(article, baseline);

  let extracted = article;
  let quality = profileScore;
  let engine = 'selector-profile';

  if (profileScore < THE_PAPER_PROFILE_MIN_SCORE) {
    const universalSkeleton = coerceSkeleton(DEFAULT_UNIVERSAL_SKELETON);
    const universalResult = extractUniversalBySkeleton(sourceHtml, universalSkeleton);
    const universalScore = universalQualityScore({
      title: universalResult.title,
      content: universalResult.content,
    });
    if (universalScore > quality) {
      extracted = normalizeUniversalFallback(article, universalResult);
      quality = universalScore;
      engine = 'universal';
    }
  }

  const normalized = normalizeExtractedArticle(extracted);
  const finalText = sanitizeText(normalized.text).slice(0, THE_PAPER_CONTENT_LIMIT);
  const currentSignature = buildPageSignature({
    ...normalized,
    extraction: {
      ...(normalized.extraction || {}),
      contentLength: finalText.length,
      paragraphCount:
        finalText
          .split(/\r?\n+/)
          .filter((value) => value.trim())
          .length,
    },
  });
  const shouldPersistSignature =
    signatureStore &&
    signatureKey &&
    quality >= THE_PAPER_PROFILE_MIN_SCORE &&
    template.severity !== 'high';

  if (shouldPersistSignature) {
    const result = updateSignature(signatureStore, signatureKey, currentSignature);
    if (result.updated && touchedSignatures) {
      touchedSignatures.add(signatureKey);
    }
  }

  return {
    source: 'the-paper',
    kind: 'web',
    url,
    finalUrl: fetched.finalUrl || url,
    title: normalized.title,
    text: finalText,
    author: normalized.author,
    publishedAt: normalized.publishedAt,
    status: fetched.status,
    statusText: fetched.statusText,
    chars: finalText.length,
    quality,
    metadata: {
      engine,
      profileSite: normalized.extraction?.profileSite || 'the_paper',
      profileVersion: Number.isFinite(Number(normalized.extraction?.profileVersion))
        ? Number(normalized.extraction.profileVersion)
        : Number.isFinite(Number(profile?.version))
          ? Number(profile.version)
          : 1,
      matchedSelectors: normalized.extraction?.matchedSelectors || {},
      missingFields: normalized.extraction?.missingFields || [],
      templateChanged: Boolean(template.changed),
      templateConfidence: template.confidence,
      templateReasons: template.reasons || [],
      templateSeverity: template.severity || 'low',
    },
    success: true,
    error: null,
    signature: currentSignature,
  };
}

const thePaperCapabilities = {
  search: false,
  detail: true,
  creator: false,
  comments: false,
  nestedComments: false,
  feed: false,
  sitemap: false,
  genericWeb: false,
  mock: false,
  publicMode: true,
  officialApiPlanned: false,
  realModeAvailable: true,
  realModeEnabled: true,
  requiresCredentials: false,
};

export const thePaperAdapter = {
  id: 'the-paper',
  name: 'The Paper / 澎湃新闻',
  displayName: 'The Paper / 澎湃新闻',
  mode: 'public_safe',
  selectableForReal: true,
  supportedTasks: [TASK_DETAIL],
  safetyStatus: {
    publicWebOnly: true,
    noLogin: true,
    noCookies: true,
    noCaptchaBypass: true,
    noProxyRotation: true,
    noPrivateNetworkAccess: true,
    notes: ['Article public content extraction only.'],
  },
  capabilities: thePaperCapabilities,
  matchUrl,
  extractContent: (url, context) => extractThePaperContent(url, context),
};
