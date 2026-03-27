<?php
declare(strict_types=1);

/*
 * ChiselMod Website Sync - DB-queue backend.
 *
 * Instead of proxying HTTP to the game server (which requires an open inbound
 * port on the game host), this file talks directly to the shared MySQL database.
 * The plugin polls website_purchase_jobs every 5s and applies rewards in-game.
 * Player / leaderboard data is read straight from the DB tables the plugin keeps
 * up to date.
 *
 * Endpoints:
 *   GET  /sync/health
 *   GET  /sync/store/player?username=<name>
 *   POST /sync/store/purchase        body: { uuid, product, username? }
 *   GET  /sync/job/status?id=<jobId>
 *   GET  /sync/leaderboard/players
 *   GET  /sync/leaderboard/kingdoms
 */

// ---------------------------------------------------------------------------
// DB credentials - same database the plugin uses
// ---------------------------------------------------------------------------
define('DB_HOST', 'srv1947.hstgr.io');
define('DB_PORT', 3306);
define('DB_NAME', 'u787705592_chiselmods');
define('DB_USER', 'u787705592_chisel');
define('DB_PASS', 'Allahuakbar2775123');

// Optional shared secret for write endpoints.
// Leave empty only during initial testing. For production, set a strong secret
// and send it from a trusted server-side caller (not public browser JS).
define('STORE_ENABLED', false);
define('STORE_PURCHASE_SECRET', 'ChiselQueue_2026_3xA9Jv0mQp4Rk8Nw2Tt7Yh5Bf1Ls6Uz');
define('STORE_PURCHASE_SECRET_HEADER', 'X-Chisel-Store-Secret');

// ---------------------------------------------------------------------------
// Routing
// ---------------------------------------------------------------------------
$basePath = '/sync';

$allowedPaths = [
    '/health',
    '/store/player',
    '/store/purchase',
    '/job/status',
    '/leaderboard/players',
    '/leaderboard/kingdoms',
];

$requestMethod = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$requestUri    = $_SERVER['REQUEST_URI'] ?? '/';
$requestPath   = parse_url($requestUri, PHP_URL_PATH) ?? '/';
$queryString   = $_SERVER['QUERY_STRING'] ?? '';

// CORS pre-flight
if (strcasecmp($requestMethod, 'OPTIONS') === 0) {
    header('Access-Control-Allow-Origin: *');
    header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, Accept, ' . STORE_PURCHASE_SECRET_HEADER);
    http_response_code(204);
    exit;
}

setCorsHeaders();

if (strpos($requestPath, $basePath) !== 0) {
    sendJson(404, ['ok' => false, 'message' => 'Unknown route.']);
}

$endpointPath = substr($requestPath, strlen($basePath));
$endpointPath = '/' . ltrim((string)$endpointPath, '/');
$endpointPath = preg_replace('#/{2,}#', '/', $endpointPath) ?: '/';

if (!in_array($endpointPath, $allowedPaths, true)) {
    sendJson(404, ['ok' => false, 'message' => 'Endpoint not found.']);
}

// Parse query params
$params = [];
if ($queryString !== '') {
    parse_str($queryString, $params);
}

// Route
switch ($endpointPath) {
    case '/health':
        handleHealth();
        break;
    case '/store/player':
        handleStorePlayer($params);
        break;
    case '/store/purchase':
        handleStorePurchase();
        break;
    case '/job/status':
        handleJobStatus($params);
        break;
    case '/leaderboard/players':
        handleLeaderboardPlayers();
        break;
    case '/leaderboard/kingdoms':
        handleLeaderboardKingdoms();
        break;
}

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

function handleHealth(): void
{
    sendJson(200, [
        'ok' => true,
        'service' => 'chiselmod-sync',
        'mode' => 'db-queue',
        'storeEnabled' => STORE_ENABLED,
    ]);
}

function handleStorePlayer(array $params): void
{
    ensureStoreEnabled();

    $username = trim((string)($params['username'] ?? $params['player'] ?? $params['player_name'] ?? ''));
    if ($username === '') {
        sendJson(400, ['ok' => false, 'message' => 'Missing username query parameter.']);
    }

    if (!preg_match('/^[A-Za-z0-9_]{3,16}$/', $username)) {
        sendJson(400, ['ok' => false, 'message' => 'Invalid username format.']);
    }

    $pdo = getDb();

    // Look up UUID from players table
    $stmt = $pdo->prepare('SELECT player_uuid FROM players WHERE player_name = ? LIMIT 1');
    $stmt->execute([$username]);
    $row = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$row) {
        sendJson(404, ['ok' => false, 'exists' => false, 'message' => 'Player not found in server database.']);
    }
    $uuid = $row['player_uuid'];

    // Lives
    $stmt = $pdo->prepare('SELECT lives, banned FROM chisel_lives_players WHERE uuid = ? LIMIT 1');
    $stmt->execute([$uuid]);
    $livesRow   = $stmt->fetch(PDO::FETCH_ASSOC);
    $livesCount = $livesRow ? (int)$livesRow['lives'] : 0;
    $banned     = $livesRow ? (bool)$livesRow['banned'] : false;

    // Rank
    $stmt = $pdo->prepare('SELECT rank FROM player_ranks WHERE uuid = ? LIMIT 1');
    $stmt->execute([$uuid]);
    $rankRow = $stmt->fetch(PDO::FETCH_ASSOC);
    $rank    = $rankRow ? (string)$rankRow['rank'] : 'default';

    sendJson(200, [
        'ok'     => true,
        'exists' => true,
        'player' => [
            'uuid'        => $uuid,
            'username'    => $username,
            'lives'       => $livesCount,
            'banned'      => $banned,
            'rank'        => $rank,
            'rankDisplay' => ucfirst(strtolower($rank)),
        ],
    ]);
}

