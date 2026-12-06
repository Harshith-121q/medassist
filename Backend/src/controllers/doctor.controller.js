const mongoose = require("mongoose");
const Doctor = require("../models/Doctor");
const User = require("../models/User");
const Department = require("../models/Department");
const DoctorSchedule = require("../models/DoctorSchedule");
const Appointment = require("../models/Appointment");
const authService = require("../services/auth.service");
const { logAudit } = require("../services/audit.service");

const formatDoctor = (doc, includePrivate = false) => {
  const userObj = doc.user && typeof doc.user === "object" ? doc.user : null;
  const deptObj = doc.department && typeof doc.department === "object" ? doc.department : null;

  return {
    id: doc._id,
    _id: doc._id,
    userId: userObj?._id || doc.user,
    user: userObj
      ? {
          id: userObj._id,
          name: userObj.name,
          ...(includePrivate ? { email: userObj.email, phone: userObj.phone || "", isActive: userObj.isActive } : {})
        }
      : null,
    name: userObj?.name || "Doctor",
    department: deptObj
      ? { id: deptObj._id, _id: deptObj._id, name: deptObj.name }
      : null,
    departmentId: deptObj?._id || doc.department || null,
    specialization: doc.specialization || "",
    qualification: doc.qualification || "",
    experienceYears: doc.experienceYears || 0,
    consultationFee: doc.consultationFee || 0,
    bio: doc.bio || "",
    languages: Array.isArray(doc.languages) && doc.languages.length ? doc.languages : ["English"],
    licenseNumber: doc.licenseNumber || "",
    isAvailable: Boolean(doc.isAvailable),
    userIsActive: userObj?.isActive !== false,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt
  };
};

