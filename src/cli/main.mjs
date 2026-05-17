#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { createApiServer } from '../api/server.mjs';
import { findAdapter, getAdapters } from '../adapters/registry.mjs';
import { loadUrlList } from '../core/fetcher.mjs';
import { buildRunOutputs } from '../core/output.mjs';
import { DEFAULT_REQUEST_TIMEOUT_MS } from '../core/retry.mjs';
import { BILI_DEFAULT_COMMENT_RETRIES, BILI_DEFAULT_COMMENT_RETRY_DELAY_MS } from '../adapters/bilibili.mjs';
import { createJobRunner } from '../jobs/job-runner.mjs';
import { runCrawl } from './crawl-runner.mjs';
import { loadUniversalSkeletonCatalog, saveUniversalSkeletonCatalog } from '../parser/skeleton-store.mjs';
import { loadSignatureStore, saveSignatureStore } from '../parser/signature-store.mjs';
import { searchSeedByDuckduckgo } from '../search/duckduckgo.mjs';
import { extractLinksFromText, normalizeDomain, shouldVisit } from '../utils/url.mjs';
import { truncateText } from '../utils/text.mjs';
import { dedupeComments } from '../utils/comments.mjs';
import { createLocalStore } from '../storage/local-store.mjs';
import { defaultTools } from '../tools/default-tools.mjs';
import { invokeToolDefinition } from '../tools/registry.mjs';
import { createAgentRuntime } from '../agent/agent-runtime.mjs';
import { runPlatformBatch } from '../platforms/batch-runner.mjs';
import { createPlatformBatchStore } from '../platforms/batch-store.mjs';
import { exportBatchResult } from '../platforms/batch-exporter.mjs';
import { replayPlatformBatch } from '../platforms/batch-replay.mjs';

const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';
const DUCKDUCKGO_SEARCH_BASE = (process.env.DUCKDUCKGO_SEARCH_BASE ?? 'https://duckduckgo.com').replace(/\/$/, '');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function parseServeArgs(argv) {
  const out = {
    host: process.env.OPENCRAWLER_API_HOST || '127.0.0.1',
    port: Number.parseInt(process.env.OPENCRAWLER_API_PORT || '8787', 10),
    dataDir: process.env.OPENCRAWLER_DATA_DIR || 'data',
    jobConcurrency: Number.parseInt(process.env.OPENCRAWLER_JOB_MAX_CONCURRENCY || '1', 10),
    jobMemoryLimit: Number.parseInt(process.env.OPENCRAWLER_JOB_MAX_IN_MEMORY || '200', 10),
    requireApiKey: (() => {
      const raw = String(process.env.OPENCRAWLER_REQUIRE_API_KEY || '').trim().toLowerCase();
      return ['1', 'true', 'on', 'yes'].includes(raw);
    })(),
    apiKey: process.env.OPENCRAWLER_API_KEY || '',
    maxRequestBytes: 1024 * 1024,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--host') {
      out.host = argv[++i] || out.host;
      continue;
    }
    if (arg === '--port') {
      const parsed = Number.parseInt(argv[++i] || `${out.port}`, 10);
      if (Number.isFinite(parsed) && parsed > 0) {
        out.port = parsed;
      }
      continue;
    }
    if (arg === '--job-concurrency') {
      const parsed = Number.parseInt(argv[++i] || `${out.jobConcurrency}`, 10);
      if (Number.isFinite(parsed) && parsed > 0) {
        out.jobConcurrency = parsed;
      }
      continue;
    }
    if (arg === '--job-memory-limit') {
      const parsed = Number.parseInt(argv[++i] || `${out.jobMemoryLimit}`, 10);
      if (Number.isFinite(parsed) && parsed > 0) {
        out.jobMemoryLimit = parsed;
      }
      continue;
    }
    if (arg === '--require-api-key') {
      out.requireApiKey = true;
      continue;
    }
    if (arg === '--api-key') {
      out.apiKey = argv[++i] || '';
      continue;
    }
    if (arg === '--data-dir') {
      out.dataDir = argv[++i] || out.dataDir;
      continue;
    }
    if (!arg.startsWith('--')) {
      continue;
    }
  }

  return out;
}