function handleStorePurchase(): void
{
    ensureStoreEnabled();

    if (strcasecmp((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'), 'POST') !== 0) {
        sendJson(405, ['ok' => false, 'message' => 'Method not allowed.']);
    }

    $requiredSecret = trim((string)STORE_PURCHASE_SECRET);
    if ($requiredSecret !== '') {
        $provided = getRequestHeader(STORE_PURCHASE_SECRET_HEADER);
        if (!hash_equals($requiredSecret, $provided)) {
            sendJson(401, ['ok' => false, 'message' => 'Unauthorized purchase request.']);
        }
    }

    $body = (string)file_get_contents('php://input');
    $data = json_decode($body, true);
    if (!is_array($data)) {
        parse_str($body, $data);
    }

    $uuid     = trim((string)($data['uuid'] ?? $data['player_uuid'] ?? ''));
    $product  = trim((string)($data['product'] ?? $data['type'] ?? $data['item'] ?? ''));
    $username = trim((string)($data['username'] ?? $data['player_name'] ?? $data['player'] ?? ''));

    $product = strtolower(str_replace(['-', ' '], '_', $product));
    $allowedProducts = [
        '1_life', '1_lives', 'life_1', '1', '1life',
        '5_lives', '5_life', 'life_5', '5', '5lives',
        '10_lives', '10_life', 'life_10', '10', '10lives',
        'revival', 'revive',
        'rank_gold', 'gold',
        'rank_diamond', 'diamond',
        'rank_netherite', 'netherite',
    ];

    if ($uuid === '' || $product === '') {
        sendJson(400, ['ok' => false, 'message' => 'Missing required fields: uuid and product.']);
    }

    // Basic UUID format check
    if (!preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $uuid)) {
        sendJson(400, ['ok' => false, 'message' => 'Invalid UUID format.']);
    }

    if ($username !== '' && !preg_match('/^[A-Za-z0-9_]{3,16}$/', $username)) {
        sendJson(400, ['ok' => false, 'message' => 'Invalid username format.']);
    }

    if (!in_array($product, $allowedProducts, true)) {
        sendJson(400, ['ok' => false, 'message' => 'Unsupported product type.']);
    }

    $pdo  = getDb();

    // Require that UUID already exists in players table.
    $existsStmt = $pdo->prepare('SELECT 1 FROM players WHERE player_uuid = ? LIMIT 1');
    $existsStmt->execute([$uuid]);
    if (!$existsStmt->fetch(PDO::FETCH_NUM)) {
        sendJson(404, ['ok' => false, 'message' => 'Player UUID was not found in server database.']);
    }

    // Basic anti-spam throttle: reject if too many pending jobs already exist.
    $throttleStmt = $pdo->prepare(
        'SELECT COUNT(*) FROM website_purchase_jobs WHERE uuid = ? AND status = \'pending\''
    );
    $throttleStmt->execute([$uuid]);
    $pendingCount = (int)$throttleStmt->fetchColumn();
    if ($pendingCount >= 3) {
        sendJson(429, ['ok' => false, 'message' => 'Too many pending purchases for this player. Please wait.']);
    }

    // Duplicate burst guard: same UUID+product in the last 15 seconds.
    $dupeStmt = $pdo->prepare(
        'SELECT COUNT(*) FROM website_purchase_jobs'
        . ' WHERE uuid = ? AND product = ? AND created_at >= (NOW() - INTERVAL 15 SECOND)'
    );
    $dupeStmt->execute([$uuid, $product]);
    $recentSameProduct = (int)$dupeStmt->fetchColumn();
    if ($recentSameProduct > 0) {
        sendJson(429, ['ok' => false, 'message' => 'Duplicate purchase detected. Please wait a moment.']);
    }

    $stmt = $pdo->prepare(
        'INSERT INTO website_purchase_jobs (uuid, username, product) VALUES (?, ?, ?)'
    );
    $stmt->execute([$uuid, $username !== '' ? $username : null, $product]);
    $jobId = (int)$pdo->lastInsertId();

    sendJson(200, [
        'ok'      => true,
        'queued'  => true,
        'jobId'   => $jobId,
        'message' => 'Purchase queued. The plugin will process it within a few seconds.',
    ]);
}

function handleJobStatus(array $params): void
{
    $id = isset($params['id']) ? (int)$params['id'] : 0;
    if ($id <= 0) {
        sendJson(400, ['ok' => false, 'message' => 'Missing or invalid job id.']);
    }

    $pdo  = getDb();
    $stmt = $pdo->prepare(
        'SELECT id, uuid, username, product, status, created_at, processed_at, error_message'
        . ' FROM website_purchase_jobs WHERE id = ? LIMIT 1'
    );
    $stmt->execute([$id]);
    $row = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$row) {
        sendJson(404, ['ok' => false, 'message' => 'Job not found.']);
    }

    sendJson(200, [
        'ok'  => true,
        'job' => [
            'id'           => (int)$row['id'],
            'uuid'         => $row['uuid'],
            'username'     => $row['username'],
            'product'      => $row['product'],
            'status'       => $row['status'],
            'createdAt'    => $row['created_at'],
            'processedAt'  => $row['processed_at'],
            'errorMessage' => $row['error_message'],
        ],
    ]);
}

