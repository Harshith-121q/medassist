const express = require("express");
const router = express.Router();

const {
  listMedicalNotes,
  createMedicalNote,
  updateMedicalNote
} = require("../controllers/medicalNote.controller");
const { authenticate } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");
const { validate } = require("../middleware/validate.middleware");
const {
  createMedicalNoteSchema,
  updateMedicalNoteSchema
} = require("../validators/prescription.validator");

router.use(authenticate);

router.get("/", authorizeRoles("PATIENT", "DOCTOR", "ADMIN"), listMedicalNotes);
router.post("/", authorizeRoles("DOCTOR"), validate(createMedicalNoteSchema), createMedicalNote);
router.put("/:id", authorizeRoles("DOCTOR"), validate(updateMedicalNoteSchema), updateMedicalNote);

module.exports = router;
