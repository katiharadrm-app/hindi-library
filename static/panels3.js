// ============================================================
// पैनल ३ — पुस्तकालय प्रबंधन (Settings), थोक आयात, आवरण निष्कर्षण
// ============================================================

// pdf.js worker
if (window.pdfjsLib) {
  try { pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js' } catch (e) {}
}

// ---------- Library management (shown inside Settings) ----------
async function renderLibrarySettings(container) {
  if (!can('libraries.view')) return
  let libs = []
  try { libs = (await api('/api/libraries')).libraries } catch (e) { return }
  const manage = can('libraries.manage')
  container.innerHTML = `
    <div class="flex items-center justify-between mb-3">
      <div><h3 class="font-semibold text-main flex items-center gap-2">${icon('building', 18)} पुस्तकालय प्रबंधन</h3>
        <p class="text-xs text-soft mt-0.5">एकाधिक पुस्तकालय जोड़ें व प्रबंधित करें</p></div>
      ${manage ? `<button onclick="libraryForm()" class="btn btn-primary btn-sm">${icon('plus', 15)} पुस्तकालय जोड़ें</button>` : ''}
    </div>
    <div class="space-y-2">${libs.length ? libs.map((l) => `
      <div class="flex items-center gap-3 p-3 rounded-lg border border-app bg-surface2">
        <div class="w-10 h-10 rounded-lg flex items-center justify-center shrink-0" style="background:linear-gradient(135deg,var(--saffron),var(--red));color:#fff">${icon('building', 18)}</div>
        <div class="flex-1 min-w-0">
          <div class="font-medium text-main truncate">${escapeHtml(l.name)} ${l.code ? `<span class="text-xs text-mute">(${escapeHtml(l.code)})</span>` : ''}</div>
          <div class="text-xs text-mute truncate">${escapeHtml(l.location || '—')} · ${dn(l.book_count || 0)} पुस्तकें ${l.is_active ? '' : '· <span class="text-red">निष्क्रिय</span>'}</div>
        </div>
        ${manage ? `<button onclick='libraryForm(${JSON.stringify(l).replace(/'/g, "&#39;")})' class="text-soft hover:text-saffron px-2">${icon('pen', 16)}</button>
        <button onclick="deleteLibrary(${l.id})" class="text-red/70 hover:text-red px-2">${icon('trash', 16)}</button>` : ''}
      </div>`).join('') : '<p class="text-mute text-sm py-3">अभी कोई पुस्तकालय नहीं। एक जोड़ें।</p>'}</div>`
}
window.renderLibrarySettings = renderLibrarySettings

function libraryForm(lib) {
  const isEdit = !!lib
  lib = lib || {}
  showModal(`<div class="p-6">
    <h3 class="font-display text-xl font-semibold mb-4 text-main">${isEdit ? 'पुस्तकालय संपादित करें' : 'नया पुस्तकालय'}</h3>
    <form id="lib-form" class="space-y-3">
      <div><label class="text-sm font-medium text-main">नाम *</label><input id="lf-name" class="input mt-1" value="${escapeHtml(lib.name || '')}" required/></div>
      <div class="grid grid-cols-2 gap-3">
        <div><label class="text-sm font-medium text-main">कोड</label><input id="lf-code" class="input mt-1" placeholder="जैसे KTR" value="${escapeHtml(lib.code || '')}"/></div>
        <div><label class="text-sm font-medium text-main">स्थान</label><input id="lf-loc" class="input mt-1" value="${escapeHtml(lib.location || '')}"/></div>
      </div>
      <div><label class="text-sm font-medium text-main">विवरण</label><textarea id="lf-desc" rows="2" class="input mt-1">${escapeHtml(lib.description || '')}</textarea></div>
      <label class="flex items-center justify-between py-1"><span class="text-sm font-medium text-main">सक्रिय</span>
        <input id="lf-active" type="checkbox" class="w-5 h-5" ${lib.is_active === 0 ? '' : 'checked'}/></label>
      <div class="flex gap-3 pt-2"><button type="button" onclick="closeModal()" class="btn btn-ghost flex-1">रद्द करें</button>
      <button type="submit" class="btn btn-primary flex-1">${isEdit ? 'सहेजें' : 'जोड़ें'}</button></div>
    </form></div>`, { size: 'max-w-lg' })
  document.getElementById('lib-form').addEventListener('submit', async (e) => {
    e.preventDefault()
    const payload = {
      name: document.getElementById('lf-name').value.trim(),
      code: document.getElementById('lf-code').value.trim(),
      location: document.getElementById('lf-loc').value.trim(),
      description: document.getElementById('lf-desc').value.trim(),
      is_active: document.getElementById('lf-active').checked,
    }
    try {
      if (isEdit) await api('/api/libraries/' + lib.id, { method: 'PUT', body: payload })
      else await api('/api/libraries', { method: 'POST', body: payload })
      closeModal(); toast('पुस्तकालय ' + (isEdit ? 'अद्यतन किया गया' : 'जोड़ा गया')); navigate('settings')
    } catch (err) { toast(err.message, 'error') }
  })
}
window.libraryForm = libraryForm

async function deleteLibrary(id) {
  if (!confirm('क्या यह पुस्तकालय हटाएँ?')) return
  try { await api('/api/libraries/' + id, { method: 'DELETE' }); toast('पुस्तकालय हटाया गया', 'info'); navigate('settings') }
  catch (e) { toast(e.message, 'error') }
}
window.deleteLibrary = deleteLibrary

// ============================================================
// थोक आयात (BULK IMPORT) — Excel / PDF / CSV
// स्तंभ शीर्षक: Serial Number, Caption, Writer, Classification, Publisher
// ============================================================

// Header aliases → normalized field name
const IMPORT_HEADER_MAP = {
  'serial number': 'serial_number', 'serial no': 'serial_number', 'serial': 'serial_number',
  'क्रम संख्या': 'serial_number', 'क्रमांक': 'serial_number', 's.no': 'serial_number', 'sno': 'serial_number', 'sr no': 'serial_number', 'sr. no.': 'serial_number',
  'क्र.सं.': 'serial_number', 'क्र. सं.': 'serial_number', 'क्र सं': 'serial_number', 'क्र.सं': 'serial_number', 'क्र॰सं॰': 'serial_number', 'क्र.': 'serial_number',
  'sl.no.': 'serial_number', 'sl no': 'serial_number', 'sl. no.': 'serial_number', 'sl.': 'serial_number', 'sl': 'serial_number', 'id': 'serial_number',
  'caption': 'title', 'title': 'title', 'book name': 'title', 'name': 'title', 'शीर्षक': 'title', 'नाम': 'title', 'पुस्तक': 'title', 'पुस्तक का नाम': 'title',
  'writer': 'author', 'author': 'author', 'लेखक': 'author', 'रचनाकार': 'author',
  'classification': 'category', 'category': 'category', 'class': 'category', 'श्रेणी': 'category', 'वर्गीकरण': 'category', 'विषय': 'category',
  'publisher': 'publisher', 'प्रकाशक': 'publisher', 'प्रकाशन': 'publisher',
}
function normHeader(h) {
  if (h == null) return null
  const k = String(h).trim().toLowerCase().replace(/\s+/g, ' ')
  if (IMPORT_HEADER_MAP[k]) return IMPORT_HEADER_MAP[k]
  if (k.includes('शीर्षक') || k.includes('title') || k.includes('caption') || k.includes('पुस्तक')) return 'title'
  if (k.includes('लेखक') || k.includes('author') || k.includes('writer') || k.includes('रचनाकार')) return 'author'
  if (k.includes('श्रेणी') || k.includes('category') || k.includes('class') || k.includes('वर्गीकरण') || k.includes('विषय')) return 'category'
  if (k.includes('प्रकाशक') || k.includes('publisher') || k.includes('प्रकाशन')) return 'publisher'
  if (k.includes('क्र.') || k.includes('क्रमांक') || k.includes('serial') || k.includes('s.no') || k.includes('sl.')) return 'serial_number'
  return null
}

// Convert a 2D array-of-rows (first row = header) into normalized objects
function rowsFromMatrix(matrix) {
  if (!matrix || !matrix.length) return { rows: [], headerFields: [] }
  // Scan up to 30 rows to detect header row
  let hIdx = -1, maxMatched = 0, bestHeader = []
  for (let r = 0; r < Math.min(matrix.length, 30); r++) {
    const row = matrix[r] || []
    if (row.every((x) => String(x || '').trim() === '')) continue
    const cand = row.map(normHeader)
    const cnt = cand.filter(Boolean).length
    if (cnt > maxMatched) { maxMatched = cnt; hIdx = r; bestHeader = cand }
  }
  if (hIdx === -1 || maxMatched === 0) return { rows: [], headerFields: [] }
  const headerFields = bestHeader.filter(Boolean)
  const out = []
  for (let i = hIdx + 1; i < matrix.length; i++) {
    const raw = matrix[i] || []
    if (raw.every((x) => String(x || '').trim() === '')) continue
    const obj = {}
    bestHeader.forEach((f, ci) => { if (f) obj[f] = String(raw[ci] == null ? '' : raw[ci]).trim() })
    if ((obj.title && obj.title.trim()) || (obj.author && obj.author.trim()) || (obj.serial_number && obj.serial_number.trim())) out.push(obj)
  }
  return { rows: out, headerFields }
}

// --- Excel (.xlsx/.xls) via SheetJS ---
async function parseExcel(file) {
  const buf = await file.arrayBuffer()
  const wb = XLSX.read(buf, { type: 'array' })
  const ws = wb.Sheets[wb.SheetNames[0]]
  const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', blankrows: false })
  return rowsFromMatrix(matrix)
}

// --- CSV ---
function parseCSVText(text) {
  const rows = []
  let cur = [], field = '', inQ = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inQ) {
      if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++ } else inQ = false }
      else field += ch
    } else {
      if (ch === '"') inQ = true
      else if (ch === ',') { cur.push(field); field = '' }
      else if (ch === '\n') { cur.push(field); rows.push(cur); cur = []; field = '' }
      else if (ch === '\r') { /* skip */ }
      else field += ch
    }
  }
  if (field !== '' || cur.length) { cur.push(field); rows.push(cur) }
  return rowsFromMatrix(rows)
}
async function parseCSV(file) { return parseCSVText(await file.text()) }

