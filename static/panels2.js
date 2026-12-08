// ============================================================
// पैनल २ — पुस्तक प्रबंधन, रिपोर्ट, उपयोगकर्ता, भूमिकाएँ, सेटिंग्स, लॉग, प्रोफ़ाइल
// ============================================================

// ============================================================
// पुस्तक प्रबंधन (MANAGE BOOKS)
// ============================================================
PANELS.managebooks = async (el) => {
  if (!window._lastImport) {
    try {
      const saved = localStorage.getItem('kmhp_last_import')
      if (saved) window._lastImport = JSON.parse(saved)
    } catch(e){}
  }
  // Load libraries for the filter dropdown (admins + superadmins can view)
  let libs = []
  try { libs = (await api('/api/libraries')).libraries } catch (e) { libs = [] }
  const libFilterOpts = ['<option value="all">सभी पुस्तकालय</option>']
    .concat(libs.map((l) => `<option value="${l.id}">${escapeHtml(l.name)}${l.code ? ' (' + escapeHtml(l.code) + ')' : ''}</option>`)).join('')

  let cats = []
  try { cats = (await api('/api/books/categories')).categories || [] } catch (e) { cats = [] }
  const catFilterOpts = ['<option value="all">सभी श्रेणियाँ</option>']
    .concat(cats.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`)).join('')

  el.innerHTML = `<div class="fade-in">
    <div class="flex items-center justify-between mb-5 gap-3 flex-wrap">
      <div><h2 class="font-display text-2xl font-semibold text-main">पुस्तक प्रबंधन</h2><p class="text-soft text-sm mt-0.5">पुस्तकें जोड़ें, संपादित करें और हटाएँ</p></div>
      <div class="flex gap-2">
        ${can('books.serial') ? `<button onclick="mergeCategoriesForm()" class="btn btn-ghost text-teal">${icon('arrows', 17)} श्रेणियाँ मिलाएँ</button>` : ''}
        <button onclick="importBooks()" class="btn btn-ghost">${icon('upload', 17)} थोक आयात</button>
        <button onclick="bookForm()" class="btn btn-primary">${icon('plus', 17)} पुस्तक जोड़ें</button>
      </div>
    </div>
    ${(window._lastImport && window._lastImport.ids && window._lastImport.ids.length) ? `
    <div class="flex items-center justify-between gap-3 mb-4 p-3 rounded-xl border flex-wrap" style="background:rgba(46,139,122,0.12);border-color:var(--teal)">
      <span class="text-sm font-medium text-main flex items-center gap-2">${icon('check-circle', 17, 'text-teal')} हालिया थोक आयात: ${dn(window._lastImport.count)} पुस्तकें जोड़ी गईं।</span>
      <button onclick="undoImport()" class="btn btn-ghost btn-sm">${icon('rotate', 15)} आयात पूर्ववत करें (Undo)</button>
    </div>` : ''}
    <div class="flex flex-wrap gap-3 mb-4">
      <div class="relative flex-1 min-w-[200px] max-w-sm"><span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-mute">${icon('search', 18)}</span><input id="mb-search" class="input pl-11" placeholder="खोजें (शीर्षक, लेखक, प्रकाशक, क्रम सं.)..."/></div>
      <div class="relative min-w-[180px]"><span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-mute pointer-events-none">${icon('filter', 17)}</span><select id="mb-library" class="input pl-11">${libFilterOpts}</select></div>
      ${can('books.serial') ? `<div class="relative min-w-[180px]"><span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-mute pointer-events-none">${icon('folder', 17)}</span><select id="mb-category" class="input pl-11">${catFilterOpts}</select></div>` : ''}
      <div class="relative min-w-[190px]"><span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-mute pointer-events-none">${icon('image', 17)}</span>
        <select id="mb-cover" class="input pl-11" title="मुख्य आवरण फ़िल्टर (Front Cover)">
          <option value="all">मुख्य आवरण: सभी</option>
          <option value="yes">मुख्य आवरण उपलब्ध</option>
          <option value="no">मुख्य आवरण नहीं</option>
        </select>
      </div>
      <div class="relative min-w-[180px]"><span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-mute pointer-events-none">${icon('sort', 17)}</span>
        <select id="mb-sort" class="input pl-11">
          <option value="latest">क्रम: नवीनतम पहले</option>
          <option value="title_asc">क्रम: शीर्षक (अ - ज्ञ)</option>
          <option value="title_desc">क्रम: शीर्षक (ज्ञ - अ)</option>
          <option value="author_asc">क्रम: लेखक (अ - ज्ञ)</option>
          <option value="pub_asc">क्रम: प्रकाशक (अ - ज्ञ)</option>
          <option value="serial_asc">क्रम: क्रमांक अनुसार</option>
        </select>
      </div>
      ${can('books.serial') ? `<div class="relative min-w-[120px] w-32"><span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-mute pointer-events-none" title="पुस्तकों की संख्या प्रति पृष्ठ">${icon('list', 17)}</span><input type="number" id="mb-pagesize" class="input pl-11" placeholder="प्रति पृष्ठ" value="50" min="1" title="प्रति पृष्ठ पुस्तकें"/></div>` : ''}
    </div>
    <div id="mb-bulkbar" class="hidden items-center justify-between gap-3 mb-3 p-3 rounded-xl bg-soft border border-app flex-wrap">
      <span class="text-sm font-medium text-main"><span id="mb-selcount">0</span> पुस्तकें चयनित</span>
      <div class="flex gap-2">
        <button id="mb-selallbtn" class="btn btn-ghost btn-sm text-teal">${icon('check-square', 15)} सभी चुनें (Select All)</button>
        <button id="mb-clearsel" class="btn btn-ghost btn-sm">चयन हटाएँ</button>
        ${State.user.role_id === 1 ? `<button id="mb-bulkdel" class="btn btn-sm text-white" style="background:var(--red)">${icon('trash', 15)} चयनित हटाएँ</button>` : ''}
      </div>
    </div>
    <div id="mb-table" class="card overflow-hidden"></div>
    <div id="mb-pager" class="mt-4"></div></div>`
  let timer = null
  const selected = new Set()
  let currentPage = 1
  let pageSize = 50

  function updateBulkBar() {
    const bar = document.getElementById('mb-bulkbar')
    const count = selected.size
    document.getElementById('mb-selcount').textContent = dn(count)
    bar.classList.toggle('hidden', count === 0)
    bar.classList.toggle('flex', count > 0)
  }

  async function load() {
    const q = document.getElementById('mb-search').value.trim()
    const libId = document.getElementById('mb-library').value
    const catEl = document.getElementById('mb-category')
    const catId = catEl ? catEl.value : 'all'
    const coverEl = document.getElementById('mb-cover')
    const hasCover = coverEl ? coverEl.value : 'all'
    const sortBy = document.getElementById('mb-sort').value
    const params = []
    if (q) params.push('q=' + encodeURIComponent(q))
    if (libId && libId !== 'all') params.push('library_id=' + encodeURIComponent(libId))
    if (catId && catId !== 'all') params.push('category=' + encodeURIComponent(catId))
    if (hasCover && hasCover !== 'all') params.push('has_cover=' + encodeURIComponent(hasCover))
    const { books } = await api('/api/books' + (params.length ? '?' + params.join('&') : ''))
    const filteredBooks = hasCover === 'yes'
      ? books.filter((b) => Boolean(b.cover_image && String(b.cover_image).trim()))
      : hasCover === 'no'
        ? books.filter((b) => !(b.cover_image && String(b.cover_image).trim()))
        : books
    
    const sortedBooks = sortBooksList(filteredBooks, sortBy)
    window._mbBooks = sortedBooks
    // Drop selections that are no longer visible in the current filter/search
    const visibleIds = new Set(sortedBooks.map((b) => b.id))
    for (const id of [...selected]) if (!visibleIds.has(id)) selected.delete(id)

    const pageBooks = sortedBooks.slice((currentPage - 1) * pageSize, currentPage * pageSize)

    document.getElementById('mb-table').innerHTML = `<table class="w-full text-sm">
      <thead><tr class="text-left text-mute border-b border-app">
        <th class="p-3 font-medium w-8"><input type="checkbox" id="mb-selall" class="w-4 h-4 align-middle" title="सभी चुनें"/></th>
        <th class="p-3 font-medium">पुस्तक</th><th class="p-3 font-medium hidden sm:table-cell">क्रम सं.</th>
        <th class="p-3 font-medium">प्रकाशक</th>
        <th class="p-3 font-medium hidden lg:table-cell">पुस्तकालय</th><th class="p-3 font-medium hidden md:table-cell">श्रेणी</th>
        <th class="p-3 font-medium">प्रतियाँ</th><th class="p-3 font-medium text-right">क्रिया</th></tr></thead>
      <tbody>${pageBooks.map((b) => `<tr class="border-b border-app hover:bg-soft transition" data-row="${b.id}">
        <td class="p-3"><input type="checkbox" class="mb-rowsel w-4 h-4 align-middle" data-id="${b.id}" ${selected.has(b.id) ? 'checked' : ''}/></td>
        <td class="p-3"><div class="flex items-center gap-3"><div class="w-8 shrink-0">${bookCover(b, { showText: false, showGenre: false })}</div>
          <div class="min-w-0"><div class="font-medium truncate text-main font-serif">${escapeHtml(b.title)}</div><div class="text-xs text-mute truncate">${escapeHtml(b.author)}</div></div></div></td>
        <td class="p-3 hidden sm:table-cell"><code class="text-xs text-soft">${escapeHtml(b.serial_number || '—')}</code></td>
        <td class="p-3 text-soft text-xs truncate max-w-[150px]" title="${escapeHtml(b.publisher || '')}">${escapeHtml(b.publisher || '—')}</td>
        <td class="p-3 hidden lg:table-cell text-soft text-xs">${b.library_name ? escapeHtml(b.library_code || b.library_name) : '—'}</td>
        <td class="p-3 hidden md:table-cell"><span class="badge bg-soft text-soft">${escapeHtml(b.category)}</span></td>
        <td class="p-3"><span class="${b.available_copies > 0 ? 'text-teal' : 'text-red'} font-medium">${dn(b.available_copies)}</span><span class="text-mute">/${dn(b.total_copies)}</span></td>
        <td class="p-3 text-right whitespace-nowrap">
          ${can('books.manage') ? `<button onclick='manageBookImages(${JSON.stringify(b).replace(/'/g, "&#39;")})' class="text-soft hover:text-teal px-2 align-middle" title="आवरण / प्रस्तावना">${icon('image', 16)}</button>` : ''}
          <button onclick='bookForm(${JSON.stringify(b).replace(/'/g, "&#39;")})' class="text-soft hover:text-saffron px-2 align-middle" title="संपादित करें">${icon('pen', 16)}</button>
          ${State.user.role_id === 1 ? `<button onclick="deleteBook(${b.id})" class="text-red/70 hover:text-red px-2 align-middle" title="हटाएँ">${icon('trash', 16)}</button>` : ''}</td>
      </tr>`).join('')}</tbody></table>${!sortedBooks.length ? '<div class="p-8 text-center text-mute">कोई पुस्तक नहीं।</div>' : ''}`

    renderPagerUI('mb-pager', sortedBooks.length, currentPage, pageSize, (newPage) => {
      currentPage = newPage
      load()
    })

    // Row checkbox handlers
    document.querySelectorAll('.mb-rowsel').forEach((cb) => cb.addEventListener('change', () => {
      const id = parseInt(cb.dataset.id)
      if (cb.checked) selected.add(id); else selected.delete(id)
      syncSelAll(); updateBulkBar()
    }))
    // Select-all handler
    const selAll = document.getElementById('mb-selall')
    if (selAll) {
      syncSelAll()
      selAll.addEventListener('change', () => {
        document.querySelectorAll('.mb-rowsel').forEach((cb) => {
          cb.checked = selAll.checked
          const id = parseInt(cb.dataset.id)
          if (selAll.checked) selected.add(id); else selected.delete(id)
        })
        updateBulkBar()
      })
    }
    updateBulkBar()
  }

  function syncSelAll() {
    const selAll = document.getElementById('mb-selall')
    if (!selAll) return
    const boxes = [...document.querySelectorAll('.mb-rowsel')]
    const checkedCount = boxes.filter((b) => b.checked).length
    selAll.checked = boxes.length > 0 && checkedCount === boxes.length
    selAll.indeterminate = checkedCount > 0 && checkedCount < boxes.length
  }

  document.getElementById('mb-search').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { currentPage = 1; load() }, 300) })
  document.getElementById('mb-library').addEventListener('change', () => { currentPage = 1; load() })
  const mbCat = document.getElementById('mb-category'); if (mbCat) mbCat.addEventListener('change', () => { currentPage = 1; load() })
  const mbCover = document.getElementById('mb-cover'); if (mbCover) mbCover.addEventListener('change', () => { currentPage = 1; load() })
  document.getElementById('mb-sort').addEventListener('change', () => { currentPage = 1; load() })
  const psInput = document.getElementById('mb-pagesize')
  if (psInput) {
    psInput.addEventListener('change', () => {
      let val = parseInt(psInput.value);
      if (isNaN(val) || val < 1) { val = 50; psInput.value = 50; }
      pageSize = val;
      currentPage = 1;
      load();
    });
  }
  document.getElementById('mb-clearsel').addEventListener('click', () => { selected.clear(); load() })
  document.getElementById('mb-selallbtn').addEventListener('click', () => {
    if (window._mbBooks) {
      window._mbBooks.forEach(b => selected.add(b.id))
      document.querySelectorAll('.mb-rowsel').forEach(cb => cb.checked = true)
      syncSelAll()
      updateBulkBar()
    }
  })
  const bulkDelBtn = document.getElementById('mb-bulkdel')
  if (bulkDelBtn) {
    bulkDelBtn.addEventListener('click', async () => {
      const ids = [...selected]
      if (!ids.length) return
      if (!confirm(`क्या ${ids.length} चयनित पुस्तकें हटाएँ? इनका उधार इतिहास भी हट जाएगा। यह क्रिया वापस नहीं होगी।`)) return
      try {
        const res = await api('/api/books/bulk-delete', { method: 'POST', body: { ids } })
        selected.clear()
        toast(`${res.deleted} पुस्तकें हटाई गईं`, 'info')
        load()
      } catch (e) { toast(e.message, 'error') }
    })
  }
  load()
}

