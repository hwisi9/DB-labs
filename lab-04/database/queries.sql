-- ============================================================================
-- queries.sql
-- Набір SQL-запитів різної складності для бази даних Steam
-- ============================================================================

-- Запит 1 (Простий з фільтрацією та сортуванням):
-- Платні ігри зі знижкою від 30%, відсортовані за поточним онлайном
SELECT
    title,
    release_year,
    price,
    discount_percent,
    ROUND(price * (100 - discount_percent) / 100.0, 2) AS final_price,
    current_players
FROM games
WHERE price > 0 AND discount_percent >= 30
ORDER BY current_players DESC;


-- Запит 2 (INNER JOIN):
-- Топ ігор за поточним онлайном із зазначенням розробника, країни та жанру
SELECT
    g.title,
    d.name AS developer,
    d.country,
    ge.name AS genre,
    g.current_players,
    g.peak_players,
    g.rating
FROM games g
INNER JOIN developers d ON g.developer_id = d.developer_id
INNER JOIN genres ge ON g.genre_id = ge.genre_id
ORDER BY g.current_players DESC
LIMIT 10;


-- Запит 3 (Агрегатний запит з GROUP BY та HAVING):
-- Статистика по жанрах: кількість ігор, сумарний онлайн і середня ціна (де онлайн > 20 000)
SELECT
    ge.name AS genre_name,
    COUNT(g.game_id) AS games_count,
    SUM(g.current_players) AS total_online,
    ROUND(AVG(g.price), 2) AS avg_price,
    ROUND(AVG(g.rating), 2) AS avg_rating
FROM genres ge
INNER JOIN games g ON ge.genre_id = g.genre_id
GROUP BY ge.genre_id, ge.name
HAVING SUM(g.current_players) > 20000
ORDER BY total_online DESC;


-- Запит 4 (Підзапит):
-- Ігри, базова ціна яких вища за середню ціну всіх платних ігор у Steam
SELECT
    title,
    price,
    discount_percent,
    rating
FROM games
WHERE price > (
    SELECT AVG(price)
    FROM games
    WHERE price > 0
)
ORDER BY price DESC;


-- Запит 5 (Множинний JOIN + агрегація — Глобальний топ лідерборду по годинах):
-- Топ-10 гравців за сумарною кількістю награних годин у всіх іграх
SELECT
    p.username,
    p.country,
    p.steam_level,
    COUNT(pl.game_id) AS games_count,
    SUM(pl.hours_played) AS total_hours,
    SUM(pl.achievements_unlocked) AS total_achievements,
    SUM(pl.purchase_price) AS total_spent
FROM players p
INNER JOIN player_library pl ON p.player_id = pl.player_id
GROUP BY p.player_id, p.username, p.country, p.steam_level
ORDER BY total_hours DESC
LIMIT 10;


-- Запит 6 (Складний аналітичний запит з віконною функцією RANK):
-- Топ-3 гравці за награними годинами у кожній грі (лідерборд по іграх)
WITH ranked_players AS (
    SELECT
        g.title AS game_title,
        p.username,
        p.country,
        pl.hours_played,
        RANK() OVER (PARTITION BY g.game_id ORDER BY pl.hours_played DESC) AS game_rank
    FROM player_library pl
    INNER JOIN games g ON pl.game_id = g.game_id
    INNER JOIN players p ON pl.player_id = p.player_id
)
SELECT game_title, game_rank, username, country, hours_played
FROM ranked_players
WHERE game_rank <= 3
ORDER BY game_title, game_rank;


-- Запит 7 (Складний аналітичний запит — Ефективність ігор: вартість 1 години геймплею):
-- Середня кількість годин на гравця та кількість позитивних відгуків по іграх
SELECT
    g.title,
    g.price,
    COUNT(DISTINCT pl.player_id) AS owners,
    ROUND(AVG(pl.hours_played), 1) AS avg_hours_per_player,
    COUNT(DISTINCT r.review_id) FILTER (WHERE r.is_recommended) AS positive_reviews,
    COUNT(DISTINCT r.review_id) FILTER (WHERE NOT r.is_recommended) AS negative_reviews
FROM games g
LEFT JOIN player_library pl ON g.game_id = pl.game_id
LEFT JOIN reviews r ON g.game_id = r.game_id
GROUP BY g.game_id, g.title, g.price
HAVING COUNT(DISTINCT pl.player_id) > 0
ORDER BY avg_hours_per_player DESC;


-- Запит 8 (Аналітика витрат гравців по країнах):
-- Сумарний онлайн-час та витрати гравців у розрізі країн
SELECT
    p.country,
    COUNT(DISTINCT p.player_id) AS players_count,
    ROUND(AVG(p.steam_level), 1) AS avg_steam_level,
    COALESCE(SUM(pl.hours_played), 0) AS total_hours,
    COALESCE(SUM(pl.purchase_price), 0) AS total_revenue
FROM players p
LEFT JOIN player_library pl ON p.player_id = pl.player_id
GROUP BY p.country
ORDER BY total_hours DESC;
