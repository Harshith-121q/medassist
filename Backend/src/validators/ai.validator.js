const { z } = require("zod");

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const summarizeRecordsSchema = z.object({
  patientId: z
    .string({ required_error: "Patient ID is required" })
    .trim()
    .regex(objectIdRegex, "Invalid patient ID"),
  recordIds: z
    .array(z.string().trim().regex(objectIdRegex, "Invalid clinical record ID"))
    .min(1, "Select at least one clinical record to summarize")
    .max(20, "Cannot summarize more than 20 records at once")
});

const approveSummarySchema = z.object({
  shareWithPatient: z.boolean().optional().default(true)
});

module.exports = {
  summarizeRecordsSchema,
  approveSummarySchema
};
