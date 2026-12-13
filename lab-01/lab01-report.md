# Лабораторна робота 1. Робота з СУБД PostgreSQL та основи SQL

## Загальна інформація

**Здобувач освіти:** Гапяк Марк
**Група:** ІПЗ-32
**Обраний рівень складності:** 3

---

## Мета роботи

Ознайомитися з основами роботи з реляційними базами даних, підключитися до хмарної СУБД PostgreSQL у Supabase, дослідити структуру навчальної бази даних та виконати базові й аналітичні SQL-запити на вибірку даних.

---

## Підготовка середовища

1. Зареєструвався на supabase.com.
2. Створив новий проєкт PostgreSQL і зберіг пароль бази даних.
3. Імпортував файл `technomart.sql` через SQL Editor.
4. Перевірив створення таблиць у Table Editor.

![](screenshots/screenshot1.png)

Після імпорту файлу `technomart.sql` у схемі `public` з'явилися всі основні таблиці (`categories`, `customers`, `employees`, `order_items`, `orders`, `products`, `regions`, `suppliers`) та кілька подань (views) для звітів.

### Структура бази даних

Запит для перегляду всіх таблиць і їхніх стовпців:

```sql
SELECT
    table_name,
    STRING_AGG(column_name, ', ' ORDER BY ordinal_position) AS columns
FROM information_schema.columns
WHERE table_schema = 'public'
GROUP BY table_name
ORDER BY table_name;
```

![](screenshots/screenshot2.png)

Перша частина результату запиту до `information_schema.columns`: видно таблиці `categories`, `customers`, `employees` та подання `customer_orders_summary`, `employee_performance`, `monthly_sales_report` разом зі списком їхніх полів.

![](screenshots/screenshot3.png)

Друга частина результату: показані поля таблиць `order_items` (`order_item_id`, `order_id`, `product_id`, `unit_price`, `quantity`, `discount`), `orders` (`order_id`, `customer_id`, `employee_id`, `order_date`, `required_date`, `shipped_date`, `order_status` тощо) та подання `product_sales_summary`. Це дало змогу перевірити точні назви стовпців перед виконанням завдань.

---

# Рівень 1

## 1. Основні SELECT запити

### 1.1 Отримати всі записи з таблиці `customers`

```sql
SELECT *
FROM customers;
```

![](screenshots/screenshot4.png)

Запит із символом `*` вивів усі стовпці й записи з таблиці `customers`. У результаті видно і фізичних осіб (у них поля `company_name` та `contact_title` мають значення `NULL`), і компанії (ТОВ "Офіс Технології", ТОВ "Медіа Продакшн") з їхніми адресами та контактами.

### 1.2 Назви товарів і їхні ціни

```sql
SELECT
    product_name,
    unit_price
FROM products;
```

![](screenshots/screenshot5.png)

Перша частина списку товарів і цін із таблиці `products`. Замість усіх полів вибрано лише `product_name` і `unit_price`. На цьому скріншоті видно смартфони (від Xiaomi Redmi Note 13 Pro за 12 999 грн до iPhone 15 за 29 999 грн), ноутбуки (MacBook Air M2, Dell XPS 13 Plus, ASUS ROG Strix, Lenovo ThinkPad, HP Pavilion) і частину телевізорів.

![](screenshots/screenshot6.png)

Продовження списку товарів і цін: побутова техніка (холодильник Samsung, пральна машина LG, мікрохвильова піч Panasonic), планшети (iPad Air M2, Samsung Galaxy Tab S9+), аксесуари та ігрові консолі (PlayStation 5, Xbox Series X, Nintendo Switch OLED). Усього в таблиці 25 позицій.

### 1.3 Контактні дані всіх співробітників

```sql
SELECT
    first_name,
    last_name,
    phone,
    email
FROM employees;
```

![](screenshots/screenshot7.png)

Отримано список усіх 8 співробітників компанії з іменем, прізвищем, номером телефону та робочою поштою на домені `@technomart.ua`.

## 2. Прості умови WHERE

### 2.1 Клієнти з міста Київ

```sql
SELECT *
FROM customers
WHERE city = 'Київ';
```

![](screenshots/screenshot8.png)

Фільтр `city = 'Київ'` повернув 4 клієнтів зі столиці: одного приватного покупця (`individual` - Петров Іван Миколайович) і три компанії (`company` - ТОВ "Бізнес Сістемс", ТОВ "Медіа Продакшн" та ПАТ "Фінанс Груп").

### 2.2 Товари, які коштують більше 25000 грн

```sql
SELECT
    product_name,
    unit_price
FROM products
WHERE unit_price > 25000;
```

![](screenshots/screenshot9.png)

За умовою `unit_price > 25000` знайдено 13 товарів. До списку увійшли дорожчі смартфони (iPhone 15, Samsung Galaxy S24), ноутбуки (MacBook Air M2, Dell XPS 13, ASUS ROG, Lenovo ThinkPad, HP Pavilion), телевізори, планшет Samsung Galaxy Tab S9+ і холодильник Samsung.

### 2.3 Замовлення зі статусом 'delivered'

```sql
SELECT *
FROM orders
WHERE order_status = 'delivered';
```

![](screenshots/screenshot10.jpg)

Перша частина вибірки доставлених замовлень (`order_status = 'delivered'`, `order_id` з 1 по 13). Видно дати оформлення і відправки, служби доставки (Нова Пошта, УкрПошта, Делівері, САТ), вартість перевезення (`freight`) і дані отримувачів.

![](screenshots/screenshot11.jpg)

Друга частина вибірки доставлених замовлень (`order_id` з 14 по 26 за квітень-липень 2024 року). Усього в базі 26 замовлень зі статусом `delivered`.

### 2.4 Співробітники відділу продажів

```sql
SELECT
    first_name,
    last_name,
    title
FROM employees
WHERE title ILIKE '%продаж%';
```

![](screenshots/screenshot12.png)

Пошук за шаблоном `ILIKE '%продаж%'` (без урахування регістру) знайшов 3 співробітників на посаді "Менеджер з продажу": Марію Коваленко, Андрія Мельника та Наталію Гриценко.

## 3. Базове сортування ORDER BY

### 3.1 Товари за зростанням ціни

```sql
SELECT
    product_name,
    unit_price
FROM products
ORDER BY unit_price ASC;
```

![](screenshots/screenshot13.png)

Перша частина списку товарів, відсортованих від найдешевшого до найдорожчого (`ORDER BY unit_price ASC`). На початку йдуть зарядний кабель USB-C 2м (699.00 грн) та клавіатура Logitech MX Keys (3999.00 грн), далі мікрохвильова піч, навушники, консолі та смартфони до 27 999.00 грн.

![](screenshots/screenshot14.png)

Друга частина відсортованого списку (від 27 999.00 грн і вище). Завершують таблицю найдорожчі телевізори: Sony Bravia XR A80L 55" OLED (58 999.00 грн) і LG OLED C3 65" 4K Smart TV (62 999.00 грн).

### 3.2 Клієнти в алфавітному порядку за іменем контактної особи

