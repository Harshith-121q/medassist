const express = require("express");
const router = express.Router();

const { getReports, exportReportsCsv } = require("../controllers/reports.controller");
const { authenticate } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");

router.use(authenticate, authorizeRoles("ADMIN"));
router.get("/", getReports);
router.get("/export", exportReportsCsv);

module.exports = router;
