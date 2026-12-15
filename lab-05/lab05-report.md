# Звіт з лабораторної роботи №5. Керування БД, оптимізація продуктивності та автоматизація

## Загальна інформація

- **ПІБ студента:** Гапяк Марк
- **Група:** ІПЗ-32
- **СУБД:** PostgreSQL 18.7 (локальний сервер, порт `1111`, база даних `lab-05`)
- **Предметна область:** Інформаційна система ігрової платформи Steam (розширення схеми `steam_db` з ЛР №4)
- **Рівень виконання:** 3

## Мета роботи

Навчитися аналізувати та оптимізувати продуктивність реляційних баз даних у PostgreSQL за допомогою `EXPLAIN (ANALYZE, BUFFERS)` і різних типів індексів (складених та часткових), опанувати автоматизацію через представлення (`VIEW`, `RULES`, `MATERIALIZED VIEW`), тригери (логування, валідація, каскадна бізнес-логіка) та процедури обслуговування, а також розібратися з керуванням ролями, правами доступу, резервним копіюванням і моніторингом.

---

## 1. Підготовка середовища та генерація тестового набору даних

На малих таблицях (10-30 рядків) планувальник PostgreSQL зазвичай обирає послідовне сканування (`Seq Scan`), навіть якщо індекси створені. Тому в базі `lab-05` було розгорнуто схему Steam ([01_schema_and_data.sql](sql/01_schema_and_data.sql)) та згенеровано великий набір тестових даних за допомогою `generate_series()`:

| Таблиця | Кількість записів | Призначення |
| :--- | ---: | :--- |
| `developers` | 10 | Студії-розробники (з полем `avg_game_rating`) |
| `genres` | 10 | Жанри ігор |
| `games` | 200 | Каталог ігор Steam (15 базових + 185 згенерованих) |
| `players` | 100 000 | Профілі гравців із країнами, датами реєстрації та статусами |
| `player_library` | 300 000 | Бібліотека покупок та награних годин |
| `reviews` | 150 000 | Відгуки гравців з оцінками та лічильником корисності |

Після завантаження виконано `ANALYZE;`, щоб оновити статистику для планувальника.

![Кількість записів у таблицях](images/screenshot1.png)

---

## 2. Аналіз продуктивності запитів до та після оптимізації

Усі вимірювання виконано командою `EXPLAIN (ANALYZE, BUFFERS)` у файлі [02_explain_and_indexes.sql](sql/02_explain_and_indexes.sql).

### 2.1. Три складних запити (Рівень 1)

#### Запит 1: Нові гравці з України (реєстрація з `2026-04-01`) та сума їхніх награних годин

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT
    p.player_id,
    p.username,
    p.registration_date,
    COUNT(pl.library_id) AS games_count,
    SUM(pl.hours_played) AS total_hours
FROM players p
JOIN player_library pl ON p.player_id = pl.player_id
WHERE p.country = 'Україна'
  AND p.registration_date >= DATE '2026-04-01'
GROUP BY p.player_id, p.username, p.registration_date
HAVING SUM(pl.hours_played) > 1500
ORDER BY total_hours DESC
LIMIT 20;
```

- **До індексації:** `Parallel Seq Scan on players` (відфільтровано 49 922 x 2 рядків, `Buffers: shared hit=2365`, `Execution Time: 36.787 ms`).
- **Після створення `idx_players_country_regdate`:** `Bitmap Index Scan` + `Bitmap Heap Scan on players` (`Buffers: shared hit=1077 read=3`, `Execution Time: 1.659 ms`).

#### Запит 2: Високооцінені відгуки (`rating >= 9`) на конкретну гру з даними розробника

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT
    g.title,
    d.name AS developer_name,
    r.review_id,
    r.rating,
    r.helpful_count,
    r.created_at
FROM reviews r
JOIN games g ON r.game_id = g.game_id
JOIN developers d ON g.developer_id = d.developer_id
WHERE r.game_id = 3
  AND r.rating >= 9
ORDER BY r.helpful_count DESC
LIMIT 20;
```