async function runServe(argv) {
  const serveOptions = parseServeArgs(argv);
  const storage = createLocalStore({ dataDir: serveOptions.dataDir });
  const jobRunner = createJobRunner({
    runner: runCrawl,
    storage,
    logger: console,
    maxConcurrency: Number.isFinite(serveOptions.jobConcurrency) && serveOptions.jobConcurrency > 0 ? serveOptions.jobConcurrency : 1,
    maxJobsInMemory: Number.isFinite(serveOptions.jobMemoryLimit) && serveOptions.jobMemoryLimit > 0 ? serveOptions.jobMemoryLimit : 200,
  });
  jobRunner.start();
  const server = await createApiServer({
    host: serveOptions.host,
    port: serveOptions.port,
    runner: runCrawl,
    jobRunner,
    storage,
    adapters: getAdapters(),
    logger: console,
    maxRequestBytes: serveOptions.maxRequestBytes,
    requireApiKey: serveOptions.requireApiKey,
    apiKey: serveOptions.apiKey,
    dataDir: serveOptions.dataDir,
  });

  console.log(`OpenCrawler API server running on http://${server.host}:${server.port}`);
  console.log('Use Ctrl+C to stop.');

  const shutdown = async () => {
    await jobRunner.stop();
    await server.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

function printTools() {
  for (const tool of defaultTools) {
    console.log(tool.manifest.name);
  }
}

function parseInvokeArgs(argv) {
  const out = {
    toolName: argv[0] || '',
    inputJson: '',
    inputFile: '',
    dataDir: process.env.OPENCRAWLER_DATA_DIR || 'data',
    exportDir: process.env.OPENCRAWLER_EXPORT_DIR || 'exports',
  };

  for (let i = 1; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--input-json') {
      out.inputJson = argv[++i] || '';
      continue;
    }
    if (arg === '--input-file') {
      out.inputFile = argv[++i] || '';
      continue;
    }
    if (arg === '--data-dir') {
      out.dataDir = argv[++i] || out.dataDir;
      continue;
    }
    if (arg === '--export-dir') {
      out.exportDir = argv[++i] || out.exportDir;
      continue;
    }
    throw new Error(`Unsupported invoke argument: ${arg}`);
  }

  if (!out.toolName) {
    throw new Error('Please provide a tool name, e.g. invoke opencrawler.run.');
  }
  if (!out.inputJson && !out.inputFile) {
    throw new Error('Please provide --input-json or --input-file.');
  }
  return out;
}

async function readInvokeInput(args) {
  const raw = args.inputFile ? await readFile(args.inputFile, 'utf8') : args.inputJson;
  const parsed = JSON.parse(raw || '{}');
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Tool input must be a JSON object.');
  }
  return parsed;
}

async function runInvoke(argv) {
  const invokeArgs = parseInvokeArgs(argv);
  const tool = defaultTools.find((entry) => entry.manifest.name === invokeArgs.toolName);
  if (!tool) {
    throw new Error(`Unknown tool: ${invokeArgs.toolName}`);
  }

  const input = await readInvokeInput(invokeArgs);
  const storage = createLocalStore({ dataDir: invokeArgs.dataDir });
  const jobRunner = createJobRunner({
    runner: runCrawl,
    storage,
    logger: console,
    maxConcurrency: 1,
    maxJobsInMemory: 200,
  });
  const result = await invokeToolDefinition(tool, input, {
    runner: runCrawl,
    storage,
    jobRunner,
    logger: console,
    exportDir: invokeArgs.exportDir,
  });
  console.log(JSON.stringify(result, null, 2));
  await jobRunner.stop();
}

function parseAgentArgs(argv) {
  const out = {
    sessionId: '',
    input: '',
    dataDir: process.env.OPENCRAWLER_DATA_DIR || 'data',
    exportDir: process.env.OPENCRAWLER_EXPORT_DIR || 'exports',
  };
  const text = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--session-id') {
      out.sessionId = argv[++i] || '';
      continue;
    }
    if (arg === '--data-dir') {
      out.dataDir = argv[++i] || out.dataDir;
      continue;
    }
    if (arg === '--export-dir') {
      out.exportDir = argv[++i] || out.exportDir;
      continue;
    }
    text.push(arg);
  }

  out.input = text.join(' ').trim();
  if (!out.input) {
    throw new Error('Please provide an agent message.');
  }
  return out;
}

