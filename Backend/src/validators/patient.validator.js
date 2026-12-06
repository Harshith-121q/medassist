const { z } = require("zod");

const emergencyContactSchema = z
  .object({
    name: z.string().trim().max(100, "Emergency contact name cannot exceed 100 characters").optional().default(""),
    relationship: z.string().trim().max(60, "Relationship cannot exceed 60 characters").optional().default(""),
    phone: z.string().trim().max(20, "Emergency phone cannot exceed 20 characters").optional().default("")
  })
  .optional();

const updatePatientProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters long")
    .max(100, "Name cannot exceed 100 characters")
    .optional(),
  phone: z
    .string()
    .trim()
    .min(8, "Please enter a valid mobile number (at least 8 digits)")
    .max(20, "Mobile number cannot exceed 20 characters")
    .optional(),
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
    .optional(),
  emergencyContact: emergencyContactSchema
});

const walkInRegisterPatientSchema = z.object({
  name: z
    .string({ required_error: "Patient full name is required" })
    .trim()
    .min(2, "Name must be at least 2 characters long")
    .max(100),
  email: z
    .string({ required_error: "Email address is required" })
    .trim()
    .email("Please provide a valid email address")
    .toLowerCase(),
  phone: z
    .string({ required_error: "Phone number is required" })
    .trim()
    .min(8, "Please enter a valid mobile number (at least 8 digits)")
    .max(20),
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
    .union([z.enum(["MALE", "FEMALE", "OTHER", "PREFER_NOT_TO_SAY"]), z.literal(""), z.null()])
    .optional(),
  address: z.string().trim().max(300).optional().default(""),
  emergencyContact: emergencyContactSchema
});

module.exports = {
  updatePatientProfileSchema,
  walkInRegisterPatientSchema
};
