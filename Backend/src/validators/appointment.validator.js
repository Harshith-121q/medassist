const { z } = require("zod");
const { DAYS_OF_WEEK, APPOINTMENT_STATUSES } = require("../utils/constants");

const objectIdRegex = /^[0-9a-fA-F]{24}$/;
const hhmmRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;

const upsertScheduleSchema = z.object({
  doctorId: z.string({ required_error: "Doctor ID is required" }).trim().regex(objectIdRegex, "Invalid doctor ID"),
  dayOfWeek: z.enum(DAYS_OF_WEEK, { required_error: "Day of week is required" }),
  startTime: z.string({ required_error: "Start time is required" }).trim().regex(hhmmRegex, "Use HH:MM format (e.g. 09:00)"),
  endTime: z.string({ required_error: "End time is required" }).trim().regex(hhmmRegex, "Use HH:MM format (e.g. 17:00)"),
  breakStartTime: z.string().trim().regex(hhmmRegex, "Use HH:MM format").optional().or(z.literal("")),
  breakEndTime: z.string().trim().regex(hhmmRegex, "Use HH:MM format").optional().or(z.literal("")),
  slotDuration: z.coerce.number().int().min(10).max(120).optional().default(30),
  isAvailable: z.boolean().optional().default(true)
});

const createAppointmentSchema = z.object({
  doctorId: z.string({ required_error: "Doctor selection is required" }).trim().regex(objectIdRegex, "Invalid doctor ID"),
  patientId: z.string().trim().regex(objectIdRegex, "Invalid patient ID").optional(),
  serviceId: z.string().trim().regex(objectIdRegex, "Invalid service ID").optional().or(z.literal("")).or(z.null()),
  appointmentDate: z
    .string({ required_error: "Appointment date is required" })
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Appointment date must use YYYY-MM-DD format"),
  startTime: z.string({ required_error: "Slot start time is required" }).trim().regex(hhmmRegex, "Use HH:MM format"),
  reason: z.string().trim().max(500).optional().default("")
});

const rescheduleAppointmentSchema = z.object({
  doctorId: z.string().trim().regex(objectIdRegex, "Invalid doctor ID").optional(),
  appointmentDate: z
    .string({ required_error: "New appointment date is required" })
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Appointment date must use YYYY-MM-DD format"),
  startTime: z.string({ required_error: "New start time is required" }).trim().regex(hhmmRegex, "Use HH:MM format"),
  reason: z.string().trim().max(500).optional()
});

const cancelAppointmentSchema = z.object({
  cancellationReason: z.string().trim().max(300).optional().default("Cancelled by user")
});

const updateAppointmentStatusSchema = z.object({
  status: z.enum(APPOINTMENT_STATUSES),
  doctorId: z.string().trim().regex(objectIdRegex, "Invalid doctor ID").optional(),
  reason: z.string().trim().max(300).optional()
});

module.exports = {
  upsertScheduleSchema,
  createAppointmentSchema,
  rescheduleAppointmentSchema,
  cancelAppointmentSchema,
  updateAppointmentStatusSchema
};
