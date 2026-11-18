const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');

if (fs.existsSync('library.db')) {
  fs.unlinkSync('library.db');
}

const db = new DatabaseSync('library.db');

db.exec(`
  CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE,
    username TEXT UNIQUE,
    password TEXT,
    full_name TEXT,
    role_id INTEGER,
    department TEXT,
    phone TEXT,
    hrms_id TEXT,
    designation TEXT,
    posting_place TEXT,
    supervisor TEXT,
    avatar_color TEXT,
    status TEXT DEFAULT 'active',
    created_at TEXT,
    last_login_at TEXT
  );

  CREATE TABLE roles (
    id INTEGER PRIMARY KEY,
    name TEXT UNIQUE,
    label TEXT,
    description TEXT,
    rank INTEGER,
    is_system INTEGER DEFAULT 0,
    created_at TEXT
  );

  CREATE TABLE permissions (
    id INTEGER PRIMARY KEY,
    code TEXT UNIQUE,
    category TEXT,
    label TEXT,
    description TEXT
  );

  CREATE TABLE role_permissions (
    role_id INTEGER,
    permission_id INTEGER,
    PRIMARY KEY (role_id, permission_id)
  );

  CREATE TABLE libraries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT,
    code TEXT,
    location TEXT,
    description TEXT,
    is_active INTEGER DEFAULT 1,
    created_at TEXT,
    created_by INTEGER
  );

  CREATE TABLE books (
    id INTEGER PRIMARY KEY,
    title TEXT,
    author TEXT,
    isbn TEXT,
    category TEXT,
    description TEXT,
    cover_gradient TEXT,
    total_copies INTEGER,
    available_copies INTEGER,
    published_year INTEGER,
    publisher TEXT,
    pages INTEGER,
    language TEXT,
    rating REAL,
    created_at TEXT,
    created_by INTEGER,
    search_roman TEXT,
    library_id INTEGER,
    serial_number TEXT,
    cover_image TEXT,
    back_image TEXT,
    preface_image TEXT
  );

  CREATE TABLE requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    book_id INTEGER,
    user_id INTEGER,
    note TEXT,
    status TEXT DEFAULT 'pending',
    decision_note TEXT,
    created_at TEXT,
    updated_at TEXT,
    returned_at TEXT
  );

  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT,
    updated_at TEXT,
    updated_by INTEGER
  );

  CREATE TABLE logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    actor_name TEXT,
    action TEXT,
    entity TEXT,
    entity_id INTEGER,
    details TEXT,
    ip TEXT,
    created_at TEXT
  );
`);

// Insert roles
const insertRole = db.prepare(`INSERT INTO roles (id, name, label, description, rank, is_system, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`);
insertRole.run(1, 'superadmin', 'प्रधान प्रबंधक', 'सम्पूर्ण प्रणाली का नियंत्रण', 0, 1, '2026-07-01 13:46:59');
insertRole.run(2, 'admin', 'पुस्तकालयाध्यक्ष', 'पुस्तक प्रबंधन, अनुरोध स्वीकृति, रिपोर्ट', 10, 1, '2026-07-01 13:46:59');
insertRole.run(3, 'employee', 'सदस्य', 'सूची देखें, पुस्तक अनुरोध करें, इतिहास देखें', 50, 1, '2026-07-01 13:46:59');

// Insert permissions
const perms = [
  [1, 'users.view', 'उपयोगकर्ता', 'उपयोगकर्ता देखें', 'उपयोगकर्ता सूची और विवरण देखें'],
  [2, 'users.manage', 'उपयोगकर्ता', 'उपयोगकर्ता प्रबंधन', 'उपयोगकर्ता जोड़ें, संपादित करें, हटाएँ'],
  [3, 'roles.view', 'भूमिकाएँ', 'भूमिकाएँ देखें', 'भूमिकाएँ और अनुमतियाँ देखें'],
  [4, 'roles.manage', 'भूमिकाएँ', 'भूमिका प्रबंधन', 'भूमिकाएँ और अनुमतियाँ संपादित करें'],
  [5, 'books.view', 'पुस्तकें', 'पुस्तकें देखें', 'सूची देखें'],
  [6, 'books.manage', 'पुस्तकें', 'पुस्तक प्रबंधन', 'पुस्तकें जोड़ें, संपादित करें, हटाएँ'],
  [7, 'books.serial', 'पुस्तकें', 'क्रम संख्या संपादन', 'पुस्तक की क्रम संख्या संपादित करें'],
  [8, 'libraries.view', 'पुस्तकालय', 'पुस्तकालय देखें', 'पुस्तकालयों की सूची देखें'],
  [9, 'libraries.manage', 'पुस्तकालय', 'पुस्तकालय प्रबंधन', 'पुस्तकालय जोड़ें, संपादित करें, हटाएँ'],
  [10, 'requests.view', 'अनुरोध', 'अनुरोध देखें', 'उधार अनुरोध देखें'],
  [11, 'requests.create', 'अनुरोध', 'अनुरोध करें', 'उधार अनुरोध भेजें'],
  [12, 'requests.approve', 'अनुरोध', 'अनुरोध स्वीकृति', 'उधार अनुरोध स्वीकार/अस्वीकार करें'],
  [13, 'borrow.manage', 'अनुरोध', 'उधार प्रबंधन', 'सक्रिय उधार और वापसी प्रबंधित करें'],
  [14, 'reports.view', 'रिपोर्ट', 'रिपोर्ट देखें', 'रिपोर्ट और विश्लेषण देखें'],
  [15, 'settings.manage', 'सेटिंग्स', 'सेटिंग्स प्रबंधन', 'वैश्विक सेटिंग्स संपादित करें'],
  [16, 'logs.view', 'लॉग', 'लॉग देखें', 'प्रणाली गतिविधि लॉग देखें']
];
const insertPerm = db.prepare(`INSERT INTO permissions (id, code, category, label, description) VALUES (?, ?, ?, ?, ?)`);
perms.forEach(p => insertPerm.run(...p));

