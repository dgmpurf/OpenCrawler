import { normalizeAndValidateUrl } from '../core/security.mjs';
import { fetchHtml } from '../core/fetcher.mjs';
import { extractArticleByProfile, extractLinks, normalizeExtractedArticle } from './selector-engine.mjs';
import { extractStructuredData } from './structured-data.mjs';
import { extractReadableContent } from './readability-extractor.mjs';
import { cleanBoilerplate } from './boilerplate-cleaner.mjs';
import { scoreArticleExtraction } from './extraction-quality.mjs';
import { normalizeExtractedArticleV2 } from './extracted-article.mjs';
import { extractUniversalBySkeleton, universalQualityScore } from './universal-parser.mjs';
import { sanitizeText } from '../utils/text.mjs';

function firstText(...values) {
  for (const value of values) {
    const text = sanitizeText(value || '');
    if (text) {
      return text;
    }
  }
  return '';
}

function toContentBlocks(text) {
  return sanitizeText(text)
    .split(/\n{2,}|\r?\n/)
    .map((line) => sanitizeText(line))
    .filter(Boolean)
    .map((line, index) => ({ type: 'paragraph', text: line, index }));
}

function selectorToV2(profileResult) {
  const normalized = normalizeExtractedArticle(profileResult);
  return {
    title: normalized.title,
    description: normalized.description,
    text: normalized.text,
    author: normalized.author,
    published_at: normalized.publishedAt,
    images: normalized.images,
    links: normalized.links,
    content_blocks: toContentBlocks(normalized.text),
    extraction: {
      method: 'selector_profile',
      quality: 0,
      matched_selectors: normalized.extraction.matchedSelectors || {},
      missing_fields: normalized.extraction.missingFields || [],
      content_chars: normalized.text.length,
      paragraph_count: normalized.extraction.paragraphCount || 0,
      boilerplate_removed: false,
    },
  };
}

function universalToV2(universalResult, score) {
  const text = sanitizeText(universalResult.content || '');
  return {
    title: sanitizeText(universalResult.title || ''),
    text,
    author: sanitizeText(universalResult.author || ''),
    published_at: sanitizeText(universalResult.publishedAt || ''),
    content_blocks: toContentBlocks(text),
    extraction: {
      method: 'fallback',
      quality: score,
      matched_selectors: {},
      missing_fields: [],
      content_chars: text.length,
      paragraph_count: toContentBlocks(text).length,
      boilerplate_removed: false,
    },
  };
}

function plainTextArticle(html) {
  const text = sanitizeText(html || '');
  return {
    text,
    content_blocks: toContentBlocks(text),
    extraction: {
      method: 'plain_text',
      quality: 0,
      matched_selectors: {},
      missing_fields: ['title'],
      content_chars: text.length,
      paragraph_count: toContentBlocks(text).length,
      boilerplate_removed: false,
    },
  };
}

function chooseArticleText(...values) {
  const candidates = values
    .map((value) => sanitizeText(value || ''))
    .filter(Boolean);
  if (candidates.length === 0) {
    return '';
  }
  return candidates.reduce((best, current) => (current.length > best.length ? current : best), candidates[0]);
}

