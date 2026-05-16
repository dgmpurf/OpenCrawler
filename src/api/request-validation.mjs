const DANGEROUS_TOP_LEVEL_FIELDS = new Set([
  'cookies',
  'proxy',
  'login',
  'captcha',
  'browserAutomation',
]);

const SAFE_CRAWL_START_PLATFORMS = new Set(['bilibili']);

function normalizeBoolean(value, defaultValue) {
  return value === true || value === false ? value : defaultValue;
}

function normalizeStringArray(value) {
  const out = [];
  for (const entry of value) {
    if (typeof entry === 'string') {
      const item = entry.trim();
      if (item) {
        out.push(item);
      }
    }
  }
  return out;
}

function normalizeUnsignedInteger(value, fallback, max) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }
  const nearest = Math.floor(parsed);
  if (max && nearest > max) {
    return max;
  }
  return nearest;
}

export function normalizeCrawlRequest(body = {}) {
  const raw = body || {};

  return {
    urls: Array.isArray(raw.urls) ? normalizeStringArray(raw.urls) : [],
    query: typeof raw.query === 'string' ? raw.query.trim() : '',
    maxPages: normalizeUnsignedInteger(raw.maxPages, 5, 50),
    maxDepth: normalizeUnsignedInteger(raw.maxDepth, 1, 3),
    delayMs: (() => {
      const parsed = Number(raw.delayMs);
      if (!Number.isFinite(parsed)) {
        return 500;
      }
      const rounded = Math.floor(parsed);
      if (rounded < 0) {
        return 0;
      }
      if (rounded > 10000) {
        return 10000;
      }
      return rounded;
    })(),
    allowedDomains: Array.isArray(raw.allowedDomains) ? normalizeStringArray(raw.allowedDomains) : [],
    includeSubdomain: normalizeBoolean(raw.includeSubdomain, false),
    scrapeContent: normalizeBoolean(raw.scrapeContent, true),
    grabComments: normalizeBoolean(raw.grabComments, true),
    onlyComments: normalizeBoolean(raw.onlyComments, false),
    useRobots: normalizeBoolean(raw.useRobots, false),
    useTemplateRepair: normalizeBoolean(raw.useTemplateRepair, false),
    save: normalizeBoolean(raw.save, false),
  };
}

export function validateCrawlRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {
      ok: false,
      error: 'Request body must be a JSON object.',
      value: null,
    };
  }

  for (const key of Object.keys(body)) {
    if (DANGEROUS_TOP_LEVEL_FIELDS.has(key)) {
      return {
        ok: false,
        error: `Rejected dangerous field: ${key}.`,
        value: null,
      };
    }
  }

  if (body.headers !== undefined) {
    if (!body.headers || typeof body.headers !== 'object' || Array.isArray(body.headers)) {
      return {
        ok: false,
        error: 'Request field "headers" must be an object.',
        value: null,
      };
    }
    if (Object.prototype.hasOwnProperty.call(body.headers, 'Authorization')) {
      return {
        ok: false,
        error: 'Rejected dangerous field: headers.Authorization.',
        value: null,
      };
    }
  }

  if (body.query !== undefined && typeof body.query !== 'string') {
    return {
      ok: false,
      error: 'Field "query" must be a string when provided.',
      value: null,
    };
  }

  if (body.urls !== undefined) {
    if (!Array.isArray(body.urls)) {
      return {
        ok: false,
        error: 'Field "urls" must be an array of strings when provided.',
        value: null,
      };
    }
    for (const item of body.urls) {
      if (typeof item !== 'string') {
        return {
          ok: false,
          error: 'Field "urls" must contain only strings.',
          value: null,
        };
      }
    }
  }

  if (body.allowedDomains !== undefined) {
    if (!Array.isArray(body.allowedDomains)) {
      return {
        ok: false,
        error: 'Field "allowedDomains" must be an array of strings when provided.',
        value: null,
      };
    }
    for (const item of body.allowedDomains) {
      if (typeof item !== 'string') {
        return {
          ok: false,
          error: 'Field "allowedDomains" must contain only strings.',
          value: null,
        };
      }
    }
  }

  if (body.save !== undefined && typeof body.save !== 'boolean') {
    return {
      ok: false,
      error: 'Field "save" must be a boolean when provided.',
      value: null,
    };
  }

  const normalized = normalizeCrawlRequest(body);
  if (!normalized.urls.length && !normalized.query) {
    return {
      ok: false,
      error: 'At least one of "urls" or "query" must be provided.',
      value: null,
    };
  }

  return { ok: true, value: normalized };
}

