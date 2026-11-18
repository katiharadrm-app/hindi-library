// ============================================================
// पैनल — मुखपृष्ठ, सूची, मेरे अनुरोध, स्वीकृति, उधार
// ============================================================
window.PANELS = {}

function statCard(ic, label, value, color) {
  return `<div class="card p-5">
    <div class="flex items-center justify-between">
      <div><div class="text-sm text-soft">${label}</div><div class="text-2xl font-bold text-main mt-1 font-serif">${value}</div></div>
      <div class="w-12 h-12 rounded-xl flex items-center justify-center" style="background:${color}22;color:${color}">${icon(ic, 22)}</div>
    </div></div>`
}
function sectionTitle(t, sub) {
  return `<div class="mb-5"><h2 class="font-display text-2xl font-semibold text-main">${t}</h2>${sub ? `<p class="text-soft text-sm mt-0.5">${sub}</p>` : ''}</div>`
}
function filterPills(filters, current, cls) {
  return filters.map((f) => `<button data-f="${f.id}" class="${cls} px-4 py-1.5 rounded-full text-sm font-medium transition ${f.id === current ? 'text-white' : 'text-soft bg-surface2 hover:bg-soft'}" ${f.id === current ? 'style="background:linear-gradient(135deg,var(--saffron),var(--red))"' : ''}>${f.label}</button>`).join('')
}

// ============================================================
// मुखपृष्ठ (OVERVIEW)
// ============================================================
PANELS.overview = async (el) => {
  const u = State.user
  const hour = new Date().getHours()
  const greet = hour < 12 ? 'सुप्रभात' : hour < 16 ? 'नमस्कार' : hour < 19 ? 'शुभ संध्या' : 'शुभ रात्रि'
  let html = `
    <div class="card p-6 mb-6 text-white relative overflow-hidden" style="background:linear-gradient(135deg,var(--red),var(--saffron))">
      <svg class="absolute bottom-0 right-0 w-1/2 opacity-25" viewBox="0 0 200 100" preserveAspectRatio="none"><path d="M0,80 Q50,40 100,65 T200,55 L200,100 L0,100 Z" fill="rgba(255,255,255,0.5)"/></svg>
      <div class="relative">
        <div class="text-white/85 text-sm">${greet},</div>
        <h2 class="font-display text-3xl font-semibold">${escapeHtml(u.full_name)}</h2>
        <div class="mt-2"><span class="badge bg-white/20 text-white">${icon(roleIcon(u.role_name), 13)} ${escapeHtml(u.role_label)}</span></div>
      </div>
    </div>`

  if (can('reports.view')) {
    try {
      const s = await api('/api/admin/stats')
      html += `<div class="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        ${statCard('book', 'कुल पुस्तकें', dn(s.totals.books), '#C41E3A')}
        ${statCard('layers', 'उपलब्ध प्रतियाँ', dn(s.totals.available), '#2E8B7A')}
        ${statCard('clock', 'लंबित अनुरोध', dn(s.totals.pending), '#FF9933')}
        ${statCard('users', 'सदस्य', dn(s.totals.users), '#8B5E34')}
      </div>`
    } catch (e) {}
  } else {
    try {
      const { counts } = await api('/api/admin/my-stats')
      html += `<div class="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        ${statCard('clock', 'लंबित', dn(counts.pending), '#FF9933')}
        ${statCard('book-open', 'उधार पर', dn(counts.approved), '#2E8B7A')}
        ${statCard('rotate', 'वापस की', dn(counts.returned), '#6d28d9')}
        ${statCard('x-circle', 'अस्वीकृत', dn(counts.rejected), '#C41E3A')}
      </div>`
    } catch (e) {}
  }

  const actions = []
  const mk = (panel, ic, color, title, sub) => `<button onclick="navigate('${panel}')" class="card p-4 text-left hover:shadow-lg transition flex items-center gap-3" style="transition:all .2s">
    <div class="w-11 h-11 rounded-xl flex items-center justify-center shrink-0" style="background:${color}22;color:${color}">${icon(ic, 20)}</div>
    <div><div class="font-semibold text-sm text-main">${title}</div><div class="text-xs text-mute">${sub}</div></div></button>`
  if (can('books.view')) actions.push(mk('catalog', 'book', '#C41E3A', 'पुस्तक सूची', 'संग्रह देखें'))
  if (can('requests.approve')) actions.push(mk('approvals', 'clipboard-check', '#FF9933', 'अनुरोध स्वीकृति', 'लंबित अनुरोध'))
  if (can('books.manage')) actions.push(mk('managebooks', 'plus', '#2E8B7A', 'पुस्तक जोड़ें', 'सूची बढ़ाएँ'))
  if (can('users.view')) actions.push(mk('users', 'users', '#8B5E34', 'उपयोगकर्ता प्रबंधन', 'सदस्य व भूमिकाएँ'))
  if (can('requests.create')) actions.push(mk('myrequests', 'hand', '#6d28d9', 'मेरे अनुरोध', 'उधार ट्रैक करें'))
  actions.push(mk('mywritings', 'pen', '#C9A227', 'मेरी रचना', 'सार्वजनिक व पत्रिका हेतु रचना'))
  if (actions.length) html += `<div><h3 class="font-semibold text-main mb-3">त्वरित क्रियाएँ</h3><div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">${actions.join('')}</div></div>`

  el.innerHTML = `<div class="fade-in">${html}</div>`
}

