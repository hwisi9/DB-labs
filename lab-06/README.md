# Лабораторна робота №6 — Робота з СУБД MongoDB та реалізація операцій (`lab-06`)

Виконано на **Рівень 3** на базі предметної області бібліотечної системи (MongoDB Community Server 9.0.9).

## Структура проєкту

```text
lab-06/
├── README.md
├── lab06-report.md                          # Повний звіт із результатами, аналізом та контрольними питаннями
├── .gitignore
├── images/                                  # Каталог для скріншотів
├── backups/                                 # Резервні копії (mongodump, mongoexport) та журнал
│   ├── backup.log
│   └── books_export.json
├── mongosh/
│   ├── 01_init_and_crud.js                  # Рівень 1: БД library, 3 колекції (10+ документів), CRUD
│   ├── 02_indexes_and_benchmark.js          # Рівні 1-2: прості, унікальний та складені індекси + бенчмарк 100k
│   ├── 03_queries_aggregation_views.js      # Рівень 2: складні запити, pipeline, $lookup, views, $text
│   ├── 04_validation_geo_ttl.js             # Рівень 3: $jsonSchema, геопросторові індекси (2dsphere), TTL
│   └── 05_versioning_and_uk_search.js       # Рівень 3: версіонування документів (books_history) + укр. пошук/collation
└── scripts/
    ├── backup_mongodb.py                    # Рівень 3: автоматичний бекап, ротація та перевірка mongorestore
    └── test_replica_set.ps1                 # Рівень 3: локальний 3-вузловий Replica Set (rs0) і failover
```

## Швидкий запуск

```powershell
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

mongosh --quiet lab-06\mongosh\01_init_and_crud.js
mongosh --quiet lab-06\mongosh\02_indexes_and_benchmark.js
mongosh --quiet lab-06\mongosh\03_queries_aggregation_views.js
mongosh --quiet lab-06\mongosh\04_validation_geo_ttl.js
mongosh --quiet lab-06\mongosh\05_versioning_and_uk_search.js

# Перевірка реплікації та failover на окремих тимчасових портах 27018-27020
powershell -NoProfile -ExecutionPolicy Bypass -File lab-06\scripts\test_replica_set.ps1

# Автоматизоване резервне копіювання та верифікація відновлення
python lab-06\scripts\backup_mongodb.py
```