export function normalizeCrawlStartRequest(body = {}) {
  const raw = body || {};
  return {
    platforms: Array.isArray(raw.platforms) ? normalizeStringArray(raw.platforms) : [],
    mode: typeof raw.mode === 'string' && raw.mode.trim() ? raw.mode.trim().toLowerCase() : 'mock',
  };
}

export function validateCrawlStartRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {
      ok: false,
      error: 'Request body must be a JSON object.',
      value: null,
    };
  }

  for (const key of Object.keys(body)) {
    if (DANGEROUS_TOP_LEVEL_FIELDS.has(key)) {
      return {
        ok: false,
        error: `Rejected dangerous field: ${key}.`,
        value: null,
      };
    }
  }

  if (body.headers !== undefined) {
    if (!body.headers || typeof body.headers !== 'object' || Array.isArray(body.headers)) {
      return {
        ok: false,
        error: 'Request field "headers" must be an object.',
        value: null,
      };
    }
    if (Object.prototype.hasOwnProperty.call(body.headers, 'Authorization')) {
      return {
        ok: false,
        error: 'Rejected dangerous field: headers.Authorization.',
        value: null,
      };
    }
  }

  if (!Array.isArray(body.platforms)) {
    return {
      ok: false,
      error: 'Field "platforms" must be an array of strings.',
      value: null,
    };
  }

  for (const item of body.platforms) {
    if (typeof item !== 'string') {
      return {
        ok: false,
        error: 'Field "platforms" must contain only strings.',
        value: null,
      };
    }
  }

  const normalized = normalizeCrawlStartRequest(body);
  if (!normalized.platforms.length) {
    return {
      ok: false,
      error: 'At least one platform must be provided.',
      value: null,
    };
  }

  if (normalized.mode !== 'mock') {
    return {
      ok: false,
      error: 'Bilibili real mode is not available. Use mode="mock".',
      value: null,
    };
  }

  const unsupported = normalized.platforms.filter((platform) => !SAFE_CRAWL_START_PLATFORMS.has(platform));
  if (unsupported.length > 0) {
    return {
      ok: false,
      error: `Unsupported platform for crawl start: ${unsupported.join(', ')}.`,
      value: null,
    };
  }

  return { ok: true, value: normalized };
}

export async function parseJsonBody(req, maxBytes = 1024 * 1024) {
  if (!req || typeof req.on !== 'function') {
    return { ok: false, error: 'Invalid request body stream.' };
  }

  const lengthHeader = req.headers && req.headers['content-length'];
  if (lengthHeader) {
    const declared = Number(lengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return {
        ok: false,
        error: `Request body is too large (${declared} > ${maxBytes}).`,
        code: 'PAYLOAD_TOO_LARGE',
      };
    }
  }

  try {
    const chunks = [];
    let size = 0;

    for await (const chunk of req) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
      size += buffer.length;
      if (size > maxBytes) {
        return {
          ok: false,
          error: `Request body is too large (${size} > ${maxBytes}).`,
          code: 'PAYLOAD_TOO_LARGE',
        };
      }
      chunks.push(buffer);
    }

    const raw = Buffer.concat(chunks).toString('utf8');
    const parsed = raw ? JSON.parse(raw) : {};
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        ok: false,
        error: 'Invalid JSON body type.',
      };
    }
    return { ok: true, value: parsed };
  } catch (error) {
    return {
      ok: false,
      error: `Invalid JSON body: ${error?.message || String(error)}.`,
    };
  }
}
