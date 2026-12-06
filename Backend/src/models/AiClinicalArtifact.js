const mongoose = require("mongoose");

const aiClinicalArtifactSchema = new mongoose.Schema(
  {
    artifactType: {
      type: String,
      required: true,
      enum: ["MEDICAL_SUMMARY", "PRESCRIPTION_EXPLANATION", "LAB_REPORT_EXPLANATION"],
      index: true
    },
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Patient",
      required: true,
      index: true
    },
    appointment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Appointment",
      index: true
    },
    doctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Doctor",
      index: true
    },
    sourceRecordIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "MedicalNote"
      }
    ],
    prescription: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Prescription",
      index: true
    },
    labResult: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "LabResult",
      index: true
    },
    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    provider: {
      type: String,
      trim: true,
      default: ""
    },
    model: {
      type: String,
      trim: true,
      default: ""
    },
    content: {
      type: String,
      required: true,
      trim: true
    },
    disclaimer: {
      type: String,
      trim: true,
      required: true
    },
    reviewStatus: {
      type: String,
      enum: ["PENDING_REVIEW", "APPROVED", "NOT_REQUIRED"],
      default: "NOT_REQUIRED",
      index: true
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User"
    },
    reviewedAt: {
      type: Date
    },
    sharedWithPatient: {
      type: Boolean,
      default: false,
      index: true
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model("AiClinicalArtifact", aiClinicalArtifactSchema);
