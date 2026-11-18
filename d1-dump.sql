CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE,
    username TEXT UNIQUE,
    password TEXT,
    full_name TEXT,
    role_id INTEGER,
    department TEXT,
    phone TEXT,
    avatar_color TEXT,
    status TEXT DEFAULT 'active',
    created_at TEXT,
    last_login_at TEXT
  );
INSERT INTO "users" ("id", "email", "username", "password", "full_name", "role_id", "department", "phone", "avatar_color", "status", "created_at", "last_login_at") VALUES (1, 'super@pustakalay.in', 'pradhan', 'super123', 'मनोज कुमार सिंह', 1, 'प्रशासन', '+91-98765-43210', '#C41E3A', 'active', '2026-07-01 13:46:59', '2026-07-02 13:57:49');
INSERT INTO "users" ("id", "email", "username", "password", "full_name", "role_id", "department", "phone", "avatar_color", "status", "created_at", "last_login_at") VALUES (2, 'admin@pustakalay.in', 'granthpal', 'admin123', 'श्रीमती सुनीता देवी', 2, 'पुस्तकालय सेवा', '+91-98765-43211', '#2E8B7A', 'active', '2026-07-01 13:46:59', NULL);
INSERT INTO "users" ("id", "email", "username", "password", "full_name", "role_id", "department", "phone", "avatar_color", "status", "created_at", "last_login_at") VALUES (3, 'sadasya@pustakalay.in', 'aravind', 'emp123', 'अरविंद कुमार', 3, 'शिक्षा विभाग', '+91-98765-43212', '#FF9933', 'active', '2026-07-01 13:46:59', NULL);
INSERT INTO "users" ("id", "email", "username", "password", "full_name", "role_id", "department", "phone", "avatar_color", "status", "created_at", "last_login_at") VALUES (4, 'priya@pustakalay.in', 'priya', 'emp123', 'प्रिया सिंह', 3, 'वाणिज्य विभाग', '+91-98765-43213', '#8B5E34', 'active', '2026-07-01 13:46:59', NULL);
INSERT INTO "users" ("id", "email", "username", "password", "full_name", "role_id", "department", "phone", "avatar_color", "status", "created_at", "last_login_at") VALUES (5, 'mohan@pustakalay.in', 'mohan', 'emp123', 'मोहन प्रसाद', 3, 'कला विभाग', '+91-98765-43214', '#6d28d9', 'active', '2026-07-01 13:46:59', NULL);
CREATE TABLE roles (
    id INTEGER PRIMARY KEY,
    name TEXT UNIQUE,
    label TEXT,
    description TEXT,
    rank INTEGER,
    is_system INTEGER DEFAULT 0,
    created_at TEXT
  );
INSERT INTO "roles" ("id", "name", "label", "description", "rank", "is_system", "created_at") VALUES (1, 'superadmin', 'प्रधान प्रबंधक', 'सम्पूर्ण प्रणाली का नियंत्रण', 0, 1, '2026-07-01 13:46:59');
INSERT INTO "roles" ("id", "name", "label", "description", "rank", "is_system", "created_at") VALUES (2, 'admin', 'पुस्तकालयाध्यक्ष', 'पुस्तक प्रबंधन, अनुरोध स्वीकृति, रिपोर्ट', 10, 1, '2026-07-01 13:46:59');
INSERT INTO "roles" ("id", "name", "label", "description", "rank", "is_system", "created_at") VALUES (3, 'employee', 'सदस्य', 'सूची देखें, पुस्तक अनुरोध करें, इतिहास देखें', 50, 1, '2026-07-01 13:46:59');
CREATE TABLE permissions (
    id INTEGER PRIMARY KEY,
    code TEXT UNIQUE,
    category TEXT,
    label TEXT,
    description TEXT
  );
