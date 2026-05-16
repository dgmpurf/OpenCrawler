import path from 'node:path';

import { findAdapter } from '../adapters/registry.mjs';
import { loadUrlList } from '../core/fetcher.mjs';
import { buildRunOutputs, buildRunOutputPayload } from '../core/output.mjs';
import { DEFAULT_REQUEST_TIMEOUT_MS } from '../core/retry.mjs';
import { BILI_DEFAULT_COMMENT_RETRIES, BILI_DEFAULT_COMMENT_RETRY_DELAY_MS } from '../adapters/bilibili.mjs';
import { loadUniversalSkeletonCatalog, saveUniversalSkeletonCatalog } from '../parser/skeleton-store.mjs';
import { loadSignatureStore, saveSignatureStore } from '../parser/signature-store.mjs';
import { searchSeedByDuckduckgo } from '../search/duckduckgo.mjs';
import { extractLinksFromText, normalizeDomain, shouldVisit } from '../utils/url.mjs';
import { truncateText } from '../utils/text.mjs';
import { dedupeComments } from '../utils/comments.mjs';
import { createRunId } from '../storage/run-id.mjs';

const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const DEFAULT_CANCELLATION = 'Crawl cancelled.';

function toPositiveInteger(value, fallback, min = 0) {
  const num = Number.parseInt(String(value), 10);
  if (!Number.isFinite(num)) {
    return fallback;
  }

  return Math.max(min, num);
}

export function normalizeCrawlArgs(raw = {}) {
  return {
    query: typeof raw.query === 'string' ? raw.query.trim() : '',
    inputUrls: Array.isArray(raw.inputUrls) ? [...raw.inputUrls] : Array.isArray(raw.urls) ? [...raw.urls] : [],
    maxPages: toPositiveInteger(raw.maxPages ?? 20, 20, 1),
    maxDepth: toPositiveInteger(raw.maxDepth ?? 1, 1, 0),
    maxChars: toPositiveInteger(raw.maxChars ?? 12000, 12000, 50),
    perPage: toPositiveInteger(raw.perPage ?? 5, 5, 1),
    delayMs: toPositiveInteger(raw.delayMs ?? 450, 450, 0),
    requestTimeoutMs: toPositiveInteger(raw.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS, DEFAULT_REQUEST_TIMEOUT_MS, 1),
    allowedDomains: Array.isArray(raw.allowedDomains) ? [...raw.allowedDomains] : [],
    includeSubdomain: !!raw.includeSubdomain,
    outputDir: typeof raw.outputDir === 'string' && raw.outputDir.trim() ? raw.outputDir : 'crawl_output',
    mode: typeof raw.mode === 'string' ? raw.mode : 'default',
    onlyComments: !!raw.onlyComments,
    scrapeContent: raw.scrapeContent === undefined ? true : !!raw.scrapeContent,
    urlFiles: Array.isArray(raw.urlFiles) ? [...raw.urlFiles] : [],
    grabComments: raw.grabComments === false ? false : true,
    commentPages: toPositiveInteger(raw.commentPages ?? 6, 6, 0),
    commentsPerPage: toPositiveInteger(raw.commentsPerPage ?? 20, 20, 1),
    commentSort: ['0', '1', '2'].includes(String(raw.commentSort ?? '2')) ? String(raw.commentSort ?? '2') : '2',
    commentRetries: toPositiveInteger(raw.commentRetries ?? BILI_DEFAULT_COMMENT_RETRIES, BILI_DEFAULT_COMMENT_RETRIES, 0),
    commentRetryDelayMs: toPositiveInteger(
    raw.commentRetryDelayMs ?? BILI_DEFAULT_COMMENT_RETRY_DELAY_MS,
    BILI_DEFAULT_COMMENT_RETRY_DELAY_MS,
    0,
  ),
    dedupeComments: raw.dedupeComments === false ? false : true,
    userAgent:
      typeof raw.userAgent === 'string' && raw.userAgent.trim()
        ? raw.userAgent
        : process.env.CRAWLER_USER_AGENT || DEFAULT_USER_AGENT,
    useDeepSeekFallback: raw.useDeepSeekFallback === false ? false : true,
  };
}

function logInfo(logger, ...args) {
  if (logger?.info) {
    logger.info(...args);
    return;
  }
  if (logger?.log) {
    logger.log(...args);
  }
}

function logError(logger, ...args) {
  if (logger?.error) {
    logger.error(...args);
    return;
  }
  if (logger?.warn) {
    logger.warn(...args);
    return;
  }
  if (logger?.log) {
    logger.log(...args);
  }
}