- **До індексації:** `Parallel Seq Scan on reviews` з 2 воркерами (`Buffers: shared hit=3210`, `Execution Time: 142.015 ms`).
- **Після створення `idx_reviews_game_rating_helpful`:** `Bitmap Index Scan` на `reviews` (`Buffers: shared hit=110 read=3`, `Execution Time: 0.256 ms`).

![EXPLAIN ANALYZE Запиту 2 до індексації (частина 1)](images/screenshot2.jpg)

![EXPLAIN ANALYZE Запиту 2 до індексації (частина 2)](images/screenshot3.png)

![EXPLAIN ANALYZE Запиту 2 після створення індексу (частина 1)](images/screenshot4.jpg)

![EXPLAIN ANALYZE Запиту 2 після створення індексу (частина 2)](images/screenshot5.png)

#### Запит 3: Лідерборд гравців за годинами у грі (`game_id = 1`, `hours_played > 2000`)

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT
    p.username,
    p.country,
    pl.hours_played,
    pl.achievements_unlocked
FROM player_library pl
JOIN players p ON pl.player_id = p.player_id
WHERE pl.game_id = 1
  AND pl.hours_played > 2000
ORDER BY pl.hours_played DESC
LIMIT 20;
```

- **До індексації:** `Parallel Seq Scan on player_library` + `Sort` (`Buffers: shared hit=2816`, `Execution Time: 36.199 ms`).
- **Після створення `idx_library_game_hours`:** `Index Scan using idx_library_game_hours` без додаткового сортування (`Buffers: shared hit=80 read=3`, `Execution Time: 0.152 ms`).

### 2.2. Часткові індекси (Рівень 2)

Для запитів, які фільтрують лише частину рядків за незмінною (`IMMUTABLE`) умовою, створено два часткові індекси:

```sql
-- Частковий індекс A: лише заблоковані гравці (~10% таблиці)
CREATE INDEX idx_players_banned_wallet
    ON players (wallet_balance DESC)
    WHERE status = 'Banned';

-- Частковий індекс B: лише платні покупки (без F2P-ігор з ціною 0)
CREATE INDEX idx_library_paid_date
    ON player_library (purchase_date, game_id)
    WHERE purchase_price > 0;
```

- **Частковий запит A (`status = 'Banned' AND wallet_balance > 4000`):** `Seq Scan` (`9.588 ms`, `1424` буфери) -> `Index Scan using idx_players_banned_wallet` (`0.083 ms`, `22` буфери). Розмір індексу склав лише **240 kB** (у 9 разів менше за повний індекс по таблиці).

![Перевірка часткового індексу idx_players_banned_wallet](images/screenshot6.png)

- **Частковий запит B (`purchase_price > 0 AND purchase_date >= '2026-06-01'`):** `Parallel Seq Scan` (`34.505 ms`) -> `Bitmap Index Scan using idx_library_paid_date` (`5.156 ms`).

### 2.3. Зведена таблиця результатів оптимізації

| Запит | Тип сканування (ДО -> ПІСЛЯ) | Час ДО (мс) | Час ПІСЛЯ (мс) | Буфери (ДО -> ПІСЛЯ) | Прискорення |
| :--- | :--- | ---: | ---: | ---: | ---: |
| Запит 1 (`players` + `player_library`) | `Parallel Seq Scan` -> `Bitmap Index Scan` | 36.787 | 1.659 | 2365 -> 1080 | **-95.49% (22.2x)** |
| Запит 2 (`reviews` + `games` + `developers`) | `Parallel Seq Scan` -> `Bitmap Index Scan` | 142.015 | 0.256 | 3210 -> 113 | **-99.82% (555x)** |
| Запит 3 (`player_library` лідерборд) | `Parallel Seq Scan` -> `Index Scan` | 36.199 | 0.152 | 2816 -> 83 | **-99.58% (238x)** |
| Частковий запит A (`Banned` + `wallet`) | `Seq Scan` -> `Index Scan` (partial) | 9.588 | 0.083 | 1424 -> 22 | **-99.13% (115x)** |
| Частковий запит B (платні покупки 2026) | `Parallel Seq Scan` -> `Bitmap Index Scan` (partial) | 34.505 | 5.156 | 2726 -> 2407 | **-85.06% (6.7x)** |

### 2.4. Обґрунтування створених індексів

1. `idx_players_country_regdate ON players (country, registration_date)` (`2144 kB`) - у складеному B-tree першим іде стовпець із точним порівнянням (`country = ...`), другим - діапазон (`registration_date >= ...`), завдяки чому пошук звужується за один прохід по індексу.
2. `idx_reviews_game_rating_helpful ON reviews (game_id, rating DESC, helpful_count DESC)` (`4384 kB`) - прибирає повне сканування 150 тис. відгуків, оскільки унікальне обмеження `(player_id, game_id)` починається з `player_id`, а не з `game_id`.
3. `idx_library_game_hours ON player_library (game_id, hours_played DESC)` (`9264 kB`) - дає швидкий `Index Scan` одразу у відсортованому порядку `DESC` для `LIMIT 20` без окремого етапу `Sort`.
4. `idx_players_banned_wallet` (`240 kB`) - індексує лише близько 10 000 рядків зі статусом `'Banned'`, суттєво економлячи місце на диску та в кеші.
5. `idx_library_paid_date` (`4912 kB`) - виключає з індексу безкоштовні ігри (`purchase_price = 0`), прискорюючи вибірки платних покупок за датами.

---

## 3. Представлення (`VIEW`), правила (`RULES`) та матеріалізоване представлення

Реалізація міститься у файлі [03_views_and_rules.sql](sql/03_views_and_rules.sql).

### 3.1. Два звичайні представлення (Рівень 1)

```sql
CREATE OR REPLACE VIEW active_steam_players AS
SELECT player_id, username, email, country, steam_level, wallet_balance, registration_date
FROM players
WHERE status = 'Active';

