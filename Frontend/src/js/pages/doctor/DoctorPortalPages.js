// Doctor Portal Complete Interactive Modules:
// Dashboard, My Appointments + Consultation / Prescription / Lab Order Workflow, My Patients, Prescriptions, Lab Reports Verification

import { API_BASE, apiRequest } from '../../core/api.js';
import { navigate } from '../../core/router.js';
import { escapeHtml } from '../../layouts/portalShell.js';
import { openAdminModal, closeAdminModal } from '../admin/adminModal.js';

function renderLoading(outlet, title) {
  outlet.innerHTML = `
    <div class="portal-panel" style="padding: 32px; text-align: center;">
      <div class="portal-spinner"></div>
      <div class="portal-state-title">Loading ${escapeHtml(title)}</div>
    </div>
  `;
}

function openConsultationModal(apt, onDone) {
  const patientName = apt.patient?.user?.name || apt.patientName || 'Patient';
  const patientObjId = apt.patient?._id || apt.patientId;
  const aptId = apt.id || apt._id;

  openAdminModal({
    title: `Clinical Consultation — ${patientName}`,
    subtitle: `${apt.startTime || ''} · ${apt.reason || 'In-Clinic Consultation'}`,
    bodyHtml: `
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
        <button type="button" class="portal-btn-sm success" id="doc-tab-note">1. Consultation Note</button>
        <button type="button" class="portal-btn-sm" id="doc-tab-rx">2. Issue Prescription</button>
        <button type="button" class="portal-btn-sm" id="doc-tab-lab">3. Order Lab Tests</button>
      </div>

      <div id="doc-pane-note">
        <form id="doc-note-form" class="portal-form-grid">
          <div class="portal-field portal-field-full"><label for="dn-cc">Chief Complaint</label><input id="dn-cc" required placeholder="Primary reason patient presented" value="${escapeHtml(apt.reason || '')}" /></div>
          <div class="portal-field"><label for="dn-sym">Symptoms (comma-separated)</label><input id="dn-sym" placeholder="Fever, cough, fatigue" /></div>
          <div class="portal-field"><label for="dn-fup-date">Follow-up Date</label><input id="dn-fup-date" type="date" /></div>
          <div class="portal-field portal-field-full"><label for="dn-exam">Clinical Observations / Examination</label><textarea id="dn-exam" rows="2" placeholder="Vitals, physical findings"></textarea></div>
          <div class="portal-field portal-field-full"><label for="dn-diag">Diagnosis</label><input id="dn-diag" required placeholder="Clinical diagnosis" /></div>
          <div class="portal-field portal-field-full"><label for="dn-treat">Treatment Plan</label><textarea id="dn-treat" rows="2" required placeholder="Recommended therapy and clinical plan"></textarea></div>
          <div class="portal-field portal-field-full"><label for="dn-fup">Follow-up Instructions</label><input id="dn-fup" placeholder="Care instructions for patient" /></div>
          <div class="portal-field portal-field-full" style="display:flex;justify-content:space-between;align-items:center;">
            <label style="display:inline-flex;align-items:center;gap:6px;margin:0;cursor:pointer;"><input type="checkbox" id="dn-complete" checked style="width:auto;" /><span>Mark Appointment COMPLETED</span></label>
            <button type="submit" class="btn btn-primary" style="padding:9px 18px;font-size:0.86rem;">Save Clinical Record</button>
          </div>
        </form>
      </div>

      <div id="doc-pane-rx" style="display:none;">
        <form id="doc-rx-form" style="display:grid;gap:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <label style="font-size:0.82rem;font-weight:600;">Medicines</label>
            <button type="button" class="portal-btn-sm" id="rx-add-med">+ Add Medicine</button>
          </div>
          <div id="rx-med-list" style="display:grid;gap:8px;"></div>
          <div class="portal-field"><label for="rx-gen">General Instructions</label><textarea id="rx-gen" rows="2" placeholder="Take with water after meals..."></textarea></div>
          <div class="portal-field"><label for="rx-fup">Follow-up Date</label><input id="rx-fup" type="date" /></div>
          <div style="display:flex;justify-content:flex-end;"><button type="submit" class="btn btn-primary" style="padding:9px 18px;font-size:0.86rem;">Release Prescription</button></div>
        </form>
      </div>

      <div id="doc-pane-lab" style="display:none;">
        <form id="doc-lab-form" style="display:grid;gap:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <label style="font-size:0.82rem;font-weight:600;">Diagnostic Tests Ordered</label>
            <button type="button" class="portal-btn-sm" id="lab-add-test">+ Add Test</button>
          </div>
          <div id="lab-test-list" style="display:grid;gap:8px;"></div>
          <div class="portal-form-grid">
            <div class="portal-field"><label for="lo-prio">Priority</label><select id="lo-prio"><option value="NORMAL">Normal</option><option value="URGENT">Urgent</option></select></div>
            <div class="portal-field"><label for="lo-inst">Clinical Instructions</label><input id="lo-inst" placeholder="e.g. Fasting 8 hours" /></div>
          </div>
          <div style="display:flex;justify-content:flex-end;"><button type="submit" class="btn btn-primary" style="padding:9px 18px;font-size:0.86rem;">Send Lab Order</button></div>
        </form>
      </div>
    `
  });

  const panes = {
    note: document.getElementById('doc-pane-note'),
    rx: document.getElementById('doc-pane-rx'),
    lab: document.getElementById('doc-pane-lab')
  };
  const tabs = {
    note: document.getElementById('doc-tab-note'),
    rx: document.getElementById('doc-tab-rx'),
    lab: document.getElementById('doc-tab-lab')
  };
  const showPane = (key) => {
    Object.entries(panes).forEach(([k, el]) => {
      if (el) el.style.display = k === key ? 'block' : 'none';
    });
    Object.entries(tabs).forEach(([k, el]) => {
      if (el) el.classList.toggle('success', k === key);
    });
  };
  tabs.note?.addEventListener('click', () => showPane('note'));
  tabs.rx?.addEventListener('click', () => showPane('rx'));
  tabs.lab?.addEventListener('click', () => showPane('lab'));

  // Dynamic medicine builder
  const rxList = document.getElementById('rx-med-list');
  const addMedRow = () => {
    const row = document.createElement('div');
    row.className = 'rx-med-row portal-form-grid';
    row.style.cssText = 'padding:10px;border:1px solid var(--border-subtle);border-radius:8px;';
    row.innerHTML = `
      <div class="portal-field"><label>Medicine</label><input class="rx-mname" required placeholder="e.g. Amoxicillin" /></div>
      <div class="portal-field"><label>Dosage</label><input class="rx-mdose" placeholder="500 mg" /></div>
      <div class="portal-field"><label>Frequency</label><input class="rx-mfreq" placeholder="Twice daily" /></div>
      <div class="portal-field"><label>Duration</label><input class="rx-mdur" placeholder="5 days" /></div>
      <div class="portal-field portal-field-full" style="display:flex;gap:8px;align-items:center;">
        <input class="rx-minst" placeholder="After meals" />
        <button type="button" class="portal-btn-sm danger rx-rm">Remove</button>
      </div>
    `;
    row.querySelector('.rx-rm')?.addEventListener('click', () => {
      if (rxList.children.length > 1) row.remove();
    });
    rxList.appendChild(row);
  };
  addMedRow();
  document.getElementById('rx-add-med')?.addEventListener('click', addMedRow);

  // Dynamic lab test builder
  const labList = document.getElementById('lab-test-list');
  const addTestRow = () => {
    const row = document.createElement('div');
    row.className = 'lab-test-row';
    row.style.cssText = 'display:grid;grid-template-columns:1fr 1fr auto;gap:8px;align-items:center;';
    row.innerHTML = `
      <input type="text" class="lt-name portal-search-input" style="max-width:none;" required placeholder="Test name (e.g. Complete Blood Count)" />
      <input type="text" class="lt-desc portal-search-input" style="max-width:none;" placeholder="Panel details" />
      <button type="button" class="portal-btn-sm danger lt-rm">×</button>
    `;
    row.querySelector('.lt-rm')?.addEventListener('click', () => {
      if (labList.children.length > 1) row.remove();
    });
    labList.appendChild(row);
  };
  addTestRow();
  document.getElementById('lab-add-test')?.addEventListener('click', addTestRow);

  // Submit consultation note
  document.getElementById('doc-note-form')?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const r = await apiRequest('/medical-notes', {
      method: 'POST',
      body: JSON.stringify({
        appointmentId: aptId,
        chiefComplaint: document.getElementById('dn-cc').value.trim(),
        symptoms: document.getElementById('dn-sym').value.trim(),
        examination: document.getElementById('dn-exam').value.trim(),
        diagnosis: document.getElementById('dn-diag').value.trim(),
        treatment: document.getElementById('dn-treat').value.trim(),
        followUpInstructions: document.getElementById('dn-fup').value.trim(),
        followUpDate: document.getElementById('dn-fup-date').value || null,
        markAppointmentCompleted: document.getElementById('dn-complete').checked
      })
    });
    if (r.ok) {
      window.showToast?.('Consultation saved to patient medical records.', 'success');
      if (onDone) onDone();
      showPane('rx');
    } else {
      window.showToast?.(r.message || 'Failed to save consultation note.', 'error');
    }
  });

  // Submit prescription
  document.getElementById('doc-rx-form')?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const medicines = [...rxList.querySelectorAll('.rx-med-row')].map((row) => ({
      name: row.querySelector('.rx-mname').value.trim(),
      dosage: row.querySelector('.rx-mdose').value.trim(),
      frequency: row.querySelector('.rx-mfreq').value.trim(),
      duration: row.querySelector('.rx-mdur').value.trim(),
      instructions: row.querySelector('.rx-minst').value.trim()
    }));
    const r = await apiRequest('/prescriptions', {
      method: 'POST',
      body: JSON.stringify({
        patientId: patientObjId,
        appointmentId: aptId,
        medicines,
        generalInstructions: document.getElementById('rx-gen').value.trim(),
        followUpDate: document.getElementById('rx-fup').value || null
      })
    });
    if (r.ok) {
      window.showToast?.('Prescription released to patient portal!', 'success');
      if (onDone) onDone();
    } else {
      window.showToast?.(r.message || 'Failed to issue prescription.', 'error');
    }
  });

  // Submit lab order
  document.getElementById('doc-lab-form')?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const tests = [...labList.querySelectorAll('.lab-test-row')].map((row) => ({
      testName: row.querySelector('.lt-name').value.trim(),
      description: row.querySelector('.lt-desc').value.trim()
    }));
    const r = await apiRequest('/lab/orders', {
      method: 'POST',
      body: JSON.stringify({
        patientId: patientObjId,
        appointmentId: aptId,
        priority: document.getElementById('lo-prio').value,
        clinicalInstructions: document.getElementById('lo-inst').value.trim(),
        tests
      })
    });
    if (r.ok) {
      closeAdminModal();
      window.showToast?.('Lab order sent to laboratory technicians.', 'success');
      if (onDone) onDone();
    } else {
      window.showToast?.(r.message || 'Failed to create lab order.', 'error');
    }
  });
}

