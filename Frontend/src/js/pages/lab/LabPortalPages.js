// Lab Technician Portal Interactive Modules: Dashboard, Lab Orders, Sample Progression, Test Result Entry & Uploads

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

function openResultEntryModal(order, onSaved) {
  const existing = order.labResult;
  const initialRows =
    existing?.results?.length
      ? existing.results
      : (order.tests || []).map((t) => ({
          parameter: t.testName,
          value: '',
          unit: '',
          referenceRange: '',
          remarks: ''
        }));

  openAdminModal({
    title: `Lab Test Result Entry — ${order.patient?.user?.name || 'Patient'}`,
    subtitle: `Order Status: ${order.status} · Tests: ${(order.tests || []).map((t) => t.testName).join(', ')}`,
    bodyHtml: `
      <form id="lab-result-form" style="display:grid;gap:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <label style="font-size:0.82rem;font-weight:600;">Observed Test Parameters &amp; Reference Ranges</label>
          <button type="button" class="portal-btn-sm" id="lr-add-row">+ Add Parameter</button>
        </div>
        <div id="lr-rows-wrap" style="display:grid;gap:10px;"></div>
        <div class="portal-field">
          <label for="lr-remarks">Laboratory Observations / Overall Remarks</label>
          <textarea id="lr-remarks" rows="2" placeholder="Technician notes and clinical methodology observations">${escapeHtml(existing?.overallRemarks || '')}</textarea>
        </div>
        <div class="portal-field">
          <label for="lr-file">Optional Report Document (PDF / Image)</label>
          <input id="lr-file" type="file" accept=".pdf,.png,.jpg,.jpeg" />
        </div>
        <div style="display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap;">
          <button type="button" class="portal-btn-secondary" id="lr-save-draft">Save Draft</button>
          <button type="submit" class="btn btn-primary" id="lr-submit-final" style="padding:9px 18px;font-size:0.86rem;">Submit for Doctor Verification</button>
        </div>
      </form>
    `
  });

  const rowsWrap = document.getElementById('lr-rows-wrap');
  const appendRow = (row = { parameter: '', value: '', unit: '', referenceRange: '', remarks: '' }) => {
    const div = document.createElement('div');
    div.className = 'lr-param-row portal-form-grid';
    div.style.cssText = 'padding:10px;border:1px solid var(--border-subtle);border-radius:8px;';
    div.innerHTML = `
      <div class="portal-field"><label>Parameter / Test</label><input class="lr-param" required value="${escapeHtml(row.parameter)}" placeholder="e.g. Hemoglobin" /></div>
      <div class="portal-field"><label>Observed Value</label><input class="lr-val" required value="${escapeHtml(row.value)}" placeholder="e.g. 13.8" /></div>
      <div class="portal-field"><label>Unit</label><input class="lr-unit" value="${escapeHtml(row.unit)}" placeholder="g/dL" /></div>
      <div class="portal-field"><label>Reference Range</label><input class="lr-ref" value="${escapeHtml(row.referenceRange)}" placeholder="13.0 - 17.0" /></div>
      <div class="portal-field portal-field-full" style="display:flex;gap:8px;align-items:center;">
        <input class="lr-rem" value="${escapeHtml(row.remarks)}" placeholder="Parameter remark (optional)" />
        <button type="button" class="portal-btn-sm danger lr-rm">Remove</button>
      </div>
    `;
    div.querySelector('.lr-rm')?.addEventListener('click', () => {
      if (rowsWrap.children.length > 1) div.remove();
    });
    rowsWrap.appendChild(div);
  };

  initialRows.forEach(appendRow);
  document.getElementById('lr-add-row')?.addEventListener('click', () => appendRow());

  const submitResults = async (submitForVerification) => {
    const results = [...rowsWrap.querySelectorAll('.lr-param-row')].map((el) => ({
      parameter: el.querySelector('.lr-param').value.trim(),
      value: el.querySelector('.lr-val').value.trim(),
      unit: el.querySelector('.lr-unit').value.trim(),
      referenceRange: el.querySelector('.lr-ref').value.trim(),
      remarks: el.querySelector('.lr-rem').value.trim()
    }));

    if (results.some((r) => !r.parameter || !r.value)) {
      window.showToast?.('Each parameter row must have a test name and observed value.', 'error');
      return;
    }

    const fileInput = document.getElementById('lr-file');
    if (fileInput?.files?.length) {
      const fd = new FormData();
      fd.append('file', fileInput.files[0]);
      if (order.patient?._id || order.patient?.id) {
        fd.append('patientId', order.patient._id || order.patient.id);
      }
      fd.append('documentType', 'LAB_REPORT');
      fd.append('description', `Lab report upload for order ${order.id}`);
      await fetch(`${API_BASE}/documents/upload`, {
        method: 'POST',
        credentials: 'include',
        body: fd
      }).catch(() => null);
    }

    const r = await apiRequest(`/lab/orders/${order.id}/result`, {
      method: 'POST',
      body: JSON.stringify({
        results,
        overallRemarks: document.getElementById('lr-remarks').value.trim(),
        submitForVerification
      })
    });

    if (r.ok) {
      closeAdminModal();
      window.showToast?.(r.message || 'Lab results saved.', 'success');
      if (onSaved) onSaved();
    } else {
      window.showToast?.(r.message || 'Failed to save lab results.', 'error');
    }
  };

  document.getElementById('lr-save-draft')?.addEventListener('click', () => submitResults(false));
  document.getElementById('lab-result-form')?.addEventListener('submit', (ev) => {
    ev.preventDefault();
    submitResults(true);
  });
}

