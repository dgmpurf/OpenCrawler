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
import { extractArticleContentV2 } from '../parser/content-extractor-v2.mjs';
import { TASK_DETAIL, TASK_GENERIC_WEB } from './task-types.mjs';
import { createWarning } from '../core/warnings.mjs';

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

function emitObservability(observability, type, input = {}) {
  if (!observability || typeof observability.emit !== 'function') {
    return null;
  }
  try {
    return observability.emit({
      type,
      ...input,
    });
  } catch {
    return null;
  }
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
  const observability = context.observability || args?.observability || null;
  const runId = context.runId || context.run_id || args?.runId || args?.run_id || '';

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
    useCache: args?.useCache === true,
    cacheTtlSeconds: args?.cacheTtlSeconds,
    observability,
    runId,
    adapterId: 'generic-web',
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

  emitObservability(observability, 'extraction_started', {
    run_id: runId,
    adapter_id: 'generic-web',
    url,
    level: 'info',
    message: 'Article extraction started.',
  });
  const v2Article = extractArticleContentV2(sourceHtml, {
    url,
    finalUrl: fetched.finalUrl || url,
    profile,
    skeleton: finalSkeleton,
  });
  const extractionWarnings = [];
  if (v2Article.extraction.quality < PROFILE_MIN_SCORE) {
    extractionWarnings.push(createWarning('low_quality_extraction', {
      url,
      quality: v2Article.extraction.quality,
      grade: v2Article.metadata.extraction_quality?.grade || 'failed',
    }));
  }
  if (templateDetection.changed) {
    extractionWarnings.push(createWarning('template_changed', {
      url,
      severity: templateDetection.severity,
      confidence: templateDetection.confidence,
      reasons: templateDetection.reasons || [],
    }));
  }
  emitObservability(observability, 'extraction_finished', {
    run_id: runId,
    adapter_id: 'generic-web',
    url,
    level: extractionWarnings.length ? 'warning' : 'info',
    message: 'Article extraction finished.',
    metadata: {
      quality: v2Article.extraction.quality,
      method: v2Article.extraction.method,
      warnings: extractionWarnings,
    },
  });
  const shouldUseV2 =
    v2Article.extraction.quality >= quality ||
    (!extracted.text && v2Article.text) ||
    (v2Article.text && extracted.text && v2Article.text.length > extracted.text.length * 1.15);

  if (shouldUseV2) {
    extracted = {
      ...extracted,
      title: v2Article.title || extracted.title,
      text: v2Article.text || extracted.text,
      author: v2Article.author || extracted.author,
      publishedAt: v2Article.published_at || extracted.publishedAt,
      description: v2Article.description || extracted.description,
      images: v2Article.images || extracted.images,
      links: v2Article.links || extracted.links,
      extraction: {
        ...(extracted.extraction || {}),
        matchedSelectors: v2Article.extraction.matched_selectors || extracted.extraction?.matchedSelectors || {},
        missingFields: v2Article.extraction.missing_fields || extracted.extraction?.missingFields || [],
        contentLength: v2Article.extraction.content_chars,
        paragraphCount: v2Article.extraction.paragraph_count,
      },
    };
    quality = v2Article.extraction.quality;
    extractionEngine = v2Article.extraction.method;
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
      extractionV2: {
        method: v2Article.extraction.method,
        quality: v2Article.extraction.quality,
        grade: v2Article.metadata.extraction_quality?.grade || 'failed',
        reasons: v2Article.metadata.extraction_quality?.reasons || [],
        contentChars: v2Article.extraction.content_chars,
        paragraphCount: v2Article.extraction.paragraph_count,
        boilerplateRemoved: v2Article.extraction.boilerplate_removed,
      },
      structuredData: v2Article.metadata.structured_data || {},
      canonicalUrl: v2Article.canonical_url || '',
      language: v2Article.language || '',
      cache: fetched.metadata?.cache || {
        hit: false,
        key: '',
        expires_at: '',
        stored: false,
      },
      warnings: extractionWarnings,
    },
    warnings: extractionWarnings,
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
  feed: true,
  sitemap: true,
  genericWeb: true,
  mock: false,
  publicMode: true,
  officialApiPlanned: false,
  realModeAvailable: true,
  realModeEnabled: true,
  requiresCredentials: false,
};

export const genericWebAdapter = {
  id: 'generic-web',
  name: 'Generic Web',
  displayName: 'Generic Web',
  mode: 'public_safe',
  selectableForReal: true,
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
