const mongoose = require("mongoose");
const User = require("../models/User");
const Doctor = require("../models/Doctor");
const Patient = require("../models/Patient");
const Session = require("../models/Session");
const { logAudit } = require("../services/audit.service");

const STAFF_ROLES = ["ADMIN", "DOCTOR", "RECEPTIONIST", "LAB_TECHNICIAN"];
const ALLOWED_ROLES = ["ADMIN", "DOCTOR", "RECEPTIONIST", "LAB_TECHNICIAN", "PATIENT"];

const sanitizeUser = (u) => ({
  id: u._id,
  name: u.name,
  email: u.email,
  phone: u.phone || "",
  role: u.role,
  accountStatus: u.accountStatus || (u.isActive ? "ACTIVE" : "INACTIVE"),
  isActive: Boolean(u.isActive),
  isEmailVerified: Boolean(u.isEmailVerified),
  isPhoneVerified: Boolean(u.isPhoneVerified),
  createdAt: u.createdAt,
  updatedAt: u.updatedAt
});

/**
 * GET /api/users (ADMIN only)
 * Paginated, searchable, filterable user & staff directory with summary counts.
 */
const listUsers = async (req, res) => {
  try {
    const search = String(req.query.search || "").trim();
    const role = String(req.query.role || "").trim().toUpperCase();
    const status = String(req.query.status || "").trim().toLowerCase();
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const skip = (page - 1) * limit;

    const filter = {};

    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(escaped, "i");
      filter.$or = [{ name: regex }, { email: regex }];
    }

    if (role === "STAFF") {
      filter.role = { $in: STAFF_ROLES };
    } else if (ALLOWED_ROLES.includes(role)) {
      filter.role = role;
    }

    if (status === "active") {
      filter.isActive = true;
    } else if (status === "inactive") {
      filter.isActive = false;
    }

    const [
      users,
      filteredTotal,
      totalUsers,
      totalDoctors,
      totalReceptionists,
      totalLabTechnicians,
      totalPatients,
      activeStaff,
      inactiveStaff
    ] = await Promise.all([
      User.find(filter)
        .select("-password")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      User.countDocuments(filter),
      User.countDocuments(),
      User.countDocuments({ role: "DOCTOR" }),
      User.countDocuments({ role: "RECEPTIONIST" }),
      User.countDocuments({ role: "LAB_TECHNICIAN" }),
      User.countDocuments({ role: "PATIENT" }),
      User.countDocuments({ role: { $in: STAFF_ROLES }, isActive: true }),
      User.countDocuments({ role: { $in: STAFF_ROLES }, isActive: false })
    ]);

    return res.status(200).json({
      success: true,
      message: "Registered users retrieved successfully",
      data: {
        users: users.map(sanitizeUser),
        pagination: {
          page,
          limit,
          total: filteredTotal,
          totalPages: Math.max(1, Math.ceil(filteredTotal / limit))
        },
        summary: {
          totalUsers,
          totalDoctors,
          totalReceptionists,
          totalLabTechnicians,
          totalPatients,
          activeStaff,
          inactiveStaff
        }
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve users"
    });
  }
};

/**
 * GET /api/users/:id (ADMIN only)
 */
const getUserById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID"
      });
    }

    const user = await User.findById(id).select("-password").lean();
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    let profile = null;
    if (user.role === "DOCTOR") {
      profile = await Doctor.findOne({ user: user._id }).populate("department", "name").lean();
    } else if (user.role === "PATIENT") {
      profile = await Patient.findOne({ user: user._id })
        .select("dateOfBirth gender bloodGroup phone address emergencyContact createdAt")
        .lean();
    }

    return res.status(200).json({
      success: true,
      message: "User details retrieved successfully",
      data: {
        ...sanitizeUser(user),
        profile
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve user details"
    });
  }
};

/**
 * PATCH /api/users/:id/status (ADMIN only)
 * Activate or deactivate a user account and revoke active refresh sessions if deactivated.
 */
const updateUserStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { isActive } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID"
      });
    }

    if (String(id) === String(req.user._id) && isActive === false) {
      return res.status(400).json({
        success: false,
        message: "You cannot deactivate your own active administrator account"
      });
    }

    const target = await User.findById(id).select("-password");
    if (!target) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    if (target.accountStatus === "PENDING_ACTIVATION" && isActive === true) {
      return res.status(400).json({
        success: false,
        message: "Account is awaiting password setup via its activation link and cannot be manually activated"
      });
    }

    const previousState = target.isActive;
    target.isActive = isActive;
    if (target.accountStatus !== "PENDING_ACTIVATION") {
      target.accountStatus = isActive ? "ACTIVE" : "INACTIVE";
    }
    await target.save();

    if (!isActive) {
      await Session.updateMany(
        { user: target._id, isRevoked: false },
        { isRevoked: true }
      );
    }

    await logAudit({
      userId: req.user._id,
      action: "UPDATE",
      resourceType: "User",
      resourceId: target._id,
      description: `${isActive ? "Activated" : "Deactivated"} ${target.role} account (${target.email})`,
      req,
      metadata: {
        previousIsActive: previousState,
        newIsActive: isActive,
        targetRole: target.role
      }
    });

    return res.status(200).json({
      success: true,
      message: `Account ${isActive ? "activated" : "deactivated"} successfully`,
      data: sanitizeUser(target)
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to update account status"
    });
  }
};

module.exports = {
  listUsers,
  getUserById,
  updateUserStatus
};