// ============================================================
// पुस्तक सूची (CATALOG)
// ============================================================
PANELS.catalog = async (el) => {
  el.innerHTML = `<div class="fade-in">
    ${sectionTitle('पुस्तक सूची', 'सम्पूर्ण ग्रंथ सूची एवं संग्रह')}
    <div class="flex flex-wrap gap-3 mb-5">
      <div class="relative flex-1 min-w-[220px]"><span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-mute">${icon('search', 18)}</span>
        <input id="cat-search" class="input pl-11" placeholder="पुस्तकें खोजें (शीर्षक, लेखक, प्रकाशक)..." /></div>
      <select id="cat-lib-filter" class="input max-w-[180px]"><option value="all">सभी पुस्तकालय</option></select>
      <select id="cat-filter" class="input max-w-[180px]"><option value="all">सभी श्रेणियाँ</option></select>
      <div class="relative min-w-[180px]"><span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-mute pointer-events-none">${icon('sort', 17)}</span>
        <select id="cat-sort" class="input pl-11">
          <option value="latest">क्रम: नवीनतम पहले</option>
          <option value="title_asc">क्रम: शीर्षक (अ - ज्ञ)</option>
          <option value="title_desc">क्रम: शीर्षक (ज्ञ - अ)</option>
          <option value="author_asc">क्रम: लेखक (अ - ज्ञ)</option>
          <option value="pub_asc">क्रम: प्रकाशक (अ - ज्ञ)</option>
          <option value="serial_asc">क्रम: क्रमांक अनुसार</option>
        </select>
      </div>
    </div>
    <div id="cat-grid" class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5"></div>
    <div id="cat-pager" class="mt-6"></div>
  </div>`
  const [{ categories }, { libraries }] = await Promise.all([
    api('/api/books/categories'),
    api('/api/libraries').catch(() => ({ libraries: [] }))
  ])
  document.getElementById('cat-filter').innerHTML = '<option value="all">सभी श्रेणियाँ</option>' + categories.map((c) => `<option>${escapeHtml(c)}</option>`).join('')
  document.getElementById('cat-lib-filter').innerHTML = '<option value="all">सभी पुस्तकालय</option>' + (libraries || []).map((l) => `<option value="${l.id}">${escapeHtml(l.name)}</option>`).join('')
  let timer = null
  let currentPage = 1
  const pageSize = 50

  async function load() {
    const q = document.getElementById('cat-search').value.trim()
    const cat = document.getElementById('cat-filter').value
    const lib = document.getElementById('cat-lib-filter').value
    const sortBy = document.getElementById('cat-sort').value
    const params = new URLSearchParams()
    if (q) params.set('q', q)
    if (cat !== 'all') params.set('category', cat)
    if (lib !== 'all') params.set('library_id', lib)
    const { books } = await api('/api/books?' + params.toString())
    const sortedBooks = sortBooksList(books, sortBy)
    const pageBooks = sortedBooks.slice((currentPage - 1) * pageSize, currentPage * pageSize)

    const grid = document.getElementById('cat-grid')
    if (!sortedBooks.length) { grid.innerHTML = `<div class="col-span-full text-center py-12 text-mute">कोई पुस्तक नहीं मिली।</div>`; document.getElementById('cat-pager').innerHTML = ''; return }
    
    grid.innerHTML = pageBooks.map((b) => `<div data-bid="${b.id}" class="cursor-pointer group card p-3 hover:shadow-lg transition">
      <div class="transition-all duration-300 group-hover:-translate-y-1 rounded-xl overflow-hidden" style="transition:transform .3s">${bookCover(b)}</div>
      <div class="mt-2.5"><div class="text-sm font-semibold truncate text-main font-serif" title="${escapeHtml(b.title)}">${escapeHtml(b.title)}</div>
      <div class="text-xs text-soft truncate" title="${escapeHtml(b.author)}">${escapeHtml(b.author)}</div>
      <div class="text-xs text-mute truncate mt-0.5" title="प्रकाशक: ${escapeHtml(b.publisher || 'अज्ञात')}">${icon('building', 12)} ${escapeHtml(b.publisher || 'अज्ञात प्रकाशक')}</div>
      <div class="mt-1.5 flex items-center justify-between"><span class="text-[11px] ${b.available_copies > 0 ? 'text-teal' : 'text-red'} font-medium">${b.available_copies > 0 ? dn(b.available_copies) + ' उपलब्ध' : 'अनुपलब्ध'}</span>
      ${b.serial_number ? `<span class="text-[10px] text-mute font-mono">#${escapeHtml(b.serial_number)}</span>` : ''}</div></div></div>`).join('')
    grid.querySelectorAll('[data-bid]').forEach((e) => e.addEventListener('click', () => showBookDetail(e.dataset.bid)))

    renderPagerUI('cat-pager', sortedBooks.length, currentPage, pageSize, (newPage) => {
      currentPage = newPage
      load()
    })
  }
  document.getElementById('cat-search').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { currentPage = 1; load() }, 300) })
  document.getElementById('cat-filter').addEventListener('change', () => { currentPage = 1; load() })
  document.getElementById('cat-lib-filter').addEventListener('change', () => { currentPage = 1; load() })
  document.getElementById('cat-sort').addEventListener('change', () => { currentPage = 1; load() })
  load()
}