// 1. LAB DASHBOARD (/lab/dashboard)
async function renderLabDashboardPage(outlet, user) {
  renderLoading(outlet, 'Laboratory Dashboard');
  const res = await apiRequest('/dashboard/lab', { method: 'GET' });
  const data = res.data || {};
  const stats = data.stats || {};
  const recentOrders = Array.isArray(data.recentOrders) ? data.recentOrders : [];

  outlet.innerHTML = `
    <div class="portal-panel" style="margin-bottom:20px;">
      <div class="portal-panel-header">
        <div>
          <div class="portal-panel-title">Laboratory Diagnostics · ${escapeHtml(user?.name || 'Lab Technician')}</div>
          <div class="portal-panel-sub">Sample collection queue, active processing, and doctor-verified releases</div>
        </div>
        <div style="display:flex;gap:8px;">
          <button type="button" class="portal-btn-secondary" id="lab-go-orders">Manage Lab Orders</button>
          <button type="button" class="btn btn-primary" id="lab-go-results" style="padding:8px 14px;font-size:0.83rem;">Test Results</button>
        </div>
      </div>
    </div>

    <div class="portal-kpi-grid">
      <div class="portal-kpi-card"><div class="portal-kpi-label">Pending Orders</div><div class="portal-kpi-value">${Number(stats.pendingOrders || 0)}</div><div class="portal-kpi-hint">Awaiting sample collection</div></div>
      <div class="portal-kpi-card"><div class="portal-kpi-label">Samples Collected</div><div class="portal-kpi-value">${Number(stats.samplesCollected || 0)}</div><div class="portal-kpi-hint">Ready for processing</div></div>
      <div class="portal-kpi-card"><div class="portal-kpi-label">In Progress / Awaiting Verify</div><div class="portal-kpi-value">${Number(stats.resultsInProgress || 0)}</div><div class="portal-kpi-hint">Processing or awaiting doctor verify</div></div>
      <div class="portal-kpi-card"><div class="portal-kpi-label">Released Reports</div><div class="portal-kpi-value">${Number(stats.releasedReports || 0)}</div><div class="portal-kpi-hint">Verified &amp; published</div></div>
    </div>

    <div class="portal-panel">
      <div class="portal-panel-header"><div class="portal-panel-title">Active Diagnostic Queue</div></div>
      ${
        recentOrders.length
          ? `<div class="portal-table-wrap"><table class="portal-table">
              <thead><tr><th>Patient</th><th>Ordering Doctor</th><th>Tests</th><th>Priority</th><th>Status</th></tr></thead>
              <tbody>
                ${recentOrders
                  .map(
                    (o) => `
                  <tr>
                    <td><strong>${escapeHtml(o.patientName)}</strong><div class="portal-page-sub">${escapeHtml(o.patientCode)}</div></td>
                    <td>${escapeHtml(o.doctorName)}</td>
                    <td>${(o.tests || []).map((t) => escapeHtml(t.testName)).join(', ')}</td>
                    <td><span class="portal-status-pill ${o.priority === 'URGENT' ? 'danger' : 'info'}">${escapeHtml(o.priority)}</span></td>
                    <td><span class="portal-status-pill ${o.status === 'RELEASED' ? 'success' : 'warning'}">${escapeHtml(o.status)}</span></td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table></div>`
          : `<div class="portal-state-box"><p class="portal-state-desc">No active lab orders queued right now.</p></div>`
      }
    </div>
  `;

  document.getElementById('lab-go-orders')?.addEventListener('click', () => navigate('/lab/orders'));
  document.getElementById('lab-go-results')?.addEventListener('click', () => navigate('/lab/results'));
}

// 2. LAB ORDERS & SAMPLE MANAGEMENT (/lab/orders)
async function renderLabOrdersPage(outlet) {
  renderLoading(outlet, 'Lab Orders');
  const res = await apiRequest('/lab/orders', { method: 'GET' });
  const orders = Array.isArray(res.data) ? res.data : [];

  outlet.innerHTML = `
    <div class="portal-toolbar">
      <input type="search" class="portal-search-input" id="lo-search" placeholder="Search patient, test, or doctor..." />
      <button type="button" class="portal-btn-secondary" id="lo-refresh">Refresh Orders</button>
    </div>

    <div class="portal-panel">
      <div class="portal-panel-header">
        <div><div class="portal-panel-title">Diagnostic Lab Orders</div><div class="portal-panel-sub">Track specimen collection, processing, and result entry (verification enforced by attending physician)</div></div>
        <span class="portal-status-pill info">${orders.length} Order${orders.length === 1 ? '' : 's'}</span>
      </div>
      ${
        orders.length === 0
          ? `<div class="portal-state-box"><div class="portal-state-title">No Lab Orders Found</div><p class="portal-state-desc">Orders placed by clinic doctors appear here automatically.</p></div>`
          : `<div class="portal-table-wrap"><table class="portal-table" id="lo-table">
              <thead><tr><th>Patient</th><th>Doctor</th><th>Tests &amp; Instructions</th><th>Priority</th><th>Status</th><th>Workflow Actions</th></tr></thead>
              <tbody>
                ${orders
                  .map(
                    (o) => `
                  <tr>
                    <td><strong>${escapeHtml(o.patient?.user?.name || 'Patient')}</strong><div class="portal-page-sub">${escapeHtml(o.patient?.patientId || '')}</div></td>
                    <td>${escapeHtml(o.doctor?.user?.name || 'Doctor')}</td>
                    <td>
                      <strong>${(o.tests || []).map((t) => escapeHtml(t.testName)).join(', ')}</strong>
                      ${o.clinicalInstructions ? `<div class="portal-page-sub">${escapeHtml(o.clinicalInstructions)}</div>` : ''}
                    </td>
                    <td><span class="portal-status-pill ${o.priority === 'URGENT' ? 'danger' : 'info'}">${escapeHtml(o.priority)}</span></td>
                    <td><span class="portal-status-pill ${o.status === 'RELEASED' ? 'success' : 'warning'}">${escapeHtml(o.status)}</span></td>
                    <td>
                      <div style="display:flex;gap:6px;flex-wrap:wrap;">
                        ${['ORDERED', 'SAMPLE_PENDING'].includes(o.status) ? `<button type="button" class="portal-btn-sm success" data-lo-st="${escapeHtml(o.id)}" data-next="SAMPLE_COLLECTED">Collect Sample</button>` : ''}
                        ${o.status === 'SAMPLE_COLLECTED' ? `<button type="button" class="portal-btn-sm" data-lo-st="${escapeHtml(o.id)}" data-next="PROCESSING">Start Processing</button>` : ''}
                        ${['SAMPLE_COLLECTED', 'PROCESSING', 'RESULT_ENTERED', 'COMPLETED'].includes(o.status) ? `<button type="button" class="portal-btn-sm success" data-lo-enter="${escapeHtml(o.id)}">${o.labResult ? 'Edit Results' : 'Enter Results'}</button>` : ''}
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

  document.getElementById('lo-refresh')?.addEventListener('click', () => renderLabOrdersPage(outlet));
  document.getElementById('lo-search')?.addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    document.querySelectorAll('#lo-table tbody tr').forEach((tr) => {
      tr.style.display = tr.textContent.toLowerCase().includes(q) ? '' : 'none';
    });
  });

  outlet.querySelectorAll('[data-lo-st]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const r = await apiRequest(`/lab/orders/${btn.dataset.loSt}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: btn.dataset.next })
      });
      if (r.ok) {
        window.showToast?.(`Order updated to ${btn.dataset.next}.`, 'success');
        renderLabOrdersPage(outlet);
      } else {
        window.showToast?.(r.message || 'Transition failed.', 'error');
      }
    });
  });

  outlet.querySelectorAll('[data-lo-enter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ord = orders.find((x) => String(x.id) === btn.dataset.loEnter);
      if (ord) openResultEntryModal(ord, () => renderLabOrdersPage(outlet));
    });
  });
}