async function bookForm(book) {
  const isEdit = !!book
  book = book || {}
  const canSerial = can('books.serial')
  // Load libraries for the dropdown (best-effort)
  let libs = []
  try { libs = (await api('/api/libraries')).libraries } catch (e) { libs = [] }
  const libOpts = ['<option value="">— पुस्तकालय चुनें —</option>']
    .concat(libs.map((l) => `<option value="${l.id}" ${String(book.library_id) === String(l.id) ? 'selected' : ''}>${escapeHtml(l.name)}${l.code ? ' (' + escapeHtml(l.code) + ')' : ''}</option>`)).join('')

  showModal(`<div class="p-6">
    <h3 class="font-display text-xl font-semibold mb-4 text-main">${isEdit ? 'पुस्तक संपादित करें' : 'नई पुस्तक जोड़ें'}</h3>
    <form id="book-form" class="space-y-3">
      <div class="grid grid-cols-2 gap-3">
        <div class="col-span-2"><label class="text-sm font-medium text-main">शीर्षक *</label><input id="bf-title" class="input mt-1" value="${escapeHtml(book.title || '')}" required/></div>
        <div><label class="text-sm font-medium text-main">लेखक *</label><input id="bf-author" class="input mt-1" value="${escapeHtml(book.author || '')}" required/></div>
        <div><label class="text-sm font-medium text-main">श्रेणी *</label><input id="bf-category" class="input mt-1" value="${escapeHtml(book.category || '')}" required/></div>
        <div><label class="text-sm font-medium text-main">पुस्तकालय *</label><select id="bf-library" class="input mt-1" required>${libOpts}</select></div>
        <div><label class="text-sm font-medium text-main flex items-center gap-1">क्रम संख्या (संख्यात्मक) ${canSerial ? '' : `<span class="text-mute" title="केवल प्रधान प्रबंधक संपादित कर सकते हैं">${icon('lock', 12)}</span>`}</label>
          <input id="bf-serial" class="input mt-1" inputmode="numeric" value="${escapeHtml(book.serial_number || '')}" placeholder="${canSerial ? 'खाली छोड़ें = स्वतः (जैसे 1, 2, 3)' : 'केवल प्रधान प्रबंधक'}" ${canSerial ? '' : 'disabled'}/>
          ${canSerial ? '<p class="text-xs text-mute mt-1">पुस्तकालय-वार अद्वितीय संख्या। खाली छोड़ने पर स्वतः निर्धारित।</p>' : ''}</div>
        <div><label class="text-sm font-medium text-main">ISBN</label><input id="bf-isbn" class="input mt-1" value="${escapeHtml(book.isbn || '')}"/></div>
        <div><label class="text-sm font-medium text-main">प्रतियाँ *</label><input id="bf-copies" type="number" min="1" class="input mt-1" value="${book.total_copies || 1}" required/></div>
        <div><label class="text-sm font-medium text-main">प्रकाशन वर्ष</label><input id="bf-year" type="number" class="input mt-1" value="${book.published_year || ''}"/></div>
        <div><label class="text-sm font-medium text-main">पृष्ठ</label><input id="bf-pages" type="number" class="input mt-1" value="${book.pages || ''}"/></div>
        <div><label class="text-sm font-medium text-main">प्रकाशक</label><input id="bf-publisher" class="input mt-1" value="${escapeHtml(book.publisher || '')}"/></div>
        <div><label class="text-sm font-medium text-main">भाषा</label><input id="bf-language" class="input mt-1" value="${escapeHtml(book.language || 'हिन्दी')}"/></div>
      </div>
      <div><label class="text-sm font-medium text-main">विवरण</label><textarea id="bf-desc" rows="2" class="input mt-1">${escapeHtml(book.description || '')}</textarea></div>
      ${isEdit ? `<div class="p-3 rounded-xl bg-soft border border-app">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <div><div class="text-sm font-medium text-main">आवरण, पिछला आवरण व प्रस्तावना</div>
            <div class="text-xs text-mute mt-0.5">इंटरनेट से खोजें या स्वयं अपलोड करें</div></div>
          <button type="button" onclick='manageBookImages(${JSON.stringify(book).replace(/'/g, "&#39;")})' class="btn btn-ghost btn-sm">${icon('image', 15)} छवियाँ प्रबंधित करें</button>
        </div></div>` : `<div class="p-3 rounded-xl bg-soft border border-app text-xs text-mute">पुस्तक जोड़ने के बाद आप आवरण / पिछला आवरण / प्रस्तावना जोड़ सकते हैं।</div>`}
      <div><label class="text-sm font-medium text-main">आवरण रंग-योजना (शैली अनुसार)</label>
        <div id="bf-grads" class="grid grid-cols-6 gap-2 mt-2">${GRADIENT_KEYS.map((g) => `
          <button type="button" data-grad="${g}" class="grad-opt rounded-lg overflow-hidden border-2 ${((book.cover_gradient || 'sahitya') === g) ? '' : 'border-transparent'}" style="aspect-ratio:3/4;${((book.cover_gradient || 'sahitya') === g) ? 'border-color:var(--saffron)' : ''}" title="${GRADIENT_LABELS[g]}">
            <div class="book-cover grad-${g}" style="box-shadow:none;border-radius:0.4rem">${coverArt(g)}</div></button>`).join('')}</div>
      </div>
      <div class="flex gap-3 pt-2"><button type="button" onclick="closeModal()" class="btn btn-ghost flex-1">रद्द करें</button>
      <button type="submit" class="btn btn-primary flex-1">${isEdit ? 'परिवर्तन सहेजें' : 'पुस्तक जोड़ें'}</button></div>
    </form></div>`, { size: 'max-w-2xl' })

  let grad = book.cover_gradient || 'sahitya'
  document.querySelectorAll('.grad-opt').forEach((b) => b.addEventListener('click', () => {
    grad = b.dataset.grad
    document.querySelectorAll('.grad-opt').forEach((x) => { const sel = x.dataset.grad === grad; x.style.borderColor = sel ? 'var(--saffron)' : 'transparent' })
  }))
  document.getElementById('book-form').addEventListener('submit', async (e) => {
    e.preventDefault()
    const libVal = document.getElementById('bf-library').value
    if (!libVal) { toast('कृपया पुस्तकालय चुनें', 'error'); return }
    const serialVal = canSerial ? document.getElementById('bf-serial').value.trim() : ''
    if (canSerial && serialVal && !/^\d+$/.test(serialVal)) { toast('क्रम संख्या केवल संख्यात्मक होनी चाहिए', 'error'); return }
    const payload = {
      title: document.getElementById('bf-title').value.trim(),
      author: document.getElementById('bf-author').value.trim(),
      category: document.getElementById('bf-category').value.trim(),
      isbn: document.getElementById('bf-isbn').value.trim(),
      total_copies: parseInt(document.getElementById('bf-copies').value) || 1,
      published_year: parseInt(document.getElementById('bf-year').value) || null,
      pages: parseInt(document.getElementById('bf-pages').value) || null,
      publisher: document.getElementById('bf-publisher').value.trim(),
      language: document.getElementById('bf-language').value.trim(),
      description: document.getElementById('bf-desc').value.trim(),
      cover_gradient: grad,
      library_id: libVal,
    }
    // Serial number only sent when the user is a superadmin (books.serial)
    if (canSerial) payload.serial_number = serialVal
    try {
      if (isEdit) await api('/api/books/' + book.id, { method: 'PUT', body: payload })
      else await api('/api/books', { method: 'POST', body: payload })
      closeModal(); toast('पुस्तक ' + (isEdit ? 'अद्यतन की गई' : 'जोड़ी गई')); navigate('managebooks')
    } catch (err) { toast(err.message, 'error') }
  })
}
window.bookForm = bookForm
async function deleteBook(id) {
  if (!confirm('क्या यह पुस्तक हटाएँ? इसका उधार इतिहास भी हट जाएगा। यह क्रिया वापस नहीं होगी।')) return
  try { await api('/api/books/' + id, { method: 'DELETE' }); toast('पुस्तक हटाई गई', 'info'); navigate('managebooks') }
  catch (e) { toast(e.message, 'error') }
}
window.deleteBook = deleteBook

