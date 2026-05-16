export const TASK_SEARCH = 'search';
export const TASK_DETAIL = 'detail';
export const TASK_COMMENTS = 'comments';
export const TASK_CREATOR = 'creator';
export const TASK_FEED = 'feed';
export const TASK_SITEMAP = 'sitemap';
export const TASK_GENERIC_WEB = 'generic_web';

const TASK_TYPES = new Set([
  TASK_SEARCH,
  TASK_DETAIL,
  TASK_COMMENTS,
  TASK_CREATOR,
  TASK_FEED,
  TASK_SITEMAP,
  TASK_GENERIC_WEB,
]);

export function normalizeTaskType(value) {
  if (typeof value !== 'string') {
    return null;
  }
  const candidate = value.trim();
  if (!TASK_TYPES.has(candidate)) {
    return null;
  }
  return candidate;
}

export function isSupportedTask(adapter, taskType) {
  if (!adapter || typeof adapter !== 'object') {
    return false;
  }

  if (typeof taskType !== 'string') {
    return false;
  }

  const normalized = normalizeTaskType(taskType);
  if (!normalized) {
    return false;
  }

  if (Array.isArray(adapter.supportedTasks) && adapter.supportedTasks.includes(normalized)) {
    return true;
  }

  const capabilities = adapter.capabilities || {};
  if (typeof capabilities[normalized] === 'boolean') {
    return capabilities[normalized];
  }

  return false;
}

