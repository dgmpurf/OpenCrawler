import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createJobId, isValidJobId } from '../src/jobs/job-id.mjs';

test('createJobId returns valid ID', () => {
  const id = createJobId();
  assert.equal(isValidJobId(id), true);
});

test('createJobId rejects path traversal', () => {
  assert.equal(isValidJobId('job-20260515-213045-a1b2c3/../etc'), false);
});

test('isValidJobId rejects slashes', () => {
  assert.equal(isValidJobId('job-20260515-213045-a1b2c3/foo'), false);
});
