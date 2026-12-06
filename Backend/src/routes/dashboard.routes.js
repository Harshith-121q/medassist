const express = require("express");
const router = express.Router();

const {
  getAdminDashboard,
  getPatientDashboard,
  getReceptionistDashboard,
  getDoctorDashboard,
  getLabDashboard
} = require("../controllers/dashboard.controller");
const { authenticate } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");

router.get("/admin", authenticate, authorizeRoles("ADMIN"), getAdminDashboard);
router.get("/patient", authenticate, authorizeRoles("PATIENT"), getPatientDashboard);
router.get(
  "/receptionist",
  authenticate,
  authorizeRoles("RECEPTIONIST", "ADMIN"),
  getReceptionistDashboard
);
router.get("/doctor", authenticate, authorizeRoles("DOCTOR", "ADMIN"), getDoctorDashboard);
router.get("/lab", authenticate, authorizeRoles("LAB_TECHNICIAN", "ADMIN"), getLabDashboard);

module.exports = router;