async function runAgentCommand(argv) {
  const agentArgs = parseAgentArgs(argv);
  const storage = createLocalStore({ dataDir: agentArgs.dataDir });
  const jobRunner = createJobRunner({
    runner: runCrawl,
    storage,
    logger: console,
    maxConcurrency: 1,
    maxJobsInMemory: 200,
  });
  const toolRegistry = {
    getTools: () => defaultTools,
    getTool: (name) => defaultTools.find((tool) => tool.manifest.name === name) || null,
    invokeTool: (name, input, context = {}) => {
      const tool = defaultTools.find((entry) => entry.manifest.name === name);
      if (!tool) {
        return {
          ok: false,
          tool: name,
          requestId: context.requestId || '',
          output: null,
          error: {
            code: 'TOOL_NOT_FOUND',
            message: `Tool not found: ${name}.`,
          },
          metadata: {},
        };
      }
      return invokeToolDefinition(tool, input, {
        runner: runCrawl,
        storage,
        jobRunner,
        logger: console,
        exportDir: agentArgs.exportDir,
        ...context,
      });
    },
  };
  const runtime = createAgentRuntime({
    toolRegistry,
    logger: console,
  });
  const result = await runtime.runAgent({
    input: agentArgs.input,
    sessionId: agentArgs.sessionId,
  });
  console.log(result.finalText);
  await jobRunner.stop();
}

function parsePlatformBatchArgs(argv) {
  const out = {
    platform: 'bilibili',
    keyword: '',
    tasks: ['search', 'detail', 'comments'],
    mode: 'mock',
    limit: 5,
    pages: 1,
    save: false,
    dataDir: process.env.OPENCRAWLER_DATA_DIR || 'data',
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--platform') {
      out.platform = argv[++i] || out.platform;
      continue;
    }
    if (arg === '--keyword') {
      out.keyword = argv[++i] || '';
      continue;
    }
    if (arg === '--tasks') {
      out.tasks = (argv[++i] || '').split(',').map((item) => item.trim()).filter(Boolean);
      continue;
    }
    if (arg === '--mode') {
      out.mode = argv[++i] || out.mode;
      continue;
    }
    if (arg === '--limit') {
      out.limit = Number.parseInt(argv[++i] || `${out.limit}`, 10);
      continue;
    }
    if (arg === '--pages') {
      out.pages = Number.parseInt(argv[++i] || `${out.pages}`, 10);
      continue;
    }
    if (arg === '--save') {
      out.save = true;
      continue;
    }
    if (arg === '--data-dir') {
      out.dataDir = argv[++i] || out.dataDir;
      continue;
    }
    throw new Error(`Unsupported platform-batch argument: ${arg}`);
  }

  return out;
}

async function runPlatformBatchCommand(argv) {
  const args = parsePlatformBatchArgs(argv);
  const store = createPlatformBatchStore({ dataDir: args.dataDir });
  const result = await runPlatformBatch(args, {
    adapters: getAdapters(),
    batchStore: args.save ? store : null,
    dataDir: args.dataDir,
  });
  console.log(JSON.stringify(result, null, 2));
}

function parsePlatformBatchExportArgs(argv) {
  const out = {
    batchId: '',
    dataDir: process.env.OPENCRAWLER_DATA_DIR || 'data',
    exportDir: process.env.OPENCRAWLER_EXPORT_DIR || 'exports',
    overwrite: false,
    includePosts: true,
    includeDetails: true,
    includeComments: true,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--batch-id') {
      out.batchId = argv[++i] || '';
      continue;
    }
    if (arg === '--data-dir') {
      out.dataDir = argv[++i] || out.dataDir;
      continue;
    }
    if (arg === '--export-dir') {
      out.exportDir = argv[++i] || out.exportDir;
      continue;
    }
    if (arg === '--overwrite') {
      out.overwrite = true;
      continue;
    }
    if (arg === '--no-posts') {
      out.includePosts = false;
      continue;
    }
    if (arg === '--no-details') {
      out.includeDetails = false;
      continue;
    }
    if (arg === '--no-comments') {
      out.includeComments = false;
      continue;
    }
    throw new Error(`Unsupported platform-batch-export argument: ${arg}`);
  }

  if (!out.batchId) {
    throw new Error('Please provide --batch-id.');
  }
  return out;
}

