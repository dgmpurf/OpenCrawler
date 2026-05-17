import { mkdir, stat } from 'node:fs/promises';
import path from 'node:path';

import { safeWriteJson, writeJsonl } from '../storage/jsonl.mjs';
import { isValidPlatformBatchId } from './batch-id.mjs';

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function normalizeBaseDir(value) {
  return path.resolve(value || process.env.OPENCRAWLER_EXPORT_DIR || 'exports');
}

function getBatchExportDir(baseDir, batchId) {
  if (!isValidPlatformBatchId(batchId)) {
    throw new Error('INVALID_BATCH_ID');
  }
  return path.join(normalizeBaseDir(baseDir), 'platform_batches', batchId);
}

function selected(value, fallback = true) {
  return value === undefined ? fallback : value === true;
}

function getBatchLists(batch = {}) {
  const result = batch.result || batch;
  return {
    posts: asArray(batch.posts).length ? asArray(batch.posts) : asArray(result.posts),
    details: asArray(batch.details).length ? asArray(batch.details) : asArray(result.details),
    comments: asArray(batch.comments).length ? asArray(batch.comments) : asArray(result.comments),
  };
}

function toExportRecord(recordType, record = {}, context = {}) {
  const metadata = record.metadata && typeof record.metadata === 'object' ? record.metadata : {};
  const engagement = record.engagement && typeof record.engagement === 'object'
    ? record.engagement
    : {
        likes: Number(record.likes || 0),
        replies_count: Number(record.replies_count || record.repliesCount || 0),
      };

  return {
    record_type: recordType,
    batch_id: context.batch_id,
    platform: record.platform || context.platform || '',
    mode: metadata.mode || record.mode || context.mode || 'mock',
    id: record.id || record.commentId || record.rpid || '',
    parent_id: record.parent_id ?? record.parentId ?? null,
    url: record.url || record.finalUrl || '',
    title: record.title || '',
    text: record.text || '',
    author: record.author || '',
    user: record.user || '',
    created_at: record.created_at || record.createdAt || record.published_at || record.publishedAt || '',
    engagement,
    metadata,
  };
}

function buildSummary({ batchId, outputDir, files, posts, details, comments, combined }) {
  return {
    ok: true,
    batch_id: batchId,
    output_dir: outputDir,
    files,
    counts: {
      posts: posts.length,
      details: details.length,
      comments: comments.length,
      combined: combined.length,
    },
    errors: [],
  };
}

async function assertOverwriteAllowed(outputDir, overwrite) {
  try {
    const info = await stat(outputDir);
    if (info.isDirectory() && !overwrite) {
      const error = new Error(`Export already exists for batch. Use overwrite=true to replace it.`);
      error.code = 'EXPORT_EXISTS';
      throw error;
    }
  } catch (error) {
    if (error?.code === 'ENOENT') {
      return;
    }
    throw error;
  }
}

export async function exportBatchResult(batch = {}, options = {}) {
  const batchId = batch.batch_id || batch.batchId || batch.metadata?.batch_id || batch.result?.batch_id;
  if (!isValidPlatformBatchId(batchId)) {
    const error = new Error('INVALID_BATCH_ID');
    error.code = 'INVALID_BATCH_ID';
    throw error;
  }

  const outputDir = getBatchExportDir(options.outputDir || options.exportDir, batchId);
  await assertOverwriteAllowed(outputDir, options.overwrite === true);
  await mkdir(outputDir, { recursive: true });

  const lists = getBatchLists(batch);
  const platform = batch.metadata?.platform || batch.result?.platform || batch.platform || '';
  const mode = batch.metadata?.mode || batch.result?.mode || batch.mode || 'mock';
  const context = { batch_id: batchId, platform, mode };

  const posts = selected(options.include_posts ?? options.includePosts)
    ? lists.posts.map((record) => toExportRecord('post', record, context))
    : [];
  const details = selected(options.include_details ?? options.includeDetails)
    ? lists.details.map((record) => toExportRecord('detail', record, context))
    : [];
  const comments = selected(options.include_comments ?? options.includeComments)
    ? lists.comments.map((record) => toExportRecord('comment', record, context))
    : [];
  const combined = [...posts, ...details, ...comments];

  const files = {
    posts: path.join(outputDir, 'posts.jsonl'),
    details: path.join(outputDir, 'details.jsonl'),
    comments: path.join(outputDir, 'comments.jsonl'),
    combined: path.join(outputDir, 'combined.jsonl'),
    summary: path.join(outputDir, 'export_summary.json'),
  };

  await writeJsonl(files.posts, posts);
  await writeJsonl(files.details, details);
  await writeJsonl(files.comments, comments);
  await writeJsonl(files.combined, combined);
  const summary = buildSummary({ batchId, outputDir, files, posts, details, comments, combined });
  await safeWriteJson(files.summary, summary);

  return summary;
}

export const export_batch_result = exportBatchResult;
export const export_posts_jsonl = (filePath, records) => writeJsonl(filePath, asArray(records).map((record) => toExportRecord('post', record)));
export const export_details_jsonl = (filePath, records) => writeJsonl(filePath, asArray(records).map((record) => toExportRecord('detail', record)));
export const export_comments_jsonl = (filePath, records) => writeJsonl(filePath, asArray(records).map((record) => toExportRecord('comment', record)));
export const export_combined_jsonl = (filePath, records) => writeJsonl(filePath, asArray(records));
export const build_batch_export_summary = buildSummary;

