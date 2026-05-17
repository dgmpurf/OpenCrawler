const DEFAULT_MAX_FEED_ITEMS = 100;
const DEFAULT_MAX_SITEMAP_ITEMS = 500;
const FEED_PREVIEW_LENGTH = 500;

function normalizeText(value) {
  if (value == null) {
    return '';
  }
  return String(value)
    .replace(/<!\[CDATA\[(.*?)\]\]>/gs, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeSingleLine(value) {
  return normalizeText(value).slice(0, FEED_PREVIEW_LENGTH);
}

function parsePositiveInteger(value, fallback, max) {
  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }
  if (max && parsed > max) {
    return max;
  }
  return parsed;
}

function parseDate(value) {
  const normalized = normalizeText(value);
  if (!normalized) {
    return '';
  }
  const parsed = Date.parse(normalized);
  if (!Number.isFinite(parsed)) {
    return '';
  }
  return new Date(parsed).toISOString();
}

function collectTagBlocks(xml, tagName, max) {
  const pattern = new RegExp(`<(?:(?:[\\w-]+:)?${tagName})\\b[^>]*>[\\s\\S]*?<\\/(?:(?:[\\w-]+:)?${tagName})>`, 'gi');
  const matches = String(xml || '').match(pattern) || [];
  if (!max || matches.length <= max) {
    return matches;
  }
  return matches.slice(0, max);
}

function firstMatch(xml, tagName, fallback = '') {
  const pattern = new RegExp(`<(?:(?:[\\w-]+:)?${tagName})[^>]*>([\\s\\S]*?)<\\/(?:(?:[\\w-]+:)?${tagName})>`, 'i');
  const matched = String(xml || '').match(pattern);
  if (!matched) {
    return fallback;
  }
  return normalizeSingleLine(matched[1]);
}

function firstAttribute(xml, tagName, attrName, fallback = '') {
  const pattern = new RegExp(
    `<(?:(?:[\\w-]+:)?${tagName})\\b[^>]*\\b${attrName}=(\"([^\"]*)\"|'([^']*)'|([^\\s>"']+))[^>]*>`,
    'i',
  );
  const matched = String(xml || '').match(pattern);
  if (!matched) {
    return fallback;
  }
  return String(matched[2] || matched[3] || matched[4] || '').trim();
}

function pickFeedUrl(block, source) {
  const linkTags = collectTagBlocks(block, 'link');
  for (const tag of linkTags) {
    const rel = firstAttribute(tag, 'link', 'rel', '').toLowerCase();
    const href = firstAttribute(tag, 'link', 'href', '');
    if (!href) {
      continue;
    }
    if (source === 'atom') {
      if (!rel || rel === 'alternate' || rel === 'self') {
        return href;
      }
      continue;
    }
    if (!rel || rel === 'alternate') {
      return href;
    }
  }

  const direct = firstMatch(block, 'link', '');
  if (direct) {
    return direct;
  }
  return firstMatch(block, 'guid', '') || firstMatch(block, 'id', '') || '';
}

function buildAuthor(rawBlock) {
  const direct = firstMatch(rawBlock, 'author', '');
  if (direct) {
    return direct;
  }
  const authorNode = collectTagBlocks(rawBlock, 'author')[0] || '';
  const name = firstMatch(authorNode, 'name', '');
  if (name) {
    return name;
  }
  return firstMatch(rawBlock, 'dc:creator', '') || firstMatch(rawBlock, 'creator', '');
}

function normalizeFeedEntry(block, source) {
  return {
    url: normalizeText(pickFeedUrl(block, source)),
    title: normalizeSingleLine(firstMatch(block, 'title', '')),
    summary:
      firstMatch(block, 'description', '') ||
      firstMatch(block, 'summary', '') ||
      firstMatch(block, 'content', ''),
    published_at: source === 'atom' ? parseDate(firstMatch(block, 'published', '')) : parseDate(firstMatch(block, 'pubDate', '')),
    updated_at: source === 'atom' ? parseDate(firstMatch(block, 'updated', '')) : parseDate(firstMatch(block, 'lastBuildDate', '')),
    author: normalizeSingleLine(buildAuthor(block)),
    source,
    raw: {
      block,
      source,
    },
  };
}

function parseFeedBlocks(xml, source, maxItems) {
  const blocks = (source === 'atom' ? collectTagBlocks(xml, 'entry', maxItems) : collectTagBlocks(xml, 'item', maxItems));
  const warnings = [];
  if (!String(xml || '').trim()) {
    warnings.push(`No ${source} payload found.`);
    return { blocks: [], warnings };
  }
  if (!blocks.length) {
    warnings.push(`No ${source} entries found.`);
  }
  return { blocks, warnings };
}

function parseSitemapNodeRows(xml, nodeName, maxEntries) {
  const rows = collectTagBlocks(xml, nodeName, maxEntries);
  const warnings = [];
  const entries = [];

  if (!String(xml || '').trim()) {
    warnings.push('No sitemap payload found.');
    return { entries, warnings };
  }

  for (const row of rows) {
    const loc = firstMatch(row, 'loc', '');
    if (!loc) {
      warnings.push('Skipping sitemap record without loc.');
      continue;
    }
    entries.push({
      url: loc,
      lastmod: firstMatch(row, 'lastmod', ''),
      changefreq: firstMatch(row, 'changefreq', ''),
      priority: firstMatch(row, 'priority', ''),
      raw: {
        node: row,
      },
    });
  }

  if (!entries.length) {
    warnings.push(`No ${nodeName} entries found.`);
  }
  return { entries, warnings };
}

function toPriority(value) {
  if (value == null) {
    return null;
  }
  const text = String(value).trim();
  const number = Number.parseFloat(text);
  if (!Number.isFinite(number)) {
    return null;
  }
  const clamped = Math.max(0, Math.min(1, number));
  return Number.parseFloat(clamped.toFixed(4));
}

function normalizeFeedWarnings(items, maxItems, source, warnings) {
  const deduped = [...new Set(warnings)];
  if (items.length === 0 && maxItems > 0) {
    deduped.push(`No ${source} items found.`);
  }
  return deduped;
}

function buildFeedMetadata(itemCount, source, warnings) {
  return {
    source,
    parsedType: source,
    rawNodeCount: itemCount,
    warnings,
  };
}

function buildSitemapMetadata(entryCount, parsedType, warnings) {
  return {
    source: 'sitemap',
    parsedType,
    rawNodeCount: entryCount,
    warnings,
  };
}

export function normalizeFeedItem(item = {}, source = 'rss') {
  return {
    url: typeof item.url === 'string' ? item.url.trim() : '',
    title: normalizeSingleLine(item.title || ''),
    summary: normalizeSingleLine(item.summary || ''),
    published_at: parseDate(item.published_at || item.pubDate || ''),
    updated_at: parseDate(item.updated_at || ''),
    author: normalizeSingleLine(item.author || ''),
    source,
    raw: item.raw && typeof item.raw === 'object' ? item.raw : {},
  };
}

export function parseRssFeed(content = '', options = {}) {
  const text = String(content || '');
  const maxItems = parsePositiveInteger(options.max_items ?? options.maxItems, DEFAULT_MAX_FEED_ITEMS, 1000);
  const { blocks, warnings } = parseFeedBlocks(text, 'rss', maxItems);
  const items = [];

  for (const block of blocks) {
    const normalized = normalizeFeedItem(normalizeFeedEntry(block, 'rss'), 'rss');
    if (normalized.url) {
      items.push(normalized);
    }
  }

  return {
    items: items.slice(0, maxItems),
    warnings: normalizeFeedWarnings(items, maxItems, 'rss', warnings),
    source: 'rss',
    metadata: buildFeedMetadata(items.length, 'rss', warnings),
  };
}

export function parseAtomFeed(content = '', options = {}) {
  const text = String(content || '');
  const maxItems = parsePositiveInteger(options.max_items ?? options.maxItems, DEFAULT_MAX_FEED_ITEMS, 1000);
  const { blocks, warnings } = parseFeedBlocks(text, 'atom', maxItems);
  const items = [];

  for (const block of blocks) {
    const normalized = normalizeFeedItem(normalizeFeedEntry(block, 'atom'), 'atom');
    if (normalized.url) {
      items.push(normalized);
    }
  }

  return {
    items: items.slice(0, maxItems),
    warnings: normalizeFeedWarnings(items, maxItems, 'atom', warnings),
    source: 'atom',
    metadata: buildFeedMetadata(items.length, 'atom', warnings),
  };
}

export function normalizeSitemapEntry(entry = {}, source = 'sitemap') {
  return {
    url: typeof entry.url === 'string' ? entry.url.trim() : '',
    lastmod: parseDate(entry.lastmod || ''),
    changefreq: typeof entry.changefreq === 'string' ? entry.changefreq.trim().toLowerCase() : '',
    priority: toPriority(entry.priority),
    source,
    raw: entry.raw && typeof entry.raw === 'object' ? entry.raw : {},
  };
}

export function parseSitemapUrlset(content = '', options = {}) {
  const text = String(content || '');
  const maxItems = parsePositiveInteger(options.max_items ?? options.maxItems, DEFAULT_MAX_SITEMAP_ITEMS, 1000);
  const { entries: raw, warnings } = parseSitemapNodeRows(text, 'url', maxItems);
  const parsed = raw.map((entry) => normalizeSitemapEntry(entry, 'sitemap'));
  return {
    entries: parsed,
    warnings,
    source: 'sitemap',
    metadata: buildSitemapMetadata(parsed.length, 'urlset', warnings),
  };
}

export function parseSitemapIndex(content = '', options = {}) {
  const text = String(content || '');
  const maxItems = parsePositiveInteger(options.max_items ?? options.maxItems, DEFAULT_MAX_SITEMAP_ITEMS, 1000);
  const { entries: raw, warnings } = parseSitemapNodeRows(text, 'sitemap', maxItems);
  const parsed = raw.map((entry) => normalizeSitemapEntry(entry, 'sitemapindex'));
  return {
    entries: parsed,
    warnings,
    source: 'sitemapindex',
    metadata: buildSitemapMetadata(parsed.length, 'sitemapindex', warnings),
  };
}

export const normalize_feed_item = normalizeFeedItem;
export const parse_rss_feed = parseRssFeed;
export const parse_atom_feed = parseAtomFeed;
export const parse_sitemap_urlset = parseSitemapUrlset;
export const parse_sitemap_index = parseSitemapIndex;
export const normalize_sitemap_entry = normalizeSitemapEntry;