CREATE OR REPLACE VIEW developer_games_summary AS
SELECT
    d.developer_id,
    d.name AS developer_name,
    d.country,
    COUNT(g.game_id) AS games_count,
    ROUND(AVG(g.price)::numeric, 2) AS avg_game_price,
    ROUND(AVG(g.rating)::numeric, 2) AS avg_game_rating,
    COALESCE(SUM(g.current_players), 0) AS total_online_players,
    COALESCE(SUM(r_stats.reviews_cnt), 0)::BIGINT AS total_reviews
FROM developers d
LEFT JOIN games g ON d.developer_id = g.developer_id
LEFT JOIN (
    SELECT game_id, COUNT(*) AS reviews_cnt
    FROM reviews
    GROUP BY game_id
) r_stats ON g.game_id = r_stats.game_id
GROUP BY d.developer_id, d.name, d.country;
```

![Результат роботи представлення developer_games_summary](images/screenshot7.jpg)

### 3.2. Складне оновлюване представлення через `RULES` (Рівень 2)

Оскільки `player_contacts_view` містить `JOIN` та `GROUP BY`, PostgreSQL не робить його автоматично оновлюваним. Щоб дозволити оновлення лише контактних полів, створено правило `ON UPDATE DO INSTEAD`:

```sql
CREATE OR REPLACE VIEW player_contacts_view AS
SELECT p.player_id, p.username, p.email, p.country, p.status, COUNT(pl.library_id) AS owned_games
FROM players p
LEFT JOIN player_library pl ON p.player_id = pl.player_id
WHERE p.status <> 'Banned'
GROUP BY p.player_id, p.username, p.email, p.country, p.status;

CREATE OR REPLACE RULE player_contacts_update AS
ON UPDATE TO player_contacts_view
DO INSTEAD
    UPDATE players
    SET email   = NEW.email,
        country = NEW.country,
        status  = NEW.status
    WHERE player_id = OLD.player_id;
```

Результат перевірки:
```text
 player_id | username |         email          | country | status | owned_games
-----------+----------+------------------------+---------+--------+-------------
         1 | player_1 | player_1@steammail.com | Польща  | Active |           3

UPDATE 1

 player_id | username |             email              | country | status | owned_games
-----------+----------+--------------------------------+---------+--------+-------------
         1 | player_1 | player_1_updated@steammail.com | Україна | Active |           3
