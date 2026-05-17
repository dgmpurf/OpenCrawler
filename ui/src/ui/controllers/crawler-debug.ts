import type {
  CrawlerDebugAdapter,
  CrawlerDebugCacheStatsResult,
  CrawlerDebugExtractResult,
  CrawlerDebugMapResult,
  CrawlerDebugObservabilityErrors,
  CrawlerDebugObservabilityEvents,
  CrawlerDebugObservabilitySummary,
  CrawlerDebugPlatformTaskResult,
} from "../crawler-debug-api.ts";
import {
  clearCache,
  getAdapters,
  getCacheStats,
  getObservabilityErrors,
  getObservabilityEvents,
  getObservabilitySummary,
  runPlatformTaskPreview,
  runExtractPreview,
  runMapPreview,
} from "../crawler-debug-api.ts";

export type CrawlerDebugState = {
  crawlerDebugLoading: boolean;
  crawlerDebugError: string | null;
  crawlerDebugAdapters: CrawlerDebugAdapter[];
  crawlerDebugMapUrl: string;
  crawlerDebugMapLoading: boolean;
  crawlerDebugMapResult: CrawlerDebugMapResult | null;
  crawlerDebugMapError: string | null;
  crawlerDebugExtractUrl: string;
  crawlerDebugExtractHtml: string;
  crawlerDebugExtractLoading: boolean;
  crawlerDebugExtractResult: CrawlerDebugExtractResult | null;
  crawlerDebugExtractError: string | null;
  crawlerDebugCacheLoading: boolean;
  crawlerDebugCacheStats: CrawlerDebugCacheStatsResult | null;
  crawlerDebugCacheError: string | null;
  crawlerDebugObservabilityLoading: boolean;
  crawlerDebugObservabilitySummary: CrawlerDebugObservabilitySummary | null;
  crawlerDebugObservabilityErrors: CrawlerDebugObservabilityErrors | null;
  crawlerDebugObservabilityEvents: CrawlerDebugObservabilityEvents | null;
  crawlerDebugObservabilityError: string | null;
  crawlerDebugTaskPlatform: string;
  crawlerDebugTaskType: string;
  crawlerDebugTaskInputJson: string;
  crawlerDebugTaskLoading: boolean;
  crawlerDebugTaskResult: CrawlerDebugPlatformTaskResult | null;
  crawlerDebugTaskError: string | null;
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function collectRejections(results: PromiseSettledResult<unknown>[]): string[] {
  return results
    .filter((result): result is PromiseRejectedResult => result.status === "rejected")
    .map((result) => errorMessage(result.reason));
}

export async function loadCrawlerDebugDashboard(state: CrawlerDebugState) {
  if (state.crawlerDebugLoading) {
    return;
  }
  state.crawlerDebugLoading = true;
  state.crawlerDebugError = null;
  const results = await Promise.allSettled([
    getAdapters().then((payload) => {
      state.crawlerDebugAdapters = Array.isArray(payload.adapters) ? payload.adapters : [];
    }),
    refreshCrawlerDebugCacheStats(state),
    refreshCrawlerDebugObservability(state),
  ]);
  const failures = collectRejections(results);
  if (failures.length > 0) {
    state.crawlerDebugError = failures.join(" | ");
  }
  state.crawlerDebugLoading = false;
}

export async function runCrawlerDebugMapPreview(state: CrawlerDebugState) {
  const url = state.crawlerDebugMapUrl.trim();
  if (!url) {
    state.crawlerDebugMapError = "Enter a URL before running map discovery.";
    return;
  }
  state.crawlerDebugMapLoading = true;
  state.crawlerDebugMapError = null;
  try {
    state.crawlerDebugMapResult = await runMapPreview({
      url,
      max_urls: 50,
      include_external: false,
      include_feeds: true,
      include_sitemaps: true,
    });
  } catch (error) {
    state.crawlerDebugMapError = errorMessage(error);
  } finally {
    state.crawlerDebugMapLoading = false;
  }
}

export async function runCrawlerDebugExtractPreview(state: CrawlerDebugState) {
  const url = state.crawlerDebugExtractUrl.trim();
  const html = state.crawlerDebugExtractHtml.trim();
  if (!url) {
    state.crawlerDebugExtractError = "Enter a URL before running extraction preview.";
    return;
  }
  state.crawlerDebugExtractLoading = true;
  state.crawlerDebugExtractError = null;
  try {
    state.crawlerDebugExtractResult = await runExtractPreview({
      url,
      html: html || undefined,
      profile: "generic",
      use_live_fetch: !html,
    });
  } catch (error) {
    state.crawlerDebugExtractError = errorMessage(error);
  } finally {
    state.crawlerDebugExtractLoading = false;
  }
}

export async function refreshCrawlerDebugCacheStats(state: CrawlerDebugState) {
  state.crawlerDebugCacheLoading = true;
  state.crawlerDebugCacheError = null;
  try {
    state.crawlerDebugCacheStats = await getCacheStats();
  } catch (error) {
    state.crawlerDebugCacheError = errorMessage(error);
  } finally {
    state.crawlerDebugCacheLoading = false;
  }
}

export async function clearCrawlerDebugCache(state: CrawlerDebugState) {
  state.crawlerDebugCacheLoading = true;
  state.crawlerDebugCacheError = null;
  try {
    await clearCache();
    await refreshCrawlerDebugCacheStats(state);
  } catch (error) {
    state.crawlerDebugCacheError = errorMessage(error);
  } finally {
    state.crawlerDebugCacheLoading = false;
  }
}

export async function refreshCrawlerDebugObservability(state: CrawlerDebugState) {
  state.crawlerDebugObservabilityLoading = true;
  state.crawlerDebugObservabilityError = null;
  try {
    const [summary, errors, events] = await Promise.all([
      getObservabilitySummary(),
      getObservabilityErrors(),
      getObservabilityEvents(),
    ]);
    state.crawlerDebugObservabilitySummary = summary;
    state.crawlerDebugObservabilityErrors = errors;
    state.crawlerDebugObservabilityEvents = events;
  } catch (error) {
    state.crawlerDebugObservabilityError = errorMessage(error);
  } finally {
    state.crawlerDebugObservabilityLoading = false;
  }
}

export async function runCrawlerDebugPlatformTask(state: CrawlerDebugState) {
  const platform = state.crawlerDebugTaskPlatform.trim() || "bilibili";
  const taskType = state.crawlerDebugTaskType.trim() || "search";
  let input: Record<string, unknown>;
  try {
    input = state.crawlerDebugTaskInputJson.trim()
      ? (JSON.parse(state.crawlerDebugTaskInputJson) as Record<string, unknown>)
      : {};
  } catch (error) {
    state.crawlerDebugTaskError = `Invalid input JSON: ${errorMessage(error)}`;
    return;
  }

  state.crawlerDebugTaskLoading = true;
  state.crawlerDebugTaskError = null;
  try {
    state.crawlerDebugTaskResult = await runPlatformTaskPreview({
      platform,
      task_type: taskType,
      mode: "mock",
      input,
    });
  } catch (error) {
    state.crawlerDebugTaskError = errorMessage(error);
  } finally {
    state.crawlerDebugTaskLoading = false;
  }
}
