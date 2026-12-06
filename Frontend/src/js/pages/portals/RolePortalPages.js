// Role-specific workspace pages for DOCTOR, RECEPTIONIST, LAB_TECHNICIAN, and PATIENT

import { apiRequest } from '../../core/api.js';
import { getRoleLabel } from '../../core/auth.js';
import { escapeHtml } from '../../layouts/portalShell.js';

const PORTAL_META = {
  DOCTOR: {
    endpoint: '/dashboard/doctor',
    cards: ['Today’s Consultations', 'Checked-In Queue', 'Pending Lab Reviews', 'Completed Visits'],
    summary: 'Clinical consultations, structured visit notes, prescriptions, and lab report reviews.'
  },
  RECEPTIONIST: {
    endpoint: '/dashboard/receptionist',
    cards: ['Scheduled Arrivals', 'Checked-In Patients', 'Pending Check-Ins', 'Unpaid Invoices'],
    summary: 'Front-desk arrival coordination, conflict-free appointment check-ins, and billing.'
  },
  LAB_TECHNICIAN: {
    endpoint: '/dashboard/lab',
    cards: ['Pending Lab Orders', 'Samples Collected', 'Results In Progress', 'Released Reports'],
    summary: 'Diagnostic specimen tracking, test execution, and verified result uploads.'
  },
  PATIENT: {
    endpoint: '/dashboard/patient',
    cards: ['Upcoming Appointments', 'Visit Summaries', 'Active Prescriptions', 'Lab Reports'],
    summary: 'Your scheduled clinic visits, approved medical records, prescriptions, and invoices.'
  }
};

export async function renderRolePortalPage(outlet, { role, path, user }) {
  const meta = PORTAL_META[role] || PORTAL_META.PATIENT;
  const roleTitle = getRoleLabel(role);

  outlet.innerHTML = `
    <div class="portal-panel" style="padding: 32px; text-align: center;">
      <div class="portal-spinner"></div>
      <div class="portal-state-title">Loading ${escapeHtml(roleTitle)} Workspace</div>
    </div>
  `;

  const res = await apiRequest(meta.endpoint, { method: 'GET' });
  const stats = res.ok && res.data?.stats ? res.data.stats : null;

  outlet.innerHTML = `
    <div class="portal-panel" style="margin-bottom: 20px;">
      <div class="portal-panel-header">
        <div>
          <div class="portal-panel-title">Welcome, ${escapeHtml(user?.name || roleTitle)}</div>
          <div class="portal-panel-sub">${escapeHtml(meta.summary)}</div>
        </div>
        <span class="portal-status-pill info">${escapeHtml(roleTitle)} · ${escapeHtml(path)}</span>
      </div>
    </div>

    <div class="portal-kpi-grid">
      ${meta.cards
        .map((label, idx) => {
          const val = stats ? Object.values(stats)[idx] ?? 0 : '—';
          return `
            <div class="portal-kpi-card">
              <div class="portal-kpi-top">
                <span class="portal-kpi-label">${escapeHtml(label)}</span>
              </div>
              <div class="portal-kpi-value">${escapeHtml(val)}</div>
              <div class="portal-kpi-hint">${stats ? 'Live clinic count' : 'Module API pending'}</div>
            </div>
          `;
        })
        .join('')}
    </div>

    ${
      !res.ok
        ? `
        <div class="portal-panel">
          <div class="portal-state-box">
            <div class="portal-state-title">${escapeHtml(roleTitle)} Backend Module Pending</div>
            <p class="portal-state-desc">
              Your authenticated ${escapeHtml(roleTitle)} portal and route guard are active. Live data will appear automatically once the backend endpoint for this module is implemented.
            </p>
            <span class="portal-endpoint-tag">GET /api${escapeHtml(meta.endpoint)} · Status ${res.status || 'Unavailable'}</span>
          </div>
        </div>
      `
        : ''
    }
  `;
}
