# Лабораторна робота 2. Створення складних SQL запитів

## Загальна інформація

**Здобувач освіти:** Марк Гапяк
**Група:** ІПЗ-32
**Обраний рівень складності:** 3

## Виконання завдань

### Рівень 1

#### 1. З'єднання таблиць

**Завдання 1.1:** INNER JOIN - список товарів з категоріями та постачальниками

```sql
-- Отримуємо товари разом із назвою категорії та постачальника
SELECT
    p.product_name,
    c.category_name,
    s.company_name AS supplier_name,
    p.unit_price
FROM products p
INNER JOIN categories c ON p.category_id = c.category_id
INNER JOIN suppliers s ON p.supplier_id = s.supplier_id
ORDER BY c.category_name, p.product_name;
```

**Результат виконання:**

![Результат завдання 1.1](images/task_1_1.jpg)

**Пояснення:** Запит з'єднує таблиці `products`, `categories` і `suppliers` через `INNER JOIN` за полями `category_id` та `supplier_id`. У результат потрапляють тільки ті товари, які мають відповідні записи в обох довідникових таблицях. Список відсортовано за назвою категорії та назвою товару.

**Завдання 1.2:** LEFT JOIN - клієнти з кількістю замовлень

```sql
-- Виводимо всіх клієнтів і рахуємо кількість їхніх замовлень
SELECT
    c.contact_name,
    c.customer_type,
    r.region_name,
    COUNT(o.order_id) AS order_count
FROM customers c
LEFT JOIN orders o ON c.customer_id = o.customer_id
LEFT JOIN regions r ON c.region_id = r.region_id
GROUP BY c.customer_id, c.contact_name, c.customer_type, r.region_name
ORDER BY order_count DESC, c.contact_name;
```

**Результат виконання:**

![Результат завдання 1.2](images/task_1_2.png)

**Пояснення:** `INNER JOIN` показав би лише клієнтів, у яких є хоча б одне замовлення. `LEFT JOIN` залишає в результаті всіх клієнтів із таблиці `customers`, а якщо замовлень немає, `COUNT(o.order_id)` повертає 0. Найбільше замовлень має Петров Іван Миколайович (3 замовлення), решта клієнтів у верхній частині таблиці мають по 2.

**Завдання 1.3:** Множинне з'єднання - детальна інформація про замовлення

```sql
-- З'єднуємо 5 таблиць для отримання повної деталізації по позиціях замовлень
SELECT
    o.order_id,
    o.order_date,
    c.contact_name AS customer_name,
    p.product_name,
    cat.category_name,
    oi.quantity,
    oi.unit_price,
    oi.discount,
    -- Сума позиції з урахуванням знижки
    ROUND(oi.quantity * oi.unit_price * (1 - oi.discount), 2) AS line_total
FROM orders o
INNER JOIN customers c ON o.customer_id = c.customer_id
INNER JOIN order_items oi ON o.order_id = oi.order_id
INNER JOIN products p ON oi.product_id = p.product_id
INNER JOIN categories cat ON p.category_id = cat.category_id
ORDER BY o.order_date DESC, o.order_id;
```

**Результат виконання:**

![Результат завдання 1.3](images/task_1_3.jpg)

**Аналіз складності:** Запит має середню складність, оскільки об'єднує 5 таблиць послідовно: `orders` -> `customers` -> `order_items` -> `products` -> `categories`. Усі з'єднання виконуються за первинними та зовнішніми ключами. Наприкінці для кожного рядка рахується вартість позиції зі знижкою і результат сортується за датою замовлення.

#### 2. Агрегатні функції

**Завдання 2.1:** Статистика товарів за категоріями

```sql
-- Рахуємо кількість товарів та цінові показники по кожній категорії
SELECT
    c.category_name,
    COUNT(p.product_id) AS product_count,
    ROUND(AVG(p.unit_price), 2) AS avg_price,
    MIN(p.unit_price) AS min_price,
    MAX(p.unit_price) AS max_price
FROM categories c
LEFT JOIN products p ON c.category_id = p.category_id
GROUP BY c.category_id, c.category_name
ORDER BY product_count DESC, c.category_name;
```

