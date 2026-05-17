import { TASK_COMMENTS, TASK_CREATOR, TASK_DETAIL, TASK_GENERIC_WEB, TASK_SEARCH, TASK_SITEMAP } from './task-types.mjs';
import { isSupportedTask, normalizeTaskType } from './task-types.mjs';
import { getPlatformAdapters } from './registry.mjs';
import { toCreatorProfile, toPlatformCommentsFromList, toPlatformPost, toPlatformPostsFromList } from './platform-records.mjs';

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function normalizePlatformId(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function isSafeAdapterId(value) {
  const id = normalizePlatformId(value);
  if (!id) {
    return false;
  }
  return id !== '__proto__' && id !== 'prototype' && id !== 'constructor';
}

function buildFailure(taskType, platform, error, metadata = {}) {
  return {
    ok: false,
    taskType,
    platform,
    adapterId: null,
    input: null,
    records: [],
    cursor: null,
    metadata: {
      error,
      ...metadata,
    },
    error,
  };
}

function buildSuccess(taskType, adapter, input, records, cursor, metadata = {}) {
  return {
    ok: true,
    taskType,
    platform: adapter?.id || '',
    adapterId: adapter?.id || null,
    input,
    records,
    cursor,
    metadata: {
      ...metadata,
      adapter: adapter?.id || null,
      capabilities: adapter?.capabilities || {},
      mode: adapter?.mode,
    },
  };
}

function normalizeTaskInput(input = {}) {
  return {
    taskType: normalizeTaskType(input.taskType),
    platform: normalizePlatformId(input.platform),
    url: typeof input.url === 'string' ? input.url.trim() : '',
    id: typeof input.id === 'string' ? input.id.trim() : '',
    keyword: typeof input.keyword === 'string' ? input.keyword.trim() : '',
    cursor: typeof input.cursor === 'string' ? input.cursor.trim() : '',
    limit: Number.isFinite(Number(input.limit)) ? Number(input.limit) : undefined,
    pages: Number.isFinite(Number(input.pages)) ? Number(input.pages) : undefined,
    sort: typeof input.sort === 'string' ? input.sort.trim() : undefined,
    includeNested: input.includeNested === true,
    filters: isPlainObject(input.filters) ? input.filters : undefined,
    options: isPlainObject(input.options) ? input.options : undefined,
    // Keep backward compatibility for legacy task payloads.
    raw: input,
  };
}

function toAdapterInput(taskType, input, context = {}) {
  const adaptersResult = {
    platform: input.platform,
    url: input.url,
    id: input.id,
    keyword: input.keyword,
    limit: input.limit,
    cursor: input.cursor,
    filters: input.filters,
    pages: input.pages,
    sort: input.sort,
    includeNested: input.includeNested,
  };

  if (taskType === TASK_SEARCH) {
    return {
      keyword: adaptersResult.keyword,
      platform: adaptersResult.platform,
      limit: adaptersResult.limit,
      cursor: adaptersResult.cursor,
      filters: adaptersResult.filters,
      ...context,
    };
  }

  if (taskType === TASK_CREATOR || taskType === TASK_DETAIL) {
    return {
      url: adaptersResult.url,
      id: adaptersResult.id,
      platform: adaptersResult.platform,
      limit: adaptersResult.limit,
      ...context,
    };
  }

  if (taskType === TASK_COMMENTS) {
    return {
      url: adaptersResult.url,
      id: adaptersResult.id,
      platform: adaptersResult.platform,
      limit: adaptersResult.limit,
      pages: adaptersResult.pages,
      sort: adaptersResult.sort,
      includeNested: adaptersResult.includeNested,
      ...context,
    };
  }

  if (taskType === TASK_GENERIC_WEB || taskType === TASK_SITEMAP) {
    return {
      url: adaptersResult.url,
      platform: adaptersResult.platform,
      ...context,
    };
  }

  return {
    platform: adaptersResult.platform,
    url: adaptersResult.url,
    id: adaptersResult.id,
    ...context,
  };
}

function resolveAdapter(platformOrUrl, taskType, adapters) {
  const normalizedTaskType = normalizeTaskType(taskType);
  if (!normalizedTaskType) {
    return null;
  }

  const matches = adapters.filter((adapter) => isSupportedTask(adapter, normalizedTaskType));
  if (matches.length === 0) {
    return null;
  }

  const isExplicitPlatform =
    typeof platformOrUrl === 'string' && !platformOrUrl.includes('://') && isSafeAdapterId(platformOrUrl);

  if (isExplicitPlatform) {
    const exact = matches.find(
      (adapter) => normalizePlatformId(adapter.id) === normalizePlatformId(platformOrUrl),
    );
    if (exact) {
      return exact;
    }
    return null;
  }

  if (typeof platformOrUrl === 'string' && platformOrUrl.includes('://')) {
    const matchedByUrl = matches.find((adapter) => {
      try {
        return adapter.matchUrl(platformOrUrl);
      } catch {
        return false;
      }
    });
    if (matchedByUrl) {
      return matchedByUrl;
    }
  }

  return matches[0];
}

function normalizeRecords(adapter, taskType, result, request) {
  const platform = adapter?.id || 'unknown';
  const url = result?.finalUrl || request.url || '';
  const postId = result?.targetId || request.id || url || 'unknown';

  if (taskType === TASK_SEARCH) {
    const payload = result?.items || result?.results || [];
    return toPlatformPostsFromList(payload, {
      platform,
      source: platform,
      url,
    });
  }

  if (taskType === TASK_COMMENTS) {
    const payload = result?.comments || [];
    return toPlatformCommentsFromList(payload, {
      platform,
      postId,
      url,
    });
  }

  if (taskType === TASK_CREATOR) {
    const profile = toCreatorProfile(result?.profile || result, {
      platform,
      url: result?.url || request.url,
    });
    return profile ? [profile] : [];
  }

  if (taskType === TASK_DETAIL || taskType === TASK_GENERIC_WEB || taskType === TASK_SITEMAP) {
    const post = toPlatformPost(result, {
      platform,
      source: platform,
      url: result?.finalUrl || request.url,
      id: result?.id || request.id,
    });
    return post ? [post] : [];
  }

  return [];
}

function resultCursor(result = {}) {
  return result?.cursor ?? result?.nextCursor ?? result?.next ?? result?.pageCursor ?? result?.page ?? null;
}

function isSuccessfulTaskResult(result) {
  return result && result.success !== false;
}

async function invokeTaskMethod(adapter, taskType, request, context = {}) {
  if (taskType === TASK_SEARCH) {
    if (typeof adapter.search === 'function') {
      return {
        method: 'search',
        payload: await adapter.search(toAdapterInput(TASK_SEARCH, request, context), request),
      };
    }
    return null;
  }

  if (taskType === TASK_DETAIL) {
    if (typeof adapter.detail === 'function') {
      return {
        method: 'detail',
        payload: await adapter.detail(toAdapterInput(TASK_DETAIL, request, context), request),
      };
    }
    if (typeof adapter.extractContent === 'function' && request.url) {
      return {
        method: 'extractContent',
        payload: await adapter.extractContent(request.url, context),
      };
    }
    return null;
  }

  if (taskType === TASK_COMMENTS) {
    if (typeof adapter.comments === 'function') {
      return {
        method: 'comments',
        payload: await adapter.comments(toAdapterInput(TASK_COMMENTS, request, context), request),
      };
    }
    if (typeof adapter.extractComments === 'function' && request.url) {
      return {
        method: 'extractComments',
        payload: await adapter.extractComments(request.url, toAdapterInput(TASK_COMMENTS, request, context), {}, request),
      };
    }
    return null;
  }

  if (taskType === TASK_CREATOR) {
    if (typeof adapter.creator === 'function') {
      return {
        method: 'creator',
        payload: await adapter.creator(toAdapterInput(TASK_CREATOR, request, context), request),
      };
    }
    return null;
  }

  if (taskType === TASK_GENERIC_WEB) {
    if (typeof adapter.extractContent === 'function') {
      return {
        method: 'extractContent',
        payload: await adapter.extractContent(request.url, context),
      };
    }
    return null;
  }

  if (taskType === TASK_SITEMAP) {
    if (typeof adapter.extractContent === 'function') {
      return {
        method: 'extractContent',
        payload: await adapter.extractContent(request.url, context),
      };
    }
    return null;
  }

  return null;
}

export async function routePlatformTask(rawInput = {}, context = {}) {
  const input = normalizeTaskInput(rawInput);
  const taskType = input.taskType;
  const adapters = Array.isArray(context.adapters) ? context.adapters : getPlatformAdapters();
  const platformOrUrl = input.platform || input.url;

  if (!taskType) {
    return buildFailure(null, input.platform, 'Unsupported or missing taskType');
  }

  const explicitAdapter = input.platform
    ? adapters.find((adapter) => normalizePlatformId(adapter.id) === normalizePlatformId(input.platform))
    : null;
  if (explicitAdapter && !isSupportedTask(explicitAdapter, taskType)) {
    return buildFailure(taskType, explicitAdapter.id, `Adapter "${explicitAdapter.id}" does not support task "${taskType}"`, {
      supportedTasks: Array.isArray(explicitAdapter.supportedTasks) ? explicitAdapter.supportedTasks : [],
      requestedPlatform: input.platform,
      exactAdapterUnsupported: true,
    });
  }

  const adapter = resolveAdapter(platformOrUrl, taskType, adapters);
  if (!adapter) {
    return buildFailure(
      taskType,
      input.platform || 'unknown',
      `No adapter found for task "${taskType}"`,
      {
        requestedPlatform: input.platform || '',
        requestedUrl: input.url || '',
        safeTask: taskType,
      },
    );
  }

  const request = { ...input };
  const adapterInputContext = {
    taskType,
    args: request,
    ...context,
    platform: adapter.id,
  };

  const invocation = await invokeTaskMethod(adapter, taskType, request, adapterInputContext);
  if (!invocation || !invocation.payload) {
    const fallbackAvailable =
      taskType === TASK_DETAIL && typeof adapter.extractContent === 'function' && request.url
        ? 'extractContent'
        : taskType === TASK_COMMENTS && typeof adapter.extractComments === 'function' && request.url
          ? 'extractComments'
          : null;
    return buildFailure(taskType, adapter.id, `Adapter "${adapter.id}" does not support task "${taskType}"`, {
      supportedTasks: Array.isArray(adapter.supportedTasks) ? adapter.supportedTasks : [],
      fallbackAvailable: !!fallbackAvailable,
      fallbackMethod: fallbackAvailable,
    });
  }

  const result = invocation.payload;
  if (!isSuccessfulTaskResult(result)) {
    return buildFailure(taskType, adapter.id, result?.error || 'Adapter returned unsuccessful result');
  }

  const records = normalizeRecords(adapter, taskType, result, request);
  return buildSuccess(taskType, adapter, request, records, resultCursor(result), {
    invokedMethod: invocation.method,
    fallbackMethod: adapterInputContext.fallback,
    safeTask: taskType,
    totalRecords: records.length,
  });
}

export default routePlatformTask;
