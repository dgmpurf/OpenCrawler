import assert from 'node:assert/strict';
import test from 'node:test';

import { createHostRateLimiter } from '../src/core/rate-limit.mjs';

test('same host waits', async () => {
  let currentTime = 1000;
  let sleptMs = 0;
  const limiter = createHostRateLimiter({
    defaultDelayMs: 250,
    now: () => currentTime,
    sleep: async (ms) => {
      sleptMs += ms;
      currentTime += ms;
    },
  });

  limiter.updateHost('https://example.com/a');
  currentTime += 100;
  await limiter.waitForHost('https://example.com/b');

  assert.equal(sleptMs, 150);
});

test('different hosts do not share state', async () => {
  let sleptMs = 0;
  const limiter = createHostRateLimiter({
    defaultDelayMs: 250,
    now: () => 1000,
    sleep: async (ms) => {
      sleptMs += ms;
    },
  });

  limiter.updateHost('https://example.com/a');
  await limiter.waitForHost('https://example.org/b');

  assert.equal(sleptMs, 0);
});
