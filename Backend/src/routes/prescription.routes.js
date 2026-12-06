const express = require("express");
const router = express.Router();

const {
  listPrescriptions,
  createPrescription,
  updatePrescription,
  downloadPrescriptionDocument
} = require("../controllers/prescription.controller");
const { authenticate } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");
const { validate } = require("../middleware/validate.middleware");
const {
  createPrescriptionSchema,
  updatePrescriptionSchema
} = require("../validators/prescription.validator");

router.use(authenticate);

router.get("/", authorizeRoles("PATIENT", "DOCTOR", "ADMIN"), listPrescriptions);
router.get("/:id/download", authorizeRoles("PATIENT", "DOCTOR", "ADMIN"), downloadPrescriptionDocument);
router.post("/", authorizeRoles("DOCTOR"), validate(createPrescriptionSchema), createPrescription);
router.put("/:id", authorizeRoles("DOCTOR"), validate(updatePrescriptionSchema), updatePrescription);

module.exports = router;
