const { z } = require("zod");
const { DAYS_OF_WEEK, GENDER_OPTIONS } = require("../utils/constants");

const objectIdRegex = /^[0-9a-fA-F]{24}$/;
const hhmmRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;

const createDepartmentSchema = z.object({
  name: z
    .string({ required_error: "Department name is required" })
    .trim()
    .min(2, "Department name must be at least 2 characters")
    .max(80, "Department name cannot exceed 80 characters"),
  description: z.string().trim().max(500).optional().default(""),
  specializations: z
    .union([
      z.array(z.string().trim().max(100)),
      z.string().trim().transform((s) => (s ? s.split(",").map((x) => x.trim()).filter(Boolean) : []))
    ])
    .optional()
    .default([]),
  isActive: z.boolean().optional().default(true)
});

const updateDepartmentSchema = createDepartmentSchema.partial();

const createDoctorSchema = z.object({
  userId: z
    .string()
    .trim()
    .regex(objectIdRegex, "Invalid user ID")
    .optional(),
  name: z.string().trim().min(2).max(100).optional(),
  email: z.string().trim().email().toLowerCase().optional(),
  phone: z.string().trim().min(8).max(20).optional(),
  password: z.string().min(8).max(100).optional(),
  departmentId: z
    .string()
    .trim()
    .regex(objectIdRegex, "Invalid department ID")
    .optional()
    .or(z.literal(""))
    .or(z.null()),
  specialization: z
    .string({ required_error: "Specialization is required" })
    .trim()
    .min(2, "Specialization must be at least 2 characters")
    .max(150),
  qualification: z.string().trim().max(200).optional().default(""),
  experienceYears: z.coerce.number().min(0).max(80).optional().default(0),
  consultationFee: z.coerce.number().min(0).max(100000).optional().default(0),
  licenseNumber: z.string().trim().max(80).optional().default(""),
  bio: z.string().trim().max(1000).optional().default(""),
  languages: z
    .union([
      z.array(z.string().trim()),
      z.string().trim().transform((s) => (s ? s.split(",").map((x) => x.trim()).filter(Boolean) : []))
    ])
    .optional()
    .default(["English"]),
  isAvailable: z.boolean().optional().default(true)
});

const updateDoctorSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().min(8).max(20).optional(),
  departmentId: z
    .string()
    .trim()
    .regex(objectIdRegex, "Invalid department ID")
    .optional()
    .or(z.literal(""))
    .or(z.null()),
  specialization: z.string().trim().min(2).max(150).optional(),
  qualification: z.string().trim().max(200).optional(),
  experienceYears: z.coerce.number().min(0).max(80).optional(),
  consultationFee: z.coerce.number().min(0).max(100000).optional(),
  licenseNumber: z.string().trim().max(80).optional(),
  bio: z.string().trim().max(1000).optional(),
  languages: z
    .union([
      z.array(z.string().trim()),
      z.string().trim().transform((s) => (s ? s.split(",").map((x) => x.trim()).filter(Boolean) : []))
    ])
    .optional(),
  isAvailable: z.boolean().optional()
});

const createServiceSchema = z.object({
  name: z
    .string({ required_error: "Service name is required" })
    .trim()
    .min(2, "Service name must be at least 2 characters")
    .max(120),
  departmentId: z
    .string()
    .trim()
    .regex(objectIdRegex, "Invalid department ID")
    .optional()
    .or(z.literal(""))
    .or(z.null()),
  description: z.string().trim().max(500).optional().default(""),
  price: z.coerce.number({ required_error: "Price is required" }).min(0, "Price must be >= 0"),
  duration: z.coerce.number().int().min(5).max(480).optional().default(30),
  isActive: z.boolean().optional().default(true)
});

const updateServiceSchema = createServiceSchema.partial();

const updateClinicSettingsSchema = z.object({
  clinicName: z.string().trim().min(2).max(120).optional(),
  tagline: z.string().trim().max(200).optional(),
  phone: z.string().trim().max(30).optional(),
  email: z.string().trim().email().toLowerCase().optional(),
  address: z.string().trim().max(300).optional(),
  workingHours: z
    .object({
      startTime: z.string().trim().regex(hhmmRegex, "Use HH:MM format").optional(),
      endTime: z.string().trim().regex(hhmmRegex, "Use HH:MM format").optional(),
      workingDays: z.array(z.enum(DAYS_OF_WEEK)).min(1).optional(),
      defaultSlotDurationMinutes: z.coerce.number().int().min(10).max(120).optional()
    })
    .optional(),
  appointmentRules: z
    .object({
      maxAdvanceBookingDays: z.coerce.number().int().min(1).max(180).optional(),
      cancellationWindowHours: z.coerce.number().int().min(0).max(72).optional(),
      allowPublicViewing: z.boolean().optional()
    })
    .optional(),
  notificationPreferences: z
    .object({
      sendEmailNotifications: z.boolean().optional(),
      sendAppointmentReminders: z.boolean().optional()
    })
    .optional()
});

const adminUpdatePatientSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().min(8).max(20).optional(),
  dateOfBirth: z
    .union([z.string().trim(), z.null()])
    .optional()
    .refine((v) => !v || !Number.isNaN(new Date(v).getTime()), "Invalid date of birth"),
  gender: z.union([z.enum(GENDER_OPTIONS), z.literal(""), z.null()]).optional(),
  address: z.string().trim().max(300).optional(),
  emergencyContact: z
    .object({
      name: z.string().trim().max(100).optional().default(""),
      relationship: z.string().trim().max(60).optional().default(""),
      phone: z.string().trim().max(20).optional().default("")
    })
    .optional(),
  notes: z.string().trim().max(500).optional()
});

module.exports = {
  createDepartmentSchema,
  updateDepartmentSchema,
  createDoctorSchema,
  updateDoctorSchema,
  createServiceSchema,
  updateServiceSchema,
  updateClinicSettingsSchema,
  adminUpdatePatientSchema
};
