// ============================================================
// डैशबोर्ड — भूमिका-आधारित नेविगेशन
// ============================================================

function navItems() {
  const items = []
  items.push({ id: 'overview', label: 'मुखपृष्ठ', icon: 'gauge' })
  if (can('books.view')) items.push({ id: 'catalog', label: 'पुस्तक सूची', icon: 'book' })
  if (can('requests.create')) items.push({ id: 'myrequests', label: 'मेरे अनुरोध', icon: 'hand' })
  items.push({ id: 'mywritings', label: 'मेरी रचना', icon: 'pen' })
  if (can('requests.approve')) items.push({ id: 'approvals', label: 'अनुरोध स्वीकृति', icon: 'clipboard-check', badge: 'pending' })
  if (can('borrow.manage')) items.push({ id: 'borrowing', label: 'उधार प्रबंधन', icon: 'arrows' })
  if (can('books.manage')) items.push({ id: 'managebooks', label: 'पुस्तक प्रबंधन', icon: 'edit' })
  if (can('reports.view')) items.push({ id: 'reports', label: 'रिपोर्ट', icon: 'chart-pie' })
  if (can('users.view')) items.push({ id: 'users', label: 'उपयोगकर्ता', icon: 'users' })
  if (can('users.approve')) items.push({ id: 'registrations', label: 'पंजीकरण अनुरोध', icon: 'user-check' })
  if (can('roles.view')) items.push({ id: 'roles', label: 'भूमिकाएँ व अनुमतियाँ', icon: 'shield' })
  if (can('settings.manage')) items.push({ id: 'settings', label: 'सेटिंग्स', icon: 'gear' })
  if (can('logs.view')) items.push({ id: 'logs', label: 'गतिविधि लॉग', icon: 'list-check' })
  items.push({ id: 'profile', label: 'प्रोफ़ाइल', icon: 'user-gear' })
  return items
}

const PANEL_TITLES = {
  overview: 'मुखपृष्ठ', catalog: 'पुस्तक सूची', myrequests: 'मेरे अनुरोध', mywritings: 'मेरी रचना', approvals: 'अनुरोध स्वीकृति',
  borrowing: 'उधार प्रबंधन', managebooks: 'पुस्तक प्रबंधन', reports: 'रिपोर्ट व विश्लेषण', users: 'उपयोगकर्ता प्रबंधन',
  registrations: 'पंजीकरण अनुरोध', roles: 'भूमिकाएँ व अनुमतियाँ', settings: 'वैश्विक सेटिंग्स', logs: 'गतिविधि लॉग', profile: 'प्रोफ़ाइल',
}

async function renderDashboard() {
  State.route = 'dashboard'
  const u = State.user
  const libName = State.publicSettings.library_name || 'कटिहार मंडल हिन्दी पुस्तकालय'
  const items = navItems()

  document.getElementById('app').innerHTML = `
  <div class="flex min-h-screen bg-app">
    <aside id="sidebar" class="w-64 shrink-0 bg-surface border-r border-app flex flex-col fixed lg:sticky top-0 h-screen z-40 -translate-x-full lg:translate-x-0 transition-transform">
      <div class="kalash-strip"></div>
      <div class="p-5 border-b border-app flex items-center gap-3">
        <div class="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0" style="background:linear-gradient(135deg,var(--saffron),var(--red))">${icon('library', 22)}</div>
        <div class="min-w-0"><div class="font-display font-semibold leading-tight text-main text-sm">${escapeHtml(libName)}</div></div>
      </div>
      <nav class="flex-1 overflow-y-auto p-3 space-y-1" id="nav-list">
        ${items.map((it) => `<div class="nav-link" data-nav="${it.id}">${icon(it.icon, 19)}<span class="flex-1">${it.label}</span>
          ${it.badge ? `<span id="nav-badge-${it.badge}" class="hidden text-[10px] font-bold text-white rounded-full px-1.5 py-0.5" style="background:var(--red)"></span>` : ''}</div>`).join('')}
      </nav>
      <div class="p-3 border-t border-app">
        <div class="flex items-center gap-3 px-2 py-2">
          ${avatar(u, 40)}
          <div class="flex-1 min-w-0">
            <div class="text-sm font-semibold truncate text-main">${escapeHtml(u.full_name)}</div>
            <span class="badge ${roleClass(u.role_name)} mt-0.5">${icon(roleIcon(u.role_name), 12)} ${escapeHtml(u.role_label)}</span>
          </div>
        </div>
        <button onclick="logout()" class="nav-link w-full mt-1 text-red">${icon('logout', 19)} निकासी करें</button>
      </div>
    </aside>

    <div class="flex-1 min-w-0 flex flex-col">
      <header class="sticky top-0 z-30 bg-surface/90 backdrop-blur border-b border-app px-4 lg:px-8 py-3 flex items-center justify-between">
        <div class="flex items-center gap-3">
          <button onclick="toggleSidebar()" class="lg:hidden text-soft">${icon('menu', 22)}</button>
          <h1 id="page-title" class="font-display text-xl font-semibold text-main"></h1>
        </div>
        <div class="flex items-center gap-3">
          ${themeToggleBtn()}
          <button onclick="renderPublic()" class="btn btn-ghost btn-sm hidden sm:inline-flex">${icon('globe', 15)} सार्वजनिक दृश्य</button>
          ${avatar(u, 36)}
        </div>
      </header>
      <main id="panel" class="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto"></main>
    </div>
  </div>
  <div id="sidebar-backdrop" onclick="toggleSidebar()" class="hidden fixed inset-0 bg-black/40 z-30 lg:hidden"></div>`

  document.querySelectorAll('[data-nav]').forEach((el) =>
    el.addEventListener('click', () => { navigate(el.dataset.nav); if (window.innerWidth < 1024) toggleSidebar() })
  )
  updatePendingBadge()
  navigate('overview')
}
window.renderDashboard = renderDashboard

function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('-translate-x-full')
  document.getElementById('sidebar-backdrop').classList.toggle('hidden')
}
window.toggleSidebar = toggleSidebar

function navigate(panelId) {
  State.activePanel = panelId
  document.querySelectorAll('[data-nav]').forEach((el) => el.classList.toggle('active', el.dataset.nav === panelId))
  document.getElementById('page-title').textContent = PANEL_TITLES[panelId] || ''
  const panel = document.getElementById('panel')
  panel.innerHTML = `<div class="text-center py-16 text-mute">${icon('spinner', 28, 'mx-auto')}</div>`
  const fn = window.PANELS && window.PANELS[panelId]
  if (fn) fn(panel); else panel.innerHTML = `<div class="text-mute">यह पैनल उपलब्ध नहीं है।</div>`
}
window.navigate = navigate

async function updatePendingBadge() {
  if (!can('requests.approve')) return
  try {
    const { requests } = await api('/api/requests?status=pending')
    const badge = document.getElementById('nav-badge-pending')
    if (badge && requests.length) { badge.textContent = dn(requests.length); badge.classList.remove('hidden') }
    else if (badge) badge.classList.add('hidden')
  } catch (e) {}
}
window.updatePendingBadge = updatePendingBadge


