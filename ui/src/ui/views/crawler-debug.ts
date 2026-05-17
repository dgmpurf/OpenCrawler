import { html, nothing } from "lit";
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

export type CrawlerDebugProps = {
  loading: boolean;
  error: string | null;
  adapters: CrawlerDebugAdapter[];
  mapUrl: string;
  mapLoading: boolean;
  mapResult: CrawlerDebugMapResult | null;
  mapError: string | null;
  extractUrl: string;
  extractHtml: string;
  extractLoading: boolean;
  extractResult: CrawlerDebugExtractResult | null;
  extractError: string | null;
  cacheLoading: boolean;
  cacheStats: CrawlerDebugCacheStatsResult | null;
  cacheError: string | null;
  observabilityLoading: boolean;
  observabilitySummary: CrawlerDebugObservabilitySummary | null;
  observabilityErrors: CrawlerDebugObservabilityErrors | null;
  observabilityEvents: CrawlerDebugObservabilityEvents | null;
  observabilityError: string | null;
  taskPlatform: string;
  taskType: string;
  taskInputJson: string;
  taskLoading: boolean;
  taskResult: CrawlerDebugPlatformTaskResult | null;
  taskError: string | null;
  onRefreshAll: () => void;
  onMapUrlChange: (next: string) => void;
  onRunMap: () => void;
  onExtractUrlChange: (next: string) => void;
  onExtractHtmlChange: (next: string) => void;
  onRunExtract: () => void;
  onRefreshCache: () => void;
  onClearCache: () => void;
  onRefreshObservability: () => void;
  onTaskPlatformChange: (next: string) => void;
  onTaskTypeChange: (next: string) => void;
  onTaskInputJsonChange: (next: string) => void;
  onRunTask: () => void;
};

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asArray<T = unknown>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function formatValue(value: unknown): string {
  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }
  if (typeof value === "number") {
    return String(value);
  }
  if (typeof value === "string") {
    return value;
  }
  if (value == null) {
    return "n/a";
  }
  return JSON.stringify(value);
}

function formatQuality(value: unknown): string {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "n/a";
  }
  return value.toFixed(2);
}

function compactJson(value: unknown): string {
  return JSON.stringify(value ?? {}, null, 2);
}

function renderApiError(error: string | null) {
  if (!error) {
    return nothing;
  }
  return html`<div class="callout danger" style="margin-top: 12px;">${error}</div>`;
}

function renderSafetyBanner() {
  return html`
    <section class="card">
      <div class="card-title">Local Crawler Debug Dashboard</div>
      <div class="card-sub">Development and QA view backed by existing safe crawler APIs.</div>
      <div class="callout warn" style="margin-top: 12px;">
        Local crawler debug dashboard. Public-web-only. No login, no cookies, no captcha
        bypass, no proxy rotation, no private network crawling.
      </div>
      <div class="callout warn" style="margin-top: 12px;">
        Bilibili is mock-only. Real official API mode is not implemented or enabled.
      </div>
    </section>
  `;
}

function renderAdapters(adapters: CrawlerDebugAdapter[], loading: boolean) {
  const bilibili = adapters.find((adapter) => adapter.id === "bilibili");
  return html`
    <section class="card">
      <div class="row" style="justify-content: space-between;">
        <div>
          <div class="card-title">Adapter capabilities</div>
          <div class="card-sub">Capability metadata from <span class="mono">GET /api/v1/adapters</span>.</div>
        </div>
        ${loading ? html`<span class="chip">loading</span>` : nothing}
      </div>
      ${bilibili
        ? html`<div class="callout" style="margin-top: 12px;">
            Bilibili status:
            <span class="mono">mode=${formatValue(bilibili.mode)}</span>,
            <span class="mono">selectable_for_real=${formatValue(bilibili.selectable_for_real)}</span>,
            <span class="mono">real_mode_available=${formatValue(bilibili.real_mode_available)}</span>.
          </div>`
        : nothing}
      <div class="list" style="margin-top: 12px;">
        ${adapters.length === 0
          ? html`<div class="muted">No adapters loaded yet.</div>`
          : adapters.map((adapter) => {
              const capabilities = asRecord(adapter.capabilities);
              const safety = asRecord(adapter.safety);
              return html`
                <div class="list-item">
                  <div class="list-main">
                    <div class="list-title">
                      ${adapter.display_name || adapter.name || adapter.id || "unknown"}
                    </div>
                    <div class="list-sub">
                      ${adapter.id} - mode=${formatValue(adapter.mode)} - status=${formatValue(
                        adapter.status,
                      )}
                    </div>
                    <div class="chip-row">
                      <span class="chip">mock=${formatValue(adapter.selectable_for_mock)}</span>
                      <span class="chip">real=${formatValue(adapter.selectable_for_real)}</span>
                      <span class="chip">real_mode_available=${formatValue(adapter.real_mode_available)}</span>
                      <span class="chip">official_api_planned=${formatValue(adapter.official_api_planned)}</span>
                      <span class="chip">comments=${formatValue(capabilities.comments)}</span>
                      <span class="chip">search=${formatValue(capabilities.search)}</span>
                      <span class="chip">detail=${formatValue(capabilities.detail)}</span>
                      <span class="chip">no_login=${formatValue(safety.no_login)}</span>
                      <span class="chip">no_cookies=${formatValue(safety.no_cookies)}</span>
                      <span class="chip">no_captcha=${formatValue(safety.no_captcha_bypass)}</span>
                      <span class="chip">no_proxy=${formatValue(safety.no_proxy_rotation)}</span>
                    </div>
                  </div>
                </div>
              `;
            })}
      </div>
    </section>
  `;
}