export function extractArticleContentV2(html = '', options = {}) {
  const sourceHtml = String(html || '');
  const finalUrl = options.finalUrl || options.final_url || options.url || '';
  const structured = extractStructuredData(sourceHtml);
  const profileResult = options.profile ? selectorToV2(extractArticleByProfile(sourceHtml, options.profile, finalUrl)) : {};
  const readable = extractReadableContent(sourceHtml);
  const readabilityArticle = {
    text: readable.text,
    content_blocks: readable.content_blocks,
    extraction: {
      method: 'readability',
      quality: readable.score,
      matched_selectors: {},
      missing_fields: [],
      warnings: [],
      content_chars: readable.text.length,
      paragraph_count: readable.paragraph_count,
      boilerplate_removed: false,
    },
  };

  const universalArticle = options.skeleton
    ? universalToV2(
        extractUniversalBySkeleton(sourceHtml, options.skeleton),
        universalQualityScore(extractUniversalBySkeleton(sourceHtml, options.skeleton)),
      )
    : {};
  const plain = plainTextArticle(sourceHtml);
  const text = chooseArticleText(profileResult.text, readabilityArticle.text, universalArticle.text) || plain.text;
  const cleaner = cleanBoilerplate(text);
  const hasJsonLdArticle = Boolean(structured.metadata.structured_data.selected_json_ld_type);
  const hasStructuredMeta = Boolean(structured.article?.title || structured.article?.description || structured.article?.canonical_url);
  const baseMethod = hasJsonLdArticle
    ? 'json_ld'
    : hasStructuredMeta
      ? 'opengraph'
      : profileResult.text
        ? 'selector_profile'
        : readabilityArticle.text
          ? 'readability'
          : universalArticle.text
            ? 'fallback'
            : 'plain_text';
  const contentBlocks = cleaner.text === text ? toContentBlocks(text) : toContentBlocks(cleaner.text);

  const article = normalizeExtractedArticleV2({
    url: options.url || '',
    final_url: finalUrl,
    title: firstText(structured.article.title, profileResult.title, universalArticle.title),
    description: firstText(structured.article.description, profileResult.description),
    text: cleaner.text,
    author: firstText(structured.article.author, profileResult.author, universalArticle.author),
    published_at: firstText(structured.article.published_at, profileResult.published_at, universalArticle.published_at),
    updated_at: structured.article.updated_at || '',
    language: structured.article.language || '',
    canonical_url: structured.article.canonical_url || '',
    images: [...new Set([...(structured.article.images || []), ...(profileResult.images || [])])],
    links: [...new Set([...(profileResult.links || []), ...extractLinks(sourceHtml, finalUrl)])],
    content_blocks: contentBlocks,
    metadata: {
      ...structured.metadata,
      extraction_methods: ['json_ld', 'opengraph', 'selector_profile', 'readability', 'fallback', 'plain_text'],
      readability: {
        score: readable.score,
        paragraph_count: readable.paragraph_count,
      },
      boilerplate: {
        removed_count: cleaner.removed_count,
        warnings: cleaner.warnings,
      },
    },
    extraction: {
      method: baseMethod,
      quality: 0,
      matched_selectors: profileResult.extraction?.matched_selectors || {},
      missing_fields: profileResult.extraction?.missing_fields || [],
      warnings: [...structured.warnings, ...cleaner.warnings],
      content_chars: cleaner.text.length,
      paragraph_count: contentBlocks.filter((block) => block.type !== 'heading').length,
      boilerplate_removed: cleaner.removed_count > 0,
    },
  });

  const score = scoreArticleExtraction(article);
  article.extraction.quality = score.quality;
  article.metadata.extraction_quality = score;
  article.metadata.structured_data = structured.metadata.structured_data;
  return article;
}

export async function previewExtractArticle(input = {}, context = {}) {
  const useLiveFetch = input.use_live_fetch === true || input.useLiveFetch === true;
  const url = typeof input.url === 'string' ? input.url.trim() : '';
  let html = typeof input.html === 'string' ? input.html : '';
  let finalUrl = url;

  if (useLiveFetch) {
    const safeUrl = normalizeAndValidateUrl(url);
    const fetcher = typeof context.fetcher === 'function' ? context.fetcher : fetchHtml;
    const fetched = await fetcher(safeUrl, {
      timeoutMs: context.timeoutMs || 10000,
      maxBytes: context.maxBytes || 2 * 1024 * 1024,
    });
    if (!fetched.ok) {
      return {
        ok: false,
        error: fetched.error || fetched.statusText || 'Fetch failed.',
      };
    }
    html = fetched.body || fetched.raw || '';
    finalUrl = fetched.finalUrl || safeUrl;
  }

  if (!html) {
    return {
      ok: false,
      error: 'Field "html" is required when use_live_fetch is false.',
    };
  }

  return {
    ok: true,
    article: extractArticleContentV2(html, {
      url,
      finalUrl,
      profile: context.profile,
      skeleton: context.skeleton,
    }),
  };
}

export const extract_article_content_v2 = extractArticleContentV2;
export const preview_extract_article = previewExtractArticle;
