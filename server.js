const express = require('express');
const cookieParser = require('cookie-parser');
const path = require('path');
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(cookieParser());

const db = new DatabaseSync(path.join(__dirname, 'library.db'));

// Static files
app.use('/static', express.static(path.join(__dirname, 'static')));

// Helper: Get user object with permissions
function getUser(userId) {
  if (!userId) return null;
  const user = db.prepare(`
    SELECT u.*, r.name as role_name, r.label as role_label, r.rank as role_rank
    FROM users u
    LEFT JOIN roles r ON u.role_id = r.id
    WHERE u.id = ?
  `).get(userId);
  if (!user) return null;
  delete user.password;

  const perms = db.prepare(`
    SELECT p.code
    FROM role_permissions rp
    JOIN permissions p ON rp.permission_id = p.id
    WHERE rp.role_id = ?
  `).all(user.role_id).map(row => row.code);

  user.permissions = perms;
  return user;
}

function hindiToRoman(str) {
  if (!str) return '';
  const map = {
    'अ':'a','आ':'a','इ':'i','ई':'i','उ':'u','ऊ':'u','ऋ':'ri','ए':'e','ऐ':'ai','ओ':'o','औ':'au','अं':'an','अः':'ah',
    'क':'k','ख':'kh','ग':'g','घ':'gh','ङ':'n','च':'ch','छ':'chh','ज':'j','झ':'jh','ञ':'n',
    'ट':'t','ठ':'th','ड':'d','ढ':'dh','ण':'n','त':'t','थ':'th','द':'d','ध':'dh','न':'n',
    'प':'p','फ':'ph','ब':'b','भ':'bh','म':'m','य':'y','र':'r','ल':'l','व':'v','श':'sh','ष':'sh','स':'s','ह':'h',
    'क्ष':'ksh','त्र':'tr','ज्ञ':'gy','ड़':'r','ढ़':'rh','क़':'q','ख़':'kh','ग़':'g','ज़':'z','फ़':'f',
    'ा':'aa','ि':'i','ी':'ii','ु':'u','ू':'uu','ृ':'ri','े':'e','ै':'ai','ो':'o','ौ':'au','ं':'n','ँ':'n','ः':'h','्':'',
    '०':'0','१':'1','२':'2','३':'3','४':'4','५':'5','६':'6','७':'7','८':'8','९':'9'
  };
  
  let out = '';
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (map[ch] !== undefined) {
      out += map[ch];
      if (ch >= '\u0915' && ch <= '\u0939') {
        const next = str[i+1];
        if (next && !(next >= '\u093e' && next <= '\u094d') && !(next >= '\u0905' && next <= '\u0914') && next !== ' ' && i !== str.length - 1 && str[i+2] !== ' ' && str[i+2] !== undefined) {
          out += 'a';
        }
      }
    } else {
      out += ch.toLowerCase();
    }
  }
  
  let v1 = out.replace(/aa/g, 'a').replace(/ii/g, 'i').replace(/uu/g, 'u').replace(/ph/g, 'f').replace(/bh/g, 'b').replace(/dh/g, 'd').replace(/th/g, 't').replace(/kh/g, 'k').replace(/gh/g, 'g').replace(/chh/g, 'ch').replace(/jh/g, 'j').replace(/sh/g, 's').replace(/v/g, 'w');
  let v2 = v1.replace(/[aeiou]/g, '');
  let v3 = out.replace(/a/g, 'aa').replace(/i/g, 'ee').replace(/u/g, 'oo');
  
  return Array.from(new Set([out, v1, v2, v3].join(' ').split(/\s+/).filter(w => w.length > 1))).join(' ');
}

