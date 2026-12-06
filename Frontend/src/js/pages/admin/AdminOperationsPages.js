// Admin Operations & Governance Pages: Patients, Appointments, Reports, Settings

import { API_BASE, apiRequest } from '../../core/api.js';
import { getRoleLabel } from '../../core/auth.js';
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
// 1. PATIENT MANAGEMENT (/admin/patients)
// ==================================================
export async function renderAdminPatientsPage(outlet) {
  renderLoading(outlet, 'Patient Management');
  let searchTerm = '';

  async function loadAndRender() {
    const q = searchTerm ? `?search=${encodeURIComponent(searchTerm)}&limit=50` : '?limit=50';
    const res = await apiRequest(`/patients${q}`, { method: 'GET' });
    const rows = Array.isArray(res.data?.items) ? res.data.items : [];

    outlet.innerHTML = `
      <div class="portal-toolbar">
        <div style="display:flex;gap:8px;flex:1;max-width:440px;">
          <input type="search" class="portal-search-input" id="adm-pat-search" value="${escapeHtml(searchTerm)}" placeholder="Search by name, email, phone, or Patient ID..." />
          <button type="button" class="portal-btn-secondary" id="adm-pat-search-btn">Search</button>
        </div>
        <button type="button" class="portal-btn-secondary" id="adm-pat-refresh">Refresh</button>
      </div>

      <div class="portal-panel">
        <div class="portal-panel-header">
          <div>
            <div class="portal-panel-title">Registered Patients</div>
            <div class="portal-panel-sub">Administrative patient profiles &amp; appointment histories (clinical records protected)</div>
          </div>
          <span class="portal-status-pill info">${rows.length} Patient${rows.length === 1 ? '' : 's'}</span>
        </div>
        ${
          rows.length === 0
            ? `<div class="portal-state-box"><div class="portal-state-title">No Patients Found</div><p class="portal-state-desc">No matching patient profiles found in MongoDB.</p></div>`
            : `<div class="portal-table-wrap">
                <table class="portal-table">
                  <thead><tr><th>Patient ID</th><th>Name</th><th>Email</th><th>Phone</th><th>Gender</th><th>Status</th><th>Actions</th></tr></thead>
                  <tbody>
                    ${rows
                      .map(
                        (p) => `
                      <tr>
                        <td><span class="portal-endpoint-tag">${escapeHtml(p.patientId || 'PENDING')}</span></td>
                        <td><strong>${escapeHtml(p.name)}</strong></td>
                        <td>${escapeHtml(p.email)}</td>
                        <td>${escapeHtml(p.phone || '—')}</td>
                        <td>${escapeHtml(p.gender || '—')}</td>
                        <td><span class="portal-status-pill ${p.isActive ? 'success' : 'danger'}">${p.isActive ? 'Active' : 'Inactive'}</span></td>
                        <td>
                          <div style="display:flex;gap:6px;flex-wrap:wrap;">
                            <button type="button" class="portal-btn-sm" data-pat-view="${escapeHtml(p.id)}">View</button>
                            <button type="button" class="portal-btn-sm" data-pat-edit="${escapeHtml(p.id)}">Edit Info</button>
                            <button type="button" class="portal-btn-sm ${p.isActive ? 'danger' : 'success'}" data-pat-toggle="${escapeHtml(p.id)}" data-next="${!p.isActive}">${p.isActive ? 'Deactivate' : 'Activate'}</button>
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

    document.getElementById('adm-pat-refresh')?.addEventListener('click', loadAndRender);
    document.getElementById('adm-pat-search-btn')?.addEventListener('click', () => {
      searchTerm = document.getElementById('adm-pat-search').value.trim();
      loadAndRender();
    });
    document.getElementById('adm-pat-search')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        searchTerm = e.target.value.trim();
        loadAndRender();
      }
    });

    outlet.querySelectorAll('[data-pat-view]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const r = await apiRequest(`/patients/${btn.dataset.patView}`, { method: 'GET' });
        if (!r.ok || !r.data) {
          window.showToast?.(r.message || 'Failed to load patient.', 'error');
          return;
        }
        const p = r.data;
        openAdminModal({
          title: `${p.name} (${p.patientId || 'No ID'})`,
          subtitle: `${p.email} · ${p.phone || 'No phone'}`,
          bodyHtml: `
            <div style="display:grid;gap:14px;">
              <div class="portal-form-grid">
                <div class="portal-revenue-box"><span>Gender</span><strong>${escapeHtml(p.gender || '—')}</strong></div>
                <div class="portal-revenue-box"><span>Blood Group</span><strong>${escapeHtml(p.bloodGroup || '—')}</strong></div>
                <div class="portal-revenue-box"><span>Date of Birth</span><strong>${p.dateOfBirth ? new Date(p.dateOfBirth).toLocaleDateString() : '—'}</strong></div>
                <div class="portal-revenue-box"><span>Account Status</span><strong>${p.isActive ? 'Active' : 'Inactive'}</strong></div>
              </div>
              <div class="portal-revenue-box"><span>Address</span><strong>${escapeHtml(p.address || 'Not provided')}</strong></div>
              <div>
                <div class="portal-panel-title" style="font-size:0.9rem;margin-bottom:8px;">Recent Appointments (${p.appointments?.length || 0})</div>
                ${
                  p.appointments?.length
                    ? p.appointments
                        .map(
                          (a) => `<div class="portal-activity-item"><div class="portal-activity-dot"></div><div><div class="portal-activity-text">${escapeHtml(a.doctorName)} · <strong>${escapeHtml(a.status)}</strong></div><div class="portal-activity-meta">${new Date(a.appointmentDate).toLocaleDateString()} ${escapeHtml(a.startTime)} ${a.reason ? `· ${escapeHtml(a.reason)}` : ''}</div></div></div>`
                        )
                        .join('')
                    : `<p class="portal-page-sub">No appointments recorded for this patient.</p>`
                }
              </div>
            </div>
          `
        });
      });
    });

    outlet.querySelectorAll('[data-pat-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = rows.find((x) => String(x.id) === btn.dataset.patEdit);
        if (!p) return;
        openAdminModal({
          title: `Edit Demographics: ${p.name}`,
          subtitle: 'Clinical medical history and allergies remain doctor-protected',
          bodyHtml: `
            <form id="adm-pat-edit-form" class="portal-form-grid">
              <div class="portal-field"><label for="pe-name">Full Name</label><input id="pe-name" required value="${escapeHtml(p.name)}" /></div>
              <div class="portal-field"><label for="pe-phone">Phone</label><input id="pe-phone" value="${escapeHtml(p.phone || '')}" /></div>
              <div class="portal-field"><label for="pe-dob">Date of Birth</label><input id="pe-dob" type="date" value="${p.dateOfBirth ? new Date(p.dateOfBirth).toISOString().slice(0, 10) : ''}" /></div>
              <div class="portal-field"><label for="pe-gender">Gender</label><select id="pe-gender"><option value="">--</option><option value="MALE" ${p.gender === 'MALE' ? 'selected' : ''}>Male</option><option value="FEMALE" ${p.gender === 'FEMALE' ? 'selected' : ''}>Female</option><option value="OTHER" ${p.gender === 'OTHER' ? 'selected' : ''}>Other</option><option value="PREFER_NOT_TO_SAY" ${p.gender === 'PREFER_NOT_TO_SAY' ? 'selected' : ''}>Prefer not to say</option></select></div>
              <div class="portal-field portal-field-full"><label for="pe-addr">Address</label><input id="pe-addr" value="${escapeHtml(p.address || '')}" /></div>
              <div class="portal-field-full" style="display:flex;justify-content:flex-end;">
                <button type="submit" class="btn btn-primary" style="padding:9px 18px;font-size:0.86rem;">Save Demographics</button>
              </div>
            </form>
          `
        });

        document.getElementById('adm-pat-edit-form')?.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const payload = {
            name: document.getElementById('pe-name').value.trim(),
            phone: document.getElementById('pe-phone').value.trim() || undefined,
            dateOfBirth: document.getElementById('pe-dob').value || null,
            gender: document.getElementById('pe-gender').value || null,
            address: document.getElementById('pe-addr').value.trim()
          };
          const r = await apiRequest(`/patients/${p.id}`, { method: 'PUT', body: JSON.stringify(payload) });
          if (r.ok) {
            closeAdminModal();
            window.showToast?.('Patient details updated.', 'success');
            loadAndRender();
          } else {
            window.showToast?.(r.message || 'Update failed.', 'error');
          }
        });
      });
    });

    outlet.querySelectorAll('[data-pat-toggle]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const r = await apiRequest(`/patients/${btn.dataset.patToggle}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ isActive: btn.dataset.next === 'true' })
        });
        if (r.ok) {
          window.showToast?.(r.message || 'Patient status updated.', 'success');
          loadAndRender();
        } else {
          window.showToast?.(r.message || 'Action failed.', 'error');
        }
      });
    });
  }

  await loadAndRender();
}