**Результат виконання:**

![Результат завдання 2.1](images/task_2_1.png)

**Пояснення:** Через `LEFT JOIN` у вибірку потрапили й категорії без товарів ("Розумний дім", "Спортивні технології", "Фото та відео"), де кількість дорівнює 0, а ціни мають значення `NULL`. Найбільше товарів у категоріях "Ноутбуки та комп'ютери" і "Смартфони та телефони" (по 5), а найвища середня ціна - у категорії "Телевізори та аудіо" (46749.00).

**Завдання 2.2:** Продажі за регіонами з використанням HAVING

```sql
-- Підраховуємо продажі по регіонах і відбираємо ті, де сума перевищує 50000
SELECT
    r.region_name,
    COUNT(DISTINCT o.order_id) AS orders_count,
    SUM(oi.quantity) AS total_items_sold,
    ROUND(SUM(oi.quantity * oi.unit_price * (1 - oi.discount)), 2) AS total_sales
FROM regions r
INNER JOIN customers c ON r.region_id = c.region_id
INNER JOIN orders o ON c.customer_id = o.customer_id
INNER JOIN order_items oi ON o.order_id = oi.order_id
GROUP BY r.region_id, r.region_name
HAVING SUM(oi.quantity * oi.unit_price * (1 - oi.discount)) > 50000
ORDER BY total_sales DESC;
```

**Результат виконання:**

![Результат завдання 2.2](images/task_2_2.png)

**Пояснення:** Запит збирає кількість замовлень, проданих одиниць і загальний виторг по регіонах. Умова `HAVING` фільтрує вже згруповані записи та залишає регіони з продажами понад 50000 грн. Найбільший обсяг продажів у Дніпропетровській області (894191.64) та м. Київ (889560.66).

**Завдання 2.3:** Постачальники з кількістю товарів більше 2

```sql
-- Відбираємо постачальників, які мають більше 2 товарів у каталозі
SELECT
    s.company_name AS supplier_name,
    COUNT(p.product_id) AS product_count,
    ROUND(AVG(p.unit_price), 2) AS avg_product_price
FROM suppliers s
INNER JOIN products p ON s.supplier_id = p.supplier_id
GROUP BY s.supplier_id, s.company_name
HAVING COUNT(p.product_id) > 2
ORDER BY product_count DESC, s.company_name;
```

**Результат виконання:**

![Результат завдання 2.3](images/task_2_3.png)

**Пояснення:** Запит групує товари за постачальником і через `HAVING COUNT(p.product_id) > 2` залишає лише тих, у кого в таблиці `products` більше двох позицій. Умові відповідають 4 постачальники, найбільше товарів має ТОВ "Електроніка Плюс" (6 товарів).

#### 3. Базові підзапити

**Завдання 3.1:** Товари з ціною вище середньої по категорії

```sql
-- Знаходимо товари, ціна яких вища за середню в їхній категорії
SELECT
    p.product_name,
    c.category_name,
    p.unit_price,
    -- Корельований підзапит для виведення середньої ціни категорії
    ROUND((
        SELECT AVG(p2.unit_price)
        FROM products p2
        WHERE p2.category_id = p.category_id
    ), 2) AS category_avg_price
FROM products p
INNER JOIN categories c ON p.category_id = c.category_id
WHERE p.unit_price > (
    SELECT AVG(p2.unit_price)
    FROM products p2
    WHERE p2.category_id = p.category_id
)
ORDER BY c.category_name, p.unit_price DESC;
```

**Результат виконання:**

![Результат завдання 3.1](images/task_3_1.png)

**Пояснення:** Корельований підзапит у `WHERE` для кожного товару `p` рахує середню ціну в його категорії `p.category_id` і порівнює з нею `p.unit_price`. Так само в `SELECT` виводиться ця середня ціна, щоб було зручно перевірити результат.

**Завдання 3.2:** Клієнти з замовленнями у 2024 році

