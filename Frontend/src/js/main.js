// MedAssist Main Application Logic — Clinic Operations & Patient Care Portal

import { API_BASE } from './core/api.js';
import {
  getAuthState,
  subscribeAuth,
  initAuthSession,
  setAuthenticatedUser,
  setSessionExpiredHandler,
  logoutSession,
  getDashboardPathForRole,
  getRoleLabel
} from './core/auth.js';
import {
  startRouter,
  navigate,
  evaluateCurrentRoute,
  getUnauthorizedContext
} from './core/router.js';
import { showPublicLayout, hidePublicLayout } from './layouts/PublicLayout.js';
import { renderAdminLayout } from './layouts/AdminLayout.js';
import { renderDoctorLayout } from './layouts/DoctorLayout.js';
import { renderReceptionistLayout } from './layouts/ReceptionistLayout.js';
import { renderLabLayout } from './layouts/LabLayout.js';
import { renderPatientLayout } from './layouts/PatientLayout.js';
import {
  renderAuthLoadingView,
  renderAuthNetworkErrorView,
  renderUnauthorizedView
} from './pages/system/SystemViews.js';
import { renderAdminDashboard } from './pages/admin/AdminDashboardPage.js';
import { renderAdminSection } from './pages/admin/AdminSectionsPage.js';
import { renderAdminStaffPage } from './pages/admin/AdminStaffPage.js';
import { renderAdminApplicationsPage } from './pages/admin/AdminApplicationsPage.js';
import { renderRolePortalPage } from './pages/portals/RolePortalPages.js';
import { renderPatientDashboard } from './pages/patient/PatientDashboardPage.js';
import { renderPatientProfile } from './pages/patient/PatientProfilePage.js';
import { renderPatientSection } from './pages/patient/PatientPortalPages.js';
import { renderReceptionistDashboard } from './pages/receptionist/ReceptionistDashboardPage.js';
import { renderReceptionistSection } from './pages/receptionist/ReceptionistSectionsPage.js';
import { renderDoctorSection } from './pages/doctor/DoctorPortalPages.js';
import { renderLabSection } from './pages/lab/LabPortalPages.js';
import { renderActivateAccountPage } from './pages/public/ActivateAccountPage.js';
import { escapeHtml } from './layouts/portalShell.js';

// --- Live MongoDB-Backed Public Directory Cache (Populated via Backend APIs) ---
let PUBLIC_DEPARTMENTS = [];
let PUBLIC_DOCTORS = [];
let PUBLIC_SERVICES = [];
let selectedPublicDeptFilter = 'all';

const DEFAULT_DEPT_ICON = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M12 8v8M8 12h8"/></svg>`;

function getInitialsFromName(name) {
  const parts = String(name || 'DR').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return parts[0]?.slice(0, 2).toUpperCase() || 'DR';
}

async function loadPublicClinicDirectory() {
  try {
    const [deptRes, docRes, svcRes] = await Promise.all([
      fetch(`${API_BASE}/departments`).then((r) => r.json()).catch(() => null),
      fetch(`${API_BASE}/doctors`).then((r) => r.json()).catch(() => null),
      fetch(`${API_BASE}/services`).then((r) => r.json()).catch(() => null)
    ]);

    PUBLIC_DEPARTMENTS = Array.isArray(deptRes?.data) ? deptRes.data : [];
    PUBLIC_DOCTORS = Array.isArray(docRes?.data) ? docRes.data : [];
    PUBLIC_SERVICES = Array.isArray(svcRes?.data) ? svcRes.data : [];
  } catch {
    PUBLIC_DEPARTMENTS = [];
    PUBLIC_DOCTORS = [];
    PUBLIC_SERVICES = [];
  }

  renderDepartmentsSection();
  renderPublicServicesSection();
  renderDoctorsFilterBar();
  renderDoctorsGrid(selectedPublicDeptFilter);
  populateBookingDoctorAndServiceSelects();
  renderStaffRoleFields();
}

// --- State Management ---
let currentUser = null;
let lastRenderedRouteKey = '';

const ROLE_LAYOUTS = {
  ADMIN: renderAdminLayout,
  DOCTOR: renderDoctorLayout,
  RECEPTIONIST: renderReceptionistLayout,
  LAB_TECHNICIAN: renderLabLayout,
  PATIENT: renderPatientLayout
};

