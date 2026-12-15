-- ============================================================================
-- 03_views_and_rules.sql
-- Рівень 1 (п. 3): 2 представлення (VIEW) для часто використовуваних запитів
-- Рівень 2 (п. 1): Оновлюване представлення через правила (RULES)
-- Рівень 3 (п. 1): Матеріалізоване представлення (MATERIALIZED VIEW) з
--                  автоматичним оновленням через тригер
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Рівень 1: Два звичайних представлення (VIEW)
-- ----------------------------------------------------------------------------

-- Представлення 1: Просте представлення для активних гравців Steam
CREATE OR REPLACE VIEW active_steam_players AS
SELECT
    player_id,
    username,
    email,
    country,
    steam_level,
    wallet_balance,
    registration_date
FROM players
WHERE status = 'Active';

-- Представлення 2: Складне представлення з агрегацією статистики розробників
CREATE OR REPLACE VIEW developer_games_summary AS
SELECT
    d.developer_id,
    d.name AS developer_name,
    d.country,
    COUNT(g.game_id) AS games_count,
    ROUND(AVG(g.price)::numeric, 2) AS avg_game_price,
    ROUND(AVG(g.rating)::numeric, 2) AS avg_game_rating,
    COALESCE(SUM(g.current_players), 0) AS total_online_players,
    COALESCE(SUM(r_stats.reviews_cnt), 0)::BIGINT AS total_reviews
FROM developers d
LEFT JOIN games g ON d.developer_id = g.developer_id
LEFT JOIN (
    SELECT game_id, COUNT(*) AS reviews_cnt
    FROM reviews
    GROUP BY game_id
) r_stats ON g.game_id = r_stats.game_id
GROUP BY d.developer_id, d.name, d.country;

-- Перевірка звичайних представлень
\echo '--- Перевірка VIEW active_steam_players (TOP 5) ---'
SELECT * FROM active_steam_players ORDER BY steam_level DESC LIMIT 5;

\echo '--- Перевірка VIEW developer_games_summary ---'
SELECT * FROM developer_games_summary ORDER BY total_online_players DESC;

-- ----------------------------------------------------------------------------
-- Рівень 2: Оновлюване представлення через правила (RULES)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE VIEW player_contacts_view AS
SELECT
    p.player_id,
    p.username,
    p.email,
    p.country,
    p.status,
    COUNT(pl.library_id) AS owned_games
FROM players p
LEFT JOIN player_library pl ON p.player_id = pl.player_id
WHERE p.status <> 'Banned'
GROUP BY p.player_id, p.username, p.email, p.country, p.status;

-- Оскільки представлення містить GROUP BY та JOIN, воно не є автоматично
-- оновлюваним — створюємо правило ON UPDATE DO INSTEAD для оновлення дозволених полів
CREATE OR REPLACE RULE player_contacts_update AS
ON UPDATE TO player_contacts_view
DO INSTEAD
    UPDATE players
    SET email   = NEW.email,
        country = NEW.country,
        status  = NEW.status
    WHERE player_id = OLD.player_id;

-- Перевірка оновлення через правило
\echo '--- Перевірка RULE player_contacts_update (ДО та ПІСЛЯ) ---'
SELECT player_id, username, email, country, status, owned_games
FROM player_contacts_view
WHERE player_id = 1;

UPDATE player_contacts_view
SET email = 'player_1_updated@steammail.com', country = 'Україна'
WHERE player_id = 1;

SELECT player_id, username, email, country, status, owned_games
FROM player_contacts_view
WHERE player_id = 1;

-- ----------------------------------------------------------------------------
-- Рівень 3: Матеріалізоване представлення (MATERIALIZED VIEW) + автооновлення
-- ----------------------------------------------------------------------------

DROP MATERIALIZED VIEW IF EXISTS mv_daily_game_sales CASCADE;

CREATE MATERIALIZED VIEW mv_daily_game_sales AS
SELECT
    purchase_date AS sale_date,
    COUNT(*) AS purchases_count,
    ROUND(SUM(purchase_price)::numeric, 2) AS daily_revenue,
    ROUND(AVG(purchase_price)::numeric, 2) AS avg_purchase_price,
    ROUND(SUM(hours_played)::numeric, 1) AS total_hours_played
FROM player_library
GROUP BY purchase_date
WITH DATA;

-- Унікальний індекс потрібен для REFRESH MATERIALIZED VIEW CONCURRENTLY
CREATE UNIQUE INDEX idx_mv_daily_game_sales_date
    ON mv_daily_game_sales (sale_date);

-- Функція автоматичного оновлення матеріалізованого представлення
CREATE OR REPLACE FUNCTION refresh_daily_game_sales()
RETURNS TRIGGER AS $$
BEGIN
    REFRESH MATERIALIZED VIEW CONCURRENTLY mv_daily_game_sales;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- Тригер на рівні оператора (FOR EACH STATEMENT) для мінімізації навантаження
DROP TRIGGER IF EXISTS trg_refresh_daily_game_sales ON player_library;
CREATE TRIGGER trg_refresh_daily_game_sales
AFTER INSERT OR UPDATE OR DELETE ON player_library
FOR EACH STATEMENT
EXECUTE FUNCTION refresh_daily_game_sales();

-- Перевірка автоматичного оновлення матеріалізованого представлення
\echo '--- Перевірка MATERIALIZED VIEW mv_daily_game_sales (ДО вставки на 2026-12-14) ---'
SELECT * FROM mv_daily_game_sales WHERE sale_date = DATE '2026-12-14';

-- Додаємо тестову покупку на 2026-12-14
INSERT INTO player_library (player_id, game_id, purchase_date, purchase_price, hours_played, achievements_unlocked, last_played)
VALUES (1, 15, DATE '2026-12-14', 1399.00, 12.5, 5, NOW())
ON CONFLICT (player_id, game_id) DO UPDATE
    SET purchase_date = EXCLUDED.purchase_date,
        purchase_price = EXCLUDED.purchase_price;

\echo '--- Перевірка MATERIALIZED VIEW mv_daily_game_sales (ПІСЛЯ вставки — автооновлено тригером) ---'
SELECT * FROM mv_daily_game_sales WHERE sale_date = DATE '2026-12-14';
