const express = require("express");
const router = express.Router();

const { listAuditLogs } = require("../controllers/audit.controller");
const { authenticate } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");

router.get("/", authenticate, authorizeRoles("ADMIN"), listAuditLogs);

module.exports = router;