```sql
SELECT
    contact_name,
    city,
    phone
FROM customers
ORDER BY contact_name ASC;
```

![](screenshots/screenshot15.png)

Сортування за `contact_name ASC` вишикувало клієнтів за українським алфавітом, починаючи з Білоуса Дмитра Сергійовича (Дніпро) та Бойко Світлани Петрівни (Одеса). У такому вигляді зручно шукати потрібну людину у списку.

### 3.3 Замовлення від найновіших до найстаріших

```sql
SELECT
    order_id,
    order_date,
    order_status
FROM orders
ORDER BY order_date DESC;
```

![](screenshots/screenshot16.png)

Перша частина замовлень за спаданням дати (`ORDER BY order_date DESC`). Зверху показані найновіші серпневі замовлення (`order_id` 31 від `2024-08-20` у статусі `pending`, далі `processing` і `shipped`), а нижче йдуть доставлені замовлення за липень і червень.

![](screenshots/screenshot17.png)

Продовження списку замовлень від новіших до старіших: показані замовлення з `order_id` 19 по 7 (травень-лютий 2024 року), усі вони вже мають статус `delivered`.

## 4. Обмеження результатів LIMIT

### 4.1 Перші 10 найдорожчих товарів

```sql
SELECT
    product_name,
    unit_price
FROM products
ORDER BY unit_price DESC
LIMIT 10;
```

![](screenshots/screenshot18.png)

Поєднання `ORDER BY unit_price DESC` і `LIMIT 10` вивело 10 найдорожчих позицій: від телевізорів LG OLED C3 65" (62 999.00 грн) та Sony Bravia XR (58 999.00 грн) до TCL C845 Mini LED 65" та iPhone 15 128GB (по 29 999.00 грн).

### 4.2 5 останніх замовлень (за датою)

```sql
SELECT
    order_id,
    order_date,
    order_status
FROM orders
ORDER BY order_date DESC
LIMIT 5;
```

![](screenshots/screenshot19.png)

Запит повернув 5 останніх замовлень (`order_id` з 31 по 27), оформлених із `2024-08-01` по `2024-08-20`. Усі вони ще в роботі (`pending`, `processing`, `shipped`).

### 4.3 Перші 8 клієнтів в алфавітному порядку

```sql
SELECT
    contact_name,
    city
FROM customers
ORDER BY contact_name ASC
LIMIT 8;
```

![](screenshots/screenshot20.png)

За допомогою `ORDER BY contact_name ASC` та `LIMIT 8` отримано перших 8 клієнтів за алфавітом - від Білоуса Дмитра Сергійовича (Дніпро) до Мельник Ольги Іванівни (Львів).

---

# Рівень 2

## 1. Пошук за зразком LIKE

### 1.1 Клієнти, чиї імена починаються на "Іван"

```sql
-- Пошук клієнтів, у яких поле contact_name починається з "Іван"
SELECT
    contact_name,
    city,
    phone
FROM customers
WHERE contact_name LIKE 'Іван%';
```

![](screenshots/screenshot21.png)

Шаблон `'Іван%'` шукає записи, що починаються з літер "Іван". Знайдено одну клієнтку - Іванову Марію Сергіївну з Харкова.

### 1.2 Товари, в назві яких є слово "phone" або "телефон"

```sql
-- Пошук товарів зі словом "phone" або "телефон" без урахування регістру
SELECT
    product_name,
    unit_price
FROM products
WHERE product_name ILIKE '%phone%'
   OR product_name ILIKE '%телефон%';
```

![](screenshots/screenshot22.png)

Запит із `ILIKE` та `OR` знайшов одну позицію - "iPhone 15 128GB Чорний" за 29 999.00 грн, оскільки підрядок `phone` входить у слово `iPhone`.

### 1.3 Самостійний запит 1 (пошук за початком рядка: товари бренду Xiaomi)

Відділ маркетингу готує акцію для техніки Xiaomi і потребує списку всіх товарів, назва яких починається з цього бренду.

```sql
-- Вибірка товарів, назва яких починається з "Xiaomi"
SELECT
    product_name,
    unit_price
FROM products
WHERE product_name LIKE 'Xiaomi%';
```

![](screenshots/screenshot23.png)

Шаблон `'Xiaomi%'` знайшов один товар - смартфон "Xiaomi Redmi Note 13 Pro 128GB Синій" за 12 999.00 грн.

### 1.4 Самостійний запит 2 (пошук за кінцем рядка: клієнти з поштою Gmail)

Такий запит потрібен для перевірки бази адрес перед email-розсилкою, щоб окремо відібрати користувачів поштового сервісу Gmail.

```sql
-- Відбір клієнтів, чия пошта закінчується на @gmail.com
SELECT
    contact_name,
    email
FROM customers
WHERE email LIKE '%@gmail.com';
```

![](screenshots/screenshot24.png)

Шаблон `'%@gmail.com'` перевіряє кінець рядка `email`. Знайдено 5 клієнтів-фізичних осіб: Петрова Івана, Мельник Ольгу, Сидоренко Тетяну, Кравченка Максима та Бойко Світлану.

### 1.5 Самостійний запит 3 (пошук підрядка всередині: клієнти з прізвищами на "-енко")

Запит використовується для простого аналізу клієнтської бази - перевірити, скільки покупців мають прізвища з суфіксом "енко".

```sql
-- Пошук клієнтів, у ПІБ яких зустрічається "енко"
SELECT
    contact_name,
    city
FROM customers
WHERE contact_name LIKE '%енко%';
```

![](screenshots/screenshot25.png)

Шаблон `'%енко%'` повернув 10 клієнтів із різних міст (Коваленко, Шевченко, Гриценко, Сидоренко, Павленко, Федоренко, Кравченко, Ткаченко, Лисенко, Морозенко).

## 2. Логічні оператори AND, OR, NOT

### 2.1 Товари дорожчі за 15000 грн і дешевші за 50000 грн

```sql
-- Відбір товарів у строгому діапазоні цін від 15000 до 50000 грн
SELECT
    product_name,
    unit_price
FROM products
WHERE unit_price > 15000
  AND unit_price < 50000;
```

![](screenshots/screenshot26.png)

Умова з `AND` відібрала товари, вартість яких строго більша за 15 000 грн і менша за 50 000 грн (смартфони, ноутбуки, телевізори, побутова техніка і планшети).

### 2.2 Клієнти з Києва або Львова, які є юридичними особами

```sql
-- Пошук компаній, зареєстрованих у Києві або Львові
SELECT
    contact_name,
    company_name,
    city
FROM customers
WHERE (city = 'Київ' OR city = 'Львів')
  AND customer_type = 'company';
```

![](screenshots/screenshot27.png)

Дужки навколо `city = 'Київ' OR city = 'Львів'` потрібні, щоб умова вибору міста виконалася перед `AND`. Отримано 3 компанії з Києва - ТОВ "Бізнес Сістемс", ТОВ "Медіа Продакшн" і ПАТ "Фінанс Груп" (у Львові юридичних осіб у базі немає).

### 2.3 Самостійний запит 1 (активні товари з малим залишком на складі)