function renderMapPreview(props: CrawlerDebugProps) {
  const discovered = asArray(props.mapResult?.discovered);
  return html`
    <section class="card">
      <div class="card-title">Map / Discovery preview</div>
      <div class="card-sub">Discover crawlable URLs with <span class="mono">/api/v1/map</span>.</div>
      <div class="stack" style="margin-top: 12px;">
        <label class="field">
          <span>Public URL</span>
          <input
            .value=${props.mapUrl}
            placeholder="https://example.com"
            @input=${(event: Event) => props.onMapUrlChange((event.target as HTMLInputElement).value)}
          />
        </label>
        <div class="row">
          <button class="btn primary" ?disabled=${props.mapLoading} @click=${props.onRunMap}>
            ${props.mapLoading ? "Running map..." : "Run Map"}
          </button>
        </div>
      </div>
      ${renderApiError(props.mapError)}
      ${props.mapResult
        ? html`
            <div class="chip-row" style="margin-top: 12px;">
              ${Object.entries(asRecord(props.mapResult.counts)).map(
                ([key, value]) => html`<span class="chip">${key}=${formatValue(value)}</span>`,
              )}
            </div>
            <div class="list" style="margin-top: 12px;">
              ${discovered.length === 0
                ? html`<div class="muted">No discovered URLs returned.</div>`
                : discovered.map((item) => {
                    const row = asRecord(item);
                    return html`
                      <div class="list-item">
                        <div class="list-main">
                          <div class="list-title">${formatValue(row.title || row.url)}</div>
                          <div class="list-sub">${formatValue(row.url)}</div>
                          <div class="chip-row">
                            <span class="chip">type=${formatValue(row.type)}</span>
                            <span class="chip">source=${formatValue(row.source)}</span>
                            <span class="chip">depth=${formatValue(row.depth)}</span>
                          </div>
                        </div>
                      </div>
                    `;
                  })}
            </div>
          `
        : nothing}
    </section>
  `;
}

function renderExtractPreview(props: CrawlerDebugProps) {
  const article = asRecord(props.extractResult?.article);
  const extraction = asRecord(article.extraction ?? props.extractResult?.extraction);
  const text = typeof article.text === "string" ? article.text : "";
  const textPreview = text.length > 360 ? `${text.slice(0, 360)}...` : text;
  return html`
    <section class="card">
      <div class="card-title">Extract preview</div>
      <div class="card-sub">Preview Content Extraction v2 through <span class="mono">/api/v1/extract/preview</span>.</div>
      <div class="stack" style="margin-top: 12px;">
        <label class="field">
          <span>Public URL</span>
          <input
            .value=${props.extractUrl}
            placeholder="https://example.com/article"
            @input=${(event: Event) =>
              props.onExtractUrlChange((event.target as HTMLInputElement).value)}
          />
        </label>
        <label class="field">
          <span>Optional raw HTML fixture</span>
          <textarea
            rows="5"
            .value=${props.extractHtml}
            placeholder="<html><body><article>...</article></body></html>"
            @input=${(event: Event) =>
              props.onExtractHtmlChange((event.target as HTMLTextAreaElement).value)}
          ></textarea>
        </label>
        <div class="row">
          <button class="btn primary" ?disabled=${props.extractLoading} @click=${props.onRunExtract}>
            ${props.extractLoading ? "Extracting..." : "Extract"}
          </button>
        </div>
      </div>
      ${renderApiError(props.extractError)}
      ${props.extractResult
        ? html`
            <div class="list" style="margin-top: 12px;">
              <div class="list-item">
                <div class="list-main">
                  <div class="list-title">${formatValue(article.title || "Untitled")}</div>
                  <div class="list-sub">${textPreview || "No text preview."}</div>
                  <div class="chip-row">
                    <span class="chip">quality=${formatQuality(extraction.quality)}</span>
                    <span class="chip">method=${formatValue(extraction.method)}</span>
                    <span class="chip">missing=${asArray(extraction.missing_fields).join(",") || "none"}</span>
                    <span class="chip">warnings=${asArray(extraction.warnings).join(",") || "none"}</span>
                  </div>
                </div>
              </div>
            </div>
          `
        : nothing}
    </section>
  `;
}