function getThemeIconHtml(theme = document.documentElement.getAttribute('data-theme') || 'dark') {
  return theme === 'dark'
    ? `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`
    : `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
}

function toggleAppTheme() {
  const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
  const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', newTheme);
  localStorage.setItem('medassist_theme', newTheme);
  updateThemeIcon(newTheme);
  const settingsThemeLabel = document.getElementById('settings-theme-label');
  if (settingsThemeLabel) settingsThemeLabel.textContent = newTheme;
  showToast(`Switched to ${newTheme} mode`, 'info');
}

function handleRouteResolution({ mode, path, requiredRole, user }) {
  const routeKey = mode === 'activate-account'
    ? `${mode}:${path}:${window.location.search}`
    : `${mode}:${path}:${user?.id || ''}:${user?.role || ''}`;
  if (routeKey === lastRenderedRouteKey && mode !== 'public') {
    return;
  }
  lastRenderedRouteKey = routeKey;

  if (mode === 'loading') {
    const portalRoot = hidePublicLayout();
    renderAuthLoadingView(portalRoot);
    return;
  }

  if (mode === 'activate-account') {
    const portalRoot = hidePublicLayout();
    renderActivateAccountPage(portalRoot, {
      onOpenLogin: () => window.openAuthModal('login')
    });
    return;
  }

  if (mode === 'network-error') {
    const portalRoot = hidePublicLayout();
    renderAuthNetworkErrorView(portalRoot, {
      onRetry: () => {
        lastRenderedRouteKey = '';
        initAuthSession();
      }
    });
    return;
  }

  if (mode === 'unauthenticated') {
    showPublicLayout();
    navigate('/', { replace: true });
    window.openAuthModal('login');
    showToast('Please sign in to access that portal.', 'info');
    return;
  }

  if (mode === 'unauthorized') {
    const portalRoot = hidePublicLayout();
    const ctx = getUnauthorizedContext();
    renderUnauthorizedView(portalRoot, {
      user,
      attemptedPath: ctx.attemptedPath,
      requiredRole: ctx.requiredRole || requiredRole,
      onLogout: handleLogout
    });
    return;
  }

  if (mode === 'portal' && user) {
    const portalRoot = hidePublicLayout();
    const renderLayout = ROLE_LAYOUTS[user.role];
    if (!renderLayout) {
      renderUnauthorizedView(portalRoot, { user, attemptedPath: path, requiredRole, onLogout: handleLogout });
      return;
    }

    const outlet = renderLayout({
      portalRoot,
      activePath: path,
      user,
      onLogout: handleLogout,
      onToggleTheme: toggleAppTheme,
      getThemeIconHtml: () => getThemeIconHtml()
    });

    if (user.role === 'ADMIN') {
      if (path === '/admin/dashboard') {
        renderAdminDashboard(outlet);
      } else if (path === '/admin/staff') {
        renderAdminStaffPage(outlet, user);
      } else if (path === '/admin/applications') {
        renderAdminApplicationsPage(outlet, 'ALL');
      } else if (path === '/admin/applications/pending') {
        renderAdminApplicationsPage(outlet, 'PENDING');
      } else if (path === '/admin/applications/approved') {
        renderAdminApplicationsPage(outlet, 'APPROVED');
      } else if (path === '/admin/applications/rejected') {
        renderAdminApplicationsPage(outlet, 'REJECTED');
      } else {
        renderAdminSection(outlet, path, user);
      }
    } else if (user.role === 'PATIENT') {
      if (path === '/patient/dashboard') {
        renderPatientDashboard(outlet, user);
      } else if (path === '/patient/profile') {
        renderPatientProfile(outlet);
      } else {
        renderPatientSection(outlet, path, user);
      }
    } else if (user.role === 'RECEPTIONIST') {
      if (path === '/receptionist/dashboard') {
        renderReceptionistDashboard(outlet, user);
      } else {
        renderReceptionistSection(outlet, path, user);
      }
    } else if (user.role === 'DOCTOR') {
      renderDoctorSection(outlet, path, user);
    } else if (user.role === 'LAB_TECHNICIAN') {
      renderLabSection(outlet, path, user);
    } else {
      renderRolePortalPage(outlet, { role: user.role, path, user });
    }
    return;
  }

  // Public route: redirect any authenticated user (including PATIENT) to their dashboard
  if (user) {
    navigate(getDashboardPathForRole(user.role), { replace: true });
    return;
  }

  showPublicLayout();
}

// --- Initialization ---
document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initHeader();
  loadPublicClinicDirectory();
  initBookingModal();
  initAuthModal();
  initStaffApplicationModal();
  initFAQAccordion();
  initStatsCounters();

  setSessionExpiredHandler(() => {
    lastRenderedRouteKey = '';
    navigate('/', { replace: true });
    showPublicLayout();
    showToast('Your session has expired. Please sign in again.', 'info');
  });

  subscribeAuth((state) => {
    currentUser = state.user;
    initAuthUI();
    evaluateCurrentRoute();
  });

  startRouter(handleRouteResolution);
  initAuthSession();

  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      lastRenderedRouteKey = '';
      initAuthSession();
    }
  });
});

// --- Theme Management ---
function initTheme() {
  const toggleBtn = document.getElementById('theme-toggle');
  const savedTheme = localStorage.getItem('medassist_theme') || 'dark';
  document.documentElement.setAttribute('data-theme', savedTheme);
  updateThemeIcon(savedTheme);

  if (toggleBtn) {
    toggleBtn.addEventListener('click', toggleAppTheme);
  }
}

function updateThemeIcon(theme) {
  const toggleBtn = document.getElementById('theme-toggle');
  if (!toggleBtn) return;
  toggleBtn.innerHTML = getThemeIconHtml(theme);
}

// --- Header & Navigation ---
function initHeader() {
  const header = document.querySelector('.header');
  const mobileToggle = document.getElementById('mobile-toggle');
  const navLinks = document.querySelector('.nav-links');

  window.addEventListener('scroll', () => {
    if (window.scrollY > 40) {
      header.classList.add('scrolled');
    } else {
      header.classList.remove('scrolled');
    }
  });

  if (mobileToggle && navLinks) {
    mobileToggle.addEventListener('click', () => {
      navLinks.classList.toggle('active');
    });

    // Close menu when clicking nav link
    navLinks.querySelectorAll('a').forEach(link => {
      link.addEventListener('click', () => {
        navLinks.classList.remove('active');
      });
    });
  }
}

function setAuthInlineError(message = '') {
  const banner = document.getElementById('auth-error-banner');
  if (!banner) return;
  if (message) {
    banner.textContent = message;
    banner.style.display = 'block';
  } else {
    banner.textContent = '';
    banner.style.display = 'none';
  }
}

// --- Auth Modal Switcher ---
function setAuthActiveTab(tab) {
  setAuthInlineError('');
  const loginTab = document.getElementById('tab-login');
  const registerTab = document.getElementById('tab-register');
  const loginForm = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');
  const otpContainer = document.getElementById('otp-verification-container');
  const authTabs = document.querySelector('.auth-tabs');

  if (authTabs) authTabs.style.display = 'flex';
  if (otpContainer) otpContainer.style.display = 'none';

  if (tab === 'register') {
    if (loginTab) loginTab.classList.remove('active');
    if (registerTab) registerTab.classList.add('active');
    if (loginForm) loginForm.style.display = 'none';
    if (registerForm) registerForm.style.display = 'block';
  } else {
    if (registerTab) registerTab.classList.remove('active');
    if (loginTab) loginTab.classList.add('active');
    if (registerForm) registerForm.style.display = 'none';
    if (loginForm) loginForm.style.display = 'block';
  }
}

window.openAuthModal = function (tab = 'login') {
  setAuthActiveTab(tab);
  window.openModal('auth-modal');
};

// --- Auth UI Management (Separate Login & Register Buttons in Header) ---
function initAuthUI() {
  const authContainer = document.getElementById('header-auth-container');
  if (!authContainer) return;

  if (currentUser && currentUser.name) {
    const portalPath = getDashboardPathForRole(currentUser.role);
    authContainer.innerHTML = `
      <div class="user-pill-badge" id="header-user-pill">
        <div class="user-avatar-circle">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
        </div>
        <span class="user-name-text">${currentUser.name.split(' ')[0]}</span>
        <button id="header-portal-btn" class="sign-out-link" style="color: #38bdf8;" title="Open ${getRoleLabel(currentUser.role)} Portal">
          <span>Portal</span>
        </button>
        <button id="header-logout-btn" class="sign-out-link" title="Sign Out" aria-label="Sign Out">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>
          <span>Sign Out</span>
        </button>
      </div>
    `;
    const portalBtn = document.getElementById('header-portal-btn');
    if (portalBtn) {
      portalBtn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        navigate(portalPath);
      };
    }
    const logoutBtn = document.getElementById('header-logout-btn');
    if (logoutBtn) {
      logoutBtn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        handleLogout();
      };
    }
  } else {
    authContainer.innerHTML = `
      <div style="display: flex; align-items: center; gap: 8px;">
        <button type="button" id="header-signin-btn" class="btn btn-outline" style="padding: 8px 18px; font-size: 0.85rem;">
          Login
        </button>
        <button type="button" id="header-register-btn" class="btn btn-primary" style="padding: 8px 20px; font-size: 0.85rem;">
          Register
        </button>
      </div>
    `;

    const signInBtn = document.getElementById('header-signin-btn');
    const registerBtn = document.getElementById('header-register-btn');

    if (signInBtn) {
      signInBtn.onclick = (e) => {
        e.preventDefault();
        window.openAuthModal('login');
      };
    }

    if (registerBtn) {
      registerBtn.onclick = (e) => {
        e.preventDefault();
        window.openAuthModal('register');
      };
    }
  }
}

async function handleLogout() {
  lastRenderedRouteKey = '';
  window.history.replaceState({}, '', '/');
  await logoutSession();
  showToast('You have been signed out successfully.', 'info');
}

// --- Browse Doctors by Department Section (MongoDB-Backed) ---
function renderDepartmentsSection() {
  const container = document.getElementById('departments-grid');
  if (!container) return;

  if (!PUBLIC_DEPARTMENTS.length) {
    container.innerHTML = `
      <div class="glass-card" style="grid-column: 1 / -1; text-align: center; padding: 32px;">
        <h3 class="dept-card-title">Clinical Departments Being Configured</h3>
        <p class="dept-card-desc" style="margin: 8px auto 0;">Active departments added by the clinic administrator will appear here automatically.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = PUBLIC_DEPARTMENTS.map(dept => `
    <div class="glass-card department-card" onclick="window.selectDepartmentFilter('${escapeHtml(dept.id)}')">
      <div class="dept-card-icon">${DEFAULT_DEPT_ICON}</div>
      <h3 class="dept-card-title">${escapeHtml(dept.name)}</h3>
      <p class="dept-card-desc">${escapeHtml(dept.description || 'Specialized in-clinic consultations and care coordination.')}</p>
      <div class="dept-card-footer">
        <span class="dept-specialist-count">${Number(dept.doctorsCount || 0)} Doctor${Number(dept.doctorsCount || 0) === 1 ? '' : 's'} Available</span>
        <span class="dept-explore-btn">
          View Specialists
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg>
        </span>
      </div>
    </div>
  `).join('');
}

