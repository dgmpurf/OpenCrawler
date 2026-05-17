import { sanitizeText } from '../utils/text.mjs';

const POSITIVE_RE = /(article|content|post|news|body|story|main)/i;
const NEGATIVE_RE = /(nav|header|footer|aside|sidebar|comment|recommend|related|ad|advert|share|login)/i;

function stripIgnoredBlocks(html) {
  return String(html || '')
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<(nav|header|footer|aside)\b[\s\S]*?<\/\1>/gi, ' ');
}

function parseAttrs(raw = '') {
  const attrs = {};
  for (const match of String(raw || '').matchAll(/\b([a-zA-Z0-9:_-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>`]+)))?/g)) {
    attrs[String(match[1] || '').toLowerCase()] = String(match[2] ?? match[3] ?? match[4] ?? '');
  }
  return attrs;
}

function collectCandidates(html) {
  const cleaned = stripIgnoredBlocks(html);
  const candidates = [];
  const blockRe = /<(article|main|section|div)\b([^>]*)>([\s\S]*?)<\/\1>/gi;
  for (const match of cleaned.matchAll(blockRe)) {
    candidates.push({
      tag: String(match[1] || '').toLowerCase(),
      attrs: parseAttrs(match[2]),
      html: match[3] || '',
      index: match.index || 0,
    });
  }
  if (!candidates.length) {
    candidates.push({
      tag: 'body',
      attrs: {},
      html: cleaned,
      index: 0,
    });
  }
  return candidates;
}

function blockType(tag) {
  if (/^h[1-6]$/i.test(tag)) return 'heading';
  if (tag === 'blockquote') return 'blockquote';
  if (tag === 'li') return 'list_item';
  return 'paragraph';
}

function extractBlocks(html) {
  const source = stripIgnoredBlocks(html);
  const out = [];
  const seen = new Set();
  const blockRe = /<(h[1-6]|p|blockquote|li)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  for (const match of source.matchAll(blockRe)) {
    const text = sanitizeText(match[2] || '');
    if (!text || seen.has(text)) {
      continue;
    }
    seen.add(text);
    out.push({
      type: blockType(String(match[1] || '').toLowerCase()),
      text,
      index: out.length,
    });
  }

  if (!out.length) {
    const text = sanitizeText(source);
    const lines = text.split(/[。.!?]\s+|\n+/).map((line) => line.trim()).filter((line) => line.length > 40);
    for (const line of lines) {
      if (!seen.has(line)) {
        seen.add(line);
        out.push({ type: 'paragraph', text: line, index: out.length });
      }
    }
  }

  return out;
}

function scoreCandidate(candidate, blocks) {
  const attrText = `${candidate.attrs.class || ''} ${candidate.attrs.id || ''} ${candidate.attrs.role || ''}`;
  const text = blocks.map((block) => block.text).join(' ');
  let score = 0;
  score += blocks.filter((block) => block.type === 'paragraph').length * 12;
  score += blocks.filter((block) => block.type === 'heading').length * 4;
  score += Math.min(30, text.length / 120);
  if (candidate.tag === 'article') score += 35;
  if (candidate.tag === 'main') score += 25;
  if (candidate.attrs.role === 'main') score += 20;
  if (POSITIVE_RE.test(attrText)) score += 18;
  if (NEGATIVE_RE.test(attrText)) score -= 45;
  return Math.max(0, score);
}

export function extractReadableContent(html = '') {
  const candidates = collectCandidates(html)
    .map((candidate) => {
      const blocks = extractBlocks(candidate.html);
      return {
        ...candidate,
        blocks,
        score: scoreCandidate(candidate, blocks),
      };
    })
    .sort((left, right) => right.score - left.score || left.index - right.index);

  const best = candidates[0] || { blocks: [], score: 0 };
  const contentBlocks = best.blocks.map((block, index) => ({ ...block, index }));
  const text = contentBlocks.map((block) => block.text).join('\n\n');

  return {
    text,
    content_blocks: contentBlocks,
    paragraph_count: contentBlocks.filter((block) => block.type !== 'heading').length,
    score: Math.max(0, Math.min(1, best.score / 100)),
    method: 'readability',
  };
}

export const extract_readable_content = extractReadableContent;