function buildAdapterRecord(url, scraped, sourceUrl, job, args) {
  const rawText = scraped?.text || '';
  const text = args.onlyComments ? '' : truncateText(rawText, args.maxChars);
  const record = {
    url,
    finalUrl: scraped?.finalUrl || sourceUrl,
    title: args.onlyComments ? '' : scraped?.title || '',
    depth: job.depth,
    from: job.from,
    status: scraped?.status,
    statusText: scraped?.statusText,
    fetchedAt: new Date().toISOString(),
    chars: text.length,
    truncated: args.onlyComments ? false : rawText.length > args.maxChars,
    text,
  };

  if (scraped?.metadata && typeof scraped.metadata === 'object') {
    record.engine = scraped.metadata.engine || 'universal';
    if (scraped.metadata.author || scraped.metadata.publishedAt || Number.isFinite(scraped.quality)) {
      record.universal = {
        skeletonKey: scraped.metadata.skeletonKey || null,
        skeletonSource: scraped.metadata.skeletonSource || 'cache',
        quality: Number.isFinite(scraped.quality) ? Number(scraped.quality) : null,
        author: scraped.metadata.author || '',
        publishedAt: scraped.metadata.publishedAt || '',
      };
    }
  } else {
    record.engine = 'universal';
  }

  return { record, content: rawText };
}

function buildBaseRecord(url, job) {
  return {
    url,
    finalUrl: url,
    depth: job.depth,
    from: job.from,
    fetchedAt: new Date().toISOString(),
    chars: 0,
    truncated: false,
    text: '',
  };
}

function buildErrorRecord(url, job, errorMessage) {
  return {
    url,
    depth: job.depth,
    from: job.from,
    fetchedAt: new Date().toISOString(),
    error: errorMessage,
  };
}

function isContentOnlyDisabled(args) {
  return args.onlyComments || args.mode === 'bilibili-comment';
}

function createCancellationError(message = DEFAULT_CANCELLATION) {
  const error = new Error(message);
  error.code = 'CANCELLED';
  return error;
}

function isCancellation(error) {
  if (!error) {
    return false;
  }
  return error.code === 'CANCELLED' || error.name === 'AbortError';
}

function throwIfCancelled(signal) {
  if (signal?.aborted) {
    throw createCancellationError();
  }
}

