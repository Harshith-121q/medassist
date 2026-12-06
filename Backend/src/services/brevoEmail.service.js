// Brevo Transactional Email Service (Official REST API v3)
const env = require("../config/env");

const ROLE_DISPLAY_NAMES = {
  DOCTOR: "Medical Doctor / Clinical Specialist",
  RECEPTIONIST: "Receptionist / Front Desk Care Coordinator",
  LAB_TECHNICIAN: "Laboratory Technician"
};

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getPositionLabel(roleOrLabel) {
  return ROLE_DISPLAY_NAMES[roleOrLabel] || roleOrLabel || "Clinical Staff";
}

function getFrontendBaseUrl(req = null) {
  return env.resolveFrontendUrl(req).replace(/\/+$/, "");
}

function buildBrandedLayout({ heading, badgeText, bodyHtml }) {
  return `
    <div style="background:#070d1e;padding:32px 16px;font-family:'Plus Jakarta Sans',Arial,sans-serif;color:#f8fafc;">
      <div style="max-width:600px;margin:0 auto;background:#0e172e;border:1px solid rgba(56,189,248,0.22);border-radius:16px;overflow:hidden;">
        <div style="padding:24px 28px;border-bottom:1px solid rgba(255,255,255,0.08);background:linear-gradient(135deg,rgba(2,132,199,0.2),rgba(16,185,129,0.12));">
          <div style="font-size:22px;font-weight:800;letter-spacing:-0.02em;color:#ffffff;">
            Med<span style="color:#38bdf8;">Assist</span>
          </div>
          <div style="margin-top:8px;display:inline-block;padding:4px 12px;border-radius:999px;background:rgba(56,189,248,0.14);border:1px solid rgba(56,189,248,0.3);color:#38bdf8;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;">
            ${escapeHtml(badgeText)}
          </div>
          <h1 style="margin:14px 0 0;font-size:20px;line-height:1.3;color:#f8fafc;">${escapeHtml(heading)}</h1>
        </div>
        <div style="padding:26px 28px;font-size:14.5px;line-height:1.65;color:#cbd5e1;">
          ${bodyHtml}
        </div>
        <div style="padding:18px 28px;border-top:1px solid rgba(255,255,255,0.08);font-size:12px;color:#64748b;background:#0b1224;">
          MedAssist Clinic Operations &amp; Patient Care Portal · Automated Recruitment Notification
        </div>
      </div>
    </div>
  `;
}

class BrevoEmailService {
  getConfig() {
    const apiKey = (process.env.BREVO_API_KEY || "").trim();
    const senderEmail = (process.env.BREVO_SENDER_EMAIL || "").trim();
    const senderName = (process.env.BREVO_SENDER_NAME || "MedAssist").trim();
    return { apiKey, senderEmail, senderName };
  }