// ============================================================
// मेरे अनुरोध (MY REQUESTS)
// ============================================================
PANELS.myrequests = async (el) => {
  el.innerHTML = `<div class="fade-in">
    ${sectionTitle('मेरे अनुरोध', 'अपने उधार अनुरोध और इतिहास देखें')}
    <div class="flex gap-2 mb-5 flex-wrap" id="mr-filters"></div>
    <div id="mr-list" class="space-y-3"></div></div>`
  let status = 'all'
  const filters = [{ id: 'all', label: 'सभी' }, { id: 'pending', label: 'लंबित' }, { id: 'approved', label: 'स्वीकृत' }, { id: 'returned', label: 'वापस' }, { id: 'rejected', label: 'अस्वीकृत' }, { id: 'cancelled', label: 'रद्द' }]
  function renderFilters() { document.getElementById('mr-filters').innerHTML = filterPills(filters, status, 'mr-filter'); bind() }
  function bind() { document.querySelectorAll('.mr-filter').forEach((b) => b.addEventListener('click', () => { status = b.dataset.f; renderFilters(); load() })) }
  async function load() {
    const { requests } = await api('/api/requests?status=' + status)
    const list = document.getElementById('mr-list')
    if (!requests.length) { list.innerHTML = `<div class="card p-10 text-center text-mute">${icon('inbox', 32, 'mx-auto mb-3')}<p>यहाँ कोई अनुरोध नहीं।</p></div>`; return }
    list.innerHTML = requests.map((r) => `<div class="card p-4 flex items-center gap-4">
      <div class="w-12 shrink-0">${bookCover(r, { showText: false, showGenre: false })}</div>
      <div class="flex-1 min-w-0">
        <div class="font-semibold truncate text-main font-serif">${escapeHtml(r.book_title)}</div>
        <div class="text-sm text-soft truncate">${escapeHtml(r.book_author)}</div>
        <div class="text-xs text-mute mt-1">
          अनुरोध: ${fmtDateTime(r.created_at)}
          ${r.status === 'approved' && r.updated_at ? `<br/>स्वीकृत: ${fmtDateTime(r.updated_at)}${r.admin_name ? ` <span class="text-teal font-medium ml-1">(संपर्क: ${escapeHtml(r.admin_name)} - ${escapeHtml(r.admin_phone || 'फ़ोन उपलब्ध नहीं')})</span>` : ''}` : ''}
          ${r.status === 'rejected' && r.updated_at ? `<br/>अस्वीकृत: ${fmtDateTime(r.updated_at)}` : ''}
          ${r.due_date ? '<br/>वापसी तिथि: ' + fmtDate(r.due_date) : ''}
        </div>
        ${r.admin_note ? `<div class="text-xs mt-1.5 text-soft bg-soft rounded-lg px-2 py-1 flex items-center gap-1.5">${icon('message', 12)} ${escapeHtml(r.admin_note)}</div>` : ''}
      </div>
      <div class="text-right shrink-0">${statusBadge(r.status)}
        ${r.status === 'pending' ? `<button onclick="cancelRequest(${r.id})" class="block mt-2 text-xs text-red hover:underline">रद्द करें</button>` : ''}</div>
    </div>`).join('')
  }
  renderFilters(); load()
}
async function cancelRequest(id) {
  if (!confirm('क्या यह अनुरोध रद्द करें?')) return
  try { await api('/api/requests/' + id + '/cancel', { method: 'POST' }); toast('अनुरोध रद्द किया गया', 'info'); navigate('myrequests') }
  catch (e) { toast(e.message, 'error') }
}
window.cancelRequest = cancelRequest

