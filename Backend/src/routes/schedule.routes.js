const express = require("express");
const router = express.Router();

const { listSchedules, upsertSchedule, deleteSchedule } = require("../controllers/schedule.controller");
const { authenticate, optionalAuthenticate } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");
const { validate } = require("../middleware/validate.middleware");
const { upsertScheduleSchema } = require("../validators/appointment.validator");

router.get("/", optionalAuthenticate, listSchedules);
router.post(
  "/",
  authenticate,
  authorizeRoles("ADMIN", "DOCTOR"),
  validate(upsertScheduleSchema),
  upsertSchedule
);
router.put(
  "/:id",
  authenticate,
  authorizeRoles("ADMIN", "DOCTOR"),
  validate(upsertScheduleSchema),
  upsertSchedule
);
router.delete("/:id", authenticate, authorizeRoles("ADMIN", "DOCTOR"), deleteSchedule);

module.exports = router;
