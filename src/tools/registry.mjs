import { applyDefaults, rejectUnknownFields, validateInput } from './schema-validation.mjs';

export const TOOL_ERROR_CODES = {
  TOOL_NOT_FOUND: 'TOOL_NOT_FOUND',
  INVALID_TOOL_INPUT: 'INVALID_TOOL_INPUT',
  TOOL_INVOCATION_FAILED: 'TOOL_INVOCATION_FAILED',
};

const registeredTools = [];

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function normalizeToolError(code, message) {
  return {
    code,
    message: String(message || 'Tool error.'),
  };
}

export function validateToolManifest(toolOrManifest) {
  const manifest = isObject(toolOrManifest?.manifest) ? toolOrManifest.manifest : toolOrManifest;
  if (!isObject(manifest)) {
    throw new Error('Tool manifest must be an object.');
  }
  if (!isNonEmptyString(manifest.name)) {
    throw new Error('Tool manifest requires a non-empty name.');
  }
  if (!isNonEmptyString(manifest.title)) {
    throw new Error(`Tool "${manifest.name}" requires a non-empty title.`);
  }
  if (!isNonEmptyString(manifest.description)) {
    throw new Error(`Tool "${manifest.name}" requires a non-empty description.`);
  }
  if (!isNonEmptyString(manifest.version)) {
    throw new Error(`Tool "${manifest.name}" requires a non-empty version.`);
  }
  if (!isObject(manifest.inputSchema)) {
    throw new Error(`Tool "${manifest.name}" requires inputSchema.`);
  }
  if (manifest.inputSchema.type !== 'object') {
    throw new Error(`Tool "${manifest.name}" inputSchema must be object type.`);
  }
  if (!isObject(manifest.outputSchema)) {
    throw new Error(`Tool "${manifest.name}" requires outputSchema.`);
  }
  if (!isObject(manifest.safety)) {
    throw new Error(`Tool "${manifest.name}" requires safety metadata.`);
  }

  const safetyKeys = [
    'publicWebOnly',
    'noLogin',
    'noCaptchaBypass',
    'noProxyRotation',
    'noPrivateNetworkAccess',
    'requiresApproval',
  ];
  for (const key of safetyKeys) {
    if (typeof manifest.safety[key] !== 'boolean') {
      throw new Error(`Tool "${manifest.name}" safety.${key} must be boolean.`);
    }
  }
  if (!Array.isArray(manifest.examples)) {
    throw new Error(`Tool "${manifest.name}" examples must be an array.`);
  }
  return true;
}

export function registerTool(tool) {
  if (!isObject(tool)) {
    throw new Error('Tool must be an object.');
  }
  if (!isObject(tool.manifest)) {
    throw new Error('Tool must include manifest.');
  }
  if (typeof tool.invoke !== 'function') {
    throw new Error(`Tool "${tool.manifest?.name || ''}" must implement invoke(input, context).`);
  }
  validateToolManifest(tool.manifest);
  if (registeredTools.some((entry) => entry.manifest.name === tool.manifest.name)) {
    throw new Error(`Tool "${tool.manifest.name}" is already registered.`);
  }
  registeredTools.push(tool);
  return tool;
}

export function getTools() {
  return [...registeredTools];
}

export function getTool(name) {
  const target = String(name || '').trim();
  if (!target) {
    return null;
  }
  return registeredTools.find((tool) => tool.manifest?.name === target) || null;
}

export async function invokeToolDefinition(tool, input = {}, context = {}) {
  const schema = tool.manifest.inputSchema;
  const normalizedInput = applyDefaults(schema, input || {});
  const unknown = rejectUnknownFields(schema, normalizedInput);
  const validated = validateInput(schema, normalizedInput);
  if (!unknown.ok || !validated.ok) {
    return {
      ok: false,
      tool: tool.manifest.name,
      requestId: context.requestId || '',
      output: null,
      error: normalizeToolError(
        TOOL_ERROR_CODES.INVALID_TOOL_INPUT,
        validated.error || `Unknown fields: ${unknown.unknown.join(', ')}`,
      ),
      metadata: {
        unknown: unknown.unknown,
      },
    };
  }

  try {
    const output = await tool.invoke(validated.value, {
      ...context,
      tool: tool.manifest.name,
      createdAt: context.createdAt || new Date().toISOString(),
    });
    return {
      ok: true,
      tool: tool.manifest.name,
      requestId: context.requestId || '',
      output,
      error: null,
      metadata: {
        invokedAt: new Date().toISOString(),
      },
    };
  } catch (error) {
    return {
      ok: false,
      tool: tool.manifest.name,
      requestId: context.requestId || '',
      output: null,
      error: normalizeToolError(
        TOOL_ERROR_CODES.TOOL_INVOCATION_FAILED,
        error?.message || `Tool invocation failed: ${tool.manifest.name}`,
      ),
      metadata: {},
    };
  }
}

export async function invokeTool(name, input = {}, context = {}) {
  const tool = getTool(name);
  if (!tool) {
    return {
      ok: false,
      tool: String(name || ''),
      requestId: context.requestId || '',
      output: null,
      error: normalizeToolError(TOOL_ERROR_CODES.TOOL_NOT_FOUND, `Tool not found: ${name}`),
      metadata: {},
    };
  }
  return invokeToolDefinition(tool, input, context);
}
