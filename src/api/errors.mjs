function createApiError(status, code, message) {
  return {
    status,
    body: {
      ok: false,
      error: {
        code,
        message,
      },
    },
  };
}

export function badRequest(message) {
  return createApiError(400, 'INVALID_REQUEST', String(message || 'Invalid request.'));
}

export function unauthorized(message) {
  return createApiError(401, 'UNAUTHORIZED', String(message || 'Missing or invalid API key.'));
}

export function notFound(message) {
  return createApiError(404, 'NOT_FOUND', String(message || 'Not found.'));
}

export function methodNotAllowed(message) {
  return createApiError(405, 'METHOD_NOT_ALLOWED', String(message || 'Method not allowed.'));
}

export function payloadTooLarge(message) {
  return createApiError(413, 'PAYLOAD_TOO_LARGE', String(message || 'Request payload too large.'));
}

export function jobNotFinished(message) {
  return createApiError(409, 'JOB_NOT_FINISHED', String(message || 'Job is not finished.'));
}

export function internalError(message) {
  return createApiError(500, 'INTERNAL_ERROR', String(message || 'Internal server error.'));
}

export function writeErrorResponse(res, error) {
  const statusCode = Number.isFinite(error?.status) ? Number(error.status) : 500;
  const payload = error?.body || badRequest('Unexpected server error.').body;
  const raw = JSON.stringify(payload);

  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Length', String(Buffer.byteLength(raw)));
  res.end(raw);
}

export function writeJsonResponse(res, payload, status = 200) {
  const raw = JSON.stringify(payload);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Length', String(Buffer.byteLength(raw)));
  res.end(raw);
}