function handleLeaderboardPlayers(): void
{
    $pdo  = getDb();
    $stmt = $pdo->query(
        'SELECT COALESCE(NULLIF(TRIM(p.player_name), \'\'), pb.player_uuid) AS name, pb.bounty'
        . ' FROM player_bounties pb'
        . ' LEFT JOIN players p ON p.player_uuid = pb.player_uuid'
        . ' ORDER BY pb.bounty DESC LIMIT 10'
    );
    $rows    = $stmt->fetchAll(PDO::FETCH_ASSOC);
    $entries = array_map(static fn($r) => ['name' => $r['name'], 'bounty' => (int)$r['bounty']], $rows);
    sendJson(200, $entries);
}

function handleLeaderboardKingdoms(): void
{
    $pdo  = getDb();
    $kingdomsTable = resolveFirstExistingTable($pdo, ['kingdoms']);
    $membersTable = resolveFirstExistingTable($pdo, ['kingdom_members', 'members']);

    if ($kingdomsTable !== null && $membersTable !== null) {
        $stmt = $pdo->query(
            'SELECT k.name AS name, '
            . 'COALESCE(SUM(pb.bounty), 0) + COALESCE(MAX(kb.bounty), 0) AS bounty '
            . 'FROM ' . $kingdomsTable . ' k '
            . 'LEFT JOIN ' . $membersTable . ' km ON km.kingdom = k.name '
            . 'LEFT JOIN player_bounties pb ON pb.player_uuid = km.player_uuid '
            . 'LEFT JOIN kingdom_bounties kb ON kb.kingdom_name = k.name '
            . 'GROUP BY k.name ORDER BY bounty DESC LIMIT 10'
        );
    } else {
        $stmt = $pdo->query(
            'SELECT kingdom_name AS name, bounty FROM kingdom_bounties ORDER BY bounty DESC LIMIT 10'
        );
    }

    $rows    = $stmt->fetchAll(PDO::FETCH_ASSOC);
    $entries = array_map(static fn($r) => ['name' => $r['name'], 'bounty' => (int)$r['bounty']], $rows);
    sendJson(200, $entries);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getDb(): PDO
{
    static $pdo = null;
    if ($pdo !== null) {
        return $pdo;
    }

    $dsn = sprintf(
        'mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',
        DB_HOST, DB_PORT, DB_NAME
    );

    try {
        $pdo = new PDO($dsn, DB_USER, DB_PASS, [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_TIMEOUT            => 5,
        ]);
    } catch (PDOException $e) {
        sendJson(503, ['ok' => false, 'message' => 'Database connection failed.']);
    }

    return $pdo;
}

function resolveFirstExistingTable(PDO $pdo, array $candidates): ?string
{
    $stmt = $pdo->prepare(
        'SELECT TABLE_NAME FROM information_schema.TABLES '
        . 'WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? LIMIT 1'
    );

    foreach ($candidates as $candidate) {
        if (!is_string($candidate) || !preg_match('/^[A-Za-z0-9_]+$/', $candidate)) {
            continue;
        }

        $stmt->execute([$candidate]);
        $table = $stmt->fetchColumn();
        if (is_string($table) && $table !== '') {
            return '`' . $table . '`';
        }
    }

    return null;
}

function setCorsHeaders(): void
{
    header('Access-Control-Allow-Origin: *');
    header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, Accept, ' . STORE_PURCHASE_SECRET_HEADER);
    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
}

function getRequestHeader(string $name): string
{
    $target = strtolower($name);

    if (function_exists('getallheaders')) {
        foreach ((array)getallheaders() as $key => $value) {
            if (strtolower((string)$key) === $target) {
                return trim((string)$value);
            }
        }
    }

    $serverKey = 'HTTP_' . strtoupper(str_replace('-', '_', $name));
    return trim((string)($_SERVER[$serverKey] ?? ''));
}

function sendJson(int $statusCode, array $payload): void
{
    header('Content-Type: application/json; charset=utf-8');
    http_response_code($statusCode);
    echo json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

function ensureStoreEnabled(): void
{
    if (STORE_ENABLED) {
        return;
    }

    sendJson(503, [
        'ok' => false,
        'message' => 'Store is temporarily unavailable while payment gateway onboarding is in progress.',
    ]);
}