```sql
-- Варіант із підзапитом IN
SELECT
    c.customer_id,
    c.contact_name,
    c.customer_type,
    c.email
FROM customers c
WHERE c.customer_id IN (
    SELECT o.customer_id
    FROM orders o
    WHERE o.order_date >= '2024-01-01'
      AND o.order_date < '2025-01-01'
)
ORDER BY c.contact_name;
```

**Результат виконання (IN):**

![Результат завдання 3.2 IN](images/task_3_2_in.png)

```sql
-- Варіант із підзапитом EXISTS
SELECT
    c.customer_id,
    c.contact_name,
    c.customer_type
FROM customers c
WHERE EXISTS (
    SELECT 1
    FROM orders o
    WHERE o.customer_id = c.customer_id
      AND o.order_date >= '2024-01-01'
      AND o.order_date < '2025-01-01'
)
ORDER BY c.contact_name;
```

**Результат виконання (EXISTS):**

![Результат завдання 3.2 EXISTS](images/task_3_2_exists.png)

**Пояснення:** Обидва запити повертають той самий список клієнтів, які робили замовлення у 2024 році. Варіант із `EXISTS` перевіряє наявність хоча б одного відповідного рядка в `orders` і зупиняє пошук після першого збігу.

**Завдання 3.3:** Товари з загальною кількістю продажів

```sql
-- Додаємо кількість проданих одиниць і суму продажів через підзапити в SELECT
SELECT
    p.product_name,
    p.unit_price,
    COALESCE((
        SELECT SUM(oi.quantity)
        FROM order_items oi
        WHERE oi.product_id = p.product_id
    ), 0) AS total_sold_qty,
    COALESCE((
        SELECT ROUND(SUM(oi.quantity * oi.unit_price * (1 - oi.discount)), 2)
        FROM order_items oi
        WHERE oi.product_id = p.product_id
    ), 0) AS total_revenue
FROM products p
ORDER BY total_sold_qty DESC, p.product_name;
```

**Результат виконання:**

![Результат завдання 3.3](images/task_3_3.png)

**Пояснення:** Підзапити в `SELECT` обчислюють сумарну кількість продажів і виторг для кожного товару з таблиці `order_items`. Функція `COALESCE` замінює `NULL` на 0 для товарів, які ще не замовляли. Найбільше одиниць продано у iPad Air M2 (19 шт.), а найбільший виторг приніс MacBook Air M2 (572687.55).

### Рівень 2

#### 4. Складні з'єднання

**Завдання 4.1:** RIGHT JOIN та FULL OUTER JOIN - аналіз категорій та товарів

```sql
-- RIGHT JOIN залишає всі категорії з правої таблиці, навіть без товарів
SELECT
    c.category_name,
    COUNT(p.product_id) AS products_count,
    COALESCE(ROUND(AVG(p.unit_price), 2), 0) AS avg_price
FROM products p
RIGHT JOIN categories c ON p.category_id = c.category_id
GROUP BY c.category_id, c.category_name
ORDER BY products_count DESC, c.category_name;
```

**Результат виконання (RIGHT JOIN):**

![Результат завдання 4.1 RIGHT JOIN](images/task_4_1_right.png)

```sql
-- FULL OUTER JOIN показує всі категорії та всі товари
SELECT
    c.category_name,
    p.product_name,
    p.unit_price
FROM categories c
FULL OUTER JOIN products p ON c.category_id = p.category_id
ORDER BY c.category_name, p.product_name;
```

**Результат виконання (FULL OUTER JOIN):**

![Результат завдання 4.1 FULL OUTER JOIN](images/task_4_1_full.png)

**Пояснення:** `RIGHT JOIN` показує всі категорії з таблиці `categories`, включно з порожніми, де `products_count` дорівнює 0. `FULL OUTER JOIN` об'єднує всі записи з обох таблиць, тому в результаті зберігаються і категорії без товарів, і потенційні товари без категорії.

**Завдання 4.2:** Self-join - співробітники та керівники