// ============================================================
// रिपोर्ट (REPORTS)
// ============================================================
PANELS.reports = async (el) => {
  const s = await api('/api/admin/stats')
  el.innerHTML = `<div class="fade-in">
    ${sectionTitle('रिपोर्ट व विश्लेषण', 'एक नज़र में पुस्तकालय की स्थिति')}
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      ${statCard('book', 'शीर्षक', dn(s.totals.books), '#C41E3A')}
      ${statCard('copy', 'कुल प्रतियाँ', dn(s.totals.copies), '#2E8B7A')}
      ${statCard('reader', 'उधार पर', dn(s.totals.active), '#FF9933')}
      ${statCard('users', 'सदस्य', dn(s.totals.users), '#8B5E34')}
    </div>
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-5">
      <div class="card p-5"><h3 class="font-semibold mb-4 text-main">श्रेणी अनुसार पुस्तकें</h3><canvas id="chart-cat" height="200"></canvas></div>
      <div class="card p-5"><h3 class="font-semibold mb-4 text-main">अनुरोध स्थिति</h3><canvas id="chart-status" height="200"></canvas></div>
    </div>
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div class="card p-5"><h3 class="font-semibold mb-4 text-main">सर्वाधिक लोकप्रिय पुस्तकें</h3>
        ${s.popular.length ? s.popular.map((p, i) => `<div class="flex items-center gap-3 py-2 ${i ? 'border-t border-app' : ''}">
          <span class="w-6 h-6 rounded-full bg-soft text-soft text-xs font-bold flex items-center justify-center">${dn(i + 1)}</span>
          <div class="flex-1 min-w-0"><div class="text-sm font-medium truncate text-main font-serif">${escapeHtml(p.title)}</div><div class="text-xs text-mute">${escapeHtml(p.author)}</div></div>
          <span class="text-sm font-semibold text-soft">${dn(p.borrows)} <span class="text-xs font-normal text-mute">उधार</span></span></div>`).join('') : '<p class="text-mute text-sm">अभी कोई डेटा नहीं।</p>'}
      </div>
      <div class="card p-5"><h3 class="font-semibold mb-4 text-main">हाल की उधार गतिविधि</h3><canvas id="chart-activity" height="200"></canvas></div>
    </div></div>`

  const dark = getTheme() === 'dark'
  const gridColor = dark ? 'rgba(255,255,255,0.08)' : 'rgba(74,53,38,0.08)'
  const tickColor = dark ? '#C9B79C' : '#8A6F52'
  Chart.defaults.font.family = "'Noto Sans Devanagari', sans-serif"
  Chart.defaults.color = tickColor
  const palette = ['#C41E3A', '#FF9933', '#2E8B7A', '#8B5E34', '#6d28d9', '#C9A227', '#E8851F', '#0e7490', '#db2777', '#16a34a']
  const statusLabelMap = { pending: 'लंबित', approved: 'स्वीकृत', rejected: 'अस्वीकृत', returned: 'वापस', cancelled: 'रद्द' }
  const statusColors = { pending: '#FF9933', approved: '#2E8B7A', rejected: '#C41E3A', returned: '#6d28d9', cancelled: '#A88B6A' }

  new Chart(document.getElementById('chart-cat'), {
    type: 'doughnut',
    data: { labels: s.by_category.map((c) => c.category), datasets: [{ data: s.by_category.map((c) => c.c), backgroundColor: palette, borderColor: dark ? '#2A2117' : '#FFFDF7', borderWidth: 2 }] },
    options: { plugins: { legend: { position: 'right', labels: { boxWidth: 12, font: { size: 11 } } } } },
  })
  new Chart(document.getElementById('chart-status'), {
    type: 'bar',
    data: { labels: s.by_status.map((x) => statusLabelMap[x.status] || x.status), datasets: [{ data: s.by_status.map((x) => x.c), backgroundColor: s.by_status.map((x) => statusColors[x.status] || '#8B5E34'), borderRadius: 8 }] },
    options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: gridColor } }, x: { grid: { display: false } } } },
  })
  new Chart(document.getElementById('chart-activity'), {
    type: 'line',
    data: { labels: s.activity.map((a) => a.day ? a.day.slice(5) : ''), datasets: [{ data: s.activity.map((a) => a.c), borderColor: '#C41E3A', backgroundColor: 'rgba(196,30,58,0.12)', fill: true, tension: 0.4, pointBackgroundColor: '#FF9933' }] },
    options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: gridColor } }, x: { grid: { display: false } } } },
  })
}

