const mongoose = require("mongoose");
const AiClinicalArtifact = require("../models/AiClinicalArtifact");
const Doctor = require("../models/Doctor");
const aiProviderService = require("../services/aiProvider.service");
const aiSummarizationService = require("../services/aiSummarization.service");
const aiPrescriptionService = require("../services/aiPrescription.service");
const aiLabExplanationService = require("../services/aiLabExplanation.service");
const { resolveAuthenticatedPatient } = require("./patient.controller");

const getAiStatus = async (req, res) => {
  return res.status(200).json({
    success: true,
    message: "AI provider configuration status",
    data: aiProviderService.getPublicStatus()
  });
};

const summarizeClinicalRecords = async (req, res, next) => {
  try {
    const { patientId, recordIds } = req.body;
    const summary = await aiSummarizationService.generateSummary({
      patientId,
      recordIds,
      actorUser: req.user,
      req
    });

    return res.status(201).json({
      success: true,
      message: "AI medical summary drafted for physician review",
      data: summary
    });
  } catch (error) {
    next(error);
  }
};

const approveClinicalSummary = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid summary ID" });
    }

    const updated = await aiSummarizationService.approveAndShareSummary({
      summaryId: id,
      shareWithPatient: req.body.shareWithPatient,
      actorUser: req.user,
      req
    });

    return res.status(200).json({
      success: true,
      message: updated.sharedWithPatient
        ? "AI clinical summary approved and shared with patient"
        : "AI clinical summary approved for clinician records",
      data: updated
    });
  } catch (error) {
    next(error);
  }
};

const listClinicalSummaries = async (req, res) => {
  try {
    const filter = { artifactType: "MEDICAL_SUMMARY" };

    if (req.user.role === "PATIENT") {
      const ownPatient = await resolveAuthenticatedPatient(req.user);
      filter.patient = ownPatient._id;
      filter.reviewStatus = "APPROVED";
      filter.sharedWithPatient = true;
    } else if (req.user.role === "DOCTOR") {
      const doctor = await Doctor.findOne({ user: req.user._id }).lean();
      if (!doctor) {
        return res.status(200).json({ success: true, message: "No doctor profile", data: [] });
      }
      filter.doctor = doctor._id;
      if (req.query.patientId && mongoose.Types.ObjectId.isValid(req.query.patientId)) {
        filter.patient = req.query.patientId;
      }
    } else {
      return res.status(403).json({ success: false, message: "Unauthorized access to AI summaries" });
    }

    const items = await AiClinicalArtifact.find(filter)
      .sort({ createdAt: -1 })
      .populate({ path: "doctor", populate: { path: "user", select: "name" } })
      .populate("reviewedBy", "name role")
      .lean();

    return res.status(200).json({
      success: true,
      message: "AI medical summaries retrieved",
      data: items.map((s) => ({ ...s, id: s._id }))
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to retrieve AI medical summaries" });
  }
};

const explainPrescription = async (req, res, next) => {
  try {
    const { prescriptionId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(prescriptionId)) {
      return res.status(400).json({ success: false, message: "Invalid prescription ID" });
    }

    const explanation = await aiPrescriptionService.explainPrescription({
      prescriptionId,
      actorUser: req.user,
      req
    });

    return res.status(201).json({
      success: true,
      message: "AI prescription explanation generated",
      data: explanation
    });
  } catch (error) {
    next(error);
  }
};

const getPrescriptionExplanations = async (req, res) => {
  try {
    const { prescriptionId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(prescriptionId)) {
      return res.status(400).json({ success: false, message: "Invalid prescription ID" });
    }

    const filter = {
      artifactType: "PRESCRIPTION_EXPLANATION",
      prescription: prescriptionId
    };

    if (req.user.role === "PATIENT") {
      const ownPatient = await resolveAuthenticatedPatient(req.user);
      filter.patient = ownPatient._id;
    } else if (req.user.role === "DOCTOR") {
      const doc = await Doctor.findOne({ user: req.user._id }).lean();
      if (!doc) return res.status(403).json({ success: false, message: "Unauthorized" });
      filter.doctor = doc._id;
    } else {
      return res.status(403).json({ success: false, message: "Unauthorized" });
    }

    const items = await AiClinicalArtifact.find(filter).sort({ createdAt: -1 }).lean();
    return res.status(200).json({
      success: true,
      message: "Prescription explanations retrieved",
      data: items.map((i) => ({ ...i, id: i._id }))
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to load prescription explanations" });
  }
};

const explainLabReport = async (req, res, next) => {
  try {
    const { labResultId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(labResultId)) {
      return res.status(400).json({ success: false, message: "Invalid lab report ID" });
    }

    const explanation = await aiLabExplanationService.explainLabReport({
      labResultId,
      actorUser: req.user,
      req
    });

    return res.status(201).json({
      success: true,
      message: "AI laboratory report explanation generated",
      data: explanation
    });
  } catch (error) {
    next(error);
  }
};

const getLabReportExplanations = async (req, res) => {
  try {
    const { labResultId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(labResultId)) {
      return res.status(400).json({ success: false, message: "Invalid lab report ID" });
    }

    const filter = {
      artifactType: "LAB_REPORT_EXPLANATION",
      labResult: labResultId
    };

    if (req.user.role === "PATIENT") {
      const ownPatient = await resolveAuthenticatedPatient(req.user);
      filter.patient = ownPatient._id;
    } else if (req.user.role === "DOCTOR") {
      const doc = await Doctor.findOne({ user: req.user._id }).lean();
      if (!doc) return res.status(403).json({ success: false, message: "Unauthorized" });
      filter.doctor = doc._id;
    } else {
      return res.status(403).json({ success: false, message: "Unauthorized" });
    }

    const items = await AiClinicalArtifact.find(filter).sort({ createdAt: -1 }).lean();
    return res.status(200).json({
      success: true,
      message: "Lab report explanations retrieved",
      data: items.map((i) => ({ ...i, id: i._id }))
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to load lab report explanations" });
  }
};

module.exports = {
  getAiStatus,
  summarizeClinicalRecords,
  approveClinicalSummary,
  listClinicalSummaries,
  explainPrescription,
  getPrescriptionExplanations,
  explainLabReport,
  getLabReportExplanations
};
