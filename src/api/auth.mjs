const API_KEY_HEADER = 'x-opencrawler-api-key';

function getHeader(headers, name) {
  if (!headers || typeof headers !== 'object') {
    return undefined;
  }

  const direct = headers[name];
  if (typeof direct === 'string') {
    return direct;
  }

  const lower = headers[name.toLowerCase()];
  if (typeof lower === 'string') {
    return lower;
  }

  if (Array.isArray(lower)) {
    return lower[0];
  }

  if (Array.isArray(direct)) {
    return direct[0];
  }

  return undefined;
}

export function authorizeRequest(req, options = {}) {
  const requireApiKey = options.requireApiKey === true;
  if (!requireApiKey) {
    return { ok: true };
  }

  const configured = options.apiKey;
  const provided = getHeader(req?.headers, API_KEY_HEADER);

  if (!configured) {
    return {
      ok: false,
      error: 'API key authentication is enabled but no API key is configured.',
    };
  }

  if (!provided || provided !== configured) {
    return {
      ok: false,
      error: 'Missing or invalid API key.',
    };
  }

  return { ok: true };
}