```

![Оновлення представлення player_contacts_view через RULE](images/screenshot8.png)

### 3.3. Матеріалізоване представлення з автооновленням (Рівень 3)

```sql
CREATE MATERIALIZED VIEW mv_daily_game_sales AS
SELECT
    purchase_date AS sale_date,
    COUNT(*) AS purchases_count,
    ROUND(SUM(purchase_price)::numeric, 2) AS daily_revenue,
    ROUND(AVG(purchase_price)::numeric, 2) AS avg_purchase_price,
    ROUND(SUM(hours_played)::numeric, 1) AS total_hours_played
FROM player_library
GROUP BY purchase_date
WITH DATA;

CREATE UNIQUE INDEX idx_mv_daily_game_sales_date
    ON mv_daily_game_sales (sale_date);

CREATE OR REPLACE FUNCTION refresh_daily_game_sales()
RETURNS TRIGGER AS $$
BEGIN
    REFRESH MATERIALIZED VIEW CONCURRENTLY mv_daily_game_sales;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_refresh_daily_game_sales
AFTER INSERT OR UPDATE OR DELETE ON player_library
FOR EACH STATEMENT
EXECUTE FUNCTION refresh_daily_game_sales();
```

Перевірка автоматичного оновлення після вставки покупки на дату `2026-12-14`:
```text
--- ДО вставки ---
(0 rows)

INSERT 0 1

--- ПІСЛЯ вставки (автооновлено тригером) ---
 sale_date  | purchases_count | daily_revenue | avg_purchase_price | total_hours_played
------------+-----------------+---------------+--------------------+--------------------
 2026-12-14 |               1 |       1399.00 |            1399.00 |               12.5
(1 row)
```

![Автоматичне оновлення матеріалізованого представлення mv_daily_game_sales](images/screenshot9.png)

---

## 4. Тригери: валідація, аудит змін і каскадна бізнес-логіка

Повний код та тести містяться у файлі [04_triggers_and_audit.sql](sql/04_triggers_and_audit.sql).

### 4.1. Тригер валідації даних `BEFORE` (Рівень 2)

Функція `validate_player_data()` перевіряє довжину `username` (>= 3 символи, без пробілів), формат `email` за регулярним виразом та межі балансу гаманця (`0..1 000 000`), переводить `email` у нижній регістр і відхиляє некоректні записи через `RAISE EXCEPTION`.

### 4.2. Повноцінна система логування `audit_log` (Рівні 1 і 2)

Після перевірки базового тригера рівня 1 (`trg_player_basic_log`) його було видалено (щоб не дублювати записи) і замінено універсальною функцією `comprehensive_audit_log()`, яка приймає назву первинного ключа через `TG_ARGV[0]` та записує `INSERT`, `UPDATE` (зі `old_values` та `new_values` у `JSONB`), `DELETE`, назву таблиці, `current_user` і час зміни.

### 4.3. Каскадні тригери для складної бізнес-логіки (Рівень 3)

Реалізовано двоступеневий каскад між трьома таблицями та журналом аудиту:
1. **`trg_cascade_review_to_game`** (`AFTER INSERT OR UPDATE OR DELETE ON reviews`) - автоматично перераховує середній рейтинг `games.rating` та оновлює `games.updated_at`.
2. **`trg_cascade_game_to_developer`** (`AFTER UPDATE OF rating ON games`) - спрацьовує автоматично після оновлення від першого тригера, перераховує середній рейтинг усіх ігор студії в `developers.avg_game_rating` і додає запис у `audit_log`.

### 4.4. Результати перевірки роботи тригерів

```text
--- ТЕСТ 1: Валідація некоректного email ---
NOTICE:  Очікувана помилка валідації email: Некоректний формат email: "not-an-email".

--- ТЕСТ 2: Валідація короткого username ---
NOTICE:  Очікувана помилка валідації username: Некоректний username "ab": мінімальна довжина - 3 символи.

--- ТЕСТ 4: Каскадні тригери (reviews -> games -> developers -> audit_log) ---
 game_id |          title          | game_rating_before |    dev_name    | dev_avg_before
