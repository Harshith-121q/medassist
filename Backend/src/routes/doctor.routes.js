const express = require("express");
const router = express.Router();

const {
  listDoctors,
  getDoctorById,
  createDoctor,
  updateDoctor,
  updateDoctorStatus
} = require("../controllers/doctor.controller");
const { authenticate, optionalAuthenticate } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");
const { validate } = require("../middleware/validate.middleware");
const { createDoctorSchema, updateDoctorSchema } = require("../validators/clinic.validator");

router.get("/", optionalAuthenticate, listDoctors);
router.get("/:id", optionalAuthenticate, getDoctorById);
router.post("/", authenticate, authorizeRoles("ADMIN"), validate(createDoctorSchema), createDoctor);
router.put("/:id", authenticate, authorizeRoles("ADMIN"), validate(updateDoctorSchema), updateDoctor);
router.patch("/:id/status", authenticate, authorizeRoles("ADMIN"), updateDoctorStatus);

module.exports = router;
