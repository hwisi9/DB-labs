# Лабораторна робота 2. Створення складних SQL запитів

## Загальна інформація

**Здобувач освіти:** Гапяк Марк  
**Група:** ІПЗ-32  
**Обраний рівень складності:** 3

---

## Виконання завдань

### Рівень 1

#### 1. З'єднання таблиць

**Завдання 1.1:** INNER JOIN - список товарів з категоріями та постачальниками

```sql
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

![](screenshots/screenshot1.jpg)

**Пояснення:** Запит з'єднує таблиці `products`, `categories` та `suppliers` через `INNER JOIN` за зовнішніми ключами `category_id` та `supplier_id`. До результату потрапляють лише ті товари, для яких існують відповідні записи в обох довідникових таблицях. Дані відсортовано за назвою категорії та назвою товару.

---

**Завдання 1.2:** LEFT JOIN - клієнти з кількістю замовлень

```sql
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

![](screenshots/screenshot2.png)

**Пояснення:** На відміну від `INNER JOIN`, який повернув би лише тих клієнтів, що вже мають хоча б одне замовлення та вказаний регіон, `LEFT JOIN` гарантує збереження **усіх** рядків із лівої таблиці `customers`. Якщо клієнт не робив замовлень, поля з таблиці `orders` заповнюються значенням `NULL`, а функція `COUNT(o.order_id)` коректно повертає `0` (оскільки `COUNT(column)` ігнорує `NULL`). У результаті видно, що найбільше замовлень (3) має Петров Іван Миколайович із м. Київ, а решта клієнтів у верхній частині списку мають по 2 замовлення.

---

**Завдання 1.3:** Множинне з'єднання - детальна інформація про замовлення

```sql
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
ORDER BY o.order_date DESC, o.order_id;
```

**Результат виконання:**

![](screenshots/screenshot3.jpg)

