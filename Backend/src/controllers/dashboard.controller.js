const User = require("../models/User");
const Patient = require("../models/Patient");
const Doctor = require("../models/Doctor");
const Department = require("../models/Department");
const Service = require("../models/Service");
const StaffApplication = require("../models/StaffApplication");
const Appointment = require("../models/Appointment");
const Invoice = require("../models/Invoice");
const AuditLog = require("../models/AuditLog");
const Prescription = require("../models/Prescription");
const LabOrder = require("../models/LabOrder");
const LabResult = require("../models/LabResult");
const Notification = require("../models/Notification");
const { resolveAuthenticatedPatient } = require("./patient.controller");

/**
 * Get Admin Dashboard summary metrics and recent records from MongoDB
 */
const getAdminDashboard = async (req, res) => {
  try {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);

    const [
      totalPatients,
      totalDoctors,
      totalReceptionists,
      totalLabTechnicians,
      totalAppointments,
      todaysAppointments,
      pendingAppointments,
      completedAppointments,
      cancelledAppointments,
      totalDepartments,
      totalServices,
      pendingStaffApplications,
      approvedStaffApplications,
      rejectedStaffApplications,
      revenueAggregation,
      recentAppointments,
      recentActivities,
      recentRegistrations,
      recentApplications,
      adminNotifications,
      adminUnreadCount
    ] = await Promise.all([
      User.countDocuments({ role: "PATIENT" }),
      User.countDocuments({ role: "DOCTOR" }),
      User.countDocuments({ role: "RECEPTIONIST" }),
      User.countDocuments({ role: "LAB_TECHNICIAN" }),
      Appointment.countDocuments(),
      Appointment.countDocuments({
        appointmentDate: { $gte: startOfToday, $lte: endOfToday }
      }),
      Appointment.countDocuments({
        status: { $in: ["BOOKED", "CONFIRMED", "CHECKED_IN", "IN_QUEUE", "IN_PROGRESS"] }
      }),
      Appointment.countDocuments({ status: "COMPLETED" }),
      Appointment.countDocuments({ status: "CANCELLED" }),
      Department.countDocuments(),
      Service.countDocuments(),
      StaffApplication.countDocuments({ status: "PENDING" }),
      StaffApplication.countDocuments({ status: "APPROVED" }),
      StaffApplication.countDocuments({ status: "REJECTED" }),
      Invoice.aggregate([
        { $match: { paymentStatus: { $ne: "CANCELLED" } } },
        {
          $group: {
            _id: null,
            totalBilled: { $sum: "$total" },
            totalCollected: { $sum: "$paidAmount" },
            invoiceCount: { $sum: 1 },
            paidCount: {
              $sum: { $cond: [{ $eq: ["$paymentStatus", "PAID"] }, 1, 0] }
            },
            pendingCount: {
              $sum: {
                $cond: [{ $in: ["$paymentStatus", ["PENDING", "PARTIAL"]] }, 1, 0]
              }
            }
          }
        }
      ]),
      Appointment.find()
        .sort({ createdAt: -1 })
        .limit(8)
        .populate({
          path: "patient",
          populate: { path: "user", select: "name email" }
        })
        .populate({
          path: "doctor",
          populate: { path: "user", select: "name email" }
        })
        .lean(),
      AuditLog.find()
        .sort({ createdAt: -1 })
        .limit(10)
        .populate("user", "name email role")
        .lean(),
      User.find()
        .select("name email phone role isActive createdAt")
        .sort({ createdAt: -1 })
        .limit(6)
        .lean(),
      StaffApplication.find()
        .select("referenceId name email requestedRole status activationStatus createdAt")
        .sort({ createdAt: -1 })
        .limit(6)
        .lean(),
      Notification.find({ recipient: req.user._id })
        .sort({ createdAt: -1 })
        .limit(8)
        .lean(),
      Notification.countDocuments({ recipient: req.user._id, isRead: false })
    ]);

    const rev = revenueAggregation[0] || {
      totalBilled: 0,
      totalCollected: 0,
      invoiceCount: 0,
      paidCount: 0,
      pendingCount: 0
    };

    return res.status(200).json({
      success: true,
      message: "Admin dashboard metrics retrieved successfully",
      data: {
        stats: {
          totalPatients,
          totalDoctors,
          totalReceptionists,
          totalLabTechnicians,
          totalAppointments,
          todaysAppointments,
          pendingAppointments,
          completedAppointments,
          cancelledAppointments,
          totalDepartments,
          totalServices,
          pendingStaffApplications
        },
        revenueOverview: {
          totalBilled: rev.totalBilled || 0,
          totalCollected: rev.totalCollected || 0,
          outstanding: Math.max(0, (rev.totalBilled || 0) - (rev.totalCollected || 0)),
          invoiceCount: rev.invoiceCount || 0,
          paidCount: rev.paidCount || 0,
          pendingCount: rev.pendingCount || 0
        },
        recentAppointments: recentAppointments.map((apt) => ({
          id: apt._id,
          patientName: apt.patient?.user?.name || "Unknown Patient",
          doctorName: apt.doctor?.user?.name || "Assigned Doctor",
          appointmentDate: apt.appointmentDate,
          startTime: apt.startTime,
          endTime: apt.endTime,
          status: apt.status,
          reason: apt.reason || ""
        })),
        recentActivities: recentActivities.map((log) => ({
          id: log._id,
          action: log.action,
          resourceType: log.resourceType || "System",
          description: log.description || `${log.action} on ${log.resourceType || "resource"}`,
          actorName: log.user?.name || "System",
          actorRole: log.user?.role || "",
          createdAt: log.createdAt
        })),
        recentRegistrations: recentRegistrations.map((u) => ({
          id: u._id,
          name: u.name,
          email: u.email,
          phone: u.phone || "",
          role: u.role,
          isActive: Boolean(u.isActive),
          createdAt: u.createdAt
        })),
        applicationSummary: {
          total: pendingStaffApplications + approvedStaffApplications + rejectedStaffApplications,
          pending: pendingStaffApplications,
          approved: approvedStaffApplications,
          rejected: rejectedStaffApplications
        },
        recentApplications: recentApplications.map((app) => ({
          id: app._id,
          referenceId: app.referenceId || "",
          name: app.name,
          email: app.email,
          requestedRole: app.requestedRole,
          status: app.status,
          activationStatus: app.activationStatus || "NOT_ISSUED",
          createdAt: app.createdAt
        })),
        adminNotifications: {
          unreadCount: adminUnreadCount,
          items: adminNotifications.map((n) => ({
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
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to load admin dashboard metrics"
    });
  }
};

/**
 * Get Patient Dashboard summary metrics and latest clinical/billing summaries
 * Strictly scoped to the authenticated PATIENT derived from req.user._id
 */
const getPatientDashboard = async (req, res) => {
  try {
    const patient = await resolveAuthenticatedPatient(req.user);

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const upcomingStatuses = [
      "BOOKED",
      "CONFIRMED",
      "CHECKED_IN",
      "IN_QUEUE",
      "IN_PROGRESS",
      "RESCHEDULED"
    ];

    const [
      upcomingAppointment,
      previousAppointment,
      totalAppointments,
      upcomingCount,
      completedCount,
      cancelledCount,
      latestPrescription,
      latestLabReport,
      pendingInvoices,
      recentNotifications,
      unreadNotificationsCount
    ] = await Promise.all([
      Appointment.findOne({
        patient: patient._id,
        status: { $in: upcomingStatuses },
        appointmentDate: { $gte: startOfToday }
      })
        .sort({ appointmentDate: 1, startTime: 1 })
        .populate({
          path: "doctor",
          populate: [
            { path: "user", select: "name email" },
            { path: "department", select: "name" }
          ]
        })
        .populate("service", "name price duration")
        .lean(),
      Appointment.findOne({
        patient: patient._id,
        $or: [{ status: "COMPLETED" }, { appointmentDate: { $lt: startOfToday } }]
      })
        .sort({ appointmentDate: -1, startTime: -1 })
        .populate({
          path: "doctor",
          populate: [
            { path: "user", select: "name email" },
            { path: "department", select: "name" }
          ]
        })
        .populate("service", "name price duration")
        .lean(),
      Appointment.countDocuments({ patient: patient._id }),
      Appointment.countDocuments({
        patient: patient._id,
        status: { $in: upcomingStatuses },
        appointmentDate: { $gte: startOfToday }
      }),
      Appointment.countDocuments({ patient: patient._id, status: "COMPLETED" }),
      Appointment.countDocuments({ patient: patient._id, status: "CANCELLED" }),
      Prescription.findOne({ patient: patient._id })
        .sort({ createdAt: -1 })
        .populate({
          path: "doctor",
          populate: { path: "user", select: "name" }
        })
        .populate("appointment", "appointmentDate startTime")
        .lean(),
      LabResult.findOne({ patient: patient._id, status: "RELEASED" })
        .sort({ releasedAt: -1, createdAt: -1 })
        .populate("labOrder", "tests priority releasedAt")
        .lean(),
      Invoice.find({
        patient: patient._id,
        paymentStatus: { $in: ["PENDING", "PARTIAL"] }
      })
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),
      Notification.find({ recipient: req.user._id })
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),
      Notification.countDocuments({ recipient: req.user._id, isRead: false })
    ]);

    const formatAppointment = (apt) =>
      apt
        ? {
            id: apt._id,
            appointmentDate: apt.appointmentDate,
            startTime: apt.startTime,
            endTime: apt.endTime,
            status: apt.status,
            reason: apt.reason || "",
            doctorName: apt.doctor?.user?.name || "Assigned Doctor",
            specialization: apt.doctor?.specialization || "",
            departmentName: apt.doctor?.department?.name || "",
            serviceName: apt.service?.name || "Clinic Consultation"
          }
        : null;

    const pendingAmount = pendingInvoices.reduce(
      (sum, inv) => sum + Math.max(0, (inv.total || 0) - (inv.paidAmount || 0)),
      0
    );

    return res.status(200).json({
      success: true,
      message: "Patient dashboard retrieved successfully",
      data: {
        patient: {
          id: patient._id,
          patientId: patient.patientId || "",
          name: req.user.name,
          email: req.user.email,
          phone: patient.phone || req.user.phone || ""
        },
        appointmentStats: {
          total: totalAppointments,
          upcoming: upcomingCount,
          completed: completedCount,
          cancelled: cancelledCount
        },
        upcomingAppointment: formatAppointment(upcomingAppointment),
        previousAppointment: formatAppointment(previousAppointment),
        latestPrescription: latestPrescription
          ? {
              id: latestPrescription._id,
              createdAt: latestPrescription.createdAt,
              doctorName: latestPrescription.doctor?.user?.name || "Attending Doctor",
              followUpDate: latestPrescription.followUpDate || null,
              generalInstructions: latestPrescription.generalInstructions || "",
              medicines: latestPrescription.medicines || []
            }
          : null,
        latestLabReport: latestLabReport
          ? {
              id: latestLabReport._id,
              status: latestLabReport.status,
              releasedAt: latestLabReport.releasedAt || latestLabReport.updatedAt,
              tests: latestLabReport.labOrder?.tests || [],
              overallRemarks: latestLabReport.overallRemarks || "",
              resultsCount: Array.isArray(latestLabReport.results) ? latestLabReport.results.length : 0
            }
          : null,
        pendingInvoices: {
          count: pendingInvoices.length,
          totalOutstanding: pendingAmount,
          items: pendingInvoices.map((inv) => ({
            id: inv._id,
            total: inv.total || 0,
            paidAmount: inv.paidAmount || 0,
            outstanding: Math.max(0, (inv.total || 0) - (inv.paidAmount || 0)),
            paymentStatus: inv.paymentStatus,
            createdAt: inv.createdAt
          }))
        },
        notifications: {
          unreadCount: unreadNotificationsCount,
          recent: recentNotifications.map((n) => ({
            id: n._id,
            type: n.type,
            title: n.title,
            message: n.message,
            isRead: Boolean(n.isRead),
            createdAt: n.createdAt
          }))
        }
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to load patient dashboard"
    });
  }
};

/**
 * Get Receptionist Dashboard summary metrics, today's schedule, waiting queue,
 * recent patient registrations, and recent front-desk audit activities.
 */
const getReceptionistDashboard = async (req, res) => {
  try {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);

    const upcomingStatuses = [
      "BOOKED",
      "CONFIRMED",
      "CHECKED_IN",
      "IN_QUEUE",
      "IN_PROGRESS",
      "RESCHEDULED"
    ];

    const [
      todaysAppointments,
      upcomingAppointments,
      checkedInPatients,
      patientsWaiting,
      completedAppointments,
      cancelledAppointments,
      newPatientsToday,
      pendingInvoicesAgg,
      todaysSchedule,
      waitingQueue,
      recentPatients,
      recentActivities
    ] = await Promise.all([
      Appointment.countDocuments({
        appointmentDate: { $gte: startOfToday, $lte: endOfToday }
      }),
      Appointment.countDocuments({
        appointmentDate: { $gte: startOfToday },
        status: { $in: upcomingStatuses }
      }),
      Appointment.countDocuments({
        appointmentDate: { $gte: startOfToday, $lte: endOfToday },
        status: "CHECKED_IN"
      }),
      Appointment.countDocuments({
        appointmentDate: { $gte: startOfToday, $lte: endOfToday },
        status: { $in: ["CHECKED_IN", "IN_QUEUE"] }
      }),
      Appointment.countDocuments({
        appointmentDate: { $gte: startOfToday, $lte: endOfToday },
        status: "COMPLETED"
      }),
      Appointment.countDocuments({
        appointmentDate: { $gte: startOfToday, $lte: endOfToday },
        status: "CANCELLED"
      }),
      Patient.countDocuments({
        createdAt: { $gte: startOfToday, $lte: endOfToday }
      }),
      Invoice.aggregate([
        { $match: { paymentStatus: { $in: ["PENDING", "PARTIAL"] } } },
        {
          $group: {
            _id: null,
            count: { $sum: 1 },
            outstanding: {
              $sum: {
                $max: [0, { $subtract: ["$total", "$paidAmount"] }]
              }
            }
          }
        }
      ]),
      Appointment.find({
        appointmentDate: { $gte: startOfToday, $lte: endOfToday }
      })
        .sort({ startTime: 1, createdAt: 1 })
        .limit(15)
        .populate({
          path: "patient",
          populate: { path: "user", select: "name phone" }
        })
        .populate({
          path: "doctor",
          populate: [
            { path: "user", select: "name" },
            { path: "department", select: "name" }
          ]
        })
        .populate("service", "name")
        .lean(),
      Appointment.find({
        appointmentDate: { $gte: startOfToday, $lte: endOfToday },
        status: { $in: ["CHECKED_IN", "IN_QUEUE"] }
      })
        .sort({ queueNumber: 1, startTime: 1 })
        .limit(15)
        .populate({
          path: "patient",
          populate: { path: "user", select: "name phone" }
        })
        .populate({
          path: "doctor",
          populate: { path: "user", select: "name" }
        })
        .lean(),
      Patient.find()
        .sort({ createdAt: -1 })
        .limit(6)
        .populate("user", "name email phone")
        .lean(),
      AuditLog.find({
        resourceType: { $in: ["Patient", "Appointment", "Invoice"] }
      })
        .sort({ createdAt: -1 })
        .limit(8)
        .populate("user", "name role")
        .lean()
    ]);

    const pendingInfo = pendingInvoicesAgg[0] || { count: 0, outstanding: 0 };

    const formatApt = (apt) => ({
      id: apt._id,
      patientName: apt.patient?.user?.name || "Unknown Patient",
      patientPhone: apt.patient?.phone || apt.patient?.user?.phone || "",
      doctorName: apt.doctor?.user?.name || "Assigned Doctor",
      departmentName: apt.doctor?.department?.name || "",
      serviceName: apt.service?.name || "Consultation",
      startTime: apt.startTime,
      endTime: apt.endTime,
      status: apt.status,
      queueNumber: apt.queueNumber ?? null
    });

    return res.status(200).json({
      success: true,
      message: "Receptionist dashboard retrieved successfully",
      data: {
        stats: {
          todaysAppointments,
          upcomingAppointments,
          checkedInPatients,
          patientsWaiting,
          completedAppointments,
          cancelledAppointments,
          newPatientsToday,
          pendingPayments: pendingInfo.count || 0,
          pendingPaymentsAmount: pendingInfo.outstanding || 0
        },
        todaysSchedule: todaysSchedule.map(formatApt),
        waitingQueue: waitingQueue.map(formatApt),
        recentPatients: recentPatients.map((p) => ({
          id: p._id,
          name: p.user?.name || "Unnamed Patient",
          email: p.user?.email || "",
          phone: p.phone || p.user?.phone || "",
          gender: p.gender || "",
          createdAt: p.createdAt
        })),
        recentActivities: recentActivities.map((log) => ({
          id: log._id,
          action: log.action,
          resourceType: log.resourceType || "Front Desk",
          description: log.description || `${log.action} on ${log.resourceType}`,
          actorName: log.user?.name || "Staff",
          actorRole: log.user?.role || "",
          createdAt: log.createdAt
        }))
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to load receptionist dashboard"
    });
  }
};

/**
 * Get Doctor Dashboard summary metrics from MongoDB
 */
const getDoctorDashboard = async (req, res) => {
  try {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);

    const doctor = await Doctor.findOne({ user: req.user._id }).lean();
    const doctorFilter = doctor ? { doctor: doctor._id } : {};

    const [
      todaysConsultations,
      checkedInQueue,
      pendingLabReviews,
      completedVisits,
      todaysAppointmentsList,
      pendingLabOrdersList
    ] = await Promise.all([
      doctor
        ? Appointment.countDocuments({
            ...doctorFilter,
            appointmentDate: { $gte: startOfToday, $lte: endOfToday }
          })
        : 0,
      doctor
        ? Appointment.countDocuments({
            ...doctorFilter,
            appointmentDate: { $gte: startOfToday, $lte: endOfToday },
            status: { $in: ["CHECKED_IN", "IN_QUEUE", "IN_PROGRESS"] }
          })
        : 0,
      doctor
        ? LabOrder.countDocuments({
            ...doctorFilter,
            status: { $in: ["RESULT_ENTERED", "COMPLETED", "VERIFIED"] }
          })
        : 0,
      doctor
        ? Appointment.countDocuments({
            ...doctorFilter,
            status: "COMPLETED"
          })
        : 0,
      doctor
        ? Appointment.find({
            ...doctorFilter,
            appointmentDate: { $gte: startOfToday, $lte: endOfToday }
          })
            .sort({ startTime: 1 })
            .limit(10)
            .populate({ path: "patient", populate: { path: "user", select: "name phone" } })
            .lean()
        : [],
      doctor
        ? LabOrder.find({
            ...doctorFilter,
            status: { $in: ["RESULT_ENTERED", "COMPLETED"] }
          })
            .sort({ updatedAt: -1 })
            .limit(6)
            .populate({ path: "patient", populate: { path: "user", select: "name" } })
            .lean()
        : []
    ]);

    return res.status(200).json({
      success: true,
      message: "Doctor dashboard retrieved successfully",
      data: {
        stats: {
          todaysConsultations,
          checkedInQueue,
          pendingLabReviews,
          completedVisits
        },
        todaysAppointments: todaysAppointmentsList.map((a) => ({
          id: a._id,
          patientId: a.patient?._id,
          patientCode: a.patient?.patientId || "",
          patientName: a.patient?.user?.name || "Patient",
          startTime: a.startTime,
          endTime: a.endTime,
          status: a.status,
          queueNumber: a.queueNumber ?? null,
          reason: a.reason || ""
        })),
        pendingLabOrders: pendingLabOrdersList.map((l) => ({
          id: l._id,
          patientName: l.patient?.user?.name || "Patient",
          tests: l.tests || [],
          status: l.status,
          priority: l.priority
        }))
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to load doctor dashboard"
    });
  }
};

/**
 * Get Lab Technician Dashboard summary metrics from MongoDB
 */
const getLabDashboard = async (req, res) => {
  try {
    const [pendingOrders, samplesCollected, resultsInProgress, releasedReports, recentOrders] =
      await Promise.all([
        LabOrder.countDocuments({ status: { $in: ["ORDERED", "SAMPLE_PENDING"] } }),
        LabOrder.countDocuments({ status: "SAMPLE_COLLECTED" }),
        LabOrder.countDocuments({ status: { $in: ["PROCESSING", "RESULT_ENTERED", "COMPLETED"] } }),
        LabResult.countDocuments({ status: "RELEASED" }),
        LabOrder.find({ status: { $ne: "CANCELLED" } })
          .sort({ priority: -1, createdAt: -1 })
          .limit(10)
          .populate({ path: "patient", populate: { path: "user", select: "name" } })
          .populate({ path: "doctor", populate: { path: "user", select: "name" } })
          .lean()
      ]);

    return res.status(200).json({
      success: true,
      message: "Lab dashboard retrieved successfully",
      data: {
        stats: {
          pendingOrders,
          samplesCollected,
          resultsInProgress,
          releasedReports
        },
        recentOrders: recentOrders.map((o) => ({
          id: o._id,
          patientName: o.patient?.user?.name || "Patient",
          patientCode: o.patient?.patientId || "",
          doctorName: o.doctor?.user?.name || "Doctor",
          tests: o.tests || [],
          priority: o.priority,
          status: o.status,
          createdAt: o.createdAt
        }))
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to load lab dashboard"
    });
  }
};

module.exports = {
  getAdminDashboard,
  getPatientDashboard,
  getReceptionistDashboard,
  getDoctorDashboard,
  getLabDashboard
};
