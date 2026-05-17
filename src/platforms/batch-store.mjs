import { readdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';

import { appendJsonl, readJsonl, safeReadJson, safeWriteJson, writeJsonl } from '../storage/jsonl.mjs';
import { createPlatformBatchId, isValidPlatformBatchId } from './batch-id.mjs';

function nowIso() {
  return new Date().toISOString();
}

function normalizeDataDir(value) {
  return path.resolve(value || process.env.OPENCRAWLER_DATA_DIR || 'data');
}

function toArray(value) {
  return Array.isArray(value) ? value : [];
}

function uniqueStrings(values) {
  return [...new Set(toArray(values).filter((value) => typeof value === 'string' && value.trim()).map((value) => value.trim()))];
}

function countErrors(result = {}) {
  const explicit = toArray(result.errors).length;
  if (explicit > 0) {
    return explicit;
  }
  return [...toArray(result.posts), ...toArray(result.details), ...toArray(result.comments)].filter((entry) => entry?.error).length;
}

function buildBatchDir(dataDir, batchId) {
  return path.join(dataDir, 'platform_batches', batchId);
}

function normalizeMetadata(result = {}, batchId) {
  const startedAt = typeof result.started_at === 'string' ? result.started_at : typeof result.startedAt === 'string' ? result.startedAt : nowIso();
  const finishedAt = typeof result.finished_at === 'string' ? result.finished_at : typeof result.finishedAt === 'string' ? result.finishedAt : nowIso();
  const durationMs = Number.isFinite(Number(result.duration_ms ?? result.durationMs))
    ? Number(result.duration_ms ?? result.durationMs)
    : Math.max(0, new Date(finishedAt).getTime() - new Date(startedAt).getTime());
  const counts = {
    posts: toArray(result.posts).length,
    details: toArray(result.details).length,
    comments: toArray(result.comments).length,
    duplicates_removed: Number(result.counts?.duplicates_removed || result.counts?.duplicatesRemoved || 0),
    errors: countErrors(result),
    ...(result.counts && typeof result.counts === 'object' ? result.counts : {}),
  };

  return {
    batch_id: batchId,
    platform: typeof result.platform === 'string' ? result.platform : '',
    mode: typeof result.mode === 'string' ? result.mode : 'mock',
    tasks: uniqueStrings(result.tasks),
    keyword: typeof result.keyword === 'string' ? result.keyword : '',
    started_at: startedAt,
    finished_at: finishedAt,
    duration_ms: durationMs,
    counts,
    mock: result.mock !== false,
    real_mode_available: result.real_mode_available === true,
    official_api_planned: result.official_api_planned !== false,
    created_at: typeof result.created_at === 'string' ? result.created_at : typeof result.createdAt === 'string' ? result.createdAt : nowIso(),
  };
}

export function createPlatformBatchStore(options = {}) {
  const dataDir = normalizeDataDir(options.dataDir);
  const batchesDir = path.join(dataDir, 'platform_batches');

  function batchDir(batchId) {
    if (!isValidPlatformBatchId(batchId)) {
      return null;
    }
    return buildBatchDir(dataDir, batchId);
  }

  async function saveBatchResult(result = {}) {
    const batchId = isValidPlatformBatchId(result.batch_id || result.batchId)
      ? result.batch_id || result.batchId
      : createPlatformBatchId();
    const resolvedBatchDir = batchDir(batchId);
    if (!resolvedBatchDir) {
      throw new Error('Invalid batch_id.');
    }

    const metadata = normalizeMetadata(result, batchId);
    const normalizedResult = {
      ...result,
      batch_id: batchId,
      metadata: {
        ...(result.metadata && typeof result.metadata === 'object' ? result.metadata : {}),
        storage: {
          saved: true,
          batch_id: batchId,
        },
      },
    };

    await safeWriteJson(path.join(batchesDir, '.keep'), { created_at: nowIso() });
    await safeWriteJson(path.join(resolvedBatchDir, 'metadata.json'), metadata);
    await safeWriteJson(path.join(resolvedBatchDir, 'result.json'), normalizedResult);
    await writeJsonl(path.join(resolvedBatchDir, 'posts.jsonl'), toArray(result.posts));
    await writeJsonl(path.join(resolvedBatchDir, 'details.jsonl'), toArray(result.details));
    await writeJsonl(path.join(resolvedBatchDir, 'comments.jsonl'), toArray(result.comments));
    await writeJsonl(path.join(resolvedBatchDir, 'errors.jsonl'), toArray(result.errors));
    await writeJsonl(path.join(resolvedBatchDir, 'events.jsonl'), toArray(result.events));

    return {
      batch_id: batchId,
      metadata,
      storage_path: resolvedBatchDir,
    };
  }

  async function getBatchResult(batchId) {
    const resolvedBatchDir = batchDir(batchId);
    if (!resolvedBatchDir) {
      return null;
    }
    const metadata = await safeReadJson(path.join(resolvedBatchDir, 'metadata.json'), null);
    if (!metadata) {
      return null;
    }
    return {
      batch_id: batchId,
      metadata,
      result: await safeReadJson(path.join(resolvedBatchDir, 'result.json'), null),
      posts: await readJsonl(path.join(resolvedBatchDir, 'posts.jsonl')),
      details: await readJsonl(path.join(resolvedBatchDir, 'details.jsonl')),
      comments: await readJsonl(path.join(resolvedBatchDir, 'comments.jsonl')),
      errors: await readJsonl(path.join(resolvedBatchDir, 'errors.jsonl')),
      events: await readJsonl(path.join(resolvedBatchDir, 'events.jsonl')),
    };
  }

  async function listBatchResults(options = {}) {
    const limit = Math.max(1, Number(options.limit) || 20);
    let batches = [];
    try {
      const entries = await readdir(batchesDir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isDirectory() || !isValidPlatformBatchId(entry.name)) {
          continue;
        }
        const batch = await getBatchResult(entry.name);
        if (batch?.metadata) {
          batches.push(batch.metadata);
        }
      }
    } catch (error) {
      if (error?.code === 'ENOENT') {
        return [];
      }
      throw error;
    }

    batches = batches
      .filter((entry) => entry && typeof entry.created_at === 'string')
      .sort((left, right) => new Date(right.created_at).getTime() - new Date(left.created_at).getTime());
    return batches.slice(0, limit);
  }

  async function deleteBatchResult(batchId) {
    const resolvedBatchDir = batchDir(batchId);
    if (!resolvedBatchDir) {
      return false;
    }
    try {
      const info = await stat(resolvedBatchDir);
      if (!info.isDirectory()) {
        return false;
      }
    } catch (error) {
      if (error?.code === 'ENOENT') {
        return false;
      }
      throw error;
    }
    await rm(resolvedBatchDir, { recursive: true, force: true });
    return true;
  }

  async function appendBatchEvent(batchId, event = {}) {
    const resolvedBatchDir = batchDir(batchId);
    if (!resolvedBatchDir) {
      return false;
    }
    await appendJsonl(path.join(resolvedBatchDir, 'events.jsonl'), {
      ...event,
      at: typeof event.at === 'string' ? event.at : nowIso(),
    });
    return true;
  }

  return {
    dataDir,
    batchesDir,
    saveBatchResult,
    getBatchResult,
    listBatchResults,
    deleteBatchResult,
    appendBatchEvent,
  };
}

export const create_platform_batch_store = createPlatformBatchStore;