// --- PDF via pdf.js: extract text rows + render cover(page1)/back(lastpage) thumbnails ---
async function renderPdfPageToDataURL(page, maxW) {
  const vp0 = page.getViewport({ scale: 1 })
  const scale = Math.min(maxW / vp0.width, 1.5)
  const vp = page.getViewport({ scale })
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(vp.width); canvas.height = Math.round(vp.height)
  const ctx = canvas.getContext('2d')
  await page.render({ canvasContext: ctx, viewport: vp }).promise
  return canvas.toDataURL('image/jpeg', 0.7)
}
async function parsePDF(file, opts) {
  opts = opts || {}
  const buf = await file.arrayBuffer()
  const pdf = await pdfjsLib.getDocument({ data: buf }).promise
  // Reconstruct a text matrix from the whole document, grouping by line (y position)
  const allLines = []
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p)
    const tc = await page.getTextContent()
    const lineMap = new Map()
    for (const item of tc.items) {
      const y = Math.round(item.transform[5])
      const x = item.transform[4]
      if (!lineMap.has(y)) lineMap.set(y, [])
      lineMap.get(y).push({ x, s: item.str })
    }
    const ys = [...lineMap.keys()].sort((a, b) => b - a)
    for (const y of ys) {
      const parts = lineMap.get(y).sort((a, b) => a.x - b.x).map((o) => o.s)
      const line = parts.join('\t').replace(/\t+/g, '\t').trim()
      if (line) allLines.push(line)
    }
  }
  // Split each line on tabs / 2+ spaces into cells
  const matrix = allLines.map((l) => l.split(/\t|\s{2,}/).map((c) => c.trim()).filter((c, i, arr) => !(c === '' && arr.length > 1)))
  const parsed = rowsFromMatrix(matrix)

  // Cover / back thumbnails from first & last rendered page
  let cover = null, back = null
  try {
    cover = await renderPdfPageToDataURL(await pdf.getPage(1), 360)
    if (pdf.numPages > 1) back = await renderPdfPageToDataURL(await pdf.getPage(pdf.numPages), 360)
  } catch (e) {}
  // Apply the same cover/back to every imported book (best-effort extraction)
  if (opts.applyCovers && (cover || back)) {
    parsed.rows.forEach((r) => { if (cover) r.cover_image = cover; if (back) r.back_image = back })
  }
  parsed._cover = cover; parsed._back = back
  return parsed
}