// ============================================================
// पंजीकरण अनुरोध (REGISTRATIONS)
// ============================================================
PANELS.registrations = async (el) => {
  el.innerHTML = `<div class="fade-in">
    <div class="flex items-center justify-between mb-5 gap-3 flex-wrap">
      <div><h2 class="font-display text-2xl font-semibold text-main">पंजीकरण अनुरोध</h2><p class="text-soft text-sm mt-0.5">पंजीकरण अनुरोधों की समीक्षा और स्थिति देखें</p></div>
    </div>
    <div class="flex gap-2 mb-5 flex-wrap" id="reg-filters"></div>
    <div id="regs-table" class="card overflow-hidden"></div></div>`

  let status = 'pending'
  const filters = [
    { id: 'pending', label: 'लंबित' },
    { id: 'active', label: 'स्वीकृत' },
    { id: 'rejected', label: 'अस्वीकृत' },
    { id: 'all', label: 'सभी' },
  ]

  function renderFilters() {
    document.getElementById('reg-filters').innerHTML = filterPills(filters, status, 'reg-filter')
    document.querySelectorAll('.reg-filter').forEach((b) =>
      b.addEventListener('click', () => {
        status = b.dataset.f
        renderFilters()
        load()
      })
    )
  }

  async function load() {
    const { registrations } = await api('/api/admin/registrations?status=' + status)
    if (!registrations || registrations.length === 0) {
      document.getElementById('regs-table').innerHTML = `<div class="p-8 text-center text-soft">कोई पंजीकरण अनुरोध नहीं मिला।</div>`
      return
    }

    document.getElementById('regs-table').innerHTML = `<table class="w-full text-sm">
      <thead><tr class="text-left text-mute border-b border-app">
        <th class="p-3 font-medium">विवरण</th>
        <th class="p-3 font-medium hidden md:table-cell">विभाग/पदनाम</th>
        <th class="p-3 font-medium">स्थिति</th>
        <th class="p-3 font-medium text-right">क्रिया</th></tr></thead>
      <tbody>${registrations.map((u) => {
        const regStatusLabel = u.status === 'active' ? 'स्वीकृत' : (u.status === 'rejected' ? 'अस्वीकृत' : 'लंबित')
        const regBadgeCls = u.status === 'active' ? 'badge-approved' : (u.status === 'rejected' ? 'badge-rejected' : 'badge-pending')
        return `<tr class="border-b border-app hover:bg-soft transition">
        <td class="p-3"><div class="flex items-center gap-3">${avatar(u, 38)}<div class="min-w-0"><div class="font-medium truncate text-main">${escapeHtml(u.full_name)}</div><div class="text-xs text-mute truncate">${escapeHtml(u.email)}${u.phone ? ` · ${escapeHtml(u.phone)}` : ''}<br/>HRMS: ${escapeHtml(u.hrms_id || '')}</div></div></div></td>
        <td class="p-3 hidden md:table-cell text-soft">${escapeHtml(u.department || '')}<br/><span class="text-xs">${escapeHtml(u.designation || '')}</span></td>
        <td class="p-3"><span class="badge ${regBadgeCls}">${regStatusLabel}</span></td>
        <td class="p-3 text-right whitespace-nowrap">
          ${u.status === 'pending' ? `
            <button onclick="approveReg(${u.id})" class="btn btn-primary btn-sm mx-1">${icon('check', 14)} स्वीकृत</button>
            <button onclick="rejectReg(${u.id})" class="btn btn-ghost btn-sm text-red hover:bg-red/10 mx-1">${icon('x', 14)} अस्वीकृत</button>
          ` : `<span class="text-xs text-mute">${u.created_at ? fmtDate(u.created_at) : '—'}</span>`}
        </td>
      </tr>`
      }).join('')}</tbody></table>`
  }

  renderFilters()
  load()
}

window.approveReg = async (id) => {
  if (!confirm('क्या आप इस खाते को स्वीकृत करना चाहते हैं?')) return
  try { await api('/api/admin/registrations/' + id, { method: 'PUT', body: { status: 'active' } }); toast('खाता स्वीकृत किया गया', 'success'); navigate('registrations') }
  catch (e) { toast(e.message, 'error') }
}

window.rejectReg = async (id) => {
  if (!confirm('क्या आप इस खाते को अस्वीकृत करना चाहते हैं?')) return
  try { await api('/api/admin/registrations/' + id, { method: 'PUT', body: { status: 'rejected' } }); toast('खाता अस्वीकृत किया गया', 'info'); navigate('registrations') }
  catch (e) { toast(e.message, 'error') }
}

// ============================================================
// उपयोगकर्ता (USERS)
// ============================================================
PANELS.users = async (el) => {
  el.innerHTML = `<div class="fade-in">
    <div class="flex items-center justify-between mb-5 gap-3 flex-wrap">
      <div><h2 class="font-display text-2xl font-semibold text-main">उपयोगकर्ता प्रबंधन</h2><p class="text-soft text-sm mt-0.5">सदस्य, भूमिकाएँ और खाता स्थिति</p></div>
      ${can('users.manage') ? `<button onclick="userForm()" class="btn btn-primary">${icon('user-plus', 17)} उपयोगकर्ता जोड़ें</button>` : ''}
    </div>
    <div id="users-table" class="card overflow-hidden"></div></div>`
  const [{ users }, rolesData, libsData] = await Promise.all([
    api('/api/admin/users'), 
    api('/api/admin/roles').catch(() => ({ roles: [] })),
    api('/api/libraries').catch(() => ({ libraries: [] }))
  ])
  window._roles = rolesData.roles || []
  window._libraries = libsData.libraries || []
  document.getElementById('users-table').innerHTML = `<table class="w-full text-sm">
    <thead><tr class="text-left text-mute border-b border-app">
      <th class="p-3 font-medium">उपयोगकर्ता</th><th class="p-3 font-medium hidden md:table-cell">Department</th>
      <th class="p-3 font-medium">भूमिका</th><th class="p-3 font-medium">स्थिति</th>
      ${can('users.manage') ? '<th class="p-3 font-medium text-right">क्रिया</th>' : ''}</tr></thead>
    <tbody>${users.map((u) => `<tr class="border-b border-app hover:bg-soft transition">
      <td class="p-3"><div class="flex items-center gap-3">${avatar(u, 38)}<div class="min-w-0"><div class="font-medium truncate text-main">${escapeHtml(u.full_name)}</div><div class="text-xs text-mute truncate">${escapeHtml(u.email)}</div></div></div></td>
      <td class="p-3 hidden md:table-cell text-soft">${escapeHtml(u.department || '—')}</td>
      <td class="p-3"><span class="badge ${roleClass(u.role_name)}">${icon(roleIcon(u.role_name), 12)} ${escapeHtml(u.role_label)}</span></td>
      <td class="p-3">${statusBadge(u.status)}</td>
      ${can('users.manage') ? `<td class="p-3 text-right whitespace-nowrap">
        <button onclick='userForm(${JSON.stringify(u).replace(/'/g, "&#39;")})' class="text-soft hover:text-saffron px-2 align-middle">${icon('pen', 16)}</button>
        ${u.id !== State.user.id ? `<button onclick="deleteUser(${u.id})" class="text-red/70 hover:text-red px-2 align-middle">${icon('trash', 16)}</button>` : ''}</td>` : ''}
    </tr>`).join('')}</tbody></table>`
}

