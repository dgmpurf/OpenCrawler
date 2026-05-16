/* @vitest-environment jsdom */

import { afterEach, describe, expect, it, vi } from "vitest";
import { startCrawlPreview } from "./crawl.ts";
import type { CrawlerStartResult } from "../types.ts";

function createMockResult(): CrawlerStartResult {
  return {
    ok: true,
    platform: "bilibili",
    mode: "mock",
    posts: [
      {
        id: "mock-post",
        platform: "bilibili",
        mode: "mock",
        title: "Mock post",
        text: "Mock post text",
      },
    ],
    comments: [
      {
        id: "mock-comment",
        platform: "bilibili",
        mode: "mock",
        user: "mock-user",
        text: "Mock comment",
      },
    ],
    metadata: {
      platform: "bilibili",
      mode: "mock",
      real_mode_available: false,
      selectable_for_real: false,
      official_api_planned: true,
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("startCrawlPreview", () => {
  it("sends Bilibili mock platform selection to crawl start and stores returned results", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => {
      return new Response(
        JSON.stringify({
          ok: true,
          result: createMockResult(),
        }),
        {
          status: 200,
          headers: {
            "content-type": "application/json",
          },
        },
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const state = {
      crawlSelectedPlatforms: ["bilibili"],
      crawlLoading: false,
      crawlError: null as string | null,
      crawlResult: null as CrawlerStartResult | null,
    };

    await startCrawlPreview(state);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/api/v1/crawl/start");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({
      platforms: ["bilibili"],
      mode: "mock",
    });
    expect(state.crawlError).toBeNull();
    expect(state.crawlLoading).toBe(false);
    expect(state.crawlResult?.posts).toHaveLength(1);
    expect(state.crawlResult?.comments).toHaveLength(1);
    expect(state.crawlResult?.metadata?.platform).toBe("bilibili");
    expect(state.crawlResult?.metadata?.mode).toBe("mock");
    expect(state.crawlResult?.metadata?.real_mode_available).toBe(false);
    expect(state.crawlResult?.metadata?.selectable_for_real).toBe(false);
    expect(state.crawlResult?.metadata?.official_api_planned).toBe(true);
  });
});
