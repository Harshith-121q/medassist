// Shared shell renderer used by role-specific layout modules (no duplication)

import { getRoleLabel } from '../core/auth.js';
import { navigate } from '../core/router.js';

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getInitials(name) {
  const parts = String(name || 'U').trim().split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return parts[0].slice(0, 2).toUpperCase();
}

export function renderPortalShell({
  portalRoot,
  portalTitle,
  roleLabel,
  navSections,
  activePath,
  pageTitle,
  pageSubtitle,
  user,
  onLogout,
  onToggleTheme,
  getThemeIconHtml,
  extraFooterHtml = ''
}) {
  const navHtml = navSections
    .map((section) => {
      const itemsHtml = section.items
        .map((item) => {
          const isActive = activePath === item.path;
          return `
            <button
              type="button"
              class="portal-nav-item ${isActive ? 'active' : ''}"
              data-portal-route="${escapeHtml(item.path)}"
            >
              ${item.icon}
              <span>${escapeHtml(item.label)}</span>
            </button>
          `;
        })
        .join('');

      return `
        ${section.heading ? `<div class="portal-nav-section">${escapeHtml(section.heading)}</div>` : ''}
        ${itemsHtml}
      `;
    })
    .join('');

  portalRoot.innerHTML = `
    <div class="portal-shell" id="portal-shell">
      <div class="portal-sidebar-backdrop" id="portal-sidebar-backdrop"></div>

      <aside class="portal-sidebar" aria-label="${escapeHtml(portalTitle)} Navigation">
        <div class="portal-sidebar-brand">
          <button type="button" class="portal-brand-link" data-portal-route="${escapeHtml(navSections[0]?.items[0]?.path || '/')}">
            <div class="portal-brand-icon">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                <path d="M12 2v20M2 12h20"/>
              </svg>
            </div>
            <span>Med<span class="gradient-text">Assist</span></span>
          </button>
          <button type="button" class="portal-sidebar-close-btn" id="portal-sidebar-close" aria-label="Close Sidebar">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        <div class="portal-role-badge">
          <span class="portal-topbar-dot"></span>
          <span>${escapeHtml(roleLabel)}</span>
        </div>

        <nav class="portal-nav">
          ${navHtml}
        </nav>

        <div class="portal-sidebar-footer">
          ${extraFooterHtml}
          <div class="portal-user-card">
            <div class="portal-user-avatar">${escapeHtml(getInitials(user?.name))}</div>
            <div class="portal-user-meta">
              <div class="portal-user-name">${escapeHtml(user?.name || 'Authenticated User')}</div>
              <div class="portal-user-email">${escapeHtml(user?.email || getRoleLabel(user?.role))}</div>
            </div>
          </div>
          <button type="button" class="portal-logout-btn" id="portal-logout-btn">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>
            </svg>
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      <div class="portal-main">
        <header class="portal-topbar">
          <div class="portal-topbar-left">
            <button type="button" class="portal-mobile-menu-btn" id="portal-mobile-menu-btn" aria-label="Open Navigation">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/>
              </svg>
            </button>
            <div>
              <h1 class="portal-page-heading" id="portal-page-heading">${escapeHtml(pageTitle)}</h1>
              <div class="portal-page-sub" id="portal-page-sub">${escapeHtml(pageSubtitle || portalTitle)}</div>
            </div>
          </div>

          <div class="portal-topbar-right">
            <button type="button" class="portal-icon-btn" id="portal-theme-toggle" title="Toggle Dark/Light Theme" aria-label="Toggle Theme">
              ${getThemeIconHtml()}
            </button>
            <div class="portal-topbar-pill">
              <span class="portal-topbar-dot"></span>
              <span>${escapeHtml(user?.name || 'User')} · ${escapeHtml(getRoleLabel(user?.role))}</span>
            </div>
          </div>
        </header>

        <main class="portal-content" id="portal-page-outlet"></main>
      </div>
    </div>
  `;

  const shell = document.getElementById('portal-shell');
  const closeDrawer = () => shell?.classList.remove('sidebar-open');

  document.getElementById('portal-mobile-menu-btn')?.addEventListener('click', () => {
    shell?.classList.add('sidebar-open');
  });
  document.getElementById('portal-sidebar-close')?.addEventListener('click', closeDrawer);
  document.getElementById('portal-sidebar-backdrop')?.addEventListener('click', closeDrawer);

  portalRoot.querySelectorAll('[data-portal-route]').forEach((el) => {
    el.addEventListener('click', () => {
      const target = el.getAttribute('data-portal-route');
      closeDrawer();
      if (target) navigate(target);
    });
  });

  document.getElementById('portal-logout-btn')?.addEventListener('click', () => {
    if (onLogout) onLogout();
  });

  document.getElementById('portal-theme-toggle')?.addEventListener('click', () => {
    if (onToggleTheme) {
      onToggleTheme();
      const btn = document.getElementById('portal-theme-toggle');
      if (btn) btn.innerHTML = getThemeIconHtml();
    }
  });

  return document.getElementById('portal-page-outlet');
}
