const mongoose = require("mongoose");
const DoctorSchedule = require("../models/DoctorSchedule");
const Doctor = require("../models/Doctor");
const { parseTimeToMinutes } = require("../services/appointment.service");
const { logAudit } = require("../services/audit.service");
const { DAYS_OF_WEEK } = require("../utils/constants");

const listSchedules = async (req, res) => {
  try {
    const filter = {};
    if (req.query.doctorId && mongoose.Types.ObjectId.isValid(req.query.doctorId)) {
      filter.doctor = req.query.doctorId;
    }
    if (req.query.dayOfWeek && DAYS_OF_WEEK.includes(String(req.query.dayOfWeek).toUpperCase())) {
      filter.dayOfWeek = String(req.query.dayOfWeek).toUpperCase();
    }

    // If DOCTOR queries schedules without doctorId, return all or filter if requested
    if (req.user?.role === "DOCTOR" && req.query.mine === "true") {
      const ownDoc = await Doctor.findOne({ user: req.user._id }).lean();
      if (ownDoc) filter.doctor = ownDoc._id;
    }

    const schedules = await DoctorSchedule.find(filter)
      .populate({
        path: "doctor",
        populate: [
          { path: "user", select: "name email" },
          { path: "department", select: "name" }
        ]
      })
      .sort({ dayOfWeek: 1, startTime: 1 })
      .lean();

    const dayOrder = new Map(DAYS_OF_WEEK.map((d, idx) => [d, idx]));
    schedules.sort((a, b) => (dayOrder.get(a.dayOfWeek) ?? 9) - (dayOrder.get(b.dayOfWeek) ?? 9));

    return res.status(200).json({
      success: true,
      message: "Doctor schedules retrieved successfully",
      data: schedules.map((s) => ({ ...s, id: s._id }))
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to retrieve doctor schedules" });
  }
};

const upsertSchedule = async (req, res) => {
  try {
    const {
      doctorId,
      dayOfWeek,
      startTime,
      endTime,
      breakStartTime,
      breakEndTime,
      slotDuration,
      isAvailable
    } = req.body;

    const doctor = await Doctor.findById(doctorId).populate("user", "name").lean();
    if (!doctor) {
      return res.status(404).json({ success: false, message: "Doctor profile not found" });
    }

    if (req.user.role === "DOCTOR" && String(doctor.user?._id || doctor.user) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: "Doctors can only manage their own schedule" });
    }

    const startMins = parseTimeToMinutes(startTime);
    const endMins = parseTimeToMinutes(endTime);
    if (startMins === null || endMins === null || startMins >= endMins) {
      return res.status(400).json({ success: false, message: "End time must be after start time" });
    }

    if ((breakStartTime && !breakEndTime) || (!breakStartTime && breakEndTime)) {
      return res.status(400).json({
        success: false,
        message: "Provide both break start and break end times, or leave both empty"
      });
    }

    if (breakStartTime && breakEndTime) {
      const bStart = parseTimeToMinutes(breakStartTime);
      const bEnd = parseTimeToMinutes(breakEndTime);
      if (bStart >= bEnd || bStart < startMins || bEnd > endMins) {
        return res.status(400).json({
          success: false,
          message: "Break period must fall within working hours"
        });
      }
    }

    const updated = await DoctorSchedule.findOneAndUpdate(
      { doctor: doctor._id, dayOfWeek },
      {
        doctor: doctor._id,
        dayOfWeek,
        startTime,
        endTime,
        breakStartTime: breakStartTime || "",
        breakEndTime: breakEndTime || "",
        slotDuration: Number(slotDuration || 30),
        isAvailable: isAvailable !== false
      },
      { upsert: true, new: true, runValidators: true }
    )
      .populate({
        path: "doctor",
        populate: [
          { path: "user", select: "name" },
          { path: "department", select: "name" }
        ]
      })
      .lean();

    await logAudit({
      userId: req.user._id,
      action: "UPDATE",
      resourceType: "DoctorSchedule",
      resourceId: updated._id,
      description: `Configured ${dayOfWeek} schedule (${startTime}-${endTime}) for ${doctor.user?.name || doctor._id}`,
      req
    });

    return res.status(200).json({
      success: true,
      message: `Saved ${dayOfWeek} schedule for ${doctor.user?.name || "Doctor"}`,
      data: { ...updated, id: updated._id }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to save doctor schedule" });
  }
};

const deleteSchedule = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid schedule ID" });
    }

    const schedule = await DoctorSchedule.findById(id).populate("doctor", "user").lean();
    if (!schedule) {
      return res.status(404).json({ success: false, message: "Schedule rule not found" });
    }

    if (req.user.role === "DOCTOR" && String(schedule.doctor?.user) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: "Doctors can only delete their own schedules" });
    }

    await DoctorSchedule.deleteOne({ _id: id });

    await logAudit({
      userId: req.user._id,
      action: "DELETE",
      resourceType: "DoctorSchedule",
      resourceId: id,
      description: `Deleted ${schedule.dayOfWeek} schedule rule`,
      req
    });

    return res.status(200).json({
      success: true,
      message: "Schedule rule removed successfully"
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to remove schedule" });
  }
};

module.exports = {
  listSchedules,
  upsertSchedule,
  deleteSchedule
};
