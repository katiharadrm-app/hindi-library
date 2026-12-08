// ============================================================
// सार्वजनिक / अतिथि दृश्य — सूची व पुस्तक विवरण
// ============================================================

async function renderPublic() {
  State.route = 'public'
  const app = document.getElementById('app')
  const libName = State.publicSettings.library_name || 'कटिहार मंडल हिन्दी पुस्तकालय'
  const tagline = State.publicSettings.tagline || 'ज्ञान ही शक्ति है।'

  app.innerHTML = `
  <div class="min-h-screen bg-app">
    <div class="kalash-strip"></div>
    <header class="relative overflow-hidden" style="background:linear-gradient(135deg,var(--red) 0%,var(--saffron) 100%)">
      <svg class="absolute bottom-0 left-0 w-full opacity-20" viewBox="0 0 1440 200" preserveAspectRatio="none" style="height:130px">
        <path d="M0,120 Q360,40 720,90 T1440,80 L1440,200 L0,200 Z" fill="rgba(255,255,255,0.5)"/>
        <path d="M0,160 Q360,100 720,140 T1440,130 L1440,200 L0,200 Z" fill="rgba(0,0,0,0.25)"/>
      </svg>
      <div class="relative max-w-6xl mx-auto px-6 pt-5 pb-24 text-white">
        <nav class="flex items-center justify-between mb-14">
          <div class="flex items-center gap-3">
            <div class="w-11 h-11 rounded-xl bg-white/20 backdrop-blur flex items-center justify-center">${icon('library', 24)}</div>
            <span class="font-display text-xl sm:text-2xl font-semibold">${escapeHtml(libName)}</span>
          </div>
          <div class="flex items-center gap-3">
            ${themeToggleBtn()}
            <button onclick="renderLogin()" class="btn bg-white/20 hover:bg-white/30 text-white backdrop-blur px-4 py-2 text-sm" style="box-shadow:none">${icon('login', 16)} प्रवेश करें</button>
          </div>
        </nav>
        <div class="max-w-2xl">
          <span class="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide bg-white/20 px-3 py-1 rounded-full backdrop-blur mb-4">${icon('book-open', 13)} सार्वजनिक पुस्तक सूची</span>
          <h1 class="font-display text-3xl md:text-5xl font-semibold leading-tight mb-3">अपनी अगली पसंदीदा पुस्तक खोजें।</h1>
          <p class="text-white/90 text-lg font-serif">${escapeHtml(tagline)}</p>
          <div class="mt-6 relative max-w-lg">
            <span class="absolute left-4 top-1/2 -translate-y-1/2 text-mute">${icon('search', 18)}</span>
            <input id="public-search" placeholder="शीर्षक, लेखक या श्रेणी खोजें... (English भी, जैसे premchand)" class="w-full pl-12 pr-4 py-3.5 rounded-xl text-main bg-surface shadow-lg focus:outline-none" style="color:var(--text)" />
          </div>
        </div>
      </div>
    </header>

    <style>
      @keyframes multicolorPulse {
        0% {
          background-position: 0% 50%;
          transform: scale(1);
          box-shadow: 0 0 0 0 rgba(255, 0, 85, 0.7), 0 4px 15px rgba(255, 153, 0, 0.5);
        }
        50% {
          background-position: 100% 50%;
          transform: scale(1.05);
          box-shadow: 0 0 0 8px rgba(0, 184, 148, 0), 0 6px 22px rgba(108, 92, 231, 0.75);
        }
        100% {
          background-position: 0% 50%;
          transform: scale(1);
          box-shadow: 0 0 0 0 rgba(255, 0, 85, 0), 0 4px 15px rgba(255, 0, 85, 0.5);
        }
      }
      .multicolor-pulse-tab {
        background: linear-gradient(270deg, #ff0055, #ff9900, #00b894, #2563eb, #9333ea, #ff0055);
        background-size: 400% 400%;
        color: #ffffff !important;
        font-weight: 700;
        border: 2px solid rgba(255, 255, 255, 0.85);
        border-radius: 9999px;
        padding: 0.5rem 1.15rem;
        animation: multicolorPulse 2.4s ease-in-out infinite;
        text-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
      }
      .multicolor-pulse-tab:hover {
        filter: brightness(1.1);
      }
    </style>
    <main class="max-w-6xl mx-auto px-6 -mt-10 relative z-10 pb-16">
      <div class="card p-3 mb-4 flex flex-wrap items-center justify-between gap-3">
        <div class="flex gap-2">
          <button id="pub-tab-books" class="btn btn-primary btn-sm">${icon('book', 15)} पुस्तक संग्रह</button>
          <button id="pub-tab-writings" class="btn btn-ghost btn-sm">${icon('pen', 15)} मेरी रचना (पाठकों की रचनाएँ) <span id="pub-writings-count" class="ml-1 px-1.5 py-0.5 text-[10px] rounded-full bg-soft text-main"></span></button>
        </div>
        ${State.user
          ? `<button onclick="renderDashboard();setTimeout(()=>navigate('mywritings'),50)" class="btn btn-sm multicolor-pulse-tab">${icon('plus', 15)} अपनी रचनाएं सबमिट करें</button>`
          : `<button onclick="renderLogin()" class="btn btn-sm multicolor-pulse-tab">${icon('pen', 15)} अपनी रचनाएं भेजने हेतु लॉग इन करें</button>`}
      </div>

      <div id="pub-books-section">
        <div class="card p-4 mb-6 flex flex-col md:flex-row items-center justify-between gap-4">
          <div id="public-categories" class="flex flex-wrap gap-2"></div>
          <div class="flex flex-wrap items-center gap-3 shrink-0">
            <div class="relative min-w-[190px]"><span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-mute pointer-events-none">${icon('image', 17)}</span>
              <select id="public-cover" class="input pl-11 text-sm" title="मुख्य आवरण फ़िल्टर (Front Cover)">
                <option value="all">मुख्य आवरण: सभी</option>
                <option value="yes">मुख्य आवरण उपलब्ध</option>
                <option value="no">मुख्य आवरण नहीं</option>
              </select>
            </div>
            <div class="relative min-w-[180px]"><span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-mute pointer-events-none">${icon('sort', 17)}</span>
              <select id="public-sort" class="input pl-11 text-sm">
                <option value="latest">क्रम: नवीनतम पहले</option>
                <option value="title_asc">क्रम: शीर्षक (अ - ज्ञ)</option>
                <option value="title_desc">क्रम: शीर्षक (ज्ञ - अ)</option>
                <option value="author_asc">क्रम: लेखक (अ - ज्ञ)</option>
                <option value="pub_asc">क्रम: प्रकाशक (अ - ज्ञ)</option>
                <option value="serial_asc">क्रम: क्रमांक अनुसार</option>
              </select>
            </div>
          </div>
        </div>
        <div id="public-grid" class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5">
          <div class="col-span-full text-center py-12 text-mute">${icon('spinner', 28)}</div>
        </div>
        <div id="public-pager" class="mt-8"></div>
      </div>

      <div id="pub-writings-section" class="hidden">
        <div class="card p-5 mb-6 flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 class="font-display text-2xl font-semibold text-main">मेरी रचना — सार्वजनिक पठन</h2>
            <p class="text-sm text-soft mt-0.5">सदस्यों द्वारा रचित एवं प्रशासक द्वारा स्वीकृत मौलिक हिन्दी रचनाएँ</p>
          </div>
        </div>
        <div id="public-writings-grid" class="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div class="col-span-full text-center py-12 text-mute">${icon('spinner', 28)}</div>
        </div>
      </div>
    </main>

    <footer class="border-t border-app py-8 text-center text-sm text-mute">
      <p>${escapeHtml(libName)} · पठन की एक सार्वजनिक सूची · पुस्तक अनुरोध हेतु प्रवेश करें।</p>
    </footer>
  </div>`

  let currentCategory = 'all'
  let searchTimer = null
  let currentPage = 1
  let activePublicTab = 'books'
  const pageSize = 50

  function switchPublicTab(tab) {
    activePublicTab = tab
    const btnBooks = document.getElementById('pub-tab-books')
    const btnWritings = document.getElementById('pub-tab-writings')
    const secBooks = document.getElementById('pub-books-section')
    const secWritings = document.getElementById('pub-writings-section')
    if (tab === 'books') {
      btnBooks.className = 'btn btn-primary btn-sm'
      btnWritings.className = 'btn btn-ghost btn-sm'
      secBooks.classList.remove('hidden')
      secWritings.classList.add('hidden')
    } else {
      btnWritings.className = 'btn btn-primary btn-sm'
      btnBooks.className = 'btn btn-ghost btn-sm'
      secBooks.classList.add('hidden')
      secWritings.classList.remove('hidden')
      loadPublicWritings()
    }
  }
  document.getElementById('pub-tab-books').addEventListener('click', () => switchPublicTab('books'))
  document.getElementById('pub-tab-writings').addEventListener('click', () => switchPublicTab('writings'))

  async function loadPublicWritings() {
    const q = document.getElementById('public-search').value.trim()
    const params = new URLSearchParams()
    if (q) params.set('q', q)
    try {
      const { writings } = await api('/api/public/writings?' + params.toString())
      window._publicWritings = writings || []
      const cntEl = document.getElementById('pub-writings-count')
      if (cntEl) cntEl.textContent = dn(window._publicWritings.length)
      const wGrid = document.getElementById('public-writings-grid')
      if (!wGrid) return
      if (!window._publicWritings.length) {
        wGrid.innerHTML = `<div class="col-span-full card p-12 text-center text-mute">${icon('pen', 32, 'mx-auto mb-3')}<p>अभी कोई स्वीकृत रचना उपलब्ध नहीं है।</p></div>`
        return
      }
      wGrid.innerHTML = window._publicWritings.map((w) => {
        const snippet = (w.content || '').length > 240 ? w.content.slice(0, 240) + '...' : (w.content || '')
        return `<div onclick="showPublicWritingDetail(${w.id})" class="card p-5 cursor-pointer hover:shadow-lg transition flex flex-col justify-between">
          <div>
            <div class="flex items-center justify-between gap-2 mb-2">
              <span class="badge bg-soft text-soft">${escapeHtml(w.category || 'रचना')}</span>
              ${w.magazine_status === 'approved' ? `<span class="badge badge-approved">पत्रिका हेतु चयनित</span>` : ''}
            </div>
            <h3 class="font-display text-xl font-semibold text-main mb-1">${escapeHtml(w.title)}</h3>
            <div class="text-xs text-soft mb-3">
              रचनाकार: <strong class="text-main">${escapeHtml(w.author_name)}</strong>
              ${w.designation || w.department ? ` <span class="text-mute">· ${escapeHtml([w.designation, w.department].filter(Boolean).join(', '))}</span>` : ''}
            </div>
            <p class="text-sm text-main font-serif whitespace-pre-line bg-soft/60 p-3.5 rounded-xl border border-app leading-relaxed">${escapeHtml(snippet)}</p>
          </div>
          <div class="mt-4 pt-3 border-t border-app flex items-center justify-between text-xs">
            <span class="text-mute">${fmtDate(w.approved_at || w.created_at)}</span>
            <span class="text-primary font-semibold flex items-center gap-1">${icon('book-open', 14)} पूरी रचना पढ़ें →</span>
          </div>
        </div>`
      }).join('')
    } catch (e) {}
  }

  async function loadCategories() {
    const { categories } = await api('/api/books/categories')
    const cats = ['all', ...categories]
    document.getElementById('public-categories').innerHTML = cats.map((cat) =>
      `<button data-cat="${escapeHtml(cat)}" class="public-cat px-4 py-1.5 rounded-full text-sm font-medium transition ${cat === currentCategory ? 'text-white' : 'text-soft bg-surface2 hover:bg-soft'}" ${cat === currentCategory ? 'style="background:linear-gradient(135deg,var(--saffron),var(--red))"' : ''}>${cat === 'all' ? 'सभी पुस्तकें' : escapeHtml(cat)}</button>`
    ).join('')
    document.querySelectorAll('.public-cat').forEach((b) => b.addEventListener('click', () => { currentCategory = b.dataset.cat; currentPage = 1; loadCategories(); loadBooks() }))
  }

  async function loadBooks() {
    const q = document.getElementById('public-search').value.trim()
    const sortBy = document.getElementById('public-sort').value
    const coverEl = document.getElementById('public-cover')
    const hasCover = coverEl ? coverEl.value : 'all'
    const params = new URLSearchParams()
    if (q) params.set('q', q)
    if (currentCategory !== 'all') params.set('category', currentCategory)
    if (hasCover && hasCover !== 'all') params.set('has_cover', hasCover)
    const { books } = await api('/api/books?' + params.toString())
    const filteredBooks = hasCover === 'yes'
      ? books.filter((b) => Boolean(b.cover_image && String(b.cover_image).trim()))
      : hasCover === 'no'
        ? books.filter((b) => !(b.cover_image && String(b.cover_image).trim()))
        : books
    
    const sortedBooks = sortBooksList(filteredBooks, sortBy)
    const pageBooks = sortedBooks.slice((currentPage - 1) * pageSize, currentPage * pageSize)

    const grid = document.getElementById('public-grid')
    if (!sortedBooks.length) { grid.innerHTML = `<div class="col-span-full text-center py-16 text-mute">${icon('book-open', 32, 'mx-auto mb-3')}<p>कोई पुस्तक नहीं मिली।</p></div>`; document.getElementById('public-pager').innerHTML = ''; return }
    
    grid.innerHTML = pageBooks.map((b) => publicCard(b)).join('')
    document.querySelectorAll('[data-book-id]').forEach((el) => el.addEventListener('click', () => showBookDetail(el.dataset.bookId)))

    renderPagerUI('public-pager', sortedBooks.length, currentPage, pageSize, (newPage) => {
      currentPage = newPage
      loadBooks()
    })
  }

  function publicCard(b) {
    const avail = b.available_copies > 0
    return `<div data-book-id="${b.id}" class="fade-in cursor-pointer group card p-3 hover:shadow-lg transition">
      <div class="transition-all duration-300 group-hover:-translate-y-1.5 rounded-2xl overflow-hidden" style="transition:transform .3s">${bookCover(b)}</div>
      <div class="mt-3 px-0.5">
        <div class="text-sm font-semibold text-main truncate font-serif" title="${escapeHtml(b.title)}">${escapeHtml(b.title)}</div>
        <div class="text-xs text-soft truncate" title="${escapeHtml(b.author)}">${escapeHtml(b.author)}</div>
        <div class="text-xs text-mute truncate mt-0.5" title="प्रकाशक: ${escapeHtml(b.publisher || 'अज्ञात')}">${icon('building', 12)} ${escapeHtml(b.publisher || 'अज्ञात प्रकाशक')}</div>
        <div class="mt-1.5 flex items-center justify-between text-[11px] font-medium">
          <span class="flex items-center gap-1 ${avail ? 'text-teal' : 'text-red'}">${icon(avail ? 'check-circle' : 'x-circle', 13)} ${avail ? dn(b.available_copies) + ' उपलब्ध' : 'अनुपलब्ध'}</span>
          ${b.serial_number ? `<span class="text-[10px] text-mute font-mono">#${escapeHtml(b.serial_number)}</span>` : ''}
        </div>
      </div>
    </div>`
  }

  document.getElementById('public-search').addEventListener('input', () => {
    clearTimeout(searchTimer)
    searchTimer = setTimeout(() => {
      currentPage = 1
      if (activePublicTab === 'books') loadBooks()
      else loadPublicWritings()
    }, 300)
  })
  document.getElementById('public-cover').addEventListener('change', () => { currentPage = 1; loadBooks() })
  document.getElementById('public-sort').addEventListener('change', () => { currentPage = 1; loadBooks() })
  loadCategories(); loadBooks(); loadPublicWritings()
}
window.renderPublic = renderPublic

function showPublicWritingDetail(id) {
  const list = window._publicWritings || []
  const w = list.find((x) => Number(x.id) === Number(id))
  if (!w) return
  showModal(`
    <div class="p-6 max-h-[85vh] overflow-y-auto">
      <div class="flex items-start justify-between gap-4 border-b border-app pb-4">
        <div>
          <div class="flex items-center gap-2 mb-1">
            <span class="badge bg-soft text-soft">${escapeHtml(w.category || 'रचना')}</span>
            ${w.magazine_status === 'approved' ? `<span class="badge badge-approved">पत्रिका प्रकाशन हेतु चयनित</span>` : ''}
          </div>
          <h2 class="font-display text-2xl font-semibold text-main">${escapeHtml(w.title)}</h2>
          <div class="text-sm text-soft mt-1">
            रचनाकार: <strong class="text-main">${escapeHtml(w.author_name)}</strong>
            ${w.designation || w.department ? ` <span class="text-mute">(${escapeHtml([w.designation, w.department].filter(Boolean).join(', '))})</span>` : ''}
          </div>
          <div class="text-xs text-mute mt-0.5">${fmtDate(w.approved_at || w.created_at)}</div>
        </div>
        <button onclick="closeModal()" class="text-mute hover:text-main">${icon('x', 20)}</button>
      </div>
      <div class="py-5 font-serif text-base leading-relaxed text-main whitespace-pre-line">${escapeHtml(w.content)}</div>
      <div class="border-t border-app pt-4 flex justify-end">
        <button onclick="closeModal()" class="btn btn-ghost">बंद करें</button>
      </div>
    </div>`, { size: 'max-w-2xl' })
}
window.showPublicWritingDetail = showPublicWritingDetail

async function showBookDetail(id) {
  try {
    const { book } = await api('/api/books/' + id)
    const avail = book.available_copies > 0
    const canRequest = State.user && can('requests.create')
    showModal(`
      <div class="flex flex-col sm:flex-row">
        <div class="sm:w-48 shrink-0 p-5">${bookCover(book, { showText: false, showGenre: false })}
          ${book.back_image ? `<div class="mt-2"><img src="${book.back_image}" class="w-full rounded-lg border border-app" alt="पिछला पृष्ठ"/><div class="text-[10px] text-mute text-center mt-0.5">पिछला पृष्ठ</div></div>` : ''}
          <div class="mt-3 text-center">
            <div class="font-display text-lg font-semibold leading-tight text-main">${escapeHtml(book.title)}</div>
            <div class="text-sm text-soft">${escapeHtml(book.author)}</div>
            ${book.serial_number ? `<div class="text-[11px] text-mute mt-1">क्रम सं.: <code>${escapeHtml(book.serial_number)}</code></div>` : ''}
          </div>
        </div>
        <div class="flex-1 p-5 sm:pl-2">
          <div class="flex items-start justify-between">
            <div class="flex flex-wrap gap-2">
              <span class="badge bg-soft text-soft">${escapeHtml(book.category)}</span>
              ${book.library_name ? `<span class="badge bg-soft text-soft">${icon('building', 12)} ${escapeHtml(book.library_name)}</span>` : ''}
            </div>
            <button onclick="closeModal()" class="text-mute hover:text-main">${icon('x', 20)}</button>
          </div>
          <p class="text-sm text-soft mt-3 leading-relaxed font-serif">${escapeHtml(book.description || 'कोई विवरण उपलब्ध नहीं।')}</p>
          ${book.preface_image ? `<div class="mt-3"><div class="text-xs font-medium text-main mb-1 flex items-center gap-1">${icon('book-open', 13)} प्रस्तावना</div><img src="${book.preface_image}" class="w-full max-w-xs rounded-lg border border-app" alt="प्रस्तावना"/></div>` : ''}
          <div class="grid grid-cols-2 gap-3 mt-4 text-sm">
            ${detailRow('प्रकाशक', book.publisher)}
            ${detailRow('प्रकाशन वर्ष', book.published_year ? dn(book.published_year) : null)}
            ${detailRow('पृष्ठ', book.pages ? dn(book.pages) : null)}
            ${detailRow('भाषा', book.language)}
            ${detailRow('ISBN', book.isbn)}
            ${detailRow('रेटिंग', book.rating ? '★ ' + dn(book.rating) : null)}
          </div>
          <div class="mt-4 p-3 rounded-xl bg-soft flex items-center gap-2 text-sm font-medium ${avail ? 'text-teal' : 'text-red'}">
            ${icon(avail ? 'check-circle' : 'x-circle', 16)}
            ${avail ? dn(book.available_copies) + ' / ' + dn(book.total_copies) + ' प्रतियाँ उपलब्ध' : 'इस समय अनुपलब्ध'}
          </div>
          <div class="mt-4">
            ${canRequest
              ? `<button onclick="requestBook(${book.id})" ${!avail ? 'disabled' : ''} class="btn btn-primary w-full">${icon('hand', 18)} उधार हेतु अनुरोध करें</button>`
              : State.user
                ? `<p class="text-xs text-mute text-center">आपकी भूमिका पुस्तक अनुरोध नहीं कर सकती।</p>`
                : `<div class="text-center text-sm text-soft border border-app rounded-xl p-3 bg-soft">कृपया पुस्तक अनुरोध करने के लिए <a href="#" onclick="closeModal();renderLogin();return false" class="text-primary hover:underline font-medium">लॉग इन</a> करें।</div>`}
          </div>
        </div>
      </div>`, { size: 'max-w-2xl' })
  } catch (e) { toast(e.message, 'error') }
}
window.showBookDetail = showBookDetail

function detailRow(label, val) {
  if (!val) return ''
  return `<div><div class="text-xs text-mute">${label}</div><div class="text-main font-medium">${escapeHtml(val)}</div></div>`
}

async function requestBook(bookId) {
  showModal(`<div class="p-6">
      <h3 class="font-display text-xl font-semibold mb-1 text-main">उधार हेतु अनुरोध</h3>
      <p class="text-sm text-soft mb-4">आपका अनुरोध स्वीकृति हेतु पुस्तकालयाध्यक्ष को भेजा जाएगा।</p>
      <label class="text-sm font-medium text-main">टिप्पणी (वैकल्पिक)</label>
      <textarea id="req-note" rows="3" class="input mt-1.5" placeholder="आपको यह पुस्तक क्यों चाहिए?"></textarea>
      <div class="flex gap-3 mt-5">
        <button onclick="closeModal()" class="btn btn-ghost flex-1">रद्द करें</button>
        <button id="req-submit" class="btn btn-primary flex-1">${icon('send', 16)} भेजें</button>
      </div>
    </div>`)
  document.getElementById('req-submit').addEventListener('click', async () => {
    try {
      const note = document.getElementById('req-note').value.trim()
      await api('/api/requests', { method: 'POST', body: { book_id: bookId, note } })
      closeModal(); toast('अनुरोध भेज दिया गया! स्वीकृति की प्रतीक्षा करें।')
      if (State.route !== 'public') navigate(State.activePanel || 'catalog')
    } catch (e) { toast(e.message, 'error') }
  })
}
window.requestBook = requestBook


