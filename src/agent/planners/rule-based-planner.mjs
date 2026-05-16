import { extractBilibiliUrls, extractUrlsFromText } from '../url-detection.mjs';
import { buildFallbackResponse, buildFinalResponseFromToolResult } from '../response-builder.mjs';

function latestUserMessage(messages = []) {
  return [...messages].reverse().find((message) => message.role === 'user')?.content || '';
}

function hasAny(text, words) {
  const normalized = String(text || '').toLowerCase();
  return words.some((word) => normalized.includes(String(word).toLowerCase()));
}

function hasTool(availableTools, toolName) {
  if (!Array.isArray(availableTools) || availableTools.length === 0) {
    return true;
  }
  return availableTools.includes(toolName);
}

function extractJobId(text) {
  const match = String(text || '').match(/job-[0-9]{8}-[0-9]{6}-[a-f0-9]{6}/i);
  return match ? match[0] : '';
}

export function createRuleBasedPlanner(options = {}) {
  let counter = 0;
  const createCallId = typeof options.createCallId === 'function'
    ? options.createCallId
    : () => {
      counter += 1;
      return `call-${String(counter).padStart(6, '0')}`;
    };

  function toolCall(tool, input, reason) {
    return {
      type: 'tool_call',
      toolCall: {
        id: createCallId(),
        tool,
        input,
        reason,
      },
    };
  }

  return {
    async plan(context = {}) {
      const toolResults = Array.isArray(context.toolResults) ? context.toolResults : [];
      if (toolResults.length > 0) {
        return {
          type: 'final',
          finalText: buildFinalResponseFromToolResult(toolResults[toolResults.length - 1], context),
        };
      }

      const messages = Array.isArray(context.messages) ? context.messages : [];
      const text = latestUserMessage(messages) || context.input || '';
      const availableTools = context.availableTools || [];
      const bilibiliUrls = extractBilibiliUrls(text);
      const urls = extractUrlsFromText(text);
      const jobId = extractJobId(text);

      if (
        jobId &&
        hasAny(text, ['状态', 'status', '进度', 'job']) &&
        hasTool(availableTools, 'opencrawler.get_job')
      ) {
        return toolCall('opencrawler.get_job', { jobId }, 'User asked for crawl job status.');
      }

      if (
        (bilibiliUrls.length > 0 || hasAny(text, ['b站', 'bilibili.com/video', 'b23.tv', 'bv'])) &&
        hasAny(text, ['评论', 'comment']) &&
        hasTool(availableTools, 'opencrawler.run')
      ) {
        return toolCall('opencrawler.run', {
          urls: bilibiliUrls.length > 0 ? bilibiliUrls : urls,
          scrapeContent: false,
          grabComments: true,
          onlyComments: true,
          commentPages: 3,
          commentsPerPage: 20,
          save: true,
          exportSentigraph: true,
        }, 'User asked to crawl Bilibili public comments.');
      }

      if (
        urls.length > 0 &&
        hasAny(text, ['抓取', 'crawl', '采集', '网页', '新闻', 'article']) &&
        hasTool(availableTools, 'opencrawler.run')
      ) {
        return toolCall('opencrawler.run', {
          urls,
          scrapeContent: true,
          grabComments: false,
          maxPages: 1,
          maxDepth: 0,
          save: true,
        }, 'User asked to crawl a public webpage.');
      }

      return {
        type: 'final',
        finalText: buildFallbackResponse(context),
      };
    },
  };
}
