// Admin Section Pages (Staff, Doctors, Departments, Services, Schedules, Patients,
// Appointments, Billing, Staff Applications, Reports, Audit Logs, Settings)
// Connects to real backend endpoints and renders honest empty/unavailable states.

import { apiRequest } from '../../core/api.js';
import { escapeHtml } from '../../layouts/portalShell.js';
import {
  renderAdminDepartmentsPage,
  renderAdminDoctorsPage,
  renderAdminServicesPage,
  renderAdminSchedulesPage
} from './AdminMasterDataPages.js';
import {
  renderAdminPatientsPage,
  renderAdminAppointmentsPage,
  renderAdminReportsPage,
  renderAdminSettingsPage
} from './AdminOperationsPages.js';
import { renderStaffBillingWorkspace } from '../shared/BillingViews.js';

const MODULE_CONFIG = {
  '/admin/staff': {
    title: 'Staff Management',
    endpoint: '/users',
    description: 'Manage receptionists, lab technicians, and administrative user accounts.',
    columns: ['Name', 'Email', 'Role', 'Phone', 'Status'],
    mapRow: (row) => [
      row.name || '—',
      row.email || '—',
      row.role || '—',
      row.phone || '—',
      row.isActive === false ? 'Inactive' : 'Active'
    ]
  },
  '/admin/doctors': {
    title: 'Doctor Management',
    endpoint: '/doctors',
    description: 'Review physician profiles, departments, specializations, and availability.',
    columns: ['Doctor', 'Specialization', 'Department', 'Fee', 'Status'],
    mapRow: (row) => [
      row.user?.name || row.name || '—',
      row.specialization || '—',
      row.department?.name || '—',
      row.consultationFee != null ? `$${row.consultationFee}` : '—',
      row.isAvailable === false ? 'Unavailable' : 'Available'
    ]
  },
  '/admin/departments': {
    title: 'Department Management',
    endpoint: '/departments',
    description: 'Configure clinical departments and specialty units across the clinic.',
    columns: ['Department', 'Description', 'Status'],
    mapRow: (row) => [
      row.name || '—',
      row.description || '—',
      row.isActive === false ? 'Inactive' : 'Active'
    ]
  },
  '/admin/services': {
    title: 'Services Management',
    endpoint: '/services',
    description: 'Manage medical consultations, lab procedures, durations, and pricing.',
    columns: ['Service', 'Department', 'Duration', 'Price', 'Status'],
    mapRow: (row) => [
      row.name || '—',
      row.department?.name || '—',
      row.duration ? `${row.duration} min` : '—',
      row.price != null ? `$${row.price}` : '—',
      row.isActive === false ? 'Inactive' : 'Active'
    ]
  },
  '/admin/schedules': {
    title: 'Doctor Schedules',
    endpoint: '/schedules',
    description: 'Weekly physician shift hours, break windows, and clinic availability.',
    columns: ['Doctor', 'Day', 'Hours', 'Break', 'Available'],
    mapRow: (row) => [
      row.doctor?.user?.name || '—',
      row.dayOfWeek || '—',
      `${row.startTime || '—'} - ${row.endTime || '—'}`,
      row.breakStartTime && row.breakEndTime ? `${row.breakStartTime} - ${row.breakEndTime}` : 'None',
      row.isAvailable === false ? 'No' : 'Yes'
    ]
  },
  '/admin/patients': {
    title: 'Patient Management',
    endpoint: '/patients',
    description: 'View registered clinic patients, contact details, and intake metadata.',
    columns: ['Patient', 'Email', 'Phone', 'Gender', 'Blood Group'],
    mapRow: (row) => [
      row.user?.name || row.name || '—',
      row.user?.email || '—',
      row.phone || row.user?.phone || '—',
      row.gender || '—',
      row.bloodGroup || '—'
    ]
  },
  '/admin/appointments': {
    title: 'Appointment Management',
    endpoint: '/appointments',
    description: 'Monitor clinic bookings, check-ins, queue numbers, and completed visits.',
    columns: ['Patient', 'Doctor', 'Date', 'Time', 'Status'],
    mapRow: (row) => [
      row.patient?.user?.name || '—',
      row.doctor?.user?.name || '—',
      row.appointmentDate ? new Date(row.appointmentDate).toLocaleDateString() : '—',
      row.startTime ? `${row.startTime} - ${row.endTime || ''}` : '—',
      row.status || '—'
    ]
  },
  '/admin/billing': {
    title: 'Billing & Payments',
    endpoint: '/invoices',
    description: 'Track patient invoices, payment methods, collected amounts, and balances.',
    columns: ['Invoice ID', 'Patient', 'Total', 'Paid', 'Status'],
    mapRow: (row) => [
      row._id || row.id || '—',
      row.patient?.user?.name || '—',
      row.total != null ? `$${row.total}` : '—',
      row.paidAmount != null ? `$${row.paidAmount}` : '$0',
      row.paymentStatus || '—'
    ]
  },
  '/admin/applications': {
    title: 'Staff Applications',
    endpoint: '/staff-applications',
    description: 'Review incoming applications for Doctors, Receptionists, and Lab Technicians.',
    columns: ['Applicant', 'Email', 'Requested Role', 'Qualification', 'Status'],
    mapRow: (row) => [
      row.name || '—',
      row.email || '—',
      row.requestedRole || '—',
      row.qualification || '—',
      row.status || 'PENDING'
    ]
  },
  '/admin/reports': {
    title: 'Reports & Analytics',
    endpoint: '/reports',
    description: 'Clinic utilization, department volume, and financial collection analytics.',
    columns: ['Metric', 'Category', 'Value'],
    mapRow: (row) => [row.metric || '—', row.category || '—', row.value ?? '—']
  },
  '/admin/audit-logs': {
    title: 'Audit Logs',
    endpoint: '/audit-logs',
    description: 'Immutable record of authentication, clinical, and administrative actions.',
    columns: ['Timestamp', 'Actor', 'Action', 'Resource', 'Description'],
    mapRow: (row) => [
      row.createdAt ? new Date(row.createdAt).toLocaleString() : '—',
      row.user?.name || 'System',
      row.action || '—',
      row.resourceType || '—',
      row.description || '—'
    ]
  }
};