async function runPlatformBatchExportCommand(argv) {
  const args = parsePlatformBatchExportArgs(argv);
  const store = createPlatformBatchStore({ dataDir: args.dataDir });
  const batch = await store.getBatchResult(args.batchId);
  if (!batch) {
    throw new Error(`Batch not found: ${args.batchId}`);
  }
  const exported = await exportBatchResult(batch, {
    outputDir: args.exportDir,
    overwrite: args.overwrite,
    includePosts: args.includePosts,
    includeDetails: args.includeDetails,
    includeComments: args.includeComments,
  });
  console.log(JSON.stringify(exported, null, 2));
}

function parsePlatformBatchReplayArgs(argv) {
  const out = {
    batchId: '',
    snapshot: '',
    strict: false,
    dataDir: process.env.OPENCRAWLER_DATA_DIR || 'data',
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--batch-id') {
      out.batchId = argv[++i] || '';
      continue;
    }
    if (arg === '--snapshot') {
      out.snapshot = argv[++i] || '';
      continue;
    }
    if (arg === '--strict') {
      out.strict = true;
      continue;
    }
    if (arg === '--data-dir') {
      out.dataDir = argv[++i] || out.dataDir;
      continue;
    }
    throw new Error(`Unsupported platform-batch-replay argument: ${arg}`);
  }

  if (!out.batchId) {
    throw new Error('Please provide --batch-id.');
  }
  return out;
}

async function runPlatformBatchReplayCommand(argv) {
  const args = parsePlatformBatchReplayArgs(argv);
  const store = createPlatformBatchStore({ dataDir: args.dataDir });
  const replay = await replayPlatformBatch(args.batchId, {
    snapshot: args.snapshot,
    strict: args.strict,
  }, { store });
  console.log(JSON.stringify(replay, null, 2));
}

