import { sanitizeText } from '../utils/text.mjs';

function clamp(value) {
  return Math.max(0, Math.min(1, value));
}

function gradeForScore(score) {
  if (score >= 0.75) return 'high';
  if (score >= 0.5) return 'medium';
  if (score >= 0.2) return 'low';
  return 'failed';
}

function linkLikeRatio(text) {
  const lines = sanitizeText(text).split(/\s+/).filter(Boolean);
  if (!lines.length) {
    return 1;
  }
  const linkWords = lines.filter((word) => /^(home|menu|login|share|next|previous|subscribe|more)$/i.test(word));
  return linkWords.length / lines.length;
}

export function scoreArticleExtraction(article = {}) {
  const reasons = [];
  const text = sanitizeText(article.text || '');
  const title = sanitizeText(article.title || '');
  const paragraphCount = Number(article.extraction?.paragraph_count ?? article.extraction?.paragraphCount ?? 0);
  const method = article.extraction?.method || '';
  const matchedSelectors = article.extraction?.matched_selectors || article.extraction?.matchedSelectors || {};
  let score = 0;

  if (title) score += 0.16;
  else reasons.push('missing title');

  if (text.length >= 600) score += 0.32;
  else if (text.length >= 180) score += 0.22;
  else if (text.length >= 60) score += 0.1;
  else reasons.push('content too short');

  if (paragraphCount >= 3) score += 0.14;
  else if (paragraphCount >= 1) score += 0.07;
  else reasons.push('missing paragraphs');

  if (article.published_at || article.publishedAt) score += 0.08;
  else reasons.push('missing published date');

  if (article.author) score += 0.06;
  else reasons.push('missing author');

  if (article.description) score += 0.06;

  if (method === 'json_ld') score += 0.08;
  if (method === 'selector_profile' && Object.keys(matchedSelectors).length > 0) score += 0.08;
  if (method === 'readability') score += 0.04;

  const ratio = linkLikeRatio(text);
  if (ratio > 0.35) {
    score -= 0.2;
    reasons.push('content looks like navigation text');
  }

  const boilerplateRemoved = article.extraction?.boilerplate_removed !== false;
  if (boilerplateRemoved) {
    score += 0.04;
  }

  const quality = clamp(score);
  return {
    quality,
    grade: gradeForScore(quality),
    reasons: [...new Set(reasons)],
  };
}

export const score_article_extraction = scoreArticleExtraction;
