-- ============================================================================
-- 01_create_tables.sql
-- Фізична реалізація реляційної бази даних ігрової платформи Steam (3НФ)
-- ============================================================================

-- 1. Таблиця розробників / видавців ігор
CREATE TABLE developers (
    developer_id SERIAL PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL,
    country VARCHAR(60) NOT NULL,
    founded_year INT CHECK (founded_year >= 1970 AND founded_year <= EXTRACT(YEAR FROM CURRENT_DATE)),
    website VARCHAR(200),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Таблиця жанрів ігор
CREATE TABLE genres (
    genre_id SERIAL PRIMARY KEY,
    name VARCHAR(60) UNIQUE NOT NULL,
    description TEXT
);

-- 3. Таблиця каталогу ігор Steam
CREATE TABLE games (
    game_id SERIAL PRIMARY KEY,
    app_id INT UNIQUE NOT NULL CHECK (app_id > 0),
    title VARCHAR(150) NOT NULL,
    developer_id INT NOT NULL,
    genre_id INT NOT NULL,
    release_year INT NOT NULL CHECK (release_year >= 1990 AND release_year <= EXTRACT(YEAR FROM CURRENT_DATE)),
    price DECIMAL(10, 2) NOT NULL DEFAULT 0.00 CHECK (price >= 0),
    discount_percent INT NOT NULL DEFAULT 0 CHECK (discount_percent >= 0 AND discount_percent <= 95),
    current_players INT NOT NULL DEFAULT 0 CHECK (current_players >= 0),
    peak_players INT NOT NULL DEFAULT 0 CHECK (peak_players >= 0),
    rating DECIMAL(3, 1) CHECK (rating >= 0.0 AND rating <= 10.0),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (developer_id) REFERENCES developers(developer_id) ON DELETE RESTRICT,
    FOREIGN KEY (genre_id) REFERENCES genres(genre_id) ON DELETE RESTRICT,
    CHECK (peak_players >= current_players)
);

-- 4. Таблиця профілів гравців Steam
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

-- 5. Таблиця бібліотеки гравців (зв'язок M:N між players та games + статистика годин)
CREATE TABLE player_library (
    library_id SERIAL PRIMARY KEY,
    player_id INT NOT NULL,
    game_id INT NOT NULL,
    purchase_date DATE NOT NULL DEFAULT CURRENT_DATE,
    purchase_price DECIMAL(10, 2) NOT NULL DEFAULT 0.00 CHECK (purchase_price >= 0),
    hours_played DECIMAL(8, 1) NOT NULL DEFAULT 0.0 CHECK (hours_played >= 0),
    achievements_unlocked INT NOT NULL DEFAULT 0 CHECK (achievements_unlocked >= 0),
    last_played TIMESTAMP,
    FOREIGN KEY (player_id) REFERENCES players(player_id) ON DELETE CASCADE,
    FOREIGN KEY (game_id) REFERENCES games(game_id) ON DELETE CASCADE,
    UNIQUE (player_id, game_id)
);

-- 6. Таблиця відгуків гравців на ігри
CREATE TABLE reviews (
    review_id SERIAL PRIMARY KEY,
    player_id INT NOT NULL,
    game_id INT NOT NULL,
    is_recommended BOOLEAN NOT NULL,
    rating INT NOT NULL CHECK (rating >= 1 AND rating <= 10),
    review_text TEXT NOT NULL,
    helpful_count INT NOT NULL DEFAULT 0 CHECK (helpful_count >= 0),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (player_id) REFERENCES players(player_id) ON DELETE CASCADE,
    FOREIGN KEY (game_id) REFERENCES games(game_id) ON DELETE CASCADE,
    UNIQUE (player_id, game_id)
);

-- ============================================================================
-- Індекси для оптимізації продуктивності запитів
-- ============================================================================

-- Індекси зовнішніх ключів та популярних фільтрів каталогу ігор
CREATE INDEX idx_games_developer_id ON games(developer_id);
CREATE INDEX idx_games_genre_id ON games(genre_id);
CREATE INDEX idx_games_price_discount ON games(price, discount_percent);
CREATE INDEX idx_games_current_players ON games(current_players DESC);
CREATE INDEX idx_games_release_year ON games(release_year DESC);

-- Індекси для лідербордів та бібліотеки гравців
CREATE INDEX idx_library_game_hours ON player_library(game_id, hours_played DESC);
CREATE INDEX idx_library_player_id ON player_library(player_id);

-- Індекси для відгуків та профілів гравців
CREATE INDEX idx_reviews_game_id ON reviews(game_id);
CREATE INDEX idx_players_country_level ON players(country, steam_level DESC);
