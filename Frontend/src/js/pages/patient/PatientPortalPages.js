// Patient Portal Complete Modules:
// My Appointments & Slot Wizard, Medical Records (Read-Only), Prescriptions, Lab Results, Invoices & Receipts

import { API_BASE, apiRequest } from '../../core/api.js';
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

// 1. MY APPOINTMENTS & CONCURRENCY-SAFE BOOKING WIZARD (/patient/appointments)
async function renderPatientAppointmentsPage(outlet) {
  renderLoading(outlet, 'My Appointments');
  const today = new Date().toISOString().slice(0, 10);

  async function load() {
    const [aptRes, deptRes, docRes, svcRes] = await Promise.all([
      apiRequest('/appointments', { method: 'GET' }),
      apiRequest('/departments', { method: 'GET' }),
      apiRequest('/doctors', { method: 'GET' }),
      apiRequest('/services', { method: 'GET' })
    ]);

    const appointments = Array.isArray(aptRes.data?.items) ? aptRes.data.items : [];
    const departments = Array.isArray(deptRes.data) ? deptRes.data : [];
    const doctors = Array.isArray(docRes.data) ? docRes.data : [];
    const services = Array.isArray(svcRes.data) ? svcRes.data : [];

    const upcoming = appointments.filter((a) => !['COMPLETED', 'CANCELLED', 'RESCHEDULED'].includes(a.status));
    const past = appointments.filter((a) => ['COMPLETED', 'CANCELLED', 'RESCHEDULED'].includes(a.status));

    outlet.innerHTML = `
      <div class="portal-toolbar">
        <div><span class="portal-status-pill info">${upcoming.length} Upcoming · ${past.length} Past</span></div>
        <div style="display:flex;gap:10px;">
          <button type="button" class="portal-btn-secondary" id="pa-refresh">Refresh</button>
          <button type="button" class="btn btn-primary" id="pa-book-btn" style="padding:9px 16px;font-size:0.85rem;">+ Book New Appointment</button>
        </div>
      </div>

      <div class="portal-panel" style="margin-bottom:20px;">
        <div class="portal-panel-header"><div class="portal-panel-title">Upcoming Appointments</div></div>
        ${
          upcoming.length === 0
            ? `<div class="portal-state-box"><div class="portal-state-title">No Upcoming Appointments</div><p class="portal-state-desc">Book an in-clinic appointment with your preferred specialist using live availability slots.</p></div>`
            : `<div class="portal-table-wrap"><table class="portal-table">
                <thead><tr><th>Doctor &amp; Department</th><th>Date &amp; Slot</th><th>Reason</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  ${upcoming
                    .map(
                      (a) => `
                    <tr>
                      <td><strong>${escapeHtml(a.doctor?.user?.name || 'Doctor')}</strong><div class="portal-page-sub">${escapeHtml(a.doctor?.department?.name || '')}</div></td>
                      <td>${new Date(a.appointmentDate).toLocaleDateString()} · ${escapeHtml(a.startTime)}–${escapeHtml(a.endTime)}${a.queueNumber ? ` <span class="portal-endpoint-tag">Q#${a.queueNumber}</span>` : ''}</td>
                      <td>${escapeHtml(a.reason || 'Consultation')}</td>
                      <td><span class="portal-status-pill info">${escapeHtml(a.status)}</span></td>
                      <td>
                        <div style="display:flex;gap:6px;">
                          <button type="button" class="portal-btn-sm" data-pa-resched="${escapeHtml(a.id)}">Reschedule</button>
                          <button type="button" class="portal-btn-sm danger" data-pa-cancel="${escapeHtml(a.id)}">Cancel</button>
                        </div>
                      </td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table></div>`
        }
      </div>

      <div class="portal-panel">
        <div class="portal-panel-header"><div class="portal-panel-title">Past Appointments &amp; History</div></div>
        ${
          past.length === 0
            ? `<div class="portal-state-box"><p class="portal-state-desc">Completed or cancelled appointments will appear here.</p></div>`
            : `<div class="portal-table-wrap"><table class="portal-table">
                <thead><tr><th>Doctor</th><th>Date &amp; Slot</th><th>Reason</th><th>Status</th></tr></thead>
                <tbody>
                  ${past
                    .map(
                      (a) => `
                    <tr>
                      <td><strong>${escapeHtml(a.doctor?.user?.name || 'Doctor')}</strong><div class="portal-page-sub">${escapeHtml(a.doctor?.department?.name || '')}</div></td>
                      <td>${new Date(a.appointmentDate).toLocaleDateString()} · ${escapeHtml(a.startTime)}</td>
                      <td>${escapeHtml(a.reason || '—')}</td>
                      <td><span class="portal-status-pill ${a.status === 'COMPLETED' ? 'success' : 'danger'}">${escapeHtml(a.status)}</span></td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table></div>`
        }
      </div>
    `;

    document.getElementById('pa-refresh')?.addEventListener('click', load);

    const wireSlotLoader = (docSelId, dateInputId, slotSelId, svcSelId) => {
      const loadSlots = async () => {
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
          : `<option value="">${escapeHtml(r.data?.reason || 'No open slots on this date')}</option>`;
      };
      document.getElementById(docSelId)?.addEventListener('change', loadSlots);
      document.getElementById(dateInputId)?.addEventListener('change', loadSlots);
      if (svcSelId) document.getElementById(svcSelId)?.addEventListener('change', loadSlots);
      loadSlots();
    };

    document.getElementById('pa-book-btn')?.addEventListener('click', () => {
      if (!doctors.length) {
        window.showToast?.('No doctors are currently available for booking.', 'error');
        return;
      }
      openAdminModal({
        title: 'Book Clinic Appointment',
        subtitle: 'Select department, doctor, date, and verified open schedule slot',
        bodyHtml: `
          <form id="pa-book-form" class="portal-form-grid">
            <div class="portal-field"><label for="pb-dept">Department</label><select id="pb-dept"><option value="">All Departments</option>${departments.map((d) => `<option value="${escapeHtml(d.id)}">${escapeHtml(d.name)}</option>`).join('')}</select></div>
            <div class="portal-field"><label for="pb-doc">Doctor</label><select id="pb-doc" required></select></div>
            <div class="portal-field"><label for="pb-svc">Service / Visit Type</label><select id="pb-svc"><option value="">Standard Consultation</option>${services.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)} (${s.duration}m · $${s.price})</option>`).join('')}</select></div>
            <div class="portal-field"><label for="pb-date">Date</label><input id="pb-date" type="date" min="${today}" value="${today}" required /></div>
            <div class="portal-field"><label for="pb-slot">Available Slot</label><select id="pb-slot" required></select></div>
            <div class="portal-field"><label for="pb-reason">Reason for Visit</label><input id="pb-reason" placeholder="Reason for consultation" /></div>
            <div class="portal-field-full" style="display:flex;justify-content:flex-end;"><button type="submit" class="btn btn-primary" style="padding:9px 18px;">Confirm Booking</button></div>
          </form>
        `
      });

      const deptSel = document.getElementById('pb-dept');
      const docSel = document.getElementById('pb-doc');
      const filterDocs = () => {
        const deptId = deptSel.value;
        const list = deptId ? doctors.filter((d) => String(d.departmentId || d.department?.id || '') === deptId) : doctors;
        docSel.innerHTML = list.length
          ? list.map((d) => `<option value="${escapeHtml(d.id)}">${escapeHtml(d.user?.name || d.name)} ($${Number(d.consultationFee || 0)})</option>`).join('')
          : `<option value="">No doctors in department</option>`;
        docSel.dispatchEvent(new Event('change'));
      };
      deptSel.addEventListener('change', filterDocs);
      wireSlotLoader('pb-doc', 'pb-date', 'pb-slot', 'pb-svc');
      filterDocs();

      document.getElementById('pa-book-form')?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const startTime = document.getElementById('pb-slot').value;
        if (!startTime) {
          window.showToast?.('Please choose an available slot.', 'error');
          return;
        }
        const r = await apiRequest('/appointments', {
          method: 'POST',
          body: JSON.stringify({
            doctorId: docSel.value,
            serviceId: document.getElementById('pb-svc').value || null,
            appointmentDate: document.getElementById('pb-date').value,
            startTime,
            reason: document.getElementById('pb-reason').value.trim()
          })
        });
        if (r.ok) {
          closeAdminModal();
          window.showToast?.('Appointment booked successfully!', 'success');
          load();
        } else {
          window.showToast?.(r.message || 'Slot conflict or error.', 'error');
        }
      });
    });

    outlet.querySelectorAll('[data-pa-resched]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const apt = appointments.find((a) => String(a.id) === btn.dataset.paResched);
        if (!apt) return;
        openAdminModal({
          title: `Reschedule Appointment (${apt.doctor?.user?.name || 'Doctor'})`,
          bodyHtml: `
            <form id="pa-resched-form" class="portal-form-grid">
              <div class="portal-field"><label for="prs-doc">Doctor</label><select id="prs-doc">${doctors.map((d) => `<option value="${escapeHtml(d.id)}" ${String(d.id) === String(apt.doctor?._id || '') ? 'selected' : ''}>${escapeHtml(d.user?.name || d.name)}</option>`).join('')}</select></div>
              <div class="portal-field"><label for="prs-date">New Date</label><input id="prs-date" type="date" min="${today}" value="${today}" required /></div>
              <div class="portal-field portal-field-full"><label for="prs-slot">Available Slot</label><select id="prs-slot" required></select></div>
              <div class="portal-field-full" style="display:flex;justify-content:flex-end;"><button type="submit" class="btn btn-primary" style="padding:9px 18px;">Confirm Reschedule</button></div>
            </form>
          `
        });
        wireSlotLoader('prs-doc', 'prs-date', 'prs-slot', null);
        document.getElementById('pa-resched-form')?.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const st = document.getElementById('prs-slot').value;
          if (!st) return;
          const r = await apiRequest(`/appointments/${apt.id}/reschedule`, {
            method: 'PATCH',
            body: JSON.stringify({
              doctorId: document.getElementById('prs-doc').value,
              appointmentDate: document.getElementById('prs-date').value,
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

    outlet.querySelectorAll('[data-pa-cancel]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const r = await apiRequest(`/appointments/${btn.dataset.paCancel}/cancel`, {
          method: 'PATCH',
          body: JSON.stringify({ cancellationReason: 'Cancelled by patient' })
        });
        if (r.ok) {
          window.showToast?.('Appointment cancelled.', 'success');
          load();
        } else {
          window.showToast?.(r.message || 'Cancellation failed.', 'error');
        }
      });
    });
  }

  await load();
}

