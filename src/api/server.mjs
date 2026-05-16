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
import {
  normalizeCrawlRequest,
  parseJsonBody,
  validateCrawlRequest,
  validateCrawlStartRequest,
} from './request-validation.mjs';
import { createBilibiliMockCrawlResult } from './bilibili-mock.mjs';
import { createLocalStore } from '../storage/local-store.mjs';
import { isValidRunId } from '../storage/run-id.mjs';
import { isValidJobId } from '../jobs/job-id.mjs';
import { isTerminalJobStatus } from '../jobs/job-status.mjs';
import { defaultTools } from '../tools/default-tools.mjs';
import { invokeToolDefinition, validateToolManifest } from '../tools/registry.mjs';
import { createAgentRuntime } from '../agent/agent-runtime.mjs';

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
  const mode = normalizeMode(adapter.mode);
  const caps = normalizeCapabilityMetadata(adapter.capabilities || {});
  const safety = normalizeSafety(adapter.safetyStatus || adapter.safety || {});

  const selectableForMock =
    typeof adapter.selectableForMock === 'boolean'
      ? adapter.selectableForMock
      : Boolean(caps.mock || caps.publicMode || mode === 'mock' || mode === 'public' || mode === 'official_api_planned');
  const selectableForReal =
    typeof adapter.selectableForReal === 'boolean'
      ? adapter.selectableForReal
      : Boolean(caps.realModeAvailable || caps.realModeEnabled);

  return {
    id: String(adapter.id || ''),
    name: String(adapter.name || ''),
    display_name: String(adapter.displayName || adapter.name || ''),
    mode,
    status: deriveAdapterStatus(mode, caps),
    selectable: Boolean(adapter.selectable || selectableForMock || selectableForReal),
    selectable_for_mock: selectableForMock,
    selectable_for_real: selectableForReal,
    real_mode_available: Boolean(caps.realModeAvailable),
    real_mode_enabled: Boolean(caps.realModeEnabled),
    official_api_planned: Boolean(caps.officialApiPlanned),
    requires_credentials: Boolean(caps.requiresCredentials),
    capabilities: {
      search: Boolean(caps.search),
      detail: Boolean(caps.detail),
      comments: Boolean(caps.comments),
      nested_comments: Boolean(caps.nestedComments),
      creator: Boolean(caps.creator),
      feed: Boolean(caps.feed),
      sitemap: Boolean(caps.sitemap),
      generic_web: Boolean(caps.genericWeb),
      mock: Boolean(caps.mock),
      public_mode: Boolean(caps.publicMode),
    },
    safety: {
      public_web_only: Boolean(safety.publicWebOnly),
      no_login: Boolean(safety.noLogin),
      no_cookies: Boolean(safety.noCookies),
      no_captcha_bypass: Boolean(safety.noCaptchaBypass),
      no_proxy_rotation: Boolean(safety.noProxyRotation),
      no_private_network: Boolean(safety.noPrivateNetworkAccess),
      notes: safety.notes || [],
    },
    content: typeof adapter.extractContent === 'function',
    comments: typeof adapter.extractComments === 'function',
  };
}

function normalizeMode(value) {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (typeof candidate === 'string' && candidate.trim()) {
    return candidate.trim();
  }
  return 'public';
}

function normalizeCapabilityMetadata(value) {
  return value && typeof value === 'object' ? value : {};
}

function normalizeSafety(value) {
  if (value && typeof value === 'object') {
    return {
      publicWebOnly: Boolean(value.publicWebOnly),
      noLogin: Boolean(value.noLogin),
      noCookies: Boolean(value.noCookies),
      noCaptchaBypass: Boolean(value.noCaptchaBypass),
      noProxyRotation: Boolean(value.noProxyRotation),
      noPrivateNetworkAccess: Boolean(value.noPrivateNetworkAccess),
      notes: Array.isArray(value.notes) ? value.notes.filter((item) => typeof item === 'string') : [],
    };
  }
  return {
    publicWebOnly: true,
    noLogin: true,
    noCookies: true,
    noCaptchaBypass: true,
    noProxyRotation: true,
    noPrivateNetworkAccess: true,
    notes: [],
  };
}

