const mongoose = require("mongoose");
const MedicalNote = require("../models/MedicalNote");
const Appointment = require("../models/Appointment");
const Doctor = require("../models/Doctor");
const { resolveAuthenticatedPatient } = require("./patient.controller");
const notificationService = require("../services/notification.service");
const { logAudit } = require("../services/audit.service");

const listMedicalNotes = async (req, res) => {
  try {
    const filter = {};
    if (req.user.role === "PATIENT") {
      const patient = await resolveAuthenticatedPatient(req.user);
      filter.patient = patient._id;
    } else if (req.user.role === "DOCTOR") {
      if (req.query.patientId && mongoose.Types.ObjectId.isValid(req.query.patientId)) {
        // Doctors can view medical history for patients who have appointments with them or notes they authored
        const doctor = await Doctor.findOne({ user: req.user._id }).lean();
        const hasRelationship = doctor
          ? await Appointment.exists({ doctor: doctor._id, patient: req.query.patientId })
          : false;
        if (!hasRelationship) {
          filter.doctor = doctor?._id;
        }
        filter.patient = req.query.patientId;
      } else {
        const doctor = await Doctor.findOne({ user: req.user._id }).lean();
        if (!doctor) {
          return res.status(200).json({ success: true, message: "No doctor profile", data: [] });
        }
        filter.doctor = doctor._id;
      }
    } else if (req.user.role === "ADMIN") {
      if (req.query.patientId && mongoose.Types.ObjectId.isValid(req.query.patientId)) {
        filter.patient = req.query.patientId;
      }
    }

    if (req.query.appointmentId && mongoose.Types.ObjectId.isValid(req.query.appointmentId)) {
      filter.appointment = req.query.appointmentId;
    }

    const notes = await MedicalNote.find(filter)
      .sort({ createdAt: -1 })
      .populate({ path: "patient", populate: { path: "user", select: "name email" } })
      .populate({
        path: "doctor",
        populate: [
          { path: "user", select: "name" },
          { path: "department", select: "name" }
        ]
      })
      .populate("appointment", "appointmentDate startTime endTime status reason")
      .lean();

    return res.status(200).json({
      success: true,
      message: "Medical records retrieved successfully",
      data: notes.map((n) => ({ ...n, id: n._id }))
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to retrieve medical records" });
  }
};

const createMedicalNote = async (req, res) => {
  try {
    const doctor = await Doctor.findOne({ user: req.user._id }).populate("user", "name");
    if (!doctor) {
      return res.status(403).json({
        success: false,
        message: "Active doctor profile required to record consultations"
      });
    }

    const {
      appointmentId,
      chiefComplaint,
      symptoms,
      medicalHistory,
      examination,
      diagnosis,
      treatment,
      followUpInstructions,
      followUpDate,
      notes,
      markAppointmentCompleted
    } = req.body;

    const appointment = await Appointment.findById(appointmentId).populate({
      path: "patient",
      populate: { path: "user", select: "_id name" }
    });
    if (!appointment) {
      return res.status(404).json({ success: false, message: "Appointment not found" });
    }

    if (String(appointment.doctor) !== String(doctor._id)) {
      return res.status(403).json({
        success: false,
        message: "Doctors can only record consultation notes for their own assigned appointments"
      });
    }

    const existingForAppointment = await MedicalNote.findOne({ appointment: appointment._id });
    if (existingForAppointment) {
      return res.status(409).json({
        success: false,
        message: "A consultation record already exists for this appointment. Edit the existing record to preserve change history.",
        data: { id: existingForAppointment._id }
      });
    }

    const created = await MedicalNote.create({
      patient: appointment.patient._id,
      doctor: doctor._id,
      appointment: appointment._id,
      chiefComplaint,
      symptoms: Array.isArray(symptoms) ? symptoms : [],
      medicalHistory: medicalHistory || "",
      examination: examination || "",
      diagnosis,
      treatment,
      followUpInstructions: followUpInstructions || "",
      ...(followUpDate ? { followUpDate: new Date(followUpDate) } : {}),
      notes: notes || "",
      editHistory: [
        {
          editedBy: req.user._id,
          editedAt: new Date(),
          diagnosisSnapshot: diagnosis,
          treatmentSnapshot: treatment,
          note: "Initial consultation recorded"
        }
      ]
    });

    if (markAppointmentCompleted !== false && appointment.status !== "CANCELLED") {
      appointment.status = "COMPLETED";
      await appointment.save();
    }

    await notificationService.notifyUsers({
      recipientIds: [appointment.patient?.user?._id],
      type: "SYSTEM",
      title: "Consultation Summary Added",
      message: `Dr. ${doctor.user?.name || "Physician"} recorded your consultation summary and treatment plan.`,
      relatedResourceType: "MedicalNote",
      relatedResourceId: created._id
    });

    await logAudit({
      userId: req.user._id,
      action: "CREATE",
      resourceType: "MedicalNote",
      resourceId: created._id,
      description: `Recorded clinical consultation note for patient ${appointment.patient?.user?.name || appointment.patient._id}`,
      req
    });

    const populated = await MedicalNote.findById(created._id)
      .populate({ path: "patient", populate: { path: "user", select: "name email" } })
      .populate({ path: "doctor", populate: { path: "user", select: "name" } })
      .populate("appointment", "appointmentDate startTime endTime status")
      .lean();

    return res.status(201).json({
      success: true,
      message: "Consultation note saved to patient medical records",
      data: { ...populated, id: populated._id }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to save consultation note" });
  }
};

const updateMedicalNote = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid medical record ID" });
    }

    const doctor = await Doctor.findOne({ user: req.user._id }).lean();
    const note = await MedicalNote.findById(id);
    if (!note) {
      return res.status(404).json({ success: false, message: "Medical record not found" });
    }

    if (!doctor || String(note.doctor) !== String(doctor._id)) {
      return res.status(403).json({
        success: false,
        message: "Only the authoring physician may update this clinical note"
      });
    }

    const fields = [
      "chiefComplaint",
      "symptoms",
      "medicalHistory",
      "examination",
      "diagnosis",
      "treatment",
      "followUpInstructions",
      "notes"
    ];
    for (const f of fields) {
      if (req.body[f] !== undefined) note[f] = req.body[f];
    }
    if (req.body.followUpDate !== undefined) {
      note.followUpDate = req.body.followUpDate ? new Date(req.body.followUpDate) : undefined;
    }

    note.editHistory.push({
      editedBy: req.user._id,
      editedAt: new Date(),
      diagnosisSnapshot: note.diagnosis,
      treatmentSnapshot: note.treatment,
      note: "Updated clinical record by attending doctor"
    });

    await note.save();

    await logAudit({
      userId: req.user._id,
      action: "UPDATE",
      resourceType: "MedicalNote",
      resourceId: note._id,
      description: `Updated medical record ${note._id} (history preserved)`,
      req
    });

    return res.status(200).json({
      success: true,
      message: "Medical record updated cleanly with revision history",
      data: { ...note.toObject(), id: note._id }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to update medical record" });
  }
};

module.exports = {
  listMedicalNotes,
  createMedicalNote,
  updateMedicalNote
};