// 2. PATIENT MEDICAL RECORDS (/patient/records) — READ-ONLY + APPROVED AI SUMMARIES
async function renderPatientRecordsPage(outlet) {
  renderLoading(outlet, 'Medical Records');
  const [res, sumRes] = await Promise.all([
    apiRequest('/medical-notes', { method: 'GET' }),
    apiRequest('/ai/summaries', { method: 'GET' })
  ]);
  const notes = Array.isArray(res.data) ? res.data : [];
  const approvedSummaries = Array.isArray(sumRes.data) ? sumRes.data : [];

  outlet.innerHTML = `
    ${
      approvedSummaries.length
        ? `
        <div class="portal-panel" style="margin-bottom:20px;">
          <div class="portal-panel-header">
            <div><div class="portal-panel-title">Doctor-Approved Visit Summaries (AI-Assisted)</div><div class="portal-panel-sub">AI-generated clinical summaries reviewed and approved by your attending physician</div></div>
            <span class="portal-status-pill info">${approvedSummaries.length} Approved</span>
          </div>
          <div class="portal-panel-body" style="display:grid;gap:12px;">
            ${approvedSummaries
              .map(
                (s) => `
              <div style="padding:14px;border:1px solid rgba(56,189,248,0.28);border-radius:12px;background:rgba(14,165,233,0.06);">
                <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
                  <span class="portal-status-pill info">AI-Generated · Approved by ${escapeHtml(s.reviewedBy?.name || s.doctor?.user?.name || 'Physician')}</span>
                  <span class="portal-page-sub">${s.reviewedAt ? new Date(s.reviewedAt).toLocaleDateString() : ''}</span>
                </div>
                <div style="font-size:0.88rem;white-space:pre-wrap;line-height:1.55;">${escapeHtml(s.content)}</div>
                <div class="portal-page-sub" style="margin-top:6px;">${escapeHtml(s.disclaimer)}</div>
              </div>`
              )
              .join('')}
          </div>
        </div>`
        : ''
    }

    <div class="portal-panel">
      <div class="portal-panel-header">
        <div><div class="portal-panel-title">Consultation Records (Read-Only)</div><div class="portal-panel-sub">Diagnoses, clinical notes, and treatment plans verified by your physician</div></div>
        <span class="portal-status-pill info">${notes.length} Record${notes.length === 1 ? '' : 's'}</span>
      </div>
      ${
        notes.length === 0
          ? `<div class="portal-state-box"><div class="portal-state-title">No Clinical Records Yet</div><p class="portal-state-desc">Consultation summaries entered by your attending physician will appear here after your visit.</p></div>`
          : `<div class="portal-panel-body" style="display:grid;gap:14px;">
              ${notes
                .map(
                  (n) => `
                <div style="padding:16px;border:1px solid var(--border-subtle);border-radius:12px;">
                  <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:8px;">
                    <strong>${escapeHtml(n.diagnosis)}</strong>
                    <span class="portal-status-pill info">${new Date(n.createdAt).toLocaleDateString()} · ${escapeHtml(n.doctor?.user?.name || 'Physician')}</span>
                  </div>
                  <p class="portal-page-sub" style="margin-bottom:6px;"><strong>Chief Complaint:</strong> ${escapeHtml(n.chiefComplaint)}</p>
                  ${n.examination ? `<p class="portal-page-sub" style="margin-bottom:6px;"><strong>Examination:</strong> ${escapeHtml(n.examination)}</p>` : ''}
                  <p style="font-size:0.87rem;margin-bottom:6px;"><strong>Treatment Plan:</strong> ${escapeHtml(n.treatment)}</p>
                  ${n.followUpInstructions ? `<p class="portal-page-sub"><strong>Follow-up:</strong> ${escapeHtml(n.followUpInstructions)}</p>` : ''}
                </div>`
                )
                .join('')}
            </div>`
      }
    </div>
  `;
}

