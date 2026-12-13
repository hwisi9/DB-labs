-- ============================================================================
-- 05_create_views.sql
-- Представлення (VIEW) для спрощення аналітики та доступу до даних (Рівень 2)
-- ============================================================================

-- Представлення 1: Повний каталог ігор Steam із фінальною ціною та статистикою
CREATE OR REPLACE VIEW games_catalog_view AS
SELECT
    g.game_id,
    g.app_id,
    g.title,
    d.developer_id,
    d.name AS developer_name,
    d.country AS developer_country,
    ge.genre_id,
    ge.name AS genre_name,
    g.release_year,
    g.price,
    g.discount_percent,
    ROUND(g.price * (100 - g.discount_percent) / 100.0, 2) AS final_price,
    g.current_players,
    g.peak_players,
    g.rating,
    COUNT(DISTINCT pl.player_id) AS owners_count,
    COALESCE(SUM(pl.hours_played), 0.0) AS total_hours_played
FROM games g
INNER JOIN developers d ON g.developer_id = d.developer_id
INNER JOIN genres ge ON g.genre_id = ge.genre_id
LEFT JOIN player_library pl ON g.game_id = pl.game_id
GROUP BY
    g.game_id, g.app_id, g.title,
    d.developer_id, d.name, d.country,
    ge.genre_id, ge.name,
    g.release_year, g.price, g.discount_percent,
    g.current_players, g.peak_players, g.rating;


-- Представлення 2: Глобальний лідерборд гравців по сумарних годинах у іграх
CREATE OR REPLACE VIEW global_hours_leaderboard AS
SELECT
    RANK() OVER (ORDER BY COALESCE(SUM(pl.hours_played), 0) DESC) AS global_rank,
    p.player_id,
    p.username,
    p.country,
    p.steam_level,
    p.status,
    COUNT(pl.game_id) AS games_owned,
    COALESCE(SUM(pl.hours_played), 0.0) AS total_hours,
    COALESCE(SUM(pl.achievements_unlocked), 0) AS total_achievements,
    COALESCE(SUM(pl.purchase_price), 0.00) AS total_spent,
    (
        SELECT g2.title
        FROM player_library pl2
        INNER JOIN games g2 ON pl2.game_id = g2.game_id
        WHERE pl2.player_id = p.player_id
        ORDER BY pl2.hours_played DESC
        LIMIT 1
    ) AS favorite_game
FROM players p
LEFT JOIN player_library pl ON p.player_id = pl.player_id
GROUP BY p.player_id, p.username, p.country, p.steam_level, p.status;


-- Представлення 3: Статистика за жанрами ігор
CREATE OR REPLACE VIEW genre_statistics_view AS
SELECT
    ge.genre_id,
    ge.name AS genre_name,
    COUNT(DISTINCT g.game_id) AS games_count,
    COALESCE(SUM(g.current_players), 0) AS total_current_players,
    COALESCE(MAX(g.peak_players), 0) AS max_peak_players,
    COALESCE(ROUND(AVG(g.price), 2), 0.00) AS avg_price,
    COALESCE(ROUND(AVG(g.price * (100 - g.discount_percent) / 100.0), 2), 0.00) AS avg_final_price,
    COALESCE(ROUND(AVG(g.rating), 2), 0.00) AS avg_rating
FROM genres ge
LEFT JOIN games g ON ge.genre_id = g.genre_id
GROUP BY ge.genre_id, ge.name;