Менеджеру із закупівель потрібно регулярно перевіряти актуальні товари, яких залишилося менше 15 штук, щоб вчасно поповнити склад і не враховувати зняті з продажу позиції.

```sql
-- Активні товари, яких на складі менше 15 одиниць
SELECT
    product_name,
    units_in_stock
FROM products
WHERE NOT discontinued
  AND units_in_stock < 15;
```

![](screenshots/screenshot28.png)

Умова `NOT discontinued AND units_in_stock < 15` показала позиції з невеликим залишком, серед яких найменше на складі PlayStation 5 (3 шт.), телевізора LG OLED C3 (5 шт.) і ноутбука Lenovo ThinkPad X1 (6 шт.).

### 2.4 Самостійний запит 2 (фізичні особи не з Києва)

Магазин планує акцію на доставку по регіонах України, тому потрібно відібрати всіх роздрібних покупців поза Києвом.

```sql
-- Роздрібні клієнти (фізичні особи), які проживають не в Києві
SELECT
    contact_name,
    city,
    customer_type
FROM customers
WHERE customer_type = 'individual'
  AND NOT city = 'Київ';
```

![](screenshots/screenshot29.png)

Отримано 8 фізичних осіб із Харкова, Львова, Одеси та Дніпра. Умова `NOT city = 'Київ'` прибрала з результату клієнта зі столиці.

### 2.5 Самостійний запит 3 (замовлення в очікуванні або ще не відправлені)

Для щоденного контролю логістики потрібно бачити всі замовлення, які ще очікують обробки або не мають дати відправки.

```sql
-- Замовлення зі статусом pending або без дати відвантаження
SELECT
    order_id,
    order_date,
    order_status,
    shipped_date
FROM orders
WHERE order_status = 'pending'
   OR shipped_date IS NULL;
```

![](screenshots/screenshot30.png)

Запит повернув 4 серпневі замовлення (`order_id` 27, 28, 30, 31) у статусах `processing` та `pending`, у яких поле `shipped_date` має значення `NULL`.

### 2.6 Самостійний запит 4 (співробітники не з відділу продажів із заповненим email)

Для внутрішньої розсилки керівництву, бухгалтерії, складу та логістиці потрібно отримати список працівників поза відділом продажів, у яких вказана робоча пошта.

```sql
-- Працівники поза відділом продажів, які мають робочий email
SELECT
    first_name,
    last_name,
    title,
    email
FROM employees
WHERE NOT title ILIKE '%продаж%'
  AND email IS NOT NULL;
```

![](screenshots/screenshot31.png)

Знайдено 5 співробітників (генеральний директор, менеджер із закупівель, головний бухгалтер, менеджер зі складу, спеціаліст з логістики), чия посада не містить слова "продаж".

## 3. Оператори IN, BETWEEN, IS NULL

### 3.1 Клієнти з міст Київ, Харків, Одеса, Дніпро

```sql
-- Вибірка клієнтів із чотирьох заданих міст через IN
SELECT
    contact_name,
    city,
    phone
FROM customers
WHERE city IN ('Київ', 'Харків', 'Одеса', 'Дніпро');
```

![](screenshots/screenshot32.png)

Оператор `IN` замінив чотири окремі умови `OR` і вивів 12 клієнтів із Києва, Харкова, Одеси та Дніпра разом із телефонами.

### 3.2 Товари в ціновому діапазоні від 10000 до 30000 грн

```sql
-- Товари з ціною від 10000 до 30000 грн включно
SELECT
    product_name,
    unit_price
FROM products
WHERE unit_price BETWEEN 10000 AND 30000;
```

![](screenshots/screenshot33.png)

Оператор `BETWEEN 10000 AND 30000` повернув 13 товарів середнього цінового сегмента - від Xiaomi Redmi Note 13 Pro і Nintendo Switch OLED (12 999 грн) до iPhone 15 та TCL C845 (29 999 грн).

### 3.3 Самостійний запит з IN 1 (замовлення в активних статусах)

Менеджерам потрібно окремо переглядати замовлення, які ще не доставлені клієнтам і знаходяться на різних етапах виконання.

```sql
-- Усі замовлення, що ще перебувають у роботі
SELECT
    order_id,
    order_date,
    order_status
FROM orders
WHERE order_status IN ('pending', 'processing', 'shipped');
```

![](screenshots/screenshot34.png)

Оператор `IN` відібрав 5 серпневих замовлень (`order_id` з 27 по 31), які перебувають у статусах очікування, обробки або доставки.

### 3.4 Самостійний запит з IN 2 (товари з категорій 1, 3, 5)

Для підготовки акційної добірки на сайті потрібно зібрати товари лише з трьох обраних категорій (`1`, `3`, `5`).

```sql
-- Товари, що належать до категорій 1, 3 або 5
SELECT
    product_name,
    category_id,
    unit_price
FROM products
WHERE category_id IN (1, 3, 5);
```

![](screenshots/screenshot35.png)

Запит повернув смартфони (категорія 1) та телевізори (категорія 3) з їхніми актуальними цінами (у категорії 5 товарів наразі немає).

### 3.5 Самостійний запит з BETWEEN 1 (замовлення за I квартал 2024 року)

Бухгалтерії та відділу продажів потрібен перелік усіх замовлень за січень-березень 2024 року для квартального звіту.

```sql
-- Замовлення, оформлені в першому кварталі 2024 року
SELECT
    order_id,
    order_date,
    order_status
FROM orders
WHERE order_date BETWEEN '2024-01-01' AND '2024-03-31';
```

![](screenshots/screenshot36.png)

Діапазон `BETWEEN '2024-01-01' AND '2024-03-31'` вивів 11 замовлень (`order_id` з 1 по 11), усі вони мають статус `delivered`.

### 3.6 Самостійний запит з BETWEEN 2 (товари із залишком від 5 до 20 шт.)

Складському менеджеру корисно бачити позиції із середнім запасом (від 5 до 20 штук), які не потребують термінового дозамовлення і не залежуються на складі.

```sql
-- Товари із залишком на складі від 5 до 20 одиниць включно
SELECT
    product_name,
    units_in_stock
FROM products
WHERE units_in_stock BETWEEN 5 AND 20;
```

![](screenshots/screenshot37.png)

У вибірку потрапили позиції із залишком від 5 штук (LG OLED C3) до 20 штук (HP Pavilion 15) включно, бо `BETWEEN` враховує обидві границі.

### 3.7 Самостійний запит з IS NULL (фізичні особи без назви компанії)

Щоб надіслати пропозицію бонусної картки лише приватним покупцям, потрібно відфільтрувати клієнтів, у яких не заповнена назва компанії.

```sql
-- Пошук приватних покупців (поле company_name порожнє)
SELECT
    contact_name,
    city,
    phone
FROM customers
WHERE company_name IS NULL;
```

![](screenshots/screenshot38.png)

Перевірка `company_name IS NULL` повернула 9 фізичних осіб із різних міст України разом із їхніми номерами телефонів.

### 3.8 Самостійний запит з IS NOT NULL (відправлені замовлення)

Для звірки з перевізниками потрібно отримати список замовлень, які вже мають фактичну дату відправлення.

