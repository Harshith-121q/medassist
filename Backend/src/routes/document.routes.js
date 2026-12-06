const express = require("express");
const fs = require("fs");
const path = require("path");
const multer = require("multer");

const {
  listDocuments,
  uploadDocument,
  serveDocumentFile
} = require("../controllers/document.controller");
const { authenticate } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");

const router = express.Router();
const uploadDir = path.resolve(__dirname, "../../uploads");
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = [".pdf", ".png", ".jpg", ".jpeg"];
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (!allowed.includes(ext)) {
      return cb(new Error("Only PDF, PNG, JPG, and JPEG documents are permitted"));
    }
    cb(null, true);
  }
});

router.use(authenticate);

router.get("/", authorizeRoles("ADMIN", "DOCTOR", "LAB_TECHNICIAN", "RECEPTIONIST", "PATIENT"), listDocuments);
router.post(
  "/upload",
  authorizeRoles("ADMIN", "DOCTOR", "LAB_TECHNICIAN", "PATIENT"),
  upload.single("file"),
  uploadDocument
);
router.get(
  "/file/:filename",
  authorizeRoles("ADMIN", "DOCTOR", "LAB_TECHNICIAN", "RECEPTIONIST", "PATIENT"),
  serveDocumentFile
);

module.exports = router;
