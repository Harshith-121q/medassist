// Loading and Unauthorized full-screen system views

import { getDashboardPathForRole, getRoleLabel } from '../../core/auth.js';
import { navigate } from '../../core/router.js';
import { escapeHtml } from '../../layouts/portalShell.js';

export function renderAuthLoadingView(portalRoot) {
  portalRoot.innerHTML = `
    <div class="portal-fullscreen-state">
      <div class="portal-fullscreen-card">
        <div class="portal-spinner" aria-hidden="true"></div>
        <h2 class="portal-state-title" style="font-size: 1.2rem;">Verifying Clinic Session</h2>
        <p class="portal-state-desc" style="margin-top: 8px;">
          Checking your authentication and role permissions with MedAssist...
        </p>
      </div>
    </div>
  `;
}

export function renderAuthNetworkErrorView(portalRoot, { onRetry }) {
  portalRoot.innerHTML = `
    <div class="portal-fullscreen-state">
      <div class="portal-fullscreen-card">
        <div class="portal-state-icon" style="margin: 0 auto 14px; background: rgba(245, 158, 11, 0.14); color: #fbbf24;">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
            <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
          </svg>
        </div>
        <h2 class="portal-state-title" style="font-size: 1.25rem;">Temporary Connection Issue</h2>
        <p class="portal-state-desc" style="margin: 10px auto 16px;">
          Unable to verify your session right now due to a temporary server or network interruption. Your session was not signed out.
        </p>
        <div style="display: flex; gap: 10px; justify-content: center; flex-wrap: wrap;">
          <button type="button" class="btn btn-primary" id="auth-retry-btn" style="padding: 10px 18px; font-size: 0.88rem;">
            Retry Verification
          </button>
          <button type="button" class="portal-btn-secondary" id="auth-home-btn">
            Public Homepage
          </button>
        </div>
      </div>
    </div>
  `;

  document.getElementById('auth-retry-btn')?.addEventListener('click', () => {
    if (onRetry) onRetry();
  });
  document.getElementById('auth-home-btn')?.addEventListener('click', () => {
    navigate('/');
  });
}

export function renderUnauthorizedView(portalRoot, { user, attemptedPath, requiredRole, onLogout }) {
  const ownDashboard = user ? getDashboardPathForRole(user.role) : '/';

  portalRoot.innerHTML = `
    <div class="portal-fullscreen-state">
      <div class="portal-fullscreen-card">
        <div class="portal-state-icon" style="margin: 0 auto 14px; background: rgba(244, 63, 94, 0.14); color: #fb7185;">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
            <circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>
          </svg>
        </div>
        <h2 class="portal-state-title" style="font-size: 1.35rem;">Unauthorized Access</h2>
        <p class="portal-state-desc" style="margin: 10px auto 16px;">
          ${user
            ? `Your account is signed in as <strong>${escapeHtml(getRoleLabel(user.role))}</strong> and does not have permission to access ${attemptedPath ? `<code>${escapeHtml(attemptedPath)}</code>` : 'this portal'}${requiredRole ? ` (requires ${escapeHtml(getRoleLabel(requiredRole))})` : ''}.`
            : 'You do not have permission to view this protected portal.'}
        </p>
        <div style="display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; margin-top: 18px;">
          <button type="button" class="btn btn-primary" id="unauth-go-dashboard" style="padding: 10px 18px; font-size: 0.88rem;">
            ${user ? `Go to ${escapeHtml(getRoleLabel(user.role))} Dashboard` : 'Return to Public Site'}
          </button>
          ${user ? `
            <button type="button" class="portal-btn-secondary" id="unauth-logout-btn">
              Sign Out
            </button>
          ` : ''}
        </div>
      </div>
    </div>
  `;

  document.getElementById('unauth-go-dashboard')?.addEventListener('click', () => {
    navigate(ownDashboard);
  });

  document.getElementById('unauth-logout-btn')?.addEventListener('click', () => {
    if (onLogout) onLogout();
  });
}
