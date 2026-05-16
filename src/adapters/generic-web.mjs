import { sanitizeText } from '../utils/text.mjs';
import { requestUniversalHtml } from '../core/fetcher.mjs';
import {
  extractUniversalBySkeleton,
  coerceSkeleton,
  DEFAULT_UNIVERSAL_SKELETON,
  getUrlSkeletonKey,
  universalQualityScore,
} from '../parser/universal-parser.mjs';
import { inferSkeletonByDeepSeek } from '../parser/template-repair-deepseek.mjs';
import { normalizeAndValidateUrl } from '../core/security.mjs';
import { bilibiliAdapter } from './bilibili.mjs';
import { redditAdapter } from './reddit.mjs';
import { weiboAdapter } from './weibo.mjs';
import { buildPageSignature, detectTemplateChange } from '../parser/change-detector.mjs';
import { getSignature, updateSignature } from '../parser/signature-store.mjs';
import { extractArticleByProfile, normalizeExtractedArticle } from '../parser/selector-engine.mjs';
import { loadDefaultProfile } from '../parser/profile-loader.mjs';
import { TASK_DETAIL, TASK_GENERIC_WEB } from './task-types.mjs';

const GENERIC_CONTENT_LIMIT = 12000;
const DEEPSEEK_API_URL = (process.env.DEEPSEEK_BASE_URL ?? 'https://api.deepseek.com/v1/chat/completions').replace(/\/$/, '');
const DEEPSEEK_MODEL = process.env.DEEPSEEK_MODEL ?? 'deepseek-chat';
const UNIVERSAL_MIN_SCORE = Number(process.env.UNIVERSAL_MIN_SCORE ?? '0.55');
const PROFILE_MIN_SCORE = Number(process.env.GENERIC_PROFILE_MIN_SCORE ?? '0.40');
const TEMPLATE_REPAIRED_SKELETON_THRESHOLD = 1000;

function buildSignatureKey(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return `${parsed.hostname.replace(/^www\./, '')}`;
  } catch {
    return rawUrl;
  }
}

function profileExtractionScore(profileResult, fallbackScore = 0) {
  const title = typeof profileResult.title === 'string' ? profileResult.title.trim() : '';
  const text = typeof profileResult.text === 'string' ? profileResult.text.trim() : '';
  const extractedCount = Object.values(profileResult.extraction?.matchedSelectors || {}).length;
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

function profileToSignature(profileResult) {
  return buildPageSignature(profileResult);
}

export function matchUrl(rawUrl) {
  try {
    const normalized = normalizeAndValidateUrl(rawUrl);
    const parsed = new URL(normalized);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return false;
    }

    return !(
      bilibiliAdapter.matchUrl(normalized) ||
      redditAdapter.matchUrl(normalized) ||
      weiboAdapter.matchUrl(normalized)
    );
  } catch {
    return false;
  }
}

async function improveSkeletonByDeepSeek(rawUrl, sourceHtml, finalSkeleton) {
  const sample = sanitizeText(sourceHtml).slice(0, 8000);
  if (!sample) {
    return finalSkeleton;
  }

  const inferred = await inferSkeletonByDeepSeek(rawUrl, sample, {
    apiKey: process.env.DEEPSEEK_API_KEY,
    apiUrl: DEEPSEEK_API_URL,
    model: DEEPSEEK_MODEL,
  });

  if (!inferred) {
    return finalSkeleton;
  }

  return coerceSkeleton({
    titlePatterns: [...inferred.titlePatterns, ...finalSkeleton.titlePatterns],
    contentPatterns: [...inferred.contentPatterns, ...finalSkeleton.contentPatterns],
    authorPatterns: [...inferred.authorPatterns, ...finalSkeleton.authorPatterns],
    publishedPatterns: [...inferred.publishedPatterns, ...finalSkeleton.publishedPatterns],
    score: inferred.score,
  });
}

