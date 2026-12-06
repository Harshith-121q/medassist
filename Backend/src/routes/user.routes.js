const express = require("express");
const router = express.Router();

const {
  listUsers,
  getUserById,
  updateUserStatus
} = require("../controllers/user.controller");
const { updateUserStatusSchema } = require("../validators/admin.validator");
const { authenticate } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");
const { validate } = require("../middleware/validate.middleware");

router.use(authenticate, authorizeRoles("ADMIN"));

router.get("/", listUsers);
router.get("/:id", getUserById);
router.patch("/:id/status", validate(updateUserStatusSchema), updateUserStatus);

module.exports = router;
