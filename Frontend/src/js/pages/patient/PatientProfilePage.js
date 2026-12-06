// Patient Profile Page (/patient/profile): Editable personal info + read-only clinical summary

import { apiRequest } from '../../core/api.js';
import { setAuthenticatedUser, getAuthState } from '../../core/auth.js';
import { escapeHtml } from '../../layouts/portalShell.js';

function toDateInputValue(dateVal) {
  if (!dateVal) return '';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

export async function renderPatientProfile(outlet) {
  outlet.innerHTML = `
    <div class="portal-panel" style="padding: 32px; text-align: center;">
      <div class="portal-spinner"></div>
      <div class="portal-state-title">Loading Patient Profile</div>
      <p class="portal-state-desc" style="margin: 6px auto 0;">Fetching your verified profile from MedAssist...</p>
    </div>
  `;

  const res = await apiRequest('/patients/me', { method: 'GET' });

  if (!res.ok || !res.data) {
    outlet.innerHTML = `
      <div class="portal-panel" style="border-color: rgba(244, 63, 94, 0.35);">
        <div class="portal-state-box">
          <div class="portal-state-title">Unable to Load Profile</div>
          <p class="portal-state-desc">${escapeHtml(res.message || 'Failed to load profile from backend.')}</p>
          <span class="portal-endpoint-tag">GET /api/patients/me · Status ${res.status || 'Network Error'}</span>
          <button type="button" class="portal-btn-secondary" id="patient-profile-retry" style="margin-top: 8px;">Retry</button>
        </div>
      </div>
    `;
    document.getElementById('patient-profile-retry')?.addEventListener('click', () => renderPatientProfile(outlet));
    return;
  }

  const p = res.data;

  outlet.innerHTML = `
    <div class="portal-split-grid">
      <section class="portal-panel">
        <div class="portal-panel-header">
          <div>
            <div class="portal-panel-title">Personal & Contact Details</div>
            <div class="portal-panel-sub">Keep your contact and emergency details up to date</div>
          </div>
          <span class="portal-status-pill success">${p.isEmailVerified ? 'Email Verified' : 'Patient'}</span>
        </div>
        <form class="portal-panel-body" id="patient-profile-form">
          <div class="portal-form-grid">
            <div class="portal-field">
              <label for="pf-patient-id">Patient ID (Read-only)</label>
              <input id="pf-patient-id" type="text" value="${escapeHtml(p.patientId || 'Assigned on save')}" readonly />
            </div>
            <div class="portal-field">
              <label for="pf-name">Full Name</label>
              <input id="pf-name" name="name" type="text" required minlength="2" maxlength="100" value="${escapeHtml(p.name)}" />
            </div>
            <div class="portal-field">
              <label for="pf-email">Email Address (Read-only)</label>
              <input id="pf-email" type="email" value="${escapeHtml(p.email)}" readonly />
            </div>
            <div class="portal-field">
              <label for="pf-phone">Phone Number</label>
              <input id="pf-phone" name="phone" type="tel" minlength="8" maxlength="20" value="${escapeHtml(p.phone)}" />
            </div>
            <div class="portal-field">
              <label for="pf-dob">Date of Birth</label>
              <input id="pf-dob" name="dateOfBirth" type="date" max="${new Date().toISOString().slice(0, 10)}" value="${escapeHtml(toDateInputValue(p.dateOfBirth))}" />
            </div>
            <div class="portal-field">
              <label for="pf-gender">Gender</label>
              <select id="pf-gender" name="gender">
                <option value="" ${!p.gender ? 'selected' : ''}>Select gender</option>
                <option value="MALE" ${p.gender === 'MALE' ? 'selected' : ''}>Male</option>
                <option value="FEMALE" ${p.gender === 'FEMALE' ? 'selected' : ''}>Female</option>
                <option value="OTHER" ${p.gender === 'OTHER' ? 'selected' : ''}>Other</option>
                <option value="PREFER_NOT_TO_SAY" ${p.gender === 'PREFER_NOT_TO_SAY' ? 'selected' : ''}>Prefer not to say</option>
              </select>
            </div>
            <div class="portal-field portal-field-full">
              <label for="pf-address">Home Address</label>
              <textarea id="pf-address" name="address" rows="2" maxlength="300" placeholder="Street, City, State, ZIP">${escapeHtml(p.address)}</textarea>
            </div>

            <div class="portal-field portal-field-full" style="margin-top: 4px;">
              <div class="portal-panel-title" style="font-size: 0.9rem;">Emergency Contact</div>
            </div>
            <div class="portal-field">
              <label for="pf-ec-name">Contact Name</label>
              <input id="pf-ec-name" type="text" maxlength="100" value="${escapeHtml(p.emergencyContact?.name)}" placeholder="Full name" />
            </div>
            <div class="portal-field">
              <label for="pf-ec-rel">Relationship</label>
              <input id="pf-ec-rel" type="text" maxlength="60" value="${escapeHtml(p.emergencyContact?.relationship)}" placeholder="e.g. Spouse, Parent" />
            </div>
            <div class="portal-field">
              <label for="pf-ec-phone">Contact Phone</label>
              <input id="pf-ec-phone" type="tel" maxlength="20" value="${escapeHtml(p.emergencyContact?.phone)}" placeholder="+1 555 000 0000" />
            </div>
          </div>

          <div style="margin-top: 20px; display: flex; align-items: center; gap: 12px; flex-wrap: wrap;">
            <button type="submit" class="btn btn-primary" id="pf-save-btn" style="padding: 10px 20px; font-size: 0.88rem;">
              Save Profile Changes
            </button>
            <span class="portal-page-sub" id="pf-status-msg"></span>
          </div>
        </form>
      </section>

      <section class="portal-panel">
        <div class="portal-panel-header">
          <div>
            <div class="portal-panel-title">Clinical Summary (Read-Only)</div>
            <div class="portal-panel-sub">Entered and verified by clinic medical staff</div>
          </div>
          <span class="portal-status-pill info">Protected</span>
        </div>
        <div class="portal-panel-body" style="display: grid; gap: 16px;">
          <div class="portal-revenue-box">
            <span>Blood Group</span>
            <strong>${escapeHtml(p.bloodGroup || 'Not recorded')}</strong>
          </div>

          <div>
            <div class="portal-kpi-label">Known Allergies</div>
            <div class="portal-tag-list">
              ${
                p.allergies?.length
                  ? p.allergies.map((a) => `<span class="portal-tag-chip">${escapeHtml(a)}</span>`).join('')
                  : '<span class="portal-page-sub">No allergies recorded</span>'
              }
            </div>
          </div>

          <div>
            <div class="portal-kpi-label">Medical History</div>
            <div class="portal-tag-list">
              ${
                p.medicalHistory?.length
                  ? p.medicalHistory.map((h) => `<span class="portal-tag-chip">${escapeHtml(h)}</span>`).join('')
                  : '<span class="portal-page-sub">No medical history entries recorded</span>'
              }
            </div>
          </div>

          <p class="portal-page-sub" style="line-height: 1.55;">
            For patient safety, clinical attributes (blood group, allergies, medical history, diagnoses, and prescriptions) can only be updated by authorized clinic clinicians.
          </p>
        </div>
      </section>
    </div>

    <section class="portal-panel" style="margin-top: 20px;">
      <div class="portal-panel-header">
        <div>
          <div class="portal-panel-title">Account Security &amp; Password</div>
          <div class="portal-panel-sub">Update your password using at least 8 characters with uppercase, lowercase, number, and symbol</div>
        </div>
        <span class="portal-status-pill info">Protected</span>
      </div>
      <form class="portal-panel-body" id="patient-password-form">
        <div class="portal-form-grid">
          <div class="portal-field">
            <label for="pw-current">Current Password</label>
            <input id="pw-current" type="password" required autocomplete="current-password" />
          </div>
          <div class="portal-field">
            <label for="pw-new">New Password</label>
            <input id="pw-new" type="password" required minlength="8" autocomplete="new-password" />
          </div>
          <div class="portal-field">
            <label for="pw-confirm">Confirm New Password</label>
            <input id="pw-confirm" type="password" required minlength="8" autocomplete="new-password" />
          </div>
        </div>
        <div id="pw-error-banner" class="auth-inline-error" role="alert" style="margin-top: 12px;"></div>
        <div style="margin-top: 16px; display: flex; align-items: center; gap: 12px;">
          <button type="submit" class="btn btn-primary" id="pw-save-btn" style="padding: 10px 20px; font-size: 0.88rem;">
            Update Password
          </button>
          <span class="portal-page-sub" id="pw-status-msg"></span>
        </div>
      </form>
    </section>
  `;

  const form = document.getElementById('patient-profile-form');
  const saveBtn = document.getElementById('pf-save-btn');
  const statusMsg = document.getElementById('pf-status-msg');

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';
    if (statusMsg) statusMsg.textContent = '';

    const payload = {
      name: document.getElementById('pf-name').value.trim(),
      phone: document.getElementById('pf-phone').value.trim() || undefined,
      dateOfBirth: document.getElementById('pf-dob').value || null,
      gender: document.getElementById('pf-gender').value || null,
      address: document.getElementById('pf-address').value.trim(),
      emergencyContact: {
        name: document.getElementById('pf-ec-name').value.trim(),
        relationship: document.getElementById('pf-ec-rel').value.trim(),
        phone: document.getElementById('pf-ec-phone').value.trim()
      }
    };

    const updateRes = await apiRequest('/patients/me', {
      method: 'PUT',
      body: JSON.stringify(payload)
    });

    saveBtn.disabled = false;
    saveBtn.textContent = 'Save Profile Changes';

    if (updateRes.ok && updateRes.data) {
      const current = getAuthState().user;
      if (current) {
        setAuthenticatedUser({
          ...current,
          name: updateRes.data.name,
          phone: updateRes.data.phone
        });
      }
      if (statusMsg) statusMsg.textContent = 'Saved just now';
      window.showToast?.('Your patient profile has been updated.', 'success');
    } else {
      if (statusMsg) statusMsg.textContent = updateRes.message || 'Update failed';
      window.showToast?.(updateRes.message || 'Failed to update profile.', 'error');
    }
  });

  const pwForm = document.getElementById('patient-password-form');
  const pwBtn = document.getElementById('pw-save-btn');
  const pwErr = document.getElementById('pw-error-banner');
  const pwStatus = document.getElementById('pw-status-msg');

  pwForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (pwErr) {
      pwErr.textContent = '';
      pwErr.classList.remove('visible');
    }
    if (pwStatus) pwStatus.textContent = '';

    const currentPassword = document.getElementById('pw-current').value;
    const newPassword = document.getElementById('pw-new').value;
    const confirmPassword = document.getElementById('pw-confirm').value;

    if (newPassword !== confirmPassword) {
      const msg = 'New password and confirmation do not match.';
      if (pwErr) {
        pwErr.textContent = msg;
        pwErr.classList.add('visible');
      }
      window.showToast?.(msg, 'error');
      return;
    }

    pwBtn.disabled = true;
    pwBtn.textContent = 'Updating...';

    const pwRes = await apiRequest('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword, confirmPassword })
    });

    pwBtn.disabled = false;
    pwBtn.textContent = 'Update Password';

    if (pwRes.ok) {
      pwForm.reset();
      if (pwStatus) pwStatus.textContent = 'Password updated';
      window.showToast?.('Your password has been updated.', 'success');
    } else {
      const msg = pwRes.message || 'Failed to update password.';
      if (pwErr) {
        pwErr.textContent = msg;
        pwErr.classList.add('visible');
      }
      window.showToast?.(msg, 'error');
    }
  });
}
