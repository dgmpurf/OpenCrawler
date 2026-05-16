import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createRuleBasedPlanner } from '../src/agent/planners/rule-based-planner.mjs';

function planner() {
  return createRuleBasedPlanner({
    createCallId: () => 'call-1',
  });
}

test('Bilibili comment intent creates opencrawler.run call', async () => {
  const result = await planner().plan({
    messages: [{ role: 'user', content: '帮我抓B站评论 https://www.bilibili.com/video/BV1234567890' }],
    availableTools: ['opencrawler.run'],
  });
  assert.equal(result.type, 'tool_call');
  assert.equal(result.toolCall.tool, 'opencrawler.run');
  assert.equal(result.toolCall.input.onlyComments, true);
  assert.equal(result.toolCall.input.grabComments, true);
});

test('general URL crawl creates opencrawler.run call', async () => {
  const result = await planner().plan({
    messages: [{ role: 'user', content: 'crawl article https://example.com/news' }],
    availableTools: ['opencrawler.run'],
  });
  assert.equal(result.type, 'tool_call');
  assert.equal(result.toolCall.input.scrapeContent, true);
  assert.equal(result.toolCall.input.maxPages, 1);
});

test('job status intent creates opencrawler.get_job call', async () => {
  const result = await planner().plan({
    messages: [{ role: 'user', content: '查 job-20260515-213045-a1b2c3 状态' }],
    availableTools: ['opencrawler.get_job'],
  });
  assert.equal(result.type, 'tool_call');
  assert.equal(result.toolCall.tool, 'opencrawler.get_job');
  assert.equal(result.toolCall.input.jobId, 'job-20260515-213045-a1b2c3');
});

test('fallback returns final response', async () => {
  const result = await planner().plan({
    messages: [{ role: 'user', content: 'hello' }],
    availableTools: ['opencrawler.run'],
  });
  assert.equal(result.type, 'final');
  assert.equal(result.finalText.includes('public webpage'), true);
});
