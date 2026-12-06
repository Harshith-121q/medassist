const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const Document = require("../models/Document");
const { resolveAuthenticatedPatient } = require("./patient.controller");
const { logAudit } = require("../services/audit.service");

const uploadRoot = path.resolve(__dirname, "../../uploads");

const listDocuments = async (req, res) => {
  try {
    const filter = {};
    if (req.user.role === "PATIENT") {
      const patient = await resolveAuthenticatedPatient(req.user);
      filter.patient = patient._id;
    } else if (req.query.patientId && mongoose.Types.ObjectId.isValid(req.query.patientId)) {
      filter.patient = req.query.patientId;
    }

    const docs = await Document.find(filter)
      .sort({ createdAt: -1 })
      .populate("uploadedBy", "name role")
      .lean();

    return res.status(200).json({
      success: true,
      message: "Documents retrieved",
      data: docs.map((d) => ({ ...d, id: d._id }))
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to retrieve documents" });
  }
};

const uploadDocument = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: "No file uploaded" });
    }

    const { patientId, documentType = "LAB_REPORT", description = "", visibility = "PATIENT" } = req.body;
    let resolvedPatientId = patientId && mongoose.Types.ObjectId.isValid(patientId) ? patientId : undefined;
    if (req.user.role === "PATIENT") {
      const ownPatient = await resolveAuthenticatedPatient(req.user);
      resolvedPatientId = ownPatient._id;
    }

    const doc = await Document.create({
      ...(resolvedPatientId ? { patient: resolvedPatientId } : {}),
      uploadedBy: req.user._id,
      documentType,
      fileName: req.file.originalname,
      fileUrl: `/api/documents/file/${req.file.filename}`,
      mimeType: req.file.mimetype,
      fileSize: req.file.size,
      description,
      visibility
    });

    await logAudit({
      userId: req.user._id,
      action: "CREATE",
      resourceType: "Document",
      resourceId: doc._id,
      description: `Uploaded document ${req.file.originalname} (${documentType})`,
      req
    });

    return res.status(201).json({
      success: true,
      message: "Document uploaded successfully",
      data: { ...doc.toObject(), id: doc._id }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to upload document" });
  }
};

const serveDocumentFile = async (req, res) => {
  try {
    const safeName = path.basename(req.params.filename || "");
    const fullPath = path.join(uploadRoot, safeName);
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ success: false, message: "File not found" });
    }

    const doc = await Document.findOne({ fileUrl: `/api/documents/file/${safeName}` })
      .populate("patient", "user")
      .lean();

    if (req.user.role === "PATIENT" && doc && String(doc.patient?.user) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: "Access denied" });
    }

    return res.sendFile(fullPath);
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to serve document" });
  }
};

module.exports = {
  listDocuments,
  uploadDocument,
  serveDocumentFile
};
