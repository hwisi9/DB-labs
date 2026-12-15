-- ============================================================================
-- 02_explain_and_indexes.sql
-- Рівень 1 (п. 1–2): EXPLAIN (ANALYZE, BUFFERS) для 3 складних запитів до і після
-- створення 3 індексів
-- Рівень 2 (п. 4): Часткові індекси з IMMUTABLE-умовами та перевірка їх роботи
-- ============================================================================

\echo '======================================================================'
\echo 'ЕТАП 1: АНАЛІЗ 3 СКЛАДНИХ ЗАПИТІВ ДО СТВОРЕННЯ ІНДЕКСІВ'
\echo '======================================================================'

\echo '--- ЗАПИТ 1 (ДО ІНДЕКСУ): Нові гравці з України та їхні награні години ---'
EXPLAIN (ANALYZE, BUFFERS)
SELECT
    p.player_id,
    p.username,
    p.registration_date,
    COUNT(pl.library_id) AS games_count,
    SUM(pl.hours_played) AS total_hours
FROM players p
JOIN player_library pl ON p.player_id = pl.player_id
WHERE p.country = 'Україна'
  AND p.registration_date >= DATE '2026-04-01'
GROUP BY p.player_id, p.username, p.registration_date
HAVING SUM(pl.hours_played) > 1500
ORDER BY total_hours DESC
LIMIT 20;

\echo '--- ЗАПИТ 2 (ДО ІНДЕКСУ): Високооцінені відгуки на гру з розробником ---'
EXPLAIN (ANALYZE, BUFFERS)
SELECT
    g.title,
    d.name AS developer_name,
    r.review_id,
    r.rating,
    r.helpful_count,
    r.created_at
FROM reviews r
JOIN games g ON r.game_id = g.game_id
JOIN developers d ON g.developer_id = d.developer_id
WHERE r.game_id = 3
  AND r.rating >= 9
ORDER BY r.helpful_count DESC
LIMIT 20;

\echo '--- ЗАПИТ 3 (ДО ІНДЕКСУ): Лідерборд гравців за годинами у Counter-Strike 2 ---'
EXPLAIN (ANALYZE, BUFFERS)
SELECT
    p.username,
    p.country,
    pl.hours_played,
    pl.achievements_unlocked
FROM player_library pl
JOIN players p ON pl.player_id = p.player_id
WHERE pl.game_id = 1
  AND pl.hours_played > 2000
ORDER BY pl.hours_played DESC
LIMIT 20;

\echo '======================================================================'
\echo 'ЕТАП 2: СТВОРЕННЯ 3 ІНДЕКСІВ ДЛЯ ОПТИМІЗАЦІЇ (РІВЕНЬ 1)'
\echo '======================================================================'

-- Індекс 1: складений індекс для фільтрації гравців за країною та датою реєстрації
CREATE INDEX idx_players_country_regdate
    ON players (country, registration_date);

-- Індекс 2: складений індекс для пошуку відгуків за грою, рейтингом та корисністю
CREATE INDEX idx_reviews_game_rating_helpful
    ON reviews (game_id, rating DESC, helpful_count DESC);

-- Індекс 3: складений індекс для лідербордів за грою та награними годинами
CREATE INDEX idx_library_game_hours
    ON player_library (game_id, hours_played DESC);

ANALYZE players;
ANALYZE reviews;
ANALYZE player_library;

\echo '======================================================================'
\echo 'ЕТАП 3: ПОВТОРНИЙ АНАЛІЗ 3 СКЛАДНИХ ЗАПИТІВ ПІСЛЯ СТВОРЕННЯ ІНДЕКСІВ'
\echo '======================================================================'

\echo '--- ЗАПИТ 1 (ПІСЛЯ ІНДЕКСУ) ---'
EXPLAIN (ANALYZE, BUFFERS)
SELECT
    p.player_id,
    p.username,
    p.registration_date,
    COUNT(pl.library_id) AS games_count,
    SUM(pl.hours_played) AS total_hours
