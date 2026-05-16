function summarizeNumber(value) {
  return Number.isFinite(Number(value)) ? Number(value) : 0;
}

function extractRunPayload(toolResult = {}) {
  const output = toolResult.output || toolResult;
  return output.summary || output.result || output.run || output;
}

function countComments(item = {}) {
  if (Array.isArray(item.comments)) {
    return item.comments.length;
  }
  if (Array.isArray(item.comments?.comments)) {
    return item.comments.comments.length;
  }
  return 0;
}

function firstItemHints(items = []) {
  return items
    .slice(0, 3)
    .map((item) => {
      const title = typeof item?.title === 'string' && item.title.trim() ? item.title.trim() : item?.url || '';
      const comments = countComments(item);
      return comments > 0 ? `${title} (${comments} comments)` : title;
    })
    .filter(Boolean);
}

export function buildFinalResponseFromToolResult(toolResult = {}, context = {}) {
  if (!toolResult.ok) {
    return buildErrorResponse(toolResult.error || { message: 'Tool failed.' }, context);
  }

  if (toolResult.tool === 'opencrawler.get_job') {
    const job = toolResult.output?.job;
    if (!job) {
      return 'No job was found for that jobId.';
    }
    return `Job ${job.jobId} is ${job.status}.`;
  }

  if (toolResult.tool === 'opencrawler.export_sentigraph') {
    const exported = toolResult.output?.export;
    if (!exported) {
      return 'Export did not return output.';
    }
    const file = exported.files?.sentigraph || exported.sentigraphFile || '';
    return file ? `Sentigraph export is ready: ${file}` : `Sentigraph export is ready for run ${exported.runId || toolResult.output?.runId}.`;
  }

  const payload = extractRunPayload(toolResult);
  const runId = payload.runId || toolResult.output?.runId || '';
  const total = summarizeNumber(payload.total);
  const succeeded = summarizeNumber(payload.succeeded);
  const failed = summarizeNumber(payload.failed);
  const exportPath = toolResult.output?.export?.files?.sentigraph || toolResult.output?.export?.sentigraphFile || '';
  const items = Array.isArray(payload.items) ? payload.items : Array.isArray(toolResult.output?.result?.items) ? toolResult.output.result.items : [];
  const hints = firstItemHints(items);

  const parts = [
    runId ? `Run ${runId} finished.` : 'Crawl finished.',
    `Items: ${total}, succeeded: ${succeeded}, failed: ${failed}.`,
  ];
  if (exportPath) {
    parts.push(`Sentigraph export: ${exportPath}.`);
  }
  if (hints.length > 0) {
    parts.push(`First results: ${hints.join('; ')}.`);
  }
  return parts.join(' ');
}

export function buildFallbackResponse() {
  return 'I can currently help with public webpage crawls, Bilibili public comment crawls, crawl job status checks, and Sentigraph export.';
}

export function buildErrorResponse(error = {}) {
  const message = typeof error.message === 'string' ? error.message : typeof error === 'string' ? error : 'Unknown error.';
  return `Agent run failed: ${message}`;
}
