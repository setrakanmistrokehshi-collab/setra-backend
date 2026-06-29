/**
 * utils/apiError.js
 * Structured error class used throughout the app.
 * The global error handler (middleware/errorHandler.js) converts these to JSON.
 */

export class ApiError extends Error {
  constructor(status, message, code = null) {
    super(message);
    this.status = status;
    this.code = code || String(status);
  }

  static badRequest(msg, code)   { return new ApiError(400, msg, code); }
  static unauthorized(msg = 'Unauthorized') { return new ApiError(401, msg, 'UNAUTHORIZED'); }
  static forbidden(msg = 'Forbidden')       { return new ApiError(403, msg, 'FORBIDDEN'); }
  static notFound(msg = 'Not found')        { return new ApiError(404, msg, 'NOT_FOUND'); }
  static conflict(msg, code)     { return new ApiError(409, msg, code); }
  static internal(msg = 'Internal server error') { return new ApiError(500, msg, 'INTERNAL'); }
}
