const crypto = require("crypto");
const mongoose = require("mongoose");
const Patient = require("../models/Patient");
const User = require("../models/User");
const Appointment = require("../models/Appointment");
const authService = require("../services/auth.service");
const { logAudit } = require("../services/audit.service");
const { generateUniquePatientId, ensurePatientId } = require("../utils/patientId");

/**
 * Derive Patient record strictly from authenticated req.user._id
 */
const resolveAuthenticatedPatient = async (user) => {
  let patient = await Patient.findOne({ user: user._id });
  if (!patient) {
    const patientId = await generateUniquePatientId();
    patient = await Patient.create({
      patientId,
      user: user._id,
      phone: user.phone || ""
    });
  } else {
    await ensurePatientId(patient);
  }
  return patient;
};

const formatPatientProfile = (user, patient) => ({
  id: patient._id,
  patientId: patient.patientId || "",
  userId: user._id,
  name: user.name,
  email: user.email,
  phone: patient.phone || user.phone || "",
  role: user.role,
  isEmailVerified: Boolean(user.isEmailVerified),
  isPhoneVerified: Boolean(user.isPhoneVerified),
  dateOfBirth: patient.dateOfBirth || null,
  gender: patient.gender || "",
  bloodGroup: patient.bloodGroup || "",
  address: patient.address || "",
  emergencyContact: {
    name: patient.emergencyContact?.name || "",
    relationship: patient.emergencyContact?.relationship || "",
    phone: patient.emergencyContact?.phone || ""
  },
  allergies: Array.isArray(patient.allergies) ? patient.allergies : [],
  medicalHistory: Array.isArray(patient.medicalHistory) ? patient.medicalHistory : [],
  profilePhoto: patient.profilePhoto || "",
  createdAt: patient.createdAt,
  updatedAt: patient.updatedAt
});

/**
 * GET /api/patients/me
 */
const getMyProfile = async (req, res) => {
  try {
    const patient = await resolveAuthenticatedPatient(req.user);

    return res.status(200).json({
      success: true,
      message: "Patient profile retrieved successfully",
      data: formatPatientProfile(req.user, patient)
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve patient profile"
    });
  }
};

/**
 * PUT /api/patients/me
 * Only permits personal & contact details; clinical fields remain read-only.
 */
const updateMyProfile = async (req, res) => {
  try {
    const { name, phone, dateOfBirth, gender, address, emergencyContact } = req.body;
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Authenticated user not found"
      });
    }

    const patient = await resolveAuthenticatedPatient(user);

    if (phone !== undefined && phone !== user.phone) {
      const existingPhoneUser = await User.findOne({
        phone,
        _id: { $ne: user._id }
      });
      if (existingPhoneUser) {
        return res.status(409).json({
          success: false,
          message: "Another account is already using this phone number"
        });
      }
      user.phone = phone;
      patient.phone = phone;
    }

    if (name !== undefined) {
      user.name = name;
    }

    if (dateOfBirth !== undefined) {
      patient.dateOfBirth = dateOfBirth ? new Date(dateOfBirth) : null;
    }

    if (gender !== undefined) {
      patient.gender = gender || undefined;
    }

    if (address !== undefined) {
      patient.address = address;
    }

    if (emergencyContact !== undefined) {
      patient.emergencyContact = {
        name: emergencyContact.name ?? patient.emergencyContact?.name ?? "",
        relationship: emergencyContact.relationship ?? patient.emergencyContact?.relationship ?? "",
        phone: emergencyContact.phone ?? patient.emergencyContact?.phone ?? ""
      };
    }

    await Promise.all([user.save(), patient.save()]);

    await logAudit({
      userId: user._id,
      action: "UPDATE",
      resourceType: "Patient",
      resourceId: patient._id,
      description: "Patient updated personal profile details",
      req
    });

    return res.status(200).json({
      success: true,
      message: "Patient profile updated successfully",
      data: formatPatientProfile(user, patient)
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to update patient profile"
    });
  }
};

/**
 * GET /api/patients (ADMIN, RECEPTIONIST, DOCTOR)
 * Search and paginate patient records by name, email, phone, or patientId.
 */
