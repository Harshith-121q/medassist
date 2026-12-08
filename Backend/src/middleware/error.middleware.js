// Centralized Express error-handling and unknown-route middlewares

const env = require("../config/env");

const notFoundHandler = (req, res, next) => {
  res.status(404).json({
    success: false,
    message: `API endpoint not found: ${req.method} ${req.originalUrl}`
  });
};

const errorHandler = (err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  let statusCode = err.statusCode || 500;
  let message = err.message || "Internal server error";

  if (err.code === 11000) {
    statusCode = 409;
    const duplicateFields = err.keyPattern ? Object.keys(err.keyPattern).join(", ") : "field";
    message = `Duplicate value detected for ${duplicateFields}`;
  } else if (err.name === "ValidationError") {
    statusCode = 400;
    const details = Object.values(err.errors || {}).map((e) => e.message);
    message = details.length ? details.join("; ") : err.message;
  } else if (err.name === "CastError") {
    statusCode = 400;
    message = `Invalid identifier format for ${err.path || "resource"}`;
  } else if (err.name === "JsonWebTokenError" || err.name === "TokenExpiredError") {
    statusCode = 401;
    message = "Invalid or expired authentication token";
  } else if (err.type === "entity.parse.failed") {
    statusCode = 400;
    message = "Malformed JSON request payload";
  }

  if (statusCode >= 500) {
    console.error(`[ErrorHandler] ${req.method} ${req.originalUrl}:`, err.stack || err.message);
    if (
      (process.env.NODE_ENV || env.nodeEnv) === "production" &&
      !err.exposePublicMessage &&
      ![502, 503, 504].includes(statusCode)
    ) {
      message = "An unexpected server error occurred";
    }
  }

  return res.status(statusCode).json({
    success: false,
    ...(err.code ? { code: err.code } : {}),
    message
  });
};

module.exports = {
  notFoundHandler,
  errorHandler
};
