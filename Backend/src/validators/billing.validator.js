const { z } = require("zod");
const { PAYMENT_METHODS } = require("../utils/constants");

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const createInvoiceSchema = z.object({
  patientId: z.string().trim().regex(objectIdRegex, "Invalid patient ID"),
  appointmentId: z.string().trim().regex(objectIdRegex, "Invalid appointment ID").optional().or(z.literal("")),
  items: z
    .array(
      z.object({
        description: z.string().trim().min(1, "Item description is required").max(200),
        serviceId: z.string().trim().regex(objectIdRegex).optional().or(z.literal("")),
        quantity: z.coerce.number().int().min(1).default(1),
        amount: z.coerce.number().min(0)
      })
    )
    .min(1, "Invoice must contain at least one charge item"),
  discount: z.coerce.number().min(0).optional().default(0),
  tax: z.coerce.number().min(0).optional().default(0)
});

const recordPaymentSchema = z.object({
  amount: z.coerce.number().positive("Payment amount must be greater than 0"),
  paymentMethod: z.enum(PAYMENT_METHODS, { required_error: "Payment method is required" }),
  reference: z.string().trim().max(120).optional().default("")
});

module.exports = {
  createInvoiceSchema,
  recordPaymentSchema
};