// 1. DOCTOR DASHBOARD (/doctor/dashboard)
export async function renderDoctorDashboardPage(outlet, user) {
  renderLoading(outlet, 'Doctor Workspace');
  const res = await apiRequest('/dashboard/doctor', { method: 'GET' });
  const data = res.data || {};
  const stats = data.stats || {};
  const todayApts = Array.isArray(data.todaysAppointments) ? data.todaysAppointments : [];
  const pendingLabs = Array.isArray(data.pendingLabOrders) ? data.pendingLabOrders : [];

  outlet.innerHTML = `
    <div class="portal-panel" style="margin-bottom:20px;">
      <div class="portal-panel-header">
        <div>
          <div class="portal-panel-title">Clinical Workspace · ${escapeHtml(user?.name || 'Physician')}</div>
          <div class="portal-panel-sub">Assigned daily consultations, waiting patients, and diagnostic reviews</div>
        </div>
        <div style="display:flex;gap:8px;">
          <button type="button" class="portal-btn-secondary" id="doc-nav-apts">All Appointments</button>
          <button type="button" class="btn btn-primary" id="doc-nav-labs" style="padding:8px 14px;font-size:0.83rem;">Review Lab Reports</button>
        </div>
      </div>
    </div>

    <div class="portal-kpi-grid">
      <div class="portal-kpi-card"><div class="portal-kpi-label">Today's Consultations</div><div class="portal-kpi-value">${Number(stats.todaysConsultations || 0)}</div><div class="portal-kpi-hint">Assigned today</div></div>
      <div class="portal-kpi-card"><div class="portal-kpi-label">Checked-In Queue</div><div class="portal-kpi-value">${Number(stats.checkedInQueue || 0)}</div><div class="portal-kpi-hint">Waiting / In progress</div></div>
      <div class="portal-kpi-card"><div class="portal-kpi-label">Pending Lab Reviews</div><div class="portal-kpi-value">${Number(stats.pendingLabReviews || 0)}</div><div class="portal-kpi-hint">Awaiting verification</div></div>
      <div class="portal-kpi-card"><div class="portal-kpi-label">Completed Visits</div><div class="portal-kpi-value">${Number(stats.completedVisits || 0)}</div><div class="portal-kpi-hint">Consultations finished</div></div>
    </div>

    <div class="portal-split-grid">
      <section class="portal-panel">
        <div class="portal-panel-header"><div class="portal-panel-title">Today's Consultation Queue</div></div>
        ${
          todayApts.length
            ? `<div class="portal-table-wrap"><table class="portal-table">
                <thead><tr><th>Patient</th><th>Time / Q#</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  ${todayApts
                    .map(
                      (a) => `
                    <tr>
                      <td><strong>${escapeHtml(a.patientName)}</strong><div class="portal-page-sub">${escapeHtml(a.reason || 'Consultation')}</div></td>
                      <td>${escapeHtml(a.startTime)} ${a.queueNumber ? `#${a.queueNumber}` : ''}</td>
                      <td><span class="portal-status-pill ${a.status === 'COMPLETED' ? 'success' : 'info'}">${escapeHtml(a.status)}</span></td>
                      <td><button type="button" class="portal-btn-sm success" data-doc-consult="${escapeHtml(a.id)}">Consult</button></td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table></div>`
            : `<div class="portal-state-box"><p class="portal-state-desc">No appointments scheduled for today.</p></div>`
        }
      </section>

      <section class="portal-panel">
        <div class="portal-panel-header"><div class="portal-panel-title">Lab Findings Awaiting Verification</div></div>
        ${
          pendingLabs.length
            ? `<div class="portal-panel-body">${pendingLabs.map((l) => `<div class="portal-activity-item"><div class="portal-activity-dot"></div><div><div class="portal-activity-text"><strong>${escapeHtml(l.patientName)}</strong> · ${escapeHtml((l.tests || []).map((t) => t.testName).join(', '))}</div><div class="portal-activity-meta">${escapeHtml(l.status)} (${escapeHtml(l.priority)})</div></div></div>`).join('')}</div>`
            : `<div class="portal-state-box"><p class="portal-state-desc">All submitted diagnostic reports are verified.</p></div>`
        }
      </section>
    </div>
  `;

  document.getElementById('doc-nav-apts')?.addEventListener('click', () => navigate('/doctor/appointments'));
  document.getElementById('doc-nav-labs')?.addEventListener('click', () => navigate('/doctor/lab-reports'));
  outlet.querySelectorAll('[data-doc-consult]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const apt = todayApts.find((a) => String(a.id) === btn.dataset.docConsult);
      if (apt) openConsultationModal(apt, () => renderDoctorDashboardPage(outlet, user));
    });
  });
}

