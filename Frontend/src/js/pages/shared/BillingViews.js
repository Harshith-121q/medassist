// Shared Billing, Invoices & Receipts Module for ADMIN and RECEPTIONIST portals

import { API_BASE, apiRequest } from '../../core/api.js';
import { escapeHtml } from '../../layouts/portalShell.js';
import { openAdminModal, closeAdminModal } from '../admin/adminModal.js';

export async function renderStaffBillingWorkspace(outlet, { roleTitle = 'Clinic' } = {}) {
  outlet.innerHTML = `
    <div class="portal-panel" style="padding: 32px; text-align: center;">
      <div class="portal-spinner"></div>
      <div class="portal-state-title">Loading Billing &amp; Invoices</div>
    </div>
  `;

  let statusFilter = '';
  let searchFilter = '';

  async function loadAndRender() {
    const params = new URLSearchParams();
    if (statusFilter) params.set('paymentStatus', statusFilter);
    if (searchFilter) params.set('search', searchFilter);

    const [invRes, patRes, svcRes, aptRes] = await Promise.all([
      apiRequest(`/invoices?${params.toString()}`, { method: 'GET' }),
      apiRequest('/patients?limit=100', { method: 'GET' }),
      apiRequest('/services', { method: 'GET' }),
      apiRequest('/appointments', { method: 'GET' })
    ]);

    const invoices = Array.isArray(invRes.data) ? invRes.data : [];
    const patients = Array.isArray(patRes.data?.items) ? patRes.data.items : [];
    const services = Array.isArray(svcRes.data) ? svcRes.data : [];
    const appointments = Array.isArray(aptRes.data?.items) ? aptRes.data.items : [];

    const totalBilled = invoices.reduce((s, i) => s + Number(i.total || 0), 0);
    const totalCollected = invoices.reduce((s, i) => s + Number(i.paidAmount || 0), 0);
    const totalOutstanding = Math.max(0, totalBilled - totalCollected);

    outlet.innerHTML = `
      <div class="portal-kpi-grid" style="margin-bottom: 18px;">
        <div class="portal-kpi-card"><div class="portal-kpi-label">Invoices Listed</div><div class="portal-kpi-value">${invoices.length}</div><div class="portal-kpi-hint">${escapeHtml(roleTitle)} billing view</div></div>
        <div class="portal-kpi-card"><div class="portal-kpi-label">Total Billed</div><div class="portal-kpi-value">$${totalBilled.toFixed(2)}</div><div class="portal-kpi-hint">Gross invoice charges</div></div>
        <div class="portal-kpi-card"><div class="portal-kpi-label">Collected</div><div class="portal-kpi-value">$${totalCollected.toFixed(2)}</div><div class="portal-kpi-hint">Recorded payments</div></div>
        <div class="portal-kpi-card"><div class="portal-kpi-label">Outstanding</div><div class="portal-kpi-value">$${totalOutstanding.toFixed(2)}</div><div class="portal-kpi-hint">Pending balance</div></div>
      </div>

      <div class="portal-toolbar">
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
          <input type="search" class="portal-search-input" id="bil-search" value="${escapeHtml(searchFilter)}" placeholder="Search invoice #, receipt #, patient..." />
          <select id="bil-status" class="portal-filter-select">
            <option value="">All Statuses</option>
            ${['PENDING', 'PARTIAL', 'PAID', 'CANCELLED']
              .map((s) => `<option value="${s}" ${statusFilter === s ? 'selected' : ''}>${s}</option>`)
              .join('')}
          </select>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <button type="button" class="portal-btn-secondary" id="bil-refresh">Refresh</button>
          <button type="button" class="btn btn-primary" id="bil-create-btn" style="padding:9px 16px;font-size:0.85rem;">+ Create Invoice</button>
        </div>
      </div>

      <div class="portal-panel">
        <div class="portal-panel-header">
          <div>
            <div class="portal-panel-title">Patient Invoices &amp; Payment Receipts</div>
            <div class="portal-panel-sub">Generate itemized invoices, record payments, and print verified receipts</div>
          </div>
          <span class="portal-status-pill info">${invoices.length} Invoice${invoices.length === 1 ? '' : 's'}</span>
        </div>
        ${
          invoices.length === 0
            ? `<div class="portal-state-box"><div class="portal-state-title">No Invoices Recorded</div><p class="portal-state-desc">Create an invoice for a patient consultation, lab test, or service to track billing and receipts.</p></div>`
            : `<div class="portal-table-wrap">
                <table class="portal-table">
                  <thead><tr><th>Invoice #</th><th>Patient</th><th>Total</th><th>Paid</th><th>Balance</th><th>Status</th><th>Actions</th></tr></thead>
                  <tbody>
                    ${invoices
                      .map((inv) => {
                        const bal = Math.max(0, Number(inv.total || 0) - Number(inv.paidAmount || 0));
                        const tone =
                          inv.paymentStatus === 'PAID'
                            ? 'success'
                            : inv.paymentStatus === 'PARTIAL'
                            ? 'warning'
                            : inv.paymentStatus === 'CANCELLED'
                            ? 'danger'
                            : 'info';
                        return `
                        <tr>
                          <td>
                            <strong>${escapeHtml(inv.invoiceNumber || inv.id)}</strong>
                            ${inv.receiptNumber ? `<div class="portal-page-sub">${escapeHtml(inv.receiptNumber)}</div>` : ''}
                          </td>
                          <td><strong>${escapeHtml(inv.patient?.user?.name || 'Patient')}</strong><div class="portal-page-sub">${escapeHtml(inv.patient?.patientId || inv.patient?.user?.email || '')}</div></td>
                          <td>$${Number(inv.total || 0).toFixed(2)}</td>
                          <td>$${Number(inv.paidAmount || 0).toFixed(2)}</td>
                          <td>$${bal.toFixed(2)}</td>
                          <td><span class="portal-status-pill ${tone}">${escapeHtml(inv.paymentStatus)}</span></td>
                          <td>
                            <div style="display:flex;gap:6px;flex-wrap:wrap;">
                              ${['PENDING', 'PARTIAL'].includes(inv.paymentStatus) ? `<button type="button" class="portal-btn-sm success" data-bil-pay="${escapeHtml(inv.id)}">Record Payment</button>` : ''}
                              <a class="portal-btn-sm" href="${API_BASE}/invoices/${encodeURIComponent(inv.id)}/receipt?print=1" target="_blank" rel="noopener" style="text-decoration:none;">Receipt</a>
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

    document.getElementById('bil-refresh')?.addEventListener('click', loadAndRender);
    document.getElementById('bil-status')?.addEventListener('change', (e) => {
      statusFilter = e.target.value;
      loadAndRender();
    });
    document.getElementById('bil-search')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        searchFilter = e.target.value.trim();
        loadAndRender();
      }
    });

    document.getElementById('bil-create-btn')?.addEventListener('click', () => {
      if (!patients.length) {
        window.showToast?.('Register a patient first before creating an invoice.', 'error');
        return;
      }

      openAdminModal({
        title: 'Generate Patient Invoice',
        subtitle: 'Add consultation, laboratory, or service charges',
        bodyHtml: `
          <form id="bil-create-form" style="display:grid;gap:14px;">
            <div class="portal-form-grid">
              <div class="portal-field"><label for="bc-pat">Patient</label><select id="bc-pat" required>${patients.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (${escapeHtml(p.patientId || p.email)})</option>`).join('')}</select></div>
              <div class="portal-field"><label for="bc-apt">Appointment (Optional)</label><select id="bc-apt"><option value="">-- Standalone Invoice --</option>${appointments.map((a) => `<option value="${escapeHtml(a.id)}">${escapeHtml(a.patient?.user?.name || '')} · ${new Date(a.appointmentDate).toLocaleDateString()} ${escapeHtml(a.startTime)}</option>`).join('')}</select></div>
            </div>
            <div>
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <label style="font-size:0.8rem;font-weight:600;">Charge Items</label>
                <div style="display:flex;gap:8px;align-items:center;">
                  ${services.length ? `<select id="bc-svc-quick" class="portal-filter-select" style="padding:4px 8px;font-size:0.78rem;"><option value="">+ Quick Add Service</option>${services.map((s) => `<option value="${escapeHtml(s.id)}" data-name="${escapeHtml(s.name)}" data-price="${Number(s.price || 0)}">${escapeHtml(s.name)} ($${Number(s.price || 0)})</option>`).join('')}</select>` : ''}
                  <button type="button" class="portal-btn-sm" id="bc-add-row">+ Add Row</button>
                </div>
              </div>
              <div id="bc-items-list" style="display:grid;gap:8px;"></div>
            </div>
            <div class="portal-form-grid">
              <div class="portal-field"><label for="bc-disc">Discount ($)</label><input id="bc-disc" type="number" min="0" step="0.01" value="0" /></div>
              <div class="portal-field"><label for="bc-tax">Tax ($)</label><input id="bc-tax" type="number" min="0" step="0.01" value="0" /></div>
            </div>
            <div class="portal-revenue-box"><span>Computed Invoice Total</span><strong id="bc-total-preview">$100.00</strong></div>
            <div style="display:flex;justify-content:flex-end;"><button type="submit" class="btn btn-primary" style="padding:9px 18px;font-size:0.86rem;">Generate Invoice</button></div>
          </form>
        `
      });

      const listEl = document.getElementById('bc-items-list');
      const updateTotal = () => {
        let sub = 0;
        listEl.querySelectorAll('.bc-item-row').forEach((row) => {
          const qty = Number(row.querySelector('.bc-qty').value || 1);
          const amt = Number(row.querySelector('.bc-amt').value || 0);
          sub += qty * amt;
        });
        const disc = Number(document.getElementById('bc-disc').value || 0);
        const tax = Number(document.getElementById('bc-tax').value || 0);
        document.getElementById('bc-total-preview').textContent = `$${Math.max(0, sub - disc + tax).toFixed(2)}`;
      };

      const appendRow = (desc = 'Doctor Consultation Fee', amt = 100, serviceId = '') => {
        const div = document.createElement('div');
        div.className = 'bc-item-row';
        div.style.cssText = 'display:grid;grid-template-columns:2fr 70px 100px auto;gap:8px;align-items:center;';
        div.innerHTML = `
          <input type="text" class="bc-desc portal-search-input" style="max-width:none;" required value="${escapeHtml(desc)}" placeholder="Charge description" />
          <input type="number" class="bc-qty portal-search-input" style="max-width:none;min-width:0;" min="1" value="1" />
          <input type="number" class="bc-amt portal-search-input" style="max-width:none;min-width:0;" min="0" step="0.01" value="${Number(amt)}" />
          <button type="button" class="portal-btn-sm danger bc-rm">×</button>
          <input type="hidden" class="bc-svcid" value="${escapeHtml(serviceId)}" />
        `;
        div.querySelector('.bc-rm')?.addEventListener('click', () => {
          if (listEl.children.length > 1) {
            div.remove();
            updateTotal();
          }
        });
        div.querySelector('.bc-qty')?.addEventListener('input', updateTotal);
        div.querySelector('.bc-amt')?.addEventListener('input', updateTotal);
        listEl.appendChild(div);
        updateTotal();
      };

      appendRow();
      document.getElementById('bc-add-row')?.addEventListener('click', () => appendRow('Laboratory / Service Fee', 50));
      document.getElementById('bc-disc')?.addEventListener('input', updateTotal);
      document.getElementById('bc-tax')?.addEventListener('input', updateTotal);
      document.getElementById('bc-svc-quick')?.addEventListener('change', (e) => {
        const opt = e.target.selectedOptions[0];
        if (opt && opt.value) {
          appendRow(opt.dataset.name, Number(opt.dataset.price || 0), opt.value);
          e.target.value = '';
        }
      });

      document.getElementById('bil-create-form')?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const items = [...listEl.querySelectorAll('.bc-item-row')].map((row) => ({
          description: row.querySelector('.bc-desc').value.trim(),
          quantity: Number(row.querySelector('.bc-qty').value || 1),
          amount: Number(row.querySelector('.bc-amt').value || 0),
          serviceId: row.querySelector('.bc-svcid').value || undefined
        }));

        const r = await apiRequest('/invoices', {
          method: 'POST',
          body: JSON.stringify({
            patientId: document.getElementById('bc-pat').value,
            appointmentId: document.getElementById('bc-apt').value || undefined,
            items,
            discount: Number(document.getElementById('bc-disc').value || 0),
            tax: Number(document.getElementById('bc-tax').value || 0)
          })
        });
        if (r.ok) {
          closeAdminModal();
          window.showToast?.(r.message || 'Invoice created.', 'success');
          loadAndRender();
        } else {
          window.showToast?.(r.message || 'Failed to generate invoice.', 'error');
        }
      });
    });

    outlet.querySelectorAll('[data-bil-pay]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const inv = invoices.find((x) => String(x.id) === btn.dataset.bilPay);
        if (!inv) return;
        const bal = Math.max(0, Number(inv.total || 0) - Number(inv.paidAmount || 0));
        openAdminModal({
          title: `Record Payment (${inv.invoiceNumber || inv.id})`,
          subtitle: `Remaining Balance: $${bal.toFixed(2)}`,
          bodyHtml: `
            <form id="bil-pay-form" style="display:grid;gap:14px;">
              <div class="portal-field"><label for="bp-amt">Amount ($)</label><input id="bp-amt" type="number" step="0.01" min="0.01" max="${bal.toFixed(2)}" value="${bal.toFixed(2)}" required /></div>
              <div class="portal-field"><label for="bp-method">Payment Method</label><select id="bp-method"><option value="CASH">Cash</option><option value="CARD">Card</option><option value="UPI">UPI</option><option value="OTHER">Other</option></select></div>
              <div class="portal-field"><label for="bp-ref">Reference / Transaction Note</label><input id="bp-ref" placeholder="Optional receipt/card reference" /></div>
              <div style="display:flex;justify-content:flex-end;"><button type="submit" class="btn btn-primary" style="padding:9px 18px;font-size:0.86rem;">Confirm Payment &amp; Issue Receipt</button></div>
            </form>
          `
        });

        document.getElementById('bil-pay-form')?.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const r = await apiRequest(`/invoices/${inv.id}/payments`, {
            method: 'POST',
            body: JSON.stringify({
              amount: Number(document.getElementById('bp-amt').value),
              paymentMethod: document.getElementById('bp-method').value,
              reference: document.getElementById('bp-ref').value.trim()
            })
          });
          if (r.ok) {
            closeAdminModal();
            window.showToast?.(r.message || 'Payment recorded.', 'success');
            loadAndRender();
          } else {
            window.showToast?.(r.message || 'Payment failed.', 'error');
          }
        });
      });
    });
  }

  await loadAndRender();
}
