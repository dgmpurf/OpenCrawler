import path from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { pruneText } from '../utils/text.mjs';

function buildSafeQuery(query) {
  if (!query) {
    return 'crawler';
  }
  return query
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 40) || 'crawler';
}

function buildTimestamp(iso) {
  return iso.replace(/[.:]/g, '-');
}

function buildCommentSummaryLines(commentPack) {
  if (!commentPack) {
    return [];
  }

  const comments = Array.isArray(commentPack.comments) ? commentPack.comments : [];
  const total = Number.isFinite(commentPack.total) ? Math.max(0, Math.trunc(commentPack.total)) : comments.length;

  const lines = [
    `  - 评论抓取：${commentPack.success ? '成功' : '失败'}`,
    `    - 来源：${commentPack.source || 'unknown'}/${commentPack.kind || 'unknown'}`,
    `    - 总数：${total}，已抓取：${comments.length}`,
    `    - 接口：${commentPack.api || '未命中'}`,
  ];

  if (commentPack.error) {
    lines.push(`    - 错误：${commentPack.error}`);
  }

  const preview = comments.slice(0, 3);
  if (preview.length > 0) {
    lines.push('    - 评论预览');
    for (const comment of preview) {
      const text = pruneText(comment.text).slice(0, 70) || '[空内容]';
      lines.push(`      - ${comment.user || '匿名用户'}: ${text}`);
    }
  }

  return lines;
}

export function buildRunOutputPayload({ query, mode, onlyComments, startedAt, maxPages, maxDepth, items }) {
  return {
    query,
    mode,
    onlyComments,
    startedAt,
    maxPages,
    maxDepth,
    total: items.length,
    items,
  };
}

function buildSummaryLines({ query, items }) {
  const safeQuery = buildSafeQuery(query);
  const lines = [`# 抓取结果 ${query || safeQuery}`, `抓取数量 ${items.length}`, ''];

  for (const item of items) {
    lines.push(`- [${item.title || item.url}](${item.url})`);
    if (item.error) {
      lines.push(`  - 错误: ${item.error}`);
      continue;
    }
    lines.push(`  - 深度: ${item.depth}, 字符: ${item.chars}`);
    if (item.finalUrl && item.finalUrl !== item.url) {
      lines.push(`  - 跳转到: ${item.finalUrl}`);
    }
    lines.push(`  - 摘要: ${pruneText(item.text || '').slice(0, 120)}...`);
    lines.push(...buildCommentSummaryLines(item.comments));
    lines.push('');
  }

  return lines;
}

export async function buildRunOutputs({ query, outputDir, startedAt, payload }) {
  const safeQuery = buildSafeQuery(query);
  const timestamp = buildTimestamp(startedAt);
  const outDir = path.resolve(outputDir);
  const base = `${timestamp}-${safeQuery}-result`;
  const jsonPath = path.join(outDir, `${base}.json`);
  const mdPath = path.join(outDir, `${base}.md`);

  await mkdir(outDir, { recursive: true });
  await writeFile(jsonPath, JSON.stringify(payload, null, 2), 'utf8');
  await writeFile(`${mdPath}`, `${buildSummaryLines(payload).join('\n')}\n`, 'utf8');

  return {
    jsonPath,
    mdPath,
  };
}