function userForm(user) {
  const isEdit = !!user
  user = user || {}
  const roles = window._roles || []
  showModal(`<div class="p-6">
    <h3 class="font-display text-xl font-semibold mb-4 text-main">${isEdit ? 'उपयोगकर्ता संपादित करें' : 'नया उपयोगकर्ता'}</h3>
    <form id="user-form" class="space-y-3">
      <div class="grid grid-cols-2 gap-3">
        <div class="col-span-2"><label class="text-sm font-medium text-main">पूरा नाम *</label><input id="uf-name" class="input mt-1" value="${escapeHtml(user.full_name || '')}" required/></div>
        <div><label class="text-sm font-medium text-main">HRMS ID *</label><input id="uf-hrmsid" class="input mt-1 uppercase" pattern="[A-Za-z]{6}" value="${escapeHtml(user.hrms_id || '')}" required/></div>
        <div><label class="text-sm font-medium text-main">पदनाम *</label><input id="uf-designation" class="input mt-1" value="${escapeHtml(user.designation || '')}" required/></div>
        <div><label class="text-sm font-medium text-main">तैनाती स्थान *</label><input id="uf-posting" class="input mt-1" value="${escapeHtml(user.posting_place || '')}" required/></div>
        <div><label class="text-sm font-medium text-main">Department *</label><input id="uf-dept" class="input mt-1" value="${escapeHtml(user.department || '')}" required/></div>
        <div><label class="text-sm font-medium text-main">नियंत्रक अधिकारी (Controlling Officer/Supervisor) *</label><input id="uf-supervisor" class="input mt-1" value="${escapeHtml(user.supervisor || '')}" required/></div>
        <div><label class="text-sm font-medium text-main">फ़ोन *</label><input id="uf-phone" class="input mt-1" pattern="\\d{10}" value="${escapeHtml(user.phone || '')}" required/></div>
        <div><label class="text-sm font-medium text-main">ईमेल *</label><input id="uf-email" type="email" class="input mt-1" value="${escapeHtml(user.email || '')}" required/></div>
        <div><label class="text-sm font-medium text-main">उपयोगकर्ता नाम *</label><input id="uf-username" class="input mt-1" value="${escapeHtml(user.username || '')}" ${isEdit ? 'disabled' : 'required'}/></div>
        <div><label class="text-sm font-medium text-main">भूमिका *</label><select id="uf-role" class="input mt-1">${roles.map((r) => `<option value="${r.id}" ${user.role_id === r.id ? 'selected' : ''}>${escapeHtml(r.label)}</option>`).join('')}</select></div>
        <div><label class="text-sm font-medium text-main">स्थिति</label><select id="uf-status" class="input mt-1"><option value="active" ${user.status === 'active' ? 'selected' : ''}>सक्रिय</option><option value="suspended" ${user.status === 'suspended' ? 'selected' : ''}>निलंबित</option></select></div>
      </div>
      <div class="col-span-2 pt-2"><label class="text-sm font-medium text-main mb-2 block">असाइन की गई लाइब्रेरी (Librarian के लिए)</label>
        <div class="border border-app rounded-lg p-3 grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-40 overflow-y-auto bg-soft/30">
          ${(window._libraries || []).map(l => `<label class="flex items-center gap-2 cursor-pointer text-sm text-main"><input type="checkbox" name="uf-libs" value="${l.id}" class="w-4 h-4 text-teal border-app rounded focus:ring-teal" ${(user.library_ids || []).includes(l.id) ? 'checked' : ''} /> ${escapeHtml(l.name)}</label>`).join('')}
        </div>
      </div>
      <div><label class="text-sm font-medium text-main">पासवर्ड ${isEdit ? '(रिक्त छोड़ें तो अपरिवर्तित)' : '*'}</label><input id="uf-pass" type="password" class="input mt-1" ${isEdit ? '' : 'required'}/></div>
      <div class="flex gap-3 pt-2"><button type="button" onclick="closeModal()" class="btn btn-ghost flex-1">रद्द करें</button><button type="submit" class="btn btn-primary flex-1">${isEdit ? 'सहेजें' : 'बनाएँ'}</button></div>
    </form></div>`, { size: 'max-w-xl' })
  document.getElementById('user-form').addEventListener('submit', async (e) => {
    e.preventDefault()
    const payload = {
      full_name: document.getElementById('uf-name').value.trim(),
      email: document.getElementById('uf-email').value.trim(),
      username: document.getElementById('uf-username').value.trim(),
      department: document.getElementById('uf-dept').value.trim(),
      phone: document.getElementById('uf-phone').value.trim(),
      hrms_id: document.getElementById('uf-hrmsid').value.trim(),
      designation: document.getElementById('uf-designation').value.trim(),
      posting_place: document.getElementById('uf-posting').value.trim(),
      supervisor: document.getElementById('uf-supervisor').value.trim(),
      role_id: parseInt(document.getElementById('uf-role').value),
      status: document.getElementById('uf-status').value,
      library_ids: Array.from(document.querySelectorAll('input[name="uf-libs"]:checked')).map(cb => parseInt(cb.value)),
    }
    const pass = document.getElementById('uf-pass').value
    if (pass) payload.password = pass
    try {
      if (isEdit) await api('/api/admin/users/' + user.id, { method: 'PUT', body: payload })
      else await api('/api/admin/users', { method: 'POST', body: payload })
      closeModal(); toast('उपयोगकर्ता ' + (isEdit ? 'अद्यतन किया गया' : 'बनाया गया')); navigate('users')
    } catch (err) { toast(err.message, 'error') }
  })
}
window.userForm = userForm
async function deleteUser(id) {
  if (!confirm('क्या यह उपयोगकर्ता हटाएँ?')) return
  try { await api('/api/admin/users/' + id, { method: 'DELETE' }); toast('उपयोगकर्ता हटाया गया', 'info'); navigate('users') }
  catch (e) { toast(e.message, 'error') }
}
window.deleteUser = deleteUser

// ============================================================
// भूमिकाएँ व अनुमतियाँ (ROLES)
// ============================================================
PANELS.roles = async (el) => {
  const data = await api('/api/admin/roles')
  const counts = {}; for (const c of data.user_counts) counts[c.role_id] = c.cnt
  const rpMap = {}; for (const rp of data.role_permissions) { (rpMap[rp.role_id] = rpMap[rp.role_id] || new Set()).add(rp.permission_id) }
  const cats = [...new Set(data.permissions.map((p) => p.category))]
  el.innerHTML = `<div class="fade-in">
    ${sectionTitle('भूमिकाएँ व अनुमतियाँ', 'प्रत्येक भूमिका की क्षमताएँ निर्धारित करें')}
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-5">
      ${data.roles.map((role) => {
        const perms = rpMap[role.id] || new Set()
        const isSuper = role.name === 'superadmin'
        return `<div class="card p-5">
          <div class="flex items-center justify-between mb-1">
            <span class="badge ${roleClass(role.name)}">${icon(roleIcon(role.name), 13)} ${escapeHtml(role.label)}</span>
            <span class="text-xs text-mute">${dn(counts[role.id] || 0)} उपयोगकर्ता</span></div>
          <p class="text-xs text-soft mb-3">${escapeHtml(role.description || '')}</p>
          <div class="space-y-3">${cats.map((cat) => `<div>
            <div class="text-[11px] font-semibold text-mute tracking-wide mb-1.5">${cat}</div>
            ${data.permissions.filter((p) => p.category === cat).map((p) => `
              <label class="flex items-center gap-2 py-1 ${isSuper ? 'opacity-60' : 'cursor-pointer'}">
                <input type="checkbox" data-role="${role.id}" data-perm="${p.id}" ${perms.has(p.id) ? 'checked' : ''} ${isSuper ? 'disabled' : ''}/>
                <span class="text-sm text-main">${escapeHtml(p.label)}</span></label>`).join('')}
          </div>`).join('')}</div>
          ${isSuper ? `<p class="text-xs text-mute mt-3 flex items-center gap-1.5">${icon('lock', 12)} पूर्ण पहुँच (अपरिवर्तनीय)</p>`
            : can('roles.manage') ? `<button onclick="saveRolePerms(${role.id})" class="btn btn-primary btn-sm w-full mt-4">${icon('save', 15)} सहेजें</button>` : ''}
        </div>`
      }).join('')}</div></div>`
}
async function saveRolePerms(roleId) {
  const ids = [...document.querySelectorAll(`input[data-role="${roleId}"]:checked`)].map((c) => parseInt(c.dataset.perm))
  try { await api('/api/admin/roles/' + roleId + '/permissions', { method: 'PUT', body: { permission_ids: ids } }); toast('अनुमतियाँ अद्यतन की गईं') }
  catch (e) { toast(e.message, 'error') }
}
window.saveRolePerms = saveRolePerms

