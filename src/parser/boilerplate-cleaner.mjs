import { sanitizeText } from '../utils/text.mjs';

const NOISE_PATTERNS = [
  /^分享$/,
  /^相关推荐$/,
  /^相关阅读$/,
  /^责任编辑[:：]?.*$/i,
  /^广告$/,
  /^advertisement$/i,
  /^copyright\b/i,
  /^all rights reserved\.?$/i,
  /login required/i,
  /please log in/i,
  /sign in to continue/i,
];

const INLINE_NOISE_PATTERNS = [
  /\brecommended reading\b/gi,
  /\badvertisement\b/gi,
  /\bcopyright\b/gi,
];

function splitLines(text) {
  return String(text || '')
    .split(/\r?\n+/)
    .map((line) => sanitizeText(line))
    .filter(Boolean);
}

export function cleanBoilerplate(text = {}) {
  const original = String(text || '');
  const lines = splitLines(original);
  const seen = new Map();
  const kept = [];
  let removedCount = 0;

  for (const line of lines) {
    const cleanedLine = INLINE_NOISE_PATTERNS.reduce((value, pattern) => value.replace(pattern, ''), line)
      .replace(/\s{2,}/g, ' ')
      .trim();
    const normalizedKey = cleanedLine.toLowerCase();
    const previous = seen.get(normalizedKey) || 0;
    const isRepeatedShort = cleanedLine.length <= 18 && previous >= 1;
    const isDuplicateLong = cleanedLine.length > 18 && previous >= 1;
    const isNoise = !cleanedLine || NOISE_PATTERNS.some((pattern) => pattern.test(cleanedLine));
    seen.set(normalizedKey, previous + 1);

    if (isNoise || isRepeatedShort || isDuplicateLong) {
      removedCount += 1;
      continue;
    }
    if (cleanedLine !== line) {
      removedCount += 1;
    }
    kept.push(cleanedLine);
  }

  const cleaned = kept.join('\n\n').trim();
  const warnings = [];
  if (cleaned.length > 0 && cleaned.length < original.trim().length * 0.35) {
    warnings.push('Boilerplate cleaning would remove too much content; original text kept.');
    return {
      text: sanitizeText(original),
      removed_count: 0,
      warnings,
    };
  }

  return {
    text: cleaned || sanitizeText(original),
    removed_count: removedCount,
    warnings,
  };
}

export const clean_boilerplate = cleanBoilerplate;