**Аналіз складності:** Запит середньої складності, оскільки об'єднує 5 нормалізованих таблиць ланцюжком «від факту до довідників»: спочатку таблиця замовлень `orders` з'єднується з клієнтами `customers`, далі з деталями позицій `order_items` (зв'язок один-до-багатьох), після чого для кожної позиції підтягуються дані товару `products` і його категорія `categories`. Така послідовність є логічною та оптимальною, адже з'єднання відбуваються за первинними й зовнішніми ключами, а фінальна сума позиції (`line_total`) обчислюється вже на рівні об'єднаних рядків із урахуванням знижки.

---

#### 2. Агрегатні функції

**Завдання 2.1:** Статистика товарів за категоріями

```sql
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

![](screenshots/screenshot4.png)

**Пояснення:** Використано `LEFT JOIN`, щоб показати всі категорії, включно з порожніми («Розумний дім», «Спортивні технології», «Фото та відео», де `product_count = 0`, а `avg_price`, `min_price`, `max_price` дорівнюють `NULL`). Найбільше товарів представлено в категоріях «Ноутбуки та комп'ютери» та «Смартфони та телефони» (по 5 позицій), а найвища середня ціна — у категорії «Телевізори та аудіо» (46 749,00 грн).

---

**Завдання 2.2:** Продажі за регіонами з використанням HAVING

```sql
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

![](screenshots/screenshot5.png)

**Пояснення:** Запит агрегує кількість унікальних замовлень, загальну кількість проданих одиниць та сумарний виторг з урахуванням знижок у розрізі регіонів. Оператор `HAVING` фільтрує вже згруповані дані, залишаючи лише регіони з виторгом понад 50 000 грн. Лідерами за обсягом продажів є Дніпропетровська область (894 191,64 грн) та м. Київ (889 560,66 грн).

---

**Завдання 2.3:** Постачальники з кількістю товарів більше 2

```sql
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

![](screenshots/screenshot6.png)

**Пояснення:** Запит групує товари за постачальниками та відбирає за допомогою `HAVING COUNT(p.product_id) > 2` лише тих, хто постачає понад 2 позиції. Умові відповідають 4 постачальники на чолі з ТОВ «Електроніка Плюс» (6 товарів).

---

#### 3. Базові підзапити

**Завдання 3.1:** Товари з ціною вище середньої по категорії

```sql
SELECT
    p.product_name,
    c.category_name,
    p.unit_price,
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

![](screenshots/screenshot7.png)

**Пояснення:** Корельований підзапит у `WHERE` та `SELECT` обчислює середню ціну товарів саме в тій категорії, до якої належить поточний рядок `p`. У результат потрапили товари преміального сегмента кожної категорії (наприклад, Apple AirPods Pro 2 за 8999 грн при середній ціні 4565,67 грн або Dell XPS 13 Plus за 52999 грн при середній 43999 грн).

---

**Завдання 3.2:** Клієнти з замовленнями у 2024 році (`IN` та `EXISTS`)

*Варіант 1 — оператор `IN`:*

```sql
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

![](screenshots/screenshot8.png)

*Варіант 2 — оператор `EXISTS`:*

```sql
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

![](screenshots/screenshot9.png)

**Пояснення:** Обидва запити повертають однаковий набір клієнтів, що робили замовлення у 2024 році. Варіант із `EXISTS` зупиняє пошук у таблиці `orders` на першому знайденому збігу та безпечніше працює при наявності `NULL` значень, тому на великих обсягах даних зазвичай ефективніший за `IN`.

---

**Завдання 3.3:** Товари з загальною кількістю продажів (підзапит у `SELECT`)

```sql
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

![](screenshots/screenshot10.png)

**Пояснення:** Скалярні корельовані підзапити у блоці `SELECT` додають до кожного товару обчислювальні поля — кількість проданих одиниць і загальний виторг із урахуванням знижки. Функція `COALESCE(..., 0)` замінює `NULL` на `0` для товарів, які ще жодного разу не продавалися. Лідером за кількістю продажів став iPad Air M2 (19 шт.), а за виторгом — MacBook Air M2 (572 687,55 грн).

---

### Рівень 2

#### 4. Складні з'єднання

**Завдання 4.1:** RIGHT JOIN та FULL OUTER JOIN - аналіз категорій та товарів

*Запит з `RIGHT JOIN`:*

```sql
SELECT
    c.category_name,
    COUNT(p.product_id) AS products_count,
    COALESCE(ROUND(AVG(p.unit_price), 2), 0) AS avg_price
FROM products p
RIGHT JOIN categories c ON p.category_id = c.category_id
GROUP BY c.category_id, c.category_name
ORDER BY products_count DESC, c.category_name;
```

**Результат виконання:**

![](screenshots/screenshot11.png)

*Запит з `FULL OUTER JOIN`:*

```sql
SELECT
    c.category_name,
    p.product_name,
    p.unit_price
FROM categories c
FULL OUTER JOIN products p ON c.category_id = p.category_id
ORDER BY c.category_name, p.product_name;
```

**Результат виконання:**

![](screenshots/screenshot12.png)

**Пояснення:** `RIGHT JOIN` гарантує виведення всіх записів із правої таблиці (`categories`), навіть якщо в категорії («Розумний дім», «Спортивні технології», «Фото та відео») немає жодного товару. `FULL OUTER JOIN` об'єднує всі рядки з обох таблиць: у результаті присутні як усі товари з їхніми категоріями, так і категорії без товарів (та потенційно товари без категорії, якби такі існували).

---

**Завдання 4.2:** Self-join - співробітники та керівники

```sql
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

![](screenshots/screenshot13.png)

**Пояснення:** Таблиця `employees` з'єднана сама з собою через псевдоніми `e1` (підлеглий) та `e2` (керівник) за умовою `e1.reports_to = e2.employee_id`. Використання `LEFT JOIN` дозволяє не загубити генерального директора Олександра Петренка, у якого `reports_to IS NULL`.

---

**Завдання 4.3:** Умовне з'єднання (з додатковими умовами в `ON`)

```sql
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

![](screenshots/screenshot14.png)

**Пояснення:** Фільтрація замовлень за датою (`>= '2024-01-01'`) та статусом (`'delivered'`) винесена безпосередньо в умову `ON` лівого з'єднання. Завдяки цьому в результаті зберігаються всі клієнти (навіть якби хтось із них не мав доставлених замовлень у 2024 році, він би отримав `0`), тоді як перенесення цих умов у `WHERE` перетворило б `LEFT JOIN` на фактичний `INNER JOIN`.

---

#### 5. Віконні функції

**Завдання 5.1:** Ранжування товарів за ціною в категоріях

```sql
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

![](screenshots/screenshot15.jpg)

**Пояснення:** Віконні функції з `PARTITION BY c.category_name` виконують незалежне ранжування товарів усередині кожної категорії без схлопування рядків. `ROW_NUMBER()` дає унікальну нумерацію, `RANK()` залишає пропуски при однакових цінах, а `DENSE_RANK()` формує щільну послідовність рангів без пропусків.

---

**Завдання 5.2:** Порівняння замовлень з попередніми датами (`LAG`, `LEAD`)

```sql
SELECT
    c.contact_name,
    o.order_id,
    o.order_date,
    o.freight,
    LAG(o.order_date) OVER (PARTITION BY o.customer_id ORDER BY o.order_date, o.order_id) AS prev_order_date,
    LEAD(o.order_date) OVER (PARTITION BY o.customer_id ORDER BY o.order_date, o.order_id) AS next_order_date,
    o.order_date - LAG(o.order_date) OVER (PARTITION BY o.customer_id ORDER BY o.order_date, o.order_id) AS days_since_prev
FROM orders o
INNER JOIN customers c ON o.customer_id = c.customer_id
ORDER BY c.contact_name, o.order_date;
```

**Результат виконання:**

![](screenshots/screenshot16.jpg)

**Пояснення:** За допомогою `PARTITION BY o.customer_id` вікно будується окремо для кожного клієнта. Функція `LAG()` повертає дату попереднього замовлення цього клієнта, `LEAD()` — наступного, а різниця `o.order_date - LAG(...)` показує інтервал у днях між повторними покупками (наприклад, між замовленнями Білоуса Дмитра Сергійовича минуло 172 дні, а у Кравченка Максима — 79 днів).

---

### Рівень 3

#### 6. Матеріалізовані представлення, рекурсивні запити та параметризована аналітика

**Завдання 6.1:** Матеріалізоване представлення для аналізу продажів

```sql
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

CREATE INDEX idx_mv_monthly_sales_date ON mv_monthly_sales(year, month);

SELECT * FROM mv_monthly_sales
ORDER BY year DESC, month DESC, total_revenue DESC;
```

**Результат виконання:**

![](screenshots/screenshot17.jpg)

**Пояснення:** На відміну від звичайного `VIEW`, який щоразу перераховує всі `JOIN` та агрегації «на льоту», `MATERIALIZED VIEW` фізично зберігає вже обчислений результат на диску та дозволяє створювати на ньому власні індекси (`idx_mv_monthly_sales_date`). Це багаторазово прискорює аналітичні дашборди й звіти, а дані за потреби оновлюються командою `REFRESH MATERIALIZED VIEW mv_monthly_sales;`.

---

**Завдання 6.2:** Рекурсивний запит для ієрархії співробітників

```sql
WITH RECURSIVE employee_hierarchy AS (
    -- Базовий випадок: топ-менеджери (без керівника)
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

    -- Рекурсивний випадок: підлеглі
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

![](screenshots/screenshot18.jpg)

**Пояснення:** Рекурсивний CTE починається з базового запиту (`reports_to IS NULL` — генеральний директор Петренко Олександр, `level = 0`), після чого ітеративно приєднує підлеглих через `UNION ALL`, збільшуючи `level` і дописуючи шлях підпорядкування `hierarchy_path`. Умова `eh.level < 10` захищає від нескінченної рекурсії.

---

**Завдання 6.3:** Збережена функція для параметризованої аналітики продажів

```sql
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

SELECT * FROM get_sales_by_period('2024-01-01', '2024-12-31', NULL);
```

**Результат виконання:**

![](screenshots/screenshot19.png)

**Пояснення:** Створено збережену функцію `get_sales_by_period` мовою `PL/pgSQL`, яка приймає початкову та кінцеву дати періоду й опціональний ідентифікатор категорії (`p_category_id DEFAULT NULL`). Це дозволяє повторно використовувати складну аналітичну логіку без дублювання SQL-коду.

---

## Аналіз продуктивності

### Дослідження планів виконання

**Найповільніший запит (множинне з'єднання 5 таблиць):**

```sql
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

**План виконання (`EXPLAIN (ANALYZE, BUFFERS)`):**

![](screenshots/screenshot20.png)
![](screenshots/screenshot21.png)
![](screenshots/screenshot22.png)
![](screenshots/screenshot23.png)

**Аналіз плану:**
- `Planning Time: 1.566 ms`, `Execution Time: 0.547 ms`, `Buffers: shared hit=387` (у процесі виконання задіяно 104 буфери з кешу).
- На поточних обсягах даних PostgreSQL обирає `Seq Scan` для `orders`, `order_items`, `customers`, `products` із подальшим `Hash Join` та `Index Scan using categories_pkey` у циклі `Nested Loop`, а наприкінці виконує `Sort (quicksort Memory: 33kB)`.
- При зростанні кількості замовлень і позицій `Seq Scan` на `orders` та `order_items` стане вузьким місцем.

**Запропоновані оптимізації:**
1. Створити складені індекси на зовнішні ключі та поля фільтрації/сортування (`orders(customer_id, order_date)` і `order_items(order_id, product_id)`), щоб уникнути повного сканування при масштабуванні БД.
2. Використовувати матеріалізоване представлення (`mv_monthly_sales`) для регулярних агрегованих звітів замість щоразового з'єднання 5–6 таблиць.
3. Застосовувати ранню фільтрацію за діапазоном дат у `WHERE` (без функцій на кшталт `EXTRACT(YEAR FROM o.order_date) = 2024`), щоб планувальник міг використовувати B-tree індекс по `order_date`.

### Створені індекси

```sql
CREATE INDEX IF NOT EXISTS idx_orders_customer_date ON orders(customer_id, order_date);
CREATE INDEX IF NOT EXISTS idx_order_items_order_product ON order_items(order_id, product_id);
CREATE INDEX IF NOT EXISTS idx_products_category_price ON products(category_id, unit_price);
```

![](screenshots/screenshot24.jpg)

**Індекс 1:** `idx_orders_customer_date ON orders(customer_id, order_date)`  
**Обґрунтування:** Прискорює з'єднання `customers` з `orders` та фільтрацію замовлень конкретного клієнта за датою (наприклад, у `LAG`/`LEAD` та `EXISTS`).

**Індекс 2:** `idx_order_items_order_product ON order_items(order_id, product_id)`  
**Обґрунтування:** Покриває з'єднання позицій замовлення одночасно з таблицею `orders` та `products` у багаторазових `JOIN` і підзапитах.

**Індекс 3:** `idx_products_category_price ON products(category_id, unit_price)`  
**Обґрунтування:** Оптимізує пошук, сортування та ранжування товарів за ціною в межах кожної категорії.

---

## Порівняльний аналіз

### Ефективність різних підходів

**Завдання:** Знайти топ-5 найдорожчих товарів у кожній категорії.

**Підхід 1: Віконні функції**

```sql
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

![](screenshots/screenshot25.png)
![](screenshots/screenshot26.png)

**Підхід 2: Корельований підзапит**

```sql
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

![](screenshots/screenshot27.png)

**Результати з `EXPLAIN ANALYZE`:**
- **Віконні функції:** оцінена вартість `cost=15.51..15.57`, один прохід `WindowAgg` + `Hash Join`, `Planning Time: 4.233 ms`, `Execution Time: 5.871 ms`.
- **Корельований підзапит:** оцінена вартість `cost=46.24..46.26` (майже втричі вища), `SubPlan 1` із повторним `Seq Scan on products p2` для кожного рядка `p1`, `Planning Time: 1.718 ms`, `Execution Time: 0.521 ms`.

**Висновок:** На мінімальному навчальному наборі (25 товарів) корельований підзапит відпрацював швидше за абсолютним часом, оскільки дані повністю вміщуються в одній сторінці пам'яті, а віконна функція витратила додатковий час на ініціалізацію сортування й `WindowAgg`. Проте за оціночною вартістю планувальника (`15.57` проти `46.26`) та алгоритмічною складністю підхід із віконними функціями має складність $O(N \log N)$ (один прохід по таблиці), тоді як корельований підзапит виконується за $O(N^2)$ через `SubPlan` на кожен рядок. При масштабуванні до тисяч товарів віконна функція буде значно швидшою та стабільнішою.

---

## Контрольні запитання

1. **В чому різниця між INNER JOIN та LEFT JOIN? Коли доцільно використовувати кожен з них в контексті навчальної бази даних?**  
   `INNER JOIN` повертає лише ті рядки, для яких знайдено відповідність в обох таблицях (наприклад, товари, що точно мають категорію та постачальника). `LEFT JOIN` повертає всі рядки з лівої таблиці та відповідні з правої, підставляючи `NULL` за відсутності збігів (наприклад, щоб показати всіх клієнтів включно з тими, хто ще не робив замовлень, або всі категорії, навіть порожні).

2. **Чому не можна використовувати WHERE для фільтрації результатів агрегатних функцій? Яка роль HAVING при аналізі продажів товарів?**  
   За логічним порядком виконання SQL-запиту `WHERE` виконується **до** `GROUP BY` і фільтрує окремі рядки, коли агрегати ще не обчислені. `HAVING` виконується **після** `GROUP BY` і фільтрує вже сформовані групи (наприклад, відбір регіонів із сумою продажів понад 50 000 грн або постачальників, у яких понад 2 товари).

3. **Як працюють корельовані підзапити і чим вони відрізняються від звичайних? Наведіть приклад для знаходження товарів з ціною вище середньої по категорії.**  
   Звичайний підзапит виконується один раз незалежно від зовнішнього запиту, а корельований посилається на стовпець зовнішнього запиту й обчислюється для кожного його рядка. Приклад: `SELECT p.product_name, p.unit_price FROM products p WHERE p.unit_price > (SELECT AVG(p2.unit_price) FROM products p2 WHERE p2.category_id = p.category_id);`.

4. **В яких ситуаціях доцільно використовувати віконні функції замість GROUP BY при аналізі замовлень клієнтів?**  
   Коли потрібно виконати агрегацію, ранжування або порівняння із сусідніми рядками (`RANK()`, `LAG()`, `LEAD()`, `SUM() OVER (...)`), але зберегти деталізацію кожного окремого замовлення без схлопування рядків у один підсумковий запис.

5. **Що таке матеріалізовані представлення і які переваги вони дають для аналітичних запитів по продажах у навчальній базі даних?**  
   Матеріалізоване представлення (`MATERIALIZED VIEW`) — це об'єкт БД, який фізично зберігає результат складного запиту на диску, а не лише його SQL-визначення. Воно дозволяє миттєво отримувати важкі агреговані звіти (як `mv_monthly_sales`) без повторних з'єднань 5–6 таблиць і підтримує власні індекси.

6. **Як можна оптимізувати запити з множинними з'єднаннями таблиць orders, order_items, products, customers для покращення продуктивності?**  
   Потрібно індексувати зовнішні ключі та поля фільтрації (`customer_id`, `order_date`, `order_id`, `product_id`), застосовувати фільтри `WHERE` якомога раніше (уникаючи функцій над індексованими стовпцями), не вибирати зайві стовпці через `SELECT *`, аналізувати план через `EXPLAIN (ANALYZE, BUFFERS)` та виносити важкі регулярні агрегації в матеріалізовані представлення.

7. **Яка різниця між RANK() та DENSE_RANK() при ранжуванні товарів за ціною? Наведіть приклад з конкретними даними.**  
   При однакових значеннях обидві функції присвоюють однаковий ранг, але `RANK()` залишає пропуск у нумерації, а `DENSE_RANK()` — ні. Наприклад, для цін `50000, 40000, 40000, 30000`: `RANK()` дасть `1, 2, 2, 4`, а `DENSE_RANK()` — `1, 2, 2, 3`.

---

## Висновки

У ході виконання лабораторної роботи №2 було закріплено практичні навички побудови складних аналітичних SQL-запитів у PostgreSQL (Supabase) на базі даних `technomart`: від базових і множинних з'єднань (`INNER`, `LEFT`, `RIGHT`, `FULL OUTER`, `Self-join`, умовних з'єднань у `ON`) та агрегацій із `GROUP BY` / `HAVING` до корельованих підзапитів, віконних функцій (`RANK`, `DENSE_RANK`, `ROW_NUMBER`, `LAG`, `LEAD`), матеріалізованих представлень, рекурсивних CTE і збереженої функції `PL/pgSQL`. За допомогою `EXPLAIN (ANALYZE, BUFFERS)` досліджено плани виконання та створено складені індекси для оптимізації.

**Самооцінка:** 5

**Обґрунтування:** Повністю виконано всі завдання Рівня 1, Рівня 2 та Рівня 3, проведено аналіз планів виконання й порівняння ефективності віконних функцій із корельованим підзапитом, створено відповідні індекси, додано скріншоти всіх результатів та підготовлено відповіді на контрольні запитання.
