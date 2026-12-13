-- ============================================================================
-- 06_create_users.sql
-- Таблиця користувачів вебзастосунку з розмежуванням ролей (Рівень 3)
-- ============================================================================

CREATE TABLE users (
    user_id SERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    email VARCHAR(120) UNIQUE NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'moderator', 'user')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Стандартні облікові записи для тестування ролей (хеші PBKDF2-SHA256)
-- admin / admin123 | moderator / mod123 | gamer / user123
INSERT INTO users (username, password_hash, email, role) VALUES
('admin',     'pbkdf2:sha256:1000000$5mR42pecF1v9aG17$872746a00f798c1c21a419816d842852108aaefd3d02b65628419b90e418fcda', 'admin@steamdb.local', 'admin'),
('moderator', 'pbkdf2:sha256:1000000$oTFVWfQg4Ry4fDLh$7f7e1424be654fa13c6690ad316986b2d055398d04678578c11131ebbd4deb13', 'mod@steamdb.local',   'moderator'),
('gamer',     'pbkdf2:sha256:1000000$WyvpRHjBcEfI4oEF$4fcf08a0ec0250c19c16b59c4f3a52bc80fd32fd069f41882b908e6e80a1cb64', 'gamer@steamdb.local', 'user');
