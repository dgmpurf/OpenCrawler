import { classifyDiscoveredUrl, normalizeDiscoveredUrl } from './site-map.mjs';
import { dedupeSeeds } from '../core/dedup.mjs';

const DEFAULT_MAX_DISCOVERED_URLS = 500;
const DEFAULT_MAX_CRAWL_URLS = 100;
const MAX_DISCOVERED_URLS = 500;
const MAX_CRAWL_URLS = 100;

const SAFE_SOURCE_PRIORITY = {
  sitemap: 0,
  html_rss: 0,
  rss: 0,
  article: 1,
  feed: 1,
  opengraph: 2,
  canonical: 2,
  html_link: 2,
  list_page: 3,
  tag_page: 3,
  author_page: 3,
  media_page: 4,
  external: 5,
  unknown: 5,
};

const TYPE_PRIORITY = {
  sitemap: 0,
  article: 1,
  feed: 1,
  media_page: 4,
  list_page: 3,
  tag_page: 3,
  author_page: 3,
  external: 5,
  unknown: 5,
};

function parseBoolean(value, fallback = false) {
  if (value === true || value === false) {
    return value;
  }
  if (typeof value === 'string') {
    return ['1', 'true', 'yes', 'on'].includes(value.trim().toLowerCase());
  }
  return fallback;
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

function parseTypeList(raw) {
  if (!Array.isArray(raw)) {
    return [];
  }

  const list = [];
  for (const item of raw) {
    if (typeof item === 'string') {
      const normalized = item.trim();
      if (normalized) {
        list.push(normalized);
      }
    }
  }
  return list;
}

function toTypeSet(raw = []) {
  return new Set(Array.isArray(raw) ? raw : []);
}

function defaultOptions(options = {}) {
  return {
    includeTypes: parseTypeList(options.include_types || options.includeTypes),
    excludeTypes: parseTypeList(options.exclude_types || options.excludeTypes),
    includeExternal: parseBoolean(options.include_external, false),
    sameDomainOnly: parseBoolean(options.same_domain_only, true),
    includeUnknown: parseBoolean(options.include_unknown, false),
    maxDiscoveredUrls: parsePositiveInteger(
      options.max_discovered_urls ?? options.maxDiscoveredUrls,
      DEFAULT_MAX_DISCOVERED_URLS,
      MAX_DISCOVERED_URLS,
    ),
    maxCrawlUrls: parsePositiveInteger(
      options.max_crawl_urls ?? options.maxCrawlUrls,
      DEFAULT_MAX_CRAWL_URLS,
      MAX_CRAWL_URLS,
    ),
    baseUrl: typeof options.base_url === 'string' && options.base_url.trim() ? options.base_url : options.baseUrl || '',
  };
}

function isAllowedByFilters(type, options, includeTypeSet, excludeTypeSet, baseUrl) {
  if (type === 'external' && !options.includeExternal) {
    return false;
  }
  if (options.sameDomainOnly && type === 'external') {
    return false;
  }
  if (!options.includeUnknown && type === 'unknown') {
    return false;
  }
  if (includeTypeSet.size > 0 && !includeTypeSet.has(type)) {
    return false;
  }
  if (excludeTypeSet.size > 0 && excludeTypeSet.has(type)) {
    return false;
  }

  return true;
}

function toSeedRecord(item, index, baseUrl, options) {
  const normalizedUrl = normalizeDiscoveredUrl(item.url, { baseUrl });
  if (!normalizedUrl) {
    return null;
  }

  const source = item.source || 'discovered';
  const type = item.type || classifyDiscoveredUrl(normalizedUrl, { baseUrl });
  if (!isAllowedByFilters(type, options, toTypeSet(options.includeTypes), toTypeSet(options.excludeTypes), baseUrl)) {
    return null;
  }

  return {
    url: normalizedUrl,
    type,
    source,
    priority: getSeedPriority({
      type,
      source,
      index,
    }),
    depth: Number.isFinite(item.depth) && item.depth >= 0 ? item.depth : 0,
    title: String(item.title || ''),
    metadata: {
      baseUrl,
      discoveryIndex: index,
      title: String(item.title || ''),
      discoveredAt: new Date().toISOString(),
      rawType: item.type || null,
      rawSource: item.source || null,
    },
  };
}

function getSeedPriority(input) {
  const typePriority = TYPE_PRIORITY[input.type] ?? 6;
  const sourcePriority = SAFE_SOURCE_PRIORITY[input.source] ?? 6;
  return typePriority * 10 + sourcePriority;
}

export function prioritizeDiscoveredUrls(records = []) {
  return [...records]
    .map((item, index) => ({ ...item, _index: index }))
    .sort((left, right) => {
      if (left.priority !== right.priority) {
        return left.priority - right.priority;
      }
      return left._index - right._index;
    })
    .map(({ _index, ...rest }) => rest);
}

export function dedupeCrawlSeeds(records = []) {
  return dedupeSeeds(records);
}

export function filterDiscoveredUrls(records = [], options = {}, context = {}) {
  const opts = context.options || options;
  const includeTypeSet = toTypeSet(opts.includeTypes);
  const excludeTypeSet = toTypeSet(opts.excludeTypes);

  const out = [];
  const seen = new Set();
  for (const item of records) {
    if (!item || !item.url) {
      continue;
    }

    if (out.length >= opts.maxDiscoveredUrls) {
      break;
    }

    const seed = toSeedRecord(item, out.length, opts.baseUrl || context.baseUrl, opts);
    if (!seed) {
      continue;
    }
    if (seen.has(seed.url)) {
      continue;
    }
    seen.add(seed.url);
    out.push(seed);
  }
  return out;
}

export function buildCrawlSeedsFromDiscovery(discoveryResult = {}, options = {}) {
  const opts = defaultOptions(options);
  const discovered = Array.isArray(discoveryResult?.discovered) ? discoveryResult.discovered : [];
  const filtered = filterDiscoveredUrls(discovered, opts);
  const prioritized = prioritizeDiscoveredUrls(filtered);
  const deduped = dedupeCrawlSeeds(prioritized);

  return deduped
    .filter((record) => record.url)
    .slice(0, opts.maxCrawlUrls);
}

export const build_crawl_seeds_from_discovery = buildCrawlSeedsFromDiscovery;
export const prioritize_discovered_urls = prioritizeDiscoveredUrls;
export const filter_discovered_urls = filterDiscoveredUrls;
export const dedupe_crawl_seeds = dedupeCrawlSeeds;