// Role permissions
const rolePerms = [
  // superadmin 1..16
  ...Array.from({length: 16}, (_, i) => [1, i+1]),
  // admin
  [2, 1], [2, 5], [2, 6], [2, 8], [2, 10], [2, 12], [2, 13], [2, 14], [2, 16],
  // employee
  [3, 5], [3, 10], [3, 11]
];
const insertRolePerm = db.prepare(`INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)`);
rolePerms.forEach(rp => insertRolePerm.run(...rp));

// Users (passwords plain text or simple comparison for demo, or stored)
const insertUser = db.prepare(`INSERT INTO users (id, email, username, password, full_name, role_id, department, phone, avatar_color, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
insertUser.run(1, 'super@pustakalay.in', 'pradhan', 'super123', 'मनोज कुमार सिंह', 1, 'प्रशासन', '+91-98765-43210', '#C41E3A', 'active', '2026-07-01 13:46:59');
insertUser.run(2, 'admin@pustakalay.in', 'granthpal', 'admin123', 'श्रीमती सुनीता देवी', 2, 'पुस्तकालय सेवा', '+91-98765-43211', '#2E8B7A', 'active', '2026-07-01 13:46:59');
insertUser.run(3, 'sadasya@pustakalay.in', 'aravind', 'emp123', 'अरविंद कुमार', 3, 'शिक्षा विभाग', '+91-98765-43212', '#FF9933', 'active', '2026-07-01 13:46:59');
insertUser.run(4, 'priya@pustakalay.in', 'priya', 'emp123', 'प्रिया सिंह', 3, 'वाणिज्य विभाग', '+91-98765-43213', '#8B5E34', 'active', '2026-07-01 13:46:59');
insertUser.run(5, 'mohan@pustakalay.in', 'mohan', 'emp123', 'मोहन प्रसाद', 3, 'कला विभाग', '+91-98765-43214', '#6d28d9', 'active', '2026-07-01 13:46:59');

// Libraries
const insertLib = db.prepare(`INSERT INTO libraries (id, name, code, location, description, is_active, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
insertLib.run(1, 'कटिहार मुख्य पुस्तकालय', 'KTR', 'कटिहार, बिहार', 'मंडल का केंद्रीय पुस्तकालय', 1, '2026-07-01 13:46:59', 1);
insertLib.run(2, 'बरौनी शाखा पुस्तकालय', 'BRN', 'बरौनी, बिहार', 'बरौनी रेल मंडल शाखा', 1, '2026-07-01 13:46:59', 1);

// Settings
const insertSetting = db.prepare(`INSERT INTO settings (key, value, updated_at, updated_by) VALUES (?, ?, ?, ?)`);
insertSetting.run('allow_public_registration', 'true', '2026-07-01 13:46:59', 1);
insertSetting.run('library_name', 'कटिहार मंडल हिन्दी पुस्तकालय', '2026-07-01 13:46:59', 1);
insertSetting.run('max_active_borrows', '3', '2026-07-01 13:46:59', 1);
insertSetting.run('max_borrow_days', '30', '2026-07-01 13:46:59', 1);
insertSetting.run('require_approval', 'true', '2026-07-01 13:46:59', 1);
insertSetting.run('tagline', 'ज्ञान ही शक्ति है — पढ़ें, बढ़ें, समृद्ध हों।', '2026-07-01 13:46:59', 1);

// Books
if (fs.existsSync('books.json')) {
  const books = JSON.parse(fs.readFileSync('books.json', 'utf8'));
  const insertBook = db.prepare(`INSERT INTO books (
    id, title, author, isbn, category, description, cover_gradient, total_copies, available_copies,
    published_year, publisher, pages, language, rating, created_at, created_by, search_roman,
    library_id, serial_number, cover_image, back_image, preface_image
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  
  db.exec('BEGIN TRANSACTION');
  for (const b of books) {
    insertBook.run(
      b.id, b.title || '', b.author || '', b.isbn || null, b.category || 'विविध',
      b.description || null, b.cover_gradient || 'sahitya', b.total_copies || 1, b.available_copies || 1,
      b.published_year || null, b.publisher || null, b.pages || null, b.language || 'हिन्दी', b.rating || 0,
      b.created_at || '2026-07-01 14:00:00', b.created_by || 1, b.search_roman || null,
      b.library_id || null, b.serial_number || null, b.cover_image || null, b.back_image || null, b.preface_image || null
    );
  }
  db.exec('COMMIT');
  console.log('Inserted', books.length, 'books.');
}

console.log('Database initialized successfully!');
