const Notification = require("../models/Notification");
const User = require("../models/User");
const { getPositionLabel } = require("./brevoEmail.service");

class NotificationService {
  /**
   * Create in-app notifications for all active ADMIN users when a staff application arrives.
   */
  async notifyAdminsNewStaffApplication(application) {
    try {
      const admins = await User.find({ role: "ADMIN", isActive: true }).select("_id").lean();
      if (!admins.length) return;

      const positionLabel = getPositionLabel(application.requestedRole);
      const docs = admins.map((admin) => ({
        recipient: admin._id,
        type: "SYSTEM",
        title: "New Staff Application",
        message: `${application.name} applied for ${positionLabel} (${application.referenceId || "Pending Review"})`,
        isRead: false,
        relatedResourceType: "StaffApplication",
        relatedResourceId: application._id
      }));

      await Notification.insertMany(docs);
    } catch (error) {
      console.error(`[NotificationService] Failed to create admin notifications: ${error.message}`);
    }
  }

  /**
   * Create in-app notifications for one or more target user IDs without interrupting primary DB writes.
   */
  async notifyUsers({ recipientIds = [], type = "SYSTEM", title, message, relatedResourceType = "", relatedResourceId = null }) {
    try {
      const uniqueIds = [...new Set(recipientIds.filter(Boolean).map((id) => String(id)))];
      if (!uniqueIds.length) return;

      const docs = uniqueIds.map((recipient) => ({
        recipient,
        type,
        title,
        message,
        isRead: false,
        relatedResourceType,
        ...(relatedResourceId ? { relatedResourceId } : {})
      }));

      await Notification.insertMany(docs);
    } catch (error) {
      console.error(`[NotificationService] Failed to notify users: ${error.message}`);
    }
  }
}

module.exports = new NotificationService();
