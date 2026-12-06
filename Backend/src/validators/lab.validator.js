const { z } = require("zod");
const { LAB_ORDER_STATUSES } = require("../utils/constants");

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const createLabOrderSchema = z.object({
  patientId: z.string().trim().regex(objectIdRegex, "Invalid patient ID"),
  appointmentId: z.string().trim().regex(objectIdRegex, "Invalid appointment ID").optional().or(z.literal("")),
  priority: z.enum(["NORMAL", "URGENT"]).optional().default("NORMAL"),
  clinicalInstructions: z.string().trim().max(600).optional().default(""),
  tests: z
    .array(
      z.object({
        testName: z.string().trim().min(2, "Test name is required").max(150),
        description: z.string().trim().max(300).optional().default("")
      })
    )
    .min(1, "At least one laboratory test is required")
});

const updateLabStatusSchema = z.object({
  status: z.enum([
    "ORDERED",
    "SAMPLE_PENDING",
    "SAMPLE_COLLECTED",
    "PROCESSING",
    "RESULT_ENTERED",
    "COMPLETED",
    "VERIFIED",
    "RELEASED",
    "CANCELLED"
  ])
});

const saveLabResultSchema = z.object({
  results: z
    .array(
      z.object({
        parameter: z.string().trim().min(1, "Parameter name is required").max(120),
        value: z.string().trim().min(1, "Result value is required").max(120),
        unit: z.string().trim().max(60).optional().default(""),
        referenceRange: z.string().trim().max(120).optional().default(""),
        remarks: z.string().trim().max(300).optional().default("")
      })
    )
    .min(1, "At least one test result row is required"),
  overallRemarks: z.string().trim().max(800).optional().default(""),
  submitForVerification: z.boolean().optional().default(true)
});

module.exports = {
  createLabOrderSchema,
  updateLabStatusSchema,
  saveLabResultSchema
};
