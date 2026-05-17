import { sanitizeText } from '../utils/text.mjs';
import { fetchHtml, DEFAULT_MAX_BYTES } from '../core/fetcher.mjs';
import { normalizeAndValidateUrl } from '../core/security.mjs';
import { loadSiteProfile } from '../parser/profile-loader.mjs';
import { extractArticleContentV2 } from '../parser/content-extractor-v2.mjs';

const PUBLIC_NEWS_CONTENT_LIMIT = 12000;

export function matchPublicNewsHost(rawUrl, hosts = []) {
  try {
    const parsed = new URL(normalizeAndValidateUrl(rawUrl));
    const host = parsed.hostname.toLowerCase();
    return hosts.some((candidate) => host === candidate || host.endsWith(`.${candidate}`));
  } catch {
    return false;
  }
}

function normalizeWarnings(article = {}) {
  const warnings = article.extraction?.warnings || article.metadata?.warnings || [];
  return Array.isArray(warnings) ? warnings : [];
}

export async function extractPublicNewsArticle(url, config = {}, context = {}) {
  const args = context.args || context;
  const fetchHtmlImpl = context.fetchHtml || fetchHtml;
  const safeUrl = normalizeAndValidateUrl(url);
  const profile = context.profile && typeof context.profile === 'object'
    ? context.profile
    : await loadSiteProfile(config.profilePath);

  const fetched = await fetchHtmlImpl(safeUrl, {
    timeoutMs: args?.requestTimeoutMs,
    retries: 2,
    retryDelayMs: args?.commentRetryDelayMs || 800,
    maxBytes: Number.isFinite(context.maxBytes) ? context.maxBytes : DEFAULT_MAX_BYTES,
    userAgent: args?.userAgent,
    requestUserAgent: args?.userAgent,
  });

  if (!fetched.ok) {
    return {
      source: config.id,
      kind: 'web',
      url: safeUrl,
      finalUrl: safeUrl,
      title: '',
      text: '',
      author: '',
      publishedAt: '',
      status: fetched.status,
      statusText: fetched.statusText,
      chars: 0,
      quality: 0,
      metadata: {
        engine: 'fetch_failed',
        profileSite: config.profileSite,
        profileVersion: profile?.version || 1,
        matchedSelectors: {},
        missingFields: ['title', 'content'],
        publicMode: true,
        safety: config.safety,
      },
      warnings: [],
      success: false,
      error: `Fetch failed: ${fetched.statusText || fetched.error || 'unknown'}`,
    };
  }

  const finalUrl = fetched.finalUrl || safeUrl;
  const sourceHtml = fetched.body || fetched.raw || '';
  const article = extractArticleContentV2(sourceHtml, {
    url: safeUrl,
    finalUrl,
    profile,
  });
  const text = sanitizeText(article.text || '').slice(0, PUBLIC_NEWS_CONTENT_LIMIT);
  const warnings = normalizeWarnings(article);
  const extraction = article.extraction || {};
  const quality = Number.isFinite(Number(extraction.quality)) ? Number(extraction.quality) : 0;

  return {
    source: config.id,
    kind: 'web',
    url: safeUrl,
    finalUrl,
    title: sanitizeText(article.title || ''),
    text,
    author: sanitizeText(article.author || ''),
    publishedAt: sanitizeText(article.published_at || ''),
    updatedAt: sanitizeText(article.updated_at || ''),
    description: sanitizeText(article.description || ''),
    canonicalUrl: article.canonical_url || '',
    images: Array.isArray(article.images) ? article.images : [],
    links: Array.isArray(article.links) ? article.links : [],
    status: fetched.status,
    statusText: fetched.statusText,
    chars: text.length,
    quality,
    metadata: {
      engine: extraction.method || 'fallback',
      profileSite: profile?.site || config.profileSite,
      profileVersion: Number(profile?.version) || 1,
      matchedSelectors: extraction.matched_selectors || {},
      missingFields: extraction.missing_fields || [],
      description: sanitizeText(article.description || ''),
      canonicalUrl: article.canonical_url || '',
      language: article.language || '',
      images: Array.isArray(article.images) ? article.images : [],
      links: Array.isArray(article.links) ? article.links : [],
      extractionV2: {
        method: extraction.method || 'fallback',
        quality,
        contentChars: extraction.content_chars || text.length,
        paragraphCount: extraction.paragraph_count || 0,
        boilerplateRemoved: extraction.boilerplate_removed !== false,
        warnings,
      },
      structuredData: article.metadata?.structured_data || {},
      publicMode: true,
      requiresCredentials: false,
      safety: config.safety,
    },
    warnings,
    success: true,
    error: null,
  };
}

export function createPublicNewsCapabilities() {
  return {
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
}

export function createPublicNewsSafety(notes = []) {
  return {
    publicWebOnly: true,
    noLogin: true,
    noCookies: true,
    noCaptchaBypass: true,
    noProxyRotation: true,
    noPrivateNetworkAccess: true,
    notes,
  };
}
