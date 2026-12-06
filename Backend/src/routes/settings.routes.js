const express = require("express");
const router = express.Router();

const {
  getPublicSettings,
  getAdminSettings,
  updateAdminSettings
} = require("../controllers/settings.controller");
const { authenticate } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");
const { validate } = require("../middleware/validate.middleware");
const { updateClinicSettingsSchema } = require("../validators/clinic.validator");

router.get("/public", getPublicSettings);
router.get("/", authenticate, authorizeRoles("ADMIN"), getAdminSettings);
router.put(
  "/",
  authenticate,
  authorizeRoles("ADMIN"),
  validate(updateClinicSettingsSchema),
  updateAdminSettings
);

module.exports = router;
