import assert from 'node:assert/strict';
import test from 'node:test';

import { isAllowedByRobots, parseRobotsTxt } from '../src/core/robots.mjs';

const fixture = `
User-agent: *
Disallow: /private
Allow: /private/open
`;

test('parses simple User-agent rules', () => {
  const rules = parseRobotsTxt(fixture);

  assert.equal(rules.length, 1);
  assert.deepEqual(rules[0].userAgents, ['*']);
  assert.equal(rules[0].rules.length, 2);
});

test('blocks disallowed path', () => {
  const rules = parseRobotsTxt(fixture);

  assert.equal(isAllowedByRobots('https://example.com/private/page', 'OpenCrawler', rules), false);
});

test('allows allowed path', () => {
  const rules = parseRobotsTxt(fixture);

  assert.equal(isAllowedByRobots('https://example.com/private/open/page', 'OpenCrawler', rules), true);
});