async function parseImportFile(file, opts) {
  const name = (file.name || '').toLowerCase()
  if (name.endsWith('.xlsx') || name.endsWith('.xls')) return await parseExcel(file)
  if (name.endsWith('.csv')) return await parseCSV(file)
  if (name.endsWith('.pdf')) return await parsePDF(file, opts)
  // fallback: try excel then csv
  try { return await parseExcel(file) } catch (e) { return await parseCSV(file) }
}

// Import modal
async function importBooks() {
  if (!can('books.manage')) { toast('अनुमति नहीं', 'error'); return }
  let libs = []
  try { libs = (await api('/api/libraries')).libraries } catch (e) {}
  if (!libs.length) {
    showModal(`<div class="p-6 text-center">
      <div class="text-main font-medium mb-2">${icon('library', 22)} कोई पुस्तकालय नहीं</div>
      <p class="text-sm text-soft mb-4">थोक आयात से पहले कम से कम एक पुस्तकालय बनाना आवश्यक है। कृपया सेटिंग्स में पुस्तकालय जोड़ें।</p>
      <button type="button" onclick="closeModal()" class="btn btn-primary">ठीक है</button>
    </div>`, { size: 'max-w-md' })
    return
  }
  const libOpts = ['<option value="">— पुस्तकालय चुनें —</option>']
    .concat(libs.map((l) => `<option value="${l.id}">${escapeHtml(l.name)}${l.code ? ' (' + escapeHtml(l.code) + ')' : ''}</option>`)).join('')

  showModal(`<div class="p-6">
    <h3 class="font-display text-xl font-semibold mb-1 text-main flex items-center gap-2">${icon('upload', 20)} पुस्तकों का थोक आयात</h3>
    <p class="text-xs text-soft mb-4">Excel (.xlsx), CSV या PDF फ़ाइल अपलोड करें। शीर्षक पंक्ति में स्तंभ हों: <b>Serial Number, Caption, Writer, Classification, Publisher</b>। प्रत्येक पुस्तक की प्रतियाँ स्वतः 1 होंगी।</p>
    <div class="space-y-3">
      <div class="p-3 rounded-xl border-2 border-app" style="border-color:var(--saffron);background:rgba(230,126,34,0.06)">
        <label class="text-sm font-semibold text-main flex items-center gap-1">${icon('library', 15)} चरण 1: पुस्तकालय चुनें *</label>
        <p class="text-xs text-mute mt-0.5 mb-2">पुस्तकें किस पुस्तकालय में जोड़नी हैं, पहले वह चुनें।</p>
        <select id="imp-lib" class="input" required>${libOpts}</select>
      </div>
      <div id="imp-step2" class="space-y-3 opacity-40 pointer-events-none">
        <div class="text-sm font-semibold text-main flex items-center gap-1">${icon('upload', 15)} चरण 2: फ़ाइल अपलोड करें</div>
        <div class="grid grid-cols-1 gap-3">
          <div><label class="text-sm font-medium text-main">आवरण रंग</label>
            <select id="imp-grad" class="input mt-1">${GRADIENT_KEYS.map((g) => `<option value="${g}" ${g === 'sahitya' ? 'selected' : ''}>${GRADIENT_LABELS[g]}</option>`).join('')}</select></div>
        </div>
        <label class="flex items-center gap-2 py-1 cursor-pointer"><input id="imp-covers" type="checkbox" checked class="w-5 h-5"/>
          <span class="text-sm text-main">PDF से आवरण व पिछला पृष्ठ स्वतः निकालें</span></label>
        <label class="block border-2 border-dashed border-app rounded-xl p-6 text-center cursor-pointer hover:border-saffron transition" id="imp-drop">
          <input id="imp-file" type="file" accept=".xlsx,.xls,.csv,.pdf" class="hidden"/>
          <div class="text-soft flex flex-col items-center gap-2">${icon('file-spreadsheet', 32)}
            <span class="text-sm">फ़ाइल चुनने के लिए क्लिक करें</span>
            <span class="text-xs text-mute">.xlsx · .csv · .pdf</span></div>
        </label>
        <div id="imp-status" class="text-sm text-soft hidden"></div>
        <div id="imp-preview" class="hidden"></div>
      </div>
    </div>
    <div class="flex gap-3 pt-4"><button type="button" onclick="closeModal()" class="btn btn-ghost flex-1">रद्द करें</button>
      <button type="button" id="imp-submit" class="btn btn-primary flex-1" disabled>${icon('upload', 15)} <span>आयात करें</span></button></div>
  </div>`, { size: 'max-w-3xl' })

  // Step 1 → Step 2 gating: file area unlocks only after a library is chosen.
  const libSelect = document.getElementById('imp-lib')
  const step2 = document.getElementById('imp-step2')
  libSelect.addEventListener('change', () => {
    const chosen = !!libSelect.value
    step2.classList.toggle('opacity-40', !chosen)
    step2.classList.toggle('pointer-events-none', !chosen)
    if (!chosen) { submitBtn.disabled = true }
    else if (parsed && parsed.rows && parsed.rows.length) { submitBtn.disabled = false }
  })

  let parsed = null
  const fileInput = document.getElementById('imp-file')
  const drop = document.getElementById('imp-drop')
  const status = document.getElementById('imp-status')
  const preview = document.getElementById('imp-preview')
  const submitBtn = document.getElementById('imp-submit')

  drop.addEventListener('click', () => fileInput.click())
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('border-saffron') })
  drop.addEventListener('dragleave', () => drop.classList.remove('border-saffron'))
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('border-saffron'); if (e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]) })
  fileInput.addEventListener('change', () => { if (fileInput.files[0]) handleFile(fileInput.files[0]) })

  async function handleFile(file) {
    if (!document.getElementById('imp-lib').value) { toast('कृपया पहले पुस्तकालय चुनें', 'error'); return }
    submitBtn.disabled = true
    status.classList.remove('hidden')
    status.innerHTML = `${icon('spinner', 15)} <span class="align-middle">"${escapeHtml(file.name)}" पढ़ी जा रही है…</span>`
    preview.classList.add('hidden')
    try {
      const applyCovers = document.getElementById('imp-covers').checked
      parsed = await parseImportFile(file, { applyCovers })
      if (!parsed.rows.length) {
        status.innerHTML = `<span class="text-red">कोई मान्य पंक्ति नहीं मिली। सुनिश्चित करें कि शीर्षक पंक्ति में सही स्तंभ नाम हों।</span>`
        return
      }
      status.classList.add('hidden')
      renderPreview(file)
      submitBtn.disabled = false
    } catch (e) {
      status.innerHTML = `<span class="text-red">फ़ाइल पढ़ने में त्रुटि: ${escapeHtml(e.message || String(e))}</span>`
    }
  }

  function renderPreview(file) {
    const rows = parsed.rows
    const show = rows.slice(0, 8)
    const thumb = (parsed._cover || parsed._back) ? `
      <div class="flex items-center gap-3 mb-3 p-2 rounded-lg bg-surface2 border border-app">
        <span class="text-xs text-soft">निकाले गए पृष्ठ:</span>
        ${parsed._cover ? `<div class="text-center"><img src="${parsed._cover}" class="h-16 rounded border border-app"/><div class="text-[10px] text-mute mt-0.5">आवरण</div></div>` : ''}
        ${parsed._back ? `<div class="text-center"><img src="${parsed._back}" class="h-16 rounded border border-app"/><div class="text-[10px] text-mute mt-0.5">पिछला</div></div>` : ''}
      </div>` : ''
    preview.classList.remove('hidden')
    preview.innerHTML = `
      <div class="text-sm text-main mb-2 flex items-center gap-2">${icon('check-circle', 16, 'text-teal')} <b>${dn(rows.length)}</b> पुस्तकें मिलीं ${rows.length > 8 ? `<span class="text-mute text-xs">(पहली 8 दिखाई जा रही हैं)</span>` : ''}</div>
      ${thumb}
      <div class="border border-app rounded-lg overflow-auto max-h-64">
        <table class="w-full text-xs"><thead><tr class="text-left text-mute border-b border-app bg-surface2 sticky top-0">
          <th class="p-2 font-medium">क्रम सं.</th><th class="p-2 font-medium">शीर्षक</th><th class="p-2 font-medium">लेखक</th><th class="p-2 font-medium">श्रेणी</th><th class="p-2 font-medium">प्रकाशक</th></tr></thead>
        <tbody>${show.map((r) => `<tr class="border-b border-app">
          <td class="p-2 text-mute">${escapeHtml(r.serial_number || '—')}</td>
          <td class="p-2 text-main font-serif">${escapeHtml(r.title || '—')}</td>
          <td class="p-2 text-soft">${escapeHtml(r.author || '—')}</td>
          <td class="p-2 text-soft">${escapeHtml(r.category || '—')}</td>
          <td class="p-2 text-soft">${escapeHtml(r.publisher || '—')}</td></tr>`).join('')}</tbody></table>
      </div>`
  }

  submitBtn.addEventListener('click', async () => {
    if (!parsed || !parsed.rows.length) return
    const libVal = document.getElementById('imp-lib').value
    if (!libVal) { toast('कृपया पहले पुस्तकालय चुनें', 'error'); return }
    submitBtn.disabled = true
    submitBtn.innerHTML = `${icon('spinner', 15)} <span class="align-middle">आयात हो रहा है…</span>`
    try {
      const res = await api('/api/books/import', {
        method: 'POST',
        body: {
          library_id: libVal,
          cover_gradient: document.getElementById('imp-grad').value,
          rows: parsed.rows,
        },
      })
      closeModal()
      let msg = `${res.imported} पुस्तकें आयात की गईं`
      if (res.failed) msg += `, ${res.failed} विफल`
      toast(msg, res.failed ? 'info' : 'success')
      if (res.failed && res.errors && res.errors.length) {
        console.warn('आयात त्रुटियाँ:', res.errors)
      }
      // Remember the last import so the Book Management panel can offer an "Undo".
      if (res.imported && res.importedIds && res.importedIds.length) {
        window._lastImport = { ids: res.importedIds, count: res.imported, at: Date.now() }
        try { localStorage.setItem('kmhp_last_import', JSON.stringify(window._lastImport)) } catch(err){}
      }
      navigate('managebooks')
    } catch (e) {
      submitBtn.disabled = false
      submitBtn.innerHTML = `${icon('upload', 15)} <span>आयात करें</span>`
      toast(e.message, 'error')
    }
  })
}
window.importBooks = importBooks