// 3. PATIENT PRESCRIPTIONS (/patient/prescriptions) + AI PRESCRIPTION EXPLANATION
async function renderPatientPrescriptionsPage(outlet) {
  renderLoading(outlet, 'Prescriptions');
  const res = await apiRequest('/prescriptions', { method: 'GET' });
  const rows = Array.isArray(res.data) ? res.data : [];

  const explanationPairs = await Promise.all(
    rows.map(async (rx) => {
      const exRes = await apiRequest(`/ai/explanations/prescription/${encodeURIComponent(rx.id)}`, { method: 'GET' });
      const latest = Array.isArray(exRes.data) && exRes.data.length ? exRes.data[0] : null;
      return [String(rx.id), latest];
    })
  );
  const explanationMap = new Map(explanationPairs);

  outlet.innerHTML = `
    <div class="portal-panel">
      <div class="portal-panel-header"><div class="portal-panel-title">My Digital Prescriptions</div><span class="portal-status-pill info">${rows.length}</span></div>
      ${
        rows.length === 0
          ? `<div class="portal-state-box"><div class="portal-state-title">No Prescriptions Issued</div><p class="portal-state-desc">Doctor-released prescriptions appear here with downloadable print formatting.</p></div>`
          : `<div class="portal-panel-body" style="display:grid;gap:16px;">
              ${rows
                .map((rx) => {
                  const exp = explanationMap.get(String(rx.id));
                  return `
                <div style="padding:16px;border:1px solid var(--border-subtle);border-radius:12px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:10px;">
                    <div>
                      <strong>${escapeHtml(rx.doctor?.user?.name || 'Attending Doctor')}</strong>
                      <div class="portal-page-sub">Issued ${new Date(rx.createdAt).toLocaleDateString()} · Status: ${escapeHtml(rx.status)}</div>
                    </div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                      <button type="button" class="portal-btn-sm" data-rx-explain="${escapeHtml(rx.id)}">Explain Prescription (AI)</button>
                      <a class="portal-btn-sm success" href="${API_BASE}/prescriptions/${encodeURIComponent(rx.id)}/download?print=1" target="_blank" rel="noopener" style="text-decoration:none;">Download / Print PDF</a>
                    </div>
                  </div>
                  <div class="portal-table-wrap">
                    <table class="portal-table">
                      <thead><tr><th>Medicine</th><th>Dosage</th><th>Frequency</th><th>Duration</th><th>Instructions</th></tr></thead>
                      <tbody>${(rx.medicines || []).map((m) => `<tr><td><strong>${escapeHtml(m.name)}</strong></td><td>${escapeHtml(m.dosage)}</td><td>${escapeHtml(m.frequency)}</td><td>${escapeHtml(m.duration)}</td><td>${escapeHtml(m.instructions)}</td></tr>`).join('')}</tbody>
                    </table>
                  </div>
                  ${rx.generalInstructions ? `<p class="portal-page-sub" style="margin-top:8px;"><strong>Instructions:</strong> ${escapeHtml(rx.generalInstructions)}</p>` : ''}
                  <div id="rx-ai-box-${escapeHtml(rx.id)}" style="margin-top:10px;">
                    ${
                      exp
                        ? `<div style="padding:12px;border:1px solid rgba(56,189,248,0.28);border-radius:10px;background:rgba(14,165,233,0.06);">
                            <div style="margin-bottom:4px;"><span class="portal-status-pill info">AI-Generated Explanation</span></div>
                            <div style="font-size:0.86rem;white-space:pre-wrap;line-height:1.55;">${escapeHtml(exp.content)}</div>
                            <div class="portal-page-sub" style="margin-top:6px;">${escapeHtml(exp.disclaimer)}</div>
                          </div>`
                        : ''
                    }
                  </div>
                </div>`;
                })
                .join('')}
            </div>`
      }
    </div>
  `;

  outlet.querySelectorAll('[data-rx-explain]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const rxId = btn.dataset.rxExplain;
      const box = document.getElementById(`rx-ai-box-${rxId}`);
      btn.disabled = true;
      btn.textContent = 'Explaining...';
      const r = await apiRequest(`/ai/explain-prescription/${encodeURIComponent(rxId)}`, {
        method: 'POST',
        body: JSON.stringify({})
      });
      btn.disabled = false;
      btn.textContent = 'Explain Prescription (AI)';

      if (r.ok && r.data) {
        window.showToast?.('AI explanation generated.', 'success');
        if (box) {
          box.innerHTML = `
            <div style="padding:12px;border:1px solid rgba(56,189,248,0.28);border-radius:10px;background:rgba(14,165,233,0.06);">
              <div style="margin-bottom:4px;"><span class="portal-status-pill info">AI-Generated Explanation</span></div>
              <div style="font-size:0.86rem;white-space:pre-wrap;line-height:1.55;">${escapeHtml(r.data.content)}</div>
              <div class="portal-page-sub" style="margin-top:6px;">${escapeHtml(r.data.disclaimer)}</div>
            </div>`;
        }
      } else {
        window.showToast?.(r.message || 'Could not generate AI explanation.', 'error');
        if (box) {
          box.innerHTML = `<div class="auth-inline-error visible">${escapeHtml(r.message || 'AI provider is unavailable.')}</div>`;
        }
      }
    });
  });
}