function renderPlatformTaskPreview(props: CrawlerDebugProps) {
  const taskTypes = ["search", "detail", "comments", "creator"];
  const platforms = props.adapters.filter((adapter) => adapter.selectable_for_mock !== false);
  const records = asArray<Record<string, unknown>>(props.taskResult?.records);
  const metadata = asRecord(props.taskResult?.metadata);
  return html`
    <section class="card">
      <div class="card-title">Platform Task Preview</div>
      <div class="card-sub">
        Mock-first task flow through <span class="mono">POST /api/v1/platforms/task</span>.
      </div>
      <div class="callout" style="margin-top: 12px;">
        This panel runs mock mode only. Bilibili real official API mode remains disabled.
      </div>
      <div class="grid" style="margin-top: 12px;">
        <label class="field">
          <span>Platform</span>
          <select
            .value=${props.taskPlatform}
            @change=${(event: Event) =>
              props.onTaskPlatformChange((event.target as HTMLSelectElement).value)}
          >
            ${platforms.length === 0
              ? html`<option value="bilibili">bilibili</option>`
              : platforms.map(
                  (adapter) =>
                    html`<option value=${adapter.id || ""}>${adapter.display_name || adapter.id}</option>`,
                )}
          </select>
        </label>
        <label class="field">
          <span>Task</span>
          <select
            .value=${props.taskType}
            @change=${(event: Event) =>
              props.onTaskTypeChange((event.target as HTMLSelectElement).value)}
          >
            ${taskTypes.map((task) => html`<option value=${task}>${task}</option>`)}
          </select>
        </label>
      </div>
      <label class="field" style="margin-top: 12px;">
        <span>Input JSON</span>
        <textarea
          rows="7"
          .value=${props.taskInputJson}
          placeholder='{"keyword":"AI","limit":5}'
          @input=${(event: Event) =>
            props.onTaskInputJsonChange((event.target as HTMLTextAreaElement).value)}
        ></textarea>
      </label>
      <div class="row" style="margin-top: 12px;">
        <button class="btn primary" ?disabled=${props.taskLoading} @click=${props.onRunTask}>
          ${props.taskLoading ? "Running task..." : "Run Platform Task"}
        </button>
      </div>
      ${renderApiError(props.taskError)}
      ${props.taskResult
        ? html`
            <div class="chip-row" style="margin-top: 12px;">
              <span class="chip">platform=${formatValue(props.taskResult.platform)}</span>
              <span class="chip">task_type=${formatValue(props.taskResult.task_type)}</span>
              <span class="chip">mode=${formatValue(props.taskResult.mode)}</span>
              <span class="chip">mock=${formatValue(metadata.mock)}</span>
              <span class="chip">real_mode_available=${formatValue(metadata.real_mode_available)}</span>
              <span class="chip">official_api_planned=${formatValue(metadata.official_api_planned)}</span>
            </div>
            <pre class="code-block" style="margin-top: 12px;">${compactJson(records)}</pre>
          `
        : nothing}
    </section>
  `;
}

function renderCacheStats(props: CrawlerDebugProps) {
  return html`
    <section class="card">
      <div class="row" style="justify-content: space-between;">
        <div>
          <div class="card-title">Cache stats</div>
          <div class="card-sub">Local crawler cache inspection.</div>
        </div>
        <div class="row">
          <button class="btn" ?disabled=${props.cacheLoading} @click=${props.onRefreshCache}>
            Refresh
          </button>
          <button
            class="btn"
            ?disabled=${props.cacheLoading}
            @click=${() => {
              if (globalThis.confirm("Clear local crawler cache?")) {
                props.onClearCache();
              }
            }}
          >
            Clear cache
          </button>
        </div>
      </div>
      ${renderApiError(props.cacheError)}
      <pre class="code-block" style="margin-top: 12px;">${compactJson(props.cacheStats?.stats)}</pre>
    </section>
  `;
}

