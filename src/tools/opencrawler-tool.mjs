import { access, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { normalizeArticleForExport, normalizeRawItemForExport, normalizeSentigraphRecord, flattenComments } from '../export/normalizers.mjs';
import { isValidRunId } from '../storage/run-id.mjs';
import { writeJsonl } from '../storage/jsonl.mjs';

const TOOL_SAFETY = Object.freeze({
  publicWebOnly: true,
  noLogin: true,
  noCaptchaBypass: true,
  noProxyRotation: true,
  noPrivateNetworkAccess: true,
  requiresApproval: false,
});

const crawlProperties = {
  urls: { type: 'array', items: { type: 'string' }, default: [] },
  query: { type: 'string', default: '' },
  maxPages: { type: 'number', minimum: 1, maximum: 50, default: 5 },
  maxDepth: { type: 'number', minimum: 0, maximum: 3, default: 1 },
  scrapeContent: { type: 'boolean', default: true },
  grabComments: { type: 'boolean', default: true },
  onlyComments: { type: 'boolean', default: false },
  allowedDomains: { type: 'array', items: { type: 'string' }, default: [] },
  includeSubdomain: { type: 'boolean', default: false },
  delayMs: { type: 'number', minimum: 0, maximum: 10000, default: 500 },
  useRobots: { type: 'boolean', default: false },
  useTemplateRepair: { type: 'boolean', default: false },
  save: { type: 'boolean', default: false },
  exportSentigraph: { type: 'boolean', default: false },
  commentPages: { type: 'number', minimum: 0, maximum: 50, default: 6 },
  commentsPerPage: { type: 'number', minimum: 1, maximum: 200, default: 20 },
  commentSort: { type: 'string', enum: ['0', '1', '2'], default: '2' },
};

function nowIso() {
  return new Date().toISOString();
}

function normalizeStrings(values) {
  return Array.isArray(values)
    ? values.filter((value) => typeof value === 'string').map((value) => value.trim()).filter(Boolean)
    : [];
}

function normalizeCrawlToolInput(input = {}) {
  const urls = normalizeStrings(input.urls);
  const query = typeof input.query === 'string' ? input.query.trim() : '';
  if (!urls.length && !query) {
    throw new Error('At least one of "urls" or "query" must be provided.');
  }

  return {
    urls,
    inputUrls: urls,
    query,
    maxPages: input.maxPages,
    maxDepth: input.maxDepth,
    delayMs: input.delayMs,
    scrapeContent: input.scrapeContent,
    grabComments: input.grabComments,
    onlyComments: input.onlyComments,
    allowedDomains: normalizeStrings(input.allowedDomains),
    includeSubdomain: input.includeSubdomain,
    useRobots: input.useRobots,
    useTemplateRepair: input.useTemplateRepair,
    useDeepSeekFallback: input.useTemplateRepair,
    save: input.save,
    commentPages: input.commentPages,
    commentsPerPage: input.commentsPerPage,
    commentSort: input.commentSort,
  };
}

function summarizeResult(result = {}) {
  const items = Array.isArray(result.items) ? result.items : [];
  return {
    runId: typeof result.runId === 'string' ? result.runId : '',
    total: Number.isFinite(Number(result.total)) ? Number(result.total) : items.length,
    succeeded: Number.isFinite(Number(result.succeeded)) ? Number(result.succeeded) : items.filter((item) => item && !item.error).length,
    failed: Number.isFinite(Number(result.failed)) ? Number(result.failed) : items.filter((item) => item?.error).length,
    skipped: Number.isFinite(Number(result.skipped)) ? Number(result.skipped) : items.filter((item) => item?.skipped).length,
    durationMs: Number.isFinite(Number(result.durationMs)) ? Number(result.durationMs) : 0,
  };
}

function extractSavedRunResult(savedRun) {
  if (!savedRun) {
    return null;
  }
  if (savedRun.result && typeof savedRun.result === 'object') {
    return savedRun.result;
  }
  return savedRun;
}

function collectSentigraphRecords(result = {}, runId) {
  const items = Array.isArray(result.items) ? result.items : [];
  const records = [];

  items.forEach((item, index) => {
    const source = item?.source || item?.engine || item?.adapterId || 'opencrawler';
    const raw = normalizeRawItemForExport(item, {
      runId,
      itemIndex: index,
      source,
      adapterId: item?.adapterId || source,
    });
    const article = normalizeArticleForExport(item, {
      runId,
      itemId: raw.itemId,
      source,
    });
    const articleRecord = normalizeSentigraphRecord(article, {
      runId,
      itemId: raw.itemId,
      source,
      platform: source,
      url: raw.url,
    });
    if (articleRecord) {
      records.push(articleRecord);
    }

    const commentPack = Array.isArray(item?.comments) ? { comments: item.comments } : item?.comments;
    const comments = commentPack ? flattenComments(commentPack, {
      runId,
      itemId: raw.itemId,
      source,
      platform: source,
      url: raw.url,
    }) : [];

    for (const comment of comments) {
      const commentRecord = normalizeSentigraphRecord(comment, {
        runId,
        itemId: raw.itemId,
        source,
        platform: source,
        url: raw.url,
      });
      if (commentRecord) {
        records.push(commentRecord);
      }
    }
  });

  return records;
}

export async function exportSentigraphRun(result, options = {}) {
  const runId = String(options.runId || result?.runId || '').trim();
  if (!isValidRunId(runId)) {
    throw new Error('Valid runId is required for Sentigraph export.');
  }

  const baseDir = path.resolve(options.exportDir || process.env.OPENCRAWLER_EXPORT_DIR || 'exports');
  const outputDir = path.join(baseDir, runId);
  const sentigraphPath = path.join(outputDir, 'sentigraph_input.jsonl');
  const summaryPath = path.join(outputDir, 'export_summary.json');

  if (!options.overwrite) {
    try {
      await access(sentigraphPath);
      throw new Error(`Export already exists for runId ${runId}.`);
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        throw error;
      }
    }
  }

  const records = collectSentigraphRecords(result, runId);
  const summary = {
    ok: true,
    runId,
    outputDir,
    files: {
      sentigraph: sentigraphPath,
      summary: summaryPath,
    },
    counts: {
      sentigraph: records.length,
    },
    exportedAt: nowIso(),
  };

  await mkdir(outputDir, { recursive: true });
  await writeJsonl(sentigraphPath, records);
  await writeFile(summaryPath, JSON.stringify(summary, null, 2), 'utf8');
  return summary;
}

