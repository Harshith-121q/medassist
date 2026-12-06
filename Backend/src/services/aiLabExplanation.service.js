const LabResult = require("../models/LabResult");
const Doctor = require("../models/Doctor");
const AiClinicalArtifact = require("../models/AiClinicalArtifact");
const aiProviderService = require("./aiProvider.service");

const DISCLAIMER =
  "AI-Generated Educational Explanation — This explanation simplifies laboratory terminology and observed values only. It is not a medical diagnosis. Please consult your physician for clinical interpretation.";

class AiLabExplanationService {
  async explainLabReport({ labResultId, actorUser, req }) {
    const report = await LabResult.findById(labResultId)
      .populate({
        path: "labOrder",
        populate: { path: "doctor", populate: { path: "user", select: "_id name" } }
      })
      .populate({ path: "patient", populate: { path: "user", select: "_id name" } })
      .populate("verifiedBy", "name role")
      .lean();

    if (!report) {
      const err = new Error("Laboratory report not found");
      err.statusCode = 404;
      throw err;
    }

    if (!["VERIFIED", "RELEASED"].includes(report.status)) {
      const err = new Error("Only physician-verified laboratory reports can be explained with AI");
      err.statusCode = 403;
      throw err;
    }

    if (actorUser.role === "PATIENT") {
      if (String(report.patient?.user?._id) !== String(actorUser._id)) {
        const err = new Error("You are not authorized to access another patient's laboratory report");
        err.statusCode = 403;
        throw err;
      }
    } else if (actorUser.role === "DOCTOR") {
      const doc = await Doctor.findOne({ user: actorUser._id }).lean();
      if (!doc || String(report.labOrder?.doctor?._id) !== String(doc._id)) {
        const err = new Error("Doctors can only generate AI explanations for their ordered lab reports");
        err.statusCode = 403;
        throw err;
      }
    } else {
      const err = new Error("Unauthorized role for laboratory report explanation");
      err.statusCode = 403;
      throw err;
    }

    const inputData = {
      orderedTests: (report.labOrder?.tests || []).map((t) => t.testName),
      verifiedBy: report.verifiedBy?.name || "Clinic Physician",
      verifiedAt: report.verifiedAt ? new Date(report.verifiedAt).toISOString().slice(0, 10) : null,
      parameters: (report.results || []).map((row) => ({
        parameter: row.parameter,
        observedValue: row.value,
        unit: row.unit || "",
        referenceRange: row.referenceRange || "",
        remarks: row.remarks || ""
      })),
      laboratoryObservations: report.overallRemarks || ""
    };

    const aiRes = await aiProviderService.generateClinicalText({
      systemInstruction:
        "You are a medical laboratory education assistant explaining verified diagnostic test results in plain language. STRICT RULES: Report the exact observed values, units, and reference ranges provided. Explain whether values appear within, above, or below the listed reference range without diagnosing any disease or inventing any missing laboratory values. Explicitly state this is AI-generated educational information and advise consulting the physician.",
      userPrompt: `Explain this verified laboratory report clearly for the patient:\n${JSON.stringify(inputData, null, 2)}`,
      actorUserId: actorUser._id,
      resourceType: "AiClinicalArtifact",
      resourceId: report._id,
      req,
      actionLabel: "AI lab report explanation"
    });

    const artifact = await AiClinicalArtifact.create({
      artifactType: "LAB_REPORT_EXPLANATION",
      patient: report.patient._id,
      appointment: report.labOrder?.appointment || undefined,
      doctor: report.labOrder?.doctor?._id || undefined,
      labResult: report._id,
      requestedBy: actorUser._id,
      provider: aiRes.provider,
      model: aiRes.model,
      content: aiRes.text,
      disclaimer: DISCLAIMER,
      reviewStatus: "NOT_REQUIRED",
      sharedWithPatient: true
    });

    return { ...artifact.toObject(), id: artifact._id };
  }
}

module.exports = new AiLabExplanationService();