function getSignatureKey(rawUrl) {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

async function extractByAdapter(sourceUrl, args, catalog, touchedSkeletons, context = {}) {
  const adapter = findAdapter(sourceUrl);
  if (!adapter?.extractContent) {
    return null;
  }

  return adapter.extractContent(sourceUrl, {
    args,
    catalog,
    touchedSkeletons,
    ...context,
    useDeepSeekFallback: args.useDeepSeekFallback,
  });
}

async function appendComments(sourceUrl, args) {
  const adapter = findAdapter(sourceUrl);
  if (!adapter?.extractComments || !args.grabComments) {
    return null;
  }

  return adapter.extractComments(sourceUrl, args, { dedupeComments: args.dedupeComments });
}

export async function runCrawl(rawArgs = {}, options = {}) {
  const args = normalizeCrawlArgs(rawArgs);
  const logger = options.logger || console;
  const writeOutput = options.writeOutput !== false;
  const storage = options.storage || null;
  const signal = options.signal || null;

  const allowedDomains = args.allowedDomains.map(normalizeDomain);
  const isUniversalMode = args.mode !== 'bilibili-comment';
  const universalCatalog = isUniversalMode
    ? await loadUniversalSkeletonCatalog(path.resolve(process.env.UNIVERSAL_SKELETON_FILE ?? 'universal-skeletons.json'))
    : null;
  const touchedSkeletons = isUniversalMode ? new Set() : null;
  const signatureStorePath = path.resolve(process.env.TEMPLATE_SIGNATURE_FILE ?? 'template-signatures.json');
  const signatureStore = isUniversalMode ? await loadSignatureStore(signatureStorePath) : null;
  const touchedSignatures = isUniversalMode ? new Set() : null;

  const startItems = [];
  if (args.query) {
    startItems.push(...(await searchSeedByDuckduckgo(args.query, args.perPage, {
      userAgent: args.userAgent,
      timeoutMs: args.requestTimeoutMs,
      searchBase: process.env.DUCKDUCKGO_SEARCH_BASE?.replace(/\/$/, '') || 'https://duckduckgo.com',
    })));
  }
  for (const url of args.inputUrls) {
    if (url) {
      startItems.push({ url, title: '' });
    }
  }
  for (const urlFile of args.urlFiles) {
    const list = await loadUrlList(urlFile);
    for (const url of list) {
      if (url) {
        startItems.push({ url, title: '' });
      }
    }
  }

  const initItems = [];
  const seenSeed = new Set();
  for (const item of startItems) {
    if (!item?.url || seenSeed.has(item.url)) {
      continue;
    }
    if (!shouldVisit(item.url, allowedDomains, args.includeSubdomain)) {
      continue;
    }
    seenSeed.add(item.url);
    initItems.push({
      url: item.url,
      depth: 0,
      from: args.query ? 'search' : 'seed',
    });
  }

  const queue = [...initItems];
  const seen = new Set();
  const results = [];
  const shouldScrapeContent = !isContentOnlyDisabled(args) && args.scrapeContent !== false;
  const usedAdapterIds = new Set();
  const startedAt = new Date().toISOString();
  let cancelled = false;
  let cancellationError = null;
  let skippedFromCancellation = 0;

  while (queue.length > 0 && results.length < args.maxPages) {
    throwIfCancelled(signal);

    const job = queue.shift();
    if (seen.has(job.url)) {
      continue;
    }
    seen.add(job.url);
    logInfo(logger, `[crawling] ${job.url}`);

    try {
      const sourceUrl = job.url;
      let record = null;

      if (shouldScrapeContent) {
        const extracted = await extractByAdapter(
          sourceUrl,
          args,
          universalCatalog,
          touchedSkeletons,
          {
            signatureStore,
            touchedSignatures,
            signatureStorePath,
            signatureKey: signatureStore ? getSignatureKey(sourceUrl) : null,
            signal,
          },
        );
        const adapter = findAdapter(sourceUrl);
        if (adapter?.id) {
          usedAdapterIds.add(adapter.id);
        }

        if (!extracted) {
          results.push(buildErrorRecord(sourceUrl, job, 'No adapter available for content extraction.'));
          continue;
        }
        if (!extracted.success) {
          results.push(buildErrorRecord(sourceUrl, job, extracted.error || 'Content extraction failed'));
          continue;
        }

        record = buildAdapterRecord(job.url, extracted, sourceUrl, job, args).record;
      } else {
        record = buildBaseRecord(job.url, job);
      }

      const commentPack = await appendComments(sourceUrl, args, { signal });
      if (commentPack) {
        record.comments = commentPack;
      }
      results.push(record);

      throwIfCancelled(signal);

      if (!shouldScrapeContent) {
        continue;
      }

      throwIfCancelled(signal);
      if (job.depth < args.maxDepth && results.length < args.maxPages) {
        const links = extractLinksFromText(record.text || '');
        for (const link of links) {
          if (seen.has(link)) {
            continue;
          }
          if (!shouldVisit(link, allowedDomains, args.includeSubdomain)) {
            continue;
          }
          queue.push({ url: link, depth: job.depth + 1, from: job.url });
        }
      }
    } catch (error) {
      if (isCancellation(error)) {
        cancelled = true;
        cancellationError = error;
        break;
      }
      results.push(buildErrorRecord(job.url, job, error?.message || String(error)));
    }

    throwIfCancelled(signal);
    if (args.delayMs > 0 && queue.length > 0 && results.length < args.maxPages) {
      await wait(args.delayMs);
    }
  }

  if (signal?.aborted || cancelled) {
    cancelled = true;
    if (signal?.aborted && !cancellationError) {
      cancellationError = createCancellationError();
    }
    skippedFromCancellation = queue.length;
  }

  if (isUniversalMode && universalCatalog && touchedSkeletons && touchedSkeletons.size > 0) {
    await saveUniversalSkeletonCatalog(universalCatalog, path.resolve(process.env.UNIVERSAL_SKELETON_FILE ?? 'universal-skeletons.json'));
  }
  if (isUniversalMode && signatureStore && touchedSignatures && touchedSignatures.size > 0) {
    await saveSignatureStore(signatureStorePath, signatureStore);
  }

  const finishedAt = new Date().toISOString();
  const baseSuccess = results.filter((item) => item && !item.error).length;
  const baseFailed = results.filter((item) => item?.error).length;
  const skipped = skippedFromCancellation + results.filter((item) => item?.skipped).length;
  const total = results.length + skipped;
  const succeeded = baseSuccess;
  const failed = baseFailed;
  const summary = buildRunOutputPayload({
    query: args.query,
    mode: args.mode,
    onlyComments: args.onlyComments,
    startedAt,
    maxPages: args.maxPages,
    maxDepth: args.maxDepth,
    items: results,
    total,
  });
  const durationMs = Math.max(0, new Date(finishedAt).getTime() - new Date(startedAt).getTime());
  const runId = storage ? (rawArgs.runId || createRunId()) : undefined;
  const finalSummary = {
    ...summary,
    cancelled,
    cancelError: cancellationError ? cancellationError.message : null,
    runId,
    finishedAt,
    durationMs,
    total,
    succeeded,
    failed,
    skipped,
    adapters: [...usedAdapterIds],
    query: args.query || '',
  };

  if (storage) {
    await storage.appendRunEvent(runId, {
      type: 'crawl.started',
      startedAt,
      maxPages: args.maxPages,
      maxDepth: args.maxDepth,
    });
    await storage.saveRun(finalSummary);
    await storage.appendRunEvent(runId, {
      type: 'crawl.finished',
      durationMs,
      finishedAt,
    });
  }

  if (!writeOutput) {
    return finalSummary;
  }

  const output = await buildRunOutputs({
    query: args.query,
    outputDir: args.outputDir,
    startedAt: summary.startedAt,
    payload: summary,
  });

  return {
    ...finalSummary,
    output,
    outputDir: args.outputDir,
  };
}