```sql
-- Замовлення, для яких вже вказано дату відправки
SELECT
    order_id,
    order_date,
    shipped_date
FROM orders
WHERE shipped_date IS NOT NULL;
```

![](screenshots/screenshot39.png)

Умова `shipped_date IS NOT NULL` залишила лише відправлені замовлення (на скріншоті видно перші 13 записів із датами оформлення та відвантаження).

## 4. Комбінування умов (самостійно)

### 4.1 LIKE + AND: дорогі товари Samsung (понад 20000 грн)

Для партнерської програми розстрочки на техніку Samsung потрібно вибрати лише ті позиції цього бренду, які коштують понад 20 000 грн.

```sql
-- Товари бренду Samsung дорожчі за 20000 грн
SELECT
    product_name,
    unit_price
FROM products
WHERE product_name ILIKE '%Samsung%'
  AND unit_price > 20000;
```

![](screenshots/screenshot40.png)

Поєднання `ILIKE '%Samsung%'` і `unit_price > 20000` повернуло 4 товари: смартфон Galaxy S24 (27 999 грн), телевізор QLED 55" (34 999 грн), холодильник RB38T7762SA/UA (28 999 грн) та планшет Galaxy Tab S9+ (32 999 грн).

### 4.2 BETWEEN + IN: клієнти великих міст із замовленнями за 2024 рік

Щоб запустити локальну акцію для активних покупців у Києві, Харкові та Львові, потрібно знайти клієнтів із цих міст, які оформлювали замовлення у 2024 році.

```sql
-- Клієнти з Києва, Харкова або Львова, які робили замовлення у 2024 році
SELECT
    contact_name,
    city
FROM customers
WHERE city IN ('Київ', 'Харків', 'Львів')
  AND customer_id IN (
      SELECT customer_id
      FROM orders
      WHERE order_date BETWEEN '2024-01-01' AND '2024-12-31'
  );
```

![](screenshots/screenshot41.png)

Комбінація `IN` по містах і підзапиту з `BETWEEN` по даті замовлення відібрала 10 активних клієнтів із Києва, Харкова та Львова.

### 4.3 IS NOT NULL + LIKE + OR: компанії з "ТОВ" або "ПАТ" у назві

Бухгалтерії потрібно перевірити список корпоративних клієнтів за формою власності - відібрати товариства з обмеженою відповідальністю та акціонерні товариства.

```sql
-- Корпоративні клієнти, назва яких містить "ТОВ" або "ПАТ"
SELECT
    company_name,
    city
FROM customers
WHERE company_name IS NOT NULL
  AND (company_name LIKE '%ТОВ%' OR company_name LIKE '%ПАТ%');
```

![](screenshots/screenshot42.png)

Умова `company_name IS NOT NULL` прибрала фізичних осіб, а перевірка в дужках залишила 5 компаній: чотири ТОВ ("Бізнес Сістемс", "Офіс Технології", "Медіа Продакшн", "Логістика Плюс") та ПАТ "Фінанс Груп".

### 4.4 BETWEEN + NOT + AND: активні товари середнього сегмента в наявності

Для добірки "Товари тижня" потрібні актуальні позиції ціною від 5000 до 20000 грн, які точно є на складі та не зняті з виробництва.

```sql
-- Активні товари в наявності у ціновому діапазоні 5000-20000 грн
SELECT
    product_name,
    unit_price,
    units_in_stock
FROM products
WHERE unit_price BETWEEN 5000 AND 20000
  AND NOT discontinued
  AND units_in_stock > 0;
```

![](screenshots/screenshot43.png)

Отримано 6 товарів: Xiaomi Redmi Note 13 Pro, пральну машину LG, навушники Apple AirPods Pro 2, PlayStation 5, Xbox Series X і Nintendo Switch OLED.

### 4.5 IN + IS NULL: невідправлені замовлення у статусах pending або processing

Службі доставки потрібен список нових замовлень у статусах `pending` або `processing`, які ще не передали перевізнику.

```sql
-- Замовлення в обробці або очікуванні, які ще не відправлені
SELECT
    order_id,
    order_date,
    order_status
FROM orders
WHERE order_status IN ('pending', 'processing')
  AND shipped_date IS NULL;
```

![](screenshots/screenshot44.png)

Знайдено 4 серпневі замовлення (`order_id` 27, 28, 30, 31) без дати відправки, які потрібно підготувати до відвантаження.

## 5. Складне сортування та пагінація (самостійно)

### 5.1 Товари: за категорією, потім від дорожчих до дешевших

Для зручного перегляду прайс-листа менеджерами товари групуються за категорією, а всередині кожної категорії спершу показуються найдорожчі моделі.

```sql
-- Сортування за категорією (за зростанням) і ціною (за спаданням)
SELECT
    category_id,
    product_name,
    unit_price
FROM products
ORDER BY category_id ASC, unit_price DESC;
```

![](screenshots/screenshot45.png)

Товари згруповано за `category_id` (1, 2, 3 тощо), а в межах кожної категорії впорядковано за спаданням ціни (наприклад, у категорії 1 від iPhone 15 за 29 999 грн до Xiaomi за 12 999 грн).

### 5.2 Клієнти: за типом, містом та контактною особою

Щоб швидко орієнтуватися в базі покупців, список спочатку ділиться на компанії та фізичних осіб, далі сортується за містом і за алфавітом ПІБ.

```sql
-- Багаторівневе сортування клієнтів за типом, містом і ПІБ
SELECT
    customer_type,
    city,
    contact_name
FROM customers
ORDER BY customer_type ASC, city ASC, contact_name ASC;
```

![](screenshots/screenshot46.png)

Спершу виведено корпоративних клієнтів (`company`), далі фізичних осіб (`individual`); усередині кожної групи записи впорядковано за містом і за алфавітом імені контактної особи.

### 5.3 Замовлення: за статусом, потім найновіші першими

Таке сортування зручне для журналу замовлень: записи згруповані за статусом, а в межах кожного статусу зверху йдуть найсвіжіші.

```sql
-- Сортування замовлень за статусом і від найновіших до старіших
SELECT
    order_status,
    order_date,
    order_id
FROM orders
ORDER BY order_status ASC, order_date DESC;
```

![](screenshots/screenshot47.png)

Замовлення впорядковані за `order_status ASC`, а всередині статусу `delivered` - у зворотному хронологічному порядку починаючи з 22 липня 2024 року.

### 5.4 Пагінація: 2-га сторінка каталогу по 10 товарів

Для посторінкового перегляду списку товарів по 10 записів на сторінку використовується комбінація `LIMIT` і `OFFSET` (`OFFSET = (2 - 1) * 10 = 10`).

```sql
-- Друга сторінка каталогу товарів за алфавітом (записи 11-20)
SELECT
    product_name,
    unit_price
FROM products
ORDER BY product_name ASC
LIMIT 10 OFFSET 10;
```

![](screenshots/screenshot48.png)

Запит пропустив перші 10 товарів за алфавітом і повернув наступні 10 позицій - від OnePlus 12 256GB до бездротової клавіатури Logitech MX Keys.

