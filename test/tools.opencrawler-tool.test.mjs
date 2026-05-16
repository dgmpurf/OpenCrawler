import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  opencrawlerExportSentigraphTool,
  opencrawlerGetJobTool,
  opencrawlerRunTool,
  opencrawlerSubmitJobTool,
} from '../src/tools/opencrawler-tool.mjs';

test('opencrawler.run calls fake runCrawl', async () => {
  let receivedArgs = null;
  const result = await opencrawlerRunTool.invoke({
    urls: ['https://example.com'],
    maxPages: 1,
    maxDepth: 0,
  }, {
    async runner(args) {
      receivedArgs = args;
      return {
        runId: '20260515-213045-a1b2c3',
        total: 1,
        succeeded: 1,
        failed: 0,
        skipped: 0,
        items: [{ url: 'https://example.com', text: 'hello' }],
      };
    },
  });

  assert.equal(receivedArgs.inputUrls[0], 'https://example.com');
  assert.equal(result.summary.total, 1);
  assert.equal(result.runId, '20260515-213045-a1b2c3');
});

test('opencrawler.submit_job calls fake jobRunner', async () => {
  let receivedArgs = null;
  const result = await opencrawlerSubmitJobTool.invoke({
    urls: ['https://example.com'],
    save: true,
  }, {
    jobRunner: {
      submitJob(args) {
        receivedArgs = args;
        return {
          jobId: 'job-20260515-213045-a1b2c3',
          status: 'queued',
        };
      },
    },
  });
  assert.equal(receivedArgs.save, true);
  assert.equal(result.jobId, 'job-20260515-213045-a1b2c3');
});

test('opencrawler.get_job returns fake job', async () => {
  const result = await opencrawlerGetJobTool.invoke({
    jobId: 'job-20260515-213045-a1b2c3',
  }, {
    jobRunner: {
      getJob() {
        return {
          jobId: 'job-20260515-213045-a1b2c3',
          status: 'succeeded',
        };
      },
    },
  });
  assert.equal(result.found, true);
  assert.equal(result.job.status, 'succeeded');
});

test('opencrawler.export_sentigraph calls fake exporter', async () => {
  let exporterCalled = false;
  const result = await opencrawlerExportSentigraphTool.invoke({
    runId: '20260515-213045-a1b2c3',
    overwrite: true,
  }, {
    storage: {
      async getRun() {
        return {
          result: {
            runId: '20260515-213045-a1b2c3',
            items: [{ url: 'https://example.com', text: 'body' }],
          },
        };
      },
    },
    async exporter(run, options) {
      exporterCalled = true;
      return {
        runId: run.runId,
        overwrite: options.overwrite,
      };
    },
  });
  assert.equal(exporterCalled, true);
  assert.equal(result.export.overwrite, true);
});