function renderPublicServicesSection() {
  const wrap = document.getElementById('public-services-wrap');
  const grid = document.getElementById('public-services-grid');
  if (!wrap || !grid) return;

  if (!PUBLIC_SERVICES.length) {
    wrap.style.display = 'none';
    grid.innerHTML = '';
    return;
  }

  wrap.style.display = 'block';
  grid.innerHTML = PUBLIC_SERVICES.map(svc => `
    <div class="glass-card department-card">
      <div class="dept-card-footer" style="margin-bottom: 10px;">
        <span class="doctor-dept-badge">${escapeHtml(svc.department?.name || 'General Clinic')}</span>
        <span class="doctor-fee" style="font-size: 1rem;">$${Number(svc.price || 0).toFixed(2)}</span>
      </div>
      <h3 class="dept-card-title">${escapeHtml(svc.name)}</h3>
      <p class="dept-card-desc">${escapeHtml(svc.description || 'Clinic consultation and diagnostic procedure.')}</p>
      <div class="dept-card-footer">
        <span class="dept-specialist-count">${Number(svc.duration || 30)} min duration</span>
        <button type="button" class="btn btn-primary" style="padding: 6px 14px; font-size: 0.8rem;" onclick="window.openModal('booking-modal')">Book Visit</button>
      </div>
    </div>
  `).join('');
}

window.selectDepartmentFilter = function (deptId) {
  selectedPublicDeptFilter = deptId || 'all';
  const deptBtn = document.querySelector(`.dept-btn[data-dept="${deptId}"]`);
  if (deptBtn) {
    deptBtn.click();
  } else {
    renderDoctorsGrid(selectedPublicDeptFilter);
  }
  const doctorsSection = document.getElementById('doctors');
  if (doctorsSection) {
    doctorsSection.scrollIntoView({ behavior: 'smooth' });
  }
};

function renderDoctorsFilterBar() {
  const filterWrap = document.querySelector('.dept-filters');
  if (!filterWrap) return;

  const buttons = [
    `<button class="dept-btn ${selectedPublicDeptFilter === 'all' ? 'active' : ''}" data-dept="all">All Departments</button>`,
    ...PUBLIC_DEPARTMENTS.map(
      (d) => `<button class="dept-btn ${selectedPublicDeptFilter === d.id ? 'active' : ''}" data-dept="${escapeHtml(d.id)}">${escapeHtml(d.name)}</button>`
    )
  ];
  filterWrap.innerHTML = buttons.join('');

  filterWrap.querySelectorAll('.dept-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      filterWrap.querySelectorAll('.dept-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      selectedPublicDeptFilter = btn.dataset.dept || 'all';
      renderDoctorsGrid(selectedPublicDeptFilter);
    });
  });
}

