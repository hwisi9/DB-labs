# Лабораторна робота №5 — Керування БД, оптимізація продуктивності та автоматизація (`lab-05`)

Виконано на **Рівень 3** на базі предметної області ігрової платформи Steam (PostgreSQL 18).

## Структура проєкту

```
lab-05/
├── README.md
├── lab05-report.md                        # Повний звіт із результатами та контрольними питаннями
├── monitor.py                             # Скрипт автоматизованого моніторингу продуктивності
├── .gitignore
├── images/                                # Скріншоти виконання (screenshot1..17)
├── backups/                               # Резервні копії (pg_dump)
│   └── lab05_schema_20261214.sql
└── sql/
    ├── 01_schema_and_data.sql             # Схема БД + генерація 550 000+ тестових рядків
    ├── 02_explain_and_indexes.sql         # EXPLAIN (ANALYZE, BUFFERS), 3 основні + 2 часткові індекси
    ├── 03_views_and_rules.sql             # 2 VIEW, оновлюваний VIEW через RULE, MATERIALIZED VIEW + тригер
    ├── 04_triggers_and_audit.sql          # Валідація, аудит INSERT/UPDATE/DELETE, каскадні тригери
    ├── 05_roles_and_security.sql          # Користувач report_viewer + ієрархія ролей (3 рівні)
    └── 06_maintenance_and_monitoring.sql  # Процедура maintain_database() + SQL-моніторинг
```

## Швидкий запуск

```powershell
$env:PGPASSWORD="your_password"
$pg = "C:\Program Files\PostgreSQL\18\bin\psql.exe"

& $pg -h localhost -p 1111 -U postgres -d lab-05 -f lab-05\sql\01_schema_and_data.sql
& $pg -h localhost -p 1111 -U postgres -d lab-05 -f lab-05\sql\02_explain_and_indexes.sql
& $pg -h localhost -p 1111 -U postgres -d lab-05 -f lab-05\sql\03_views_and_rules.sql
& $pg -h localhost -p 1111 -U postgres -d lab-05 -f lab-05\sql\04_triggers_and_audit.sql
& $pg -h localhost -p 1111 -U postgres -d lab-05 -f lab-05\sql\05_roles_and_security.sql
& $pg -h localhost -p 1111 -U postgres -d lab-05 -f lab-05\sql\06_maintenance_and_monitoring.sql

python lab-05\monitor.py
```
