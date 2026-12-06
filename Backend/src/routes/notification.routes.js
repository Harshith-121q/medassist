const express = require("express");
const router = express.Router();

const {
  listMyNotifications,
  markNotificationRead,
  markAllNotificationsRead
} = require("../controllers/notification.controller");
const { authenticate } = require("../middleware/auth.middleware");

router.use(authenticate);

router.get("/", listMyNotifications);
router.patch("/read-all", markAllNotificationsRead);
router.patch("/:id/read", markNotificationRead);

module.exports = router;