// Helper: Log action
function logAction(userId, actorName, action, entity, entityId, details, ip) {
  try {
    const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
    db.prepare(`
      INSERT INTO logs (user_id, actor_name, action, entity, entity_id, details, ip, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(userId || null, actorName || 'System', action, entity || null, entityId || null, details || null, ip || '127.0.0.1', now);
  } catch (e) {
    console.error('Log error:', e);
  }
}

// Middleware: Auth check
function authMiddleware(req, res, next) {
  const sessionId = req.cookies.kmhp_session;
  if (!sessionId) {
    return res.status(401).json({ error: 'लॉगिन आवश्यक है' });
  }
  const user = getUser(sessionId);
  if (!user) {
    return res.status(401).json({ error: 'लॉगिन आवश्यक है' });
  }
  req.user = user;
  next();
}

// Middleware: Permission check
function requirePerm(perm) {
  return (req, res, next) => {
    if (!req.user || !req.user.permissions.includes(perm)) {
      return res.status(403).json({ error: 'अनुमति नहीं है' });
    }
    next();
  };
}

// ==========================================
// PUBLIC API ENDPOINTS
// ==========================================

app.get('/api/public/settings', (req, res) => {
  const rows = db.prepare(`SELECT key, value FROM settings`).all();
  const settings = {};
  rows.forEach(r => { settings[r.key] = r.value; });
  res.json({ settings });
});

app.get('/api/books/categories', (req, res) => {
  const rows = db.prepare(`SELECT DISTINCT category FROM books WHERE category IS NOT NULL AND category != '' ORDER BY category`).all();
  const categories = rows.map(r => r.category);
  res.json({ categories });
});

app.post('/api/books/merge-categories', requirePerm('books.serial'), (req, res) => {
  const { sources, target } = req.body;
  if (!sources || !sources.length || !target || !target.trim()) {
    return res.status(400).json({ error: 'अमान्य डेटा' });
  }
  
  const placeholders = sources.map(() => '?').join(',');
  const booksToUpdate = db.prepare(`SELECT id, title, author, publisher FROM books WHERE category IN (${placeholders})`).all(...sources);
  
  if (booksToUpdate.length > 0) {
    const targetCat = target.trim();
    const stmt = db.prepare(`UPDATE books SET category = ?, search_roman = ? WHERE id = ?`);
    db.exec('BEGIN TRANSACTION');
    for (const b of booksToUpdate) {
      const roman = hindiToRoman([b.title, b.author, targetCat, b.publisher].filter(Boolean).join(' '));
      stmt.run(targetCat, roman, b.id);
    }
    db.exec('COMMIT');
    logAction(req.user.id, req.user.full_name, 'categories.merge', 'books', null, `Merged categories into ${targetCat}`, req.ip);
  }
  
  res.json({ success: true, updated: booksToUpdate.length });
});

app.get('/api/books', (req, res) => {
  const { q, category } = req.query;
  let sql = `
    SELECT b.*, l.name as library_name, l.code as library_code
    FROM books b
    LEFT JOIN libraries l ON b.library_id = l.id
    WHERE 1=1
  `;
  const params = [];
  if (category && category !== 'all') {
    sql += ` AND b.category = ?`;
    params.push(category);
  }
  if (q && q.trim() !== '') {
    const tokens = q.trim().split(/\s+/).slice(0, 5);
    for (const t of tokens) {
      const term = `%${t}%`;
      const romanWords = hindiToRoman(t).split(' ');
      const romanTerm = `%${romanWords[0] || t}%`;
      const skel = t.length >= 3 ? t.replace(/[aeiou]/gi, '') : '';
      const skelTerm = skel.length >= 3 ? `%${skel}%` : term;
      sql += ` AND (b.title LIKE ? OR b.author LIKE ? OR b.search_roman LIKE ? OR b.category LIKE ? OR b.publisher LIKE ? OR b.serial_number LIKE ? OR b.search_roman LIKE ? OR b.search_roman LIKE ?)`;
      params.push(term, term, term, term, term, term, romanTerm, skelTerm);
    }
  }
  sql += ` ORDER BY b.id DESC`;
  const books = db.prepare(sql).all(...params);
  res.json({ books });
});

app.post('/api/books/rebuild-roman', requirePerm('books.manage'), (req, res) => {
  const booksToUpdate = db.prepare(`SELECT id, title, author, category, publisher FROM books WHERE search_roman IS NULL OR search_roman = '' LIMIT 500`).all();
  if (!booksToUpdate.length) return res.json({ success: true, updated: 0, message: 'सभी पुस्तकों में रोमन सर्च डेटा उपलब्ध है।' });
  
  const stmt = db.prepare(`UPDATE books SET search_roman = ? WHERE id = ?`);
  for (const b of booksToUpdate) {
    const roman = hindiToRoman([b.title, b.author, b.category, b.publisher].filter(Boolean).join(' '));
    stmt.run(roman, b.id);
  }
  res.json({ success: true, updated: booksToUpdate.length });
});

app.get('/api/books/:id', (req, res) => {
  const book = db.prepare(`
    SELECT b.*, l.name as library_name, l.code as library_code
    FROM books b
    LEFT JOIN libraries l ON b.library_id = l.id
    WHERE b.id = ?
  `).get(req.params.id);
  if (!book) return res.status(404).json({ error: 'पुस्तक नहीं मिली' });
  res.json({ book });
});

// ==========================================
// AUTH ENDPOINTS
// ==========================================

app.get('/api/auth/me', (req, res) => {
  const sessionId = req.cookies.kmhp_session;
  if (!sessionId) return res.status(401).json({ error: 'लॉगिन आवश्यक है' });
  const user = getUser(sessionId);
  if (!user) return res.status(401).json({ error: 'लॉगिन आवश्यक है' });
  res.json({ user });
});

app.post('/api/auth/login', (req, res) => {
  const { identifier, password } = req.body;
  if (!identifier || !password) {
    return res.status(400).json({ error: 'ईमेल और पासवर्ड आवश्यक हैं' });
  }
  const user = db.prepare(`SELECT * FROM users WHERE (email = ? OR username = ?) AND password = ?`).get(identifier, identifier, password);
  if (!user) {
    return res.status(401).json({ error: 'अमान्य ईमेल या पासवर्ड' });
  }
  if (user.status !== 'active') {
    return res.status(403).json({ error: 'खाता निष्क्रिय है' });
  }
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
  db.prepare(`UPDATE users SET last_login_at = ? WHERE id = ?`).run(now, user.id);
  logAction(user.id, user.full_name, 'auth.login', 'session', null, 'User logged in', req.ip);

  res.cookie('kmhp_session', user.id, { maxAge: 7 * 24 * 3600 * 1000, httpOnly: true });
  res.json({ message: 'सफलतापूर्वक लॉगिन किया गया' });
});

app.post('/api/auth/register', (req, res) => {
  const { full_name, username, department, email, password, phone, hrms_id, designation, posting_place, supervisor } = req.body;
  if (!full_name || !username || !email || !password || !department || !phone || !hrms_id || !designation || !posting_place || !supervisor) {
    return res.status(400).json({ error: 'सभी आवश्यक विवरण भरें' });
  }
  if (!/^[A-Za-z]{6}$/.test(hrms_id)) return res.status(400).json({ error: 'HRMS ID केवल ६ अंग्रेज़ी अक्षर होने चाहिए' });
  if (!/^\\d{10}$/.test(phone)) return res.status(400).json({ error: 'फ़ोन नंबर १० अंकों का होना चाहिए' });

  const existing = db.prepare(`SELECT id FROM users WHERE email = ? OR username = ?`).get(email, username);
  if (existing) {
    return res.status(400).json({ error: 'ईमेल या उपयोगकर्ता नाम पहले से मौजूद है' });
  }
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const colors = ['#C41E3A', '#2E8B7A', '#FF9933', '#8B5E34', '#6d28d9', '#2563eb'];
  const color = colors[Math.floor(Math.random() * colors.length)];

  const result = db.prepare(`
    INSERT INTO users (email, username, password, full_name, role_id, department, phone, hrms_id, designation, posting_place, supervisor, avatar_color, status, created_at, last_login_at)
    VALUES (?, ?, ?, ?, 3, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)
  `).run(email, username, password, full_name, department, phone, hrms_id.toUpperCase(), designation, posting_place, supervisor, color, now, now);

  const newId = result.lastInsertRowid;
  logAction(newId, full_name, 'auth.register', 'user', newId, 'New account registered', req.ip);

  res.cookie('kmhp_session', newId, { maxAge: 7 * 24 * 3600 * 1000, httpOnly: true });
  res.json({ user: getUser(newId) });
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie('kmhp_session');
  res.json({ message: 'लॉगआउट सफल' });
});

// ==========================================
// PROTECTED API ENDPOINTS
// ==========================================

app.use('/api', authMiddleware);

// Request management
app.get('/api/requests', (req, res) => {
  const { status } = req.query;
  let sql = `
    SELECT r.*, b.title as book_title, b.author as book_author, b.cover_gradient, b.serial_number,
           u.full_name as user_name, u.username as user_username, u.email as user_email, u.department as user_dept
    FROM requests r
    JOIN books b ON r.book_id = b.id
    JOIN users u ON r.user_id = u.id
    WHERE 1=1
  `;
  const params = [];
  if (status && status !== 'all') {
    sql += ` AND r.status = ?`;
    params.push(status);
  } else if (!req.user.permissions.includes('requests.view')) {
    // Regular employees only see their own requests
    sql += ` AND r.user_id = ?`;
    params.push(req.user.id);
  }
  sql += ` ORDER BY r.id DESC`;
  const requests = db.prepare(sql).all(...params);
  res.json({ requests });
});

app.post('/api/requests', requirePerm('requests.create'), (req, res) => {
  const { book_id, note } = req.body;
  const book = db.prepare(`SELECT * FROM books WHERE id = ?`).get(book_id);
  if (!book || book.available_copies <= 0) {
    return res.status(400).json({ error: 'पुस्तक उपलब्ध नहीं है' });
  }
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const result = db.prepare(`
    INSERT INTO requests (book_id, user_id, note, status, created_at, updated_at)
    VALUES (?, ?, ?, 'pending', ?, ?)
  `).run(book_id, req.user.id, note || '', now, now);

  logAction(req.user.id, req.user.full_name, 'request.create', 'request', result.lastInsertRowid, `Requested book: ${book.title}`, req.ip);
  res.json({ success: true, id: result.lastInsertRowid });
});

app.post('/api/requests/:id/cancel', (req, res) => {
  const reqItem = db.prepare(`SELECT * FROM requests WHERE id = ?`).get(req.params.id);
  if (!reqItem || (reqItem.user_id !== req.user.id && !req.user.permissions.includes('requests.approve'))) {
    return res.status(403).json({ error: 'अनुमति नहीं है' });
  }
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
  db.prepare(`UPDATE requests SET status = 'cancelled', updated_at = ? WHERE id = ?`).run(now, reqItem.id);
  res.json({ success: true });
});

app.post('/api/requests/:id/decision', requirePerm('requests.approve'), (req, res) => {
  const { decision, admin_note } = req.body;
  const reqItem = db.prepare(`SELECT * FROM requests WHERE id = ?`).get(req.params.id);
  if (!reqItem) return res.status(404).json({ error: 'अनुरोध नहीं मिला' });

  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
  db.prepare(`UPDATE requests SET status = ?, decision_note = ?, updated_at = ? WHERE id = ?`).run(decision, admin_note || '', now, reqItem.id);

  if (decision === 'approved') {
    db.prepare(`UPDATE books SET available_copies = MAX(0, available_copies - 1) WHERE id = ?`).run(reqItem.book_id);
  }
  logAction(req.user.id, req.user.full_name, `request.${decision}`, 'request', reqItem.id, `Decision: ${decision}`, req.ip);
  res.json({ success: true });
});

app.post('/api/requests/:id/return', requirePerm('borrow.manage'), (req, res) => {
  const reqItem = db.prepare(`SELECT * FROM requests WHERE id = ?`).get(req.params.id);
  if (!reqItem) return res.status(404).json({ error: 'अनुरोध नहीं मिला' });

  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
  db.prepare(`UPDATE requests SET status = 'returned', returned_at = ?, updated_at = ? WHERE id = ?`).run(now, now, reqItem.id);
  db.prepare(`UPDATE books SET available_copies = LEAST(total_copies, available_copies + 1) WHERE id = ?`).run(reqItem.book_id);

  logAction(req.user.id, req.user.full_name, 'request.return', 'request', reqItem.id, 'Book returned', req.ip);
  res.json({ success: true });
});

// Helper for unique numerical serial number
function getNextSerialNumber(libraryId) {
  if (!libraryId) return '1';
  const rows = db.prepare(`SELECT serial_number FROM books WHERE library_id = ? AND serial_number IS NOT NULL`).all(libraryId);
  let max = 0;
  for (const r of rows) {
    const num = parseInt(r.serial_number, 10);
    if (!isNaN(num) && num > max) max = num;
  }
  return String(max + 1);
}

function isSerialNumberDuplicate(libraryId, serialNumber, excludeBookId = null) {
  if (!libraryId || !serialNumber) return false;
  let sql = `SELECT id FROM books WHERE library_id = ? AND serial_number = ?`;
  const params = [libraryId, String(serialNumber).trim()];
  if (excludeBookId) {
    sql += ` AND id != ?`;
    params.push(excludeBookId);
  }
  return !!db.prepare(sql).get(...params);
}

// Book management
app.post('/api/books', requirePerm('books.manage'), (req, res) => {
  const b = req.body;
  if (!b.library_id) {
    return res.status(400).json({ error: 'कृपया पुस्तकालय चुनें (पुस्तकालय अनिवार्य है)' });
  }
  if (b.serial_number && String(b.serial_number).trim() !== '') {
    if (!/^\d+$/.test(String(b.serial_number).trim())) {
      return res.status(400).json({ error: 'क्रम संख्या केवल संख्यात्मक (Numerical) होनी चाहिए' });
    }
    if (isSerialNumberDuplicate(b.library_id, b.serial_number)) {
      return res.status(400).json({ error: `इस पुस्तकालय में क्रम संख्या ${b.serial_number} पहले से मौजूद है!` });
    }
  } else {
    b.serial_number = getNextSerialNumber(b.library_id);
  }

  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const result = db.prepare(`
    INSERT INTO books (
      title, author, isbn, category, description, cover_gradient, total_copies, available_copies,
      published_year, publisher, pages, language, rating, created_at, created_by, search_roman,
      library_id, serial_number, cover_image, back_image, preface_image
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    b.title, b.author, b.isbn || null, b.category || 'विविध', b.description || null, b.cover_gradient || 'sahitya',
    b.total_copies || 1, b.available_copies || b.total_copies || 1, b.published_year || null, b.publisher || null,
    b.pages || null, b.language || 'हिन्दी', b.rating || 0, now, req.user.id, b.search_roman || null,
    b.library_id, b.serial_number, b.cover_image || null, b.back_image || null, b.preface_image || null
  );
  logAction(req.user.id, req.user.full_name, 'book.create', 'book', result.lastInsertRowid, `पुस्तक जोड़ी: ${b.title}`, req.ip);
  res.json({ book: db.prepare(`SELECT * FROM books WHERE id = ?`).get(result.lastInsertRowid) });
});

app.put('/api/books/:id', requirePerm('books.manage'), (req, res) => {
  const b = req.body;
  const currentBook = db.prepare(`SELECT * FROM books WHERE id = ?`).get(req.params.id);
  if (!currentBook) return res.status(404).json({ error: 'पुस्तक नहीं मिली' });

  const targetLibId = b.library_id || currentBook.library_id;
  if (b.serial_number !== undefined && String(b.serial_number).trim() !== '') {
    if (!/^\d+$/.test(String(b.serial_number).trim())) {
      return res.status(400).json({ error: 'क्रम संख्या केवल संख्यात्मक (Numerical) होनी चाहिए' });
    }
    if (isSerialNumberDuplicate(targetLibId, b.serial_number, req.params.id)) {
      return res.status(400).json({ error: `इस पुस्तकालय में क्रम संख्या ${b.serial_number} पहले से मौजूद है!` });
    }
  }

  const roman = b.search_roman || hindiToRoman([b.title, b.author, b.category, b.publisher].filter(Boolean).join(' '));
  db.prepare(`
    UPDATE books SET
      title = COALESCE(?, title), author = COALESCE(?, author), isbn = COALESCE(?, isbn),
      category = COALESCE(?, category), description = COALESCE(?, description),
      cover_gradient = COALESCE(?, cover_gradient), total_copies = COALESCE(?, total_copies),
      available_copies = COALESCE(?, available_copies), published_year = COALESCE(?, published_year),
      publisher = COALESCE(?, publisher), pages = COALESCE(?, pages), language = COALESCE(?, language),
      library_id = COALESCE(?, library_id), serial_number = COALESCE(?, serial_number), search_roman = COALESCE(?, search_roman)
    WHERE id = ?
  `).run(
    b.title, b.author, b.isbn, b.category, b.description, b.cover_gradient, b.total_copies,
    b.available_copies, b.published_year, b.publisher, b.pages, b.language, b.library_id, b.serial_number, roman,
    req.params.id
  );
  logAction(req.user.id, req.user.full_name, 'book.update', 'book', req.params.id, `पुस्तक अद्यतन`, req.ip);
  res.json({ book: db.prepare(`SELECT * FROM books WHERE id = ?`).get(req.params.id) });
});

app.put('/api/books/:id/images', requirePerm('books.manage'), (req, res) => {
  const { cover_image, back_image, preface_image } = req.body;
  const updates = [];
  const params = [];
  if (cover_image !== undefined) { updates.push('cover_image = ?'); params.push(cover_image || null); }
  if (back_image !== undefined) { updates.push('back_image = ?'); params.push(back_image || null); }
  if (preface_image !== undefined) { updates.push('preface_image = ?'); params.push(preface_image || null); }
  if (updates.length) {
    params.push(req.params.id);
    db.prepare(`UPDATE books SET ${updates.join(', ')} WHERE id = ?`).run(...params);
    logAction(req.user.id, req.user.full_name, 'book.images', 'book', req.params.id, 'पुस्तक चित्र अद्यतन', req.ip);
  }
  res.json({ book: db.prepare(`SELECT * FROM books WHERE id = ?`).get(req.params.id) });
});

app.delete('/api/books/:id', requirePerm('books.manage'), (req, res) => {
  db.prepare(`DELETE FROM books WHERE id = ?`).run(req.params.id);
  logAction(req.user.id, req.user.full_name, 'book.delete', 'book', req.params.id, 'पुस्तक हटाई गई', req.ip);
  res.json({ success: true });
});

app.post('/api/books/bulk-delete', requirePerm('books.manage'), (req, res) => {
  const { ids } = req.body;
  let deletedCount = 0;
  if (Array.isArray(ids) && ids.length) {
    const placeholders = ids.map(() => '?').join(',');
    const result = db.prepare(`DELETE FROM books WHERE id IN (${placeholders})`).run(...ids);
    deletedCount = result.changes || ids.length;
    logAction(req.user.id, req.user.full_name, 'book.bulk_delete', 'book', null, `${deletedCount} पुस्तकें हटाई गईं`, req.ip);
  }
  res.json({ success: true, deleted: deletedCount });
});

app.post('/api/books/import', requirePerm('books.manage'), (req, res) => {
  const { rows, books, library_id, cover_gradient } = req.body;
  const items = Array.isArray(rows) ? rows : (Array.isArray(books) ? books : []);
  if (!items.length) return res.status(400).json({ error: 'अमान्य डेटा' });
  if (!library_id) return res.status(400).json({ error: 'कृपया पुस्तकालय चुनें (पुस्तकालय अनिवार्य है)' });

  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const existingRows = db.prepare(`SELECT serial_number FROM books WHERE library_id = ? AND serial_number IS NOT NULL`).all(library_id);
  const seenSn = new Set(existingRows.map(r => String(r.serial_number).trim()));
  let maxSn = 0;
  for (const sn of seenSn) {
    const num = parseInt(sn, 10);
    if (!isNaN(num) && num > maxSn) maxSn = num;
  }

  const insert = db.prepare(`
    INSERT INTO books (title, author, category, total_copies, available_copies, published_year, publisher, pages, language, isbn, cover_gradient, library_id, serial_number, created_at, created_by, search_roman)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  db.exec('BEGIN TRANSACTION');
  let count = 0;
  const importedIds = [];
  for (const b of items) {
    if (b.title || b.Caption) {
      const title = b.title || b.Caption || '';
      const author = b.author || b.Writer || '';
      const category = b.category || b.Classification || 'विविध';
      const publisher = b.publisher || b.Publisher || null;
      let sn = (b.serial_number !== undefined && b.serial_number !== null) ? String(b.serial_number).trim() : (b['Serial Number'] !== undefined ? String(b['Serial Number']).trim() : '');
      if (!sn || !/^\d+$/.test(sn) || seenSn.has(sn)) {
        maxSn++;
        sn = String(maxSn);
      }
      seenSn.add(sn);
      const roman = hindiToRoman([title, author, category, publisher].filter(Boolean).join(' '));
      const resRow = insert.run(
        title, author, category, b.total_copies || 1, b.available_copies || 1,
        b.published_year || null, publisher, b.pages || null, b.language || 'हिन्दी',
        b.isbn || null, cover_gradient || 'sahitya', library_id, sn, now, req.user.id, roman
      );
      if (resRow.lastInsertRowid) {
        importedIds.push(resRow.lastInsertRowid);
        count++;
      }
    }
  }
  db.exec('COMMIT');
  logAction(req.user.id, req.user.full_name, 'book.import', 'book', null, `${count} पुस्तकें आयात की गईं`, req.ip);
  res.json({ imported: count, importedIds });
});

app.get('/api/books/cover-search', requirePerm('books.manage'), async (req, res) => {
  const { title = '', author = '' } = req.query;
  const q = `${title} ${author}`.trim();
  if (!q) return res.json({ results: [] });
  const results = [];
  try {
    const gResp = await fetch(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=8`);
    if (gResp.ok) {
      const gData = await gResp.json();
      if (gData.items) {
        for (const item of gData.items) {
          const links = item.volumeInfo?.imageLinks;
          let img = links?.thumbnail || links?.smallThumbnail;
          if (img) {
            img = img.replace(/^http:/, 'https:');
            results.push({
              thumbnail: img,
              url: img,
              source: `${item.volumeInfo?.title || title} (${item.volumeInfo?.authors?.[0] || 'Google Books'})`
            });
          }
        }
      }
    }
  } catch (e) {
    console.error('Google Books error:', e);
  }
  try {
    if (results.length < 8) {
      const olResp = await fetch(`https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=6`);
      if (olResp.ok) {
        const olData = await olResp.json();
        if (olData.docs) {
          for (const doc of olData.docs) {
            if (doc.cover_i) {
              const imgUrl = `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`;
              const thumbUrl = `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`;
              results.push({
                thumbnail: thumbUrl,
                url: imgUrl,
                source: `${doc.title || title} (${doc.author_name?.[0] || 'OpenLibrary'})`
              });
            }
          }
        }
      }
    }
  } catch (e) {
    console.error('OpenLibrary error:', e);
  }
  res.json({ results });
});

