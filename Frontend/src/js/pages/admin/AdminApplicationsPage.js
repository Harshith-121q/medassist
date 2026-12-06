// Admin Staff Applications Page (/admin/applications, /pending, /approved, /rejected)

import { apiRequest } from '../../core/api.js';
import { escapeHtml } from '../../layouts/portalShell.js';

function formatDate(dateVal) {
  if (!dateVal) return '—';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function statusPillClass(status) {
  if (status === 'APPROVED' || status === 'ACTIVE') return 'success';
  if (status === 'REJECTED') return 'danger';
  return 'warning';
}

export async function renderAdminApplicationsPage(outlet, initialStatus = 'ALL') {
  const state = {
    status: initialStatus,
    role: '',
    search: '',
    page: 1,
    limit: 20,
    lastActionBanner: null
  };

  outlet.innerHTML = `
    <div id="apps-summary-strip" class="portal-kpi-grid"></div>
    <div id="apps-approval-banner"></div>

    <div class="portal-toolbar">
      <div style="display: flex; gap: 10px; flex-wrap: wrap; flex: 1;">
        <input type="search" id="apps-search-input" class="portal-search-input" placeholder="Search name, email, ref ID, qualification..." />
        <select id="apps-status-filter" class="portal-filter-select">
          <option value="ALL" ${state.status === 'ALL' ? 'selected' : ''}>All Statuses</option>
          <option value="PENDING" ${state.status === 'PENDING' ? 'selected' : ''}>Pending</option>
          <option value="APPROVED" ${state.status === 'APPROVED' ? 'selected' : ''}>Approved</option>
          <option value="REJECTED" ${state.status === 'REJECTED' ? 'selected' : ''}>Rejected</option>
        </select>
        <select id="apps-role-filter" class="portal-filter-select">
          <option value="">All Positions</option>
          <option value="DOCTOR">Medical Doctor / Clinical Specialist</option>
          <option value="RECEPTIONIST">Receptionist / Front Desk Care Coordinator</option>
          <option value="LAB_TECHNICIAN">Laboratory Technician</option>
        </select>
      </div>
      <button type="button" id="apps-refresh-btn" class="portal-btn-secondary">Refresh</button>
    </div>

    <div class="portal-panel" id="apps-table-panel">
      <div class="portal-panel-body" style="text-align: center; padding: 32px;">
        <div class="portal-spinner"></div>
        <div class="portal-state-title">Loading Staff Applications</div>
      </div>
    </div>
    <div id="apps-modal-host"></div>
  `;

  const summaryHost = document.getElementById('apps-summary-strip');
  const bannerHost = document.getElementById('apps-approval-banner');
  const tablePanel = document.getElementById('apps-table-panel');
  const modalHost = document.getElementById('apps-modal-host');

  function renderBanner() {
    if (!state.lastActionBanner) {
      bannerHost.innerHTML = '';
      return;
    }
    const b = state.lastActionBanner;
    const isSent = Boolean(b.emailDelivery?.sent);
    const borderColor = isSent ? 'rgba(16, 185, 129, 0.4)' : 'rgba(245, 158, 11, 0.45)';

    bannerHost.innerHTML = `
      <div class="portal-panel" style="margin-bottom: 18px; border-color: ${borderColor};">
        <div class="portal-panel-header">
          <div style="flex: 1; min-width: 240px;">
            <div class="portal-panel-title">${escapeHtml(b.title)}</div>
            <div class="portal-panel-sub">${escapeHtml(b.subtitle)}</div>
            ${
              b.activationUrl
                ? `
                <div style="display: flex; gap: 8px; margin-top: 10px; flex-wrap: wrap;">
                  <input type="text" id="approved-activation-link-input" readonly value="${escapeHtml(b.activationUrl)}" class="portal-search-input" style="max-width: 520px; font-family: var(--font-mono); font-size: 0.78rem;" />
                  <button type="button" class="portal-btn-sm success" id="copy-activation-link-btn">Copy Activation Link</button>
                </div>
              `
                : ''
            }
          </div>
          <div style="display: flex; gap: 8px; flex-wrap: wrap;">
            ${
              !isSent && b.applicationId
                ? `<button type="button" class="portal-btn-sm" id="banner-retry-email-btn">Retry Brevo Email</button>`
                : ''
            }
            <button type="button" class="portal-btn-sm" id="dismiss-app-banner">Dismiss</button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('copy-activation-link-btn')?.addEventListener('click', async () => {
      const input = document.getElementById('approved-activation-link-input');
      if (input) {
        try {
          await navigator.clipboard.writeText(input.value);
          window.showToast?.('Activation link copied to clipboard.', 'success');
        } catch {
          input.select();
          document.execCommand('copy');
          window.showToast?.('Activation link copied.', 'success');
        }
      }
    });

    document.getElementById('banner-retry-email-btn')?.addEventListener('click', async () => {
      const btn = document.getElementById('banner-retry-email-btn');
      btn.disabled = true;
      btn.textContent = 'Sending...';
      const retryRes = await apiRequest(`/staff-applications/${b.applicationId}/retry-email`, {
        method: 'POST',
        body: JSON.stringify({})
      });
      if (retryRes.ok) {
        state.lastActionBanner = {
          ...b,
          emailDelivery: retryRes.data?.emailDelivery || { sent: true },
          subtitle: 'Email successfully sent via Brevo.',
          activationUrl: retryRes.data?.activationUrl
        };
        renderBanner();
        window.showToast?.('Email sent successfully via Brevo.', 'success');
        await loadApplications();
      } else {
        btn.disabled = false;
        btn.textContent = 'Retry Brevo Email';
        window.showToast?.(retryRes.message || 'Retry failed.', 'error');
      }
    });

    document.getElementById('dismiss-app-banner')?.addEventListener('click', () => {
      state.lastActionBanner = null;
      renderBanner();
    });
  }

  async function openApplicationModal(appId) {
    modalHost.innerHTML = `
      <div class="portal-inline-modal-backdrop" id="app-modal-backdrop">
        <div class="portal-inline-modal">
          <div class="portal-panel-header">
            <div class="portal-panel-title">Staff Application Details</div>
            <button type="button" class="portal-btn-sm" id="close-app-modal">Close</button>
          </div>
          <div class="portal-panel-body" style="text-align: center; padding: 28px;">
            <div class="portal-spinner"></div>
            <div class="portal-page-sub">Loading full application...</div>
          </div>
        </div>
      </div>
    `;

    const close = () => { modalHost.innerHTML = ''; };
    document.getElementById('close-app-modal')?.addEventListener('click', close);
    document.getElementById('app-modal-backdrop')?.addEventListener('click', (e) => {
      if (e.target.id === 'app-modal-backdrop') close();
    });

    const res = await apiRequest(`/staff-applications/${appId}`, { method: 'GET' });
    const body = modalHost.querySelector('.portal-panel-body');
    if (!body) return;

    if (!res.ok || !res.data) {
      body.innerHTML = `<p class="portal-state-desc">${escapeHtml(res.message || 'Failed to load application details.')}</p>`;
      return;
    }

    const app = res.data;
    const emailOk = Boolean(app.lastEmailStatus?.sent);
    body.style.textAlign = 'left';
    body.innerHTML = `
      <div class="portal-form-grid">
        <div class="portal-revenue-box"><span>Reference ID</span><strong style="font-size: 0.9rem;">${escapeHtml(app.referenceId || app.id)}</strong></div>
        <div class="portal-revenue-box"><span>Applied Position</span><strong style="font-size: 0.9rem;">${escapeHtml(app.positionLabel || app.requestedRole)}</strong></div>
        <div class="portal-revenue-box"><span>Applicant Name</span><strong>${escapeHtml(app.name)}</strong></div>
        <div class="portal-revenue-box"><span>Email</span><strong style="font-size: 0.9rem;">${escapeHtml(app.email)}</strong></div>
        <div class="portal-revenue-box"><span>Qualification</span><strong style="font-size: 0.9rem;">${escapeHtml(app.qualification || '—')}</strong></div>
        <div class="portal-revenue-box"><span>Experience</span><strong style="font-size: 0.9rem;">${escapeHtml(app.experience || '—')}</strong></div>
        <div class="portal-revenue-box"><span>Specialization</span><strong style="font-size: 0.9rem;">${escapeHtml(app.specialization || '—')}</strong></div>
        <div class="portal-revenue-box"><span>Application Status</span><strong><span class="portal-status-pill ${statusPillClass(app.status)}">${escapeHtml(app.status)}</span></strong></div>
        ${app.medicalRegistrationNumber ? `<div class="portal-revenue-box"><span>Medical Reg #</span><strong style="font-size: 0.9rem;">${escapeHtml(app.medicalRegistrationNumber)}</strong></div>` : ''}
        ${app.department?.name || app.preferredDepartment ? `<div class="portal-revenue-box"><span>Department / Focus</span><strong style="font-size: 0.9rem;">${escapeHtml(app.department?.name || app.preferredDepartment)}</strong></div>` : ''}
      </div>

      ${app.skills?.length ? `<div class="portal-revenue-box" style="margin-top: 12px;"><span>Selected Skills</span><div class="portal-tag-list">${app.skills.map((s) => `<span class="portal-tag-chip">${escapeHtml(s)}</span>`).join('')}</div></div>` : ''}

      ${app.message ? `<div class="portal-revenue-box" style="margin-top: 12px;"><span>Cover Note / Bio</span><div style="margin-top: 4px; font-size: 0.86rem; color: var(--text-primary);">${escapeHtml(app.message)}</div></div>` : ''}

      <div class="portal-revenue-box" style="margin-top: 12px; display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap;">
        <div>
          <span>Brevo Email Delivery (${escapeHtml(app.lastEmailStatus?.event || 'STATUS')})</span>
          <strong style="font-size: 0.88rem;">${emailOk ? 'Delivered' : `Not Sent${app.lastEmailStatus?.error ? ` — ${app.lastEmailStatus.error}` : ''}`}</strong>
        </div>
        ${
          !emailOk
            ? `<button type="button" id="btn-modal-retry-email" class="portal-btn-sm">Retry Brevo Email</button>`
            : ''
        }
      </div>

      ${
        app.status !== 'PENDING'
          ? `
          <div class="portal-revenue-box" style="margin-top: 12px;">
            <span>Review Record</span>
            <div style="font-size: 0.86rem; margin-top: 4px;">
              Reviewed by <strong>${escapeHtml(app.reviewedBy?.name || 'Admin')}</strong> on ${escapeHtml(formatDate(app.reviewedAt))}
              ${app.rejectionReason ? `<div style="margin-top: 6px; color: #fb7185;">Reason: ${escapeHtml(app.rejectionReason)}</div>` : ''}
            </div>
          </div>
          ${
            app.status === 'APPROVED' && app.activationStatus !== 'ACTIVE'
              ? `
              <div style="margin-top: 14px; display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;">
                <span class="portal-status-pill warning">Activation Status: ${escapeHtml(app.activationStatus || 'PENDING_ACTIVATION')}</span>
                <button type="button" id="btn-regen-activation" class="portal-btn-sm success" style="padding: 8px 14px;">
                  Regenerate &amp; Resend Activation Link
                </button>
              </div>
            `
              : app.status === 'APPROVED'
              ? `<div style="margin-top: 14px;"><span class="portal-status-pill success">Account Status: ACTIVE (Linked User)</span></div>`
              : ''
          }
        `
          : `
          <div style="margin-top: 18px; border-top: 1px solid var(--border-subtle); padding-top: 16px; display: grid; gap: 16px;">
            <form id="approve-app-form" style="display: grid; gap: 10px;">
              <div class="portal-panel-title" style="font-size: 0.92rem;">Approve Application</div>
              <p class="portal-page-sub" style="line-height: 1.5;">
                Approving sets status to <strong>APPROVED</strong>, generates a secure 24-hour single-use activation token, and sends the onboarding link via Brevo. The User account is created only after the applicant sets their phone number and password.
              </p>
              <div>
                <button type="submit" id="btn-approve-app" class="portal-btn-sm success" style="padding: 9px 16px; font-size: 0.85rem;">
                  Approve &amp; Send Activation Email
                </button>
              </div>
            </form>

            <form id="reject-app-form" style="display: grid; gap: 10px; border-top: 1px solid var(--border-subtle); padding-top: 14px;">
              <div class="portal-panel-title" style="font-size: 0.92rem;">Reject Application</div>
              <div class="portal-field">
                <label for="app-reject-reason">Rejection Reason (Required)</label>
                <textarea id="app-reject-reason" rows="2" required minlength="3" placeholder="Provide clear reason for rejection..."></textarea>
              </div>
              <div>
                <button type="submit" id="btn-reject-app" class="portal-btn-sm danger" style="padding: 9px 16px; font-size: 0.85rem;">
                  Reject &amp; Send Notification Email
                </button>
              </div>
            </form>
          </div>
        `
      }
    `;

    document.getElementById('btn-modal-retry-email')?.addEventListener('click', async () => {
      const btn = document.getElementById('btn-modal-retry-email');
      btn.disabled = true;
      btn.textContent = 'Sending...';
      const retryRes = await apiRequest(`/staff-applications/${app.id}/retry-email`, {
        method: 'POST',
        body: JSON.stringify({})
      });
      if (retryRes.ok) {
        close();
        window.showToast?.('Email sent successfully via Brevo.', 'success');
        await loadApplications();
      } else {
        btn.disabled = false;
        btn.textContent = 'Retry Brevo Email';
        window.showToast?.(retryRes.message || 'Brevo email delivery failed.', 'error');
      }
    });

    document.getElementById('btn-regen-activation')?.addEventListener('click', async () => {
      const regenBtn = document.getElementById('btn-regen-activation');
      regenBtn.disabled = true;
      regenBtn.textContent = 'Generating...';
      const regenRes = await apiRequest(`/staff-applications/${app.id}/regenerate-activation`, {
        method: 'POST',
        body: JSON.stringify({})
      });
      if (regenRes.ok && regenRes.data) {
        state.lastActionBanner = {
          applicationId: app.id,
          title: `Activation Link Regenerated: ${app.email}`,
          subtitle: regenRes.data.emailDelivery?.sent
            ? `24-hour activation link emailed via Brevo (expires ${new Date(regenRes.data.activationExpiresAt).toLocaleString()}).`
            : `Brevo email failed (${regenRes.data.emailDelivery?.error || 'Error'}). You can retry or copy the fallback link below.`,
          emailDelivery: regenRes.data.emailDelivery,
          activationUrl: regenRes.data.activationUrl
        };
        close();
        renderBanner();
        window.showToast?.(regenRes.message || 'Activation link regenerated.', regenRes.data.emailDelivery?.sent ? 'success' : 'info');
        await loadApplications();
      } else {
        regenBtn.disabled = false;
        regenBtn.textContent = 'Regenerate & Resend Activation Link';
        window.showToast?.(regenRes.message || 'Failed to regenerate link.', 'error');
      }
    });

    document.getElementById('approve-app-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btn-approve-app');
      btn.disabled = true;
      btn.textContent = 'Approving...';

      const approveRes = await apiRequest(`/staff-applications/${app.id}/approve`, {
        method: 'PATCH',
        body: JSON.stringify({})
      });

      if (approveRes.ok && approveRes.data) {
        state.lastActionBanner = {
          applicationId: app.id,
          title: `Application Approved: ${app.email} (${app.requestedRole})`,
          subtitle: approveRes.data.emailDelivery?.sent
            ? `Approval & 24-hour activation email sent via Brevo.`
            : `Approved in database, but Brevo email failed (${approveRes.data.emailDelivery?.error || 'Error'}). Retry email or copy fallback link.`,
          emailDelivery: approveRes.data.emailDelivery,
          activationUrl: approveRes.data.activationUrl
        };
        close();
        renderBanner();
        window.showToast?.(approveRes.message || 'Application approved.', approveRes.data.emailDelivery?.sent ? 'success' : 'info');
        await loadApplications();
      } else {
        btn.disabled = false;
        btn.textContent = 'Approve & Send Activation Email';
        window.showToast?.(approveRes.message || 'Approval failed.', 'error');
      }
    });

    document.getElementById('reject-app-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const reason = document.getElementById('app-reject-reason')?.value.trim();
      if (!reason || reason.length < 3) {
        window.showToast?.('Please enter a rejection reason (at least 3 characters).', 'error');
        return;
      }

      const btn = document.getElementById('btn-reject-app');
      btn.disabled = true;
      btn.textContent = 'Rejecting...';

      const rejectRes = await apiRequest(`/staff-applications/${app.id}/reject`, {
        method: 'PATCH',
        body: JSON.stringify({ rejectionReason: reason })
      });

      if (rejectRes.ok && rejectRes.data) {
        state.lastActionBanner = {
          applicationId: app.id,
          title: `Application Rejected: ${app.email}`,
          subtitle: rejectRes.data.emailDelivery?.sent
            ? 'Rejection notification email sent via Brevo.'
            : `Application marked REJECTED, but Brevo email failed (${rejectRes.data.emailDelivery?.error || 'Error'}). You can retry sending.`,
          emailDelivery: rejectRes.data.emailDelivery
        };
        close();
        renderBanner();
        window.showToast?.(rejectRes.message || 'Application rejected.', 'info');
        await loadApplications();
      } else {
        btn.disabled = false;
        btn.textContent = 'Reject & Send Notification Email';
        window.showToast?.(rejectRes.message || 'Rejection failed.', 'error');
      }
    });
  }

  async function loadApplications() {
    const params = new URLSearchParams({
      page: String(state.page),
      limit: String(state.limit)
    });
    if (state.status && state.status !== 'ALL') params.set('status', state.status);
    if (state.role) params.set('role', state.role);
    if (state.search) params.set('search', state.search);

    tablePanel.innerHTML = `
      <div class="portal-panel-body" style="text-align: center; padding: 32px;">
        <div class="portal-spinner"></div>
        <div class="portal-state-title">Loading Staff Applications...</div>
      </div>
    `;

    const res = await apiRequest(`/staff-applications?${params.toString()}`, { method: 'GET' });

    if (!res.ok || !res.data) {
      tablePanel.innerHTML = `
        <div class="portal-state-box">
          <div class="portal-state-title">Unable to Load Staff Applications</div>
          <p class="portal-state-desc">${escapeHtml(res.message || 'Failed to load staff applications.')}</p>
          <span class="portal-endpoint-tag">GET /api/staff-applications · Status ${res.status || 'Network Error'}</span>
          <button type="button" class="portal-btn-secondary" id="apps-retry-btn">Retry</button>
        </div>
      `;
      document.getElementById('apps-retry-btn')?.addEventListener('click', loadApplications);
      return;
    }

    const { applications = [], pagination, summary } = res.data;

    summaryHost.innerHTML = [
      { label: 'Total Applications', value: summary.total },
      { label: 'Pending Review', value: summary.pending },
      { label: 'Approved', value: summary.approved },
      { label: 'Rejected', value: summary.rejected }
    ]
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
          <div class="portal-panel-title">Staff Applications (${escapeHtml(state.status)})</div>
          <div class="portal-panel-sub">Submitted via Careers recruitment · ${pagination.total} matching record(s)</div>
        </div>
        <span class="portal-status-pill info">${applications.length} Shown</span>
      </div>
      ${
        applications.length === 0
          ? `
          <div class="portal-state-box">
            <div class="portal-state-title">No ${state.status === 'ALL' ? '' : `${escapeHtml(state.status.toLowerCase())} `}Applications Found</div>
            <p class="portal-state-desc">Applications submitted for Doctor, Receptionist, and Lab Technician positions will appear here.</p>
          </div>
        `
          : `
          <div class="portal-table-wrap">
            <table class="portal-table">
              <thead>
                <tr>
                  <th>Applicant</th>
                  <th>Position</th>
                  <th>Qualification &amp; Exp</th>
                  <th>Submitted</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                ${applications
                  .map(
                    (app) => `
                  <tr>
                    <td>
                      <strong>${escapeHtml(app.name)}</strong>
                      <div class="portal-page-sub">${escapeHtml(app.email)}${app.referenceId ? ` · ${escapeHtml(app.referenceId)}` : ''}</div>
                    </td>
                    <td>
                      <span class="portal-status-pill info">${escapeHtml(app.positionLabel || app.requestedRole)}</span>
                    </td>
                    <td>
                      ${escapeHtml(app.qualification || '—')}${app.experience ? ` · ${escapeHtml(app.experience)}` : ''}
                      ${app.specialization ? `<div class="portal-page-sub">${escapeHtml(app.specialization)}</div>` : ''}
                    </td>
                    <td>${escapeHtml(formatDate(app.createdAt))}</td>
                    <td>
                      <span class="portal-status-pill ${statusPillClass(app.status)}">${escapeHtml(app.status)}</span>
                      ${
                        app.status === 'APPROVED'
                          ? `<div class="portal-page-sub">${escapeHtml(app.activationStatus || 'PENDING_ACTIVATION')}</div>`
                          : ''
                      }
                    </td>
                    <td>
                      <button type="button" class="portal-btn-sm" data-open-app="${escapeHtml(app.id)}">
                        ${app.status === 'PENDING' ? 'Review' : 'View'}
                      </button>
                    </td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        `
      }
    `;

    tablePanel.querySelectorAll('[data-open-app]').forEach((btn) => {
      btn.addEventListener('click', () => openApplicationModal(btn.getAttribute('data-open-app')));
    });
  }

  let searchTimer = null;
  document.getElementById('apps-search-input')?.addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.search = e.target.value.trim();
      state.page = 1;
      loadApplications();
    }, 250);
  });

  document.getElementById('apps-status-filter')?.addEventListener('change', (e) => {
    state.status = e.target.value;
    state.page = 1;
    loadApplications();
  });

  document.getElementById('apps-role-filter')?.addEventListener('change', (e) => {
    state.role = e.target.value;
    state.page = 1;
    loadApplications();
  });

  document.getElementById('apps-refresh-btn')?.addEventListener('click', loadApplications);

  renderBanner();
  await loadApplications();
}
