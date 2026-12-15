-- ============================================================================
-- 05_roles_and_security.sql
-- Рівень 1 (п. 5): Користувач із обмеженими правами доступу (report_viewer)
-- Рівень 3 (п. 3): Ієрархія ролей (role_steam_viewer -> role_steam_moderator -> role_steam_admin)
--                  та призначення ролей користувачам
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Рівень 1: Користувач report_viewer із мінімальними правами читання
-- ----------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'report_viewer') THEN
        CREATE USER report_viewer WITH PASSWORD 'ReportView2026!';
    END IF;
END $$;

REVOKE ALL ON DATABASE "lab-05" FROM PUBLIC;
GRANT CONNECT ON DATABASE "lab-05" TO report_viewer;
GRANT USAGE ON SCHEMA public TO report_viewer;

-- Дозволено читати лише довідники та підсумкові представлення (без доступу до audit_log чи players напряму)
GRANT SELECT ON games, developers, genres, active_steam_players, developer_games_summary TO report_viewer;

-- ----------------------------------------------------------------------------
-- Рівень 3: Ієрархія групових ролей (NOLOGIN)
-- ----------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'role_steam_viewer') THEN
        CREATE ROLE role_steam_viewer NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'role_steam_moderator') THEN
        CREATE ROLE role_steam_moderator NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'role_steam_admin') THEN
        CREATE ROLE role_steam_admin NOLOGIN;
    END IF;
END $$;

-- 1. Базова роль: звичайний користувач (лише читання всіх таблиць і представлень)
GRANT CONNECT ON DATABASE "lab-05" TO role_steam_viewer;
GRANT USAGE ON SCHEMA public TO role_steam_viewer;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO role_steam_viewer;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO role_steam_viewer;

-- 2. Роль модератора: успадковує права viewer + редагування ігор, відгуків, гравців
GRANT role_steam_viewer TO role_steam_moderator;
GRANT INSERT, UPDATE ON games, reviews, players, player_library TO role_steam_moderator;
GRANT INSERT ON audit_log TO role_steam_moderator;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO role_steam_moderator;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO role_steam_moderator;

-- 3. Роль адміністратора: успадковує права moderator + повний доступ до всіх об'єктів схеми
GRANT role_steam_moderator TO role_steam_admin;
GRANT ALL PRIVILEGES ON SCHEMA public TO role_steam_admin;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO role_steam_admin;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO role_steam_admin;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO role_steam_admin;
GRANT EXECUTE ON ALL PROCEDURES IN SCHEMA public TO role_steam_admin;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON TABLES TO role_steam_admin;

-- ----------------------------------------------------------------------------
-- Створення облікових записів та призначення ролей
-- ----------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'steam_viewer') THEN
        CREATE USER steam_viewer WITH PASSWORD 'ViewerPass2026!';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'steam_moderator') THEN
        CREATE USER steam_moderator WITH PASSWORD 'ModPass2026!';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'steam_admin') THEN
        CREATE USER steam_admin WITH PASSWORD 'AdminPass2026!';
    END IF;
END $$;

GRANT role_steam_viewer TO steam_viewer;
GRANT role_steam_moderator TO steam_moderator;
GRANT role_steam_admin TO steam_admin;

-- ----------------------------------------------------------------------------
-- Перегляд створеної ієрархії ролей
-- ----------------------------------------------------------------------------
SELECT
    r.rolname AS role_name,
    r.rolcanlogin AS can_login,
    COALESCE(string_agg(m.rolname, ', ' ORDER BY m.rolname), '—') AS member_of
FROM pg_roles r
LEFT JOIN pg_auth_members am ON r.oid = am.member
LEFT JOIN pg_roles m ON am.roleid = m.oid
WHERE r.rolname IN (
    'report_viewer',
    'role_steam_viewer', 'role_steam_moderator', 'role_steam_admin',
    'steam_viewer', 'steam_moderator', 'steam_admin'
)
GROUP BY r.rolname, r.rolcanlogin
ORDER BY r.rolcanlogin, r.rolname;
