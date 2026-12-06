const crypto = require("crypto");
const mongoose = require("mongoose");
const StaffApplication = require("../models/StaffApplication");
const Department = require("../models/Department");
const User = require("../models/User");
const authService = require("../services/auth.service");
const brevoEmailService = require("../services/brevoEmail.service");
const notificationService = require("../services/notification.service");
const { logAudit } = require("../services/audit.service");
const { SPECIALIZATION_TO_DEPARTMENT } = require("../utils/constants");

const STAFF_ROLES = ["ADMIN", "DOCTOR", "RECEPTIONIST", "LAB_TECHNICIAN"];

const buildActivationUrl = (rawToken, req = null) => {
  const base = brevoEmailService.getFrontendBaseUrl(req);
  return `${base}/activate-account?token=${encodeURIComponent(rawToken)}`;
};

const generateReferenceId = () => {
  const now = new Date();
  const datePart = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  const randomPart = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `APP-${datePart}-${randomPart}`;
};

const formatApplication = (app) => ({
  id: app._id,
  referenceId: app.referenceId || "",
  name: app.name,
  email: app.email,
  phone: app.phone || "",
  requestedRole: app.requestedRole,
  positionLabel: brevoEmailService.getPositionLabel(app.requestedRole),
  qualification: app.qualification || "",
  experience: app.experience || "",
  specialization: app.specialization || "",
  medicalRegistrationNumber: app.medicalRegistrationNumber || "",
  department: app.department
    ? {
        id: app.department._id || app.department,
        name: app.department.name || ""
      }
    : null,
  preferredDepartment: app.preferredDepartment || "",
  skills: Array.isArray(app.skills) ? app.skills : [],
  message: app.message || "",
  status: app.status,
  activationStatus: app.activationStatus || "NOT_ISSUED",
  lastEmailStatus: app.lastEmailStatus || { sent: false },
  user: app.user
    ? {
        id: app.user._id || app.user,
        accountStatus: app.user.accountStatus || (app.user.isActive ? "ACTIVE" : "INACTIVE"),
        isActive: app.user.isActive ?? null
      }
    : null,
  reviewedBy: app.reviewedBy
    ? {
        id: app.reviewedBy._id || app.reviewedBy,
        name: app.reviewedBy.name || "",
        email: app.reviewedBy.email || "",
        role: app.reviewedBy.role || ""
      }
    : null,
  reviewedAt: app.reviewedAt || null,
  rejectionReason: app.rejectionReason || "",
  createdAt: app.createdAt,
  updatedAt: app.updatedAt
});

/**
 * POST /api/staff-applications (Public)
 * Persists application as PENDING (no User created), notifies admins in-app,
 * and sends Brevo acknowledgement email.
 */
