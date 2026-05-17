import { sanitizeText } from '../utils/text.mjs';

const ARTICLE_TYPES = new Set(['article', 'newsarticle', 'blogposting']);

function decodeAttr(value) {
  return sanitizeText(String(value ?? ''));
}

function parseAttributes(rawText = '') {
  const attrs = {};
  const text = String(rawText || '');
  const attrRe = /\b([a-zA-Z0-9:_-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>`]+)))?/g;
  for (const match of text.matchAll(attrRe)) {
    const name = String(match[1] || '').toLowerCase();
    if (!name) {
      continue;
    }
    attrs[name] = decodeAttr(match[2] ?? match[3] ?? match[4] ?? '');
  }
  return attrs;
}

function getFirst(value) {
  if (Array.isArray(value)) {
    return value.map(getFirst).find((entry) => entry) || '';
  }
  if (value && typeof value === 'object') {
    return value.url || value['@id'] || value.name || '';
  }
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
}

function getAuthor(value) {
  if (Array.isArray(value)) {
    return value.map(getAuthor).filter(Boolean).join(', ');
  }
  if (value && typeof value === 'object') {
    return value.name || value.url || value['@id'] || '';
  }
  return typeof value === 'string' ? value : '';
}

function getJsonLdType(node) {
  const type = node?.['@type'];
  const values = Array.isArray(type) ? type : [type];
  return values.map((entry) => String(entry || '').toLowerCase());
}

function flattenJsonLd(value, out = []) {
  if (Array.isArray(value)) {
    for (const item of value) {
      flattenJsonLd(item, out);
    }
    return out;
  }
  if (!value || typeof value !== 'object') {
    return out;
  }
  out.push(value);
  if (Array.isArray(value['@graph'])) {
    flattenJsonLd(value['@graph'], out);
  }
  return out;
}

function parseJsonLdBlocks(html) {
  const blocks = [];
  const warnings = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  for (const match of String(html || '').matchAll(re)) {
    const attrs = parseAttributes(match[1]);
    if (!String(attrs.type || '').toLowerCase().includes('ld+json')) {
      continue;
    }
    const rawJson = String(match[2] || '').trim();
    if (!rawJson) {
      continue;
    }
    try {
      const parsed = JSON.parse(rawJson);
      blocks.push({ parsed, raw: rawJson });
    } catch (error) {
      warnings.push(`Malformed JSON-LD ignored: ${error?.message || 'parse failed'}.`);
    }
  }
  return { blocks, warnings };
}

function scoreStructuredNode(node) {
  const types = getJsonLdType(node);
  let score = 0;
  if (types.includes('newsarticle')) score += 5;
  if (types.includes('article')) score += 4;
  if (types.includes('blogposting')) score += 4;
  if (node.headline || node.name) score += 1;
  if (node.articleBody || node.text) score += 1;
  if (node.datePublished) score += 1;
  return score;
}

function selectArticleNode(blocks) {
  const candidates = [];
  for (const block of blocks) {
    for (const node of flattenJsonLd(block.parsed)) {
      const types = getJsonLdType(node);
      if (types.some((type) => ARTICLE_TYPES.has(type))) {
        candidates.push(node);
      }
    }
  }
  candidates.sort((left, right) => scoreStructuredNode(right) - scoreStructuredNode(left));
  return candidates[0] || null;
}

function collectMeta(html) {
  const meta = {};
  const links = {};
  const htmlMatch = String(html || '').match(/<html\b([^>]*)>/i);
  const language = htmlMatch ? parseAttributes(htmlMatch[1]).lang || '' : '';

  for (const match of String(html || '').matchAll(/<meta\b([^>]*)>/gi)) {
    const attrs = parseAttributes(match[1]);
    const key = String(attrs.property || attrs.name || '').toLowerCase();
    if (!key || !attrs.content) {
      continue;
    }
    meta[key] = attrs.content;
  }

  for (const match of String(html || '').matchAll(/<link\b([^>]*)>/gi)) {
    const attrs = parseAttributes(match[1]);
    const rels = String(attrs.rel || '').toLowerCase().split(/\s+/).filter(Boolean);
    if (rels.includes('canonical') && attrs.href) {
      links.canonical = attrs.href;
    }
  }

  return { meta, links, language };
}

function structuredArticleFromNode(node) {
  if (!node) {
    return {};
  }
  return {
    title: sanitizeText(node.headline || node.name || ''),
    description: sanitizeText(node.description || ''),
    text: sanitizeText(node.articleBody || node.text || ''),
    author: sanitizeText(getAuthor(node.author || node.creator || node.publisher)),
    published_at: sanitizeText(node.datePublished || node.dateCreated || ''),
    updated_at: sanitizeText(node.dateModified || ''),
    canonical_url: sanitizeText(getFirst(node.mainEntityOfPage || node.url || node['@id'])),
    images: [getFirst(node.image || node.thumbnailUrl)].filter(Boolean),
  };
}

function structuredArticleFromMeta(meta, links, language) {
  return {
    title: sanitizeText(meta['og:title'] || meta['twitter:title'] || meta.title || ''),
    description: sanitizeText(meta['og:description'] || meta['twitter:description'] || meta.description || ''),
    text: '',
    author: sanitizeText(meta['article:author'] || meta.author || ''),
    published_at: sanitizeText(meta['article:published_time'] || ''),
    updated_at: sanitizeText(meta['article:modified_time'] || ''),
    language: sanitizeText(language || ''),
    canonical_url: sanitizeText(links.canonical || meta['og:url'] || ''),
    images: [meta['og:image'] || meta['twitter:image'] || ''].filter(Boolean),
  };
}

export function extractStructuredData(html = {}) {
  const rawHtml = String(html || '');
  const { blocks, warnings } = parseJsonLdBlocks(rawHtml);
  const articleNode = selectArticleNode(blocks);
  const { meta, links, language } = collectMeta(rawHtml);
  const jsonLdArticle = structuredArticleFromNode(articleNode);
  const metaArticle = structuredArticleFromMeta(meta, links, language);

  return {
    article: {
      ...metaArticle,
      ...Object.fromEntries(Object.entries(jsonLdArticle).filter(([, value]) => {
        if (Array.isArray(value)) return value.length > 0;
        return Boolean(value);
      })),
      language: jsonLdArticle.language || metaArticle.language || '',
      canonical_url: jsonLdArticle.canonical_url || metaArticle.canonical_url || '',
      images: [...new Set([...(jsonLdArticle.images || []), ...(metaArticle.images || [])])],
    },
    metadata: {
      structured_data: {
        json_ld: blocks.map((block) => block.parsed),
        selected_json_ld_type: articleNode ? getJsonLdType(articleNode).join(',') : '',
        opengraph: Object.fromEntries(Object.entries(meta).filter(([key]) => key.startsWith('og:'))),
        twitter: Object.fromEntries(Object.entries(meta).filter(([key]) => key.startsWith('twitter:'))),
        meta,
        canonical: links.canonical || '',
        language,
        warnings,
      },
    },
    warnings,
  };
}

export const extract_structured_data = extractStructuredData;