### 5.5 Пагінація: 3-тя сторінка клієнтів по 5 записів

Для посторінкового виведення списку клієнтів по 5 рядків на сторінку пропуск для третьої сторінки дорівнює `OFFSET = (3 - 1) * 5 = 10`.

```sql
-- Третя сторінка списку клієнтів по 5 записів (записи 11-15)
SELECT
    contact_name,
    city
FROM customers
ORDER BY contact_name ASC
LIMIT 5 OFFSET 10;
```

![](screenshots/screenshot49.png)

Після пропуску перших 10 клієнтів за алфавітом запит вивів останні 5 записів: Петров Іван, Сидоренко Тетяна, Ткаченко Анна, Федоренко Ірина та Шевченко Віктор.

---

# Рівень 3

## 1. Складні комбінації LIKE з логічними операторами

### 1.1 Товари Samsung або Apple без слова "чохол"

```sql
-- Пошук техніки Samsung або Apple із виключенням чохлів
SELECT
    product_name,
    unit_price
FROM products
WHERE (product_name ILIKE '%Samsung%' OR product_name ILIKE '%Apple%')
  AND product_name NOT ILIKE '%чохол%';
```

![](screenshots/screenshot50.png)

Умова в дужках відібрала позиції брендів Samsung і Apple, а `NOT ILIKE '%чохол%'` відсікла чохли. Отримано 5 товарів: смартфон, телевізор, холодильник, планшет Samsung та навушники Apple AirPods Pro 2.

### 1.2 Самостійний запит 1 (нові ноутбуки та планшети, крім б/у та refurbished)

Магазину потрібно сформувати добірку нових ноутбуків і планшетів популярних лінійок без вживаних чи відновлених моделей.

```sql
-- Відбір нових ноутбуків і планшетів заданих лінійок без б/у та refurbished
SELECT
    product_name,
    unit_price
FROM products
WHERE (product_name ILIKE '%MacBook%'
    OR product_name ILIKE '%ThinkPad%'
    OR product_name ILIKE '%Pavilion%'
    OR product_name ILIKE '%iPad%'
    OR product_name ILIKE '%Tab%')
  AND product_name NOT ILIKE '%б/у%'
  AND product_name NOT ILIKE '%refurbished%';
```

![](screenshots/screenshot51.png)

Запит поєднав п'ять шаблонів моделей через `OR` у дужках із двома виключеннями `NOT ILIKE`. Знайдено 5 нових пристроїв: три ноутбуки (MacBook Air M2, Lenovo ThinkPad X1, HP Pavilion 15) і два планшети (iPad Air M2, Samsung Galaxy Tab S9+).

### 1.3 Самостійний запит 2 (клієнти з корпоративною поштою)

Щоб знайти потенційних B2B-клієнтів, відділ продажів відбирає покупців, які користуються власними або корпоративними доменами, а не безкоштовними поштовими сервісами.

```sql
-- Клієнти з email поза популярними безкоштовними доменами
SELECT
    contact_name,
    company_name,
    email
FROM customers
WHERE email IS NOT NULL
  AND email NOT LIKE '%@gmail.com'
  AND email NOT LIKE '%@ukr.net'
  AND email NOT LIKE '%@i.ua';
```

![](screenshots/screenshot52.png)

Перевірка `email IS NOT NULL` і три умови `NOT LIKE` відсіяли масові поштові сервіси. Отримано 8 клієнтів, зокрема всі 6 компаній із корпоративними доменами (`@bizasystems.ua`, `@compservice.ua`, `@officetech.ua`, `@mediaproduction.ua`, `@financegroup.ua`, `@logisticsplus.ua`).

### 1.4 Самостійний запит 3 (київські міські номери +38044 або прізвища на "К")

Запит дозволяє об'єднати в один список київських офісних клієнтів зі стаціонарним кодом `+38044` та окрему групу клієнтів, чиє прізвище починається на літеру "К".

```sql
-- Клієнти з київським стаціонарним номером або прізвищем на літеру "К"
SELECT
    contact_name,
    city,
    phone
FROM customers
WHERE phone LIKE '+38044%'
   OR contact_name LIKE 'К%';
```

![](screenshots/screenshot53.png)

Отримано 4 клієнтів: трьох представників київських компаній із номером `+38044` (Коваленко Андрій, Федоренко Ірина, Лисенко Володимир) та Кравченка Максима зі Львова.

### 1.5 Самостійний запит 4 (4K або OLED телевізори, крім консолей Nintendo)

Для промо-розділу телевізорів потрібно відібрати моделі з підтримкою 4K або матрицею OLED, але прибрати з результату консоль Nintendo Switch OLED.

```sql
-- Телевізори з 4K або OLED без портативної консолі Nintendo
SELECT
    product_name,
    unit_price
FROM products
WHERE (product_name ILIKE '%4K%' OR product_name ILIKE '%OLED%')
  AND product_name NOT ILIKE '%Nintendo%';
```

![](screenshots/screenshot54.png)

