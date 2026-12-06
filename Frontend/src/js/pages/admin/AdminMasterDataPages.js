// Admin Master Data & Schedule Pages: Departments, Doctors, Services, Doctor Schedules

import { apiRequest } from '../../core/api.js';
import { escapeHtml } from '../../layouts/portalShell.js';
import { openAdminModal, closeAdminModal } from './adminModal.js';

const DAYS_OF_WEEK = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];

function renderLoading(outlet, title) {
  outlet.innerHTML = `
    <div class="portal-panel" style="padding: 32px; text-align: center;">
      <div class="portal-spinner"></div>
      <div class="portal-state-title">Loading ${escapeHtml(title)}</div>
    </div>
  `;
}

// ==================================================
// 1. DEPARTMENT MANAGEMENT (/admin/departments)
// ==================================================
export async function renderAdminDepartmentsPage(outlet) {
  renderLoading(outlet, 'Department Management');
  const res = await apiRequest('/departments?includeInactive=true', { method: 'GET' });
  const rows = Array.isArray(res.data) ? res.data : [];

  outlet.innerHTML = `
    <div class="portal-toolbar">
      <input type="search" class="portal-search-input" id="dept-search-input" placeholder="Search departments..." />
      <div style="display:flex;gap:10px;flex-wrap:wrap;">
        <button type="button" class="portal-btn-secondary" id="dept-refresh-btn">Refresh</button>
        <button type="button" class="portal-btn-secondary" id="dept-seed-btn">Init 10 Clinical Depts</button>
        <button type="button" class="btn btn-primary" id="dept-new-btn" style="padding:9px 16px;font-size:0.85rem;">+ New Department</button>
      </div>
    </div>

    <div class="portal-panel">
      <div class="portal-panel-header">
        <div>
          <div class="portal-panel-title">Clinical Departments</div>
          <div class="portal-panel-sub">Configure active medical units, descriptions, and linked staff counts</div>
        </div>
        <span class="portal-status-pill info">${rows.length} Department${rows.length === 1 ? '' : 's'}</span>
      </div>
      ${
        rows.length === 0
          ? `<div class="portal-state-box"><div class="portal-state-title">No Departments Created Yet</div><p class="portal-state-desc">Create your first clinic department (e.g. Cardiology, General Medicine, Pediatrics) to assign doctors and services.</p></div>`
          : `<div class="portal-table-wrap">
              <table class="portal-table" id="dept-table">
                <thead>
                  <tr><th>Department</th><th>Description</th><th>Doctors</th><th>Services</th><th>Status</th><th>Actions</th></tr>
                </thead>
                <tbody>
                  ${rows
                    .map(
                      (d) => `
                    <tr>
                      <td><strong>${escapeHtml(d.name)}</strong></td>
                      <td>${escapeHtml(d.description || '—')}</td>
                      <td>${Number(d.doctorsCount || 0)}</td>
                      <td>${Number(d.servicesCount || 0)}</td>
                      <td><span class="portal-status-pill ${d.isActive ? 'success' : 'danger'}">${d.isActive ? 'Active' : 'Archived'}</span></td>
                      <td>
                        <div style="display:flex;gap:6px;flex-wrap:wrap;">
                          <button type="button" class="portal-btn-sm" data-dept-edit="${escapeHtml(d.id)}">Edit</button>
                          <button type="button" class="portal-btn-sm danger" data-dept-del="${escapeHtml(d.id)}">${d.doctorsCount || d.servicesCount ? 'Archive' : 'Delete'}</button>
                        </div>
                      </td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`
      }
    </div>
  `;

  document.getElementById('dept-refresh-btn')?.addEventListener('click', () => renderAdminDepartmentsPage(outlet));
  document.getElementById('dept-search-input')?.addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    document.querySelectorAll('#dept-table tbody tr').forEach((tr) => {
      tr.style.display = tr.textContent.toLowerCase().includes(q) ? '' : 'none';
    });
  });

  const openDeptForm = (existing = null) => {
    openAdminModal({
      title: existing ? `Edit Department: ${existing.name}` : 'Create Department',
      subtitle: 'Persisted in MongoDB departments collection',
      bodyHtml: `
        <form id="dept-modal-form" style="display:grid;gap:14px;">
          <div class="portal-field">
            <label for="df-name">Department Name</label>
            <input id="df-name" required minlength="2" maxlength="80" value="${escapeHtml(existing?.name || '')}" placeholder="e.g. Cardiology" />
          </div>
          <div class="portal-field">
            <label for="df-desc">Description</label>
            <textarea id="df-desc" rows="3" maxlength="500" placeholder="Clinical focus and diagnostic capabilities">${escapeHtml(existing?.description || '')}</textarea>
          </div>
          <div class="portal-field">
            <label for="df-specs">Associated Specializations (comma-separated)</label>
            <input id="df-specs" value="${escapeHtml((existing?.specializations || []).join(', '))}" placeholder="e.g. Cardiologist, Pediatrician" />
          </div>
          <div class="portal-field">
            <label for="df-active">Status</label>
            <select id="df-active">
              <option value="true" ${existing?.isActive !== false ? 'selected' : ''}>Active (Public &amp; Booking Eligible)</option>
              <option value="false" ${existing?.isActive === false ? 'selected' : ''}>Inactive / Archived</option>
            </select>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:10px;">
            <button type="submit" class="btn btn-primary" style="padding:9px 18px;font-size:0.86rem;">${existing ? 'Save Changes' : 'Create Department'}</button>
          </div>
        </form>
      `
    });

    document.getElementById('dept-modal-form')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const payload = {
        name: document.getElementById('df-name').value.trim(),
        description: document.getElementById('df-desc').value.trim(),
        specializations: document.getElementById('df-specs').value.trim(),
        isActive: document.getElementById('df-active').value === 'true'
      };
      const r = await apiRequest(existing ? `/departments/${existing.id}` : '/departments', {
        method: existing ? 'PUT' : 'POST',
        body: JSON.stringify(payload)
      });
      if (r.ok) {
        closeAdminModal();
        window.showToast?.(r.message || 'Department saved.', 'success');
        renderAdminDepartmentsPage(outlet);
      } else {
        window.showToast?.(r.message || 'Failed to save department.', 'error');
      }
    });
  };

  document.getElementById('dept-new-btn')?.addEventListener('click', () => openDeptForm(null));
  document.getElementById('dept-seed-btn')?.addEventListener('click', async () => {
    const r = await apiRequest('/departments/seed-defaults', { method: 'POST', body: JSON.stringify({}) });
    if (r.ok) {
      window.showToast?.(r.message || 'Initial departments ensured.', 'success');
      renderAdminDepartmentsPage(outlet);
    } else {
      window.showToast?.(r.message || 'Failed to seed departments.', 'error');
    }
  });
  outlet.querySelectorAll('[data-dept-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = rows.find((d) => String(d.id) === btn.dataset.deptEdit);
      if (target) openDeptForm(target);
    });
  });
  outlet.querySelectorAll('[data-dept-del]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const r = await apiRequest(`/departments/${btn.dataset.deptDel}`, { method: 'DELETE' });
      if (r.ok) {
        window.showToast?.(r.message || 'Department updated.', 'success');
        renderAdminDepartmentsPage(outlet);
      } else {
        window.showToast?.(r.message || 'Operation failed.', 'error');
      }
    });
  });
}

// ==================================================
// 2. DOCTOR MANAGEMENT (/admin/doctors)
// ==================================================
export async function renderAdminDoctorsPage(outlet) {
  renderLoading(outlet, 'Doctor Management');
  const [docRes, deptRes, usersRes] = await Promise.all([
    apiRequest('/doctors?includeUnavailable=true', { method: 'GET' }),
    apiRequest('/departments?includeInactive=true', { method: 'GET' }),
    apiRequest('/users?role=DOCTOR&limit=100', { method: 'GET' })
  ]);

  const doctors = Array.isArray(docRes.data) ? docRes.data : [];
  const departments = Array.isArray(deptRes.data) ? deptRes.data : [];
  const doctorUsers = Array.isArray(usersRes.data?.users) ? usersRes.data.users : [];
  const linkedUserIds = new Set(doctors.map((d) => String(d.userId || d.user?.id || '')));
  const unlinkedDoctorUsers = doctorUsers.filter((u) => !linkedUserIds.has(String(u.id)));

  outlet.innerHTML = `
    <div class="portal-toolbar">
      <input type="search" class="portal-search-input" id="doc-search-input" placeholder="Search doctor, specialty, department..." />
      <div style="display:flex;gap:10px;flex-wrap:wrap;">
        <button type="button" class="portal-btn-secondary" id="doc-refresh-btn">Refresh</button>
        <button type="button" class="btn btn-primary" id="doc-new-btn" style="padding:9px 16px;font-size:0.85rem;">+ Add Doctor Profile</button>
      </div>
    </div>

    <div class="portal-panel">
      <div class="portal-panel-header">
        <div>
          <div class="portal-panel-title">Physician Directory &amp; Assignments</div>
          <div class="portal-panel-sub">Assign departments, specializations, consultation fees, and availability</div>
        </div>
        <span class="portal-status-pill info">${doctors.length} Doctor${doctors.length === 1 ? '' : 's'}</span>
      </div>
      ${
        doctors.length === 0
          ? `<div class="portal-state-box"><div class="portal-state-title">No Doctor Profiles Found</div><p class="portal-state-desc">Add a physician profile or approve a doctor application to populate clinic specialists.</p></div>`
          : `<div class="portal-table-wrap">
              <table class="portal-table" id="doc-table">
                <thead>
                  <tr><th>Doctor</th><th>Department</th><th>Specialization</th><th>Exp.</th><th>Fee</th><th>Status</th><th>Actions</th></tr>
                </thead>
                <tbody>
                  ${doctors
                    .map(
                      (d) => `
                    <tr>
                      <td>
                        <strong>${escapeHtml(d.user?.name || d.name)}</strong>
                        <div class="portal-page-sub">${escapeHtml(d.user?.email || '')}</div>
                      </td>
                      <td>${escapeHtml(d.department?.name || 'Unassigned')}</td>
                      <td>${escapeHtml(d.specialization || '—')}</td>
                      <td>${Number(d.experienceYears || 0)} yrs</td>
                      <td>$${Number(d.consultationFee || 0)}</td>
                      <td><span class="portal-status-pill ${d.isAvailable ? 'success' : 'warning'}">${d.isAvailable ? 'Available' : 'Unavailable'}</span></td>
                      <td>
                        <div style="display:flex;gap:6px;flex-wrap:wrap;">
                          <button type="button" class="portal-btn-sm" data-doc-edit="${escapeHtml(d.id)}">Edit</button>
                          <button type="button" class="portal-btn-sm ${d.isAvailable ? 'danger' : 'success'}" data-doc-toggle="${escapeHtml(d.id)}" data-next="${!d.isAvailable}">${d.isAvailable ? 'Pause' : 'Enable'}</button>
                        </div>
                      </td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`
      }
    </div>
  `;

  document.getElementById('doc-refresh-btn')?.addEventListener('click', () => renderAdminDoctorsPage(outlet));
  document.getElementById('doc-search-input')?.addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    document.querySelectorAll('#doc-table tbody tr').forEach((tr) => {
      tr.style.display = tr.textContent.toLowerCase().includes(q) ? '' : 'none';
    });
  });

  const deptOptions = (selectedId) =>
    `<option value="">-- Unassigned --</option>` +
    departments
      .map(
        (dept) =>
          `<option value="${escapeHtml(dept.id)}" ${String(dept.id) === String(selectedId || '') ? 'selected' : ''}>${escapeHtml(dept.name)}</option>`
      )
      .join('');

  const openDoctorForm = (existing = null) => {
    const modeHtml = existing
      ? `<div class="portal-field portal-field-full"><label>Physician Account</label><input type="text" value="${escapeHtml(`${existing.user?.name || existing.name} (${existing.user?.email || ''})`)} " readonly /></div>`
      : `
        <div class="portal-field portal-field-full">
          <label for="df-user-mode">Doctor Account Source</label>
          <select id="df-user-mode">
            ${unlinkedDoctorUsers.length ? `<option value="existing">Link Existing Active DOCTOR User (${unlinkedDoctorUsers.length} unlinked)</option>` : ''}
            <option value="new">Create New DOCTOR User + Profile</option>
          </select>
        </div>
        ${
          unlinkedDoctorUsers.length
            ? `<div class="portal-field portal-field-full" id="df-existing-wrap">
                <label for="df-userid">Select DOCTOR User</label>
                <select id="df-userid">${unlinkedDoctorUsers.map((u) => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.name)} (${escapeHtml(u.email)})</option>`).join('')}</select>
               </div>`
            : ''
        }
        <div id="df-new-user-fields" class="portal-form-grid portal-field-full" style="${unlinkedDoctorUsers.length ? 'display:none;' : ''}">
          <div class="portal-field"><label for="df-uname">Full Name</label><input id="df-uname" placeholder="Dr. Jane Smith" /></div>
          <div class="portal-field"><label for="df-uemail">Email Address</label><input id="df-uemail" type="email" placeholder="dr.jane@medassist.clinic" /></div>
          <div class="portal-field"><label for="df-uphone">Phone</label><input id="df-uphone" type="tel" placeholder="+91 98765 00001" /></div>
          <div class="portal-field"><label for="df-upass">Initial Password</label><input id="df-upass" type="password" minlength="8" placeholder="Min 8 chars" /></div>
        </div>
      `;

    openAdminModal({
      title: existing ? `Edit Doctor: ${existing.user?.name || existing.name}` : 'Add Doctor Profile',
      subtitle: 'Configure clinical department, specialization, and consultation fee',
      bodyHtml: `
        <form id="doc-modal-form" class="portal-form-grid">
          ${modeHtml}
          <div class="portal-field">
            <label for="df-dept">Department</label>
            <select id="df-dept">${deptOptions(existing?.departmentId)}</select>
          </div>
          <div class="portal-field">
            <label for="df-spec">Specialization</label>
            <input id="df-spec" required value="${escapeHtml(existing?.specialization || '')}" placeholder="e.g. Interventional Cardiology" />
          </div>
          <div class="portal-field">
            <label for="df-qual">Qualification</label>
            <input id="df-qual" value="${escapeHtml(existing?.qualification || '')}" placeholder="MD, MBBS" />
          </div>
          <div class="portal-field">
            <label for="df-exp">Years of Experience</label>
            <input id="df-exp" type="number" min="0" max="80" value="${Number(existing?.experienceYears || 0)}" />
          </div>
          <div class="portal-field">
            <label for="df-fee">Consultation Fee ($)</label>
            <input id="df-fee" type="number" min="0" step="1" value="${Number(existing?.consultationFee || 100)}" />
          </div>
          <div class="portal-field">
            <label for="df-lic">License Number</label>
            <input id="df-lic" value="${escapeHtml(existing?.licenseNumber || '')}" placeholder="MD-102938" />
          </div>
          <div class="portal-field">
            <label for="df-langs">Languages (comma separated)</label>
            <input id="df-langs" value="${escapeHtml((existing?.languages || ['English']).join(', '))}" />
          </div>
          <div class="portal-field">
            <label for="df-avail">Availability</label>
            <select id="df-avail">
              <option value="true" ${existing?.isAvailable !== false ? 'selected' : ''}>Available</option>
              <option value="false" ${existing?.isAvailable === false ? 'selected' : ''}>Unavailable</option>
            </select>
          </div>
          <div class="portal-field portal-field-full">
            <label for="df-bio">Clinical Bio</label>
            <textarea id="df-bio" rows="2">${escapeHtml(existing?.bio || '')}</textarea>
          </div>
          <div class="portal-field-full" style="display:flex;justify-content:flex-end;">
            <button type="submit" class="btn btn-primary" style="padding:9px 18px;font-size:0.86rem;">${existing ? 'Save Doctor Profile' : 'Create Doctor Profile'}</button>
          </div>
        </form>
      `
    });

    const modeSelect = document.getElementById('df-user-mode');
    modeSelect?.addEventListener('change', () => {
      const isNew = modeSelect.value === 'new';
      const ex = document.getElementById('df-existing-wrap');
      const nw = document.getElementById('df-new-user-fields');
      if (ex) ex.style.display = isNew ? 'none' : '';
      if (nw) nw.style.display = isNew ? 'grid' : 'none';
    });

    document.getElementById('doc-modal-form')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const payload = {
        departmentId: document.getElementById('df-dept').value || null,
        specialization: document.getElementById('df-spec').value.trim(),
        qualification: document.getElementById('df-qual').value.trim(),
        experienceYears: Number(document.getElementById('df-exp').value || 0),
        consultationFee: Number(document.getElementById('df-fee').value || 0),
        licenseNumber: document.getElementById('df-lic').value.trim(),
        languages: document.getElementById('df-langs').value.trim(),
        bio: document.getElementById('df-bio').value.trim(),
        isAvailable: document.getElementById('df-avail').value === 'true'
      };

      if (!existing) {
        const mode = modeSelect?.value || 'new';
        if (mode === 'existing') {
          payload.userId = document.getElementById('df-userid')?.value;
        } else {
          payload.name = document.getElementById('df-uname').value.trim();
          payload.email = document.getElementById('df-uemail').value.trim();
          payload.phone = document.getElementById('df-uphone').value.trim() || undefined;
          payload.password = document.getElementById('df-upass').value;
        }
      }

      const r = await apiRequest(existing ? `/doctors/${existing.id}` : '/doctors', {
        method: existing ? 'PUT' : 'POST',
        body: JSON.stringify(payload)
      });
      if (r.ok) {
        closeAdminModal();
        window.showToast?.(r.message || 'Doctor saved.', 'success');
        renderAdminDoctorsPage(outlet);
      } else {
        window.showToast?.(r.message || 'Failed to save doctor.', 'error');
      }
    });
  };

  document.getElementById('doc-new-btn')?.addEventListener('click', () => openDoctorForm(null));
  outlet.querySelectorAll('[data-doc-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = doctors.find((d) => String(d.id) === btn.dataset.docEdit);
      if (target) openDoctorForm(target);
    });
  });
  outlet.querySelectorAll('[data-doc-toggle]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const r = await apiRequest(`/doctors/${btn.dataset.docToggle}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isAvailable: btn.dataset.next === 'true' })
      });
      if (r.ok) {
        window.showToast?.(r.message || 'Doctor status updated.', 'success');
        renderAdminDoctorsPage(outlet);
      } else {
        window.showToast?.(r.message || 'Failed to update doctor.', 'error');
      }
    });
  });
}