// --- Doctors Directory (Driven strictly by MongoDB Doctor Model) ---
function renderDoctorsGrid(department = 'all') {
  const container = document.getElementById('doctors-grid');
  if (!container) return;

  const filtered = department === 'all'
    ? PUBLIC_DOCTORS
    : PUBLIC_DOCTORS.filter(d => String(d.department?.id || d.departmentId || '') === String(department));

  if (!filtered.length) {
    container.innerHTML = `
      <div class="glass-card" style="grid-column: 1 / -1; text-align: center; padding: 36px;">
        <h4 class="doctor-name">No Available Doctors Found</h4>
        <p class="doctor-qual" style="margin-top: 8px;">${PUBLIC_DOCTORS.length ? 'No physicians match the selected department filter.' : 'Approved and active clinic physicians will appear here once added by the administrator.'}</p>
      </div>
    `;
    return;
  }

  container.innerHTML = filtered.map(doc => {
    const docName = doc.user?.name || doc.name || 'Clinic Physician';
    const initials = getInitialsFromName(docName);
    const langs = Array.isArray(doc.languages) && doc.languages.length ? doc.languages.join(', ') : 'English';
    return `
      <div class="glass-card doctor-card">
        <div class="doc-card-header">
          <div class="doc-avatar-wrap">
            <div class="doc-avatar-inner">${escapeHtml(initials)}</div>
            <div class="doc-status-badge ${doc.isAvailable ? 'available' : ''}" title="${doc.isAvailable ? 'Available' : 'Unavailable'}"></div>
          </div>
          <div class="doc-status-pill ${doc.isAvailable ? 'available' : ''}">
            <span class="pulse-dot" style="background: ${doc.isAvailable ? '#10b981' : '#94a3b8'};"></span>
            ${doc.isAvailable ? 'Available for Booking' : 'Off Duty'}
          </div>
        </div>

        <h4 class="doctor-name">${escapeHtml(docName)}</h4>
        <div class="doctor-specialty">${escapeHtml(doc.specialization || 'General Medicine')}</div>
        <div class="doctor-dept-badge">${escapeHtml(doc.department?.name || 'General Clinic')}</div>

        <div class="doctor-qual">${escapeHtml(doc.qualification || 'Board-Certified Physician')}</div>

        <div class="doctor-meta-list">
          <div class="doc-meta-item">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            <span>${Number(doc.experienceYears || 0)} Yrs Experience</span>
          </div>
          <div class="doc-meta-item">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>
            <span>Languages: ${escapeHtml(langs)}</span>
          </div>
        </div>

        <div class="doctor-card-bottom">
          <div>
            <span class="fee-label">Consultation Fee</span>
            <span class="doctor-fee">$${Number(doc.consultationFee || 0)}</span>
          </div>
          <button class="btn btn-primary" style="padding: 8px 18px; font-size: 0.85rem;" onclick="window.bookDoctorById('${escapeHtml(doc.id)}')">
            Book Visit
          </button>
        </div>
      </div>
    `;
  }).join('');
}

window.bookDoctorById = function (id) {
  const doc = PUBLIC_DOCTORS.find(d => String(d.id) === String(id));
  openBookingModalForDoctor(doc);
};

function populateBookingDoctorAndServiceSelects() {
  const doctorSelect = document.getElementById('booking-doctor-select');
  const serviceSelect = document.getElementById('booking-service-select');
  if (doctorSelect) {
    if (!PUBLIC_DOCTORS.length) {
      doctorSelect.innerHTML = `<option value="">No available doctors right now</option>`;
    } else {
      doctorSelect.innerHTML = PUBLIC_DOCTORS.map(d => `
        <option value="${escapeHtml(d.id)}">${escapeHtml(d.user?.name || d.name)} (${escapeHtml(d.department?.name || 'Clinic')} · ${escapeHtml(d.specialization)}) — $${Number(d.consultationFee || 0)}</option>
      `).join('');
    }
  }
  if (serviceSelect) {
    serviceSelect.innerHTML = `<option value="">Standard Physician Consultation</option>` +
      PUBLIC_SERVICES.map(s => `
        <option value="${escapeHtml(s.id)}">${escapeHtml(s.name)} (${Number(s.duration || 30)} min · $${Number(s.price || 0)})</option>
      `).join('');
  }
  refreshBookingSlots();
}

async function refreshBookingSlots() {
  const doctorSelect = document.getElementById('booking-doctor-select');
  const serviceSelect = document.getElementById('booking-service-select');
  const dateInput = document.getElementById('booking-date');
  const slotsContainer = document.getElementById('booking-slots-container');
  const hiddenSlot = document.getElementById('booking-selected-slot');
  if (!doctorSelect || !dateInput || !slotsContainer || !hiddenSlot) return;

  hiddenSlot.value = '';
  const doctorId = doctorSelect.value;
  const date = dateInput.value;
  const serviceId = serviceSelect?.value || '';

  if (!doctorId || !date) {
    slotsContainer.innerHTML = `<div style="grid-column: 1 / -1; font-size: 0.85rem; color: var(--text-muted);">Choose an active doctor and date to view available slots.</div>`;
    return;
  }

  slotsContainer.innerHTML = `<div style="grid-column: 1 / -1; font-size: 0.85rem; color: var(--text-muted);">Checking live schedule availability...</div>`;
  try {
    const q = new URLSearchParams({ doctorId, date });
    if (serviceId) q.set('serviceId', serviceId);
    const res = await fetch(`${API_BASE}/appointments/slots?${q.toString()}`).then(r => r.json());
    const slots = Array.isArray(res?.data?.slots) ? res.data.slots : [];

    if (!slots.length) {
      slotsContainer.innerHTML = `<div style="grid-column: 1 / -1; font-size: 0.85rem; color: #fbbf24;">${escapeHtml(res?.data?.reason || res?.message || 'No schedule slots available on this date.')}</div>`;
      return;
    }

    slotsContainer.innerHTML = slots.map((s) => `
      <button
        type="button"
        class="symptom-chip slot-chip"
        data-start="${escapeHtml(s.startTime)}"
        ${!s.available ? 'disabled style="opacity:0.4;cursor:not-allowed;text-align:center;"' : 'style="text-align:center;"'}
        title="${s.available ? `${s.startTime} - ${s.endTime}` : (s.reason || 'Unavailable')}"
      >${escapeHtml(s.startTime)}</button>
    `).join('');

    const availableBtns = slotsContainer.querySelectorAll('.slot-chip:not([disabled])');
    availableBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        availableBtns.forEach((b) => {
          b.style.borderColor = 'var(--border-subtle)';
          b.style.background = 'var(--bg-surface)';
          b.style.color = 'var(--text-secondary)';
        });
        btn.style.borderColor = 'var(--primary)';
        btn.style.background = 'rgba(14, 165, 233, 0.2)';
        btn.style.color = '#38bdf8';
        hiddenSlot.value = btn.dataset.start;
      });
    });

    if (!availableBtns.length) {
      slotsContainer.insertAdjacentHTML('beforeend', `<div style="grid-column:1/-1;font-size:0.82rem;color:#fbbf24;">All slots on this date are booked or past. Please choose another date.</div>`);
    }
  } catch {
    slotsContainer.innerHTML = `<div style="grid-column: 1 / -1; font-size: 0.85rem; color: #fb7185;">Failed to load live schedule slots.</div>`;
  }
}

