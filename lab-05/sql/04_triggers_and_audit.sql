-- ============================================================================
-- 04_triggers_and_audit.sql
-- Рівень 1 (п. 4): Базовий тригер логування вставки/оновлення
-- Рівень 2 (п. 2–3): Тригер валідації BEFORE + повноцінна система audit_log
--                    (INSERT, UPDATE, DELETE з old_values/new_values у JSONB)
-- Рівень 3 (п. 2): Каскадні тригери бізнес-логіки між таблицями
--                  (reviews -> games.rating -> developers.avg_game_rating + audit_log)
-- ============================================================================

-- Таблиця аудиту змін
CREATE TABLE IF NOT EXISTS audit_log (
    log_id SERIAL PRIMARY KEY,
    table_name VARCHAR(50) NOT NULL,
    operation VARCHAR(10) NOT NULL CHECK (operation IN ('INSERT', 'UPDATE', 'DELETE')),
    record_id INTEGER,
    old_values JSONB,
    new_values JSONB,
    changed_by VARCHAR(100) NOT NULL DEFAULT current_user,
    changed_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_log_table_time
    ON audit_log (table_name, changed_at DESC);

-- ----------------------------------------------------------------------------
-- Рівень 1: Базовий тригер логування операцій вставки/оновлення
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION log_player_basic()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO audit_log (table_name, operation, record_id, new_values, changed_by)
    VALUES ('players', TG_OP, NEW.player_id, to_jsonb(NEW), current_user);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_player_basic_log ON players;
CREATE TRIGGER trg_player_basic_log
AFTER INSERT OR UPDATE ON players
FOR EACH ROW
EXECUTE FUNCTION log_player_basic();

-- ----------------------------------------------------------------------------
-- Рівень 2 (п. 2): Тригер валідації даних перед вставкою/оновленням
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION validate_player_data()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.username IS NULL OR length(trim(NEW.username)) < 3 THEN
        RAISE EXCEPTION 'Некоректний username "%": мінімальна довжина — 3 символи.', NEW.username;
    END IF;

    IF NEW.username ~ '\s' THEN
        RAISE EXCEPTION 'Некоректний username "%": пробіли заборонені.', NEW.username;
    END IF;

    IF NEW.email !~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' THEN
        RAISE EXCEPTION 'Некоректний формат email: "%".', NEW.email;
    END IF;

    IF NEW.wallet_balance < 0 OR NEW.wallet_balance > 1000000 THEN
        RAISE EXCEPTION 'Неприпустимий баланс гаманця: % (дозволено від 0 до 1 000 000).', NEW.wallet_balance;
    END IF;

    NEW.email := lower(trim(NEW.email));
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_validate_player ON players;
CREATE TRIGGER trg_validate_player
BEFORE INSERT OR UPDATE ON players
FOR EACH ROW
EXECUTE FUNCTION validate_player_data();

-- ----------------------------------------------------------------------------
-- Рівень 2 (п. 3): Універсальна повноцінна система логування (INSERT/UPDATE/DELETE)
-- Видаляємо базовий тригер рівня 1, щоб уникнути подвійного запису в audit_log
-- ----------------------------------------------------------------------------

DROP TRIGGER IF EXISTS trg_player_basic_log ON players;

CREATE OR REPLACE FUNCTION comprehensive_audit_log()
RETURNS TRIGGER AS $$
DECLARE
    pk_col TEXT := TG_ARGV[0];
    rec_id INTEGER;
BEGIN
    IF TG_OP = 'DELETE' THEN
        rec_id := (to_jsonb(OLD) ->> pk_col)::INTEGER;
        INSERT INTO audit_log (table_name, operation, record_id, old_values, changed_by)
        VALUES (TG_TABLE_NAME, TG_OP, rec_id, to_jsonb(OLD), current_user);
        RETURN OLD;

    ELSIF TG_OP = 'UPDATE' THEN
        rec_id := (to_jsonb(NEW) ->> pk_col)::INTEGER;
        INSERT INTO audit_log (table_name, operation, record_id, old_values, new_values, changed_by)
        VALUES (TG_TABLE_NAME, TG_OP, rec_id, to_jsonb(OLD), to_jsonb(NEW), current_user);
        RETURN NEW;

    ELSIF TG_OP = 'INSERT' THEN
        rec_id := (to_jsonb(NEW) ->> pk_col)::INTEGER;
        INSERT INTO audit_log (table_name, operation, record_id, new_values, changed_by)
        VALUES (TG_TABLE_NAME, TG_OP, rec_id, to_jsonb(NEW), current_user);
        RETURN NEW;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_players_comprehensive_audit ON players;
CREATE TRIGGER trg_players_comprehensive_audit
AFTER INSERT OR UPDATE OR DELETE ON players
FOR EACH ROW
EXECUTE FUNCTION comprehensive_audit_log('player_id');

-- ----------------------------------------------------------------------------
-- Рівень 3 (п. 2): Каскадні тригери для складної бізнес-логіки між таблицями
-- Ланцюжок: reviews (INSERT/UPDATE/DELETE)
--        -> games.rating та games.updated_at (автоматичний перерахунок)
--        -> developers.avg_game_rating + запис в audit_log (каскадний тригер)
-- ----------------------------------------------------------------------------

-- Каскад 1: при зміні відгуків перераховуємо рейтинг гри в таблиці games
CREATE OR REPLACE FUNCTION cascade_recalc_game_rating()
RETURNS TRIGGER AS $$
DECLARE
    target_game_id INT;
    new_avg DECIMAL(3, 1);
BEGIN
    target_game_id := COALESCE(NEW.game_id, OLD.game_id);

    SELECT COALESCE(ROUND(AVG(rating)::numeric, 1), 0.0)
    INTO new_avg
    FROM reviews
    WHERE game_id = target_game_id;

    UPDATE games
    SET rating = new_avg,
        updated_at = NOW()
    WHERE game_id = target_game_id
      AND rating IS DISTINCT FROM new_avg;

    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_cascade_review_to_game ON reviews;
CREATE TRIGGER trg_cascade_review_to_game
AFTER INSERT OR UPDATE OR DELETE ON reviews
FOR EACH ROW
EXECUTE FUNCTION cascade_recalc_game_rating();

-- Каскад 2: при зміні рейтингу гри автоматично оновлюємо avg_game_rating розробника
-- та фіксуємо подію каскадного оновлення в audit_log
CREATE OR REPLACE FUNCTION cascade_recalc_developer_rating()
RETURNS TRIGGER AS $$
DECLARE
    dev_avg DECIMAL(3, 1);
BEGIN
    IF NEW.rating IS DISTINCT FROM OLD.rating THEN
        SELECT COALESCE(ROUND(AVG(rating)::numeric, 1), 0.0)
        INTO dev_avg
        FROM games
        WHERE developer_id = NEW.developer_id;

        UPDATE developers
        SET avg_game_rating = dev_avg
        WHERE developer_id = NEW.developer_id;

        INSERT INTO audit_log (table_name, operation, record_id, old_values, new_values, changed_by)
        VALUES (
            'games',
            'UPDATE',
            NEW.game_id,
            jsonb_build_object('rating', OLD.rating, 'developer_id', OLD.developer_id),
            jsonb_build_object('rating', NEW.rating, 'developer_id', NEW.developer_id, 'developer_avg_rating', dev_avg),
            current_user
        );
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_cascade_game_to_developer ON games;
CREATE TRIGGER trg_cascade_game_to_developer
AFTER UPDATE OF rating ON games
FOR EACH ROW
EXECUTE FUNCTION cascade_recalc_developer_rating();

-- ============================================================================
-- ТЕСТУВАННЯ ТРИГЕРІВ (ВАЛІДАЦІЯ, АУДИТ INSERT/UPDATE/DELETE, КАСКАД)
-- ============================================================================

\echo '--- ТЕСТ 1: Валідація некоректного email (має бути відхилено) ---'
DO $$
BEGIN
    INSERT INTO players (username, email, country, steam_level, wallet_balance)
    VALUES ('bad_mail_user', 'not-an-email', 'Україна', 10, 100.00);
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Очікувана помилка валідації email: %', SQLERRM;
END $$;

\echo '--- ТЕСТ 2: Валідація короткого username (має бути відхилено) ---'
DO $$
BEGIN
    INSERT INTO players (username, email, country, steam_level, wallet_balance)
    VALUES ('ab', 'ab@steammail.com', 'Україна', 10, 100.00);
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Очікувана помилка валідації username: %', SQLERRM;
END $$;

\echo '--- ТЕСТ 3: Повний цикл INSERT -> UPDATE -> DELETE для audit_log ---'
INSERT INTO players (username, email, country, steam_level, wallet_balance)
VALUES ('Lab05_Tester', 'LAB05.Tester@SteamMail.com', 'Україна', 42, 1500.00);

UPDATE players
SET wallet_balance = 2250.00, steam_level = 45
WHERE username = 'Lab05_Tester';

DELETE FROM players
WHERE username = 'Lab05_Tester';

\echo '--- ТЕСТ 4: Каскадні тригери (reviews -> games -> developers -> audit_log) ---'
-- Створюємо нову гру для чистої демонстрації каскадного перерахунку рейтингу
INSERT INTO games (app_id, title, developer_id, genre_id, release_year, price, discount_percent, current_players, peak_players, rating)
VALUES (9999001, 'Lab05 Cascade Demo Game', 6, 1, 2026, 799.00, 0, 100, 200, 5.0)
ON CONFLICT (app_id) DO UPDATE SET rating = 5.0;

SELECT g.game_id, g.title, g.rating AS game_rating_before, d.name AS dev_name, d.avg_game_rating AS dev_avg_before
FROM games g JOIN developers d ON g.developer_id = d.developer_id
WHERE g.app_id = 9999001;

-- Додаємо відгук з оцінкою 10 — має каскадно оновити games.rating та developers.avg_game_rating
INSERT INTO reviews (player_id, game_id, is_recommended, rating, review_text)
SELECT 1, game_id, TRUE, 10, 'Чудова гра для демонстрації каскадного тригера!'
FROM games WHERE app_id = 9999001
ON CONFLICT (player_id, game_id) DO UPDATE SET rating = 10;

SELECT g.game_id, g.title, g.rating AS game_rating_after, d.name AS dev_name, d.avg_game_rating AS dev_avg_after
FROM games g JOIN developers d ON g.developer_id = d.developer_id
WHERE g.app_id = 9999001;

\echo '--- Останні записи в audit_log ---'
SELECT log_id, table_name, operation, record_id, changed_by,
       left(old_values::text, 60) AS old_vals_preview,
       left(new_values::text, 60) AS new_vals_preview,
       to_char(changed_at, 'YYYY-MM-DD HH24:MI:SS') AS changed_at
FROM audit_log
ORDER BY log_id DESC
LIMIT 10;
