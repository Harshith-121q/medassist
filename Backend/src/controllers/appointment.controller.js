const mongoose = require("mongoose");
const Appointment = require("../models/Appointment");
const Doctor = require("../models/Doctor");
const Patient = require("../models/Patient");
const appointmentService = require("../services/appointment.service");
const { resolveAuthenticatedPatient } = require("./patient.controller");
const { ensurePatientId } = require("../utils/patientId");

const getSlots = async (req, res, next) => {
  try {
    const { doctorId, date, serviceId } = req.query;
    if (!doctorId || !date || !/^\d{4}-\d{2}-\d{2}$/.test(String(date))) {
      return res.status(400).json({
        success: false,
        message: "Valid doctorId and date (YYYY-MM-DD) query parameters are required"
      });
    }

    const result = await appointmentService.getAvailableSlots({
      doctorId,
      dateStr: String(date),
      serviceId
    });

    return res.status(200).json({
      success: true,
      message: "Available slots calculated",
      data: result
    });
  } catch (error) {
    next(error);
  }
};

const listAppointments = async (req, res) => {
  try {
    const filter = {};
    const { status, doctorId, patientId, date, search } = req.query;

    // Enforce strict role scoping on reads
    if (req.user.role === "PATIENT") {
      const ownPatient = await resolveAuthenticatedPatient(req.user);
      filter.patient = ownPatient._id;
    } else if (req.user.role === "DOCTOR") {
      const ownDoctor = await Doctor.findOne({ user: req.user._id }).lean();
      if (!ownDoctor) {
        return res.status(200).json({
          success: true,
          message: "No doctor profile linked",
          data: { items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1 } }
        });
      }
      filter.doctor = ownDoctor._id;
    } else if (doctorId && mongoose.Types.ObjectId.isValid(doctorId)) {
      filter.doctor = doctorId;
    }

    if (patientId && mongoose.Types.ObjectId.isValid(patientId) && req.user.role !== "PATIENT") {
      filter.patient = patientId;
    }
    if (status) {
      filter.status = String(status).toUpperCase();
    }
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(String(date))) {
      const [y, m, d] = String(date).split("-").map(Number);
      const start = new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
      const end = new Date(start.getTime() + 24 * 60 * 60 * 1000 - 1);
      filter.appointmentDate = { $gte: start, $lte: end };
    }

    const appointments = await Appointment.find(filter)
      .sort({ appointmentDate: -1, startTime: 1 })
      .populate({ path: "patient", populate: { path: "user", select: "name email phone" } })
      .populate({
        path: "doctor",
        populate: [
          { path: "user", select: "name email" },
          { path: "department", select: "name" }
        ]
      })
      .populate("service", "name price duration")
      .lean();

    const q = String(search || "").trim().toLowerCase();
    const filtered = q
      ? appointments.filter((a) => {
          const text = [
            a.patient?.patientId,
            a.patient?.user?.name,
            a.patient?.user?.email,
            a.doctor?.user?.name,
            a.doctor?.department?.name,
            a.reason,
            a.status
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          return text.includes(q);
        })
      : appointments;

    return res.status(200).json({
      success: true,
      message: "Appointments retrieved successfully",
      data: {
        items: filtered.map((a) => ({ ...a, id: a._id })),
        pagination: {
          page: 1,
          limit: filtered.length || 20,
          total: filtered.length,
          totalPages: 1
        }
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to retrieve appointments" });
  }
};

const getAppointmentById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid appointment ID" });
    }

    const apt = await Appointment.findById(id)
      .populate({ path: "patient", populate: { path: "user", select: "name email phone" } })
      .populate({
        path: "doctor",
        populate: [
          { path: "user", select: "name email" },
          { path: "department", select: "name" }
        ]
      })
      .populate("service", "name price duration")
      .populate("rescheduledFrom", "appointmentDate startTime status")
      .lean();

    if (!apt) {
      return res.status(404).json({ success: false, message: "Appointment not found" });
    }

    if (req.user.role === "PATIENT" && String(apt.patient?.user?._id) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: "Access denied" });
    }
    if (req.user.role === "DOCTOR" && String(apt.doctor?.user?._id) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: "Access denied to another doctor's appointment" });
    }

    return res.status(200).json({
      success: true,
      message: "Appointment retrieved",
      data: { ...apt, id: apt._id }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to retrieve appointment" });
  }
};

