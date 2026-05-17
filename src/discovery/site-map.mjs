import { getRobotsUrl } from '../core/robots.mjs';
import { normalizeAndValidateUrl } from '../core/security.mjs';
import { fetchHtml } from '../core/fetcher.mjs';

const DEFAULT_MAX_DISCOVERY_URLS = 50;
const DEFAULT_MAX_DISCOVERY_BYTES = 2 * 1024 * 1024;
const HTML_LINK_RE = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
const LINK_TAG_RE = /<link\b([^>]*)>/gi;
const META_TAG_RE = /<meta\b([^>]*)>/gi;
const ATTRIBUTE_RE = /([a-z0-9:_-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'`<>]+)))?/gi;

function parseBool(value, fallback = false) {
  if (value === true || value === false) {
    return value;
  }
  if (typeof value === 'string') {
    return ['1', 'true', 'yes', 'on'].includes(value.trim().toLowerCase());
  }
  return fallback;
}

function parseIntLike(value, fallback, max) {
  const parsed = Number.parseInt(String(value ?? ''), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }
  if (max && parsed > max) {
    return max;
  }
  return parsed;
}

function stripText(value) {
  return String(value || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
}

function parseAttributes(rawText = '') {
  const attrs = {};
  const text = String(rawText || '');
  for (const match of text.matchAll(ATTRIBUTE_RE)) {
    const key = String(match[1] || '').toLowerCase();
    if (!key) {
      continue;
    }
    attrs[key] = (match[2] || match[3] || match[4] || '').trim();
  }
  return attrs;
}

function originOf(url) {
  try {
    const parsed = new URL(url);
    return `${parsed.protocol}//${parsed.hostname}`.toLowerCase();
  } catch {
    return '';
  }
}

function isSameOrigin(candidateUrl, baseUrl) {
  if (!candidateUrl || !baseUrl) {
    return false;
  }
  return originOf(candidateUrl) === originOf(baseUrl);
}

function normalizeDiscoveryCandidate(rawUrl, baseUrl) {
  const candidate = String(rawUrl || '').trim();
  if (!candidate) {
    return null;
  }

  const normalizedBase = normalizeAndValidateUrl(baseUrl || '');
  try {
    const mergedUrl = new URL(candidate, normalizedBase);
    return normalizeAndValidateUrl(mergedUrl.href);
  } catch {
    return null;
  }
}

function buildDiscoveryItem(rawUrl, source, baseUrl, includeExternal, title = '') {
  let normalized;
  try {
    normalized = normalizeDiscoveryCandidate(rawUrl, baseUrl);
    if (!normalized) {
      return null;
    }
  } catch {
    return null;
  }

  const type = classifyDiscoveredUrl(normalized, { baseUrl });
  if (type === 'external' && !includeExternal) {
    return null;
  }

  return {
    url: normalized,
    type,
    source,
    depth: 0,
    title: String(title || '').trim(),
  };
}

function dedupeByUrl(items) {
  const seen = new Set();
  const out = [];
  for (const item of items) {
    if (!item?.url) {
      continue;
    }
    if (seen.has(item.url)) {
      continue;
    }
    seen.add(item.url);
    out.push(item);
  }
  return out;
}

export function classifyDiscoveredUrl(url, context = {}) {
  const baseUrl = context.baseUrl;
  let parsed;
  try {
    parsed = new URL(String(url));
  } catch {
    return 'unknown';
  }

  const path = (parsed.pathname || '/').toLowerCase();
  const typeFromPath =
    /\/sitemap(\.xml)?($|[/?#])/i.test(path) || path.includes('/sitemap')
      ? 'sitemap'
      : /\/feed(\/|$)|\/rss(|\/)|\?.*feed=1/i.test(path + parsed.search)
        ? 'feed'
        : /(\/tag\/|\/tags\/|\/topic\/|\/topics\/)/i.test(path)
          ? 'tag_page'
          : /(\/author\/|\/user\/|\/profile\/|\/u\/)/i.test(path)
            ? 'author_page'
            : /\.(png|jpe?g|gif|webp|mp4|m4v|mov|webm|mp3)$/.test(path)
              ? 'media_page'
              : /\/(list|archive|category|page)\b/i.test(path)
                ? 'list_page'
    : /\/p\/|\/(news|article|post|story)\//i.test(path) || /\/[\w-]+\.(?:s?html)$/i.test(path) || /\/\d{5,}\.html$/i.test(path)
                  ? 'article'
                  : 'unknown';

  if (!baseUrl) {
    return typeFromPath;
  }

  return isSameOrigin(url, baseUrl) ? typeFromPath : 'external';
}

export function normalizeDiscoveredUrl(url, context = {}) {
  return normalizeDiscoveryCandidate(String(url || ''), context.baseUrl || context.base_url || '');
}

export async function discoverSitemapUrls(seedUrl, options = {}) {
  const {
    sitemapText = null,
    maxUrls = DEFAULT_MAX_DISCOVERY_URLS,
    includeExternal = false,
    baseUrl = seedUrl,
    fetcher = fetchHtml,
    maxBytes = DEFAULT_MAX_DISCOVERY_BYTES,
    sameDomainOnly = false,
  } = options;

  const safeSeed = normalizeAndValidateUrl(seedUrl);
  let hasExplicitSitemapSuffix = false;
  try {
    const parsedSeedUrl = new URL(safeSeed);
    const lowerPath = parsedSeedUrl.pathname.toLowerCase();
    hasExplicitSitemapSuffix = lowerPath.endsWith('.xml') && lowerPath.includes('sitemap');
  } catch {
    hasExplicitSitemapSuffix = false;
  }
  const sitemapRequestUrl = hasExplicitSitemapSuffix
    ? safeSeed
    : `${safeSeed.replace(/\/?$/, '/') }sitemap.xml`;
  const response = sitemapText != null
    ? { ok: true, body: String(sitemapText), finalUrl: safeSeed }
    : await fetcher(sitemapRequestUrl, { maxBytes });
  if (!response?.ok || !response.body) {
    return [];
  }

  const text = String(response.body || '');
  const matches = text.match(/<loc>\s*([^<]+?)\s*<\/loc>/gi) || [];
  const items = [];

  for (const match of matches) {
    const raw = match.replace(/<\/?loc>/gi, '').trim();
    if (!raw) {
      continue;
    }
    const item = buildDiscoveryItem(raw, 'sitemap', baseUrl, includeExternal);
    if (!item) {
      continue;
    }
    item.type = 'sitemap';
    if (!sameDomainOnly || isSameOrigin(item.url, baseUrl)) {
      items.push(item);
    }
    if (items.length >= maxUrls) {
      break;
    }
  }

  return dedupeByUrl(items);
}

export function discoverRssUrls(url, options = {}) {
  const {
    html = '',
    maxUrls = DEFAULT_MAX_DISCOVERY_URLS,
    includeFeeds = true,
    includeExternal = false,
    baseUrl = url,
  } = options;

  if (!includeFeeds) {
    return [];
  }

  const rawHtml = String(html || '');
  const links = [];
  for (const match of rawHtml.matchAll(LINK_TAG_RE)) {
    const attrs = parseAttributes(match[1]);
    const rel = String(attrs.rel || '').toLowerCase();
    const typeAttr = String(attrs.type || '').toLowerCase();
    const isFeed =
      rel.includes('alternate') &&
      (typeAttr.includes('rss') || typeAttr.includes('atom') || typeAttr.includes('application/xml'));
    if (!isFeed) {
      continue;
    }
    const candidate = attrs.href;
    if (!candidate) {
      continue;
    }
    const item = buildDiscoveryItem(candidate, 'html_rss', baseUrl, includeExternal, String(attrs.title || ''));
    if (!item) {
      continue;
    }
    item.type = 'feed';
    links.push(item);
    if (links.length >= maxUrls) {
      break;
    }
  }

  return dedupeByUrl(links);
}

export function discoverHtmlLinks(url, options = {}) {
  const {
    html = '',
    includeCanonical = true,
    includeOpenGraph = true,
    includeAnchors = true,
    includeExternal = false,
    maxUrls = DEFAULT_MAX_DISCOVERY_URLS,
    baseUrl = url,
  } = options;

  const rawHtml = String(html || '');
  const items = [];

  if (includeAnchors) {
    for (const match of rawHtml.matchAll(HTML_LINK_RE)) {
      const attrs = parseAttributes(match[1]);
      const href = attrs.href;
      if (!href) {
        continue;
      }
      const title = stripText(match[2] || attrs.title || '');
      const item = buildDiscoveryItem(href, 'html_link', baseUrl, includeExternal, title);
      if (item) {
        items.push(item);
      }
      if (items.length >= maxUrls) {
        return dedupeByUrl(items);
      }
    }
  }

  if (items.length < maxUrls && includeCanonical) {
    for (const match of rawHtml.matchAll(LINK_TAG_RE)) {
      const attrs = parseAttributes(match[1]);
      const rel = String(attrs.rel || '').toLowerCase().split(/\s+/);
      if (!rel.includes('canonical')) {
        continue;
      }
      const href = attrs.href;
      if (!href) {
        continue;
      }
      const item = buildDiscoveryItem(href, 'canonical', baseUrl, includeExternal, 'Canonical URL');
      if (item) {
        items.push(item);
      }
      if (items.length >= maxUrls) {
        return dedupeByUrl(items);
      }
    }
  }

  if (items.length < maxUrls && includeOpenGraph) {
    for (const match of rawHtml.matchAll(META_TAG_RE)) {
      const attrs = parseAttributes(match[1]);
      const key = String(attrs.property || attrs.name || '').toLowerCase();
      if (key !== 'og:url') {
        continue;
      }
      const href = attrs.content;
      if (!href) {
        continue;
      }
      const item = buildDiscoveryItem(href, 'opengraph', baseUrl, includeExternal, 'OpenGraph URL');
      if (item) {
        items.push(item);
      }
      if (items.length >= maxUrls) {
        break;
      }
    }
  }

  return dedupeByUrl(items);
}

function extractSitemapsFromRobots(text) {
  const lines = String(text || '').split(/\r?\n/);
  const items = [];
  for (const line of lines) {
    const m = line.match(/^\s*sitemap:\s*(.+)$/i);
    if (m) {
      const value = (m[1] || '').trim();
      if (value) {
        items.push(value);
      }
    }
  }
  return items;
}

function collectMetadataCounts(items) {
  const counts = {
    total: 0,
    article: 0,
    feed: 0,
    sitemap: 0,
    external: 0,
  };
  for (const item of items) {
    counts.total += 1;
    if (item.type === 'article') counts.article += 1;
    if (item.type === 'feed') counts.feed += 1;
    if (item.type === 'sitemap') counts.sitemap += 1;
    if (item.type === 'external') counts.external += 1;
  }
  return counts;
}

export async function discoverMapPage(seedUrl, options = {}) {
  const {
    maxUrls = DEFAULT_MAX_DISCOVERY_URLS,
    includeExternal = false,
    includeFeeds = true,
    includeSitemaps = true,
    sameDomainOnly = false,
    fetcher = fetchHtml,
    maxBytes = DEFAULT_MAX_DISCOVERY_BYTES,
  } = options;

  const normalizedSeed = normalizeAndValidateUrl(seedUrl);
  const metadata = {
    sitemap_checked: false,
    rss_checked: false,
    robots_checked: false,
  };

  const pageResult = await fetcher(normalizedSeed, { maxBytes });
  const finalUrl = normalizeAndValidateUrl(pageResult.finalUrl || normalizedSeed);
  const html = pageResult.ok ? String(pageResult.body || '') : '';

  const discovered = [];
  discovered.push(...discoverHtmlLinks(finalUrl, {
    html,
    baseUrl: finalUrl,
    includeExternal,
    maxUrls,
  }));

  if (includeFeeds) {
    metadata.rss_checked = true;
    discovered.push(...discoverRssUrls(finalUrl, {
      html,
      includeFeeds,
      baseUrl: finalUrl,
      includeExternal,
      maxUrls,
    }));
  }

  if (includeSitemaps) {
    metadata.sitemap_checked = true;
    metadata.robots_checked = false;

    const robotsUrl = getRobotsUrl(finalUrl);
    const robotsResult = await fetcher(robotsUrl, { maxBytes });
    if (robotsResult.ok && robotsResult.body) {
      metadata.robots_checked = true;
      const mapEntries = extractSitemapsFromRobots(robotsResult.body);
      for (const sitemapCandidate of mapEntries) {
        const sitemapItems = await discoverSitemapUrls(sitemapCandidate, {
          baseUrl: finalUrl,
          includeExternal,
          sameDomainOnly,
          maxUrls,
          fetcher,
          maxBytes,
        });
        discovered.push(...sitemapItems);
        if (discovered.length >= maxUrls) {
          break;
        }
      }
    }

    const discoveredSitemap = await discoverSitemapUrls(`${normalizedSeed.replace(/\/?$/, '/') }sitemap.xml`, {
      baseUrl: finalUrl,
      includeExternal,
      sameDomainOnly,
      maxUrls,
      fetcher,
      maxBytes,
    });
    discovered.push(...discoveredSitemap);
  }

  let result = dedupeByUrl(discovered);
  if (sameDomainOnly) {
    result = result.filter((item) => item.type !== 'external' && isSameOrigin(item.url, finalUrl));
  }
  if (!includeExternal) {
    result = result.filter((item) => item.type !== 'external');
  }
  result = result.slice(0, parseIntLike(maxUrls, DEFAULT_MAX_DISCOVERY_URLS, 1000));

  return {
    url: normalizedSeed,
    finalUrl,
    discovered: result,
    counts: collectMetadataCounts(result),
    metadata,
  };
}

export function generateCrawlSeeds(discoveryResult, options = {}) {
  const records = Array.isArray(discoveryResult?.discovered) ? discoveryResult.discovered : [];
  const includeTypes = new Set(Array.isArray(options.include_types) ? options.include_types : []);
  const excludeTypes = new Set(Array.isArray(options.exclude_types) ? options.exclude_types : []);
  const includeExternal = parseBool(options.include_external, false);
  const maxUrls = parseIntLike(options.max_urls, DEFAULT_MAX_DISCOVERY_URLS, 1000);
  const sameDomainOnly = parseBool(options.same_domain_only, false);
  const baseUrl = options.base_url || discoveryResult?.finalUrl || discoveryResult?.url;

  const seeds = [];
  for (const item of records) {
    const type = item.type || classifyDiscoveredUrl(item.url, { baseUrl });
    if (!item?.url) {
      continue;
    }
    if (includeTypes.size > 0 && !includeTypes.has(type)) {
      continue;
    }
    if (excludeTypes.size > 0 && excludeTypes.has(type)) {
      continue;
    }
    if (!includeExternal && type === 'external') {
      continue;
    }
    if (sameDomainOnly && type === 'external') {
      continue;
    }
    seeds.push(item.url);
    if (seeds.length >= maxUrls) {
      break;
    }
  }

  return seeds;
}

export const discover_sitemap_urls = discoverSitemapUrls;
export const discover_rss_urls = discoverRssUrls;
export const discover_html_links = discoverHtmlLinks;
export const classify_discovered_url = classifyDiscoveredUrl;
export const normalize_discovered_url = normalizeDiscoveredUrl;
export const discover_map_page = discoverMapPage;
export const generate_crawl_seeds = generateCrawlSeeds;