function renderObservability(props: CrawlerDebugProps) {
  const summary = asRecord(props.observabilitySummary?.summary);
  const fetch = asRecord(summary.fetch);
  const extraction = asRecord(summary.extraction);
  const errors = asArray<Record<string, unknown>>(props.observabilityErrors?.errors);
  const events = asArray<Record<string, unknown>>(props.observabilityEvents?.events);
  return html`
    <section class="card">
      <div class="row" style="justify-content: space-between;">
        <div>
          <div class="card-title">Observability</div>
          <div class="card-sub">Summary, normalized errors, and recent events.</div>
        </div>
        <button
          class="btn"
          ?disabled=${props.observabilityLoading}
          @click=${props.onRefreshObservability}
        >
          Refresh
        </button>
      </div>
      ${renderApiError(props.observabilityError)}
      <div class="stat-grid" style="margin-top: 12px;">
        <div class="stat">
          <div class="stat-label">events_total</div>
          <div class="stat-value">${formatValue(summary.events_total)}</div>
        </div>
        <div class="stat">
          <div class="stat-label">errors_total</div>
          <div class="stat-value">${formatValue(summary.errors_total)}</div>
        </div>
        <div class="stat">
          <div class="stat-label">warnings_total</div>
          <div class="stat-value">${formatValue(summary.warnings_total)}</div>
        </div>
      </div>
      <div class="grid" style="margin-top: 12px;">
        <div>
          <div class="muted">by_error_code</div>
          <pre class="code-block">${compactJson(summary.by_error_code)}</pre>
        </div>
        <div>
          <div class="muted">by_warning_code</div>
          <pre class="code-block">${compactJson(summary.by_warning_code)}</pre>
        </div>
        <div>
          <div class="muted">fetch</div>
          <pre class="code-block">${compactJson(fetch)}</pre>
        </div>
        <div>
          <div class="muted">extraction</div>
          <pre class="code-block">${compactJson(extraction)}</pre>
        </div>
      </div>
      <div class="grid" style="margin-top: 12px;">
        <div>
          <div class="card-title">Recent errors</div>
          <div class="list" style="margin-top: 8px;">
            ${errors.length === 0
              ? html`<div class="muted">No normalized errors returned.</div>`
              : errors.slice(0, 8).map((error) => html`
                    <div class="list-item">
                      <div class="list-main">
                        <div class="list-title">${formatValue(error.code || error.category)}</div>
                        <div class="list-sub">
                          ${formatValue(error.user_message || error.message || error.debug_message)}
                        </div>
                        <div class="chip-row">
                          <span class="chip">category=${formatValue(error.category)}</span>
                          <span class="chip">severity=${formatValue(error.severity)}</span>
                          <span class="chip">retryable=${formatValue(error.retryable)}</span>
                        </div>
                      </div>
                    </div>
                  `)}
          </div>
        </div>
        <div>
          <div class="card-title">Recent events</div>
          <div class="list" style="margin-top: 8px;">
            ${events.length === 0
              ? html`<div class="muted">No events returned.</div>`
              : events.slice(0, 8).map((event) => html`
                    <div class="list-item">
                      <div class="list-main">
                        <div class="list-title">${formatValue(event.type)}</div>
                        <div class="list-sub">${formatValue(event.message || event.url)}</div>
                        <div class="chip-row">
                          <span class="chip">level=${formatValue(event.level)}</span>
                          <span class="chip">adapter=${formatValue(event.adapter_id)}</span>
                        </div>
                      </div>
                    </div>
                  `)}
          </div>
        </div>
      </div>
    </section>
  `;
}

function renderBenchmarkNote() {
  return html`
    <section class="card">
      <div class="card-title">Benchmark summary</div>
      <div class="card-sub">
        Fixture benchmark can be run locally via the benchmark command.
      </div>
      <pre class="code-block" style="margin-top: 12px;">npm run benchmark:fixtures</pre>
    </section>
  `;
}

export function renderCrawlerDebug(props: CrawlerDebugProps) {
  return html`
    ${renderSafetyBanner()}
    ${renderApiError(props.error)}
    <div class="row" style="margin-top: 12px;">
      <button class="btn primary" ?disabled=${props.loading} @click=${props.onRefreshAll}>
        ${props.loading ? "Refreshing..." : "Refresh crawler debug data"}
      </button>
    </div>
    <section class="grid" style="margin-top: 18px;">
      ${renderAdapters(props.adapters, props.loading)}
      ${renderCacheStats(props)}
    </section>
    <section class="grid" style="margin-top: 18px;">
      ${renderMapPreview(props)}
      ${renderExtractPreview(props)}
    </section>
    <div style="margin-top: 18px;">${renderPlatformTaskPreview(props)}</div>
    <div style="margin-top: 18px;">${renderObservability(props)}</div>
    <div style="margin-top: 18px;">${renderBenchmarkNote()}</div>
  `;
}
