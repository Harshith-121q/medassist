// Receptionist Dashboard Page (/receptionist/dashboard)

import { apiRequest } from '../../core/api.js';
import { navigate } from '../../core/router.js';
import { escapeHtml } from '../../layouts/portalShell.js';

function formatCurrency(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '$0.00';
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(num);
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
      return 'success';
    case 'CHECKED_IN':
    case 'IN_PROGRESS':
    case 'CONFIRMED':
      return 'info';
    case 'BOOKED':
    case 'IN_QUEUE':
    case 'RESCHEDULED':
      return 'warning';
    case 'CANCELLED':
    case 'NO_SHOW':
      return 'danger';
    default:
      return '';
  }
}

export async function renderReceptionistDashboard(outlet, user) {
  outlet.innerHTML = `
    <div class="portal-panel" style="padding: 32px; text-align: center;">
      <div class="portal-spinner"></div>
      <div class="portal-state-title">Loading Front Desk Dashboard</div>
      <p class="portal-state-desc" style="margin: 6px auto 0;">Retrieving today’s schedule, waiting queue, registrations, and pending payments...</p>
    </div>
  `;

  const res = await apiRequest('/dashboard/receptionist', { method: 'GET' });

  if (!res.ok || !res.data) {
    outlet.innerHTML = `
      <div class="portal-panel" style="border-color: rgba(245, 158, 11, 0.35);">
        <div class="portal-state-box">
          <div class="portal-state-title">Receptionist Dashboard Unavailable</div>
          <p class="portal-state-desc">
            ${escapeHtml(res.message || 'Unable to load front-desk statistics from the backend.')}
            ${res.status === 404 ? ' Restart the backend server if you recently added the receptionist dashboard route.' : ''}
          </p>
          <span class="portal-endpoint-tag">GET /api/dashboard/receptionist · Status ${res.status || 'Network Error'}</span>
          <button type="button" class="portal-btn-secondary" id="rec-dash-retry" style="margin-top: 8px;">Retry</button>
        </div>
      </div>
    `;
    document.getElementById('rec-dash-retry')?.addEventListener('click', () => renderReceptionistDashboard(outlet, user));
    return;
  }

  const { stats, todaysSchedule, waitingQueue, recentPatients, recentActivities } = res.data;

  const kpiCards = [
    { label: "Today's Appointments", value: stats.todaysAppointments, hint: 'Scheduled for today', tone: '', route: '/receptionist/appointments' },
    { label: 'Upcoming Appointments', value: stats.upcomingAppointments, hint: 'Active future & today bookings', tone: 'indigo', route: '/receptionist/appointments' },
    { label: 'Checked-In Patients', value: stats.checkedInPatients, hint: 'Arrived at front desk today', tone: 'teal', route: '/receptionist/queue' },
    { label: 'Patients Waiting', value: stats.patientsWaiting, hint: 'Checked-in or in doctor queue', tone: 'amber', route: '/receptionist/queue' },
    { label: 'Completed Appointments', value: stats.completedAppointments, hint: 'Completed visits today', tone: 'teal', route: '/receptionist/appointments' },
    { label: 'Cancelled Appointments', value: stats.cancelledAppointments, hint: 'Cancelled visits today', tone: '', route: '/receptionist/reschedule' },
    { label: 'New Registrations Today', value: stats.newPatientsToday, hint: 'Walk-in & new patient profiles', tone: 'indigo', route: '/receptionist/register-patient' },
    { label: 'Pending Payments', value: stats.pendingPayments, hint: `Outstanding: ${formatCurrency(stats.pendingPaymentsAmount)}`, tone: 'amber', route: '/receptionist/billing' }
  ];

  outlet.innerHTML = `
    <div class="portal-panel" style="margin-bottom: 22px;">
      <div class="portal-panel-header">
        <div>
          <div class="portal-panel-title">Front Desk Operations · ${escapeHtml(user?.name || 'Receptionist')}</div>
          <div class="portal-panel-sub">Real-time clinic arrivals, queues, and billing overview</div>
        </div>
        <div style="display: flex; gap: 8px; flex-wrap: wrap;">
          <button type="button" class="portal-btn-secondary" data-rec-nav="/receptionist/register-patient">Register Patient</button>
          <button type="button" class="btn btn-primary" data-rec-nav="/receptionist/book-appointment" style="padding: 8px 14px; font-size: 0.83rem;">Book Appointment</button>
        </div>
      </div>
    </div>

    <div class="portal-kpi-grid">
      ${kpiCards
        .map(
          (card) => `
        <button type="button" class="portal-kpi-card" data-rec-nav="${escapeHtml(card.route)}" style="text-align: left;">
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

    <div class="portal-split-grid">
      <section class="portal-panel">
        <div class="portal-panel-header">
          <div>
            <div class="portal-panel-title">Today's Appointment Schedule</div>
            <div class="portal-panel-sub">Chronological front-desk schedule</div>
          </div>
          <button type="button" class="portal-btn-secondary" data-rec-nav="/receptionist/appointments">All Appointments</button>
        </div>
        ${
          !todaysSchedule.length
            ? `
            <div class="portal-state-box">
              <div class="portal-state-title">No Appointments Today</div>
              <p class="portal-state-desc">No appointments are scheduled for today yet.</p>
            </div>
          `
            : `
            <div class="portal-table-wrap">
              <table class="portal-table">
                <thead>
                  <tr><th>Time</th><th>Patient</th><th>Doctor</th><th>Status</th></tr>
                </thead>
                <tbody>
                  ${todaysSchedule
                    .map(
                      (apt) => `
                    <tr>
                      <td>${escapeHtml(apt.startTime)}${apt.endTime ? ` - ${escapeHtml(apt.endTime)}` : ''}</td>
                      <td><strong>${escapeHtml(apt.patientName)}</strong></td>
                      <td>${escapeHtml(apt.doctorName)}</td>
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

      <section class="portal-panel">
        <div class="portal-panel-header">
          <div>
            <div class="portal-panel-title">Waiting Queue</div>
            <div class="portal-panel-sub">Checked-in and queued patients today</div>
          </div>
          <button type="button" class="portal-btn-secondary" data-rec-nav="/receptionist/queue">Manage Queue</button>
        </div>
        ${
          !waitingQueue.length
            ? `
            <div class="portal-state-box">
              <div class="portal-state-title">Waiting Queue Empty</div>
              <p class="portal-state-desc">Patients marked CHECKED_IN or IN_QUEUE will appear here in queue order.</p>
            </div>
          `
            : `
            <div class="portal-table-wrap">
              <table class="portal-table">
                <thead>
                  <tr><th>Queue #</th><th>Patient</th><th>Doctor</th><th>Status</th></tr>
                </thead>
                <tbody>
                  ${waitingQueue
                    .map(
                      (item) => `
                    <tr>
                      <td><strong>${item.queueNumber != null ? `#${item.queueNumber}` : '—'}</strong></td>
                      <td>${escapeHtml(item.patientName)}</td>
                      <td>${escapeHtml(item.doctorName)}</td>
                      <td><span class="portal-status-pill ${statusPillClass(item.status)}">${escapeHtml(item.status)}</span></td>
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
    </div>

    <div class="portal-split-grid">
      <section class="portal-panel">
        <div class="portal-panel-header">
          <div>
            <div class="portal-panel-title">Recent Patient Registrations</div>
            <div class="portal-panel-sub">Newest patient profiles on record</div>
          </div>
          <button type="button" class="portal-btn-secondary" data-rec-nav="/receptionist/patients">Search Patients</button>
        </div>
        ${
          !recentPatients.length
            ? `
            <div class="portal-state-box">
              <div class="portal-state-title">No Registered Patients</div>
              <p class="portal-state-desc">Newly registered patients will appear here.</p>
            </div>
          `
            : `
            <div class="portal-table-wrap">
              <table class="portal-table">
                <thead>
                  <tr><th>Name</th><th>Phone</th><th>Registered</th></tr>
                </thead>
                <tbody>
                  ${recentPatients
                    .map(
                      (p) => `
                    <tr>
                      <td><strong>${escapeHtml(p.name)}</strong></td>
                      <td>${escapeHtml(p.phone || p.email || '—')}</td>
                      <td>${escapeHtml(formatDateTime(p.createdAt))}</td>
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
            <div class="portal-panel-title">Recent Front-Desk Activities</div>
            <div class="portal-panel-sub">Audit log entries for patients, appointments & billing</div>
          </div>
        </div>
        <div class="portal-panel-body">
          ${
            !recentActivities.length
              ? `
              <div class="portal-state-box" style="padding: 18px 12px;">
                <div class="portal-state-title">No Recent Front-Desk Activities</div>
                <p class="portal-state-desc">Check-ins, registrations, bookings, and billing actions will appear here.</p>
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
  `;

  outlet.querySelectorAll('[data-rec-nav]').forEach((el) => {
    el.addEventListener('click', () => {
      const target = el.getAttribute('data-rec-nav');
      if (target) navigate(target);
    });
  });
}
