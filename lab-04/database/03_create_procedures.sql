-- ============================================================================
-- 03_create_procedures.sql
-- Збережені функції / процедури для складних операцій (Рівень 2)
-- ============================================================================

-- Процедура 1: Купівля гри гравцем (перевірка статусу, дубліката, балансу, знижки)
CREATE OR REPLACE FUNCTION purchase_game(
    p_player_id INT,
    p_game_id INT
) RETURNS TABLE(
    success BOOLEAN,
    message TEXT,
    paid_amount DECIMAL(10, 2),
    remaining_balance DECIMAL(10, 2)
) AS $$
DECLARE
    v_player_status VARCHAR(20);
    v_balance DECIMAL(10, 2);
    v_price DECIMAL(10, 2);
    v_discount INT;
    v_final_price DECIMAL(10, 2);
    v_already_owned BOOLEAN;
BEGIN
    -- Перевірка існування гравця та його статусу
    SELECT status, wallet_balance
    INTO v_player_status, v_balance
    FROM players
    WHERE player_id = p_player_id;

    IF NOT FOUND THEN
        RETURN QUERY SELECT FALSE, 'Гравця з таким ID не знайдено'::TEXT, 0.00::DECIMAL(10,2), 0.00::DECIMAL(10,2);
        RETURN;
    END IF;

    IF v_player_status = 'Banned' THEN
        RETURN QUERY SELECT FALSE, 'Акаунт гравця заблоковано (Banned)'::TEXT, 0.00::DECIMAL(10,2), v_balance;
        RETURN;
    END IF;

    -- Перевірка існування гри
    SELECT price, discount_percent
    INTO v_price, v_discount
    FROM games
    WHERE game_id = p_game_id;

    IF NOT FOUND THEN
        RETURN QUERY SELECT FALSE, 'Гру з таким ID не знайдено'::TEXT, 0.00::DECIMAL(10,2), v_balance;
        RETURN;
    END IF;

    -- Перевірка, чи гра вже є у бібліотеці гравця
    SELECT EXISTS(
        SELECT 1 FROM player_library
        WHERE player_id = p_player_id AND game_id = p_game_id
    ) INTO v_already_owned;

    IF v_already_owned THEN
        RETURN QUERY SELECT FALSE, 'Ця гра вже є у бібліотеці гравця'::TEXT, 0.00::DECIMAL(10,2), v_balance;
        RETURN;
    END IF;

    -- Розрахунок фінальної ціни з урахуванням знижки
    v_final_price := ROUND(v_price * (100 - v_discount) / 100.0, 2);

    IF v_balance < v_final_price THEN
        RETURN QUERY SELECT FALSE,
            'Недостатньо коштів на гаманці Steam (потрібно ' || v_final_price || ' грн)'::TEXT,
            0.00::DECIMAL(10,2), v_balance;
        RETURN;
    END IF;

    -- Списання коштів та додавання гри в бібліотеку
    UPDATE players
    SET wallet_balance = wallet_balance - v_final_price
    WHERE player_id = p_player_id
    RETURNING wallet_balance INTO v_balance;

    INSERT INTO player_library (player_id, game_id, purchase_date, purchase_price, hours_played)
    VALUES (p_player_id, p_game_id, CURRENT_DATE, v_final_price, 0.0);

    RETURN QUERY SELECT TRUE, 'Гру успішно придбано та додано до бібліотеки'::TEXT, v_final_price, v_balance;
END;
$$ LANGUAGE plpgsql;


