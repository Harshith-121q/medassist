const express = require("express");
const router = express.Router();

const {
  getMyProfile,
  updateMyProfile,
  registerWalkInPatient,
  listPatients,
  getPatientById,
  updatePatientByStaff,
  updatePatientAccountStatus
} = require("../controllers/patient.controller");
const { authenticate } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");
const { validate } = require("../middleware/validate.middleware");
const {
  updatePatientProfileSchema,
  walkInRegisterPatientSchema
} = require("../validators/patient.validator");
const { adminUpdatePatientSchema } = require("../validators/clinic.validator");

router.use(authenticate);

// Authenticated Patient self-service routes
router.get("/me", authorizeRoles("PATIENT"), getMyProfile);
router.put("/me", authorizeRoles("PATIENT"), validate(updatePatientProfileSchema), updateMyProfile);

// Admin, Receptionist, and Doctor management/lookup routes
router.post(
  "/",
  authorizeRoles("RECEPTIONIST", "ADMIN"),
  validate(walkInRegisterPatientSchema),
  registerWalkInPatient
);
router.get("/", authorizeRoles("ADMIN", "RECEPTIONIST", "DOCTOR"), listPatients);
router.get("/:id", authorizeRoles("ADMIN", "RECEPTIONIST", "DOCTOR"), getPatientById);
router.put(
  "/:id",
  authorizeRoles("ADMIN", "RECEPTIONIST"),
  validate(adminUpdatePatientSchema),
  updatePatientByStaff
);
router.patch("/:id/status", authorizeRoles("ADMIN"), updatePatientAccountStatus);

module.exports = router;
