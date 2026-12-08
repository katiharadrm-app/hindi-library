const express = require('express');
const cookieParser = require('cookie-parser');
const path = require('path');
const fs = require('fs');
const zlib = require('zlib');
const { once } = require('events');
const { finished } = require('stream/promises');
const { DatabaseSync } = require('node:sqlite');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(cookieParser());

// Static files
app.use('/static', express.static(path.join(__dirname, 'static')));

// ==========================================
// DATABASE RESOLUTION & AUTO-EXTRACTION
// ==========================================
let db = null;
let activeDbPath = null;

function resolveDbPath() {
  if (process.env.DB_PATH && process.env.DB_PATH.trim()) {
    return path.resolve(process.env.DB_PATH.trim());
  }

  // On Hostinger Node.js hosting, releases live under:
  // /home/<user>/domains/<domain>/hbuilds/versions/<uuid>/nodejs
  // Store library.db outside hbuilds/versions so live edits persist across redeploys.
  const hbuildsMatch = __dirname.match(/^(.*?)[/\\]hbuilds[/\\]versions[/\\]/);
  if (hbuildsMatch && hbuildsMatch[1]) {
    const persistentDir = path.join(hbuildsMatch[1], 'data');
    try {
      fs.mkdirSync(persistentDir, { recursive: true });
      fs.accessSync(persistentDir, fs.constants.W_OK);
      return path.join(persistentDir, 'library.db');
    } catch (e) {
      console.warn('[DB] Persistent data directory unavailable, falling back to __dirname:', e.message);
    }
  }

  return path.join(__dirname, 'library.db');
}

function isValidDatabase(filePath) {
  try {
    if (!fs.existsSync(filePath)) return false;
    const stat = fs.statSync(filePath);
    if (stat.size < 4096) return false;
    const testDb = new DatabaseSync(filePath, { readOnly: true });
    try {
      const row = testDb
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'settings'")
        .get();
      return Boolean(row);
    } finally {
      testDb.close();
    }
  } catch (e) {
    return false;
  }
}

async function extractDatabaseFromChunks(targetPath) {
  const chunksDir = path.join(__dirname, 'api', 'db_chunks');
  const parts = [];
  let partNum = 1;
  while (true) {
    const partPath = path.join(chunksDir, `library.db.gz.part${partNum}`);
    if (!fs.existsSync(partPath)) break;
    parts.push(partPath);
    partNum++;
  }

  if (!parts.length) {
    throw new Error(`Database not found at ${targetPath} and no db_chunks found in ${chunksDir}`);
  }

  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const tmpPath = `${targetPath}.extracting.${process.pid}.${Date.now()}`;
  const startedAt = Date.now();
  console.log(`[DB] Extracting ${parts.length} chunks into ${targetPath}...`);

  try {
    const gunzip = zlib.createGunzip();
    const outStream = fs.createWriteStream(tmpPath);
    gunzip.pipe(outStream);

    const donePromise = finished(outStream);
    gunzip.on('error', (err) => outStream.destroy(err));

    for (const partPath of parts) {
      const inStream = fs.createReadStream(partPath, { highWaterMark: 1024 * 1024 });
      for await (const chunk of inStream) {
        if (!gunzip.write(chunk)) {
          await once(gunzip, 'drain');
        }
      }
    }
    gunzip.end();
    await donePromise;

    if (!isValidDatabase(tmpPath)) {
      throw new Error('Extracted SQLite file failed integrity check');
    }

    // If another worker finished while we were extracting, keep the valid target
    if (isValidDatabase(targetPath)) {
      fs.unlinkSync(tmpPath);
    } else {
      fs.renameSync(tmpPath, targetPath);
    }

    const sizeMb = (fs.statSync(targetPath).size / (1024 * 1024)).toFixed(1);
    console.log(`[DB] Ready at ${targetPath} (${sizeMb} MB) in ${((Date.now() - startedAt) / 1000).toFixed(2)}s`);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch (_) {}
    throw err;
  }
}

async function initDatabase() {
  const targetPath = resolveDbPath();
  if (!isValidDatabase(targetPath)) {
    await extractDatabaseFromChunks(targetPath);
  }
  const conn = new DatabaseSync(targetPath);
  conn.exec('PRAGMA foreign_keys = OFF;');
  conn.exec('PRAGMA busy_timeout = 5000;');
  db = conn;
  activeDbPath = targetPath;
  console.log(`[DB] Connected to ${targetPath}`);
  return db;
}

const dbReady = initDatabase().catch((err) => {
  console.error('[DB] Fatal initialization error:', err);
  throw err;
});

// Ensure database is ready before any API request runs
app.use('/api', async (req, res, next) => {
  try {
    if (!db) await dbReady;
    next();
  } catch (err) {
    res.status(500).json({ error: 'Database initialization failed: ' + err.message });
  }
});

// ==========================================
// HELPERS
// ==========================================
function nowStr() {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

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
  user.id = Number(user.id);
  user.role_id = Number(user.role_id);

  const perms = db.prepare(`
    SELECT p.code
    FROM role_permissions rp
    JOIN permissions p ON rp.permission_id = p.id
    WHERE rp.role_id = ?
  `).all(user.role_id).map(row => row.code);

  user.permissions = perms;
  return user;
}

function getSessionUser(req) {
  const sessionId = req.cookies && req.cookies.kmhp_session;
  return sessionId ? getUser(sessionId) : null;
}

function hasPerm(user, perm) {
  return Boolean(user && Array.isArray(user.permissions) && user.permissions.includes(perm));
}

function hindiToRoman(str) {
  if (!str) return '';
  const map = {
    'अ':'a','आ':'a','इ':'i','ई':'i','उ':'u','ऊ':'u','ऋ':'ri','ए':'e','ऐ':'ai','ओ':'o','औ':'au','अं':'an','अः':'ah',
    'क':'k','ख':'kh','ग':'g','घ':'gh','ङ':'n','च':'ch','छ':'chh','ज':'j','झ':'jh','ञ':'n',
    'ट':'t','ठ':'th','ड':'d','ढ':'dh','ण':'n','त':'t','थ':'th','द':'d','ध':'dh','न':'n',
    'प':'p','फ':'ph','ब':'b','भ':'bh','म':'m','य':'y','र':'r','ल':'l','व':'v','श':'sh','ष':'sh','स':'s','ह':'h',
    'क्ष':'ksh','त्र':'tr','ज्ञ':'gy','ड़':'r','ढ़':'rh','क़':'q','ख़':'kh','ग़':'g','ज़':'z','फ़':'f',
    'ा':'aa','ि':'i','ी':'ii','ु':'u','ू':'uu','ृ':'ri','े':'e','ै':'ai','ो':'o','ौ':'au','ं':'n','ँ':'n','ः':'h','्':'',
    '०':'0','१':'1','२':'2','३':'3','४':'4','५':'5','६':'6','७':'7','८':'8','९':'9'
  };

  let out = '';
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (map[ch] !== undefined) {
      out += map[ch];
      if (ch >= '\u0915' && ch <= '\u0939') {
        const next = str[i + 1];
        if (next && !(next >= '\u093e' && next <= '\u094d') && !(next >= '\u0905' && next <= '\u0914') && next !== ' ' && i !== str.length - 1 && str[i + 2] !== ' ' && str[i + 2] !== undefined) {
          out += 'a';
        }
      }
    } else {
      out += ch.toLowerCase();
    }
  }

  const v1 = out.replace(/aa/g, 'a').replace(/ii/g, 'i').replace(/uu/g, 'u').replace(/ph/g, 'f').replace(/bh/g, 'b').replace(/dh/g, 'd').replace(/th/g, 't').replace(/kh/g, 'k').replace(/gh/g, 'g').replace(/chh/g, 'ch').replace(/jh/g, 'j').replace(/sh/g, 's').replace(/v/g, 'w');
  const v2 = v1.replace(/[aeiou]/g, '');
  const v3 = out.replace(/a/g, 'aa').replace(/i/g, 'ee').replace(/u/g, 'oo');

  return Array.from(new Set([out, v1, v2, v3].join(' ').split(/\s+/).filter(w => w.length > 1))).join(' ');
}