// ==================================================
// 3. SERVICES MANAGEMENT (/admin/services)
// ==================================================
export async function renderAdminServicesPage(outlet) {
  renderLoading(outlet, 'Services Management');
  const [svcRes, deptRes] = await Promise.all([
    apiRequest('/services?includeInactive=true', { method: 'GET' }),
    apiRequest('/departments?includeInactive=true', { method: 'GET' })
  ]);
  const services = Array.isArray(svcRes.data) ? svcRes.data : [];
  const departments = Array.isArray(deptRes.data) ? deptRes.data : [];

  outlet.innerHTML = `
    <div class="portal-toolbar">
      <input type="search" class="portal-search-input" id="svc-search-input" placeholder="Search clinical services..." />
      <div style="display:flex;gap:10px;flex-wrap:wrap;">
        <button type="button" class="portal-btn-secondary" id="svc-refresh-btn">Refresh</button>
        <button type="button" class="btn btn-primary" id="svc-new-btn" style="padding:9px 16px;font-size:0.85rem;">+ New Service</button>
      </div>
    </div>

    <div class="portal-panel">
      <div class="portal-panel-header">
        <div>
          <div class="portal-panel-title">Clinic Services &amp; Pricing</div>
          <div class="portal-panel-sub">Consultations, diagnostic tests, durations, and billed prices</div>
        </div>
        <span class="portal-status-pill info">${services.length} Service${services.length === 1 ? '' : 's'}</span>
      </div>
      ${
        services.length === 0
          ? `<div class="portal-state-box"><div class="portal-state-title">No Clinic Services Defined</div><p class="portal-state-desc">Add consultation or diagnostic services with standard durations and pricing.</p></div>`
          : `<div class="portal-table-wrap">
              <table class="portal-table" id="svc-table">
                <thead><tr><th>Service</th><th>Department</th><th>Duration</th><th>Price</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  ${services
                    .map(
                      (s) => `
                    <tr>
                      <td><strong>${escapeHtml(s.name)}</strong><div class="portal-page-sub">${escapeHtml(s.description || '')}</div></td>
                      <td>${escapeHtml(s.department?.name || 'General')}</td>
                      <td>${Number(s.duration || 30)} min</td>
                      <td>$${Number(s.price || 0).toFixed(2)}</td>
                      <td><span class="portal-status-pill ${s.isActive ? 'success' : 'danger'}">${s.isActive ? 'Active' : 'Inactive'}</span></td>
                      <td>
                        <div style="display:flex;gap:6px;">
                          <button type="button" class="portal-btn-sm" data-svc-edit="${escapeHtml(s.id)}">Edit</button>
                          <button type="button" class="portal-btn-sm ${s.isActive ? 'danger' : 'success'}" data-svc-toggle="${escapeHtml(s.id)}" data-next="${!s.isActive}">${s.isActive ? 'Disable' : 'Activate'}</button>
                        </div>
                      </td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`
      }
    </div>
  `;

  document.getElementById('svc-refresh-btn')?.addEventListener('click', () => renderAdminServicesPage(outlet));
  document.getElementById('svc-search-input')?.addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    document.querySelectorAll('#svc-table tbody tr').forEach((tr) => {
      tr.style.display = tr.textContent.toLowerCase().includes(q) ? '' : 'none';
    });
  });

  const openSvcForm = (existing = null) => {
    const deptOpts =
      `<option value="">General Clinic</option>` +
      departments
        .map(
          (d) =>
            `<option value="${escapeHtml(d.id)}" ${String(d.id) === String(existing?.department?._id || existing?.department || '') ? 'selected' : ''}>${escapeHtml(d.name)}</option>`
        )
        .join('');

    openAdminModal({
      title: existing ? `Edit Service: ${existing.name}` : 'Create Clinic Service',
      bodyHtml: `
        <form id="svc-modal-form" class="portal-form-grid">
          <div class="portal-field"><label for="sf-name">Service Name</label><input id="sf-name" required value="${escapeHtml(existing?.name || '')}" placeholder="e.g. Cardiac Consultation" /></div>
          <div class="portal-field"><label for="sf-dept">Department</label><select id="sf-dept">${deptOpts}</select></div>
          <div class="portal-field"><label for="sf-price">Price ($)</label><input id="sf-price" type="number" min="0" step="0.01" required value="${Number(existing?.price ?? 50)}" /></div>
          <div class="portal-field"><label for="sf-dur">Duration (min)</label><input id="sf-dur" type="number" min="5" max="480" required value="${Number(existing?.duration ?? 30)}" /></div>
          <div class="portal-field portal-field-full"><label for="sf-desc">Description</label><textarea id="sf-desc" rows="2">${escapeHtml(existing?.description || '')}</textarea></div>
          <div class="portal-field-full" style="display:flex;justify-content:flex-end;">
            <button type="submit" class="btn btn-primary" style="padding:9px 18px;font-size:0.86rem;">${existing ? 'Update Service' : 'Create Service'}</button>
          </div>
        </form>
      `
    });

    document.getElementById('svc-modal-form')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const payload = {
        name: document.getElementById('sf-name').value.trim(),
        departmentId: document.getElementById('sf-dept').value || null,
        price: Number(document.getElementById('sf-price').value),
        duration: Number(document.getElementById('sf-dur').value),
        description: document.getElementById('sf-desc').value.trim()
      };
      const r = await apiRequest(existing ? `/services/${existing.id}` : '/services', {
        method: existing ? 'PUT' : 'POST',
        body: JSON.stringify(payload)
      });
      if (r.ok) {
        closeAdminModal();
        window.showToast?.(r.message || 'Service saved.', 'success');
        renderAdminServicesPage(outlet);
      } else {
        window.showToast?.(r.message || 'Failed to save service.', 'error');
      }
    });
  };

  document.getElementById('svc-new-btn')?.addEventListener('click', () => openSvcForm(null));
  outlet.querySelectorAll('[data-svc-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = services.find((s) => String(s.id) === btn.dataset.svcEdit);
      if (target) openSvcForm(target);
    });
  });
  outlet.querySelectorAll('[data-svc-toggle]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const r = await apiRequest(`/services/${btn.dataset.svcToggle}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: btn.dataset.next === 'true' })
      });
      if (r.ok) {
        window.showToast?.(r.message || 'Service status updated.', 'success');
        renderAdminServicesPage(outlet);
      } else {
        window.showToast?.(r.message || 'Failed to update status.', 'error');
      }
    });
  });
}

