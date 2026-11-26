class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', details = null) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    code: 'NOT_FOUND',
    message: `Route ${req.method} ${req.originalUrl} not found.`,
  });
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  let statusCode = err.statusCode || 500;
  let code = err.code || 'INTERNAL_ERROR';
  let message = err.isOperational
    ? err.message
    : 'An unexpected server error occurred. Please try again.';
  let details = err.details || null;

  // Malformed JSON payload
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    statusCode = 400;
    code = 'INVALID_JSON';
    message = 'Request body contains invalid JSON.';
  }

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    statusCode = 400;
    code = 'VALIDATION_ERROR';
    message = 'Please check the submitted registration details.';
    details = Object.values(err.errors).reduce((acc, fieldErr) => {
      acc[fieldErr.path] = fieldErr.message;
      return acc;
    }, {});
  }

  // Mongoose CastError (invalid ObjectId)
  if (err.name === 'CastError') {
    statusCode = 400;
    code = 'INVALID_IDENTIFIER';
    message = 'Invalid registration identifier provided.';
  }

  // MongoDB duplicate key error
  if (err.code === 11000) {
    statusCode = 409;
    code = 'DUPLICATE_RECORD';
    message = 'A duplicate payment or registration request was detected. Please retry.';
  }

  // Log safely without exposing secrets, headers, or request payloads
  if (statusCode >= 500) {
    console.error(`[Error] ${req.method} ${req.path} -> ${statusCode} (${code}): ${err.message}`);
  }

  const responsePayload = {
    success: false,
    code,
    message,
  };

  if (details) {
    responsePayload.errors = details;
  }

  return res.status(statusCode).json(responsePayload);
}

module.exports = {
  AppError,
  notFoundHandler,
  errorHandler,
};
