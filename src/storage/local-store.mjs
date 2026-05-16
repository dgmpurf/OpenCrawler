import { readdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';

import { createRunId, isValidRunId } from './run-id.mjs';
import { appendJsonl, readJsonl, safeReadJson, safeWriteJson, writeJsonl } from './jsonl.mjs';

function normalizeDataDir(value) {
  return path.resolve(value || process.env.OPENCRAWLER_DATA_DIR || 'data');
}

function buildRunDir(dataDir, runId) {
  return path.join(dataDir, 'runs', runId);
}

function nowIso() {
  return new Date().toISOString();
}

function toSafeNumber(value, fallback = 0) {
  return Number.isFinite(Number(value)) ? Number(value) : fallback;
}

function uniqueStrings(values) {
  const out = new Set();
  for (const value of values || []) {
    if (typeof value === 'string' && value.trim()) {
      out.add(value.trim());
    }
  }
  return [...out];
}

function countResults(items) {
  const list = Array.isArray(items) ? items : [];
  let total = 0;
  let succeeded = 0;
  let failed = 0;
  let skipped = 0;

  for (const item of list) {
    total += 1;
    if (item?.skipped) {
      skipped += 1;
    } else if (item?.error) {
      failed += 1;
    } else {
      succeeded += 1;
    }
  }

  return { total, succeeded, failed, skipped };
}

export function createLocalStore(options = {}) {
  const dataDir = normalizeDataDir(options.dataDir);
  const runsDir = path.join(dataDir, 'runs');

  async function runDir(runId) {
    if (!isValidRunId(runId)) {
      return null;
    }
    return buildRunDir(dataDir, runId);
  }

  async function saveRun(result = {}) {
    const countsFromItems = countResults(Array.isArray(result.items) ? result.items : []);
    const runId = isValidRunId(result.runId) ? result.runId : createRunId();
    const resolvedRunDir = await runDir(runId);
    if (!resolvedRunDir) {
      throw new Error('Invalid runId.');
    }

    const startedAt = typeof result.startedAt === 'string' ? result.startedAt : nowIso();
    const finishedAt = typeof result.finishedAt === 'string' ? result.finishedAt : nowIso();
    const items = Array.isArray(result.items) ? result.items : [];
    const createdAt = typeof result.createdAt === 'string' ? result.createdAt : nowIso();
    const durationMs = toSafeNumber(
      result.durationMs,
      Math.max(0, new Date(finishedAt).getTime() - new Date(startedAt).getTime()),
    );

    const metadata = {
      runId,
      query: typeof result.query === 'string' ? result.query : '',
      startedAt,
      finishedAt,
      durationMs,
      total: toSafeNumber(result.total, countsFromItems.total),
      succeeded: toSafeNumber(result.succeeded, countsFromItems.succeeded),
      failed: toSafeNumber(result.failed, countsFromItems.failed),
      skipped: toSafeNumber(result.skipped, countsFromItems.skipped),
      adapters: uniqueStrings(result.adapters),
      createdAt,
    };

    await safeWriteJson(path.join(runsDir, '.keep'), { createdAt: nowIso() });
    await safeWriteJson(path.join(resolvedRunDir, 'result.json'), {
      ...result,
      runId,
      startedAt,
      finishedAt,
    });
    await writeJsonl(path.join(resolvedRunDir, 'items.jsonl'), items);
    await writeJsonl(
      path.join(resolvedRunDir, 'errors.jsonl'),
      items.filter((item) => item && item.error),
    );
    await writeJsonl(path.join(resolvedRunDir, 'events.jsonl'), []);
    await safeWriteJson(path.join(resolvedRunDir, 'metadata.json'), metadata);

    return { runId, metadata };
  }

  async function getRun(runId) {
    const resolvedRunDir = await runDir(runId);
    if (!resolvedRunDir) {
      return null;
    }

    const metadata = await safeReadJson(path.join(resolvedRunDir, 'metadata.json'), null);
    if (!metadata) {
      return null;
    }

    return {
      runId,
      metadata,
      result: await safeReadJson(path.join(resolvedRunDir, 'result.json'), null),
      items: await readJsonl(path.join(resolvedRunDir, 'items.jsonl')),
      errors: await readJsonl(path.join(resolvedRunDir, 'errors.jsonl')),
      events: await readJsonl(path.join(resolvedRunDir, 'events.jsonl')),
    };
  }

  async function listRuns(options = {}) {
    const limit = Math.max(1, Number(options.limit) || 20);
    let runs = [];

    try {
      const dirEntries = await readdir(runsDir, { withFileTypes: true });
      for (const dirEntry of dirEntries) {
        if (!dirEntry.isDirectory() || !isValidRunId(dirEntry.name)) {
          continue;
        }

        const run = await getRun(dirEntry.name);
        if (run?.metadata) {
          runs.push(run.metadata);
        }
      }
    } catch (error) {
      if (error?.code === 'ENOENT') {
        return [];
      }
      throw error;
    }

    runs = runs
      .filter((entry) => entry && typeof entry.createdAt === 'string')
      .sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime());

    return runs.slice(0, limit);
  }

  async function deleteRun(runId) {
    const resolvedRunDir = await runDir(runId);
    if (!resolvedRunDir) {
      return false;
    }
    try {
      const directory = await stat(resolvedRunDir);
      if (!directory.isDirectory()) {
        return false;
      }
    } catch (error) {
      if (error?.code === 'ENOENT') {
        return false;
      }
      throw error;
    }
    await rm(resolvedRunDir, { recursive: true, force: true });
    return true;
  }

  async function appendRunEvent(runId, event) {
    const resolvedRunDir = await runDir(runId);
    if (!resolvedRunDir) {
      return false;
    }
    await appendJsonl(path.join(resolvedRunDir, 'events.jsonl'), {
      ...event,
      at: typeof event?.at === 'string' ? event.at : nowIso(),
    });
    return true;
  }

  return {
    dataDir,
    runsDir,
    saveRun,
    getRun,
    listRuns,
    deleteRun,
    appendRunEvent,
  };
}
