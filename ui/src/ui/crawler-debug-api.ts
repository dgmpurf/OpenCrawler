export type CrawlerDebugApiErrorPayload = {
  code?: string;
  message?: string;
};

export class CrawlerDebugApiError extends Error {
  readonly code: string;

  constructor(payload: CrawlerDebugApiErrorPayload) {
    super(payload.message || "Crawler debug API request failed.");
    this.name = "CrawlerDebugApiError";
    this.code = payload.code || "CRAWLER_DEBUG_API_ERROR";
  }
}

export type CrawlerDebugAdapter = {
  id?: string;
  name?: string;
  display_name?: string;
  mode?: string;
  status?: string;
  selectable?: boolean;
  selectable_for_mock?: boolean;
  selectable_for_real?: boolean;
  real_mode_available?: boolean;
  real_mode_enabled?: boolean;
  official_api_planned?: boolean;
  requires_credentials?: boolean;
  capabilities?: Record<string, unknown>;
  safety?: Record<string, unknown>;
};

export type CrawlerDebugAdaptersResult = {
  ok?: boolean;
  adapters?: CrawlerDebugAdapter[];
};

export type CrawlerDebugDiscoveredUrl = {
  url?: string;
  type?: string;
  source?: string;
  depth?: number;
  title?: string;
};

export type CrawlerDebugMapInput = {
  url: string;
  max_urls?: number;
  include_external?: boolean;
  include_feeds?: boolean;
  include_sitemaps?: boolean;
};

export type CrawlerDebugMapResult = {
  ok?: boolean;
  url?: string;
  final_url?: string;
  discovered?: CrawlerDebugDiscoveredUrl[];
  counts?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
};

export type CrawlerDebugExtractInput = {
  url: string;
  html?: string;
  profile?: string;
  use_live_fetch?: boolean;
};

export type CrawlerDebugExtractResult = {
  ok?: boolean;
  article?: Record<string, unknown>;
  extraction?: Record<string, unknown>;
  error?: unknown;
};

export type CrawlerDebugCacheStatsResult = {
  ok?: boolean;
  stats?: Record<string, unknown>;
};

export type CrawlerDebugObservabilitySummary = {
  ok?: boolean;
  summary?: Record<string, unknown>;
};

export type CrawlerDebugObservabilityErrors = {
  ok?: boolean;
  errors?: Array<Record<string, unknown>>;
};

export type CrawlerDebugObservabilityEvents = {
  ok?: boolean;
  events?: Array<Record<string, unknown>>;
};

export type CrawlerDebugPlatformTaskInput = {
  platform: string;
  task_type: string;
  mode?: string;
  input?: Record<string, unknown>;
};

export type CrawlerDebugPlatformTaskResult = {
  ok?: boolean;
  platform?: string;
  task_type?: string;
  mode?: string;
  records?: Array<Record<string, unknown>>;
  cursor?: unknown;
  metadata?: Record<string, unknown>;
};

function readApiError(payload: unknown, fallback: string): CrawlerDebugApiErrorPayload {
  if (!payload || typeof payload !== "object") {
    return { code: "CRAWLER_DEBUG_API_ERROR", message: fallback };
  }
  const error = (payload as { error?: unknown }).error;
  if (error && typeof error === "object") {
    const code = (error as { code?: unknown }).code;
    const message = (error as { message?: unknown }).message;
    return {
      code: typeof code === "string" && code.trim() ? code : "CRAWLER_DEBUG_API_ERROR",
      message: typeof message === "string" && message.trim() ? message : fallback,
    };
  }
  const message = (payload as { message?: unknown }).message;
  return {
    code: "CRAWLER_DEBUG_API_ERROR",
    message: typeof message === "string" && message.trim() ? message : fallback,
  };
}

async function parseJsonResponse(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init);
  const payload = await parseJsonResponse(response);
  if (!response.ok) {
    throw new CrawlerDebugApiError(
      readApiError(payload, `Crawler debug API request failed with ${response.status}.`),
    );
  }
  if (!payload || typeof payload !== "object") {
    throw new CrawlerDebugApiError({
      code: "INVALID_RESPONSE",
      message: "Crawler debug API returned an invalid JSON response.",
    });
  }
  const ok = (payload as { ok?: unknown }).ok;
  if (ok === false) {
    throw new CrawlerDebugApiError(readApiError(payload, "Crawler debug API request failed."));
  }
  return payload as T;
}

function postJson<T>(path: string, body: unknown): Promise<T> {
  return requestJson<T>(path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

export function getAdapters(): Promise<CrawlerDebugAdaptersResult> {
  return requestJson<CrawlerDebugAdaptersResult>("/api/v1/adapters");
}

export function runMapPreview(input: CrawlerDebugMapInput): Promise<CrawlerDebugMapResult> {
  return postJson<CrawlerDebugMapResult>("/api/v1/map", {
    max_urls: 50,
    include_external: false,
    include_feeds: true,
    include_sitemaps: true,
    ...input,
  });
}

export function runExtractPreview(
  input: CrawlerDebugExtractInput,
): Promise<CrawlerDebugExtractResult> {
  return postJson<CrawlerDebugExtractResult>("/api/v1/extract/preview", {
    profile: "generic",
    ...input,
  });
}

export function getCacheStats(): Promise<CrawlerDebugCacheStatsResult> {
  return requestJson<CrawlerDebugCacheStatsResult>("/api/v1/cache/stats");
}

export function clearCache(): Promise<{ ok?: boolean; cleared?: boolean }> {
  return postJson<{ ok?: boolean; cleared?: boolean }>("/api/v1/cache/clear", {});
}

export function getObservabilitySummary(): Promise<CrawlerDebugObservabilitySummary> {
  return requestJson<CrawlerDebugObservabilitySummary>("/api/v1/observability/summary");
}

export function getObservabilityErrors(): Promise<CrawlerDebugObservabilityErrors> {
  return requestJson<CrawlerDebugObservabilityErrors>("/api/v1/observability/errors");
}

export function getObservabilityEvents(): Promise<CrawlerDebugObservabilityEvents> {
  return requestJson<CrawlerDebugObservabilityEvents>(
    "/api/v1/observability/events?limit=20",
  );
}

export function runPlatformTaskPreview(
  input: CrawlerDebugPlatformTaskInput,
): Promise<CrawlerDebugPlatformTaskResult> {
  return postJson<CrawlerDebugPlatformTaskResult>("/api/v1/platforms/task", {
    mode: "mock",
    ...input,
  });
}