-- Процедура 2: Встановлення розпродажу (знижки) на всі ігри певного розробника
CREATE OR REPLACE FUNCTION apply_developer_sale(
    p_developer_id INT,
    p_discount_percent INT
) RETURNS TABLE(
    game_id INT,
    title VARCHAR,
    base_price DECIMAL(10, 2),
    old_discount INT,
    new_discount INT,
    final_price DECIMAL(10, 2)
) AS $$
BEGIN
    IF p_discount_percent < 0 OR p_discount_percent > 90 THEN
        RAISE EXCEPTION 'Розмір знижки має бути в межах від 0 до 90 відсотків (передано: %)', p_discount_percent;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM developers WHERE developer_id = p_developer_id) THEN
        RAISE EXCEPTION 'Розробника з ID % не знайдено', p_developer_id;
    END IF;

    RETURN QUERY
    WITH before_update AS (
        SELECT g.game_id, g.discount_percent AS prev_discount
        FROM games g
        WHERE g.developer_id = p_developer_id AND g.price > 0
    ),
    updated AS (
        UPDATE games g
        SET discount_percent = p_discount_percent
        WHERE g.developer_id = p_developer_id AND g.price > 0
        RETURNING g.game_id, g.title, g.price, g.discount_percent
    )
    SELECT
        u.game_id,
        u.title,
        u.price AS base_price,
        b.prev_discount AS old_discount,
        u.discount_percent AS new_discount,
        ROUND(u.price * (100 - u.discount_percent) / 100.0, 2) AS final_price
    FROM updated u
    INNER JOIN before_update b ON u.game_id = b.game_id
    ORDER BY u.title;
END;
$$ LANGUAGE plpgsql;


-- Процедура 3: Отримання топ-лідерборду гравців по годинах у конкретній грі
CREATE OR REPLACE FUNCTION get_game_leaderboard(
    p_game_id INT,
    p_limit INT DEFAULT 10
) RETURNS TABLE(
    rank_pos BIGINT,
    player_id INT,
    username VARCHAR,
    country VARCHAR,
    steam_level INT,
    hours_played DECIMAL(8, 1),
    achievements_unlocked INT
) AS $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM games WHERE game_id = p_game_id) THEN
        RAISE EXCEPTION 'Гру з ID % не знайдено', p_game_id;
    END IF;

    IF p_limit <= 0 THEN
        RAISE EXCEPTION 'Ліміт записів має бути більшим за 0';
    END IF;

    RETURN QUERY
    SELECT
        RANK() OVER (ORDER BY pl.hours_played DESC)::BIGINT AS rank_pos,
        p.player_id,
        p.username,
        p.country,
        p.steam_level,
        pl.hours_played,
        pl.achievements_unlocked
    FROM player_library pl
    INNER JOIN players p ON pl.player_id = p.player_id
    WHERE pl.game_id = p_game_id
    ORDER BY pl.hours_played DESC, p.username ASC
    LIMIT p_limit;
END;
$$ LANGUAGE plpgsql;


-- Процедура 4: Зведена статистика по розробнику
CREATE OR REPLACE FUNCTION get_developer_statistics(p_developer_id INT)
RETURNS TABLE(
    developer_name VARCHAR,
    total_games INT,
    total_current_players BIGINT,
    avg_price DECIMAL(10, 2),
    avg_rating DECIMAL(4, 2),
    total_hours_played DECIMAL(12, 1)
) AS $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM developers WHERE developer_id = p_developer_id) THEN
        RAISE EXCEPTION 'Розробника з ID % не знайдено', p_developer_id;
    END IF;

    RETURN QUERY
    SELECT
        d.name AS developer_name,
        COUNT(DISTINCT g.game_id)::INT AS total_games,
        COALESCE(SUM(DISTINCT g.current_players), 0)::BIGINT AS total_current_players,
        COALESCE(ROUND(AVG(g.price), 2), 0.00)::DECIMAL(10, 2) AS avg_price,
        COALESCE(ROUND(AVG(g.rating), 2), 0.00)::DECIMAL(4, 2) AS avg_rating,
        COALESCE(SUM(pl.hours_played), 0.0)::DECIMAL(12, 1) AS total_hours_played
    FROM developers d
    LEFT JOIN games g ON d.developer_id = g.developer_id
    LEFT JOIN player_library pl ON g.game_id = pl.game_id
    WHERE d.developer_id = p_developer_id
    GROUP BY d.developer_id, d.name;
END;
$$ LANGUAGE plpgsql;
