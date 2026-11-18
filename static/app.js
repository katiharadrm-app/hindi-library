// ============================================================
// कटिहार मंडल हिन्दी पुस्तकालय — SPA Core
// ============================================================

const State = {
  user: null,
  publicSettings: {},
  route: 'public',
  data: {},
  activePanel: null,
}

// ---------- API helper ----------
async function api(path, opts = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  })
  let json = {}
  try { json = await res.json() } catch (e) {}
  if (!res.ok) throw new Error(json.error || 'अनुरोध विफल रहा (' + res.status + ')')
  return json
}

// ---------- Theme ----------
function getTheme() { try { return localStorage.getItem('kmhp-theme') || 'light' } catch (e) { return 'light' } }
function setTheme(t) {
  document.documentElement.setAttribute('data-theme', t)
  try { localStorage.setItem('kmhp-theme', t) } catch (e) {}
}
function toggleTheme() {
  const next = getTheme() === 'dark' ? 'light' : 'dark'
  setTheme(next)
  // refresh charts if on reports
  if (State.activePanel === 'reports') navigate('reports')
}
window.toggleTheme = toggleTheme
window.getTheme = getTheme

function themeToggleBtn() {
  return `<button onclick="toggleTheme()" class="theme-toggle" title="रंग-रूप बदलें" aria-label="theme toggle">
    <span class="knob">${getTheme() === 'dark' ? icon('moon', 13) : icon('sun', 13)}</span>
  </button>`
}
window.themeToggleBtn = themeToggleBtn

// ---------- Toast ----------
function toast(msg, type = 'success') {
  const conf = {
    success: { bg: 'var(--teal)', ic: 'check-circle' },
    error: { bg: 'var(--red)', ic: 'x-circle' },
    info: { bg: 'var(--brown)', ic: 'info' },
  }[type]
  const el = document.createElement('div')
  el.className = 'toast text-white px-4 py-3 rounded-xl flex items-center gap-3 text-sm font-medium max-w-sm shadow-lg'
  el.style.background = conf.bg
  el.style.boxShadow = '0 8px 24px rgba(0,0,0,0.25)'
  el.innerHTML = `${icon(conf.ic, 18)}<span>${escapeHtml(msg)}</span>`
  document.getElementById('toast-container').appendChild(el)
  setTimeout(() => { el.style.opacity = '0'; el.style.transform = 'translateX(24px)'; el.style.transition = 'all .35s'; setTimeout(() => el.remove(), 350) }, 3400)
}

function escapeHtml(s) {
  if (s == null) return ''
  return String(s).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]))
}

// ---------- Genre gradients ----------
// maps category name (Hindi) -> gradient key; also accepts raw key
const GENRE_MAP = {
  'साहित्य': 'sahitya', 'कविता': 'kavita', 'इतिहास': 'itihaas', 'विज्ञान': 'vigyan',
  'दर्शन': 'darshan', 'बाल साहित्य': 'bachche', 'धर्म': 'dharm', 'जीवनी': 'jeevani',
  'उपन्यास': 'upanyas', 'कहानी': 'kahani', 'नाटक': 'natak', 'सामाजिक': 'samajik',
}
const GRADIENT_KEYS = ['sahitya', 'kavita', 'itihaas', 'vigyan', 'darshan', 'bachche', 'dharm', 'jeevani', 'upanyas', 'kahani', 'natak', 'samajik']
const GRADIENT_LABELS = {
  sahitya: 'साहित्य', kavita: 'कविता', itihaas: 'इतिहास', vigyan: 'विज्ञान', darshan: 'दर्शन',
  bachche: 'बाल', dharm: 'धर्म', jeevani: 'जीवनी', upanyas: 'उपन्यास', kahani: 'कहानी', natak: 'नाटक', samajik: 'सामाजिक',
}

function gradKey(book) {
  if (book.cover_gradient && GRADIENT_KEYS.includes(book.cover_gradient)) return book.cover_gradient
  if (book.category && GENRE_MAP[book.category]) return GENRE_MAP[book.category]
  return 'sahitya'
}

