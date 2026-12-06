// PublicLayout manages visibility of the preserved MedAssist public landing page

export function showPublicLayout() {
  const publicRoot = document.getElementById('public-site-root');
  const portalRoot = document.getElementById('portal-root');

  if (publicRoot) publicRoot.style.display = 'block';
  if (portalRoot) {
    portalRoot.style.display = 'none';
    portalRoot.innerHTML = '';
  }
}

export function hidePublicLayout() {
  const publicRoot = document.getElementById('public-site-root');
  const portalRoot = document.getElementById('portal-root');

  if (publicRoot) publicRoot.style.display = 'none';
  if (portalRoot) portalRoot.style.display = 'block';
  return portalRoot;
}
