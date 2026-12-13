# Лабораторна робота №4 — Інформаційна система бази даних Steam (`steam_db`)

Повноцінна реляційна база даних ігрової платформи Steam (PostgreSQL, 3НФ) з консольним Python-застосунком та вебзастосунком на Flask (Рівень 3).

## Функціональність

- **База даних PostgreSQL (3НФ):** 9 таблиць (`developers`, `genres`, `games`, `players`, `player_library`, `reviews`, `price_audit`, `users`, `activity_log`), обмеження цілісності, 9 індексів, 10+ записів у кожній основній таблиці.
- **Збережені функції (`03_create_procedures.sql`):**
  - `purchase_game(player_id, game_id)` — купівля гри з перевіркою балансу, статусу та знижки;
  - `apply_developer_sale(developer_id, discount_percent)` — масовий розпродаж ігор розробника;
  - `get_game_leaderboard(game_id, limit)` — топ-лідерборд гравців по годинах у грі;
  - `get_developer_statistics(developer_id)` — зведена статистика розробника.
- **Тригери (`04_create_triggers.sql`):** аудит змін цін/знижок (`price_audit`), автооновлення `updated_at`, валідація даних гри з автооновленням `peak_players`.
- **Представлення (`05_create_views.sql`):** `games_catalog_view`, `global_hours_leaderboard`, `genre_statistics_view`.
- **Консольний застосунок (`console_app/`):** повний CRUD, пошук, лідерборди, виклик процедури купівлі.
- **Вебзастосунок Flask (`web_app/`):**
  - аутентифікація з ролями (`admin`, `moderator`, `user`, хешування паролів PBKDF2-SHA256);
  - пошук, фільтрація за жанром/ціною/знижками, багатокритеріальне сортування;
  - клієнтська (JS) та серверна валідація форм;
  - графічна візуалізація статистики (Matplotlib);
  - генерація PDF-звітів з підтримкою кирилиці (ReportLab);
  - журнал активності (`activity_log`) + аудит цін (`price_audit`);
  - резервне копіювання БД у форматі JSON;
  - захищений REST API (`X-API-Key`).

## Структура проєкту

```
lab-04/
├── README.md
├── docker-compose.yml
├── docs/
│   ├── conceptual_model.png
│   ├── logical_schema.md
│   └── report.md
├── database/
│   ├── 01_create_tables.sql
│   ├── 02_insert_data.sql
│   ├── 03_create_procedures.sql
│   ├── 04_create_triggers.sql
│   ├── 05_create_views.sql
│   ├── 06_create_users.sql
│   ├── 07_create_audit.sql
│   └── queries.sql
├── console_app/
│   ├── main.py
│   ├── database.py
│   └── requirements.txt
└── web_app/
    ├── app.py
    ├── database.py
    ├── api.py
    ├── reports.py
    ├── charts.py
    ├── templates/
    ├── static/
    └── requirements.txt
```

## Швидкий запуск

### Варіант A: Docker
```bash
docker compose up -d
```

### Варіант B: Локальний PostgreSQL
1. Створіть базу даних `steam_db` і виконайте SQL-скрипти `database/01_create_tables.sql` .. `database/07_create_audit.sql`.
2. Задайте параметри підключення у файлі `lab-04/.env` (за потреби):
   ```env
   DB_NAME=steam_db
   DB_USER=postgres
   DB_PASSWORD=your_password
   DB_HOST=localhost
   DB_PORT=5432
   ```
3. Встановіть залежності та запустіть застосунок:
   ```bash
   pip install -r web_app/requirements.txt
   python web_app/app.py
   ```
   Вебзастосунок буде доступний на `http://127.0.0.1:5000`.

### Тестові облікові записи
- Адміністратор: `admin` / `admin123`
- Модератор: `moderator` / `mod123`
- Користувач: `gamer` / `user123`
- API-ключ: `X-API-Key: steam-lab04-secret-key`
