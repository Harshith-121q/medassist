const mongoose = require("mongoose");
const Prescription = require("../models/Prescription");
const Appointment = require("../models/Appointment");
const Doctor = require("../models/Doctor");
const { resolveAuthenticatedPatient } = require("./patient.controller");
const notificationService = require("../services/notification.service");
const brevoEmailService = require("../services/brevoEmail.service");
const { logAudit } = require("../services/audit.service");

const listPrescriptions = async (req, res) => {
  try {
    const filter = {};
    if (req.user.role === "PATIENT") {
      const patient = await resolveAuthenticatedPatient(req.user);
      filter.patient = patient._id;
      filter.isReleased = true;
    } else if (req.user.role === "DOCTOR") {
      const doctor = await Doctor.findOne({ user: req.user._id }).lean();
      if (!doctor) {
        return res.status(200).json({ success: true, message: "No doctor profile", data: [] });
      }
      filter.doctor = doctor._id;
      if (req.query.patientId && mongoose.Types.ObjectId.isValid(req.query.patientId)) {
        filter.patient = req.query.patientId;
      }
    } else if (req.user.role === "ADMIN") {
      if (req.query.patientId && mongoose.Types.ObjectId.isValid(req.query.patientId)) {
        filter.patient = req.query.patientId;
      }
    }

    const items = await Prescription.find(filter)
      .sort({ createdAt: -1 })
      .populate({ path: "patient", populate: { path: "user", select: "name email" } })
      .populate({
        path: "doctor",
        populate: [
          { path: "user", select: "name" },
          { path: "department", select: "name" }
        ]
      })
      .populate("appointment", "appointmentDate startTime status")
      .lean();

    return res.status(200).json({
      success: true,
      message: "Prescriptions retrieved successfully",
      data: items.map((p) => ({ ...p, id: p._id }))
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to retrieve prescriptions" });
  }
};

const createPrescription = async (req, res) => {
  try {
    const doctor = await Doctor.findOne({ user: req.user._id }).populate("user", "name");
    if (!doctor) {
      return res.status(403).json({
        success: false,
        message: "Doctor profile required to issue prescriptions"
      });
    }

    const { patientId, appointmentId, medicines, generalInstructions, followUpDate } = req.body;
    const appointment = await Appointment.findById(appointmentId).populate({
      path: "patient",
      populate: { path: "user", select: "_id name email" }
    });
    if (!appointment) {
      return res.status(404).json({ success: false, message: "Appointment not found" });
    }

    if (String(appointment.doctor) !== String(doctor._id)) {
      return res.status(403).json({
        success: false,
        message: "Doctors can only issue prescriptions for their assigned appointments"
      });
    }

    if (String(appointment.patient._id) !== String(patientId)) {
      return res.status(400).json({
        success: false,
        message: "Patient ID does not match the selected appointment"
      });
    }

    const created = await Prescription.create({
      patient: appointment.patient._id,
      doctor: doctor._id,
      appointment: appointment._id,
      medicines,
      generalInstructions: generalInstructions || "",
      ...(followUpDate ? { followUpDate: new Date(followUpDate) } : {}),
      status: "ACTIVE",
      isReleased: true
    });

    const patientUser = appointment.patient?.user;
    await notificationService.notifyUsers({
      recipientIds: [patientUser?._id],
      type: "PRESCRIPTION",
      title: "New Prescription Issued",
      message: `Dr. ${doctor.user?.name || "Physician"} issued a prescription with ${medicines.length} medicine(s).`,
      relatedResourceType: "Prescription",
      relatedResourceId: created._id
    });

    if (patientUser?.email) {
      await brevoEmailService.sendClinicalDocumentEmail({
        toEmail: patientUser.email,
        patientName: patientUser.name || "Patient",
        kind: "PRESCRIPTION",
        summary: `Dr. ${doctor.user?.name || "Physician"} added a digital prescription (${medicines.length} medication(s)) to your MedAssist Patient Portal.`,
        req
      });
    }

    await logAudit({
      userId: req.user._id,
      action: "CREATE",
      resourceType: "Prescription",
      resourceId: created._id,
      description: `Issued prescription (${medicines.length} medicines) for ${patientUser?.name || appointment.patient._id}`,
      req
    });

    const populated = await Prescription.findById(created._id)
      .populate({ path: "patient", populate: { path: "user", select: "name email" } })
      .populate({ path: "doctor", populate: { path: "user", select: "name" } })
      .populate("appointment", "appointmentDate startTime")
      .lean();

    return res.status(201).json({
      success: true,
      message: "Prescription issued and delivered to patient portal",
      data: { ...populated, id: populated._id }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to create prescription" });
  }
};

const updatePrescription = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid prescription ID" });
    }

    const doctor = await Doctor.findOne({ user: req.user._id }).lean();
    const rx = await Prescription.findById(id);
    if (!rx) {
      return res.status(404).json({ success: false, message: "Prescription not found" });
    }
    if (!doctor || String(rx.doctor) !== String(doctor._id)) {
      return res.status(403).json({
        success: false,
        message: "Only the prescribing doctor can update or discontinue this prescription"
      });
    }

    if (req.body.medicines !== undefined) rx.medicines = req.body.medicines;
    if (req.body.generalInstructions !== undefined) rx.generalInstructions = req.body.generalInstructions;
    if (req.body.followUpDate !== undefined) rx.followUpDate = req.body.followUpDate ? new Date(req.body.followUpDate) : undefined;
    if (req.body.status !== undefined) rx.status = req.body.status;
    if (req.body.isReleased !== undefined) rx.isReleased = req.body.isReleased;
    await rx.save();

    await logAudit({
      userId: req.user._id,
      action: "UPDATE",
      resourceType: "Prescription",
      resourceId: rx._id,
      description: `Updated prescription ${rx._id} (status: ${rx.status})`,
      req
    });

    return res.status(200).json({
      success: true,
      message: "Prescription updated successfully",
      data: { ...rx.toObject(), id: rx._id }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to update prescription" });
  }
};

const downloadPrescriptionDocument = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid prescription ID" });
    }

    const rx = await Prescription.findById(id)
      .populate({ path: "patient", populate: { path: "user", select: "name email phone" } })
      .populate({
        path: "doctor",
        populate: [
          { path: "user", select: "name" },
          { path: "department", select: "name" }
        ]
      })
      .lean();

    if (!rx) {
      return res.status(404).json({ success: false, message: "Prescription not found" });
    }

    if (req.user.role === "PATIENT" && String(rx.patient?.user?._id) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: "Access denied" });
    }
    if (req.user.role === "DOCTOR" && String(rx.doctor?.user?._id) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: "Access denied" });
    }

    const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>MedAssist Prescription</title>
      <style>body{font-family:Arial,sans-serif;padding:32px;color:#0f172a;max-width:780px;margin:0 auto;}h1{color:#0284c7;margin-bottom:4px;}table{width:100%;border-collapse:collapse;margin-top:18px;}th,td{border:1px solid #cbd5e1;padding:10px;text-align:left;font-size:14px;}th{background:#f1f5f9;}</style>
      </head><body>
      <h1>MedAssist Clinic — Digital Prescription</h1>
      <p><strong>Date:</strong> ${new Date(rx.createdAt).toLocaleDateString()} &nbsp;|&nbsp; <strong>Status:</strong> ${esc(rx.status)}</p>
      <p><strong>Patient:</strong> ${esc(rx.patient?.user?.name)} (${esc(rx.patient?.patientId || "")})<br/>
      <strong>Prescribing Physician:</strong> ${esc(rx.doctor?.user?.name)} (${esc(rx.doctor?.department?.name || "Clinic")})</p>
      <table><thead><tr><th>Medicine</th><th>Dosage</th><th>Frequency</th><th>Duration</th><th>Instructions</th></tr></thead>
      <tbody>${(rx.medicines || []).map((m) => `<tr><td>${esc(m.name)}</td><td>${esc(m.dosage)}</td><td>${esc(m.frequency)}</td><td>${esc(m.duration)}</td><td>${esc(m.instructions)}</td></tr>`).join("")}</tbody></table>
      ${rx.generalInstructions ? `<p style="margin-top:16px;"><strong>General Instructions:</strong> ${esc(rx.generalInstructions)}</p>` : ""}
      ${rx.followUpDate ? `<p><strong>Follow-up Date:</strong> ${new Date(rx.followUpDate).toLocaleDateString()}</p>` : ""}
      <script>if(window.location.search.includes('print=1'))window.print();</script>
      </body></html>`;

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Content-Disposition", `inline; filename="prescription-${rx._id}.html"`);
    return res.status(200).send(html);
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to generate prescription document" });
  }
};

module.exports = {
  listPrescriptions,
  createPrescription,
  updatePrescription,
  downloadPrescriptionDocument
};
