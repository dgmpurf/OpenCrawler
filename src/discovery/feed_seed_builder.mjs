import { normalizeAndValidateUrl } from '../core/security.mjs';
import { classifyDiscoveredUrl, normalizeDiscoveredUrl } from './site-map.mjs';

const DEFAULT_MAX_ITEMS = 100;
const MAX_ITEMS = 500;

const ARTICLE_PATH_PATTERNS = [
  /\/(news|article|post|story)\b/i,
  /\/(blog|feature)\//i,
];

const SEED_SOURCE_PRIORITY = {
  feed: 0,
  rss: 1,
  atom: 1,
  sitemap: 2,
  html_rss: 2,
  html_link: 3,
  canonical: 4,
  opengraph: 4,
  unknown: 9,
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

function toList(value) {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .filter((item) => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean);
}

function normalizeOptions(raw = {}) {
  return {
    includeTypes: toList(raw.include_types || raw.includeTypes),
    excludeTypes: toList(raw.exclude_types || raw.excludeTypes),
    includePatterns: toList(raw.include_patterns || raw.includePatterns),
    excludePatterns: toList(raw.exclude_patterns || raw.excludePatterns),
    sameDomainOnly: parseBoolean(raw.same_domain_only ?? raw.sameDomainOnly, true),
    baseUrl: typeof raw.base_url === 'string' && raw.base_url ? raw.base_url : raw.baseUrl || '',
    maxItems: parsePositiveInteger(raw.max_items ?? raw.maxItems, DEFAULT_MAX_ITEMS, MAX_ITEMS),
    maxItemsCap: parsePositiveInteger(raw.max_items ?? raw.maxItems, DEFAULT_MAX_ITEMS, MAX_ITEMS),
  };
}

function matchesTextPatterns(text, patterns = []) {
  if (!patterns.length) {
    return true;
  }
  const source = String(text || '').toLowerCase();
  return patterns.some((pattern) => source.includes(pattern.toLowerCase()));
}

function isAllowedByType(recordType, options, includeSet, excludeSet) {
  if (includeSet.size > 0 && !includeSet.has(recordType)) {
    return false;
  }
  if (excludeSet.size > 0 && excludeSet.has(recordType)) {
    return false;
  }
  return true;
}

function isArticleLike(url) {
  try {
    const parsed = new URL(url);
    return ARTICLE_PATH_PATTERNS.some((pattern) => pattern.test(parsed.pathname || ''));
  } catch {
    return false;
  }
}

export function scoreFeedSeed(item = {}, options = {}) {
  const score = (() => {
    let value = 160;
    if (item.type === 'article') {
      value -= 40;
    }
    if ((item.title || '').trim()) {
      value -= 25;
    }
    if ((item.published_at || '').trim()) {
      value -= 30;
    } else if ((item.updated_at || '').trim()) {
      value -= 20;
    }
    if ((item.summary || '').trim()) {
      value -= 10;
    }
    if (options && options.publishedBoost && item.published_at) {
      const diff = Date.now() - Date.parse(item.published_at);
      if (Number.isFinite(diff)) {
        const days = diff / (1000 * 60 * 60 * 24);
        value -= days > 30 ? 10 : 0;
      }
    }
    return Math.max(0, value);
  })();
  return score;
}

export function scoreSitemapSeed(item = {}, options = {}) {
  const pathScore = isArticleLike(item.url) ? -30 : 10;
  let value = 200 + pathScore;

  if ((item.lastmod || '').trim()) {
    const parsed = Date.parse(item.lastmod);
    if (Number.isFinite(parsed)) {
      const ageDays = (Date.now() - parsed) / (1000 * 60 * 60 * 24);
      if (ageDays <= 2) {
        value -= 50;
      } else if (ageDays <= 7) {
        value -= 25;
      } else if (ageDays <= 30) {
        value -= 10;
      } else {
        value += 5;
      }
    }
  }

  if (item.changefreq === 'daily') {
    value -= 10;
  }
  if (item.changefreq === 'hourly') {
    value -= 15;
  }
  if (item.priority != null && item.priority >= 0.8) {
    value -= 20;
  }

  return Math.max(0, value);
}

function makeSeedRecord(item, index, type, source, options = {}) {
  const normalizedUrl = normalizeDiscoveredUrl(item.url, { baseUrl: options.baseUrl });
  if (!normalizedUrl) {
    return null;
  }

  const recordType = type || item.type || classifyDiscoveredUrl(normalizedUrl, { baseUrl: options.baseUrl });
  if (!isAllowedByType(recordType, options, options.includeSet, options.excludeSet)) {
    return null;
  }

  if (options.sameDomainOnly && item.type === 'external') {
    return null;
  }

  const targetText = `${item.url} ${item.title || ''}`;
  if (!matchesTextPatterns(targetText, options.includePatterns)) {
    return null;
  }
  if (options.excludePatterns.length > 0 && matchesTextPatterns(targetText, options.excludePatterns)) {
    return null;
  }

  const priority = options.scoreCalculator(item, { ...options, index }) ?? 200;
  return {
    url: normalizedUrl,
    type: recordType,
    source,
    priority,
    depth: Number.isFinite(item.depth) && item.depth >= 0 ? item.depth : 0,
    title: String(item.title || ''),
    metadata: {
      baseUrl: options.baseUrl,
      discoveredAt: new Date().toISOString(),
      feed: item.source || source,
      publishedAt: item.published_at || item.updated_at || '',
      lastmod: item.lastmod || '',
      rawType: item.source || source,
    },
  };
}

function prepareOptions(raw = {}) {
  const options = normalizeOptions(raw);
  return {
    ...options,
    includeSet: new Set(options.includeTypes),
    excludeSet: new Set(options.excludeTypes),
    includePatterns: options.includePatterns,
    excludePatterns: options.excludePatterns,
    sameDomainOnly: options.sameDomainOnly,
    baseUrl: options.baseUrl,
  };
}

export function buildSeedsFromFeedItems(items = [], rawOptions = {}) {
  const options = prepareOptions(rawOptions);
  const seedSource = `${rawOptions?.source || 'feed'}`;
  const seen = new Set();
  const out = [];

  for (const rawItem of items) {
    if (!rawItem || typeof rawItem.url !== 'string') {
      continue;
    }
    if (out.length >= options.maxItems) {
      break;
    }

    const url = String(rawItem.url || '').trim();
    if (!url || seen.has(url)) {
      continue;
    }

    if (options.sameDomainOnly || rawOptions.onlySameDomain) {
      try {
        const baseHost = new URL(options.baseUrl || options.base_url || '').hostname;
        const host = new URL(url).hostname;
        if (baseHost && host && host !== baseHost) {
          continue;
        }
      } catch {
        continue;
      }
    }

    try {
      normalizeAndValidateUrl(url);
    } catch {
      continue;
    }

    const type = 'article';
    const seed = makeSeedRecord(
      {
        ...rawItem,
        type,
        source: seedSource,
      },
      out.length,
      'article',
      seedSource,
      {
        ...options,
        scoreCalculator: scoreFeedSeed,
      },
    );
    if (!seed) {
      continue;
    }
    seen.add(seed.url);
    out.push(seed);
  }

  return out;
}

export function buildSeedsFromSitemapEntries(entries = [], rawOptions = {}) {
  const options = prepareOptions(rawOptions);
  const seedSource = rawOptions?.source || 'sitemap';
  const seen = new Set();
  const out = [];

  for (const rawItem of entries) {
    if (!rawItem || typeof rawItem.url !== 'string') {
      continue;
    }
    if (out.length >= options.maxItemsCap) {
      break;
    }
    if (rawItem.url) {
      let normalizedUrl = null;
      try {
        normalizedUrl = normalizeDiscoveredUrl(rawItem.url, { baseUrl: options.baseUrl }) || normalizeAndValidateUrl(rawItem.url);
      } catch {
        continue;
      }
      if (!normalizedUrl || seen.has(normalizedUrl)) {
        continue;
      }

      const type = classifyDiscoveredUrl(normalizedUrl, { baseUrl: options.baseUrl });
      const seed = makeSeedRecord(
        {
          ...rawItem,
          url: normalizedUrl,
          type,
          source: seedSource,
        },
        out.length,
        type,
        seedSource,
        {
          ...options,
          scoreCalculator: scoreSitemapSeed,
        },
      );
      if (!seed) {
        continue;
      }
      seen.add(seed.url);
      out.push(seed);
    }
  }

  return out;
}

function dedupeByUrl(records = []) {
  const seen = new Set();
  const out = [];
  for (const item of records) {
    if (!item?.url || seen.has(item.url)) {
      continue;
    }
    seen.add(item.url);
    out.push(item);
  }
  return out;
}

export function mergeFeedAndSitemapSeeds(feedSeeds = [], sitemapSeeds = [], discoveredSeeds = []) {
  const all = [...feedSeeds, ...sitemapSeeds, ...discoveredSeeds];
  const deduped = dedupeByUrl(all);
  return deduped.sort((left, right) => {
    const leftPriority = Number.isFinite(left.priority) ? left.priority : 9999;
    const rightPriority = Number.isFinite(right.priority) ? right.priority : 9999;
    if (leftPriority !== rightPriority) {
      return leftPriority - rightPriority;
    }
    const leftSourcePriority = SEED_SOURCE_PRIORITY[left.source] ?? 999;
    const rightSourcePriority = SEED_SOURCE_PRIORITY[right.source] ?? 999;
    if (leftSourcePriority !== rightSourcePriority) {
      return leftSourcePriority - rightSourcePriority;
    }
    return String(left.url).localeCompare(String(right.url));
  });
}

export const build_seeds_from_feed_items = buildSeedsFromFeedItems;
export const build_seeds_from_sitemap_entries = buildSeedsFromSitemapEntries;
export const score_feed_seed = scoreFeedSeed;
export const score_sitemap_seed = scoreSitemapSeed;
export const merge_feed_and_sitemap_seeds = mergeFeedAndSitemapSeeds;
