# Лабораторна робота №7 — Повний цикл розробки NoSQL застосунку з інтеграцією (`lab-07`)

Повноцінна блог-система **TechBlog** на базі **MongoDB 9.0.9** та **Node.js (v26.15.1) + Express.js 5**, виконана на **Рівень 3** (версіонування, рекурсивні коментарі, сповіщення, геопошук `2dsphere`, аналітика Chart.js, REST API, LRU+TTL кеш та порівняльний бенчмарк із PostgreSQL 18.7).

## Структура проєкту

```text
lab-07/
├── README.md
├── lab07-report.md                        # Повний звіт із результатами та контрольними питаннями
├── .gitignore
├── docs/
│   ├── schema.md                          # Детальний опис 5 колекцій та NoSQL-патернів
│   └── comparison_analysis.md             # Порівняння MongoDB vs PostgreSQL + висновки
├── mongosh/
│   ├── 01_schema_and_indexes.js           # $jsonSchema, негативні тести (121), усі індекси
│   ├── 02_seed_data.js                    # 20 users, 10 categories, 60 posts, 491 коментар
│   └── 03_aggregations_and_queries.js     # Агрегації, $facet, $all/$in, $text, $geoNear, explain
├── blog-app/
│   ├── package.json
│   ├── server.js                          # Express 5 сервер + роздача UI та Chart.js
│   ├── src/
│   │   ├── db.js                          # Singleton MongoClient
│   │   ├── cache.js                       # LRU-кеш із TTL та префіксною інвалідацією
│   │   ├── helpers.js                     # slugify (укр.), рекурсивна обробка дерева коментарів
│   │   └── routes/
│   │       ├── meta.js                    # /api/health, /users, /categories, /tags
│   │       ├── posts.js                   # CRUD, $facet, $geoNear, версії, голосування, коментарі
│   │       ├── moderation.js              # Панель і PATCH-модерація коментарів
│   │       ├── notifications.js           # Сповіщення авторам
│   │       └── analytics.js               # Агрегована аналітика + /api/cache/stats
│   └── public/
│       ├── index.html
│       ├── style.css
│       ├── app.js
│       └── covers/                        # 15 тематичних SVG-обкладинок (800x400)
├── scripts/
│   └── test_api.js                        # 34 автотести REST API (усі PASS)
├── benchmark/
│   ├── pg_schema.sql                      # Еквівалентна реляційна схема (6 таблиць)
│   ├── compare_mongo_pg.js                # Бенчмарк 5 000 постів / 25 000 коментарів
│   ├── generate_chart.py                  # Генератор графіка Matplotlib
│   └── results.json                       # Зафіксовані вимірювання (avg, p50, p95)
└── images/
    ├── screenshot1..18.{png,jpg}          # Скріншоти Compass, mongosh, UI, тестів і бенчмарку
    └── benchmark_chart.png                # Порівняльна діаграма MongoDB vs PostgreSQL
```

## Швидкий запуск

```powershell
# 1. Кодування для кирилиці в PowerShell
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

# 2. Ініціалізація БД blog_system, наповнення та агрегації
mongosh --quiet lab-07\mongosh\01_schema_and_indexes.js
mongosh --quiet lab-07\mongosh\02_seed_data.js
mongosh --quiet lab-07\mongosh\03_aggregations_and_queries.js

# 3. Встановлення залежностей та запуск вебсервера (http://localhost:3000)
cd lab-07\blog-app
npm.cmd install
npm.cmd start
```

> **Примітка для Windows PowerShell:** якщо політика виконання блокує `npm.ps1`, використовуйте `npm.cmd`.

### Додаткові скрипти

```powershell
# Наскрізні автотести REST API (коли сервер запущено)
node lab-07\scripts\test_api.js

# Бенчмарк MongoDB vs PostgreSQL (потрібна БД blog_system_pg у PostgreSQL)
node lab-07\benchmark\compare_mongo_pg.js
python lab-07\benchmark\generate_chart.py
```

## REST API ендпоінти

| Метод | Шлях | Призначення |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Перевірка стану сервера і MongoDB |
| `GET` | `/api/users` | Список користувачів (без `password_hash`, фільтр `?role=`) |
| `GET` | `/api/categories` | Список категорій (кешовано) |
| `GET` | `/api/tags` | Теги з кількістю постів (кешовано) |
| `GET` | `/api/posts` | Список постів (`$facet`-пагінація, `?q=`, `?tags=`, `?tagMode=all\|any`, `?categoryId=`, `?authorId=`, `?sort=`, LRU-кеш) |
| `GET` | `/api/posts/nearby` | Геопошук (`$geoNear`, `?lng=&lat=&maxDistanceKm=`) |
| `GET` | `/api/posts/:id` | Деталі посту + атомарний інкремент `views` |
| `POST` | `/api/posts` | Створення посту + версія `v1` у `post_versions` |
| `PUT` | `/api/posts/:id` | Редагування посту + нова версія `vN+1` |
| `DELETE` | `/api/posts/:id` | Видалення посту, його версій і сповіщень |
| `GET` | `/api/posts/:id/versions` | Історія версій посту |
| `POST` | `/api/posts/:id/versions/:version/restore` | Неруйнівне відновлення версії |
| `POST` | `/api/posts/:id/vote` | Лайк / дизлайк (1 голос на користувача — toggle/switch, `{ "type", "user_id" }`) |
| `POST` | `/api/posts/:id/comments` | Кореневий коментар або рекурсивна відповідь + сповіщення |
| `POST` | `/api/posts/:id/comments/:commentId/like` | Лайк коментаря |
| `GET` | `/api/moderation/comments` | Черга модерації (`?status=pending\|approved\|rejected\|all`) |
| `PATCH` | `/api/posts/:id/comments/:commentId/moderate` | Зміна статусу коментаря |
| `GET` | `/api/notifications` | Сповіщення користувача (`?userId=&unreadOnly=`) |
| `PATCH` | `/api/notifications/:id/read` | Позначити сповіщення прочитаним |
| `PATCH` | `/api/notifications/read-all` | Позначити всі сповіщення прочитаними |
| `GET` | `/api/analytics/overview` | KPI, топ-10 авторів, категорії, теги, помісячна динаміка |
| `GET` / `DELETE` | `/api/cache/stats` / `/api/cache` | Статистика та очищення LRU-кешу |