const listDoctors = async (req, res) => {
  try {
    const isStaffOrAdmin = req.user && ["ADMIN", "RECEPTIONIST", "DOCTOR", "LAB_TECHNICIAN"].includes(req.user.role);
    const includeUnavailable = req.query.includeUnavailable === "true" && isStaffOrAdmin;
    const includePrivate = req.user && ["ADMIN", "RECEPTIONIST"].includes(req.user.role);

    const filter = includeUnavailable ? {} : { isAvailable: true };
    if (req.query.departmentId && mongoose.Types.ObjectId.isValid(req.query.departmentId)) {
      filter.department = req.query.departmentId;
    }

    const doctors = await Doctor.find(filter)
      .populate("user", "name email phone isActive accountStatus")
      .populate("department", "name isActive")
      .sort({ createdAt: -1 })
      .lean();

    const search = String(req.query.search || "").trim().toLowerCase();

    const filtered = doctors.filter((doc) => {
      if (!includeUnavailable) {
        if (!doc.user || doc.user.isActive === false || doc.user.accountStatus === "PENDING_ACTIVATION") {
          return false;
        }
      }
      if (search) {
        const haystack = [
          doc.user?.name,
          doc.specialization,
          doc.qualification,
          doc.department?.name
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(search)) return false;
      }
      return true;
    });

    return res.status(200).json({
      success: true,
      message: "Doctors retrieved successfully",
      data: filtered.map((d) => formatDoctor(d, includePrivate))
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to retrieve doctors" });
  }
};

const getDoctorById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid doctor ID" });
    }

    const doc = await Doctor.findById(id)
      .populate("user", "name email phone isActive")
      .populate("department", "name isActive")
      .lean();
    if (!doc) {
      return res.status(404).json({ success: false, message: "Doctor not found" });
    }

    const isAdminOrStaff = req.user && ["ADMIN", "RECEPTIONIST"].includes(req.user.role);
    const schedules = await DoctorSchedule.find({ doctor: doc._id }).sort({ dayOfWeek: 1 }).lean();

    let recentAppointments = [];
    if (isAdminOrStaff) {
      recentAppointments = await Appointment.find({ doctor: doc._id })
        .sort({ appointmentDate: -1 })
        .limit(15)
        .populate({ path: "patient", populate: { path: "user", select: "name" } })
        .lean();
    }

    return res.status(200).json({
      success: true,
      message: "Doctor retrieved successfully",
      data: {
        ...formatDoctor(doc, isAdminOrStaff),
        schedules,
        appointments: recentAppointments.map((a) => ({
          id: a._id,
          patientName: a.patient?.user?.name || "Patient",
          appointmentDate: a.appointmentDate,
          startTime: a.startTime,
          endTime: a.endTime,
          status: a.status
        }))
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to retrieve doctor details" });
  }
};

const createDoctor = async (req, res) => {
  try {
    const {
      userId,
      name,
      email,
      phone,
      password,
      departmentId,
      specialization,
      qualification,
      experienceYears,
      consultationFee,
      licenseNumber,
      bio,
      languages,
      isAvailable
    } = req.body;

    let departmentRef;
    if (departmentId) {
      const dept = await Department.findById(departmentId).lean();
      if (!dept) {
        return res.status(404).json({ success: false, message: "Selected department not found" });
      }
      departmentRef = dept._id;
    }

    let targetUser = null;
    let createdNewUser = false;

    if (userId) {
      targetUser = await User.findById(userId);
      if (!targetUser) {
        return res.status(404).json({ success: false, message: "User account not found" });
      }
      if (targetUser.role !== "DOCTOR") {
        return res.status(400).json({
          success: false,
          message: "Selected user must have the DOCTOR role"
        });
      }
    } else {
      if (!name || !email || !password) {
        return res.status(400).json({
          success: false,
          message: "Provide an existing doctor userId, or name, email, and initial password for a new doctor"
        });
      }
      const existingEmail = await User.findOne({ email: email.toLowerCase() });
      if (existingEmail) {
        return res.status(409).json({
          success: false,
          message: "A user with this email already exists"
        });
      }
      if (phone) {
        const existingPhone = await User.findOne({ phone });
        if (existingPhone) {
          return res.status(409).json({
            success: false,
            message: "A user with this phone number already exists"
          });
        }
      }

      const hashedPassword = await authService.hashPassword(password);
      targetUser = await User.create({
        name,
        email: email.toLowerCase(),
        phone: phone || "",
        password: hashedPassword,
        role: "DOCTOR",
        accountStatus: "ACTIVE",
        isActive: true,
        isEmailVerified: true,
        isPhoneVerified: Boolean(phone)
      });
      createdNewUser = true;
    }

    const existingProfile = await Doctor.findOne({ user: targetUser._id });
    if (existingProfile) {
      return res.status(409).json({
        success: false,
        message: "A doctor profile already exists for this user"
      });
    }

    let createdDoctor;
    try {
      createdDoctor = await Doctor.create({
        user: targetUser._id,
        department: departmentRef,
        specialization,
        qualification: qualification || "",
        experienceYears: Number(experienceYears || 0),
        consultationFee: Number(consultationFee || 0),
        licenseNumber: licenseNumber || "",
        bio: bio || "",
        languages: Array.isArray(languages) && languages.length ? languages : ["English"],
        isAvailable: isAvailable !== false
      });
    } catch (err) {
      if (createdNewUser) {
        await User.deleteOne({ _id: targetUser._id }).catch(() => null);
      }
      throw err;
    }

    const populated = await Doctor.findById(createdDoctor._id)
      .populate("user", "name email phone isActive")
      .populate("department", "name")
      .lean();

    await logAudit({
      userId: req.user._id,
      action: "CREATE",
      resourceType: "Doctor",
      resourceId: createdDoctor._id,
      description: `Created doctor profile for ${targetUser.name} (${specialization})`,
      req
    });

    return res.status(201).json({
      success: true,
      message: `Doctor profile for '${targetUser.name}' created successfully`,
      data: formatDoctor(populated, true)
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to create doctor profile" });
  }
};

const updateDoctor = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid doctor ID" });
    }

    const doctor = await Doctor.findById(id);
    if (!doctor) {
      return res.status(404).json({ success: false, message: "Doctor profile not found" });
    }

    const {
      name,
      phone,
      departmentId,
      specialization,
      qualification,
      experienceYears,
      consultationFee,
      licenseNumber,
      bio,
      languages,
      isAvailable
    } = req.body;

    if (departmentId !== undefined) {
      if (!departmentId) {
        doctor.department = undefined;
      } else {
        const dept = await Department.findById(departmentId).lean();
        if (!dept) {
          return res.status(404).json({ success: false, message: "Department not found" });
        }
        doctor.department = dept._id;
      }
    }

    if (specialization !== undefined) doctor.specialization = specialization;
    if (qualification !== undefined) doctor.qualification = qualification;
    if (experienceYears !== undefined) doctor.experienceYears = Number(experienceYears);
    if (consultationFee !== undefined) doctor.consultationFee = Number(consultationFee);
    if (licenseNumber !== undefined) doctor.licenseNumber = licenseNumber;
    if (bio !== undefined) doctor.bio = bio;
    if (languages !== undefined) doctor.languages = languages;
    if (isAvailable !== undefined) doctor.isAvailable = Boolean(isAvailable);

    if (name !== undefined || phone !== undefined) {
      const linkedUser = await User.findById(doctor.user);
      if (linkedUser) {
        if (name !== undefined) linkedUser.name = name;
        if (phone !== undefined) linkedUser.phone = phone;
        await linkedUser.save();
      }
    }

    await doctor.save();

    const populated = await Doctor.findById(doctor._id)
      .populate("user", "name email phone isActive")
      .populate("department", "name")
      .lean();

    await logAudit({
      userId: req.user._id,
      action: "UPDATE",
      resourceType: "Doctor",
      resourceId: doctor._id,
      description: `Updated doctor profile ${populated.user?.name || doctor._id}`,
      req
    });

    return res.status(200).json({
      success: true,
      message: "Doctor profile updated successfully",
      data: formatDoctor(populated, true)
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to update doctor profile" });
  }
};

const updateDoctorStatus = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid doctor ID" });
    }

    const doctor = await Doctor.findById(id);
    if (!doctor) {
      return res.status(404).json({ success: false, message: "Doctor not found" });
    }

    const nextAvailable =
      typeof req.body.isAvailable === "boolean" ? req.body.isAvailable : !doctor.isAvailable;
    doctor.isAvailable = nextAvailable;
    await doctor.save();

    if (typeof req.body.userIsActive === "boolean") {
      await User.updateOne(
        { _id: doctor.user },
        {
          isActive: req.body.userIsActive,
          accountStatus: req.body.userIsActive ? "ACTIVE" : "INACTIVE"
        }
      );
    }

    await logAudit({
      userId: req.user._id,
      action: "UPDATE",
      resourceType: "Doctor",
      resourceId: doctor._id,
      description: `Set doctor availability=${nextAvailable}`,
      req
    });

    return res.status(200).json({
      success: true,
      message: `Doctor availability set to ${nextAvailable ? "Available" : "Unavailable"}`,
      data: { id: doctor._id, isAvailable: doctor.isAvailable }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to update doctor status" });
  }
};

module.exports = {
  listDoctors,
  getDoctorById,
  createDoctor,
  updateDoctor,
  updateDoctorStatus
};
