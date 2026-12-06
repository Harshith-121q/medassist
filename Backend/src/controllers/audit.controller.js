const AuditLog = require("../models/AuditLog");

/**
 * GET /api/audit-logs (ADMIN only)
 */
const listAuditLogs = async (req, res) => {
  try {
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const logs = await AuditLog.find()
      .populate("user", "name email role")
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    return res.status(200).json({
      success: true,
      message: "Audit logs retrieved successfully",
      data: logs
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve audit logs"
    });
  }
};

module.exports = {
  listAuditLogs
};