INSERT INTO "permissions" ("id", "code", "category", "label", "description") VALUES (1, 'users.view', 'उपयोगकर्ता', 'उपयोगकर्ता देखें', 'उपयोगकर्ता सूची और विवरण देखें');
INSERT INTO "permissions" ("id", "code", "category", "label", "description") VALUES (2, 'users.manage', 'उपयोगकर्ता', 'उपयोगकर्ता प्रबंधन', 'उपयोगकर्ता जोड़ें, संपादित करें, हटाएँ');
INSERT INTO "permissions" ("id", "code", "category", "label", "description") VALUES (3, 'roles.view', 'भूमिकाएँ', 'भूमिकाएँ देखें', 'भूमिकाएँ और अनुमतियाँ देखें');
INSERT INTO "permissions" ("id", "code", "category", "label", "description") VALUES (4, 'roles.manage', 'भूमिकाएँ', 'भूमिका प्रबंधन', 'भूमिकाएँ और अनुमतियाँ संपादित करें');
INSERT INTO "permissions" ("id", "code", "category", "label", "description") VALUES (5, 'books.view', 'पुस्तकें', 'पुस्तकें देखें', 'सूची देखें');
INSERT INTO "permissions" ("id", "code", "category", "label", "description") VALUES (6, 'books.manage', 'पुस्तकें', 'पुस्तक प्रबंधन', 'पुस्तकें जोड़ें, संपादित करें, हटाएँ');
INSERT INTO "permissions" ("id", "code", "category", "label", "description") VALUES (7, 'books.serial', 'पुस्तकें', 'क्रम संख्या संपादन', 'पुस्तक की क्रम संख्या संपादित करें');
INSERT INTO "permissions" ("id", "code", "category", "label", "description") VALUES (8, 'libraries.view', 'पुस्तकालय', 'पुस्तकालय देखें', 'पुस्तकालयों की सूची देखें');
INSERT INTO "permissions" ("id", "code", "category", "label", "description") VALUES (9, 'libraries.manage', 'पुस्तकालय', 'पुस्तकालय प्रबंधन', 'पुस्तकालय जोड़ें, संपादित करें, हटाएँ');
INSERT INTO "permissions" ("id", "code", "category", "label", "description") VALUES (10, 'requests.view', 'अनुरोध', 'अनुरोध देखें', 'उधार अनुरोध देखें');
INSERT INTO "permissions" ("id", "code", "category", "label", "description") VALUES (11, 'requests.create', 'अनुरोध', 'अनुरोध करें', 'उधार अनुरोध भेजें');
INSERT INTO "permissions" ("id", "code", "category", "label", "description") VALUES (12, 'requests.approve', 'अनुरोध', 'अनुरोध स्वीकृति', 'उधार अनुरोध स्वीकार/अस्वीकार करें');
INSERT INTO "permissions" ("id", "code", "category", "label", "description") VALUES (13, 'borrow.manage', 'अनुरोध', 'उधार प्रबंधन', 'सक्रिय उधार और वापसी प्रबंधित करें');
INSERT INTO "permissions" ("id", "code", "category", "label", "description") VALUES (14, 'reports.view', 'रिपोर्ट', 'रिपोर्ट देखें', 'रिपोर्ट और विश्लेषण देखें');
INSERT INTO "permissions" ("id", "code", "category", "label", "description") VALUES (15, 'settings.manage', 'सेटिंग्स', 'सेटिंग्स प्रबंधन', 'वैश्विक सेटिंग्स संपादित करें');
INSERT INTO "permissions" ("id", "code", "category", "label", "description") VALUES (16, 'logs.view', 'लॉग', 'लॉग देखें', 'प्रणाली गतिविधि लॉग देखें');
CREATE TABLE role_permissions (
    role_id INTEGER,
    permission_id INTEGER,
    PRIMARY KEY (role_id, permission_id)
  );
