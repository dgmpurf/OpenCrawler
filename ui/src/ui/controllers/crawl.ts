import type { AppViewState } from "../app-view-state.ts";
import type { CrawlerStartResult } from "../types.ts";

type CrawlState = Pick<
  AppViewState,
  "crawlSelectedPlatforms" | "crawlLoading" | "crawlError" | "crawlResult"
>;

function readErrorMessage(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== "object") {
    return fallback;
  }
  const error = (payload as { error?: unknown }).error;
  if (error && typeof error === "object") {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message.trim()) {
      return message;
    }
  }
  return fallback;
}

export async function startCrawlPreview(state: CrawlState) {
  const platforms = state.crawlSelectedPlatforms.length
    ? state.crawlSelectedPlatforms
    : ["bilibili"];
  state.crawlLoading = true;
  state.crawlError = null;
  try {
    const response = await fetch("/api/v1/crawl/start", {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        platforms,
        mode: "mock",
      }),
    });
    const payload = (await response.json()) as unknown;
    if (!response.ok) {
      throw new Error(readErrorMessage(payload, `Crawl start failed with ${response.status}.`));
    }
    if (!payload || typeof payload !== "object" || (payload as { ok?: unknown }).ok !== true) {
      throw new Error(readErrorMessage(payload, "Crawl start failed."));
    }
    const result = (payload as { result?: unknown }).result;
    if (!result || typeof result !== "object") {
      throw new Error("Crawl start returned an invalid result.");
    }
    state.crawlResult = result as CrawlerStartResult;
  } catch (error) {
    state.crawlError = error instanceof Error ? error.message : String(error);
  } finally {
    state.crawlLoading = false;
  }
}
