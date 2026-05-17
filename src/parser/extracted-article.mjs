import { sanitizeText } from '../utils/text.mjs';

const METHODS = new Set([
  'json_ld',
  'opengraph',
  'selector_profile',
  'readability',
  'plain_text',
  'fallback',
]);

function toText(value) {
  return sanitizeText(String(value ?? ''));
}

function toStringArray(value) {
  if (!Array.isArray(value)) {
    return [];
  }
  const out = [];
  const seen = new Set();
  for (const item of value) {
    const normalized = typeof item === 'string' ? item.trim() : '';
    if (!normalized || seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    out.push(normalized);
  }
  return out;
}

function toContentBlocks(value) {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((block, index) => ({
      type: toText(block?.type || 'paragraph') || 'paragraph',
      text: toText(block?.text || ''),
      index: Number.isFinite(Number(block?.index)) ? Number(block.index) : index,
    }))
    .filter((block) => block.text);
}

function countParagraphs(text, blocks) {
  if (Array.isArray(blocks) && blocks.length) {
    return blocks.filter((block) => block.text && block.type !== 'heading').length;
  }
  return toText(text)
    .split(/\n{2,}|\r?\n/)
    .filter((line) => line.trim().length > 0).length;
}

function clampQuality(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return 0;
  }
  return Math.max(0, Math.min(1, number));
}

export function normalizeExtractedArticleV2(input = {}) {
  const contentBlocks = toContentBlocks(input.content_blocks || input.contentBlocks || []);
  const text = toText(input.text || contentBlocks.map((block) => block.text).join('\n\n'));
  const extraction = input.extraction && typeof input.extraction === 'object' ? input.extraction : {};
  const method = METHODS.has(extraction.method) ? extraction.method : 'fallback';
  const paragraphCount = Number.isFinite(Number(extraction.paragraph_count ?? extraction.paragraphCount))
    ? Number(extraction.paragraph_count ?? extraction.paragraphCount)
    : countParagraphs(text, contentBlocks);

  return {
    url: typeof input.url === 'string' ? input.url.trim() : '',
    final_url: typeof input.final_url === 'string' ? input.final_url.trim() : typeof input.finalUrl === 'string' ? input.finalUrl.trim() : '',
    title: toText(input.title || ''),
    description: toText(input.description || ''),
    text,
    author: toText(input.author || ''),
    published_at: toText(input.published_at || input.publishedAt || ''),
    updated_at: toText(input.updated_at || input.updatedAt || ''),
    language: toText(input.language || ''),
    canonical_url: typeof input.canonical_url === 'string' ? input.canonical_url.trim() : typeof input.canonicalUrl === 'string' ? input.canonicalUrl.trim() : '',
    images: toStringArray(input.images || []),
    links: toStringArray(input.links || []),
    content_blocks: contentBlocks,
    metadata: input.metadata && typeof input.metadata === 'object' ? input.metadata : {},
    extraction: {
      method,
      quality: clampQuality(extraction.quality),
      matched_selectors:
        extraction.matched_selectors && typeof extraction.matched_selectors === 'object'
          ? extraction.matched_selectors
          : extraction.matchedSelectors && typeof extraction.matchedSelectors === 'object'
            ? extraction.matchedSelectors
            : {},
      missing_fields: Array.isArray(extraction.missing_fields)
        ? [...new Set(extraction.missing_fields.filter((item) => typeof item === 'string'))]
        : Array.isArray(extraction.missingFields)
          ? [...new Set(extraction.missingFields.filter((item) => typeof item === 'string'))]
          : [],
      warnings: Array.isArray(extraction.warnings)
        ? [...new Set(extraction.warnings.filter((item) => typeof item === 'string'))]
        : [],
      content_chars: Number.isFinite(Number(extraction.content_chars ?? extraction.contentChars))
        ? Number(extraction.content_chars ?? extraction.contentChars)
        : text.length,
      paragraph_count: paragraphCount,
      boilerplate_removed: extraction.boilerplate_removed === false ? false : true,
    },
  };
}

export function toLegacyContentFields(article = {}) {
  const normalized = normalizeExtractedArticleV2(article);
  return {
    title: normalized.title,
    text: normalized.text,
    author: normalized.author,
    publishedAt: normalized.published_at,
    description: normalized.description,
    images: normalized.images,
    links: normalized.links,
  };
}

export const normalize_extracted_article_v2 = normalizeExtractedArticleV2;
