const express = require("express");
const router = express.Router();

const {
  listInvoices,
  createInvoice,
  recordPayment,
  downloadReceiptDocument
} = require("../controllers/invoice.controller");
const { authenticate } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");
const { validate } = require("../middleware/validate.middleware");
const { createInvoiceSchema, recordPaymentSchema } = require("../validators/billing.validator");

router.use(authenticate);

router.get("/", authorizeRoles("ADMIN", "RECEPTIONIST", "PATIENT"), listInvoices);
router.get("/:id/receipt", authorizeRoles("ADMIN", "RECEPTIONIST", "PATIENT"), downloadReceiptDocument);
router.post("/", authorizeRoles("ADMIN", "RECEPTIONIST"), validate(createInvoiceSchema), createInvoice);
router.post(
  "/:id/payments",
  authorizeRoles("ADMIN", "RECEPTIONIST"),
  validate(recordPaymentSchema),
  recordPayment
);

module.exports = router;
