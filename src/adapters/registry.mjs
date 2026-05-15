import { bilibiliAdapter } from './bilibili.mjs';
import { genericWebAdapter } from './generic-web.mjs';
import { redditAdapter } from './reddit.mjs';
import { weiboAdapter } from './weibo.mjs';
import { thePaperAdapter } from './the-paper.mjs';
import { jiemianAdapter } from './jiemian.mjs';

const registeredAdapters = [];

export const defaultAdapters = Object.freeze([
  bilibiliAdapter,
  redditAdapter,
  weiboAdapter,
  thePaperAdapter,
  jiemianAdapter,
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

export function registerAdapter(adapter) {
  validateAdapter(adapter);
  if (registeredAdapters.some((entry) => entry.id === adapter.id)) {
    throw new Error(`Adapter id "${adapter.id}" is already registered.`);
  }
  registeredAdapters.push(adapter);
  return adapter;
}

export function getAdapters() {
  return [...registeredAdapters];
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
