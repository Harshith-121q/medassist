// Admin Dashboard Page: Real MongoDB metrics, recent registrations, appointments & audit activity

import { apiRequest } from '../../core/api.js';
import { navigate } from '../../core/router.js';
import { escapeHtml } from '../../layouts/portalShell.js';

function formatCurrency(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '$0.00';
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(num);
}

function formatDate(dateVal) {
  if (!dateVal) return '—';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatDateTime(dateVal) {
  if (!dateVal) return '—';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function statusPillClass(status) {
  switch (status) {
    case 'COMPLETED':
    case 'APPROVED':
    case 'PAID':
      return 'success';
    case 'CONFIRMED':
    case 'CHECKED_IN':
    case 'IN_PROGRESS':
      return 'info';
    case 'BOOKED':
    case 'IN_QUEUE':
    case 'PENDING':
    case 'PARTIAL':
      return 'warning';
    case 'CANCELLED':
    case 'NO_SHOW':
    case 'REJECTED':
      return 'danger';
    default:
      return '';
  }
}

export async function renderAdminDashboard(outlet) {
  outlet.innerHTML = `
    <div class="portal-panel" style="padding: 32px; text-align: center;">
      <div class="portal-spinner"></div>
      <div class="portal-state-title">Loading Clinic Overview</div>
      <p class="portal-state-desc" style="margin: 6px auto 0;">Fetching live statistics from MongoDB...</p>
    </div>
  `;

  const res = await apiRequest('/dashboard/admin', { method: 'GET' });

  if (!res.ok || !res.data) {
    outlet.innerHTML = `
      <div class="portal-panel" style="margin-bottom: 20px; border-color: rgba(244, 63, 94, 0.35);">
        <div class="portal-state-box">
          <div class="portal-state-title">Dashboard Metrics Unavailable</div>
          <p class="portal-state-desc">${escapeHtml(res.message || 'Unable to retrieve clinic overview from the backend.')}</p>
          <span class="portal-endpoint-tag">GET /api/dashboard/admin · Status ${res.status || 'Network Error'}</span>
          <button type="button" class="portal-btn-secondary" id="admin-dash-retry" style="margin-top: 8px;">Retry</button>
        </div>
      </div>
    `;
    document.getElementById('admin-dash-retry')?.addEventListener('click', () => renderAdminDashboard(outlet));
    return;
  }

  const {
    stats,
    revenueOverview,
    recentAppointments = [],
    recentActivities = [],
    recentRegistrations = [],
    applicationSummary = { total: 0, pending: 0, approved: 0, rejected: 0 },
    recentApplications = [],
    adminNotifications = { unreadCount: 0, items: [] }
  } = res.data;

  const kpiCards = [
    { label: 'Total Patients', value: stats.totalPatients, hint: 'Registered patient accounts', tone: '', route: '/admin/staff' },
    { label: 'Total Doctors', value: stats.totalDoctors, hint: 'Active & registered physicians', tone: 'teal', route: '/admin/doctors' },
    { label: 'Total Receptionists', value: stats.totalReceptionists, hint: 'Front-desk staff accounts', tone: 'indigo', route: '/admin/staff' },
    { label: 'Total Lab Technicians', value: stats.totalLabTechnicians, hint: 'Laboratory staff accounts', tone: 'teal', route: '/admin/staff' },
    { label: 'Total Applications', value: applicationSummary.total, hint: 'All submitted staff applications', tone: '', route: '/admin/applications' },
    { label: 'Pending Applications', value: applicationSummary.pending, hint: 'Awaiting admin review', tone: 'amber', route: '/admin/applications/pending' },
    { label: 'Approved Applications', value: applicationSummary.approved, hint: 'Approved & onboarding', tone: 'teal', route: '/admin/applications/approved' },
    { label: 'Rejected Applications', value: applicationSummary.rejected, hint: 'Declined applications', tone: '', route: '/admin/applications/rejected' },
    { label: 'Total Appointments', value: stats.totalAppointments, hint: 'All clinic appointments', tone: '', route: '/admin/appointments' },
    { label: "Today's Appointments", value: stats.todaysAppointments, hint: 'Scheduled for today', tone: 'indigo', route: '/admin/appointments' },
    { label: 'Pending Appointments', value: stats.pendingAppointments, hint: 'Booked, confirmed & queued', tone: 'amber', route: '/admin/appointments' },
    { label: 'Completed Appointments', value: stats.completedAppointments, hint: 'Finished consultations', tone: 'teal', route: '/admin/appointments' }
  ];

  outlet.innerHTML = `
    <div class="portal-toolbar">
      <div class="portal-page-sub">Live operational metrics synchronized from MongoDB</div>
      <div style="display: flex; gap: 8px; flex-wrap: wrap;">
        <button type="button" class="portal-btn-secondary" data-dash-nav="/admin/staff">Staff Directory</button>
        <button type="button" class="portal-btn-secondary" data-dash-nav="/admin/applications/pending">Review Applications (${Number(stats.pendingStaffApplications ?? 0)})</button>
        <button type="button" class="portal-btn-secondary" id="admin-dash-refresh">Refresh</button>
      </div>
    </div>

    <div class="portal-kpi-grid">
      ${kpiCards
        .map(
          (card) => `
        <button type="button" class="portal-kpi-card" data-dash-nav="${escapeHtml(card.route)}" style="text-align: left;">
          <div class="portal-kpi-top">
            <span class="portal-kpi-label">${escapeHtml(card.label)}</span>
            <div class="portal-kpi-icon ${card.tone}">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M22 12h-4l-3 9L9 3l-3 9H2"/>
              </svg>
            </div>
          </div>
          <div class="portal-kpi-value">${Number(card.value ?? 0).toLocaleString()}</div>
          <div class="portal-kpi-hint">${escapeHtml(card.hint)}</div>
        </button>
      `
        )
        .join('')}
    </div>

    <div class="portal-panel" style="margin-bottom: 24px;">
      <div class="portal-panel-header">
        <div>
          <div class="portal-panel-title">Revenue Overview</div>
          <div class="portal-panel-sub">Aggregated directly from non-cancelled clinic invoices</div>
        </div>
        <button type="button" class="portal-btn-secondary" data-dash-nav="/admin/billing">View Billing</button>
      </div>
      <div class="portal-panel-body">
        <div class="portal-revenue-grid">
          <div class="portal-revenue-box"><span>Total Billed</span><strong>${escapeHtml(formatCurrency(revenueOverview.totalBilled))}</strong></div>
          <div class="portal-revenue-box"><span>Total Collected</span><strong>${escapeHtml(formatCurrency(revenueOverview.totalCollected))}</strong></div>
          <div class="portal-revenue-box"><span>Outstanding Balance</span><strong>${escapeHtml(formatCurrency(revenueOverview.outstanding))}</strong></div>
          <div class="portal-revenue-box"><span>Paid / Pending Invoices</span><strong>${Number(revenueOverview.paidCount ?? 0)} / ${Number(revenueOverview.pendingCount ?? 0)}</strong></div>
        </div>
      </div>
    </div>

    <div class="portal-split-grid">
      <section class="portal-panel">
        <div class="portal-panel-header">
          <div>
            <div class="portal-panel-title">Recently Submitted Applications</div>
            <div class="portal-panel-sub">Latest staff recruitment submissions</div>
          </div>
          <button type="button" class="portal-btn-secondary" data-dash-nav="/admin/applications/pending">Review Pending (${Number(applicationSummary.pending ?? 0)})</button>
        </div>
        ${
          recentApplications.length === 0
            ? `<div class="portal-state-box"><div class="portal-state-title">No Staff Applications Yet</div><p class="portal-state-desc">New submissions from the Careers form will appear here.</p></div>`
            : `
            <div class="portal-table-wrap">
              <table class="portal-table">
                <thead>
                  <tr><th>Applicant</th><th>Position</th><th>Status</th><th>Submitted</th></tr>
                </thead>
                <tbody>
                  ${recentApplications
                    .map(
                      (app) => `
                    <tr>
                      <td><strong>${escapeHtml(app.name)}</strong><div class="portal-page-sub">${escapeHtml(app.email)}</div></td>
                      <td>${escapeHtml(app.requestedRole)}</td>
                      <td><span class="portal-status-pill ${statusPillClass(app.status)}">${escapeHtml(app.status)}</span></td>
                      <td>${escapeHtml(formatDate(app.createdAt))}</td>
                    </tr>
                  `
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          `
        }
      </section>

      <section class="portal-panel">
        <div class="portal-panel-header">
          <div>
            <div class="portal-panel-title">Admin Notifications</div>
            <div class="portal-panel-sub">${Number(adminNotifications.unreadCount || 0)} unread alert(s)</div>
          </div>
          ${
            adminNotifications.unreadCount > 0
              ? `<button type="button" class="portal-btn-secondary" id="admin-mark-all-read">Mark All Read</button>`
              : ''
          }
        </div>
        <div class="portal-panel-body">
          ${
            adminNotifications.items.length === 0
              ? `
              <div class="portal-state-box" style="padding: 20px 12px;">
                <div class="portal-state-title">No Notifications</div>
                <p class="portal-state-desc">New staff application alerts will appear here automatically.</p>
              </div>
            `
              : `
              <div class="portal-activity-list">
                ${adminNotifications.items
                  .map(
                    (n) => `
                  <div class="portal-activity-item" style="justify-content: space-between; align-items: center;">
                    <div style="display: flex; align-items: flex-start; gap: 10px;">
                      <span class="portal-activity-dot" style="background: ${n.isRead ? 'var(--text-muted)' : 'var(--primary)'};"></span>
                      <div>
                        <div class="portal-activity-text"><strong>${escapeHtml(n.title)}</strong> · ${escapeHtml(n.message)}</div>
                        <div class="portal-activity-meta">${escapeHtml(formatDateTime(n.createdAt))}</div>
                      </div>
                    </div>
                    ${
                      !n.isRead
                        ? `<button type="button" class="portal-btn-sm" data-mark-notif="${escapeHtml(n.id)}">Read</button>`
                        : ''
                    }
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

    <div class="portal-split-grid">
      <section class="portal-panel">
        <div class="portal-panel-header">
          <div>
            <div class="portal-panel-title">Recent User Registrations</div>
            <div class="portal-panel-sub">Latest accounts registered in MongoDB</div>
          </div>
          <button type="button" class="portal-btn-secondary" data-dash-nav="/admin/staff">All Users</button>
        </div>
        ${
          recentRegistrations.length === 0
            ? `<div class="portal-state-box"><div class="portal-state-title">No Users Registered</div></div>`
            : `
            <div class="portal-table-wrap">
              <table class="portal-table">
                <thead>
                  <tr><th>Name</th><th>Role</th><th>Status</th><th>Registered</th></tr>
                </thead>
                <tbody>
                  ${recentRegistrations
                    .map(
                      (u) => `
                    <tr>
                      <td><strong>${escapeHtml(u.name)}</strong><div class="portal-page-sub">${escapeHtml(u.email)}</div></td>
                      <td><span class="portal-status-pill info">${escapeHtml(u.role)}</span></td>
                      <td><span class="portal-status-pill ${u.isActive ? 'success' : 'danger'}">${u.isActive ? 'Active' : 'Inactive'}</span></td>
                      <td>${escapeHtml(formatDate(u.createdAt))}</td>
                    </tr>
                  `
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          `
        }
      </section>

      <section class="portal-panel">
        <div class="portal-panel-header">
          <div>
            <div class="portal-panel-title">Recent Clinic Activities</div>
            <div class="portal-panel-sub">Latest audit trail events</div>
          </div>
          <button type="button" class="portal-btn-secondary" data-dash-nav="/admin/audit-logs">Audit Logs</button>
        </div>
        <div class="portal-panel-body">
          ${
            recentActivities.length === 0
              ? `
              <div class="portal-state-box" style="padding: 20px 12px;">
                <div class="portal-state-title">No Recent Activity Logs</div>
                <p class="portal-state-desc">Audit log entries will display here as clinic actions are recorded.</p>
              </div>
            `
              : `
              <div class="portal-activity-list">
                ${recentActivities
                  .map(
                    (item) => `
                  <div class="portal-activity-item">
                    <span class="portal-activity-dot"></span>
                    <div>
                      <div class="portal-activity-text"><strong>${escapeHtml(item.actorName)}</strong> · ${escapeHtml(item.description)}</div>
                      <div class="portal-activity-meta">${escapeHtml(item.action)} · ${escapeHtml(item.resourceType)} · ${escapeHtml(formatDateTime(item.createdAt))}</div>
                    </div>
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

    <section class="portal-panel">
      <div class="portal-panel-header">
        <div>
          <div class="portal-panel-title">Recent Appointments</div>
          <div class="portal-panel-sub">Latest appointment records in MongoDB</div>
        </div>
        <button type="button" class="portal-btn-secondary" data-dash-nav="/admin/appointments">All Appointments</button>
      </div>
      ${
        recentAppointments.length === 0
          ? `
          <div class="portal-state-box">
            <div class="portal-state-title">No Appointments Recorded</div>
            <p class="portal-state-desc">There are currently 0 appointments in the database. New bookings will appear here automatically.</p>
          </div>
        `
          : `
          <div class="portal-table-wrap">
            <table class="portal-table">
              <thead>
                <tr><th>Patient</th><th>Doctor</th><th>Date & Slot</th><th>Status</th></tr>
              </thead>
              <tbody>
                ${recentAppointments
                  .map(
                    (apt) => `
                  <tr>
                    <td><strong>${escapeHtml(apt.patientName)}</strong></td>
                    <td>${escapeHtml(apt.doctorName)}</td>
                    <td>${escapeHtml(formatDate(apt.appointmentDate))} · ${escapeHtml(apt.startTime)}</td>
                    <td><span class="portal-status-pill ${statusPillClass(apt.status)}">${escapeHtml(apt.status)}</span></td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        `
      }
    </section>
  `;

  document.getElementById('admin-dash-refresh')?.addEventListener('click', () => renderAdminDashboard(outlet));
  document.getElementById('admin-mark-all-read')?.addEventListener('click', async () => {
    const r = await apiRequest('/notifications/read-all', { method: 'PATCH' });
    if (r.ok) renderAdminDashboard(outlet);
  });
  outlet.querySelectorAll('[data-mark-notif]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const nid = btn.getAttribute('data-mark-notif');
      const r = await apiRequest(`/notifications/${nid}/read`, { method: 'PATCH' });
      if (r.ok) renderAdminDashboard(outlet);
    });
  });
  outlet.querySelectorAll('[data-dash-nav]').forEach((el) => {
    el.addEventListener('click', () => {
      const target = el.getAttribute('data-dash-nav');
      if (target) navigate(target);
    });
  });
}
