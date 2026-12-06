// Client-side History API router with role-based access guards

import { getAuthState, getDashboardPathForRole } from './auth.js';

let routeResolver = null;
let lastUnauthorizedContext = { attemptedPath: '', requiredRole: '' };

export function getUnauthorizedContext() {
  return { ...lastUnauthorizedContext };
}

export function normalizePath(pathname) {
  if (!pathname || pathname === '') return '/';
  const cleaned = pathname.replace(/\/+$/, '');
  return cleaned === '' ? '/' : cleaned;
}

export function getRequiredRoleForPath(pathname) {
  const path = normalizePath(pathname);
  if (path === '/admin' || path.startsWith('/admin/')) return 'ADMIN';
  if (path === '/doctor' || path.startsWith('/doctor/')) return 'DOCTOR';
  if (path === '/receptionist' || path.startsWith('/receptionist/')) return 'RECEPTIONIST';
  if (path === '/lab' || path.startsWith('/lab/')) return 'LAB_TECHNICIAN';
  if (path === '/patient' || path.startsWith('/patient/')) return 'PATIENT';
  return null;
}

export function navigate(path, { replace = false } = {}) {
  const target = normalizePath(path);
  const current = normalizePath(window.location.pathname);

  if (current !== target) {
    if (replace) {
      window.history.replaceState({}, '', target);
    } else {
      window.history.pushState({}, '', target);
    }
  }

  if (routeResolver) {
    routeResolver(target);
  }
}

export function evaluateCurrentRoute() {
  if (!routeResolver) return;
  routeResolver(normalizePath(window.location.pathname));
}

export function startRouter(onResolve) {
  routeResolver = (rawPath) => {
    const path = normalizePath(rawPath);
    const { user, loading, initialized, networkError } = getAuthState();
    const requiredRole = getRequiredRoleForPath(path);

    if (path === '/activate-account') {
      return onResolve({ mode: 'activate-account', path, requiredRole: null, user });
    }

    // Wait until authentication state has been restored before making routing decisions
    if (!initialized || loading) {
      return onResolve({ mode: 'loading', path, requiredRole, user: null });
    }

    // Handle bare role roots by normalizing to each role's dashboard
    if (requiredRole && path === `/${requiredRole === 'LAB_TECHNICIAN' ? 'lab' : requiredRole.toLowerCase()}`) {
      const dash = getDashboardPathForRole(requiredRole);
      window.history.replaceState({}, '', dash);
      return routeResolver(dash);
    }

    if (requiredRole && networkError && !user) {
      return onResolve({ mode: 'network-error', path, requiredRole, user: null });
    }

    if (requiredRole && !user) {
      return onResolve({ mode: 'unauthenticated', path, requiredRole, user: null });
    }

    if (requiredRole && user && user.role !== requiredRole) {
      lastUnauthorizedContext = { attemptedPath: path, requiredRole };
      if (path !== '/unauthorized') {
        window.history.replaceState({}, '', '/unauthorized');
      }
      return onResolve({ mode: 'unauthorized', path: '/unauthorized', requiredRole, user });
    }

    if (path === '/unauthorized') {
      return onResolve({
        mode: 'unauthorized',
        path,
        requiredRole: lastUnauthorizedContext.requiredRole,
        user
      });
    }

    if (requiredRole && user && user.role === requiredRole) {
      return onResolve({ mode: 'portal', path, requiredRole, user });
    }

    // Authenticated users visiting public root `/` redirect to their role dashboard
    if (path === '/' && user) {
      const dash = getDashboardPathForRole(user.role);
      if (dash && dash !== '/') {
        window.history.replaceState({}, '', dash);
        return routeResolver(dash);
      }
    }

    return onResolve({ mode: 'public', path, requiredRole: null, user });
  };

  window.addEventListener('popstate', () => {
    evaluateCurrentRoute();
  });

  evaluateCurrentRoute();
}