function parseArgs(argv) {
  const args = {
    query: '',
    inputUrls: [],
    maxPages: 20,
    maxDepth: 1,
    maxChars: 12000,
    perPage: 5,
    delayMs: 450,
    requestTimeoutMs: DEFAULT_REQUEST_TIMEOUT_MS,
    allowedDomains: [],
    includeSubdomain: false,
    outputDir: 'crawl_output',
    help: false,
    mode: 'default',
    onlyComments: false,
    urlFiles: [],
    grabComments: true,
    commentPages: 6,
    commentsPerPage: 20,
    commentSort: '2',
    commentRetries: BILI_DEFAULT_COMMENT_RETRIES,
    commentRetryDelayMs: BILI_DEFAULT_COMMENT_RETRY_DELAY_MS,
    dedupeComments: true,
    userAgent: process.env.CRAWLER_USER_AGENT || DEFAULT_USER_AGENT,
    useDeepSeekFallback: true,
    dataDir: process.env.OPENCRAWLER_DATA_DIR || 'data',
    save: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];

    if (arg === '--query') {
      args.query = argv[++i] ?? '';
      continue;
    }
    if (arg === '--url') {
      const values = argv[++i] ?? '';
      values
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean)
        .forEach((value) => {
          args.inputUrls.push(value);
        });
      continue;
    }
    if (arg === '--max-pages') {
      args.maxPages = Number.parseInt(argv[++i] ?? `${args.maxPages}`, 10);
      continue;
    }
    if (arg === '--max-depth') {
      args.maxDepth = Number.parseInt(argv[++i] ?? `${args.maxDepth}`, 10);
      continue;
    }
    if (arg === '--max-chars') {
      args.maxChars = Number.parseInt(argv[++i] ?? `${args.maxChars}`, 10);
      continue;
    }
    if (arg === '--per-page') {
      args.perPage = Number.parseInt(argv[++i] ?? `${args.perPage}`, 10);
      continue;
    }
    if (arg === '--delay-ms') {
      args.delayMs = Number.parseInt(argv[++i] ?? `${args.delayMs}`, 10);
      continue;
    }
    if (arg === '--timeout-ms') {
      args.requestTimeoutMs = Number.parseInt(argv[++i] ?? `${args.requestTimeoutMs}`, 10);
      continue;
    }
    if (arg === '--comment-pages') {
      args.commentPages = Number.parseInt(argv[++i] ?? `${args.commentPages}`, 10);
      continue;
    }
    if (arg === '--comment-retries') {
      args.commentRetries = Number.parseInt(argv[++i] ?? `${args.commentRetries}`, 10);
      continue;
    }
    if (arg === '--comment-retry-delay-ms') {
      args.commentRetryDelayMs = Number.parseInt(argv[++i] ?? `${args.commentRetryDelayMs}`, 10);
      continue;
    }
    if (arg === '--comments-per-page') {
      args.commentsPerPage = Number.parseInt(argv[++i] ?? `${args.commentsPerPage}`, 10);
      continue;
    }
    if (arg === '--comment-sort') {
      args.commentSort = argv[++i] ?? args.commentSort;
      continue;
    }
    if (arg === '--mode') {
      args.mode = (argv[++i] ?? args.mode).toLowerCase();
      continue;
    }
    if (arg === '--ua') {
      args.userAgent = argv[++i] ?? args.userAgent;
      continue;
    }
    if (arg === '--url-file') {
      const file = argv[++i] ?? '';
      if (file) {
        args.urlFiles.push(file);
      }
      continue;
    }
    if (arg === '--only-comments') {
      args.onlyComments = true;
      continue;
    }
    if (arg === '--allow') {
      args.allowedDomains = (argv[++i] ?? '').split(',').map((value) => value.trim()).filter(Boolean);
      continue;
    }
    if (arg === '--include-subdomain') {
      args.includeSubdomain = true;
      continue;
    }
    if (arg === '--out') {
      args.outputDir = argv[++i] ?? args.outputDir;
      continue;
    }
    if (arg === '--help' || arg === '-h') {
      args.help = true;
      continue;
    }
    if (arg === '--no-comments') {
      args.grabComments = false;
      continue;
    }
    if (arg === '--no-dedupe-comments') {
      args.dedupeComments = false;
      continue;
    }
    if (arg === '--no-deepseek') {
      args.useDeepSeekFallback = false;
      continue;
    }
    if (arg === '--data-dir') {
      args.dataDir = argv[++i] || args.dataDir;
      continue;
    }
    if (arg === '--save') {
      args.save = true;
      continue;
    }
    if (!arg.startsWith('--') && !args.query) {
      args.query = arg;
      continue;
    }

    throw new Error(`Unsupported argument: ${arg}`);
  }

  if (args.query) {
    args.query = args.query.trim();
  }

  if (!args.help) {
    if (!args.query && args.inputUrls.length === 0 && args.urlFiles.length === 0) {
      throw new Error('Please provide query or urls, e.g. --query "AI news" or --url "https://..."');
    }
    if (!['default', 'bilibili-comment', 'universal', 'hybrid'].includes(args.mode)) {
      throw new Error('--mode should be one of: default / bilibili-comment / universal / hybrid');
    }
    if (!Number.isFinite(args.maxPages) || args.maxPages <= 0) {
      throw new Error('--max-pages must be a number > 0');
    }
    if (!Number.isFinite(args.maxDepth) || args.maxDepth < 0) {
      throw new Error('--max-depth must be a number >= 0');
    }
    if (!Number.isFinite(args.maxChars) || args.maxChars < 50) {
      throw new Error('--max-chars must be a number >= 50');
    }
    if (!Number.isFinite(args.delayMs) || args.delayMs < 0) {
      throw new Error('--delay-ms must be a number >= 0');
    }
    if (!Number.isFinite(args.requestTimeoutMs) || args.requestTimeoutMs <= 0) {
      throw new Error('--timeout-ms must be a number > 0');
    }
    if (!Number.isFinite(args.commentRetries) || args.commentRetries < 0) {
      throw new Error('--comment-retries must be a number >= 0');
    }
    if (!Number.isFinite(args.commentRetryDelayMs) || args.commentRetryDelayMs < 0) {
      throw new Error('--comment-retry-delay-ms must be a number >= 0');
    }
    if (!Number.isFinite(args.commentPages) || args.commentPages < 0) {
      throw new Error('--comment-pages must be a number >= 0');
    }
    if (!Number.isFinite(args.commentsPerPage) || args.commentsPerPage <= 0) {
      throw new Error('--comments-per-page must be a number > 0');
    }
    if (!['0', '1', '2'].includes(String(args.commentSort))) {
      throw new Error('--comment-sort supports 0/1/2');
    }
  }

  return args;
}