// --- In-Clinic Booking Modal Flow (Backend Slot & Appointment Engine) ---
function initBookingModal() {
  const form = document.getElementById('booking-form');
  const doctorSelect = document.getElementById('booking-doctor-select');
  const serviceSelect = document.getElementById('booking-service-select');
  const dateInput = document.getElementById('booking-date');
  const authNotice = document.getElementById('booking-auth-notice');

  if (!form || !doctorSelect || !dateInput) return;

  const today = new Date().toISOString().slice(0, 10);
  dateInput.min = today;
  if (!dateInput.value || dateInput.value < today) {
    dateInput.value = today;
  }

  doctorSelect.addEventListener('change', refreshBookingSlots);
  serviceSelect?.addEventListener('change', refreshBookingSlots);
  dateInput.addEventListener('change', refreshBookingSlots);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const doctorId = doctorSelect.value;
    const serviceId = serviceSelect?.value || undefined;
    const appointmentDate = dateInput.value;
    const startTime = document.getElementById('booking-selected-slot')?.value;
    const reason = document.getElementById('booking-reason')?.value.trim() || '';

    if (!doctorId || !appointmentDate || !startTime) {
      showToast('Please select a doctor, date, and an available time slot.', 'error');
      return;
    }

    if (!currentUser) {
      if (authNotice) authNotice.style.display = 'block';
      showToast('Please sign in or register as a patient to confirm your appointment.', 'info');
      window.closeModal('booking-modal');
      window.openAuthModal('login');
      return;
    }

    if (currentUser.role !== 'PATIENT') {
      showToast('Staff members should book appointments from their Receptionist or Admin portal.', 'info');
      return;
    }

    const submitBtn = form.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    submitBtn.innerText = 'Confirming Appointment...';

    try {
      const res = await fetch(`${API_BASE}/appointments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ doctorId, serviceId, appointmentDate, startTime, reason })
      });
      const json = await res.json();
      if (res.ok && json.success) {
        window.closeModal('booking-modal');
        showToast(`Appointment booked for ${appointmentDate} at ${startTime}.`, 'success');
        form.reset();
        dateInput.value = today;
        navigate('/patient/appointments');
      } else {
        showToast(json.message || 'Could not confirm slot. Please refresh slots.', 'error');
        refreshBookingSlots();
      }
    } catch {
      showToast('Network error while booking appointment.', 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerText = 'Confirm Clinic Appointment';
    }
  });
}

function openBookingModalForDoctor(doc) {
  const doctorSelect = document.getElementById('booking-doctor-select');
  const authNotice = document.getElementById('booking-auth-notice');
  if (authNotice) {
    authNotice.style.display = currentUser ? 'none' : 'block';
  }
  if (doctorSelect && doc) {
    doctorSelect.value = doc.id;
  }
  window.openModal('booking-modal');
  refreshBookingSlots();
}

// --- Auth Modal & Backend Integration ---
function initAuthModal() {
  const loginTab = document.getElementById('tab-login');
  const registerTab = document.getElementById('tab-register');
  const loginForm = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');

  if (!loginTab || !registerTab) return;

  loginTab.addEventListener('click', () => {
    setAuthActiveTab('login');
  });

  registerTab.addEventListener('click', () => {
    setAuthActiveTab('register');
  });

  // State for pending Email OTP verification
  let pendingRegistration = { name: '', email: '', phone: '', devOtp: '' };
  let otpCountdownInterval = null;

  const otpContainer = document.getElementById('otp-verification-container');
  const otpForm = document.getElementById('otp-form');
  const otpBoxes = document.querySelectorAll('.otp-input-box');
  const otpEmailDisplay = document.getElementById('otp-email-display');
  const otpDevHint = document.getElementById('otp-dev-hint');
  const otpDevCode = document.getElementById('otp-dev-code');
  const otpTimerText = document.getElementById('otp-timer-text');
  const otpCountdownEl = document.getElementById('otp-countdown');
  const btnResendOtp = document.getElementById('btn-resend-otp');
  const btnBackToRegister = document.getElementById('btn-back-to-register');
  const authTabs = document.querySelector('.auth-tabs');

  function startOtpCountdown(seconds = 60) {
    if (otpCountdownInterval) clearInterval(otpCountdownInterval);
    let remaining = seconds;
    if (otpTimerText) otpTimerText.style.display = 'inline';
    if (btnResendOtp) btnResendOtp.style.display = 'none';
    if (otpCountdownEl) otpCountdownEl.innerText = remaining;

    otpCountdownInterval = setInterval(() => {
      remaining -= 1;
      if (otpCountdownEl) otpCountdownEl.innerText = remaining;
      if (remaining <= 0) {
        clearInterval(otpCountdownInterval);
        if (otpTimerText) otpTimerText.style.display = 'none';
        if (btnResendOtp) btnResendOtp.style.display = 'inline-block';
      }
    }, 1000);
  }

  function showOtpVerificationStep(targetEmail, devOtp) {
    setAuthInlineError('');
    if (loginForm) loginForm.style.display = 'none';
    if (registerForm) registerForm.style.display = 'none';
    if (authTabs) authTabs.style.display = 'none';
    if (otpContainer) otpContainer.style.display = 'block';

    if (otpEmailDisplay) otpEmailDisplay.innerText = targetEmail;

    if (devOtp && otpDevHint && otpDevCode) {
      otpDevHint.style.display = 'block';
      otpDevCode.innerText = devOtp;
    } else if (otpDevHint) {
      otpDevHint.style.display = 'none';
    }

    otpBoxes.forEach((box) => {
      box.value = '';
      box.classList.remove('filled', 'error');
    });

    if (otpBoxes[0]) {
      setTimeout(() => otpBoxes[0].focus(), 100);
    }

    startOtpCountdown(60);
  }

  otpBoxes.forEach((box, idx) => {
    box.addEventListener('input', () => {
      box.value = box.value.replace(/\D/g, '');
      if (box.value) {
        box.classList.add('filled');
        if (idx < otpBoxes.length - 1) {
          otpBoxes[idx + 1].focus();
        } else {
          const allFilled = Array.from(otpBoxes).every((b) => b.value.length > 0);
          if (allFilled && otpForm) {
            otpForm.requestSubmit();
          }
        }
      } else {
        box.classList.remove('filled');
      }
    });

    box.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace') {
        if (!box.value && idx > 0) {
          otpBoxes[idx - 1].value = '';
          otpBoxes[idx - 1].classList.remove('filled');
          otpBoxes[idx - 1].focus();
        } else {
          box.value = '';
          box.classList.remove('filled');
        }
      } else if (e.key === 'ArrowLeft' && idx > 0) {
        otpBoxes[idx - 1].focus();
      } else if (e.key === 'ArrowRight' && idx < otpBoxes.length - 1) {
        otpBoxes[idx + 1].focus();
      }
    });

    box.addEventListener('paste', (e) => {
      e.preventDefault();
      const pasted = (e.clipboardData || window.clipboardData).getData('text');
      const digits = pasted.replace(/\D/g, '').slice(0, 6);
      digits.split('').forEach((digit, i) => {
        if (otpBoxes[i]) {
          otpBoxes[i].value = digit;
          otpBoxes[i].classList.add('filled');
        }
      });
      if (digits.length === 6 && otpForm) {
        otpBoxes[5].focus();
        otpForm.requestSubmit();
      } else if (digits.length > 0 && digits.length < 6) {
        otpBoxes[digits.length]?.focus();
      }
    });
  });

  if (btnBackToRegister) {
    btnBackToRegister.addEventListener('click', () => {
      if (otpCountdownInterval) clearInterval(otpCountdownInterval);
      setAuthActiveTab('register');
    });
  }

  if (btnResendOtp) {
    btnResendOtp.addEventListener('click', async () => {
      btnResendOtp.disabled = true;
      btnResendOtp.innerText = 'Sending...';

      try {
        const response = await fetch(`${API_BASE}/auth/resend-otp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ email: pendingRegistration.email })
        });
        const data = await response.json();

        if (response.ok && data.success) {
          startOtpCountdown(60);
          showToast(data.message || 'New verification code sent to your email!', 'success');
          if (data.data?.devOtp) {
            pendingRegistration.devOtp = data.data.devOtp;
            if (otpDevCode) otpDevCode.innerText = data.data.devOtp;
            if (otpDevHint) otpDevHint.style.display = 'block';
          }
        } else {
          showToast(data.message || 'Failed to resend email OTP', 'error');
        }
      } catch (err) {
        console.error('Resend Email OTP error:', err);
        showToast('Unable to reach server to resend verification code.', 'error');
      } finally {
        btnResendOtp.disabled = false;
        btnResendOtp.innerText = 'Resend OTP';
      }
    });
  }

  if (otpForm) {
    otpForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const enteredOtp = Array.from(otpBoxes).map((b) => b.value.trim()).join('');

      if (enteredOtp.length !== 6) {
        showToast('Please enter all 6 digits of the verification code', 'error');
        otpBoxes.forEach((b) => {
          if (!b.value) b.classList.add('error');
        });
        setTimeout(() => otpBoxes.forEach((b) => b.classList.remove('error')), 600);
        return;
      }

      const verifyBtn = document.getElementById('btn-verify-otp');
      if (verifyBtn) {
        verifyBtn.disabled = true;
        verifyBtn.innerText = 'Verifying Email...';
      }

      try {
        const response = await fetch(`${API_BASE}/auth/verify-otp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            email: pendingRegistration.email,
            otp: enteredOtp
          })
        });

        const data = await response.json();

        if (response.ok && data.success) {
          if (otpCountdownInterval) clearInterval(otpCountdownInterval);
          const verifiedUser = data.data.user;
          lastRenderedRouteKey = '';
          window.history.replaceState({}, '', getDashboardPathForRole(verifiedUser.role));
          setAuthenticatedUser(verifiedUser, data.data.token);
          closeModal('auth-modal');
          showToast(`Email verified! Welcome to MedAssist, ${verifiedUser.name}!`, 'success');
          registerForm.reset();
          otpForm.reset();
          setAuthActiveTab('login');
        } else {
          showToast(data.message || 'Incorrect verification code. Please try again.', 'error');
          otpBoxes.forEach((b) => b.classList.add('error'));
          setTimeout(() => otpBoxes.forEach((b) => b.classList.remove('error')), 800);
        }
      } catch (err) {
        console.error('Verify Email OTP error:', err);
        showToast('Unable to reach verification server. Please check your connection.', 'error');
      } finally {
        if (verifyBtn) {
          verifyBtn.disabled = false;
          verifyBtn.innerText = 'Verify Email & Continue';
        }
      }
    });
  }

  // Login Submit
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    setAuthInlineError('');
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    const btn = loginForm.querySelector('button[type="submit"]');

    btn.disabled = true;
    btn.innerText = 'Signing in...';

    try {
      const response = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password })
      });

      const data = await response.json();

      if (response.ok && data.success) {
        const loggedInUser = data.data.user;
        lastRenderedRouteKey = '';
        window.history.replaceState({}, '', getDashboardPathForRole(loggedInUser.role));
        setAuthenticatedUser(loggedInUser, data.data.token);
        closeModal('auth-modal');
        showToast(`Welcome back, ${loggedInUser.name}!`, 'success');
        loginForm.reset();
      } else if (data.requiresEmailVerification) {
        pendingRegistration = {
          email: data.email || email,
          devOtp: data.devOtp || ''
        };
        showOtpVerificationStep(pendingRegistration.email, data.devOtp);
        showToast(data.message || 'Please enter the 6-digit OTP sent to your email.', 'info');
      } else {
        const errMsg = data.message || 'Login failed. Please check your credentials.';
        setAuthInlineError(errMsg);
        showToast(errMsg, 'error');
      }
    } catch (err) {
      console.error('Login error:', err);
      const errMsg = 'Unable to reach authentication server. Please ensure the backend is running.';
      setAuthInlineError(errMsg);
      showToast(errMsg, 'error');
    } finally {
      btn.disabled = false;
      btn.innerText = 'Sign In';
    }
  });

  // Register Submit (Sends Email OTP via Brevo before portal activation)
  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    setAuthInlineError('');
    const name = document.getElementById('reg-name').value.trim();
    const email = document.getElementById('reg-email').value.trim();
    const phone = document.getElementById('reg-phone').value.trim();
    const password = document.getElementById('reg-password').value;
    const confirmPassword = document.getElementById('reg-confirm-password')?.value || '';
    const btn = registerForm.querySelector('button[type="submit"]');

    if (!name || name.length < 2) {
      const errMsg = 'Please enter your full name (at least 2 characters)';
      setAuthInlineError(errMsg);
      showToast(errMsg, 'error');
      document.getElementById('reg-name')?.focus();
      return;
    }

    if (!phone || phone.replace(/\D/g, '').length < 8) {
      const errMsg = 'Please enter a valid mobile number (at least 8 digits)';
      setAuthInlineError(errMsg);
      showToast(errMsg, 'error');
      document.getElementById('reg-phone')?.focus();
      return;
    }

    if (
      password.length < 8 ||
      !/[A-Z]/.test(password) ||
      !/[a-z]/.test(password) ||
      !/[0-9]/.test(password) ||
      !/[^A-Za-z0-9]/.test(password)
    ) {
      const errMsg =
        'Password must be at least 8 characters with uppercase, lowercase, number, and special character';
      setAuthInlineError(errMsg);
      showToast(errMsg, 'error');
      document.getElementById('reg-password')?.focus();
      return;
    }

    if (password !== confirmPassword) {
      const errMsg = 'Password and confirm password do not match';
      setAuthInlineError(errMsg);
      showToast(errMsg, 'error');
      document.getElementById('reg-confirm-password')?.focus();
      return;
    }

    btn.disabled = true;
    btn.innerText = 'Sending Email OTP...';

    try {
      const response = await fetch(`${API_BASE}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name, email, phone, password, confirmPassword })
      });

      const data = await response.json();

      if (response.ok && data.success) {
        const targetEmail = data.data?.email || email.toLowerCase();
        pendingRegistration = {
          name,
          email: targetEmail,
          phone,
          devOtp: data.data?.devOtp || ''
        };
        showOtpVerificationStep(targetEmail, data.data?.devOtp);
        showToast(data.message || `Verification OTP sent to ${targetEmail}`, 'success');
      } else {
        const errMsg = data.message || 'Registration failed. Please check your details.';
        setAuthInlineError(errMsg);
        showToast(errMsg, 'error');
      }
    } catch (err) {
      console.error('Registration error:', err);
      const errMsg = 'Unable to reach registration server. Please check your connection and try again.';
      setAuthInlineError(errMsg);
      showToast(errMsg, 'error');
    } finally {
      btn.disabled = false;
      btn.innerText = 'Create Account & Send Email OTP';
    }
  });
}

