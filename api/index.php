<?php
// ============================================================
// कटिहार मंडल हिन्दी पुस्तकालय — Hostinger PHP + PDO SQLite API
// ============================================================
error_reporting(E_ERROR | E_PARSE);
ini_set('display_errors', '0');
ini_set('memory_limit', '256M');
header('Content-Type: application/json; charset=utf-8');

$dbPath = __DIR__ . '/library.db';
if (!file_exists($dbPath)) {
    $chunksDir = __DIR__ . '/db_chunks';
    $part1 = $chunksDir . '/library.db.gz.part1';
    if (file_exists($part1)) {
        $tmpGz = __DIR__ . '/library.db.gz';
        $outGz = fopen($tmpGz, 'wb');
        if ($outGz) {
            $part = 1;
            while (file_exists($chunksDir . '/library.db.gz.part' . $part)) {
                $inPart = fopen($chunksDir . '/library.db.gz.part' . $part, 'rb');
                while (!feof($inPart)) {
                    fwrite($outGz, fread($inPart, 1048576));
                }
                fclose($inPart);
                $part++;
            }
            fclose($outGz);
            $gz = gzopen($tmpGz, 'rb');
            $outDb = fopen($dbPath, 'wb');
            if ($gz && $outDb) {
                while (!gzeof($gz)) {
                    fwrite($outDb, gzread($gz, 1048576));
                }
                gzclose($gz);
                fclose($outDb);
            }
            @unlink($tmpGz);
        }
    }
}
if (!file_exists($dbPath)) {
    http_response_code(500);
    echo json_encode(['error' => 'SQLite Database (api/library.db) not found']);
    exit;
}

try {
    $pdo = new PDO('sqlite:' . $dbPath);
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    $pdo->exec('PRAGMA foreign_keys = OFF;');
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['error' => 'Database connection failed: ' . $e->getMessage()]);
    exit;
}

