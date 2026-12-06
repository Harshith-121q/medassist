const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../models/User");
const Patient = require("../models/Patient");
const Doctor = require("../models/Doctor");
const Department = require("../models/Department");
const StaffApplication = require("../models/StaffApplication");
const Session = require("../models/Session");
const otpService = require("./otp.service");
const env = require("../config/env");
const { generateUniquePatientId, ensurePatientId } = require("../utils/patientId");
const { SPECIALIZATION_TO_DEPARTMENT } = require("../utils/constants");

class AuthService {
  /**
   * Hash a plain password using bcryptjs
   */
  async hashPassword(password) {
    const salt = await bcrypt.genSalt(10);
    return bcrypt.hash(password, salt);
  }

  /**
   * Hash an activation token using SHA-256 (never store raw tokens in DB)
   */
  hashActivationToken(rawToken) {
    return crypto.createHash("sha256").update(String(rawToken || "")).digest("hex");
  }

  /**
   * Generate a single-use 24-hour staff account activation token pair
   */
  generateActivationTokenPair() {
    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = this.hashActivationToken(rawToken);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    return { rawToken, tokenHash, expiresAt };
  }

  /**
   * Verify a staff account activation token without consuming it
   */
  async verifyActivationToken(rawToken) {
    if (!rawToken || typeof rawToken !== "string" || rawToken.trim().length < 32) {
      const error = new Error("Activation token is missing or malformed. Please open the full link from your approval email.");
      error.statusCode = 400;
      error.errorCode = "TOKEN_INVALID";
      throw error;
    }

    const cleanToken = rawToken.trim();
    if (!/^[a-f0-9]{32,128}$/i.test(cleanToken)) {
      const error = new Error("Activation token format is invalid. Please request a fresh activation email from your administrator.");
      error.statusCode = 400;
      error.errorCode = "TOKEN_INVALID";
      throw error;
    }

    const tokenHash = this.hashActivationToken(cleanToken);
    const application = await StaffApplication.findOne({ activationTokenHash: tokenHash }).select(
      "+activationTokenHash +activationTokenExpiresAt +activationTokenUsedAt"
    );

    if (!application) {
      const error = new Error(
        "This activation link is invalid or has been replaced by a newer activation email. Please check your latest approval email or ask your administrator to resend the link."
      );
      error.statusCode = 400;
      error.errorCode = "TOKEN_NOT_FOUND";
      throw error;
    }

    if (application.status === "REJECTED") {
      const error = new Error("This staff application was rejected and is not eligible for account activation.");
      error.statusCode = 403;
      error.errorCode = "APPLICATION_REJECTED";
      throw error;
    }

    if (application.status !== "APPROVED") {
      const error = new Error("This staff application has not been approved for activation.");
      error.statusCode = 403;
      error.errorCode = "APPLICATION_NOT_APPROVED";
      throw error;
    }

    if (application.activationTokenUsedAt || application.activationStatus === "ACTIVE") {
      const error = new Error("This staff account has already been activated. Please sign in with your email and password.");
      error.statusCode = 409;
      error.errorCode = "TOKEN_ALREADY_USED";
      throw error;
    }

    if (!application.activationTokenExpiresAt || new Date() > application.activationTokenExpiresAt) {
      const error = new Error(
        "This activation link has expired. Please contact your clinic administrator for a new activation link."
      );
      error.statusCode = 410;
      error.errorCode = "TOKEN_EXPIRED";
      throw error;
    }

    return {
      name: application.name,
      email: application.email,
      requestedRole: application.requestedRole,
      referenceId: application.referenceId || "",
      expiresAt: application.activationTokenExpiresAt
    };
  }

