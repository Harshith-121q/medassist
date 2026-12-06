// Receptionist Front-Desk Operations Pages:
// Walk-in Registration, Patient Search, Booking, Reschedule/Cancel, Queue & Check-In, Billing

import { apiRequest } from '../../core/api.js';
import { navigate } from '../../core/router.js';
import { escapeHtml } from '../../layouts/portalShell.js';
import { openAdminModal, closeAdminModal } from '../admin/adminModal.js';
import { renderStaffBillingWorkspace } from '../shared/BillingViews.js';

function renderLoading(outlet, title) {
  outlet.innerHTML = `
    <div class="portal-panel" style="padding: 32px; text-align: center;">
      <div class="portal-spinner"></div>
      <div class="portal-state-title">Loading ${escapeHtml(title)}</div>
    </div>
  `;
}

// 1. WALK-IN PATIENT REGISTRATION (/receptionist/register-patient)
async function renderRegisterPatientPage(outlet) {
  outlet.innerHTML = `
    <div class="portal-split-grid">
      <section class="portal-panel">
        <div class="portal-panel-header">
          <div>
            <div class="portal-panel-title">Walk-In Patient Intake</div>
            <div class="portal-panel-sub">Generates unique clinic Patient ID and checks duplicate email/phone records</div>
          </div>
          <span class="portal-status-pill info">Front Desk</span>
        </div>
        <form class="portal-panel-body portal-form-grid" id="rec-walkin-form">
          <div class="portal-field"><label for="rw-name">Full Name</label><input id="rw-name" required minlength="2" maxlength="100" placeholder="Jane Doe" /></div>
          <div class="portal-field"><label for="rw-email">Email Address</label><input id="rw-email" type="email" required placeholder="jane@example.com" /></div>
          <div class="portal-field"><label for="rw-phone">Mobile Number</label><input id="rw-phone" type="tel" required minlength="8" maxlength="20" placeholder="+91 98765 43210" /></div>
          <div class="portal-field"><label for="rw-dob">Date of Birth</label><input id="rw-dob" type="date" max="${new Date().toISOString().slice(0, 10)}" /></div>
          <div class="portal-field">
            <label for="rw-gender">Gender</label>
            <select id="rw-gender">
              <option value="">Select</option>
              <option value="MALE">Male</option>
              <option value="FEMALE">Female</option>
              <option value="OTHER">Other</option>
              <option value="PREFER_NOT_TO_SAY">Prefer not to say</option>
            </select>
          </div>
          <div class="portal-field"><label for="rw-addr">Address</label><input id="rw-addr" maxlength="300" placeholder="Street, City" /></div>
          <div class="portal-field"><label for="rw-ec-name">Emergency Contact Name</label><input id="rw-ec-name" maxlength="100" /></div>
          <div class="portal-field"><label for="rw-ec-phone">Emergency Contact Phone</label><input id="rw-ec-phone" maxlength="20" /></div>
          <div class="portal-field-full">
            <div id="rw-result-banner" class="auth-inline-error" role="alert"></div>
          </div>
          <div class="portal-field-full" style="display:flex;justify-content:flex-end;gap:10px;">
            <button type="submit" class="btn btn-primary" id="rw-submit-btn" style="padding:10px 20px;font-size:0.88rem;">Register Walk-In Patient</button>
          </div>
        </form>
      </section>

      <section class="portal-panel">
        <div class="portal-panel-header">
          <div>
            <div class="portal-panel-title">Existing Patient Quick Lookup</div>
            <div class="portal-panel-sub">Avoid duplicate records by checking before creating a new patient</div>
          </div>
        </div>
        <div class="portal-panel-body" id="rw-recent-card">
          <button type="button" class="portal-btn-secondary" id="rw-go-search" style="margin-bottom:12px;">Open Full Patient Directory</button>
          <p class="portal-page-sub">Registered walk-in patients can immediately be booked into doctor slots or checked into the clinic queue.</p>
        </div>
      </section>
    </div>
  `;

  document.getElementById('rw-go-search')?.addEventListener('click', () => navigate('/receptionist/patients'));

  const form = document.getElementById('rec-walkin-form');
  const banner = document.getElementById('rw-result-banner');
  const btn = document.getElementById('rw-submit-btn');

  form?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    banner.textContent = '';
    banner.classList.remove('visible');
    btn.disabled = true;

    const r = await apiRequest('/patients', {
      method: 'POST',
      body: JSON.stringify({
        name: document.getElementById('rw-name').value.trim(),
        email: document.getElementById('rw-email').value.trim(),
        phone: document.getElementById('rw-phone').value.trim(),
        dateOfBirth: document.getElementById('rw-dob').value || null,
        gender: document.getElementById('rw-gender').value || null,
        address: document.getElementById('rw-addr').value.trim(),
        emergencyContact: {
          name: document.getElementById('rw-ec-name').value.trim(),
          phone: document.getElementById('rw-ec-phone').value.trim()
        }
      })
    });

    btn.disabled = false;
    if (r.ok && r.data) {
      window.showToast?.(`Patient registered: ${r.data.patientId}`, 'success');
      document.getElementById('rw-recent-card').innerHTML = `
        <div class="portal-revenue-box" style="margin-bottom:10px;"><span>Assigned Patient ID</span><strong>${escapeHtml(r.data.patientId)}</strong></div>
        <div class="portal-revenue-box" style="margin-bottom:14px;"><span>Patient</span><strong>${escapeHtml(r.data.name)} (${escapeHtml(r.data.phone)})</strong></div>
        <button type="button" class="btn btn-primary" id="rw-book-now" style="padding:9px 16px;font-size:0.85rem;">Book Appointment for Patient</button>
      `;
      document.getElementById('rw-book-now')?.addEventListener('click', () => navigate('/receptionist/book-appointment'));
      form.reset();
    } else {
      const existing = r.raw?.existingPatient;
      const msg = existing
        ? `${r.message} Existing record: ${existing.name} (${existing.patientId || existing.email} · ${existing.phone})`
        : r.message || 'Registration failed.';
      banner.textContent = msg;
      banner.classList.add('visible');
      window.showToast?.(r.message || 'Duplicate or invalid patient details.', 'error');
    }
  });
}

