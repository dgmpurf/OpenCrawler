import { sanitizeText } from '../utils/text.mjs';

export const DEFAULT_UNIVERSAL_SKELETON = {
  titlePatterns: [
    '<meta[^>]+property=["\\\']og:title["\\\'][^>]+content=["\\\']([^"\\\']+)',
    '<meta[^>]+name=["\\\']twitter:title["\\\'][^>]+content=["\\\']([^"\\\']+)',
    '<meta[^>]+name=["\\\']title["\\\'][^>]+content=["\\\']([^"\\\']+)',
    '<title>([^<]+)</title>',
  ],
  contentPatterns: [
    '<article[\\s\\S]*?</article>',
    '<main[\\s\\S]*?</main>',
    '<section[^>]+aria-label=["\\\']main["\\\'][\\s\\S]*?</section>',
    '<div[^>]+class=["\\\']?[^"\'<>]*?(?:post|article|content)[^"\'<>]*["\\\']?[\\s\\S]*?</div>',
    '<meta[^>]+name=["\\\']description["\\\'][^>]+content=["\\\']([^"\\\']+)',
    '<meta[^>]+property=["\\\']og:description["\\\'][^>]+content=["\\\']([^"\\\']+)',
  ],
  authorPatterns: [
    'author["\\\']?\\s*:\\s*["\\\']([^"\\\']+)',
    '<meta[^>]+name=["\\\']author["\\\'][^>]+content=["\\\']([^"\\\']+)',
    '<span[^>]*class=["\\\'][^"\'<>]*author[^"\'<>]*["\\\'][^>]*>([^<]+)</span>',
    '<a[^>]*rel=["\\\']author["\\\'][^>]*>([^<]+)</a>',
  ],
  publishedPatterns: [
    '"datePublished"\\s*:\\s*"([^"]+)"',
    '"dateCreated"\\s*:\\s*"([^"]+)"',
    '<time[^>]+datetime=["\\\']([^"\\\']+)',
    '<meta[^>]+property=["\\\']article:published_time["\\\'][^>]+content=["\\\']([^"\\\']+)',
  ],
  score: 0.45,
};

export function normalizeRegexPattern(raw) {
  if (typeof raw !== 'string') {
    return null;
  }
  const pattern = raw.trim();
  return pattern || null;
}

export function toArrayOfPatterns(value) {
  if (!Array.isArray(value)) {
    return [];
  }
  const out = [];
  for (const item of value) {
    const normalized = normalizeRegexPattern(item);
    if (!normalized) {
      continue;
    }
    out.push(normalized);
  }
  return [...new Set(out)];
}

export function parseStringOrJson(rawText) {
  if (typeof rawText !== 'string') {
    return null;
  }

  const cleaned = rawText
    .replace(/```json/gim, '')
    .replace(/```/g, '')
    .trim();
  const left = cleaned.indexOf('{');
  const right = cleaned.lastIndexOf('}');
  if (left === -1 || right === -1 || right <= left) {
    return null;
  }

  try {
    return JSON.parse(cleaned.slice(left, right + 1));
  } catch {
    return null;
  }
}

export function coerceSkeleton(rawSkeleton) {
  if (!rawSkeleton || typeof rawSkeleton !== 'object') {
    return null;
  }

  const skeleton = {
    titlePatterns: toArrayOfPatterns(rawSkeleton.titlePatterns).slice(0, 10),
    contentPatterns: toArrayOfPatterns(rawSkeleton.contentPatterns).slice(0, 10),
    authorPatterns: toArrayOfPatterns(rawSkeleton.authorPatterns).slice(0, 10),
    publishedPatterns: toArrayOfPatterns(rawSkeleton.publishedPatterns).slice(0, 10),
    score: Number.isFinite(Number(rawSkeleton.score))
      ? Math.max(0, Math.min(1, Number(rawSkeleton.score)))
      : DEFAULT_UNIVERSAL_SKELETON.score,
  };

  if (skeleton.titlePatterns.length === 0) {
    skeleton.titlePatterns = [...DEFAULT_UNIVERSAL_SKELETON.titlePatterns];
  }
  if (skeleton.contentPatterns.length === 0) {
    skeleton.contentPatterns = [...DEFAULT_UNIVERSAL_SKELETON.contentPatterns];
  }
  if (skeleton.authorPatterns.length === 0) {
    skeleton.authorPatterns = [...DEFAULT_UNIVERSAL_SKELETON.authorPatterns];
  }
  if (skeleton.publishedPatterns.length === 0) {
    skeleton.publishedPatterns = [...DEFAULT_UNIVERSAL_SKELETON.publishedPatterns];
  }

  return skeleton;
}

export function getUrlSkeletonKey(rawUrl) {
  try {
    const { hostname } = new URL(rawUrl);
    return hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

export function selectByPatterns(html, patterns, { limit = 1 } = {}) {
  const source = String(html || '');
  const matched = [];

  for (const pattern of patterns) {
    let regex;
    try {
      regex = new RegExp(pattern, 'is');
    } catch {
      continue;
    }

    const all = [];
    if (limit === 1) {
      const hit = source.match(regex);
      if (hit && (hit[0] || hit[1])) {
        matched.push(hit[1] ? hit[1] : hit[0]);
      }
    } else {
      for (const hit of source.matchAll(regex)) {
        if (hit && (hit[1] || hit[0])) {
          all.push(hit[1] ? hit[1] : hit[0]);
          if (all.length >= limit) {
            break;
          }
        }
      }
      matched.push(...all);
    }

    if (matched.length > 0) {
      break;
    }
  }

  return matched[0] || '';
}

export function extractUniversalBySkeleton(html, skeleton) {
  const source = String(html || '');
  const title = sanitizeText(selectByPatterns(source, skeleton?.titlePatterns || []));
  const contentRaw = selectByPatterns(source, skeleton?.contentPatterns || [], { limit: 1 });
  const content = sanitizeText(contentRaw) || sanitizeText(source);
  const author = sanitizeText(selectByPatterns(source, skeleton?.authorPatterns || []));
  const publishedAtRaw = selectByPatterns(source, skeleton?.publishedPatterns || []);
  const publishedAt = sanitizeText(publishedAtRaw);

  return {
    title,
    content,
    author,
    publishedAt,
  };
}

export function universalQualityScore({ title, content }) {
  let score = 0;
  if (typeof title === 'string' && title.trim()) {
    score += 0.2;
  }
  if (typeof content === 'string') {
    const len = content.trim().length;
    if (len > 120) {
      score += 0.5;
    } else {
      score += len / 240;
    }
    if (len >= 600) {
      score += 0.15;
    }
    const ratio = len / Math.max(1, content.replace(/\s+/g, '').length);
    if (ratio > 0.2) {
      score += 0.15;
    }
  }

  return Math.max(0, Math.min(1, score));
}

