// PatientLayout: Authenticated patient portal layout

import { renderPortalShell } from './portalShell.js';

const icon = (pathD) =>
  `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${pathD}</svg>`;

export const PATIENT_NAV_SECTIONS = [
  {
    heading: 'My Care Portal',
    items: [
      { path: '/patient/dashboard', label: 'Dashboard', subtitle: 'Your upcoming visits, records, and invoices', icon: icon('<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>') },
      { path: '/patient/profile', label: 'My Profile', subtitle: 'Personal details, emergency contact, and health summary', icon: icon('<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>') },
      { path: '/patient/appointments', label: 'My Appointments', subtitle: 'Scheduled in-clinic consultations', icon: icon('<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>') },
      { path: '/patient/records', label: 'Medical Records', subtitle: 'Approved visit notes and health history', icon: icon('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>') },
      { path: '/patient/prescriptions', label: 'Prescriptions', subtitle: 'Doctor-issued prescriptions', icon: icon('<path d="M10 3v18"/><path d="M5 8h10"/><path d="M5 16h10"/>') },
      { path: '/patient/lab-results', label: 'Lab Results', subtitle: 'Verified diagnostic reports', icon: icon('<path d="M9 3h6"/><path d="M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3"/>') },
      { path: '/patient/invoices', label: 'Billing & Invoices', subtitle: 'Consultation and diagnostic receipts', icon: icon('<rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/>') }
    ]
  }
];

export function renderPatientLayout({ portalRoot, activePath, user, onLogout, onToggleTheme, getThemeIconHtml }) {
  const flat = PATIENT_NAV_SECTIONS.flatMap((s) => s.items);
  const current = flat.find((item) => item.path === activePath) || flat[0];

  return renderPortalShell({
    portalRoot,
    portalTitle: 'MedAssist Patient Portal',
    roleLabel: 'Patient Portal',
    navSections: PATIENT_NAV_SECTIONS,
    activePath: current.path,
    pageTitle: current.label,
    pageSubtitle: current.subtitle,
    user,
    onLogout,
    onToggleTheme,
    getThemeIconHtml
  });
}
