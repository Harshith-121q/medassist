// LabLayout: Laboratory workflow layout for LAB_TECHNICIAN users

import { renderPortalShell } from './portalShell.js';

const icon = (pathD) =>
  `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${pathD}</svg>`;

export const LAB_NAV_SECTIONS = [
  {
    heading: 'Laboratory Diagnostics',
    items: [
      { path: '/lab/dashboard', label: 'Dashboard', subtitle: 'Pending diagnostic orders and sample queue', icon: icon('<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>') },
      { path: '/lab/orders', label: 'Lab Orders', subtitle: 'Physician-ordered laboratory tests', icon: icon('<path d="M9 3h6"/><path d="M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3"/>') },
      { path: '/lab/results', label: 'Test Results', subtitle: 'Upload and release diagnostic reports', icon: icon('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>') }
    ]
  }
];

export function renderLabLayout({ portalRoot, activePath, user, onLogout, onToggleTheme, getThemeIconHtml }) {
  const flat = LAB_NAV_SECTIONS.flatMap((s) => s.items);
  const current = flat.find((item) => item.path === activePath) || flat[0];

  return renderPortalShell({
    portalRoot,
    portalTitle: 'MedAssist Laboratory Portal',
    roleLabel: 'Lab Technician Portal',
    navSections: LAB_NAV_SECTIONS,
    activePath: current.path,
    pageTitle: current.label,
    pageSubtitle: current.subtitle,
    user,
    onLogout,
    onToggleTheme,
    getThemeIconHtml
  });
}
