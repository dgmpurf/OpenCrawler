const TRAILING_PUNCTUATION = /[),.;:!?，。；：！？、）】》"'`]+$/u;

function cleanUrl(value) {
  return String(value || '').trim().replace(TRAILING_PUNCTUATION, '');
}

export function normalizeDetectedUrls(urls = []) {
  const seen = new Set();
  const out = [];
  for (const raw of urls) {
    const candidate = cleanUrl(raw);
    if (!candidate) {
      continue;
    }
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        continue;
      }
      const normalized = parsed.toString();
      if (!seen.has(normalized)) {
        seen.add(normalized);
        out.push(normalized);
      }
    } catch {
      // Invalid URL-shaped strings are ignored by design.
    }
  }
  return out;
}

export function extractUrlsFromText(text = '') {
  const raw = String(text || '');
  const matches = raw.match(/https?:\/\/[^\s<>"']+/giu) || [];
  return normalizeDetectedUrls(matches);
}

export function extractBilibiliUrls(text = '') {
  return extractUrlsFromText(text).filter((url) => {
    try {
      const host = new URL(url).hostname.toLowerCase();
      return host === 'b23.tv' || host.endsWith('.bilibili.com') || host === 'bilibili.com';
    } catch {
      return false;
    }
  });
}
