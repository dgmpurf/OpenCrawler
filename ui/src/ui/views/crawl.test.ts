/* @vitest-environment jsdom */

import { render } from "lit";
import { describe, expect, it, vi } from "vitest";
import { renderCrawl, type CrawlProps } from "./crawl.ts";

function createProps(overrides: Partial<CrawlProps> = {}): CrawlProps {
  return {
    selectedPlatforms: ["bilibili"],
    loading: false,
    error: null,
    result: null,
    onPlatformToggle: () => undefined,
    onStart: () => undefined,
    ...overrides,
  };
}

function compactText(node: Element | DocumentFragment | null): string {
  return node?.textContent?.trim().replace(/\s+/g, " ") ?? "";
}

describe("crawl view", () => {
  it("shows Bilibili as mock-enabled with real mode disabled", () => {
    const container = document.createElement("div");
    render(renderCrawl(createProps()), container);

    const text = compactText(container);
    expect(text).toContain("Bilibili");
    expect(text).toContain("mock-enabled");
    expect(text).toContain("real_mode_available=false");
    expect(text).toContain("official_api_planned=true");
    expect(text).toContain("Bilibili is currently mock-only");

    const realModeButton = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent?.trim() === "Real mode unavailable",
    );
    expect(realModeButton).toBeInstanceOf(HTMLButtonElement);
    expect((realModeButton as HTMLButtonElement).disabled).toBe(true);
  });

  it("calls the start handler for selected Bilibili mock mode", () => {
    const onStart = vi.fn();
    const container = document.createElement("div");
    render(renderCrawl(createProps({ onStart })), container);

    const startButton = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("Start Bilibili mock crawl"),
    );
    expect(startButton).toBeInstanceOf(HTMLButtonElement);
    startButton!.click();
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  it("renders normalized mock posts, comments, and safe metadata", () => {
    const container = document.createElement("div");
    render(
      renderCrawl(
        createProps({
          result: {
            ok: true,
            platform: "bilibili",
            mode: "mock",
            posts: [
              {
                id: "post-1",
                platform: "bilibili",
                mode: "mock",
                title: "Mock post",
                text: "Mock post text",
                user: "mock-up",
                createdAt: "2026-05-16T08:00:00.000Z",
                engagement: { likes: 10, comments: 1 },
              },
            ],
            comments: [
              {
                id: "comment-1",
                commentId: "comment-1",
                postId: "post-1",
                platform: "bilibili",
                mode: "mock",
                user: "mock-viewer",
                text: "Mock comment text",
                createdAt: "2026-05-16T08:01:00.000Z",
                likes: 3,
                repliesCount: 2,
              },
            ],
            metadata: {
              platform: "bilibili",
              mode: "mock",
              real_mode_available: false,
              official_api_planned: true,
            },
          },
        }),
      ),
      container,
    );

    const text = compactText(container);
    expect(text).toContain("Mock RawPost results");
    expect(text).toContain("Mock post");
    expect(text).toContain("Mock RawComment results");
    expect(text).toContain("Mock comment text");
    expect(text).toContain("likes: 3");
    expect(text).toContain("Developer metadata");
    expect(text).toContain("platform=bilibili");
    expect(text).toContain("mode=mock");
  });
});
