const Prescription = require("../models/Prescription");
const Patient = require("../models/Patient");
const Doctor = require("../models/Doctor");
const AiClinicalArtifact = require("../models/AiClinicalArtifact");
const aiProviderService = require("./aiProvider.service");

const DISCLAIMER =
  "AI-Generated Educational Explanation — Provided for clarity only. Your physician's original prescription takes strict priority. Do not change dosages or stop medicines without consulting your doctor.";

class AiPrescriptionService {
  async explainPrescription({ prescriptionId, actorUser, req }) {
    const rx = await Prescription.findById(prescriptionId)
      .populate({ path: "patient", populate: { path: "user", select: "_id name" } })
      .populate({
        path: "doctor",
        populate: [
          { path: "user", select: "_id name" },
          { path: "department", select: "name" }
        ]
      })
      .lean();

    if (!rx) {
      const err = new Error("Prescription not found");
      err.statusCode = 404;
      throw err;
    }

    if (actorUser.role === "PATIENT") {
      if (String(rx.patient?.user?._id) !== String(actorUser._id)) {
        const err = new Error("You are not authorized to access another patient's prescription");
        err.statusCode = 403;
        throw err;
      }
      if (rx.isReleased === false) {
        const err = new Error("This prescription is not released to your portal yet");
        err.statusCode = 403;
        throw err;
      }
    } else if (actorUser.role === "DOCTOR") {
      const doc = await Doctor.findOne({ user: actorUser._id }).lean();
      if (!doc || String(rx.doctor?._id) !== String(doc._id)) {
        const err = new Error("Doctors can only explain prescriptions they prescribed");
        err.statusCode = 403;
        throw err;
      }
    } else {
      const err = new Error("Unauthorized role for prescription explanation");
      err.statusCode = 403;
      throw err;
    }

    const inputData = {
      prescribingPhysician: rx.doctor?.user?.name || "Clinic Physician",
      department: rx.doctor?.department?.name || "",
      status: rx.status,
      medicines: (rx.medicines || []).map((m) => ({
        name: m.name,
        dosage: m.dosage || "",
        frequency: m.frequency || "",
        duration: m.duration || "",
        route: m.route || "Oral",
        instructions: m.instructions || ""
      })),
      generalInstructions: rx.generalInstructions || "",
      followUpDate: rx.followUpDate ? new Date(rx.followUpDate).toISOString().slice(0, 10) : null
    };

    const aiRes = await aiProviderService.generateClinicalText({
      systemInstruction:
        "You are a patient communication assistant explaining a doctor's existing prescription in plain, easy-to-read language. STRICT RULES: Never change medication names, dosages, frequency, route, or duration. Never recommend new medications or alter treatment. Explicitly state that the doctor's original prescription takes priority.",
      userPrompt: `Explain this prescription clearly for the patient:\n${JSON.stringify(inputData, null, 2)}`,
      actorUserId: actorUser._id,
      resourceType: "AiClinicalArtifact",
      resourceId: rx._id,
      req,
      actionLabel: "AI prescription explanation"
    });

    const artifact = await AiClinicalArtifact.create({
      artifactType: "PRESCRIPTION_EXPLANATION",
      patient: rx.patient._id,
      appointment: rx.appointment || undefined,
      doctor: rx.doctor?._id || undefined,
      prescription: rx._id,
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

module.exports = new AiPrescriptionService();