// procedural decorative art per cover (paisley/mandala-ish arcs)
function coverArt(seed) {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) % 100000
  const rnd = () => { h = (h * 9301 + 49297) % 233280; return h / 233280 }
  const cx = 20 + rnd() * 60, cy = 18 + rnd() * 16, r = 14 + rnd() * 10
  // layered hills + a sun/moon orb + subtle rings
  const p1 = `M0,${60 + rnd() * 8} Q${30},${44 + rnd() * 10} ${55},${56 + rnd() * 8} T100,${50 + rnd() * 8} L100,100 L0,100 Z`
  const p2 = `M0,${78 + rnd() * 6} Q${35},${62 + rnd() * 8} ${65},${74 + rnd() * 6} T100,${72 + rnd() * 6} L100,100 L0,100 Z`
  return `<svg class="cover-art" viewBox="0 0 100 100" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="rgba(255,255,255,0.5)"/>
    <circle cx="${cx}" cy="${cy}" r="${r + 5}" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="0.6"/>
    <path d="${p1}" fill="rgba(255,255,255,0.16)"/>
    <path d="${p2}" fill="rgba(0,0,0,0.22)"/>
  </svg>`
}
window.coverArt = coverArt

function bookCover(book, opts = {}) {
  const g = gradKey(book)
  const showText = opts.showText !== false
  const showGenre = opts.showGenre !== false && showText
  // If a real cover-page thumbnail was extracted/uploaded, show it.
  if (book.cover_image) {
    return `<div class="book-cover grad-${g}" style="padding:0">
      <img src="${book.cover_image}" alt="${escapeHtml(book.title || '')}" class="cover-photo" loading="lazy"/>
      ${showGenre ? `<span class="cover-genre">${escapeHtml(GRADIENT_LABELS[g] || book.category || '')}</span>` : ''}
      <div class="cover-spine"></div>
    </div>`
  }
  return `<div class="book-cover grad-${g}">
    ${coverArt(book.title || 'पुस्तक')}
    <div class="cover-spine"></div>
    ${showGenre ? `<span class="cover-genre">${escapeHtml(GRADIENT_LABELS[g] || book.category || '')}</span>` : ''}
    ${showText ? `<div class="cover-text">
      <div class="cover-title">${escapeHtml(book.title)}</div>
      <div class="cover-author">${escapeHtml(book.author)}</div>
    </div>` : ''}
  </div>`
}
window.bookCover = bookCover

// ---------- role / avatar helpers ----------
function roleClass(name) { return 'role-' + name }
function roleIcon(name) { return { superadmin: 'crown', admin: 'user-shield', employee: 'user' }[name] || 'user' }
function avatar(user, size = 40) {
  const name = user.full_name || '?'
  // take first char of first two words (works for Devanagari)
  const parts = name.trim().split(/\s+/)
  let initials = parts[0] ? [...parts[0]][0] : '?'
  if (parts.length > 1) initials += [...parts[parts.length - 1]][0]
  return `<div class="rounded-full flex items-center justify-center text-white font-semibold shrink-0 font-serif" style="width:${size}px;height:${size}px;background:${user.avatar_color || '#C41E3A'};font-size:${size * 0.4}px">${escapeHtml(initials)}</div>`
}

const STATUS_LABELS = { pending: 'लंबित', approved: 'स्वीकृत', rejected: 'अस्वीकृत', returned: 'वापस', cancelled: 'रद्द', active: 'सक्रिय', suspended: 'निलंबित' }
function statusBadge(status) {
  return `<span class="badge badge-${status}">${STATUS_LABELS[status] || status}</span>`
}

