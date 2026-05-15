import { sanitizeText } from '../utils/text.mjs';

const ATTRIBUTE_PARSE_RE = /\b([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>/]+)))?/g;

function parseTagAttributes(rawText = '') {
  const attributes = {};
  for (const match of rawText.matchAll(ATTRIBUTE_PARSE_RE)) {
    const name = String(match[1] || '').toLowerCase().trim();
    const value = match[2] ?? match[3] ?? match[4] ?? '';
    attributes[name] = String(value);
  }

  return attributes;
}

function normalizeSelector(selector) {
  if (typeof selector !== 'string') {
    return null;
  }
  const trimmed = selector.trim();
  if (!trimmed) {
    return null;
  }

  let tagName = null;
  let className = null;
  let attrName = null;
  let attrValue = null;
  let hasAttributeValue = false;
  let remaining = trimmed;

  const tagMatch = remaining.match(/^([a-zA-Z][\w:-]*)([\s\.[\[].*)$/);
  if (tagMatch) {
    tagName = tagMatch[1].toLowerCase();
    remaining = tagMatch[2] ?? '';
  } else if (/^[a-zA-Z]/.test(remaining)) {
    tagName = remaining.toLowerCase();
    remaining = '';
  }

  if (remaining.startsWith('.')) {
    const classMatch = remaining.match(/^\.[^\s.#[\]]+/);
    if (classMatch) {
      className = classMatch[0].slice(1);
      remaining = remaining.slice(classMatch[0].length);
    }
  }

  if (remaining.startsWith('[') && remaining.endsWith(']')) {
    const inside = remaining.slice(1, -1).trim();
    const operatorIndex = inside.indexOf('=');
    if (operatorIndex === -1) {
      attrName = inside.toLowerCase();
      hasAttributeValue = false;
    } else {
      attrName = inside.slice(0, operatorIndex).trim().toLowerCase();
      const valuePart = inside.slice(operatorIndex + 1).trim();
      const quoted = valuePart.match(/^["'](.*)["']$/);
      attrValue = (quoted ? quoted[1] : valuePart).toLowerCase();
      hasAttributeValue = true;
    }
  }

  if (!tagName && remaining.startsWith('.')) {
    className = remaining.slice(1);
  }

  if (!tagName && !className && !attrName) {
    if (/^[a-zA-Z]/.test(remaining)) {
      tagName = remaining.toLowerCase();
    }
  }

  return {
    tagName,
    className,
    attrName,
    attrValue,
    hasAttributeValue,
    raw: trimmed,
  };
}

function matchesSelector(node, selector) {
  if (!selector || !node) {
    return false;
  }

  if (selector.tagName && selector.tagName !== node.tagName) {
    return false;
  }

  if (selector.className) {
    const classValue = node.attributes.class || '';
    const classes = classValue.split(/\s+/).map((entry) => entry.toLowerCase());
    if (!classes.includes(selector.className.toLowerCase())) {
      return false;
    }
  }

  if (selector.attrName) {
    if (!(selector.attrName in node.attributes)) {
      return false;
    }
    if (selector.hasAttributeValue) {
      return (node.attributes[selector.attrName] || '').toLowerCase() === selector.attrValue;
    }
  }

  return true;
}

function parseDocumentNodes(htmlText) {
  const html = String(htmlText || '');
  const nodes = [];
  const selfClosingTags = new Set([
    'area',
    'base',
    'br',
    'col',
    'embed',
    'hr',
    'img',
    'input',
    'link',
    'meta',
    'param',
    'source',
    'track',
  ]);
  const openTagPattern = /<([a-zA-Z][\w:-]*)([^>]*?)(\/?)>/g;
  const safeClose = html.toLowerCase();

  let match;
  while ((match = openTagPattern.exec(html)) !== null) {
    const tag = String(match[1] || '').toLowerCase();
    if (!tag) {
      continue;
    }

    const attrText = match[2] || '';
    const attributes = parseTagAttributes(attrText);
    const isSelfClosing = match[3] === '/' || selfClosingTags.has(tag);

    if (isSelfClosing) {
      nodes.push(createNode(tag, attributes, ''));
      continue;
    }

    const bodyStart = match.index + match[0].length;
    const closeMatch = safeClose.slice(bodyStart).match(new RegExp(`</\\s*${tag}\\s*>`, 'i'));
    if (!closeMatch || closeMatch.index == null) {
      nodes.push(createNode(tag, attributes, ''));
      continue;
    }

    const body = html.slice(bodyStart, bodyStart + closeMatch.index);
    nodes.push(createNode(tag, attributes, body));
  }

  return nodes;
}

function createNode(tagName, attributes, rawInnerHtml) {
  return {
    tagName,
    attributes,
    getAttribute(name) {
      const key = String(name || '').toLowerCase();
      return Object.prototype.hasOwnProperty.call(this.attributes, key) ? this.attributes[key] : null;
    },
    get textContent() {
      return sanitizeText(rawInnerHtml || '');
    },
  };
}

function parseDocumentFromString(rawHtml) {
  const html = typeof rawHtml === 'string' ? rawHtml : String(rawHtml || '');
  const nodes = parseDocumentNodes(html);

  if (typeof globalThis.DOMParser === 'function') {
    const parser = new DOMParser();
    return parser.parseFromString(html, 'text/html');
  }

  return {
    querySelectorAll(rawSelector) {
      const selector = normalizeSelector(rawSelector);
      if (!selector) {
        return [];
      }

      const matches = [];
      for (const node of nodes) {
        if (matchesSelector(node, selector)) {
          matches.push(node);
        }
      }
      return matches;
    },
    querySelector(rawSelector) {
      return this.querySelectorAll(rawSelector)[0] || null;
    },
  };
}

function getDocument(documentOrHtml) {
  if (documentOrHtml && typeof documentOrHtml.querySelector === 'function') {
    return documentOrHtml;
  }
  return parseDocumentFromString(documentOrHtml);
}

function readByAttr(node, attr) {
  if (!node || typeof node !== 'object') {
    return '';
  }
  if (attr === 'text' || attr === 'textContent' || attr === 'innerText') {
    const text = node.textContent;
    return typeof text === 'string' ? text : '';
  }
  const value = typeof node.getAttribute === 'function' ? node.getAttribute(attr) : '';
  return typeof value === 'string' ? value : '';
}

function normalizeSelectorProfile(fieldProfile) {
  const selectors = Array.isArray(fieldProfile?.selectors) ? fieldProfile.selectors : [];
  const attr = typeof fieldProfile?.attr === 'string' ? fieldProfile.attr : 'text';
  const fallbackAttr =
    typeof fieldProfile?.fallbackAttr === 'string' ? fieldProfile.fallbackAttr : '';
  return {
    selectors: selectors.filter((value) => typeof value === 'string' && value.trim()),
    attr,
    fallbackAttr,
  };
}

function readFieldValue(node, profile) {
  let value = readByAttr(node, profile.attr);
  if (!value && profile.fallbackAttr) {
    value = readByAttr(node, profile.fallbackAttr);
  }
  return sanitizeText(value || '');
}

export function extractField(documentOrHtml, fieldProfile) {
  const document = getDocument(documentOrHtml);
  const profile = normalizeSelectorProfile(fieldProfile);

  for (const rawSelector of profile.selectors) {
    let nodes;
    try {
      nodes = document.querySelectorAll(rawSelector);
    } catch {
      continue;
    }

    for (const node of nodes) {
      const value = readFieldValue(node, profile);
      if (value && value.trim()) {
        return {
          value,
          selector: rawSelector,
          attr: profile.attr,
          hit: true,
        };
      }
    }
  }

  return {
    value: '',
    selector: null,
    attr: profile.attr,
    hit: false,
  };
}

function collectNodes(document, profile) {
  const selectors = profile.selectors || [];
  const matches = [];

  for (const selector of selectors) {
    try {
      const found = document.querySelectorAll(selector);
      for (const node of found) {
        matches.push({ node, selector });
      }
    } catch {
      continue;
    }
  }

  return matches;
}

export function extractImages(documentOrHtml, imageProfile = {}) {
  const document = getDocument(documentOrHtml);
  const profile = normalizeSelectorProfile(imageProfile);
  const values = [];
  const seen = new Set();

  for (const { node, selector } of collectNodes(document, profile)) {
    let value = '';
    if (selector && selector.toLowerCase().startsWith('meta[')) {
      value = readFieldValue(node, {
        attr: profile.attr || 'content',
        fallbackAttr: profile.fallbackAttr || 'src',
      });
    } else {
      value = readFieldValue(node, {
        attr: profile.attr || 'src',
        fallbackAttr: profile.fallbackAttr || 'content',
      });
    }
    if (!value) {
      continue;
    }
    const trimmed = value.trim();
    if (trimmed && !seen.has(trimmed)) {
      values.push(trimmed);
      seen.add(trimmed);
    }
  }

  return values;
}

export function extractLinks(documentOrHtml, baseUrl) {
  const document = getDocument(documentOrHtml);
  const seen = new Set();
  const links = [];

  let nodes = [];
  try {
    nodes = document.querySelectorAll('a[href]');
  } catch {
    nodes = [];
  }

  for (const node of nodes) {
    const href = node.getAttribute?.('href');
    if (typeof href !== 'string') {
      continue;
    }

    const normalized = href.trim();
    if (!normalized || normalized.startsWith('javascript:') || normalized.startsWith('mailto:')) {
      continue;
    }

    if (baseUrl) {
      try {
        const resolved = new URL(normalized, baseUrl).toString();
        if (!seen.has(resolved)) {
          links.push(resolved);
          seen.add(resolved);
        }
        continue;
      } catch {
        // fall through
      }
    }

    if (!seen.has(normalized)) {
      links.push(normalized);
      seen.add(normalized);
    }
  }

  return links;
}

function summarizeExtraction(article, profile) {
  const matchedSelectors = {};
  const missingFields = [];

  for (const [field, data] of Object.entries(article.fieldResults || {})) {
    if (data?.hit && data.selector) {
      matchedSelectors[field] = data.selector;
    } else {
      missingFields.push(field);
    }
  }

  const text = article.text || '';
  const paragraphs = text.split(/\r?\n+/).filter((value) => value.trim().length > 0);
  return {
    profileSite: profile?.site || 'generic',
    profileVersion: Number(profile?.version) || 0,
    matchedSelectors,
    missingFields,
    contentLength: text.trim().length,
    paragraphCount: paragraphs.length,
  };
}

export function extractArticleByProfile(documentOrHtml, profile, baseUrl) {
  const articleProfile = profile?.article || {};
  const doc = getDocument(documentOrHtml);

  const title = extractField(doc, articleProfile.title || {});
  const content = extractField(doc, articleProfile.content || {});
  const author = extractField(doc, articleProfile.author || {});
  const publishedAt = extractField(doc, articleProfile.publishedAt || {});
  const description = extractField(doc, articleProfile.description || {});
  const images = extractImages(doc, articleProfile.images || {});
  const links = extractLinks(doc, baseUrl);

  const fieldResults = {
    title,
    content,
    author,
    publishedAt,
    description,
  };

  const raw = {
    title: title.value,
    text: content.value,
    author: author.value,
    publishedAt: publishedAt.value,
    description: description.value,
    images,
    links,
    fieldResults,
    extraction: summarizeExtraction(
      {
        text: content.value,
        fieldResults,
      },
      profile,
    ),
  };

  return normalizeExtractedArticle(raw);
}

export function normalizeExtractedArticle(result) {
  if (!result || typeof result !== 'object') {
    return {
      title: '',
      text: '',
      author: '',
      publishedAt: '',
      description: '',
      images: [],
      links: [],
      extraction: {
        profileSite: 'generic',
        profileVersion: 1,
        matchedSelectors: {},
        missingFields: [],
        contentLength: 0,
        paragraphCount: 0,
      },
    };
  }

  const title = sanitizeText(result.title || '');
  const text = sanitizeText(result.text || '');
  const author = sanitizeText(result.author || '');
  const publishedAt = sanitizeText(result.publishedAt || '');
  const description = sanitizeText(result.description || '');

  const extraction = result.extraction || {};
  const matchedSelectors = extraction.matchedSelectors || {};
  const missingFields = Array.from(new Set(extraction.missingFields || []));
  const contentLength = Number.isFinite(extraction.contentLength)
    ? extraction.contentLength
    : text.trim().length;
  const paragraphCount = Number.isFinite(extraction.paragraphCount) ? extraction.paragraphCount : 0;

  return {
    title,
    text,
    author,
    publishedAt,
    description,
    images: Array.isArray(result.images) ? result.images.filter((value) => typeof value === 'string') : [],
    links: Array.isArray(result.links) ? result.links.filter((value) => typeof value === 'string') : [],
    extraction: {
      profileSite: extraction.profileSite || 'generic',
      profileVersion: Number(extraction.profileVersion) || 1,
      matchedSelectors,
      missingFields,
      contentLength,
      paragraphCount,
    },
  };
}