// 2. DOCTOR APPOINTMENTS (/doctor/appointments)
async function renderDoctorAppointmentsPage(outlet) {
  renderLoading(outlet, 'Assigned Appointments');
  const res = await apiRequest('/appointments', { method: 'GET' });
  const rows = Array.isArray(res.data?.items) ? res.data.items : [];

  outlet.innerHTML = `
    <div class="portal-toolbar">
      <input type="search" class="portal-search-input" id="da-search" placeholder="Search assigned appointments..." />
      <button type="button" class="portal-btn-secondary" id="da-refresh">Refresh</button>
    </div>
    <div class="portal-panel">
      <div class="portal-panel-header"><div class="portal-panel-title">My Assigned Consultations</div><span class="portal-status-pill info">${rows.length}</span></div>
      ${
        rows.length === 0
          ? `<div class="portal-state-box"><div class="portal-state-title">No Assigned Appointments</div><p class="portal-state-desc">Patient bookings for you will appear here automatically.</p></div>`
          : `<div class="portal-table-wrap"><table class="portal-table" id="da-table">
              <thead><tr><th>Patient</th><th>Date &amp; Time</th><th>Reason</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                ${rows
                  .map(
                    (a) => `
                  <tr>
                    <td><strong>${escapeHtml(a.patient?.user?.name || 'Patient')}</strong><div class="portal-page-sub">${escapeHtml(a.patient?.patientId || a.patient?.user?.email || '')}</div></td>
                    <td>${new Date(a.appointmentDate).toLocaleDateString()} · ${escapeHtml(a.startTime)}${a.queueNumber ? ` (Q#${a.queueNumber})` : ''}</td>
                    <td>${escapeHtml(a.reason || '—')}</td>
                    <td><span class="portal-status-pill ${a.status === 'COMPLETED' ? 'success' : a.status === 'CANCELLED' ? 'danger' : 'info'}">${escapeHtml(a.status)}</span></td>
                    <td>
                      <div style="display:flex;gap:6px;flex-wrap:wrap;">
                        ${a.status === 'BOOKED' ? `<button type="button" class="portal-btn-sm" data-da-st="${escapeHtml(a.id)}" data-next="CONFIRMED">Confirm</button>` : ''}
                        ${['CONFIRMED', 'CHECKED_IN', 'IN_QUEUE'].includes(a.status) ? `<button type="button" class="portal-btn-sm" data-da-st="${escapeHtml(a.id)}" data-next="IN_PROGRESS">Start</button>` : ''}
                        ${!['CANCELLED', 'RESCHEDULED'].includes(a.status) ? `<button type="button" class="portal-btn-sm success" data-da-consult="${escapeHtml(a.id)}">Consult / Rx / Lab</button>` : ''}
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

  document.getElementById('da-refresh')?.addEventListener('click', () => renderDoctorAppointmentsPage(outlet));
  document.getElementById('da-search')?.addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    document.querySelectorAll('#da-table tbody tr').forEach((tr) => {
      tr.style.display = tr.textContent.toLowerCase().includes(q) ? '' : 'none';
    });
  });

  outlet.querySelectorAll('[data-da-st]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const r = await apiRequest(`/appointments/${btn.dataset.daSt}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: btn.dataset.next })
      });
      if (r.ok) {
        window.showToast?.(`Appointment marked ${btn.dataset.next}.`, 'success');
        renderDoctorAppointmentsPage(outlet);
      } else {
        window.showToast?.(r.message || 'Update failed.', 'error');
      }
    });
  });

  outlet.querySelectorAll('[data-da-consult]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const apt = rows.find((x) => String(x.id) === btn.dataset.daConsult);
      if (apt) openConsultationModal(apt, () => renderDoctorAppointmentsPage(outlet));
    });
  });
}

