const mongoose = require("mongoose");
const Appointment = require("../models/Appointment");
const Doctor = require("../models/Doctor");
const DoctorSchedule = require("../models/DoctorSchedule");
const Service = require("../models/Service");
const Patient = require("../models/Patient");
const { getOrCreateSettings } = require("../controllers/settings.controller");
const notificationService = require("./notification.service");
const brevoEmailService = require("./brevoEmail.service");
const { logAudit } = require("./audit.service");

const ACTIVE_SLOT_STATUSES = ["BOOKED", "CONFIRMED", "CHECKED_IN", "IN_QUEUE", "IN_PROGRESS"];
const JS_DAY_TO_ENUM = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];

function parseTimeToMinutes(hhmm) {
  if (!hhmm || typeof hhmm !== "string") return null;
  const parts = hhmm.split(":");
  if (parts.length !== 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

function minutesToHhmm(totalMins) {
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function normalizeDateOnly(dateStr) {
  const [y, m, d] = String(dateStr).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
}

function getDayRange(dateStr) {
  const start = normalizeDateOnly(dateStr);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000 - 1);
  return { start, end };
}

class AppointmentService {
  async getAvailableSlots({ doctorId, dateStr, serviceId }) {
    if (!mongoose.Types.ObjectId.isValid(doctorId)) {
      const err = new Error("Invalid doctor ID");
      err.statusCode = 400;
      throw err;
    }

    const doctor = await Doctor.findById(doctorId)
      .populate("user", "name isActive")
      .populate("department", "name")
      .lean();

    if (!doctor || doctor.user?.isActive === false) {
      const err = new Error("Selected doctor was not found");
      err.statusCode = 404;
      throw err;
    }

    if (!doctor.isAvailable) {
      return {
        doctorId: doctor._id,
        doctorName: doctor.user?.name || "Doctor",
        date: dateStr,
        available: false,
        reason: "Doctor is currently unavailable for appointments",
        slots: []
      };
    }

    const { start: dayStart, end: dayEnd } = getDayRange(dateStr);
    const weekday = JS_DAY_TO_ENUM[dayStart.getUTCDay()];

    const [allDoctorSchedules, clinicSettings, serviceDoc, activeAppointments] = await Promise.all([
      DoctorSchedule.find({ doctor: doctor._id }).lean(),
      getOrCreateSettings(),
      serviceId && mongoose.Types.ObjectId.isValid(serviceId) ? Service.findById(serviceId).lean() : null,
      Appointment.find({
        doctor: doctor._id,
        appointmentDate: { $gte: dayStart, $lte: dayEnd },
        status: { $in: ACTIVE_SLOT_STATUSES }
      })
        .select("startTime endTime status")
        .lean()
    ]);

    const todayStr = new Date().toISOString().slice(0, 10);
    if (dateStr < todayStr) {
      return {
        doctorId: doctor._id,
        doctorName: doctor.user?.name || "Doctor",
        date: dateStr,
        weekday,
        available: false,
        reason: "Cannot book appointments in the past",
        slots: []
      };
    }

    const maxAdvanceDays = clinicSettings.appointmentRules?.maxAdvanceBookingDays || 30;
    const maxDate = new Date(Date.now() + maxAdvanceDays * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    if (dateStr > maxDate) {
      return {
        doctorId: doctor._id,
        doctorName: doctor.user?.name || "Doctor",
        date: dateStr,
        weekday,
        available: false,
        reason: `Appointments can only be booked up to ${maxAdvanceDays} days in advance`,
        slots: []
      };
    }

    let windowStart;
    let windowEnd;
    let breakStart = null;
    let breakEnd = null;
    let scheduleSlotDuration = clinicSettings.workingHours?.defaultSlotDurationMinutes || 30;

    if (allDoctorSchedules.length > 0) {
      const daySchedule = allDoctorSchedules.find((s) => s.dayOfWeek === weekday);
      if (!daySchedule || !daySchedule.isAvailable) {
        return {
          doctorId: doctor._id,
          doctorName: doctor.user?.name || "Doctor",
          date: dateStr,
          weekday,
          available: false,
          reason: `Doctor is not scheduled on ${weekday.charAt(0) + weekday.slice(1).toLowerCase()}`,
          slots: []
        };
      }
      windowStart = parseTimeToMinutes(daySchedule.startTime);
      windowEnd = parseTimeToMinutes(daySchedule.endTime);
      breakStart = parseTimeToMinutes(daySchedule.breakStartTime);
      breakEnd = parseTimeToMinutes(daySchedule.breakEndTime);
      scheduleSlotDuration = daySchedule.slotDuration || scheduleSlotDuration;
    } else {
      const clinicDays = clinicSettings.workingHours?.workingDays || [];
      if (clinicDays.length > 0 && !clinicDays.includes(weekday)) {
        return {
          doctorId: doctor._id,
          doctorName: doctor.user?.name || "Doctor",
          date: dateStr,
          weekday,
          available: false,
          reason: `Clinic is closed on ${weekday.charAt(0) + weekday.slice(1).toLowerCase()}`,
          slots: []
        };
      }
      windowStart = parseTimeToMinutes(clinicSettings.workingHours?.startTime || "09:00");
      windowEnd = parseTimeToMinutes(clinicSettings.workingHours?.endTime || "18:00");
    }

    const slotDuration = serviceDoc?.duration || scheduleSlotDuration || 30;
    const nowLocal = new Date();
    const currentLocalMinutes =
      dateStr === todayStr ? nowLocal.getHours() * 60 + nowLocal.getMinutes() : -1;

    const bookedRanges = activeAppointments.map((a) => ({
      start: parseTimeToMinutes(a.startTime),
      end: parseTimeToMinutes(a.endTime)
    }));

    const slots = [];
    for (let cursor = windowStart; cursor + slotDuration <= windowEnd; cursor += slotDuration) {
      const slotEnd = cursor + slotDuration;
      const inBreak =
        breakStart !== null &&
        breakEnd !== null &&
        breakStart < breakEnd &&
        cursor < breakEnd &&
        slotEnd > breakStart;

      if (inBreak) continue;

      const isPastToday = dateStr === todayStr && cursor <= currentLocalMinutes;
      const overlapsBooked = bookedRanges.some(
        (b) => b.start !== null && b.end !== null && cursor < b.end && slotEnd > b.start
      );

      slots.push({
        startTime: minutesToHhmm(cursor),
        endTime: minutesToHhmm(slotEnd),
        available: !isPastToday && !overlapsBooked,
        reason: isPastToday ? "Past time" : overlapsBooked ? "Already booked" : null
      });
    }

    return {
      doctorId: doctor._id,
      doctorName: doctor.user?.name || "Doctor",
      departmentName: doctor.department?.name || "",
      date: dateStr,
      weekday,
      slotDuration,
      available: slots.some((s) => s.available),
      slots
    };
  }

  async bookAppointment({ doctorId, patientDoc, serviceId, appointmentDate, startTime, reason, actorUser, req }) {
    const slotInfo = await this.getAvailableSlots({
      doctorId,
      dateStr: appointmentDate,
      serviceId
    });

    const chosenSlot = slotInfo.slots.find((s) => s.startTime === startTime);
    if (!chosenSlot || !chosenSlot.available) {
      const err = new Error(
        chosenSlot?.reason === "Already booked"
          ? "Selected slot is already booked. Please choose another available time."
          : slotInfo.reason || "Selected time slot is not available"
      );
      err.statusCode = 409;
      throw err;
    }

    const normalizedDate = normalizeDateOnly(appointmentDate);
    let createdAppointment;

    const topologyType = mongoose.connection.client?.topology?.description?.type || "";
    const supportsTransactions =
      topologyType === "ReplicaSetWithPrimary" || topologyType === "Sharded";

    const performCreate = async (session = null) => {
      const sessionOpt = session ? { session } : {};
      const conflict = await Appointment.findOne(
        {
          doctor: doctorId,
          appointmentDate: normalizedDate,
          startTime: chosenSlot.startTime,
          status: { $in: ACTIVE_SLOT_STATUSES }
        },
        null,
        sessionOpt
      );
      if (conflict) {
        const err = new Error("This time slot was just booked by another patient.");
        err.statusCode = 409;
        throw err;
      }

      const docs = await Appointment.create(
        [
          {
            patient: patientDoc._id,
            doctor: doctorId,
            ...(serviceId && mongoose.Types.ObjectId.isValid(serviceId) ? { service: serviceId } : {}),
            appointmentDate: normalizedDate,
            startTime: chosenSlot.startTime,
            endTime: chosenSlot.endTime,
            reason: reason || "",
            status: "BOOKED",
            createdBy: actorUser._id
          }
        ],
        session ? { session } : undefined
      );
      createdAppointment = docs[0];
    };

    try {
      if (supportsTransactions) {
        const session = await mongoose.startSession();
        try {
          await session.withTransaction(async () => performCreate(session));
        } finally {
          await session.endSession();
        }
      } else {
        await performCreate(null);
      }
    } catch (err) {
      if (err.code === 11000) {
        const conflictErr = new Error("This time slot was just booked. Please select another slot.");
        conflictErr.statusCode = 409;
        throw conflictErr;
      }
      throw err;
    }

    const populated = await Appointment.findById(createdAppointment._id)
      .populate({ path: "patient", populate: { path: "user", select: "name email phone" } })
      .populate({
        path: "doctor",
        populate: [
          { path: "user", select: "name email" },
          { path: "department", select: "name" }
        ]
      })
      .populate("service", "name price duration")
      .lean();

    const patientUser = populated.patient?.user;
    const doctorUser = populated.doctor?.user;

    await notificationService.notifyUsers({
      recipientIds: [patientUser?._id, doctorUser?._id],
      type: "APPOINTMENT",
      title: "New Appointment Scheduled",
      message: `Appointment booked with ${doctorUser?.name || "Doctor"} on ${appointmentDate} at ${chosenSlot.startTime}.`,
      relatedResourceType: "Appointment",
      relatedResourceId: createdAppointment._id
    });

    if (patientUser?.email) {
      await brevoEmailService.sendAppointmentEmail({
        toEmail: patientUser.email,
        patientName: patientUser.name || "Patient",
        doctorName: doctorUser?.name || "Clinic Physician",
        departmentName: populated.doctor?.department?.name || "",
        dateText: appointmentDate,
        timeText: `${chosenSlot.startTime} - ${chosenSlot.endTime}`,
        eventType: "CONFIRMED",
        reason: reason || ""
      });
    }

    await logAudit({
      userId: actorUser._id,
      action: "CREATE",
      resourceType: "Appointment",
      resourceId: createdAppointment._id,
      description: `Scheduled appointment for ${patientUser?.name || patientDoc._id} with ${doctorUser?.name || doctorId} on ${appointmentDate} ${chosenSlot.startTime}`,
      req
    });

    return populated;
  }

  async rescheduleAppointment({ appointment, newDoctorId, appointmentDate, startTime, reason, actorUser, req }) {
    if (["COMPLETED", "CANCELLED", "RESCHEDULED"].includes(appointment.status)) {
      const err = new Error(`Cannot reschedule an appointment with status ${appointment.status}`);
      err.statusCode = 409;
      throw err;
    }

    const targetDoctorId = String(newDoctorId || appointment.doctor);
    const slotInfo = await this.getAvailableSlots({
      doctorId: targetDoctorId,
      dateStr: appointmentDate,
      serviceId: appointment.service ? String(appointment.service) : undefined
    });

    const chosenSlot = slotInfo.slots.find((s) => s.startTime === startTime);
    if (!chosenSlot || !chosenSlot.available) {
      const err = new Error(slotInfo.reason || "Requested reschedule slot is not available");
      err.statusCode = 409;
      throw err;
    }

    appointment.status = "RESCHEDULED";
    await appointment.save();

    let newAppointment;
    try {
      newAppointment = await Appointment.create({
        patient: appointment.patient,
        doctor: targetDoctorId,
        service: appointment.service,
        appointmentDate: normalizeDateOnly(appointmentDate),
        startTime: chosenSlot.startTime,
        endTime: chosenSlot.endTime,
        reason: reason !== undefined ? reason : appointment.reason,
        status: "BOOKED",
        rescheduledFrom: appointment._id,
        createdBy: actorUser._id
      });
    } catch (err) {
      appointment.status = "BOOKED";
      await appointment.save().catch(() => null);
      if (err.code === 11000) {
        const conflictErr = new Error("Selected reschedule slot is already taken.");
        conflictErr.statusCode = 409;
        throw conflictErr;
      }
      throw err;
    }

    const populated = await Appointment.findById(newAppointment._id)
      .populate({ path: "patient", populate: { path: "user", select: "name email" } })
      .populate({
        path: "doctor",
        populate: [
          { path: "user", select: "name" },
          { path: "department", select: "name" }
        ]
      })
      .lean();

    const patientUser = populated.patient?.user;
    const doctorUser = populated.doctor?.user;

    await notificationService.notifyUsers({
      recipientIds: [patientUser?._id, doctorUser?._id],
      type: "APPOINTMENT",
      title: "Appointment Rescheduled",
      message: `Visit moved to ${appointmentDate} at ${chosenSlot.startTime} with ${doctorUser?.name || "Doctor"}.`,
      relatedResourceType: "Appointment",
      relatedResourceId: newAppointment._id
    });

    if (patientUser?.email) {
      await brevoEmailService.sendAppointmentEmail({
        toEmail: patientUser.email,
        patientName: patientUser.name || "Patient",
        doctorName: doctorUser?.name || "Clinic Physician",
        departmentName: populated.doctor?.department?.name || "",
        dateText: appointmentDate,
        timeText: `${chosenSlot.startTime} - ${chosenSlot.endTime}`,
        eventType: "RESCHEDULED",
        reason: reason || ""
      });
    }

    await logAudit({
      userId: actorUser._id,
      action: "UPDATE",
      resourceType: "Appointment",
      resourceId: newAppointment._id,
      description: `Rescheduled appointment ${appointment._id} to ${appointmentDate} ${chosenSlot.startTime}`,
      req
    });

    return populated;
  }

  async cancelAppointment({ appointment, cancellationReason, actorUser, req }) {
    if (["COMPLETED", "CANCELLED", "RESCHEDULED"].includes(appointment.status)) {
      const err = new Error(`Cannot cancel an appointment with status ${appointment.status}`);
      err.statusCode = 409;
      throw err;
    }

    appointment.status = "CANCELLED";
    appointment.cancellationReason = cancellationReason || "Cancelled";
    await appointment.save();

    const populated = await Appointment.findById(appointment._id)
      .populate({ path: "patient", populate: { path: "user", select: "name email" } })
      .populate({
        path: "doctor",
        populate: [
          { path: "user", select: "name" },
          { path: "department", select: "name" }
        ]
      })
      .lean();

    const patientUser = populated.patient?.user;
    const doctorUser = populated.doctor?.user;
    const dateText = new Date(populated.appointmentDate).toISOString().slice(0, 10);

    await notificationService.notifyUsers({
      recipientIds: [patientUser?._id, doctorUser?._id],
      type: "APPOINTMENT",
      title: "Appointment Cancelled",
      message: `Appointment on ${dateText} at ${populated.startTime} was cancelled.`,
      relatedResourceType: "Appointment",
      relatedResourceId: appointment._id
    });

    if (patientUser?.email) {
      await brevoEmailService.sendAppointmentEmail({
        toEmail: patientUser.email,
        patientName: patientUser.name || "Patient",
        doctorName: doctorUser?.name || "Clinic Physician",
        departmentName: populated.doctor?.department?.name || "",
        dateText,
        timeText: `${populated.startTime} - ${populated.endTime}`,
        eventType: "CANCELLED",
        reason: cancellationReason || ""
      });
    }

    await logAudit({
      userId: actorUser._id,
      action: "UPDATE",
      resourceType: "Appointment",
      resourceId: appointment._id,
      description: `Cancelled appointment ${appointment._id} (${appointment.cancellationReason})`,
      req
    });

    return populated;
  }

  async updateStatus({ appointment, status, doctorId, actorUser, req }) {
    if (doctorId && ["ADMIN", "RECEPTIONIST"].includes(actorUser.role)) {
      const doc = await Doctor.findById(doctorId).lean();
      if (!doc) {
        const err = new Error("Selected doctor not found");
        err.statusCode = 404;
        throw err;
      }
      appointment.doctor = doc._id;
    }

    if ((status === "CHECKED_IN" || status === "IN_QUEUE") && !appointment.queueNumber) {
      const dayStart = normalizeDateOnly(new Date(appointment.appointmentDate).toISOString().slice(0, 10));
      const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000 - 1);
      const lastQueued = await Appointment.findOne({
        doctor: appointment.doctor,
        appointmentDate: { $gte: dayStart, $lte: dayEnd },
        queueNumber: { $ne: null }
      })
        .sort({ queueNumber: -1 })
        .select("queueNumber")
        .lean();

      appointment.queueNumber = (lastQueued?.queueNumber || 0) + 1;
    }

    appointment.status = status;
    await appointment.save();

    await logAudit({
      userId: actorUser._id,
      action: "UPDATE",
      resourceType: "Appointment",
      resourceId: appointment._id,
      description: `Updated appointment ${appointment._id} status to ${status}`,
      req
    });

    return Appointment.findById(appointment._id)
      .populate({ path: "patient", populate: { path: "user", select: "name email phone" } })
      .populate({
        path: "doctor",
        populate: [
          { path: "user", select: "name" },
          { path: "department", select: "name" }
        ]
      })
      .lean();
  }
}

module.exports = new AppointmentService();
module.exports.parseTimeToMinutes = parseTimeToMinutes;