async function invokeExporter(result, options, context) {
  const exporter = context?.exporter || exportSentigraphRun;
  return exporter(result, options, context);
}

export const opencrawlerRunTool = {
  manifest: {
    name: 'opencrawler.run',
    title: 'Run OpenCrawler',
    description: 'Run a small synchronous crawl and return the crawl result summary.',
    version: '1.0.0',
    inputSchema: {
      type: 'object',
      properties: crawlProperties,
      additionalProperties: false,
    },
    outputSchema: { type: 'object' },
    safety: TOOL_SAFETY,
    examples: [
      {
        urls: ['https://example.com'],
        maxPages: 1,
        maxDepth: 0,
        scrapeContent: true,
        grabComments: false,
      },
    ],
  },
  async invoke(input, context = {}) {
    if (typeof context.runner !== 'function') {
      throw new Error('OpenCrawler runner is not configured.');
    }
    const crawlInput = normalizeCrawlToolInput(input);
    const storage = crawlInput.save ? context.storage : null;
    const result = await context.runner(crawlInput, {
      logger: context.logger,
      writeOutput: false,
      ...(storage ? { storage } : {}),
      ...(context.signal ? { signal: context.signal } : {}),
    });
    const summary = summarizeResult(result);
    let exportResult = null;
    if (input.exportSentigraph) {
      exportResult = await invokeExporter(result, {
        runId: summary.runId,
        overwrite: false,
        exportDir: context.exportDir,
      }, context);
    }
    return {
      summary,
      runId: summary.runId || null,
      export: exportResult,
      result,
    };
  },
};