function printUsage() {
  const usage = [
    'OpenCrawler Usage:',
    '  node src/cli/main.mjs --query "openclaw" --max-pages 20 --max-depth 1',
    '',
    'Run API server:',
    '  node src/cli/main.mjs serve --host 127.0.0.1 --port 8787',
    '',
    'Tool service:',
    '  node src/cli/main.mjs tools',
    '  node src/cli/main.mjs invoke opencrawler.run --input-json \'{"urls":["https://example.com"],"maxPages":1}\'',
    '',
    'Platform batch mock flow:',
    '  node src/cli/main.mjs platform-batch --platform bilibili --keyword AI --tasks search,detail,comments --save',
    '  node src/cli/main.mjs platform-batch-export --batch-id <batch_id>',
    '  node src/cli/main.mjs platform-batch-replay --batch-id <batch_id> --snapshot bilibili_mock_basic',
    '',
    'Agent runtime:',
    '  node src/cli/main.mjs agent "帮我抓这个B站视频评论 https://www.bilibili.com/video/BVxxxx"',
    'Options:',
    '  --query                 keyword query, e.g. --query "openclaw" --url "https://..."',
    '  --url                   one or more seed urls (comma separated)',
    '  --url-file              read seed urls from a text file',
    '  --max-pages             max crawl pages, default 20',
    '  --max-depth             crawl depth, default 1',
    '  --max-chars             max text output chars, default 12000',
    '  --per-page              seed pages per search query, default 5',
    '  --delay-ms              delay between requests, default 450ms',
    '  --timeout-ms            request timeout, default 20000ms',
    '  --ua                    custom User-Agent',
    '  --allow                 allowed domains only (comma-separated)',
    '  --include-subdomain     allow subdomain matches on allow filter',
    '  --out                   output dir, default crawl_output',
    '  --mode                  default / universal / hybrid; bilibili-comment only',
    '  --only-comments         comments only, no content extraction',
    '  --no-comments           disable comment extraction',
    '  --no-dedupe-comments    disable comment dedupe',
    '  --comment-pages         max comment pages per target, default 6',
    '  --comments-per-page     comments per page, default 20',
    '  --comment-sort          0=hot, 1=new, 2=top',
    '  --comment-retries        comment request retries, default 3',
    '  --comment-retry-delay-ms comment request retry delay, default 800ms',
    '  --no-deepseek           disable DeepSeek repair for generic extraction',
    '  --data-dir              run storage directory, default data',
    '  --job-concurrency       async job runner concurrency, default 1',
    '  --job-memory-limit      async job runner max in-memory jobs, default 200',
    '  --save                  save crawl result to local data storage',
    '',
    'Examples:',
    '  node src/cli/main.mjs --url "https://www.bilibili.com/video/BV1..." --comment-pages 10',
    '  node src/cli/main.mjs --url "https://www.reddit.com/r/news/comments/..."',
    '  node src/cli/main.mjs --url "https://m.weibo.cn/detail/..."',
  ];
  console.log(usage.join('\n'));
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

  return adapter.extractComments(sourceUrl, args, { dedupeComments });
}

