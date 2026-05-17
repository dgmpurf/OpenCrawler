/* @vitest-environment jsdom */

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getAdapters,
  runPlatformTaskPreview,
  runExtractPreview,
  runMapPreview,
  CrawlerDebugApiError,
} from "./crawler-debug-api.ts";

function jsonResponse(payload: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(payload), {
    status: init.status ?? 200,
    headers: { "content-type": "application/json" },
  });
}

describe("crawler debug API helper", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("fetches adapter capabilities", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ ok: true, adapters: [] }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(getAdapters()).resolves.toEqual({ ok: true, adapters: [] });
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/adapters", undefined);
  });

  it("runs map preview against the map endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ ok: true, discovered: [] }));
    vi.stubGlobal("fetch", fetchMock);

    await runMapPreview({ url: "https://example.com" });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/map",
      expect.objectContaining({
        method: "POST",
        body: expect.stringContaining('"url":"https://example.com"'),
      }),
    );
  });

  it("runs extract preview against the extract endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ ok: true, article: {} }));
    vi.stubGlobal("fetch", fetchMock);

    await runExtractPreview({
      url: "https://example.com/article",
      html: "<article>Fixture</article>",
      use_live_fetch: false,
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/extract/preview",
      expect.objectContaining({
        method: "POST",
        body: expect.stringContaining('"use_live_fetch":false'),
      }),
    );
  });

  it("runs platform task preview against the platform task endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ ok: true, records: [] }));
    vi.stubGlobal("fetch", fetchMock);

    await runPlatformTaskPreview({
      platform: "bilibili",
      task_type: "search",
      input: {
        keyword: "AI",
      },
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/platforms/task",
      expect.objectContaining({
        method: "POST",
        body: expect.stringContaining('"task_type":"search"'),
      }),
    );
  });


  it("shows normalized API error code and message", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(
        {
          ok: false,
          error: {
            code: "ADAPTER_NOT_FOUND",
            message: "Adapter not found.",
          },
        },
        { status: 404 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(getAdapters()).rejects.toMatchObject<CrawlerDebugApiError>({
      code: "ADAPTER_NOT_FOUND",
      message: "Adapter not found.",
    });
  });
});
