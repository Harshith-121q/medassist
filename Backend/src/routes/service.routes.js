const express = require("express");
const router = express.Router();

const {
  listServices,
  createService,
  updateService,
  updateServiceStatus
} = require("../controllers/service.controller");
const { authenticate, optionalAuthenticate } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");
const { validate } = require("../middleware/validate.middleware");
const { createServiceSchema, updateServiceSchema } = require("../validators/clinic.validator");

router.get("/", optionalAuthenticate, listServices);
router.post("/", authenticate, authorizeRoles("ADMIN"), validate(createServiceSchema), createService);
router.put("/:id", authenticate, authorizeRoles("ADMIN"), validate(updateServiceSchema), updateService);
router.patch("/:id/status", authenticate, authorizeRoles("ADMIN"), updateServiceStatus);

module.exports = router;