// Undo the most recent import: delete exactly the books that were just added.
async function undoImport() {
  let last = window._lastImport
  if (!last) {
    try {
      const s = localStorage.getItem('kmhp_last_import')
      if (s) last = JSON.parse(s)
    } catch(err){}
  }
  if (!last || !last.ids || !last.ids.length) { toast('पूर्ववत करने हेतु कोई हालिया आयात नहीं', 'info'); return }
  if (!confirm(`पिछले आयात की ${last.count} पुस्तकें हटाएँ (आयात पूर्ववत करें)?`)) return
  try {
    const res = await api('/api/books/bulk-delete', { method: 'POST', body: { ids: last.ids } })
    window._lastImport = null
    try { localStorage.removeItem('kmhp_last_import') } catch(err){}
    toast(`आयात पूर्ववत: ${res.deleted} पुस्तकें हटाई गईं`, 'info')
    navigate('managebooks')
  } catch (e) { toast(e.message, 'error') }
}
window.undoImport = undoImport

// ============================================================
// पुस्तक छवि प्रबंधन — आवरण / पिछला आवरण / प्रस्तावना
// Manage a single book's front cover, back cover and preface images.
// Two ways to obtain each image: (1) search the internet automatically
// (via /api/books/cover-search + /api/books/fetch-image) and (2) manual
// file upload (FileReader → data URL). Saved via PUT /api/books/:id/images.
// ============================================================
async function manageBookImages(book) {
  // Local working copy of the three image slots. undefined = keep as-is,
  // '' = clear, string = new data URL to store.
  const slots = {
    cover_image: book.cover_image || '',
    back_image: book.back_image || '',
    preface_image: book.preface_image || '',
  }
  const META = [
    { key: 'cover_image', label: 'मुख्य आवरण (Front Cover)', search: true },
    { key: 'back_image', label: 'पिछला आवरण (Back Cover)', search: true },
    { key: 'preface_image', label: 'प्रस्तावना (Preface)', search: true },
  ]

  function slotHtml(m) {
    const val = slots[m.key]
    const preview = val
      ? `<img src="${val}" class="w-full h-full object-cover" alt="${escapeHtml(m.label)}"/>`
      : `<div class="w-full h-full flex items-center justify-center text-mute text-xs text-center p-2">कोई छवि नहीं</div>`
    return `<div class="rounded-xl border border-app p-3 bg-soft">
      <div class="text-sm font-medium text-main mb-2">${m.label}</div>
      <div class="flex gap-3">
        <div class="shrink-0 rounded-lg overflow-hidden border border-app bg-app" style="width:84px;height:112px" id="bimg-preview-${m.key}">${preview}</div>
        <div class="flex-1 flex flex-col gap-2">
          ${m.search ? `<button type="button" data-search="${m.key}" class="btn btn-ghost btn-sm justify-start">${icon('globe', 15)} इंटरनेट से खोजें</button>` : ''}
          <label class="btn btn-ghost btn-sm justify-start cursor-pointer">${icon('upload', 15)} फ़ाइल अपलोड करें
            <input type="file" accept="image/*" data-upload="${m.key}" class="hidden"/></label>
          <button type="button" data-clear="${m.key}" class="btn btn-ghost btn-sm justify-start ${val ? '' : 'hidden'}" style="color:var(--red)">${icon('trash', 15)} हटाएँ</button>
        </div>
      </div>
    </div>`
  }

  showModal(`<div class="p-6">
    <h3 class="font-display text-xl font-semibold mb-1 text-main">छवियाँ प्रबंधित करें</h3>
    <p class="text-soft text-sm mb-4 font-serif">${escapeHtml(book.title || '')}${book.author ? ' — ' + escapeHtml(book.author) : ''}</p>
    <div id="bimg-slots" class="space-y-3">${META.map(slotHtml).join('')}</div>
    <div id="bimg-searchbox" class="mt-3"></div>
    <div class="flex gap-3 pt-4">
      <button type="button" onclick="closeModal()" class="btn btn-ghost flex-1">रद्द करें</button>
      <button type="button" id="bimg-save" class="btn btn-primary flex-1">${icon('save', 16)} सहेजें</button>
    </div>
  </div>`, { size: 'max-w-lg', persist: true })

  function refreshSlot(key) {
    const box = document.querySelector(`#bimg-preview-${key}`)
    if (box) box.innerHTML = slots[key]
      ? `<img src="${slots[key]}" class="w-full h-full object-cover"/>`
      : `<div class="w-full h-full flex items-center justify-center text-mute text-xs text-center p-2">कोई छवि नहीं</div>`
    const clr = document.querySelector(`[data-clear="${key}"]`)
    if (clr) clr.classList.toggle('hidden', !slots[key])
  }

  // Manual upload handlers (FileReader → data URL)
  document.querySelectorAll('[data-upload]').forEach((inp) => inp.addEventListener('change', (e) => {
    const key = inp.dataset.upload
    const file = e.target.files && e.target.files[0]
    if (!file) return
    if (!file.type.startsWith('image/')) { toast('कृपया एक छवि फ़ाइल चुनें', 'error'); return }
    if (file.size > 2_500_000) { toast('छवि बहुत बड़ी है (2.5MB सीमा)', 'error'); return }
    const reader = new FileReader()
    reader.onload = () => { slots[key] = reader.result; refreshSlot(key); toast('छवि तैयार — सहेजना न भूलें', 'info') }
    reader.readAsDataURL(file)
  }))

  // Clear handlers
  document.querySelectorAll('[data-clear]').forEach((btn) => btn.addEventListener('click', () => {
    const key = btn.dataset.clear
    slots[key] = ''
    refreshSlot(key)
  }))

  // Internet search handlers (cover slot only)
  document.querySelectorAll('[data-search]').forEach((btn) => btn.addEventListener('click', () => {
    openCoverSearch(btn.dataset.search)
  }))

  async function openCoverSearch(targetKey) {
    const box = document.getElementById('bimg-searchbox')
    box.innerHTML = `<div class="rounded-xl border border-app p-3 bg-app">
      <div class="flex gap-2 mb-2">
        <input id="cs-title" class="input flex-1" placeholder="शीर्षक" value="${escapeHtml(book.title || '')}"/>
        <input id="cs-author" class="input flex-1" placeholder="लेखक" value="${escapeHtml(book.author || '')}"/>
        <button type="button" id="cs-go" class="btn btn-primary btn-sm whitespace-nowrap">${icon('search', 15)} खोजें</button>
      </div>
      <div id="cs-results" class="text-sm text-mute">शीर्षक/लेखक से इंटरनेट पर आवरण खोजें।</div>
    </div>`
    const doSearch = async () => {
      const t = document.getElementById('cs-title').value.trim()
      const a = document.getElementById('cs-author').value.trim()
      const rc = document.getElementById('cs-results')
      if (!t) { rc.innerHTML = '<span style="color:var(--red)">शीर्षक आवश्यक है</span>'; return }
      rc.innerHTML = `<div class="flex items-center gap-2 text-soft">${icon('spinner', 16, 'animate-spin')} खोज रहे हैं…</div>`
      try {
        const { results } = await api(`/api/books/cover-search?title=${encodeURIComponent(t)}&author=${encodeURIComponent(a)}`)
        if (!results || !results.length) { rc.innerHTML = '<span class="text-mute">कोई आवरण नहीं मिला। कृपया स्वयं अपलोड करें।</span>'; return }
        rc.innerHTML = `<div class="grid grid-cols-4 sm:grid-cols-6 gap-2">${results.map((r, i) => `
          <button type="button" data-pick="${i}" class="rounded-lg overflow-hidden border-2 border-transparent hover:border-saffron" style="aspect-ratio:3/4" title="${escapeHtml(r.source)}">
            <img src="${r.thumbnail}" loading="lazy" class="w-full h-full object-cover" onerror="this.parentElement.style.display='none'"/>
          </button>`).join('')}</div>`
        rc.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', async () => {
          const r = results[parseInt(b.dataset.pick)]
          b.innerHTML = `<div class="w-full h-full flex items-center justify-center">${icon('spinner', 18, 'animate-spin')}</div>`
          try {
            const { dataUrl } = await api(`/api/books/fetch-image?url=${encodeURIComponent(r.url)}`)
            slots[targetKey] = dataUrl
            refreshSlot(targetKey)
            toast('आवरण चुना गया — सहेजना न भूलें', 'info')
            box.innerHTML = ''
          } catch (e) { toast(e.message, 'error'); doSearch() }
        }))
      } catch (e) { rc.innerHTML = `<span style="color:var(--red)">${escapeHtml(e.message)}</span>` }
    }
    document.getElementById('cs-go').addEventListener('click', doSearch)
    document.getElementById('cs-title').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); doSearch() } })
    doSearch()
  }

  // Save: send only changed slots. undefined = keep, '' = clear, value = set.
  document.getElementById('bimg-save').addEventListener('click', async () => {
    const payload = {}
    for (const m of META) {
      const orig = book[m.key] || ''
      if (slots[m.key] !== orig) payload[m.key] = slots[m.key] // '' clears, dataURL sets
    }
    if (!Object.keys(payload).length) { closeModal(); toast('कोई परिवर्तन नहीं', 'info'); return }
    const btn = document.getElementById('bimg-save')
    btn.disabled = true; btn.innerHTML = `${icon('spinner', 16, 'animate-spin')} सहेज रहे हैं…`
    try {
      await api('/api/books/' + book.id + '/images', { method: 'PUT', body: payload })
      closeModal(); toast('छवियाँ सहेजी गईं'); navigate('managebooks')
    } catch (e) { toast(e.message, 'error'); btn.disabled = false; btn.innerHTML = `${icon('save', 16)} सहेजें` }
  })
}
window.manageBookImages = manageBookImages


