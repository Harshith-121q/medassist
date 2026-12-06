const mongoose = require("mongoose");
const { DAYS_OF_WEEK } = require("../utils/constants");

const clinicSettingsSchema = new mongoose.Schema(
  {
    singletonKey: {
      type: String,
      unique: true,
      default: "DEFAULT",
      immutable: true
    },
    clinicName: {
      type: String,
      trim: true,
      default: "MedAssist Medical Center"
    },
    tagline: {
      type: String,
      trim: true,
      default: "In-Clinic Healthcare & Coordinated Care Operations"
    },
    phone: {
      type: String,
      trim: true,
      default: "+1 (800) 555-0199"
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: "care@medassist.clinic"
    },
    address: {
      type: String,
      trim: true,
      default: "MedAssist Clinical Campus, Suite 200"
    },
    workingHours: {
      startTime: { type: String, trim: true, default: "09:00" },
      endTime: { type: String, trim: true, default: "18:00" },
      workingDays: {
        type: [String],
        enum: DAYS_OF_WEEK,
        default: ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"]
      },
      defaultSlotDurationMinutes: { type: Number, default: 30, min: 10, max: 120 }
    },
    appointmentRules: {
      maxAdvanceBookingDays: { type: Number, default: 30, min: 1, max: 180 },
      cancellationWindowHours: { type: Number, default: 2, min: 0, max: 72 },
      allowPublicViewing: { type: Boolean, default: true }
    },
    notificationPreferences: {
      sendEmailNotifications: { type: Boolean, default: true },
      sendAppointmentReminders: { type: Boolean, default: true }
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User"
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("ClinicSettings", clinicSettingsSchema);