// --- Staff Recruitment Application Modal (Dynamic Role-Specific Forms) ---
const ROLE_FORM_OPTIONS = {
  DOCTOR: {
    qualifications: ['MBBS', 'MD', 'MS', 'DNB', 'DM', 'MCh', 'Other'],
    specializations: [
      'General Physician',
      'Cardiologist',
      'Pediatrician',
      'Orthopedic Specialist',
      'Gynecologist',
      'Dermatologist',
      'Neurologist',
      'ENT Specialist',
      'Ophthalmologist',
      'Dentist',
      'Other'
    ],
    specToDept: {
      'General Physician': 'General Medicine',
      Cardiologist: 'Cardiology',
      Pediatrician: 'Pediatrics',
      'Orthopedic Specialist': 'Orthopedics',
      Gynecologist: 'Gynecology & Obstetrics',
      Dermatologist: 'Dermatology',
      Neurologist: 'Neurology',
      'ENT Specialist': 'ENT',
      Ophthalmologist: 'Ophthalmology',
      Dentist: 'Dentistry'
    }
  },
  RECEPTIONIST: {
    qualifications: [
      '10th Pass',
      '12th Pass',
      'Diploma',
      'Graduate',
      'Postgraduate',
      'Healthcare Administration Certificate',
      'Other'
    ],
    skills: [
      'Patient Registration',
      'Appointment Scheduling',
      'Medical Record Management',
      'Billing and Payments',
      'Communication',
      'Computer Operations',
      'Insurance Coordination'
    ]
  },
  LAB_TECHNICIAN: {
    qualifications: [
      'DMLT',
      'BSc Medical Laboratory Technology',
      'BSc MLT',
      'MSc MLT',
      'Diploma in Laboratory Technology',
      'Other'
    ],
    specializations: [
      'Hematology',
      'Biochemistry',
      'Microbiology',
      'Clinical Pathology',
      'Histopathology',
      'Immunology',
      'Blood Banking'
    ],
    skills: [
      'Phlebotomy & Sample Collection',
      'Hematology Analyzers',
      'Biochemistry Assays',
      'Microbiology Culture',
      'Histopathology Processing',
      'Quality Control & Calibration',
      'Report Documentation'
    ]
  }
};