  /**
   * Create and activate staff User account from an approved StaffApplication (single-use token)
   */
  async activateAccountWithToken({ token, phone, password }) {
    const cleanPhone = phone?.trim();
    if (!cleanPhone) {
      const error = new Error("Phone number is required");
      error.statusCode = 400;
      throw error;
    }

    const cleanToken = String(token || "").trim();
    if (!/^[a-f0-9]{32,128}$/i.test(cleanToken)) {
      const error = new Error("Activation token is invalid or malformed");
      error.statusCode = 400;
      error.errorCode = "TOKEN_INVALID";
      throw error;
    }

    const tokenHash = this.hashActivationToken(cleanToken);
    const topologyType = mongoose.connection.client?.topology?.description?.type || "";
    const supportsTransactions =
      topologyType === "ReplicaSetWithPrimary" || topologyType === "Sharded";

    let activatedResult = null;

    const runActivation = async (session = null) => {
      const sessionOpt = session ? { session } : {};
      const application = await StaffApplication.findOne(
        { activationTokenHash: tokenHash },
        null,
        sessionOpt
      ).select("+activationTokenHash +activationTokenExpiresAt +activationTokenUsedAt");

      if (!application) {
        const error = new Error(
          "This activation link is invalid or has been replaced by a newer activation email."
        );
        error.statusCode = 400;
        error.errorCode = "TOKEN_NOT_FOUND";
        throw error;
      }

      if (application.status === "REJECTED") {
        const error = new Error("This staff application was rejected and cannot be activated.");
        error.statusCode = 403;
        error.errorCode = "APPLICATION_REJECTED";
        throw error;
      }

      if (application.status !== "APPROVED") {
        const error = new Error("This staff application is not approved for activation");
        error.statusCode = 403;
        error.errorCode = "APPLICATION_NOT_APPROVED";
        throw error;
      }

      if (application.activationTokenUsedAt || application.activationStatus === "ACTIVE") {
        const error = new Error("This staff account has already been activated. Please sign in with your email and password.");
        error.statusCode = 409;
        error.errorCode = "TOKEN_ALREADY_USED";
        throw error;
      }

      if (!application.activationTokenExpiresAt || new Date() > application.activationTokenExpiresAt) {
        const error = new Error(
          "This activation link has expired. Please request a new activation link from your administrator."
        );
        error.statusCode = 410;
        error.errorCode = "TOKEN_EXPIRED";
        throw error;
      }

      const [existingEmailUser, existingPhoneUser] = await Promise.all([
        User.findOne({ email: application.email }, null, sessionOpt),
        User.findOne({ phone: cleanPhone }, null, sessionOpt)
      ]);

      if (existingEmailUser) {
        const error = new Error("An account with this email address already exists");
        error.statusCode = 409;
        throw error;
      }

      if (existingPhoneUser) {
        const error = new Error("An account with this phone number already exists");
        error.statusCode = 409;
        throw error;
      }

      const hashedPassword = await this.hashPassword(password);
      const staffRole = application.requestedRole;
      if (!["DOCTOR", "RECEPTIONIST", "LAB_TECHNICIAN"].includes(staffRole)) {
        const error = new Error("Invalid staff role on application");
        error.statusCode = 400;
        throw error;
      }

      let createdUser = null;
      let createdDoctor = null;

      try {
        const users = await User.create(
          [
            {
              name: application.name,
              email: application.email,
              phone: cleanPhone,
              password: hashedPassword,
              role: staffRole,
              accountStatus: "ACTIVE",
              isActive: true,
              isEmailVerified: true,
              isPhoneVerified: true
            }
          ],
          session ? { session } : undefined
        );
        createdUser = users[0];

        if (staffRole === "DOCTOR") {
          const expMatch = String(application.experience || "").match(/\d+/);
          const experienceYears = expMatch ? Math.max(0, parseInt(expMatch[0], 10)) : 0;
          let deptRef = application.department || undefined;
          if (!deptRef && application.specialization) {
            const mappedName = SPECIALIZATION_TO_DEPARTMENT[application.specialization];
            if (mappedName) {
              const deptDoc = await Department.findOne(
                { name: new RegExp(`^${mappedName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") },
                null,
                sessionOpt
              ).lean();
              if (deptDoc) deptRef = deptDoc._id;
            }
          }
          const doctors = await Doctor.create(
            [
              {
                user: createdUser._id,
                ...(deptRef ? { department: deptRef } : {}),
                specialization: application.specialization || "General Medicine",
                qualification: application.qualification || "",
                experienceYears,
                licenseNumber: application.medicalRegistrationNumber || "",
                bio: application.message || "",
                isAvailable: true
              }
            ],
            session ? { session } : undefined
          );
          createdDoctor = doctors[0];
        }

        application.user = createdUser._id;
        application.phone = cleanPhone;
        application.activationStatus = "ACTIVE";
        application.activationTokenUsedAt = new Date();
        // Retain hash alongside activationTokenUsedAt so repeat clicks return clear ALREADY_USED (409)
        application.activationTokenExpiresAt = undefined;
        await application.save(session ? { session } : undefined);

        activatedResult = {
          id: createdUser._id,
          name: createdUser.name,
          email: createdUser.email,
          phone: createdUser.phone,
          role: createdUser.role,
          accountStatus: createdUser.accountStatus,
          isActive: createdUser.isActive,
          doctorProfileId: createdDoctor ? createdDoctor._id : null,
          applicationId: application._id
        };
      } catch (err) {
        if (!session) {
          if (createdDoctor) await Doctor.deleteOne({ _id: createdDoctor._id }).catch(() => null);
          if (createdUser) await User.deleteOne({ _id: createdUser._id }).catch(() => null);
        }
        throw err;
      }
    };

    if (supportsTransactions) {
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          await runActivation(session);
        });
      } finally {
        await session.endSession();
      }
    } else {
      await runActivation(null);
    }

    return activatedResult;
  }

  /**
   * Compare plain password with hashed password
   */
  async comparePassword(password, hash) {
    return bcrypt.compare(password, hash);
  }

  /**
   * Generate JWT Access Token
   */
  generateAccessToken(user) {
    return jwt.sign(
      {
        id: user._id,
        role: user.role
      },
      env.jwt.secret,
      {
        expiresIn: env.jwt.expiresIn
      }
    );
  }

  /**
   * Generate JWT Refresh Token
   */
  generateRefreshToken(user) {
    return jwt.sign(
      {
        id: user._id,
        type: "refresh"
      },
      env.jwt.refreshSecret,
      {
        expiresIn: env.jwt.refreshExpiresIn
      }
    );
  }

  /**
   * Create a new session in database
   */
  async createSession({ userId, token, expiresAt, userAgent, ipAddress }) {
    return Session.create({
      user: userId,
      token,
      expiresAt,
      isRevoked: false,
      userAgent: userAgent || "",
      ipAddress: ipAddress || ""
    });
  }

  /**
   * Validate session token from database
   */
  async validateSession(token) {
    if (!token) return null;

    const session = await Session.findOne({ token, isRevoked: false });
    if (!session) return null;

    if (new Date() > session.expiresAt) {
      session.isRevoked = true;
      await session.save();
      return null;
    }

    return session;
  }

  /**
   * Revoke/invalidate session by token
   */
  async revokeSession(token) {
    if (!token) return;
    await Session.updateOne({ token }, { isRevoked: true });
  }

  /**
   * Patient registration with 6-digit Email OTP dispatch via Brevo
   */
  async registerPatient({
    name,
    email,
    password,
    phone,
    dateOfBirth,
    gender,
    address
  }) {
    const cleanEmail = email?.trim().toLowerCase();
    const cleanPhone = phone?.trim();
    if (!cleanEmail) {
      const error = new Error("Email address is required for registration");
      error.statusCode = 400;
      throw error;
    }
    if (!cleanPhone) {
      const error = new Error("Mobile number is required for registration");
      error.statusCode = 400;
      throw error;
    }

    const existingEmail = await User.findOne({ email: cleanEmail });
    if (existingEmail && (existingEmail.isEmailVerified || existingEmail.role !== "PATIENT")) {
      const error = new Error("An account with this email address already exists");
      error.statusCode = 409;
      throw error;
    }

    const hashedPassword = await this.hashPassword(password);
    const parsedDob = dateOfBirth ? new Date(dateOfBirth) : undefined;
    const cleanGender = gender ? String(gender).trim() : undefined;
    const cleanAddress = address !== undefined ? String(address).trim() : undefined;

    let user;
    let patientProfile;

    if (existingEmail) {
      // Allow unverified patient to re-register and refresh pending details before Email OTP confirmation
      existingEmail.name = name?.trim();
      existingEmail.phone = cleanPhone;
      existingEmail.password = hashedPassword;
      existingEmail.role = "PATIENT";
      existingEmail.accountStatus = "ACTIVE";
      existingEmail.isActive = true;
      existingEmail.isEmailVerified = false;
      user = await existingEmail.save();

      patientProfile = await Patient.findOne({ user: user._id });
      if (!patientProfile) {
        const patientId = await generateUniquePatientId();
        patientProfile = await Patient.create({
          patientId,
          user: user._id,
          phone: cleanPhone,
          ...(parsedDob && !Number.isNaN(parsedDob.getTime()) ? { dateOfBirth: parsedDob } : {}),
          ...(cleanGender ? { gender: cleanGender } : {}),
          ...(cleanAddress ? { address: cleanAddress } : {})
        });
      } else {
        await ensurePatientId(patientProfile);
        patientProfile.phone = cleanPhone;
        if (parsedDob && !Number.isNaN(parsedDob.getTime())) patientProfile.dateOfBirth = parsedDob;
        if (cleanGender) patientProfile.gender = cleanGender;
        if (cleanAddress !== undefined && cleanAddress !== "") patientProfile.address = cleanAddress;
        await patientProfile.save();
      }
    } else {
      user = await User.create({
        name: name?.trim(),
        email: cleanEmail,
        password: hashedPassword,
        phone: cleanPhone,
        role: "PATIENT",
        accountStatus: "ACTIVE",
        isActive: true,
        isEmailVerified: false,
        isPhoneVerified: false
      });

      try {
        const patientId = await generateUniquePatientId();
        patientProfile = await Patient.create({
          patientId,
          user: user._id,
          phone: cleanPhone,
          ...(parsedDob && !Number.isNaN(parsedDob.getTime()) ? { dateOfBirth: parsedDob } : {}),
          ...(cleanGender ? { gender: cleanGender } : {}),
          ...(cleanAddress ? { address: cleanAddress } : {})
        });
      } catch (patientErr) {
        await User.deleteOne({ _id: user._id }).catch(() => null);
        throw patientErr;
      }
    }

    const otpResult = await otpService.sendEmailOtp({
      email: user.email,
      name: user.name,
      purpose: "EMAIL_VERIFICATION"
    });

    return {
      user: {
        id: user._id,
        patientId: patientProfile?.patientId || "",
        name: user.name,
        email: user.email,
        phone: user.phone || "",
        role: user.role,
        accountStatus: user.accountStatus || "ACTIVE",
        isActive: user.isActive,
        isEmailVerified: user.isEmailVerified,
        isPhoneVerified: user.isPhoneVerified
      },
      verificationRequired: true,
      email: user.email,
      expiresInMinutes: otpResult.expiresInMinutes,
      emailSent: otpResult.emailSent,
      devOtp: otpResult.devOtp,
      message: otpResult.message
    };
  }

  /**
   * Verify 6-digit Email OTP and establish authenticated patient session
   */
  async verifyEmailOtp({ email, otp, userAgent, ipAddress }) {
    const cleanEmail = email?.trim().toLowerCase();

    await otpService.verifyEmailOtp({
      email: cleanEmail,
      otp,
      purpose: "EMAIL_VERIFICATION"
    });

    const user = await User.findOne({ email: cleanEmail });
    if (!user) {
      const error = new Error("User account associated with this email was not found");
      error.statusCode = 404;
      throw error;
    }

    user.isEmailVerified = true;
    user.accountStatus = "ACTIVE";
    user.isActive = true;
    await user.save();

    const patientProfile = await Patient.findOne({ user: user._id }).select("patientId").lean();

    const accessToken = this.generateAccessToken(user);
    const refreshToken = this.generateRefreshToken(user);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await this.createSession({
      userId: user._id,
      token: refreshToken,
      expiresAt,
      userAgent,
      ipAddress
    });

    return {
      user: {
        id: user._id,
        patientId: patientProfile?.patientId || "",
        name: user.name,
        email: user.email,
        phone: user.phone || "",
        role: user.role,
        accountStatus: user.accountStatus || "ACTIVE",
        isActive: user.isActive,
        isEmailVerified: user.isEmailVerified,
        isPhoneVerified: user.isPhoneVerified
      },
      accessToken,
      refreshToken
    };
  }

  /**
   * Resend Email Verification OTP
   */
  async resendEmailOtp({ email }) {
    if (!email) {
      const error = new Error("Email address is required");
      error.statusCode = 400;
      throw error;
    }

    const cleanEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: cleanEmail });
    if (!user) {
      const error = new Error("No account found with this email address");
      error.statusCode = 404;
      throw error;
    }

    if (user.isEmailVerified) {
      return {
        success: true,
        alreadyVerified: true,
        message: "This email address is already verified. You can sign in."
      };
    }

    const result = await otpService.sendEmailOtp({
      email: cleanEmail,
      name: user.name,
      purpose: "EMAIL_VERIFICATION"
    });

    return {
      success: true,
      email: cleanEmail,
      emailSent: result.emailSent,
      message: result.message,
      devOtp: result.devOtp
    };
  }

  /**
   * Verify Mobile OTP and activate user session
   */
  async verifyPhoneOtp({ phone, otp, userAgent, ipAddress }) {
    if (!phone || !otp) {
      const error = new Error("Phone number and OTP code are required");
      error.statusCode = 400;
      throw error;
    }

    const cleanPhone = phone.trim();

    // Verify OTP code
    await otpService.verifyOtp({
      phone: cleanPhone,
      otp,
      purpose: "PHONE_VERIFICATION"
    });

    // Locate user
    const user = await User.findOne({ phone: cleanPhone });
    if (!user) {
      const error = new Error("No registered account found with this phone number");
      error.statusCode = 404;
      throw error;
    }

    // Mark verified
    user.isPhoneVerified = true;
    user.isEmailVerified = true; // Auto-verify email upon mobile verification
    await user.save();

    // Create session and auth tokens
    const accessToken = this.generateAccessToken(user);
    const refreshToken = this.generateRefreshToken(user);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await this.createSession({
      userId: user._id,
      token: refreshToken,
      expiresAt,
      userAgent,
      ipAddress
    });

    const safeUser = {
      id: user._id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      accountStatus: user.accountStatus || "ACTIVE",
      isActive: user.isActive,
      isEmailVerified: user.isEmailVerified,
      isPhoneVerified: user.isPhoneVerified
    };

    return {
      user: safeUser,
      accessToken,
      refreshToken
    };
  }

  /**
   * Resend Mobile Verification OTP
   */
  async resendPhoneOtp({ phone }) {
    if (!phone) {
      const error = new Error("Phone number is required");
      error.statusCode = 400;
      throw error;
    }

    const cleanPhone = phone.trim();
    const user = await User.findOne({ phone: cleanPhone });

    if (!user) {
      const error = new Error("No account found with this mobile number");
      error.statusCode = 404;
      throw error;
    }

    if (user.isPhoneVerified) {
      return {
        success: true,
        alreadyVerified: true,
        message: "This mobile number is already verified. You can log in."
      };
    }

    const result = await otpService.sendOtp({
      phone: cleanPhone,
      email: user.email,
      purpose: "PHONE_VERIFICATION"
    });

    return {
      success: true,
      phone: cleanPhone,
      message: `A new verification code was sent to ${cleanPhone}`,
      devOtp: result.devOtp
    };
  }

  /**
   * Login user across all roles
   */
  async loginUser({ email, password, userAgent, ipAddress }) {
    const cleanEmail = email?.trim().toLowerCase();
    const user = await User.findOne({ email: cleanEmail }).select("+password");
    if (!user) {
      const pendingApp = await StaffApplication.findOne({
        email: cleanEmail,
        status: "APPROVED",
        activationStatus: "PENDING_ACTIVATION"
      }).lean();
      if (pendingApp) {
        const error = new Error(
          "Your application is approved and awaiting account activation. Please open your activation link to set your password."
        );
        error.statusCode = 403;
        throw error;
      }

      const error = new Error("Invalid email or password");
      error.statusCode = 401;
      throw error;
    }

    if (user.accountStatus === "PENDING_ACTIVATION" || !user.password) {
      const error = new Error(
        "Your account is pending activation. Please open your activation link to set a password first."
      );
      error.statusCode = 403;
      throw error;
    }

    const isMatch = await this.comparePassword(password, user.password);
    if (!isMatch) {
      const error = new Error("Invalid email or password");
      error.statusCode = 401;
      throw error;
    }

    if (!user.isActive || user.accountStatus === "INACTIVE") {
      const error = new Error("Your account has been deactivated. Please contact support.");
      error.statusCode = 403;
      throw error;
    }

    // Require email OTP verification before unverified patients can sign in
    if (user.role === "PATIENT" && !user.isEmailVerified) {
      const otpResult = await otpService
        .sendEmailOtp({
          email: user.email,
          name: user.name,
          purpose: "EMAIL_VERIFICATION"
        })
        .catch(() => null);

      const error = new Error(
        "Please verify your email address using the 6-digit OTP sent to your email."
      );
      error.statusCode = 403;
      error.requiresEmailVerification = true;
      error.email = user.email;
      error.devOtp = otpResult?.devOtp;
      throw error;
    }

    const accessToken = this.generateAccessToken(user);
    const refreshToken = this.generateRefreshToken(user);

    // Refresh token expiry: default 7 days
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await this.createSession({
      userId: user._id,
      token: refreshToken,
      expiresAt,
      userAgent,
      ipAddress
    });

    const safeUser = {
      id: user._id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      accountStatus: user.accountStatus || "ACTIVE",
      isActive: user.isActive,
      isEmailVerified: user.isEmailVerified,
      isPhoneVerified: user.isPhoneVerified
    };

    return {
      user: safeUser,
      accessToken,
      refreshToken
    };
  }

  /**
   * Build safe public user payload for authenticated session responses
   */
  formatSessionUser(user) {
    return {
      id: user._id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      accountStatus: user.accountStatus || "ACTIVE",
      isActive: user.isActive,
      isEmailVerified: user.isEmailVerified,
      isPhoneVerified: user.isPhoneVerified
    };
  }

  /**
   * Resolve current optional session from access token or refresh token without
   * triggering 401/400 errors for unauthenticated guests.
   */
  async resolveSession(accessToken, refreshToken) {
    if (accessToken) {
      try {
        const decoded = jwt.verify(accessToken, env.jwt.secret);
        const user = await User.findById(decoded.id);
        if (
          user &&
          user.isActive &&
          user.accountStatus !== "PENDING_ACTIVATION" &&
          user.accountStatus !== "INACTIVE"
        ) {
          return {
            authenticated: true,
            user: this.formatSessionUser(user),
            newAccessToken: null
          };
        }
      } catch (err) {
        // Access token expired or invalid — fall through to silent refresh check
      }
    }

    if (refreshToken) {
      try {
        const refreshed = await this.refreshAccessToken(refreshToken);
        return {
          authenticated: true,
          user: refreshed.user,
          newAccessToken: refreshed.accessToken
        };
      } catch (err) {
        // Refresh token invalid or expired — treat as signed-out guest
      }
    }

    return {
      authenticated: false,
      user: null,
      newAccessToken: null
    };
  }

  /**
   * Refresh access token using refresh token
   */
  async refreshAccessToken(refreshToken) {
    if (!refreshToken) {
      const error = new Error("Refresh token is required");
      error.statusCode = 400;
      throw error;
    }

    // Verify JWT integrity
    try {
      jwt.verify(refreshToken, env.jwt.refreshSecret);
    } catch (err) {
      const error = new Error("Invalid or expired refresh token");
      error.statusCode = 401;
      throw error;
    }

    const session = await this.validateSession(refreshToken);
    if (!session) {
      const error = new Error("Session has expired or been revoked. Please log in again.");
      error.statusCode = 401;
      throw error;
    }

    const user = await User.findById(session.user);
    if (!user || !user.isActive || user.accountStatus === "PENDING_ACTIVATION" || user.accountStatus === "INACTIVE") {
      const error = new Error("User associated with session is no longer active");
      error.statusCode = 401;
      throw error;
    }

    const newAccessToken = this.generateAccessToken(user);

    return {
      accessToken: newAccessToken,
      user: this.formatSessionUser(user)
    };
  }

  /**
   * Verify current password and update to a new hashed password for an authenticated user
   */
  async changePassword({ userId, currentPassword, newPassword }) {
    const user = await User.findById(userId).select("+password");
    if (!user || !user.password) {
      const error = new Error("User account not found or password not initialized");
      error.statusCode = 404;
      throw error;
    }

    const matchesCurrent = await this.comparePassword(currentPassword, user.password);
    if (!matchesCurrent) {
      const error = new Error("Current password is incorrect");
      error.statusCode = 401;
      throw error;
    }

    const isSame = await this.comparePassword(newPassword, user.password);
    if (isSame) {
      const error = new Error("New password must be different from your current password");
      error.statusCode = 400;
      throw error;
    }

    user.password = await this.hashPassword(newPassword);
    await user.save();

    return this.formatSessionUser(user);
  }
}

module.exports = new AuthService();
