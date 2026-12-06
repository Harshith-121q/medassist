// Authoritative centralized authentication state backed by GET /api/auth/me & /api/auth/refresh

import { apiRequest, setAccessToken, configureAuthInterceptor } from './api.js';

export const ROLE_DASHBOARDS = {
  ADMIN: '/admin/dashboard',
  DOCTOR: '/doctor/dashboard',
  RECEPTIONIST: '/receptionist/dashboard',
  LAB_TECHNICIAN: '/lab/dashboard',
  PATIENT: '/patient/dashboard'
};

export const ROLE_LABELS = {
  ADMIN: 'Administrator',
  DOCTOR: 'Doctor',
  RECEPTIONIST: 'Receptionist',
  LAB_TECHNICIAN: 'Lab Technician',
  PATIENT: 'Patient'
};

const authState = {
  user: null,
  loading: true,
  initialized: false,
  networkError: false
};

const listeners = new Set();
let sessionExpiredHandler = null;
let handlingExpiration = false;

function notify() {
  const snapshot = getAuthState();
  listeners.forEach((fn) => {
    try {
      fn(snapshot);
    } catch (err) {
      console.error('Auth listener error:', err);
    }
  });
}

function clearCachedUserData() {
  setAccessToken(null);
  localStorage.removeItem('medassist_user');
}

export function getAuthState() {
  return { ...authState };
}

export function subscribeAuth(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setSessionExpiredHandler(handler) {
  sessionExpiredHandler = handler || null;
}

export function getDashboardPathForRole(role) {
  return ROLE_DASHBOARDS[role] || '/';
}

export function getRoleLabel(role) {
  return ROLE_LABELS[role] || role || 'User';
}

export function setAuthenticatedUser(user, accessToken = null) {
  if (accessToken) {
    setAccessToken(accessToken);
  }
  authState.user = user || null;
  authState.loading = false;
  authState.initialized = true;
  authState.networkError = false;

  if (user) {
    localStorage.setItem('medassist_user', JSON.stringify(user));
  } else {
    localStorage.removeItem('medassist_user');
  }
  notify();
}

async function refreshSessionToken() {
  const refreshRes = await apiRequest('/auth/refresh', {
    method: 'POST',
    body: JSON.stringify({}),
    _skipAuthRefresh: true
  });

  if (refreshRes.ok && refreshRes.data?.token) {
    setAccessToken(refreshRes.data.token);
    if (refreshRes.data.user) {
      authState.user = refreshRes.data.user;
      authState.networkError = false;
      localStorage.setItem('medassist_user', JSON.stringify(refreshRes.data.user));
    }
    return { ok: true, status: refreshRes.status, networkError: false };
  }

  return {
    ok: false,
    status: refreshRes.status,
    networkError: Boolean(refreshRes.networkError)
  };
}

function handleSessionExpired() {
  if (handlingExpiration) return;
  const hadActiveUser = Boolean(authState.user);
  handlingExpiration = true;

  try {
    clearCachedUserData();
    authState.user = null;
    authState.loading = false;
    authState.initialized = true;
    authState.networkError = false;
    notify();

    if (hadActiveUser && sessionExpiredHandler) {
      sessionExpiredHandler();
    }
  } finally {
    setTimeout(() => {
      handlingExpiration = false;
    }, 500);
  }
}

configureAuthInterceptor({
  refreshSession: refreshSessionToken,
  onSessionExpired: handleSessionExpired
});

/**
 * Verify active session using GET /api/auth/session (never trusts localStorage role alone).
 * Returns 200 { authenticated: false, data: null } for guests so unauthenticated loads
 * do not trigger console 401/400 noise, while silently restoring refresh-cookie sessions.
 * Distinguishes actual auth failures from temporary network/server errors.
 */
export async function initAuthSession() {
  authState.loading = true;
  authState.networkError = false;
  notify();

  const sessionRes = await apiRequest('/auth/session', {
    method: 'GET',
    _skipAuthRefresh: true
  });

  if (sessionRes.ok && sessionRes.raw?.authenticated && sessionRes.data) {
    authState.user = sessionRes.data;
    authState.networkError = false;
    localStorage.setItem('medassist_user', JSON.stringify(sessionRes.data));
  } else if (sessionRes.networkError || sessionRes.status >= 500) {
    // Do not wipe session or redirect as expired on temporary network/5xx error
    authState.networkError = true;
  } else {
    authState.user = null;
    authState.networkError = false;
    clearCachedUserData();
  }

  authState.loading = false;
  authState.initialized = true;
  notify();
  return getAuthState();
}

export async function logoutSession() {
  await apiRequest('/auth/logout', {
    method: 'POST',
    body: JSON.stringify({}),
    _skipAuthRefresh: true
  });
  clearCachedUserData();
  authState.user = null;
  authState.loading = false;
  authState.initialized = true;
  authState.networkError = false;
  notify();
}