// ============================================================
// अनुरोध स्वीकृति (APPROVALS)
// ============================================================
PANELS.approvals = async (el) => {
  el.innerHTML = `<div class="fade-in">
    ${sectionTitle('अनुरोध स्वीकृति', 'उधार अनुरोधों की समीक्षा करें')}
    <div class="flex gap-2 mb-5 flex-wrap" id="ap-filters"></div>
    <div id="ap-list" class="space-y-3"></div></div>`
  let status = window._approvalsTab || 'pending'
  window._approvalsTab = null
  const filters = [{ id: 'pending', label: 'लंबित' }, { id: 'approved', label: 'स्वीकृत' }, { id: 'rejected', label: 'अस्वीकृत' }, { id: 'all', label: 'सभी' }]
  function renderFilters() { document.getElementById('ap-filters').innerHTML = filterPills(filters, status, 'ap-filter'); document.querySelectorAll('.ap-filter').forEach((b) => b.addEventListener('click', () => { status = b.dataset.f; renderFilters(); load() })) }
  async function load() {
    const { requests } = await api('/api/requests?status=' + status)
    const list = document.getElementById('ap-list')
    if (!requests.length) { list.innerHTML = `<div class="card p-10 text-center text-mute">${icon('clipboard-check', 32, 'mx-auto mb-3')}<p>समीक्षा हेतु कुछ नहीं।</p></div>`; return }
    list.innerHTML = requests.map((r) => {
      const canSeePhone = (r.status === 'approved' || r.status === 'returned') && r.user_phone && (!r.approved_by || r.approved_by === State.user.id || State.user.role_id === 1)
      return `<div class="card p-4">
      <div class="flex items-start gap-4">
        <div class="w-12 shrink-0">${bookCover(r, { showText: false, showGenre: false })}</div>
        <div class="flex-1 min-w-0">
          <div class="flex items-center justify-between gap-2"><div class="font-semibold truncate text-main font-serif">${escapeHtml(r.book_title)}</div>${statusBadge(r.status)}</div>
          <div class="text-sm text-soft">${escapeHtml(r.book_author)}</div>
          <div class="flex items-center gap-2 mt-2 text-sm flex-wrap">${avatar({ full_name: r.user_name, avatar_color: '#8B5E34' }, 24)}
            <span class="font-medium text-main">${escapeHtml(r.user_name)}</span><span class="text-mute">· ${escapeHtml(r.user_department || r.department || 'विभाग नहीं')}</span></div>
          ${canSeePhone ? `<div class="text-xs text-teal font-medium mt-1.5 flex items-center gap-1.5">${icon('phone', 13)} सदस्य मोबाइल: <a href="tel:${escapeHtml(r.user_phone)}" class="underline">${escapeHtml(r.user_phone)}</a></div>` : ''}
          ${r.note ? `<div class="text-sm mt-2 text-soft bg-soft rounded-lg px-3 py-2 flex gap-1.5">${icon('quote', 13, 'shrink-0 mt-0.5')} ${escapeHtml(r.note)}</div>` : ''}
          <div class="text-xs text-mute mt-2">अनुरोध: ${fmtDateTime(r.created_at)}</div>
          ${r.status === 'pending' ? `<div class="flex gap-2 mt-3">
            <button onclick="decideRequest(${r.id},'approved')" class="btn btn-primary btn-sm">${icon('check', 15)} स्वीकार करें</button>
            <button onclick="decideRequest(${r.id},'rejected')" class="btn btn-danger btn-sm">${icon('x', 15)} अस्वीकार करें</button>
          </div>` : r.admin_note ? `<div class="text-xs mt-2 text-soft flex items-center gap-1.5">${icon('reply', 13)} ${escapeHtml(r.admin_note)}</div>` : ''}
        </div></div></div>`
    }).join('')
  }
  renderFilters(); load()
}
function decideRequest(id, decision) {
  const isApprove = decision === 'approved'
  showModal(`<div class="p-6">
    <h3 class="font-display text-xl font-semibold mb-1 text-main">${isApprove ? 'अनुरोध स्वीकार करें' : 'अनुरोध अस्वीकार करें'}</h3>
    <p class="text-sm text-soft mb-4">${isApprove ? 'एक प्रति आरक्षित होगी और वापसी तिथि निर्धारित होगी।' : 'अनुरोधकर्ता को कारण बताएँ।'}</p>
    <label class="text-sm font-medium text-main">टिप्पणी ${isApprove ? '(वैकल्पिक)' : ''}</label>
    <textarea id="dec-note" rows="3" class="input mt-1.5" placeholder="अनुरोधकर्ता हेतु संदेश..."></textarea>
    <div class="flex gap-3 mt-5"><button onclick="closeModal()" class="btn btn-ghost flex-1">रद्द करें</button>
    <button id="dec-go" class="btn ${isApprove ? 'btn-primary' : 'btn-danger'} flex-1">${isApprove ? 'स्वीकार करें' : 'अस्वीकार करें'}</button></div>
  </div>`)
  document.getElementById('dec-go').addEventListener('click', async () => {
    try {
      const res = await api('/api/requests/' + id + '/decision', { method: 'POST', body: { decision, admin_note: document.getElementById('dec-note').value.trim() } })
      closeModal()
      if (isApprove) {
        window._approvalsTab = 'approved'
        const phoneMsg = res.user_phone ? ` (सदस्य मोबाइल: ${res.user_phone})` : ''
        toast('अनुरोध स्वीकृत किया गया' + phoneMsg, 'success')
      } else {
        toast('अनुरोध अस्वीकृत किया गया', 'info')
      }
      updatePendingBadge(); navigate('approvals')
    } catch (e) { toast(e.message, 'error') }
  })
}
window.decideRequest = decideRequest

