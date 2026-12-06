// ReceptionistLayout: Dedicated Front-Desk Operations layout with 8 navigation items

import { renderPortalShell } from './portalShell.js';

const icon = (pathD) =>
  `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${pathD}</svg>`;

export const RECEPTIONIST_NAV_SECTIONS = [
  {
    heading: 'Overview',
    items: [
      {
        path: '/receptionist/dashboard',
        label: 'Dashboard',
        subtitle: 'Today’s arrivals, waiting queue, registrations, and pending payments',
        icon: icon('<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>')
      }
    ]
  },
  {
    heading: 'Patient Intake',
    items: [
      {
        path: '/receptionist/register-patient',
        label: 'Register Patient',
        subtitle: 'Walk-in patient intake and reference number generation',
        icon: icon('<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/>')
      },
      {
        path: '/receptionist/patients',
        label: 'Patient Search',
        subtitle: 'Find patients by name, phone, or reference number',
        icon: icon('<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>')
      }
    ]
  },
  {
    heading: 'Appointments & Queue',
    items: [
      {
        path: '/receptionist/appointments',
        label: 'Appointments',
        subtitle: 'View and filter scheduled clinic appointments',
        icon: icon('<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>')
      },
      {
        path: '/receptionist/book-appointment',
        label: 'Book Appointment',
        subtitle: 'Schedule conflict-free clinic slots for patients',
        icon: icon('<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="12" y1="11" x2="12" y2="17"/><line x1="9" y1="14" x2="15" y2="14"/>')
      },
      {
        path: '/receptionist/reschedule',
        label: 'Reschedule & Manage',
        subtitle: 'Handle rescheduling requests and eligible cancellations',
        icon: icon('<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>')
      },
      {
        path: '/receptionist/queue',
        label: 'Queue Management',
        subtitle: 'Patient check-in, queue numbers, and doctor-wise waiting queues',
        icon: icon('<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>')
      }
    ]
  },
  {
    heading: 'Payments',
    items: [
      {
        path: '/receptionist/billing',
        label: 'Billing & Receipts',
        subtitle: 'Create service invoices, record payments, and print receipts',
        icon: icon('<rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/>')
      }
    ]
  }
];

export function renderReceptionistLayout({ portalRoot, activePath, user, onLogout, onToggleTheme, getThemeIconHtml }) {
  const flat = RECEPTIONIST_NAV_SECTIONS.flatMap((s) => s.items);
  const current = flat.find((item) => item.path === activePath) || flat[0];

  return renderPortalShell({
    portalRoot,
    portalTitle: 'MedAssist Front Desk',
    roleLabel: 'Receptionist Portal',
    navSections: RECEPTIONIST_NAV_SECTIONS,
    activePath: current.path,
    pageTitle: current.label,
    pageSubtitle: current.subtitle,
    user,
    onLogout,
    onToggleTheme,
    getThemeIconHtml
  });
}
