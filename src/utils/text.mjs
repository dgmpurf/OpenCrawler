export function sanitizeText(input) {
  if (typeof input !== 'string') {
    return '';
  }

  return input
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number.parseInt(code, 10);
      return Number.isFinite(n) ? String.fromCharCode(n) : '';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

export function sanitizeHtmlText(rawHtml) {
  return sanitizeText(rawHtml);
}

export function pruneText(text) {
  return String(text ?? '').replace(/\s+/g, ' ').trim();
}

export function truncateText(text, maxChars) {
  return text.length <= maxChars ? text : text.slice(0, maxChars);
}

