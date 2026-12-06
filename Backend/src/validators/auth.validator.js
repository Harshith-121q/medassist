const { z } = require("zod");

const strongPasswordSchema = z
  .string({ required_error: "Password is required" })
  .min(8, "Password must be at least 8 characters long")
  .max(100, "Password cannot exceed 100 characters")
  .regex(/[A-Z]/, "Password must include at least one uppercase letter")
  .regex(/[a-z]/, "Password must include at least one lowercase letter")
  .regex(/[0-9]/, "Password must include at least one number")
  .regex(/[^A-Za-z0-9]/, "Password must include at least one special character");

const registerSchema = z
  .object({
    name: z
      .string({ required_error: "Full name is required" })
      .trim()
      .min(2, "Name must be at least 2 characters long")
      .max(100, "Name cannot exceed 100 characters"),
    email: z
      .string({ required_error: "Email is required" })
      .trim()
      .email("Please provide a valid email address")
      .toLowerCase(),
    password: strongPasswordSchema,
    confirmPassword: z
      .string({ required_error: "Please confirm your password" })
      .min(1, "Please confirm your password"),
    phone: z
      .string({ required_error: "Mobile number is required" })
      .trim()
      .min(8, "Please enter a valid mobile number (at least 8 digits)")
      .max(20, "Mobile number cannot exceed 20 characters")
      .refine(
        (val) => /^[+\d\s()-]{8,20}$/.test(val) && val.replace(/\D/g, "").length >= 8,
        { message: "Please enter a valid mobile number (at least 8 digits)" }
      ),
    dateOfBirth: z
      .union([z.string().trim(), z.null()])
      .optional()
      .refine(
        (val) => {
          if (!val) return true;
          const parsed = new Date(val);
          return !Number.isNaN(parsed.getTime()) && parsed <= new Date();
        },
        { message: "Date of birth must be a valid date in the past" }
      ),
    gender: z
      .union([
        z.enum(["MALE", "FEMALE", "OTHER", "PREFER_NOT_TO_SAY"]),
        z.literal(""),
        z.null()
      ])
      .optional(),
    address: z
      .string()
      .trim()
      .max(300, "Address cannot exceed 300 characters")
      .optional()
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Password and confirm password do not match",
    path: ["confirmPassword"]
  });

const verifyOtpSchema = z
  .object({
    email: z
      .string()
      .trim()
      .email("Please provide a valid email address")
      .toLowerCase()
      .optional(),
    phone: z
      .string()
      .trim()
      .min(8, "Valid mobile number is required")
      .optional(),
    otp: z
      .string({ required_error: "Verification OTP code is required" })
      .trim()
      .length(6, "Verification code must be exactly 6 digits")
  })
  .refine((data) => Boolean(data.email || data.phone), {
    message: "Email address or phone number is required",
    path: ["email"]
  });

const resendOtpSchema = z
  .object({
    email: z
      .string()
      .trim()
      .email("Please provide a valid email address")
      .toLowerCase()
      .optional(),
    phone: z
      .string()
      .trim()
      .min(8, "Valid mobile number is required")
      .optional()
  })
  .refine((data) => Boolean(data.email || data.phone), {
    message: "Email address or phone number is required",
    path: ["email"]
  });

const loginSchema = z.object({
  email: z
    .string({ required_error: "Email is required" })
    .trim()
    .email("Please provide a valid email address")
    .toLowerCase(),
  password: z
    .string({ required_error: "Password is required" })
    .min(1, "Password is required")
});

const refreshSchema = z.object({
  refreshToken: z.string().trim().optional()
});

const activateAccountSchema = z
  .object({
    token: z
      .string({ required_error: "Activation token is required" })
      .trim()
      .min(32, "Invalid activation token"),
    phone: z
      .string({ required_error: "Phone number is required" })
      .trim()
      .min(8, "Please enter a valid phone number (at least 8 digits)")
      .max(20, "Phone number cannot exceed 20 characters"),
    password: z
      .string({ required_error: "Password is required" })
      .min(8, "Password must be at least 8 characters long")
      .max(100, "Password cannot exceed 100 characters")
      .regex(/[A-Z]/, "Password must include at least one uppercase letter")
      .regex(/[a-z]/, "Password must include at least one lowercase letter")
      .regex(/[0-9]/, "Password must include at least one number")
      .regex(/[^A-Za-z0-9]/, "Password must include at least one special character"),
    confirmPassword: z.string({ required_error: "Please confirm your password" })
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"]
  });

const changePasswordSchema = z
  .object({
    currentPassword: z
      .string({ required_error: "Current password is required" })
      .min(1, "Current password is required"),
    newPassword: z
      .string({ required_error: "New password is required" })
      .min(8, "New password must be at least 8 characters long")
      .max(100, "Password cannot exceed 100 characters")
      .regex(/[A-Z]/, "Password must include at least one uppercase letter")
      .regex(/[a-z]/, "Password must include at least one lowercase letter")
      .regex(/[0-9]/, "Password must include at least one number")
      .regex(/[^A-Za-z0-9]/, "Password must include at least one special character"),
    confirmPassword: z.string({ required_error: "Please confirm your new password" })
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "New password and confirmation do not match",
    path: ["confirmPassword"]
  });

module.exports = {
  registerSchema,
  verifyOtpSchema,
  resendOtpSchema,
  loginSchema,
  refreshSchema,
  activateAccountSchema,
  changePasswordSchema
};