```sql
-- З'єднуємо таблицю employees саму з собою для пошуку керівника кожного співробітника
SELECT
    e1.first_name || ' ' || e1.last_name AS employee,
    e1.title AS employee_title,
    COALESCE(e2.first_name || ' ' || e2.last_name, 'Топ-менеджмент (без керівника)') AS manager,
    e2.title AS manager_title
FROM employees e1
LEFT JOIN employees e2 ON e1.reports_to = e2.employee_id
ORDER BY manager, employee;
```

**Результат виконання:**

![Результат завдання 4.2](images/task_4_2.png)

**Пояснення:** Таблиця `employees` використовується двічі під псевдонімами `e1` (співробітник) та `e2` (керівник). Завдяки `LEFT JOIN` у таблиці залишився і генеральний директор Олександр Петренко, у якого поле `reports_to` має значення `NULL`.

**Завдання 4.3:** Умовне з'єднання (з додатковими умовами в ON)

```sql
-- Фільтруємо доставлені замовлення 2024 року прямо в умові ON
SELECT
    c.contact_name,
    c.customer_type,
    COUNT(o.order_id) AS orders_2024_delivered,
    COALESCE(SUM(o.freight), 0) AS total_freight_2024
FROM customers c
LEFT JOIN orders o
    ON c.customer_id = o.customer_id
   AND o.order_date >= '2024-01-01'
   AND o.order_status = 'delivered'
GROUP BY c.customer_id, c.contact_name, c.customer_type
ORDER BY orders_2024_delivered DESC, c.contact_name;
```

**Результат виконання:**

![Результат завдання 4.3](images/task_4_3.png)

**Пояснення:** Умови по даті та статусу замовлення додано в `ON`, а не в `WHERE`. Завдяки цьому `LEFT JOIN` не відкидає клієнтів без доставлених замовлень за 2024 рік, а просто показує для них 0.

#### 5. Віконні функції

**Завдання 5.1:** Ранжування товарів за ціною в категоріях

```sql
-- Ранжуємо товари за спаданням ціни окремо в кожній категорії
SELECT
    c.category_name,
    p.product_name,
    p.unit_price,
    RANK() OVER (PARTITION BY c.category_name ORDER BY p.unit_price DESC) AS price_rank,
    DENSE_RANK() OVER (PARTITION BY c.category_name ORDER BY p.unit_price DESC) AS price_dense_rank,
    ROW_NUMBER() OVER (PARTITION BY c.category_name ORDER BY p.unit_price DESC, p.product_name) AS row_num
FROM products p
INNER JOIN categories c ON p.category_id = c.category_id
ORDER BY c.category_name, p.unit_price DESC;
```

**Результат виконання:**

![Результат завдання 5.1](images/task_5_1.jpg)

**Пояснення:** `PARTITION BY c.category_name` розбиває товари по категоріях без схлопування рядків. `ROW_NUMBER()` нумерує рядки послідовно, `RANK()` при однакових цінах робить пропуск у ранзі, а `DENSE_RANK()` продовжує нумерацію без пропусків.

**Завдання 5.2:** Порівняння замовлень з попередніми датами

```sql
-- Для кожного замовлення знаходимо дату попереднього і наступного замовлення клієнта
SELECT
    c.contact_name,
    o.order_id,
    o.order_date,
    o.freight,
    LAG(o.order_date) OVER (PARTITION BY o.customer_id ORDER BY o.order_date, o.order_id) AS prev_order_date,
    LEAD(o.order_date) OVER (PARTITION BY o.customer_id ORDER BY o.order_date, o.order_id) AS next_order_date,
    -- Кількість днів між поточним і попереднім замовленням
    o.order_date - LAG(o.order_date) OVER (PARTITION BY o.customer_id ORDER BY o.order_date, o.order_id) AS days_since_prev
FROM orders o
INNER JOIN customers c ON o.customer_id = c.customer_id
ORDER BY c.contact_name, o.order_date;
```

**Результат виконання:**

![Результат завдання 5.2](images/task_5_2.jpg)

**Пояснення:** Функції `LAG()` і `LEAD()` із `PARTITION BY o.customer_id` дозволяють отримати сусідні дати замовлень того ж клієнта. Різниця дат показує інтервал у днях між покупками (наприклад, 172 дні у Білоуса Дмитра та 79 днів у Кравченка Максима).