const listPatients = async (req, res) => {
  try {
    const search = String(req.query.search || req.query.q || "").trim().toLowerCase();
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));

    const allPatients = await Patient.find()
      .populate("user", "name email phone isActive accountStatus isPhoneVerified createdAt")
      .sort({ createdAt: -1 })
      .lean();

    const matched = [];
    for (const p of allPatients) {
      if (!p.user) continue;
      if (search) {
        const haystack = [p.patientId, p.user.name, p.user.email, p.phone || p.user.phone]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(search)) continue;
      }
      matched.push({
        id: p._id,
        _id: p._id,
        patientId: p.patientId || "",
        userId: p.user._id,
        user: p.user,
        name: p.user.name,
        email: p.user.email,
        phone: p.phone || p.user.phone || "",
        gender: p.gender || "",
        bloodGroup: p.bloodGroup || "",
        dateOfBirth: p.dateOfBirth || null,
        address: p.address || "",
        emergencyContact: p.emergencyContact || {},
        isActive: Boolean(p.user.isActive),
        createdAt: p.createdAt
      });
    }

    const total = matched.length;
    const start = (page - 1) * limit;
    const items = matched.slice(start, start + limit);

    return res.status(200).json({
      success: true,
      message: "Patients retrieved successfully",
      data: {
        items,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit))
        }
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to retrieve patients" });
  }
};

/**
 * GET /api/patients/:id (ADMIN, RECEPTIONIST, DOCTOR)
 */
const getPatientById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid patient ID" });
    }

    const patient = await Patient.findById(id).populate("user", "name email phone isActive isPhoneVerified isEmailVerified");
    if (!patient || !patient.user) {
      return res.status(404).json({ success: false, message: "Patient not found" });
    }
    await ensurePatientId(patient);

    const appointments = await Appointment.find({ patient: patient._id })
      .sort({ appointmentDate: -1 })
      .limit(15)
      .populate({ path: "doctor", populate: { path: "user", select: "name" } })
      .lean();

    return res.status(200).json({
      success: true,
      message: "Patient details retrieved",
      data: {
        ...formatPatientProfile(patient.user, patient),
        isActive: Boolean(patient.user.isActive),
        appointments: appointments.map((a) => ({
          id: a._id,
          doctorName: a.doctor?.user?.name || "Doctor",
          appointmentDate: a.appointmentDate,
          startTime: a.startTime,
          endTime: a.endTime,
          status: a.status,
          reason: a.reason || ""
        }))
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to retrieve patient record" });
  }
};

/**
 * PUT /api/patients/:id (ADMIN, RECEPTIONIST)
 * Updates ONLY administrative demographics; never alters doctor-entered clinical records.
 */
const updatePatientByStaff = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid patient ID" });
    }

    const patient = await Patient.findById(id);
    if (!patient) {
      return res.status(404).json({ success: false, message: "Patient not found" });
    }
    const user = await User.findById(patient.user);
    if (!user) {
      return res.status(404).json({ success: false, message: "Linked user record not found" });
    }

    const { name, phone, dateOfBirth, gender, address, emergencyContact, notes } = req.body;

    if (phone !== undefined && phone !== user.phone) {
      const dup = await User.findOne({ phone, _id: { $ne: user._id } });
      if (dup) {
        return res.status(409).json({ success: false, message: "Another user already uses this phone number" });
      }
      user.phone = phone;
      patient.phone = phone;
    }
    if (name !== undefined) user.name = name;
    if (dateOfBirth !== undefined) patient.dateOfBirth = dateOfBirth ? new Date(dateOfBirth) : null;
    if (gender !== undefined) patient.gender = gender || undefined;
    if (address !== undefined) patient.address = address;
    if (notes !== undefined) patient.notes = notes;
    if (emergencyContact !== undefined) {
      patient.emergencyContact = {
        name: emergencyContact.name ?? patient.emergencyContact?.name ?? "",
        relationship: emergencyContact.relationship ?? patient.emergencyContact?.relationship ?? "",
        phone: emergencyContact.phone ?? patient.emergencyContact?.phone ?? ""
      };
    }

    await Promise.all([user.save(), patient.save(), ensurePatientId(patient)]);

    await logAudit({
      userId: req.user._id,
      action: "UPDATE",
      resourceType: "Patient",
      resourceId: patient._id,
      description: `Updated administrative details for patient ${patient.patientId || user.email}`,
      req
    });

    return res.status(200).json({
      success: true,
      message: "Patient details updated successfully",
      data: formatPatientProfile(user, patient)
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to update patient details" });
  }
};

