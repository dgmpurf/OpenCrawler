import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import {
  badRequest,
  internalError,
  methodNotAllowed,
  notFound,
  payloadTooLarge,
  unauthorized,
  writeErrorResponse,
  writeJsonResponse,
} from './errors.mjs';
import { authorizeRequest } from './auth.mjs';
import { getAdapters } from '../adapters/registry.mjs';
import { normalizeCrawlRequest, parseJsonBody, validateCrawlRequest } from './request-validation.mjs';

const DEFAULT_MAX_REQUEST_BYTES = 1024 * 1024;

function parseApiInt(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseApiBoolean(value, fallback = false) {
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value !== 'string') {
    return fallback;
  }
  return ['1', 'true', 'yes', 'on'].includes(value.trim().toLowerCase());
}

async function readPackageVersion() {
  try {
    const packagePath = path.resolve(process.cwd(), 'package.json');
    const raw = await readFile(packagePath, 'utf8');
    const parsed = JSON.parse(raw);
    return typeof parsed.version === 'string' ? parsed.version : '0.0.0';
  } catch {
    return '0.0.0';
  }
}

function normalizeAdapterRecord(adapter) {
  if (!adapter || typeof adapter !== 'object') {
    return null;
  }
  return {
    id: String(adapter.id || ''),
    name: String(adapter.name || ''),
    content: typeof adapter.extractContent === 'function',
    comments: typeof adapter.extractComments === 'function',
  };
}

function toResultError(error) {
  if (error?.code === 'PAYLOAD_TOO_LARGE') {
    return payloadTooLarge(error.message || 'Request payload is too large.');
  }
  if (typeof error?.message === 'string' && error.message.includes('Invalid JSON')) {
    return badRequest(error.message);
  }
  return badRequest(error?.message || 'Invalid request.');
}

function stripTrailingSlash(value) {
  if (!value || value === '/') {
    return value;
  }
  return value.endsWith('/') ? value.slice(0, -1) : value;
}

function getAdaptersSnapshot(adapters) {
  const source = Array.isArray(adapters) ? adapters : getAdapters();
  return source
    .map(normalizeAdapterRecord)
    .filter((entry) => entry && entry.id && entry.name);
}

function mapCrawlRequest(normalized, preview = false) {
  const request = {
    ...normalized,
    inputUrls: normalized.urls,
    urls: normalized.urls,
    useDeepSeekFallback: normalized.useTemplateRepair,
  };

  if (preview) {
    request.maxPages = 1;
    request.maxDepth = 0;
    request.scrapeContent = true;
    request.grabComments = false;
    request.useTemplateRepair = false;
    request.useDeepSeekFallback = false;
  }

  return request;
}

export async function createApiServer(options = {}) {
  const port = parseApiInt(options.port, parseApiInt(process.env.OPENCRAWLER_API_PORT, 8787));
  const host = options.host || process.env.OPENCRAWLER_API_HOST || '127.0.0.1';
  const maxRequestBytes = parseApiInt(
    options.maxRequestBytes,
    parseApiInt(process.env.OPENCRAWLER_API_MAX_REQUEST_BYTES, DEFAULT_MAX_REQUEST_BYTES),
  );
  const requireApiKey = parseApiBoolean(options.requireApiKey, parseApiBoolean(process.env.OPENCRAWLER_REQUIRE_API_KEY, false));
  const apiKey = options.apiKey ?? process.env.OPENCRAWLER_API_KEY;
  const adapters = options.adapters;
  const runner = typeof options.runner === 'function' ? options.runner : null;
  const logger = options.logger || console;
  const version = await readPackageVersion();
  const adapterList = getAdaptersSnapshot(adapters);
  const server = createServer(async (request, response) => {
    const url = new URL(request.url || '/', `http://${host}:${port}`);
    const pathName = stripTrailingSlash(url.pathname || '/');

    if (pathName === '/health') {
      if (request.method !== 'GET') {
        return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for /health.`));
      }
      return writeJsonResponse(response, {
        ok: true,
        service: 'opencrawler',
        version,
        time: new Date().toISOString(),
      });
    }

    if (pathName === '/api/v1/adapters') {
      if (request.method !== 'GET') {
        return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for /api/v1/adapters.`));
      }
      return writeJsonResponse(response, {
        ok: true,
        adapters: adapterList,
      });
    }

    if (pathName === '/api/v1/crawl/preview' || pathName === '/api/v1/crawl/run') {
      if (request.method !== 'POST') {
        return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for ${pathName}.`));
      }

      const auth = authorizeRequest(request, {
        requireApiKey,
        apiKey,
      });
      if (!auth.ok) {
        return writeErrorResponse(response, unauthorized(auth.error));
      }

      if (!runner) {
        return writeErrorResponse(response, internalError('Crawler runner is not configured.'));
      }

      const parsedBody = await parseJsonBody(request, maxRequestBytes);
      if (!parsedBody.ok) {
        return writeErrorResponse(response, toResultError(parsedBody));
      }
      const checked = validateCrawlRequest(parsedBody.value);
      if (!checked.ok) {
        return writeErrorResponse(response, badRequest(checked.error));
      }

      const normalized = normalizeCrawlRequest(checked.value);
      const requestArgs = mapCrawlRequest(normalized, pathName === '/api/v1/crawl/preview');

      try {
        const result = await runner(requestArgs, { logger, writeOutput: false });
        return writeJsonResponse(response, {
          ok: true,
          result,
        });
      } catch (error) {
        logger?.error?.(`crawl request failed: ${error?.message || error}`);
        return writeErrorResponse(response, internalError(error?.message || 'Crawl request failed.'));
      }
    }

    return writeErrorResponse(response, notFound(`No route matches ${pathName}.`));
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      server.off('error', reject);
      resolve();
    });
  });

  const serverAddress = server.address();
  const actualPort = typeof serverAddress === 'object' && serverAddress ? serverAddress.port : port;

  return {
    server,
    host,
    port: actualPort,
    close: () =>
      new Promise((resolve, reject) => {
        server.close((error) => {
          if (error) {
            return reject(error);
          }
          return resolve();
        });
      }),
    adapters: adapterList,
    runner,
  };
}
