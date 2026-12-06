const jwt = require("jsonwebtoken");
const authService = require("../services/auth.service");
const brevoEmailService = require("../services/brevoEmail.service");
const { logAudit } = require("../services/audit.service");
const env = require("../config/env");

const getCookieOptions = (maxAgeMs) => {
  const isProduction = env.nodeEnv === "production";
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    maxAge: maxAgeMs,
    path: "/"
  };
};

const register = async (req, res) => {
  try {
    const { name, email, password, phone, dateOfBirth, gender, address } = req.body;

    const registrationData = await authService.registerPatient({
      name,
      email,
      password,
      phone,
      dateOfBirth,
      gender,
      address
    });

    await logAudit({
      userId: registrationData.user?.id,
      action: "CREATE",
      resourceType: "User",
      resourceId: registrationData.user?.id,
      description: `Patient registration initiated for ${registrationData.user?.email} (awaiting Email OTP verification)`,
      req,
      metadata: {
        role: "PATIENT",
        patientId: registrationData.user?.patientId || "",
        emailSent: registrationData.emailSent
      }
    });

    return res.status(201).json({
      success: true,
      message: registrationData.message || "Verification OTP sent to your email address.",
      data: registrationData
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "An account with this email address already exists"
      });
    }
    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }
    const statusCode = error.statusCode || 500;
    const message = error.statusCode
      ? error.message
      : "Failed to register patient";

    return res.status(statusCode).json({
      success: false,
      message
    });
  }
};

const verifyOtp = async (req, res) => {
  try {
    const { email, phone, otp } = req.body;
    const userAgent = req.headers["user-agent"] || "";
    const ipAddress = req.ip || req.connection?.remoteAddress || "";

    const { user, accessToken, refreshToken } = email
      ? await authService.verifyEmailOtp({ email, otp, userAgent, ipAddress })
      : await authService.verifyPhoneOtp({ phone, otp, userAgent, ipAddress });

    // 1 day for access token cookie
    res.cookie("token", accessToken, getCookieOptions(24 * 60 * 60 * 1000));
    // 7 days for refresh token cookie
    res.cookie("refreshToken", refreshToken, getCookieOptions(7 * 24 * 60 * 60 * 1000));

    await logAudit({
      userId: user?.id,
      action: "UPDATE",
      resourceType: "User",
      resourceId: user?.id,
      description: `${email ? "Email" : "Mobile"} OTP verified for ${user?.email}`,
      req,
      metadata: { method: email ? "EMAIL_OTP" : "PHONE_OTP", role: user?.role }
    });

    return res.status(200).json({
      success: true,
      message: email ? "Email verified and login successful" : "Mobile number verified and login successful",
      data: {
        user,
        token: accessToken
      }
    });
  } catch (error) {
    const statusCode = error.statusCode || 500;
    const message = error.message || "Verification failed";

    return res.status(statusCode).json({
      success: false,
      message
    });
  }
};

const resendOtp = async (req, res) => {
  try {
    const { email, phone } = req.body;
    const result = email
      ? await authService.resendEmailOtp({ email })
      : await authService.resendPhoneOtp({ phone });

    return res.status(200).json({
      success: true,
      message: result.message,
      data: result
    });
  } catch (error) {
    const statusCode = error.statusCode || 500;
    const message = error.message || "Failed to resend OTP";

    return res.status(statusCode).json({
      success: false,
      message
    });
  }
};

const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    const userAgent = req.headers["user-agent"] || "";
    const ipAddress = req.ip || req.connection?.remoteAddress || "";

    const { user, accessToken, refreshToken } = await authService.loginUser({
      email,
      password,
      userAgent,
      ipAddress
    });

    // 1 day for access token cookie
    res.cookie("token", accessToken, getCookieOptions(24 * 60 * 60 * 1000));
    // 7 days for refresh token cookie
    res.cookie("refreshToken", refreshToken, getCookieOptions(7 * 24 * 60 * 60 * 1000));

    await logAudit({
      userId: user.id,
      action: "LOGIN",
      resourceType: "User",
      resourceId: user.id,
      description: `User logged in (${user.email}, role: ${user.role})`,
      req,
      metadata: { role: user.role }
    });

    return res.status(200).json({
      success: true,
      message: "Login successful",
      data: {
        user,
        token: accessToken
      }
    });
  } catch (error) {
    const statusCode = error.statusCode || 500;
    const message = error.statusCode ? error.message : "Authentication failed";

    return res.status(statusCode).json({
      success: false,
      message,
      requiresEmailVerification: error.requiresEmailVerification || false,
      requiresPhoneVerification: error.requiresPhoneVerification || false,
      email: error.email,
      phone: error.phone,
      devOtp: error.devOtp
    });
  }
};

