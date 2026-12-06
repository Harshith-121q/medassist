const express = require("express");
const router = express.Router();

const {
  getAiStatus,
  summarizeClinicalRecords,
  approveClinicalSummary,
  listClinicalSummaries,
  explainPrescription,
  getPrescriptionExplanations,
  explainLabReport,
  getLabReportExplanations
} = require("../controllers/ai.controller");
const { authenticate } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");
const { validate } = require("../middleware/validate.middleware");
const { aiRateLimiter } = require("../middleware/rateLimit.middleware");
const { summarizeRecordsSchema, approveSummarySchema } = require("../validators/ai.validator");

router.use(authenticate);

// Provider readiness status (never exposes secrets or keys)
router.get("/status", authorizeRoles("ADMIN", "DOCTOR", "PATIENT"), getAiStatus);

// Phase 3: Medical Document Summarization (Doctor generates & approves; Patient views only approved)
router.get("/summaries", authorizeRoles("DOCTOR", "PATIENT"), listClinicalSummaries);
router.post(
  "/summarize-records",
  authorizeRoles("DOCTOR"),
  aiRateLimiter,
  validate(summarizeRecordsSchema),
  summarizeClinicalRecords
);
router.patch(
  "/summaries/:id/approve",
  authorizeRoles("DOCTOR"),
  validate(approveSummarySchema),
  approveClinicalSummary
);

// Phase 4: Prescription Explanation (Patient owns prescription; Doctor owns prescribed Rx)
router.get(
  "/explanations/prescription/:prescriptionId",
  authorizeRoles("PATIENT", "DOCTOR"),
  getPrescriptionExplanations
);
router.post(
  "/explain-prescription/:prescriptionId",
  authorizeRoles("PATIENT", "DOCTOR"),
  aiRateLimiter,
  explainPrescription
);

// Phase 5: Laboratory Report Explanation (Verified/Released reports only)
router.get(
  "/explanations/lab-report/:labResultId",
  authorizeRoles("PATIENT", "DOCTOR"),
  getLabReportExplanations
);
router.post(
  "/explain-lab-report/:labResultId",
  authorizeRoles("PATIENT", "DOCTOR"),
  aiRateLimiter,
  explainLabReport
);

module.exports = router;
