const express = require("express");
const router = express.Router();

const {
  register,
  verifyOtp,
  resendOtp,
  login,
  logout,
  getSession,
  getMe,
  refreshToken,
  verifyActivation,
  activateAccount,
  changePassword
} = require("../controllers/auth.controller");

const {
  registerSchema,
  verifyOtpSchema,
  resendOtpSchema,
  loginSchema,
  refreshSchema,
  activateAccountSchema,
  changePasswordSchema
} = require("../validators/auth.validator");

const { validate } = require("../middleware/validate.middleware");
const { authenticate } = require("../middleware/auth.middleware");
const { authRateLimiter } = require("../middleware/rateLimit.middleware");

// Public routes (rate-limited for credential/OTP/activation actions)
router.post("/register", authRateLimiter, validate(registerSchema), register);
router.post("/verify-otp", authRateLimiter, validate(verifyOtpSchema), verifyOtp);
router.post("/resend-otp", authRateLimiter, validate(resendOtpSchema), resendOtp);
router.post("/login", authRateLimiter, validate(loginSchema), login);
router.post("/logout", logout);
router.get("/session", getSession);
router.post("/refresh", authRateLimiter, validate(refreshSchema), refreshToken);
router.get("/activation/:token", verifyActivation);
router.post("/activate-account", authRateLimiter, validate(activateAccountSchema), activateAccount);

// Protected routes
router.get("/me", authenticate, getMe);
router.post("/change-password", authenticate, validate(changePasswordSchema), changePassword);

module.exports = router;