const logout = async (req, res) => {
  try {
    const refreshToken =
      req.cookies?.refreshToken || req.body?.refreshToken;
    const accessToken = req.cookies?.token || req.cookies?.accessToken;

    let actorId = null;
    if (accessToken) {
      try {
        actorId = jwt.verify(accessToken, env.jwt.secret)?.id || null;
      } catch {
        // Ignore expired access token during logout audit lookup
      }
    }
    if (!actorId && refreshToken) {
      try {
        actorId = jwt.verify(refreshToken, env.jwt.refreshSecret)?.id || null;
      } catch {
        // Ignore expired refresh token during logout audit lookup
      }
    }

    if (refreshToken) {
      await authService.revokeSession(refreshToken);
    }

    if (actorId) {
      await logAudit({
        userId: actorId,
        action: "LOGOUT",
        resourceType: "User",
        resourceId: actorId,
        description: "User logged out and session revoked",
        req
      });
    }

    // Clear cookies
    const clearOptions = {
      httpOnly: true,
      secure: env.nodeEnv === "production",
      sameSite: env.nodeEnv === "production" ? "none" : "lax",
      path: "/"
    };

    res.clearCookie("token", clearOptions);
    res.clearCookie("refreshToken", clearOptions);

    return res.status(200).json({
      success: true,
      message: "Logged out successfully"
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Logout failed"
    });
  }
};

const getSession = async (req, res) => {
  try {
    let accessToken = req.cookies?.token || req.cookies?.accessToken || null;
    if (!accessToken && req.headers.authorization?.startsWith("Bearer ")) {
      accessToken = req.headers.authorization.split(" ")[1];
    }

    const refreshToken = req.cookies?.refreshToken || null;
    const session = await authService.resolveSession(accessToken, refreshToken);

    if (session.newAccessToken) {
      res.cookie("token", session.newAccessToken, getCookieOptions(24 * 60 * 60 * 1000));
    }

    return res.status(200).json({
      success: true,
      authenticated: session.authenticated,
      message: session.authenticated ? "Active session retrieved" : "No active session",
      data: session.user
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      authenticated: false,
      message: "Failed to check authentication session",
      data: null
    });
  }
};

const getMe = async (req, res) => {
  try {
    return res.status(200).json({
      success: true,
      message: "Current user retrieved successfully",
      data: authService.formatSessionUser(req.user)
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve user profile"
    });
  }
};

const refreshToken = async (req, res) => {
  try {
    const token = req.cookies?.refreshToken || req.body?.refreshToken;

    const { accessToken, user } = await authService.refreshAccessToken(token);

    // Update access token cookie
    res.cookie("token", accessToken, getCookieOptions(24 * 60 * 60 * 1000));

    return res.status(200).json({
      success: true,
      message: "Token refreshed successfully",
      data: {
        token: accessToken,
        user
      }
    });
  } catch (error) {
    const statusCode = error.statusCode || 500;
    const message = error.statusCode ? error.message : "Token refresh failed";

    return res.status(statusCode).json({
      success: false,
      message
    });
  }
};

const verifyActivation = async (req, res) => {
  try {
    const info = await authService.verifyActivationToken(req.params.token);
    return res.status(200).json({
      success: true,
      message: "Activation token is valid",
      data: info
    });
  } catch (error) {
    const statusCode = error.statusCode || 500;
    return res.status(statusCode).json({
      success: false,
      code: error.errorCode || undefined,
      message: error.statusCode ? error.message : "Failed to verify activation token"
    });
  }
};

const activateAccount = async (req, res) => {
  try {
    const { token, phone, password } = req.body;
    const activatedUser = await authService.activateAccountWithToken({
      token,
      phone,
      password
    });

    const emailDelivery = await brevoEmailService.sendAccountActivationConfirmationEmail({
      toEmail: activatedUser.email,
      applicantName: activatedUser.name,
      requestedRole: activatedUser.role,
      req
    });

    await logAudit({
      userId: activatedUser.id,
      action: "VERIFY",
      resourceType: "User",
      resourceId: activatedUser.id,
      description: `Staff account created & activated for ${activatedUser.email} (${activatedUser.role})`,
      req,
      metadata: {
        applicationId: activatedUser.applicationId,
        emailSent: emailDelivery.sent
      }
    });

    return res.status(200).json({
      success: true,
      message: "Account activated successfully. You can now sign in with your email and password.",
      data: {
        ...activatedUser,
        emailDelivery
      }
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "An account with this email or phone number already exists"
      });
    }
    const statusCode = error.statusCode || 500;
    return res.status(statusCode).json({
      success: false,
      code: error.errorCode || undefined,
      message: error.statusCode ? error.message : "Failed to activate account"
    });
  }
};

const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const updatedUser = await authService.changePassword({
      userId: req.user._id,
      currentPassword,
      newPassword
    });

    await logAudit({
      userId: req.user._id,
      action: "UPDATE",
      resourceType: "User",
      resourceId: req.user._id,
      description: `User changed account password (${req.user.email})`,
      req
    });

    return res.status(200).json({
      success: true,
      message: "Password updated successfully",
      data: updatedUser
    });
  } catch (error) {
    const statusCode = error.statusCode || 500;
    return res.status(statusCode).json({
      success: false,
      message: error.statusCode ? error.message : "Failed to update password"
    });
  }
};

module.exports = {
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
};