  /**
   * Dispatch a transactional email via Brevo v3 /smtp/email.
   * Never logs API keys or activation tokens.
   */
  async sendTransactionalEmail({ toEmail, toName, subject, htmlContent, event }) {
    const { apiKey, senderEmail, senderName } = this.getConfig();

    if (!apiKey || !senderEmail) {
      return {
        sent: false,
        configured: false,
        event,
        error: "Brevo API key or sender email is not configured in environment variables"
      };
    }

    try {
      const response = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json",
          "api-key": apiKey
        },
        body: JSON.stringify({
          sender: { name: senderName, email: senderEmail },
          to: [{ email: toEmail, name: toName || toEmail }],
          subject,
          htmlContent
        })
      });

      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        const errMsg = payload?.message || `Brevo HTTP ${response.status}`;
        console.error(`[BrevoEmailService] ${event} email failed (status ${response.status}): ${errMsg}`);
        return {
          sent: false,
          configured: true,
          event,
          statusCode: response.status,
          error: errMsg
        };
      }

      return {
        sent: true,
        configured: true,
        event,
        messageId: payload?.messageId || null
      };
    } catch (error) {
      console.error(`[BrevoEmailService] ${event} network failure: ${error.message}`);
      return {
        sent: false,
        configured: true,
        event,
        statusCode: 0,
        error: error.message || "Network error contacting Brevo"
      };
    }
  }

  async sendApplicationSubmissionEmail({ toEmail, applicantName, requestedRole, referenceId }) {
    const positionLabel = getPositionLabel(requestedRole);
    const htmlContent = buildBrandedLayout({
      badgeText: "Application Received",
      heading: "Staff Application Confirmation",
      bodyHtml: `
        <p style="margin:0 0 14px;">Hello <strong style="color:#ffffff;">${escapeHtml(applicantName)}</strong>,</p>
        <p style="margin:0 0 14px;">Thank you for applying to join <strong style="color:#ffffff;">MedAssist</strong>. We have received your staff recruitment application for:</p>
        <div style="background:#152244;border:1px solid rgba(56,189,248,0.2);border-radius:10px;padding:14px 16px;margin:16px 0;">
          <div style="font-size:13px;color:#94a3b8;">Position Applied For</div>
          <div style="font-size:15px;font-weight:700;color:#ffffff;margin-bottom:8px;">${escapeHtml(positionLabel)}</div>
          <div style="font-size:13px;color:#94a3b8;">Application Reference ID</div>
          <div style="font-size:14px;font-weight:700;color:#38bdf8;">${escapeHtml(referenceId)}</div>
        </div>
        <p style="margin:0;">Our clinic administration team will review your qualifications and notify you by email once a decision has been made.</p>
      `
    });

    return this.sendTransactionalEmail({
      toEmail,
      toName: applicantName,
      subject: `MedAssist Application Received (${referenceId})`,
      htmlContent,
      event: "APPLICATION_SUBMITTED"
    });
  }

  async sendApplicationApprovalEmail({ toEmail, applicantName, requestedRole, referenceId, activationUrl, expiresAt }) {
    const positionLabel = getPositionLabel(requestedRole);
    const expiryText = new Date(expiresAt).toUTCString();
    const htmlContent = buildBrandedLayout({
      badgeText: "Application Approved",
      heading: "Activate Your MedAssist Staff Account",
      bodyHtml: `
        <p style="margin:0 0 14px;">Hello <strong style="color:#ffffff;">${escapeHtml(applicantName)}</strong>,</p>
        <p style="margin:0 0 14px;">Congratulations! Your MedAssist application (${escapeHtml(referenceId || "")}) for <strong style="color:#ffffff;">${escapeHtml(positionLabel)}</strong> has been <strong style="color:#34d399;">APPROVED</strong>.</p>
        <p style="margin:0 0 18px;">To complete your onboarding, please enter your phone number and create your account password using the secure single-use link below:</p>
        <div style="margin:24px 0;text-align:center;">
          <a href="${escapeHtml(activationUrl)}" style="display:inline-block;padding:13px 26px;background:linear-gradient(135deg,#0284c7,#2563eb);color:#ffffff;font-weight:700;text-decoration:none;border-radius:10px;">
            Activate Account &amp; Set Password
          </a>
        </div>
        <p style="margin:0 0 10px;font-size:13px;color:#94a3b8;">
          If the button does not work, copy and paste this URL into your browser:<br/>
          <span style="color:#38bdf8;word-break:break-all;">${escapeHtml(activationUrl)}</span>
        </p>
        <p style="margin:12px 0 0;font-size:12.5px;color:#fbbf24;">
          This activation link is valid for 24 hours (expires ${escapeHtml(expiryText)}) and can only be used once.
        </p>
      `
    });

    return this.sendTransactionalEmail({
      toEmail,
      toName: applicantName,
      subject: "MedAssist Application Approved — Activate Your Staff Account",
      htmlContent,
      event: "APPLICATION_APPROVED"
    });
  }

  async sendApplicationRejectionEmail({ toEmail, applicantName, requestedRole, referenceId, rejectionReason }) {
    const positionLabel = getPositionLabel(requestedRole);
    const htmlContent = buildBrandedLayout({
      badgeText: "Application Update",
      heading: "Update on Your MedAssist Application",
      bodyHtml: `
        <p style="margin:0 0 14px;">Hello <strong style="color:#ffffff;">${escapeHtml(applicantName)}</strong>,</p>
        <p style="margin:0 0 14px;">Thank you for your interest in the <strong style="color:#ffffff;">${escapeHtml(positionLabel)}</strong> role at MedAssist (${escapeHtml(referenceId || "")}).</p>
        <p style="margin:0 0 14px;">After careful review by our clinic administration, we are unable to move forward with your application at this time.</p>
        <div style="background:#152244;border:1px solid rgba(244,63,94,0.28);border-radius:10px;padding:14px 16px;margin:16px 0;">
          <div style="font-size:12.5px;color:#94a3b8;margin-bottom:4px;">Reviewer Feedback</div>
          <div style="color:#fda4af;">${escapeHtml(rejectionReason)}</div>
        </div>
        <p style="margin:0;">We appreciate your time and wish you the very best in your clinical career.</p>
      `
    });

    return this.sendTransactionalEmail({
      toEmail,
      toName: applicantName,
      subject: "MedAssist Staff Application Status Update",
      htmlContent,
      event: "APPLICATION_REJECTED"
    });
  }

  async sendAccountActivationConfirmationEmail({ toEmail, applicantName, requestedRole, req = null }) {
    const positionLabel = getPositionLabel(requestedRole);
    const loginUrl = `${getFrontendBaseUrl(req)}/`;
    const htmlContent = buildBrandedLayout({
      badgeText: "Account Activated",
      heading: "Your MedAssist Staff Account Is Ready",
      bodyHtml: `
        <p style="margin:0 0 14px;">Hello <strong style="color:#ffffff;">${escapeHtml(applicantName)}</strong>,</p>
        <p style="margin:0 0 14px;">Your MedAssist staff account has been successfully activated and assigned the <strong style="color:#34d399;">${escapeHtml(positionLabel)}</strong> role.</p>
        <p style="margin:0 0 18px;">You can now sign in using your registered email address (<strong style="color:#ffffff;">${escapeHtml(toEmail)}</strong>) and the password you just created.</p>
        <div style="margin:22px 0;text-align:center;">
          <a href="${escapeHtml(loginUrl)}" style="display:inline-block;padding:12px 24px;background:linear-gradient(135deg,#0284c7,#10b981);color:#ffffff;font-weight:700;text-decoration:none;border-radius:10px;">
            Sign In to MedAssist
          </a>
        </div>
      `
    });

    return this.sendTransactionalEmail({
      toEmail,
      toName: applicantName,
      subject: "Welcome to MedAssist — Account Activated",
      htmlContent,
      event: "ACCOUNT_ACTIVATED"
    });
  }

  async sendAppointmentEmail({
    toEmail,
    patientName,
    doctorName,
    departmentName,
    dateText,
    timeText,
    eventType = "CONFIRMED",
    reason = ""
  }) {
    const config = {
      CONFIRMED: {
        badge: "Appointment Confirmed",
        heading: "Your Clinic Appointment Is Scheduled",
        subject: `MedAssist Appointment Confirmed — ${dateText} at ${timeText}`,
        tone: "#34d399",
        summary: `Your in-person consultation with <strong style="color:#ffffff;">${escapeHtml(doctorName)}</strong> has been scheduled.`
      },
      RESCHEDULED: {
        badge: "Appointment Rescheduled",
        heading: "Your Appointment Time Was Updated",
        subject: `MedAssist Appointment Rescheduled — ${dateText} at ${timeText}`,
        tone: "#38bdf8",
        summary: `Your clinic appointment with <strong style="color:#ffffff;">${escapeHtml(doctorName)}</strong> has been rescheduled.`
      },
      CANCELLED: {
        badge: "Appointment Cancelled",
        heading: "Clinic Appointment Cancelled",
        subject: `MedAssist Appointment Cancelled — ${dateText}`,
        tone: "#fb7185",
        summary: `Your scheduled visit with <strong style="color:#ffffff;">${escapeHtml(doctorName)}</strong> on ${escapeHtml(dateText)} at ${escapeHtml(timeText)} has been cancelled.`
      }
    }[eventType] || {
      badge: "Appointment Update",
      heading: "Clinic Appointment Notification",
      subject: "MedAssist Appointment Notification",
      tone: "#38bdf8",
      summary: `Update regarding your clinic appointment with <strong style="color:#ffffff;">${escapeHtml(doctorName)}</strong>.`
    };

    const htmlContent = buildBrandedLayout({
      badgeText: config.badge,
      heading: config.heading,
      bodyHtml: `
        <p style="margin:0 0 14px;">Hello <strong style="color:#ffffff;">${escapeHtml(patientName)}</strong>,</p>
        <p style="margin:0 0 14px;">${config.summary}</p>
        <div style="background:#152244;border:1px solid rgba(56,189,248,0.22);border-radius:10px;padding:14px 16px;margin:16px 0;">
          <div style="margin-bottom:6px;"><strong style="color:#ffffff;">Physician:</strong> ${escapeHtml(doctorName)} ${departmentName ? `(${escapeHtml(departmentName)})` : ""}</div>
          <div style="margin-bottom:6px;"><strong style="color:#ffffff;">Date:</strong> ${escapeHtml(dateText)}</div>
          <div><strong style="color:#ffffff;">Time Slot:</strong> <span style="color:${config.tone};font-weight:700;">${escapeHtml(timeText)}</span></div>
          ${reason ? `<div style="margin-top:8px;font-size:13px;color:#94a3b8;"><strong style="color:#cbd5e1;">Note:</strong> ${escapeHtml(reason)}</div>` : ""}
        </div>
        <p style="margin:0;">Manage your appointments anytime from your MedAssist Patient Portal.</p>
      `
    });

    return this.sendTransactionalEmail({
      toEmail,
      toName: patientName,
      subject: config.subject,
      htmlContent,
      event: `APPOINTMENT_${eventType}`
    });
  }

  async sendClinicalDocumentEmail({ toEmail, patientName, kind = "PRESCRIPTION", summary = "", req = null }) {
    const isRx = kind === "PRESCRIPTION";
    const badgeText = isRx ? "New Prescription" : "Verified Lab Report";
    const heading = isRx ? "New Digital Prescription Available" : "Verified Lab Report Released";
    const portalUrl = `${getFrontendBaseUrl(req)}/`;
    const htmlContent = buildBrandedLayout({
      badgeText,
      heading,
      bodyHtml: `
        <p style="margin:0 0 14px;">Hello <strong style="color:#ffffff;">${escapeHtml(patientName)}</strong>,</p>
        <p style="margin:0 0 14px;">${escapeHtml(summary || (isRx ? "Your physician has issued a digital prescription in your MedAssist portal." : "Your diagnostic laboratory report has been verified and released to your portal."))}</p>
        <div style="margin:20px 0;text-align:center;">
          <a href="${escapeHtml(portalUrl)}" style="display:inline-block;padding:11px 22px;background:linear-gradient(135deg,#0284c7,#10b981);color:#ffffff;font-weight:700;text-decoration:none;border-radius:10px;">
            Open Patient Portal
          </a>
        </div>
      `
    });

    return this.sendTransactionalEmail({
      toEmail,
      toName: patientName,
      subject: isRx ? "MedAssist — New Prescription Available" : "MedAssist — Verified Lab Report Available",
      htmlContent,
      event: isRx ? "PRESCRIPTION_AVAILABLE" : "LAB_REPORT_RELEASED"
    });
  }

  async sendPatientEmailOtp({ toEmail, patientName, otpCode, expiresInMinutes = 10 }) {
    const htmlContent = buildBrandedLayout({
      badgeText: "Email Verification OTP",
      heading: "Verify Your MedAssist Email Address",
      bodyHtml: `
        <p style="margin:0 0 14px;">Hello <strong style="color:#ffffff;">${escapeHtml(patientName || "Patient")}</strong>,</p>
        <p style="margin:0 0 16px;">Use the 6-digit verification code below to verify your email address and complete your MedAssist patient registration:</p>
        <div style="margin:22px 0;text-align:center;">
          <div style="display:inline-block;padding:14px 28px;border-radius:12px;background:#152244;border:1px solid rgba(56,189,248,0.45);font-size:28px;font-weight:800;letter-spacing:8px;color:#38bdf8;">
            ${escapeHtml(otpCode)}
          </div>
        </div>
        <p style="margin:0 0 10px;color:#94a3b8;font-size:13.5px;">This verification code expires in <strong style="color:#ffffff;">${expiresInMinutes} minutes</strong> and works for a single verification attempt.</p>
        <p style="margin:0;color:#64748b;font-size:12.5px;">If you did not create a MedAssist account, you can safely ignore this email.</p>
      `
    });

    return this.sendTransactionalEmail({
      toEmail,
      toName: patientName || toEmail,
      subject: "MedAssist — Your Email Verification Code",
      htmlContent,
      event: "PATIENT_EMAIL_OTP"
    });
  }
}

module.exports = new BrevoEmailService();
module.exports.getPositionLabel = getPositionLabel;
module.exports.getFrontendBaseUrl = getFrontendBaseUrl;