---------+-------------------------+--------------------+----------------+----------------
     201 | Lab05 Cascade Demo Game |                5.0 | GSC Game World |            7.8

INSERT 0 1 (відгук із rating = 10)

 game_id |          title          | game_rating_after |    dev_name    | dev_avg_after
---------+-------------------------+-------------------+----------------+---------------
     201 | Lab05 Cascade Demo Game |              10.0 | GSC Game World |           7.9

--- Останні записи в audit_log ---
 log_id | table_name | operation | record_id | changed_by | old_vals_preview                   | new_vals_preview
--------+------------+-----------+-----------+------------+------------------------------------+--------------------------------------
      4 | games      | UPDATE    |       201 | postgres   | {"rating": 5.0, "developer_id": 6} | {"rating": 10.0, "developer_id": 6, "developer_avg_rating": 7.9}
      3 | players    | DELETE    |    100003 | postgres   | {"email": "lab05.tester@steammail..|
      2 | players    | UPDATE    |    100003 | postgres   | {"email": "lab05.tester@steammail..| {"email": "lab05.tester@steammail..
      1 | players    | INSERT    |    100003 | postgres   |                                    | {"email": "lab05.tester@steammail..
```

![Тригер валідації email - відхилення некоректного запису](images/screenshot10.png)

![Таблиця аудиту audit_log](images/screenshot11.jpg)

![Каскадні тригери: оновлення рейтингу гри та розробника](images/screenshot12.png)

---

## 5. Керування користувачами та ієрархія ролей

Реалізація у файлі [05_roles_and_security.sql](sql/05_roles_and_security.sql).

### 5.1. Матриця прав доступу

| Користувач | Групова роль (`NOLOGIN`) | Успадковує | Дозволені операції | Заборонені операції |
| :--- | :--- | :--- | :--- | :--- |
| `report_viewer` | - (Рівень 1) | - | `SELECT` лише на `games`, `developers`, `genres`, `active_steam_players`, `developer_games_summary` | `SELECT` на `audit_log`/`players`, будь-які `INSERT`/`UPDATE`/`DELETE` |
| `steam_viewer` | `role_steam_viewer` | - | `SELECT` на всі таблиці та представлення схеми `public` (+ `DEFAULT PRIVILEGES`) | `INSERT`, `UPDATE`, `DELETE`, DDL |
| `steam_moderator` | `role_steam_moderator` | `role_steam_viewer` | Усе від `viewer` + `INSERT`, `UPDATE` на `games`, `reviews`, `players`, `player_library`, `INSERT` на `audit_log` | `DELETE`, DDL, обслуговування |
| `steam_admin` | `role_steam_admin` | `role_steam_moderator` | `ALL PRIVILEGES` на таблиці, послідовності, схему `public` + `EXECUTE` на функції/процедури | - (у межах БД `lab-05`) |

### 5.2. Перевірка обмежень підключенням під кожним користувачем

```text
=== 1. report_viewer ===
SELECT COUNT(*) FROM games;       -> 201 (OK)
SELECT * FROM audit_log LIMIT 1;  -> ERROR: permission denied for table audit_log
DELETE FROM games WHERE ...;      -> ERROR: permission denied for table games

=== 2. steam_viewer ===
SELECT COUNT(*) FROM audit_log;   -> 5 (OK)
UPDATE games SET ...;             -> ERROR: permission denied for table games

=== 3. steam_moderator ===
UPDATE games SET ...;             -> UPDATE 1 (OK)
DELETE FROM games WHERE ...;      -> ERROR: permission denied for table games

=== 4. steam_admin ===
UPDATE games SET ...;             -> UPDATE 1 (OK)
SELECT ... FROM games;            -> 201 | Lab05 Cascade Demo Game | 0 (OK)
```

![Перевірка прав доступу користувачів та ієрархії ролей](images/screenshot13.jpg)

---

## 6. Резервне копіювання та відновлення (Рівень 2)

Виконано логічне резервне копіювання у двох форматах (стиснутий custom-формат для вибіркового відновлення та plain SQL для DDL-схеми) і перевірено повне відновлення у нову базу даних `lab05_restore_test`:

```powershell
# 1. Повна резервна копія у custom-форматі з максимальним стисненням (-Z 9)
pg_dump -h localhost -p 1111 -U postgres -d lab-05 -F c -Z 9 -f lab-05\backups\lab05_backup_20261214.dump

# 2. Резервна копія структури (DDL) у SQL-форматі
pg_dump -h localhost -p 1111 -U postgres -d lab-05 -s -f lab-05\backups\lab05_schema_20261214.sql

# 3. Створення тестової БД та відновлення
createdb -h localhost -p 1111 -U postgres lab05_restore_test
pg_restore -h localhost -p 1111 -U postgres -d lab05_restore_test --no-owner lab-05\backups\lab05_backup_20261214.dump
```

Результати перевірки:
- Розмір стиснутого дампа `lab05_backup_20261214.dump`: **12.96 MB** (550 000+ рядків).
- Розмір SQL-схеми `lab05_schema_20261214.sql`: **0.03 MB**.
- Кількість записів у відновленій БД `lab05_restore_test` на 100% збіглася з оригіналом (`players`: 100 000, `player_library`: 300 001, `reviews`: 150 001, `games`: 201, `mv_daily_game_sales`: 2 402, `audit_log`: 5, `maintenance_log`: 1).

![Резервне копіювання pg_dump та відновлення pg_restore](images/screenshot17.png)

---

## 7. Автоматизоване обслуговування та моніторинг (Рівень 3)

### 7.1. Процедура обслуговування `maintain_database()`

У файлі [06_maintenance_and_monitoring.sql](sql/06_maintenance_and_monitoring.sql) створено процедуру `maintain_database()`, яка оновлює статистику (`ANALYZE`), у циклі виконує `REINDEX TABLE` для кожної таблиці схеми `public` (без `VACUUM`, оскільки його не можна запускати всередині транзакції) та фіксує виконання у `maintenance_log`.

Результат виконання `CALL maintain_database();`:
- Оброблено 8 таблиць схеми `public`, запис додано в `maintenance_log`.
- Практичний ефект `REINDEX TABLE`: після перебудови розмір `player_library_player_id_game_id_key` зменшився з `8792 kB` до `6600 kB` (-25%), `players_email_key` - з `8536 kB` до `4880 kB` (-43%), `players_username_key` - з `5264 kB` до `3104 kB` (-41%).

![Виконання процедури maintain_database() та журнал maintenance_log](images/screenshot14.png)

### 7.2. Скрипт моніторингу `monitor.py`

Створено Python-скрипт [monitor.py](monitor.py), який формує звіт продуктивності:
1. Розмір БД та `Buffer Cache Hit Ratio` (`pg_stat_database`).
2. Статистику використання індексів (`pg_stat_user_indexes`) та список невикористаних індексів (`idx_scan = 0`).
3. Співвідношення `seq_scan` vs `idx_scan` і кількість живих/мертвих кортежів (`pg_stat_user_tables`).
4. Топ-10 найповільніших запитів із `pg_stat_statements` (із перевіркою наявності розширення та підказкою `ALTER SYSTEM SET shared_preload_libraries = 'pg_stat_statements';`, якщо воно ще не ввімкнено у `postgresql.conf`).

![Скрипт моніторингу monitor.py - загальний стан та індекси](images/screenshot15.png)

![Скрипт моніторингу monitor.py - сканування таблиць та активність сесій](images/screenshot16.jpg)

---

## 8. Висновки

У ході лабораторної роботи я розгорнув базу даних `lab-05` на 550 000+ записів і на практиці перевірив основні інструменти оптимізації та адміністрування PostgreSQL 18.

1. **Індекси на великих таблицях:** після наповнення `players` (100 тис.), `reviews` (150 тис.) і `player_library` (300 тис.) аналіз `EXPLAIN (ANALYZE, BUFFERS)` чітко показав різницю між `Parallel Seq Scan` та індексним пошуком. Три складені індекси скоротили час виконання тестових запитів на 95.49%-99.82% (найбільший ефект на таблиці `reviews`: з 142.015 мс до 0.256 мс, тобто в 555x швидше).
2. **Часткові індекси:** індекс `idx_players_banned_wallet` з умовою `WHERE status = 'Banned'` зайняв усього 240 kB проти 2208 kB у повного індексу `players_pkey`, але при цьому прискорив вибірку заблокованих гравців із 9.588 мс до 0.083 мс (115x). Аналогічно `idx_library_paid_date` відкинув безкоштовні ігри й прискорив вибірку платних покупок у 6.7x.
3. **Представлення і тригери:** звичайні `VIEW` спростили доступ до агрегованої статистики розробників, правило `RULE` дозволило оновлювати контактні дані через складне представлення `player_contacts_view`, а матеріалізоване представлення `mv_daily_game_sales` автоматично оновлювалося після вставки в `player_library`. Тригер валідації `trg_validate_player` коректно відхиляв невалідні email та короткі нікнейми, `audit_log` фіксував усі `INSERT`/`UPDATE`/`DELETE` у `JSONB`, а каскадні тригери автоматично перераховували `games.rating` та `developers.avg_game_rating` при зміні оцінки у `reviews`.
4. **Безпека, бекап та обслуговування:** перевірка підключенням під `report_viewer`, `steam_viewer`, `steam_moderator` і `steam_admin` підтвердила, що ієрархія ролей працює коректно (кожен бачить і змінює лише дозволене). Резервна копія через `pg_dump -F c -Z 9` стиснула всю базу до 12.96 MB і без втрат відновилася у `lab05_restore_test` з точним збігом кількості рядків. Виклик `CALL maintain_database()` не лише оновив статистику, а й реально зменшив розмір індексів на 25%-43% після `REINDEX TABLE`, а скрипт `monitor.py` дозволив відстежувати `idx_scan` і виявляти невикористані індекси.

---

## 9. Відповіді на контрольні запитання

1. **Різниця між `EXPLAIN` та `EXPLAIN ANALYZE`:** `EXPLAIN` просто показує план, який побудував планувальник, і приблизну оцінку вартості (`cost`), але сам запит не запускає. `EXPLAIN ANALYZE` реально виконує запит і показує фактичний час (`actual time`) та реальну кількість рядків. `EXPLAIN` зручно запускати на важких запитах або перед `UPDATE`/`DELETE`, щоб швидко глянути, чи підхопився індекс, а `EXPLAIN ANALYZE` - коли потрібно точно заміряти час (для модифікації даних його обов'язково загортати в `BEGIN; ... ROLLBACK;`, щоб не змінити таблицю).
2. **Типи індексів у PostgreSQL:**
   - `B-tree` (стандартний) - підходить для більшості задач: рівність `=`, діапазони (`<`, `>`, `BETWEEN`), сортування `ORDER BY` і пошук за початком рядка `LIKE 'abc%'`. Саме його я використовував у `idx_players_country_regdate` та `idx_library_game_hours`.
   - `Hash` - працює лише для точного порівняння `=`, діапазони та сортування не підтримує.
   - `GIN` - потрібен для складених даних: пошук по полях `JSONB` (наприклад, у нашій таблиці `audit_log`), масивах або повнотекстовий пошук.
   - `GiST` - використовується для геоданих (PostGIS), інтервалів і пошуку найближчих точок.
   - `BRIN` - підходить для дуже великих таблиць, де рядки фізично лежать по порядку (наприклад, логи за часом), займає значно менше місця, ніж B-tree.
3. **Часткові індекси:** це індекси з умовою `WHERE`, куди потрапляє лише потрібна частина рядків (умова має бути незмінною, `IMMUTABLE`, без `NOW()` чи `CURRENT_DATE`). Найкраще вони працюють, коли більшість запитів шукають невеликий відсоток таблиці - як у цій лабі `idx_players_banned_wallet` (`WHERE status = 'Banned'`, лише ~10% гравців, розмір 240 kB) або `idx_library_paid_date` (`WHERE purchase_price > 0`, без F2P-ігор).
4. **`VIEW` vs `MATERIALIZED VIEW`:** звичайне `VIEW` (наприклад, `active_steam_players` або `developer_games_summary`) не зберігає даних - це просто збережений `SELECT`, який щоразу виконується наново, тому дані завжди свіжі. `MATERIALIZED VIEW` (як `mv_daily_game_sales`) зберігає результат фізично, на нього можна повісити індекс і читати його майже миттєво, але після змін у базових таблицях його треба оновлювати командою `REFRESH MATERIALIZED VIEW [CONCURRENTLY]`.
5. **Порядок спрацювання тригерів (`BEFORE`, `AFTER`, `INSTEAD OF`):** при виконанні `INSERT`/`UPDATE`/`DELETE` спочатку запускаються тригери `BEFORE STATEMENT`, потім для кожного рядка `BEFORE ROW` (тут можна підправити `NEW` або скасувати запис через `RAISE EXCEPTION`, як у `trg_validate_player`), далі виконується сама зміна в таблиці й перевіряються обмеження, після чого спрацьовують `AFTER ROW` (наприклад, запис у `audit_log` або каскад у `games`) і наприкінці `AFTER STATEMENT` (як автооновлення `mv_daily_game_sales`). `INSTEAD OF` вішається на представлення і повністю замінює стандартну операцію змінення даних.
6. **Навіщо обмежувати права доступу та які рівні є в PostgreSQL:** якщо кожен користувач або сервіс працює під `postgres`, одна помилка в коді чи витік пароля дозволить видалити таблиці або прочитати чужі дані. У цій роботі, наприклад, `report_viewer` може дивитися лише `games` та зведені `VIEW`, але не має доступу до `audit_log`, а `steam_moderator` може робити `UPDATE`, але не `DELETE`. PostgreSQL дозволяє налаштовувати права на рівні БД (`CONNECT`), схеми (`USAGE`), таблиць і представлень (`SELECT`, `INSERT`, `UPDATE`, `DELETE`), окремих стовпців (`GRANT SELECT (col)`), послідовностей, функцій/процедур і навіть окремих рядків через Row-Level Security (RLS).
7. **Логічне vs фізичне резервне копіювання:** логічний бекап (`pg_dump` / `pg_restore`) вивантажує структуру й дані таблиць - його можна перенести на іншу версію PostgreSQL чи ОС, а також відновити лише одну конкретну таблицю, але на великих базах він працює повільніше. Фізичний бекап (`pg_basebackup` + WAL-журнали) копіює самі файли кластера - відновлюється дуже швидко й підтримує відновлення на конкретний момент часу, але вимагає тієї самої версії PostgreSQL і тієї самої архітектури ОС.
8. **Каскадні тригери:** це ланцюжок, коли тригер на одній таблиці змінює дані в іншій, і ця зміна запускає вже наступний тригер. У цій лабі так працює перерахунок рейтингів: вставка або оновлення оцінки в `reviews` запускає `trg_cascade_review_to_game`, який оновлює `games.rating`, а це автоматично викликає `trg_cascade_game_to_developer`, який перераховує `developers.avg_game_rating` і записує зміну в `audit_log`.
9. **Вплив індексів на `INSERT`, `UPDATE`, `DELETE`:** індекси прискорюють `SELECT`, але сповільнюють запис. При кожному `INSERT` або `DELETE` PostgreSQL має оновити всі індекси таблиці, а при `UPDATE` індексованого стовпця - ще й перебудувати запис в індексі (не спрацьовує HOT-оновлення). Якщо створити зайві індекси, які не використовуються (`idx_scan = 0`), вони просто гальмуватимуть запис, збільшуватимуть обсяг WAL і займатимуть місце на диску та в оперативній пам'яті.
10. **Point-in-Time Recovery (PITR):** це спосіб відновити базу на конкретну секунду в минулому (наприклад, за хвилину до випадкового `DROP TABLE` або помилкового `DELETE` без `WHERE`). Щоб це працювало, потрібна базова фізична копія через `pg_basebackup` і налаштоване архівування WAL-файлів (`archive_mode = on`, `archive_command`). Під час відновлення в `postgresql.conf` задають `restore_command` і потрібний час у `recovery_target_time`, а в каталозі даних створюють порожній файл `recovery.signal`, щоб PostgreSQL запустився в режимі відновлення.