### Рівень 3

#### 6. Матеріалізовані представлення та рекурсивні запити

**Завдання 6.1:** Матеріалізоване представлення для аналізу продажів

```sql
-- Створюємо матеріалізоване представлення для щомісячної аналітики продажів
DROP MATERIALIZED VIEW IF EXISTS mv_monthly_sales;

CREATE MATERIALIZED VIEW mv_monthly_sales AS
SELECT
    EXTRACT(YEAR FROM o.order_date)::INT AS year,
    EXTRACT(MONTH FROM o.order_date)::INT AS month,
    c.category_name,
    r.region_name,
    ROUND(SUM(oi.quantity * oi.unit_price * (1 - oi.discount)), 2) AS total_revenue,
    COUNT(DISTINCT o.order_id) AS orders_count,
    ROUND(AVG(oi.quantity * oi.unit_price * (1 - oi.discount)), 2) AS avg_order_value
FROM orders o
INNER JOIN order_items oi ON o.order_id = oi.order_id
INNER JOIN products p ON oi.product_id = p.product_id
INNER JOIN categories c ON p.category_id = c.category_id
INNER JOIN customers cu ON o.customer_id = cu.customer_id
LEFT JOIN regions r ON cu.region_id = r.region_id
WHERE o.order_status = 'delivered'
GROUP BY year, month, c.category_name, r.region_name;

-- Додаємо індекс для швидкої вибірки за роком і місяцем
CREATE INDEX idx_mv_monthly_sales_date ON mv_monthly_sales(year, month);

SELECT * FROM mv_monthly_sales
ORDER BY year DESC, month DESC, total_revenue DESC;
```

**Результат виконання:**

![Результат завдання 6.1](images/task_6_1.jpg)

**Пояснення:** Матеріалізоване представлення зберігає готовий результат запиту фізично на диску, а не перераховує 6 таблиць при кожному зверненні. На нього також можна навісити власний індекс (`idx_mv_monthly_sales_date`), а оновлювати дані за потреби командою `REFRESH MATERIALIZED VIEW mv_monthly_sales;`.

**Завдання 6.2:** Рекурсивний запит для ієрархії співробітників

```sql
-- Будуємо дерево підпорядкування співробітників за допомогою WITH RECURSIVE
WITH RECURSIVE employee_hierarchy AS (
    -- Базовий випадок: керівник верхнього рівня
    SELECT
        employee_id,
        first_name,
        last_name,
        title,
        reports_to,
        0 AS level,
        CAST(last_name || ' ' || first_name AS VARCHAR(1000)) AS hierarchy_path
    FROM employees
    WHERE reports_to IS NULL

    UNION ALL

    -- Рекурсивна частина: приєднуємо підлеглих наступного рівня
    SELECT
        e.employee_id,
        e.first_name,
        e.last_name,
        e.title,
        e.reports_to,
        eh.level + 1,
        CAST(eh.hierarchy_path || ' -> ' || e.last_name || ' ' || e.first_name AS VARCHAR(1000))
    FROM employees e
    INNER JOIN employee_hierarchy eh ON e.reports_to = eh.employee_id
    WHERE eh.level < 10
)
SELECT employee_id, first_name, last_name, title, level, hierarchy_path
FROM employee_hierarchy
ORDER BY hierarchy_path;
```

**Результат виконання:**

![Результат завдання 6.2](images/task_6_2.jpg)

**Пояснення:** Рекурсивний CTE починається з генерального директора (`reports_to IS NULL`, `level = 0`), а потім покроково додає всіх його підлеглих через `UNION ALL`. Поле `hierarchy_path` формує повний ланцюжок підпорядкування, а умова `eh.level < 10` захищає від зациклення.

**Завдання 6.3:** Збережена функція для параметризованої аналітики

