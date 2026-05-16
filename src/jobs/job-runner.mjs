import { createJobId, isValidJobId } from './job-id.mjs';
import { createInMemoryQueue } from './in-memory-queue.mjs';
import { isTerminalJobStatus } from './job-status.mjs';

const DEFAULT_NOW = () => new Date().toISOString();
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function normalizeProgress(overrides = {}) {
  return {
    totalDiscovered: 0,
    processed: 0,
    succeeded: 0,
    failed: 0,
    skipped: 0,
    currentUrl: '',
    lastUpdatedAt: DEFAULT_NOW(),
    ...overrides,
  };
}

function summarizeJobError(error) {
  if (!error) {
    return '';
  }
  if (typeof error === 'string') {
    return error;
  }
  if (typeof error.message === 'string') {
    return error.message;
  }
  return String(error);
}

export function createJobRunner(options = {}) {
  const runner = typeof options.runner === 'function' ? options.runner : null;
  const storage = options.storage || null;
  const logger = options.logger || console;
  const maxConcurrency = Math.max(1, Number.parseInt(options.maxConcurrency || '1', 10) || 1);
  const maxJobsInMemory = Math.max(1, Number.parseInt(options.maxJobsInMemory || '200', 10) || 200);
  const now = typeof options.now === 'function' ? options.now : DEFAULT_NOW;

  if (!runner) {
    throw new Error('Job runner requires a crawl runner function.');
  }

  const queue = createInMemoryQueue();
  const active = new Map();
  const jobs = new Map();
  let isStarted = false;
  let shouldStop = false;
  let loopPromise = null;

  function optionsSummaryFromCrawlOptions(crawlOptions) {
    if (!crawlOptions || typeof crawlOptions !== 'object') {
      return {};
    }
    return {
      urls: Array.isArray(crawlOptions.urls) ? [...crawlOptions.urls] : [],
      query: typeof crawlOptions.query === 'string' ? crawlOptions.query : '',
      maxPages: Number.isFinite(Number(crawlOptions.maxPages)) ? Number(crawlOptions.maxPages) : 1,
      maxDepth: Number.isFinite(Number(crawlOptions.maxDepth)) ? Number(crawlOptions.maxDepth) : 0,
      scrapeContent: crawlOptions.scrapeContent !== false,
      grabComments: crawlOptions.grabComments !== false,
    };
  }

  function createQueuedJob(crawlOptions, runId) {
    const normalized = optionsSummaryFromCrawlOptions(crawlOptions);
    return {
      jobId: createJobId(),
      runId: runId || '',
      status: 'queued',
      submittedAt: now(),
      startedAt: '',
      finishedAt: '',
      durationMs: 0,
      optionsSummary: normalized,
      progress: normalizeProgress({
        totalDiscovered: normalized.maxPages || 0,
      }),
      result: null,
      error: '',
      cancelled: false,
      crawlOptions: crawlOptions && typeof crawlOptions === 'object' ? { ...crawlOptions } : {},
    };
  }

  function updateProgress(job, overrides = {}) {
    job.progress = normalizeProgress({ ...job.progress, ...overrides });
    job.progress.lastUpdatedAt = now();
  }

  function normalizeProgressFromResult(job, result) {
    const total = Number.isFinite(Number(result?.total)) ? Number(result.total) : (Array.isArray(result?.items) ? result.items.length : job.progress.totalDiscovered);
    const succeeded = Number.isFinite(Number(result?.succeeded)) ? Number(result.succeeded) : 0;
    const failed = Number.isFinite(Number(result?.failed)) ? Number(result.failed) : 0;
    const skipped = Number.isFinite(Number(result?.skipped)) ? Number(result.skipped) : 0;
    return {
      totalDiscovered: total,
      processed: succeeded + failed + skipped,
      succeeded,
      failed,
      skipped,
      currentUrl: '',
    };
  }

  async function runSingleJob(job) {
    if (!isValidJobId(job.jobId)) {
      return;
    }
    job.status = 'running';
    job.startedAt = now();
    job.cancelled = false;
    updateProgress(job, {
      lastUpdatedAt: job.startedAt,
    });

    const abortController = new AbortController();
    const context = {
      logger,
      writeOutput: false,
    };
    const shouldSave = job.crawlOptions?.save === true && storage;
    if (shouldSave) {
      context.storage = storage;
    }
    if (job.crawlOptions?.signal) {
      // No override: caller-provided signal intentionally wins.
      context.signal = job.crawlOptions.signal;
    } else {
      context.signal = abortController.signal;
    }

    active.set(job.jobId, {
      abortController,
      job,
    });
    try {
      const result = await runner(job.crawlOptions, context);
      job.result = result;
      job.status =
        job.cancelled || result?.cancelled || context.signal?.aborted ? 'cancelled' : 'succeeded';
      job.progress = normalizeProgress({
        ...job.progress,
        ...normalizeProgressFromResult(job, result),
        currentUrl: '',
      });
      job.error = result?.error || '';
    } catch (error) {
      if (error?.code === 'CANCELLED' || error?.name === 'AbortError' || context.signal?.aborted) {
        job.status = 'cancelled';
      } else {
        job.status = 'failed';
        job.error = summarizeJobError(error);
      }
    } finally {
      if (!isTerminalJobStatus(job.status)) {
        job.status = 'failed';
      }
      job.finishedAt = now();
      job.durationMs = Math.max(0, new Date(job.finishedAt).getTime() - new Date(job.startedAt).getTime());
      updateProgress(job, {});
      active.delete(job.jobId);
    }
  }

  async function loop() {
    if (!isStarted || shouldStop) {
      return;
    }
    await wait(0);

    const activeCount = active.size;
    if (activeCount >= maxConcurrency) {
      await wait(50);
      loopPromise = runLoop();
      return;
    }

    const nextJob = queue.dequeue();
    if (!nextJob) {
      if (active.size > 0) {
        await wait(50);
        loopPromise = runLoop();
      } else {
        isStarted = false;
        loopPromise = null;
      }
      return;
    }
    if (isTerminalJobStatus(nextJob.status)) {
      loopPromise = runLoop();
      return;
    }

    if (active.size >= maxConcurrency) {
      queue.enqueue(nextJob);
      await wait(10);
      loopPromise = runLoop();
      return;
    }

    runSingleJob(nextJob).catch((error) => {
      logger?.error?.(`job execution failed: ${error?.message || error}`);
    });

    loopPromise = runLoop();
  }

  function runLoop() {
    return loop();
  }

  function submitJob(crawlOptions = {}) {
    if (!crawlOptions || typeof crawlOptions !== 'object') {
      throw new Error('crawlOptions must be an object.');
    }
    if (jobs.size >= maxJobsInMemory) {
      throw new Error('Too many jobs in memory.');
    }

    const job = createQueuedJob(crawlOptions);
    if (queue.size() >= maxJobsInMemory) {
      throw new Error('Too many jobs in memory.');
    }

    jobs.set(job.jobId, job);
    queue.enqueue(job);
    if (!isStarted) {
      start();
    }
    return { ...job };
  }

  function getJob(jobId) {
    const job = jobs.get(String(jobId || ''));
    if (!job) {
      return null;
    }
    return {
      ...job,
      crawlOptions: undefined,
      signal: undefined,
    };
  }

  function listJobs(options = {}) {
    const limit = Math.max(1, Number(options.limit) || 20);
    const statusFilter = typeof options.status === 'string' ? options.status.toLowerCase() : '';
    const allJobs = [...jobs.values()]
      .map((job) => ({
        ...job,
        crawlOptions: undefined,
        signal: undefined,
      }))
      .sort((left, right) => new Date(right.submittedAt).getTime() - new Date(left.submittedAt).getTime())
      .filter((entry) => (!statusFilter || entry.status === statusFilter));
    return allJobs.slice(0, limit);
  }

  function cancelJob(jobId) {
    const id = String(jobId || '');
    const job = jobs.get(id);
    if (!job) {
      return null;
    }
    if (isTerminalJobStatus(job.status)) {
      return getJob(id);
    }

    const removed = queue.remove(id);
    if (removed || job.status === 'queued') {
      job.status = 'cancelled';
      job.cancelled = true;
      job.error = 'Job cancelled by user.';
      job.finishedAt = now();
      job.durationMs = Math.max(0, new Date(job.finishedAt).getTime() - new Date(job.startedAt || job.submittedAt).getTime());
      updateProgress(job, {});
      return getJob(id);
    }

    const entry = active.get(id);
    if (entry?.abortController) {
      entry.abortController.abort('cancel');
      job.cancelled = true;
      job.error = 'Job cancelled by user.';
      if (job.status === 'running') {
        job.status = 'running';
      }
      updateProgress(job, {});
    }
    return getJob(id);
  }

  function getJobResult(jobId) {
    const job = jobs.get(String(jobId || ''));
    if (!job || job.status !== 'succeeded') {
      return null;
    }
    return job.result;
  }

  function start() {
    if (isStarted) {
      return;
    }
    if (shouldStop) {
      shouldStop = false;
    }
    isStarted = true;
    loopPromise = runLoop();
  }

  async function stop() {
    shouldStop = true;
    await loopPromise;
    isStarted = false;
    return true;
  }

  return {
    submitJob,
    getJob,
    listJobs,
    cancelJob,
    getJobResult,
    start,
    stop,
    queueSize: () => queue.size(),
    isTerminalJobStatus,
    getJobsInMemory: () => jobs.size,
  };
}