// ==================================================
// 2. APPOINTMENT MANAGEMENT (/admin/appointments)
// ==================================================
export async function renderAdminAppointmentsPage(outlet) {
  renderLoading(outlet, 'Appointment Management');
  let filterStatus = '';

  async function loadAndRender() {
    const q = filterStatus ? `?status=${encodeURIComponent(filterStatus)}` : '';
    const [aptRes, docRes, patRes, svcRes] = await Promise.all([
      apiRequest(`/appointments${q}`, { method: 'GET' }),
      apiRequest('/doctors?includeUnavailable=true', { method: 'GET' }),
      apiRequest('/patients?limit=100', { method: 'GET' }),
      apiRequest('/services', { method: 'GET' })
    ]);

    const rows = Array.isArray(aptRes.data?.items) ? aptRes.data.items : [];
    const doctors = Array.isArray(docRes.data) ? docRes.data : [];
    const patients = Array.isArray(patRes.data?.items) ? patRes.data.items : [];
    const services = Array.isArray(svcRes.data) ? svcRes.data : [];

    outlet.innerHTML = `
      <div class="portal-toolbar">
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
          <input type="search" class="portal-search-input" id="adm-apt-search" placeholder="Search patient, doctor, reason..." />
          <select id="adm-apt-status-filter" class="portal-filter-select">
            <option value="">All Statuses</option>
            ${['BOOKED', 'CONFIRMED', 'CHECKED_IN', 'IN_QUEUE', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'RESCHEDULED']
              .map((s) => `<option value="${s}" ${filterStatus === s ? 'selected' : ''}>${s}</option>`)
              .join('')}
          </select>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <button type="button" class="portal-btn-secondary" id="adm-apt-refresh">Refresh</button>
          <button type="button" class="btn btn-primary" id="adm-apt-book-btn" style="padding:9px 16px;font-size:0.85rem;">+ Book Appointment</button>
        </div>
      </div>

      <div class="portal-panel">
        <div class="portal-panel-header">
          <div>
            <div class="portal-panel-title">Clinic Appointments</div>
            <div class="portal-panel-sub">Shared live appointments across Admin, Receptionist, Doctor, and Patient portals</div>
          </div>
          <span class="portal-status-pill info">${rows.length} Appointment${rows.length === 1 ? '' : 's'}</span>
        </div>
        ${
          rows.length === 0
            ? `<div class="portal-state-box"><div class="portal-state-title">No Appointments Found</div><p class="portal-state-desc">Create an appointment using live doctor schedules or adjust filters.</p></div>`
            : `<div class="portal-table-wrap">
                <table class="portal-table" id="adm-apt-table">
                  <thead><tr><th>Patient</th><th>Doctor</th><th>Date &amp; Slot</th><th>Status</th><th>Actions</th></tr></thead>
                  <tbody>
                    ${rows
                      .map((a) => {
                        const tone =
                          a.status === 'COMPLETED' || a.status === 'CONFIRMED'
                            ? 'success'
                            : a.status === 'CANCELLED'
                            ? 'danger'
                            : a.status === 'CHECKED_IN' || a.status === 'IN_QUEUE'
                            ? 'warning'
                            : 'info';
                        const active = !['COMPLETED', 'CANCELLED', 'RESCHEDULED'].includes(a.status);
                        return `
                        <tr>
                          <td><strong>${escapeHtml(a.patient?.user?.name || 'Patient')}</strong><div class="portal-page-sub">${escapeHtml(a.patient?.patientId || a.patient?.user?.email || '')}</div></td>
                          <td><strong>${escapeHtml(a.doctor?.user?.name || 'Doctor')}</strong><div class="portal-page-sub">${escapeHtml(a.doctor?.department?.name || '')}</div></td>
                          <td>${new Date(a.appointmentDate).toLocaleDateString()} · ${escapeHtml(a.startTime)}–${escapeHtml(a.endTime)}${a.queueNumber ? ` <span class="portal-endpoint-tag">Q#${a.queueNumber}</span>` : ''}</td>
                          <td><span class="portal-status-pill ${tone}">${escapeHtml(a.status)}</span></td>
                          <td>
                            <div style="display:flex;gap:6px;flex-wrap:wrap;">
                              ${a.status === 'BOOKED' ? `<button type="button" class="portal-btn-sm success" data-apt-confirm="${escapeHtml(a.id)}">Confirm</button>` : ''}
                              ${active ? `<button type="button" class="portal-btn-sm" data-apt-resched="${escapeHtml(a.id)}">Reschedule</button>` : ''}
                              ${active ? `<button type="button" class="portal-btn-sm danger" data-apt-cancel="${escapeHtml(a.id)}">Cancel</button>` : ''}
                            </div>
                          </td>
                        </tr>`;
                      })
                      .join('')}
                  </tbody>
                </table>
              </div>`
        }
      </div>
    `;

    document.getElementById('adm-apt-refresh')?.addEventListener('click', loadAndRender);
    document.getElementById('adm-apt-status-filter')?.addEventListener('change', (e) => {
      filterStatus = e.target.value;
      loadAndRender();
    });
    document.getElementById('adm-apt-search')?.addEventListener('input', (e) => {
      const qVal = e.target.value.trim().toLowerCase();
      document.querySelectorAll('#adm-apt-table tbody tr').forEach((tr) => {
        tr.style.display = tr.textContent.toLowerCase().includes(qVal) ? '' : 'none';
      });
    });

    const wireSlotLoader = (docSelId, dateInputId, slotSelId, svcSelId) => {
      const load = async () => {
        const docId = document.getElementById(docSelId)?.value;
        const dt = document.getElementById(dateInputId)?.value;
        const svcId = svcSelId ? document.getElementById(svcSelId)?.value : '';
        const slotSel = document.getElementById(slotSelId);
        if (!docId || !dt || !slotSel) return;
        const r = await apiRequest(
          `/appointments/slots?doctorId=${encodeURIComponent(docId)}&date=${encodeURIComponent(dt)}${svcId ? `&serviceId=${encodeURIComponent(svcId)}` : ''}`,
          { method: 'GET' }
        );
        const free = (r.data?.slots || []).filter((s) => s.available);
        slotSel.innerHTML = free.length
          ? free.map((s) => `<option value="${escapeHtml(s.startTime)}">${escapeHtml(s.startTime)} – ${escapeHtml(s.endTime)}</option>`).join('')
          : `<option value="">${escapeHtml(r.data?.reason || 'No available slots')}</option>`;
      };
      document.getElementById(docSelId)?.addEventListener('change', load);
      document.getElementById(dateInputId)?.addEventListener('change', load);
      if (svcSelId) document.getElementById(svcSelId)?.addEventListener('change', load);
      load();
    };

    document.getElementById('adm-apt-book-btn')?.addEventListener('click', () => {
      if (!doctors.length || !patients.length) {
        window.showToast?.('Ensure at least one active doctor and patient exist first.', 'error');
        return;
      }
      const today = new Date().toISOString().slice(0, 10);
      openAdminModal({
        title: 'Book Clinic Appointment',
        subtitle: 'Validates live doctor schedule availability and prevents double booking',
        bodyHtml: `
          <form id="adm-book-form" class="portal-form-grid">
            <div class="portal-field"><label for="ab-pat">Patient</label><select id="ab-pat" required>${patients.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (${escapeHtml(p.patientId || p.email)})</option>`).join('')}</select></div>
            <div class="portal-field"><label for="ab-doc">Doctor</label><select id="ab-doc" required>${doctors.map((d) => `<option value="${escapeHtml(d.id)}">${escapeHtml(d.user?.name || d.name)} (${escapeHtml(d.department?.name || 'Clinic')})</option>`).join('')}</select></div>
            <div class="portal-field"><label for="ab-svc">Service (Optional)</label><select id="ab-svc"><option value="">Standard Consultation</option>${services.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)} (${s.duration}m · $${s.price})</option>`).join('')}</select></div>
            <div class="portal-field"><label for="ab-date">Date</label><input id="ab-date" type="date" min="${today}" value="${today}" required /></div>
            <div class="portal-field"><label for="ab-slot">Available Slot</label><select id="ab-slot" required><option value="">Loading...</option></select></div>
            <div class="portal-field"><label for="ab-reason">Reason</label><input id="ab-reason" placeholder="Consultation reason" /></div>
            <div class="portal-field-full" style="display:flex;justify-content:flex-end;">
              <button type="submit" class="btn btn-primary" style="padding:9px 18px;font-size:0.86rem;">Confirm Booking</button>
            </div>
          </form>
        `
      });
      wireSlotLoader('ab-doc', 'ab-date', 'ab-slot', 'ab-svc');
      document.getElementById('adm-book-form')?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const startTime = document.getElementById('ab-slot').value;
        if (!startTime) {
          window.showToast?.('Please choose an available slot.', 'error');
          return;
        }
        const r = await apiRequest('/appointments', {
          method: 'POST',
          body: JSON.stringify({
            patientId: document.getElementById('ab-pat').value,
            doctorId: document.getElementById('ab-doc').value,
            serviceId: document.getElementById('ab-svc').value || null,
            appointmentDate: document.getElementById('ab-date').value,
            startTime,
            reason: document.getElementById('ab-reason').value.trim()
          })
        });
        if (r.ok) {
          closeAdminModal();
          window.showToast?.('Appointment booked.', 'success');
          loadAndRender();
        } else {
          window.showToast?.(r.message || 'Booking conflict.', 'error');
        }
      });
    });

    outlet.querySelectorAll('[data-apt-confirm]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const r = await apiRequest(`/appointments/${btn.dataset.aptConfirm}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status: 'CONFIRMED' })
        });
        if (r.ok) {
          window.showToast?.('Appointment confirmed.', 'success');
          loadAndRender();
        } else {
          window.showToast?.(r.message || 'Failed.', 'error');
        }
      });
    });

    outlet.querySelectorAll('[data-apt-resched]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const apt = rows.find((a) => String(a.id) === btn.dataset.aptResched);
        if (!apt) return;
        const today = new Date().toISOString().slice(0, 10);
        openAdminModal({
          title: `Reschedule Visit (${apt.patient?.user?.name || 'Patient'})`,
          bodyHtml: `
            <form id="adm-resched-form" class="portal-form-grid">
              <div class="portal-field"><label for="rs-doc">Doctor</label><select id="rs-doc">${doctors.map((d) => `<option value="${escapeHtml(d.id)}" ${String(d.id) === String(apt.doctor?._id || '') ? 'selected' : ''}>${escapeHtml(d.user?.name || d.name)}</option>`).join('')}</select></div>
              <div class="portal-field"><label for="rs-date">New Date</label><input id="rs-date" type="date" min="${today}" value="${today}" required /></div>
              <div class="portal-field"><label for="rs-slot">Available Slot</label><select id="rs-slot" required></select></div>
              <div class="portal-field"><label for="rs-reason">Reason</label><input id="rs-reason" value="${escapeHtml(apt.reason || '')}" /></div>
              <div class="portal-field-full" style="display:flex;justify-content:flex-end;">
                <button type="submit" class="btn btn-primary" style="padding:9px 18px;font-size:0.86rem;">Save Reschedule</button>
              </div>
            </form>
          `
        });
        wireSlotLoader('rs-doc', 'rs-date', 'rs-slot', null);
        document.getElementById('adm-resched-form')?.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const startTime = document.getElementById('rs-slot').value;
          if (!startTime) {
            window.showToast?.('No available slot selected.', 'error');
            return;
          }
          const r = await apiRequest(`/appointments/${apt.id}/reschedule`, {
            method: 'PATCH',
            body: JSON.stringify({
              doctorId: document.getElementById('rs-doc').value,
              appointmentDate: document.getElementById('rs-date').value,
              startTime,
              reason: document.getElementById('rs-reason').value.trim()
            })
          });
          if (r.ok) {
            closeAdminModal();
            window.showToast?.('Appointment rescheduled.', 'success');
            loadAndRender();
          } else {
            window.showToast?.(r.message || 'Reschedule failed.', 'error');
          }
        });
      });
    });

    outlet.querySelectorAll('[data-apt-cancel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openAdminModal({
          title: 'Cancel Appointment',
          bodyHtml: `
            <form id="adm-cancel-form" style="display:grid;gap:14px;">
              <div class="portal-field"><label for="ac-reason">Cancellation Reason</label><textarea id="ac-reason" rows="2" required placeholder="Reason for cancellation"></textarea></div>
              <div style="display:flex;justify-content:flex-end;"><button type="submit" class="portal-btn-sm danger" style="padding:9px 18px;">Confirm Cancellation</button></div>
            </form>
          `
        });
        document.getElementById('adm-cancel-form')?.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const r = await apiRequest(`/appointments/${btn.dataset.aptCancel}/cancel`, {
            method: 'PATCH',
            body: JSON.stringify({ cancellationReason: document.getElementById('ac-reason').value.trim() })
          });
          if (r.ok) {
            closeAdminModal();
            window.showToast?.('Appointment cancelled.', 'success');
            loadAndRender();
          } else {
            window.showToast?.(r.message || 'Cancellation failed.', 'error');
          }
        });
      });
    });
  }

  await loadAndRender();
}