// 3. LAB TEST RESULTS (/lab/results)
async function renderLabResultsPage(outlet) {
  renderLoading(outlet, 'Test Results');
  const res = await apiRequest('/lab/results', { method: 'GET' });
  const results = Array.isArray(res.data) ? res.data : [];

  outlet.innerHTML = `
    <div class="portal-panel">
      <div class="portal-panel-header"><div class="portal-panel-title">Diagnostic Reports &amp; Drafts</div><span class="portal-status-pill info">${results.length} Report${results.length === 1 ? '' : 's'}</span></div>
      ${
        results.length === 0
          ? `<div class="portal-state-box"><div class="portal-state-title">No Lab Results Recorded</div><p class="portal-state-desc">Open a collected or processing lab order to enter diagnostic findings.</p></div>`
          : `<div class="portal-table-wrap"><table class="portal-table">
              <thead><tr><th>Patient</th><th>Tests</th><th>Parameters</th><th>Status</th><th>Verified By</th><th>Document</th></tr></thead>
              <tbody>
                ${results
                  .map(
                    (r) => `
                  <tr>
                    <td><strong>${escapeHtml(r.patient?.user?.name || 'Patient')}</strong></td>
                    <td>${(r.labOrder?.tests || []).map((t) => escapeHtml(t.testName)).join(', ')}</td>
                    <td>${(r.results || []).length} values</td>
                    <td><span class="portal-status-pill ${r.status === 'RELEASED' ? 'success' : 'warning'}">${escapeHtml(r.status)}</span></td>
                    <td>${escapeHtml(r.verifiedBy?.name || 'Pending Physician Verification')}</td>
                    <td><a class="portal-btn-sm" href="${API_BASE}/lab/results/${encodeURIComponent(r.id)}/download?print=1" target="_blank" rel="noopener" style="text-decoration:none;">Print / View</a></td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table></div>`
      }
    </div>
  `;
}

export async function renderLabSection(outlet, path, user) {
  if (path === '/lab/dashboard') return renderLabDashboardPage(outlet, user);
  if (path === '/lab/orders') return renderLabOrdersPage(outlet);
  if (path === '/lab/results') return renderLabResultsPage(outlet);
  return renderLabDashboardPage(outlet, user);
}
