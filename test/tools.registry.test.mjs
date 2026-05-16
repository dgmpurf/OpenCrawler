import { test } from 'node:test';
import assert from 'node:assert/strict';

import { getTool, invokeTool, registerTool, validateToolManifest } from '../src/tools/registry.mjs';

const safety = {
  publicWebOnly: true,
  noLogin: true,
  noCaptchaBypass: true,
  noProxyRotation: true,
  noPrivateNetworkAccess: true,
  requiresApproval: false,
};

function makeTool(name) {
  return {
    manifest: {
      name,
      title: name,
      description: 'test tool',
      version: '1.0.0',
      inputSchema: {
        type: 'object',
        properties: {
          value: { type: 'string', default: 'ok' },
        },
        additionalProperties: false,
      },
      outputSchema: { type: 'object' },
      safety,
      examples: [],
    },
    async invoke(input) {
      return { value: input.value };
    },
  };
}

test('registers valid tool', () => {
  const tool = makeTool(`test.valid.${Date.now()}`);
  registerTool(tool);
  assert.equal(getTool(tool.manifest.name), tool);
});

test('rejects invalid manifest', () => {
  assert.throws(() => validateToolManifest({
    name: 'bad',
    inputSchema: { type: 'object' },
  }));
});

test('invokes tool with validated input', async () => {
  const tool = makeTool(`test.invoke.${Date.now()}`);
  registerTool(tool);
  const result = await invokeTool(tool.manifest.name, {});
  assert.equal(result.ok, true);
  assert.equal(result.output.value, 'ok');
});

test('returns TOOL_NOT_FOUND for missing tool', async () => {
  const result = await invokeTool(`missing.${Date.now()}`, {});
  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'TOOL_NOT_FOUND');
});
