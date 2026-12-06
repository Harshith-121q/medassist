const mongoose = require("mongoose");
const Notification = require("../models/Notification");

/**
 * GET /api/notifications (Authenticated user's own notifications)
 */
const listMyNotifications = async (req, res) => {
  try {
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const [items, unreadCount] = await Promise.all([
      Notification.find({ recipient: req.user._id })
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean(),
      Notification.countDocuments({ recipient: req.user._id, isRead: false })
    ]);

    return res.status(200).json({
      success: true,
      message: "Notifications retrieved successfully",
      data: {
        unreadCount,
        notifications: items.map((n) => ({
          id: n._id,
          type: n.type,
          title: n.title,
          message: n.message,
          isRead: Boolean(n.isRead),
          relatedResourceType: n.relatedResourceType || "",
          relatedResourceId: n.relatedResourceId || null,
          createdAt: n.createdAt
        }))
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve notifications"
    });
  }
};

/**
 * PATCH /api/notifications/:id/read
 */
const markNotificationRead = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid notification ID"
      });
    }

    const updated = await Notification.findOneAndUpdate(
      { _id: id, recipient: req.user._id },
      { isRead: true },
      { new: true }
    ).lean();

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: "Notification not found"
      });
    }

    return res.status(200).json({
      success: true,
      message: "Notification marked as read",
      data: { id: updated._id, isRead: true }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to update notification"
    });
  }
};

/**
 * PATCH /api/notifications/read-all
 */
const markAllNotificationsRead = async (req, res) => {
  try {
    await Notification.updateMany(
      { recipient: req.user._id, isRead: false },
      { isRead: true }
    );

    return res.status(200).json({
      success: true,
      message: "All notifications marked as read"
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to update notifications"
    });
  }
};

module.exports = {
  listMyNotifications,
  markNotificationRead,
  markAllNotificationsRead
};
