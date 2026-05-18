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
  normalizeExtractPreviewRequest,
  normalizeMapRequest,
  normalizePlatformBatchRequest,
  normalizePlatformTaskRequest,
  normalizeDiscoverAndStartRequest,
  parseJsonBody,
  validateCrawlRequest,
  validateDiscoverAndStartRequest,
  validateExtractPreviewRequest,
  validateMapRequest,
  validatePlatformBatchRequest,
  validatePlatformTaskRequest,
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
import { fetchHtml } from '../core/fetcher.mjs';
import { discoverMapPage } from '../discovery/site-map.mjs';
import { buildCrawlSeedsFromDiscovery } from '../discovery/seed-builder.mjs';
import { previewExtractArticle } from '../parser/content-extractor-v2.mjs';
import { loadDefaultProfile } from '../parser/profile-loader.mjs';
import { createCrawlCache } from '../cache/crawl-cache.mjs';
import { createObservabilityCollector } from '../core/observability.mjs';
import { routePlatformTask } from '../adapters/task-router.mjs';
import { runPlatformBatch } from '../platforms/batch-runner.mjs';
import { createPlatformBatchStore } from '../platforms/batch-store.mjs';
import { exportBatchResult } from '../platforms/batch-exporter.mjs';
import { isValidPlatformBatchId } from '../platforms/batch-id.mjs';
import { replayPlatformBatch } from '../platforms/batch-replay.mjs';
import {
  getPlatformReadiness,
  listPlatformReadiness,
  loadPlatformReadiness,
  mergeReadinessIntoAdapterMetadata,
} from '../platforms/readiness.mjs';
import {
  getPlatformAccessEntry,
  listPlatformAccessInventory,
  loadPlatformAccessInventory,
  mergeAccessInventoryIntoAdapterMetadata,
} from '../platforms/platform-access-inventory.mjs';
import { assertRealModeAllowed } from '../platforms/real-mode-guard.mjs';
import { loadBilibiliOfficialApiContract } from '../platforms/bilibili_contract.mjs';
import {
  buildLiveSmokePlan,
  getLiveSmokeCandidate,
  isLiveSmokeEnabled,
  listLiveSmokeCandidates,
  loadLiveSmokeCandidates,
} from '../live/live-smoke-candidates.mjs';
import {
  getRealApiCandidate,
  getRecommendedFirstPrototype,
  listRealApiCandidates,
  loadRealApiReadinessReview,
} from '../platforms/real-api-readiness-review.mjs';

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

