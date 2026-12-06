const { z } = require("zod");

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const medicineSchema = z.object({
  name: z.string().trim().min(1, "Medicine name is required").max(120),
  dosage: z.string().trim().max(80).optional().default(""),
  frequency: z.string().trim().max(80).optional().default(""),
  duration: z.string().trim().max(80).optional().default(""),
  route: z.string().trim().max(60).optional().default("Oral"),
  instructions: z.string().trim().max(300).optional().default("")
});

const createPrescriptionSchema = z.object({
  patientId: z.string().trim().regex(objectIdRegex, "Invalid patient ID"),
  appointmentId: z.string().trim().regex(objectIdRegex, "Invalid appointment ID"),
  medicines: z.array(medicineSchema).min(1, "At least one medicine is required"),
  generalInstructions: z.string().trim().max(600).optional().default(""),
  followUpDate: z.union([z.string().trim(), z.null()]).optional()
});

const updatePrescriptionSchema = z.object({
  medicines: z.array(medicineSchema).min(1).optional(),
  generalInstructions: z.string().trim().max(600).optional(),
  followUpDate: z.union([z.string().trim(), z.null()]).optional(),
  status: z.enum(["ACTIVE", "DISCONTINUED"]).optional(),
  isReleased: z.boolean().optional()
});

const createMedicalNoteSchema = z.object({
  appointmentId: z.string().trim().regex(objectIdRegex, "Invalid appointment ID"),
  chiefComplaint: z.string().trim().min(2, "Chief complaint is required").max(500),
  symptoms: z
    .union([
      z.array(z.string().trim()),
      z.string().trim().transform((s) => (s ? s.split(",").map((x) => x.trim()).filter(Boolean) : []))
    ])
    .optional()
    .default([]),
  medicalHistory: z.string().trim().max(1000).optional().default(""),
  examination: z.string().trim().max(1000).optional().default(""),
  diagnosis: z.string().trim().min(2, "Diagnosis is required").max(600),
  treatment: z.string().trim().min(2, "Treatment plan is required").max(1000),
  followUpInstructions: z.string().trim().max(800).optional().default(""),
  followUpDate: z.union([z.string().trim(), z.null()]).optional(),
  notes: z.string().trim().max(1000).optional().default(""),
  markAppointmentCompleted: z.boolean().optional().default(true)
});

const updateMedicalNoteSchema = createMedicalNoteSchema.omit({ appointmentId: true }).partial();

module.exports = {
  createPrescriptionSchema,
  updatePrescriptionSchema,
  createMedicalNoteSchema,
  updateMedicalNoteSchema
};