// 2. PATIENT SEARCH & DEMOGRAPHICS (/receptionist/patients)
async function renderPatientSearchPage(outlet) {
  renderLoading(outlet, 'Patient Search');
  let search = '';

  async function load() {
    const res = await apiRequest(`/patients?search=${encodeURIComponent(search)}&limit=50`, { method: 'GET' });
    const rows = Array.isArray(res.data?.items) ? res.data.items : [];

    outlet.innerHTML = `
      <div class="portal-toolbar">
        <div style="display:flex;gap:8px;flex:1;max-width:440px;">
          <input type="search" class="portal-search-input" id="rec-pat-search" value="${escapeHtml(search)}" placeholder="Search by Patient ID, name, phone, email..." />
          <button type="button" class="portal-btn-secondary" id="rec-pat-go">Search</button>
        </div>
        <button type="button" class="btn btn-primary" id="rec-pat-new" style="padding:9px 16px;font-size:0.85rem;">+ Walk-In Patient</button>
      </div>

      <div class="portal-panel">
        <div class="portal-panel-header">
          <div><div class="portal-panel-title">Clinic Patient Directory</div><div class="portal-panel-sub">Locate registered or walk-in patients (clinical records protected)</div></div>
          <span class="portal-status-pill info">${rows.length} Record${rows.length === 1 ? '' : 's'}</span>
        </div>
        ${
          rows.length === 0
            ? `<div class="portal-state-box"><div class="portal-state-title">No Matching Patients</div><p class="portal-state-desc">Try another search query or register a walk-in patient.</p></div>`
            : `<div class="portal-table-wrap"><table class="portal-table">
                <thead><tr><th>Patient ID</th><th>Name</th><th>Phone</th><th>Email</th><th>Gender</th><th>Actions</th></tr></thead>
                <tbody>
                  ${rows
                    .map(
                      (p) => `
                    <tr>
                      <td><span class="portal-endpoint-tag">${escapeHtml(p.patientId || 'PENDING')}</span></td>
                      <td><strong>${escapeHtml(p.name)}</strong></td>
                      <td>${escapeHtml(p.phone || '—')}</td>
                      <td>${escapeHtml(p.email)}</td>
                      <td>${escapeHtml(p.gender || '—')}</td>
                      <td>
                        <div style="display:flex;gap:6px;">
                          <button type="button" class="portal-btn-sm" data-rp-view="${escapeHtml(p.id)}">Details</button>
                          <button type="button" class="portal-btn-sm" data-rp-edit="${escapeHtml(p.id)}">Edit Demographics</button>
                        </div>
                      </td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table></div>`
        }
      </div>
    `;

    document.getElementById('rec-pat-new')?.addEventListener('click', () => navigate('/receptionist/register-patient'));
    document.getElementById('rec-pat-go')?.addEventListener('click', () => {
      search = document.getElementById('rec-pat-search').value.trim();
      load();
    });
    document.getElementById('rec-pat-search')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        search = e.target.value.trim();
        load();
      }
    });

    outlet.querySelectorAll('[data-rp-view]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const r = await apiRequest(`/patients/${btn.dataset.rpView}`, { method: 'GET' });
        if (!r.ok || !r.data) return;
        const p = r.data;
        openAdminModal({
          title: `${p.name} · ${p.patientId || ''}`,
          subtitle: `${p.phone} · ${p.email}`,
          bodyHtml: `
            <div style="display:grid;gap:12px;">
              <div class="portal-revenue-box"><span>Address</span><strong>${escapeHtml(p.address || '—')}</strong></div>
              <div class="portal-panel-title" style="font-size:0.9rem;">Appointment History (${p.appointments?.length || 0})</div>
              ${
                p.appointments?.length
                  ? p.appointments.map((a) => `<div class="portal-activity-item"><div class="portal-activity-dot"></div><div><div class="portal-activity-text">${escapeHtml(a.doctorName)} · <strong>${escapeHtml(a.status)}</strong></div><div class="portal-activity-meta">${new Date(a.appointmentDate).toLocaleDateString()} ${escapeHtml(a.startTime)}</div></div></div>`).join('')
                  : '<p class="portal-page-sub">No appointments on record.</p>'
              }
            </div>
          `
        });
      });
    });

    outlet.querySelectorAll('[data-rp-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = rows.find((x) => String(x.id) === btn.dataset.rpEdit);
        if (!p) return;
        openAdminModal({
          title: `Edit Demographics: ${p.name}`,
          subtitle: 'Permitted front-desk fields only; diagnoses remain protected',
          bodyHtml: `
            <form id="rp-edit-form" class="portal-form-grid">
              <div class="portal-field"><label for="rpe-name">Full Name</label><input id="rpe-name" required value="${escapeHtml(p.name)}" /></div>
              <div class="portal-field"><label for="rpe-phone">Phone</label><input id="rpe-phone" value="${escapeHtml(p.phone || '')}" /></div>
              <div class="portal-field"><label for="rpe-dob">Date of Birth</label><input id="rpe-dob" type="date" value="${p.dateOfBirth ? new Date(p.dateOfBirth).toISOString().slice(0, 10) : ''}" /></div>
              <div class="portal-field"><label for="rpe-gen">Gender</label><select id="rpe-gen"><option value="">--</option><option value="MALE" ${p.gender === 'MALE' ? 'selected' : ''}>Male</option><option value="FEMALE" ${p.gender === 'FEMALE' ? 'selected' : ''}>Female</option><option value="OTHER" ${p.gender === 'OTHER' ? 'selected' : ''}>Other</option><option value="PREFER_NOT_TO_SAY" ${p.gender === 'PREFER_NOT_TO_SAY' ? 'selected' : ''}>Prefer not to say</option></select></div>
              <div class="portal-field portal-field-full"><label for="rpe-addr">Address</label><input id="rpe-addr" value="${escapeHtml(p.address || '')}" /></div>
              <div class="portal-field-full" style="display:flex;justify-content:flex-end;"><button type="submit" class="btn btn-primary" style="padding:9px 18px;">Save Changes</button></div>
            </form>
          `
        });
        document.getElementById('rp-edit-form')?.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const r = await apiRequest(`/patients/${p.id}`, {
            method: 'PUT',
            body: JSON.stringify({
              name: document.getElementById('rpe-name').value.trim(),
              phone: document.getElementById('rpe-phone').value.trim() || undefined,
              dateOfBirth: document.getElementById('rpe-dob').value || null,
              gender: document.getElementById('rpe-gen').value || null,
              address: document.getElementById('rpe-addr').value.trim()
            })
          });
          if (r.ok) {
            closeAdminModal();
            window.showToast?.('Patient demographics updated.', 'success');
            load();
          } else {
            window.showToast?.(r.message || 'Update failed.', 'error');
          }
        });
      });
    });
  }

  await load();
}

// 3. BOOK APPOINTMENT (/receptionist/book-appointment)
async function renderBookAppointmentPage(outlet) {
  renderLoading(outlet, 'Book Appointment');
  const [patRes, deptRes, docRes, svcRes] = await Promise.all([
    apiRequest('/patients?limit=100', { method: 'GET' }),
    apiRequest('/departments', { method: 'GET' }),
    apiRequest('/doctors', { method: 'GET' }),
    apiRequest('/services', { method: 'GET' })
  ]);

  const patients = Array.isArray(patRes.data?.items) ? patRes.data.items : [];
  const departments = Array.isArray(deptRes.data) ? deptRes.data : [];
  const doctors = Array.isArray(docRes.data) ? docRes.data : [];
  const services = Array.isArray(svcRes.data) ? svcRes.data : [];
  const today = new Date().toISOString().slice(0, 10);

  outlet.innerHTML = `
    <div class="portal-panel">
      <div class="portal-panel-header">
        <div>
          <div class="portal-panel-title">Schedule Appointment for Patient</div>
          <div class="portal-panel-sub">Select patient, department, attending doctor, and verified open schedule slot</div>
        </div>
        <button type="button" class="portal-btn-secondary" id="rb-walkin-link">+ Walk-In Registration</button>
      </div>
      <form class="portal-panel-body portal-form-grid" id="rec-book-form">
        <div class="portal-field"><label for="rb-pat">Patient</label><select id="rb-pat" required>${patients.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (${escapeHtml(p.patientId || p.phone)})</option>`).join('')}</select></div>
        <div class="portal-field"><label for="rb-dept">Filter by Department</label><select id="rb-dept"><option value="">All Departments</option>${departments.map((d) => `<option value="${escapeHtml(d.id)}">${escapeHtml(d.name)}</option>`).join('')}</select></div>
        <div class="portal-field"><label for="rb-doc">Doctor</label><select id="rb-doc" required></select></div>
        <div class="portal-field"><label for="rb-svc">Service (Optional)</label><select id="rb-svc"><option value="">Standard Consultation</option>${services.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)} (${s.duration}m · $${s.price})</option>`).join('')}</select></div>
        <div class="portal-field"><label for="rb-date">Appointment Date</label><input id="rb-date" type="date" min="${today}" value="${today}" required /></div>
        <div class="portal-field"><label for="rb-slot">Available Time Slot</label><select id="rb-slot" required></select></div>
        <div class="portal-field portal-field-full"><label for="rb-reason">Reason for Visit</label><input id="rb-reason" placeholder="Symptoms, routine follow-up, consultation reason..." maxlength="400" /></div>
        <div class="portal-field-full" style="display:flex;justify-content:flex-end;">
          <button type="submit" class="btn btn-primary" id="rb-submit" style="padding:10px 22px;font-size:0.88rem;">Confirm Clinic Booking</button>
        </div>
      </form>
    </div>
  `;

  document.getElementById('rb-walkin-link')?.addEventListener('click', () => navigate('/receptionist/register-patient'));
  const deptSel = document.getElementById('rb-dept');
  const docSel = document.getElementById('rb-doc');
  const svcSel = document.getElementById('rb-svc');
  const dateInp = document.getElementById('rb-date');
  const slotSel = document.getElementById('rb-slot');

  const refreshDoctors = () => {
    const deptId = deptSel.value;
    const list = deptId ? doctors.filter((d) => String(d.departmentId || d.department?.id || '') === deptId) : doctors;
    docSel.innerHTML = list.length
      ? list.map((d) => `<option value="${escapeHtml(d.id)}">${escapeHtml(d.user?.name || d.name)} (${escapeHtml(d.specialization)})</option>`).join('')
      : `<option value="">No doctors in this department</option>`;
    refreshSlots();
  };

  const refreshSlots = async () => {
    const doctorId = docSel.value;
    const date = dateInp.value;
    const serviceId = svcSel.value;
    if (!doctorId || !date) {
      slotSel.innerHTML = `<option value="">Select doctor and date</option>`;
      return;
    }
    slotSel.innerHTML = `<option value="">Checking schedule...</option>`;
    const r = await apiRequest(
      `/appointments/slots?doctorId=${encodeURIComponent(doctorId)}&date=${encodeURIComponent(date)}${serviceId ? `&serviceId=${encodeURIComponent(serviceId)}` : ''}`,
      { method: 'GET' }
    );
    const free = (r.data?.slots || []).filter((s) => s.available);
    slotSel.innerHTML = free.length
      ? free.map((s) => `<option value="${escapeHtml(s.startTime)}">${escapeHtml(s.startTime)} – ${escapeHtml(s.endTime)}</option>`).join('')
      : `<option value="">${escapeHtml(r.data?.reason || 'No open slots available')}</option>`;
  };

  deptSel.addEventListener('change', refreshDoctors);
  docSel.addEventListener('change', refreshSlots);
  svcSel.addEventListener('change', refreshSlots);
  dateInp.addEventListener('change', refreshSlots);
  refreshDoctors();

  document.getElementById('rec-book-form')?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const startTime = slotSel.value;
    if (!startTime) {
      window.showToast?.('Please choose an available slot.', 'error');
      return;
    }
    const btn = document.getElementById('rb-submit');
    btn.disabled = true;
    const r = await apiRequest('/appointments', {
      method: 'POST',
      body: JSON.stringify({
        patientId: document.getElementById('rb-pat').value,
        doctorId: docSel.value,
        serviceId: svcSel.value || null,
        appointmentDate: dateInp.value,
        startTime,
        reason: document.getElementById('rb-reason').value.trim()
      })
    });
    btn.disabled = false;
    if (r.ok) {
      window.showToast?.('Appointment booked & synced across portals!', 'success');
      navigate('/receptionist/appointments');
    } else {
      window.showToast?.(r.message || 'Slot unavailable.', 'error');
      refreshSlots();
    }
  });
}

// 4. APPOINTMENTS, RESCHEDULE & QUEUE WORKSPACE (/appointments, /reschedule, /queue)
async function renderReceptionistAppointmentsWorkspace(outlet, mode = 'appointments') {
  renderLoading(outlet, mode === 'queue' ? 'Queue Management' : 'Appointments');
  const today = new Date().toISOString().slice(0, 10);

  async function load() {
    const query = mode === 'queue' ? `?date=${today}` : '';
    const [aptRes, docRes] = await Promise.all([
      apiRequest(`/appointments${query}`, { method: 'GET' }),
      apiRequest('/doctors', { method: 'GET' })
    ]);
    const rows = Array.isArray(aptRes.data?.items) ? aptRes.data.items : [];
    const doctors = Array.isArray(docRes.data) ? docRes.data : [];

    const titleMap = {
      appointments: 'All Clinic Appointments',
      reschedule: 'Reschedule & Cancellations',
      queue: "Today's Check-In & Waiting Queue"
    };

    outlet.innerHTML = `
      <div class="portal-toolbar">
        <input type="search" class="portal-search-input" id="ra-search" placeholder="Filter by patient, doctor, or queue #..." />
        <div style="display:flex;gap:10px;">
          <button type="button" class="portal-btn-secondary" id="ra-refresh">Refresh</button>
          <button type="button" class="btn btn-primary" id="ra-book-nav" style="padding:9px 16px;font-size:0.85rem;">+ Book Slot</button>
        </div>
      </div>

      <div class="portal-panel">
        <div class="portal-panel-header">
          <div><div class="portal-panel-title">${escapeHtml(titleMap[mode])}</div><div class="portal-panel-sub">Real-time shared appointment &amp; waiting queue records</div></div>
          <span class="portal-status-pill info">${rows.length} Record${rows.length === 1 ? '' : 's'}</span>
        </div>
        ${
          rows.length === 0
            ? `<div class="portal-state-box"><div class="portal-state-title">No Matching Appointments</div><p class="portal-state-desc">Scheduled clinic visits for this view will appear here.</p></div>`
            : `<div class="portal-table-wrap"><table class="portal-table" id="ra-table">
                <thead><tr><th>Patient</th><th>Doctor</th><th>Date &amp; Slot</th><th>Queue #</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  ${rows
                    .map((a) => {
                      const active = !['COMPLETED', 'CANCELLED', 'RESCHEDULED'].includes(a.status);
                      return `
                      <tr>
                        <td><strong>${escapeHtml(a.patient?.user?.name || 'Patient')}</strong><div class="portal-page-sub">${escapeHtml(a.patient?.phone || '')}</div></td>
                        <td><strong>${escapeHtml(a.doctor?.user?.name || 'Doctor')}</strong><div class="portal-page-sub">${escapeHtml(a.doctor?.department?.name || '')}</div></td>
                        <td>${new Date(a.appointmentDate).toLocaleDateString()} · ${escapeHtml(a.startTime)}</td>
                        <td>${a.queueNumber ? `<span class="portal-endpoint-tag">#${a.queueNumber}</span>` : '—'}</td>
                        <td><span class="portal-status-pill ${a.status === 'CHECKED_IN' || a.status === 'IN_QUEUE' ? 'warning' : a.status === 'COMPLETED' ? 'success' : a.status === 'CANCELLED' ? 'danger' : 'info'}">${escapeHtml(a.status)}</span></td>
                        <td>
                          <div style="display:flex;gap:6px;flex-wrap:wrap;">
                            ${['BOOKED', 'CONFIRMED'].includes(a.status) ? `<button type="button" class="portal-btn-sm success" data-ra-status="${escapeHtml(a.id)}" data-st="CHECKED_IN">Check In</button>` : ''}
                            ${a.status === 'CHECKED_IN' ? `<button type="button" class="portal-btn-sm" data-ra-status="${escapeHtml(a.id)}" data-st="IN_QUEUE">Send to Queue</button>` : ''}
                            ${active ? `<button type="button" class="portal-btn-sm" data-ra-resched="${escapeHtml(a.id)}">Reschedule</button>` : ''}
                            ${active ? `<button type="button" class="portal-btn-sm danger" data-ra-cancel="${escapeHtml(a.id)}">Cancel</button>` : ''}
                          </div>
                        </td>
                      </tr>`;
                    })
                    .join('')}
                </tbody>
              </table></div>`
        }
      </div>
    `;

    document.getElementById('ra-refresh')?.addEventListener('click', load);
    document.getElementById('ra-book-nav')?.addEventListener('click', () => navigate('/receptionist/book-appointment'));
    document.getElementById('ra-search')?.addEventListener('input', (e) => {
      const q = e.target.value.trim().toLowerCase();
      document.querySelectorAll('#ra-table tbody tr').forEach((tr) => {
        tr.style.display = tr.textContent.toLowerCase().includes(q) ? '' : 'none';
      });
    });

    outlet.querySelectorAll('[data-ra-status]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const r = await apiRequest(`/appointments/${btn.dataset.raStatus}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status: btn.dataset.st })
        });
        if (r.ok) {
          window.showToast?.(`Patient updated to ${btn.dataset.st}.`, 'success');
          load();
        } else {
          window.showToast?.(r.message || 'Status update failed.', 'error');
        }
      });
    });

    outlet.querySelectorAll('[data-ra-resched]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const apt = rows.find((x) => String(x.id) === btn.dataset.raResched);
        if (!apt) return;
        openAdminModal({
          title: `Reschedule: ${apt.patient?.user?.name || 'Patient'}`,
          bodyHtml: `
            <form id="ra-resched-form" class="portal-form-grid">
              <div class="portal-field"><label for="rrs-doc">Doctor</label><select id="rrs-doc">${doctors.map((d) => `<option value="${escapeHtml(d.id)}" ${String(d.id) === String(apt.doctor?._id || '') ? 'selected' : ''}>${escapeHtml(d.user?.name || d.name)}</option>`).join('')}</select></div>
              <div class="portal-field"><label for="rrs-date">New Date</label><input id="rrs-date" type="date" min="${today}" value="${today}" required /></div>
              <div class="portal-field portal-field-full"><label for="rrs-slot">Open Slot</label><select id="rrs-slot" required></select></div>
              <div class="portal-field-full" style="display:flex;justify-content:flex-end;"><button type="submit" class="btn btn-primary" style="padding:9px 18px;">Confirm Reschedule</button></div>
            </form>
          `
        });
        const loadSlots = async () => {
          const docId = document.getElementById('rrs-doc').value;
          const dt = document.getElementById('rrs-date').value;
          const sel = document.getElementById('rrs-slot');
          const r = await apiRequest(`/appointments/slots?doctorId=${encodeURIComponent(docId)}&date=${encodeURIComponent(dt)}`, { method: 'GET' });
          const free = (r.data?.slots || []).filter((s) => s.available);
          sel.innerHTML = free.length
            ? free.map((s) => `<option value="${escapeHtml(s.startTime)}">${escapeHtml(s.startTime)} – ${escapeHtml(s.endTime)}</option>`).join('')
            : `<option value="">${escapeHtml(r.data?.reason || 'No open slots')}</option>`;
        };
        document.getElementById('rrs-doc')?.addEventListener('change', loadSlots);
        document.getElementById('rrs-date')?.addEventListener('change', loadSlots);
        loadSlots();

        document.getElementById('ra-resched-form')?.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const st = document.getElementById('rrs-slot').value;
          if (!st) return;
          const r = await apiRequest(`/appointments/${apt.id}/reschedule`, {
            method: 'PATCH',
            body: JSON.stringify({
              doctorId: document.getElementById('rrs-doc').value,
              appointmentDate: document.getElementById('rrs-date').value,
              startTime: st
            })
          });
          if (r.ok) {
            closeAdminModal();
            window.showToast?.('Appointment rescheduled.', 'success');
            load();
          } else {
            window.showToast?.(r.message || 'Reschedule failed.', 'error');
          }
        });
      });
    });

    outlet.querySelectorAll('[data-ra-cancel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openAdminModal({
          title: 'Cancel Appointment',
          bodyHtml: `
            <form id="ra-cancel-form" style="display:grid;gap:12px;">
              <div class="portal-field"><label for="rc-reason">Reason</label><input id="rc-reason" required placeholder="Patient requested cancellation" /></div>
              <div style="display:flex;justify-content:flex-end;"><button type="submit" class="portal-btn-sm danger" style="padding:9px 16px;">Confirm Cancellation</button></div>
            </form>
          `
        });
        document.getElementById('ra-cancel-form')?.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const r = await apiRequest(`/appointments/${btn.dataset.raCancel}/cancel`, {
            method: 'PATCH',
            body: JSON.stringify({ cancellationReason: document.getElementById('rc-reason').value.trim() })
          });
          if (r.ok) {
            closeAdminModal();
            window.showToast?.('Appointment cancelled.', 'success');
            load();
          } else {
            window.showToast?.(r.message || 'Failed.', 'error');
          }
        });
      });
    });
  }

  await load();
}

export async function renderReceptionistSection(outlet, path) {
  if (path === '/receptionist/register-patient') return renderRegisterPatientPage(outlet);
  if (path === '/receptionist/patients') return renderPatientSearchPage(outlet);
  if (path === '/receptionist/book-appointment') return renderBookAppointmentPage(outlet);
  if (path === '/receptionist/appointments') return renderReceptionistAppointmentsWorkspace(outlet, 'appointments');
  if (path === '/receptionist/reschedule') return renderReceptionistAppointmentsWorkspace(outlet, 'reschedule');
  if (path === '/receptionist/queue') return renderReceptionistAppointmentsWorkspace(outlet, 'queue');
  if (path === '/receptionist/billing') return renderStaffBillingWorkspace(outlet, { roleTitle: 'Front Desk' });
  return renderReceptionistAppointmentsWorkspace(outlet, 'appointments');
}