function buildMapBodyFromQuery(requestUrl) {
  return {
    url: requestUrl.searchParams.get('url') || '',
    max_urls: requestUrl.searchParams.get('max_urls') || requestUrl.searchParams.get('maxUrls'),
    include_external:
      requestUrl.searchParams.get('include_external') || requestUrl.searchParams.get('includeExternal'),
    include_feeds: requestUrl.searchParams.get('include_feeds') || requestUrl.searchParams.get('includeFeeds'),
    include_sitemaps:
      requestUrl.searchParams.get('include_sitemaps') || requestUrl.searchParams.get('includeSitemaps'),
    use_cache: requestUrl.searchParams.get('use_cache') || requestUrl.searchParams.get('useCache'),
    cache_ttl_seconds:
      requestUrl.searchParams.get('cache_ttl_seconds') || requestUrl.searchParams.get('cacheTtlSeconds'),
    dedupe: requestUrl.searchParams.get('dedupe'),
  };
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

function normalizeAdapterRecord(adapter, readinessConfig = null, accessInventoryConfig = null) {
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

  const baseRecord = mergeReadinessIntoAdapterMetadata({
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
  }, readinessConfig);
  return mergeAccessInventoryIntoAdapterMetadata(baseRecord, accessInventoryConfig);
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

function collectWarningsFromItem(item = {}) {
  const warnings = [];
  if (Array.isArray(item.warnings)) {
    warnings.push(...item.warnings);
  }
  if (Array.isArray(item.metadata?.warnings)) {
    warnings.push(...item.metadata.warnings);
  }
  if (Array.isArray(item.comments?.warnings)) {
    warnings.push(...item.comments.warnings);
  }
  return warnings.filter(Boolean);
}

function buildDebugRecommendations({ summary = {}, errors = [], warnings = [], failedItems = [] }) {
  const recommendations = [];
  const byError = summary.by_error_code || {};
  const byWarning = summary.by_warning_code || {};
  if ((byError.rate_limited || 0) > 0 || errors.some((error) => error.code === 'rate_limited')) {
    recommendations.push('Increase per-host delay or lower crawl concurrency for this target.');
  }
  if ((byWarning.low_quality_extraction || 0) > 0 || warnings.some((warning) => warning.code === 'low_quality_extraction')) {
    recommendations.push('Review selector profiles or try optional browser rendering for public JavaScript-heavy pages.');
  }
  if ((byError.duplicate_url || 0) > 0 || (byWarning.duplicate_skipped || 0) > 0) {
    recommendations.push('Tighten discovery filters when many duplicate URLs are being skipped.');
  }
  if ((byError.robots_disallowed || 0) > 0) {
    recommendations.push('Reduce target scope or choose URLs allowed by robots policy.');
  }
  if (failedItems.length > 0 && recommendations.length === 0) {
    recommendations.push('Inspect failed item error codes and retry only safe public URLs.');
  }
  return recommendations;
}

function buildRunDebugReport(runId, record = {}) {
  const result = record.result || {};
  const items = Array.isArray(record.items) ? record.items : Array.isArray(result.items) ? result.items : [];
  const events = Array.isArray(record.events) ? record.events : [];
  const failedItems = items.filter((item) => item?.error || item?.errorDetail).slice(0, 20);
  const errors = [
    ...(Array.isArray(record.errors) ? record.errors : []),
    ...items.map((item) => item?.errorDetail || item?.metadata?.error).filter(Boolean),
    ...events.map((event) => event?.metadata?.error).filter(Boolean),
  ].slice(0, 100);
  const warnings = [
    ...items.flatMap(collectWarningsFromItem),
    ...events.flatMap((event) => (Array.isArray(event?.metadata?.warnings) ? event.metadata.warnings : [])),
  ].slice(0, 100);
  const summary = result.stats?.observability || {
    events_total: events.length,
    errors_total: errors.length,
    warnings_total: warnings.length,
    by_error_code: errors.reduce((out, error) => {
      if (error?.code) {
        out[error.code] = (out[error.code] || 0) + 1;
      }
      return out;
    }, {}),
    by_warning_code: warnings.reduce((out, warning) => {
      if (warning?.code) {
        out[warning.code] = (out[warning.code] || 0) + 1;
      }
      return out;
    }, {}),
  };

  return {
    ok: true,
    run_id: runId,
    summary,
    errors,
    warnings,
    failed_items: failedItems,
    recommendations: buildDebugRecommendations({
      summary,
      errors,
      warnings,
      failedItems,
    }),
  };
}

function stripTrailingSlash(value) {
  if (!value || value === '/') {
    return value;
  }
  return value.endsWith('/') ? value.slice(0, -1) : value;
}

function getAdaptersSnapshot(adapters, readinessConfig = null, accessInventoryConfig = null) {
  const source = Array.isArray(adapters) ? adapters : getAdapters();
  return source
    .map((adapter) => normalizeAdapterRecord(adapter, readinessConfig, accessInventoryConfig))
    .filter((entry) => entry && entry.id && entry.name);
}

function buildPlatformTaskMetadata(adapterRecord, taskResult, mode) {
  return {
    mock: mode === 'mock',
    mode,
    real_mode_available: Boolean(adapterRecord?.real_mode_available),
    real_mode_enabled: Boolean(adapterRecord?.real_mode_enabled),
    official_api_planned: Boolean(adapterRecord?.official_api_planned),
    requires_credentials: Boolean(adapterRecord?.requires_credentials),
    selectable_for_real: Boolean(adapterRecord?.selectable_for_real),
    ...(taskResult?.metadata || {}),
  };
}

function platformTaskErrorFromResult(taskResult) {
  const message = taskResult?.error || 'Platform task failed.';
  const metadata = taskResult?.metadata || {};
  if (String(message).includes('does not support task')) {
    return {
      status: 400,
      code: 'PLATFORM_TASK_NOT_SUPPORTED',
      message,
    };
  }
  if (metadata.requestedPlatform) {
    return {
      status: 404,
      code: 'PLATFORM_NOT_FOUND',
      message: `Platform not found or task not available: ${metadata.requestedPlatform}`,
    };
  }
  return {
    status: 400,
    code: 'PLATFORM_TASK_NOT_SUPPORTED',
    message,
  };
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

function writeCodeErrorResponse(response, status, code, message, metadata) {
  return writeJsonResponse(response, {
    ok: false,
    error: {
      code,
      message,
      ...(metadata ? { metadata } : {}),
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
  const discoveryFetcher = typeof options.discoveryFetcher === 'function' ? options.discoveryFetcher : null;
  const configuredStorage = options.storage || null;
  const cacheDir = options.cacheDir || process.env.OPENCRAWLER_CACHE_DIR || '.opencrawler_cache';
  const platformBatchExportDir = options.platformBatchExportDir || process.env.OPENCRAWLER_EXPORT_DIR || 'exports';
  const readinessConfig = options.platformReadinessConfig || await loadPlatformReadiness(options.platformReadinessPath);
  const platformAccessInventory =
    options.platformAccessInventory || await loadPlatformAccessInventory(options.platformAccessInventoryPath);
  const bilibiliOfficialApiContract =
    options.bilibiliOfficialApiContract || await loadBilibiliOfficialApiContract(options.bilibiliOfficialApiContractPath);
  const liveSmokeCandidatesConfig =
    options.liveSmokeCandidatesConfig || await loadLiveSmokeCandidates(options.liveSmokeCandidatesPath);
  const realApiReadinessReview =
    options.realApiReadinessReview || await loadRealApiReadinessReview(options.realApiReadinessReviewPath);
  const liveSmokeEnv = options.liveSmokeEnv || process.env;
  const observability = options.observability || createObservabilityCollector();
  const resolveStore = () => configuredStorage || createLocalStore({ dataDir });
  const resolvePlatformBatchStore = () => options.platformBatchStore || createPlatformBatchStore({ dataDir });
  const resolveCache = (cacheOptions = {}) => createCrawlCache({
    cacheDir,
    ttlSeconds: cacheOptions.cacheTtlSeconds || cacheOptions.cache_ttl_seconds,
    enabled: cacheOptions.enabled !== false,
  });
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
  const getAdapterList = () => getAdaptersSnapshot(adapters, readinessConfig, platformAccessInventory);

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

  function toRunDebugReportRoute(pathName) {
    if (!pathName.startsWith('/api/v1/runs/')) {
      return null;
    }
    const parts = pathName.slice('/api/v1/runs/'.length).split('/').filter(Boolean);
    if (parts.length !== 2 || parts[1] !== 'debug-report') {
      return null;
    }
    try {
      return decodeURIComponent(parts[0]);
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

  function toPlatformBatchRoute(pathName) {
    if (pathName === '/api/v1/platforms/batches') {
      return { collection: true, id: null, action: '' };
    }
    if (!pathName.startsWith('/api/v1/platforms/batches/')) {
      return null;
    }
    const rest = pathName.slice('/api/v1/platforms/batches/'.length);
    const parts = rest.split('/').filter(Boolean);
    try {
      return {
        collection: false,
        id: parts.length > 0 ? decodeURIComponent(parts[0]) : '',
        action: parts[1] || '',
      };
    } catch {
      return {
        collection: false,
        id: '',
        action: parts[1] || '',
      };
    }
  }

  function toRealApiReadinessRoute(pathName) {
    if (pathName === '/api/v1/platforms/real-api-readiness') {
      return { collection: true, id: '' };
    }
    if (pathName.startsWith('/api/v1/platforms/real-api-readiness/')) {
      const rest = pathName.slice('/api/v1/platforms/real-api-readiness/'.length);
      if (!rest) {
        return { collection: false, id: '' };
      }
      try {
        return {
          collection: false,
          id: decodeURIComponent(rest.split('/').filter(Boolean)[0] || ''),
        };
      } catch {
        return {
          collection: false,
          id: '',
        };
      }
    }
    return null;
  }

  function toPlatformAccessInventoryRoute(pathName) {
    if (pathName === '/api/v1/platforms/access-inventory') {
      return { collection: true, id: '' };
    }
    if (pathName.startsWith('/api/v1/platforms/access-inventory/')) {
      const rest = pathName.slice('/api/v1/platforms/access-inventory/'.length);
      if (!rest) {
        return { collection: false, id: '' };
      }
      try {
        return {
          collection: false,
          id: decodeURIComponent(rest.split('/').filter(Boolean)[0] || ''),
        };
      } catch {
        return {
          collection: false,
          id: '',
        };
      }
    }
    return null;
  }

  function toPlatformReadinessRoute(pathName) {
    if (pathName === '/api/v1/platforms/readiness') {
      return { collection: true, id: '' };
    }
    if (!pathName.startsWith('/api/v1/platforms/readiness/')) {
      return null;
    }
    const rest = pathName.slice('/api/v1/platforms/readiness/'.length);
    if (!rest) {
      return { collection: false, id: '' };
    }
    try {
      return {
        collection: false,
        id: decodeURIComponent(rest.split('/').filter(Boolean)[0] || ''),
      };
    } catch {
      return {
        collection: false,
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
    const debugRunId = toRunDebugReportRoute(pathName);
    const jobRoute = toJobRoute(pathName);
    const toolRoute = toToolRoute(pathName);
    const adapterRoute = toAdapterRoute(pathName);
    const platformBatchRoute = toPlatformBatchRoute(pathName);
    const platformAccessInventoryRoute = toPlatformAccessInventoryRoute(pathName);
    const realApiReadinessRoute = toRealApiReadinessRoute(pathName);
    const platformReadinessRoute = toPlatformReadinessRoute(pathName);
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

    if (
      pathName === '/api/v1/live-smoke/candidates' ||
      pathName.startsWith('/api/v1/live-smoke/candidates/') ||
      pathName === '/api/v1/live-smoke/plan'
    ) {
      const auth = authorizeRequest(request, {
        requireApiKey,
        apiKey,
      });
      if (!auth.ok) {
        return writeErrorResponse(response, unauthorized(auth.error));
      }

      if (pathName === '/api/v1/live-smoke/plan') {
        if (request.method !== 'POST') {
          return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for ${pathName}.`));
        }
        const parsedBody = await parseJsonBody(request, maxRequestBytes);
        if (!parsedBody.ok) {
          return writeErrorResponse(response, toResultError(parsedBody));
        }
        const plan = buildLiveSmokePlan(parsedBody.value || {}, liveSmokeCandidatesConfig, liveSmokeEnv);
        if (!plan.ok) {
          return writeCodeErrorResponse(
            response,
            404,
            'LIVE_SMOKE_CANDIDATE_NOT_FOUND',
            `Live smoke candidate not found: ${plan.missing.join(', ')}`,
          );
        }
        return writeJsonResponse(response, plan);
      }

      if (request.method !== 'GET') {
        return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for ${pathName}.`));
      }

      if (pathName === '/api/v1/live-smoke/candidates') {
        return writeJsonResponse(response, {
          ok: true,
          enabled: isLiveSmokeEnabled(liveSmokeEnv),
          requires_env: liveSmokeCandidatesConfig.requires_env,
          enabled_by_default: false,
          max_urls_per_run: liveSmokeCandidatesConfig.max_urls_per_run,
          default_timeout_ms: liveSmokeCandidatesConfig.default_timeout_ms,
          default_delay_ms: liveSmokeCandidatesConfig.default_delay_ms,
          candidates: listLiveSmokeCandidates(liveSmokeCandidatesConfig),
        });
      }

      const adapterId = decodeURIComponent(pathName.slice('/api/v1/live-smoke/candidates/'.length));
      const candidate = getLiveSmokeCandidate(adapterId, liveSmokeCandidatesConfig);
      if (!candidate) {
        return writeCodeErrorResponse(
          response,
          404,
          'LIVE_SMOKE_CANDIDATE_NOT_FOUND',
          `Live smoke candidate not found: ${adapterId}`,
        );
      }
      return writeJsonResponse(response, {
        ok: true,
        enabled: isLiveSmokeEnabled(liveSmokeEnv),
        requires_env: liveSmokeCandidatesConfig.requires_env,
        candidate,
      });
    }

    if (pathName === '/api/v1/cache/stats' || pathName === '/api/v1/cache/clear') {
      const auth = authorizeRequest(request, {
        requireApiKey,
        apiKey,
      });
      if (!auth.ok) {
        return writeErrorResponse(response, unauthorized(auth.error));
      }

      const cache = resolveCache();
      if (pathName === '/api/v1/cache/stats') {
        if (request.method !== 'GET') {
          return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for ${pathName}.`));
        }
        return writeJsonResponse(response, {
          ok: true,
          stats: await cache.getStats(),
        });
      }

      if (request.method !== 'POST') {
        return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for ${pathName}.`));
      }
      return writeJsonResponse(response, {
        ok: true,
        cleared: await cache.clear(),
      });
    }

    if (
      pathName === '/api/v1/observability/summary' ||
      pathName === '/api/v1/observability/errors' ||
      pathName === '/api/v1/observability/events'
    ) {
      const auth = authorizeRequest(request, {
        requireApiKey,
        apiKey,
      });
      if (!auth.ok) {
        return writeErrorResponse(response, unauthorized(auth.error));
      }
      if (request.method !== 'GET') {
        return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for ${pathName}.`));
      }
      if (pathName === '/api/v1/observability/summary') {
        return writeJsonResponse(response, {
          ok: true,
          summary: observability.getSummary(),
        });
      }
      if (pathName === '/api/v1/observability/errors') {
        return writeJsonResponse(response, {
          ok: true,
          errors: observability.getErrors(),
        });
      }
      return writeJsonResponse(response, {
        ok: true,
        events: observability.getEvents({
          run_id: url.searchParams.get('run_id') || '',
          level: url.searchParams.get('level') || '',
          type: url.searchParams.get('type') || '',
          limit: parseApiInt(url.searchParams.get('limit'), 100),
        }),
      });
    }

    if (pathName === '/api/v1/map') {
      if (request.method !== 'GET' && request.method !== 'POST') {
        return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for /api/v1/map.`));
      }

      const auth = authorizeRequest(request, {
        requireApiKey,
        apiKey,
      });
      if (!auth.ok) {
        return writeErrorResponse(response, unauthorized(auth.error));
      }

      let body = {};
      if (request.method === 'GET') {
        body = buildMapBodyFromQuery(url);
      } else {
        const parsedBody = await parseJsonBody(request, maxRequestBytes);
        if (!parsedBody.ok) {
          return writeErrorResponse(response, toResultError(parsedBody));
        }
        body = parsedBody.value;
      }

      const checked = validateMapRequest(body);
      if (!checked.ok) {
        return writeErrorResponse(response, badRequest(checked.error));
      }
      const normalized = normalizeMapRequest(checked.value);
      const mapFetcher = discoveryFetcher || ((resourceUrl, fetchOptions = {}) => fetchHtml(resourceUrl, {
        ...fetchOptions,
        useCache: normalized.use_cache,
        cacheTtlSeconds: normalized.cache_ttl_seconds,
        cacheDir,
        observability,
      }));
      const mapResult = await discoverMapPage(normalized.url, {
        maxUrls: normalized.max_urls,
        includeExternal: normalized.include_external,
        includeFeeds: normalized.include_feeds,
        includeSitemaps: normalized.include_sitemaps,
        fetcher: mapFetcher,
      });

      return writeJsonResponse(response, {
        ok: true,
        mode: 'public_safe',
        same_domain_only: normalized.include_external ? false : true,
        unsafe_urls_blocked: 0,
        discovery_sources: ['sitemap', 'rss', 'html_link', 'canonical', 'opengraph'],
        final_url: mapResult.finalUrl,
        ...mapResult,
        metadata: {
          ...(mapResult.metadata || {}),
          mode: 'public_safe',
          same_domain_only: normalized.include_external ? false : true,
          unsafe_urls_blocked: 0,
          discovery_sources: ['sitemap', 'rss', 'html_link', 'canonical', 'opengraph'],
        },
      });
    }

    if (pathName === '/api/v1/extract/preview') {
      if (request.method !== 'POST') {
        return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for /api/v1/extract/preview.`));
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
      const checked = validateExtractPreviewRequest(parsedBody.value);
      if (!checked.ok) {
        return writeErrorResponse(response, badRequest(checked.error));
      }

      const normalized = normalizeExtractPreviewRequest(checked.value);
      const profile = normalized.profile === 'generic' ? await loadDefaultProfile() : await loadDefaultProfile();
      const result = await previewExtractArticle(normalized, {
        profile,
        fetcher: discoveryFetcher || ((resourceUrl, fetchOptions = {}) => fetchHtml(resourceUrl, {
          ...fetchOptions,
          useCache: normalized.use_cache,
          cacheTtlSeconds: normalized.cache_ttl_seconds,
          cacheDir,
          observability,
        })),
      });
      if (!result.ok) {
        return writeErrorResponse(response, badRequest(result.error || 'Extraction preview failed.'));
      }
      return writeJsonResponse(response, {
        ok: true,
        mode: 'public_safe',
        adapter_id: 'generic_web',
        public_mode: true,
        requires_credentials: false,
        article: result.article,
        extraction: result.article.extraction,
        safety: {
          no_login: true,
          no_cookies: true,
          no_private_network: true,
        },
      });
    }

    if (pathName === '/api/v1/crawl/discover-and-start') {
      if (request.method !== 'POST') {
        return writeErrorResponse(
          response,
          methodNotAllowed(`Method ${request.method} is not supported for /api/v1/crawl/discover-and-start.`),
        );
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

      const checked = validateDiscoverAndStartRequest(parsedBody.value);
      if (!checked.ok) {
        return writeErrorResponse(response, badRequest(checked.error));
      }

      const normalized = normalizeDiscoverAndStartRequest(parsedBody.value);
      if (normalized.start_crawl && !runner) {
        return writeErrorResponse(response, internalError('Crawler runner is not configured.'));
      }

      const mapFetcher = discoveryFetcher || ((resourceUrl, fetchOptions = {}) => fetchHtml(resourceUrl, {
        ...fetchOptions,
        useCache: normalized.use_cache,
        cacheTtlSeconds: normalized.cache_ttl_seconds,
        cacheDir,
        observability,
      }));
      const mapResult = await discoverMapPage(normalized.url, {
        maxUrls: normalized.max_discovered_urls,
        includeExternal: normalized.include_external,
        includeFeeds: normalized.include_feeds,
        includeSitemaps: normalized.include_sitemaps,
        sameDomainOnly: normalized.same_domain_only,
        fetcher: mapFetcher,
      });

      const seeds = buildCrawlSeedsFromDiscovery(mapResult, {
        include_types: normalized.include_types,
        exclude_types: normalized.exclude_types,
        include_external: normalized.include_external,
        same_domain_only: normalized.same_domain_only,
        max_discovered_urls: normalized.max_discovered_urls,
        max_crawl_urls: normalized.max_crawl_urls,
        base_url: mapResult.finalUrl,
        dedupe: normalized.dedupe,
      });

      if (!normalized.start_crawl) {
        return writeJsonResponse(response, {
          ok: true,
          discovery: mapResult,
          seeds,
        });
      }

      let crawlResult;
      try {
        crawlResult = await runner(
          {
            urls: seeds.map((seed) => seed.url),
            maxPages: normalized.max_crawl_urls,
            maxDepth: 0,
            scrapeContent: true,
            grabComments: false,
            useRobots: false,
            useTemplateRepair: false,
            includeSubdomain: false,
            allowedDomains: normalized.same_domain_only ? [new URL(mapResult.finalUrl).hostname] : [],
            mode: 'default',
            platforms: normalized.platforms,
            useCache: normalized.use_cache,
            cacheTtlSeconds: normalized.cache_ttl_seconds,
            dedupe: normalized.dedupe,
            observability,
          },
          {
            logger,
            writeOutput: false,
            storage: resolveStore(),
            observability,
          },
        );
      } catch (error) {
        logger?.error?.(`discover-and-start failed: ${error?.message || error}`);
        return writeErrorResponse(response, internalError(error?.message || 'Crawl request failed.'));
      }

      return writeJsonResponse(response, {
        ok: true,
        discovery: mapResult,
        seeds,
        crawl: {
          started: true,
          run_id: crawlResult?.runId || null,
          items: Array.isArray(crawlResult?.items) ? crawlResult.items : [],
        },
      });
    }

    if (pathName === '/api/v1/platforms/task') {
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
      const checked = validatePlatformTaskRequest(parsedBody.value);
      if (!checked.ok) {
        return writeErrorResponse(response, badRequest(checked.error));
      }

      const normalized = normalizePlatformTaskRequest(checked.value);
      const requestedAdapterRecord = getAdapterList().find((entry) => entry.id === normalized.platform);
      if (normalized.mode !== 'mock') {
        if (!requestedAdapterRecord) {
          return writeCodeErrorResponse(response, 404, 'PLATFORM_NOT_FOUND', `Platform not found: ${normalized.platform}`);
        }
        const readiness = await getPlatformReadiness(normalized.platform, { config: readinessConfig });
        const guard = assertRealModeAllowed(normalized.platform, normalized.mode, readiness, requestedAdapterRecord, {
          task_type: normalized.task_type,
          access_inventory: getPlatformAccessEntry(normalized.platform, platformAccessInventory),
        });
        if (!guard.ok) {
          return writeCodeErrorResponse(response, 400, guard.error.code, guard.error.message, guard.error.metadata);
        }
      }
      const taskInput = {
        ...normalized.input,
        platform: normalized.platform,
        taskType: normalized.task_type,
      };
      const taskResult = await routePlatformTask(taskInput, {
        adapters: Array.isArray(adapters) ? adapters : undefined,
        mode: normalized.mode,
        metadata: {
          mode: normalized.mode,
        },
      });

      if (!taskResult.ok) {
        const error = platformTaskErrorFromResult(taskResult);
        return writeJsonResponse(response, {
          ok: false,
          error: {
            code: error.code,
            message: error.message,
          },
        }, error.status);
      }

      const adapterRecord = getAdapterList().find((entry) => entry.id === taskResult.adapterId);
      return writeJsonResponse(response, {
        ok: true,
        platform: taskResult.platform,
        task_type: taskResult.taskType,
        mode: normalized.mode,
        records: taskResult.records,
        cursor: taskResult.cursor,
        metadata: buildPlatformTaskMetadata(adapterRecord, taskResult, normalized.mode),
      });
    }

    if (pathName === '/api/v1/platforms/batch') {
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
      const checked = validatePlatformBatchRequest(parsedBody.value);
      if (!checked.ok) {
        return writeErrorResponse(response, badRequest(checked.error));
      }

      const normalized = normalizePlatformBatchRequest(checked.value);
      const adapterRecord = getAdapterList().find((entry) => entry.id === normalized.platform);
      if (normalized.mode !== 'mock') {
        if (!adapterRecord) {
          return writeCodeErrorResponse(response, 404, 'PLATFORM_NOT_FOUND', `Platform not found: ${normalized.platform}`);
        }
        const readiness = await getPlatformReadiness(normalized.platform, { config: readinessConfig });
        const guard = assertRealModeAllowed(normalized.platform, normalized.mode, readiness, adapterRecord, {
          task_type: Array.isArray(normalized.tasks) && normalized.tasks.includes('comments') ? 'comments' : '',
          access_inventory: getPlatformAccessEntry(normalized.platform, platformAccessInventory),
        });
        if (!guard.ok) {
          return writeCodeErrorResponse(response, 400, guard.error.code, guard.error.message, guard.error.metadata);
        }
      }
      const result = await runPlatformBatch(
        {
          ...normalized.input,
          ...normalized,
          dataDir,
        },
        {
          adapters: Array.isArray(adapters) ? adapters : undefined,
          batchStore: normalized.save ? resolvePlatformBatchStore() : null,
          dataDir,
        },
      );

      if (!result.ok) {
        const code = result.error?.code || 'PLATFORM_BATCH_FAILED';
        const status = code === 'PLATFORM_NOT_FOUND' ? 404 : 400;
        return writeCodeErrorResponse(response, status, code, result.error?.message || 'Platform batch failed.');
      }

      return writeJsonResponse(response, {
        ok: true,
        result,
      });
    }

    if (platformAccessInventoryRoute) {
      const auth = authorizeRequest(request, {
        requireApiKey,
        apiKey,
      });
      if (!auth.ok) {
        return writeErrorResponse(response, unauthorized(auth.error));
      }
      if (request.method !== 'GET') {
        return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for ${pathName}.`));
      }
      if (platformAccessInventoryRoute.collection) {
        return writeJsonResponse(response, {
          ok: true,
          platforms: listPlatformAccessInventory(platformAccessInventory),
        });
      }
      const access = getPlatformAccessEntry(platformAccessInventoryRoute.id, platformAccessInventory);
      if (!access) {
        return writeCodeErrorResponse(response, 404, 'PLATFORM_NOT_FOUND', `Platform not found: ${platformAccessInventoryRoute.id}`);
      }
      return writeJsonResponse(response, {
        ok: true,
        access,
      });
    }

    if (realApiReadinessRoute) {
      const auth = authorizeRequest(request, {
        requireApiKey,
        apiKey,
      });
      if (!auth.ok) {
        return writeErrorResponse(response, unauthorized(auth.error));
      }
      if (request.method !== 'GET') {
        return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for ${pathName}.`));
      }
      if (realApiReadinessRoute.collection) {
        return writeJsonResponse(response, {
          ok: true,
          review: {
            version: realApiReadinessReview.version,
            reviewed_at: realApiReadinessReview.reviewed_at,
            recommendation: realApiReadinessReview.recommendation || {},
            scoring_model: realApiReadinessReview.scoring_model || {},
            recommended_first_prototype: getRecommendedFirstPrototype(realApiReadinessReview),
            candidates: listRealApiCandidates(realApiReadinessReview),
          },
        });
      }
      const candidate = getRealApiCandidate(realApiReadinessRoute.id, realApiReadinessReview);
      if (!candidate) {
        return writeCodeErrorResponse(response, 404, 'PLATFORM_NOT_FOUND', `Platform not found: ${realApiReadinessRoute.id}`);
      }
      return writeJsonResponse(response, {
        ok: true,
        candidate,
      });
    }

    if (platformReadinessRoute) {
      const auth = authorizeRequest(request, {
        requireApiKey,
        apiKey,
      });
      if (!auth.ok) {
        return writeErrorResponse(response, unauthorized(auth.error));
      }
      if (request.method !== 'GET') {
        return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for ${pathName}.`));
      }
      if (platformReadinessRoute.collection) {
        return writeJsonResponse(response, {
          ok: true,
          platforms: await listPlatformReadiness({ config: readinessConfig }),
        });
      }
      const readiness = await getPlatformReadiness(platformReadinessRoute.id, { config: readinessConfig });
      if (!readiness) {
        return writeCodeErrorResponse(response, 404, 'PLATFORM_NOT_FOUND', `Platform not found: ${platformReadinessRoute.id}`);
      }
      return writeJsonResponse(response, {
        ok: true,
        readiness,
      });
    }

    if (pathName === '/api/v1/platforms/bilibili/official-api-contract') {
      const auth = authorizeRequest(request, {
        requireApiKey,
        apiKey,
      });
      if (!auth.ok) {
        return writeErrorResponse(response, unauthorized(auth.error));
      }
      if (request.method !== 'GET') {
        return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for ${pathName}.`));
      }
      return writeJsonResponse(response, {
        ok: true,
        contract: bilibiliOfficialApiContract,
      });
    }

    if (platformBatchRoute) {
      const auth = authorizeRequest(request, {
        requireApiKey,
        apiKey,
      });
      if (!auth.ok) {
        return writeErrorResponse(response, unauthorized(auth.error));
      }

      const store = resolvePlatformBatchStore();
      if (platformBatchRoute.collection) {
        if (request.method !== 'GET') {
          return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for ${pathName}.`));
        }
        return writeJsonResponse(response, {
          ok: true,
          batches: await store.listBatchResults(),
        });
      }

      if (!isValidPlatformBatchId(platformBatchRoute.id)) {
        return writeCodeErrorResponse(response, 400, 'INVALID_BATCH_ID', 'Invalid batch_id.');
      }

      if (platformBatchRoute.action === 'replay') {
        if (request.method !== 'POST') {
          return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for ${pathName}.`));
        }
        const parsedBody = await parseJsonBody(request, maxRequestBytes);
        if (!parsedBody.ok) {
          return writeErrorResponse(response, toResultError(parsedBody));
        }
        try {
          const replay = await replayPlatformBatch(
            platformBatchRoute.id,
            {
              snapshot: typeof parsedBody.value?.snapshot === 'string' ? parsedBody.value.snapshot : '',
              strict: parsedBody.value?.strict === true,
            },
            {
              store,
              snapshotDir: options.platformBatchSnapshotDir,
            },
          );
          return writeJsonResponse(response, {
            ok: true,
            replay,
          });
        } catch (error) {
          if (error?.code === 'BATCH_NOT_FOUND') {
            return writeCodeErrorResponse(response, 404, 'BATCH_NOT_FOUND', error.message);
          }
          if (error?.code === 'SNAPSHOT_NOT_FOUND') {
            return writeCodeErrorResponse(response, 404, 'SNAPSHOT_NOT_FOUND', error.message);
          }
          throw error;
        }
      }

      if (platformBatchRoute.action === 'qa-report') {
        if (request.method !== 'GET') {
          return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for ${pathName}.`));
        }
        try {
          const replay = await replayPlatformBatch(platformBatchRoute.id, {}, { store });
          return writeJsonResponse(response, {
            ok: true,
            replay,
          });
        } catch (error) {
          if (error?.code === 'BATCH_NOT_FOUND') {
            return writeCodeErrorResponse(response, 404, 'BATCH_NOT_FOUND', error.message);
          }
          throw error;
        }
      }

      if (platformBatchRoute.action === 'export') {
        if (request.method !== 'POST') {
          return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for ${pathName}.`));
        }
        const parsedBody = await parseJsonBody(request, maxRequestBytes);
        if (!parsedBody.ok) {
          return writeErrorResponse(response, toResultError(parsedBody));
        }
        const body = parsedBody.value || {};
        if (body.format !== undefined && body.format !== 'jsonl') {
          return writeCodeErrorResponse(response, 400, 'INVALID_REQUEST', 'Only jsonl platform batch export is supported.');
        }
        const batch = await store.getBatchResult(platformBatchRoute.id);
        if (!batch) {
          return writeCodeErrorResponse(response, 404, 'BATCH_NOT_FOUND', `Batch not found: ${platformBatchRoute.id}`);
        }
        try {
          const exported = await exportBatchResult(batch, {
            outputDir: platformBatchExportDir,
            include_posts: body.include_posts,
            include_details: body.include_details,
            include_comments: body.include_comments,
            overwrite: body.overwrite === true,
          });
          return writeJsonResponse(response, {
            ok: true,
            export: exported,
          });
        } catch (error) {
          if (error?.code === 'EXPORT_EXISTS') {
            return writeCodeErrorResponse(response, 409, 'EXPORT_EXISTS', error.message);
          }
          if (error?.code === 'INVALID_BATCH_ID' || error?.message === 'INVALID_BATCH_ID') {
            return writeCodeErrorResponse(response, 400, 'INVALID_BATCH_ID', 'Invalid batch_id.');
          }
          throw error;
        }
      }

      if (platformBatchRoute.action) {
        return writeErrorResponse(response, notFound(`No route matches ${pathName}.`));
      }

      if (request.method === 'GET') {
        const batch = await store.getBatchResult(platformBatchRoute.id);
        if (!batch) {
          return writeCodeErrorResponse(response, 404, 'BATCH_NOT_FOUND', `Batch not found: ${platformBatchRoute.id}`);
        }
        return writeJsonResponse(response, {
          ok: true,
          batch,
        });
      }

      if (request.method === 'DELETE') {
        return writeJsonResponse(response, {
          ok: true,
          deleted: await store.deleteBatchResult(platformBatchRoute.id),
        });
      }

      return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for ${pathName}.`));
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

    if (debugRunId) {
      const auth = authorizeRequest(request, {
        requireApiKey,
        apiKey,
      });
      if (!auth.ok) {
        return writeErrorResponse(response, unauthorized(auth.error));
      }
      if (request.method !== 'GET') {
        return writeErrorResponse(response, methodNotAllowed(`Method ${request.method} is not supported for ${pathName}.`));
      }
      if (!isValidRunId(debugRunId)) {
        return writeErrorResponse(response, badRequest('Invalid runId.'));
      }
      const record = await resolveStore().getRun(debugRunId);
      if (!record) {
        return writeErrorResponse(response, notFound('Run not found.'));
      }
      return writeJsonResponse(response, buildRunDebugReport(debugRunId, record));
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
          observability,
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
