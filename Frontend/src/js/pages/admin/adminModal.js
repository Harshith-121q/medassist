// Shared inline modal builder for Admin Portal CRUD & workflow dialogs

import { escapeHtml } from '../../layouts/portalShell.js';

export function openAdminModal({ title, subtitle = '', bodyHtml }) {
  closeAdminModal();

  const wrap = document.createElement('div');
  wrap.className = 'portal-inline-modal-backdrop';
  wrap.id = 'admin-inline-modal-backdrop';
  wrap.innerHTML = `
    <div class="portal-inline-modal" role="dialog" aria-modal="true">
      <div class="portal-panel-header">
        <div>
          <div class="portal-panel-title">${escapeHtml(title)}</div>
          ${subtitle ? `<div class="portal-panel-sub">${escapeHtml(subtitle)}</div>` : ''}
        </div>
        <button type="button" class="portal-btn-secondary" id="admin-modal-close-btn">Close</button>
      </div>
      <div class="portal-panel-body" id="admin-modal-body">${bodyHtml}</div>
    </div>
  `;

  document.body.appendChild(wrap);
  wrap.addEventListener('click', (e) => {
    if (e.target === wrap) closeAdminModal();
  });
  document.getElementById('admin-modal-close-btn')?.addEventListener('click', closeAdminModal);
  return wrap;
}

export function closeAdminModal() {
  document.getElementById('admin-inline-modal-backdrop')?.remove();
}
