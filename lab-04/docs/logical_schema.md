# Логічна схема бази даних Steam (`steam_db`)

## 1. Огляд таблиць та ключів

База даних складається з **6 основних таблиць предметної області** та **3 допоміжних таблиць** (аудит цін, аутентифікація користувачів, журнал дій):

| Таблиця | Первинний ключ (PK) | Зовнішні ключі (FK) | Призначення |
| :--- | :--- | :--- | :--- |
| `developers` | `developer_id` | — | Розробники та видавці ігор |
| `genres` | `genre_id` | — | Довідник жанрів ігор |
| `games` | `game_id` | `developer_id → developers`, `genre_id → genres` | Каталог ігор Steam (ціни, знижки, онлайн, рейтинг) |
| `players` | `player_id` | — | Профілі гравців Steam (рівень, гаманець, статус) |
| `player_library` | `library_id` | `player_id → players`, `game_id → games` | Зв'язок `M:N`: куплені ігри, награні години, досягнення |
| `reviews` | `review_id` | `player_id → players`, `game_id → games` | Відгуки гравців на ігри |
| `price_audit` | `audit_id` | `game_id → games` | Історія змін цін та знижок (заповнюється тригером) |
| `users` | `user_id` | — | Облікові записи вебзастосунку з ролями (`admin`, `moderator`, `user`) |
| `activity_log` | `log_id` | `user_id → users` | Журнал операцій користувачів у системі |

## 2. Зв'язки та посилальна цілісність

- `developers (1) — (N) games`: `ON DELETE RESTRICT` (неможливо видалити розробника, поки в каталозі є його ігри).
- `genres (1) — (N) games`: `ON DELETE RESTRICT` (захист від видалення використовуваного жанру).
- `players (M) — (N) games` реалізовано через проміжну таблицю `player_library` з унікальним обмеженням `UNIQUE (player_id, game_id)` та `ON DELETE CASCADE`.
- `players (1) — (N) reviews` та `games (1) — (N) reviews` з обмеженням `UNIQUE (player_id, game_id)` (один гравець залишає один відгук на одну гру).
- `games (1) — (N) price_audit`: `ON DELETE CASCADE`.
- `users (1) — (N) activity_log`: `ON DELETE SET NULL` (історія дій зберігається навіть при видаленні облікового запису).

## 3. Перевірка відповідності Третій нормальній формі (3НФ)

1. **Перша нормальна форма (1НФ):**
   - Усі атрибути у всіх таблицях атомарні (немає масивів, списків через кому або повторюваних груп полів).
   - Кожна таблиця має сурогатний первинний ключ (`SERIAL PRIMARY KEY`).
2. **Друга нормальна форма (2НФ):**
   - Усі таблиці мають простий первинний ключ із одного стовпця, а для `player_library` і `reviews` усі неключові поля (`hours_played`, `purchase_price`, `rating`, `review_text`) функціонально залежать від повної пари `(player_id, game_id)` (а отже й від `library_id` / `review_id`). Часткові залежності відсутні.
3. **Третя нормальна форма (3НФ):**
   - Інформація про розробників (`country`, `founded_year`, `website`) винесена в окрему таблицю `developers` і не дублюється в `games`.
   - Назви та описи жанрів винесені в таблицю `genres`.
   - Фінальна ціна зі знижкою (`final_price`) та агреговані години гравця (`total_hours`) **не зберігаються** у фізичних таблицях, а обчислюються динамічно у представленнях (`games_catalog_view`, `global_hours_leaderboard`), що повністю виключає транзитивні залежності та аномалії оновлення.

## 4. Обмеження цілісності (`CHECK`, `UNIQUE`, `NOT NULL`)

- `games.app_id > 0`, `UNIQUE` — унікальний ідентифікатор гри в Steam.
- `games.price >= 0`, `games.discount_percent BETWEEN 0 AND 95`.
- `games.peak_players >= games.current_players` — піковий онлайн не може бути меншим за поточний.
- `games.rating BETWEEN 0.0 AND 10.0`.
- `players.status IN ('Active', 'Away', 'Banned')`, `players.wallet_balance >= 0`, `players.steam_level BETWEEN 1 AND 5000`.
- `player_library.hours_played >= 0`, `UNIQUE (player_id, game_id)`.
- `reviews.rating BETWEEN 1 AND 10`, `UNIQUE (player_id, game_id)`.
- `users.role IN ('admin', 'moderator', 'user')`.