app.get('/api/books/fetch-image', requirePerm('books.manage'), async (req, res) => {
  const { url } = req.query;
  if (!url) return res.status(400).json({ error: 'URL आवश्यक है' });
  try {
    const resp = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!resp.ok) throw new Error(`Failed to fetch image: ${resp.statusText}`);
    const buffer = Buffer.from(await resp.arrayBuffer());
    const contentType = resp.headers.get('content-type') || 'image/jpeg';
    const dataUrl = `data:${contentType};base64,${buffer.toString('base64')}`;
    res.json({ dataUrl });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Library management
app.get('/api/libraries', (req, res) => {
  const libraries = db.prepare(`
    SELECT l.*, COUNT(b.id) as book_count
    FROM libraries l
    LEFT JOIN books b ON l.id = b.library_id
    GROUP BY l.id
    ORDER BY l.id
  `).all();
  res.json({ libraries });
});

app.post('/api/libraries', requirePerm('libraries.manage'), (req, res) => {
  const { name, code, location, description } = req.body;
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const result = db.prepare(`
    INSERT INTO libraries (name, code, location, description, is_active, created_at, created_by)
    VALUES (?, ?, ?, ?, 1, ?, ?)
  `).run(name, code, location, description, now, req.user.id);
  res.json({ id: result.lastInsertRowid });
});

app.put('/api/libraries/:id', requirePerm('libraries.manage'), (req, res) => {
  const { name, code, location, description } = req.body;
  db.prepare(`
    UPDATE libraries SET name = ?, code = ?, location = ?, description = ? WHERE id = ?
  `).run(name, code, location, description, req.params.id);
  res.json({ success: true });
});

app.delete('/api/libraries/:id', requirePerm('libraries.manage'), (req, res) => {
  db.prepare(`DELETE FROM libraries WHERE id = ?`).run(req.params.id);
  db.prepare(`UPDATE books SET library_id = NULL WHERE library_id = ?`).run(req.params.id);
  res.json({ success: true });
});

// Admin stats
app.get('/api/admin/stats', requirePerm('reports.view'), (req, res) => {
  const totals = {
    books: db.prepare(`SELECT COUNT(*) as c FROM books`).get().c,
    copies: db.prepare(`SELECT COALESCE(SUM(total_copies), 0) as c FROM books`).get().c,
    available: db.prepare(`SELECT COALESCE(SUM(available_copies), 0) as c FROM books`).get().c,
    users: db.prepare(`SELECT COUNT(*) as c FROM users`).get().c,
    pending: db.prepare(`SELECT COUNT(*) as c FROM requests WHERE status = 'pending'`).get().c,
    active: db.prepare(`SELECT COUNT(*) as c FROM requests WHERE status = 'approved'`).get().c
  };
  const by_category = db.prepare(`SELECT category, COUNT(*) as c FROM books GROUP BY category ORDER BY c DESC`).all();
  const by_status = db.prepare(`SELECT status, COUNT(*) as c FROM requests GROUP BY status`).all();
  res.json({ totals, by_category, by_status, popular: [], activity: [] });
});

app.get('/api/admin/my-stats', (req, res) => {
  const rows = db.prepare(`SELECT status, COUNT(*) as c FROM requests WHERE user_id = ? GROUP BY status`).all(req.user.id);
  const counts = { pending: 0, approved: 0, rejected: 0, returned: 0, cancelled: 0 };
  rows.forEach(r => { counts[r.status] = r.c; });
  res.json({ counts });
});

// Admin Users
app.get('/api/admin/users', requirePerm('users.view'), (req, res) => {
  const users = db.prepare(`
    SELECT u.id, u.email, u.username, u.full_name, u.role_id, u.department, u.phone, u.hrms_id, u.designation, u.posting_place, u.supervisor, u.avatar_color, u.status, u.created_at, u.last_login_at,
           r.name as role_name, r.label as role_label
    FROM users u
    LEFT JOIN roles r ON u.role_id = r.id
    ORDER BY u.id
  `).all();
  res.json({ users });
});

app.post('/api/admin/users', requirePerm('users.manage'), (req, res) => {
  const { full_name, username, email, password, role_id, department, phone, hrms_id, designation, posting_place, supervisor } = req.body;
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const color = '#2E8B7A';
  const result = db.prepare(`
    INSERT INTO users (email, username, password, full_name, role_id, department, phone, hrms_id, designation, posting_place, supervisor, avatar_color, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)
  `).run(email, username, password || '123456', full_name, role_id || 3, department || '', phone || '', hrms_id ? hrms_id.toUpperCase() : null, designation || null, posting_place || null, supervisor || null, color, now);
  res.json({ id: result.lastInsertRowid });
});

app.put('/api/admin/users/:id', requirePerm('users.manage'), (req, res) => {
  const { full_name, role_id, department, phone, status, username, email, hrms_id, designation, posting_place, supervisor } = req.body;
  db.prepare(`
    UPDATE users SET full_name = COALESCE(?, full_name), role_id = COALESCE(?, role_id),
                     department = COALESCE(?, department), phone = COALESCE(?, phone),
                     username = COALESCE(?, username), email = COALESCE(?, email),
                     hrms_id = COALESCE(?, hrms_id), designation = COALESCE(?, designation),
                     posting_place = COALESCE(?, posting_place), supervisor = COALESCE(?, supervisor),
                     status = COALESCE(?, status)
    WHERE id = ?
  `).run(full_name, role_id, department, phone, username, email, hrms_id ? hrms_id.toUpperCase() : null, designation, posting_place, supervisor, status, req.params.id);
  res.json({ success: true });
});

app.delete('/api/admin/users/:id', requirePerm('users.manage'), (req, res) => {
  db.prepare(`DELETE FROM users WHERE id = ?`).run(req.params.id);
  res.json({ success: true });
});

// Admin Roles
app.get('/api/admin/roles', requirePerm('roles.view'), (req, res) => {
  const roles = db.prepare(`SELECT * FROM roles ORDER BY rank`).all();
  const permissions = db.prepare(`SELECT * FROM permissions ORDER BY id`).all();
  const role_permissions = db.prepare(`SELECT * FROM role_permissions`).all();
  const user_counts = db.prepare(`SELECT role_id, COUNT(*) as cnt FROM users GROUP BY role_id`).all();
  res.json({ roles, permissions, role_permissions, user_counts });
});

app.put('/api/admin/roles/:id/permissions', requirePerm('roles.manage'), (req, res) => {
  const { permission_ids } = req.body;
  const roleId = parseInt(req.params.id, 10);
  db.prepare(`DELETE FROM role_permissions WHERE role_id = ?`).run(roleId);
  const insert = db.prepare(`INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)`);
  db.exec('BEGIN TRANSACTION');
  if (Array.isArray(permission_ids)) {
    for (const pid of permission_ids) {
      insert.run(roleId, pid);
    }
  }
  db.exec('COMMIT');
  res.json({ success: true });
});

// Admin Settings
app.get('/api/admin/settings', requirePerm('settings.manage'), (req, res) => {
  const settings = db.prepare(`SELECT key, value, updated_at, updated_by FROM settings ORDER BY key`).all();
  res.json({ settings });
});

app.put('/api/admin/settings', requirePerm('settings.manage'), (req, res) => {
  const { settings } = req.body;
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const update = db.prepare(`INSERT OR REPLACE INTO settings (key, value, updated_at, updated_by) VALUES (?, ?, ?, ?)`);
  db.exec('BEGIN TRANSACTION');
  if (Array.isArray(settings)) {
    for (const item of settings) {
      update.run(item.key, String(item.value), now, req.user.id);
    }
  } else if (settings && typeof settings === 'object') {
    for (const [key, value] of Object.entries(settings)) {
      update.run(key, String(value), now, req.user.id);
    }
  }
  db.exec('COMMIT');
  res.json({ success: true });
});

// Admin Logs
app.get('/api/admin/logs', requirePerm('logs.view'), (req, res) => {
  const limit = parseInt(req.query.limit, 10) || 150;
  const logs = db.prepare(`SELECT * FROM logs ORDER BY id DESC LIMIT ?`).all(limit);
  res.json({ logs });
});

// SPA Fallback
app.use((req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
