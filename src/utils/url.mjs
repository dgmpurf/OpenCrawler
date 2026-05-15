export function extractLinksFromText(text) {
  const links = new Set();

  const md = /\[[^\]]+\]\((https?:\/\/[^\s)]+)\)/g;
  for (const match of String(text || '').matchAll(md)) {
    links.add(match[1]);
  }

  const raw = /https?:\/\/[^\s\]\)"'<>\n]+/g;
  for (const match of String(text || '').matchAll(raw)) {
    links.add(match[0]);
  }

  return [...links];
}

export function normalizeDomain(raw) {
  return raw.toLowerCase().trim().replace(/^\./, '');
}

export function shouldVisit(url, allowedDomains, includeSubdomain) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (allowedDomains.length === 0) {
      return true;
    }
    return allowedDomains.some((domain) => {
      if (includeSubdomain) {
        return host === domain || host.endsWith(`.${domain}`);
      }
      return host === domain;
    });
  } catch {
    return false;
  }
}

export function safeQuerySlug(query) {
  return query
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 40) || 'crawler';
}

