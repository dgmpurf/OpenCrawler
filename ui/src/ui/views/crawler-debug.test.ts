/* @vitest-environment jsdom */

import { render } from "lit";
import { describe, expect, it, vi } from "vitest";
import { renderCrawlerDebug, type CrawlerDebugProps } from "./crawler-debug.ts";

function createProps(overrides: Partial<CrawlerDebugProps> = {}): CrawlerDebugProps {
  return {
    loading: false,
    error: null,
    adapters: [],
    mapUrl: "",
    mapLoading: false,
    mapResult: null,
    mapError: null,
    extractUrl: "",
    extractHtml: "",
    extractLoading: false,
    extractResult: null,
    extractError: null,
    cacheLoading: false,
    cacheStats: null,
    cacheError: null,
    observabilityLoading: false,
    observabilitySummary: null,
    observabilityErrors: null,
    observabilityEvents: null,
    observabilityError: null,
    taskPlatform: "bilibili",
    taskType: "search",
    taskInputJson: '{\n  "keyword": "AI",\n  "limit": 5\n}',
    taskLoading: false,
    taskResult: null,
    taskError: null,
    onRefreshAll: () => undefined,
    onMapUrlChange: () => undefined,
    onRunMap: () => undefined,
    onExtractUrlChange: () => undefined,
    onExtractHtmlChange: () => undefined,
    onRunExtract: () => undefined,
    onRefreshCache: () => undefined,
    onClearCache: () => undefined,
    onRefreshObservability: () => undefined,
    onTaskPlatformChange: () => undefined,
    onTaskTypeChange: () => undefined,
    onTaskInputJsonChange: () => undefined,
    onRunTask: () => undefined,
    ...overrides,
  };
}

function compactText(node: Element | DocumentFragment | null): string {
  return node?.textContent?.trim().replace(/\s+/g, " ") ?? "";
}

describe("crawler debug view", () => {
  it("renders the public-web-only safety banner", () => {
    const container = document.createElement("div");
    render(renderCrawlerDebug(createProps()), container);

    const text = compactText(container);
    expect(text).toContain("Local crawler debug dashboard");
    expect(text).toContain("Public-web-only");
    expect(text).toContain("No login, no cookies, no captcha bypass");
  });

  it("renders Bilibili as mock-only with real mode disabled", () => {
    const container = document.createElement("div");
    render(
      renderCrawlerDebug(
        createProps({
          adapters: [
            {
              id: "bilibili",
              display_name: "Bilibili",
              mode: "mock",
              selectable_for_mock: true,
              selectable_for_real: false,
              real_mode_available: false,
              official_api_planned: true,
              capabilities: { comments: true, detail: true, search: false },
              safety: {
                no_login: true,
                no_cookies: true,
                no_captcha_bypass: true,
                no_proxy_rotation: true,
              },
            },
          ],
        }),
      ),
      container,
    );

    const text = compactText(container);
    expect(text).toContain("Bilibili status");
    expect(text).toContain("mode=mock");
    expect(text).toContain("selectable_for_real=false");
    expect(text).toContain("real_mode_available=false");
    expect(text).toContain("official_api_planned=true");
  });

  it("renders map and extraction preview results", () => {
    const container = document.createElement("div");
    render(
      renderCrawlerDebug(
        createProps({
          mapResult: {
            ok: true,
            counts: { total: 1, article: 1 },
            discovered: [
              {
                url: "https://example.com/article",
                type: "article",
                source: "html_link",
                depth: 0,
                title: "Example Article",
              },
            ],
          },
          extractResult: {
            ok: true,
            article: {
              title: "Extracted title",
              text: "Extracted article body.",
              extraction: {
                quality: 0.91,
                method: "json_ld",
                missing_fields: [],
                warnings: [],
              },
            },
          },
        }),
      ),
      container,
    );

    const text = compactText(container);
    expect(text).toContain("Example Article");
    expect(text).toContain("type=article");
    expect(text).toContain("Extracted title");
    expect(text).toContain("quality=0.91");
    expect(text).toContain("method=json_ld");
  });

  it("renders cache stats and observability sections", () => {
    const container = document.createElement("div");
    render(
      renderCrawlerDebug(
        createProps({
          cacheStats: { ok: true, stats: { hits: 2, misses: 1 } },
          observabilitySummary: {
            ok: true,
            summary: {
              events_total: 4,
              errors_total: 1,
              warnings_total: 2,
              by_error_code: { timeout: 1 },
              by_warning_code: { cache_hit: 2 },
              fetch: { succeeded: 3 },
              extraction: { succeeded: 2 },
            },
          },
          observabilityErrors: {
            ok: true,
            errors: [{ code: "timeout", category: "network", severity: "error" }],
          },
          observabilityEvents: {
            ok: true,
            events: [{ type: "fetch_failed", level: "error", message: "Fetch failed." }],
          },
        }),
      ),
      container,
    );

    const text = compactText(container);
    expect(text).toContain("Cache stats");
    expect(text).toContain('"hits": 2');
    expect(text).toContain("Observability");
    expect(text).toContain("events_total");
    expect(text).toContain("timeout");
    expect(text).toContain("fetch_failed");
  });

  it("renders platform task preview records and safe metadata", () => {
    const container = document.createElement("div");
    render(
      renderCrawlerDebug(
        createProps({
          adapters: [
            {
              id: "bilibili",
              display_name: "Bilibili",
              mode: "mock",
              selectable_for_mock: true,
              selectable_for_real: false,
              real_mode_available: false,
              official_api_planned: true,
              capabilities: { search: true, comments: true, detail: true, creator: true },
              safety: { no_login: true, no_cookies: true },
            },
          ],
          taskResult: {
            ok: true,
            platform: "bilibili",
            task_type: "search",
            mode: "mock",
            records: [
              {
                id: "bilibili-mock-post-1",
                platform: "bilibili",
                title: "Mock Bilibili video",
                published_at: "2026-05-16T08:00:00.000Z",
              },
            ],
            metadata: {
              mock: true,
              real_mode_available: false,
              official_api_planned: true,
            },
          },
        }),
      ),
      container,
    );

    const text = compactText(container);
    expect(text).toContain("Platform Task Preview");
    expect(text).toContain("POST /api/v1/platforms/task");
    expect(text).toContain("mode=mock");
    expect(text).toContain("real_mode_available=false");
    expect(text).toContain("Mock Bilibili video");
  });

  it("wires refresh and preview actions", () => {
    const onRefreshAll = vi.fn();
    const onRunMap = vi.fn();
    const onRunExtract = vi.fn();
    const onRunTask = vi.fn();
    const container = document.createElement("div");
    render(
      renderCrawlerDebug(
        createProps({
          onRefreshAll,
          onRunMap,
          onRunExtract,
          onRunTask,
        }),
      ),
      container,
    );

    const buttons = Array.from(container.querySelectorAll("button"));
    buttons.find((button) => button.textContent?.includes("Refresh crawler debug data"))?.click();
    buttons.find((button) => button.textContent?.includes("Run Map"))?.click();
    buttons.find((button) => button.textContent?.includes("Extract"))?.click();
    buttons.find((button) => button.textContent?.includes("Run Platform Task"))?.click();

    expect(onRefreshAll).toHaveBeenCalledTimes(1);
    expect(onRunMap).toHaveBeenCalledTimes(1);
    expect(onRunExtract).toHaveBeenCalledTimes(1);
    expect(onRunTask).toHaveBeenCalledTimes(1);
  });
});