```sql
-- Створюємо функцію для отримання продажів за період і опціонально за категорією
CREATE OR REPLACE FUNCTION get_sales_by_period(
    p_start_date DATE,
    p_end_date DATE,
    p_category_id INT DEFAULT NULL
)
RETURNS TABLE (
    category_name VARCHAR,
    orders_count BIGINT,
    items_sold BIGINT,
    total_revenue NUMERIC
)
LANGUAGE plpgsql
AS $$
BEGIN
    RETURN QUERY
    SELECT
        c.category_name::VARCHAR,
        COUNT(DISTINCT o.order_id) AS orders_count,
        SUM(oi.quantity)::BIGINT AS items_sold,
        ROUND(SUM(oi.quantity * oi.unit_price * (1 - oi.discount)), 2) AS total_revenue
    FROM orders o
    INNER JOIN order_items oi ON o.order_id = oi.order_id
    INNER JOIN products p ON oi.product_id = p.product_id
    INNER JOIN categories c ON p.category_id = c.category_id
    WHERE o.order_date BETWEEN p_start_date AND p_end_date
      AND (p_category_id IS NULL OR c.category_id = p_category_id)
    GROUP BY c.category_id, c.category_name
    ORDER BY total_revenue DESC;
END;
$$;

-- Викликаємо функцію за весь 2024 рік по всіх категоріях
SELECT * FROM get_sales_by_period('2024-01-01', '2024-12-31', NULL);
```

**Результат виконання:**

![Результат завдання 6.3](images/task_6_3.png)

**Пояснення:** Функція `get_sales_by_period` приймає діапазон дат і необов'язковий `p_category_id`. Якщо категорію не передано (`NULL`), запит повертає зведення по всіх категоріях, що зручно для повторного використання аналітичного запиту.

## Аналіз продуктивності

### Дослідження планів виконання

**Найповільніший запит:**

```sql
-- Перевіряємо план виконання запиту з 5 таблиць
EXPLAIN (ANALYZE, BUFFERS)
SELECT
    o.order_id,
    o.order_date,
    c.contact_name AS customer_name,
    p.product_name,
    cat.category_name,
    oi.quantity,
    oi.unit_price,
    oi.discount,
    ROUND(oi.quantity * oi.unit_price * (1 - oi.discount), 2) AS line_total
FROM orders o
INNER JOIN customers c ON o.customer_id = c.customer_id
INNER JOIN order_items oi ON o.order_id = oi.order_id
INNER JOIN products p ON oi.product_id = p.product_id
INNER JOIN categories cat ON p.category_id = cat.category_id
WHERE o.order_date >= '2024-01-01'
ORDER BY o.order_date DESC, o.order_id;
```

**План виконання (EXPLAIN ANALYZE):**

![План виконання частина 1](images/explain_1.png)
![План виконання частина 2](images/explain_2.png)
![План виконання частина 3](images/explain_3.png)
![План виконання частина 4](images/explain_4.png)

Основні показники з виводу `EXPLAIN (ANALYZE, BUFFERS)`:
- `Sort (cost=16.94..16.98 rows=15 width=526) (actual time=0.372..0.378)`
- Використовуються `Seq Scan` на `orders`, `order_items`, `customers`, `products`, кілька `Hash Join`, а також `Index Scan using categories_pkey` на `categories`.
- `Planning Time: 1.566 ms`
- `Execution Time: 0.547 ms`

**Запропоновані оптимізації:**
1. Додати складені індекси на поля, за якими йде з'єднання і фільтрація (`orders(customer_id, order_date)` та `order_items(order_id, product_id)`), щоб на більших таблицях PostgreSQL уникав повного сканування (`Seq Scan`).
2. Для регулярних звітів по продажах використовувати матеріалізоване представлення `mv_monthly_sales` замість повторного з'єднання 5-6 таблиць.
3. Фільтрувати дату через порівняння діапазону (`o.order_date >= '2024-01-01'`), а не через функції над стовпцем, щоб планувальник міг застосувати індекс по `order_date`.

### Створені індекси

![Створені індекси](images/indexes.jpg)

**Індекс 1:**
```sql
-- Складений індекс для з'єднання клієнтів із замовленнями та фільтрації за датою
CREATE INDEX IF NOT EXISTS idx_orders_customer_date ON orders(customer_id, order_date);
```
**Обґрунтування:** Прискорює пошук замовлень конкретного клієнта за певний період і сортування за датою.

