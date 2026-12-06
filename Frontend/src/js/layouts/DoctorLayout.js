// DoctorLayout: Separate clinical workspace layout for DOCTOR users

import { renderPortalShell } from './portalShell.js';

const icon = (pathD) =>
  `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${pathD}</svg>`;

export const DOCTOR_NAV_SECTIONS = [
  {
    heading: 'Clinical Workspace',
    items: [
      { path: '/doctor/dashboard', label: 'Dashboard', subtitle: 'Physician daily schedule and patient queue', icon: icon('<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>') },
      { path: '/doctor/appointments', label: 'My Appointments', subtitle: 'Assigned in-clinic consultations', icon: icon('<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>') },
      { path: '/doctor/patients', label: 'My Patients', subtitle: 'Patient charts & visit history', icon: icon('<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>') },
      { path: '/doctor/prescriptions', label: 'Prescriptions', subtitle: 'Issued medications & follow-ups', icon: icon('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>') },
      { path: '/doctor/lab-reports', label: 'Lab Reports', subtitle: 'Diagnostic orders and verified results', icon: icon('<path d="M9 3h6"/><path d="M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3"/>') }
    ]
  }
];

export function renderDoctorLayout({ portalRoot, activePath, user, onLogout, onToggleTheme, getThemeIconHtml }) {
  const flat = DOCTOR_NAV_SECTIONS.flatMap((s) => s.items);
  const current = flat.find((item) => item.path === activePath) || flat[0];

  return renderPortalShell({
    portalRoot,
    portalTitle: 'MedAssist Doctor Portal',
    roleLabel: 'Doctor Portal',
    navSections: DOCTOR_NAV_SECTIONS,
    activePath: current.path,
    pageTitle: current.label,
    pageSubtitle: current.subtitle,
    user,
    onLogout,
    onToggleTheme,
    getThemeIconHtml
  });
}