// ==================================================
// 3. REPORTS & ANALYTICS (/admin/reports)
// ==================================================
export async function renderAdminReportsPage(outlet) {
  renderLoading(outlet, 'Reports & Analytics');
  const res = await apiRequest('/reports', { method: 'GET' });
  const data = res.data || {};
  const s = data.summary || {};
  const items = Array.isArray(data.items) ? data.items : [];
  const docLoad = Array.isArray(data.doctorWorkload) ? data.doctorWorkload : [];
  const deptPerf = Array.isArray(data.departmentPerformance) ? data.departmentPerformance : [];

  outlet.innerHTML = `
    <div class="portal-toolbar">
      <div><span class="portal-status-pill info">Live MongoDB Aggregations</span></div>
      <div style="display:flex;gap:10px;">
        <button type="button" class="portal-btn-secondary" id="rep-refresh-btn">Refresh</button>
        <a class="btn btn-primary" href="${API_BASE}/reports/export" target="_blank" rel="noopener" style="padding:9px 16px;font-size:0.85rem;text-decoration:none;">Export CSV Report</a>
      </div>
    </div>

    <div class="portal-kpi-grid">
      <div class="portal-kpi-card"><div class="portal-kpi-label">Total Patients</div><div class="portal-kpi-value">${Number(s.totalPatients || 0)}</div><div class="portal-kpi-hint">This month: +${Number(s.newPatientsThisMonth || 0)}</div></div>
      <div class="portal-kpi-card"><div class="portal-kpi-label">Appointments</div><div class="portal-kpi-value">${Number(s.totalAppointments || 0)}</div><div class="portal-kpi-hint">Today: ${Number(s.todaysAppointments || 0)} · Month: ${Number(s.monthAppointments || 0)}</div></div>
      <div class="portal-kpi-card"><div class="portal-kpi-label">Collected Revenue</div><div class="portal-kpi-value">$${Number(s.totalCollected || 0).toFixed(2)}</div><div class="portal-kpi-hint">Billed: $${Number(s.totalBilled || 0).toFixed(2)}</div></div>
      <div class="portal-kpi-card"><div class="portal-kpi-label">Outstanding Balance</div><div class="portal-kpi-value">$${Number(s.outstandingAmount || 0).toFixed(2)}</div><div class="portal-kpi-hint">${Number(s.unpaidInvoicesCount || 0)} unpaid invoices</div></div>
    </div>

    <div class="portal-panel" style="margin-bottom:20px;">
      <div class="portal-panel-header"><div class="portal-panel-title">Clinic Summary Metrics</div></div>
      <div class="portal-table-wrap">
        <table class="portal-table">
          <thead><tr><th>Metric</th><th>Category</th><th>Value</th></tr></thead>
          <tbody>${items.map((r) => `<tr><td><strong>${escapeHtml(r.metric)}</strong></td><td>${escapeHtml(r.category)}</td><td>${escapeHtml(r.value)}</td></tr>`).join('')}</tbody>
        </table>
      </div>
    </div>

    <div class="portal-split-grid">
      <section class="portal-panel">
        <div class="portal-panel-header"><div class="portal-panel-title">Doctor Workload</div></div>
        ${docLoad.length ? `<div class="portal-table-wrap"><table class="portal-table"><thead><tr><th>Doctor</th><th>Total</th><th>Completed</th><th>Cancelled</th></tr></thead><tbody>${docLoad.map((d) => `<tr><td><strong>${escapeHtml(d.doctorName)}</strong></td><td>${d.total}</td><td>${d.completed}</td><td>${d.cancelled}</td></tr>`).join('')}</tbody></table></div>` : `<div class="portal-state-box"><p class="portal-state-desc">No appointment workload recorded yet.</p></div>`}
      </section>
      <section class="portal-panel">
        <div class="portal-panel-header"><div class="portal-panel-title">Department Performance</div></div>
        ${deptPerf.length ? `<div class="portal-table-wrap"><table class="portal-table"><thead><tr><th>Department</th><th>Doctors</th><th>Appointments</th></tr></thead><tbody>${deptPerf.map((d) => `<tr><td><strong>${escapeHtml(d.departmentName)}</strong></td><td>${d.doctorCount}</td><td>${d.appointmentCount}</td></tr>`).join('')}</tbody></table></div>` : `<div class="portal-state-box"><p class="portal-state-desc">No department metrics available yet.</p></div>`}
      </section>
    </div>
  `;

  document.getElementById('rep-refresh-btn')?.addEventListener('click', () => renderAdminReportsPage(outlet));
}