FROM players p
JOIN player_library pl ON p.player_id = pl.player_id
WHERE p.country = 'Україна'
  AND p.registration_date >= DATE '2026-04-01'
GROUP BY p.player_id, p.username, p.registration_date
HAVING SUM(pl.hours_played) > 1500
ORDER BY total_hours DESC
LIMIT 20;

\echo '--- ЗАПИТ 2 (ПІСЛЯ ІНДЕКСУ) ---'
EXPLAIN (ANALYZE, BUFFERS)
SELECT
    g.title,
    d.name AS developer_name,
    r.review_id,
    r.rating,
    r.helpful_count,
    r.created_at
FROM reviews r
JOIN games g ON r.game_id = g.game_id
JOIN developers d ON g.developer_id = d.developer_id
WHERE r.game_id = 3
  AND r.rating >= 9
ORDER BY r.helpful_count DESC
LIMIT 20;

\echo '--- ЗАПИТ 3 (ПІСЛЯ ІНДЕКСУ) ---'
EXPLAIN (ANALYZE, BUFFERS)
SELECT
    p.username,
    p.country,
    pl.hours_played,
    pl.achievements_unlocked
FROM player_library pl
JOIN players p ON pl.player_id = p.player_id
WHERE pl.game_id = 1
  AND pl.hours_played > 2000
ORDER BY pl.hours_played DESC
LIMIT 20;

\echo '======================================================================'
\echo 'ЕТАП 4: ЧАСТКОВІ ІНДЕКСИ (РІВЕНЬ 2) — ДО ТА ПІСЛЯ'
\echo '======================================================================'

\echo '--- ЧАСТКОВИЙ ЗАПИТ A (ДО): Заблоковані гравці з високим балансом ---'
EXPLAIN (ANALYZE, BUFFERS)
SELECT player_id, username, country, wallet_balance
FROM players
WHERE status = 'Banned'
  AND wallet_balance > 4000
ORDER BY wallet_balance DESC
LIMIT 20;

\echo '--- ЧАСТКОВИЙ ЗАПИТ B (ДО): Платні покупки ігор за 2026 рік ---'
EXPLAIN (ANALYZE, BUFFERS)
SELECT game_id, COUNT(*) AS sales_cnt, SUM(purchase_price) AS revenue
FROM player_library
WHERE purchase_price > 0
  AND purchase_date >= DATE '2026-06-01'
GROUP BY game_id
ORDER BY revenue DESC
LIMIT 10;

-- Частковий індекс A: лише заблоковані гравці (~10% таблиці)
CREATE INDEX idx_players_banned_wallet
    ON players (wallet_balance DESC)
    WHERE status = 'Banned';

-- Частковий індекс B: лише платні покупки (без F2P-ігор з price = 0)
CREATE INDEX idx_library_paid_date
    ON player_library (purchase_date, game_id)
    WHERE purchase_price > 0;

ANALYZE players;
ANALYZE player_library;

\echo '--- ЧАСТКОВИЙ ЗАПИТ A (ПІСЛЯ) ---'
EXPLAIN (ANALYZE, BUFFERS)
SELECT player_id, username, country, wallet_balance
FROM players
WHERE status = 'Banned'
  AND wallet_balance > 4000
ORDER BY wallet_balance DESC
LIMIT 20;

\echo '--- ЧАСТКОВИЙ ЗАПИТ B (ПІСЛЯ) ---'
EXPLAIN (ANALYZE, BUFFERS)
SELECT game_id, COUNT(*) AS sales_cnt, SUM(purchase_price) AS revenue
FROM player_library
WHERE purchase_price > 0
  AND purchase_date >= DATE '2026-06-01'
GROUP BY game_id
ORDER BY revenue DESC
LIMIT 10;

-- Порівняння розмірів створених індексів
SELECT
    indexrelname AS index_name,
    relname AS table_name,
    pg_size_pretty(pg_relation_size(indexrelid)) AS index_size
FROM pg_stat_user_indexes
WHERE schemaname = 'public'
ORDER BY pg_relation_size(indexrelid) DESC;