function logAction(userId, actorName, action, entity, entityId, details, ip) {
  try {
    db.prepare(`
      INSERT INTO logs (user_id, actor_name, action, entity, entity_id, details, ip, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      userId || null,
      actorName || 'System',
      action || 'unknown',
      entity || null,
      entityId || null,
      details || null,
      ip || '127.0.0.1',
      nowStr()
    );
  } catch (e) {
    console.error('Log error:', e);
  }
}

function authMiddleware(req, res, next) {
  const user = getSessionUser(req);
  if (!user) {
    return res.status(401).json({ error: 'लॉगिन आवश्यक है' });
  }
  req.user = user;
  next();
}

function requirePerm(perm) {
  return (req, res, next) => {
    const user = req.user || getSessionUser(req);
    if (!user) {
      return res.status(401).json({ error: 'लॉगिन आवश्यक है' });
    }
    req.user = user;
    if (!hasPerm(user, perm)) {
      return res.status(403).json({ error: 'अनुमति नहीं है' });
    }
    next();
  };
}

// ==========================================
// PUBLIC API ENDPOINTS
// ==========================================

app.get('/api/health', (req, res) => {
  const books = db.prepare('SELECT COUNT(*) as c FROM books').get().c;
  const users = db.prepare('SELECT COUNT(*) as c FROM users').get().c;
  const writings = db.prepare('SELECT COUNT(*) as c FROM writings').get().c;
  res.json({ ok: true, books, users, writings });
});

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
  const { sources, target } = req.body || {};
  if (!Array.isArray(sources) || !sources.length || !target || !String(target).trim()) {
    return res.status(400).json({ error: 'अमान्य डेटा' });
  }

  const placeholders = sources.map(() => '?').join(',');
  const booksToUpdate = db.prepare(`SELECT id, title, author, publisher FROM books WHERE category IN (${placeholders})`).all(...sources);

  if (booksToUpdate.length > 0) {
    const targetCat = String(target).trim();
    const stmt = db.prepare(`UPDATE books SET category = ?, search_roman = ? WHERE id = ?`);
    db.exec('BEGIN TRANSACTION');
    try {
      for (const b of booksToUpdate) {
        const roman = hindiToRoman([b.title, b.author, targetCat, b.publisher].filter(Boolean).join(' '));
        stmt.run(targetCat, roman, b.id);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    logAction(req.user.id, req.user.full_name, 'categories.merge', 'books', null, `Merged categories into ${targetCat}`, req.ip);
  }

  res.json({ success: true, updated: booksToUpdate.length });
});

function mapBookImages(book) {
  if (!book) return book;
  return {
    ...book,
    cover_image: book.cover_image ? `/api/books/${book.id}/image/cover` : null,
    back_image: book.back_image ? `/api/books/${book.id}/image/back` : null,
    preface_image: book.preface_image ? `/api/books/${book.id}/image/preface` : null
  };
}

function sendJsonCompressed(req, res, payload) {
  const jsonStr = JSON.stringify(payload);
  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  if (jsonStr.length > 4096 && acceptEncoding.includes('gzip')) {
    zlib.gzip(Buffer.from(jsonStr, 'utf8'), (err, compressed) => {
      if (err) {
        res.type('application/json').send(jsonStr);
        return;
      }
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.type('application/json').send(compressed);
    });
  } else {
    res.type('application/json').send(jsonStr);
  }
}

app.get('/api/books', (req, res) => {
  const { q, category, library_id, has_cover } = req.query;
  let sql = `
    SELECT
      b.id, b.title, b.author, b.isbn, b.category, b.description, b.cover_gradient,
      b.total_copies, b.available_copies, b.published_year, b.publisher, b.pages,
      b.language, b.rating, b.created_at, b.created_by, b.search_roman,
      b.library_id, b.serial_number,
      CASE WHEN b.cover_image IS NOT NULL AND b.cover_image != '' THEN ('/api/books/' || b.id || '/image/cover') ELSE NULL END as cover_image,
      CASE WHEN b.back_image IS NOT NULL AND b.back_image != '' THEN ('/api/books/' || b.id || '/image/back') ELSE NULL END as back_image,
      CASE WHEN b.preface_image IS NOT NULL AND b.preface_image != '' THEN ('/api/books/' || b.id || '/image/preface') ELSE NULL END as preface_image,
      l.name as library_name, l.code as library_code
    FROM books b
    LEFT JOIN libraries l ON b.library_id = l.id
    WHERE 1=1
  `;
  const params = [];
  if (category && category !== 'all') {
    sql += ` AND b.category = ?`;
    params.push(category);
  }
  if (library_id && library_id !== 'all') {
    sql += ` AND b.library_id = ?`;
    params.push(library_id);
  }
  if (has_cover === 'yes') {
    sql += ` AND b.cover_image IS NOT NULL AND TRIM(b.cover_image) != ''`;
  } else if (has_cover === 'no') {
    sql += ` AND (b.cover_image IS NULL OR TRIM(b.cover_image) = '')`;
  }
  if (q && String(q).trim() !== '') {
    const tokens = String(q).trim().split(/\s+/).slice(0, 5);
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
  sendJsonCompressed(req, res, { books });
});

app.get('/api/books/:id/image/:type', (req, res) => {
  const colMap = {
    cover: 'cover_image',
    back: 'back_image',
    preface: 'preface_image'
  };
  const col = colMap[req.params.type];
  if (!col) return res.status(404).end();

  const row = db.prepare(`SELECT ${col} as img FROM books WHERE id = ?`).get(req.params.id);
  if (!row || !row.img) return res.status(404).end();

  const img = String(row.img);
  const dataUriMatch = img.match(/^data:([^;]+);base64,([\s\S]+)$/);
  if (dataUriMatch) {
    const mime = dataUriMatch[1];
    const buf = Buffer.from(dataUriMatch[2], 'base64');
    res.setHeader('Content-Type', mime);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.send(buf);
  }
  if (/^https?:\/\//i.test(img)) {
    return res.redirect(302, img);
  }
  return res.status(404).end();
});

app.get('/api/books/cover-search', requirePerm('books.manage'), async (req, res) => {
  const { title = '', author = '' } = req.query;
  const q = `${title} ${author}`.trim();
  if (!q) return res.json({ results: [] });
  const results = [];
  try {
    const gResp = await fetch(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=10`);
    if (gResp.ok) {
      const gData = await gResp.json();
      if (gData.items) {
        for (const item of gData.items) {
          const links = item.volumeInfo && item.volumeInfo.imageLinks;
          let img = links && (links.thumbnail || links.smallThumbnail);
          if (img) {
            img = img.replace(/^http:/, 'https:');
            results.push({
              thumbnail: img,
              url: img,
              source: `${(item.volumeInfo && item.volumeInfo.title) || title} (${(item.volumeInfo && item.volumeInfo.authors && item.volumeInfo.authors[0]) || 'Google Books'})`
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
                source: `${doc.title || title} (${(doc.author_name && doc.author_name[0]) || 'OpenLibrary'})`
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
    const resp = await fetch(String(url), { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!resp.ok) throw new Error(`Failed to fetch image: ${resp.statusText}`);
    const buffer = Buffer.from(await resp.arrayBuffer());
    const contentType = resp.headers.get('content-type') || 'image/jpeg';
    const dataUrl = `data:${contentType};base64,${buffer.toString('base64')}`;
    res.json({ dataUrl });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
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
  res.json({ book: mapBookImages(book) });
});

app.get('/api/libraries', (req, res) => {
  const libraries = db.prepare(`
    SELECT l.*, COUNT(b.id) as book_count
    FROM libraries l
    LEFT JOIN books b ON l.id = b.library_id
    GROUP BY l.id
    ORDER BY l.name ASC
  `).all();
  res.json({ libraries });
});

app.get('/api/public/writings', (req, res) => {
  const q = String(req.query.q || '').trim();
  const category = req.query.category || '';
  let sql = `
    SELECT id, user_id, author_name, department, designation, title, category, content,
           for_public_viewing, for_magazine, public_status, magazine_status, approved_at, created_at
    FROM writings
    WHERE for_public_viewing = 1 AND public_status = 'approved'
  `;
  const params = [];
  if (category && category !== 'all') {
    sql += ` AND category = ?`;
    params.push(category);
  }
  if (q !== '') {
    const term = `%${q}%`;
    sql += ` AND (title LIKE ? OR author_name LIKE ? OR category LIKE ? OR content LIKE ?)`;
    params.push(term, term, term, term);
  }
  sql += ` ORDER BY id DESC`;
  const writings = db.prepare(sql).all(...params);
  res.json({ writings });
});

// ==========================================
// AUTH ENDPOINTS
// ==========================================

app.get('/api/auth/me', (req, res) => {
  const user = getSessionUser(req);
  res.json({ user: user || null });
});

app.post('/api/auth/login', (req, res) => {
  const body = req.body || {};
  const identifier = body.identifier || body.email || body.username || '';
  const password = body.password || '';
  if (!identifier || !password) {
    return res.status(400).json({ error: 'ईमेल/यूज़रनेम और पासवर्ड आवश्यक है' });
  }
  const user = db.prepare(`SELECT * FROM users WHERE (email = ? OR username = ?) AND password = ?`).get(identifier, identifier, password);
  if (!user) {
    return res.status(401).json({ error: 'ईमेल या पासवर्ड गलत है' });
  }
  if (user.status === 'pending') {
    return res.status(403).json({ error: 'आपका खाता अभी प्रशासक की स्वीकृति हेतु लंबित है।' });
  }
  if (user.status === 'rejected') {
    return res.status(403).json({ error: 'आपका पंजीकरण अस्वीकृत कर दिया गया है।' });
  }
  if (user.status !== 'active') {
    return res.status(403).json({ error: 'खाता निष्क्रिय है' });
  }

  db.prepare(`UPDATE users SET last_login_at = ? WHERE id = ?`).run(nowStr(), user.id);
  const fullUser = getUser(user.id);
  logAction(user.id, user.full_name, 'auth.login', 'user', user.id, 'Successful login', req.ip);

  res.cookie('kmhp_session', String(user.id), {
    maxAge: 30 * 24 * 3600 * 1000,
    path: '/',
    httpOnly: true,
    sameSite: 'lax'
  });
  res.json({ success: true, user: fullUser, message: 'सफलतापूर्वक लॉगिन किया गया' });
});

app.post('/api/auth/forgot-password', async (req, res) => {
  const body = req.body || {};
  const identifier = body.identifier || body.email || body.username || '';
  if (!identifier) return res.status(400).json({ error: 'ईमेल या यूज़रनेम आवश्यक है' });

  const u = db.prepare(`SELECT * FROM users WHERE email = ? OR username = ?`).get(identifier, identifier);
  if (!u) return res.status(404).json({ error: 'उपयोगकर्ता नहीं मिला' });

  const otp = String(Math.floor(1000 + Math.random() * 9000));
  const expiry = new Date(Date.now() + 15 * 60 * 1000).toISOString().replace('T', ' ').slice(0, 19);
  db.prepare(`UPDATE users SET reset_otp = ?, reset_otp_expiry = ? WHERE id = ?`).run(otp, expiry, u.id);

  const gasUrl = 'https://script.google.com/macros/s/AKfycbwPr3kPO2t9zOchdj85M5Mz9WkpH8LnBvkLWAZJjcSKts4FtgN3Rz3nh9k1KSt26SyC/exec';
  try {
    await fetch(gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: u.email,
        subject: 'पासवर्ड रीसेट (Password Reset) - OTP',
        html: `<div style="font-family: sans-serif; padding: 20px;">
          <h2 style="color: #333;">पासवर्ड रीसेट OTP</h2>
          <p>नमस्कार ${u.full_name},</p>
          <p>आपके खाते का पासवर्ड रीसेट करने के लिए आपका 4-अंकीय OTP नीचे दिया गया है:</p>
          <h1 style="color: #2E8B7A; letter-spacing: 4px;">${otp}</h1>
          <p>यह OTP अगले 15 मिनट तक वैध है। यदि आपने यह अनुरोध नहीं किया है, तो कृपया इस ईमेल को अनदेखा करें।</p>
          <p>धन्यवाद,<br/>पुस्तकालय प्रबंधन प्रणाली</p>
        </div>`
      })
    });
  } catch (e) {
    console.error('OTP email error:', e);
  }

  let maskedEmail = u.email || '';
  if (maskedEmail.includes('@')) {
    const [local, domain] = maskedEmail.split('@');
    let mLocal;
    if (local.length > 6) mLocal = local.slice(0, 3) + '***' + local.slice(-3);
    else if (local.length > 3) mLocal = local.slice(0, 2) + '***' + local.slice(-1);
    else mLocal = local.slice(0, 1) + '***';
    maskedEmail = `${mLocal}@${domain}`;
  }

  res.json({ success: true, message: 'OTP आपके पंजीकृत ईमेल पर भेजा गया है', maskedEmail });
});

app.post('/api/auth/reset-password', (req, res) => {
  const { identifier = '', otp = '', new_password = '' } = req.body || {};
  if (!identifier || !otp || !new_password) {
    return res.status(400).json({ error: 'सभी फ़ील्ड आवश्यक हैं' });
  }
  const u = db.prepare(`SELECT * FROM users WHERE email = ? OR username = ?`).get(identifier, identifier);
  if (!u) return res.status(404).json({ error: 'उपयोगकर्ता नहीं मिला' });
  if (String(u.reset_otp) !== String(otp)) return res.status(400).json({ error: 'OTP गलत है' });
  if (!u.reset_otp_expiry || u.reset_otp_expiry < nowStr()) {
    return res.status(400).json({ error: 'OTP समाप्त हो गया है' });
  }

  db.prepare(`UPDATE users SET password = ?, reset_otp = NULL, reset_otp_expiry = NULL WHERE id = ?`).run(new_password, u.id);
  logAction(u.id, u.full_name, 'auth.reset_password', 'user', u.id, 'Password reset via OTP', req.ip);
  res.json({ success: true, message: 'पासवर्ड सफलतापूर्वक बदल दिया गया है' });
});

app.post('/api/auth/register', (req, res) => {
  const b = req.body || {};
  const required = ['email', 'password', 'full_name', 'department', 'phone', 'hrms_id', 'designation', 'posting_place', 'supervisor'];
  for (const f of required) {
    if (!b[f] || !String(b[f]).trim()) {
      return res.status(400).json({ error: 'सभी आवश्यक फ़ील्ड भरें' });
    }
  }
  if (!/^[A-Za-z]{6}$/.test(String(b.hrms_id).trim())) {
    return res.status(400).json({ error: 'HRMS ID केवल ६ अंग्रेज़ी अक्षर होने चाहिए' });
  }
  if (!/^\d{10}$/.test(String(b.phone).trim())) {
    return res.status(400).json({ error: 'फ़ोन नंबर १० अंकों का होना चाहिए' });
  }

  const uname = (b.username && String(b.username).trim()) ? String(b.username).trim() : String(b.email).split('@')[0];
  const existing = db.prepare(`SELECT id FROM users WHERE email = ? OR (username IS NOT NULL AND username = ?)`).get(b.email, uname);
  if (existing) {
    return res.status(400).json({ error: 'यह ईमेल या यूज़रनेम पहले से पंजीकृत है' });
  }

  const colors = ['#C41E3A', '#2E8B7A', '#FF9933', '#8B5E34', '#6d28d9', '#2563eb'];
  const color = colors[Math.floor(Math.random() * colors.length)];

  const result = db.prepare(`
    INSERT INTO users (email, username, password, full_name, role_id, department, phone, hrms_id, designation, posting_place, supervisor, avatar_color, status, created_at)
    VALUES (?, ?, ?, ?, 3, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
  `).run(
    b.email, uname, b.password, b.full_name, b.department, String(b.phone).trim(),
    String(b.hrms_id).trim().toUpperCase(), b.designation, b.posting_place, b.supervisor, color, nowStr()
  );

  const newId = Number(result.lastInsertRowid);
  logAction(newId, b.full_name, 'auth.register', 'user', newId, 'New registration (pending)', req.ip);
  res.json({ success: true, message: 'पंजीकरण हो गया है, कृपया प्रशासक की स्वीकृति की प्रतीक्षा करें।' });
});

app.post('/api/auth/logout', (req, res) => {
  const user = getSessionUser(req);
  if (user) {
    logAction(user.id, user.full_name, 'auth.logout', 'user', user.id, 'Logout', req.ip);
  }
  res.clearCookie('kmhp_session', { path: '/' });
  res.json({ success: true, message: 'लॉगआउट सफल' });
});

// ==========================================
// PROTECTED API ENDPOINTS
// ==========================================

app.use('/api', authMiddleware);

// Library management
app.post('/api/libraries', requirePerm('libraries.manage'), (req, res) => {
  const b = req.body || {};
  if (!b.name || !String(b.name).trim()) {
    return res.status(400).json({ error: 'पुस्तकालय का नाम अनिवार्य है' });
  }
  const result = db.prepare(`
    INSERT INTO libraries (name, code, location, description, is_active, created_at, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    String(b.name).trim(),
    b.code ?? null,
    b.location ?? null,
    b.description ?? null,
    b.is_active === false || b.is_active === 0 ? 0 : 1,
    nowStr(),
    req.user.id
  );
  const newId = Number(result.lastInsertRowid);
  logAction(req.user.id, req.user.full_name, 'library.create', 'library', newId, `पुस्तकालय जोड़ा: ${b.name}`, req.ip);
  res.json({ success: true, id: newId });
});

app.put('/api/libraries/:id', requirePerm('libraries.manage'), (req, res) => {
  const b = req.body || {};
  db.prepare(`
    UPDATE libraries SET name = ?, code = ?, location = ?, description = ?, is_active = ? WHERE id = ?
  `).run(
    String(b.name || '').trim(),
    b.code ?? null,
    b.location ?? null,
    b.description ?? null,
    b.is_active === false || b.is_active === 0 ? 0 : 1,
    req.params.id
  );
  logAction(req.user.id, req.user.full_name, 'library.update', 'library', req.params.id, 'पुस्तकालय अद्यतन', req.ip);
  res.json({ success: true });
});

app.delete('/api/libraries/:id', requirePerm('libraries.manage'), (req, res) => {
  db.prepare(`DELETE FROM libraries WHERE id = ?`).run(req.params.id);
  db.prepare(`UPDATE books SET library_id = NULL WHERE library_id = ?`).run(req.params.id);
  logAction(req.user.id, req.user.full_name, 'library.delete', 'library', req.params.id, 'पुस्तकालय हटाया', req.ip);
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
  return Boolean(db.prepare(sql).get(...params));
}

// Book management
app.post('/api/books', requirePerm('books.manage'), (req, res) => {
  const b = req.body || {};
  if (!b.library_id) {
    return res.status(400).json({ error: 'कृपया पुस्तकालय चुनें (पुस्तकालय अनिवार्य है)' });
  }
  let sn = (b.serial_number !== undefined && b.serial_number !== null) ? String(b.serial_number).trim() : '';
  if (sn !== '') {
    if (!/^\d+$/.test(sn)) {
      return res.status(400).json({ error: 'क्रम संख्या केवल संख्यात्मक (Numerical) होनी चाहिए' });
    }
    if (isSerialNumberDuplicate(b.library_id, sn)) {
      return res.status(400).json({ error: `इस पुस्तकालय में क्रम संख्या ${sn} पहले से मौजूद है!` });
    }
  } else {
    sn = getNextSerialNumber(b.library_id);
  }

  const roman = b.search_roman || hindiToRoman([b.title, b.author, b.category, b.publisher].filter(Boolean).join(' '));
  const copies = parseInt(b.total_copies, 10) || 1;
  const avail = b.available_copies !== undefined && b.available_copies !== null && b.available_copies !== ''
    ? parseInt(b.available_copies, 10)
    : copies;

  const result = db.prepare(`
    INSERT INTO books (
      title, author, isbn, category, description, cover_gradient, total_copies, available_copies,
      published_year, publisher, pages, language, rating, created_at, created_by, search_roman,
      library_id, serial_number, cover_image, back_image, preface_image
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    b.title ?? '', b.author ?? '', b.isbn ?? null, b.category || 'विविध', b.description ?? null,
    b.cover_gradient || 'sahitya', copies, avail, b.published_year ?? null, b.publisher ?? null,
    b.pages ?? null, b.language || 'हिन्दी', b.rating ?? 0, nowStr(), req.user.id, roman,
    b.library_id, sn, b.cover_image ?? null, b.back_image ?? null, b.preface_image ?? null
  );
  const newId = Number(result.lastInsertRowid);
  logAction(req.user.id, req.user.full_name, 'book.create', 'book', newId, `पुस्तक जोड़ी: ${b.title}`, req.ip);
  res.json({ book: db.prepare(`SELECT * FROM books WHERE id = ?`).get(newId) });
});

app.put('/api/books/:id', requirePerm('books.manage'), (req, res) => {
  const b = req.body || {};
  const currentBook = db.prepare(`SELECT * FROM books WHERE id = ?`).get(req.params.id);
  if (!currentBook) return res.status(404).json({ error: 'पुस्तक नहीं मिली' });

  const targetLibId = b.library_id || currentBook.library_id;
  if (!targetLibId) {
    return res.status(400).json({ error: 'कृपया पुस्तकालय चुनें (पुस्तकालय अनिवार्य है)' });
  }

  let sn = (b.serial_number !== undefined && b.serial_number !== null) ? String(b.serial_number).trim() : '';
  if (sn !== '') {
    if (!/^\d+$/.test(sn)) {
      return res.status(400).json({ error: 'क्रम संख्या केवल संख्यात्मक (Numerical) होनी चाहिए' });
    }
    if (isSerialNumberDuplicate(targetLibId, sn, req.params.id)) {
      return res.status(400).json({ error: `इस पुस्तकालय में क्रम संख्या ${sn} पहले से मौजूद है!` });
    }
  } else {
    sn = currentBook.serial_number || getNextSerialNumber(targetLibId);
  }

  const title = b.title !== undefined ? b.title : currentBook.title;
  const author = b.author !== undefined ? b.author : currentBook.author;
  const category = b.category !== undefined ? b.category : currentBook.category;
  const publisher = b.publisher !== undefined ? b.publisher : currentBook.publisher;
  const roman = b.search_roman || hindiToRoman([title, author, category, publisher].filter(Boolean).join(' '));

  db.prepare(`
    UPDATE books SET
      title = ?, author = ?, isbn = ?, category = ?, description = ?,
      cover_gradient = ?, total_copies = ?, available_copies = ?,
      published_year = ?, publisher = ?, pages = ?, language = ?, rating = ?,
      library_id = ?, serial_number = ?, search_roman = ?
    WHERE id = ?
  `).run(
    title,
    author,
    b.isbn !== undefined ? (b.isbn || null) : currentBook.isbn,
    category || 'विविध',
    b.description !== undefined ? (b.description || null) : currentBook.description,
    b.cover_gradient !== undefined ? (b.cover_gradient || 'sahitya') : currentBook.cover_gradient,
    b.total_copies !== undefined ? (parseInt(b.total_copies, 10) || 1) : currentBook.total_copies,
    b.available_copies !== undefined ? parseInt(b.available_copies, 10) : currentBook.available_copies,
    b.published_year !== undefined ? (b.published_year || null) : currentBook.published_year,
    publisher ?? null,
    b.pages !== undefined ? (b.pages || null) : currentBook.pages,
    b.language !== undefined ? (b.language || 'हिन्दी') : currentBook.language,
    b.rating !== undefined ? (b.rating ?? 0) : currentBook.rating,
    targetLibId,
    sn,
    roman,
    req.params.id
  );
  logAction(req.user.id, req.user.full_name, 'book.update', 'book', req.params.id, 'पुस्तक अद्यतन', req.ip);
  res.json({ book: db.prepare(`SELECT * FROM books WHERE id = ?`).get(req.params.id) });
});

app.put('/api/books/:id/images', requirePerm('books.manage'), (req, res) => {
  const { cover_image, back_image, preface_image } = req.body || {};
  const updates = [];
  const params = [];
  const isProxyUrl = (v) => typeof v === 'string' && v.startsWith('/api/books/');
  if (cover_image !== undefined && !isProxyUrl(cover_image)) { updates.push('cover_image = ?'); params.push(cover_image || null); }
  if (back_image !== undefined && !isProxyUrl(back_image)) { updates.push('back_image = ?'); params.push(back_image || null); }
  if (preface_image !== undefined && !isProxyUrl(preface_image)) { updates.push('preface_image = ?'); params.push(preface_image || null); }
  if (updates.length) {
    params.push(req.params.id);
    db.prepare(`UPDATE books SET ${updates.join(', ')} WHERE id = ?`).run(...params);
    logAction(req.user.id, req.user.full_name, 'book.images', 'book', req.params.id, 'पुस्तक चित्र अद्यतन', req.ip);
  }
  const updated = db.prepare(`SELECT * FROM books WHERE id = ?`).get(req.params.id);
  res.json({ book: mapBookImages(updated) });
});

app.delete('/api/books/:id', (req, res) => {
  if (req.user.role_id !== 1) {
    return res.status(403).json({ error: 'केवल सुपरएडमिन पुस्तकें हटा सकते हैं' });
  }
  db.prepare(`DELETE FROM books WHERE id = ?`).run(req.params.id);
  logAction(req.user.id, req.user.full_name, 'book.delete', 'book', req.params.id, 'पुस्तक हटाई गई', req.ip);
  res.json({ success: true });
});

app.post('/api/books/bulk-delete', (req, res) => {
  if (req.user.role_id !== 1) {
    return res.status(403).json({ error: 'केवल सुपरएडमिन पुस्तकें हटा सकते हैं' });
  }
  const { ids } = req.body || {};
  let deletedCount = 0;
  if (Array.isArray(ids) && ids.length) {
    const placeholders = ids.map(() => '?').join(',');
    const result = db.prepare(`DELETE FROM books WHERE id IN (${placeholders})`).run(...ids);
    deletedCount = Number(result.changes || ids.length);
    logAction(req.user.id, req.user.full_name, 'book.bulk_delete', 'book', null, `${deletedCount} पुस्तकें हटाई गईं`, req.ip);
  }
  res.json({ success: true, deleted: deletedCount });
});

app.post('/api/books/import', requirePerm('books.manage'), (req, res) => {
  const { rows, books, library_id, cover_gradient } = req.body || {};
  const items = Array.isArray(rows) ? rows : (Array.isArray(books) ? books : []);
  if (!items.length) return res.status(400).json({ error: 'अमान्य डेटा' });
  if (!library_id) return res.status(400).json({ error: 'कृपया पुस्तकालय चुनें (पुस्तकालय अनिवार्य है)' });

  const now = nowStr();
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
  try {
    for (const b of items) {
      const title = String(b.title || b.Caption || '').trim();
      if (!title) continue;
      const author = b.author || b.Writer || 'अज्ञात';
      const category = b.category || b.Classification || 'विविध';
      const publisher = b.publisher || b.Publisher || null;
      let sn = (b.serial_number !== undefined && b.serial_number !== null)
        ? String(b.serial_number).trim()
        : (b['Serial Number'] !== undefined ? String(b['Serial Number']).trim() : '');
      if (!sn || !/^\d+$/.test(sn) || seenSn.has(sn)) {
        maxSn++;
        sn = String(maxSn);
      } else {
        const num = parseInt(sn, 10);
        if (!isNaN(num) && num > maxSn) maxSn = num;
      }
      seenSn.add(sn);
      const roman = hindiToRoman([title, author, category, publisher].filter(Boolean).join(' '));
      const copies = parseInt(b.total_copies, 10) || 1;
      const avail = b.available_copies !== undefined ? (parseInt(b.available_copies, 10) || copies) : copies;
      const resRow = insert.run(
        title, author, category, copies, avail,
        b.published_year ?? null, publisher, b.pages ?? null, b.language || 'हिन्दी',
        b.isbn ?? null, cover_gradient || 'sahitya', library_id, sn, now, req.user.id, roman
      );
      if (resRow.lastInsertRowid) {
        importedIds.push(Number(resRow.lastInsertRowid));
        count++;
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  logAction(req.user.id, req.user.full_name, 'book.import', 'book', null, `थोक आयात से ${count} पुस्तकें जोड़ी गईं`, req.ip);
  res.json({ success: true, count, imported: count, importedIds });
});

// ==========================================
// REQUESTS / BORROWING ENDPOINTS
// ==========================================

app.get('/api/requests', (req, res) => {
  const { status } = req.query;
  let sql = `
    SELECT r.*, b.title as book_title, b.author as book_author, b.cover_gradient, b.serial_number,
           u.full_name as user_name, u.username as user_username, u.email as user_email,
           u.designation, u.department, u.department as user_department, u.department as user_dept,
           u.phone as raw_user_phone,
           admin.full_name as admin_name, admin.phone as admin_phone
    FROM requests r
    JOIN books b ON r.book_id = b.id
    JOIN users u ON r.user_id = u.id
    LEFT JOIN users admin ON r.approved_by = admin.id
  `;
  const where = [];
  const params = [];
  if (!hasPerm(req.user, 'requests.approve') && !hasPerm(req.user, 'borrow.manage')) {
    where.push('r.user_id = ?');
    params.push(req.user.id);
  } else if (req.user.role_id !== 1) {
    where.push('b.library_id IN (SELECT library_id FROM user_libraries WHERE user_id = ?)');
    params.push(req.user.id);
  }
  if (status && status !== 'all') {
    where.push('r.status = ?');
    params.push(status);
  }
  if (where.length) {
    sql += ` WHERE ${where.join(' AND ')}`;
  }
  sql += ` ORDER BY r.id DESC`;
  const rows = db.prepare(sql).all(...params);
  const requests = rows.map((r) => {
    const canSeePhone =
      (r.status === 'approved' || r.status === 'returned') &&
      (Number(r.approved_by) === Number(req.user.id) || req.user.role_id === 1);
    const out = { ...r, user_phone: canSeePhone ? r.raw_user_phone : null };
    delete out.raw_user_phone;
    return out;
  });
  res.json({ requests });
});

app.post('/api/requests', requirePerm('requests.create'), (req, res) => {
  const { book_id, note } = req.body || {};
  const book = db.prepare(`SELECT * FROM books WHERE id = ?`).get(book_id ?? null);
  if (!book) return res.status(404).json({ error: 'पुस्तक नहीं मिली' });
  if (Number(book.available_copies) <= 0) {
    return res.status(400).json({ error: 'इस पुस्तक की कोई प्रति उपलब्ध नहीं है' });
  }
  const active = db.prepare(`SELECT id FROM requests WHERE user_id = ? AND book_id = ? AND status IN ('pending', 'approved')`).get(req.user.id, book_id);
  if (active) {
    return res.status(400).json({ error: 'इस पुस्तक के लिए आपका अनुरोध पहले से सक्रिय है' });
  }

  const now = nowStr();
  const result = db.prepare(`
    INSERT INTO requests (book_id, user_id, note, status, created_at, updated_at)
    VALUES (?, ?, ?, 'pending', ?, ?)
  `).run(book_id, req.user.id, note ?? null, now, now);

  const newId = Number(result.lastInsertRowid);
  logAction(req.user.id, req.user.full_name, 'request.create', 'request', newId, `Request for book #${book_id}`, req.ip);
  res.json({ success: true, id: newId });
});

app.post('/api/requests/:id/cancel', (req, res) => {
  const reqItem = db.prepare(`SELECT * FROM requests WHERE id = ?`).get(req.params.id);
  if (!reqItem) return res.status(404).json({ error: 'अनुरोध नहीं मिला' });
  if (Number(reqItem.user_id) !== Number(req.user.id) && !hasPerm(req.user, 'requests.approve')) {
    return res.status(403).json({ error: 'अनुमति नहीं है' });
  }
  if (reqItem.status !== 'pending') {
    return res.status(400).json({ error: 'केवल लंबित अनुरोध रद्द किए जा सकते हैं' });
  }
  db.prepare(`UPDATE requests SET status = 'cancelled', updated_at = ? WHERE id = ?`).run(nowStr(), reqItem.id);
  logAction(req.user.id, req.user.full_name, 'request.cancel', 'request', reqItem.id, 'Request cancelled', req.ip);
  res.json({ success: true });
});

app.post('/api/requests/:id/decision', requirePerm('requests.approve'), (req, res) => {
  const { decision, admin_note, due_date } = req.body || {};
  if (decision !== 'approved' && decision !== 'rejected') {
    return res.status(400).json({ error: 'अमान्य निर्णय' });
  }
  const reqItem = db.prepare(`
    SELECT r.*, b.library_id, u.full_name as user_name, u.phone as user_phone
    FROM requests r
    JOIN books b ON r.book_id = b.id
    JOIN users u ON r.user_id = u.id
    WHERE r.id = ?
  `).get(req.params.id);
  if (!reqItem) return res.status(404).json({ error: 'अनुरोध नहीं मिला' });
  if (reqItem.status !== 'pending') {
    return res.status(400).json({ error: 'यह अनुरोध अब लंबित नहीं है' });
  }

  if (req.user.role_id !== 1) {
    const acc = db.prepare(`SELECT 1 FROM user_libraries WHERE user_id = ? AND library_id = ?`).get(req.user.id, reqItem.library_id);
    if (!acc) {
      return res.status(403).json({ error: 'इस लाइब्रेरी के अनुरोधों को स्वीकृत करने की अनुमति नहीं है' });
    }
  }

  const now = nowStr();
  if (decision === 'approved') {
    const book = db.prepare(`SELECT * FROM books WHERE id = ?`).get(reqItem.book_id);
    if (!book || Number(book.available_copies) <= 0) {
      return res.status(400).json({ error: 'पुस्तक उपलब्ध नहीं है' });
    }
    db.prepare(`UPDATE requests SET status = 'approved', decision_note = ?, approved_by = ?, due_date = ?, updated_at = ? WHERE id = ?`)
      .run(admin_note ?? '', req.user.id, due_date ?? null, now, reqItem.id);
    db.prepare(`UPDATE books SET available_copies = MAX(0, available_copies - 1) WHERE id = ?`).run(reqItem.book_id);
  } else {
    db.prepare(`UPDATE requests SET status = 'rejected', decision_note = ?, approved_by = ?, updated_at = ? WHERE id = ?`)
      .run(admin_note ?? '', req.user.id, now, reqItem.id);
  }

  logAction(req.user.id, req.user.full_name, `request.${decision}`, 'request', reqItem.id, `Decision: ${decision}`, req.ip);
  res.json({
    success: true,
    user_name: decision === 'approved' ? reqItem.user_name : null,
    user_phone: decision === 'approved' ? reqItem.user_phone : null
  });
});

app.post('/api/requests/:id/return', requirePerm('borrow.manage'), (req, res) => {
  const reqItem = db.prepare(`SELECT * FROM requests WHERE id = ?`).get(req.params.id);
  if (!reqItem) return res.status(404).json({ error: 'अनुरोध नहीं मिला' });

  const now = nowStr();
  db.prepare(`UPDATE requests SET status = 'returned', returned_at = ?, updated_at = ? WHERE id = ?`).run(now, now, reqItem.id);
  db.prepare(`UPDATE books SET available_copies = MIN(total_copies, available_copies + 1) WHERE id = ?`).run(reqItem.book_id);

  logAction(req.user.id, req.user.full_name, 'request.return', 'request', reqItem.id, 'Book returned', req.ip);
  res.json({ success: true });
});

// ==========================================
// ADMIN ENDPOINTS
// ==========================================

app.get('/api/admin/stats', requirePerm('reports.view'), (req, res) => {
  const tb = db.prepare(`SELECT COUNT(*) as c, COALESCE(SUM(total_copies), 0) as tc, COALESCE(SUM(available_copies), 0) as ac FROM books`).get();
  const tu = db.prepare(`SELECT COUNT(*) as c FROM users WHERE status = 'active'`).get();
  const tr = db.prepare(`SELECT COUNT(*) as c FROM requests WHERE status = 'pending'`).get();
  const ta = db.prepare(`SELECT COUNT(*) as c FROM requests WHERE status = 'approved'`).get();
  const by_category = db.prepare(`SELECT category, COUNT(*) as c FROM books GROUP BY category ORDER BY c DESC`).all();
  const by_status = db.prepare(`SELECT status, COUNT(*) as c FROM requests GROUP BY status`).all();
  const popular = db.prepare(`
    SELECT b.title, b.author, COUNT(r.id) as borrows
    FROM requests r JOIN books b ON r.book_id = b.id
    GROUP BY b.id ORDER BY borrows DESC LIMIT 5
  `).all();
  const activity = db.prepare(`
    SELECT substr(created_at, 1, 10) as day, COUNT(*) as c
    FROM requests GROUP BY day ORDER BY day DESC LIMIT 10
  `).all().reverse();

  const totals = {
    books: Number(tb.c || 0),
    copies: Number(tb.tc || 0),
    available: Number(tb.ac || 0),
    users: Number(tu.c || 0),
    pending: Number(tr.c || 0),
    active: Number(ta.c || 0)
  };
  res.json({
    totals,
    by_category,
    by_status,
    popular,
    activity,
    stats: {
      total_books: totals.books,
      total_copies: totals.copies,
      available_copies: totals.available,
      total_users: totals.users,
      pending_requests: totals.pending,
      active_borrows: totals.active
    }
  });
});

app.get('/api/admin/my-stats', (req, res) => {
  const rows = db.prepare(`SELECT status, COUNT(*) as c FROM requests WHERE user_id = ? GROUP BY status`).all(req.user.id);
  const counts = { pending: 0, approved: 0, rejected: 0, returned: 0, cancelled: 0 };
  rows.forEach(r => { counts[r.status] = Number(r.c); });
  res.json({
    counts,
    stats: {
      my_pending: counts.pending,
      my_borrowed: counts.approved,
      my_returned: counts.returned
    }
  });
});

app.get('/api/admin/users', requirePerm('users.view'), (req, res) => {
  const users = db.prepare(`
    SELECT u.id, u.email, u.username, u.full_name, u.role_id, u.department, u.phone, u.hrms_id, u.designation, u.posting_place, u.supervisor, u.avatar_color, u.status, u.created_at, u.last_login_at,
           r.name as role_name, r.label as role_label
    FROM users u
    LEFT JOIN roles r ON u.role_id = r.id
    ORDER BY u.id ASC
  `).all();
  const libStmt = db.prepare(`SELECT library_id FROM user_libraries WHERE user_id = ?`);
  for (const uRow of users) {
    uRow.library_ids = libStmt.all(uRow.id).map(x => Number(x.library_id));
  }
  res.json({ users });
});

app.get('/api/admin/registrations', requirePerm('users.approve'), (req, res) => {
  const statusFilter = req.query.status || 'pending';
  let sql = `SELECT u.id, u.email, u.username, u.full_name, u.department, u.phone, u.hrms_id, u.designation, u.posting_place, u.supervisor, u.role_id, u.status, u.created_at FROM users u`;
  const params = [];
  if (statusFilter === 'all') {
    sql += ` WHERE u.status IN ('pending', 'active', 'rejected')`;
  } else {
    sql += ` WHERE u.status = ?`;
    params.push(statusFilter);
  }
  sql += ` ORDER BY u.created_at DESC`;
  const registrations = db.prepare(sql).all(...params);
  res.json({ registrations });
});

app.put('/api/admin/registrations/:id', requirePerm('users.approve'), (req, res) => {
  const tgtId = parseInt(req.params.id, 10);
  const { status } = req.body || {};
  if (status !== 'active' && status !== 'rejected') {
    return res.status(400).json({ error: 'अमान्य स्थिति' });
  }
  db.prepare(`UPDATE users SET status = ? WHERE id = ?`).run(status, tgtId);
  logAction(req.user.id, req.user.full_name, 'registration.approve', 'user', tgtId, `Registration ${status}`, req.ip);
  res.json({ success: true });
});

app.post('/api/admin/users', requirePerm('users.manage'), (req, res) => {
  const b = req.body || {};
  if (!b.email || !b.password || !b.full_name) {
    return res.status(400).json({ error: 'सभी फ़ील्ड आवश्यक हैं' });
  }
  const uname = (b.username && String(b.username).trim()) ? String(b.username).trim() : String(b.email).split('@')[0];
  const ex = db.prepare(`SELECT id FROM users WHERE email = ? OR (username IS NOT NULL AND username = ?)`).get(b.email, uname);
  if (ex) {
    return res.status(400).json({ error: 'यह ईमेल या यूज़रनेम पहले से पंजीकृत है' });
  }

  const color = '#2E8B7A';
  const result = db.prepare(`
    INSERT INTO users (email, username, password, full_name, role_id, department, phone, hrms_id, designation, posting_place, supervisor, avatar_color, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)
  `).run(
    b.email, uname, b.password, b.full_name, b.role_id || 3, b.department ?? null, b.phone ?? null,
    b.hrms_id ? String(b.hrms_id).toUpperCase() : null, b.designation ?? null,
    b.posting_place ?? null, b.supervisor ?? null, color, nowStr()
  );
  const newId = Number(result.lastInsertRowid);
  if (Array.isArray(b.library_ids) && b.library_ids.length) {
    const lIns = db.prepare(`INSERT OR IGNORE INTO user_libraries (user_id, library_id) VALUES (?, ?)`);
    for (const lid of b.library_ids) {
      lIns.run(newId, lid);
    }
  }
  logAction(req.user.id, req.user.full_name, 'user.create', 'user', newId, `Created user ${b.email}`, req.ip);
  res.json({ success: true, id: newId });
});

app.put('/api/admin/users/:id', requirePerm('users.manage'), (req, res) => {
  const tgtId = parseInt(req.params.id, 10);
  const b = req.body || {};
  const existing = db.prepare(`SELECT * FROM users WHERE id = ?`).get(tgtId);
  if (!existing) return res.status(404).json({ error: 'उपयोगकर्ता नहीं मिला' });

  db.prepare(`
    UPDATE users SET full_name = ?, username = ?, email = ?, department = ?, phone = ?, hrms_id = ?, designation = ?, posting_place = ?, supervisor = ?, role_id = ?, status = ?
    WHERE id = ?
  `).run(
    b.full_name !== undefined ? b.full_name : existing.full_name,
    b.username !== undefined ? (b.username || null) : existing.username,
    b.email !== undefined ? (b.email || null) : existing.email,
    b.department !== undefined ? (b.department || null) : existing.department,
    b.phone !== undefined ? (b.phone || null) : existing.phone,
    b.hrms_id !== undefined ? (b.hrms_id ? String(b.hrms_id).toUpperCase() : null) : existing.hrms_id,
    b.designation !== undefined ? (b.designation || null) : existing.designation,
    b.posting_place !== undefined ? (b.posting_place || null) : existing.posting_place,
    b.supervisor !== undefined ? (b.supervisor || null) : existing.supervisor,
    b.role_id !== undefined ? (b.role_id || 3) : existing.role_id,
    b.status !== undefined ? (b.status || 'active') : existing.status,
    tgtId
  );

  if (Array.isArray(b.library_ids)) {
    db.prepare(`DELETE FROM user_libraries WHERE user_id = ?`).run(tgtId);
    const lIns = db.prepare(`INSERT OR IGNORE INTO user_libraries (user_id, library_id) VALUES (?, ?)`);
    for (const lid of b.library_ids) {
      lIns.run(tgtId, lid);
    }
  }
  logAction(req.user.id, req.user.full_name, 'user.update', 'user', tgtId, 'Updated user', req.ip);
  res.json({ success: true });
});

app.delete('/api/admin/users/:id', requirePerm('users.manage'), (req, res) => {
  const tgtId = parseInt(req.params.id, 10);
  if (tgtId === 1) {
    return res.status(400).json({ error: 'मुख्य सुपर-एडमिन को नहीं हटाया जा सकता' });
  }
  db.prepare(`DELETE FROM users WHERE id = ?`).run(tgtId);
  logAction(req.user.id, req.user.full_name, 'user.delete', 'user', tgtId, 'Deleted user', req.ip);
  res.json({ success: true });
});

app.get('/api/admin/roles', requirePerm('roles.view'), (req, res) => {
  const roles = db.prepare(`SELECT * FROM roles ORDER BY rank ASC`).all();
  const permissions = db.prepare(`SELECT * FROM permissions ORDER BY category, code`).all();
  const role_permissions = db.prepare(`SELECT * FROM role_permissions`).all();
  const user_counts = db.prepare(`SELECT role_id, COUNT(*) as cnt FROM users GROUP BY role_id`).all();
  res.json({ roles, permissions, role_permissions, user_counts });
});

app.put('/api/admin/roles/:id/permissions', requirePerm('roles.manage'), (req, res) => {
  const roleId = parseInt(req.params.id, 10);
  if (roleId === 1) {
    return res.status(400).json({ error: 'सुपर-एडमिन की अनुमतियाँ नहीं बदली जा सकतीं' });
  }
  const body = req.body || {};
  const permissionIds = body.permission_ids || body.permissionIds || [];
  db.exec('BEGIN TRANSACTION');
  try {
    db.prepare(`DELETE FROM role_permissions WHERE role_id = ?`).run(roleId);
    if (Array.isArray(permissionIds)) {
      const insert = db.prepare(`INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)`);
      for (const pid of permissionIds) {
        insert.run(roleId, pid);
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  logAction(req.user.id, req.user.full_name, 'role.permissions', 'role', roleId, 'Updated permissions', req.ip);
  res.json({ success: true });
});

app.get('/api/admin/settings', requirePerm('settings.manage'), (req, res) => {
  const settings = db.prepare(`SELECT key, value, updated_at, updated_by FROM settings ORDER BY key`).all();
  res.json({ settings });
});

app.put('/api/admin/settings', requirePerm('settings.manage'), (req, res) => {
  const body = req.body || {};
  const settings = body.settings !== undefined ? body.settings : body;
  const now = nowStr();
  const update = db.prepare(`
    INSERT INTO settings (key, value, updated_at, updated_by) VALUES (?, ?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by
  `);
  db.exec('BEGIN TRANSACTION');
  try {
    if (Array.isArray(settings)) {
      for (const item of settings) {
        if (item && item.key !== undefined) {
          update.run(String(item.key), String(item.value ?? ''), now, req.user.id);
        }
      }
    } else if (settings && typeof settings === 'object') {
      for (const [key, value] of Object.entries(settings)) {
        update.run(String(key), String(value ?? ''), now, req.user.id);
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  logAction(req.user.id, req.user.full_name, 'settings.update', 'settings', null, 'Updated app settings', req.ip);
  res.json({ success: true });
});

app.get('/api/admin/logs', requirePerm('logs.view'), (req, res) => {
  const limit = parseInt(req.query.limit, 10) || 150;
  const logs = db.prepare(`
    SELECT l.*, u.email as user_email
    FROM logs l
    LEFT JOIN users u ON l.user_id = u.id
    ORDER BY l.id DESC LIMIT ?
  `).all(limit);
  res.json({ logs });
});

// ==========================================
// मेरी रचना (WRITINGS MODULE) ENDPOINTS
// ==========================================

app.get('/api/writings', (req, res) => {
  const my_writings = db.prepare(`SELECT * FROM writings WHERE user_id = ? ORDER BY id DESC`).all(req.user.id);
  const all_writings = req.user.role_id === 1
    ? db.prepare(`SELECT * FROM writings ORDER BY id DESC`).all()
    : [];
  res.json({ my_writings, all_writings });
});

app.post('/api/writings', (req, res) => {
  const body = req.body || {};
  const title = String(body.title || '').trim();
  const category = String(body.category || 'कविता').trim();
  const content = String(body.content || '').trim();
  const forPublic = body.for_public_viewing ? 1 : 0;
  const forMagazine = body.for_magazine ? 1 : 0;

  if (!title || !content) {
    return res.status(400).json({ error: 'रचना का शीर्षक और विषय-वस्तु आवश्यक है' });
  }
  if (!forPublic && !forMagazine) {
    return res.status(400).json({ error: 'कृपया कम से कम एक विकल्प चुनें (सार्वजनिक पठन या पत्रिका प्रकाशन)' });
  }

  const publicStatus = forPublic ? 'pending' : 'none';
  const magazineStatus = forMagazine ? 'pending' : 'none';
  const result = db.prepare(`
    INSERT INTO writings (
      user_id, author_name, department, designation, title, category, content,
      for_public_viewing, for_magazine, public_status, magazine_status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    req.user.id, req.user.full_name, req.user.department ?? null, req.user.designation ?? null,
    title, category, content, forPublic, forMagazine, publicStatus, magazineStatus, nowStr()
  );
  const newId = Number(result.lastInsertRowid);
  logAction(req.user.id, req.user.full_name, 'writing.create', 'writing', newId, `Submitted writing: ${title}`, req.ip);
  res.json({ success: true, id: newId });
});

app.delete('/api/writings/:id', (req, res) => {
  const wId = parseInt(req.params.id, 10);
  const item = db.prepare(`SELECT * FROM writings WHERE id = ?`).get(wId);
  if (!item) return res.status(404).json({ error: 'रचना नहीं मिली' });
  if (Number(item.user_id) !== Number(req.user.id) && req.user.role_id !== 1) {
    return res.status(403).json({ error: 'अनुमति नहीं है' });
  }
  db.prepare(`DELETE FROM writings WHERE id = ?`).run(wId);
  logAction(req.user.id, req.user.full_name, 'writing.delete', 'writing', wId, `Deleted writing #${wId}`, req.ip);
  res.json({ success: true });
});

app.post('/api/writings/:id/decision', (req, res) => {
  if (req.user.role_id !== 1) {
    return res.status(403).json({ error: 'केवल सुपर-एडमिन ही रचना स्वीकृत कर सकते हैं' });
  }
  const wId = parseInt(req.params.id, 10);
  const item = db.prepare(`SELECT * FROM writings WHERE id = ?`).get(wId);
  if (!item) return res.status(404).json({ error: 'रचना नहीं मिली' });

  const body = req.body || {};
  const target = body.target || '';
  const decision = body.decision || '';
  const adminNote = Object.prototype.hasOwnProperty.call(body, 'admin_note') ? body.admin_note : item.admin_note;
  if (decision !== 'approved' && decision !== 'rejected') {
    return res.status(400).json({ error: 'अमान्य निर्णय' });
  }

  let newPublicStatus = item.public_status;
  let newMagazineStatus = item.magazine_status;
  if (target === 'public') {
    newPublicStatus = decision;
  } else if (target === 'magazine') {
    newMagazineStatus = decision;
  } else if (target === 'both') {
    if (item.for_public_viewing) newPublicStatus = decision;
    if (item.for_magazine) newMagazineStatus = decision;
  } else {
    return res.status(400).json({ error: 'अमान्य लक्ष्य' });
  }

  db.prepare(`
    UPDATE writings
    SET public_status = ?, magazine_status = ?, admin_note = ?, approved_by = ?, approved_at = ?
    WHERE id = ?
  `).run(newPublicStatus, newMagazineStatus, adminNote || null, req.user.id, nowStr(), wId);

  logAction(req.user.id, req.user.full_name, `writing.${target}.${decision}`, 'writing', wId, `Writing #${wId} ${target}: ${decision}`, req.ip);
  res.json({ success: true, public_status: newPublicStatus, magazine_status: newMagazineStatus });
});

// Unknown API routes return JSON 404
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled API error:', err);
  if (res.headersSent) return next(err);
  res.status(500).json({ error: err.message || 'Internal Server Error' });
});

// SPA Fallback
app.use((req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
