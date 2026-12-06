const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true
    },
    password: {
      type: String,
      required: [
        function () {
          return this.accountStatus !== "PENDING_ACTIVATION";
        },
        "Password is required"
      ],
      select: false
    },
    phone: {
      type: String,
      trim: true
    },
    role: {
      type: String,
      enum: {
        values: ["ADMIN", "DOCTOR", "RECEPTIONIST", "LAB_TECHNICIAN", "PATIENT"],
        message: "{VALUE} is not a valid role"
      },
      default: "PATIENT"
    },
    accountStatus: {
      type: String,
      enum: {
        values: ["ACTIVE", "PENDING_ACTIVATION", "INACTIVE"],
        message: "{VALUE} is not a valid account status"
      },
      default: "ACTIVE"
    },
    activationTokenHash: {
      type: String,
      select: false
    },
    activationTokenExpiresAt: {
      type: Date,
      select: false
    },
    isActive: {
      type: Boolean,
      default: true
    },
    isEmailVerified: {
      type: Boolean,
      default: false
    },
    isPhoneVerified: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true
  }
);

const User = mongoose.model("User", userSchema);

module.exports = User;