INSERT INTO "role_permissions" ("role_id", "permission_id") VALUES (1, 1);
INSERT INTO "role_permissions" ("role_id", "permission_id") VALUES (1, 2);
INSERT INTO "role_permissions" ("role_id", "permission_id") VALUES (1, 3);
INSERT INTO "role_permissions" ("role_id", "permission_id") VALUES (1, 4);
INSERT INTO "role_permissions" ("role_id", "permission_id") VALUES (1, 5);
INSERT INTO "role_permissions" ("role_id", "permission_id") VALUES (1, 6);
INSERT INTO "role_permissions" ("role_id", "permission_id") VALUES (1, 7);
INSERT INTO "role_permissions" ("role_id", "permission_id") VALUES (1, 8);
INSERT INTO "role_permissions" ("role_id", "permission_id") VALUES (1, 9);
INSERT INTO "role_permissions" ("role_id", "permission_id") VALUES (1, 10);
INSERT INTO "role_permissions" ("role_id", "permission_id") VALUES (1, 11);
INSERT INTO "role_permissions" ("role_id", "permission_id") VALUES (1, 12);
INSERT INTO "role_permissions" ("role_id", "permission_id") VALUES (1, 13);
INSERT INTO "role_permissions" ("role_id", "permission_id") VALUES (1, 14);
INSERT INTO "role_permissions" ("role_id", "permission_id") VALUES (1, 15);
INSERT INTO "role_permissions" ("role_id", "permission_id") VALUES (1, 16);
INSERT INTO "role_permissions" ("role_id", "permission_id") VALUES (2, 1);
INSERT INTO "role_permissions" ("role_id", "permission_id") VALUES (2, 5);
INSERT INTO "role_permissions" ("role_id", "permission_id") VALUES (2, 6);
INSERT INTO "role_permissions" ("role_id", "permission_id") VALUES (2, 8);
INSERT INTO "role_permissions" ("role_id", "permission_id") VALUES (2, 10);
INSERT INTO "role_permissions" ("role_id", "permission_id") VALUES (2, 12);
INSERT INTO "role_permissions" ("role_id", "permission_id") VALUES (2, 13);
INSERT INTO "role_permissions" ("role_id", "permission_id") VALUES (2, 14);
INSERT INTO "role_permissions" ("role_id", "permission_id") VALUES (2, 16);
INSERT INTO "role_permissions" ("role_id", "permission_id") VALUES (3, 5);
INSERT INTO "role_permissions" ("role_id", "permission_id") VALUES (3, 10);
INSERT INTO "role_permissions" ("role_id", "permission_id") VALUES (3, 11);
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
INSERT INTO "libraries" ("id", "name", "code", "location", "description", "is_active", "created_at", "created_by") VALUES (1, 'कटिहार मंडल मुख्य पुस्तकालय', 'KTR', 'कटिहार, बिहार', 'मंडल का केंद्रीय पुस्तकालय', 1, '2026-07-01 13:46:59', 1);
INSERT INTO "libraries" ("id", "name", "code", "location", "description", "is_active", "created_at", "created_by") VALUES (2, 'पूर्णिया स्टेशन पुस्तकालय', 'PRNA', 'पूर्णिया , बिहार', 'बरौनी रेल मंडल शाखा', 1, '2026-07-01 13:46:59', 1);
INSERT INTO "libraries" ("id", "name", "code", "location", "description", "is_active", "created_at", "created_by") VALUES (3, 'कटिहार स्टेशन पुस्तकालय', 'KTRS', 'कटिहार, बिहार', 'कटिहार स्टेशन पर स्थित', 1, '2026-07-02 12:11:18', 1);
INSERT INTO "libraries" ("id", "name", "code", "location", "description", "is_active", "created_at", "created_by") VALUES (4, 'आर पी एफ बैरक , कटिहार', 'KTRRPF', 'कटिहार, बिहार', 'कटिहार RPF बैरक में स्थित', 1, '2026-07-02 12:13:13', 1);
INSERT INTO "libraries" ("id", "name", "code", "location", "description", "is_active", "created_at", "created_by") VALUES (5, 'बारसोई स्टेशन पुस्तकालय', 'BOE', 'बारसोई', 'स्टेशन पर स्थित', 1, '2026-07-02 12:14:08', 1);
INSERT INTO "libraries" ("id", "name", "code", "location", "description", "is_active", "created_at", "created_by") VALUES (6, 'किशनगंज स्टेशन पुस्तकालय', 'KNE', 'किशनगंज', 'किशनगंज स्टेशन पर स्थित', 1, '2026-07-02 12:21:30', 1);
INSERT INTO "libraries" ("id", "name", "code", "location", "description", "is_active", "created_at", "created_by") VALUES (7, 'न्यू जलपाईगुरी पुस्तकालय', 'NJP', 'न्यू जलपाईगुरी', 'Area Manager का कार्यालय', 1, '2026-07-02 12:24:42', 1);
INSERT INTO "libraries" ("id", "name", "code", "location", "description", "is_active", "created_at", "created_by") VALUES (8, 'सिलीगुड़ी डीज़ल शेड', 'SGUJ', 'सिलीगुड़ी डीजल शेड', 'सिलीगुड़ी डीजल शेड में स्थित', 1, '2026-07-02 12:30:30', 1);
INSERT INTO "libraries" ("id", "name", "code", "location", "description", "is_active", "created_at", "created_by") VALUES (9, 'करशियांग स्टेशन पुस्तकालय', 'KURSEONG', 'करशियांग', 'करशियांग स्टाइऑन पर स्थित', 1, '2026-07-02 12:35:26', 1);
INSERT INTO "libraries" ("id", "name", "code", "location", "description", "is_active", "created_at", "created_by") VALUES (10, 'मालदा टाउन डीजल शेड', 'MLDT', 'मालदा टाउन', 'मालदा टाउन डीजल शेड में स्थित', 1, '2026-07-02 12:37:00', 1);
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
INSERT INTO "settings" ("key", "value", "updated_at", "updated_by") VALUES ('allow_public_registration', 'true', '2026-07-02 12:34:26', 1);
INSERT INTO "settings" ("key", "value", "updated_at", "updated_by") VALUES ('library_name', 'कटिहार मंडल हिन्दी पुस्तकालय', '2026-07-02 12:34:26', 1);
INSERT INTO "settings" ("key", "value", "updated_at", "updated_by") VALUES ('max_active_borrows', '3', '2026-07-02 12:34:26', 1);
INSERT INTO "settings" ("key", "value", "updated_at", "updated_by") VALUES ('max_borrow_days', '30', '2026-07-02 12:34:26', 1);
INSERT INTO "settings" ("key", "value", "updated_at", "updated_by") VALUES ('require_approval', 'true', '2026-07-02 12:34:26', 1);
INSERT INTO "settings" ("key", "value", "updated_at", "updated_by") VALUES ('tagline', 'ज्ञान ही शक्ति है — पढ़ें, बढ़ें, समृद्ध हों।', '2026-07-02 12:34:26', 1);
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
INSERT INTO "logs" ("id", "user_id", "actor_name", "action", "entity", "entity_id", "details", "ip", "created_at") VALUES (1, 1, 'मनोज कुमार सिंह', 'auth.login', 'session', NULL, 'User logged in', '::1', '2026-07-02 11:53:06');
INSERT INTO "logs" ("id", "user_id", "actor_name", "action", "entity", "entity_id", "details", "ip", "created_at") VALUES (2, 1, 'मनोज कुमार सिंह', 'auth.login', 'session', NULL, 'User logged in', '::1', '2026-07-02 11:57:09');
INSERT INTO "logs" ("id", "user_id", "actor_name", "action", "entity", "entity_id", "details", "ip", "created_at") VALUES (3, 1, 'मनोज कुमार सिंह', 'book.bulk_delete', 'book', NULL, '1684 पुस्तकें हटाई गईं', '::1', '2026-07-02 12:08:07');
INSERT INTO "logs" ("id", "user_id", "actor_name", "action", "entity", "entity_id", "details", "ip", "created_at") VALUES (4, 1, 'मनोज कुमार सिंह', 'book.delete', 'book', 1758, 'पुस्तक हटाई गई', '::1', '2026-07-02 12:08:13');
INSERT INTO "logs" ("id", "user_id", "actor_name", "action", "entity", "entity_id", "details", "ip", "created_at") VALUES (5, 1, 'मनोज कुमार सिंह', 'auth.login', 'session', NULL, 'User logged in', '::1', '2026-07-02 13:53:17');
INSERT INTO "logs" ("id", "user_id", "actor_name", "action", "entity", "entity_id", "details", "ip", "created_at") VALUES (6, 1, 'मनोज कुमार सिंह', 'auth.login', 'session', NULL, 'User logged in', '::1', '2026-07-02 13:57:49');
