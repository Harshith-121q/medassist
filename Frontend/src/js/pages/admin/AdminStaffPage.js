// Admin Staff & Registered Users Management Page (/admin/staff)

import { apiRequest } from '../../core/api.js';
import { escapeHtml } from '../../layouts/portalShell.js';

function formatDate(dateVal) {
  if (!dateVal) return '—';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export async function renderAdminStaffPage(outlet, currentUser) {
  const state = {
    search: '',
    role: '',
    status: '',
    page: 1,
    limit: 10
  };

  outlet.innerHTML = `
    <div id="staff-summary-strip" class="portal-kpi-grid"></div>

    <div class="portal-toolbar">
      <div style="display: flex; gap: 10px; flex-wrap: wrap; flex: 1;">
        <input type="search" id="staff-search-input" class="portal-search-input" placeholder="Search by name or email..." />
        <select id="staff-role-filter" class="portal-filter-select">
          <option value="">All Roles</option>
          <option value="STAFF">All Staff (Admin, Doctor, Receptionist, Lab)</option>
          <option value="ADMIN">ADMIN</option>
          <option value="DOCTOR">DOCTOR</option>
          <option value="RECEPTIONIST">RECEPTIONIST</option>
          <option value="LAB_TECHNICIAN">LAB_TECHNICIAN</option>
          <option value="PATIENT">PATIENT</option>
        </select>
        <select id="staff-status-filter" class="portal-filter-select">
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>
      <button type="button" id="staff-refresh-btn" class="portal-btn-secondary">Refresh</button>
    </div>

    <div class="portal-panel" id="staff-table-panel">
      <div class="portal-panel-body" style="text-align: center; padding: 32px;">
        <div class="portal-spinner"></div>
        <div class="portal-state-title">Loading Registered Accounts</div>
      </div>
    </div>
    <div id="staff-detail-modal-host"></div>
  `;

  const summaryHost = document.getElementById('staff-summary-strip');
  const tablePanel = document.getElementById('staff-table-panel');
  const modalHost = document.getElementById('staff-detail-modal-host');

  async function openUserDetails(userId) {
    modalHost.innerHTML = `
      <div class="portal-inline-modal-backdrop" id="user-modal-backdrop">
        <div class="portal-inline-modal">
          <div class="portal-panel-header">
            <div class="portal-panel-title">User Account Details</div>
            <button type="button" class="portal-btn-sm" id="close-user-modal">Close</button>
          </div>
          <div class="portal-panel-body" style="text-align: center; padding: 28px;">
            <div class="portal-spinner"></div>
            <div class="portal-page-sub">Loading profile...</div>
          </div>
        </div>
      </div>
    `;
    const close = () => { modalHost.innerHTML = ''; };
    document.getElementById('close-user-modal')?.addEventListener('click', close);
    document.getElementById('user-modal-backdrop')?.addEventListener('click', (e) => {
      if (e.target.id === 'user-modal-backdrop') close();
    });

    const res = await apiRequest(`/users/${userId}`, { method: 'GET' });
    const modalBody = modalHost.querySelector('.portal-panel-body');
    if (!modalBody) return;

    if (!res.ok || !res.data) {
      modalBody.innerHTML = `<p class="portal-state-desc">${escapeHtml(res.message || 'Failed to load user details.')}</p>`;
      return;
    }

    const u = res.data;
    modalBody.style.textAlign = 'left';
    modalBody.innerHTML = `
      <div class="portal-form-grid">
        <div class="portal-revenue-box"><span>Full Name</span><strong>${escapeHtml(u.name)}</strong></div>
        <div class="portal-revenue-box"><span>Role</span><strong>${escapeHtml(u.role)}</strong></div>
        <div class="portal-revenue-box"><span>Email</span><strong style="font-size: 0.92rem;">${escapeHtml(u.email)}</strong></div>
        <div class="portal-revenue-box"><span>Phone</span><strong style="font-size: 0.92rem;">${escapeHtml(u.phone || 'Not set')}</strong></div>
        <div class="portal-revenue-box"><span>Account Status</span><strong>${u.isActive ? 'Active' : 'Inactive'}</strong></div>
        <div class="portal-revenue-box"><span>Registered On</span><strong style="font-size: 0.92rem;">${escapeHtml(formatDate(u.createdAt))}</strong></div>
        <div class="portal-revenue-box"><span>Email Verified</span><strong>${u.isEmailVerified ? 'Yes' : 'No'}</strong></div>
        <div class="portal-revenue-box"><span>Phone Verified</span><strong>${u.isPhoneVerified ? 'Yes' : 'No'}</strong></div>
      </div>
      ${
        u.profile && u.role === 'DOCTOR'
          ? `
          <div style="margin-top: 16px;">
            <div class="portal-panel-title" style="font-size: 0.9rem; margin-bottom: 8px;">Linked Doctor Profile</div>
            <div class="portal-form-grid">
              <div class="portal-revenue-box"><span>Specialization</span><strong style="font-size: 0.92rem;">${escapeHtml(u.profile.specialization || '—')}</strong></div>
              <div class="portal-revenue-box"><span>Qualification</span><strong style="font-size: 0.92rem;">${escapeHtml(u.profile.qualification || '—')}</strong></div>
              <div class="portal-revenue-box"><span>Experience</span><strong>${Number(u.profile.experienceYears || 0)} yrs</strong></div>
              <div class="portal-revenue-box"><span>Department</span><strong style="font-size: 0.92rem;">${escapeHtml(u.profile.department?.name || 'Unassigned')}</strong></div>
            </div>
          </div>
        `
          : ''
      }
    `;
  }

  async function toggleUserStatus(userId, nextActive) {
    const res = await apiRequest(`/users/${userId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: nextActive })
    });
    if (res.ok) {
      window.showToast?.(res.message || 'Account status updated.', 'success');
      await loadUsers();
    } else {
      window.showToast?.(res.message || 'Failed to update user status.', 'error');
    }
  }

  async function loadUsers() {
    const params = new URLSearchParams({
      page: String(state.page),
      limit: String(state.limit)
    });
    if (state.search) params.set('search', state.search);
    if (state.role) params.set('role', state.role);
    if (state.status) params.set('status', state.status);

    tablePanel.innerHTML = `
      <div class="portal-panel-body" style="text-align: center; padding: 32px;">
        <div class="portal-spinner"></div>
        <div class="portal-state-title">Loading Users...</div>
      </div>
    `;

    const res = await apiRequest(`/users?${params.toString()}`, { method: 'GET' });

    if (!res.ok || !res.data) {
      tablePanel.innerHTML = `
        <div class="portal-state-box">
          <div class="portal-state-title">Unable to Load Users</div>
          <p class="portal-state-desc">${escapeHtml(res.message || 'Failed to fetch users from backend.')}</p>
          <span class="portal-endpoint-tag">GET /api/users · Status ${res.status || 'Network Error'}</span>
          <button type="button" class="portal-btn-secondary" id="staff-retry-btn">Retry</button>
        </div>
      `;
      document.getElementById('staff-retry-btn')?.addEventListener('click', loadUsers);
      return;
    }

    const { users = [], pagination, summary } = res.data;

    const summaryCards = [
      { label: 'Total Users', value: summary.totalUsers },
      { label: 'Doctors', value: summary.totalDoctors },
      { label: 'Receptionists', value: summary.totalReceptionists },
      { label: 'Lab Technicians', value: summary.totalLabTechnicians },
      { label: 'Patients', value: summary.totalPatients },
      { label: 'Active Staff', value: summary.activeStaff },
      { label: 'Inactive Staff', value: summary.inactiveStaff }
    ];

    summaryHost.innerHTML = summaryCards
      .map(
        (c) => `
      <div class="portal-kpi-card">
        <div class="portal-kpi-top"><span class="portal-kpi-label">${escapeHtml(c.label)}</span></div>
        <div class="portal-kpi-value">${Number(c.value ?? 0).toLocaleString()}</div>
      </div>
    `
      )
      .join('');

    tablePanel.innerHTML = `
      <div class="portal-panel-header">
        <div>
          <div class="portal-panel-title">Registered Accounts Directory</div>
          <div class="portal-panel-sub">Showing ${users.length} of ${pagination.total} matching account(s)</div>
        </div>
        <span class="portal-status-pill info">Page ${pagination.page} of ${pagination.totalPages}</span>
      </div>
      ${
        users.length === 0
          ? `
          <div class="portal-state-box">
            <div class="portal-state-title">No Matching Accounts</div>
            <p class="portal-state-desc">Try clearing your search or role/status filters.</p>
          </div>
        `
          : `
          <div class="portal-table-wrap">
            <table class="portal-table">
              <thead>
                <tr>
                  <th>Full Name</th>
                  <th>Email</th>
                  <th>Phone</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Registered</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${users
                  .map((u) => {
                    const isSelf = currentUser && String(u.id) === String(currentUser.id);
                    return `
                    <tr>
                      <td><strong>${escapeHtml(u.name)}</strong></td>
                      <td>${escapeHtml(u.email)}</td>
                      <td>${escapeHtml(u.phone || '—')}</td>
                      <td><span class="portal-status-pill info">${escapeHtml(u.role)}</span></td>
                      <td><span class="portal-status-pill ${u.accountStatus === 'PENDING_ACTIVATION' ? 'warning' : u.isActive ? 'success' : 'danger'}">${escapeHtml(u.accountStatus || (u.isActive ? 'ACTIVE' : 'INACTIVE'))}</span></td>
                      <td>${escapeHtml(formatDate(u.createdAt))}</td>
                      <td>
                        <div style="display: flex; gap: 6px; flex-wrap: wrap;">
                          <button type="button" class="portal-btn-sm" data-view-user="${escapeHtml(u.id)}">View</button>
                          ${
                            isSelf
                              ? '<span class="portal-page-sub" style="align-self: center;">Current Admin</span>'
                              : u.accountStatus === 'PENDING_ACTIVATION'
                              ? '<span class="portal-page-sub" style="align-self: center;">Awaiting Activation</span>'
                              : `<button type="button" class="portal-btn-sm ${u.isActive ? 'danger' : 'success'}" data-toggle-user="${escapeHtml(u.id)}" data-next-active="${u.isActive ? 'false' : 'true'}">${u.isActive ? 'Deactivate' : 'Activate'}</button>`
                          }
                        </div>
                      </td>
                    </tr>
                  `;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
          <div class="portal-pagination">
            <span>Total matching accounts: ${pagination.total}</span>
            <div style="display: flex; gap: 8px;">
              <button type="button" class="portal-btn-sm" id="staff-prev-page" ${pagination.page <= 1 ? 'disabled' : ''}>Previous</button>
              <button type="button" class="portal-btn-sm" id="staff-next-page" ${pagination.page >= pagination.totalPages ? 'disabled' : ''}>Next</button>
            </div>
          </div>
        `
      }
    `;

    tablePanel.querySelectorAll('[data-view-user]').forEach((btn) => {
      btn.addEventListener('click', () => openUserDetails(btn.getAttribute('data-view-user')));
    });

    tablePanel.querySelectorAll('[data-toggle-user]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uid = btn.getAttribute('data-toggle-user');
        const nextActive = btn.getAttribute('data-next-active') === 'true';
        toggleUserStatus(uid, nextActive);
      });
    });

    document.getElementById('staff-prev-page')?.addEventListener('click', () => {
      if (state.page > 1) {
        state.page -= 1;
        loadUsers();
      }
    });
    document.getElementById('staff-next-page')?.addEventListener('click', () => {
      if (state.page < pagination.totalPages) {
        state.page += 1;
        loadUsers();
      }
    });
  }

  let searchTimer = null;
  document.getElementById('staff-search-input')?.addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.search = e.target.value.trim();
      state.page = 1;
      loadUsers();
    }, 250);
  });

  document.getElementById('staff-role-filter')?.addEventListener('change', (e) => {
    state.role = e.target.value;
    state.page = 1;
    loadUsers();
  });

  document.getElementById('staff-status-filter')?.addEventListener('change', (e) => {
    state.status = e.target.value;
    state.page = 1;
    loadUsers();
  });

  document.getElementById('staff-refresh-btn')?.addEventListener('click', loadUsers);

  await loadUsers();
}