export const opencrawlerSubmitJobTool = {
  manifest: {
    name: 'opencrawler.submit_job',
    title: 'Submit OpenCrawler Job',
    description: 'Submit an asynchronous crawl job and return the queued job status.',
    version: '1.0.0',
    inputSchema: {
      type: 'object',
      properties: crawlProperties,
      additionalProperties: false,
    },
    outputSchema: { type: 'object' },
    safety: TOOL_SAFETY,
    examples: [
      {
        urls: ['https://example.com'],
        maxPages: 5,
        save: true,
      },
    ],
  },
  async invoke(input, context = {}) {
    if (!context.jobRunner || typeof context.jobRunner.submitJob !== 'function') {
      throw new Error('OpenCrawler job runner is not configured.');
    }
    const job = await context.jobRunner.submitJob(normalizeCrawlToolInput(input));
    return {
      jobId: job.jobId,
      status: job.status,
      job,
    };
  },
};

export const opencrawlerGetJobTool = {
  manifest: {
    name: 'opencrawler.get_job',
    title: 'Get OpenCrawler Job',
    description: 'Get an asynchronous crawl job status by jobId.',
    version: '1.0.0',
    inputSchema: {
      type: 'object',
      required: ['jobId'],
      properties: {
        jobId: { type: 'string' },
      },
      additionalProperties: false,
    },
    outputSchema: { type: 'object' },
    safety: TOOL_SAFETY,
    examples: [
      {
        jobId: 'job-20260515-213045-a1b2c3',
      },
    ],
  },
  async invoke(input, context = {}) {
    if (!context.jobRunner || typeof context.jobRunner.getJob !== 'function') {
      throw new Error('OpenCrawler job runner is not configured.');
    }
    const job = context.jobRunner.getJob(input.jobId);
    return {
      found: Boolean(job),
      job: job || null,
    };
  },
};

export const opencrawlerGetResultTool = {
  manifest: {
    name: 'opencrawler.get_result',
    title: 'Get OpenCrawler Result',
    description: 'Load a saved crawl result by runId.',
    version: '1.0.0',
    inputSchema: {
      type: 'object',
      required: ['runId'],
      properties: {
        runId: { type: 'string' },
      },
      additionalProperties: false,
    },
    outputSchema: { type: 'object' },
    safety: TOOL_SAFETY,
    examples: [
      {
        runId: '20260515-213045-a1b2c3',
      },
    ],
  },
  async invoke(input, context = {}) {
    if (!context.storage || typeof context.storage.getRun !== 'function') {
      throw new Error('OpenCrawler storage is not configured.');
    }
    const run = await context.storage.getRun(input.runId);
    return {
      found: Boolean(run),
      run: run || null,
    };
  },
};

export const opencrawlerExportSentigraphTool = {
  manifest: {
    name: 'opencrawler.export_sentigraph',
    title: 'Export OpenCrawler Sentigraph',
    description: 'Export a saved run to sentigraph_input.jsonl.',
    version: '1.0.0',
    inputSchema: {
      type: 'object',
      required: ['runId'],
      properties: {
        runId: { type: 'string' },
        overwrite: { type: 'boolean', default: false },
      },
      additionalProperties: false,
    },
    outputSchema: { type: 'object' },
    safety: TOOL_SAFETY,
    examples: [
      {
        runId: '20260515-213045-a1b2c3',
        overwrite: true,
      },
    ],
  },
  async invoke(input, context = {}) {
    if (!context.storage || typeof context.storage.getRun !== 'function') {
      throw new Error('OpenCrawler storage is not configured.');
    }
    const savedRun = await context.storage.getRun(input.runId);
    if (!savedRun) {
      throw new Error(`Saved run not found: ${input.runId}`);
    }
    const result = extractSavedRunResult(savedRun);
    const exportResult = await invokeExporter(result, {
      runId: input.runId,
      overwrite: input.overwrite,
      exportDir: context.exportDir,
    }, context);
    return {
      runId: input.runId,
      export: exportResult,
    };
  },
};
