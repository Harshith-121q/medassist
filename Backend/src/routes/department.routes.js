const express = require("express");
const router = express.Router();

const {
  seedInitialDepartments,
  listDepartments,
  getDepartmentById,
  createDepartment,
  updateDepartment,
  deleteDepartment
} = require("../controllers/department.controller");
const { authenticate, optionalAuthenticate } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");
const { validate } = require("../middleware/validate.middleware");
const {
  createDepartmentSchema,
  updateDepartmentSchema
} = require("../validators/clinic.validator");

router.get("/", optionalAuthenticate, listDepartments);
router.post("/seed-defaults", authenticate, authorizeRoles("ADMIN"), seedInitialDepartments);
router.get("/:id", getDepartmentById);

router.post(
  "/",
  authenticate,
  authorizeRoles("ADMIN"),
  validate(createDepartmentSchema),
  createDepartment
);
router.put(
  "/:id",
  authenticate,
  authorizeRoles("ADMIN"),
  validate(updateDepartmentSchema),
  updateDepartment
);
router.delete("/:id", authenticate, authorizeRoles("ADMIN"), deleteDepartment);

module.exports = router;