// ---------- Hindi date formatting ----------
function fmtDate(s) {
  if (!s) return '—'
  const d = new Date(s.replace(' ', 'T') + (s.includes('T') ? '' : 'Z'))
  return d.toLocaleDateString('hi-IN', { day: 'numeric', month: 'long', year: 'numeric' })
}
function fmtDateTime(s) {
  if (!s) return '—'
  const d = new Date(s.replace(' ', 'T') + (s.includes('T') ? '' : 'Z'))
  return d.toLocaleString('hi-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}
// English-digit -> Devanagari digits
function dn(n) { return String(n).replace(/[0-9]/g, (d) => '०१२३४५६७८९'[d]) }
window.dn = dn

// ---------- Sorting & Pagination Helpers ----------
function sortBooksList(list, sortBy) {
  const arr = [...list]
  if (sortBy === 'title_asc') arr.sort((a, b) => (a.title || '').localeCompare(b.title || '', 'hi'))
  else if (sortBy === 'title_desc') arr.sort((a, b) => (b.title || '').localeCompare(a.title || '', 'hi'))
  else if (sortBy === 'author_asc') arr.sort((a, b) => (a.author || '').localeCompare(b.author || '', 'hi'))
  else if (sortBy === 'pub_asc') arr.sort((a, b) => (a.publisher || '').localeCompare(b.publisher || '', 'hi'))
  else if (sortBy === 'serial_asc') arr.sort((a, b) => (a.serial_number || '').localeCompare(b.serial_number || '', 'hi'))
  else arr.sort((a, b) => b.id - a.id)
  return arr
}
window.sortBooksList = sortBooksList

function renderPagerUI(containerId, totalItems, currentPage, pageSize, onPageChange) {
  const container = document.getElementById(containerId)
  if (!container) return
  const totalPages = Math.ceil(totalItems / pageSize) || 1
  if (totalItems <= 0) { container.innerHTML = ''; return }
  const start = (currentPage - 1) * pageSize + 1
  const end = Math.min(currentPage * pageSize, totalItems)
  
  let html = `<div class="flex items-center justify-between w-full text-sm text-soft flex-wrap gap-3">
    <div>कुल <span class="font-semibold text-main">${dn(totalItems)}</span> पुस्तकों में से <span class="font-semibold text-main">${dn(start)}-${dn(end)}</span> प्रदर्शित (पृष्ठ ${dn(currentPage)} / ${dn(totalPages)})</div>
    <div class="flex items-center gap-1.5">
      <button type="button" class="btn btn-ghost btn-sm px-3 ${currentPage <= 1 ? 'opacity-40 cursor-not-allowed' : ''}" ${currentPage <= 1 ? 'disabled' : ''} data-page="${currentPage - 1}">${icon('chevron-left', 14)} पिछला</button>`
  
  for (let p = 1; p <= totalPages; p++) {
    if (p === 1 || p === totalPages || (p >= currentPage - 2 && p <= currentPage + 2)) {
      html += `<button type="button" class="btn btn-sm px-3 ${p === currentPage ? 'btn-primary' : 'btn-ghost'}" data-page="${p}">${dn(p)}</button>`
    } else if (p === currentPage - 3 || p === currentPage + 3) {
      html += `<span class="px-1 text-mute">...</span>`
    }
  }

  html += `<button type="button" class="btn btn-ghost btn-sm px-3 ${currentPage >= totalPages ? 'opacity-40 cursor-not-allowed' : ''}" ${currentPage >= totalPages ? 'disabled' : ''} data-page="${currentPage + 1}">अगला ${icon('chevron-right', 14)}</button>
    </div>
  </div>`
  
  container.innerHTML = html
  container.querySelectorAll('[data-page]').forEach(btn => {
    btn.addEventListener('click', () => {
      const p = parseInt(btn.dataset.page)
      if (p >= 1 && p <= totalPages && p !== currentPage) onPageChange(p)
    })
  })
}
window.renderPagerUI = renderPagerUI

// ---------- Modal ----------
function showModal(html, opts = {}) {
  const root = document.getElementById('modal-root')
  root.innerHTML = `<div class="modal-overlay" id="modal-overlay">
    <div class="modal-box card w-full ${opts.size || 'max-w-lg'} max-h-[90vh] overflow-y-auto">${html}</div>
  </div>`
  document.getElementById('modal-overlay').addEventListener('click', (e) => {
    if (e.target.id === 'modal-overlay' && !opts.persist) closeModal()
  })
}
function closeModal() { document.getElementById('modal-root').innerHTML = '' }
window.closeModal = closeModal

// ---------- Auth helpers ----------
function can(perm) { return State.user && State.user.permissions.includes(perm) }

async function bootstrap() {
  setTheme(getTheme())
  try {
    const [me, pub] = await Promise.all([api('/api/auth/me'), api('/api/public/settings')])
    State.user = me.user
    State.publicSettings = pub.settings || {}
  } catch (e) { console.error(e) }
  routeToDefault()
}
function routeToDefault() { State.user ? renderDashboard() : renderPublic() }
window.addEventListener('DOMContentLoaded', bootstrap)


