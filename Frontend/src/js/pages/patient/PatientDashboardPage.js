// Patient Dashboard Page (/patient/dashboard)

import { apiRequest } from '../../core/api.js';
import { navigate } from '../../core/router.js';
import { escapeHtml } from '../../layouts/portalShell.js';

function formatDate(dateVal) {
  if (!dateVal) return '—';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatCurrency(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '$0.00';
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(num);
}

function renderAppointmentBlock(apt, emptyTitle, emptyDesc) {
  if (!apt) {
    return `
      <div class="portal-state-box" style="padding: 20px 12px;">
        <div class="portal-state-title">${escapeHtml(emptyTitle)}</div>
        <p class="portal-state-desc">${escapeHtml(emptyDesc)}</p>
      </div>
    `;
  }

  return `
    <div style="display: grid; gap: 10px;">
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;">
        <strong style="font-size: 1rem;">${escapeHtml(apt.doctorName)}</strong>
        <span class="portal-status-pill info">${escapeHtml(apt.status)}</span>
      </div>
      <div class="portal-page-sub">
        ${escapeHtml(apt.departmentName || apt.specialization || 'Clinic Consultation')} · ${escapeHtml(apt.serviceName)}
      </div>
      <div class="portal-revenue-box">
        <span>Scheduled Date & Slot</span>
        <strong style="font-size: 0.98rem;">${escapeHtml(formatDate(apt.appointmentDate))} · ${escapeHtml(apt.startTime)}${apt.endTime ? ` - ${escapeHtml(apt.endTime)}` : ''}</strong>
      </div>
      ${apt.reason ? `<div class="portal-page-sub">Reason: ${escapeHtml(apt.reason)}</div>` : ''}
    </div>
  `;
}

export async function renderPatientDashboard(outlet, user) {
  outlet.innerHTML = `
    <div class="portal-panel" style="padding: 32px; text-align: center;">
      <div class="portal-spinner"></div>
      <div class="portal-state-title">Loading Your Care Dashboard</div>
      <p class="portal-state-desc" style="margin: 6px auto 0;">Retrieving your appointments, prescriptions, lab reports, and notifications...</p>
    </div>
  `;

  const res = await apiRequest('/dashboard/patient', { method: 'GET' });

  if (!res.ok || !res.data) {
    outlet.innerHTML = `
      <div class="portal-panel" style="border-color: rgba(244, 63, 94, 0.35);">
        <div class="portal-state-box">
          <div class="portal-state-title">Unable to Load Patient Dashboard</div>
          <p class="portal-state-desc">${escapeHtml(res.message || 'Could not reach the backend API.')}</p>
          <span class="portal-endpoint-tag">GET /api/dashboard/patient · Status ${res.status || 'Network Error'}</span>
          <button type="button" class="portal-btn-secondary" id="patient-dash-retry" style="margin-top: 8px;">Retry</button>
        </div>
      </div>
    `;
    document.getElementById('patient-dash-retry')?.addEventListener('click', () => renderPatientDashboard(outlet, user));
    return;
  }

  const data = res.data;
  const stats = data.appointmentStats || { total: 0, upcoming: 0, completed: 0, cancelled: 0 };

  outlet.innerHTML = `
    <div class="portal-panel" style="margin-bottom: 22px;">
      <div class="portal-panel-header">
        <div>
          <div class="portal-panel-title">Welcome back, ${escapeHtml(data.patient?.name || user?.name || 'Patient')} ${data.patient?.patientId ? `<span class="portal-endpoint-tag" style="margin-left:8px;">${escapeHtml(data.patient.patientId)}</span>` : ''}</div>
          <div class="portal-panel-sub">${escapeHtml(data.patient?.email || user?.email || '')}${data.patient?.phone ? ` · ${escapeHtml(data.patient.phone)}` : ''}</div>
        </div>
        <button type="button" class="portal-btn-secondary" data-patient-nav="/patient/profile">Edit My Profile</button>
      </div>
    </div>

    <div class="portal-kpi-grid">
      <div class="portal-kpi-card">
        <div class="portal-kpi-top"><span class="portal-kpi-label">Total Appointments</span></div>
        <div class="portal-kpi-value">${Number(stats.total).toLocaleString()}</div>
        <div class="portal-kpi-hint">All clinic visits on record</div>
      </div>
      <div class="portal-kpi-card">
        <div class="portal-kpi-top"><span class="portal-kpi-label">Upcoming Visits</span></div>
        <div class="portal-kpi-value">${Number(stats.upcoming).toLocaleString()}</div>
        <div class="portal-kpi-hint">Scheduled & active queue</div>
      </div>
      <div class="portal-kpi-card">
        <div class="portal-kpi-top"><span class="portal-kpi-label">Completed Visits</span></div>
        <div class="portal-kpi-value">${Number(stats.completed).toLocaleString()}</div>
        <div class="portal-kpi-hint">Finished consultations</div>
      </div>
      <div class="portal-kpi-card">
        <div class="portal-kpi-top"><span class="portal-kpi-label">Pending Invoices</span></div>
        <div class="portal-kpi-value">${Number(data.pendingInvoices?.count || 0).toLocaleString()}</div>
        <div class="portal-kpi-hint">Outstanding: ${escapeHtml(formatCurrency(data.pendingInvoices?.totalOutstanding || 0))}</div>
      </div>
    </div>

    <div class="portal-split-grid">
      <section class="portal-panel">
        <div class="portal-panel-header">
          <div>
            <div class="portal-panel-title">Upcoming Appointment</div>
            <div class="portal-panel-sub">Next scheduled in-clinic visit</div>
          </div>
          <button type="button" class="portal-btn-secondary" data-patient-nav="/patient/appointments">Appointments</button>
        </div>
        <div class="portal-panel-body">
          ${renderAppointmentBlock(
            data.upcomingAppointment,
            'No Upcoming Appointments',
            'You have no upcoming clinic visits scheduled right now.'
          )}
        </div>
      </section>

      <section class="portal-panel">
        <div class="portal-panel-header">
          <div>
            <div class="portal-panel-title">Previous Appointment</div>
            <div class="portal-panel-sub">Most recent past consultation</div>
          </div>
        </div>
        <div class="portal-panel-body">
          ${renderAppointmentBlock(
            data.previousAppointment,
            'No Previous Visits',
            'Your completed or past appointments will appear here.'
          )}
        </div>
      </section>
    </div>

    <div class="portal-split-grid">
      <section class="portal-panel">
        <div class="portal-panel-header">
          <div>
            <div class="portal-panel-title">Latest Prescription</div>
            <div class="portal-panel-sub">Doctor-issued medication orders</div>
          </div>
          <button type="button" class="portal-btn-secondary" data-patient-nav="/patient/prescriptions">All Prescriptions</button>
        </div>
        <div class="portal-panel-body">
          ${
            !data.latestPrescription
              ? `
              <div class="portal-state-box" style="padding: 20px 12px;">
                <div class="portal-state-title">No Prescriptions Yet</div>
                <p class="portal-state-desc">Prescriptions issued during your clinic consultations will appear here.</p>
              </div>
            `
              : `
              <div style="display: grid; gap: 10px;">
                <div style="display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap;">
                  <strong>${escapeHtml(data.latestPrescription.doctorName)}</strong>
                  <span class="portal-page-sub">${escapeHtml(formatDate(data.latestPrescription.createdAt))}</span>
                </div>
                <div class="portal-tag-list">
                  ${(data.latestPrescription.medicines || [])
                    .map((m) => `<span class="portal-tag-chip">${escapeHtml(m.name)}${m.dosage ? ` · ${escapeHtml(m.dosage)}` : ''}</span>`)
                    .join('') || '<span class="portal-page-sub">No medicine items listed</span>'}
                </div>
                ${data.latestPrescription.generalInstructions ? `<p class="portal-page-sub">${escapeHtml(data.latestPrescription.generalInstructions)}</p>` : ''}
              </div>
            `
          }
        </div>
      </section>

      <section class="portal-panel">
        <div class="portal-panel-header">
          <div>
            <div class="portal-panel-title">Latest Laboratory Report</div>
            <div class="portal-panel-sub">Verified and released reports only</div>
          </div>
          <button type="button" class="portal-btn-secondary" data-patient-nav="/patient/lab-results">Lab Results</button>
        </div>
        <div class="portal-panel-body">
          ${
            !data.latestLabReport
              ? `
              <div class="portal-state-box" style="padding: 20px 12px;">
                <div class="portal-state-title">No Released Lab Reports</div>
                <p class="portal-state-desc">Only verified and officially released laboratory reports are displayed here.</p>
              </div>
            `
              : `
              <div style="display: grid; gap: 10px;">
                <div style="display: flex; justify-content: space-between; gap: 8px;">
                  <span class="portal-status-pill success">${escapeHtml(data.latestLabReport.status)}</span>
                  <span class="portal-page-sub">Released ${escapeHtml(formatDate(data.latestLabReport.releasedAt))}</span>
                </div>
                <div class="portal-tag-list">
                  ${(data.latestLabReport.tests || [])
                    .map((t) => `<span class="portal-tag-chip">${escapeHtml(t.testName)}</span>`)
                    .join('')}
                </div>
                ${data.latestLabReport.overallRemarks ? `<p class="portal-page-sub">${escapeHtml(data.latestLabReport.overallRemarks)}</p>` : ''}
              </div>
            `
          }
        </div>
      </section>
    </div>

    <div class="portal-split-grid">
      <section class="portal-panel">
        <div class="portal-panel-header">
          <div>
            <div class="portal-panel-title">Pending Invoices</div>
            <div class="portal-panel-sub">Unpaid or partially paid clinic bills</div>
          </div>
          <button type="button" class="portal-btn-secondary" data-patient-nav="/patient/invoices">All Invoices</button>
        </div>
        <div class="portal-panel-body">
          ${
            !data.pendingInvoices?.items?.length
              ? `
              <div class="portal-state-box" style="padding: 18px 12px;">
                <div class="portal-state-title">No Pending Invoices</div>
                <p class="portal-state-desc">You have no outstanding clinic balances.</p>
              </div>
            `
              : `
              <div class="portal-table-wrap">
                <table class="portal-table">
                  <thead>
                    <tr><th>Date</th><th>Total</th><th>Outstanding</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    ${data.pendingInvoices.items
                      .map(
                        (inv) => `
                      <tr>
                        <td>${escapeHtml(formatDate(inv.createdAt))}</td>
                        <td>${escapeHtml(formatCurrency(inv.total))}</td>
                        <td><strong>${escapeHtml(formatCurrency(inv.outstanding))}</strong></td>
                        <td><span class="portal-status-pill warning">${escapeHtml(inv.paymentStatus)}</span></td>
                      </tr>
                    `
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>
            `
          }
        </div>
      </section>

      <section class="portal-panel">
        <div class="portal-panel-header">
          <div>
            <div class="portal-panel-title">Recent Notifications</div>
            <div class="portal-panel-sub">${Number(data.notifications?.unreadCount || 0)} unread</div>
          </div>
          ${Number(data.notifications?.unreadCount || 0) > 0 ? `<button type="button" class="portal-btn-secondary" id="patient-mark-all-read">Mark All Read</button>` : ''}
        </div>
        <div class="portal-panel-body">
          ${
            !data.notifications?.recent?.length
              ? `
              <div class="portal-state-box" style="padding: 18px 12px;">
                <div class="portal-state-title">No Notifications</div>
                <p class="portal-state-desc">Appointment reminders, lab releases, and billing updates will appear here.</p>
              </div>
            `
              : `
              <div class="portal-activity-list">
                ${data.notifications.recent
                  .map(
                    (n) => `
                  <div class="portal-activity-item" style="justify-content:space-between;">
                    <div style="display:flex;gap:10px;align-items:flex-start;">
                      <span class="portal-activity-dot" style="background: ${n.isRead ? 'var(--text-muted)' : 'var(--primary)'};"></span>
                      <div>
                        <div class="portal-activity-text"><strong>${escapeHtml(n.title)}</strong> — ${escapeHtml(n.message)}</div>
                        <div class="portal-activity-meta">${escapeHtml(n.type)} · ${escapeHtml(formatDate(n.createdAt))}</div>
                      </div>
                    </div>
                    ${!n.isRead ? `<button type="button" class="portal-btn-sm" data-patient-read="${escapeHtml(n.id)}">Read</button>` : ''}
                  </div>
                `
                  )
                  .join('')}
              </div>
            `
          }
        </div>
      </section>
    </div>
  `;

  document.getElementById('patient-mark-all-read')?.addEventListener('click', async () => {
    const r = await apiRequest('/notifications/read-all', { method: 'PATCH' });
    if (r.ok) renderPatientDashboard(outlet, user);
  });

  outlet.querySelectorAll('[data-patient-read]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const r = await apiRequest(`/notifications/${btn.dataset.patientRead}/read`, { method: 'PATCH' });
      if (r.ok) renderPatientDashboard(outlet, user);
    });
  });

  outlet.querySelectorAll('[data-patient-nav]').forEach((el) => {
    el.addEventListener('click', () => {
      const target = el.getAttribute('data-patient-nav');
      if (target) navigate(target);
    });
  });
}
