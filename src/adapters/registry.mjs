import { bilibiliAdapter } from './bilibili.mjs';
import { genericWebAdapter } from './generic-web.mjs';
import { redditAdapter } from './reddit.mjs';
import { weiboAdapter } from './weibo.mjs';
import { zhihuAdapter } from './zhihu.mjs';
import { tiebaAdapter } from './tieba.mjs';
import { thePaperAdapter } from './the-paper.mjs';
import { jiemianAdapter } from './jiemian.mjs';
import { thirtySixKrAdapter } from './36kr.mjs';
import { huxiuAdapter } from './huxiu.mjs';
import { caixinPublicAdapter } from './caixin_public.mjs';
import { sinaNewsAdapter } from './sina_news.mjs';
import { isSupportedTask, normalizeTaskType, TASK_DETAIL } from './task-types.mjs';

const registeredAdapters = [];

export const defaultAdapters = Object.freeze([
  bilibiliAdapter,
  redditAdapter,
  weiboAdapter,
  zhihuAdapter,
  tiebaAdapter,
  thePaperAdapter,
  jiemianAdapter,
  thirtySixKrAdapter,
  huxiuAdapter,
  caixinPublicAdapter,
  sinaNewsAdapter,
  genericWebAdapter,
]);

function validateAdapter(adapter) {
  if (!adapter || typeof adapter !== 'object') {
    throw new Error('Adapter must be an object.');
  }
  if (typeof adapter.id !== 'string' || !adapter.id.trim()) {
    throw new Error('Adapter "id" must be a non-empty string.');
  }
  if (typeof adapter.name !== 'string' || !adapter.name.trim()) {
    throw new Error(`Adapter "${adapter.id}" must have a non-empty "name".`);
  }
  if (typeof adapter.matchUrl !== 'function') {
    throw new Error(`Adapter "${adapter.id}" must implement matchUrl(url).`);
  }
}

function normalizeCapabilities(adapter) {
  const capabilities = adapter.capabilities || {};
  const supportedTasks = Array.isArray(adapter.supportedTasks) ? adapter.supportedTasks : [];
  const has = (value) => (typeof value === 'boolean' ? value : false);
  const toBool = (value) => (value === true);

  return {
    search: has(capabilities.search),
    detail: has(capabilities.detail) || supportedTasks.includes(TASK_DETAIL),
    creator: has(capabilities.creator),
    comments: has(capabilities.comments),
    nestedComments: has(capabilities.nestedComments),
    feed: has(capabilities.feed),
    sitemap: has(capabilities.sitemap),
    genericWeb: has(capabilities.genericWeb),
    mock: has(capabilities.mock),
    publicMode: has(capabilities.publicMode),
    officialApiPlanned: has(capabilities.officialApiPlanned),
    realModeAvailable: has(capabilities.realModeAvailable),
    realModeEnabled: toBool(capabilities.realModeEnabled),
    requiresCredentials: has(capabilities.requiresCredentials),
  };
}

function toLowerCaseId(value) {
  return typeof value === 'string' ? value.toLowerCase() : '';
}

function isValidAdapterId(value) {
  const id = toLowerCaseId(value);
  if (!id) {
    return false;
  }
  return id !== '__proto__' && id !== 'constructor' && id !== 'prototype';
}

function normalizeCapabilityMode(adapter = {}) {
  const mode = adapter.mode;
  if (Array.isArray(mode)) {
    return [...mode];
  }
  if (typeof mode === 'string' && mode.trim()) {
    return [mode.trim()];
  }
  return [];
}

export function registerAdapter(adapter) {
  validateAdapter(adapter);
  if (!isValidAdapterId(adapter.id)) {
    throw new Error('Adapter id must be safe and not reserved.');
  }
  if (registeredAdapters.some((entry) => toLowerCaseId(entry.id) === toLowerCaseId(adapter.id))) {
    throw new Error(`Adapter id "${adapter.id}" is already registered.`);
  }
  registeredAdapters.push(adapter);
  return adapter;
}

export function getAdapters() {
  return [...registeredAdapters];
}

export function getPlatformAdapters() {
  return getAdapters();
}

export function findAdapter(url) {
  return findAdapters(url)[0] || null;
}

export function findAdapters(url) {
  return getAdapters().filter((adapter) => {
    try {
      return adapter.matchUrl(url);
    } catch {
      return false;
    }
  });
}

export function getAdapterCapabilities(adapterId) {
  const adapter = getPlatformAdapters().find((entry) => toLowerCaseId(entry.id) === toLowerCaseId(adapterId));
  if (!adapter) {
    return null;
  }

  return normalizeCapabilities(adapter);
}

export function findAdaptersByTask(taskType) {
  const normalized = normalizeTaskType(taskType);
  if (!normalized) {
    return [];
  }

  return getPlatformAdapters().filter((adapter) => isSupportedTask(adapter, normalized));
}

export function findAdapterForTask(platformOrUrl, taskType) {
  const normalized = normalizeTaskType(taskType);
  if (!normalized) {
    return null;
  }

  if (typeof platformOrUrl === 'string' && isValidAdapterId(platformOrUrl)) {
    const exact = getPlatformAdapters().find(
      (adapter) => toLowerCaseId(adapter.id) === toLowerCaseId(platformOrUrl),
    );
    if (exact && isSupportedTask(exact, normalized)) {
      return exact;
    }
  }

  if (typeof platformOrUrl === 'string' && platformOrUrl.includes('://')) {
    const candidate = findAdapter(platformOrUrl);
    if (candidate && isSupportedTask(candidate, normalized)) {
      return candidate;
    }
  }

  return null;
}

export function listPlatformCapabilities() {
  return getPlatformAdapters().map((adapter) => ({
    id: adapter.id,
    name: adapter.name,
    displayName: adapter.displayName || adapter.name,
    mode: normalizeCapabilityMode(adapter),
    safetyStatus: adapter.safetyStatus || adapter.safety || {},
    supportedTasks: Array.isArray(adapter.supportedTasks) ? [...adapter.supportedTasks] : [],
    capabilities: normalizeCapabilities(adapter),
  }));
}

defaultAdapters.forEach((adapter) => {
  registerAdapter(adapter);
});

export async function extractComments(url, args, helpers = {}, context = {}) {
  if (!args.grabComments) {
    return null;
  }

  const adapter = findAdapter(url);
  if (!adapter?.extractComments) {
    return null;
  }
  return adapter.extractComments(url, args, helpers, context);
}