const createAppointment = async (req, res, next) => {
  try {
    const { doctorId, patientId, serviceId, appointmentDate, startTime, reason } = req.body;

    let targetPatient;
    if (req.user.role === "PATIENT") {
      targetPatient = await resolveAuthenticatedPatient(req.user);
    } else {
      if (!patientId) {
        return res.status(400).json({
          success: false,
          message: "Patient selection is required when booking on behalf of a patient"
        });
      }
      targetPatient = await Patient.findById(patientId);
      if (!targetPatient) {
        return res.status(404).json({ success: false, message: "Selected patient not found" });
      }
      await ensurePatientId(targetPatient);
    }

    const created = await appointmentService.bookAppointment({
      doctorId,
      patientDoc: targetPatient,
      serviceId,
      appointmentDate,
      startTime,
      reason,
      actorUser: req.user,
      req
    });

    return res.status(201).json({
      success: true,
      message: "Appointment booked successfully",
      data: { ...created, id: created._id }
    });
  } catch (error) {
    next(error);
  }
};

const rescheduleAppointment = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid appointment ID" });
    }

    const apt = await Appointment.findById(id).populate("patient", "user");
    if (!apt) {
      return res.status(404).json({ success: false, message: "Appointment not found" });
    }

    if (req.user.role === "PATIENT" && String(apt.patient?.user) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: "You can only reschedule your own appointments" });
    }

    const updated = await appointmentService.rescheduleAppointment({
      appointment: apt,
      newDoctorId: req.body.doctorId,
      appointmentDate: req.body.appointmentDate,
      startTime: req.body.startTime,
      reason: req.body.reason,
      actorUser: req.user,
      req
    });

    return res.status(200).json({
      success: true,
      message: "Appointment rescheduled successfully",
      data: { ...updated, id: updated._id }
    });
  } catch (error) {
    next(error);
  }
};

const cancelAppointment = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid appointment ID" });
    }

    const apt = await Appointment.findById(id).populate("patient", "user").populate("doctor", "user");
    if (!apt) {
      return res.status(404).json({ success: false, message: "Appointment not found" });
    }

    if (req.user.role === "PATIENT" && String(apt.patient?.user) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: "You can only cancel your own appointments" });
    }
    if (req.user.role === "DOCTOR" && String(apt.doctor?.user) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: "Doctors can only manage their own appointments" });
    }

    const updated = await appointmentService.cancelAppointment({
      appointment: apt,
      cancellationReason: req.body.cancellationReason,
      actorUser: req.user,
      req
    });

    return res.status(200).json({
      success: true,
      message: "Appointment cancelled successfully",
      data: { ...updated, id: updated._id }
    });
  } catch (error) {
    next(error);
  }
};

const updateAppointmentStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid appointment ID" });
    }

    const apt = await Appointment.findById(id).populate("doctor", "user");
    if (!apt) {
      return res.status(404).json({ success: false, message: "Appointment not found" });
    }

    if (req.user.role === "DOCTOR" && String(apt.doctor?.user) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: "Access denied to another doctor's appointment" });
    }

    const updated = await appointmentService.updateStatus({
      appointment: apt,
      status: req.body.status,
      doctorId: req.body.doctorId,
      actorUser: req.user,
      req
    });

    return res.status(200).json({
      success: true,
      message: `Appointment updated to ${req.body.status}`,
      data: { ...updated, id: updated._id }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getSlots,
  listAppointments,
  getAppointmentById,
  createAppointment,
  rescheduleAppointment,
  cancelAppointment,
  updateAppointmentStatus
};
