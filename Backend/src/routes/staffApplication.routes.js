const express = require("express");
const router = express.Router();

const {
  submitApplication,
  listApplications,
  getApplicationById,
  approveApplication,
  rejectApplication,
  regenerateActivationLink,
  retryApplicationEmail
} = require("../controllers/staffApplication.controller");
const {
  submitStaffApplicationSchema,
  approveStaffApplicationSchema,
  rejectStaffApplicationSchema
} = require("../validators/admin.validator");
const { authenticate } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");
const { validate } = require("../middleware/validate.middleware");
const { recruitmentRateLimiter } = require("../middleware/rateLimit.middleware");

// Public applicant submission (DOCTOR, RECEPTIONIST, LAB_TECHNICIAN only)
router.post("/", recruitmentRateLimiter, validate(submitStaffApplicationSchema), submitApplication);

// Admin-only management routes
router.get("/", authenticate, authorizeRoles("ADMIN"), listApplications);
router.get("/:id", authenticate, authorizeRoles("ADMIN"), getApplicationById);
router.patch(
  "/:id/approve",
  authenticate,
  authorizeRoles("ADMIN"),
  validate(approveStaffApplicationSchema),
  approveApplication
);
router.post(
  "/:id/regenerate-activation",
  authenticate,
  authorizeRoles("ADMIN"),
  regenerateActivationLink
);
router.post(
  "/:id/retry-email",
  authenticate,
  authorizeRoles("ADMIN"),
  retryApplicationEmail
);
router.patch(
  "/:id/reject",
  authenticate,
  authorizeRoles("ADMIN"),
  validate(rejectStaffApplicationSchema),
  rejectApplication
);

module.exports = router;