// 3. DOCTOR PATIENTS & CHARTS (/doctor/patients)
async function renderDoctorPatientsPage(outlet) {
  renderLoading(outlet, 'My Patients');
  const res = await apiRequest('/patients?limit=50', { method: 'GET' });
  const rows = Array.isArray(res.data?.items) ? res.data.items : [];

  outlet.innerHTML = `
    <div class="portal-panel">
      <div class="portal-panel-header"><div class="portal-panel-title">Patient Charts &amp; Clinical History</div><span class="portal-status-pill info">${rows.length}</span></div>
      ${
        rows.length === 0
          ? `<div class="portal-state-box"><div class="portal-state-title">No Patients Found</div></div>`
          : `<div class="portal-table-wrap"><table class="portal-table">
              <thead><tr><th>Patient ID</th><th>Name</th><th>Gender</th><th>Phone</th><th>Actions</th></tr></thead>
              <tbody>
                ${rows
                  .map(
                    (p) => `
                  <tr>
                    <td><span class="portal-endpoint-tag">${escapeHtml(p.patientId || 'PAT')}</span></td>
                    <td><strong>${escapeHtml(p.name)}</strong></td>
                    <td>${escapeHtml(p.gender || '—')}</td>
                    <td>${escapeHtml(p.phone || '—')}</td>
                    <td><button type="button" class="portal-btn-sm" data-dp-chart="${escapeHtml(p.id)}">Open Clinical Chart</button></td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table></div>`
      }
    </div>
  `;

  outlet.querySelectorAll('[data-dp-chart]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const patId = btn.dataset.dpChart;

      const openChartModal = async () => {
        const [patRes, notesRes, sumRes] = await Promise.all([
          apiRequest(`/patients/${patId}`, { method: 'GET' }),
          apiRequest(`/medical-notes?patientId=${encodeURIComponent(patId)}`, { method: 'GET' }),
          apiRequest(`/ai/summaries?patientId=${encodeURIComponent(patId)}`, { method: 'GET' })
        ]);
        const p = patRes.data || {};
        const notes = Array.isArray(notesRes.data) ? notesRes.data : [];
        const summaries = Array.isArray(sumRes.data) ? sumRes.data : [];

        openAdminModal({
          title: `Patient Medical Chart — ${p.name || 'Patient'}`,
          subtitle: `${p.patientId || ''} · Gender: ${p.gender || '—'} · Blood Group: ${p.bloodGroup || '—'}`,
          bodyHtml: `
            <div style="display:grid;gap:14px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
                <div class="portal-panel-title" style="font-size:0.9rem;">Recorded Consultations (${notes.length})</div>
                ${
                  notes.length
                    ? `<button type="button" class="portal-btn-sm success" id="dp-ai-summarize-btn">Summarize Selected Records (AI)</button>`
                    : ''
                }
              </div>
              <div id="dp-ai-feedback" class="auth-inline-error" role="alert"></div>
              ${
                notes.length
                  ? notes
                      .map(
                        (n) => `
                    <div style="padding:12px;border:1px solid var(--border-subtle);border-radius:10px;">
                      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;">
                        <label style="display:flex;align-items:center;gap:8px;margin:0;cursor:pointer;">
                          <input type="checkbox" class="dp-note-cb" value="${escapeHtml(n.id)}" checked style="width:auto;" />
                          <strong>Diagnosis: ${escapeHtml(n.diagnosis)}</strong>
                        </label>
                        <span class="portal-page-sub">${new Date(n.createdAt).toLocaleDateString()}</span>
                      </div>
                      <div class="portal-page-sub">Complaint: ${escapeHtml(n.chiefComplaint)}</div>
                      <div style="font-size:0.84rem;margin-top:4px;">Treatment: ${escapeHtml(n.treatment)}</div>
                    </div>`
                      )
                      .join('')
                  : `<p class="portal-page-sub">No consultation notes recorded for this patient yet.</p>`
              }

              <div class="portal-panel-title" style="font-size:0.9rem;margin-top:6px;">AI Clinical Summaries (${summaries.length})</div>
              ${
                summaries.length
                  ? summaries
                      .map(
                        (s) => `
                    <div style="padding:12px;border:1px solid rgba(56,189,248,0.28);border-radius:10px;background:rgba(14,165,233,0.06);">
                      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
                        <span class="portal-status-pill info">AI-Generated Summary · ${escapeHtml(s.provider || 'AI')}/${escapeHtml(s.model || '')}</span>
                        <span class="portal-status-pill ${s.reviewStatus === 'APPROVED' ? 'success' : 'warning'}">${s.reviewStatus === 'APPROVED' ? (s.sharedWithPatient ? 'Approved & Shared' : 'Approved (Internal)') : 'Pending Doctor Review'}</span>
                      </div>
                      <div style="font-size:0.85rem;white-space:pre-wrap;line-height:1.55;">${escapeHtml(s.content)}</div>
                      <div class="portal-page-sub" style="margin-top:6px;">${escapeHtml(s.disclaimer)}</div>
                      ${
                        s.reviewStatus !== 'APPROVED'
                          ? `<div style="margin-top:8px;display:flex;gap:8px;justify-content:flex-end;">
                              <button type="button" class="portal-btn-sm success" data-dp-approve="${escapeHtml(s.id)}">Approve &amp; Share with Patient</button>
                            </div>`
                          : ''
                      }
                    </div>`
                      )
                      .join('')
                  : `<p class="portal-page-sub">Select one or more clinical records above and click <strong>Summarize Selected Records (AI)</strong> to generate a reviewable summary.</p>`
              }
            </div>
          `
        });

        document.getElementById('dp-ai-summarize-btn')?.addEventListener('click', async () => {
          const sumBtn = document.getElementById('dp-ai-summarize-btn');
          const fb = document.getElementById('dp-ai-feedback');
          if (fb) { fb.textContent = ''; fb.classList.remove('visible'); }

          const selectedIds = [...document.querySelectorAll('.dp-note-cb:checked')].map((cb) => cb.value);
          if (!selectedIds.length) {
            window.showToast?.('Select at least one clinical record to summarize.', 'error');
            return;
          }

          sumBtn.disabled = true;
          sumBtn.textContent = 'Generating AI Summary...';
          const r = await apiRequest('/ai/summarize-records', {
            method: 'POST',
            body: JSON.stringify({ patientId: patId, recordIds: selectedIds })
          });
          sumBtn.disabled = false;
          sumBtn.textContent = 'Summarize Selected Records (AI)';

          if (r.ok) {
            window.showToast?.('AI summary drafted. Review and approve below before sharing with patient.', 'success');
            openChartModal();
          } else {
            const msg = r.message || 'AI summarization failed.';
            if (fb) { fb.textContent = msg; fb.classList.add('visible'); }
            window.showToast?.(msg, 'error');
          }
        });

        document.querySelectorAll('[data-dp-approve]').forEach((abtn) => {
          abtn.addEventListener('click', async () => {
            abtn.disabled = true;
            const r = await apiRequest(`/ai/summaries/${abtn.dataset.dpApprove}/approve`, {
              method: 'PATCH',
              body: JSON.stringify({ shareWithPatient: true })
            });
            if (r.ok) {
              window.showToast?.('Summary approved and shared with the patient.', 'success');
              openChartModal();
            } else {
              abtn.disabled = false;
              window.showToast?.(r.message || 'Approval failed.', 'error');
            }
          });
        });
      };

      await openChartModal();
    });
  });
}

// 4. DOCTOR PRESCRIPTIONS (/doctor/prescriptions)
async function renderDoctorPrescriptionsPage(outlet) {
  renderLoading(outlet, 'Issued Prescriptions');
  const res = await apiRequest('/prescriptions', { method: 'GET' });
  const rows = Array.isArray(res.data) ? res.data : [];

  outlet.innerHTML = `
    <div class="portal-panel">
      <div class="portal-panel-header"><div class="portal-panel-title">Digital Prescriptions Issued</div><span class="portal-status-pill info">${rows.length}</span></div>
      ${
        rows.length === 0
          ? `<div class="portal-state-box"><div class="portal-state-title">No Prescriptions Yet</div><p class="portal-state-desc">Open an appointment consultation to issue multi-medicine digital prescriptions.</p></div>`
          : `<div class="portal-table-wrap"><table class="portal-table">
              <thead><tr><th>Patient</th><th>Medicines</th><th>Date</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                ${rows
                  .map(
                    (rx) => `
                  <tr>
                    <td><strong>${escapeHtml(rx.patient?.user?.name || 'Patient')}</strong></td>
                    <td>${(rx.medicines || []).map((m) => `${escapeHtml(m.name)} (${escapeHtml(m.dosage)})`).join(', ')}</td>
                    <td>${new Date(rx.createdAt).toLocaleDateString()}</td>
                    <td><span class="portal-status-pill ${rx.status === 'ACTIVE' ? 'success' : 'danger'}">${escapeHtml(rx.status)}</span></td>
                    <td>
                      <div style="display:flex;gap:6px;">
                        <a class="portal-btn-sm" href="${API_BASE}/prescriptions/${encodeURIComponent(rx.id)}/download?print=1" target="_blank" rel="noopener" style="text-decoration:none;">Print / PDF</a>
                        ${rx.status === 'ACTIVE' ? `<button type="button" class="portal-btn-sm danger" data-rx-stop="${escapeHtml(rx.id)}">Discontinue</button>` : ''}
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

  outlet.querySelectorAll('[data-rx-stop]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const r = await apiRequest(`/prescriptions/${btn.dataset.rxStop}`, {
        method: 'PUT',
        body: JSON.stringify({ status: 'DISCONTINUED' })
      });
      if (r.ok) {
        window.showToast?.('Prescription discontinued.', 'success');
        renderDoctorPrescriptionsPage(outlet);
      } else {
        window.showToast?.(r.message || 'Failed.', 'error');
      }
    });
  });
}