**Індекс 2:**
```sql
-- Складений індекс для швидкого з'єднання позицій замовлення з товарами та замовленнями
CREATE INDEX IF NOT EXISTS idx_order_items_order_product ON order_items(order_id, product_id);
```
**Обґрунтування:** Прискорює `JOIN` між `orders`, `order_items` і `products`, а також підзапити по `product_id`.

**Індекс 3:**
```sql
-- Складений індекс для сортування і пошуку товарів за ціною в межах категорії
CREATE INDEX IF NOT EXISTS idx_products_category_price ON products(category_id, unit_price);
```
**Обґрунтування:** Корисний для запитів із групуванням, фільтрацією та ранжуванням товарів за ціною в кожній категорії.

## Порівняльний аналіз

### Ефективність різних підходів

**Завдання:** Знайти топ-5 найдорожчих товарів у кожній категорії

**Підхід 1: Віконні функції**
```sql
-- Ранжуємо товари в межах категорії за ціною і беремо перші 5
EXPLAIN ANALYZE
SELECT category_name, product_name, unit_price, price_rank
FROM (
    SELECT
        c.category_name,
        p.product_name,
        p.unit_price,
        ROW_NUMBER() OVER (PARTITION BY p.category_id ORDER BY p.unit_price DESC) AS price_rank
    FROM products p
    INNER JOIN categories c ON p.category_id = c.category_id
) ranked
WHERE price_rank <= 5
ORDER BY category_name, price_rank;
```

![План виконання - віконні функції 1](images/compare_window_1.png)
![План виконання - віконні функції 2](images/compare_window_2.png)

**Підхід 2: Корельований підзапит**
```sql
-- Залишаємо товари, дорожче за які в тій самій категорії менше 5 позицій
EXPLAIN ANALYZE
SELECT
    c.category_name,
    p1.product_name,
    p1.unit_price
FROM products p1
INNER JOIN categories c ON p1.category_id = c.category_id
WHERE (
    SELECT COUNT(*)
    FROM products p2
    WHERE p2.category_id = p1.category_id
      AND p2.unit_price > p1.unit_price
) < 5
ORDER BY c.category_name, p1.unit_price DESC;
```

![План виконання - корельований підзапит](images/compare_subquery.png)

**Час виконання:**
- Віконні функції: `Execution Time: 5.871 ms` (`Planning Time: 4.233 ms`, оцінена вартість `cost=15.51..15.57`)
- Корельований підзапит: `Execution Time: 0.521 ms` (`Planning Time: 1.718 ms`, оцінена вартість `cost=46.24..46.26`)

**Висновок:** На маленькій навчальній таблиці з 25 товарів корельований підзапит виконався швидше за фактичним часом, бо всі рядки легко читаються з пам'яті, а віконна функція додатково витратила час на сортування і `WindowAgg`. Водночас за оцінкою планувальника (`cost=15.57` проти `46.26`) віконні функції дешевші майже втричі, оскільки читають таблицю один раз, а корельований підзапит запускає `SubPlan 1` із повторним `Seq Scan` для кожного рядка. На великих таблицях віконні функції будуть працювати помітно швидше.

## Висновки

**Самооцінка**: 5

**Обгрунтування**: Виконано всі завдання трьох рівнів складності на навчальній базі `technomart` у Supabase: з'єднання таблиць (`INNER`, `LEFT`, `RIGHT`, `FULL OUTER`, `Self-join`, умовний `ON`), агрегації з `GROUP BY` і `HAVING`, підзапити (`WHERE`, `IN`, `EXISTS`, `SELECT`), віконні функції (`RANK`, `DENSE_RANK`, `ROW_NUMBER`, `LAG`, `LEAD`), матеріалізоване представлення, рекурсивний CTE та збережену функцію. Також проведено аналіз планів виконання через `EXPLAIN ANALYZE`, створено індекси та порівняно два підходи до вибірки топ-5 товарів по категоріях.
