const rateLimit = require("express-rate-limit");
const env = require("../config/env");

const isProd = env.nodeEnv === "production";

const createLimiter = ({ windowMs, maxProd, maxDev, message }) =>
  rateLimit({
    windowMs,
    max: isProd ? maxProd : maxDev,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message
    }
  });

// Rate limiter for login, registration, OTP, and activation endpoints
const authRateLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  maxProd: 30,
  maxDev: 120,
  message: "Too many authentication requests from this IP. Please try again shortly."
});

// Rate limiter for public staff recruitment form submissions
const recruitmentRateLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  maxProd: 15,
  maxDev: 60,
  message: "Too many recruitment submissions from this IP. Please try again later."
});

// Rate limiter for AI clinical summarization & explanation requests
const aiRateLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  maxProd: 25,
  maxDev: 100,
  message: "Too many AI explanation requests. Please wait a moment before trying again."
});

module.exports = {
  authRateLimiter,
  recruitmentRateLimiter,
  aiRateLimiter
};