export async function renderAdminSection(outlet, path, user) {
  if (path === '/admin/departments') return renderAdminDepartmentsPage(outlet);
  if (path === '/admin/doctors') return renderAdminDoctorsPage(outlet);
  if (path === '/admin/services') return renderAdminServicesPage(outlet);
  if (path === '/admin/schedules') return renderAdminSchedulesPage(outlet);
  if (path === '/admin/patients') return renderAdminPatientsPage(outlet);
  if (path === '/admin/appointments') return renderAdminAppointmentsPage(outlet);
  if (path === '/admin/billing') return renderStaffBillingWorkspace(outlet, { roleTitle: 'Admin' });
  if (path === '/admin/reports') return renderAdminReportsPage(outlet);
  if (path === '/admin/settings') return renderAdminSettingsPage(outlet, user);

  const config = MODULE_CONFIG[path];
  if (!config) {
    outlet.innerHTML = `
      <div class="portal-panel">
        <div class="portal-state-box">
          <div class="portal-state-title">Admin Section Not Found</div>
          <p class="portal-state-desc">The requested admin route <code>${escapeHtml(path)}</code> is not registered.</p>
        </div>
      </div>
    `;
    return;
  }

  outlet.innerHTML = `
    <div class="portal-panel" style="padding: 32px; text-align: center;">
      <div class="portal-spinner"></div>
      <div class="portal-state-title">Loading ${escapeHtml(config.title)}</div>
      <p class="portal-state-desc" style="margin: 6px auto 0;">Checking ${escapeHtml(config.endpoint)}...</p>
    </div>
  `;

  const res = await apiRequest(config.endpoint, { method: 'GET' });

  if (!res.ok) {
    const notImplemented = res.status === 404 || res.status === 501;
    outlet.innerHTML = `
      <div class="portal-panel">
        <div class="portal-panel-header">
          <div>
            <div class="portal-panel-title">${escapeHtml(config.title)}</div>
            <div class="portal-panel-sub">${escapeHtml(config.description)}</div>
          </div>
          <span class="portal-status-pill warning">${notImplemented ? 'Backend API Pending' : `Error ${res.status || ''}`}</span>
        </div>
        <div class="portal-state-box">
          <div class="portal-state-icon">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>
            </svg>
          </div>
          <div class="portal-state-title">
            ${notImplemented ? `${escapeHtml(config.title)} Backend Module Not Yet Connected` : `Unable to Load ${escapeHtml(config.title)}`}
          </div>
          <p class="portal-state-desc">
            ${notImplemented
              ? 'This page is ready and wired to the backend API. Once the backend route and controller for this module are implemented, real records will render here automatically.'
              : escapeHtml(res.message || 'An error occurred while fetching data from the server.')}
          </p>
          <span class="portal-endpoint-tag">GET /api${escapeHtml(config.endpoint)} · Status ${res.status || 'Network Error'}</span>
          <button type="button" class="portal-btn-secondary" id="section-retry-btn" style="margin-top: 8px;">Refresh</button>
        </div>
      </div>
    `;
    document.getElementById('section-retry-btn')?.addEventListener('click', () => renderAdminSection(outlet, path, user));
    return;
  }

  const rows = Array.isArray(res.data)
    ? res.data
    : Array.isArray(res.data?.items)
    ? res.data.items
    : [];

  outlet.innerHTML = `
    <div class="portal-toolbar">
      <input
        type="search"
        class="portal-search-input"
        id="admin-section-filter"
        placeholder="Filter ${escapeHtml(config.title.toLowerCase())}..."
      />
      <button type="button" class="portal-btn-secondary" id="section-refresh-btn">Refresh Data</button>
    </div>

    <div class="portal-panel">
      <div class="portal-panel-header">
        <div>
          <div class="portal-panel-title">${escapeHtml(config.title)}</div>
          <div class="portal-panel-sub">${escapeHtml(config.description)}</div>
        </div>
        <span class="portal-status-pill info">${rows.length} Record${rows.length === 1 ? '' : 's'}</span>
      </div>
      ${
        rows.length === 0
          ? `
          <div class="portal-state-box">
            <div class="portal-state-title">No Records Found</div>
            <p class="portal-state-desc">The backend returned 0 records for ${escapeHtml(config.title)}.</p>
          </div>
        `
          : `
          <div class="portal-table-wrap">
            <table class="portal-table" id="admin-section-table">
              <thead>
                <tr>${config.columns.map((c) => `<th>${escapeHtml(c)}</th>`).join('')}</tr>
              </thead>
              <tbody>
                ${rows
                  .map((row) => {
                    const cells = config.mapRow(row);
                    return `<tr>${cells.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        `
      }
    </div>
  `;

  document.getElementById('section-refresh-btn')?.addEventListener('click', () => renderAdminSection(outlet, path, user));
  const filterInput = document.getElementById('admin-section-filter');
  const table = document.getElementById('admin-section-table');
  if (filterInput && table) {
    filterInput.addEventListener('input', () => {
      const q = filterInput.value.trim().toLowerCase();
      table.querySelectorAll('tbody tr').forEach((tr) => {
        tr.style.display = tr.textContent.toLowerCase().includes(q) ? '' : 'none';
      });
    });
  }
}
