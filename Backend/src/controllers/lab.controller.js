const mongoose = require("mongoose");
const LabOrder = require("../models/LabOrder");
const LabResult = require("../models/LabResult");
const Appointment = require("../models/Appointment");
const Doctor = require("../models/Doctor");
const Patient = require("../models/Patient");
const User = require("../models/User");
const { resolveAuthenticatedPatient } = require("./patient.controller");
const notificationService = require("../services/notification.service");
const brevoEmailService = require("../services/brevoEmail.service");
const { logAudit } = require("../services/audit.service");

const ALLOWED_TRANSITIONS = {
  ORDERED: ["SAMPLE_PENDING", "SAMPLE_COLLECTED", "CANCELLED"],
  SAMPLE_PENDING: ["SAMPLE_COLLECTED", "CANCELLED"],
  SAMPLE_COLLECTED: ["PROCESSING", "CANCELLED"],
  PROCESSING: ["RESULT_ENTERED", "COMPLETED", "CANCELLED"],
  RESULT_ENTERED: ["VERIFIED", "RELEASED"],
  COMPLETED: ["VERIFIED", "RELEASED"],
  VERIFIED: ["RELEASED"],
  RELEASED: [],
  CANCELLED: []
};

const listLabOrders = async (req, res) => {
  try {
    const filter = {};
    if (req.user.role === "PATIENT") {
      const patient = await resolveAuthenticatedPatient(req.user);
      filter.patient = patient._id;
    } else if (req.user.role === "DOCTOR") {
      const doctor = await Doctor.findOne({ user: req.user._id }).lean();
      if (!doctor) {
        return res.status(200).json({ success: true, message: "No doctor profile", data: [] });
      }
      filter.doctor = doctor._id;
    }

    if (req.query.status) {
      filter.status = String(req.query.status).toUpperCase();
    }
    if (req.query.priority) {
      filter.priority = String(req.query.priority).toUpperCase();
    }

    const orders = await LabOrder.find(filter)
      .sort({ createdAt: -1 })
      .populate({ path: "patient", populate: { path: "user", select: "name email phone" } })
      .populate({
        path: "doctor",
        populate: [
          { path: "user", select: "name" },
          { path: "department", select: "name" }
        ]
      })
      .populate("appointment", "appointmentDate startTime status")
      .populate("technician", "name email")
      .lean();

    const orderIds = orders.map((o) => o._id);
    const results = await LabResult.find({ labOrder: { $in: orderIds } })
      .populate("verifiedBy", "name role")
      .lean();
    const resultMap = new Map(results.map((r) => [String(r.labOrder), r]));

    const items = orders.map((o) => {
      let labResult = resultMap.get(String(o._id)) || null;
      // Unverified reports must NOT be visible as final results to patients
      if (req.user.role === "PATIENT" && labResult && !["VERIFIED", "RELEASED"].includes(labResult.status)) {
        labResult = null;
      }
      return {
        ...o,
        id: o._id,
        labResult: labResult ? { ...labResult, id: labResult._id } : null
      };
    });

    return res.status(200).json({
      success: true,
      message: "Lab orders retrieved successfully",
      data: items
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to retrieve lab orders" });
  }
};

const createLabOrder = async (req, res) => {
  try {
    const doctor = await Doctor.findOne({ user: req.user._id }).populate("user", "name").lean();
    if (!doctor) {
      return res.status(403).json({
        success: false,
        message: "Doctor profile required to create lab orders"
      });
    }

    const { patientId, appointmentId, priority, clinicalInstructions, tests } = req.body;
    const patient = await Patient.findById(patientId).populate("user", "_id name");
    if (!patient) {
      return res.status(404).json({ success: false, message: "Patient not found" });
    }

    if (appointmentId) {
      const apt = await Appointment.findById(appointmentId).lean();
      if (!apt || String(apt.doctor) !== String(doctor._id)) {
        return res.status(403).json({
          success: false,
          message: "Appointment not found or not assigned to you"
        });
      }
    }

    const created = await LabOrder.create({
      patient: patient._id,
      doctor: doctor._id,
      ...(appointmentId ? { appointment: appointmentId } : {}),
      priority: priority || "NORMAL",
      clinicalInstructions: clinicalInstructions || "",
      tests,
      status: "ORDERED"
    });

    const labTechs = await User.find({ role: "LAB_TECHNICIAN", isActive: true }).select("_id").lean();
    await notificationService.notifyUsers({
      recipientIds: [patient.user?._id, ...labTechs.map((t) => t._id)],
      type: "LAB_RESULT",
      title: priority === "URGENT" ? "Urgent Lab Order Received" : "New Diagnostic Lab Order",
      message: `Dr. ${doctor.user?.name || "Physician"} ordered ${tests.map((t) => t.testName).join(", ")} for ${patient.user?.name || "Patient"}.`,
      relatedResourceType: "LabOrder",
      relatedResourceId: created._id
    });

    await logAudit({
      userId: req.user._id,
      action: "CREATE",
      resourceType: "LabOrder",
      resourceId: created._id,
      description: `Ordered ${tests.length} lab test(s) for patient ${patient.patientId || patient._id}`,
      req
    });

    const populated = await LabOrder.findById(created._id)
      .populate({ path: "patient", populate: { path: "user", select: "name email" } })
      .populate({ path: "doctor", populate: { path: "user", select: "name" } })
      .lean();

    return res.status(201).json({
      success: true,
      message: "Lab order sent to diagnostic laboratory",
      data: { ...populated, id: populated._id }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to create lab order" });
  }
};

const updateLabOrderStatus = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid lab order ID" });
    }

    const nextStatus = req.body.status;
    const order = await LabOrder.findById(id);
    if (!order) {
      return res.status(404).json({ success: false, message: "Lab order not found" });
    }

    if (req.user.role === "LAB_TECHNICIAN" && ["VERIFIED", "RELEASED"].includes(nextStatus)) {
      return res.status(403).json({
        success: false,
        message: "Final report verification and clinical release must be performed by a physician or administrator."
      });
    }

    const allowedNext = ALLOWED_TRANSITIONS[order.status] || [];
    if (nextStatus !== order.status && !allowedNext.includes(nextStatus)) {
      return res.status(409).json({
        success: false,
        message: `Invalid lab order transition from ${order.status} to ${nextStatus}`
      });
    }

    const now = new Date();
    order.status = nextStatus;
    if (req.user.role === "LAB_TECHNICIAN") {
      order.technician = req.user._id;
    }
    if (nextStatus === "SAMPLE_COLLECTED") order.sampleCollectedAt = now;
    if (nextStatus === "PROCESSING") order.processingStartedAt = now;
    if (nextStatus === "RESULT_ENTERED" || nextStatus === "COMPLETED") order.resultEnteredAt = now;
    if (nextStatus === "VERIFIED") order.verifiedAt = now;
    if (nextStatus === "RELEASED") order.releasedAt = now;

    await order.save();

    await logAudit({
      userId: req.user._id,
      action: "UPDATE",
      resourceType: "LabOrder",
      resourceId: order._id,
      description: `Updated lab order ${order._id} status to ${nextStatus}`,
      req
    });

    return res.status(200).json({
      success: true,
      message: `Lab order updated to ${nextStatus}`,
      data: { ...order.toObject(), id: order._id }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to update lab order status" });
  }
};

const saveLabResult = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid lab order ID" });
    }

    const order = await LabOrder.findById(id)
      .populate({ path: "doctor", select: "user" })
      .populate({ path: "patient", populate: { path: "user", select: "name" } });
    if (!order) {
      return res.status(404).json({ success: false, message: "Lab order not found" });
    }

    if (order.status === "CANCELLED" || order.status === "RELEASED") {
      return res.status(409).json({
        success: false,
        message: `Cannot edit results for a ${order.status} lab order`
      });
    }

    const { results, overallRemarks, submitForVerification } = req.body;
    const targetResultStatus = submitForVerification ? "ENTERED" : "DRAFT";

    const resultDoc = await LabResult.findOneAndUpdate(
      { labOrder: order._id },
      {
        labOrder: order._id,
        patient: order.patient._id,
        technician: req.user._id,
        results,
        overallRemarks: overallRemarks || "",
        status: targetResultStatus
      },
      { upsert: true, new: true, runValidators: true }
    );

    order.technician = req.user._id;
    if (submitForVerification) {
      order.status = "RESULT_ENTERED";
      order.resultEnteredAt = new Date();
      await order.save();

      await notificationService.notifyUsers({
        recipientIds: [order.doctor?.user],
        type: "LAB_RESULT",
        title: "Lab Findings Ready for Verification",
        message: `Test findings entered for ${order.patient?.user?.name || "patient"} (${order.tests.map((t) => t.testName).join(", ")}). Pending physician verification.`,
        relatedResourceType: "LabResult",
        relatedResourceId: resultDoc._id
      });
    } else if (order.status === "ORDERED" || order.status === "SAMPLE_COLLECTED") {
      order.status = "PROCESSING";
      order.processingStartedAt = order.processingStartedAt || new Date();
      await order.save();
    }

    await logAudit({
      userId: req.user._id,
      action: "UPDATE",
      resourceType: "LabResult",
      resourceId: resultDoc._id,
      description: `${submitForVerification ? "Submitted" : "Saved draft"} lab results for order ${order._id}`,
      req
    });

    return res.status(200).json({
      success: true,
      message: submitForVerification
        ? "Lab results submitted and queued for physician verification"
        : "Draft lab results saved",
      data: { ...resultDoc.toObject(), id: resultDoc._id }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to save lab results" });
  }
};

const verifyAndReleaseResult = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid lab result ID" });
    }

    const resultDoc = await LabResult.findById(id);
    if (!resultDoc) {
      return res.status(404).json({ success: false, message: "Lab result not found" });
    }

    const order = await LabOrder.findById(resultDoc.labOrder)
      .populate({ path: "doctor", populate: { path: "user", select: "_id name" } })
      .populate({ path: "patient", populate: { path: "user", select: "_id name email" } });

    if (!order) {
      return res.status(404).json({ success: false, message: "Associated lab order not found" });
    }

    if (req.user.role === "DOCTOR" && String(order.doctor?._id) && String(order.doctor?.user?._id) !== String(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: "Only the ordering physician or an administrator may verify this report"
      });
    }

    if (!resultDoc.results || resultDoc.results.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Cannot verify an empty lab result without entered test findings"
      });
    }

    const now = new Date();
    resultDoc.status = "RELEASED";
    resultDoc.verifiedBy = req.user._id;
    resultDoc.verifiedAt = now;
    resultDoc.releasedAt = now;
    await resultDoc.save();

    order.status = "RELEASED";
    order.verifiedAt = now;
    order.releasedAt = now;
    await order.save();

    const patientUser = order.patient?.user;
    await notificationService.notifyUsers({
      recipientIds: [patientUser?._id, order.technician],
      type: "LAB_RESULT",
      title: "Verified Lab Report Available",
      message: `Your lab report (${order.tests.map((t) => t.testName).join(", ")}) has been verified and released.`,
      relatedResourceType: "LabResult",
      relatedResourceId: resultDoc._id
    });

    if (patientUser?.email) {
      await brevoEmailService.sendClinicalDocumentEmail({
        toEmail: patientUser.email,
        patientName: patientUser.name || "Patient",
        kind: "LAB_REPORT",
        summary: `Your diagnostic report (${order.tests.map((t) => t.testName).join(", ")}) has been verified and released in your MedAssist Patient Portal.`,
        req
      });
    }

    await logAudit({
      userId: req.user._id,
      action: "VERIFY",
      resourceType: "LabResult",
      resourceId: resultDoc._id,
      description: `Verified and released lab report ${resultDoc._id} to patient`,
      req
    });

    return res.status(200).json({
      success: true,
      message: "Lab report verified and released to patient portal",
      data: { ...resultDoc.toObject(), id: resultDoc._id }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to verify lab report" });
  }
};

