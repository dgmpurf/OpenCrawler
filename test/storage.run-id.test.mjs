import assert from 'node:assert/strict';
import test from 'node:test';

import { createRunId, isValidRunId } from '../src/storage/run-id.mjs';

test('createRunId returns valid ID', () => {
  const runId = createRunId();
  assert.equal(isValidRunId(runId), true);
});

test('isValidRunId rejects path traversal', () => {
  assert.equal(isValidRunId('../../etc/passwd'), false);
  assert.equal(isValidRunId('..\\..\\windows'), false);
});

test('isValidRunId rejects slashes', () => {
  assert.equal(isValidRunId('20260515-120000-abc/123'), false);
  assert.equal(isValidRunId('20260515/120000-abcdef'), false);
});