// 4. PATIENT LAB RESULTS (/patient/lab-results) + AI EXPLANATION ON VERIFIED REPORTS ONLY
async function renderPatientLabResultsPage(outlet) {
  renderLoading(outlet, 'Lab Results');
  const [ordRes, resRes] = await Promise.all([
    apiRequest('/lab/orders', { method: 'GET' }),
    apiRequest('/lab/results', { method: 'GET' })
  ]);
  const orders = Array.isArray(ordRes.data) ? ordRes.data : [];
  const verifiedReports = Array.isArray(resRes.data) ? resRes.data : [];

  const explanationPairs = await Promise.all(
    verifiedReports.map(async (r) => {
      const exRes = await apiRequest(`/ai/explanations/lab-report/${encodeURIComponent(r.id)}`, { method: 'GET' });
      const latest = Array.isArray(exRes.data) && exRes.data.length ? exRes.data[0] : null;
      return [String(r.id), latest];
    })
  );
  const labExpMap = new Map(explanationPairs);

  outlet.innerHTML = `
    <div class="portal-panel" style="margin-bottom:20px;">
      <div class="portal-panel-header">
        <div><div class="portal-panel-title">Verified Diagnostic Reports</div><div class="portal-panel-sub">Clinically verified and released by your physician</div></div>
        <span class="portal-status-pill success">${verifiedReports.length} Released</span>
      </div>
      ${
        verifiedReports.length === 0
          ? `<div class="portal-state-box"><div class="portal-state-title">No Released Lab Reports Yet</div><p class="portal-state-desc">Final laboratory reports appear here only after technician testing and physician verification.</p></div>`
          : `<div class="portal-panel-body" style="display:grid;gap:14px;">
              ${verifiedReports
                .map((r) => {
                  const exp = labExpMap.get(String(r.id));
                  return `
                <div style="padding:16px;border:1px solid var(--border-subtle);border-radius:12px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:10px;">
                    <div>
                      <strong>${(r.labOrder?.tests || []).map((t) => escapeHtml(t.testName)).join(', ')}</strong>
                      <div class="portal-page-sub">Verified by ${escapeHtml(r.verifiedBy?.name || 'Physician')} · ${r.releasedAt ? new Date(r.releasedAt).toLocaleDateString() : ''}</div>
                    </div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                      <button type="button" class="portal-btn-sm" data-lab-explain="${escapeHtml(r.id)}">Explain Report (AI)</button>
                      <a class="portal-btn-sm success" href="${API_BASE}/lab/results/${encodeURIComponent(r.id)}/download?print=1" target="_blank" rel="noopener" style="text-decoration:none;">Download Report PDF</a>
                    </div>
                  </div>
                  <table class="portal-table">
                    <thead><tr><th>Parameter</th><th>Value</th><th>Unit</th><th>Ref. Range</th></tr></thead>
                    <tbody>${(r.results || []).map((row) => `<tr><td>${escapeHtml(row.parameter)}</td><td><strong>${escapeHtml(row.value)}</strong></td><td>${escapeHtml(row.unit)}</td><td>${escapeHtml(row.referenceRange)}</td></tr>`).join('')}</tbody>
                  </table>
                  <div id="lab-ai-box-${escapeHtml(r.id)}" style="margin-top:10px;">
                    ${
                      exp
                        ? `<div style="padding:12px;border:1px solid rgba(56,189,248,0.28);border-radius:10px;background:rgba(14,165,233,0.06);">
                            <div style="margin-bottom:4px;"><span class="portal-status-pill info">AI-Generated Educational Explanation</span></div>
                            <div style="font-size:0.86rem;white-space:pre-wrap;line-height:1.55;">${escapeHtml(exp.content)}</div>
                            <div class="portal-page-sub" style="margin-top:6px;">${escapeHtml(exp.disclaimer)}</div>
                          </div>`
                        : ''
                    }
                  </div>
                </div>`;
                })
                .join('')}
            </div>`
      }
    </div>

    <div class="portal-panel">
      <div class="portal-panel-header"><div class="portal-panel-title">Sample &amp; Order Tracking (${orders.length})</div></div>
      ${
        orders.length === 0
          ? `<div class="portal-state-box"><p class="portal-state-desc">No diagnostic tests ordered.</p></div>`
          : `<div class="portal-table-wrap"><table class="portal-table">
              <thead><tr><th>Tests</th><th>Ordering Doctor</th><th>Order Date</th><th>Current Stage</th></tr></thead>
              <tbody>${orders.map((o) => `<tr><td><strong>${(o.tests || []).map((t) => escapeHtml(t.testName)).join(', ')}</strong></td><td>${escapeHtml(o.doctor?.user?.name || 'Doctor')}</td><td>${new Date(o.createdAt).toLocaleDateString()}</td><td><span class="portal-status-pill ${o.status === 'RELEASED' ? 'success' : 'info'}">${escapeHtml(o.status)}</span></td></tr>`).join('')}</tbody>
            </table></div>`
      }
    </div>
  `;

  outlet.querySelectorAll('[data-lab-explain]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const repId = btn.dataset.labExplain;
      const box = document.getElementById(`lab-ai-box-${repId}`);
      btn.disabled = true;
      btn.textContent = 'Explaining...';
      const r = await apiRequest(`/ai/explain-lab-report/${encodeURIComponent(repId)}`, {
        method: 'POST',
        body: JSON.stringify({})
      });
      btn.disabled = false;
      btn.textContent = 'Explain Report (AI)';

      if (r.ok && r.data) {
        window.showToast?.('AI lab explanation generated.', 'success');
        if (box) {
          box.innerHTML = `
            <div style="padding:12px;border:1px solid rgba(56,189,248,0.28);border-radius:10px;background:rgba(14,165,233,0.06);">
              <div style="margin-bottom:4px;"><span class="portal-status-pill info">AI-Generated Educational Explanation</span></div>
              <div style="font-size:0.86rem;white-space:pre-wrap;line-height:1.55;">${escapeHtml(r.data.content)}</div>
              <div class="portal-page-sub" style="margin-top:6px;">${escapeHtml(r.data.disclaimer)}</div>
            </div>`;
        }
      } else {
        window.showToast?.(r.message || 'Could not explain report.', 'error');
        if (box) {
          box.innerHTML = `<div class="auth-inline-error visible">${escapeHtml(r.message || 'AI provider is unavailable.')}</div>`;
        }
      }
    });
  });
}