export async function extractGenericContent(url, context = {}) {
  const args = context.args || context;
  const catalog = context.catalog;
  const touchedSkeletons = context.touchedSkeletons;
  const signatureStore = context.signatureStore;
  const touchedSignatures = context.touchedSignatures;
  const requestTimeoutMs = args?.requestTimeoutMs;
  const useDeepSeekFallback =
    context.useDeepSeekFallback === false || args?.useDeepSeekFallback === false ? false : true;
  const apiKey = context.deepseekApiKey || process.env.DEEPSEEK_API_KEY;
  const signatureKey = context.signatureKey ?? buildSignatureKey(url);
  const selectorProfile = context.profile && typeof context.profile === 'object' ? context.profile : null;
  const profile = selectorProfile || (await loadDefaultProfile());

  const skeletonKey = getUrlSkeletonKey(url);
  if (!skeletonKey) {
    return {
      source: 'generic-web',
      kind: 'web',
      url,
      finalUrl: url,
      title: '',
      text: '',
      author: '',
      publishedAt: '',
      status: 0,
      chars: 0,
      quality: 0,
      metadata: {
        profileSite: 'generic',
        profileVersion: profile?.version ?? 1,
        matchedSelectors: {},
        missingFields: ['title', 'content'],
        templateChanged: false,
        templateConfidence: 0,
        templateReasons: ['invalid URL key'],
        templateSeverity: 'high',
      },
      success: false,
      error: `Invalid URL for universal extraction: ${url}`,
    };
  }

  const key = `host:${skeletonKey}`;
  const existing = (catalog?.entries?.[key] && typeof catalog.entries[key] === 'object'
    ? catalog.entries[key]
    : null) || {};

  const finalSkeleton = coerceSkeleton({
    titlePatterns: [...(Array.isArray(existing.titlePatterns) ? existing.titlePatterns : []), ...DEFAULT_UNIVERSAL_SKELETON.titlePatterns],
    contentPatterns: [
      ...(Array.isArray(existing.contentPatterns) ? existing.contentPatterns : []),
      ...DEFAULT_UNIVERSAL_SKELETON.contentPatterns,
    ],
    authorPatterns: [
      ...(Array.isArray(existing.authorPatterns) ? existing.authorPatterns : []),
      ...DEFAULT_UNIVERSAL_SKELETON.authorPatterns,
    ],
    publishedPatterns: [
      ...(Array.isArray(existing.publishedPatterns) ? existing.publishedPatterns : []),
      ...DEFAULT_UNIVERSAL_SKELETON.publishedPatterns,
    ],
    score: Number.isFinite(Number(existing.score)) ? Number(existing.score) : DEFAULT_UNIVERSAL_SKELETON.score,
  });

  const fetched = await requestUniversalHtml(url, {
    userAgent: args?.userAgent,
    requestUserAgent: args?.userAgent,
    timeoutMs: requestTimeoutMs,
    retries: 2,
    retryDelayMs: args?.commentRetryDelayMs || 600,
  });

  if (!fetched.ok) {
    return {
      source: 'generic-web',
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
        profileSite: 'generic',
        profileVersion: profile?.version ?? 1,
        matchedSelectors: {},
        missingFields: ['title', 'content'],
        templateChanged: false,
        templateConfidence: 0,
        templateReasons: ['fetch failed'],
        templateSeverity: 'high',
      },
      success: false,
      error: `Universal fetch failed: ${fetched.statusText || fetched.error || 'unknown'}`,
    };
  }

  const sourceHtml = fetched.raw || '';
  const profileResult = extractArticleByProfile(sourceHtml, profile, fetched.finalUrl || url);
  const profileScore = profileExtractionScore(profileResult);
  const baseline = signatureStore && signatureKey ? getSignature(signatureStore, signatureKey) : null;
  const templateDetection = detectTemplateChange(profileResult, baseline);

  let extracted = profileResult;
  let quality = profileScore;
  let extractionEngine = 'selector-profile';
  let skeletonSource = null;
  const sourceProfile = profileResult.extraction?.profileSite || 'generic';
  const profileVersion = Number.isFinite(Number(profileResult.extraction?.profileVersion))
    ? Number(profileResult.extraction.profileVersion)
    : Number.isFinite(Number(profile?.version))
      ? Number(profile.version)
      : 1;

  if (profileScore < PROFILE_MIN_SCORE) {
    const universalResult = extractUniversalBySkeleton(sourceHtml, finalSkeleton);
    const fallbackQuality = universalQualityScore({ title: universalResult.title, content: universalResult.content });
    if (fallbackQuality > quality) {
      extracted = {
        ...extracted,
        title: sanitizeText(universalResult.title || extracted.title),
        text: sanitizeText(universalResult.content || extracted.text).slice(0, TEMPLATE_REPAIRED_SKELETON_THRESHOLD),
        author: sanitizeText(universalResult.author || extracted.author),
        publishedAt: sanitizeText(universalResult.publishedAt || extracted.publishedAt),
        extraction: {
          ...(extracted.extraction || {}),
          matchedSelectors: {},
          missingFields: [],
          contentLength: sanitizeText(universalResult.content || '').length,
          paragraphCount:
            sanitizeText(universalResult.content || '')
              .split(/\r?\n+/)
              .filter((line) => line.trim())
              .length,
        },
      };
      quality = Math.max(quality, fallbackQuality);
      extractionEngine = 'universal';
      skeletonSource = 'cache';
    }

    const shouldImprove =
      (useDeepSeekFallback && apiKey && Number.isFinite(UNIVERSAL_MIN_SCORE) && quality < UNIVERSAL_MIN_SCORE) ||
      !extracted.text ||
      !extracted.title;

    if (shouldImprove) {
      try {
        const repaired = await improveSkeletonByDeepSeek(url, sourceHtml, finalSkeleton);
        if (repaired) {
          const repairedResult = extractUniversalBySkeleton(sourceHtml, repaired);
          const repairedQuality = universalQualityScore({ title: repairedResult.title, content: repairedResult.content });
          if (repairedQuality >= quality) {
            extracted = {
              ...extracted,
              title: sanitizeText(repairedResult.title || extracted.title),
              text: sanitizeText(repairedResult.content || extracted.text).slice(
                0,
                TEMPLATE_REPAIRED_SKELETON_THRESHOLD,
              ),
              author: sanitizeText(repairedResult.author || extracted.author),
              publishedAt: sanitizeText(repairedResult.publishedAt || extracted.publishedAt),
              extraction: {
                ...(extracted.extraction || {}),
                matchedSelectors: {},
                missingFields: [],
                contentLength: sanitizeText(repairedResult.content || '').length,
                paragraphCount:
                  sanitizeText(repairedResult.content || '')
                    .split(/\r?\n+/)
                    .filter((line) => line.trim())
                    .length,
              },
            };
            quality = repairedQuality;
            extractionEngine = 'universal';
            skeletonSource = 'deepseek';
          }
        }
      } catch (error) {
        extracted = {
          ...extracted,
          error: error?.message || String(error),
        };
      }
    }
  }

  const normalized = normalizeExtractedArticle(extracted);
  const finalText = normalizeTextLength(normalized.text, GENERIC_CONTENT_LIMIT);

  const shouldPersistSignature =
    signatureStore && signatureKey && quality >= PROFILE_MIN_SCORE && templateDetection.severity !== 'high';
  if (shouldPersistSignature) {
    const nextSignature = profileToSignature(normalized);
    const result = updateSignature(signatureStore, signatureKey, nextSignature);
    if (result.updated && touchedSignatures) {
      touchedSignatures.add(signatureKey);
    }
  }

  return {
    source: 'generic-web',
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
      engine: extractionEngine,
      profileSite: sourceProfile,
      profileVersion,
      matchedSelectors: normalized.extraction.matchedSelectors || {},
      missingFields: normalized.extraction.missingFields || [],
      templateChanged: Boolean(templateDetection.changed),
      templateConfidence: templateDetection.confidence,
      templateReasons: templateDetection.reasons || [],
      templateSeverity: templateDetection.severity || 'low',
      skeletonKey: key,
      skeletonSource: skeletonSource || (quality < PROFILE_MIN_SCORE ? 'cache' : null),
      author: normalized.author,
      publishedAt: normalized.publishedAt,
      description: normalized.description,
    },
    success: true,
    error: normalized.error || null,
    signature: templateDetection.currentSignature,
  };
}

function normalizeTextLength(rawText, maxChars) {
  if (typeof rawText !== 'string') {
    return '';
  }
  return sanitizeText(rawText).slice(0, maxChars);
}

const genericWebCapabilities = {
  search: false,
  detail: true,
  creator: false,
  comments: false,
  nestedComments: false,
  feed: false,
  sitemap: false,
  genericWeb: true,
  mock: false,
  publicMode: true,
  officialApiPlanned: false,
  realModeAvailable: false,
  realModeEnabled: false,
  requiresCredentials: false,
};

export const genericWebAdapter = {
  id: 'generic-web',
  name: 'Generic Web',
  displayName: 'Generic Web',
  mode: 'public',
  supportedTasks: [TASK_GENERIC_WEB, TASK_DETAIL],
  safetyStatus: {
    publicWebOnly: true,
    noLogin: true,
    noCookies: true,
    noCaptchaBypass: true,
    noProxyRotation: true,
    noPrivateNetworkAccess: true,
    notes: ['Public HTTP/HTML content extraction only.'],
  },
  capabilities: genericWebCapabilities,
  matchUrl,
  extractContent: (url, context) => extractGenericContent(url, context),
};