const submitApplication = async (req, res) => {
  try {
    const {
      name,
      email,
      requestedRole,
      qualification,
      experience,
      specialization,
      medicalRegistrationNumber,
      departmentId,
      preferredDepartment,
      skills,
      message
    } = req.body;

    const existingPending = await StaffApplication.findOne({
      email,
      status: "PENDING"
    });
    if (existingPending) {
      return res.status(409).json({
        success: false,
        message: "A staff application with this email is already pending administrator review."
      });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account with this email address already exists in MedAssist."
      });
    }

    let resolvedDepartmentId = undefined;
    if (departmentId && mongoose.Types.ObjectId.isValid(departmentId)) {
      const dept = await Department.findById(departmentId).lean();
      if (dept) resolvedDepartmentId = dept._id;
    } else if (requestedRole === "DOCTOR" && specialization) {
      const mappedDeptName = SPECIALIZATION_TO_DEPARTMENT[specialization];
      if (mappedDeptName) {
        const mappedDept = await Department.findOne({
          name: new RegExp(`^${mappedDeptName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i")
        }).lean();
        if (mappedDept) resolvedDepartmentId = mappedDept._id;
      }
    }

    const referenceId = generateReferenceId();

    const application = await StaffApplication.create({
      referenceId,
      name,
      email,
      requestedRole,
      qualification,
      experience,
      specialization,
      medicalRegistrationNumber: medicalRegistrationNumber || "",
      ...(resolvedDepartmentId ? { department: resolvedDepartmentId } : {}),
      preferredDepartment: preferredDepartment || "",
      skills: Array.isArray(skills) ? skills : [],
      message,
      status: "PENDING",
      activationStatus: "NOT_ISSUED"
    });

    await notificationService.notifyAdminsNewStaffApplication(application);

    const emailDelivery = await brevoEmailService.sendApplicationSubmissionEmail({
      toEmail: application.email,
      applicantName: application.name,
      requestedRole: application.requestedRole,
      referenceId: application.referenceId
    });

    application.lastEmailStatus = {
      sent: Boolean(emailDelivery.sent),
      event: "APPLICATION_SUBMITTED",
      error: emailDelivery.sent ? "" : emailDelivery.error || "",
      attemptedAt: new Date()
    };
    await application.save();

    await logAudit({
      action: "CREATE",
      resourceType: "StaffApplication",
      resourceId: application._id,
      description: `Submitted ${requestedRole} staff application ${referenceId} for ${email}`,
      req,
      metadata: { requestedRole, email, referenceId, emailSent: emailDelivery.sent }
    });

    return res.status(201).json({
      success: true,
      message: "Staff application submitted successfully for administrator review.",
      data: {
        ...formatApplication(application),
        emailDelivery
      }
    });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }
    return res.status(500).json({
      success: false,
      message: "Failed to submit staff application"
    });
  }
};

/**
 * GET /api/staff-applications (ADMIN only)
 */
const listApplications = async (req, res) => {
  try {
    const status = String(req.query.status || "").trim().toUpperCase();
    const role = String(req.query.role || "").trim().toUpperCase();
    const search = String(req.query.search || "").trim();
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const filter = {};
    if (["PENDING", "APPROVED", "REJECTED"].includes(status)) {
      filter.status = status;
    }
    if (["DOCTOR", "RECEPTIONIST", "LAB_TECHNICIAN"].includes(role)) {
      filter.requestedRole = role;
    }
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(escaped, "i");
      filter.$or = [
        { name: regex },
        { email: regex },
        { referenceId: regex },
        { specialization: regex },
        { qualification: regex }
      ];
    }

    const [applications, filteredTotal, pendingCount, approvedCount, rejectedCount] =
      await Promise.all([
        StaffApplication.find(filter)
          .populate("reviewedBy", "name email role")
          .populate("user", "accountStatus isActive")
          .populate("department", "name")
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        StaffApplication.countDocuments(filter),
        StaffApplication.countDocuments({ status: "PENDING" }),
        StaffApplication.countDocuments({ status: "APPROVED" }),
        StaffApplication.countDocuments({ status: "REJECTED" })
      ]);

    return res.status(200).json({
      success: true,
      message: "Staff applications retrieved successfully",
      data: {
        applications: applications.map(formatApplication),
        pagination: {
          page,
          limit,
          total: filteredTotal,
          totalPages: Math.max(1, Math.ceil(filteredTotal / limit))
        },
        summary: {
          pending: pendingCount,
          approved: approvedCount,
          rejected: rejectedCount,
          total: pendingCount + approvedCount + rejectedCount
        }
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve staff applications"
    });
  }
};

/**
 * GET /api/staff-applications/:id (ADMIN only)
 */
const getApplicationById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid application ID"
      });
    }

    const application = await StaffApplication.findById(id)
      .populate("reviewedBy", "name email role")
      .populate("user", "accountStatus isActive")
      .populate("department", "name")
      .lean();

    if (!application) {
      return res.status(404).json({
        success: false,
        message: "Staff application not found"
      });
    }

    return res.status(200).json({
      success: true,
      message: "Staff application retrieved successfully",
      data: formatApplication(application)
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve staff application"
    });
  }
};

/**
 * PATCH /api/staff-applications/:id/approve (ADMIN only)
 * Marks application APPROVED, stores hashed 24h activation token, sends Brevo
 * approval email, and defers User account creation until activation submission.
 */
const approveApplication = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid application ID"
      });
    }

    const application = await StaffApplication.findById(id);
    if (!application) {
      return res.status(404).json({
        success: false,
        message: "Staff application not found"
      });
    }

    if (application.email === req.user.email.toLowerCase()) {
      return res.status(403).json({
        success: false,
        message: "Administrators cannot approve their own staff application"
      });
    }

    if (application.status !== "PENDING") {
      return res.status(409).json({
        success: false,
        message: `Application cannot be approved because its status is already ${application.status}`
      });
    }

    const existingUser = await User.findOne({ email: application.email });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "A user account with this email already exists in MedAssist"
      });
    }

    const { rawToken, tokenHash, expiresAt } = authService.generateActivationTokenPair();
    const activationUrl = buildActivationUrl(rawToken, req);

    application.status = "APPROVED";
    application.activationStatus = "PENDING_ACTIVATION";
    application.activationTokenHash = tokenHash;
    application.activationTokenExpiresAt = expiresAt;
    application.activationTokenUsedAt = undefined;
    application.reviewedBy = req.user._id;
    application.reviewedAt = new Date();
    application.rejectionReason = "";
    if (req.body?.departmentId && mongoose.Types.ObjectId.isValid(req.body.departmentId)) {
      application.department = req.body.departmentId;
    }
    await application.save();

    const emailDelivery = await brevoEmailService.sendApplicationApprovalEmail({
      toEmail: application.email,
      applicantName: application.name,
      requestedRole: application.requestedRole,
      referenceId: application.referenceId,
      activationUrl,
      expiresAt
    });

    application.lastEmailStatus = {
      sent: Boolean(emailDelivery.sent),
      event: "APPLICATION_APPROVED",
      error: emailDelivery.sent ? "" : emailDelivery.error || "",
      attemptedAt: new Date()
    };
    await application.save();
    await application.populate("reviewedBy", "name email role");

    await logAudit({
      userId: req.user._id,
      action: "APPROVE",
      resourceType: "StaffApplication",
      resourceId: application._id,
      description: `Approved ${application.requestedRole} application ${application.referenceId || application._id} for ${application.email} (pending activation)`,
      req,
      metadata: {
        requestedRole: application.requestedRole,
        emailSent: emailDelivery.sent
      }
    });

    return res.status(200).json({
      success: true,
      message: emailDelivery.sent
        ? "Application approved and activation email sent via Brevo."
        : "Application approved, but Brevo email delivery failed. You can retry sending or copy the activation link.",
      data: {
        application: formatApplication(application),
        activationExpiresAt: expiresAt,
        emailDelivery,
        activationUrl: emailDelivery.sent ? undefined : activationUrl
      }
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode ? error.message : "Failed to approve staff application"
    });
  }
};

/**
 * PATCH /api/staff-applications/:id/reject (ADMIN only)
 */
const rejectApplication = async (req, res) => {
  try {
    const { id } = req.params;
    const { rejectionReason } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid application ID"
      });
    }

    const application = await StaffApplication.findById(id);
    if (!application) {
      return res.status(404).json({
        success: false,
        message: "Staff application not found"
      });
    }

    if (application.email === req.user.email.toLowerCase()) {
      return res.status(403).json({
        success: false,
        message: "Administrators cannot reject their own application"
      });
    }

    if (application.status !== "PENDING") {
      return res.status(409).json({
        success: false,
        message: `Application cannot be rejected because its status is already ${application.status}`
      });
    }

    application.status = "REJECTED";
    application.activationStatus = "NOT_ISSUED";
    application.rejectionReason = rejectionReason;
    application.reviewedBy = req.user._id;
    application.reviewedAt = new Date();
    await application.save();

    const emailDelivery = await brevoEmailService.sendApplicationRejectionEmail({
      toEmail: application.email,
      applicantName: application.name,
      requestedRole: application.requestedRole,
      referenceId: application.referenceId,
      rejectionReason
    });

    application.lastEmailStatus = {
      sent: Boolean(emailDelivery.sent),
      event: "APPLICATION_REJECTED",
      error: emailDelivery.sent ? "" : emailDelivery.error || "",
      attemptedAt: new Date()
    };
    await application.save();
    await application.populate("reviewedBy", "name email role");

    await logAudit({
      userId: req.user._id,
      action: "REJECT",
      resourceType: "StaffApplication",
      resourceId: application._id,
      description: `Rejected ${application.requestedRole} application for ${application.email}`,
      req,
      metadata: {
        requestedRole: application.requestedRole,
        rejectionReason,
        emailSent: emailDelivery.sent
      }
    });

    return res.status(200).json({
      success: true,
      message: emailDelivery.sent
        ? "Staff application rejected and notification email sent via Brevo."
        : "Staff application rejected, but Brevo email delivery failed. You can retry sending.",
      data: {
        application: formatApplication(application),
        emailDelivery
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to reject staff application"
    });
  }
};

/**
 * POST /api/staff-applications/:id/regenerate-activation (ADMIN only)
 */
const regenerateActivationLink = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid application ID"
      });
    }

    const application = await StaffApplication.findById(id);
    if (!application) {
      return res.status(404).json({
        success: false,
        message: "Staff application not found"
      });
    }

    if (application.status !== "APPROVED") {
      return res.status(409).json({
        success: false,
        message: "Activation links can only be regenerated for approved applications"
      });
    }

    if (application.activationStatus === "ACTIVE" || application.user) {
      return res.status(409).json({
        success: false,
        message: "This staff account has already been activated"
      });
    }

    const { rawToken, tokenHash, expiresAt } = authService.generateActivationTokenPair();
    const activationUrl = buildActivationUrl(rawToken, req);

    application.activationStatus = "PENDING_ACTIVATION";
    application.activationTokenHash = tokenHash;
    application.activationTokenExpiresAt = expiresAt;
    application.activationTokenUsedAt = undefined;
    await application.save();

    const emailDelivery = await brevoEmailService.sendApplicationApprovalEmail({
      toEmail: application.email,
      applicantName: application.name,
      requestedRole: application.requestedRole,
      referenceId: application.referenceId,
      activationUrl,
      expiresAt
    });

    application.lastEmailStatus = {
      sent: Boolean(emailDelivery.sent),
      event: "APPLICATION_APPROVED",
      error: emailDelivery.sent ? "" : emailDelivery.error || "",
      attemptedAt: new Date()
    };
    await application.save();

    await logAudit({
      userId: req.user._id,
      action: "UPDATE",
      resourceType: "StaffApplication",
      resourceId: application._id,
      description: `Regenerated 24-hour activation link for ${application.email} (${application.requestedRole})`,
      req,
      metadata: { emailSent: emailDelivery.sent }
    });

    return res.status(200).json({
      success: true,
      message: emailDelivery.sent
        ? "New 24-hour activation link generated and emailed via Brevo."
        : "New 24-hour activation link generated, but Brevo email delivery failed.",
      data: {
        application: formatApplication(application),
        activationExpiresAt: expiresAt,
        emailDelivery,
        activationUrl: emailDelivery.sent ? undefined : activationUrl
      }
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode ? error.message : "Failed to regenerate activation link"
    });
  }
};

/**
 * POST /api/staff-applications/:id/retry-email (ADMIN only)
 */
const retryApplicationEmail = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid application ID"
      });
    }

    const application = await StaffApplication.findById(id);
    if (!application) {
      return res.status(404).json({
        success: false,
        message: "Staff application not found"
      });
    }

    if (application.status === "APPROVED" && application.activationStatus !== "ACTIVE") {
      return regenerateActivationLink(req, res);
    }

    let emailDelivery;
    let eventName;

    if (application.status === "PENDING") {
      eventName = "APPLICATION_SUBMITTED";
      emailDelivery = await brevoEmailService.sendApplicationSubmissionEmail({
        toEmail: application.email,
        applicantName: application.name,
        requestedRole: application.requestedRole,
        referenceId: application.referenceId
      });
    } else if (application.status === "REJECTED") {
      eventName = "APPLICATION_REJECTED";
      emailDelivery = await brevoEmailService.sendApplicationRejectionEmail({
        toEmail: application.email,
        applicantName: application.name,
        requestedRole: application.requestedRole,
        referenceId: application.referenceId,
        rejectionReason: application.rejectionReason || "Application was not selected."
      });
    } else {
      eventName = "ACCOUNT_ACTIVATED";
      emailDelivery = await brevoEmailService.sendAccountActivationConfirmationEmail({
        toEmail: application.email,
        applicantName: application.name,
        requestedRole: application.requestedRole,
        req
      });
    }

    application.lastEmailStatus = {
      sent: Boolean(emailDelivery.sent),
      event: eventName,
      error: emailDelivery.sent ? "" : emailDelivery.error || "",
      attemptedAt: new Date()
    };
    await application.save();

    return res.status(emailDelivery.sent ? 200 : 502).json({
      success: Boolean(emailDelivery.sent),
      message: emailDelivery.sent
        ? "Email sent successfully via Brevo."
        : `Brevo email delivery failed: ${emailDelivery.error || "Unknown error"}`,
      data: {
        application: formatApplication(application),
        emailDelivery
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to retry email delivery"
    });
  }
};

module.exports = {
  submitApplication,
  listApplications,
  getApplicationById,
  approveApplication,
  rejectApplication,
  regenerateActivationLink,
  retryApplicationEmail
};
