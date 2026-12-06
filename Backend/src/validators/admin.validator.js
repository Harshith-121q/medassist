const { z } = require("zod");
const {
  RECRUITMENT_EXPERIENCE_OPTIONS,
  DOCTOR_QUALIFICATIONS,
  DOCTOR_SPECIALIZATIONS,
  RECEPTIONIST_QUALIFICATIONS,
  RECEPTIONIST_SKILLS,
  LAB_TECH_QUALIFICATIONS,
  LAB_TECH_SPECIALIZATIONS,
  LAB_TECH_SKILLS
} = require("../utils/constants");

const POSITION_ROLE_MAP = {
  DOCTOR: "DOCTOR",
  RECEPTIONIST: "RECEPTIONIST",
  LAB_TECHNICIAN: "LAB_TECHNICIAN",
  "Medical Doctor / Clinical Specialist": "DOCTOR",
  "MEDICAL DOCTOR / CLINICAL SPECIALIST": "DOCTOR",
  "Receptionist / Front Desk Care Coordinator": "RECEPTIONIST",
  "RECEPTIONIST / FRONT DESK CARE COORDINATOR": "RECEPTIONIST",
  "Laboratory Technician": "LAB_TECHNICIAN",
  "LABORATORY TECHNICIAN": "LAB_TECHNICIAN"
};

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const submitStaffApplicationSchema = z
  .object({
    name: z
      .string({ required_error: "Full name is required" })
      .trim()
      .min(2, "Full name must be at least 2 characters long")
      .max(100, "Full name cannot exceed 100 characters"),
    email: z
      .string({ required_error: "Email address is required" })
      .trim()
      .email("Please provide a valid email address")
      .toLowerCase(),
    requestedRole: z
      .string({ required_error: "Position applying for is required" })
      .trim()
      .transform((val) => POSITION_ROLE_MAP[val] || val)
      .refine(
        (val) => ["DOCTOR", "RECEPTIONIST", "LAB_TECHNICIAN"].includes(val),
        {
          message:
            "Position must be Medical Doctor / Clinical Specialist, Receptionist / Front Desk Care Coordinator, or Laboratory Technician"
        }
      ),
    qualification: z
      .string({ required_error: "Highest qualification / degree is required" })
      .trim()
      .min(2, "Highest qualification / degree is required")
      .max(200),
    experience: z
      .string({ required_error: "Years of experience is required" })
      .trim()
      .min(1, "Years of experience is required")
      .max(200),
    specialization: z.string().trim().max(150).optional().default(""),
    medicalRegistrationNumber: z.string().trim().max(100).optional().default(""),
    departmentId: z
      .string()
      .trim()
      .regex(objectIdRegex, "Invalid department ID")
      .optional()
      .or(z.literal(""))
      .or(z.null()),
    preferredDepartment: z.string().trim().max(120).optional().default(""),
    skills: z.array(z.string().trim().max(120)).optional().default([]),
    message: z.string().trim().max(1000).optional().default("")
  })
  .superRefine((data, ctx) => {
    if (!RECRUITMENT_EXPERIENCE_OPTIONS.includes(data.experience)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["experience"],
        message: "Please select a valid years of experience option"
      });
    }

    if (data.requestedRole === "DOCTOR") {
      if (!DOCTOR_QUALIFICATIONS.includes(data.qualification)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["qualification"],
          message: "Please select a valid medical qualification"
        });
      }
      if (!data.medicalRegistrationNumber || data.medicalRegistrationNumber.length < 3) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["medicalRegistrationNumber"],
          message: "Medical registration number is required for Doctor applications"
        });
      }
      if (!DOCTOR_SPECIALIZATIONS.includes(data.specialization)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["specialization"],
          message: "Please select a valid clinical specialization"
        });
      }
    }

    if (data.requestedRole === "RECEPTIONIST") {
      if (!RECEPTIONIST_QUALIFICATIONS.includes(data.qualification)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["qualification"],
          message: "Please select a valid qualification for Receptionist"
        });
      }
      if (!data.skills || data.skills.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["skills"],
          message: "Please select at least one receptionist skill"
        });
      } else if (data.skills.some((s) => !RECEPTIONIST_SKILLS.includes(s))) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["skills"],
          message: "Invalid receptionist skill selected"
        });
      }
    }

    if (data.requestedRole === "LAB_TECHNICIAN") {
      if (!LAB_TECH_QUALIFICATIONS.includes(data.qualification)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["qualification"],
          message: "Please select a valid laboratory qualification"
        });
      }
      if (!LAB_TECH_SPECIALIZATIONS.includes(data.specialization)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["specialization"],
          message: "Please select a valid laboratory specialization"
        });
      }
      if (!data.skills || data.skills.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["skills"],
          message: "Please select at least one laboratory skill"
        });
      } else if (data.skills.some((s) => !LAB_TECH_SKILLS.includes(s))) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["skills"],
          message: "Invalid laboratory skill selected"
        });
      }
    }
  });

const approveStaffApplicationSchema = z.object({
  departmentId: z
    .string()
    .trim()
    .regex(/^[0-9a-fA-F]{24}$/, "Invalid department ID")
    .optional()
    .or(z.literal("")),
  consultationFee: z.coerce.number().min(0).optional(),
  experienceYears: z.coerce.number().min(0).optional(),
  licenseNumber: z.string().trim().max(80).optional().default("")
});

const rejectStaffApplicationSchema = z.object({
  rejectionReason: z
    .string({ required_error: "Rejection reason is required" })
    .trim()
    .min(3, "Rejection reason must be at least 3 characters long")
    .max(500, "Rejection reason cannot exceed 500 characters")
});

const updateUserStatusSchema = z.object({
  isActive: z.boolean({ required_error: "isActive boolean is required" })
});

module.exports = {
  submitStaffApplicationSchema,
  approveStaffApplicationSchema,
  rejectStaffApplicationSchema,
  updateUserStatusSchema
};