// ==================================================
// 4. CLINIC SETTINGS (/admin/settings)
// ==================================================
export async function renderAdminSettingsPage(outlet, user) {
  renderLoading(outlet, 'Clinic Settings');
  const res = await apiRequest('/settings', { method: 'GET' });
  const s = res.data || {};
  const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
  const activeDays = new Set(s.workingHours?.workingDays || ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY']);

  outlet.innerHTML = `
    <div class="portal-split-grid">
      <section class="portal-panel">
        <div class="portal-panel-header">
          <div>
            <div class="portal-panel-title">Clinic Configuration &amp; Rules</div>
            <div class="portal-panel-sub">Persisted in MongoDB ClinicSettings collection</div>
          </div>
          <span class="portal-status-pill success">Persisted</span>
        </div>
        <form class="portal-panel-body portal-form-grid" id="clinic-settings-form">
          <div class="portal-field"><label for="cs-name">Clinic Name</label><input id="cs-name" required value="${escapeHtml(s.clinicName || 'MedAssist Medical Center')}" /></div>
          <div class="portal-field"><label for="cs-phone">Clinic Phone</label><input id="cs-phone" value="${escapeHtml(s.phone || '')}" /></div>
          <div class="portal-field"><label for="cs-email">Contact Email</label><input id="cs-email" type="email" value="${escapeHtml(s.email || '')}" /></div>
          <div class="portal-field"><label for="cs-address">Address</label><input id="cs-address" value="${escapeHtml(s.address || '')}" /></div>
          <div class="portal-field"><label for="cs-start">Default Open Time</label><input id="cs-start" type="time" value="${escapeHtml(s.workingHours?.startTime || '09:00')}" /></div>
          <div class="portal-field"><label for="cs-end">Default Close Time</label><input id="cs-end" type="time" value="${escapeHtml(s.workingHours?.endTime || '18:00')}" /></div>
          <div class="portal-field"><label for="cs-slot">Default Slot Duration (min)</label><input id="cs-slot" type="number" min="10" max="120" value="${Number(s.workingHours?.defaultSlotDurationMinutes || 30)}" /></div>
          <div class="portal-field"><label for="cs-adv">Max Advance Booking (days)</label><input id="cs-adv" type="number" min="1" max="180" value="${Number(s.appointmentRules?.maxAdvanceBookingDays || 30)}" /></div>
          <div class="portal-field portal-field-full">
            <label>Clinic Working Days</label>
            <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:4px;">
              ${DAYS_OF_WEEK.map(
                (day) => `<label style="display:inline-flex;align-items:center;gap:6px;margin:0;cursor:pointer;"><input type="checkbox" class="cs-day-cb" value="${day}" ${activeDays.has(day) ? 'checked' : ''} style="width:auto;" /><span>${day.slice(0, 3)}</span></label>`
              ).join('')}
            </div>
          </div>
          <div class="portal-field portal-field-full" style="display:flex;gap:18px;flex-wrap:wrap;">
            <label style="display:inline-flex;align-items:center;gap:8px;margin:0;cursor:pointer;"><input type="checkbox" id="cs-email-notif" ${s.notificationPreferences?.sendEmailNotifications !== false ? 'checked' : ''} style="width:auto;" /><span>Send Brevo Email Notifications</span></label>
            <label style="display:inline-flex;align-items:center;gap:8px;margin:0;cursor:pointer;"><input type="checkbox" id="cs-rem-notif" ${s.notificationPreferences?.sendAppointmentReminders !== false ? 'checked' : ''} style="width:auto;" /><span>Enable Appointment Reminders</span></label>
          </div>
          <div class="portal-field-full" style="display:flex;justify-content:flex-end;">
            <button type="submit" class="btn btn-primary" id="cs-save-btn" style="padding:10px 20px;font-size:0.88rem;">Save Clinic Settings</button>
          </div>
        </form>
      </section>

      <section class="portal-panel">
        <div class="portal-panel-header">
          <div>
            <div class="portal-panel-title">Administrator Account &amp; Theme</div>
            <div class="portal-panel-sub">Verified via /api/auth/me</div>
          </div>
          <span class="portal-status-pill success">Active Session</span>
        </div>
        <div class="portal-panel-body" style="display:grid;gap:12px;">
          <div class="portal-revenue-box"><span>Full Name</span><strong>${escapeHtml(user?.name || 'Admin')}</strong></div>
          <div class="portal-revenue-box"><span>Email Address</span><strong>${escapeHtml(user?.email || '—')}</strong></div>
          <div class="portal-revenue-box"><span>Assigned Role</span><strong>${escapeHtml(getRoleLabel(user?.role))}</strong></div>
          <div class="portal-revenue-box"><span>Current Theme</span><strong id="settings-theme-label">${escapeHtml(currentTheme)}</strong></div>
        </div>
      </section>
    </div>
  `;

  document.getElementById('clinic-settings-form')?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const btn = document.getElementById('cs-save-btn');
    btn.disabled = true;
    const workingDays = [...document.querySelectorAll('.cs-day-cb:checked')].map((cb) => cb.value);
    const payload = {
      clinicName: document.getElementById('cs-name').value.trim(),
      phone: document.getElementById('cs-phone').value.trim(),
      email: document.getElementById('cs-email').value.trim(),
      address: document.getElementById('cs-address').value.trim(),
      workingHours: {
        startTime: document.getElementById('cs-start').value,
        endTime: document.getElementById('cs-end').value,
        defaultSlotDurationMinutes: Number(document.getElementById('cs-slot').value || 30),
        workingDays: workingDays.length ? workingDays : ['MONDAY']
      },
      appointmentRules: {
        maxAdvanceBookingDays: Number(document.getElementById('cs-adv').value || 30)
      },
      notificationPreferences: {
        sendEmailNotifications: document.getElementById('cs-email-notif').checked,
        sendAppointmentReminders: document.getElementById('cs-rem-notif').checked
      }
    };
    const saveRes = await apiRequest('/settings', { method: 'PUT', body: JSON.stringify(payload) });
    btn.disabled = false;
    if (saveRes.ok) {
      window.showToast?.('Clinic settings saved to MongoDB.', 'success');
    } else {
      window.showToast?.(saveRes.message || 'Failed to save settings.', 'error');
    }
  });
}