// ============================================================
// सेटिंग्स (SETTINGS)
// ============================================================
PANELS.settings = async (el) => {
  const { settings } = await api('/api/admin/settings')
  const meta = {
    library_name: { label: 'पुस्तकालय का नाम', type: 'text' },
    tagline: { label: 'आदर्श वाक्य', type: 'text' },
    max_borrow_days: { label: 'अधिकतम उधार दिन', type: 'number' },
    max_active_borrows: { label: 'प्रति सदस्य अधिकतम सक्रिय उधार', type: 'number' },
    allow_public_registration: { label: 'सार्वजनिक पंजीकरण की अनुमति', type: 'bool' },
    require_approval: { label: 'प्रशासक स्वीकृति आवश्यक', type: 'bool' },
  }
  el.innerHTML = `<div class="fade-in max-w-2xl">
    ${sectionTitle('वैश्विक सेटिंग्स', 'प्रणाली-व्यापी विन्यास')}
    <form id="settings-form" class="card p-6 space-y-4">
      ${settings.map((s) => {
        const m = meta[s.key] || { label: s.key, type: 'text' }
        if (m.type === 'bool') return `<label class="flex items-center justify-between py-1"><span class="text-sm font-medium text-main">${m.label}</span>
          <input type="checkbox" data-key="${s.key}" ${s.value === 'true' ? 'checked' : ''} class="w-5 h-5"/></label>`
        return `<div><label class="text-sm font-medium text-main">${m.label}</label><input data-key="${s.key}" type="${m.type}" class="input mt-1.5" value="${escapeHtml(s.value || '')}"/></div>`
      }).join('')}
      <button type="submit" class="btn btn-primary w-full">${icon('save', 16)} सेटिंग्स सहेजें</button>
    </form>
    <div id="library-settings" class="card p-6 mt-5"></div>
    </div>`
  // Render the library management section (superadmin can add/edit/delete)
  const libEl = document.getElementById('library-settings')
  if (libEl && typeof renderLibrarySettings === 'function' && can('libraries.view')) {
    renderLibrarySettings(libEl)
  } else if (libEl) {
    libEl.remove()
  }
  document.getElementById('settings-form').addEventListener('submit', async (e) => {
    e.preventDefault()
    const out = {}
    document.querySelectorAll('[data-key]').forEach((inp) => { out[inp.dataset.key] = inp.type === 'checkbox' ? String(inp.checked) : inp.value })
    try {
      await api('/api/admin/settings', { method: 'PUT', body: { settings: out } }); toast('सेटिंग्स सहेजी गईं')
      const pub = await api('/api/public/settings'); State.publicSettings = pub.settings || {}
    } catch (err) { toast(err.message, 'error') }
  })
}

// ============================================================
// गतिविधि लॉग (LOGS)
// ============================================================
PANELS.logs = async (el) => {
  el.innerHTML = `<div class="fade-in">${sectionTitle('गतिविधि लॉग', 'प्रणाली गतिविधि का अभिलेख')}<div id="logs-list" class="card divide-y" style="--tw-divide-opacity:1"></div></div>`
  const { logs } = await api('/api/admin/logs?limit=150')
  const iconFor = (a) => {
    if (a.includes('login')) return ['login', '#2E8B7A']
    if (a.includes('approve')) return ['check', '#2E8B7A']
    if (a.includes('reject')) return ['x', '#C41E3A']
    if (a.includes('create') || a.includes('register')) return ['plus', '#6d28d9']
    if (a.includes('delete')) return ['trash', '#C41E3A']
    if (a.includes('update')) return ['pen', '#FF9933']
    if (a.includes('return')) return ['rotate', '#8B5E34']
    return ['info', '#8A6F52']
  }
  document.getElementById('logs-list').innerHTML = logs.length ? logs.map((l) => {
    const [ic, color] = iconFor(l.action)
    return `<div class="flex items-center gap-3 p-3.5 border-app">
      <div class="w-9 h-9 rounded-lg flex items-center justify-center shrink-0" style="background:${color}22;color:${color}">${icon(ic, 16)}</div>
      <div class="flex-1 min-w-0">
        <div class="text-sm text-main"><span class="font-semibold">${escapeHtml(l.actor_name || 'प्रणाली')}</span> <span class="text-soft">${escapeHtml(l.details || l.action)}</span></div>
        <div class="text-xs text-mute mt-0.5"><code class="bg-soft px-1.5 py-0.5 rounded">${escapeHtml(l.action)}</code> · ${fmtDateTime(l.created_at)}</div>
      </div></div>`
  }).join('') : '<div class="p-8 text-center text-mute">कोई लॉग नहीं।</div>'
}

// ============================================================
// प्रोफ़ाइल (PROFILE)
// ============================================================
PANELS.profile = async (el) => {
  const u = State.user
  el.innerHTML = `<div class="fade-in max-w-2xl">
    ${sectionTitle('प्रोफ़ाइल', 'आपके खाते की जानकारी')}
    <div class="card p-6">
      <div class="flex items-center gap-4 mb-6">${avatar(u, 72)}
        <div><div class="font-display text-2xl font-semibold text-main">${escapeHtml(u.full_name)}</div>
        <span class="badge ${roleClass(u.role_name)} mt-1">${icon(roleIcon(u.role_name), 13)} ${escapeHtml(u.role_label)}</span></div></div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
        ${profileRow('mail', 'ईमेल', u.email)}
        ${profileRow('at', 'उपयोगकर्ता नाम', u.username)}
        ${profileRow('building', 'Department', u.department || '—')}
        ${profileRow('phone', 'फ़ोन', u.phone || '—')}
      </div>
      <div class="border-t border-app pt-5">
        <h3 class="font-semibold mb-3 text-sm text-main">आपकी अनुमतियाँ (${dn(u.permissions.length)})</h3>
        <div class="flex flex-wrap gap-2">${u.permissions.map((p) => `<span class="badge bg-soft text-soft text-[11px]" style="font-family:monospace">${p}</span>`).join('') || '<span class="text-mute text-sm">कोई नहीं</span>'}</div>
      </div></div></div>`
}
function profileRow(ic, label, val) {
  return `<div class="flex items-center gap-3"><div class="w-9 h-9 rounded-lg bg-soft text-soft flex items-center justify-center shrink-0">${icon(ic, 17)}</div><div class="min-w-0"><div class="text-xs text-mute">${label}</div><div class="font-medium text-main truncate">${escapeHtml(val)}</div></div></div>`
}

window.mergeCategoriesForm = async function() {
  let categories = [];
  try {
    const res = await api('/api/books/categories');
    categories = res.categories || [];
  } catch(e) {
    toast('श्रेणियाँ लोड करने में विफल', 'error');
    return;
  }

  showModal(`<div class="p-6 max-w-md w-full">
    <h3 class="font-display text-xl font-semibold mb-2 text-main flex items-center gap-2">${icon('arrows', 20, 'text-teal')} श्रेणियाँ मिलाएँ</h3>
    <p class="text-sm text-soft mb-4">दो या अधिक श्रेणियों को चुनकर उन्हें एक नई या मौजूदा श्रेणी में मिलाएँ।</p>
    
    <form id="merge-cat-form" class="space-y-4">
      <div>
        <label class="text-sm font-medium text-main mb-1 block">इन श्रेणियों को मिलाएँ (कम से कम 2 चुनें) *</label>
        <div class="border border-app rounded-xl h-48 overflow-y-auto p-2 bg-soft space-y-1">
          ${categories.map(c => `
            <label class="flex items-center gap-2 p-1.5 hover:bg-surface transition rounded cursor-pointer">
              <input type="checkbox" name="source_cats" value="${escapeHtml(c)}" class="w-4 h-4 text-teal focus:ring-teal border-app rounded" />
              <span class="text-sm text-main">${escapeHtml(c)}</span>
            </label>
          `).join('')}
        </div>
      </div>
      
      <div>
        <label class="text-sm font-medium text-main block mb-1">नई श्रेणी का नाम *</label>
        <input type="text" id="merge-target" class="input w-full" placeholder="उदाहरण: साहित्य" required autocomplete="off" list="cat-list"/>
        <datalist id="cat-list">
          ${categories.map(c => `<option value="${escapeHtml(c)}"></option>`).join('')}
        </datalist>
        <p class="text-xs text-mute mt-1">आप कोई मौजूदा श्रेणी चुन सकते हैं या नया नाम टाइप कर सकते हैं।</p>
      </div>
      
      <div class="flex gap-3 pt-2">
        <button type="button" onclick="closeModal()" class="btn btn-ghost flex-1">रद्द करें</button>
        <button type="submit" class="btn btn-primary flex-1" style="background:var(--teal)">मिलाएँ (Merge)</button>
      </div>
    </form>
  </div>`);

  document.getElementById('merge-cat-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const checked = Array.from(document.querySelectorAll('input[name="source_cats"]:checked')).map(el => el.value);
    const target = document.getElementById('merge-target').value.trim();
    
    if (checked.length < 2 && !checked.includes(target) && checked.length < 1) {
      toast('कृपया कम से कम एक स्रोत श्रेणी चुनें', 'error');
      return;
    }
    if (!target) {
      toast('लक्ष्य श्रेणी का नाम आवश्यक है', 'error');
      return;
    }
    if (checked.length === 1 && checked[0] === target) {
      toast('स्रोत और लक्ष्य श्रेणी समान नहीं हो सकते', 'error');
      return;
    }

    if (!confirm(`क्या आप वास्तव में चयनित श्रेणियों को "${target}" में मिलाना चाहते हैं? यह क्रिया वापस नहीं की जा सकती।`)) return;

    try {
      const res = await api('/api/books/merge-categories', {
        method: 'POST',
        body: { sources: checked, target }
      });
      closeModal();
      toast(`${res.updated} पुस्तकों की श्रेणी अद्यतन की गई`, 'info');
      // Reload the managebooks panel
      if (typeof PANELS.managebooks === 'function') {
        const el = document.getElementById('panel-content') || document.querySelector('main');
        if (el) PANELS.managebooks(el);
      }
    } catch (err) {
      toast(err.message, 'error');
    }
  });
}