const listLabResults = async (req, res) => {
  try {
    const filter = {};
    if (req.user.role === "PATIENT") {
      const patient = await resolveAuthenticatedPatient(req.user);
      filter.patient = patient._id;
      filter.status = { $in: ["VERIFIED", "RELEASED"] };
    }

    const items = await LabResult.find(filter)
      .sort({ createdAt: -1 })
      .populate({
        path: "labOrder",
        populate: { path: "doctor", populate: { path: "user", select: "name" } }
      })
      .populate({ path: "patient", populate: { path: "user", select: "name email" } })
      .populate("technician", "name")
      .populate("verifiedBy", "name role")
      .lean();

    // Scope doctor results to ordering doctor
    const scoped =
      req.user.role === "DOCTOR"
        ? items.filter((r) => String(r.labOrder?.doctor?.user?._id) === String(req.user._id))
        : items;

    return res.status(200).json({
      success: true,
      message: "Lab results retrieved successfully",
      data: scoped.map((r) => ({ ...r, id: r._id }))
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to retrieve lab results" });
  }
};

const downloadLabReportDocument = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid lab result ID" });
    }

    const r = await LabResult.findById(id)
      .populate({
        path: "labOrder",
        populate: { path: "doctor", populate: { path: "user", select: "name" } }
      })
      .populate({ path: "patient", populate: { path: "user", select: "name email" } })
      .populate("verifiedBy", "name role")
      .lean();

    if (!r) {
      return res.status(404).json({ success: false, message: "Lab report not found" });
    }

    if (req.user.role === "PATIENT") {
      if (String(r.patient?.user?._id) !== String(req.user._id)) {
        return res.status(403).json({ success: false, message: "Access denied" });
      }
      if (!["VERIFIED", "RELEASED"].includes(r.status)) {
        return res.status(403).json({ success: false, message: "Report is awaiting clinical verification" });
      }
    }

    const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>MedAssist Lab Report</title>
      <style>body{font-family:Arial,sans-serif;padding:32px;color:#0f172a;max-width:820px;margin:0 auto;}h1{color:#0284c7;}table{width:100%;border-collapse:collapse;margin-top:18px;}th,td{border:1px solid #cbd5e1;padding:10px;text-align:left;font-size:14px;}th{background:#f1f5f9;}</style>
      </head><body>
      <h1>MedAssist Diagnostic Laboratory Report</h1>
      <p><strong>Status:</strong> ${esc(r.status)} &nbsp;|&nbsp; <strong>Verified By:</strong> ${esc(r.verifiedBy?.name || "Pending Verification")}</p>
      <p><strong>Patient:</strong> ${esc(r.patient?.user?.name)} (${esc(r.patient?.patientId || "")})<br/>
      <strong>Ordering Physician:</strong> ${esc(r.labOrder?.doctor?.user?.name || "Doctor")}<br/>
      <strong>Tests:</strong> ${(r.labOrder?.tests || []).map((t) => esc(t.testName)).join(", ")}</p>
      <table><thead><tr><th>Parameter</th><th>Observed Value</th><th>Unit</th><th>Reference Range</th><th>Remarks</th></tr></thead>
      <tbody>${(r.results || []).map((row) => `<tr><td>${esc(row.parameter)}</td><td><strong>${esc(row.value)}</strong></td><td>${esc(row.unit)}</td><td>${esc(row.referenceRange)}</td><td>${esc(row.remarks)}</td></tr>`).join("")}</tbody></table>
      ${r.overallRemarks ? `<p style="margin-top:16px;"><strong>Laboratory Observations:</strong> ${esc(r.overallRemarks)}</p>` : ""}
      <script>if(window.location.search.includes('print=1'))window.print();</script>
      </body></html>`;

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.status(200).send(html);
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to generate lab report document" });
  }
};

module.exports = {
  listLabOrders,
  createLabOrder,
  updateLabOrderStatus,
  saveLabResult,
  verifyAndReleaseResult,
  listLabResults,
  downloadLabReportDocument
};