async function run() {
  const rawArgs = process.argv.slice(2);
  if (rawArgs[0] === 'serve') {
    await runServe(rawArgs.slice(1));
    return;
  }
  if (rawArgs[0] === 'tools') {
    printTools();
    return;
  }
  if (rawArgs[0] === 'invoke') {
    await runInvoke(rawArgs.slice(1));
    return;
  }
  if (rawArgs[0] === 'agent') {
    await runAgentCommand(rawArgs.slice(1));
    return;
  }
  if (rawArgs[0] === 'platform-batch') {
    await runPlatformBatchCommand(rawArgs.slice(1));
    return;
  }
  if (rawArgs[0] === 'platform-batch-export') {
    await runPlatformBatchExportCommand(rawArgs.slice(1));
    return;
  }
  if (rawArgs[0] === 'platform-batch-replay') {
    await runPlatformBatchReplayCommand(rawArgs.slice(1));
    return;
  }

  const args = parseArgs(rawArgs);
  if (args.help) {
    printUsage();
    return;
  }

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
      searchBase: DUCKDUCKGO_SEARCH_BASE,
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

  if (initItems.length === 0) {
    console.log('No URLs found in seeds, provide --query or --url / --url-file');
    return;
  }

  const queue = [...initItems];
  const seen = new Set();
  const results = [];
  const shouldScrapeContent = !isContentOnlyDisabled(args);
  const startedAt = new Date().toISOString();
  const usedAdapterIds = new Set();

  while (queue.length > 0 && results.length < args.maxPages) {
    const job = queue.shift();
    if (seen.has(job.url)) {
      continue;
    }
    seen.add(job.url);
    console.log(`[crawling] ${job.url}`);

    try {
      const sourceUrl = job.url;
      let record = null;

      if (shouldScrapeContent) {
        const adapter = findAdapter(sourceUrl);
        if (adapter?.id) {
          usedAdapterIds.add(adapter.id);
        }
        const extracted = await extractByAdapter(sourceUrl, args, universalCatalog, touchedSkeletons, {
          signatureStore,
          touchedSignatures,
          signatureStorePath,
          signatureKey: signatureStore ? getSignatureKey(sourceUrl) : null,
        });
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

      const commentPack = await appendComments(sourceUrl, args);
      if (commentPack) {
        record.comments = commentPack;
      }
      results.push(record);

      if (!shouldScrapeContent) {
        continue;
      }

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
      results.push(buildErrorRecord(job.url, job, error?.message || String(error)));
    }

    await wait(args.delayMs);
  }

  if (isUniversalMode && universalCatalog && touchedSkeletons && touchedSkeletons.size > 0) {
    await saveUniversalSkeletonCatalog(universalCatalog, path.resolve(process.env.UNIVERSAL_SKELETON_FILE ?? 'universal-skeletons.json'));
  }
  if (isUniversalMode && signatureStore && touchedSignatures && touchedSignatures.size > 0) {
    await saveSignatureStore(signatureStorePath, signatureStore);
  }

  const finishedAt = new Date().toISOString();
  const total = results.length;
  const succeeded = results.filter((item) => item && !item.error).length;
  const failed = results.filter((item) => item?.error).length;
  const skipped = results.filter((item) => item?.skipped).length;
  const summary = {
    query: args.query,
    mode: args.mode,
    onlyComments: args.onlyComments,
    startedAt,
    maxPages: args.maxPages,
    maxDepth: args.maxDepth,
    finishedAt,
    durationMs: Math.max(0, new Date(finishedAt).getTime() - new Date(startedAt).getTime()),
    total,
    succeeded,
    failed,
    skipped,
    adapters: [...usedAdapterIds],
    items: results,
  };
  if (args.save) {
    const storage = createLocalStore({ dataDir: args.dataDir });
    const { runId } = await storage.saveRun(summary);
    summary.runId = runId;
  }

  const output = await buildRunOutputs({
    query: args.query,
    outputDir: args.outputDir,
    startedAt: summary.startedAt,
    payload: summary,
  });
  if (args.save && summary.runId) {
    console.log(`Saved run: ${summary.runId}`);
  }
  console.log(`Done. Results written to:\n${output.jsonPath}\n${output.mdPath}`);
}

run().catch((error) => {
  console.error(`Run failed: ${error?.message || error}`);
  process.exitCode = 1;
});
