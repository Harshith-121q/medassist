const mongoose = require("mongoose");
const Department = require("../models/Department");
const Doctor = require("../models/Doctor");
const Service = require("../models/Service");
const { INITIAL_DEPARTMENTS, SPECIALIZATION_TO_DEPARTMENT } = require("../utils/constants");
const { logAudit } = require("../services/audit.service");

const ensureInitialDepartments = async () => {
  const results = [];
  for (const deptSeed of INITIAL_DEPARTMENTS) {
    const existing = await Department.findOne({
      name: new RegExp(`^${deptSeed.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i")
    });
    if (!existing) {
      const created = await Department.create({
        name: deptSeed.name,
        description: deptSeed.description,
        specializations: deptSeed.specializations,
        isActive: true
      });
      results.push(created);
    } else if (!existing.specializations?.length && deptSeed.specializations?.length) {
      existing.specializations = deptSeed.specializations;
      await existing.save();
    }
  }
  return results;
};

const listDepartments = async (req, res) => {
  try {
    const includeInactive =
      req.query.includeInactive === "true" &&
      req.user &&
      ["ADMIN", "RECEPTIONIST"].includes(req.user.role);

    const filter = includeInactive ? {} : { isActive: true };
    const search = String(req.query.search || "").trim();
    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [{ name: regex }, { description: regex }];
    }

    const [departments, doctorCounts, serviceCounts] = await Promise.all([
      Department.find(filter).sort({ name: 1 }).lean(),
      Doctor.aggregate([
        { $match: includeInactive ? {} : { isAvailable: true } },
        { $group: { _id: "$department", count: { $sum: 1 } } }
      ]),
      Service.aggregate([
        { $match: includeInactive ? {} : { isActive: true } },
        { $group: { _id: "$department", count: { $sum: 1 } } }
      ])
    ]);

    const docMap = new Map(doctorCounts.filter((x) => x._id).map((x) => [String(x._id), x.count]));
    const svcMap = new Map(serviceCounts.filter((x) => x._id).map((x) => [String(x._id), x.count]));

    const items = departments.map((dept) => ({
      id: dept._id,
      _id: dept._id,
      name: dept.name,
      description: dept.description || "",
      specializations: Array.isArray(dept.specializations) ? dept.specializations : [],
      isActive: Boolean(dept.isActive),
      doctorsCount: docMap.get(String(dept._id)) || 0,
      servicesCount: svcMap.get(String(dept._id)) || 0,
      createdAt: dept.createdAt,
      updatedAt: dept.updatedAt
    }));

    return res.status(200).json({
      success: true,
      message: "Departments retrieved successfully",
      specializationMap: SPECIALIZATION_TO_DEPARTMENT,
      data: items
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve departments"
    });
  }
};

const getDepartmentById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid department ID" });
    }

    const department = await Department.findById(id).lean();
    if (!department) {
      return res.status(404).json({ success: false, message: "Department not found" });
    }

    const doctors = await Doctor.find({ department: department._id })
      .populate("user", "name isActive")
      .lean();

    return res.status(200).json({
      success: true,
      message: "Department retrieved successfully",
      data: {
        ...department,
        id: department._id,
        doctors: doctors
          .filter((d) => d.user?.isActive !== false)
          .map((d) => ({
            id: d._id,
            name: d.user?.name || "Doctor",
            specialization: d.specialization,
            qualification: d.qualification || "",
            experienceYears: d.experienceYears || 0,
            consultationFee: d.consultationFee || 0,
            isAvailable: Boolean(d.isAvailable)
          }))
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to load department" });
  }
};

const createDepartment = async (req, res) => {
  try {
    const { name, description, specializations, isActive } = req.body;
    const existing = await Department.findOne({
      name: new RegExp(`^${name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i")
    });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: "A department with this name already exists"
      });
    }

    const created = await Department.create({
      name: name.trim(),
      description: description?.trim() || "",
      specializations: Array.isArray(specializations) ? specializations : [],
      isActive: isActive !== false
    });

    await logAudit({
      userId: req.user._id,
      action: "CREATE",
      resourceType: "Department",
      resourceId: created._id,
      description: `Created department ${created.name}`,
      req
    });

    return res.status(201).json({
      success: true,
      message: `Department '${created.name}' created successfully`,
      data: { ...created.toObject(), id: created._id }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to create department" });
  }
};

const updateDepartment = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid department ID" });
    }

    const department = await Department.findById(id);
    if (!department) {
      return res.status(404).json({ success: false, message: "Department not found" });
    }

    const { name, description, specializations, isActive } = req.body;
    if (name !== undefined && name.trim().toLowerCase() !== department.name.toLowerCase()) {
      const dup = await Department.findOne({
        _id: { $ne: department._id },
        name: new RegExp(`^${name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i")
      });
      if (dup) {
        return res.status(409).json({
          success: false,
          message: "Another department already uses this name"
        });
      }
      department.name = name.trim();
    }
    if (description !== undefined) department.description = description.trim();
    if (specializations !== undefined) department.specializations = specializations;
    if (isActive !== undefined) department.isActive = Boolean(isActive);

    await department.save();

    await logAudit({
      userId: req.user._id,
      action: "UPDATE",
      resourceType: "Department",
      resourceId: department._id,
      description: `Updated department ${department.name}`,
      req
    });

    return res.status(200).json({
      success: true,
      message: `Department '${department.name}' updated successfully`,
      data: { ...department.toObject(), id: department._id }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to update department" });
  }
};

const deleteDepartment = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid department ID" });
    }

    const department = await Department.findById(id);
    if (!department) {
      return res.status(404).json({ success: false, message: "Department not found" });
    }

    const [linkedDoctors, linkedServices] = await Promise.all([
      Doctor.countDocuments({ department: department._id }),
      Service.countDocuments({ department: department._id })
    ]);

    if (linkedDoctors > 0 || linkedServices > 0) {
      department.isActive = false;
      await department.save();

      await logAudit({
        userId: req.user._id,
        action: "UPDATE",
        resourceType: "Department",
        resourceId: department._id,
        description: `Archived department ${department.name} (linked to ${linkedDoctors} doctors, ${linkedServices} services)`,
        req
      });

      return res.status(200).json({
        success: true,
        message: `Department '${department.name}' has ${linkedDoctors} doctor(s) and ${linkedServices} service(s), so it was archived safely instead of hard-deleted.`,
        data: { ...department.toObject(), id: department._id, archived: true }
      });
    }

    await Department.deleteOne({ _id: department._id });

    await logAudit({
      userId: req.user._id,
      action: "DELETE",
      resourceType: "Department",
      resourceId: department._id,
      description: `Deleted unused department ${department.name}`,
      req
    });

    return res.status(200).json({
      success: true,
      message: `Department '${department.name}' deleted successfully`
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to delete department" });
  }
};

const seedInitialDepartments = async (req, res) => {
  try {
    const created = await ensureInitialDepartments();
    return res.status(200).json({
      success: true,
      message: created.length
        ? `Initialized ${created.length} clinic department(s)`
        : "All 10 initial clinical departments already exist",
      data: { createdCount: created.length }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to initialize departments" });
  }
};

module.exports = {
  ensureInitialDepartments,
  seedInitialDepartments,
  listDepartments,
  getDepartmentById,
  createDepartment,
  updateDepartment,
  deleteDepartment
};