// 5. DOCTOR LAB REPORTS & VERIFICATION (/doctor/lab-reports)
async function renderDoctorLabReportsPage(outlet) {
  renderLoading(outlet, 'Diagnostic Orders & Verification');
  const res = await apiRequest('/lab/orders', { method: 'GET' });
  const orders = Array.isArray(res.data) ? res.data : [];

  outlet.innerHTML = `
    <div class="portal-panel">
      <div class="portal-panel-header">
        <div><div class="portal-panel-title">Diagnostic Orders &amp; Clinical Verification</div><div class="portal-panel-sub">Review technician-entered test values and authorize release to patient portal</div></div>
        <span class="portal-status-pill info">${orders.length} Order${orders.length === 1 ? '' : 's'}</span>
      </div>
      ${
        orders.length === 0
          ? `<div class="portal-state-box"><div class="portal-state-title">No Lab Orders Yet</div><p class="portal-state-desc">Order diagnostic tests from any patient consultation.</p></div>`
          : `<div class="portal-table-wrap"><table class="portal-table">
              <thead><tr><th>Patient</th><th>Tests</th><th>Priority</th><th>Status</th><th>Report Actions</th></tr></thead>
              <tbody>
                ${orders
                  .map((o) => {
                    const lr = o.labResult;
                    const canVerify = lr && ['ENTERED', 'DRAFT'].includes(lr.status) && !['RELEASED', 'CANCELLED'].includes(o.status);
                    return `
                    <tr>
                      <td><strong>${escapeHtml(o.patient?.user?.name || 'Patient')}</strong></td>
                      <td>${(o.tests || []).map((t) => escapeHtml(t.testName)).join(', ')}</td>
                      <td><span class="portal-status-pill ${o.priority === 'URGENT' ? 'danger' : 'info'}">${escapeHtml(o.priority)}</span></td>
                      <td><span class="portal-status-pill ${o.status === 'RELEASED' ? 'success' : 'warning'}">${escapeHtml(o.status)}</span></td>
                      <td>
                        <div style="display:flex;gap:6px;flex-wrap:wrap;">
                          ${lr ? `<button type="button" class="portal-btn-sm" data-dlr-view="${escapeHtml(o.id)}">View Findings</button>` : '<span class="portal-page-sub">Awaiting Lab Tech</span>'}
                          ${canVerify ? `<button type="button" class="portal-btn-sm success" data-dlr-verify="${escapeHtml(lr.id)}">Verify &amp; Release</button>` : ''}
                          ${lr ? `<a class="portal-btn-sm" href="${API_BASE}/lab/results/${encodeURIComponent(lr.id)}/download?print=1" target="_blank" rel="noopener" style="text-decoration:none;">Print</a>` : ''}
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

  outlet.querySelectorAll('[data-dlr-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ord = orders.find((x) => String(x.id) === btn.dataset.dlrView);
      const lr = ord?.labResult;
      if (!lr) return;
      openAdminModal({
        title: `Lab Findings — ${ord.patient?.user?.name || 'Patient'}`,
        subtitle: `Status: ${lr.status}`,
        bodyHtml: `
          <div style="display:grid;gap:12px;">
            <table class="portal-table">
              <thead><tr><th>Parameter</th><th>Value</th><th>Unit</th><th>Ref. Range</th></tr></thead>
              <tbody>${(lr.results || []).map((r) => `<tr><td>${escapeHtml(r.parameter)}</td><td><strong>${escapeHtml(r.value)}</strong></td><td>${escapeHtml(r.unit)}</td><td>${escapeHtml(r.referenceRange)}</td></tr>`).join('')}</tbody>
            </table>
            ${lr.overallRemarks ? `<div class="portal-revenue-box"><span>Observations</span><strong>${escapeHtml(lr.overallRemarks)}</strong></div>` : ''}
          </div>
        `
      });
    });
  });

  outlet.querySelectorAll('[data-dlr-verify]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const r = await apiRequest(`/lab/results/${btn.dataset.dlrVerify}/verify`, { method: 'PATCH' });
      if (r.ok) {
        window.showToast?.('Lab report verified and released to patient!', 'success');
        renderDoctorLabReportsPage(outlet);
      } else {
        window.showToast?.(r.message || 'Verification failed.', 'error');
      }
    });
  });
}

export async function renderDoctorSection(outlet, path, user) {
  if (path === '/doctor/dashboard') return renderDoctorDashboardPage(outlet, user);
  if (path === '/doctor/appointments') return renderDoctorAppointmentsPage(outlet);
  if (path === '/doctor/patients') return renderDoctorPatientsPage(outlet);
  if (path === '/doctor/prescriptions') return renderDoctorPrescriptionsPage(outlet);
  if (path === '/doctor/lab-reports') return renderDoctorLabReportsPage(outlet);
  return renderDoctorDashboardPage(outlet, user);
}