// ==================================================
// 4. DOCTOR SCHEDULES & SLOT ENGINE (/admin/schedules)
// ==================================================
export async function renderAdminSchedulesPage(outlet) {
  renderLoading(outlet, 'Doctor Schedules');
  const [schRes, docRes] = await Promise.all([
    apiRequest('/schedules', { method: 'GET' }),
    apiRequest('/doctors?includeUnavailable=true', { method: 'GET' })
  ]);
  const schedules = Array.isArray(schRes.data) ? schRes.data : [];
  const doctors = Array.isArray(docRes.data) ? docRes.data : [];

  outlet.innerHTML = `
    <div class="portal-toolbar">
      <input type="search" class="portal-search-input" id="sch-search-input" placeholder="Filter by doctor or weekday..." />
      <div style="display:flex;gap:10px;flex-wrap:wrap;">
        <button type="button" class="portal-btn-secondary" id="sch-preview-btn">Preview Slots</button>
        <button type="button" class="btn btn-primary" id="sch-new-btn" style="padding:9px 16px;font-size:0.85rem;">+ Configure Schedule</button>
      </div>
    </div>

    <div class="portal-panel">
      <div class="portal-panel-header">
        <div>
          <div class="portal-panel-title">Weekly Doctor Shifts &amp; Slot Durations</div>
          <div class="portal-panel-sub">Working hours, breaks, and per-day availability powering live booking slots</div>
        </div>
        <span class="portal-status-pill info">${schedules.length} Rule${schedules.length === 1 ? '' : 's'}</span>
      </div>
      ${
        schedules.length === 0
          ? `<div class="portal-state-box"><div class="portal-state-title">No Custom Doctor Schedules Configured</div><p class="portal-state-desc">Configure weekday hours and breaks per physician. Doctors without custom rules fall back to Clinic Settings hours.</p></div>`
          : `<div class="portal-table-wrap">
              <table class="portal-table" id="sch-table">
                <thead><tr><th>Doctor</th><th>Day</th><th>Hours</th><th>Break</th><th>Slot</th><th>Available</th><th>Actions</th></tr></thead>
                <tbody>
                  ${schedules
                    .map(
                      (s) => `
                    <tr>
                      <td><strong>${escapeHtml(s.doctor?.user?.name || 'Doctor')}</strong><div class="portal-page-sub">${escapeHtml(s.doctor?.department?.name || '')}</div></td>
                      <td>${escapeHtml(s.dayOfWeek)}</td>
                      <td>${escapeHtml(s.startTime)} – ${escapeHtml(s.endTime)}</td>
                      <td>${s.breakStartTime && s.breakEndTime ? `${escapeHtml(s.breakStartTime)} – ${escapeHtml(s.breakEndTime)}` : 'None'}</td>
                      <td>${Number(s.slotDuration || 30)} min</td>
                      <td><span class="portal-status-pill ${s.isAvailable ? 'success' : 'danger'}">${s.isAvailable ? 'Yes' : 'Off Day'}</span></td>
                      <td>
                        <div style="display:flex;gap:6px;">
                          <button type="button" class="portal-btn-sm" data-sch-edit="${escapeHtml(s.id)}">Edit</button>
                          <button type="button" class="portal-btn-sm danger" data-sch-del="${escapeHtml(s.id)}">Delete</button>
                        </div>
                      </td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`
      }
    </div>
  `;

  document.getElementById('sch-search-input')?.addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    document.querySelectorAll('#sch-table tbody tr').forEach((tr) => {
      tr.style.display = tr.textContent.toLowerCase().includes(q) ? '' : 'none';
    });
  });

  const openScheduleModal = (existing = null) => {
    const docOpts = doctors
      .map(
        (d) =>
          `<option value="${escapeHtml(d.id)}" ${String(d.id) === String(existing?.doctor?._id || existing?.doctor || '') ? 'selected' : ''}>${escapeHtml(d.user?.name || d.name)} (${escapeHtml(d.specialization || '')})</option>`
      )
      .join('');
    const dayOpts = DAYS_OF_WEEK.map(
      (day) => `<option value="${day}" ${day === existing?.dayOfWeek ? 'selected' : ''}>${day}</option>`
    ).join('');

    openAdminModal({
      title: existing ? 'Update Doctor Schedule Rule' : 'Configure Doctor Day Schedule',
      subtitle: 'Same-doctor same-weekday rules update cleanly without duplicates',
      bodyHtml: `
        <form id="sch-modal-form" class="portal-form-grid">
          <div class="portal-field"><label for="sc-doc">Doctor</label><select id="sc-doc" required>${docOpts}</select></div>
          <div class="portal-field"><label for="sc-day">Day of Week</label><select id="sc-day" required>${dayOpts}</select></div>
          <div class="portal-field"><label for="sc-start">Shift Start (HH:MM)</label><input id="sc-start" type="time" required value="${escapeHtml(existing?.startTime || '09:00')}" /></div>
          <div class="portal-field"><label for="sc-end">Shift End (HH:MM)</label><input id="sc-end" type="time" required value="${escapeHtml(existing?.endTime || '17:00')}" /></div>
          <div class="portal-field"><label for="sc-bstart">Break Start (Optional)</label><input id="sc-bstart" type="time" value="${escapeHtml(existing?.breakStartTime || '')}" /></div>
          <div class="portal-field"><label for="sc-bend">Break End (Optional)</label><input id="sc-bend" type="time" value="${escapeHtml(existing?.breakEndTime || '')}" /></div>
          <div class="portal-field"><label for="sc-dur">Slot Duration (min)</label><input id="sc-dur" type="number" min="10" max="120" required value="${Number(existing?.slotDuration || 30)}" /></div>
          <div class="portal-field"><label for="sc-avail">Duty Status</label><select id="sc-avail"><option value="true" ${existing?.isAvailable !== false ? 'selected' : ''}>Available</option><option value="false" ${existing?.isAvailable === false ? 'selected' : ''}>Leave / Off Day</option></select></div>
          <div class="portal-field-full" style="display:flex;justify-content:flex-end;">
            <button type="submit" class="btn btn-primary" style="padding:9px 18px;font-size:0.86rem;">Save Schedule</button>
          </div>
        </form>
      `
    });

    document.getElementById('sch-modal-form')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const payload = {
        doctorId: document.getElementById('sc-doc').value,
        dayOfWeek: document.getElementById('sc-day').value,
        startTime: document.getElementById('sc-start').value,
        endTime: document.getElementById('sc-end').value,
        breakStartTime: document.getElementById('sc-bstart').value || '',
        breakEndTime: document.getElementById('sc-bend').value || '',
        slotDuration: Number(document.getElementById('sc-dur').value || 30),
        isAvailable: document.getElementById('sc-avail').value === 'true'
      };
      const r = await apiRequest('/schedules', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      if (r.ok) {
        closeAdminModal();
        window.showToast?.(r.message || 'Schedule saved.', 'success');
        renderAdminSchedulesPage(outlet);
      } else {
        window.showToast?.(r.message || 'Invalid schedule rule.', 'error');
      }
    });
  };

  document.getElementById('sch-new-btn')?.addEventListener('click', () => {
    if (!doctors.length) {
      window.showToast?.('Create at least one Doctor Profile first.', 'error');
      return;
    }
    openScheduleModal(null);
  });

  outlet.querySelectorAll('[data-sch-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = schedules.find((s) => String(s.id) === btn.dataset.schEdit);
      if (target) openScheduleModal(target);
    });
  });

  outlet.querySelectorAll('[data-sch-del]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const r = await apiRequest(`/schedules/${btn.dataset.schDel}`, { method: 'DELETE' });
      if (r.ok) {
        window.showToast?.('Schedule rule deleted.', 'success');
        renderAdminSchedulesPage(outlet);
      } else {
        window.showToast?.(r.message || 'Delete failed.', 'error');
      }
    });
  });

  document.getElementById('sch-preview-btn')?.addEventListener('click', async () => {
    if (!doctors.length) return;
    const today = new Date().toISOString().slice(0, 10);
    openAdminModal({
      title: 'Live Slot Engine Preview',
      subtitle: 'Computed in real time from DoctorSchedule, ClinicSettings, and active Appointments',
      bodyHtml: `
        <div class="portal-form-grid">
          <div class="portal-field"><label for="pv-doc">Doctor</label><select id="pv-doc">${doctors.map((d) => `<option value="${escapeHtml(d.id)}">${escapeHtml(d.user?.name || d.name)}</option>`).join('')}</select></div>
          <div class="portal-field"><label for="pv-date">Date</label><input id="pv-date" type="date" min="${today}" value="${today}" /></div>
          <div class="portal-field-full" id="pv-results" style="display:flex;flex-wrap:wrap;gap:8px;padding-top:6px;">Loading slots...</div>
        </div>
      `
    });
    const loadPreview = async () => {
      const docId = document.getElementById('pv-doc').value;
      const date = document.getElementById('pv-date').value;
      const box = document.getElementById('pv-results');
      const r = await apiRequest(`/appointments/slots?doctorId=${encodeURIComponent(docId)}&date=${encodeURIComponent(date)}`, { method: 'GET' });
      const slots = r.data?.slots || [];
      box.innerHTML = slots.length
        ? slots.map((s) => `<span class="portal-status-pill ${s.available ? 'success' : 'danger'}">${escapeHtml(s.startTime)}–${escapeHtml(s.endTime)} (${s.available ? 'Free' : escapeHtml(s.reason || 'Busy')})</span>`).join('')
        : `<span class="portal-page-sub">${escapeHtml(r.data?.reason || r.message || 'No slots available')}</span>`;
    };
    document.getElementById('pv-doc')?.addEventListener('change', loadPreview);
    document.getElementById('pv-date')?.addEventListener('change', loadPreview);
    loadPreview();
  });
}
