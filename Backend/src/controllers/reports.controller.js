const User = require("../models/User");
const Patient = require("../models/Patient");
const Doctor = require("../models/Doctor");
const Department = require("../models/Department");
const Appointment = require("../models/Appointment");
const Invoice = require("../models/Invoice");
const LabOrder = require("../models/LabOrder");

const buildClinicReportsData = async () => {
  const now = new Date();
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const [
    totalPatients,
    newPatientsThisMonth,
    totalDoctors,
    totalReceptionists,
    totalLabTechs,
    totalAppointments,
    todaysAppointments,
    monthAppointments,
    completedAppointments,
    cancelledAppointments,
    invoiceAgg,
    doctorWorkload,
    departmentPerformance,
    totalLabOrders
  ] = await Promise.all([
    Patient.countDocuments(),
    Patient.countDocuments({ createdAt: { $gte: startOfMonth } }),
    Doctor.countDocuments(),
    User.countDocuments({ role: "RECEPTIONIST" }),
    User.countDocuments({ role: "LAB_TECHNICIAN" }),
    Appointment.countDocuments(),
    Appointment.countDocuments({ appointmentDate: { $gte: startOfToday } }),
    Appointment.countDocuments({ appointmentDate: { $gte: startOfMonth } }),
    Appointment.countDocuments({ status: "COMPLETED" }),
    Appointment.countDocuments({ status: "CANCELLED" }),
    Invoice.aggregate([
      { $match: { paymentStatus: { $ne: "CANCELLED" } } },
      {
        $group: {
          _id: null,
          totalBilled: { $sum: "$total" },
          totalCollected: { $sum: "$paidAmount" },
          totalInvoices: { $sum: 1 },
          unpaidCount: {
            $sum: { $cond: [{ $in: ["$paymentStatus", ["PENDING", "PARTIAL"]] }, 1, 0] }
          }
        }
      }
    ]),
    Appointment.aggregate([
      {
        $group: {
          _id: "$doctor",
          total: { $sum: 1 },
          completed: { $sum: { $cond: [{ $eq: ["$status", "COMPLETED"] }, 1, 0] } },
          cancelled: { $sum: { $cond: [{ $eq: ["$status", "CANCELLED"] }, 1, 0] } }
        }
      },
      { $lookup: { from: "doctors", localField: "_id", foreignField: "_id", as: "doctorDoc" } },
      { $unwind: { path: "$doctorDoc", preserveNullAndEmptyArrays: true } },
      { $lookup: { from: "users", localField: "doctorDoc.user", foreignField: "_id", as: "userDoc" } },
      { $unwind: { path: "$userDoc", preserveNullAndEmptyArrays: true } },
      {
        $project: {
          doctorName: { $ifNull: ["$userDoc.name", "Unassigned Doctor"] },
          specialization: { $ifNull: ["$doctorDoc.specialization", ""] },
          total: 1,
          completed: 1,
          cancelled: 1
        }
      },
      { $sort: { total: -1 } }
    ]),
    Doctor.aggregate([
      { $lookup: { from: "departments", localField: "department", foreignField: "_id", as: "dept" } },
      { $unwind: { path: "$dept", preserveNullAndEmptyArrays: true } },
      { $lookup: { from: "appointments", localField: "_id", foreignField: "doctor", as: "apts" } },
      {
        $group: {
          _id: "$dept._id",
          departmentName: { $first: { $ifNull: ["$dept.name", "Unassigned"] } },
          doctorCount: { $sum: 1 },
          appointmentCount: { $sum: { $size: "$apts" } }
        }
      },
      { $sort: { appointmentCount: -1 } }
    ]),
    LabOrder.countDocuments()
  ]);

  const billing = invoiceAgg[0] || {
    totalBilled: 0,
    totalCollected: 0,
    totalInvoices: 0,
    unpaidCount: 0
  };
  const outstandingAmount = Math.max(0, (billing.totalBilled || 0) - (billing.totalCollected || 0));

  const items = [
    { metric: "Total Registered Patients", category: "Patients", value: totalPatients },
    { metric: "New Patients This Month", category: "Patients", value: newPatientsThisMonth },
    { metric: "Doctors / Receptionists / Lab Techs", category: "Staff", value: `${totalDoctors} / ${totalReceptionists} / ${totalLabTechs}` },
    { metric: "Today / This Month / Total Appointments", category: "Appointments", value: `${todaysAppointments} / ${monthAppointments} / ${totalAppointments}` },
    { metric: "Completed / Cancelled Appointments", category: "Appointments", value: `${completedAppointments} / ${cancelledAppointments}` },
    { metric: "Total Diagnostic Lab Orders", category: "Laboratory", value: totalLabOrders },
    { metric: "Total Billed Revenue", category: "Revenue", value: `$${Number(billing.totalBilled || 0).toFixed(2)}` },
    { metric: "Collected Revenue", category: "Revenue", value: `$${Number(billing.totalCollected || 0).toFixed(2)}` },
    { metric: "Outstanding Invoices & Balance", category: "Revenue", value: `${billing.unpaidCount} unpaid ($${outstandingAmount.toFixed(2)})` }
  ];

  return {
    items,
    summary: {
      totalPatients,
      newPatientsThisMonth,
      totalDoctors,
      totalReceptionists,
      totalLabTechs,
      totalAppointments,
      todaysAppointments,
      monthAppointments,
      completedAppointments,
      cancelledAppointments,
      totalLabOrders,
      totalBilled: billing.totalBilled || 0,
      totalCollected: billing.totalCollected || 0,
      outstandingAmount,
      unpaidInvoicesCount: billing.unpaidCount || 0
    },
    doctorWorkload,
    departmentPerformance
  };
};

const getReports = async (req, res) => {
  try {
    const report = await buildClinicReportsData();
    return res.status(200).json({
      success: true,
      message: "Clinic reports computed successfully",
      data: report
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to generate clinic reports" });
  }
};

const exportReportsCsv = async (req, res) => {
  try {
    const report = await buildClinicReportsData();
    const escapeCsv = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;

    const lines = [
      ["Section", "Metric / Name", "Detail / Category", "Value"].map(escapeCsv).join(",")
    ];
    for (const row of report.items) {
      lines.push(["Summary", row.metric, row.category, row.value].map(escapeCsv).join(","));
    }
    for (const docRow of report.doctorWorkload) {
      lines.push(
        ["Doctor Workload", docRow.doctorName, docRow.specialization, `Total=${docRow.total} Completed=${docRow.completed}`]
          .map(escapeCsv)
          .join(",")
      );
    }
    for (const deptRow of report.departmentPerformance) {
      lines.push(
        ["Department Performance", deptRow.departmentName, `Doctors=${deptRow.doctorCount}`, `Appointments=${deptRow.appointmentCount}`]
          .map(escapeCsv)
          .join(",")
      );
    }

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="medassist-report-${new Date().toISOString().slice(0, 10)}.csv"`);
    return res.status(200).send(lines.join("\n"));
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to export report CSV" });
  }
};

module.exports = {
  getReports,
  exportReportsCsv
};
