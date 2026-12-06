const ClinicSettings = require("../models/ClinicSettings");
const { logAudit } = require("../services/audit.service");

const getOrCreateSettings = async () => {
  let settings = await ClinicSettings.findOne({ singletonKey: "DEFAULT" });
  if (!settings) {
    settings = await ClinicSettings.create({ singletonKey: "DEFAULT" });
  }
  return settings;
};

const getPublicSettings = async (req, res) => {
  try {
    const s = await getOrCreateSettings();
    return res.status(200).json({
      success: true,
      message: "Clinic settings retrieved",
      data: {
        clinicName: s.clinicName,
        tagline: s.tagline,
        phone: s.phone,
        email: s.email,
        address: s.address,
        workingHours: s.workingHours,
        appointmentRules: s.appointmentRules
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to load clinic settings" });
  }
};

const getAdminSettings = async (req, res) => {
  try {
    const s = await getOrCreateSettings();
    return res.status(200).json({
      success: true,
      message: "Administrator settings retrieved",
      data: s
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to load clinic settings" });
  }
};

const updateAdminSettings = async (req, res) => {
  try {
    const s = await getOrCreateSettings();
    const {
      clinicName,
      tagline,
      phone,
      email,
      address,
      workingHours,
      appointmentRules,
      notificationPreferences
    } = req.body;

    if (clinicName !== undefined) s.clinicName = clinicName;
    if (tagline !== undefined) s.tagline = tagline;
    if (phone !== undefined) s.phone = phone;
    if (email !== undefined) s.email = email;
    if (address !== undefined) s.address = address;

    if (workingHours) {
      s.workingHours = {
        ...s.workingHours?.toObject?.(),
        ...s.workingHours,
        ...workingHours
      };
    }
    if (appointmentRules) {
      s.appointmentRules = {
        ...s.appointmentRules?.toObject?.(),
        ...s.appointmentRules,
        ...appointmentRules
      };
    }
    if (notificationPreferences) {
      s.notificationPreferences = {
        ...s.notificationPreferences?.toObject?.(),
        ...s.notificationPreferences,
        ...notificationPreferences
      };
    }

    s.updatedBy = req.user._id;
    await s.save();

    await logAudit({
      userId: req.user._id,
      action: "UPDATE",
      resourceType: "ClinicSettings",
      resourceId: s._id,
      description: `Updated clinic configuration (${s.clinicName})`,
      req
    });

    return res.status(200).json({
      success: true,
      message: "Clinic settings saved successfully",
      data: s
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to save clinic settings" });
  }
};

module.exports = {
  getOrCreateSettings,
  getPublicSettings,
  getAdminSettings,
  updateAdminSettings
};
