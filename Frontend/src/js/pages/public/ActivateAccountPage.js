// Staff Account Activation & Password Setup Page (/activate-account?token=...)

import { apiRequest } from '../../core/api.js';
import { navigate } from '../../core/router.js';
import { escapeHtml } from '../../layouts/portalShell.js';

function evaluatePasswordStrength(password) {
  const checks = {
    length: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    number: /[0-9]/.test(password),
    special: /[^A-Za-z0-9]/.test(password)
  };
  const score = Object.values(checks).filter(Boolean).length;

  let label = 'Weak';
  let color = '#f43f5e';
  if (score === 5) {
    label = 'Strong';
    color = '#10b981';
  } else if (score === 4) {
    label = 'Good';
    color = '#0ea5e9';
  } else if (score === 3) {
    label = 'Fair';
    color = '#f59e0b';
  }

  return { checks, score, label, color, valid: score === 5 };
}

export async function renderActivateAccountPage(portalRoot, { onOpenLogin }) {
  const token = new URLSearchParams(window.location.search).get('token')?.trim() || '';

  if (!token) {
    portalRoot.innerHTML = `
      <div class="portal-fullscreen-state">
        <div class="portal-fullscreen-card">
          <div class="portal-state-icon" style="margin: 0 auto 14px; background: rgba(244, 63, 94, 0.14); color: #fb7185;">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
              <circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>
            </svg>
          </div>
          <h2 class="portal-state-title" style="font-size: 1.3rem;">Invalid Activation Link</h2>
          <p class="portal-state-desc" style="margin: 10px auto 18px;">
            No activation token was found in this URL. Please open the full link sent to your email or ask your clinic administrator to resend it.
          </p>
          <button type="button" class="btn btn-primary" id="act-home-btn" style="padding: 10px 20px;">
            Return to MedAssist
          </button>
        </div>
      </div>
    `;
    document.getElementById('act-home-btn')?.addEventListener('click', () => navigate('/', { replace: true }));
    return;
  }

  portalRoot.innerHTML = `
    <div class="portal-fullscreen-state">
      <div class="portal-fullscreen-card">
        <div class="portal-spinner"></div>
        <h2 class="portal-state-title" style="font-size: 1.2rem;">Verifying Activation Link</h2>
        <p class="portal-state-desc" style="margin-top: 8px;">Validating your approval token with MedAssist...</p>
      </div>
    </div>
  `;

  const verifyRes = await apiRequest(`/auth/activation/${encodeURIComponent(token)}`, {
    method: 'GET',
    _skipAuthRefresh: true
  });

  if (!verifyRes.ok || !verifyRes.data) {
    const code = verifyRes.raw?.code || '';
    const isNetworkOrServerDown = verifyRes.networkError || verifyRes.status === 0 || verifyRes.status >= 500;
    const isAlreadyUsed = code === 'TOKEN_ALREADY_USED' || verifyRes.status === 409;
    const isExpired = code === 'TOKEN_EXPIRED' || verifyRes.status === 410;
    const isRejected = code === 'APPLICATION_REJECTED' || verifyRes.status === 403;

    let heading = 'Activation Link Unavailable';
    let detail =
      verifyRes.message || 'This activation link is invalid, expired, or has already been used.';
    if (isNetworkOrServerDown) {
      heading = 'Activation Server Unreachable';
      detail =
        'Unable to reach the MedAssist activation service (the server may be waking up or your connection was interrupted). Click Retry Verification below.';
    } else if (isAlreadyUsed) {
      heading = 'Account Already Activated';
    } else if (isExpired) {
      heading = 'Activation Link Expired';
    } else if (isRejected) {
      heading = 'Application Not Approved';
    }

    portalRoot.innerHTML = `
      <div class="portal-fullscreen-state">
        <div class="portal-fullscreen-card">
          <div class="portal-state-icon" style="margin: 0 auto 14px; background: rgba(244, 63, 94, 0.14); color: #fb7185;">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
              <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
            </svg>
          </div>
          <h2 class="portal-state-title" style="font-size: 1.3rem;">${escapeHtml(heading)}</h2>
          <p class="portal-state-desc" style="margin: 10px auto 18px;">
            ${escapeHtml(detail)}
          </p>
          <div style="display: flex; gap: 10px; justify-content: center; flex-wrap: wrap;">
            ${isNetworkOrServerDown ? '<button type="button" class="btn btn-primary" id="act-retry-verify" style="padding: 10px 20px;">Retry Verification</button>' : ''}
            ${isAlreadyUsed ? '<button type="button" class="btn btn-primary" id="act-existing-login" style="padding: 10px 20px;">Sign In to MedAssist</button>' : ''}
            <button type="button" class="${isNetworkOrServerDown || isAlreadyUsed ? 'btn btn-secondary' : 'btn btn-primary'}" id="act-back-home" style="padding: 10px 20px;">
              Go to MedAssist Home
            </button>
          </div>
        </div>
      </div>
    `;
    document.getElementById('act-retry-verify')?.addEventListener('click', () =>
      renderActivateAccountPage(portalRoot, { onOpenLogin })
    );
    document.getElementById('act-existing-login')?.addEventListener('click', () => {
      navigate('/', { replace: true });
      if (onOpenLogin) onOpenLogin();
    });
    document.getElementById('act-back-home')?.addEventListener('click', () => navigate('/', { replace: true }));
    return;
  }

  const applicant = verifyRes.data;

  portalRoot.innerHTML = `
    <div class="portal-fullscreen-state">
      <div class="portal-fullscreen-card" style="max-width: 520px; text-align: left;">
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 14px;">
          <div style="display: flex; align-items: center; gap: 10px; font-weight: 800; font-size: 1.15rem;">
            <div class="portal-brand-icon" style="width: 32px; height: 32px;">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                <path d="M12 2v20M2 12h20"/>
              </svg>
            </div>
            <span>Med<span class="gradient-text">Assist</span></span>
          </div>
          ${applicant.referenceId ? `<span class="portal-endpoint-tag">${escapeHtml(applicant.referenceId)}</span>` : ''}
        </div>

        <h2 class="portal-state-title" style="font-size: 1.3rem;">Activate Your Staff Account</h2>
        <p class="portal-state-desc" style="text-align: left; margin: 6px 0 18px;">
          Enter your phone number and create a secure password to complete your onboarding. Your assigned staff role is automatically applied from your approved application.
        </p>

        <form id="activate-account-form" style="display: grid; gap: 14px;">
          <div class="portal-field">
            <label for="act-name">Full Name</label>
            <input id="act-name" type="text" value="${escapeHtml(applicant.name)}" readonly />
          </div>

          <div class="portal-field">
            <label for="act-email">Email Address</label>
            <input id="act-email" type="email" value="${escapeHtml(applicant.email)}" readonly />
          </div>

          <div class="portal-field">
            <label for="act-phone">Phone Number</label>
            <input id="act-phone" type="tel" required minlength="8" maxlength="20" placeholder="e.g. +1 555 234 5678" autocomplete="tel" />
          </div>

          <div class="portal-field">
            <label for="act-password">Create Password</label>
            <div style="display: flex; gap: 8px;">
              <input id="act-password" type="password" required autocomplete="new-password" placeholder="Minimum 8 characters" />
              <button type="button" class="portal-btn-secondary" id="toggle-act-pass" style="white-space: nowrap;">Show</button>
            </div>
          </div>

          <div>
            <div style="display: flex; justify-content: space-between; font-size: 0.78rem; margin-bottom: 6px;">
              <span style="color: var(--text-secondary);">Password Strength</span>
              <strong id="act-strength-label" style="color: var(--text-muted);">Enter password</strong>
            </div>
            <div style="height: 6px; border-radius: 999px; background: var(--bg-surface-elevated); overflow: hidden;">
              <div id="act-strength-bar" style="height: 100%; width: 0%; transition: width 0.2s ease, background-color 0.2s ease;"></div>
            </div>
            <ul id="act-rules-list" style="list-style: none; margin-top: 10px; display: grid; gap: 4px; font-size: 0.76rem; color: var(--text-muted);">
              <li data-rule="length">• At least 8 characters</li>
              <li data-rule="upper">• At least one uppercase letter (A-Z)</li>
              <li data-rule="lower">• At least one lowercase letter (a-z)</li>
              <li data-rule="number">• At least one number (0-9)</li>
              <li data-rule="special">• At least one special character (!@#$...)</li>
            </ul>
          </div>

          <div class="portal-field">
            <label for="act-confirm-password">Confirm Password</label>
            <div style="display: flex; gap: 8px;">
              <input id="act-confirm-password" type="password" required autocomplete="new-password" placeholder="Re-enter password" />
              <button type="button" class="portal-btn-secondary" id="toggle-act-confirm" style="white-space: nowrap;">Show</button>
            </div>
            <div id="act-match-hint" style="font-size: 0.76rem; margin-top: 6px; color: var(--text-muted);"></div>
          </div>

          <div id="act-error-banner" class="auth-inline-error" role="alert" aria-live="polite"></div>

          <button type="submit" class="btn btn-primary" id="act-submit-btn" style="width: 100%; padding: 12px; margin-top: 4px;">
            Activate Account
          </button>
        </form>
      </div>
    </div>
  `;

  const phoneInput = document.getElementById('act-phone');
  const passInput = document.getElementById('act-password');
  const confirmInput = document.getElementById('act-confirm-password');
  const strengthBar = document.getElementById('act-strength-bar');
  const strengthLabel = document.getElementById('act-strength-label');
  const matchHint = document.getElementById('act-match-hint');
  const rulesList = document.getElementById('act-rules-list');
  const errorBanner = document.getElementById('act-error-banner');

  const setActivationError = (msg) => {
    if (!errorBanner) return;
    if (msg) {
      errorBanner.textContent = msg;
      errorBanner.classList.add('visible');
    } else {
      errorBanner.textContent = '';
      errorBanner.classList.remove('visible');
    }
  };

  const wireToggle = (btnId, inputEl) => {
    const btn = document.getElementById(btnId);
    btn?.addEventListener('click', () => {
      const showing = inputEl.type === 'text';
      inputEl.type = showing ? 'password' : 'text';
      btn.textContent = showing ? 'Show' : 'Hide';
    });
  };
  wireToggle('toggle-act-pass', passInput);
  wireToggle('toggle-act-confirm', confirmInput);

  function updateStrengthUI() {
    const pwd = passInput.value;
    const confirm = confirmInput.value;
    const result = evaluatePasswordStrength(pwd);

    if (!pwd) {
      strengthBar.style.width = '0%';
      strengthLabel.textContent = 'Enter password';
      strengthLabel.style.color = 'var(--text-muted)';
    } else {
      strengthBar.style.width = `${(result.score / 5) * 100}%`;
      strengthBar.style.backgroundColor = result.color;
      strengthLabel.textContent = result.label;
      strengthLabel.style.color = result.color;
    }

    Object.entries(result.checks).forEach(([key, passed]) => {
      const li = rulesList?.querySelector(`[data-rule="${key}"]`);
      if (li) li.style.color = passed ? '#10b981' : 'var(--text-muted)';
    });

    if (!confirm) {
      matchHint.textContent = '';
    } else if (pwd === confirm) {
      matchHint.textContent = 'Passwords match';
      matchHint.style.color = '#10b981';
    } else {
      matchHint.textContent = 'Passwords do not match';
      matchHint.style.color = '#f43f5e';
    }

    return result;
  }

  passInput?.addEventListener('input', updateStrengthUI);
  confirmInput?.addEventListener('input', updateStrengthUI);

  let isActivating = false;
  document.getElementById('activate-account-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isActivating) return;
    setActivationError('');
    const phone = phoneInput.value.trim();
    const pwd = passInput.value;
    const confirm = confirmInput.value;
    const strength = updateStrengthUI();

    if (phone.length < 8) {
      const msg = 'Please enter a valid phone number (at least 8 characters).';
      setActivationError(msg);
      window.showToast?.(msg, 'error');
      phoneInput.focus();
      return;
    }

    if (!strength.valid) {
      const msg = 'Please meet all password strength requirements.';
      setActivationError(msg);
      window.showToast?.(msg, 'error');
      return;
    }

    if (pwd !== confirm) {
      const msg = 'Password and confirmation do not match.';
      setActivationError(msg);
      window.showToast?.(msg, 'error');
      return;
    }

    isActivating = true;
    const submitBtn = document.getElementById('act-submit-btn');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Activating Account...';

    const res = await apiRequest('/auth/activate-account', {
      method: 'POST',
      body: JSON.stringify({ token, phone, password: pwd, confirmPassword: confirm }),
      _skipAuthRefresh: true
    });

    if (res.ok && res.data) {
      portalRoot.innerHTML = `
        <div class="portal-fullscreen-state">
          <div class="portal-fullscreen-card">
            <div class="portal-state-icon" style="margin: 0 auto 14px; background: rgba(16, 185, 129, 0.14); color: #34d399;">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4">
                <polyline points="20 6 9 17 4 12"/>
              </svg>
            </div>
            <h2 class="portal-state-title" style="font-size: 1.35rem;">Account Activated</h2>
            <p class="portal-state-desc" style="margin: 10px auto 18px;">
              Your <strong>${escapeHtml(res.data.role)}</strong> account (<strong>${escapeHtml(res.data.email)}</strong>) is now <strong>ACTIVE</strong>. Sign in with your email and newly created password to open your dashboard.
            </p>
            <button type="button" class="btn btn-primary" id="act-go-login" style="padding: 11px 22px;">
              Sign In to MedAssist
            </button>
          </div>
        </div>
      `;
      document.getElementById('act-go-login')?.addEventListener('click', () => {
        navigate('/', { replace: true });
        if (onOpenLogin) onOpenLogin();
      });
    } else {
      isActivating = false;
      submitBtn.disabled = false;
      submitBtn.textContent = 'Activate Account';
      const errMsg = res.networkError
        ? 'Network error while activating account. Please retry in a few seconds.'
        : res.message || 'Failed to activate account.';
      setActivationError(errMsg);
      window.showToast?.(errMsg, 'error');
    }
  });
}