function renderStaffRoleFields() {
  const roleSel = document.getElementById('staff-role');
  const container = document.getElementById('staff-role-dynamic-fields');
  if (!roleSel || !container) return;

  const role = roleSel.value || 'DOCTOR';
  const deptOptionsHtml = PUBLIC_DEPARTMENTS.map(
    (d) => `<option value="${escapeHtml(d.id)}" data-name="${escapeHtml(d.name)}">${escapeHtml(d.name)}</option>`
  ).join('');

  if (role === 'DOCTOR') {
    const cfg = ROLE_FORM_OPTIONS.DOCTOR;
    container.innerHTML = `
      <div class="form-group">
        <label class="form-label" for="staff-qualification">Highest Qualification</label>
        <select id="staff-qualification" class="form-input" required style="cursor:pointer;">
          <option value="">Select medical degree</option>
          ${cfg.qualifications.map((q) => `<option value="${escapeHtml(q)}">${escapeHtml(q)}</option>`).join('')}
        </select>
      </div>
      <div class="form-group">
        <label class="form-label" for="staff-med-reg">Medical Registration Number</label>
        <input type="text" id="staff-med-reg" class="form-input" placeholder="e.g. MCI-2026-48192" required minlength="3" maxlength="100">
      </div>
      <div class="form-group">
        <label class="form-label" for="staff-specialization">Specialization</label>
        <select id="staff-specialization" class="form-input" required style="cursor:pointer;">
          <option value="">Select specialization</option>
          ${cfg.specializations.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('')}
        </select>
      </div>
      <div class="form-group">
        <label class="form-label" for="staff-department">Clinical Department</label>
        <select id="staff-department" class="form-input" required style="cursor:pointer;">
          <option value="">Select department</option>
          ${deptOptionsHtml}
        </select>
      </div>
    `;

    const specSel = document.getElementById('staff-specialization');
    const deptSel = document.getElementById('staff-department');
    specSel?.addEventListener('change', () => {
      const targetName = cfg.specToDept[specSel.value];
      if (!targetName || !deptSel) return;
      const match = [...deptSel.options].find(
        (opt) => (opt.dataset.name || opt.textContent).trim().toLowerCase() === targetName.toLowerCase()
      );
      if (match) deptSel.value = match.value;
    });
    return;
  }

  if (role === 'RECEPTIONIST') {
    const cfg = ROLE_FORM_OPTIONS.RECEPTIONIST;
    container.innerHTML = `
      <div class="form-group">
        <label class="form-label" for="staff-qualification">Highest Qualification</label>
        <select id="staff-qualification" class="form-input" required style="cursor:pointer;">
          <option value="">Select qualification</option>
          ${cfg.qualifications.map((q) => `<option value="${escapeHtml(q)}">${escapeHtml(q)}</option>`).join('')}
        </select>
      </div>
      <div class="form-group">
        <label class="form-label" for="staff-pref-dept">Preferred Department</label>
        <select id="staff-pref-dept" class="form-input" style="cursor:pointer;">
          <option value="Front Desk & Central Reception">Front Desk & Central Reception</option>
          ${PUBLIC_DEPARTMENTS.map((d) => `<option value="${escapeHtml(d.name)}">${escapeHtml(d.name)}</option>`).join('')}
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">Front-Desk Skills (Select all that apply)</label>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:10px;border:1px solid var(--border-subtle);border-radius:10px;">
          ${cfg.skills
            .map(
              (sk) => `<label style="display:flex;align-items:center;gap:6px;font-size:0.84rem;color:var(--text-secondary);cursor:pointer;"><input type="checkbox" class="staff-skill-cb" value="${escapeHtml(sk)}" style="width:auto;" /><span>${escapeHtml(sk)}</span></label>`
            )
            .join('')}
        </div>
      </div>
    `;
    return;
  }

  const cfg = ROLE_FORM_OPTIONS.LAB_TECHNICIAN;
  container.innerHTML = `
    <div class="form-group">
      <label class="form-label" for="staff-qualification">Highest Qualification</label>
      <select id="staff-qualification" class="form-input" required style="cursor:pointer;">
        <option value="">Select laboratory qualification</option>
        ${cfg.qualifications.map((q) => `<option value="${escapeHtml(q)}">${escapeHtml(q)}</option>`).join('')}
      </select>
    </div>
    <div class="form-group">
      <label class="form-label" for="staff-specialization">Laboratory Specialization</label>
      <select id="staff-specialization" class="form-input" required style="cursor:pointer;">
        <option value="">Select lab discipline</option>
        ${cfg.specializations.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('')}
      </select>
    </div>
    <div class="form-group">
      <label class="form-label">Laboratory Skills (Select all that apply)</label>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:10px;border:1px solid var(--border-subtle);border-radius:10px;">
        ${cfg.skills
          .map(
            (sk) => `<label style="display:flex;align-items:center;gap:6px;font-size:0.84rem;color:var(--text-secondary);cursor:pointer;"><input type="checkbox" class="staff-skill-cb" value="${escapeHtml(sk)}" style="width:auto;" /><span>${escapeHtml(sk)}</span></label>`
          )
          .join('')}
      </div>
    </div>
  `;
}

