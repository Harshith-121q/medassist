const AuditLog = require("../models/AuditLog");

/**
 * Record an immutable audit log entry without blocking the primary operation
 */
const logAudit = async ({
  userId,
  action,
  resourceType,
  resourceId,
  description,
  req,
  metadata
}) => {
  try {
    await AuditLog.create({
      user: userId || undefined,
      action,
      resourceType,
      resourceId,
      description,
      ipAddress: req?.ip || req?.connection?.remoteAddress || "",
      userAgent: req?.headers?.["user-agent"] || "",
      metadata
    });
  } catch (error) {
    console.error("[AuditLog] Failed to write audit entry:", error.message);
  }
};

module.exports = {
  logAudit
};
