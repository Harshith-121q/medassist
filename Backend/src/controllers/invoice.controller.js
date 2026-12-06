const crypto = require("crypto");
const mongoose = require("mongoose");
const Invoice = require("../models/Invoice");
const Patient = require("../models/Patient");
const { resolveAuthenticatedPatient } = require("./patient.controller");
const notificationService = require("../services/notification.service");
const { logAudit } = require("../services/audit.service");

const generateRef = (prefix) => {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  return `${prefix}-${datePart}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
};

const listInvoices = async (req, res) => {
  try {
    const filter = {};
    if (req.user.role === "PATIENT") {
      const patient = await resolveAuthenticatedPatient(req.user);
      filter.patient = patient._id;
    } else if (req.query.patientId && mongoose.Types.ObjectId.isValid(req.query.patientId)) {
      filter.patient = req.query.patientId;
    }

    if (req.query.paymentStatus) {
      filter.paymentStatus = String(req.query.paymentStatus).toUpperCase();
    }

    const invoices = await Invoice.find(filter)
      .sort({ createdAt: -1 })
      .populate({ path: "patient", populate: { path: "user", select: "name email phone" } })
      .populate({
        path: "appointment",
        populate: { path: "doctor", populate: { path: "user", select: "name" } }
      })
      .populate("createdBy", "name role")
      .lean();

    const search = String(req.query.search || "").trim().toLowerCase();
    const filtered = search
      ? invoices.filter((inv) =>
          [inv.invoiceNumber, inv.receiptNumber, inv.patient?.patientId, inv.patient?.user?.name, inv.paymentStatus]
            .filter(Boolean)
            .join(" ")
            .toLowerCase()
            .includes(search)
        )
      : invoices;

    return res.status(200).json({
      success: true,
      message: "Invoices retrieved successfully",
      data: filtered.map((inv) => ({ ...inv, id: inv._id }))
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to retrieve invoices" });
  }
};

const createInvoice = async (req, res) => {
  try {
    const { patientId, appointmentId, items, discount = 0, tax = 0 } = req.body;
    const patient = await Patient.findById(patientId).populate("user", "_id name email");
    if (!patient) {
      return res.status(404).json({ success: false, message: "Patient not found" });
    }

    const normalizedItems = items.map((item) => ({
      description: item.description,
      ...(item.serviceId ? { service: item.serviceId } : {}),
      quantity: Number(item.quantity || 1),
      amount: Number(item.amount || 0)
    }));

    const subtotal = normalizedItems.reduce((sum, it) => sum + it.quantity * it.amount, 0);
    const total = Math.max(0, subtotal - Number(discount || 0) + Number(tax || 0));
    const invoiceNumber = generateRef("INV");

    const created = await Invoice.create({
      invoiceNumber,
      patient: patient._id,
      ...(appointmentId ? { appointment: appointmentId } : {}),
      items: normalizedItems,
      subtotal,
      discount: Number(discount || 0),
      tax: Number(tax || 0),
      total,
      paymentStatus: total === 0 ? "PAID" : "PENDING",
      paidAmount: 0,
      createdBy: req.user._id
    });

    await notificationService.notifyUsers({
      recipientIds: [patient.user?._id],
      type: "BILLING",
      title: "New Clinic Invoice Generated",
      message: `Invoice ${invoiceNumber} for $${total.toFixed(2)} has been added to your billing portal.`,
      relatedResourceType: "Invoice",
      relatedResourceId: created._id
    });

    await logAudit({
      userId: req.user._id,
      action: "CREATE",
      resourceType: "Invoice",
      resourceId: created._id,
      description: `Generated invoice ${invoiceNumber} ($${total.toFixed(2)}) for ${patient.user?.name || patient._id}`,
      req
    });

    const populated = await Invoice.findById(created._id)
      .populate({ path: "patient", populate: { path: "user", select: "name email" } })
      .lean();

    return res.status(201).json({
      success: true,
      message: `Invoice ${invoiceNumber} generated successfully`,
      data: { ...populated, id: populated._id }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to generate invoice" });
  }
};

const recordPayment = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid invoice ID" });
    }

    const invoice = await Invoice.findById(id).populate({
      path: "patient",
      populate: { path: "user", select: "_id name" }
    });
    if (!invoice) {
      return res.status(404).json({ success: false, message: "Invoice not found" });
    }
    if (invoice.paymentStatus === "CANCELLED") {
      return res.status(409).json({ success: false, message: "Cannot record payment on a cancelled invoice" });
    }
    if (invoice.paymentStatus === "PAID") {
      return res.status(409).json({ success: false, message: "Invoice is already paid in full" });
    }

    const amount = Number(req.body.amount);
    const { paymentMethod, reference } = req.body;
    const balance = Math.max(0, invoice.total - invoice.paidAmount);
    if (amount > balance + 0.01) {
      return res.status(400).json({
        success: false,
        message: `Payment amount ($${amount.toFixed(2)}) exceeds remaining balance ($${balance.toFixed(2)})`
      });
    }

    const receiptNumber = generateRef("RCPT");
    invoice.paidAmount = Number((invoice.paidAmount + amount).toFixed(2));
    invoice.paymentMethod = paymentMethod;
    invoice.paidAt = new Date();
    invoice.receiptNumber = receiptNumber;
    invoice.paymentStatus = invoice.paidAmount >= invoice.total ? "PAID" : "PARTIAL";
    invoice.payments.push({
      amount,
      method: paymentMethod,
      reference: reference || "",
      receiptNumber,
      recordedBy: req.user._id,
      paidAt: new Date()
    });

    await invoice.save();

    await notificationService.notifyUsers({
      recipientIds: [invoice.patient?.user?._id],
      type: "BILLING",
      title: invoice.paymentStatus === "PAID" ? "Payment Received (Paid in Full)" : "Partial Payment Recorded",
      message: `Payment of $${amount.toFixed(2)} via ${paymentMethod} recorded for invoice ${invoice.invoiceNumber || invoice._id}. Receipt: ${receiptNumber}`,
      relatedResourceType: "Invoice",
      relatedResourceId: invoice._id
    });

    await logAudit({
      userId: req.user._id,
      action: "UPDATE",
      resourceType: "Invoice",
      resourceId: invoice._id,
      description: `Recorded $${amount.toFixed(2)} (${paymentMethod}) payment on ${invoice.invoiceNumber || invoice._id} — Receipt ${receiptNumber}`,
      req
    });

    return res.status(200).json({
      success: true,
      message: `Payment recorded (${receiptNumber})`,
      data: { ...invoice.toObject(), id: invoice._id }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to record payment" });
  }
};

const downloadReceiptDocument = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid invoice ID" });
    }

    const inv = await Invoice.findById(id)
      .populate({ path: "patient", populate: { path: "user", select: "name email phone" } })
      .lean();

    if (!inv) {
      return res.status(404).json({ success: false, message: "Invoice not found" });
    }
    if (req.user.role === "PATIENT" && String(inv.patient?.user?._id) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: "Access denied" });
    }

    const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const outstanding = Math.max(0, (inv.total || 0) - (inv.paidAmount || 0));
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>MedAssist Invoice & Receipt</title>
      <style>body{font-family:Arial,sans-serif;padding:32px;color:#0f172a;max-width:780px;margin:0 auto;}h1{color:#0284c7;}table{width:100%;border-collapse:collapse;margin-top:18px;}th,td{border:1px solid #cbd5e1;padding:10px;text-align:left;font-size:14px;}th{background:#f1f5f9;}</style>
      </head><body>
      <h1>MedAssist Clinic — Invoice &amp; Payment Receipt</h1>
      <p><strong>Invoice #:</strong> ${esc(inv.invoiceNumber || inv._id)} &nbsp;|&nbsp; <strong>Status:</strong> ${esc(inv.paymentStatus)}</p>
      <p><strong>Patient:</strong> ${esc(inv.patient?.user?.name)} (${esc(inv.patient?.patientId || "")})<br/>
      <strong>Receipt #:</strong> ${esc(inv.receiptNumber || "Unpaid")}</p>
      <table><thead><tr><th>Description</th><th>Qty</th><th>Unit Amount</th><th>Line Total</th></tr></thead>
      <tbody>${(inv.items || []).map((it) => `<tr><td>${esc(it.description)}</td><td>${it.quantity}</td><td>$${Number(it.amount).toFixed(2)}</td><td>$${(it.quantity * it.amount).toFixed(2)}</td></tr>`).join("")}</tbody></table>
      <p style="margin-top:16px;"><strong>Subtotal:</strong> $${Number(inv.subtotal).toFixed(2)} | <strong>Discount:</strong> $${Number(inv.discount || 0).toFixed(2)} | <strong>Tax:</strong> $${Number(inv.tax || 0).toFixed(2)}<br/>
      <strong>Total:</strong> $${Number(inv.total).toFixed(2)} | <strong>Paid:</strong> $${Number(inv.paidAmount).toFixed(2)} | <strong>Outstanding:</strong> $${outstanding.toFixed(2)}</p>
      <script>if(window.location.search.includes('print=1'))window.print();</script>
      </body></html>`;

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.status(200).send(html);
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to generate invoice receipt" });
  }
};

module.exports = {
  listInvoices,
  createInvoice,
  recordPayment,
  downloadReceiptDocument
};
