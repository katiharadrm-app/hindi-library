// ==========================================
// Cloudflare Pages Serverless Edge API Router
// Backed by Cloudflare D1 SQLite Database
// ==========================================

// Safe D1 Wrapper: Converts any JavaScript `undefined` value passed to .bind() into `null`
function wrapDb(rawDb) {
  return {
    prepare: (sql) => {
      const stmt = rawDb.prepare(sql);
      return {
        bind: (...args) => {
          const cleanArgs = args.map(arg => (arg === undefined ? null : arg));
          return stmt.bind(...cleanArgs);
        },
        all: () => stmt.all(),
        first: () => stmt.first(),
        run: () => stmt.run()
      };
    },
    batch: (stmts) => rawDb.batch(stmts)
  };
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

async function getUser(db, userId) {
  if (!userId) return null;
  try {
    const user = await db.prepare(`
      SELECT u.*, r.name as role_name, r.label as role_label, r.rank as role_rank
      FROM users u
      LEFT JOIN roles r ON u.role_id = r.id
      WHERE u.id = ?
    `).bind(userId).first();
    if (!user) return null;
    delete user.password;

    const permsRes = await db.prepare(`
      SELECT p.code
      FROM role_permissions rp
      JOIN permissions p ON rp.permission_id = p.id
      WHERE rp.role_id = ?
    `).bind(user.role_id).all();

    user.permissions = (permsRes.results || []).map(row => row.code);
    return user;
  } catch (e) {
    return null;
  }
}

async function logAction(db, userId, actorName, action, entity, entityId, details, ip) {
  try {
    const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
    await db.prepare(`
      INSERT INTO logs (user_id, actor_name, action, entity, entity_id, details, ip, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(userId || null, actorName || 'System', action || 'unknown', entity || null, entityId || null, details || null, ip || 'Cloudflare Edge', now).run();
  } catch (e) {
    console.error('Log error:', e);
  }
}

function parseCookies(header) {
  const cookies = {};
  if (!header) return cookies;
  header.split(';').forEach(cookie => {
    const parts = cookie.split('=');
    cookies[parts[0].trim()] = (parts[1] || '').trim();
  });
  return cookies;
}

function jsonResponse(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...headers
    }
  });
}

export async function onRequest(context) {
  const { request, env } = context;
  const rawDb = env.DB;
  if (!rawDb) {
    return jsonResponse({ error: 'Cloudflare D1 Database binding (DB) missing' }, 500);
  }
  const db = wrapDb(rawDb);


  const url = new URL(request.url);
  const path = url.pathname; // e.g. /api/books
  const method = request.method;
  const ip = request.headers.get('CF-Connecting-IP') || 'Cloudflare';

  // Parse Cookie for auth
  const cookies = parseCookies(request.headers.get('Cookie'));
  const sessionId = cookies.kmhp_session;
  const user = await getUser(db, sessionId);

  // Helper for permission
  function hasPerm(perm) {
    return user && user.permissions && user.permissions.includes(perm);
  }

  try {
    // ==========================================
    // PUBLIC API ENDPOINTS
    // ==========================================
    if (path === '/api/public/settings' && method === 'GET') {
      const rows = await db.prepare(`SELECT key, value FROM settings`).all();
      const settings = {};
      (rows.results || []).forEach(r => { settings[r.key] = r.value; });
      return jsonResponse({ settings });
    }

    if (path === '/api/books/categories' && method === 'GET') {
      const rows = await db.prepare(`SELECT DISTINCT category FROM books WHERE category IS NOT NULL AND category != '' ORDER BY category`).all();
      const categories = (rows.results || []).map(r => r.category);
      return jsonResponse({ categories });
    }

    if (path === '/api/books/merge-categories' && method === 'POST') {
      if (!hasPerm('books.serial')) return jsonResponse({ error: 'केवल प्रधान प्रबंधक को श्रेणियाँ मिलाने की अनुमति है' }, 403);
      const { sources, target } = await request.json().catch(() => ({}));
      if (!sources || !sources.length || !target || !target.trim()) {
        return jsonResponse({ error: 'अमान्य डेटा' }, 400);
      }
      
      const placeholders = sources.map(() => '?').join(',');
      const rows = await db.prepare(`SELECT id, title, author, publisher FROM books WHERE category IN (${placeholders})`).bind(...sources).all();
      const booksToUpdate = rows.results || [];
      
      if (booksToUpdate.length > 0) {
        const targetCat = target.trim();
        const stmts = [];
        for (const b of booksToUpdate) {
          const roman = hindiToRoman([b.title, b.author, targetCat, b.publisher].filter(Boolean).join(' '));
          stmts.push(db.prepare(`UPDATE books SET category = ?, search_roman = ? WHERE id = ?`).bind(targetCat, roman, b.id));
        }
        await db.batch(stmts);
        await logAction(db, user.id, user.full_name, 'categories.merge', 'books', null, `Merged categories into ${targetCat}`, ip);
      }
      
      return jsonResponse({ success: true, updated: booksToUpdate.length });
    }

    if (path === '/api/books' && method === 'GET') {
      const q = url.searchParams.get('q');
      const category = url.searchParams.get('category');
      const library_id = url.searchParams.get('library_id');
      const has_cover = url.searchParams.get('has_cover');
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
      if (library_id && library_id !== 'all') {
        sql += ` AND b.library_id = ?`;
        params.push(library_id);
      }
      if (has_cover === 'yes') {
        sql += ` AND b.cover_image IS NOT NULL AND TRIM(b.cover_image) != ''`;
      } else if (has_cover === 'no') {
        sql += ` AND (b.cover_image IS NULL OR TRIM(b.cover_image) = '')`;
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
      const stmt = db.prepare(sql);
      const books = await (params.length ? stmt.bind(...params) : stmt).all();
      return jsonResponse({ books: books.results || [] });
    }

    if (path === '/api/books/rebuild-roman' && method === 'POST') {
      if (!hasPerm('books.manage')) return jsonResponse({ error: 'अनुमति नहीं है' }, 403);
      const rows = await db.prepare(`SELECT id, title, author, category, publisher FROM books WHERE search_roman IS NULL OR search_roman = '' LIMIT 500`).all();
      const booksToUpdate = rows.results || [];
      if (!booksToUpdate.length) return jsonResponse({ success: true, updated: 0, message: 'सभी पुस्तकों में रोमन सर्च डेटा उपलब्ध है।' });
      
      const stmts = [];
      for (const b of booksToUpdate) {
        const roman = hindiToRoman([b.title, b.author, b.category, b.publisher].filter(Boolean).join(' '));
        stmts.push(db.prepare(`UPDATE books SET search_roman = ? WHERE id = ?`).bind(roman, b.id));
      }
      if (stmts.length) {
        await db.batch(stmts);
      }
      return jsonResponse({ success: true, updated: stmts.length });
    }

    // Cover Search
    if (path === '/api/books/cover-search' && method === 'GET') {
      if (!hasPerm('books.manage')) return jsonResponse({ error: 'अनुमति नहीं है' }, 403);
      const title = url.searchParams.get('title') || '';
      const author = url.searchParams.get('author') || '';
      const query = [title, author].filter(Boolean).join(' ').trim();
      if (!query) return jsonResponse({ results: [] });

      const results = [];
      const seenUrls = new Set();
      const headers = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' };

      const fetchDDG = async (qStr) => {
        try {
          const res1 = await fetch('https://duckduckgo.com/?q=' + encodeURIComponent(qStr), { headers }).catch(() => null);
          if (!res1 || !res1.ok) return [];
          const html = await res1.text();
          const vqdMatch = html.match(/vqd="([^"]+)"/) || html.match(/vqd=([^&"]+)/);
          if (!vqdMatch) return [];
          const vqd = vqdMatch[1];
          const res2 = await fetch(`https://duckduckgo.com/i.js?l=us-en&o=json&q=${encodeURIComponent(qStr)}&vqd=${vqd}&f=,,,&p=1`, {
            headers: { ...headers, 'Referer': 'https://duckduckgo.com/' }
          }).catch(() => null);
          if (!res2 || !res2.ok) return [];
          const data = await res2.json().catch(() => ({}));
          return (data.results || []).slice(0, 16).map(r => ({
            thumbnail: r.thumbnail || r.image,
            url: r.image,
            source: r.title ? r.title.slice(0, 45) : (title || 'वेब खोज (Web Search)')
          }));
        } catch (e) {
          return [];
        }
      };

      try {
        const [ddgRes, ddgRes2, gRes, olRes] = await Promise.all([
          fetchDDG(query + ' book cover'),
          title && title !== query ? fetchDDG(title + ' पुस्तक आवरण') : Promise.resolve([]),
          fetch(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}&maxResults=10`, { headers }).then(r => r.json()).catch(() => ({})),
          fetch(`https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=10`, { headers }).then(r => r.json()).catch(() => ({}))
        ]);

        for (const item of [...ddgRes, ...ddgRes2]) {
          if (item.url && !seenUrls.has(item.url)) {
            seenUrls.add(item.url);
            results.push(item);
          }
        }

        if (gRes && gRes.items) {
          for (const item of gRes.items) {
            const vi = item.volumeInfo || {};
            let thumb = vi.imageLinks ? (vi.imageLinks.thumbnail || vi.imageLinks.smallThumbnail) : null;
            if (thumb) {
              thumb = thumb.replace(/^http:/, 'https:');
              if (!seenUrls.has(thumb)) {
                seenUrls.add(thumb);
                results.push({
                  thumbnail: thumb,
                  url: thumb,
                  source: `${vi.title || title} (${(vi.authors || []).join(', ') || 'Google Books'})`
                });
              }
            }
          }
        }

        if (olRes && olRes.docs) {
          for (const doc of olRes.docs) {
            if (doc.cover_i) {
              const imgUrl = `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`;
              const thumbUrl = `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`;
              if (!seenUrls.has(imgUrl)) {
                seenUrls.add(imgUrl);
                results.push({
                  thumbnail: thumbUrl,
                  url: imgUrl,
                  source: `${doc.title || title} (${(doc.author_name || []).join(', ') || 'OpenLibrary'})`
                });
              }
            }
          }
        }
      } catch (e) {
        console.error('Cover search error:', e);
      }
      return jsonResponse({ results });
    }

    // Fetch image to base64
    if (path === '/api/books/fetch-image' && method === 'GET') {
      if (!hasPerm('books.manage')) return jsonResponse({ error: 'अनुमति नहीं है' }, 403);
      const imgUrl = url.searchParams.get('url');
      if (!imgUrl) return jsonResponse({ error: 'URL missing' }, 400);
      try {
        const r = await fetch(imgUrl, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' } });
        if (!r.ok) throw new Error('Fetch failed');
        const buf = await r.arrayBuffer();
        let binary = '';
        const bytes = new Uint8Array(buf);
        for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
        const base64 = btoa(binary);
        const mime = r.headers.get('content-type') || 'image/jpeg';
        return jsonResponse({ dataUrl: `data:${mime};base64,${base64}` });
      } catch (e) {
        return jsonResponse({ error: 'चित्र लोड नहीं हो सका' }, 500);
      }
    }

    // Single Book GET
    if (path.match(/^\/api\/books\/(\d+)$/) && method === 'GET') {
      const bookId = path.match(/^\/api\/books\/(\d+)$/)[1];
      const book = await db.prepare(`
        SELECT b.*, l.name as library_name, l.code as library_code
        FROM books b
        LEFT JOIN libraries l ON b.library_id = l.id
        WHERE b.id = ?
      `).bind(bookId).first();
      if (!book) return jsonResponse({ error: 'पुस्तक नहीं मिली' }, 404);
      return jsonResponse({ book });
    }

    // Libraries GET
    if (path === '/api/libraries' && method === 'GET') {
      const rows = await db.prepare(`
        SELECT l.*, COUNT(b.id) as book_count
        FROM libraries l
        LEFT JOIN books b ON l.id = b.library_id
        GROUP BY l.id
        ORDER BY l.name ASC
      `).all();
      return jsonResponse({ libraries: rows.results || [] });
    }

    // Public Writings GET (मेरी रचना — Approved for Public Viewing)
    if (path === '/api/public/writings' && method === 'GET') {
      const q = (url.searchParams.get('q') || '').trim();
      const category = url.searchParams.get('category') || '';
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
      if (q) {
        sql += ` AND (title LIKE ? OR author_name LIKE ? OR category LIKE ? OR content LIKE ?)`;
        params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
      }
      sql += ` ORDER BY id DESC`;
      const stmt = db.prepare(sql);
      const rows = await (params.length ? stmt.bind(...params) : stmt).all();
      return jsonResponse({ writings: rows.results || [] });
    }

    // ==========================================
    // AUTH ENDPOINTS
    // ==========================================
    if (path === '/api/auth/me' && method === 'GET') {
      return jsonResponse({ user: user || null });
    }

    if (path === '/api/auth/login' && method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const identifier = body.identifier || body.email || body.username;
      const password = body.password;
      if (!identifier || !password) {
        return jsonResponse({ error: 'ईमेल/यूज़रनेम और पासवर्ड आवश्यक है' }, 400);
      }
      const u = await db.prepare(`SELECT * FROM users WHERE (email = ? OR username = ?) AND password = ?`).bind(identifier, identifier, password).first();
      if (!u) {
        return jsonResponse({ error: 'ईमेल या पासवर्ड गलत है' }, 401);
      }
      if (u.status === 'pending') {
        return jsonResponse({ error: 'आपका खाता अभी प्रशासक की स्वीकृति हेतु लंबित है।' }, 403);
      }
      if (u.status === 'rejected') {
        return jsonResponse({ error: 'आपका पंजीकरण अस्वीकृत कर दिया गया है।' }, 403);
      }
      if (u.status !== 'active') {
        return jsonResponse({ error: 'खाता निष्क्रिय है' }, 403);
      }
      const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
      await db.prepare(`UPDATE users SET last_login_at = ? WHERE id = ?`).bind(now, u.id).run();
      const fullUser = await getUser(db, u.id);
      await logAction(db, u.id, u.full_name, 'auth.login', 'user', u.id, 'Successful login', ip);

      return jsonResponse({ success: true, user: fullUser }, 200, {
        'Set-Cookie': `kmhp_session=${u.id}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000`
      });
    }
    if (path === '/api/auth/forgot-password' && method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const identifier = body.identifier || body.email || body.username;
      if (!identifier) return jsonResponse({ error: 'ईमेल या यूज़रनेम आवश्यक है' }, 400);

      const u = await db.prepare(`SELECT * FROM users WHERE email = ? OR username = ?`).bind(identifier, identifier).first();
      if (!u) return jsonResponse({ error: 'उपयोगकर्ता नहीं मिला' }, 404);

      const otp = Math.floor(1000 + Math.random() * 9000).toString();
      const expiry = new Date(Date.now() + 15 * 60000).toISOString().replace('T', ' ').slice(0, 19);

      await db.prepare(`UPDATE users SET reset_otp = ?, reset_otp_expiry = ? WHERE id = ?`).bind(otp, expiry, u.id).run();

      // Send email via Google Apps Script Web App
      try {
        const gasUrl = 'https://script.google.com/macros/s/AKfycbwPr3kPO2t9zOchdj85M5Mz9WkpH8LnBvkLWAZJjcSKts4FtgN3Rz3nh9k1KSt26SyC/exec';
        const emailRes = await fetch(gasUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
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
        const emailData = await emailRes.json().catch(() => ({}));
        if (emailData.error) {
          console.error('Failed to send email via GAS:', emailData.error);
        }
      } catch (err) {
        console.error('Error sending email via GAS:', err);
      }

      let maskedEmail = u.email;
      if (maskedEmail && maskedEmail.includes('@')) {
        const [local, domain] = maskedEmail.split('@');
        let mLocal = local;
        if (local.length > 6) mLocal = local.substring(0, 3) + '***' + local.substring(local.length - 3);
        else if (local.length > 3) mLocal = local.substring(0, 2) + '***' + local.substring(local.length - 1);
        else mLocal = local.substring(0, 1) + '***';
        maskedEmail = mLocal + '@' + domain;
      }

      return jsonResponse({ success: true, message: `OTP आपके पंजीकृत ईमेल पर भेजा गया है`, maskedEmail: maskedEmail });
    }

    if (path === '/api/auth/reset-password' && method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const identifier = body.identifier;
      const otp = body.otp;
      const new_password = body.new_password;

      if (!identifier || !otp || !new_password) return jsonResponse({ error: 'सभी फ़ील्ड आवश्यक हैं' }, 400);

      const u = await db.prepare(`SELECT * FROM users WHERE email = ? OR username = ?`).bind(identifier, identifier).first();
      if (!u) return jsonResponse({ error: 'उपयोगकर्ता नहीं मिला' }, 404);

      if (u.reset_otp !== otp) return jsonResponse({ error: 'OTP गलत है' }, 400);

      const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
      if (!u.reset_otp_expiry || u.reset_otp_expiry < now) return jsonResponse({ error: 'OTP समाप्त हो गया है' }, 400);

      await db.prepare(`UPDATE users SET password = ?, reset_otp = NULL, reset_otp_expiry = NULL WHERE id = ?`).bind(new_password, u.id).run();
      await logAction(db, u.id, u.full_name, 'auth.reset_password', 'user', u.id, 'Password reset via OTP', ip);

      return jsonResponse({ success: true, message: 'पासवर्ड सफलतापूर्वक बदल दिया गया है' });
    }

    if (path === '/api/auth/logout' && method === 'POST') {
      if (user) await logAction(db, user.id, user.full_name, 'auth.logout', 'user', user.id, 'Logout', ip);
      return jsonResponse({ success: true }, 200, {
        'Set-Cookie': `kmhp_session=; Path=/; HttpOnly; Max-Age=0`
      });
    }

    if (path === '/api/auth/register' && method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const { email, username, password, full_name, department, phone, hrms_id, designation, posting_place, supervisor } = body || {};
      if (!email || !password || !full_name || !department || !phone || !hrms_id || !designation || !posting_place || !supervisor) {
        return jsonResponse({ error: 'सभी आवश्यक फ़ील्ड भरें' }, 400);
      }
      if (!/^[A-Za-z]{6}$/.test(hrms_id)) return jsonResponse({ error: 'HRMS ID केवल ६ अंग्रेज़ी अक्षर होने चाहिए' }, 400);
      if (!/^\d{10}$/.test(phone)) return jsonResponse({ error: 'फ़ोन नंबर १० अंकों का होना चाहिए' }, 400);

      const exists = await db.prepare(`SELECT id FROM users WHERE email = ? OR (username IS NOT NULL AND username = ?)`).bind(email, username || email).first();
      if (exists) return jsonResponse({ error: 'यह ईमेल या यूज़रनेम पहले से पंजीकृत है' }, 400);

      const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
      const res = await db.prepare(`
        INSERT INTO users (email, username, password, full_name, department, phone, hrms_id, designation, posting_place, supervisor, role_id, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 3, 'pending', ?)
      `).bind(email, username || email.split('@')[0], password, full_name, department, phone, hrms_id.toUpperCase(), designation, posting_place, supervisor, now).run();

      const newId = res.meta.last_row_id;
      const fullUser = await getUser(db, newId);
      await logAction(db, newId, full_name, 'auth.register', 'user', newId, 'New registration (pending)', ip);

      return jsonResponse({ success: true, message: 'पंजीकरण हो गया है, कृपया प्रशासक की स्वीकृति की प्रतीक्षा करें।' }, 200);
    }

    // ==========================================
    // PROTECTED ENDPOINTS (Require Auth)
    // ==========================================
    if (!user) {
      return jsonResponse({ error: 'लॉगिन आवश्यक है' }, 401);
    }

    // Libraries Manage
    if (path === '/api/libraries' && method === 'POST') {
      if (!hasPerm('libraries.manage')) return jsonResponse({ error: 'अनुमति नहीं है' }, 403);
      const b = await request.json();
      if (!b.name || !b.name.trim()) return jsonResponse({ error: 'पुस्तकालय का नाम अनिवार्य है' }, 400);
      const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
      const res = await db.prepare(`INSERT INTO libraries (name, code, location, description, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?)`).bind(
        b.name.trim(), b.code || null, b.location || null, b.description || null, b.is_active ? 1 : 0, now
      ).run();
      await logAction(db, user.id, user.full_name, 'library.create', 'library', res.meta.last_row_id, `पुस्तकालय जोड़ा: ${b.name}`, ip);
      return jsonResponse({ success: true, id: res.meta.last_row_id });
    }

    if (path.match(/^\/api\/libraries\/(\d+)$/) && method === 'PUT') {
      if (!hasPerm('libraries.manage')) return jsonResponse({ error: 'अनुमति नहीं है' }, 403);
      const libId = path.match(/^\/api\/libraries\/(\d+)$/)[1];
      const b = await request.json();
      await db.prepare(`UPDATE libraries SET name = ?, code = ?, location = ?, description = ?, is_active = ? WHERE id = ?`).bind(
        b.name.trim(), b.code || null, b.location || null, b.description || null, b.is_active ? 1 : 0, libId
      ).run();
      await logAction(db, user.id, user.full_name, 'library.update', 'library', libId, `पुस्तकालय अद्यतन`, ip);
      return jsonResponse({ success: true });
    }

    if (path.match(/^\/api\/libraries\/(\d+)$/) && method === 'DELETE') {
      if (!hasPerm('libraries.manage')) return jsonResponse({ error: 'अनुमति नहीं है' }, 403);
      const libId = path.match(/^\/api\/libraries\/(\d+)$/)[1];
      await db.prepare(`DELETE FROM libraries WHERE id = ?`).bind(libId).run();
      await logAction(db, user.id, user.full_name, 'library.delete', 'library', libId, `पुस्तकालय हटाया`, ip);
      return jsonResponse({ success: true });
    }

    // Books Manage
    if (path === '/api/books' && method === 'POST') {
      if (!hasPerm('books.manage')) return jsonResponse({ error: 'अनुमति नहीं है' }, 403);
      const b = await request.json();
      if (!b.library_id) return jsonResponse({ error: 'कृपया पुस्तकालय चुनें (पुस्तकालय अनिवार्य है)' }, 400);
      
      let sn = b.serial_number ? String(b.serial_number).trim() : '';
      if (sn !== '') {
        if (!/^\d+$/.test(sn)) return jsonResponse({ error: 'क्रम संख्या केवल संख्यात्मक (Numerical) होनी चाहिए' }, 400);
        const dup = await db.prepare(`SELECT id FROM books WHERE library_id = ? AND serial_number = ?`).bind(b.library_id, sn).first();
        if (dup) return jsonResponse({ error: `इस पुस्तकालय में क्रम संख्या ${sn} पहले से मौजूद है!` }, 400);
      } else {
        const rows = await db.prepare(`SELECT serial_number FROM books WHERE library_id = ? AND serial_number IS NOT NULL`).bind(b.library_id).all();
        let max = 0;
        for (const r of (rows.results || [])) {
          const num = parseInt(r.serial_number, 10);
          if (!isNaN(num) && num > max) max = num;
        }
        sn = String(max + 1);
      }

      const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
      const roman = b.search_roman || hindiToRoman([b.title, b.author, b.category, b.publisher].filter(Boolean).join(' '));
      const res = await db.prepare(`
        INSERT INTO books (
          title, author, isbn, category, description, cover_gradient, total_copies, available_copies,
          published_year, publisher, pages, language, rating, created_at, created_by, search_roman,
          library_id, serial_number, cover_image, back_image, preface_image
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        b.title, b.author, b.isbn || null, b.category || 'विविध', b.description || null, b.cover_gradient || 'sahitya',
        b.total_copies || 1, b.available_copies || b.total_copies || 1, b.published_year || null, b.publisher || null,
        b.pages || null, b.language || 'हिन्दी', b.rating || 0, now, user.id, roman,
        b.library_id, sn, b.cover_image || null, b.back_image || null, b.preface_image || null
      ).run();

      const newBook = await db.prepare(`SELECT * FROM books WHERE id = ?`).bind(res.meta.last_row_id).first();
      await logAction(db, user.id, user.full_name, 'book.create', 'book', res.meta.last_row_id, `पुस्तक जोड़ी: ${b.title}`, ip);
      return jsonResponse({ book: newBook });
    }

    if (path.match(/^\/api\/books\/(\d+)$/) && method === 'PUT') {
      if (!hasPerm('books.manage')) return jsonResponse({ error: 'अनुमति नहीं है' }, 403);
      const bookId = path.match(/^\/api\/books\/(\d+)$/)[1];
      const b = await request.json();
      if (!b.library_id) return jsonResponse({ error: 'कृपया पुस्तकालय चुनें (पुस्तकालय अनिवार्य है)' }, 400);

      let sn = b.serial_number ? String(b.serial_number).trim() : '';
      if (sn !== '') {
        if (!/^\d+$/.test(sn)) return jsonResponse({ error: 'क्रम संख्या केवल संख्यात्मक (Numerical) होनी चाहिए' }, 400);
        const dup = await db.prepare(`SELECT id FROM books WHERE library_id = ? AND serial_number = ? AND id != ?`).bind(b.library_id, sn, bookId).first();
        if (dup) return jsonResponse({ error: `इस पुस्तकालय में क्रम संख्या ${sn} पहले से मौजूद है!` }, 400);
      } else {
        const rows = await db.prepare(`SELECT serial_number FROM books WHERE library_id = ? AND serial_number IS NOT NULL`).bind(b.library_id).all();
        let max = 0;
        for (const r of (rows.results || [])) {
          const num = parseInt(r.serial_number, 10);
          if (!isNaN(num) && num > max) max = num;
        }
        sn = String(max + 1);
      }

      const roman = b.search_roman || hindiToRoman([b.title, b.author, b.category, b.publisher].filter(Boolean).join(' '));
      await db.prepare(`
        UPDATE books SET
          title = ?, author = ?, isbn = ?, category = ?, description = ?, cover_gradient = ?, total_copies = ?,
          available_copies = ?, published_year = ?, publisher = ?, pages = ?, language = ?, rating = ?, search_roman = ?,
          library_id = ?, serial_number = ?
        WHERE id = ?
      `).bind(
        b.title, b.author, b.isbn || null, b.category || 'विविध', b.description || null, b.cover_gradient || 'sahitya',
        b.total_copies || 1, b.available_copies || b.total_copies || 1, b.published_year || null, b.publisher || null,
        b.pages || null, b.language || 'हिन्दी', b.rating || 0, roman,
        b.library_id, sn, bookId
      ).run();

      const updated = await db.prepare(`SELECT * FROM books WHERE id = ?`).bind(bookId).first();
      await logAction(db, user.id, user.full_name, 'book.update', 'book', bookId, `पुस्तक अद्यतन`, ip);
      return jsonResponse({ book: updated });
    }

    if (path.match(/^\/api\/books\/(\d+)\/images$/) && method === 'PUT') {
      if (!hasPerm('books.manage')) return jsonResponse({ error: 'अनुमति नहीं है' }, 403);
      const bookId = path.match(/^\/api\/books\/(\d+)\/images$/)[1];
      const body = await request.json();
      const { cover_image, back_image, preface_image } = body;
      const updates = [];
      const params = [];
      if (cover_image !== undefined) { updates.push('cover_image = ?'); params.push(cover_image || null); }
      if (back_image !== undefined) { updates.push('back_image = ?'); params.push(back_image || null); }
      if (preface_image !== undefined) { updates.push('preface_image = ?'); params.push(preface_image || null); }
      if (updates.length) {
        params.push(bookId);
        await db.prepare(`UPDATE books SET ${updates.join(', ')} WHERE id = ?`).bind(...params).run();
        await logAction(db, user.id, user.full_name, 'book.images', 'book', bookId, 'पुस्तक चित्र अद्यतन', ip);
      }
      const updated = await db.prepare(`SELECT * FROM books WHERE id = ?`).bind(bookId).first();
      return jsonResponse({ book: updated });
    }

    if (path.match(/^\/api\/books\/(\d+)$/) && method === 'DELETE') {
      if (user.role_id !== 1) return jsonResponse({ error: 'केवल सुपरएडमिन पुस्तकें हटा सकते हैं' }, 403);
      const bookId = path.match(/^\/api\/books\/(\d+)$/)[1];
      await db.prepare(`DELETE FROM books WHERE id = ?`).bind(bookId).run();
      await logAction(db, user.id, user.full_name, 'book.delete', 'book', bookId, 'पुस्तक हटाई गई', ip);
      return jsonResponse({ success: true });
    }

    if (path === '/api/books/bulk-delete' && method === 'POST') {
      if (user.role_id !== 1) return jsonResponse({ error: 'केवल सुपरएडमिन पुस्तकें हटा सकते हैं' }, 403);
      const { ids } = await request.json();
      let deletedCount = 0;
      if (Array.isArray(ids) && ids.length) {
        const placeholders = ids.map(() => '?').join(',');
        const res = await db.prepare(`DELETE FROM books WHERE id IN (${placeholders})`).bind(...ids).run();
        deletedCount = res.meta.changes || ids.length;
        await logAction(db, user.id, user.full_name, 'book.bulk_delete', 'book', null, `${deletedCount} पुस्तकें हटाई गईं`, ip);
      }
      return jsonResponse({ success: true, deleted: deletedCount });
    }

    // Bulk Import
    if (path === '/api/books/import' && method === 'POST') {
      if (!hasPerm('books.manage')) return jsonResponse({ error: 'अनुमति नहीं है' }, 403);
      const { rows, books, library_id, cover_gradient } = await request.json();
      const items = Array.isArray(rows) ? rows : (Array.isArray(books) ? books : []);
      if (!items.length) return jsonResponse({ error: 'अमान्य डेटा' }, 400);
      if (!library_id) return jsonResponse({ error: 'कृपया पुस्तकालय चुनें (पुस्तकालय अनिवार्य है)' }, 400);

      const existingRows = await db.prepare(`SELECT serial_number FROM books WHERE library_id = ? AND serial_number IS NOT NULL`).bind(library_id).all();
      const seenSn = new Set((existingRows.results || []).map(r => String(r.serial_number).trim()));
      let maxSn = 0;
      for (const sn of seenSn) {
        const num = parseInt(sn, 10);
        if (!isNaN(num) && num > maxSn) maxSn = num;
      }

      const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
      let count = 0;
      const stmts = [];
      for (const item of items) {
        if (!item.title || !String(item.title).trim()) continue;
        let sn = item.serial_number ? String(item.serial_number).trim() : '';
        if (sn !== '' && /^\d+$/.test(sn)) {
          if (seenSn.has(sn)) { maxSn++; sn = String(maxSn); }
          else {
            const num = parseInt(sn, 10);
            if (num > maxSn) maxSn = num;
          }
        } else {
          maxSn++;
          sn = String(maxSn);
        }
        seenSn.add(sn);
        const roman = hindiToRoman([item.title, item.author, item.category, item.publisher].filter(Boolean).join(' '));
        stmts.push(db.prepare(`
          INSERT INTO books (title, author, category, total_copies, available_copies, published_year, publisher, pages, language, isbn, cover_gradient, library_id, serial_number, created_at, created_by, search_roman)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).bind(
          String(item.title).trim(), item.author || 'अज्ञात', item.category || 'विविध',
          parseInt(item.total_copies) || 1, parseInt(item.total_copies) || 1, item.published_year || null,
          item.publisher || null, item.pages || null, item.language || 'हिन्दी', item.isbn || null,
          cover_gradient || 'sahitya', library_id, sn, now, user.id, roman
        ));
        count++;
      }
      if (stmts.length) {
        await db.batch(stmts);
      }
      await logAction(db, user.id, user.full_name, 'book.import', 'book', null, `थोक आयात से ${count} पुस्तकें जोड़ी गईं`, ip);
      return jsonResponse({ success: true, count });
    }

    // ==========================================
    // REQUESTS / BORROWING ENDPOINTS
    // ==========================================
    if (path === '/api/requests' && method === 'GET') {
      const statusFilter = url.searchParams.get('status');
      let sql = `
        SELECT r.*, b.title as book_title, b.author as book_author,
               u.full_name as user_name, u.designation, u.department, u.department as user_department, u.phone as raw_user_phone,
               admin.full_name as admin_name, admin.phone as admin_phone
        FROM requests r
        JOIN books b ON r.book_id = b.id
        JOIN users u ON r.user_id = u.id
        LEFT JOIN users admin ON r.approved_by = admin.id
      `;
      const where = [];
      const params = [];
      if (!hasPerm('requests.approve') && !hasPerm('borrow.manage')) {
        where.push(`r.user_id = ?`);
        params.push(user.id);
      } else if (user.role_id !== 1) {
        where.push(`b.library_id IN (SELECT library_id FROM user_libraries WHERE user_id = ?)`);
        params.push(user.id);
      }
      if (statusFilter && statusFilter !== 'all') {
        where.push(`r.status = ?`);
        params.push(statusFilter);
      }
      if (where.length) {
        sql += ` WHERE ` + where.join(' AND ');
      }
      sql += ` ORDER BY r.id DESC`;
      const stmt = db.prepare(sql);
      const rows = await (params.length ? stmt.bind(...params) : stmt).all();
      const requests = (rows.results || []).map(r => {
        const canSeeMemberPhone = (r.status === 'approved' || r.status === 'returned') && (r.approved_by === user.id || user.role_id === 1);
        const { raw_user_phone, ...rest } = r;
        return {
          ...rest,
          user_phone: canSeeMemberPhone ? raw_user_phone : null
        };
      });
      return jsonResponse({ requests });
    }

    if (path === '/api/requests' && method === 'POST') {
      if (!hasPerm('requests.create')) return jsonResponse({ error: 'अनुमति नहीं है' }, 403);
      const { book_id } = await request.json();
      const book = await db.prepare(`SELECT * FROM books WHERE id = ?`).bind(book_id).first();
      if (!book) return jsonResponse({ error: 'पुस्तक नहीं मिली' }, 404);
      if (book.available_copies <= 0) return jsonResponse({ error: 'इस पुस्तक की कोई प्रति उपलब्ध नहीं है' }, 400);

      const active = await db.prepare(`SELECT id FROM requests WHERE user_id = ? AND book_id = ? AND status IN ('pending', 'approved')`).bind(user.id, book_id).first();
      if (active) return jsonResponse({ error: 'इस पुस्तक के लिए आपका अनुरोध पहले से सक्रिय है' }, 400);

      const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
      const res = await db.prepare(`INSERT INTO requests (user_id, book_id, status, created_at) VALUES (?, ?, 'pending', ?)`).bind(user.id, book_id, now).run();
      await logAction(db, user.id, user.full_name, 'request.create', 'request', res.meta.last_row_id, `Request for book #${book_id}`, ip);
      return jsonResponse({ success: true, id: res.meta.last_row_id });
    }

    if (path.match(/^\/api\/requests\/(\d+)\/cancel$/) && method === 'POST') {
      const reqId = path.match(/^\/api\/requests\/(\d+)\/cancel$/)[1];
      const reqItem = await db.prepare(`SELECT * FROM requests WHERE id = ?`).bind(reqId).first();
      if (!reqItem) return jsonResponse({ error: 'अनुरोध नहीं मिला' }, 404);
      if (reqItem.user_id !== user.id && !hasPerm('requests.approve')) return jsonResponse({ error: 'अनुमति नहीं है' }, 403);
      if (reqItem.status !== 'pending') return jsonResponse({ error: 'केवल लंबित अनुरोध रद्द किए जा सकते हैं' }, 400);

      const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
      await db.prepare(`UPDATE requests SET status = 'cancelled', updated_at = ? WHERE id = ?`).bind(now, reqId).run();
      await logAction(db, user.id, user.full_name, 'request.cancel', 'request', reqId, 'Request cancelled', ip);
      return jsonResponse({ success: true });
    }

    if (path.match(/^\/api\/requests\/(\d+)\/decision$/) && method === 'POST') {
      if (!hasPerm('requests.approve')) return jsonResponse({ error: 'अनुमति नहीं है' }, 403);
      const reqId = path.match(/^\/api\/requests\/(\d+)\/decision$/)[1];
      const { decision, due_date } = await request.json();
      if (!['approved', 'rejected'].includes(decision)) return jsonResponse({ error: 'अमान्य निर्णय' }, 400);
      const reqItem = await db.prepare(`
        SELECT r.*, b.library_id, u.full_name as user_name, u.phone as user_phone
        FROM requests r
        JOIN books b ON r.book_id = b.id
        JOIN users u ON r.user_id = u.id
        WHERE r.id = ?
      `).bind(reqId).first();
      if (!reqItem) return jsonResponse({ error: 'अनुरोध नहीं मिला' }, 404);
      if (reqItem.status !== 'pending') return jsonResponse({ error: 'यह अनुरोध अब लंबित नहीं है' }, 400);

      if (user.role_id !== 1) {
        const hasAccess = await db.prepare(`SELECT 1 FROM user_libraries WHERE user_id = ? AND library_id = ?`).bind(user.id, reqItem.library_id).first();
        if (!hasAccess) return jsonResponse({ error: 'इस लाइब्रेरी के अनुरोधों को स्वीकृत करने की अनुमति नहीं है' }, 403);
      }

      const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
      if (decision === 'approved') {
        const book = await db.prepare(`SELECT * FROM books WHERE id = ?`).bind(reqItem.book_id).first();
        if (book.available_copies <= 0) return jsonResponse({ error: 'पुस्तक उपलब्ध नहीं है' }, 400);
        await db.prepare(`UPDATE requests SET status = 'approved', approved_by = ?, due_date = ?, updated_at = ? WHERE id = ?`).bind(user.id, due_date || null, now, reqId).run();
        await db.prepare(`UPDATE books SET available_copies = available_copies - 1 WHERE id = ?`).bind(reqItem.book_id).run();
      } else {
        await db.prepare(`UPDATE requests SET status = 'rejected', approved_by = ?, updated_at = ? WHERE id = ?`).bind(user.id, now, reqId).run();
      }
      await logAction(db, user.id, user.full_name, `request.${decision}`, 'request', reqId, `Decision: ${decision}`, ip);
      return jsonResponse({
        success: true,
        user_name: decision === 'approved' ? reqItem.user_name : undefined,
        user_phone: decision === 'approved' ? reqItem.user_phone : undefined
      });
    }

    if (path.match(/^\/api\/requests\/(\d+)\/return$/) && method === 'POST') {
      if (!hasPerm('borrow.manage')) return jsonResponse({ error: 'अनुमति नहीं है' }, 403);
      const reqId = path.match(/^\/api\/requests\/(\d+)\/return$/)[1];
      const reqItem = await db.prepare(`SELECT * FROM requests WHERE id = ?`).bind(reqId).first();
      if (!reqItem) return jsonResponse({ error: 'अनुरोध नहीं मिला' }, 404);

      const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
      await db.prepare(`UPDATE requests SET status = 'returned', returned_at = ?, updated_at = ? WHERE id = ?`).bind(now, now, reqId).run();
      await db.prepare(`UPDATE books SET available_copies = MIN(total_copies, available_copies + 1) WHERE id = ?`).bind(reqItem.book_id).run();
      await logAction(db, user.id, user.full_name, 'request.return', 'request', reqId, 'Book returned', ip);
      return jsonResponse({ success: true });
    }

    // ==========================================
    // ADMIN ENDPOINTS
    // ==========================================
    if (path === '/api/admin/stats' && method === 'GET') {
      if (!hasPerm('reports.view')) return jsonResponse({ error: 'अनुमति नहीं है' }, 403);
      const tb = (await db.prepare(`SELECT COUNT(*) as c, SUM(total_copies) as tc, SUM(available_copies) as ac FROM books`).first()) || {};
      const tu = (await db.prepare(`SELECT COUNT(*) as c FROM users WHERE status='active'`).first()) || {};
      const tr = (await db.prepare(`SELECT COUNT(*) as c FROM requests WHERE status='pending'`).first()) || {};
      const ta = (await db.prepare(`SELECT COUNT(*) as c FROM requests WHERE status='approved'`).first()) || {};
      return jsonResponse({
        stats: {
          total_books: tb.c || 0,
          total_copies: tb.tc || 0,
          available_copies: tb.ac || 0,
          total_users: tu.c || 0,
          pending_requests: tr.c || 0,
          active_borrows: ta.c || 0,
        }
      });
    }

    if (path === '/api/admin/my-stats' && method === 'GET') {
      const tp = (await db.prepare(`SELECT COUNT(*) as c FROM requests WHERE user_id=? AND status='pending'`).bind(user.id).first()) || {};
      const ta = (await db.prepare(`SELECT COUNT(*) as c FROM requests WHERE user_id=? AND status='approved'`).bind(user.id).first()) || {};
      const tr = (await db.prepare(`SELECT COUNT(*) as c FROM requests WHERE user_id=? AND status='returned'`).bind(user.id).first()) || {};
      return jsonResponse({
        stats: {
          my_pending: tp.c || 0,
          my_borrowed: ta.c || 0,
          my_returned: tr.c || 0,
        }
      });
    }

    if (path === '/api/admin/users' && method === 'GET') {
      if (!hasPerm('users.view')) return jsonResponse({ error: 'अनुमति नहीं है' }, 403);
      const rows = await db.prepare(`
        SELECT u.id, u.email, u.username, u.full_name, u.department, u.phone, u.hrms_id, u.designation, u.posting_place, u.supervisor, u.role_id, u.status, u.created_at,
               r.name as role_name, r.label as role_label,
               (SELECT json_group_array(library_id) FROM user_libraries WHERE user_id = u.id) as library_ids
        FROM users u
        LEFT JOIN roles r ON u.role_id = r.id
        ORDER BY u.id ASC
      `).all();
      const users = (rows.results || []).map(u => ({ ...u, library_ids: JSON.parse(u.library_ids || '[]') }));
      return jsonResponse({ users });
    }

    if (path === '/api/admin/registrations' && method === 'GET') {
      if (!hasPerm('users.approve')) return jsonResponse({ error: 'अनुमति नहीं है' }, 403);
      const statusFilter = url.searchParams.get('status') || 'pending';
      let sql = `
        SELECT u.id, u.email, u.username, u.full_name, u.department, u.phone, u.hrms_id, u.designation, u.posting_place, u.supervisor, u.role_id, u.status, u.created_at
        FROM users u
      `;
      const params = [];
      if (statusFilter === 'all') {
        sql += ` WHERE u.status IN ('pending', 'active', 'rejected')`;
      } else {
        sql += ` WHERE u.status = ?`;
        params.push(statusFilter);
      }
      sql += ` ORDER BY u.created_at DESC`;
      const stmt = db.prepare(sql);
      const rows = await (params.length ? stmt.bind(...params) : stmt).all();
      return jsonResponse({ registrations: rows.results || [] });
    }

    if (path.match(/^\/api\/admin\/registrations\/(\d+)$/) && method === 'PUT') {
      if (!hasPerm('users.approve')) return jsonResponse({ error: 'अनुमति नहीं है' }, 403);
      const tgtId = Number(path.match(/^\/api\/admin\/registrations\/(\d+)$/)[1]);
      const { status } = await request.json().catch(() => ({}));
      if (status !== 'active' && status !== 'rejected') return jsonResponse({ error: 'अमान्य स्थिति' }, 400);
      
      await db.prepare(`UPDATE users SET status = ? WHERE id = ?`).bind(status, tgtId).run();
      await logAction(db, user.id, user.full_name, 'registration.approve', 'user', tgtId, `Registration ${status}`, ip);
      return jsonResponse({ success: true });
    }

    if (path === '/api/admin/users' && method === 'POST') {
      if (!hasPerm('users.manage')) return jsonResponse({ error: 'अनुमति नहीं है' }, 403);
      const body = await request.json().catch(() => ({}));
      const { email, username, password, full_name, department, phone, hrms_id, designation, posting_place, supervisor, role_id, library_ids } = body || {};
      if (!email || !password || !full_name) return jsonResponse({ error: 'सभी फ़ील्ड आवश्यक हैं' }, 400);
      const ex = await db.prepare(`SELECT id FROM users WHERE email = ? OR (username IS NOT NULL AND username = ?)`).bind(email, username || email).first();
      if (ex) return jsonResponse({ error: 'यह ईमेल या यूज़रनेम पहले से पंजीकृत है' }, 400);

      const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
      const res = await db.prepare(`
        INSERT INTO users (email, username, password, full_name, department, phone, hrms_id, designation, posting_place, supervisor, role_id, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)
      `).bind(email, username || email.split('@')[0], password, full_name, department || null, phone || null, hrms_id ? hrms_id.toUpperCase() : null, designation || null, posting_place || null, supervisor || null, role_id || 3, now).run();
      
      const newId = res.meta.last_row_id;
      if (Array.isArray(library_ids) && library_ids.length > 0) {
        const stmts = library_ids.map(lid => db.prepare(`INSERT INTO user_libraries (user_id, library_id) VALUES (?, ?)`).bind(newId, lid));
        await db.batch(stmts);
      }
      
      await logAction(db, user.id, user.full_name, 'user.create', 'user', newId, `Created user ${email}`, ip);
      return jsonResponse({ success: true });
    }

    if (path.match(/^\/api\/admin\/users\/(\d+)$/) && method === 'PUT') {
      if (!hasPerm('users.manage')) return jsonResponse({ error: 'अनुमति नहीं है' }, 403);
      const tgtId = path.match(/^\/api\/admin\/users\/(\d+)$/)[1];
      const body = await request.json().catch(() => ({}));
      const { full_name, username, email, department, phone, hrms_id, designation, posting_place, supervisor, role_id, status, library_ids } = body || {};
      await db.prepare(`
        UPDATE users SET full_name = ?, username = ?, email = ?, department = ?, phone = ?, hrms_id = ?, designation = ?, posting_place = ?, supervisor = ?, role_id = ?, status = ?
        WHERE id = ?
      `).bind(full_name, username || null, email || null, department || null, phone || null, hrms_id ? hrms_id.toUpperCase() : null, designation || null, posting_place || null, supervisor || null, role_id || 3, status || 'active', tgtId).run();
      
      if (Array.isArray(library_ids)) {
        const stmts = [db.prepare(`DELETE FROM user_libraries WHERE user_id = ?`).bind(tgtId)];
        library_ids.forEach(lid => stmts.push(db.prepare(`INSERT INTO user_libraries (user_id, library_id) VALUES (?, ?)`).bind(tgtId, lid)));
        await db.batch(stmts);
      }
      
      await logAction(db, user.id, user.full_name, 'user.update', 'user', tgtId, 'Updated user', ip);
      return jsonResponse({ success: true });
    }

    if (path.match(/^\/api\/admin\/users\/(\d+)$/) && method === 'DELETE') {
      if (!hasPerm('users.manage')) return jsonResponse({ error: 'अनुमति नहीं है' }, 403);
      const tgtId = Number(path.match(/^\/api\/admin\/users\/(\d+)$/)[1]);
      if (tgtId === 1) return jsonResponse({ error: 'मुख्य सुपर-एडमिन को नहीं हटाया जा सकता' }, 400);
      await db.prepare(`DELETE FROM users WHERE id = ?`).bind(tgtId).run();
      await logAction(db, user.id, user.full_name, 'user.delete', 'user', tgtId, 'Deleted user', ip);
      return jsonResponse({ success: true });
    }

    if (path === '/api/admin/roles' && method === 'GET') {
      if (!hasPerm('roles.view')) return jsonResponse({ error: 'अनुमति नहीं है' }, 403);
      const rolesRes = await db.prepare(`SELECT * FROM roles ORDER BY rank ASC`).all();
      const permsRes = await db.prepare(`SELECT * FROM permissions ORDER BY category, code`).all();
      const rpRes = await db.prepare(`SELECT * FROM role_permissions`).all();
      const userCounts = await db.prepare(`SELECT role_id, COUNT(*) as cnt FROM users GROUP BY role_id`).all();

      return jsonResponse({
        roles: rolesRes.results || [],
        permissions: permsRes.results || [],
        role_permissions: rpRes.results || [],
        user_counts: userCounts.results || []
      });
    }

    if (path.match(/^\/api\/admin\/roles\/(\d+)\/permissions$/) && method === 'PUT') {
      if (!hasPerm('roles.manage')) return jsonResponse({ error: 'अनुमति नहीं है' }, 403);
      const roleId = Number(path.match(/^\/api\/admin\/roles\/(\d+)\/permissions$/)[1]);
      if (roleId === 1) return jsonResponse({ error: 'सुपर-एडमिन की अनुमतियाँ नहीं बदली जा सकतीं' }, 400);
      const body = await request.json();
      const permissionIds = body.permission_ids || body.permissionIds;
      await db.prepare(`DELETE FROM role_permissions WHERE role_id = ?`).bind(roleId).run();
      if (Array.isArray(permissionIds) && permissionIds.length) {
        const stmts = permissionIds.map(pid => db.prepare(`INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)`).bind(roleId, pid));
        await db.batch(stmts);
      }
      await logAction(db, user.id, user.full_name, 'role.permissions', 'role', roleId, 'Updated permissions', ip);
      return jsonResponse({ success: true });
    }

    if (path === '/api/admin/settings' && method === 'GET') {
      if (!hasPerm('settings.manage')) return jsonResponse({ error: 'अनुमति नहीं है' }, 403);
      const rows = await db.prepare(`SELECT * FROM settings`).all();
      const settings = {};
      (rows.results || []).forEach(r => { settings[r.key] = r.value; });
      return jsonResponse({ settings });
    }

    if (path === '/api/admin/settings' && method === 'PUT') {
      if (!hasPerm('settings.manage')) return jsonResponse({ error: 'अनुमति नहीं है' }, 403);
      const body = await request.json();
      const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
      const stmts = Object.entries(body).map(([k, v]) => db.prepare(`
        INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
      `).bind(k, String(v), now));
      if (stmts.length) await db.batch(stmts);
      await logAction(db, user.id, user.full_name, 'settings.update', 'settings', null, 'Updated app settings', ip);
      return jsonResponse({ success: true });
    }

    if (path === '/api/admin/logs' && method === 'GET') {
      if (!hasPerm('logs.view')) return jsonResponse({ error: 'अनुमति नहीं है' }, 403);
      const limit = Number(url.searchParams.get('limit')) || 100;
      const rows = await db.prepare(`
        SELECT l.*, u.email as user_email
        FROM logs l
        LEFT JOIN users u ON l.user_id = u.id
        ORDER BY l.id DESC LIMIT ?
      `).bind(limit).all();
      return jsonResponse({ logs: rows.results || [] });
    }

    // ==========================================
    // मेरी रचना (WRITINGS MODULE) ENDPOINTS
    // ==========================================
    if (path === '/api/writings' && method === 'GET') {
      const myRows = await db.prepare(`
        SELECT * FROM writings WHERE user_id = ? ORDER BY id DESC
      `).bind(user.id).all();

      let allWritings = [];
      if (user.role_id === 1) {
        const allRows = await db.prepare(`
          SELECT * FROM writings ORDER BY id DESC
        `).all();
        allWritings = allRows.results || [];
      }
      return jsonResponse({
        my_writings: myRows.results || [],
        all_writings: allWritings
      });
    }

    if (path === '/api/writings' && method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const title = (body.title || '').trim();
      const category = (body.category || 'कविता').trim();
      const content = (body.content || '').trim();
      const forPublic = body.for_public_viewing ? 1 : 0;
      const forMagazine = body.for_magazine ? 1 : 0;

      if (!title || !content) {
        return jsonResponse({ error: 'रचना का शीर्षक और विषय-वस्तु आवश्यक है' }, 400);
      }
      if (!forPublic && !forMagazine) {
        return jsonResponse({ error: 'कृपया कम से कम एक विकल्प चुनें (सार्वजनिक पठन या पत्रिका प्रकाशन)' }, 400);
      }

      const publicStatus = forPublic ? 'pending' : 'none';
      const magazineStatus = forMagazine ? 'pending' : 'none';
      const now = new Date().toISOString().replace('T', ' ').slice(0, 19);

      const res = await db.prepare(`
        INSERT INTO writings (
          user_id, author_name, department, designation, title, category, content,
          for_public_viewing, for_magazine, public_status, magazine_status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        user.id,
        user.full_name,
        user.department || null,
        user.designation || null,
        title,
        category,
        content,
        forPublic,
        forMagazine,
        publicStatus,
        magazineStatus,
        now
      ).run();

      await logAction(db, user.id, user.full_name, 'writing.create', 'writing', res.meta.last_row_id, `Submitted writing: ${title}`, ip);
      return jsonResponse({ success: true, id: res.meta.last_row_id });
    }

    if (path.match(/^\/api\/writings\/(\d+)$/) && method === 'DELETE') {
      const wId = Number(path.match(/^\/api\/writings\/(\d+)$/)[1]);
      const item = await db.prepare(`SELECT * FROM writings WHERE id = ?`).bind(wId).first();
      if (!item) return jsonResponse({ error: 'रचना नहीं मिली' }, 404);
      if (item.user_id !== user.id && user.role_id !== 1) {
        return jsonResponse({ error: 'अनुमति नहीं है' }, 403);
      }
      await db.prepare(`DELETE FROM writings WHERE id = ?`).bind(wId).run();
      await logAction(db, user.id, user.full_name, 'writing.delete', 'writing', wId, `Deleted writing #${wId}`, ip);
      return jsonResponse({ success: true });
    }

    if (path.match(/^\/api\/writings\/(\d+)\/decision$/) && method === 'POST') {
      if (user.role_id !== 1) {
        return jsonResponse({ error: 'केवल सुपर-एडमिन ही रचना स्वीकृत कर सकते हैं' }, 403);
      }
      const wId = Number(path.match(/^\/api\/writings\/(\d+)\/decision$/)[1]);
      const item = await db.prepare(`SELECT * FROM writings WHERE id = ?`).bind(wId).first();
      if (!item) return jsonResponse({ error: 'रचना नहीं मिली' }, 404);

      const body = await request.json().catch(() => ({}));
      const target = body.target; // 'public' | 'magazine' | 'both'
      const decision = body.decision; // 'approved' | 'rejected'
      const adminNote = body.admin_note !== undefined ? body.admin_note : item.admin_note;

      if (!['approved', 'rejected'].includes(decision)) {
        return jsonResponse({ error: 'अमान्य निर्णय' }, 400);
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
        return jsonResponse({ error: 'अमान्य लक्ष्य' }, 400);
      }

      const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
      await db.prepare(`
        UPDATE writings
        SET public_status = ?, magazine_status = ?, admin_note = ?, approved_by = ?, approved_at = ?
        WHERE id = ?
      `).bind(newPublicStatus, newMagazineStatus, adminNote || null, user.id, now, wId).run();

      await logAction(db, user.id, user.full_name, `writing.${target}.${decision}`, 'writing', wId, `Writing #${wId} ${target}: ${decision}`, ip);
      return jsonResponse({ success: true, public_status: newPublicStatus, magazine_status: newMagazineStatus });
    }

    return jsonResponse({ error: 'Endpoint not found on Cloudflare Edge' }, 404);
  } catch (err) {
    console.error('Cloudflare Edge API Error:', err);
    return jsonResponse({ error: err.message || 'Server error' }, 500);
  }
}
