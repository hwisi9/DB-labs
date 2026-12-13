-- ============================================================================
-- 04_create_triggers.sql
-- Тригери для аудиту змін цін, автооновлення часу та валідації (Рівень 2)
-- ============================================================================

-- Таблиця аудиту змін цін та знижок на ігри
CREATE TABLE price_audit (
    audit_id SERIAL PRIMARY KEY,
    game_id INT NOT NULL,
    operation VARCHAR(10) NOT NULL,
    old_price DECIMAL(10, 2),
    new_price DECIMAL(10, 2),
    old_discount INT,
    new_discount INT,
    changed_by VARCHAR(60) DEFAULT CURRENT_USER,
    changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (game_id) REFERENCES games(game_id) ON DELETE CASCADE
);

-- Тригер 1: Автоматичне логування змін ціни або відсотка знижки гри
CREATE OR REPLACE FUNCTION log_game_price_change()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'UPDATE' AND (OLD.price IS DISTINCT FROM NEW.price OR OLD.discount_percent IS DISTINCT FROM NEW.discount_percent) THEN
        INSERT INTO price_audit (game_id, operation, old_price, new_price, old_discount, new_discount, changed_by)
        VALUES (NEW.game_id, 'UPDATE', OLD.price, NEW.price, OLD.discount_percent, NEW.discount_percent, CURRENT_USER);
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER game_price_audit_trigger
AFTER UPDATE ON games
FOR EACH ROW
EXECUTE FUNCTION log_game_price_change();


-- Тригер 2: Автоматичне оновлення поля updated_at при модифікації гри
CREATE OR REPLACE FUNCTION update_game_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER game_updated_at_trigger
BEFORE UPDATE ON games
FOR EACH ROW
EXECUTE FUNCTION update_game_timestamp();


-- Тригер 3: Валідація даних гри та автооновлення пікового онлайну
CREATE OR REPLACE FUNCTION validate_game_data()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.release_year > EXTRACT(YEAR FROM CURRENT_DATE) THEN
        RAISE EXCEPTION 'Рік релізу (%) не може бути у майбутньому', NEW.release_year;
    END IF;

    IF NEW.price < 0 THEN
        RAISE EXCEPTION 'Ціна гри не може бути від''ємною';
    END IF;

    IF NEW.discount_percent < 0 OR NEW.discount_percent > 95 THEN
        RAISE EXCEPTION 'Знижка має бути в діапазоні 0..95%%';
    END IF;

    -- Якщо поточний онлайн перевищив піковий — автоматично оновлюємо піковий онлайн
    IF NEW.current_players > NEW.peak_players THEN
        NEW.peak_players := NEW.current_players;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER validate_game_before_write
BEFORE INSERT OR UPDATE ON games
FOR EACH ROW
EXECUTE FUNCTION validate_game_data();
