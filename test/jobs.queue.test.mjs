import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createInMemoryQueue } from '../src/jobs/in-memory-queue.mjs';

function createJob(id) {
  return { jobId: id };
}

test('FIFO order works', () => {
  const queue = createInMemoryQueue();
  const first = createJob('job-1');
  const second = createJob('job-2');

  queue.enqueue(first);
  queue.enqueue(second);

  const item1 = queue.dequeue();
  const item2 = queue.dequeue();

  assert.equal(item1.jobId, 'job-1');
  assert.equal(item2.jobId, 'job-2');
});

test('remove works', () => {
  const queue = createInMemoryQueue();
  queue.enqueue(createJob('job-1'));
  queue.enqueue(createJob('job-2'));
  assert.equal(queue.remove('job-1'), true);
  assert.equal(queue.size(), 1);
  assert.equal(queue.dequeue().jobId, 'job-2');
});

test('size works', () => {
  const queue = createInMemoryQueue();
  assert.equal(queue.size(), 0);
  queue.enqueue(createJob('job-1'));
  queue.enqueue(createJob('job-2'));
  assert.equal(queue.size(), 2);
  queue.dequeue();
  assert.equal(queue.size(), 1);
});

test('missing remove does not throw', () => {
  const queue = createInMemoryQueue();
  queue.enqueue(createJob('job-1'));
  assert.equal(queue.remove('not-exist'), false);
  assert.equal(queue.size(), 1);
});