function deriveAdapterStatus(mode, caps) {
  if (Boolean(caps?.realModeEnabled)) {
    return 'real_enabled';
  }
  if (Boolean(caps?.mock)) {
    return 'mock_enabled';
  }
  if (Boolean(caps?.publicMode)) {
    return 'public';
  }
  if (mode === 'official_api_planned') {
    return 'official_api_planned';
  }
  if (mode === 'real_disabled') {
    return 'real_disabled';
  }
  return mode || 'public';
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

function normalizeToolRecord(tool) {
  if (!tool || typeof tool !== 'object') {
    return null;
  }
  validateToolManifest(tool);
  return tool;
}

function getToolsSnapshot(tools) {
  const source = Array.isArray(tools) ? tools : defaultTools;
  return source.map(normalizeToolRecord).filter(Boolean);
}

function writeToolErrorResponse(response, status, code, message) {
  return writeJsonResponse(response, {
    ok: false,
    error: {
      code,
      message,
    },
  }, status);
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
  const tools = getToolsSnapshot(options.tools);
  const configuredStorage = options.storage || null;
  const resolveStore = () => configuredStorage || createLocalStore({ dataDir });
  const toolRegistry = {
    getTools: () => tools,
    getTool: (name) => tools.find((tool) => tool.manifest.name === name) || null,
    invokeTool: (name, input, context = {}) => {
      const tool = tools.find((entry) => entry.manifest.name === name);
      if (!tool) {
        return {
          ok: false,
          tool: name,
          requestId: context.requestId || '',
          output: null,
          error: {
            code: 'TOOL_NOT_FOUND',
            message: `Tool not found: ${name}.`,
          },
          metadata: {},
        };
      }
      return invokeToolDefinition(tool, input, {
        runner,
        jobRunner,
        storage: resolveStore(),
        logger,
        exportDir: options.exportDir || process.env.OPENCRAWLER_EXPORT_DIR || 'exports',
        ...context,
      });
    },
  };
  const agentRuntime = options.agentRuntime || createAgentRuntime({
    toolRegistry,
    sessionStore: options.sessionStore,
    planner: options.planner,
    logger,
    maxToolCalls: parseApiInt(options.agentMaxToolCalls, 3),
  });
  const version = await readPackageVersion();
  const getAdapterList = () => getAdaptersSnapshot(adapters);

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

  function toToolRoute(pathName) {
    if (!pathName.startsWith('/api/v1/tools')) {
      return null;
    }
    if (pathName === '/api/v1/tools') {
      return { name: null, action: '' };
    }
    if (!pathName.startsWith('/api/v1/tools/')) {
      return null;
    }

    const rest = pathName.slice('/api/v1/tools/'.length);
    const parts = rest.split('/').filter(Boolean);
    try {
      return {
        name: parts.length > 0 ? decodeURIComponent(parts[0]) : '',
        action: parts[1] || '',
      };
    } catch {
      return {
        name: '',
        action: parts[1] || '',
      };
    }
  }

  function toAdapterRoute(pathName) {
    if (!pathName.startsWith('/api/v1/adapters/')) {
      return null;
    }
    const rest = pathName.slice('/api/v1/adapters/'.length);
    if (!rest) {
      return null;
    }
    const parts = rest.split('/').filter(Boolean);
    try {
      return {
        id: parts.length > 0 ? decodeURIComponent(parts[0]) : '',
      };
    } catch {
      return {
        id: '',
      };
    }
  }

  function toAgentSessionRoute(pathName) {
    if (!pathName.startsWith('/api/v1/agent/sessions/')) {
      return null;
    }
    const rest = pathName.slice('/api/v1/agent/sessions/'.length);
    if (!rest) {
      return '';
    }
    try {
      return decodeURIComponent(rest.split('/')[0] || '');
    } catch {
      return '';
    }
  }

  const server = createServer(async (request, response) => {
    const url = new URL(request.url || '/', `http://${host}:${port}`);
    const pathName = stripTrailingSlash(url.pathname || '/');
    const runId = toRunIdRunPath(pathName);
    const jobRoute = toJobRoute(pathName);
    const toolRoute = toToolRoute(pathName);
    const adapterRoute = toAdapterRoute(pathName);
    const agentSessionId = toAgentSessionRoute(pathName);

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
        adapters: getAdapterList(),
      });
    }

    if (adapterRoute) {
      const auth = authorizeRequest(request, {
        requireApiKey,
        apiKey,
      });
      if (!auth.ok) {
        return writeErrorResponse(response, unauthorized(auth.error));
      }
      if (request.method !== 'GET') {
        return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for /api/v1/adapters/${adapterRoute.id}.`));
      }
      const adapter = getAdapterList().find((entry) => entry.id === adapterRoute.id);
      if (!adapter) {
        return writeJsonResponse(response, {
          ok: false,
          error: {
            code: 'ADAPTER_NOT_FOUND',
            message: `Adapter not found: ${adapterRoute.id}`,
          },
        }, 404);
      }
      return writeJsonResponse(response, {
        ok: true,
        adapter,
      });
    }

    if (pathName === '/api/v1/agent/run' || agentSessionId !== null) {
      const auth = authorizeRequest(request, {
        requireApiKey,
        apiKey,
      });
      if (!auth.ok) {
        return writeErrorResponse(response, unauthorized(auth.error));
      }

      if (pathName === '/api/v1/agent/run') {
        if (request.method !== 'POST') {
          return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for ${pathName}.`));
        }

        const parsedBody = await parseJsonBody(request, maxRequestBytes);
        if (!parsedBody.ok) {
          return writeErrorResponse(response, toResultError(parsedBody));
        }
        const body = parsedBody.value || {};
        if (typeof body.input !== 'string' || !body.input.trim()) {
          return writeErrorResponse(response, badRequest('Field "input" must be a non-empty string.'));
        }

        const result = await agentRuntime.runAgent({
          input: body.input,
          sessionId: typeof body.sessionId === 'string' ? body.sessionId : '',
          userId: typeof body.userId === 'string' ? body.userId : '',
          maxToolCalls: parseApiInt(body.maxToolCalls, 3),
        });
        if (!result.ok) {
          return writeErrorResponse(response, badRequest(result.error?.message || 'Agent run failed.'));
        }
        return writeJsonResponse(response, {
          ok: true,
          result,
        });
      }

      if (request.method !== 'GET') {
        return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for ${pathName}.`));
      }

      try {
        const session = agentRuntime.getSession(agentSessionId);
        if (!session) {
          return writeErrorResponse(response, notFound('Agent session not found.'));
        }
        return writeJsonResponse(response, {
          ok: true,
          session,
          messages: agentRuntime.listMessages(agentSessionId, {
            limit: parseApiInt(url.searchParams.get('limit'), 100),
          }),
        });
      } catch (error) {
        return writeErrorResponse(response, badRequest(error?.message || 'Invalid sessionId.'));
      }
    }

    if (toolRoute) {
      const auth = authorizeRequest(request, {
        requireApiKey,
        apiKey,
      });
      if (!auth.ok) {
        return writeErrorResponse(response, unauthorized(auth.error));
      }

      if (toolRoute.name === null) {
        if (request.method !== 'GET') {
          return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for ${pathName}.`));
        }
        return writeJsonResponse(response, {
          ok: true,
          tools: tools.map((tool) => tool.manifest),
        });
      }

      const tool = tools.find((entry) => entry.manifest.name === toolRoute.name);
      if (!tool) {
        return writeToolErrorResponse(response, 404, 'TOOL_NOT_FOUND', `Tool not found: ${toolRoute.name}.`);
      }

      if (!toolRoute.action) {
        if (request.method !== 'GET') {
          return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for ${pathName}.`));
        }
        return writeJsonResponse(response, {
          ok: true,
          tool: tool.manifest,
        });
      }

      if (toolRoute.action !== 'invoke') {
        return writeToolErrorResponse(response, 404, 'TOOL_NOT_FOUND', `Tool route not found: ${pathName}.`);
      }
      if (request.method !== 'POST') {
        return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for ${pathName}.`));
      }

      const parsedBody = await parseJsonBody(request, maxRequestBytes);
      if (!parsedBody.ok) {
        return writeErrorResponse(response, toResultError(parsedBody));
      }

      const body = parsedBody.value || {};
      const result = await invokeToolDefinition(tool, body.input || {}, {
        runner,
        jobRunner,
        storage: resolveStore(),
        logger,
        requestId: typeof body.requestId === 'string' ? body.requestId : '',
        sessionId: typeof body.sessionId === 'string' ? body.sessionId : '',
        userId: typeof body.userId === 'string' ? body.userId : '',
        exportDir: options.exportDir || process.env.OPENCRAWLER_EXPORT_DIR || 'exports',
      });

      if (!result.ok) {
        const code = result.error?.code || 'TOOL_INVOCATION_FAILED';
        const status = code === 'INVALID_TOOL_INPUT' ? 400 : code === 'TOOL_NOT_FOUND' ? 404 : 500;
        return writeToolErrorResponse(response, status, code, result.error?.message || 'Tool invocation failed.');
      }

      return writeJsonResponse(response, {
        ok: true,
        result,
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

    if (pathName === '/api/v1/crawl/start') {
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

      const parsedBody = await parseJsonBody(request, maxRequestBytes);
      if (!parsedBody.ok) {
        return writeErrorResponse(response, toResultError(parsedBody));
      }
      const checked = validateCrawlStartRequest(parsedBody.value);
      if (!checked.ok) {
        return writeErrorResponse(response, badRequest(checked.error));
      }

      return writeJsonResponse(response, {
        ok: true,
        result: createBilibiliMockCrawlResult(),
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
    adapters: getAdapterList(),
    runner,
  };
}
