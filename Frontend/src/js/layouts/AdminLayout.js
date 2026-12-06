// AdminLayout: Enterprise clinic-administration layout with 13 navigation items

import { renderPortalShell } from './portalShell.js';

const icon = (pathD) =>
  `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${pathD}</svg>`;

export const ADMIN_NAV_ITEMS = [
  {
    section: 'Overview',
    items: [
      {
        path: '/admin/dashboard',
        label: 'Dashboard',
        subtitle: 'Real-time clinic overview & operational metrics',
        icon: icon('<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>')
      }
    ]
  },
  {
    section: 'Staff & Applications',
    items: [
      {
        path: '/admin/staff',
        label: 'All Staff & Users',
        subtitle: 'Registered staff and patient accounts from MongoDB',
        icon: icon('<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>')
      },
      {
        path: '/admin/applications/pending',
        label: 'Pending Applications',
        subtitle: 'Review and approve or reject incoming staff applications',
        icon: icon('<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>')
      },
      {
        path: '/admin/applications/approved',
        label: 'Approved Applications',
        subtitle: 'Staff applications approved and provisioned by administrators',
        icon: icon('<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>')
      },
      {
        path: '/admin/applications/rejected',
        label: 'Rejected Applications',
        subtitle: 'Rejected staff applications and review reasons',
        icon: icon('<circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>')
      }
    ]
  },
  {
    section: 'Directory & Operations',
    items: [
      {
        path: '/admin/doctors',
        label: 'Doctor Management',
        subtitle: 'Physician profiles, specializations, and active duty status',
        icon: icon('<path d="M4.8 2.3A.3.3 0 1 0 5 2H4a2 2 0 0 0-2 2v5a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6V4a2 2 0 0 0-2-2h-1a.2.2 0 1 0 .3.3"/><path d="M8 15v1a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6v-4"/><circle cx="20" cy="10" r="2"/>')
      },
      {
        path: '/admin/departments',
        label: 'Department Management',
        subtitle: 'Clinical departments and specialty units',
        icon: icon('<path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/>')
      },
      {
        path: '/admin/services',
        label: 'Services Management',
        subtitle: 'Consultation fees, diagnostic services, and durations',
        icon: icon('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="12" y1="18" x2="12" y2="12"/><line x1="9" y1="15" x2="15" y2="15"/>')
      },
      {
        path: '/admin/schedules',
        label: 'Doctor Schedules',
        subtitle: 'Weekly shifts, breaks, and clinic availability',
        icon: icon('<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>')
      }
    ]
  },
  {
    section: 'Patients & Clinical Flow',
    items: [
      {
        path: '/admin/patients',
        label: 'Patient Management',
        subtitle: 'Registered patient profiles and demographics',
        icon: icon('<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>')
      },
      {
        path: '/admin/appointments',
        label: 'Appointment Management',
        subtitle: 'Clinic appointment queue, check-ins, and completions',
        icon: icon('<rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>')
      },
      {
        path: '/admin/billing',
        label: 'Billing & Payments',
        subtitle: 'Invoices, collections, and payment statuses',
        icon: icon('<rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/>')
      },
      {
        path: '/admin/applications',
        label: 'All Applications',
        subtitle: 'Complete staff application history (pending, approved, rejected)',
        icon: icon('<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/>')
      }
    ]
  },
  {
    section: 'Governance & System',
    items: [
      {
        path: '/admin/reports',
        label: 'Reports & Analytics',
        subtitle: 'Operational utilization and revenue analytics',
        icon: icon('<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>')
      },
      {
        path: '/admin/audit-logs',
        label: 'Audit Logs',
        subtitle: 'Immutable clinic security & compliance trail',
        icon: icon('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>')
      },
      {
        path: '/admin/settings',
        label: 'Settings',
        subtitle: 'Administrator profile, theme, and system status',
        icon: icon('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>')
      }
    ]
  }
];

export function renderAdminLayout({ portalRoot, activePath, user, onLogout, onToggleTheme, getThemeIconHtml }) {
  const flat = ADMIN_NAV_ITEMS.flatMap((s) => s.items);
  const current = flat.find((item) => item.path === activePath) || flat[0];

  return renderPortalShell({
    portalRoot,
    portalTitle: 'MedAssist Admin Console',
    roleLabel: 'Admin Portal',
    navSections: ADMIN_NAV_ITEMS.map((s) => ({ heading: s.section, items: s.items })),
    activePath: current.path,
    pageTitle: current.label,
    pageSubtitle: current.subtitle,
    user,
    onLogout,
    onToggleTheme,
    getThemeIconHtml
  });
}
