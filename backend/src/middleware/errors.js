export class ApiError extends Error {
  constructor(status, code, message, details = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function notFound(_req, _res, next) {
  next(new ApiError(404, 'NOT_FOUND', 'Resource not found.'));
}

const invalidPath = new ApiError(400, 'INVALID_PATH', 'Request path contains an invalid parameter.');

const parserErrors = new Map([
  ['entity.parse.failed', new ApiError(400, 'INVALID_JSON', 'Request body must contain valid JSON.')],
  ['entity.too.large', new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Request body exceeds the size limit.')],
  ['charset.unsupported', new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Request charset is unsupported.')],
  ['encoding.unsupported', new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Request encoding is unsupported.')],
]);

export function handleError(error, _req, res, _next) {
  if (res.headersSent) {
    // Close an incomplete response without forwarding a sensitive error to Express logging.
    res.destroy();
    return;
  }
  let safeError = error instanceof ApiError ? error : parserErrors.get(error?.type);
  // Express sets status 400 when it cannot decode a route parameter.
  if (error instanceof URIError && error.status === 400) safeError = invalidPath;
  const { status, code, message, details } = safeError ??
    new ApiError(500, 'INTERNAL_ERROR', 'An unexpected error occurred.');
  res.status(status).json({ error: { code, message, details } });
}
