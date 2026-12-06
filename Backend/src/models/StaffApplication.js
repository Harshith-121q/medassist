const mongoose = require("mongoose");

const staffApplicationSchema = new mongoose.Schema(
  {
    referenceId: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      index: true
    },
    name: {
      type: String,
      required: [true, "Applicant name is required"],
      trim: true
    },
    email: {
      type: String,
      required: [true, "Applicant email is required"],
      lowercase: true,
      trim: true
    },
    phone: {
      type: String,
      trim: true
    },
    requestedRole: {
      type: String,
      required: [true, "Requested role is required"],
      enum: {
        values: ["DOCTOR", "RECEPTIONIST", "LAB_TECHNICIAN"],
        message: "{VALUE} is not an eligible staff application role. ADMIN cannot be requested."
      }
    },
    qualification: {
      type: String,
      trim: true
    },
    experience: {
      type: String,
      trim: true
    },
    specialization: {
      type: String,
      trim: true
    },
    medicalRegistrationNumber: {
      type: String,
      trim: true
    },
    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Department"
    },
    preferredDepartment: {
      type: String,
      trim: true
    },
    skills: [
      {
        type: String,
        trim: true
      }
    ],
    message: {
      type: String,
      trim: true
    },
    documents: [
      {
        type: mongoose.Schema.Types.Mixed
      }
    ],
    status: {
      type: String,
      enum: {
        values: ["PENDING", "APPROVED", "REJECTED"],
        message: "{VALUE} is not a valid application status"
      },
      default: "PENDING",
      index: true
    },
    activationStatus: {
      type: String,
      enum: {
        values: ["NOT_ISSUED", "PENDING_ACTIVATION", "ACTIVE"],
        message: "{VALUE} is not a valid activation status"
      },
      default: "NOT_ISSUED"
    },
    activationTokenHash: {
      type: String,
      select: false,
      index: true
    },
    activationTokenExpiresAt: {
      type: Date,
      select: false
    },
    activationTokenUsedAt: {
      type: Date,
      select: false
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User"
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User"
    },
    reviewedAt: {
      type: Date
    },
    rejectionReason: {
      type: String,
      trim: true
    },
    lastEmailStatus: {
      sent: { type: Boolean, default: false },
      event: { type: String, trim: true },
      error: { type: String, trim: true },
      attemptedAt: { type: Date }
    }
  },
  {
    timestamps: true
  }
);

const StaffApplication = mongoose.model("StaffApplication", staffApplicationSchema);

module.exports = StaffApplication;
