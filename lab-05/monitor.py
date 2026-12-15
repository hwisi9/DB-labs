#!/usr/bin/env python3
"""
monitor.py — Скрипт автоматизованого моніторингу продуктивності PostgreSQL (lab-05).
Виводить:
  1. Розмір БД та кеш-хіт (Buffer Cache Hit Ratio).
  2. Статистику використання індексів (pg_stat_user_indexes) та невикористані індекси.
  3. Співвідношення Sequential Scan vs Index Scan по таблицях (pg_stat_user_tables).
  4. Топ найповільніших запитів із pg_stat_statements (якщо розширення увімкнено).
"""

import os
import sys
import subprocess
from datetime import datetime

PSQL_PATH = os.environ.get("PSQL_PATH", r"C:\Program Files\PostgreSQL\18\bin\psql.exe")
DB_HOST = os.environ.get("DB_HOST", "localhost")
DB_PORT = os.environ.get("DB_PORT", "1111")
DB_NAME = os.environ.get("DB_NAME", "lab-05")
DB_USER = os.environ.get("DB_USER", "postgres")
DB_PASSWORD = os.environ.get("DB_PASSWORD", "password")


def run_query(sql: str) -> str:
    env = os.environ.copy()
    env["PGPASSWORD"] = DB_PASSWORD
    env["PGCLIENTENCODING"] = "UTF8"
    cmd = [
        PSQL_PATH,
        "-h", DB_HOST,
        "-p", DB_PORT,
        "-U", DB_USER,
        "-d", DB_NAME,
        "-v", "ON_ERROR_STOP=1",
        "-c", sql,
    ]
    res = subprocess.run(cmd, env=env, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if res.returncode != 0:
        return f"[ERROR] {res.stderr.strip()}"
    return res.stdout.strip()


def main():
    print("=" * 78)
    print(f"ЗВІТ МОНІТОРИНГУ ПРОДУКТИВНОСТІ PostgreSQL — БД '{DB_NAME}'")
    print(f"Час генерації: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    print("=" * 78)

    print("\n[1] Загальний стан БД та Buffer Cache Hit Ratio:")
    print(run_query("""
        SELECT
            datname AS database_name,
            pg_size_pretty(pg_database_size(datname)) AS db_size,
            numbackends AS active_connections,
            ROUND(
                100.0 * blks_hit / NULLIF(blks_hit + blks_read, 0), 2
            ) AS cache_hit_ratio_pct
        FROM pg_stat_database
        WHERE datname = current_database();
    """))

    print("\n[2] Використання індексів (pg_stat_user_indexes):")
    print(run_query("""
        SELECT
            relname AS table_name,
            indexrelname AS index_name,
            idx_scan,
            idx_tup_read,
            idx_tup_fetch,
            pg_size_pretty(pg_relation_size(indexrelid)) AS index_size
        FROM pg_stat_user_indexes
        WHERE schemaname = 'public'
        ORDER BY idx_scan DESC, pg_relation_size(indexrelid) DESC;
    """))

    print("\n[3] Невикористані індекси (кандидати на перегляд, idx_scan = 0):")
    print(run_query("""
        SELECT
            relname AS table_name,
            indexrelname AS index_name,
            pg_size_pretty(pg_relation_size(indexrelid)) AS index_size
        FROM pg_stat_user_indexes
        WHERE schemaname = 'public' AND idx_scan = 0
        ORDER BY pg_relation_size(indexrelid) DESC;
    """))

    print("\n[4] Сканування таблиць: Seq Scan vs Index Scan (pg_stat_user_tables):")
    print(run_query("""
        SELECT
            relname AS table_name,
            seq_scan,
            idx_scan,
            n_live_tup AS live_rows,
            n_dead_tup AS dead_rows
        FROM pg_stat_user_tables
        WHERE schemaname = 'public'
        ORDER BY n_live_tup DESC;
    """))

    print("\n[5] Найповільніші запити (pg_stat_statements):")
    ext_check = run_query("SELECT COUNT(*) FROM pg_extension WHERE extname = 'pg_stat_statements';")
    if "1" in ext_check.splitlines()[-2:] if len(ext_check.splitlines()) >= 2 else False:
        print(run_query("""
            SELECT
                left(regexp_replace(query, E'\\s+', ' ', 'g'), 70) AS query_preview,
                calls,
                ROUND(total_exec_time::numeric, 2) AS total_ms,
                ROUND(mean_exec_time::numeric, 2) AS mean_ms,
                ROUND(max_exec_time::numeric, 2) AS max_ms
            FROM pg_stat_statements
            WHERE dbid = (SELECT oid FROM pg_database WHERE datname = current_database())
            ORDER BY mean_exec_time DESC
            LIMIT 10;
        """))
    else:
        print("Розширення pg_stat_statements ще не активовано у postgresql.conf.")
        print("Для активації виконайте: ALTER SYSTEM SET shared_preload_libraries = 'pg_stat_statements';")
        print("перезапустіть службу PostgreSQL 18 та виконайте: CREATE EXTENSION pg_stat_statements;")
        print("\nПоточна активність сесій (pg_stat_activity):")
        print(run_query("""
            SELECT pid, usename, state, left(query, 65) AS query_preview
            FROM pg_stat_activity
            WHERE datname = current_database();
        """))


if __name__ == "__main__":
    main()
