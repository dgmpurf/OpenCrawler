import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createJobRunner } from '../src/jobs/job-runner.mjs';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitUntil(predicate, timeoutMs = 1000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = predicate();
    if (value) {
      return value;
    }
    await wait(10);
  }
  throw new Error('condition timeout');
}

function makeRunnerWithDelay(results = {}) {
  return async () => {
    await wait(20);
    return {
      total: 1,
      succeeded: 1,
      failed: 0,
      skipped: 0,
      items: [{ url: 'https://example.com' }],
      ...results,
    };
  };
}

test('submitJob returns queued job', async () => {
  const runner = createJobRunner({
    runner: makeRunnerWithDelay(),
  });
  const job = runner.submitJob({ urls: ['https://example.com'] });
  assert.equal(job.status, 'queued');
});

test('job eventually succeeds using fake runner', async () => {
  const jobRunner = createJobRunner({
    runner: makeRunnerWithDelay(),
  });
  const job = jobRunner.submitJob({ urls: ['https://example.com'] });
  const complete = await waitUntil(() => {
    const current = jobRunner.getJob(job.jobId);
    return current?.status === 'succeeded' ? current : null;
  });
  assert.equal(complete.status, 'succeeded');
  const result = jobRunner.getJobResult(job.jobId);
  assert.equal(result?.succeeded, 1);
});

test('failed fake runner marks job failed', async () => {
  const jobRunner = createJobRunner({
    runner: async () => {
      await wait(10);
      throw new Error('boom');
    },
  });
  const job = jobRunner.submitJob({ urls: ['https://example.com'] });
  const finished = await waitUntil(() => {
    const current = jobRunner.getJob(job.jobId);
    return current?.status === 'failed' ? current : null;
  });
  assert.equal(finished.status, 'failed');
  assert.equal(jobRunner.getJobResult(job.jobId), null);
});

test('cancel queued job marks cancelled', async () => {
  const slowRunner = async () => {
    await wait(80);
    return {
      total: 1,
      succeeded: 1,
      failed: 0,
      skipped: 0,
      items: [],
    };
  };
  const jobRunner = createJobRunner({
    runner: slowRunner,
    maxConcurrency: 1,
  });

  const first = jobRunner.submitJob({ urls: ['https://example.com/first'] });
  const second = jobRunner.submitJob({ urls: ['https://example.com/second'] });
  await waitUntil(() => jobRunner.getJob(second.jobId)?.status === 'running' || jobRunner.getJob(second.jobId)?.status === 'queued');
  const canceled = jobRunner.cancelJob(second.jobId);
  assert.equal(canceled?.status, 'cancelled');
  assert.equal(jobRunner.getJob(second.jobId)?.status, 'cancelled');
});

test('cancel running job sets abort signal', async () => {
  let abortCaptured = false;
  const cancelAwareRunner = async (_options, context = {}) => {
    const signal = context.signal;
    await new Promise((resolve) => {
      if (signal?.aborted) {
        abortCaptured = true;
        resolve();
        return;
      }
      signal?.addEventListener('abort', () => {
        abortCaptured = true;
        resolve();
      });
      setTimeout(() => {
        resolve();
      }, 120);
    });
    return abortCaptured ? { cancelled: true, total: 0, succeeded: 0, failed: 0, skipped: 0, items: [] } : { total: 1, succeeded: 1, failed: 0, skipped: 0, items: [] };
  };

  const jobRunner = createJobRunner({
    runner: cancelAwareRunner,
    maxConcurrency: 1,
  });
  const job = jobRunner.submitJob({ urls: ['https://example.com'] });
  await waitUntil(() => jobRunner.getJob(job.jobId)?.status === 'running');
  jobRunner.cancelJob(job.jobId);
  const final = await waitUntil(() => {
    const current = jobRunner.getJob(job.jobId);
    return current?.status === 'cancelled' ? current : null;
  });
  assert.equal(final.status, 'cancelled');
  assert.equal(abortCaptured, true);
});

test('maxConcurrency=1 runs jobs sequentially', async () => {
  let active = 0;
  let maxObserved = 0;
  const sequencedRunner = async () => {
    active += 1;
    maxObserved = Math.max(maxObserved, active);
    await wait(40);
    active -= 1;
    return {
      total: 1,
      succeeded: 1,
      failed: 0,
      skipped: 0,
      items: [],
    };
  };

  const jobRunner = createJobRunner({
    runner: sequencedRunner,
    maxConcurrency: 1,
  });
  const first = jobRunner.submitJob({ urls: ['https://example.com/1'], maxPages: 1 });
  const second = jobRunner.submitJob({ urls: ['https://example.com/2'], maxPages: 1 });
  await waitUntil(() => jobRunner.getJob(first.jobId)?.status === 'succeeded' && jobRunner.getJob(second.jobId)?.status === 'succeeded');
  assert.equal(maxObserved, 1);
});

test('getJobResult returns result only after success', async () => {
  const jobRunner = createJobRunner({
    runner: makeRunnerWithDelay(),
  });
  const job = jobRunner.submitJob({ urls: ['https://example.com'] });
  assert.equal(jobRunner.getJobResult(job.jobId), null);
  await waitUntil(() => {
    const current = jobRunner.getJob(job.jobId);
    return current?.status === 'succeeded' ? current : null;
  });
  const result = jobRunner.getJobResult(job.jobId);
  assert.equal(result.total, 1);
});