// ============================================================
// मेरी रचना (MY WRITINGS & SUPERADMIN APPROVAL)
// ============================================================
function writingStatusBadge(st) {
  if (!st || st === 'none') return `<span class="badge bg-soft text-mute">चयनित नहीं</span>`
  const cls = st === 'approved' ? 'badge-approved' : (st === 'rejected' ? 'badge-rejected' : 'badge-pending')
  const lbl = st === 'approved' ? 'स्वीकृत' : (st === 'rejected' ? 'अस्वीकृत' : 'लंबित')
  return `<span class="badge ${cls}">${lbl}</span>`
}
window.writingStatusBadge = writingStatusBadge

PANELS.mywritings = async (el) => {
  const isSuper = State.user && State.user.role_id === 1
  let activeTab = window._writingsTab || (isSuper ? 'approval' : 'mine')
  window._writingsTab = null
  let statusFilter = 'all'

  el.innerHTML = `<div class="fade-in">
    <div class="flex items-center justify-between mb-5 gap-3 flex-wrap">
      <div>
        <h2 class="font-display text-2xl font-semibold text-main">मेरी रचना</h2>
        <p class="text-soft text-sm mt-0.5">सार्वजनिक पठन एवं पत्रिका प्रकाशन हेतु हिन्दी रचनाएँ प्रस्तुत करें</p>
      </div>
      <button onclick="openWritingForm()" class="btn btn-primary">${icon('plus', 17)} नई रचना प्रस्तुत करें</button>
    </div>
    ${isSuper ? `<div class="flex gap-2 mb-4 border-b border-app pb-3" id="wr-mode-tabs"></div>` : ''}
    <div class="flex gap-2 mb-5 flex-wrap" id="wr-filters"></div>
    <div id="wr-list" class="space-y-3"></div>
  </div>`

  const { my_writings, all_writings } = await api('/api/writings')
  window._cachedWritings = [...(all_writings || []), ...(my_writings || [])]

  function renderTabs() {
    if (isSuper) {
      const pendingCount = (all_writings || []).filter(w =>
        (w.for_public_viewing && w.public_status === 'pending') ||
        (w.for_magazine && w.magazine_status === 'pending')
      ).length
      document.getElementById('wr-mode-tabs').innerHTML = `
        <button data-tab="approval" class="wr-tab btn btn-sm ${activeTab === 'approval' ? 'btn-primary' : 'btn-ghost'}">
          ${icon('clipboard-check', 15)} रचना स्वीकृति (सभी रचनाएँ) ${pendingCount ? `<span class="ml-1 px-1.5 py-0.5 text-[10px] rounded-full bg-white/25">${dn(pendingCount)}</span>` : ''}
        </button>
        <button data-tab="mine" class="wr-tab btn btn-sm ${activeTab === 'mine' ? 'btn-primary' : 'btn-ghost'}">
          ${icon('pen', 15)} मेरी अपनी रचनाएँ (${dn((my_writings || []).length)})
        </button>`
      document.querySelectorAll('.wr-tab').forEach(b => b.addEventListener('click', () => {
        activeTab = b.dataset.tab
        renderTabs()
        renderList()
      }))
    }

    const filters = [
      { id: 'all', label: 'सभी' },
      { id: 'pending', label: 'लंबित' },
      { id: 'public_approved', label: 'सार्वजनिक पठन स्वीकृत' },
      { id: 'magazine_approved', label: 'पत्रिका प्रकाशन स्वीकृत' },
      { id: 'rejected', label: 'अस्वीकृत' },
    ]
    document.getElementById('wr-filters').innerHTML = filterPills(filters, statusFilter, 'wr-filter')
    document.querySelectorAll('.wr-filter').forEach(b => b.addEventListener('click', () => {
      statusFilter = b.dataset.f
      renderTabs()
      renderList()
    }))
  }

  function renderList() {
    const source = activeTab === 'approval' && isSuper ? (all_writings || []) : (my_writings || [])
    const filtered = source.filter(w => {
      if (statusFilter === 'all') return true
      if (statusFilter === 'pending') return (w.for_public_viewing && w.public_status === 'pending') || (w.for_magazine && w.magazine_status === 'pending')
      if (statusFilter === 'public_approved') return w.for_public_viewing && w.public_status === 'approved'
      if (statusFilter === 'magazine_approved') return w.for_magazine && w.magazine_status === 'approved'
      if (statusFilter === 'rejected') return w.public_status === 'rejected' || w.magazine_status === 'rejected'
      return true
    })

    const listEl = document.getElementById('wr-list')
    if (!filtered.length) {
      listEl.innerHTML = `<div class="card p-10 text-center text-mute">${icon('pen', 32, 'mx-auto mb-3')}<p>यहाँ कोई रचना उपलब्ध नहीं है।</p></div>`
      return
    }

    listEl.innerHTML = filtered.map(w => {
      const preview = (w.content || '').length > 220 ? w.content.slice(0, 220) + '...' : (w.content || '')
      const canDelete = w.user_id === State.user.id || isSuper
      return `<div class="card p-5">
        <div class="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div class="flex-1 min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="badge bg-soft text-soft">${escapeHtml(w.category || 'रचना')}</span>
              <h3 class="font-display text-lg font-semibold text-main">${escapeHtml(w.title)}</h3>
            </div>
            <div class="text-xs text-mute mt-1 flex items-center gap-2 flex-wrap">
              <span>लेखक: <strong class="text-main">${escapeHtml(w.author_name)}</strong></span>
              ${w.designation || w.department ? `<span>· ${escapeHtml([w.designation, w.department].filter(Boolean).join(', '))}</span>` : ''}
              <span>· प्रस्तुत: ${fmtDateTime(w.created_at)}</span>
            </div>
            <div class="mt-3 text-sm text-main font-serif whitespace-pre-line bg-soft/60 p-3.5 rounded-xl border border-app">${escapeHtml(preview)}</div>
            <div class="mt-3 flex flex-wrap items-center gap-4 text-xs">
              <div class="flex items-center gap-1.5">
                <span class="text-soft font-medium">सार्वजनिक पठन (Public Viewing):</span>
                ${w.for_public_viewing ? writingStatusBadge(w.public_status) : `<span class="text-mute">नहीं चुना</span>`}
              </div>
              <div class="flex items-center gap-1.5">
                <span class="text-soft font-medium">पत्रिका प्रकाशन (Magazine):</span>
                ${w.for_magazine ? writingStatusBadge(w.magazine_status) : `<span class="text-mute">नहीं चुना</span>`}
              </div>
            </div>
            ${w.admin_note ? `<div class="text-xs mt-2 text-soft bg-soft rounded-lg px-3 py-1.5 flex items-center gap-1.5">${icon('message', 12)} प्रशासक टिप्पणी: ${escapeHtml(w.admin_note)}</div>` : ''}
          </div>
          <div class="flex flex-col gap-2 shrink-0 md:items-end">
            <div class="flex gap-2">
              <button onclick="readWritingModal(${w.id})" class="btn btn-ghost btn-sm">${icon('book-open', 14)} पूरी रचना पढ़ें</button>
              ${canDelete ? `<button onclick="deleteWriting(${w.id})" class="btn btn-ghost btn-sm text-red">${icon('trash', 14)}</button>` : ''}
            </div>
            ${isSuper ? `
              <div class="mt-2 p-3 rounded-xl bg-soft border border-app space-y-2 w-full md:w-auto">
                <div class="text-[11px] font-semibold text-mute uppercase tracking-wider">सुपर-एडमिन निर्णय</div>
                ${w.for_public_viewing ? `
                  <div class="flex items-center justify-between gap-2 text-xs">
                    <span class="font-medium text-main">सार्वजनिक पठन:</span>
                    <div class="flex gap-1">
                      <button onclick="decideWriting(${w.id}, 'public', 'approved')" class="btn btn-sm ${w.public_status === 'approved' ? 'btn-primary' : 'btn-ghost'}" title="सार्वजनिक पठन हेतु स्वीकार करें">${icon('check', 13)} स्वीकृत</button>
                      <button onclick="decideWriting(${w.id}, 'public', 'rejected')" class="btn btn-sm ${w.public_status === 'rejected' ? 'btn-danger' : 'btn-ghost text-red'}" title="सार्वजनिक पठन हेतु अस्वीकार करें">${icon('x', 13)} अस्वीकृत</button>
                    </div>
                  </div>
                ` : ''}
                ${w.for_magazine ? `
                  <div class="flex items-center justify-between gap-2 text-xs">
                    <span class="font-medium text-main">पत्रिका प्रकाशन:</span>
                    <div class="flex gap-1">
                      <button onclick="decideWriting(${w.id}, 'magazine', 'approved')" class="btn btn-sm ${w.magazine_status === 'approved' ? 'btn-primary' : 'btn-ghost'}" title="पत्रिका प्रकाशन हेतु स्वीकार करें">${icon('check', 13)} स्वीकृत</button>
                      <button onclick="decideWriting(${w.id}, 'magazine', 'rejected')" class="btn btn-sm ${w.magazine_status === 'rejected' ? 'btn-danger' : 'btn-ghost text-red'}" title="पत्रिका प्रकाशन हेतु अस्वीकार करें">${icon('x', 13)} अस्वीकृत</button>
                    </div>
                  </div>
                ` : ''}
              </div>
            ` : ''}
          </div>
        </div>
      </div>`
    }).join('')
  }

  renderTabs()
  renderList()
}

