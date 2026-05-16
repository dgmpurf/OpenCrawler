/**
 * Lightweight schema validation helpers for the local tool layer.
 */

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function normalizeDefault(schema, value) {
  if (!schema || typeof schema !== 'object') {
    return value;
  }

  if (schema.type === 'array') {
    if (value === undefined) {
      if (Object.prototype.hasOwnProperty.call(schema, 'default')) {
        return clone(schema.default);
      }
      return [];
    }
    if (!Array.isArray(value)) {
      return value;
    }
    const next = value.map((entry) => applyDefaults(schema.items || {}, entry));
    if (next.length === 0 && Object.prototype.hasOwnProperty.call(schema, 'default')) {
      return clone(schema.default);
    }
    return next;
  }

  if (schema.type === 'object') {
    if (value !== undefined && !isObject(value)) {
      return value;
    }
    const base = isObject(value) ? { ...value } : {};
    const out = {};

    const props = isObject(schema.properties) ? schema.properties : {};
    for (const [key, propSchema] of Object.entries(props)) {
      if (Object.prototype.hasOwnProperty.call(base, key)) {
        out[key] = applyDefaults(propSchema, base[key]);
        continue;
      }
      if (propSchema && Object.prototype.hasOwnProperty.call(propSchema, 'default')) {
        out[key] = clone(propSchema.default);
        continue;
      }
    }

    for (const [key, value] of Object.entries(base)) {
      if (Object.prototype.hasOwnProperty.call(out, key)) {
        continue;
      }
      out[key] = value;
    }

    return out;
  }

  return value;
}

function validateType(schema, value) {
  const type = schema.type;
  if (!type) {
    return true;
  }

  if (type === 'array') {
    return Array.isArray(value);
  }

  if (type === 'integer') {
    return Number.isInteger(Number(value));
  }

  if (type === 'number') {
    return typeof value === 'number' && Number.isFinite(value);
  }

  if (type === 'boolean') {
    return typeof value === 'boolean';
  }

  if (type === 'string') {
    return typeof value === 'string';
  }

  if (type === 'object') {
    return isObject(value);
  }

  return true;
}

function fail(path, reason) {
  return { ok: false, error: `${path ? `${path}: ` : ''}${reason}` };
}

function validateValue(schema, value, path, errors) {
  const location = path || 'input';

  if (Object.prototype.hasOwnProperty.call(schema, 'type') && !validateType(schema, value)) {
    errors.push(fail(location, `expected ${schema.type}`));
    return;
  }

  if (Object.prototype.hasOwnProperty.call(schema, 'enum')) {
    const allowed = Array.isArray(schema.enum) ? schema.enum : [];
    if (!allowed.includes(value)) {
      errors.push(fail(location, `value is not allowed`));
      return;
    }
  }

  if (schema.type === 'number' || schema.type === 'integer') {
    const num = Number(value);
    if (typeof schema.minimum === 'number' && num < schema.minimum) {
      errors.push(fail(location, `must be >= ${schema.minimum}`));
    }
    if (typeof schema.maximum === 'number' && num > schema.maximum) {
      errors.push(fail(location, `must be <= ${schema.maximum}`));
    }
  }

  if (schema.type === 'object' && isObject(schema.properties)) {
    const valueObj = isObject(value) ? value : {};

    const keys = Object.keys(schema.properties);
    for (const key of keys) {
      const propSchema = schema.properties[key];
      const hasValue = Object.prototype.hasOwnProperty.call(valueObj, key);
      if (!hasValue) {
        continue;
      }
      validateValue(propSchema, valueObj[key], `${location}.${key}`, errors);
    }

    const required = Array.isArray(schema.required) ? schema.required : [];
    for (const field of required) {
      if (!Object.prototype.hasOwnProperty.call(valueObj, field)) {
        errors.push(fail(`${location}.${field}`, 'is required'));
      }
    }

    if (schema.additionalProperties === false) {
      for (const key of Object.keys(valueObj)) {
        if (Object.prototype.hasOwnProperty.call(schema.properties, key)) {
          continue;
        }
        errors.push(fail(location, `unknown field: ${key}`));
      }
    }
  }

  if (schema.type === 'array') {
    if (!Array.isArray(value)) {
      return;
    }
    const itemSchema = schema.items || {};
    for (const [index, item] of value.entries()) {
      validateValue(itemSchema, item, `${location}[${index}]`, errors);
    }
  }
}

function validateInputInternal(schema, input) {
  const value = applyDefaults(schema, input);
  const errors = [];

  if (!schema || typeof schema !== 'object') {
    return {
      ok: false,
      error: 'Schema must be an object.',
      value,
    };
  }

  validateValue(schema, value, '', errors);

  if (errors.length > 0) {
    return {
      ok: false,
      error: errors[0].error,
      errors,
      value,
    };
  }

  return {
    ok: true,
    value,
  };
}

export function applyDefaults(schema, input) {
  return applyDefaultsInner(schema, input);
}

function applyDefaultsInner(schema, input) {
  if (!schema || typeof schema !== 'object') {
    return clone(input);
  }

  const out = normalizeDefault(schema, input);
  return out;
}

export function rejectUnknownFields(schema, input) {
  const value = isObject(input) ? input : {};

  if (!schema || schema.type !== 'object' || !isObject(schema.properties)) {
    return {
      ok: true,
      unknown: [],
      path: '',
    };
  }

  const unknown = [];

  if (schema.additionalProperties === false) {
    const allowed = new Set(Object.keys(schema.properties));
    for (const key of Object.keys(value)) {
      if (!allowed.has(key)) {
        unknown.push(key);
      }
    }
  }

  return {
    ok: unknown.length === 0,
    unknown,
  };
}

export function validateInput(schema, input) {
  return validateInputInternal(schema, input);
}