// ============================================================
// उधार प्रबंधन (BORROWING)
// ============================================================
PANELS.borrowing = async (el) => {
  el.innerHTML = `<div class="fade-in">${sectionTitle('सक्रिय उधार', 'उधार प्रबंधित करें और वापसी दर्ज करें')}<div id="bw-list" class="space-y-3"></div></div>`
  const { requests } = await api('/api/requests?status=approved')
  const list = document.getElementById('bw-list')
  if (!requests.length) { list.innerHTML = `<div class="card p-10 text-center text-mute">${icon('book-open', 32, 'mx-auto mb-3')}<p>कोई सक्रिय उधार नहीं।</p></div>`; return }
  const now = new Date()
  list.innerHTML = requests.map((r) => {
    const due = r.due_date ? new Date(r.due_date.replace(' ', 'T') + 'Z') : null
    const overdue = due && due < now
    const canSeePhone = r.user_phone && (!r.approved_by || r.approved_by === State.user.id || State.user.role_id === 1)
    return `<div class="card p-4 flex items-center gap-4">
      <div class="w-12 shrink-0">${bookCover(r, { showText: false, showGenre: false })}</div>
      <div class="flex-1 min-w-0">
        <div class="font-semibold truncate text-main font-serif">${escapeHtml(r.book_title)}</div>
        <div class="text-sm text-soft">${escapeHtml(r.user_name)} <span class="text-mute">· ${escapeHtml(r.user_department || r.department || '')}</span></div>
        ${canSeePhone ? `<div class="text-xs text-teal font-medium mt-1 flex items-center gap-1.5">${icon('phone', 12)} सदस्य मोबाइल: <a href="tel:${escapeHtml(r.user_phone)}" class="underline">${escapeHtml(r.user_phone)}</a></div>` : ''}
        <div class="text-xs mt-1 flex items-center gap-1 ${overdue ? 'text-red font-semibold' : 'text-mute'}">${overdue ? icon('alert', 12) + ' अतिदेय · ' : ''}वापसी ${fmtDate(r.due_date)}</div>
      </div>
      <button onclick="returnBook(${r.id})" class="btn btn-ghost btn-sm">${icon('rotate', 15)} वापस लें</button>
    </div>`
  }).join('')
}
async function returnBook(id) {
  if (!confirm('क्या इस पुस्तक को वापस दर्ज करें?')) return
  try { await api('/api/requests/' + id + '/return', { method: 'POST' }); toast('पुस्तक वापस दर्ज की गई'); navigate('borrowing') }
  catch (e) { toast(e.message, 'error') }
}
window.returnBook = returnBook