// 5. PATIENT INVOICES & RECEIPTS (/patient/invoices) — READ-ONLY
async function renderPatientInvoicesPage(outlet) {
  renderLoading(outlet, 'Billing & Invoices');
  const res = await apiRequest('/invoices', { method: 'GET' });
  const invoices = Array.isArray(res.data) ? res.data : [];

  outlet.innerHTML = `
    <div class="portal-panel">
      <div class="portal-panel-header"><div class="portal-panel-title">My Invoices &amp; Receipts (Read-Only)</div><span class="portal-status-pill info">${invoices.length}</span></div>
      ${
        invoices.length === 0
          ? `<div class="portal-state-box"><div class="portal-state-title">No Invoices Found</div><p class="portal-state-desc">Clinic invoices and payment receipts will appear here.</p></div>`
          : `<div class="portal-table-wrap"><table class="portal-table">
              <thead><tr><th>Invoice #</th><th>Items</th><th>Total</th><th>Paid</th><th>Balance</th><th>Status</th><th>Receipt</th></tr></thead>
              <tbody>
                ${invoices
                  .map((inv) => {
                    const bal = Math.max(0, Number(inv.total || 0) - Number(inv.paidAmount || 0));
                    return `
                    <tr>
                      <td><strong>${escapeHtml(inv.invoiceNumber || inv.id)}</strong><div class="portal-page-sub">${new Date(inv.createdAt).toLocaleDateString()}</div></td>
                      <td>${(inv.items || []).map((i) => escapeHtml(i.description)).join(', ')}</td>
                      <td>$${Number(inv.total || 0).toFixed(2)}</td>
                      <td>$${Number(inv.paidAmount || 0).toFixed(2)}</td>
                      <td>$${bal.toFixed(2)}</td>
                      <td><span class="portal-status-pill ${inv.paymentStatus === 'PAID' ? 'success' : 'warning'}">${escapeHtml(inv.paymentStatus)}</span></td>
                      <td><a class="portal-btn-sm" href="${API_BASE}/invoices/${encodeURIComponent(inv.id)}/receipt?print=1" target="_blank" rel="noopener" style="text-decoration:none;">Download Receipt</a></td>
                    </tr>`;
                  })
                  .join('')}
              </tbody>
            </table></div>`
      }
    </div>
  `;
}

export async function renderPatientSection(outlet, path) {
  if (path === '/patient/appointments') return renderPatientAppointmentsPage(outlet);
  if (path === '/patient/records') return renderPatientRecordsPage(outlet);
  if (path === '/patient/prescriptions') return renderPatientPrescriptionsPage(outlet);
  if (path === '/patient/lab-results') return renderPatientLabResultsPage(outlet);
  if (path === '/patient/invoices') return renderPatientInvoicesPage(outlet);
  return renderPatientAppointmentsPage(outlet);
}
