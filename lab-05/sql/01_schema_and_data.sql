-- ============================================================================
-- 01_schema_and_data.sql
-- Лабораторна робота №5 — Базова схема Steam (lab-05) та генерація великого
-- обсягу тестових даних для коректного аналізу EXPLAIN (ANALYZE, BUFFERS)
-- ============================================================================

-- Очищення перед повторним запуском (за потреби)
DROP MATERIALIZED VIEW IF EXISTS mv_daily_game_sales CASCADE;
DROP VIEW IF EXISTS active_steam_players CASCADE;
DROP VIEW IF EXISTS developer_games_summary CASCADE;
DROP VIEW IF EXISTS player_contacts_view CASCADE;
DROP TABLE IF EXISTS maintenance_log CASCADE;
DROP TABLE IF EXISTS audit_log CASCADE;
DROP TABLE IF EXISTS reviews CASCADE;
DROP TABLE IF EXISTS player_library CASCADE;
DROP TABLE IF EXISTS players CASCADE;
DROP TABLE IF EXISTS games CASCADE;
DROP TABLE IF EXISTS genres CASCADE;
DROP TABLE IF EXISTS developers CASCADE;

-- 1. Розробники / видавці
CREATE TABLE developers (
    developer_id SERIAL PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL,
    country VARCHAR(60) NOT NULL,
    founded_year INT CHECK (founded_year >= 1970 AND founded_year <= EXTRACT(YEAR FROM CURRENT_DATE)),
    website VARCHAR(200),
    avg_game_rating DECIMAL(3, 1) DEFAULT 0.0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Жанри ігор
CREATE TABLE genres (
    genre_id SERIAL PRIMARY KEY,
    name VARCHAR(60) UNIQUE NOT NULL,
    description TEXT
);

-- 3. Каталог ігор Steam
CREATE TABLE games (
    game_id SERIAL PRIMARY KEY,
    app_id INT UNIQUE NOT NULL CHECK (app_id > 0),
    title VARCHAR(150) NOT NULL,
    developer_id INT NOT NULL REFERENCES developers(developer_id) ON DELETE RESTRICT,
    genre_id INT NOT NULL REFERENCES genres(genre_id) ON DELETE RESTRICT,
    release_year INT NOT NULL CHECK (release_year >= 1990 AND release_year <= EXTRACT(YEAR FROM CURRENT_DATE)),
    price DECIMAL(10, 2) NOT NULL DEFAULT 0.00 CHECK (price >= 0),
    discount_percent INT NOT NULL DEFAULT 0 CHECK (discount_percent >= 0 AND discount_percent <= 95),
    current_players INT NOT NULL DEFAULT 0 CHECK (current_players >= 0),
    peak_players INT NOT NULL DEFAULT 0 CHECK (peak_players >= 0),
    rating DECIMAL(3, 1) CHECK (rating >= 0.0 AND rating <= 10.0),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CHECK (peak_players >= current_players)
);

-- 4. Профілі гравців Steam
CREATE TABLE players (
    player_id SERIAL PRIMARY KEY,
    username VARCHAR(60) UNIQUE NOT NULL,
    email VARCHAR(120) UNIQUE NOT NULL,
    country VARCHAR(60) NOT NULL,
    steam_level INT NOT NULL DEFAULT 1 CHECK (steam_level >= 1 AND steam_level <= 5000),
    wallet_balance DECIMAL(10, 2) NOT NULL DEFAULT 0.00 CHECK (wallet_balance >= 0),
    registration_date DATE NOT NULL DEFAULT CURRENT_DATE,
    status VARCHAR(20) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Away', 'Banned'))
);

-- 5. Бібліотека гравців (M:N між players і games)
CREATE TABLE player_library (
    library_id SERIAL PRIMARY KEY,
    player_id INT NOT NULL REFERENCES players(player_id) ON DELETE CASCADE,
    game_id INT NOT NULL REFERENCES games(game_id) ON DELETE CASCADE,
    purchase_date DATE NOT NULL DEFAULT CURRENT_DATE,
    purchase_price DECIMAL(10, 2) NOT NULL DEFAULT 0.00 CHECK (purchase_price >= 0),
    hours_played DECIMAL(8, 1) NOT NULL DEFAULT 0.0 CHECK (hours_played >= 0),
    achievements_unlocked INT NOT NULL DEFAULT 0 CHECK (achievements_unlocked >= 0),
    last_played TIMESTAMP,
    UNIQUE (player_id, game_id)
);

-- 6. Відгуки гравців
CREATE TABLE reviews (
    review_id SERIAL PRIMARY KEY,
    player_id INT NOT NULL REFERENCES players(player_id) ON DELETE CASCADE,
    game_id INT NOT NULL REFERENCES games(game_id) ON DELETE CASCADE,
    is_recommended BOOLEAN NOT NULL,
    rating INT NOT NULL CHECK (rating >= 1 AND rating <= 10),
    review_text TEXT NOT NULL,
    helpful_count INT NOT NULL DEFAULT 0 CHECK (helpful_count >= 0),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (player_id, game_id)
);

-- ============================================================================
-- Базові довідникові дані (із lab-04)
-- ============================================================================

INSERT INTO developers (name, country, founded_year, website) VALUES
('Valve', 'США', 1996, 'https://www.valvesoftware.com'),
('CD PROJEKT RED', 'Польща', 2002, 'https://www.cdprojektred.com'),
('FromSoftware', 'Японія', 1986, 'https://www.fromsoftware.jp'),
('Larian Studios', 'Бельгія', 1996, 'https://larian.com'),
('Rockstar Games', 'США', 1998, 'https://www.rockstargames.com'),
('GSC Game World', 'Україна', 1995, 'https://www.gsc-game.com'),
('Arrowhead Game Studios', 'Швеція', 2008, 'https://www.arrowheadgamestudios.com'),
('Team Cherry', 'Австралія', 2014, 'https://www.teamcherry.com.au'),
('Supergiant Games', 'США', 2009, 'https://www.supergiantgames.com'),
('Facepunch Studios', 'Велика Британія', 2004, 'https://facepunch.com');

INSERT INTO genres (name, description) VALUES
('Шутер (FPS)', 'Динамічні шутери від першої особи'),
('MOBA', 'Багатокористувацькі онлайнові бойові арени 5 на 5'),
('RPG', 'Рольові ігри з глибоким сюжетом'),
('Action RPG', 'Екшн-орієнтовані рольові ігри'),
('Екшн-пригоди', 'Ігри з відкритим світом і сюжетом'),
('Виживання', 'Ігри про виживання, крафт та PvP/PvE'),
('Кооперативний екшн', 'Командні місії у кооперативі'),
('Метроїдванія', 'Платформери з дослідженням світу'),
('Рогалик (Roguelike)', 'Ігри з процедурною генерацією рівнів'),
('Інді-симулятор', 'Незалежні симулятори та пісочниці');

INSERT INTO games (app_id, title, developer_id, genre_id, release_year, price, discount_percent, current_players, peak_players, rating) VALUES
(730,     'Counter-Strike 2',                      1, 1, 2023,    0.00,  0, 1185400, 1818773, 8.7),
(570,     'Dota 2',                                1, 2, 2013,    0.00,  0,  542300, 1295114, 8.5),
(1091500, 'Cyberpunk 2077',                        2, 3, 2020, 1099.00, 50,   48200, 1054388, 9.1),
(292030,  'The Witcher 3: Wild Hunt',              2, 3, 2015,  729.00, 75,   26800,  103329, 9.6),
(1245620, 'ELDEN RING',                            3, 4, 2022, 1799.00, 30,   64500,  953426, 9.4),
(1086940, 'Baldur''s Gate 3',                      4, 3, 2023,  899.00, 20,   92400,  875343, 9.7),
(271590,  'Grand Theft Auto V',                    5, 5, 2015,  629.00, 50,  134900,  364548, 8.8),
(1174180, 'Red Dead Redemption 2',                 5, 5, 2019,  899.00, 60,   41300,   77655, 9.5),
(1643320, 'S.T.A.L.K.E.R. 2: Heart of Chornobyl',  6, 1, 2024, 1399.00, 15,   53700,  121335, 8.9),
(4500,    'S.T.A.L.K.E.R.: Shadow of Chernobyl',   6, 1, 2007,  279.00, 40,    4200,   14500, 9.3),
(553850,  'HELLDIVERS 2',                          7, 7, 2024, 1199.00, 20,   68900,  458709, 8.6),
(367520,  'Hollow Knight',                         8, 8, 2017,  325.00, 50,   14600,   20349, 9.7),
(1145360, 'Hades',                                 9, 9, 2020,  515.00, 60,   12800,   37749, 9.8),
(252490,  'Rust',                                 10, 6, 2018,  699.00, 33,  112400,  245243, 8.4),
(440,     'Team Fortress 2',                       1, 1, 2007,    0.00,  0,   61200,  253997, 9.2);

-- Додаткові 185 ігор (разом 200 ігор)
INSERT INTO games (app_id, title, developer_id, genre_id, release_year, price, discount_percent, current_players, peak_players, rating)
SELECT
    2000000 + g,
    'Steam Title #' || g,
    (g % 10) + 1,
    ((g * 3) % 10) + 1,
    2005 + (g % 22),
    CASE WHEN g % 5 = 0 THEN 0.00 ELSE round((150 + random() * 1850)::numeric, 2) END,
    CASE WHEN g % 4 = 0 THEN (10 + (g % 7) * 10) ELSE 0 END,
    (random() * 5000)::int,
    5000 + (random() * 50000)::int,
    round((5.0 + random() * 5.0)::numeric, 1)
FROM generate_series(1, 185) AS g;

-- ============================================================================
-- Генерація великого обсягу даних для аналізу продуктивності
-- 100 000 гравців, 300 000 записів у player_library, 150 000 відгуків
-- ============================================================================

INSERT INTO players (username, email, country, steam_level, wallet_balance, registration_date, status)
SELECT
    CASE g
        WHEN 1  THEN 'hwisi9'
        WHEN 2  THEN 'hurdee'
        WHEN 3  THEN 'fan1ter'
        WHEN 4  THEN 'Void'
        WHEN 5  THEN 'Ace'
        WHEN 6  THEN 'Secret'
        WHEN 7  THEN 'Yatoro'
        WHEN 8  THEN 'Zero'
        WHEN 9  THEN 'Nyx'
        WHEN 10 THEN 'Echo'
        WHEN 11 THEN 'Rift'
        WHEN 12 THEN 'Onyx'
        WHEN 13 THEN 'Kairo'
        WHEN 14 THEN 'Vex'
        WHEN 15 THEN 'Lux'
        ELSE 'player_' || g
    END,
    CASE g
        WHEN 1  THEN 'hwisi9@steammail.com'
        WHEN 2  THEN 'hurdee@steammail.com'
        WHEN 3  THEN 'fan1ter@steammail.com'
        WHEN 4  THEN 'void@steammail.com'
        WHEN 5  THEN 'ace@steammail.com'
        WHEN 6  THEN 'secret@steammail.com'
        WHEN 7  THEN 'yatoro@steammail.com'
        WHEN 8  THEN 'zero@steammail.com'
        WHEN 9  THEN 'nyx@steammail.com'
        WHEN 10 THEN 'echo@steammail.com'
        WHEN 11 THEN 'rift@steammail.com'
        WHEN 12 THEN 'onyx@steammail.com'
        WHEN 13 THEN 'kairo@steammail.com'
        WHEN 14 THEN 'vex@steammail.com'
        WHEN 15 THEN 'lux@steammail.com'
        ELSE 'player_' || g || '@steammail.com'
    END,
    CASE
        WHEN g IN (1, 2, 3, 7) THEN 'Україна'
        ELSE (ARRAY['Україна', 'Польща', 'Німеччина', 'США', 'Канада', 'Швеція', 'Чехія', 'Франція', 'Велика Британія', 'Японія'])[1 + (g % 10)]
    END,
    1 + (random() * 250)::int,
    round((random() * 5000)::numeric, 2),
    DATE '2016-01-01' + (random() * 3800)::int,
    CASE
        WHEN g % 10 = 0 THEN 'Banned'
        WHEN g % 4 = 0 THEN 'Away'
        ELSE 'Active'
    END
FROM generate_series(1, 100000) AS g;

-- 300 000 записів у бібліотеці гравців (по 3 унікальні гри на кожного гравця)
INSERT INTO player_library (player_id, game_id, purchase_date, purchase_price, hours_played, achievements_unlocked, last_played)
SELECT
    p_id,
    ((p_id * 7 + slot * 31) % 200) + 1 AS g_id,
    DATE '2020-01-01' + (random() * 2400)::int,
    CASE WHEN ((p_id * 7 + slot * 31) % 5) = 0 THEN 0.00 ELSE round((99 + random() * 1700)::numeric, 2) END,
    round((random() * 2500)::numeric, 1),
    (random() * 80)::int,
    TIMESTAMP '2024-01-01 00:00:00' + (random() * INTERVAL '1000 days')
FROM generate_series(1, 100000) AS p_id
CROSS JOIN generate_series(1, 3) AS slot;

-- 150 000 відгуків (1–2 унікальних відгуки на частину гравців)
INSERT INTO reviews (player_id, game_id, is_recommended, rating, review_text, helpful_count, created_at)
SELECT
    p_id,
    ((p_id * 11 + slot * 19) % 200) + 1 AS g_id,
    (random() > 0.25),
    1 + (random() * 9)::int,
    'Автоматично згенерований відгук гравця #' || p_id || ' на гру (слот ' || slot || ').',
    (random() * 300)::int,
    TIMESTAMP '2022-01-01 00:00:00' + (random() * INTERVAL '1700 days')
FROM generate_series(1, 75000) AS p_id
CROSS JOIN generate_series(1, 2) AS slot;

-- Оновлення середнього рейтингу розробників
UPDATE developers d
SET avg_game_rating = COALESCE((
    SELECT round(AVG(g.rating)::numeric, 1)
    FROM games g
    WHERE g.developer_id = d.developer_id
), 0.0);

-- Оновлення статистики для оптимізатора запитів
ANALYZE;

-- Перевірка кількості записів
SELECT 'developers' AS table_name, COUNT(*) AS row_count FROM developers
UNION ALL SELECT 'genres', COUNT(*) FROM genres
UNION ALL SELECT 'games', COUNT(*) FROM games
UNION ALL SELECT 'players', COUNT(*) FROM players
UNION ALL SELECT 'player_library', COUNT(*) FROM player_library
UNION ALL SELECT 'reviews', COUNT(*) FROM reviews;
