// Shared API client with centralized 401 refresh-token retry & session expiration handling

export const API_BASE = import.meta.env?.VITE_API_URL || (
  import.meta.env?.DEV
    ? '/api'
    : 'https://medassist-2asa.onrender.com/api'
);

let inMemoryAccessToken = null;
let authInterceptor = {
  refreshSession: null,
  onSessionExpired: null
};
let activeRefreshPromise = null;

export function setAccessToken(token) {
  inMemoryAccessToken = token || null;
}

export function getAccessToken() {
  return inMemoryAccessToken;
}

export function configureAuthInterceptor({ refreshSession, onSessionExpired }) {
  authInterceptor.refreshSession = refreshSession || null;
  authInterceptor.onSessionExpired = onSessionExpired || null;
}

function shouldAttemptRefresh(endpoint, options) {
  if (options?._skipAuthRefresh || options?._retried) return false;
  const clean = endpoint.split('?')[0];
  const excluded = [
    '/auth/login',
    '/auth/register',
    '/auth/verify-otp',
    '/auth/resend-otp',
    '/auth/refresh',
    '/auth/logout'
  ];
  return !excluded.some((path) => clean.endsWith(path));
}

async function runDeduplicatedRefresh() {
  if (!authInterceptor.refreshSession) {
    return { ok: false, status: 401, networkError: false };
  }
  if (!activeRefreshPromise) {
    activeRefreshPromise = authInterceptor.refreshSession().finally(() => {
      activeRefreshPromise = null;
    });
  }
  return activeRefreshPromise;
}

/**
 * Perform an authenticated JSON request with credentials included.
 * Automatically attempts one refresh-token exchange on 401 and invokes
 * centralized session-expiration handling if refresh fails with an auth error.
 */
export async function apiRequest(endpoint, options = {}) {
  const url = endpoint.startsWith('http')
    ? endpoint
    : `${API_BASE}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };

  if (inMemoryAccessToken && !headers.Authorization) {
    headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }

  try {
    const response = await fetch(url, {
      ...options,
      headers,
      credentials: 'include',
      ...(import.meta.env?.DEV ? { cache: 'no-store' } : {})
    });

    let payload = null;
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      payload = await response.json().catch(() => null);
    }

    if (response.status === 401 && shouldAttemptRefresh(endpoint, options)) {
      const refreshResult = await runDeduplicatedRefresh();

      if (refreshResult.ok) {
        const retryHeaders = { ...(options.headers || {}) };
        if (inMemoryAccessToken) {
          retryHeaders.Authorization = `Bearer ${inMemoryAccessToken}`;
        }
        const retried = await apiRequest(endpoint, {
          ...options,
          headers: retryHeaders,
          _retried: true
        });
        if (retried.status === 401 && authInterceptor.onSessionExpired) {
          authInterceptor.onSessionExpired();
        }
        return retried;
      }

      // Only expire session on actual auth failures (400/401/403), never on temporary network/5xx errors
      if (
        !refreshResult.networkError &&
        refreshResult.status > 0 &&
        refreshResult.status < 500 &&
        authInterceptor.onSessionExpired
      ) {
        authInterceptor.onSessionExpired();
      }
    }

    return {
      ok: response.ok,
      status: response.status,
      data: payload?.data ?? null,
      raw: payload,
      message: payload?.message || (response.ok ? 'OK' : `Request failed (${response.status})`)
    };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      data: null,
      raw: null,
      message: error?.message || 'Network error while contacting server',
      networkError: true
    };
  }
}