/**
 * PATCH /api/patients/:id/status (ADMIN)
 */
const updatePatientAccountStatus = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid patient ID" });
    }
    const patient = await Patient.findById(id);
    if (!patient) {
      return res.status(404).json({ success: false, message: "Patient not found" });
    }
    const user = await User.findById(patient.user);
    if (!user) {
      return res.status(404).json({ success: false, message: "Linked user not found" });
    }

    const nextActive = typeof req.body.isActive === "boolean" ? req.body.isActive : !user.isActive;
    user.isActive = nextActive;
    user.accountStatus = nextActive ? "ACTIVE" : "INACTIVE";
    await user.save();

    await logAudit({
      userId: req.user._id,
      action: "UPDATE",
      resourceType: "User",
      resourceId: user._id,
      description: `${nextActive ? "Activated" : "Deactivated"} patient account (${user.email})`,
      req
    });

    return res.status(200).json({
      success: true,
      message: `Patient account ${nextActive ? "activated" : "deactivated"}`,
      data: { id: patient._id, isActive: user.isActive }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to update patient status" });
  }
};

/**
 * POST /api/patients (RECEPTIONIST, ADMIN)
 * Walk-in / front-desk patient registration with duplicate protection and unique patientId.
 */
const registerWalkInPatient = async (req, res) => {
  try {
    const { name, email, phone, dateOfBirth, gender, address, emergencyContact } = req.body;
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.trim();

    const [existingByEmail, existingByPhone] = await Promise.all([
      User.findOne({ email: cleanEmail }).lean(),
      User.findOne({ phone: cleanPhone }).lean()
    ]);

    const duplicateUser = existingByEmail || existingByPhone;
    if (duplicateUser) {
      const existingPatient = await Patient.findOne({ user: duplicateUser._id }).lean();
      return res.status(409).json({
        success: false,
        message: "A patient or user account with this email or phone number already exists.",
        existingPatient: existingPatient
          ? {
              id: existingPatient._id,
              patientId: existingPatient.patientId || "",
              name: duplicateUser.name,
              email: duplicateUser.email,
              phone: duplicateUser.phone
            }
          : null
      });
    }

    // Generate strong unguessable temporary password; never expose plaintext password in logs
    const tempPassword = crypto.randomBytes(16).toString("hex");
    const hashedPassword = await authService.hashPassword(tempPassword);

    const createdUser = await User.create({
      name: name.trim(),
      email: cleanEmail,
      phone: cleanPhone,
      password: hashedPassword,
      role: "PATIENT",
      accountStatus: "ACTIVE",
      isActive: true,
      isEmailVerified: true,
      isPhoneVerified: true
    });

    let createdPatient;
    try {
      const patientId = await generateUniquePatientId();
      createdPatient = await Patient.create({
        patientId,
        user: createdUser._id,
        phone: cleanPhone,
        ...(dateOfBirth ? { dateOfBirth: new Date(dateOfBirth) } : {}),
        ...(gender ? { gender } : {}),
        address: address || "",
        ...(emergencyContact ? { emergencyContact } : {})
      });
    } catch (err) {
      await User.deleteOne({ _id: createdUser._id }).catch(() => null);
      throw err;
    }

    await logAudit({
      userId: req.user._id,
      action: "CREATE",
      resourceType: "Patient",
      resourceId: createdPatient._id,
      description: `Walk-in patient registered by ${req.user.role}: ${createdPatient.patientId} (${createdUser.email})`,
      req
    });

    return res.status(201).json({
      success: true,
      message: `Patient registered with ID ${createdPatient.patientId}`,
      data: formatPatientProfile(createdUser, createdPatient)
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to register walk-in patient" });
  }
};

module.exports = {
  resolveAuthenticatedPatient,
  getMyProfile,
  updateMyProfile,
  registerWalkInPatient,
  listPatients,
  getPatientById,
  updatePatientByStaff,
  updatePatientAccountStatus
};
