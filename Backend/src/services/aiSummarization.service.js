const mongoose = require("mongoose");
const MedicalNote = require("../models/MedicalNote");
const Doctor = require("../models/Doctor");
const Patient = require("../models/Patient");
const Appointment = require("../models/Appointment");
const AiClinicalArtifact = require("../models/AiClinicalArtifact");
const aiProviderService = require("./aiProvider.service");
const notificationService = require("./notification.service");
const { logAudit } = require("./audit.service");

const DISCLAIMER =
  "AI-Generated Clinical Summary — Drafted from existing physician medical notes for clinician review. Original clinical records remain authoritative and unmodified.";

class AiSummarizationService {
  async generateSummary({ patientId, recordIds, actorUser, req }) {
    const doctor = await Doctor.findOne({ user: actorUser._id }).lean();
    if (!doctor) {
      const err = new Error("Active doctor profile is required to summarize clinical records");
      err.statusCode = 403;
      throw err;
    }

    const patient = await Patient.findById(patientId).populate("user", "name").lean();
    if (!patient) {
      const err = new Error("Patient not found");
      err.statusCode = 404;
      throw err;
    }

    const objectIds = recordIds.map((id) => new mongoose.Types.ObjectId(id));
    const notes = await MedicalNote.find({
      _id: { $in: objectIds },
      patient: patient._id
    })
      .sort({ createdAt: 1 })
      .populate({ path: "doctor", populate: { path: "user", select: "name" } })
      .populate("appointment", "appointmentDate startTime")
      .lean();

    if (notes.length === 0 || notes.length !== recordIds.length) {
      const err = new Error("One or more selected clinical records do not belong to this patient");
      err.statusCode = 403;
      throw err;
    }

    // Verify doctor is authorized: either authored one of the notes or has an appointment with this patient
    const isAuthor = notes.some((n) => String(n.doctor?._id || n.doctor) === String(doctor._id));
    const hasCareRelationship =
      isAuthor || Boolean(await Appointment.exists({ doctor: doctor._id, patient: patient._id }));

    if (!hasCareRelationship) {
      const err = new Error("You are not authorized to access this patient's clinical records");
      err.statusCode = 403;
      throw err;
    }

    const serializedRecords = notes.map((n, idx) => ({
      recordIndex: idx + 1,
      date: n.appointment?.appointmentDate
        ? new Date(n.appointment.appointmentDate).toISOString().slice(0, 10)
        : new Date(n.createdAt).toISOString().slice(0, 10),
      physician: n.doctor?.user?.name || "Clinic Physician",
      chiefComplaint: n.chiefComplaint || "",
      symptoms: n.symptoms || [],
      examination: n.examination || "",
      diagnosis: n.diagnosis || "",
      treatment: n.treatment || "",
      followUpInstructions: n.followUpInstructions || ""
    }));

    const aiRes = await aiProviderService.generateClinicalText({
      systemInstruction:
        "You are a clinical documentation assistant summarizing existing physician-authored medical records. Strictly preserve every clinical fact as written. Never invent facts, labs, or medications. Never add independent diagnoses or new treatment recommendations. Keep the summary concise, structured (Presenting Issues, Recorded Diagnoses, Documented Treatments, Follow-Up Plan), and factual.",
      userPrompt: `Summarize ONLY these authorized clinical records for patient ${patient.user?.name || "Patient"}:\n${JSON.stringify(serializedRecords, null, 2)}`,
      actorUserId: actorUser._id,
      resourceType: "AiClinicalArtifact",
      req,
      actionLabel: "AI medical record summarization"
    });

    const artifact = await AiClinicalArtifact.create({
      artifactType: "MEDICAL_SUMMARY",
      patient: patient._id,
      appointment: notes[notes.length - 1]?.appointment?._id || undefined,
      doctor: doctor._id,
      sourceRecordIds: notes.map((n) => n._id),
      requestedBy: actorUser._id,
      provider: aiRes.provider,
      model: aiRes.model,
      content: aiRes.text,
      disclaimer: DISCLAIMER,
      reviewStatus: "PENDING_REVIEW",
      sharedWithPatient: false
    });

    const populated = await AiClinicalArtifact.findById(artifact._id)
      .populate({ path: "doctor", populate: { path: "user", select: "name" } })
      .lean();

    return { ...populated, id: populated._id };
  }

  async approveAndShareSummary({ summaryId, shareWithPatient = true, actorUser, req }) {
    const doctor = await Doctor.findOne({ user: actorUser._id }).populate("user", "name").lean();
    if (!doctor) {
      const err = new Error("Only physicians can review and approve clinical summaries");
      err.statusCode = 403;
      throw err;
    }

    const artifact = await AiClinicalArtifact.findById(summaryId).populate({
      path: "patient",
      populate: { path: "user", select: "_id name" }
    });
    if (!artifact || artifact.artifactType !== "MEDICAL_SUMMARY") {
      const err = new Error("AI medical summary not found");
      err.statusCode = 404;
      throw err;
    }

    if (String(artifact.doctor) !== String(doctor._id)) {
      const err = new Error("Only the authoring physician can approve this summary");
      err.statusCode = 403;
      throw err;
    }

    artifact.reviewStatus = "APPROVED";
    artifact.reviewedBy = actorUser._id;
    artifact.reviewedAt = new Date();
    artifact.sharedWithPatient = Boolean(shareWithPatient);
    await artifact.save();

    if (artifact.sharedWithPatient && artifact.patient?.user?._id) {
      await notificationService.notifyUsers({
        recipientIds: [artifact.patient.user._id],
        type: "SYSTEM",
        title: "Doctor-Approved Visit Summary Available",
        message: `Dr. ${doctor.user?.name || "Physician"} approved and shared an AI-assisted summary of your medical records.`,
        relatedResourceType: "AiClinicalArtifact",
        relatedResourceId: artifact._id
      });
    }

    await logAudit({
      userId: actorUser._id,
      action: "APPROVE",
      resourceType: "AiClinicalArtifact",
      resourceId: artifact._id,
      description: `Doctor approved AI medical summary ${artifact._id} (sharedWithPatient=${artifact.sharedWithPatient})`,
      req
    });

    return { ...artifact.toObject(), id: artifact._id };
  }
}

module.exports = new AiSummarizationService();