function initStaffApplicationModal() {
  const form = document.getElementById('staff-application-form');
  const roleSel = document.getElementById('staff-role');
  if (!form || !roleSel) return;

  roleSel.addEventListener('change', renderStaffRoleFields);
  renderStaffRoleFields();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const role = roleSel.value;
    const skills = [...form.querySelectorAll('.staff-skill-cb:checked')].map((cb) => cb.value);

    if ((role === 'RECEPTIONIST' || role === 'LAB_TECHNICIAN') && skills.length === 0) {
      showToast('Please select at least one relevant skill.', 'error');
      return;
    }

    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.innerText = 'Submitting Application...';

    const payload = {
      name: document.getElementById('staff-name').value.trim(),
      email: document.getElementById('staff-email').value.trim(),
      requestedRole: role,
      qualification: document.getElementById('staff-qualification')?.value.trim() || '',
      experience: document.getElementById('staff-experience').value.trim(),
      specialization: document.getElementById('staff-specialization')?.value.trim() || '',
      medicalRegistrationNumber: document.getElementById('staff-med-reg')?.value.trim() || '',
      departmentId: document.getElementById('staff-department')?.value || undefined,
      preferredDepartment: document.getElementById('staff-pref-dept')?.value || '',
      skills,
      message: document.getElementById('staff-message').value.trim()
    };

    try {
      const res = await fetch(`${API_BASE}/staff-applications`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const ref = data.data?.referenceId ? ` (${data.data.referenceId})` : '';
        showToast(`Application submitted${ref}! Our clinic administrator will review your credentials.`, 'success');
        closeModal('staff-modal');
        form.reset();
        renderStaffRoleFields();
      } else {
        throw new Error(data.message || 'Submission error');
      }
    } catch (err) {
      console.error('Staff application submit error:', err);
      showToast(err.message || 'Unable to submit staff application. Please check your details and try again.', 'error');
    } finally {
      btn.disabled = false;
      btn.innerText = 'Submit Application';
    }
  });
}

// --- FAQ Accordion ---
function initFAQAccordion() {
  const faqItems = document.querySelectorAll('.faq-item');
  faqItems.forEach(item => {
    const question = item.querySelector('.faq-question');
    question.addEventListener('click', () => {
      const isOpen = item.classList.contains('open');
      faqItems.forEach(i => i.classList.remove('open'));
      if (!isOpen) {
        item.classList.add('open');
      }
    });
  });
}

// --- Stats Counters Animation ---
function initStatsCounters() {
  const statElements = document.querySelectorAll('.stat-num');
  let animated = false;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting && !animated) {
        animated = true;
        statElements.forEach(el => {
          const target = parseInt(el.dataset.target);
          const suffix = el.dataset.suffix || '';
          let count = 0;
          const duration = 1500;
          const increment = target / (duration / 25);

          const timer = setInterval(() => {
            count += increment;
            if (count >= target) {
              el.innerText = target.toLocaleString() + suffix;
              clearInterval(timer);
            } else {
              el.innerText = Math.floor(count).toLocaleString() + suffix;
            }
          }, 25);
        });
      }
    });
  }, { threshold: 0.4 });

  const statsSection = document.querySelector('.stats-banner');
  if (statsSection) {
    observer.observe(statsSection);
  }
}

// --- Global Modal Helpers ---
window.openModal = function (modalId) {
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.classList.add('active');
    document.body.style.overflow = 'hidden';
  }
};

window.closeModal = function (modalId) {
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.classList.remove('active');
    document.body.style.overflow = '';
  }
};

// Close on backdrop click
document.addEventListener('click', (e) => {
  if (e.target.classList.contains('modal-overlay')) {
    e.target.classList.remove('active');
    document.body.style.overflow = '';
  }
});

// Close on Escape key
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    document.querySelectorAll('.modal-overlay.active').forEach(modal => {
      modal.classList.remove('active');
      document.body.style.overflow = '';
    });
  }
});

// --- Toast System ---
window.showToast = function (message, type = 'info') {
  let container = document.querySelector('.toast-container');
  if (!container) {
    container = document.createElement('div');
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;

  const icon = type === 'success'
    ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>'
    : type === 'error'
      ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f43f5e" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>'
      : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0ea5e9" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>';

  toast.innerHTML = `${icon} <span>${message}</span>`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(50px)';
    toast.style.transition = 'all 0.3s ease-out';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
};
