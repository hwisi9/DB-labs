-- ============================================================================
-- 06_maintenance_and_monitoring.sql
-- Рівень 3 (п. 4): Збережена процедура автоматизованого обслуговування БД
--                  (ANALYZE + REINDEX TABLE у циклі + журнал maintenance_log)
-- Рівень 3 (п. 5): SQL-запити моніторингу використання індексів та таблиць
-- ============================================================================

CREATE TABLE IF NOT EXISTS maintenance_log (
    log_id SERIAL PRIMARY KEY,
    operation TEXT NOT NULL,
    tables_processed INT NOT NULL DEFAULT 0,
    executed_by VARCHAR(100) NOT NULL DEFAULT current_user,
    executed_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE PROCEDURE maintain_database()
LANGUAGE plpgsql
AS $$
DECLARE
    tbl RECORD;
    tbl_count INT := 0;
BEGIN
    -- 1. Оновлення статистики оптимізатора для всіх таблиць
    ANALYZE;

    -- 2. Перебудова індексів для кожної таблиці схеми public
    --    (REINDEX TABLE дозволений всередині процедури, на відміну від VACUUM / REINDEX DATABASE)
    FOR tbl IN
        SELECT schemaname, tablename
        FROM pg_tables
        WHERE schemaname = 'public'
        ORDER BY tablename
    LOOP
        EXECUTE format('REINDEX TABLE %I.%I', tbl.schemaname, tbl.tablename);
        tbl_count := tbl_count + 1;
    END LOOP;

    -- 3. Запис факту обслуговування у журнал
    INSERT INTO maintenance_log (operation, tables_processed, executed_by)
    VALUES ('ANALYZE + REINDEX TABLE (all public tables)', tbl_count, current_user);

    RAISE NOTICE 'Автоматичне обслуговування завершено: оновлено статистику та перебудовано індекси для % таблиць.', tbl_count;
END;
$$;

-- Надаємо адміністратору право на виконання процедури
GRANT EXECUTE ON PROCEDURE maintain_database() TO role_steam_admin;
GRANT SELECT ON maintenance_log TO role_steam_viewer;

-- Виконання процедури обслуговування
\echo '--- Виконання CALL maintain_database() ---'
CALL maintain_database();

\echo '--- Журнал обслуговування (maintenance_log) ---'
SELECT * FROM maintenance_log ORDER BY log_id DESC LIMIT 5;

-- ============================================================================
-- Моніторинг продуктивності: використання індексів та сканування таблиць
-- ============================================================================

\echo '--- Статистика використання індексів (pg_stat_user_indexes) ---'
SELECT
    relname AS table_name,
    indexrelname AS index_name,
    idx_scan AS index_scans,
    idx_tup_read AS tuples_read,
    idx_tup_fetch AS tuples_fetched,
    pg_size_pretty(pg_relation_size(indexrelid)) AS index_size
FROM pg_stat_user_indexes
WHERE schemaname = 'public'
ORDER BY idx_scan DESC, pg_relation_size(indexrelid) DESC;

\echo '--- Невикористані індекси (idx_scan = 0) ---'
SELECT
    relname AS table_name,
    indexrelname AS index_name,
    pg_size_pretty(pg_relation_size(indexrelid)) AS index_size
FROM pg_stat_user_indexes
WHERE schemaname = 'public'
  AND idx_scan = 0
ORDER BY pg_relation_size(indexrelid) DESC;

\echo '--- Співвідношення Seq Scan vs Index Scan по таблицях (pg_stat_user_tables) ---'
SELECT
    relname AS table_name,
    seq_scan,
    idx_scan,
    n_live_tup AS live_rows,
    n_dead_tup AS dead_rows,
    to_char(last_analyze, 'YYYY-MM-DD HH24:MI:SS') AS last_analyze
FROM pg_stat_user_tables
WHERE schemaname = 'public'
ORDER BY n_live_tup DESC;