У вибірку потрапили 4 телевізори (Samsung QLED 4K, LG OLED C3 65", Sony Bravia XR OLED, TCL Mini LED 4K), а Nintendo Switch OLED виключено умовою `NOT ILIKE '%Nintendo%'`.

## 2. Вкладені логічні умови

### 2.1 Товари дорожчі 20000 грн (категорії 1 або 2) АБО дешевші 5000 грн будь-якої категорії

```sql
-- Дорогі товари з категорій 1-2 або бюджетні товари будь-якої категорії
SELECT
    product_name,
    category_id,
    unit_price
FROM products
WHERE (unit_price > 20000 AND category_id IN (1, 2))
   OR unit_price < 5000;
```

![](screenshots/screenshot55.png)

Дужки об'єднали умову для дорогих смартфонів і ноутбуків (категорії 1 та 2 понад 20 000 грн), а `OR unit_price < 5000` додала бюджетні товари незалежно від категорії (мікрохвильову піч Panasonic, кабель USB-C та клавіатуру Logitech MX Keys). Загалом отримано 12 позицій.

### 2.2 Самостійний запит 1 (зняті з виробництва, але є на складі, АБО активні з критичним залишком)

Складському відділу потрібно виявити позиції, що потребують рішення менеджера: або розпродаж залишків знятих моделей, або термінове поповнення активних товарів із залишком 5 і менше штук.

```sql
-- Пошук знятих товарів із залишком або активних товарів із критично малим запасом
SELECT
    product_name,
    discontinued,
    units_in_stock
FROM products
WHERE (discontinued AND units_in_stock > 0)
   OR (NOT discontinued AND units_in_stock <= 5);
```

![](screenshots/screenshot56.png)

Знайдено 3 активні товари з мінімальним залишком на складі: LG OLED C3 65" (5 шт.), PlayStation 5 (3 шт.) та Xbox Series X (5 шт.). Знятих із виробництва позицій із залишком у базі немає.

### 2.3 Самостійний запит 2 (пріоритетні клієнти: компанії Києва/Львова АБО фізособи Львова/Одеси з Gmail)

Для окремої маркетингової кампанії потрібно відібрати корпоративних клієнтів Києва та Львова, а також роздрібних покупців зі Львова й Одеси, які користуються Gmail.

```sql
-- Відбір компаній Києва/Львова або фізичних осіб Львова/Одеси з поштою Gmail
SELECT
    contact_name,
    customer_type,
    city,
    email
FROM customers
WHERE (customer_type = 'company' AND city IN ('Київ', 'Львів'))
   OR (customer_type = 'individual'
       AND city IN ('Львів', 'Одеса')
       AND email LIKE '%@gmail.com');
```

![](screenshots/screenshot57.png)

Завдяки вкладеним дужкам окремо спрацювали умови для компаній і для фізичних осіб: знайдено 3 київські компанії та 4 приватних клієнтів зі Львова й Одеси (разом 7 записів).

### 2.4 Самостійний запит 3 (замовлення для контролю: невідправлені до 15 серпня АБО доставлені з дорогою доставкою)

Логісту потрібно перевірити два типи проблемних замовлень: затримані відправлення без дати відвантаження (оформлені до 15 серпня) та доставлені замовлення з вартістю перевезення понад 300 грн.

```sql
-- Затримані невідправлені замовлення або доставлені замовлення з дорогою доставкою
SELECT
    order_id,
    order_date,
    order_status,
    freight
FROM orders
WHERE (shipped_date IS NULL AND order_date < '2024-08-15')
   OR (order_status = 'delivered' AND freight > 300);
```

![](screenshots/screenshot58.png)

Знайдено 6 замовлень: 4 доставлені з вартістю доставки від 320 до 420 грн (`order_id` 7, 13, 15, 22) і 2 серпневі замовлення (`order_id` 27 і 28), які ще не відправлені.

## 3. Комплексні аналітичні запити

### 3.1 Звіт "Рекомендовані товари для головної сторінки" (6 умов)

Для головної вітрини магазину потрібен список активних товарів із трьох ключових категорій (смартфони, ноутбуки, телевізори) у ціновому діапазоні 3000-60000 грн, із запасом від 5 штук і заповненим описом, плюс розрахунок ціни з ПДВ (20%) та вартості складського запасу.

```sql
-- Комплексний звіт рекомендованих товарів із 6 умовами фільтрації та розрахунком ПДВ
SELECT
    product_name AS "Товар",
    unit_price AS "Ціна, грн",
    ROUND(unit_price * 1.2, 2) AS "Ціна з ПДВ",
    units_in_stock AS "Залишок",
    unit_price * units_in_stock AS "Вартість запасу"
FROM products
WHERE unit_price BETWEEN 3000 AND 60000   -- ціновий діапазон
  AND NOT discontinued                    -- тільки активні товари
  AND units_in_stock >= 5                 -- достатній запас на складі
  AND category_id IN (1, 2, 3)            -- основні категорії
  AND product_name NOT ILIKE '%чохол%'    -- без чохлів
  AND description IS NOT NULL             -- є опис товару
ORDER BY unit_price DESC
LIMIT 15;
```

![](screenshots/screenshot59.png)

Усі 6 умов разом відібрали 13 товарів. Для кожної позиції пораховано ціну з ПДВ і вартість залишку на складі - найбільша вартість запасу в iPhone 15 128GB (749 975.00 грн) та MacBook Air M2 (689 985.00 грн).

### 3.2 Аналіз клієнтської бази з сегментацією

Магазин ділить клієнтів на сегменти (`VIP B2B`, `B2B`, `B2C мегаполіс`, `B2C регіон`) для різних умов обслуговування та знижок. Відбираються лише записи з повними контактами (email і телефон) без тестових облікових записів.

```sql
-- Сегментація клієнтів із заповненими контактами за типом і містом
SELECT
    contact_name,
    city,
    customer_type,
    CASE
        WHEN customer_type = 'company' AND city IN ('Київ', 'Львів') THEN 'VIP B2B'
        WHEN customer_type = 'company' THEN 'B2B'
        WHEN city IN ('Київ', 'Харків', 'Одеса', 'Дніпро', 'Львів') THEN 'B2C мегаполіс'
        ELSE 'B2C регіон'
    END AS segment
FROM customers
WHERE email IS NOT NULL
  AND phone IS NOT NULL
  AND contact_name NOT ILIKE '%тест%'
ORDER BY segment, city, contact_name;
```

![](screenshots/screenshot60.png)

Клієнти розподілилися на три групи: `B2B` (компанії з Дніпра та Харкова), `B2C мегаполіс` (приватні покупці з п'яти великих міст) і `VIP B2B` (київські компанії).

## 4. Дослідження даних та пошук закономірностей

### 4.1 Цінові сегменти товарів

#### a) Класифікація кожного товару за ціновим сегментом

Щоб розділити асортимент за рівнем цін для фільтрів каталогу, кожному товару присвоюється один із чотирьох сегментів: "Бюджетний", "Середній", "Преміум" або "Люкс".

```sql
-- Присвоєння цінового сегмента кожному товару
SELECT
    product_name,
    unit_price,
    CASE
        WHEN unit_price < 5000 THEN 'Бюджетний'
        WHEN unit_price < 20000 THEN 'Середній'
        WHEN unit_price < 50000 THEN 'Преміум'
        ELSE 'Люкс'
    END AS segment
FROM products
ORDER BY unit_price ASC;
```

![](screenshots/screenshot61.png)

У результаті кожен товар отримав свою цінову категорію і впорядкований за зростанням ціни: до 5000 грн - бюджетний сегмент, від 8999 до 18 999 грн - середній, далі йде преміум.

#### b) Кількість товарів, середня ціна та загальний запас у кожному сегменті

Для оцінки структури асортименту та складських запасів потрібно порахувати кількість позицій, середню ціну й сумарний залишок у кожному ціновому сегменті.

```sql
-- Зведена статистика товарів і залишків по цінових сегментах
SELECT
    CASE
        WHEN unit_price < 5000 THEN '1. Бюджетний'
        WHEN unit_price < 20000 THEN '2. Середній'
        WHEN unit_price < 50000 THEN '3. Преміум'
        ELSE '4. Люкс'
    END AS segment,
    COUNT(*) AS products_count,
    ROUND(AVG(unit_price)) AS avg_price,
    SUM(units_in_stock) AS total_stock
FROM products
GROUP BY segment
ORDER BY segment;
```

![](screenshots/screenshot62.png)

Найбільшу частину асортименту становить сегмент "Преміум" (13 товарів із середньою ціною 32 614 грн і запасом 170 штук). У сегментах "Бюджетний" і "Люкс" представлено по 3 позиції, а в "Середньому" - 6 позицій.

#### c) Мінімальна, максимальна та середня ціна по категоріях

Керівництву магазину корисно бачити розкид цін у кожній категорії, щоб розуміти, які напрямки є найдорожчими.

```sql
-- Мінімальна, максимальна та середня ціна в розрізі категорій
SELECT
    category_id,
    MIN(unit_price) AS min_price,
    MAX(unit_price) AS max_price,
    ROUND(AVG(unit_price)) AS avg_price
FROM products
GROUP BY category_id
ORDER BY avg_price DESC;
```

![](screenshots/screenshot63.png)

Найвища середня ціна у категоріях `3` (46 749 грн) та `2` (43 999 грн), а найнижча - у категорії `8` (середня ціна 4 566 грн, мінімум 699 грн, максимум 8 999 грн).

### 4.2 Географічний розподіл клієнтів

#### a) Кількість клієнтів у кожному місті

Запит показує, у яких містах у магазину найбільше зареєстрованих покупців.

```sql
-- Підрахунок кількості клієнтів по кожному місту
SELECT
    city,
    COUNT(*) AS clients
FROM customers
GROUP BY city
ORDER BY clients DESC;
```

![](screenshots/screenshot64.png)

Найбільше клієнтів у Києві (4), далі йдуть Львів, Харків і Дніпро (по 3 клієнти), і найменше в Одесі (2).

#### b) Розподіл юридичних та фізичних осіб по містах

Для планування роботи регіональних менеджерів потрібно бачити, де переважають компанії, а де - роздрібні клієнти.

```sql
-- Кількість компаній і фізичних осіб у кожному місті
SELECT
    city,
    customer_type,
    COUNT(*) AS clients
FROM customers
GROUP BY city, customer_type
ORDER BY city, customer_type;
```

![](screenshots/screenshot65.png)

У Києві та Дніпрі більше корпоративних клієнтів (3 і 2 компанії відповідно), а у Львові та Одесі всі зареєстровані покупці - фізичні особи.

#### c) Порівняння кількості клієнтів: столиця проти регіональних центрів

Запит допомагає оцінити, яка частка клієнтів припадає на Київ, а яка - на решту міст.

```sql
-- Порівняння кількості клієнтів у Києві та регіональних центрах
SELECT
    CASE
        WHEN city = 'Київ' THEN 'Столиця (Київ)'
        ELSE 'Регіональні центри'
    END AS area,
    COUNT(*) AS clients
FROM customers
GROUP BY area;
```

![](screenshots/screenshot66.png)

У регіональних центрах зареєстровано 11 клієнтів (73% від усієї бази), тоді як у Києві - 4 клієнти (27%).

#### d) Міста-лідери з 3 і більше клієнтами

Для вибору міст, де доцільно відкривати точки видачі замовлень, відбираються населені пункти з кількістю клієнтів від 3 і більше.

```sql
-- Міста, у яких зареєстровано щонайменше 3 клієнтів
SELECT
    city,
    COUNT(*) AS clients
FROM customers
GROUP BY city
HAVING COUNT(*) >= 3
ORDER BY clients DESC;
```

![](screenshots/screenshot67.png)

Умова `HAVING COUNT(*) >= 3` залишила 4 міста: Київ (4), Львів (3), Харків (3) та Дніпро (3). Одеса з двома клієнтами до вибірки не потрапила.

### 4.3 Часові патерни замовлень

#### a) Кількість замовлень по місяцях

Відділу продажів потрібно відстежувати динаміку кількості замовлень по місяцях, щоб бачити періоди зростання попиту.

```sql
-- Підрахунок кількості замовлень за кожен місяць
SELECT
    DATE_TRUNC('month', order_date)::date AS month,
    COUNT(*) AS orders
FROM orders
GROUP BY month
ORDER BY month;
```

![](screenshots/screenshot68.png)

З січня по липень 2024 року магазин отримував по 3-4 замовлення щомісяця, а в серпні зафіксовано найбільшу кількість - 5 замовлень.

#### b) Розподіл замовлень за днями тижня

Для планування змін операторів і графіка відвантажень важливо знати, у які дні тижня надходить найбільше замовлень (`1` - понеділок, `7` - неділя).

```sql
-- Розподіл кількості замовлень за днями тижня (ISO: 1-понеділок, 7-неділя)
SELECT
    EXTRACT(ISODOW FROM order_date) AS weekday,
    COUNT(*) AS orders
FROM orders
GROUP BY weekday
ORDER BY weekday;
```

![](screenshots/screenshot69.png)

Найбільше замовлень оформлюється у понеділок (11) і суботу (5), а найменше - у п'ятницю (лише 1 замовлення).

#### c) Середній та максимальний час від оформлення до відправки

Щоб контролювати швидкість обробки замовлень на складі, обчислюється середня і максимальна кількість днів між датою замовлення та датою відправки.

```sql
-- Середній і максимальний час (у днях) від оформлення до відправки замовлення
SELECT
    ROUND(AVG(shipped_date::date - order_date::date), 1) AS avg_days_to_ship,
    MAX(shipped_date::date - order_date::date) AS max_days_to_ship
FROM orders
WHERE shipped_date IS NOT NULL;
```

![](screenshots/screenshot70.png)

У середньому замовлення передається на відправку за 3.0 дні, а максимальний термін очікування становить 4 дні.

## 5. Креативні завдання

### 5.1 "Друга сторінка топу": товари з 6-го по 10-те місце за ціною

Для відображення другого блоку найдорожчих товарів у каталозі потрібно пропустити перші 5 позицій і показати наступні 5.

```sql
-- Товари з 6-го по 10-те місце у рейтингу найдорожчих
SELECT
    product_name,
    unit_price
FROM products
ORDER BY unit_price DESC
LIMIT 5 OFFSET 5;
```

![](screenshots/screenshot71.png)

Запит пропустив топ-5 найдорожчих моделей і вивів позиції з 6-ї по 10-ту: ASUS ROG Strix G15 (42 999 грн), Samsung QLED 55" (34 999 грн), Samsung Galaxy Tab S9+ (32 999 грн), TCL C845 Mini LED 65" (29 999 грн) та iPhone 15 128GB (29 999 грн).

### 5.2 Товари дорожчі за середню ціну по магазину (вкладений запит)

Щоб не задавати ціновий поріг вручну, можна порівняти вартість кожного товару із середньою ціною по всій таблиці `products`.

```sql
-- Відбір товарів, ціна яких вища за середню по магазину
SELECT
    product_name,
    unit_price
FROM products
WHERE unit_price > (
    SELECT AVG(unit_price)
    FROM products
)
ORDER BY unit_price DESC;
```

![](screenshots/screenshot72.png)

Внутрішній запит обчислив середню ціну по таблиці, після чого зовнішній запит відібрав 13 дорожчих за середнє позицій (від LG OLED C3 за 62 999 грн до Samsung Galaxy S24 за 27 999 грн).

### 5.3 Клієнти, які не робили замовлень у серпні 2024 року

Для розсилки з нагадуванням або промокодом потрібно знайти клієнтів, які не оформили жодного замовлення в останньому місяці (з 1 серпня 2024 року).

```sql
-- Клієнти без жодного замовлення починаючи з 1 серпня 2024 року
SELECT
    contact_name,
    city,
    email
FROM customers
WHERE customer_id NOT IN (
    SELECT customer_id
    FROM orders
    WHERE order_date >= '2024-08-01'
);
```

![](screenshots/screenshot73.png)

Знайдено 10 клієнтів із різних міст України, які не робили покупок у серпні 2024 року, разом із їхніми email-адресами.

### 5.4 Ієрархія компанії: співробітники та їхні керівники (SELF JOIN)

Оскільки керівники також записані в таблиці `employees`, самооб'єднання таблиці дозволяє вивести, хто кому підпорядковується.

```sql
-- Список працівників із зазначенням їхнього безпосереднього керівника
SELECT
    e.first_name || ' ' || e.last_name AS employee,
    COALESCE(m.first_name || ' ' || m.last_name, '- (топ-менеджер)') AS manager
FROM employees e
LEFT JOIN employees m ON e.reports_to = m.employee_id
ORDER BY manager, employee;
```

![](screenshots/screenshot74.png)

Отримано повну схему підпорядкування всіх 8 співробітників: Олександр Петренко не має керівника (`reports_to IS NULL`), йому звітують Марія Коваленко, Ольга Шевченко та Сергій Іваненко, а інші працівники підпорядковуються своїм керівникам відділів.

### 5.5 Розподіл клієнтів за поштовими доменами

За допомогою рядкової функції `SPLIT_PART` можна дізнатися, якими поштовими сервісами найчастіше користуються покупці та скільки клієнтів мають корпоративні домени.

```sql
-- Виділення домену з email та підрахунок клієнтів по кожному домену
SELECT
    SPLIT_PART(email, '@', 2) AS email_domain,
    COUNT(*) AS clients_count
FROM customers
WHERE email IS NOT NULL
GROUP BY email_domain
ORDER BY clients_count DESC, email_domain;
```

![](screenshots/screenshot75.png)

Найпопулярнішим доменом виявився `gmail.com` (5 клієнтів), далі йде `ukr.net` (2 клієнти), а ще 8 клієнтів мають окремі корпоративні чи інші поштові домени (`bizasystems.ua`, `compservice.ua`, `financegroup.ua`, `logisticsplus.ua`, `mediaproduction.ua`, `meta.ua`, `officetech.ua`, `outlook.com`).

---

## Відповіді на контрольні запитання

**1. Що таке SQL? Різниця між декларативною та імперативною мовами.**
SQL (Structured Query Language) - це мова запитів для роботи з реляційними базами даних (вибірка, зміна даних, створення таблиць і керування доступом). SQL є декларативною мовою: у запиті ми описуємо, який саме результат хочемо отримати (наприклад, `SELECT * FROM products WHERE unit_price > 20000`), а СУБД сама визначає, як його знайти. В імперативних мовах (C, Python) потрібно покроково прописувати алгоритм - цикл, перевірку умови і збереження результату.

**2. Порядок виконання частин SELECT.**
Запит виконується у такій послідовності: `FROM -> WHERE -> SELECT -> ORDER BY -> LIMIT` (якщо є групування: `FROM -> WHERE -> GROUP BY -> HAVING -> SELECT -> ORDER BY -> LIMIT`). Це пояснює, чому псевдонім стовпця, оголошений у `SELECT`, не можна використати у `WHERE`, але можна в `ORDER BY`.

**3. Різниця між `=` та `LIKE`.**
Оператор `=` перевіряє точний збіг значення (`city = 'Київ'`) і працює швидше, оскільки може використовувати індекс. `LIKE` застосовується для пошуку за частковим збігом або шаблоном (`contact_name LIKE 'Іван%'`), коли відома лише частина рядка.

**4. Призначення `%` та `_` в операторі LIKE.**
Символ `%` замінює будь-яку кількість символів (включно з нулем), а `_` - рівно один символ. Їх можна комбінувати в одному шаблоні, наприклад `'_а%'` (де друга літера "а") або `'+38044_______'`.

**5. Чому `WHERE company_name = NULL` не працює?**
`NULL` означає відсутність або невідомість значення, тому будь-яке звичайне порівняння (`=`, `!=`) з `NULL` повертає `NULL` (не `TRUE`), і рядки не потрапляють у вибірку. Для перевірки потрібно використовувати `IS NULL` або `IS NOT NULL`, а для заміни порожніх значень - функцію `COALESCE`.

**6. Різниця між AND та OR і вплив пріоритету.**
При `AND` мають виконуватися всі умови одночасно, при `OR` - хоча б одна. Оператор `AND` має вищий пріоритет за `OR`, тому вираз `A OR B AND C` виконується як `A OR (B AND C)`. Якщо потрібна інша логіка, умови обов'язково групують дужками: `(A OR B) AND C`.

**7. Граничні значення в BETWEEN.**
Оператор `BETWEEN` завжди включає обидві границі діапазону (еквівалент `>=` та `<=`). Якщо граничні значення потрібно виключити, використовують строгі порівняння: `unit_price > 10000 AND unit_price < 50000`.

**8. Призначення LIMIT та OFFSET.**
`LIMIT` обмежує максимальну кількість рядків у результаті, а `OFFSET` задає, скільки перших рядків потрібно пропустити. Формула для пагінації: `OFFSET = (номер_сторінки - 1) * розмір_сторінки`.

**9. Чому важливо використовувати ORDER BY разом із LIMIT?**
Без `ORDER BY` порядок рядків у таблиці не гарантований. Якщо обмежити результат через `LIMIT` без сортування, при різних запусках запиту можна отримати різні записи, а при пагінації частина рядків може повторюватися або зникати.

**10. Різниця між LIKE та ILIKE у PostgreSQL.**
`LIKE` чутливий до регістру літер, а `ILIKE` (особливість PostgreSQL) ігнорує регістр. `LIKE` зручний там, де регістр точний (домени пошти, коди, артикули), а `ILIKE` - при пошуку за назвами товарів чи посадами, де регістр може відрізнятися.

**11. Обробка NULL при сортуванні в PostgreSQL.**
За замовчуванням PostgreSQL вважає `NULL` більшим за будь-яке інше значення, тому при `ASC` вони опиняються в кінці, а при `DESC` - на початку. Це можна змінити явно, дописавши `NULLS FIRST` або `NULLS LAST`.

**12. Приклад бізнес-сценарію з дужками.**
Нехай магазин запускає знижку на товари категорій 1 або 2, які коштують понад 20 000 грн. Правильна умова: `WHERE (category_id = 1 OR category_id = 2) AND unit_price > 20000`. Якщо забути дужки (`category_id = 1 OR category_id = 2 AND unit_price > 20000`), то через вищий пріоритет `AND` у вибірку потраплять усі товари категорії 1, навіть дешеві.

---

## Висновки

У ході лабораторної роботи я розгорнув базу даних PostgreSQL у Supabase, імпортував навчальний дамп `technomart.sql` через SQL Editor та перевірив таблиці в Table Editor. Виконано всі завдання 1-го, 2-го і 3-го рівнів: від простих запитів `SELECT`, `WHERE`, `ORDER BY` і `LIMIT` до пошуку за шаблонами `LIKE`/`ILIKE`, логічних комбінацій з дужками, операторів `IN`, `BETWEEN`, `IS NULL`, пагінації з `OFFSET`, агрегації даних, підзапитів і самооб'єднання таблиці. Усі запити перевірено на реальних даних бази TechnoMart.

**Самооцінка**: 5

**Обгрунтування**: Вибачте, що не по дедлайну, але я дуже старався.
