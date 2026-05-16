import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import {
  badRequest,
  jobNotFinished,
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
import { createLocalStore } from '../storage/local-store.mjs';
import { isValidRunId } from '../storage/run-id.mjs';
import { isValidJobId } from '../jobs/job-id.mjs';
import { isTerminalJobStatus } from '../jobs/job-status.mjs';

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
    save: normalized.save,
    useDeepSeekFallback: normalized.useTemplateRepair,
  };

  if (preview) {
    request.maxPages = 1;
    request.maxDepth = 0;
    request.scrapeContent = true;
    request.grabComments = false;
    request.useTemplateRepair = false;
    request.useDeepSeekFallback = false;
    request.save = false;
  }

  return request;
}

export async function createApiServer(options = {}) {
  const port = parseApiInt(options.port, parseApiInt(process.env.OPENCRAWLER_API_PORT, 8787));
  const host = options.host || process.env.OPENCRAWLER_API_HOST || '127.0.0.1';
  const dataDir = options.dataDir || process.env.OPENCRAWLER_DATA_DIR || 'data';
  const maxRequestBytes = parseApiInt(
    options.maxRequestBytes,
    parseApiInt(process.env.OPENCRAWLER_API_MAX_REQUEST_BYTES, DEFAULT_MAX_REQUEST_BYTES),
  );
  const requireApiKey = parseApiBoolean(options.requireApiKey, parseApiBoolean(process.env.OPENCRAWLER_REQUIRE_API_KEY, false));
  const apiKey = options.apiKey ?? process.env.OPENCRAWLER_API_KEY;
  const adapters = options.adapters;
  const runner = typeof options.runner === 'function' ? options.runner : null;
  const jobRunner = options.jobRunner || null;
  const logger = options.logger || console;
  const configuredStorage = options.storage || null;
  const resolveStore = () => configuredStorage || createLocalStore({ dataDir });
  const version = await readPackageVersion();
  const adapterList = getAdaptersSnapshot(adapters);

  function toRunIdRunPath(pathName) {
    if (pathName === '/api/v1/runs') {
      return null;
    }
    if (!pathName.startsWith('/api/v1/runs/')) {
      return null;
    }
    const idPart = pathName.slice('/api/v1/runs/'.length);
    if (!idPart) {
      return null;
    }
    try {
      return decodeURIComponent(idPart);
    } catch {
      return '';
    }
  }

  function toJobRoute(pathName) {
    if (!pathName.startsWith('/api/v1/jobs')) {
      return null;
    }
    if (pathName === '/api/v1/jobs') {
      return { id: null, segments: [] };
    }
    if (!pathName.startsWith('/api/v1/jobs/')) {
      return null;
    }
    const rest = pathName.slice('/api/v1/jobs/'.length);
    if (!rest) {
      return null;
    }

    const parts = rest.split('/').filter(Boolean);
    try {
      return {
        id: parts.length > 0 ? decodeURIComponent(parts[0]) : '',
        segments: parts.slice(1),
      };
    } catch {
      return {
        id: '',
        segments: parts,
      };
    }
  }

  const server = createServer(async (request, response) => {
    const url = new URL(request.url || '/', `http://${host}:${port}`);
    const pathName = stripTrailingSlash(url.pathname || '/');
    const runId = toRunIdRunPath(pathName);
    const jobRoute = toJobRoute(pathName);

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

    if (pathName === '/api/v1/crawl/jobs') {
      const auth = authorizeRequest(request, {
        requireApiKey,
        apiKey,
      });
      if (!auth.ok) {
        return writeErrorResponse(response, unauthorized(auth.error));
      }

      if (request.method !== 'POST') {
        return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for ${pathName}.`));
      }
      if (!jobRunner) {
        return writeErrorResponse(response, internalError('Job runner is not configured.'));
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
      const requestArgs = mapCrawlRequest(normalized, false);
      try {
        const job = await jobRunner.submitJob(requestArgs);
        return writeJsonResponse(response, {
          ok: true,
          jobId: job.jobId,
          status: job.status,
        });
      } catch (error) {
        logger?.error?.(`submit job failed: ${error?.message || error}`);
        return writeErrorResponse(response, badRequest(error?.message || 'Failed to submit job.'));
      }
    }

    if (pathName === '/api/v1/jobs' || jobRoute?.id) {
      const auth = authorizeRequest(request, {
        requireApiKey,
        apiKey,
      });
      if (!auth.ok) {
        return writeErrorResponse(response, unauthorized(auth.error));
      }
      if (!jobRunner) {
        return writeErrorResponse(response, internalError('Job runner is not configured.'));
      }

      if (pathName === '/api/v1/jobs') {
        if (request.method !== 'GET') {
          return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for ${pathName}.`));
        }
        const jobs = await jobRunner.listJobs({
          limit: parseApiInt(url.searchParams.get('limit'), 20),
          status: url.searchParams.get('status'),
        });
        return writeJsonResponse(response, {
          ok: true,
          jobs,
        });
      }

      const jobId = jobRoute.id;
      const sub = jobRoute.segments;
      const action = sub[0] || '';

      if (!isValidJobId(jobId)) {
        return writeErrorResponse(response, badRequest('Invalid jobId.'));
      }
      const job = jobRunner.getJob(jobId);
      if (!job) {
        return writeErrorResponse(response, notFound('Job not found.'));
      }

      if (action === 'result') {
        if (request.method !== 'GET') {
          return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for ${pathName}.`));
        }
        if (!isTerminalJobStatus(job.status)) {
          return writeErrorResponse(response, jobNotFinished('Job is still running'));
        }
        const result = jobRunner.getJobResult(jobId);
        if (!result) {
          return writeErrorResponse(
            response,
            badRequest(`No result available for job ${jobId} (status: ${job.status}).`),
          );
        }
        return writeJsonResponse(response, {
          ok: true,
          result,
        });
      }

      if (action === 'cancel') {
        if (request.method !== 'POST') {
          return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for ${pathName}.`));
        }
        const nextJob = await jobRunner.cancelJob(jobId);
        return writeJsonResponse(response, {
          ok: true,
          jobId,
          status: nextJob?.status || 'unknown',
        });
      }

      if (request.method !== 'GET') {
        return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for ${pathName}.`));
      }
      return writeJsonResponse(response, {
        ok: true,
        job,
      });
    }

    if (pathName === '/api/v1/runs' || runId) {
      const auth = authorizeRequest(request, {
        requireApiKey,
        apiKey,
      });
      if (!auth.ok) {
        return writeErrorResponse(response, unauthorized(auth.error));
      }

      const store = resolveStore();
      if (pathName === '/api/v1/runs') {
        if (request.method !== 'GET') {
          return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for ${pathName}.`));
        }
        const runs = await store.listRuns({
          limit: parseApiInt(url.searchParams.get('limit'), 20),
        });
        return writeJsonResponse(response, {
          ok: true,
          runs,
        });
      }

      if (!isValidRunId(runId)) {
        return writeErrorResponse(response, badRequest('Invalid runId.'));
      }
      if (request.method === 'GET') {
        const record = await store.getRun(runId);
        if (!record) {
          return writeErrorResponse(response, notFound('Run not found.'));
        }
        return writeJsonResponse(response, {
          ok: true,
          run: record,
        });
      }
      if (request.method === 'DELETE') {
        const deleted = await store.deleteRun(runId);
        return writeJsonResponse(response, {
          ok: true,
          deleted,
        });
      }
      return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for ${pathName}.`));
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
      const runStorage = requestArgs.save ? resolveStore() : null;

      try {
        const result = await runner(requestArgs, {
          logger,
          writeOutput: false,
          ...(runStorage ? { storage: runStorage } : {}),
        });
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