function jsonResponse($data, $status = 200) {
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function getBody() {
    $raw = file_get_contents('php://input');
    if (!$raw) return [];
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function nowStr() {
    return gmdate('Y-m-d H:i:s');
}

function hindiToRoman($str) {
    if (!$str) return '';
    $map = [
        'अ'=>'a','आ'=>'a','इ'=>'i','ई'=>'i','उ'=>'u','ऊ'=>'u','ऋ'=>'ri','ए'=>'e','ऐ'=>'ai','ओ'=>'o','औ'=>'au',
        'क'=>'k','ख'=>'kh','ग'=>'g','घ'=>'gh','ङ'=>'n','च'=>'ch','छ'=>'chh','ज'=>'j','झ'=>'jh','ञ'=>'n',
        'ट'=>'t','ठ'=>'th','ड'=>'d','ढ'=>'dh','ण'=>'n','त'=>'t','थ'=>'th','द'=>'d','ध'=>'dh','न'=>'n',
        'प'=>'p','फ'=>'ph','ब'=>'b','भ'=>'bh','म'=>'m','य'=>'y','र'=>'r','ल'=>'l','व'=>'v','श'=>'sh','ष'=>'sh','स'=>'s','ह'=>'h',
        'ड़'=>'r','ढ़'=>'rh','क़'=>'q','ख़'=>'kh','ग़'=>'g','ज़'=>'z','फ़'=>'f',
        'ा'=>'aa','ि'=>'i','ी'=>'ii','ु'=>'u','ू'=>'uu','ृ'=>'ri','े'=>'e','ै'=>'ai','ो'=>'o','ौ'=>'au','ं'=>'n','ँ'=>'n','ः'=>'h','्'=>'',
        '०'=>'0','१'=>'1','२'=>'2','३'=>'3','४'=>'4','५'=>'5','६'=>'6','७'=>'7','८'=>'8','९'=>'9'
    ];
    $chars = preg_split('//u', $str, -1, PREG_SPLIT_NO_EMPTY);
    $len = count($chars);
    $out = '';
    for ($i = 0; $i < $len; $i++) {
        $ch = $chars[$i];
        if (isset($map[$ch])) {
            $out .= $map[$ch];
            $code = mb_ord($ch, 'UTF-8');
            if ($code >= 0x0915 && $code <= 0x0939) {
                $next = ($i + 1 < $len) ? $chars[$i + 1] : null;
                $nextCode = $next ? mb_ord($next, 'UTF-8') : 0;
                $next2 = ($i + 2 < $len) ? $chars[$i + 2] : null;
                if ($next && !($nextCode >= 0x093e && $nextCode <= 0x094d) && !($nextCode >= 0x0905 && $nextCode <= 0x0914) && $next !== ' ' && $i !== $len - 1 && $next2 !== ' ' && $next2 !== null) {
                    $out .= 'a';
                }
            }
        } else {
            $out .= mb_strtolower($ch, 'UTF-8');
        }
    }
    $v1 = str_replace(['aa','ii','uu','ph','bh','dh','th','kh','gh','chh','jh','sh','v'], ['a','i','u','f','b','d','t','k','g','ch','j','s','w'], $out);
    $v2 = preg_replace('/[aeiou]/i', '', $v1);
    $v3 = str_replace(['a','i','u'], ['aa','ee','oo'], $out);
    $words = preg_split('/\s+/', implode(' ', [$out, $v1, $v2, $v3]));
    $filtered = [];
    foreach ($words as $w) {
        if (strlen($w) > 1) $filtered[$w] = true;
    }
    return implode(' ', array_keys($filtered));
}

function getUser($pdo, $userId) {
    if (!$userId) return null;
    $stmt = $pdo->prepare("
        SELECT u.*, r.name as role_name, r.label as role_label, r.rank as role_rank
        FROM users u
        LEFT JOIN roles r ON u.role_id = r.id
        WHERE u.id = ?
    ");
    $stmt->execute([$userId]);
    $user = $stmt->fetch();
    if (!$user) return null;
    unset($user['password']);
    $user['id'] = (int)$user['id'];
    $user['role_id'] = (int)$user['role_id'];

    $pStmt = $pdo->prepare("
        SELECT p.code
        FROM role_permissions rp
        JOIN permissions p ON rp.permission_id = p.id
        WHERE rp.role_id = ?
    ");
    $pStmt->execute([$user['role_id']]);
    $perms = [];
    while ($row = $pStmt->fetch()) {
        $perms[] = $row['code'];
    }
    $user['permissions'] = $perms;
    return $user;
}

function logAction($pdo, $userId, $actorName, $action, $entity, $entityId, $details, $ip) {
    try {
        $stmt = $pdo->prepare("
            INSERT INTO logs (user_id, actor_name, action, entity, entity_id, details, ip, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ");
        $stmt->execute([
            $userId ?: null,
            $actorName ?: 'System',
            $action ?: 'unknown',
            $entity ?: null,
            $entityId ?: null,
            $details ?: null,
            $ip ?: 'Hostinger',
            nowStr()
        ]);
    } catch (Exception $e) {}
}

$reqUri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
// Normalize path to start with /api/
$apiPos = strpos($reqUri, '/api/');
$path = ($apiPos !== false) ? substr($reqUri, $apiPos) : $reqUri;
$path = rtrim($path, '/');
if ($path === '') $path = '/api';

$method = $_SERVER['REQUEST_METHOD'];
$ip = $_SERVER['REMOTE_ADDR'] ?? 'Hostinger';
$sessionId = $_COOKIE['kmhp_session'] ?? null;
$user = getUser($pdo, $sessionId);

function hasPerm($perm) {
    global $user;
    return $user && isset($user['permissions']) && in_array($perm, $user['permissions'], true);
}

try {
    // ==========================================
    // PUBLIC API ENDPOINTS
    // ==========================================
    if ($path === '/api/public/settings' && $method === 'GET') {
        $rows = $pdo->query("SELECT key, value FROM settings")->fetchAll();
        $settings = [];
        foreach ($rows as $r) {
            $settings[$r['key']] = $r['value'];
        }
        jsonResponse(['settings' => $settings]);
    }

    if ($path === '/api/books/categories' && $method === 'GET') {
        $rows = $pdo->query("SELECT DISTINCT category FROM books WHERE category IS NOT NULL AND category != '' ORDER BY category")->fetchAll();
        $categories = array_map(fn($r) => $r['category'], $rows);
        jsonResponse(['categories' => $categories]);
    }

    if ($path === '/api/books/merge-categories' && $method === 'POST') {
        if (!hasPerm('books.serial')) jsonResponse(['error' => 'केवल प्रधान प्रबंधक को श्रेणियाँ मिलाने की अनुमति है'], 403);
        $body = getBody();
        $sources = $body['sources'] ?? [];
        $target = trim($body['target'] ?? '');
        if (empty($sources) || $target === '') {
            jsonResponse(['error' => 'अमान्य डेटा'], 400);
        }
        $placeholders = implode(',', array_fill(0, count($sources), '?'));
        $stmt = $pdo->prepare("SELECT id, title, author, publisher FROM books WHERE category IN ($placeholders)");
        $stmt->execute($sources);
        $booksToUpdate = $stmt->fetchAll();

        if (!empty($booksToUpdate)) {
            $pdo->beginTransaction();
            $uStmt = $pdo->prepare("UPDATE books SET category = ?, search_roman = ? WHERE id = ?");
            foreach ($booksToUpdate as $b) {
                $roman = hindiToRoman(implode(' ', array_filter([$b['title'], $b['author'], $target, $b['publisher']])));
                $uStmt->execute([$target, $roman, $b['id']]);
            }
            $pdo->commit();
            logAction($pdo, $user['id'], $user['full_name'], 'categories.merge', 'books', null, "Merged categories into $target", $ip);
        }
        jsonResponse(['success' => true, 'updated' => count($booksToUpdate)]);
    }

    if ($path === '/api/books' && $method === 'GET') {
        $q = $_GET['q'] ?? '';
        $category = $_GET['category'] ?? '';
        $library_id = $_GET['library_id'] ?? '';
        $has_cover = $_GET['has_cover'] ?? '';
        $sql = "
            SELECT b.*, l.name as library_name, l.code as library_code
            FROM books b
            LEFT JOIN libraries l ON b.library_id = l.id
            WHERE 1=1
        ";
        $params = [];
        if ($category && $category !== 'all') {
            $sql .= " AND b.category = ?";
            $params[] = $category;
        }
        if ($library_id && $library_id !== 'all') {
            $sql .= " AND b.library_id = ?";
            $params[] = $library_id;
        }
        if ($has_cover === 'yes') {
            $sql .= " AND b.cover_image IS NOT NULL AND TRIM(b.cover_image) != ''";
        } elseif ($has_cover === 'no') {
            $sql .= " AND (b.cover_image IS NULL OR TRIM(b.cover_image) = '')";
        }
        if (trim($q) !== '') {
            $tokens = array_slice(preg_split('/\s+/', trim($q)), 0, 5);
            foreach ($tokens as $t) {
                $term = "%$t%";
                $romanWords = explode(' ', hindiToRoman($t));
                $romanTerm = '%' . ($romanWords[0] ?: $t) . '%';
                $skel = (strlen($t) >= 3) ? preg_replace('/[aeiou]/i', '', $t) : '';
                $skelTerm = (strlen($skel) >= 3) ? "%$skel%" : $term;
                $sql .= " AND (b.title LIKE ? OR b.author LIKE ? OR b.search_roman LIKE ? OR b.category LIKE ? OR b.publisher LIKE ? OR b.serial_number LIKE ? OR b.search_roman LIKE ? OR b.search_roman LIKE ?)";
                array_push($params, $term, $term, $term, $term, $term, $term, $romanTerm, $skelTerm);
            }
        }
        $sql .= " ORDER BY b.id DESC";
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        jsonResponse(['books' => $stmt->fetchAll()]);
    }

    if ($path === '/api/books/cover-search' && $method === 'GET') {
        if (!hasPerm('books.manage')) jsonResponse(['error' => 'अनुमति नहीं है'], 403);
        $title = $_GET['title'] ?? '';
        $author = $_GET['author'] ?? '';
        $query = trim("$title $author");
        if (!$query) jsonResponse(['results' => []]);
        $results = [];
        $ctx = stream_context_create(['http' => ['header' => "User-Agent: Mozilla/5.0\r\n", 'timeout' => 6]]);
        $gJson = @file_get_contents('https://www.googleapis.com/books/v1/volumes?q=' . urlencode($query) . '&maxResults=10', false, $ctx);
        if ($gJson) {
            $gData = json_decode($gJson, true);
            foreach (($gData['items'] ?? []) as $item) {
                $vi = $item['volumeInfo'] ?? [];
                $thumb = $vi['imageLinks']['thumbnail'] ?? ($vi['imageLinks']['smallThumbnail'] ?? null);
                if ($thumb) {
                    $thumb = preg_replace('/^http:/', 'https:', $thumb);
                    $results[] = [
                        'thumbnail' => $thumb,
                        'url' => $thumb,
                        'source' => ($vi['title'] ?? $title) . ' (Google Books)'
                    ];
                }
            }
        }
        jsonResponse(['results' => $results]);
    }

    if ($path === '/api/books/fetch-image' && $method === 'GET') {
        if (!hasPerm('books.manage')) jsonResponse(['error' => 'अनुमति नहीं है'], 403);
        $imgUrl = $_GET['url'] ?? '';
        if (!$imgUrl) jsonResponse(['error' => 'URL missing'], 400);
        $ctx = stream_context_create(['http' => ['header' => "User-Agent: Mozilla/5.0\r\n", 'timeout' => 8]]);
        $data = @file_get_contents($imgUrl, false, $ctx);
        if ($data === false) jsonResponse(['error' => 'चित्र लोड नहीं हो सका'], 500);
        $base64 = base64_encode($data);
        jsonResponse(['dataUrl' => "data:image/jpeg;base64,$base64"]);
    }

    if (preg_match('/^\/api\/books\/(\d+)$/', $path, $m) && $method === 'GET') {
        $stmt = $pdo->prepare("
            SELECT b.*, l.name as library_name, l.code as library_code
            FROM books b
            LEFT JOIN libraries l ON b.library_id = l.id
            WHERE b.id = ?
        ");
        $stmt->execute([$m[1]]);
        $book = $stmt->fetch();
        if (!$book) jsonResponse(['error' => 'पुस्तक नहीं मिली'], 404);
        jsonResponse(['book' => $book]);
    }

    if ($path === '/api/libraries' && $method === 'GET') {
        $rows = $pdo->query("
            SELECT l.*, COUNT(b.id) as book_count
            FROM libraries l
            LEFT JOIN books b ON l.id = b.library_id
            GROUP BY l.id
            ORDER BY l.name ASC
        ")->fetchAll();
        jsonResponse(['libraries' => $rows]);
    }

    if ($path === '/api/public/writings' && $method === 'GET') {
        $q = trim($_GET['q'] ?? '');
        $category = $_GET['category'] ?? '';
        $sql = "
            SELECT id, user_id, author_name, department, designation, title, category, content,
                   for_public_viewing, for_magazine, public_status, magazine_status, approved_at, created_at
            FROM writings
            WHERE for_public_viewing = 1 AND public_status = 'approved'
        ";
        $params = [];
        if ($category && $category !== 'all') {
            $sql .= " AND category = ?";
            $params[] = $category;
        }
        if ($q !== '') {
            $sql .= " AND (title LIKE ? OR author_name LIKE ? OR category LIKE ? OR content LIKE ?)";
            array_push($params, "%$q%", "%$q%", "%$q%", "%$q%");
        }
        $sql .= " ORDER BY id DESC";
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        jsonResponse(['writings' => $stmt->fetchAll()]);
    }

    // ==========================================
    // AUTH ENDPOINTS
    // ==========================================
    if ($path === '/api/auth/me' && $method === 'GET') {
        jsonResponse(['user' => $user ?: null]);
    }

    if ($path === '/api/auth/login' && $method === 'POST') {
        $body = getBody();
        $identifier = $body['identifier'] ?? ($body['email'] ?? ($body['username'] ?? ''));
        $password = $body['password'] ?? '';
        if (!$identifier || !$password) {
            jsonResponse(['error' => 'ईमेल/यूज़रनेम और पासवर्ड आवश्यक है'], 400);
        }
        $stmt = $pdo->prepare("SELECT * FROM users WHERE (email = ? OR username = ?) AND password = ?");
        $stmt->execute([$identifier, $identifier, $password]);
        $u = $stmt->fetch();
        if (!$u) jsonResponse(['error' => 'ईमेल या पासवर्ड गलत है'], 401);
        if ($u['status'] === 'pending') jsonResponse(['error' => 'आपका खाता अभी प्रशासक की स्वीकृति हेतु लंबित है।'], 403);
        if ($u['status'] === 'rejected') jsonResponse(['error' => 'आपका पंजीकरण अस्वीकृत कर दिया गया है।'], 403);
        if ($u['status'] !== 'active') jsonResponse(['error' => 'खाता निष्क्रिय है'], 403);

        $pdo->prepare("UPDATE users SET last_login_at = ? WHERE id = ?")->execute([nowStr(), $u['id']]);
        $fullUser = getUser($pdo, $u['id']);
        logAction($pdo, $u['id'], $u['full_name'], 'auth.login', 'user', $u['id'], 'Successful login', $ip);

        setcookie('kmhp_session', (string)$u['id'], [
            'expires' => time() + 2592000,
            'path' => '/',
            'httponly' => true,
            'samesite' => 'Lax'
        ]);
        jsonResponse(['success' => true, 'user' => $fullUser]);
    }

    if ($path === '/api/auth/forgot-password' && $method === 'POST') {
        $body = getBody();
        $identifier = $body['identifier'] ?? ($body['email'] ?? ($body['username'] ?? ''));
        if (!$identifier) jsonResponse(['error' => 'ईमेल या यूज़रनेम आवश्यक है'], 400);

        $stmt = $pdo->prepare("SELECT * FROM users WHERE email = ? OR username = ?");
        $stmt->execute([$identifier, $identifier]);
        $u = $stmt->fetch();
        if (!$u) jsonResponse(['error' => 'उपयोगकर्ता नहीं मिला'], 404);

        $otp = (string)rand(1000, 9999);
        $expiry = gmdate('Y-m-d H:i:s', time() + 15 * 60);
        $pdo->prepare("UPDATE users SET reset_otp = ?, reset_otp_expiry = ? WHERE id = ?")->execute([$otp, $expiry, $u['id']]);

        $gasUrl = 'https://script.google.com/macros/s/AKfycbwPr3kPO2t9zOchdj85M5Mz9WkpH8LnBvkLWAZJjcSKts4FtgN3Rz3nh9k1KSt26SyC/exec';
        $payload = json_encode([
            'to' => $u['email'],
            'subject' => 'पासवर्ड रीसेट (Password Reset) - OTP',
            'html' => "<div style=\"font-family: sans-serif; padding: 20px;\">
              <h2 style=\"color: #333;\">पासवर्ड रीसेट OTP</h2>
              <p>नमस्कार {$u['full_name']},</p>
              <p>आपके खाते का पासवर्ड रीसेट करने के लिए आपका 4-अंकीय OTP नीचे दिया गया है:</p>
              <h1 style=\"color: #2E8B7A; letter-spacing: 4px;\">{$otp}</h1>
              <p>यह OTP अगले 15 मिनट तक वैध है। यदि आपने यह अनुरोध नहीं किया है, तो कृपया इस ईमेल को अनदेखा करें।</p>
              <p>धन्यवाद,<br/>पुस्तकालय प्रबंधन प्रणाली</p>
            </div>"
        ]);
        $ctx = stream_context_create([
            'http' => [
                'method' => 'POST',
                'header' => "Content-Type: application/json\r\n",
                'content' => $payload,
                'timeout' => 10
            ]
        ]);
        @file_get_contents($gasUrl, false, $ctx);

        $maskedEmail = $u['email'];
        if ($maskedEmail && strpos($maskedEmail, '@') !== false) {
            [$local, $domain] = explode('@', $maskedEmail, 2);
            if (strlen($local) > 6) $mLocal = substr($local, 0, 3) . '***' . substr($local, -3);
            elseif (strlen($local) > 3) $mLocal = substr($local, 0, 2) . '***' . substr($local, -1);
            else $mLocal = substr($local, 0, 1) . '***';
            $maskedEmail = $mLocal . '@' . $domain;
        }
        jsonResponse(['success' => true, 'message' => 'OTP आपके पंजीकृत ईमेल पर भेजा गया है', 'maskedEmail' => $maskedEmail]);
    }

    if ($path === '/api/auth/reset-password' && $method === 'POST') {
        $body = getBody();
        $identifier = $body['identifier'] ?? '';
        $otp = $body['otp'] ?? '';
        $new_password = $body['new_password'] ?? '';
        if (!$identifier || !$otp || !$new_password) jsonResponse(['error' => 'सभी फ़ील्ड आवश्यक हैं'], 400);

        $stmt = $pdo->prepare("SELECT * FROM users WHERE email = ? OR username = ?");
        $stmt->execute([$identifier, $identifier]);
        $u = $stmt->fetch();
        if (!$u) jsonResponse(['error' => 'उपयोगकर्ता नहीं मिला'], 404);
        if ($u['reset_otp'] !== $otp) jsonResponse(['error' => 'OTP गलत है'], 400);
        if (!$u['reset_otp_expiry'] || $u['reset_otp_expiry'] < nowStr()) jsonResponse(['error' => 'OTP समाप्त हो गया है'], 400);

        $pdo->prepare("UPDATE users SET password = ?, reset_otp = NULL, reset_otp_expiry = NULL WHERE id = ?")->execute([$new_password, $u['id']]);
        logAction($pdo, $u['id'], $u['full_name'], 'auth.reset_password', 'user', $u['id'], 'Password reset via OTP', $ip);
        jsonResponse(['success' => true, 'message' => 'पासवर्ड सफलतापूर्वक बदल दिया गया है']);
    }

    if ($path === '/api/auth/logout' && $method === 'POST') {
        if ($user) logAction($pdo, $user['id'], $user['full_name'], 'auth.logout', 'user', $user['id'], 'Logout', $ip);
        setcookie('kmhp_session', '', ['expires' => time() - 3600, 'path' => '/', 'httponly' => true]);
        jsonResponse(['success' => true]);
    }

    if ($path === '/api/auth/register' && $method === 'POST') {
        $b = getBody();
        $required = ['email', 'password', 'full_name', 'department', 'phone', 'hrms_id', 'designation', 'posting_place', 'supervisor'];
        foreach ($required as $f) {
            if (empty($b[$f])) jsonResponse(['error' => 'सभी आवश्यक फ़ील्ड भरें'], 400);
        }
        if (!preg_match('/^[A-Za-z]{6}$/', $b['hrms_id'])) jsonResponse(['error' => 'HRMS ID केवल ६ अंग्रेज़ी अक्षर होने चाहिए'], 400);
        if (!preg_match('/^\d{10}$/', $b['phone'])) jsonResponse(['error' => 'फ़ोन नंबर १० अंकों का होना चाहिए'], 400);

        $uname = !empty($b['username']) ? $b['username'] : explode('@', $b['email'])[0];
        $stmt = $pdo->prepare("SELECT id FROM users WHERE email = ? OR (username IS NOT NULL AND username = ?)");
        $stmt->execute([$b['email'], $uname]);
        if ($stmt->fetch()) jsonResponse(['error' => 'यह ईमेल या यूज़रनेम पहले से पंजीकृत है'], 400);

        $ins = $pdo->prepare("
            INSERT INTO users (email, username, password, full_name, department, phone, hrms_id, designation, posting_place, supervisor, role_id, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 3, 'pending', ?)
        ");
        $ins->execute([
            $b['email'], $uname, $b['password'], $b['full_name'], $b['department'],
            $b['phone'], strtoupper($b['hrms_id']), $b['designation'], $b['posting_place'], $b['supervisor'], nowStr()
        ]);
        $newId = (int)$pdo->lastInsertId();
        logAction($pdo, $newId, $b['full_name'], 'auth.register', 'user', $newId, 'New registration (pending)', $ip);
        jsonResponse(['success' => true, 'message' => 'पंजीकरण हो गया है, कृपया प्रशासक की स्वीकृति की प्रतीक्षा करें।']);
    }

    // ==========================================
    // PROTECTED ENDPOINTS
    // ==========================================
    if (!$user) {
        jsonResponse(['error' => 'लॉगिन आवश्यक है'], 401);
    }

    if ($path === '/api/libraries' && $method === 'POST') {
        if (!hasPerm('libraries.manage')) jsonResponse(['error' => 'अनुमति नहीं है'], 403);
        $b = getBody();
        if (empty(trim($b['name'] ?? ''))) jsonResponse(['error' => 'पुस्तकालय का नाम अनिवार्य है'], 400);
        $stmt = $pdo->prepare("INSERT INTO libraries (name, code, location, description, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?)");
        $stmt->execute([trim($b['name']), $b['code'] ?? null, $b['location'] ?? null, $b['description'] ?? null, !empty($b['is_active']) ? 1 : 0, nowStr()]);
        $newId = (int)$pdo->lastInsertId();
        logAction($pdo, $user['id'], $user['full_name'], 'library.create', 'library', $newId, 'पुस्तकालय जोड़ा: ' . $b['name'], $ip);
        jsonResponse(['success' => true, 'id' => $newId]);
    }

    if (preg_match('/^\/api\/libraries\/(\d+)$/', $path, $m) && $method === 'PUT') {
        if (!hasPerm('libraries.manage')) jsonResponse(['error' => 'अनुमति नहीं है'], 403);
        $b = getBody();
        $stmt = $pdo->prepare("UPDATE libraries SET name = ?, code = ?, location = ?, description = ?, is_active = ? WHERE id = ?");
        $stmt->execute([trim($b['name'] ?? ''), $b['code'] ?? null, $b['location'] ?? null, $b['description'] ?? null, !empty($b['is_active']) ? 1 : 0, $m[1]]);
        logAction($pdo, $user['id'], $user['full_name'], 'library.update', 'library', $m[1], 'पुस्तकालय अद्यतन', $ip);
        jsonResponse(['success' => true]);
    }

    if (preg_match('/^\/api\/libraries\/(\d+)$/', $path, $m) && $method === 'DELETE') {
        if (!hasPerm('libraries.manage')) jsonResponse(['error' => 'अनुमति नहीं है'], 403);
        $pdo->prepare("DELETE FROM libraries WHERE id = ?")->execute([$m[1]]);
        logAction($pdo, $user['id'], $user['full_name'], 'library.delete', 'library', $m[1], 'पुस्तकालय हटाया', $ip);
        jsonResponse(['success' => true]);
    }

    if ($path === '/api/books' && $method === 'POST') {
        if (!hasPerm('books.manage')) jsonResponse(['error' => 'अनुमति नहीं है'], 403);
        $b = getBody();
        if (empty($b['library_id'])) jsonResponse(['error' => 'कृपया पुस्तकालय चुनें (पुस्तकालय अनिवार्य है)'], 400);

        $sn = isset($b['serial_number']) ? trim((string)$b['serial_number']) : '';
        if ($sn !== '') {
            if (!preg_match('/^\d+$/', $sn)) jsonResponse(['error' => 'क्रम संख्या केवल संख्यात्मक (Numerical) होनी चाहिए'], 400);
            $dup = $pdo->prepare("SELECT id FROM books WHERE library_id = ? AND serial_number = ?");
            $dup->execute([$b['library_id'], $sn]);
            if ($dup->fetch()) jsonResponse(['error' => "इस पुस्तकालय में क्रम संख्या $sn पहले से मौजूद है!"], 400);
        } else {
            $rows = $pdo->prepare("SELECT serial_number FROM books WHERE library_id = ? AND serial_number IS NOT NULL");
            $rows->execute([$b['library_id']]);
            $max = 0;
            while ($r = $rows->fetch()) {
                $num = (int)$r['serial_number'];
                if ($num > $max) $max = $num;
            }
            $sn = (string)($max + 1);
        }

        $roman = !empty($b['search_roman']) ? $b['search_roman'] : hindiToRoman(implode(' ', array_filter([$b['title'] ?? '', $b['author'] ?? '', $b['category'] ?? '', $b['publisher'] ?? ''])));
        $stmt = $pdo->prepare("
            INSERT INTO books (
                title, author, isbn, category, description, cover_gradient, total_copies, available_copies,
                published_year, publisher, pages, language, rating, created_at, created_by, search_roman,
                library_id, serial_number, cover_image, back_image, preface_image
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ");
        $copies = (int)($b['total_copies'] ?? 1);
        $avail = isset($b['available_copies']) ? (int)$b['available_copies'] : $copies;
        $stmt->execute([
            $b['title'], $b['author'], $b['isbn'] ?? null, $b['category'] ?? 'विविध', $b['description'] ?? null,
            $b['cover_gradient'] ?? 'sahitya', $copies, $avail, $b['published_year'] ?? null, $b['publisher'] ?? null,
            $b['pages'] ?? null, $b['language'] ?? 'हिन्दी', $b['rating'] ?? 0, nowStr(), $user['id'], $roman,
            $b['library_id'], $sn, $b['cover_image'] ?? null, $b['back_image'] ?? null, $b['preface_image'] ?? null
        ]);
        $newId = (int)$pdo->lastInsertId();
        $nb = $pdo->prepare("SELECT * FROM books WHERE id = ?");
        $nb->execute([$newId]);
        logAction($pdo, $user['id'], $user['full_name'], 'book.create', 'book', $newId, 'पुस्तक जोड़ी: ' . $b['title'], $ip);
        jsonResponse(['book' => $nb->fetch()]);
    }

    if (preg_match('/^\/api\/books\/(\d+)$/', $path, $m) && $method === 'PUT') {
        if (!hasPerm('books.manage')) jsonResponse(['error' => 'अनुमति नहीं है'], 403);
        $bookId = $m[1];
        $b = getBody();
        if (empty($b['library_id'])) jsonResponse(['error' => 'कृपया पुस्तकालय चुनें (पुस्तकालय अनिवार्य है)'], 400);

        $sn = isset($b['serial_number']) ? trim((string)$b['serial_number']) : '';
        if ($sn !== '') {
            if (!preg_match('/^\d+$/', $sn)) jsonResponse(['error' => 'क्रम संख्या केवल संख्यात्मक (Numerical) होनी चाहिए'], 400);
            $dup = $pdo->prepare("SELECT id FROM books WHERE library_id = ? AND serial_number = ? AND id != ?");
            $dup->execute([$b['library_id'], $sn, $bookId]);
            if ($dup->fetch()) jsonResponse(['error' => "इस पुस्तकालय में क्रम संख्या $sn पहले से मौजूद है!"], 400);
        } else {
            $rows = $pdo->prepare("SELECT serial_number FROM books WHERE library_id = ? AND serial_number IS NOT NULL");
            $rows->execute([$b['library_id']]);
            $max = 0;
            while ($r = $rows->fetch()) {
                $num = (int)$r['serial_number'];
                if ($num > $max) $max = $num;
            }
            $sn = (string)($max + 1);
        }

        $roman = !empty($b['search_roman']) ? $b['search_roman'] : hindiToRoman(implode(' ', array_filter([$b['title'] ?? '', $b['author'] ?? '', $b['category'] ?? '', $b['publisher'] ?? ''])));
        $copies = (int)($b['total_copies'] ?? 1);
        $avail = isset($b['available_copies']) ? (int)$b['available_copies'] : $copies;
        $stmt = $pdo->prepare("
            UPDATE books SET
                title = ?, author = ?, isbn = ?, category = ?, description = ?, cover_gradient = ?, total_copies = ?,
                available_copies = ?, published_year = ?, publisher = ?, pages = ?, language = ?, rating = ?, search_roman = ?,
                library_id = ?, serial_number = ?
            WHERE id = ?
        ");
        $stmt->execute([
            $b['title'], $b['author'], $b['isbn'] ?? null, $b['category'] ?? 'विविध', $b['description'] ?? null,
            $b['cover_gradient'] ?? 'sahitya', $copies, $avail, $b['published_year'] ?? null, $b['publisher'] ?? null,
            $b['pages'] ?? null, $b['language'] ?? 'हिन्दी', $b['rating'] ?? 0, $roman,
            $b['library_id'], $sn, $bookId
        ]);
        $nb = $pdo->prepare("SELECT * FROM books WHERE id = ?");
        $nb->execute([$bookId]);
        logAction($pdo, $user['id'], $user['full_name'], 'book.update', 'book', $bookId, 'पुस्तक अद्यतन', $ip);
        jsonResponse(['book' => $nb->fetch()]);
    }

    if (preg_match('/^\/api\/books\/(\d+)\/images$/', $path, $m) && $method === 'PUT') {
        if (!hasPerm('books.manage')) jsonResponse(['error' => 'अनुमति नहीं है'], 403);
        $bookId = $m[1];
        $body = getBody();
        $updates = [];
        $params = [];
        foreach (['cover_image', 'back_image', 'preface_image'] as $col) {
            if (array_key_exists($col, $body)) {
                $updates[] = "$col = ?";
                $params[] = $body[$col] ?: null;
            }
        }
        if (!empty($updates)) {
            $params[] = $bookId;
            $pdo->prepare("UPDATE books SET " . implode(', ', $updates) . " WHERE id = ?")->execute($params);
            logAction($pdo, $user['id'], $user['full_name'], 'book.images', 'book', $bookId, 'पुस्तक चित्र अद्यतन', $ip);
        }
        $nb = $pdo->prepare("SELECT * FROM books WHERE id = ?");
        $nb->execute([$bookId]);
        jsonResponse(['book' => $nb->fetch()]);
    }

    if (preg_match('/^\/api\/books\/(\d+)$/', $path, $m) && $method === 'DELETE') {
        if ($user['role_id'] !== 1) jsonResponse(['error' => 'केवल सुपरएडमिन पुस्तकें हटा सकते हैं'], 403);
        $pdo->prepare("DELETE FROM books WHERE id = ?")->execute([$m[1]]);
        logAction($pdo, $user['id'], $user['full_name'], 'book.delete', 'book', $m[1], 'पुस्तक हटाई गई', $ip);
        jsonResponse(['success' => true]);
    }

    if ($path === '/api/books/bulk-delete' && $method === 'POST') {
        if ($user['role_id'] !== 1) jsonResponse(['error' => 'केवल सुपरएडमिन पुस्तकें हटा सकते हैं'], 403);
        $body = getBody();
        $ids = $body['ids'] ?? [];
        $deletedCount = 0;
        if (is_array($ids) && !empty($ids)) {
            $placeholders = implode(',', array_fill(0, count($ids), '?'));
            $stmt = $pdo->prepare("DELETE FROM books WHERE id IN ($placeholders)");
            $stmt->execute($ids);
            $deletedCount = $stmt->rowCount();
            logAction($pdo, $user['id'], $user['full_name'], 'book.bulk_delete', 'book', null, "$deletedCount पुस्तकें हटाई गईं", $ip);
        }
        jsonResponse(['success' => true, 'deleted' => $deletedCount]);
    }

    if ($path === '/api/books/import' && $method === 'POST') {
        if (!hasPerm('books.manage')) jsonResponse(['error' => 'अनुमति नहीं है'], 403);
        $body = getBody();
        $items = $body['rows'] ?? ($body['books'] ?? []);
        $library_id = $body['library_id'] ?? null;
        $cover_gradient = $body['cover_gradient'] ?? 'sahitya';
        if (empty($items)) jsonResponse(['error' => 'अमान्य डेटा'], 400);
        if (!$library_id) jsonResponse(['error' => 'कृपया पुस्तकालय चुनें (पुस्तकालय अनिवार्य है)'], 400);

        $existingStmt = $pdo->prepare("SELECT serial_number FROM books WHERE library_id = ? AND serial_number IS NOT NULL");
        $existingStmt->execute([$library_id]);
        $seenSn = [];
        $maxSn = 0;
        while ($r = $existingStmt->fetch()) {
            $s = trim((string)$r['serial_number']);
            $seenSn[$s] = true;
            $num = (int)$s;
            if ($num > $maxSn) $maxSn = $num;
        }

        $now = nowStr();
        $count = 0;
        $pdo->beginTransaction();
        $ins = $pdo->prepare("
            INSERT INTO books (title, author, category, total_copies, available_copies, published_year, publisher, pages, language, isbn, cover_gradient, library_id, serial_number, created_at, created_by, search_roman)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ");
        foreach ($items as $item) {
            $title = trim((string)($item['title'] ?? ''));
            if ($title === '') continue;
            $sn = trim((string)($item['serial_number'] ?? ''));
            if ($sn !== '' && preg_match('/^\d+$/', $sn)) {
                if (isset($seenSn[$sn])) {
                    $maxSn++;
                    $sn = (string)$maxSn;
                } else {
                    $num = (int)$sn;
                    if ($num > $maxSn) $maxSn = $num;
                }
            } else {
                $maxSn++;
                $sn = (string)$maxSn;
            }
            $seenSn[$sn] = true;
            $roman = hindiToRoman(implode(' ', array_filter([$title, $item['author'] ?? '', $item['category'] ?? '', $item['publisher'] ?? ''])));
            $copies = (int)($item['total_copies'] ?? 1) ?: 1;
            $ins->execute([
                $title, $item['author'] ?? 'अज्ञात', $item['category'] ?? 'विविध',
                $copies, $copies, $item['published_year'] ?? null, $item['publisher'] ?? null,
                $item['pages'] ?? null, $item['language'] ?? 'हिन्दी', $item['isbn'] ?? null,
                $cover_gradient, $library_id, $sn, $now, $user['id'], $roman
            ]);
            $count++;
        }
        $pdo->commit();
        logAction($pdo, $user['id'], $user['full_name'], 'book.import', 'book', null, "थोक आयात से $count पुस्तकें जोड़ी गईं", $ip);
        jsonResponse(['success' => true, 'count' => $count, 'imported' => $count]);
    }

    // ==========================================
    // REQUESTS / BORROWING ENDPOINTS
    // ==========================================
    if ($path === '/api/requests' && $method === 'GET') {
        $statusFilter = $_GET['status'] ?? '';
        $sql = "
            SELECT r.*, b.title as book_title, b.author as book_author,
                   u.full_name as user_name, u.designation, u.department, u.department as user_department, u.phone as raw_user_phone,
                   admin.full_name as admin_name, admin.phone as admin_phone
            FROM requests r
            JOIN books b ON r.book_id = b.id
            JOIN users u ON r.user_id = u.id
            LEFT JOIN users admin ON r.approved_by = admin.id
        ";
        $where = [];
        $params = [];
        if (!hasPerm('requests.approve') && !hasPerm('borrow.manage')) {
            $where[] = "r.user_id = ?";
            $params[] = $user['id'];
        } elseif ($user['role_id'] !== 1) {
            $where[] = "b.library_id IN (SELECT library_id FROM user_libraries WHERE user_id = ?)";
            $params[] = $user['id'];
        }
        if ($statusFilter && $statusFilter !== 'all') {
            $where[] = "r.status = ?";
            $params[] = $statusFilter;
        }
        if (!empty($where)) {
            $sql .= " WHERE " . implode(' AND ', $where);
        }
        $sql .= " ORDER BY r.id DESC";
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll();
        $requests = [];
        foreach ($rows as $r) {
            $canSeePhone = ($r['status'] === 'approved' || $r['status'] === 'returned') && ((int)$r['approved_by'] === (int)$user['id'] || $user['role_id'] === 1);
            $r['user_phone'] = $canSeePhone ? $r['raw_user_phone'] : null;
            unset($r['raw_user_phone']);
            $requests[] = $r;
        }
        jsonResponse(['requests' => $requests]);
    }

    if ($path === '/api/requests' && $method === 'POST') {
        if (!hasPerm('requests.create')) jsonResponse(['error' => 'अनुमति नहीं है'], 403);
        $body = getBody();
        $book_id = $body['book_id'] ?? null;
        $stmt = $pdo->prepare("SELECT * FROM books WHERE id = ?");
        $stmt->execute([$book_id]);
        $book = $stmt->fetch();
        if (!$book) jsonResponse(['error' => 'पुस्तक नहीं मिली'], 404);
        if ((int)$book['available_copies'] <= 0) jsonResponse(['error' => 'इस पुस्तक की कोई प्रति उपलब्ध नहीं है'], 400);

        $act = $pdo->prepare("SELECT id FROM requests WHERE user_id = ? AND book_id = ? AND status IN ('pending', 'approved')");
        $act->execute([$user['id'], $book_id]);
        if ($act->fetch()) jsonResponse(['error' => 'इस पुस्तक के लिए आपका अनुरोध पहले से सक्रिय है'], 400);

        $ins = $pdo->prepare("INSERT INTO requests (user_id, book_id, status, note, created_at) VALUES (?, ?, 'pending', ?, ?)");
        $ins->execute([$user['id'], $book_id, $body['note'] ?? null, nowStr()]);
        $newId = (int)$pdo->lastInsertId();
        logAction($pdo, $user['id'], $user['full_name'], 'request.create', 'request', $newId, "Request for book #$book_id", $ip);
        jsonResponse(['success' => true, 'id' => $newId]);
    }

    if (preg_match('/^\/api\/requests\/(\d+)\/cancel$/', $path, $m) && $method === 'POST') {
        $reqId = $m[1];
        $stmt = $pdo->prepare("SELECT * FROM requests WHERE id = ?");
        $stmt->execute([$reqId]);
        $reqItem = $stmt->fetch();
        if (!$reqItem) jsonResponse(['error' => 'अनुरोध नहीं मिला'], 404);
        if ((int)$reqItem['user_id'] !== (int)$user['id'] && !hasPerm('requests.approve')) jsonResponse(['error' => 'अनुमति नहीं है'], 403);
        if ($reqItem['status'] !== 'pending') jsonResponse(['error' => 'केवल लंबित अनुरोध रद्द किए जा सकते हैं'], 400);

        $pdo->prepare("UPDATE requests SET status = 'cancelled', updated_at = ? WHERE id = ?")->execute([nowStr(), $reqId]);
        logAction($pdo, $user['id'], $user['full_name'], 'request.cancel', 'request', $reqId, 'Request cancelled', $ip);
        jsonResponse(['success' => true]);
    }

    if (preg_match('/^\/api\/requests\/(\d+)\/decision$/', $path, $m) && $method === 'POST') {
        if (!hasPerm('requests.approve')) jsonResponse(['error' => 'अनुमति नहीं है'], 403);
        $reqId = $m[1];
        $body = getBody();
        $decision = $body['decision'] ?? '';
        $due_date = $body['due_date'] ?? null;
        if (!in_array($decision, ['approved', 'rejected'], true)) jsonResponse(['error' => 'अमान्य निर्णय'], 400);

        $stmt = $pdo->prepare("
            SELECT r.*, b.library_id, u.full_name as user_name, u.phone as user_phone
            FROM requests r
            JOIN books b ON r.book_id = b.id
            JOIN users u ON r.user_id = u.id
            WHERE r.id = ?
        ");
        $stmt->execute([$reqId]);
        $reqItem = $stmt->fetch();
        if (!$reqItem) jsonResponse(['error' => 'अनुरोध नहीं मिला'], 404);
        if ($reqItem['status'] !== 'pending') jsonResponse(['error' => 'यह अनुरोध अब लंबित नहीं है'], 400);

        if ($user['role_id'] !== 1) {
            $acc = $pdo->prepare("SELECT 1 FROM user_libraries WHERE user_id = ? AND library_id = ?");
            $acc->execute([$user['id'], $reqItem['library_id']]);
            if (!$acc->fetch()) jsonResponse(['error' => 'इस लाइब्रेरी के अनुरोधों को स्वीकृत करने की अनुमति नहीं है'], 403);
        }

        $now = nowStr();
        if ($decision === 'approved') {
            $bStmt = $pdo->prepare("SELECT * FROM books WHERE id = ?");
            $bStmt->execute([$reqItem['book_id']]);
            $book = $bStmt->fetch();
            if ((int)$book['available_copies'] <= 0) jsonResponse(['error' => 'पुस्तक उपलब्ध नहीं है'], 400);
            $pdo->prepare("UPDATE requests SET status = 'approved', approved_by = ?, due_date = ?, updated_at = ? WHERE id = ?")->execute([$user['id'], $due_date, $now, $reqId]);
            $pdo->prepare("UPDATE books SET available_copies = available_copies - 1 WHERE id = ?")->execute([$reqItem['book_id']]);
        } else {
            $pdo->prepare("UPDATE requests SET status = 'rejected', approved_by = ?, updated_at = ? WHERE id = ?")->execute([$user['id'], $now, $reqId]);
        }
        logAction($pdo, $user['id'], $user['full_name'], "request.$decision", 'request', $reqId, "Decision: $decision", $ip);
        jsonResponse([
            'success' => true,
            'user_name' => $decision === 'approved' ? $reqItem['user_name'] : null,
            'user_phone' => $decision === 'approved' ? $reqItem['user_phone'] : null
        ]);
    }

    if (preg_match('/^\/api\/requests\/(\d+)\/return$/', $path, $m) && $method === 'POST') {
        if (!hasPerm('borrow.manage')) jsonResponse(['error' => 'अनुमति नहीं है'], 403);
        $reqId = $m[1];
        $stmt = $pdo->prepare("SELECT * FROM requests WHERE id = ?");
        $stmt->execute([$reqId]);
        $reqItem = $stmt->fetch();
        if (!$reqItem) jsonResponse(['error' => 'अनुरोध नहीं मिला'], 404);

        $now = nowStr();
        $pdo->prepare("UPDATE requests SET status = 'returned', returned_at = ?, updated_at = ? WHERE id = ?")->execute([$now, $now, $reqId]);
        $pdo->prepare("UPDATE books SET available_copies = MIN(total_copies, available_copies + 1) WHERE id = ?")->execute([$reqItem['book_id']]);
        logAction($pdo, $user['id'], $user['full_name'], 'request.return', 'request', $reqId, 'Book returned', $ip);
        jsonResponse(['success' => true]);
    }

    // ==========================================
    // ADMIN ENDPOINTS
    // ==========================================
    if ($path === '/api/admin/stats' && $method === 'GET') {
        if (!hasPerm('reports.view')) jsonResponse(['error' => 'अनुमति नहीं है'], 403);
        $tb = $pdo->query("SELECT COUNT(*) as c, COALESCE(SUM(total_copies),0) as tc, COALESCE(SUM(available_copies),0) as ac FROM books")->fetch();
        $tu = $pdo->query("SELECT COUNT(*) as c FROM users WHERE status='active'")->fetch();
        $tr = $pdo->query("SELECT COUNT(*) as c FROM requests WHERE status='pending'")->fetch();
        $ta = $pdo->query("SELECT COUNT(*) as c FROM requests WHERE status='approved'")->fetch();
        $by_category = $pdo->query("SELECT category, COUNT(*) as c FROM books GROUP BY category ORDER BY c DESC")->fetchAll();
        $by_status = $pdo->query("SELECT status, COUNT(*) as c FROM requests GROUP BY status")->fetchAll();
        $popular = $pdo->query("
            SELECT b.title, b.author, COUNT(r.id) as borrows
            FROM requests r JOIN books b ON r.book_id = b.id
            GROUP BY b.id ORDER BY borrows DESC LIMIT 5
        ")->fetchAll();
        $activity = $pdo->query("
            SELECT substr(created_at, 1, 10) as day, COUNT(*) as c
            FROM requests GROUP BY day ORDER BY day DESC LIMIT 10
        ")->fetchAll();

        $totals = [
            'books' => (int)($tb['c'] ?? 0),
            'copies' => (int)($tb['tc'] ?? 0),
            'available' => (int)($tb['ac'] ?? 0),
            'users' => (int)($tu['c'] ?? 0),
            'pending' => (int)($tr['c'] ?? 0),
            'active' => (int)($ta['c'] ?? 0)
        ];
        jsonResponse([
            'totals' => $totals,
            'by_category' => $by_category,
            'by_status' => $by_status,
            'popular' => $popular,
            'activity' => array_reverse($activity),
            'stats' => [
                'total_books' => $totals['books'],
                'total_copies' => $totals['copies'],
                'available_copies' => $totals['available'],
                'total_users' => $totals['users'],
                'pending_requests' => $totals['pending'],
                'active_borrows' => $totals['active']
            ]
        ]);
    }

    if ($path === '/api/admin/my-stats' && $method === 'GET') {
        $stmt = $pdo->prepare("SELECT status, COUNT(*) as c FROM requests WHERE user_id = ? GROUP BY status");
        $stmt->execute([$user['id']]);
        $counts = ['pending' => 0, 'approved' => 0, 'rejected' => 0, 'returned' => 0, 'cancelled' => 0];
        while ($r = $stmt->fetch()) {
            $counts[$r['status']] = (int)$r['c'];
        }
        jsonResponse([
            'counts' => $counts,
            'stats' => [
                'my_pending' => $counts['pending'],
                'my_borrowed' => $counts['approved'],
                'my_returned' => $counts['returned']
            ]
        ]);
    }

    if ($path === '/api/admin/users' && $method === 'GET') {
        if (!hasPerm('users.view')) jsonResponse(['error' => 'अनुमति नहीं है'], 403);
        $rows = $pdo->query("
            SELECT u.id, u.email, u.username, u.full_name, u.department, u.phone, u.hrms_id, u.designation, u.posting_place, u.supervisor, u.role_id, u.status, u.created_at,
                   r.name as role_name, r.label as role_label
            FROM users u
            LEFT JOIN roles r ON u.role_id = r.id
            ORDER BY u.id ASC
        ")->fetchAll();
        $libStmt = $pdo->prepare("SELECT library_id FROM user_libraries WHERE user_id = ?");
        foreach ($rows as &$uRow) {
            $libStmt->execute([$uRow['id']]);
            $uRow['library_ids'] = array_map(fn($x) => (int)$x['library_id'], $libStmt->fetchAll());
        }
        jsonResponse(['users' => $rows]);
    }

    if ($path === '/api/admin/registrations' && $method === 'GET') {
        if (!hasPerm('users.approve')) jsonResponse(['error' => 'अनुमति नहीं है'], 403);
        $statusFilter = $_GET['status'] ?? 'pending';
        $sql = "SELECT u.id, u.email, u.username, u.full_name, u.department, u.phone, u.hrms_id, u.designation, u.posting_place, u.supervisor, u.role_id, u.status, u.created_at FROM users u";
        $params = [];
        if ($statusFilter === 'all') {
            $sql .= " WHERE u.status IN ('pending', 'active', 'rejected')";
        } else {
            $sql .= " WHERE u.status = ?";
            $params[] = $statusFilter;
        }
        $sql .= " ORDER BY u.created_at DESC";
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        jsonResponse(['registrations' => $stmt->fetchAll()]);
    }

    if (preg_match('/^\/api\/admin\/registrations\/(\d+)$/', $path, $m) && $method === 'PUT') {
        if (!hasPerm('users.approve')) jsonResponse(['error' => 'अनुमति नहीं है'], 403);
        $tgtId = (int)$m[1];
        $body = getBody();
        $status = $body['status'] ?? '';
        if ($status !== 'active' && $status !== 'rejected') jsonResponse(['error' => 'अमान्य स्थिति'], 400);
        $pdo->prepare("UPDATE users SET status = ? WHERE id = ?")->execute([$status, $tgtId]);
        logAction($pdo, $user['id'], $user['full_name'], 'registration.approve', 'user', $tgtId, "Registration $status", $ip);
        jsonResponse(['success' => true]);
    }

    if ($path === '/api/admin/users' && $method === 'POST') {
        if (!hasPerm('users.manage')) jsonResponse(['error' => 'अनुमति नहीं है'], 403);
        $b = getBody();
        if (empty($b['email']) || empty($b['password']) || empty($b['full_name'])) jsonResponse(['error' => 'सभी फ़ील्ड आवश्यक हैं'], 400);
        $uname = !empty($b['username']) ? $b['username'] : explode('@', $b['email'])[0];
        $ex = $pdo->prepare("SELECT id FROM users WHERE email = ? OR (username IS NOT NULL AND username = ?)");
        $ex->execute([$b['email'], $uname]);
        if ($ex->fetch()) jsonResponse(['error' => 'यह ईमेल या यूज़रनेम पहले से पंजीकृत है'], 400);

        $ins = $pdo->prepare("
            INSERT INTO users (email, username, password, full_name, department, phone, hrms_id, designation, posting_place, supervisor, role_id, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)
        ");
        $ins->execute([
            $b['email'], $uname, $b['password'], $b['full_name'], $b['department'] ?? null, $b['phone'] ?? null,
            !empty($b['hrms_id']) ? strtoupper($b['hrms_id']) : null, $b['designation'] ?? null,
            $b['posting_place'] ?? null, $b['supervisor'] ?? null, $b['role_id'] ?? 3, nowStr()
        ]);
        $newId = (int)$pdo->lastInsertId();
        if (!empty($b['library_ids']) && is_array($b['library_ids'])) {
            $lIns = $pdo->prepare("INSERT INTO user_libraries (user_id, library_id) VALUES (?, ?)");
            foreach ($b['library_ids'] as $lid) {
                $lIns->execute([$newId, $lid]);
            }
        }
        logAction($pdo, $user['id'], $user['full_name'], 'user.create', 'user', $newId, 'Created user ' . $b['email'], $ip);
        jsonResponse(['success' => true, 'id' => $newId]);
    }

    if (preg_match('/^\/api\/admin\/users\/(\d+)$/', $path, $m) && $method === 'PUT') {
        if (!hasPerm('users.manage')) jsonResponse(['error' => 'अनुमति नहीं है'], 403);
        $tgtId = (int)$m[1];
        $b = getBody();
        $stmt = $pdo->prepare("
            UPDATE users SET full_name = ?, username = ?, email = ?, department = ?, phone = ?, hrms_id = ?, designation = ?, posting_place = ?, supervisor = ?, role_id = ?, status = ?
            WHERE id = ?
        ");
        $stmt->execute([
            $b['full_name'] ?? '', $b['username'] ?: null, $b['email'] ?: null, $b['department'] ?: null,
            $b['phone'] ?: null, !empty($b['hrms_id']) ? strtoupper($b['hrms_id']) : null,
            $b['designation'] ?: null, $b['posting_place'] ?: null, $b['supervisor'] ?: null,
            $b['role_id'] ?? 3, $b['status'] ?? 'active', $tgtId
        ]);
        if (isset($b['library_ids']) && is_array($b['library_ids'])) {
            $pdo->prepare("DELETE FROM user_libraries WHERE user_id = ?")->execute([$tgtId]);
            $lIns = $pdo->prepare("INSERT INTO user_libraries (user_id, library_id) VALUES (?, ?)");
            foreach ($b['library_ids'] as $lid) {
                $lIns->execute([$tgtId, $lid]);
            }
        }
        logAction($pdo, $user['id'], $user['full_name'], 'user.update', 'user', $tgtId, 'Updated user', $ip);
        jsonResponse(['success' => true]);
    }

    if (preg_match('/^\/api\/admin\/users\/(\d+)$/', $path, $m) && $method === 'DELETE') {
        if (!hasPerm('users.manage')) jsonResponse(['error' => 'अनुमति नहीं है'], 403);
        $tgtId = (int)$m[1];
        if ($tgtId === 1) jsonResponse(['error' => 'मुख्य सुपर-एडमिन को नहीं हटाया जा सकता'], 400);
        $pdo->prepare("DELETE FROM users WHERE id = ?")->execute([$tgtId]);
        logAction($pdo, $user['id'], $user['full_name'], 'user.delete', 'user', $tgtId, 'Deleted user', $ip);
        jsonResponse(['success' => true]);
    }

    if ($path === '/api/admin/roles' && $method === 'GET') {
        if (!hasPerm('roles.view')) jsonResponse(['error' => 'अनुमति नहीं है'], 403);
        jsonResponse([
            'roles' => $pdo->query("SELECT * FROM roles ORDER BY rank ASC")->fetchAll(),
            'permissions' => $pdo->query("SELECT * FROM permissions ORDER BY category, code")->fetchAll(),
            'role_permissions' => $pdo->query("SELECT * FROM role_permissions")->fetchAll(),
            'user_counts' => $pdo->query("SELECT role_id, COUNT(*) as cnt FROM users GROUP BY role_id")->fetchAll()
        ]);
    }

    if (preg_match('/^\/api\/admin\/roles\/(\d+)\/permissions$/', $path, $m) && $method === 'PUT') {
        if (!hasPerm('roles.manage')) jsonResponse(['error' => 'अनुमति नहीं है'], 403);
        $roleId = (int)$m[1];
        if ($roleId === 1) jsonResponse(['error' => 'सुपर-एडमिन की अनुमतियाँ नहीं बदली जा सकतीं'], 400);
        $body = getBody();
        $permissionIds = $body['permission_ids'] ?? ($body['permissionIds'] ?? []);
        $pdo->prepare("DELETE FROM role_permissions WHERE role_id = ?")->execute([$roleId]);
        if (is_array($permissionIds)) {
            $ins = $pdo->prepare("INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)");
            foreach ($permissionIds as $pid) {
                $ins->execute([$roleId, $pid]);
            }
        }
        logAction($pdo, $user['id'], $user['full_name'], 'role.permissions', 'role', $roleId, 'Updated permissions', $ip);
        jsonResponse(['success' => true]);
    }

    if ($path === '/api/admin/settings' && $method === 'GET') {
        if (!hasPerm('settings.manage')) jsonResponse(['error' => 'अनुमति नहीं है'], 403);
        $rows = $pdo->query("SELECT key, value, updated_at FROM settings")->fetchAll();
        jsonResponse(['settings' => $rows]);
    }

    if ($path === '/api/admin/settings' && $method === 'PUT') {
        if (!hasPerm('settings.manage')) jsonResponse(['error' => 'अनुमति नहीं है'], 403);
        $body = getBody();
        $pairs = isset($body['settings']) && is_array($body['settings']) ? $body['settings'] : $body;
        $now = nowStr();
        $stmt = $pdo->prepare("
            INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
        ");
        foreach ($pairs as $k => $v) {
            $stmt->execute([$k, (string)$v, $now]);
        }
        logAction($pdo, $user['id'], $user['full_name'], 'settings.update', 'settings', null, 'Updated app settings', $ip);
        jsonResponse(['success' => true]);
    }

    if ($path === '/api/admin/logs' && $method === 'GET') {
        if (!hasPerm('logs.view')) jsonResponse(['error' => 'अनुमति नहीं है'], 403);
        $limit = (int)($_GET['limit'] ?? 100) ?: 100;
        $stmt = $pdo->prepare("
            SELECT l.*, u.email as user_email
            FROM logs l
            LEFT JOIN users u ON l.user_id = u.id
            ORDER BY l.id DESC LIMIT ?
        ");
        $stmt->bindValue(1, $limit, PDO::PARAM_INT);
        $stmt->execute();
        jsonResponse(['logs' => $stmt->fetchAll()]);
    }

    // ==========================================
    // मेरी रचना (WRITINGS MODULE) ENDPOINTS
    // ==========================================
    if ($path === '/api/writings' && $method === 'GET') {
        $myStmt = $pdo->prepare("SELECT * FROM writings WHERE user_id = ? ORDER BY id DESC");
        $myStmt->execute([$user['id']]);
        $allWritings = [];
        if ($user['role_id'] === 1) {
            $allWritings = $pdo->query("SELECT * FROM writings ORDER BY id DESC")->fetchAll();
        }
        jsonResponse([
            'my_writings' => $myStmt->fetchAll(),
            'all_writings' => $allWritings
        ]);
    }

    if ($path === '/api/writings' && $method === 'POST') {
        $body = getBody();
        $title = trim($body['title'] ?? '');
        $category = trim($body['category'] ?? 'कविता');
        $content = trim($body['content'] ?? '');
        $forPublic = !empty($body['for_public_viewing']) ? 1 : 0;
        $forMagazine = !empty($body['for_magazine']) ? 1 : 0;

        if ($title === '' || $content === '') {
            jsonResponse(['error' => 'रचना का शीर्षक और विषय-वस्तु आवश्यक है'], 400);
        }
        if (!$forPublic && !$forMagazine) {
            jsonResponse(['error' => 'कृपया कम से कम एक विकल्प चुनें (सार्वजनिक पठन या पत्रिका प्रकाशन)'], 400);
        }

        $publicStatus = $forPublic ? 'pending' : 'none';
        $magazineStatus = $forMagazine ? 'pending' : 'none';
        $stmt = $pdo->prepare("
            INSERT INTO writings (
                user_id, author_name, department, designation, title, category, content,
                for_public_viewing, for_magazine, public_status, magazine_status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ");
        $stmt->execute([
            $user['id'], $user['full_name'], $user['department'] ?? null, $user['designation'] ?? null,
            $title, $category, $content, $forPublic, $forMagazine, $publicStatus, $magazineStatus, nowStr()
        ]);
        $newId = (int)$pdo->lastInsertId();
        logAction($pdo, $user['id'], $user['full_name'], 'writing.create', 'writing', $newId, "Submitted writing: $title", $ip);
        jsonResponse(['success' => true, 'id' => $newId]);
    }

    if (preg_match('/^\/api\/writings\/(\d+)$/', $path, $m) && $method === 'DELETE') {
        $wId = (int)$m[1];
        $stmt = $pdo->prepare("SELECT * FROM writings WHERE id = ?");
        $stmt->execute([$wId]);
        $item = $stmt->fetch();
        if (!$item) jsonResponse(['error' => 'रचना नहीं मिली'], 404);
        if ((int)$item['user_id'] !== (int)$user['id'] && $user['role_id'] !== 1) {
            jsonResponse(['error' => 'अनुमति नहीं है'], 403);
        }
        $pdo->prepare("DELETE FROM writings WHERE id = ?")->execute([$wId]);
        logAction($pdo, $user['id'], $user['full_name'], 'writing.delete', 'writing', $wId, "Deleted writing #$wId", $ip);
        jsonResponse(['success' => true]);
    }

    if (preg_match('/^\/api\/writings\/(\d+)\/decision$/', $path, $m) && $method === 'POST') {
        if ($user['role_id'] !== 1) {
            jsonResponse(['error' => 'केवल सुपर-एडमिन ही रचना स्वीकृत कर सकते हैं'], 403);
        }
        $wId = (int)$m[1];
        $stmt = $pdo->prepare("SELECT * FROM writings WHERE id = ?");
        $stmt->execute([$wId]);
        $item = $stmt->fetch();
        if (!$item) jsonResponse(['error' => 'रचना नहीं मिली'], 404);

        $body = getBody();
        $target = $body['target'] ?? '';
        $decision = $body['decision'] ?? '';
        $adminNote = array_key_exists('admin_note', $body) ? $body['admin_note'] : $item['admin_note'];
        if (!in_array($decision, ['approved', 'rejected'], true)) {
            jsonResponse(['error' => 'अमान्य निर्णय'], 400);
        }

        $newPublicStatus = $item['public_status'];
        $newMagazineStatus = $item['magazine_status'];
        if ($target === 'public') {
            $newPublicStatus = $decision;
        } elseif ($target === 'magazine') {
            $newMagazineStatus = $decision;
        } elseif ($target === 'both') {
            if ($item['for_public_viewing']) $newPublicStatus = $decision;
            if ($item['for_magazine']) $newMagazineStatus = $decision;
        } else {
            jsonResponse(['error' => 'अमान्य लक्ष्य'], 400);
        }

        $pdo->prepare("
            UPDATE writings
            SET public_status = ?, magazine_status = ?, admin_note = ?, approved_by = ?, approved_at = ?
            WHERE id = ?
        ")->execute([$newPublicStatus, $newMagazineStatus, $adminNote ?: null, $user['id'], nowStr(), $wId]);

        logAction($pdo, $user['id'], $user['full_name'], "writing.$target.$decision", 'writing', $wId, "Writing #$wId $target: $decision", $ip);
        jsonResponse(['success' => true, 'public_status' => $newPublicStatus, 'magazine_status' => $newMagazineStatus]);
    }

    jsonResponse(['error' => 'Endpoint not found'], 404);
} catch (Exception $err) {
    jsonResponse(['error' => $err->getMessage()], 500);
}
