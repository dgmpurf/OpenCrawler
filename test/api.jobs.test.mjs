import { mkdtemp } from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { afterEach, test } from 'node:test';

import { createApiServer } from '../src/api/server.mjs';

function createFakeJobRunner() {
  const jobs = new Map();
  let counter = 0;
  return {
    submitJob(args) {
      counter += 1;
      const job = {
        jobId: `job-20260515-213045-a1b2c${String(counter)}`,
        status: 'queued',
        submittedAt: new Date().toISOString(),
        startedAt: '',
        finishedAt: '',
        durationMs: 0,
        optionsSummary: args,
        progress: {
          totalDiscovered: 0,
          processed: 0,
          succeeded: 0,
          failed: 0,
          skipped: 0,
          currentUrl: '',
          lastUpdatedAt: new Date().toISOString(),
        },
        result: null,
        error: '',
      };
      jobs.set(job.jobId, job);
      return job;
    },
    getJob(jobId) {
      return jobs.get(jobId) || null;
    },
    listJobs() {
      return Array.from(jobs.values());
    },
    cancelJob(jobId) {
      const job = jobs.get(jobId);
      if (!job) {
        return null;
      }
      job.status = 'cancelled';
      return job;
    },
    getJobResult(jobId) {
      const job = jobs.get(jobId);
      if (!job || job.status !== 'succeeded') {
        return null;
      }
      return job.result;
    },
    start() {},
    stop() {},
  };
}

async function withServer({ runner, runnerJob = null }) {
  const storeDir = await mkdtemp(path.join(tmpdir(), 'opencrawler-api-jobs-'));
  const fakeJobRunner = runnerJob || createFakeJobRunner();
  const fakeCrawlerRunner = runner || (async () => ({ ok: true }));
  const server = await createApiServer({
    port: 0,
    host: '127.0.0.1',
    runner: fakeCrawlerRunner,
    jobRunner: fakeJobRunner,
    dataDir: storeDir,
    adapters: [],
    logger: { info() {}, error() {} },
  });
  return {
    server,
    fakeJobRunner,
    storeDir,
  };
}

let storeDir = null;
afterEach(async () => {
  if (storeDir) {
    await rm(storeDir, { recursive: true, force: true });
    storeDir = null;
  }
});

test('POST /api/v1/crawl/jobs submits job', async () => {
  const fixture = await withServer({});
  storeDir = fixture.storeDir;
  try {
    const response = await fetch(`http://127.0.0.1:${fixture.server.port}/api/v1/crawl/jobs`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ urls: ['https://example.com/article'] }),
    });
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.ok, true);
    assert.equal(typeof payload.jobId, 'string');
    assert.equal(payload.status, 'queued');
  } finally {
    await fixture.server.close();
  }
});

test('GET /api/v1/jobs lists jobs', async () => {
  const fixture = await withServer({});
  storeDir = fixture.storeDir;
  try {
    fixture.fakeJobRunner.submitJob({ urls: ['https://example.com'] });
    fixture.fakeJobRunner.submitJob({ urls: ['https://example.org'] });
    const response = await fetch(`http://127.0.0.1:${fixture.server.port}/api/v1/jobs`);
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.ok, true);
    assert.equal(Array.isArray(payload.jobs), true);
    assert.equal(payload.jobs.length, 2);
  } finally {
    await fixture.server.close();
  }
});

test('GET /api/v1/jobs/:jobId returns status', async () => {
  const fixture = await withServer({});
  storeDir = fixture.storeDir;
  try {
    const job = fixture.fakeJobRunner.submitJob({ urls: ['https://example.com'] });
    const response = await fetch(`http://127.0.0.1:${fixture.server.port}/api/v1/jobs/${job.jobId}`);
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.ok, true);
    assert.equal(payload.job.jobId, job.jobId);
  } finally {
    await fixture.server.close();
  }
});

test('GET /api/v1/jobs/:jobId/result returns not finished for running job', async () => {
  const fixture = await withServer({});
  storeDir = fixture.storeDir;
  try {
    const job = fixture.fakeJobRunner.submitJob({ urls: ['https://example.com'] });
    job.status = 'running';
    const response = await fetch(`http://127.0.0.1:${fixture.server.port}/api/v1/jobs/${job.jobId}/result`);
    assert.equal(response.status, 409);
    const payload = await response.json();
    assert.equal(payload.ok, false);
    assert.equal(payload.error.code, 'JOB_NOT_FINISHED');
  } finally {
    await fixture.server.close();
  }
});

test('POST /api/v1/jobs/:jobId/cancel cancels job', async () => {
  const fixture = await withServer({});
  storeDir = fixture.storeDir;
  try {
    const job = fixture.fakeJobRunner.submitJob({ urls: ['https://example.com'] });
    const response = await fetch(`http://127.0.0.1:${fixture.server.port}/api/v1/jobs/${job.jobId}/cancel`, {
      method: 'POST',
    });
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.ok, true);
    assert.equal(payload.status, 'cancelled');
  } finally {
    await fixture.server.close();
  }
});

test('invalid jobId is rejected', async () => {
  const fixture = await withServer({});
  storeDir = fixture.storeDir;
  try {
    const response = await fetch(`http://127.0.0.1:${fixture.server.port}/api/v1/jobs/..%2f..%2fbad`);
    assert.equal(response.status, 400);
    const payload = await response.json();
    assert.equal(payload.ok, false);
    assert.equal(payload.error.code, 'INVALID_REQUEST');
  } finally {
    await fixture.server.close();
  }
});
