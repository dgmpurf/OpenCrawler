import { html, nothing } from "lit";
import type { CrawlerRawComment, CrawlerRawPost, CrawlerStartResult } from "../types.ts";

export const CRAWL_PLATFORM_SOURCES = [
  {
    id: "bilibili",
    label: "Bilibili",
    description: "Mock public posts and comments for frontend workflow QA.",
    mode: "mock",
    realModeAvailable: false,
    officialApiPlanned: true,
  },
] as const;

export type CrawlProps = {
  selectedPlatforms: string[];
  loading: boolean;
  error: string | null;
  result: CrawlerStartResult | null;
  onPlatformToggle: (platform: string, selected: boolean) => void;
  onStart: () => void;
};

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function formatMetadataValue(value: unknown): string {
  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }
  if (typeof value === "number") {
    return String(value);
  }
  if (typeof value === "string") {
    return value;
  }
  return JSON.stringify(value ?? null);
}

function formatTime(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) {
    return "time unavailable";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString();
}

function engagementParts(value: unknown): string[] {
  const engagement = asRecord(value);
  return Object.entries(engagement)
    .filter(([, item]) => typeof item === "number" || typeof item === "string")
    .map(([key, item]) => `${key}: ${String(item)}`);
}

function renderMetadata(result: CrawlerStartResult | null) {
  const metadata = asRecord(result?.metadata);
  const entries = Object.entries(metadata);
  if (entries.length === 0) {
    return nothing;
  }
  return html`
    <section class="card">
      <div class="card-title">Developer metadata</div>
      <div class="card-sub">Safe adapter metadata returned by the mock crawl API.</div>
      <div class="chip-row" style="margin-top: 12px;">
        ${entries.map(
          ([key, value]) => html`<span class="chip">${key}=${formatMetadataValue(value)}</span>`,
        )}
      </div>
      <pre class="code-block" style="margin-top: 12px;">${JSON.stringify(metadata, null, 2)}</pre>
    </section>
  `;
}

function renderPost(post: CrawlerRawPost) {
  const engagement = engagementParts(post.engagement);
  return html`
    <div class="list-item">
      <div class="list-main">
        <div class="list-title">${post.title || post.id || "Untitled mock post"}</div>
        <div class="list-sub">${post.text || "No text."}</div>
        <div class="chip-row">
          <span class="chip">platform=${post.platform || "bilibili"}</span>
          <span class="chip">mode=${post.mode || "mock"}</span>
          ${post.user || post.author
            ? html`<span class="chip">user=${post.user || post.author}</span>`
            : nothing}
          ${engagement.map((entry) => html`<span class="chip">${entry}</span>`)}
        </div>
      </div>
      <div class="list-meta">
        <div>${formatTime(post.createdAt)}</div>
        ${post.url ? html`<div class="muted">${post.url}</div>` : nothing}
      </div>
    </div>
  `;
}

function renderComment(comment: CrawlerRawComment) {
  const engagement = engagementParts(
    comment.engagement ?? {
      likes: comment.likes,
      repliesCount: comment.repliesCount,
    },
  );
  return html`
    <div class="list-item">
      <div class="list-main">
        <div class="list-title">${comment.user || comment.uid || "mock user"}</div>
        <div class="list-sub">${comment.text || "No comment text."}</div>
        <div class="chip-row">
          <span class="chip">platform=${comment.platform || "bilibili"}</span>
          <span class="chip">mode=${comment.mode || "mock"}</span>
          ${comment.postId ? html`<span class="chip">post=${comment.postId}</span>` : nothing}
          ${engagement.map((entry) => html`<span class="chip">${entry}</span>`)}
        </div>
      </div>
      <div class="list-meta">
        <div>${formatTime(comment.createdAt)}</div>
        ${comment.commentId ? html`<div class="muted">${comment.commentId}</div>` : nothing}
      </div>
    </div>
  `;
}

function renderResults(result: CrawlerStartResult | null) {
  const posts = Array.isArray(result?.posts) ? result.posts : [];
  const comments = Array.isArray(result?.comments) ? result.comments : [];
  if (!result) {
    return html`
      <section class="card">
        <div class="card-title">Mock preview</div>
        <div class="card-sub">Run the Bilibili mock crawl to preview normalized posts and comments.</div>
      </section>
    `;
  }
  return html`
    <section class="grid">
      <div class="card">
        <div class="card-title">Mock RawPost results</div>
        <div class="card-sub">${posts.length} normalized mock posts.</div>
        <div class="list" style="margin-top: 12px;">
          ${posts.length ? posts.map(renderPost) : html`<div class="muted">No posts returned.</div>`}
        </div>
      </div>
      <div class="card">
        <div class="card-title">Mock RawComment results</div>
        <div class="card-sub">${comments.length} normalized mock comments.</div>
        <div class="list" style="margin-top: 12px;">
          ${comments.length
            ? comments.map(renderComment)
            : html`<div class="muted">No comments returned.</div>`}
        </div>
      </div>
    </section>
    <div style="margin-top: 18px;">${renderMetadata(result)}</div>
  `;
}

export function renderCrawl(props: CrawlProps) {
  const selected = new Set(props.selectedPlatforms);
  const canStart = selected.has("bilibili") && !props.loading;

  return html`
    <section class="card">
      <div class="row" style="justify-content: space-between; align-items: flex-start;">
        <div>
          <div class="card-title">Platform sources</div>
          <div class="card-sub">Select a mock-safe source for the crawl preview workflow.</div>
        </div>
        <button class="btn primary" ?disabled=${!canStart} @click=${props.onStart}>
          ${props.loading ? "Starting mock crawl..." : "Start Bilibili mock crawl"}
        </button>
      </div>
      <div class="callout warn" style="margin-top: 12px;">
        Bilibili is currently mock-only. Real official API mode is planned but not enabled.
      </div>
      ${props.error
        ? html`<div class="callout danger" style="margin-top: 12px;">${props.error}</div>`
        : nothing}
      <div class="grid" style="margin-top: 16px;">
        ${CRAWL_PLATFORM_SOURCES.map(
          (source) => html`
            <label class="card" style="display: block; cursor: pointer;">
              <div class="row" style="justify-content: space-between;">
                <div>
                  <div class="card-title">${source.label}</div>
                  <div class="card-sub">${source.description}</div>
                </div>
                <input
                  type="checkbox"
                  .checked=${selected.has(source.id)}
                  @change=${(event: Event) =>
                    props.onPlatformToggle(source.id, (event.target as HTMLInputElement).checked)}
                />
              </div>
              <div class="chip-row" style="margin-top: 12px;">
                <span class="chip">mock-enabled</span>
                <span class="chip">platform=${source.id}</span>
                <span class="chip">mode=${source.mode}</span>
                <span class="chip">real_mode_available=${String(source.realModeAvailable)}</span>
                <span class="chip">official_api_planned=${String(source.officialApiPlanned)}</span>
              </div>
              <div class="row" style="margin-top: 12px;">
                <button class="btn btn--sm" disabled>Real mode unavailable</button>
              </div>
            </label>
          `,
        )}
      </div>
    </section>
    <div style="margin-top: 18px;">${renderResults(props.result)}</div>
  `;
}