function openWritingForm() {
  const categories = ['कविता', 'कहानी', 'निबंध', 'लेख', 'व्यंग्य', 'संस्मरण', 'लघुकथा', 'अन्य']
  showModal(`<div class="p-6">
    <div class="flex items-center justify-between mb-4">
      <div>
        <h3 class="font-display text-xl font-semibold text-main">नई हिन्दी रचना प्रस्तुत करें</h3>
        <p class="text-xs text-soft mt-0.5">सुपर-एडमिन की स्वीकृति के पश्चात यह सार्वजनिक पुस्तक सूची पर पठन हेतु उपलब्ध होगी।</p>
      </div>
      <button onclick="closeModal()" class="text-mute hover:text-main">${icon('x', 20)}</button>
    </div>
    <form id="writing-form" class="space-y-4">
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div class="sm:col-span-2">
          <label class="text-xs font-medium text-soft">रचना का शीर्षक *</label>
          <input id="wf-title" class="input mt-1" placeholder="उदाहरण: राष्ट्रभाषा की महिमा" required />
        </div>
        <div>
          <label class="text-xs font-medium text-soft">विधा / श्रेणी *</label>
          <select id="wf-category" class="input mt-1">
            ${categories.map(c => `<option value="${c}">${c}</option>`).join('')}
          </select>
        </div>
      </div>
      <div>
        <label class="text-xs font-medium text-soft">आपकी रचना (हिन्दी में) *</label>
        <textarea id="wf-content" rows="9" class="input mt-1 font-serif leading-relaxed" placeholder="अपनी कविता, कहानी, लेख या निबंध यहाँ लिखें या पेस्ट करें..." required></textarea>
      </div>
      <div class="p-3.5 rounded-xl bg-soft border border-app space-y-2.5">
        <div class="text-xs font-semibold text-main">प्रस्तुति का उद्देश्य चुनें (एक या दोनों चुनें):</div>
        <label class="flex items-center gap-2.5 cursor-pointer text-sm text-main">
          <input type="checkbox" id="wf-public" checked class="w-4 h-4" />
          <span><strong>सार्वजनिक पठन हेतु (Public Viewing)</strong> — स्वीकृति के बाद 'सार्वजनिक पुस्तक सूची' पर सभी पाठकों के लिए उपलब्ध</span>
        </label>
        <label class="flex items-center gap-2.5 cursor-pointer text-sm text-main">
          <input type="checkbox" id="wf-magazine" class="w-4 h-4" />
          <span><strong>पत्रिका प्रकाशन हेतु (Magazine Publication)</strong> — विभागीय राजभाषा पत्रिका में प्रकाशनार्थ विचार हेतु</span>
        </label>
      </div>
      <div class="flex gap-3 pt-2">
        <button type="button" onclick="closeModal()" class="btn btn-ghost flex-1">रद्द करें</button>
        <button type="submit" id="wf-submit" class="btn btn-primary flex-1">${icon('send', 16)} रचना सबमिट करें</button>
      </div>
    </form>
  </div>`, { size: 'max-w-2xl' })

  document.getElementById('writing-form').addEventListener('submit', async (e) => {
    e.preventDefault()
    const title = document.getElementById('wf-title').value.trim()
    const category = document.getElementById('wf-category').value
    const content = document.getElementById('wf-content').value.trim()
    const for_public_viewing = document.getElementById('wf-public').checked
    const for_magazine = document.getElementById('wf-magazine').checked

    if (!for_public_viewing && !for_magazine) {
      toast('कृपया कम से कम एक विकल्प चुनें (सार्वजनिक पठन या पत्रिका प्रकाशन)', 'error')
      return
    }
    const btn = document.getElementById('wf-submit')
    btn.disabled = true
    try {
      await api('/api/writings', {
        method: 'POST',
        body: { title, category, content, for_public_viewing, for_magazine }
      })
      closeModal()
      toast('आपकी रचना सफलतापूर्वक स्वीकृति हेतु भेज दी गई है!', 'success')
      window._writingsTab = 'mine'
      navigate('mywritings')
    } catch (err) {
      toast(err.message, 'error')
      btn.disabled = false
    }
  })
}
window.openWritingForm = openWritingForm

function readWritingModal(id) {
  const list = window._cachedWritings || []
  const w = list.find(x => Number(x.id) === Number(id))
  if (!w) return
  showModal(`<div class="p-6 max-h-[85vh] overflow-y-auto">
    <div class="flex items-start justify-between gap-4 border-b border-app pb-4">
      <div>
        <div class="flex items-center gap-2 mb-1">
          <span class="badge bg-soft text-soft">${escapeHtml(w.category || 'रचना')}</span>
          ${w.magazine_status === 'approved' ? `<span class="badge badge-approved">पत्रिका हेतु चयनित</span>` : ''}
        </div>
        <h2 class="font-display text-2xl font-semibold text-main">${escapeHtml(w.title)}</h2>
        <div class="text-sm text-soft mt-1">
          रचनाकार: <strong class="text-main">${escapeHtml(w.author_name)}</strong>
          ${w.designation || w.department ? ` <span class="text-mute">(${escapeHtml([w.designation, w.department].filter(Boolean).join(', '))})</span>` : ''}
        </div>
        <div class="text-xs text-mute mt-0.5">${fmtDateTime(w.created_at)}</div>
      </div>
      <button onclick="closeModal()" class="text-mute hover:text-main">${icon('x', 20)}</button>
    </div>
    <div class="py-5 font-serif text-base leading-relaxed text-main whitespace-pre-line">${escapeHtml(w.content)}</div>
    <div class="border-t border-app pt-4 flex justify-end">
      <button onclick="closeModal()" class="btn btn-ghost">बंद करें</button>
    </div>
  </div>`, { size: 'max-w-2xl' })
}
window.readWritingModal = readWritingModal

async function decideWriting(id, target, decision) {
  const targetLabel = target === 'public' ? 'सार्वजनिक पठन' : 'पत्रिका प्रकाशन'
  const decLabel = decision === 'approved' ? 'स्वीकृत' : 'अस्वीकृत'
  try {
    await api('/api/writings/' + id + '/decision', {
      method: 'POST',
      body: { target, decision }
    })
    toast(`${targetLabel} हेतु रचना ${decLabel} की गई`, decision === 'approved' ? 'success' : 'info')
    window._writingsTab = 'approval'
    navigate('mywritings')
  } catch (e) {
    toast(e.message, 'error')
  }
}
window.decideWriting = decideWriting

async function deleteWriting(id) {
  if (!confirm('क्या आप इस रचना को हटाना चाहते हैं?')) return
  try {
    await api('/api/writings/' + id, { method: 'DELETE' })
    toast('रचना हटाई गई', 'info')
    navigate('mywritings')
  } catch (e) {
    toast(e.message, 'error')
  }
}
window.deleteWriting = deleteWriting

