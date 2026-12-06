const express = require("express");
const router = express.Router();

const {
  getSlots,
  listAppointments,
  getAppointmentById,
  createAppointment,
  rescheduleAppointment,
  cancelAppointment,
  updateAppointmentStatus
} = require("../controllers/appointment.controller");
const { authenticate } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");
const { validate } = require("../middleware/validate.middleware");
const {
  createAppointmentSchema,
  rescheduleAppointmentSchema,
  cancelAppointmentSchema,
  updateAppointmentStatusSchema
} = require("../validators/appointment.validator");

// Live available slots lookup
router.get("/slots", getSlots);

router.use(authenticate);

router.get("/", authorizeRoles("ADMIN", "RECEPTIONIST", "DOCTOR", "PATIENT"), listAppointments);
router.get("/:id", authorizeRoles("ADMIN", "RECEPTIONIST", "DOCTOR", "PATIENT"), getAppointmentById);

router.post(
  "/",
  authorizeRoles("PATIENT", "RECEPTIONIST", "ADMIN"),
  validate(createAppointmentSchema),
  createAppointment
);

router.patch(
  "/:id/reschedule",
  authorizeRoles("PATIENT", "RECEPTIONIST", "ADMIN"),
  validate(rescheduleAppointmentSchema),
  rescheduleAppointment
);

router.patch(
  "/:id/cancel",
  authorizeRoles("PATIENT", "RECEPTIONIST", "ADMIN", "DOCTOR"),
  validate(cancelAppointmentSchema),
  cancelAppointment
);

router.patch(
  "/:id/status",
  authorizeRoles("ADMIN", "RECEPTIONIST", "DOCTOR"),
  validate(updateAppointmentStatusSchema),
  updateAppointmentStatus
);

module.exports = router;
