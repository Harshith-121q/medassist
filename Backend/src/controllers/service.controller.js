const mongoose = require("mongoose");
const Service = require("../models/Service");
const Department = require("../models/Department");
const { logAudit } = require("../services/audit.service");

const listServices = async (req, res) => {
  try {
    const includeInactive =
      req.query.includeInactive === "true" &&
      req.user &&
      ["ADMIN", "RECEPTIONIST"].includes(req.user.role);

    const filter = includeInactive ? {} : { isActive: true };
    if (req.query.departmentId && mongoose.Types.ObjectId.isValid(req.query.departmentId)) {
      filter.department = req.query.departmentId;
    }
    const search = String(req.query.search || "").trim();
    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [{ name: regex }, { description: regex }];
    }

    const services = await Service.find(filter)
      .populate("department", "name isActive")
      .sort({ name: 1 })
      .lean();

    return res.status(200).json({
      success: true,
      message: "Services retrieved successfully",
      data: services.map((s) => ({ ...s, id: s._id }))
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to load clinic services" });
  }
};

const createService = async (req, res) => {
  try {
    const { name, departmentId, description, price, duration, isActive } = req.body;
    let departmentRef;
    if (departmentId) {
      const dept = await Department.findById(departmentId).lean();
      if (!dept) {
        return res.status(404).json({ success: false, message: "Department not found" });
      }
      departmentRef = dept._id;
    }

    const created = await Service.create({
      name: name.trim(),
      department: departmentRef,
      description: description?.trim() || "",
      price: Number(price),
      duration: Number(duration || 30),
      isActive: isActive !== false
    });

    const populated = await Service.findById(created._id).populate("department", "name").lean();

    await logAudit({
      userId: req.user._id,
      action: "CREATE",
      resourceType: "Service",
      resourceId: created._id,
      description: `Created service ${created.name} ($${created.price})`,
      req
    });

    return res.status(201).json({
      success: true,
      message: `Service '${created.name}' created successfully`,
      data: { ...populated, id: populated._id }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to create service" });
  }
};

const updateService = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid service ID" });
    }

    const service = await Service.findById(id);
    if (!service) {
      return res.status(404).json({ success: false, message: "Service not found" });
    }

    const { name, departmentId, description, price, duration, isActive } = req.body;
    if (name !== undefined) service.name = name.trim();
    if (description !== undefined) service.description = description.trim();
    if (price !== undefined) service.price = Number(price);
    if (duration !== undefined) service.duration = Number(duration);
    if (isActive !== undefined) service.isActive = Boolean(isActive);

    if (departmentId !== undefined) {
      if (!departmentId) {
        service.department = undefined;
      } else {
        const dept = await Department.findById(departmentId).lean();
        if (!dept) {
          return res.status(404).json({ success: false, message: "Department not found" });
        }
        service.department = dept._id;
      }
    }

    await service.save();
    const populated = await Service.findById(service._id).populate("department", "name").lean();

    await logAudit({
      userId: req.user._id,
      action: "UPDATE",
      resourceType: "Service",
      resourceId: service._id,
      description: `Updated service ${service.name}`,
      req
    });

    return res.status(200).json({
      success: true,
      message: `Service '${service.name}' updated successfully`,
      data: { ...populated, id: populated._id }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to update service" });
  }
};

const updateServiceStatus = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid service ID" });
    }

    const service = await Service.findById(id);
    if (!service) {
      return res.status(404).json({ success: false, message: "Service not found" });
    }

    service.isActive = typeof req.body.isActive === "boolean" ? req.body.isActive : !service.isActive;
    await service.save();

    await logAudit({
      userId: req.user._id,
      action: "UPDATE",
      resourceType: "Service",
      resourceId: service._id,
      description: `${service.isActive ? "Activated" : "Deactivated"} service ${service.name}`,
      req
    });

    return res.status(200).json({
      success: true,
      message: `Service ${service.isActive ? "activated" : "deactivated"} successfully`,
      data: { ...service.toObject(), id: service._id }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to update service status" });
  }
};

module.exports = {
  listServices,
  createService,
  updateService,
  updateServiceStatus
};
