const express = require("express");
const router = express.Router();

const {
  listLabOrders,
  createLabOrder,
  updateLabOrderStatus,
  saveLabResult,
  verifyAndReleaseResult,
  listLabResults,
  downloadLabReportDocument
} = require("../controllers/lab.controller");
const { authenticate } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");
const { validate } = require("../middleware/validate.middleware");
const {
  createLabOrderSchema,
  updateLabStatusSchema,
  saveLabResultSchema
} = require("../validators/lab.validator");

router.use(authenticate);

router.get("/orders", authorizeRoles("LAB_TECHNICIAN", "DOCTOR", "PATIENT", "ADMIN"), listLabOrders);
router.post("/orders", authorizeRoles("DOCTOR"), validate(createLabOrderSchema), createLabOrder);
router.patch(
  "/orders/:id/status",
  authorizeRoles("LAB_TECHNICIAN", "DOCTOR", "ADMIN"),
  validate(updateLabStatusSchema),
  updateLabOrderStatus
);
router.post(
  "/orders/:id/result",
  authorizeRoles("LAB_TECHNICIAN", "ADMIN"),
  validate(saveLabResultSchema),
  saveLabResult
);

router.get("/results", authorizeRoles("LAB_TECHNICIAN", "DOCTOR", "PATIENT", "ADMIN"), listLabResults);
router.get(
  "/results/:id/download",
  authorizeRoles("LAB_TECHNICIAN", "DOCTOR", "PATIENT", "ADMIN"),
  downloadLabReportDocument
);
router.patch("/results/:id/verify", authorizeRoles("DOCTOR", "ADMIN"), verifyAndReleaseResult);

module.exports = router;
