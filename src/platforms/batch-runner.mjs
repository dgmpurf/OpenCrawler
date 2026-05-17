import { TASK_COMMENTS, TASK_CREATOR, TASK_DETAIL, TASK_SEARCH, normalizeTaskType } from '../adapters/task-types.mjs';
import { routePlatformTask } from '../adapters/task-router.mjs';
import { flattenPlatformComments } from '../adapters/platform-records.mjs';
import { getMockPlatformMetadata, MOCK_PLATFORM_IDS } from '../adapters/platform-mock-utils.mjs';
import { createPlatformBatchStore } from './batch-store.mjs';

const DEFAULT_TASKS = [TASK_SEARCH, TASK_DETAIL, TASK_COMMENTS];
const SUPPORTED_BATCH_TASKS = new Set([TASK_SEARCH, TASK_DETAIL, TASK_COMMENTS, TASK_CREATOR]);
const SUPPORTED_MOCK_BATCH_PLATFORMS = new Set(['bilibili', ...MOCK_PLATFORM_IDS]);

function nowIso() {
  return new Date().toISOString();
}

function normalizePlatform(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function normalizeTasks(value) {
  const source = Array.isArray(value) ? value : DEFAULT_TASKS;
  const out = [];
  for (const item of source) {
    const normalized = normalizeTaskType(item);
    if (normalized && SUPPORTED_BATCH_TASKS.has(normalized) && !out.includes(normalized)) {
      out.push(normalized);
    }
  }
  return out.length ? out : [...DEFAULT_TASKS];
}

function normalizeLimit(value, fallback = 5, max = 20) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }
  return Math.max(1, Math.min(Math.floor(parsed), max));
}

function buildBatchMetadata(result = {}) {
  return {
    ...getMockPlatformMetadata(result.platform),
    mock: result.mode === 'mock',
    mode: result.mode || 'mock',
    real_mode_available: false,
    real_mode_enabled: false,
    official_api_planned: true,
    requires_credentials: false,
    platform: result.platform,
  };
}

async function runTask(input, context) {
  const result = await routePlatformTask(input, context);
  if (!result.ok) {
    return {
      ok: false,
      records: [],
      error: {
        task_type: input.taskType,
        platform: input.platform,
        message: result.error || 'Platform task failed.',
        metadata: result.metadata || {},
      },
    };
  }
  return {
    ok: true,
    records: Array.isArray(result.records) ? result.records : [],
    metadata: result.metadata || {},
  };
}

function flattenComments(records = []) {
  return flattenPlatformComments(records).map((comment) => ({
    ...comment,
    replies: Array.isArray(comment.replies) ? comment.replies : [],
  }));
}

export async function runPlatformBatch(input = {}, context = {}) {
  const startedAt = nowIso();
  const platform = normalizePlatform(input.platform || 'bilibili');
  const mode = normalizePlatform(input.mode || 'mock');
  const tasks = normalizeTasks(input.tasks || input.task_types || input.taskTypes);
  const keyword = typeof input.keyword === 'string' ? input.keyword.trim() : '';
  const limit = normalizeLimit(input.limit, 5, 20);
  const save = input.save === true;

  if (!SUPPORTED_MOCK_BATCH_PLATFORMS.has(platform)) {
    return {
      ok: false,
      error: {
        code: 'PLATFORM_NOT_FOUND',
        message: `Platform batch is not available for: ${platform || 'unknown'}.`,
      },
    };
  }
  if (mode !== 'mock') {
    return {
      ok: false,
      error: {
        code: 'REAL_MODE_DISABLED',
        message: 'Platform real mode is not available. Use mode="mock".',
      },
    };
  }

  const taskContext = {
    adapters: context.adapters,
    mode,
    metadata: {
      mode,
      batch: true,
    },
  };
  const posts = [];
  const details = [];
  const comments = [];
  const creators = [];
  const errors = [];

  if (tasks.includes(TASK_SEARCH)) {
    const search = await runTask(
      {
        platform,
        taskType: TASK_SEARCH,
        keyword,
        limit,
      },
      taskContext,
    );
    if (search.ok) {
      posts.push(...search.records);
    } else {
      errors.push(search.error);
    }
  }

  const detailTargets = posts.length > 0 ? posts : input.id || input.url ? [{ id: input.id || '', url: input.url || '' }] : [];
  if (tasks.includes(TASK_DETAIL)) {
    for (const target of detailTargets) {
      const detail = await runTask(
        {
          platform,
          taskType: TASK_DETAIL,
          id: target.id,
          url: target.url,
        },
        taskContext,
      );
      if (detail.ok) {
        details.push(...detail.records);
      } else {
        errors.push(detail.error);
      }
    }
  }

  if (tasks.includes(TASK_COMMENTS)) {
    const commentTargets = details.length > 0 ? details : detailTargets;
    for (const target of commentTargets) {
      const commentPack = await runTask(
        {
          platform,
          taskType: TASK_COMMENTS,
          id: target.id,
          url: target.url,
          pages: input.pages,
          limit: input.comments_per_post || input.commentsPerPost || input.limit,
          includeNested: input.include_nested !== false && input.includeNested !== false,
        },
        taskContext,
      );
      if (commentPack.ok) {
        comments.push(...flattenComments(commentPack.records));
      } else {
        errors.push(commentPack.error);
      }
    }
  }

  if (tasks.includes(TASK_CREATOR)) {
    const creator = await runTask(
      {
        platform,
        taskType: TASK_CREATOR,
        id: input.creator_id || input.id || '',
        url: input.creator_url || input.url || '',
      },
      taskContext,
    );
    if (creator.ok) {
      creators.push(...creator.records);
    } else {
      errors.push(creator.error);
    }
  }

  const finishedAt = nowIso();
  const result = {
    ok: errors.length === 0,
    platform,
    mode,
    tasks,
    keyword,
    started_at: startedAt,
    finished_at: finishedAt,
    duration_ms: Math.max(0, new Date(finishedAt).getTime() - new Date(startedAt).getTime()),
    posts,
    details,
    comments,
    creators,
    errors,
    counts: {
      posts: posts.length,
      details: details.length,
      comments: comments.length,
      creators: creators.length,
      duplicates_removed: 0,
      errors: errors.length,
    },
    mock: true,
    real_mode_available: false,
    official_api_planned: true,
    metadata: {
      ...buildBatchMetadata({ platform, mode }),
    },
    saved: false,
  };

  if (save) {
    const store = context.batchStore || createPlatformBatchStore({ dataDir: input.data_dir || input.dataDir || context.dataDir });
    const saved = await store.saveBatchResult(result);
    result.batch_id = saved.batch_id;
    result.saved = true;
    result.storage_path = saved.storage_path;
    result.metadata.storage = {
      saved: true,
      batch_id: saved.batch_id,
      storage_path: saved.storage_path,
    };
  }

  return result;
}

export const run_platform_batch = runPlatformBatch;
