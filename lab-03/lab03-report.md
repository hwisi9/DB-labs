# Звіт з лабораторної роботи 3. Модифікація даних та транзакції

**Виконав:** Марк Гапяк
**Група:** ІПЗ-32
**Варіант:** Система управління бібліотекою

## Мета роботи

Здобути практичні навички безпечної модифікації даних у реляційних базах даних, опанувати механізми транзакцій для забезпечення цілісності даних, навчитися працювати з обмеженнями цілісності та каскадними операціями при зміні взаємопов'язаних записів.

## Виконання роботи

### Рівень 1. Базові операції модифікації

#### Крок 1. Створення структури бази даних

У базі даних створено чотири основні таблиці для системи управління бібліотекою: `authors`, `books`, `readers` та `lendings` з обмеженнями `PRIMARY KEY`, `FOREIGN KEY`, `UNIQUE`, `CHECK` та `NOT NULL`.

```sql
-- Таблиця авторів
CREATE TABLE authors (
    author_id SERIAL PRIMARY KEY,
    first_name VARCHAR(50) NOT NULL,
    last_name VARCHAR(50) NOT NULL,
    birth_year INTEGER CHECK (birth_year >= 1000 AND birth_year <= EXTRACT(YEAR FROM CURRENT_DATE)),
    country VARCHAR(50),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Таблиця книг
CREATE TABLE books (
    book_id SERIAL PRIMARY KEY,
    isbn VARCHAR(17) UNIQUE NOT NULL,
    title VARCHAR(200) NOT NULL,
    author_id INTEGER NOT NULL,
    publication_year INTEGER CHECK (publication_year >= 1450),
    genre VARCHAR(50),
    total_copies INTEGER DEFAULT 1 CHECK (total_copies >= 0),
    available_copies INTEGER DEFAULT 1 CHECK (available_copies >= 0),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (author_id) REFERENCES authors(author_id) ON DELETE RESTRICT,
    CHECK (available_copies <= total_copies)
);

-- Таблиця читачів
CREATE TABLE readers (
    reader_id SERIAL PRIMARY KEY,
    first_name VARCHAR(50) NOT NULL,
    last_name VARCHAR(50) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    phone VARCHAR(20),
    library_card_number VARCHAR(20) UNIQUE NOT NULL,
    registration_date DATE DEFAULT CURRENT_DATE,
    status VARCHAR(20) DEFAULT 'Active' CHECK (status IN ('Active', 'Blocked', 'Inactive'))
);

-- Таблиця видач книг
CREATE TABLE lendings (
    lending_id SERIAL PRIMARY KEY,
    book_id INTEGER NOT NULL,
    reader_id INTEGER NOT NULL,
    lending_date DATE DEFAULT CURRENT_DATE,
    due_date DATE NOT NULL,
    return_date DATE,
    FOREIGN KEY (book_id) REFERENCES books(book_id) ON DELETE RESTRICT,
    FOREIGN KEY (reader_id) REFERENCES readers(reader_id) ON DELETE RESTRICT,
    CHECK (due_date > lending_date),
    CHECK (return_date IS NULL OR return_date >= lending_date)
);
```

![Скріншот 1](images/screenshot1.jpg)

**Пояснення:** Усі чотири таблиці створено без помилок. Обмеження `CHECK` контролюють коректність років, кількості примірників та дат видачі, а `ON DELETE RESTRICT` не дозволяє видалити автора, книгу чи читача, якщо на них посилаються інші таблиці.

#### Крок 2. Додавання тестових даних

Додано початкові записи про 5 авторів, 5 книг та 4 читачів, після чого перевірено список авторів.

```sql
-- Додавання авторів
INSERT INTO authors (first_name, last_name, birth_year, country)
VALUES
    ('Тарас', 'Шевченко', 1814, 'Україна'),
    ('Іван', 'Франко', 1856, 'Україна'),
    ('Леся', 'Українка', 1871, 'Україна'),
    ('Михайло', 'Коцюбинський', 1864, 'Україна'),
    ('Панас', 'Мирний', 1849, 'Україна');

-- Додавання книг
INSERT INTO books (isbn, title, author_id, publication_year, genre, total_copies, available_copies)
VALUES
    ('978-966-03-4561-2', 'Кобзар', 1, 1840, 'Поезія', 10, 8),
    ('978-966-03-4562-9', 'Захар Беркут', 2, 1883, 'Історична проза', 5, 4),
    ('978-966-03-4563-6', 'Лісова пісня', 3, 1911, 'Драма', 7, 7),
    ('978-966-03-4564-3', 'Тіні забутих предків', 4, 1911, 'Повість', 6, 5),
    ('978-966-03-4565-0', 'Хіба ревуть воли, як ясла повні', 5, 1880, 'Повість', 4, 4);

-- Додавання читачів
INSERT INTO readers (first_name, last_name, email, phone, library_card_number)
VALUES
    ('Олена', 'Петренко', 'olena.petrenko@email.com', '+380501234567', 'LIB-2024-001'),
    ('Андрій', 'Коваленко', 'andrii.kovalenko@email.com', '+380502345678', 'LIB-2024-002'),
    ('Марія', 'Сидоренко', 'maria.sydorenko@email.com', '+380503456789', 'LIB-2024-003'),
    ('Іван', 'Мельник', 'ivan.melnyk@email.com', '+380504567890', 'LIB-2024-004');

-- Перевірка доданих авторів
SELECT * FROM authors ORDER BY birth_year;
```

![Скріншот 2](images/screenshot2.jpg)

**Пояснення:** Записи коректно вставилися в усі три таблиці з дотриманням обмежень унікальності та зовнішніх ключів. Перевірка через `SELECT` підтвердила, що всі 5 авторів збереглися з автоматично згенерованими `author_id` та часом створення `created_at`.

#### Крок 3. Безпечне оновлення записів

Перед зміною даних виконано перевірку через `SELECT`, після чого оновлено кількість примірників книги "Кобзар" з обов'язковою умовою `WHERE`.

```sql
-- Перевірка поточного стану книги перед оновленням
SELECT book_id, title, total_copies, available_copies
FROM books
WHERE book_id = 1;

-- Безпечне оновлення кількості доступних примірників з умовою WHERE
UPDATE books
SET available_copies = available_copies - 1
WHERE book_id = 1 AND available_copies > 0;

-- Перевірка кількості записів перед масовим оновленням за жанром
SELECT COUNT(*) AS poetry_books_count
FROM books
WHERE genre = 'Поезія';

-- Безпечне оновлення тільки для жанру "Поезія"
UPDATE books
SET total_copies = total_copies + 2
WHERE genre = 'Поезія';

-- Перевірка фінального стану книги після оновлень
SELECT book_id, title, genre, total_copies, available_copies
FROM books
WHERE book_id = 1;
```

![Скріншот 3](images/screenshot3.png)

**Пояснення:** Після обох оновлень у книги "Кобзар" кількість `total_copies` зросла з 10 до 12, а `available_copies` зменшилась з 8 до 7. Попередня перевірка через `SELECT` і чіткі умови `WHERE` захищають від випадкової зміни всіх рядків таблиці.

#### Крок 4. Операції з транзакціями

Оформлено видачу книги "Кобзар" читачу Олені Петренко в межах однієї транзакції `BEGIN ... COMMIT`.

```sql
BEGIN;

-- Додаємо запис про видачу книги
INSERT INTO lendings (book_id, reader_id, due_date)
VALUES (1, 1, CURRENT_DATE + INTERVAL '14 days');

-- Зменшуємо кількість доступних примірників
UPDATE books
SET available_copies = available_copies - 1
WHERE book_id = 1 AND available_copies > 0;

-- Підтверджуємо транзакцію
COMMIT;

-- Перевірка результату транзакції
SELECT
    l.lending_id,
    b.title,
    r.first_name || ' ' || r.last_name AS reader,
    l.lending_date,
    l.due_date,
    b.available_copies
FROM lendings l
JOIN books b ON l.book_id = b.book_id
JOIN readers r ON l.reader_id = r.reader_id
WHERE l.lending_id = 1;
```

![Скріншот 4](images/screenshot4.jpg)

**Пояснення:** Обидві операції (створення запису видачі `lending_id = 1` та зменшення `available_copies` з 7 до 6) виконались атомарно в одній транзакції. Якби будь-який запит завершився помилкою, зміни не зафіксувалися б частково.

#### Крок 5. Демонстрація ROLLBACK

Перевірено роботу відкату транзакції при спробі видалити автора, на якого посилаються книги в таблиці `books`.

```sql
BEGIN;

-- Спроба видалити автора, у якого є книги
DELETE FROM authors WHERE author_id = 1;
```

![Скріншот 5](images/screenshot5.png)

Після виникнення помилки `SQL state: 23001` виконано відкат транзакції та перевірку збереження запису:

```sql
-- Відкат аварійної транзакції
ROLLBACK;

-- Перевірка, що запис автора не змінився
SELECT * FROM authors WHERE author_id = 1;
```

![Скріншот 6](images/screenshot6.png)

**Пояснення:** Обмеження `ON DELETE RESTRICT` заблокувало видалення Тараса Шевченка, оскільки в таблиці `books` є книга "Кобзар" із `author_id = 1`. Після виконання `ROLLBACK` транзакція закрилась, а дані залишились без змін.

#### Крок 6. Безпечне видалення

Створено тестового неактивного читача без боргів і видалено його з перевіркою підзапитом на відсутність активних видач.

```sql
-- Перевірка неактивних читачів без активних видач
SELECT r.reader_id, r.first_name, r.last_name, r.status,
       COUNT(l.lending_id) AS active_lendings
FROM readers r
LEFT JOIN lendings l ON r.reader_id = l.reader_id AND l.return_date IS NULL
GROUP BY r.reader_id, r.first_name, r.last_name, r.status
HAVING COUNT(l.lending_id) = 0 AND r.status = 'Inactive';

-- Створюємо тестового неактивного читача для демонстрації видалення
INSERT INTO readers (first_name, last_name, email, library_card_number, status)
VALUES ('Тестовий', 'Читач', 'test@example.com', 'LIB-TEST-001', 'Inactive');

-- Безпечне видалення неактивних читачів без боргів
DELETE FROM readers
WHERE status = 'Inactive'
  AND reader_id NOT IN (
      SELECT DISTINCT reader_id
      FROM lendings
      WHERE return_date IS NULL
  )
RETURNING reader_id, first_name, last_name, status;
```

![Скріншот 7](images/screenshot7.jpg)

**Пояснення:** Конструкція `RETURNING` одразу повернула видалений запис (`reader_id = 5`, "Тестовий Читач"). Активні читачі та читачі з неповерненими книгами не були зачеплені завдяки умові `WHERE`.

### Рівень 2. Розширена функціональність

#### Крок 1. Додавання нових таблиць

Створено таблицю `reservations` для обліку бронювань (із `ON DELETE CASCADE`) та таблицю `audit_log` для зберігання історії змін у форматі `JSONB`.

```sql
-- Таблиця бронювань з каскадним видаленням
CREATE TABLE reservations (
    reservation_id SERIAL PRIMARY KEY,
    book_id INTEGER NOT NULL,
    reader_id INTEGER NOT NULL,
    reservation_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expiration_date TIMESTAMP NOT NULL,
    status VARCHAR(20) DEFAULT 'Active' CHECK (status IN ('Active', 'Fulfilled', 'Cancelled', 'Expired')),
    FOREIGN KEY (book_id) REFERENCES books(book_id) ON DELETE CASCADE,
    FOREIGN KEY (reader_id) REFERENCES readers(reader_id) ON DELETE CASCADE
);

-- Таблиця історії змін (аудит)
CREATE TABLE audit_log (
    log_id SERIAL PRIMARY KEY,
    table_name VARCHAR(50) NOT NULL,
    operation VARCHAR(10) NOT NULL,
    record_id INTEGER NOT NULL,
    old_data JSONB,
    new_data JSONB,
    changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    changed_by VARCHAR(100) DEFAULT CURRENT_USER
);

-- Перевірка структури створених таблиць
SELECT table_name, column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name IN ('reservations', 'audit_log')
ORDER BY table_name, ordinal_position;
```

![Скріншот 8](images/screenshot8.png)

**Пояснення:** Під час створення таблиць я випадково натиснув F5 два рази, тому при повторному запуску вивело повідомлення, що таблиці вже існують, і довелося показати структуру вже створених таблиць через `information_schema.columns`. У виводі видно всі 14 стовпців обох таблиць разом із типами даних.

#### Крок 2. Складні транзакції

Реалізовано повернення книги в одній транзакції: проставлення `return_date`, збільшення `available_copies` та автоматичне переведення активного бронювання у статус `Fulfilled`.

```sql
-- Підготовка: створюємо активне бронювання на книгу 1 для читача 2
INSERT INTO reservations (book_id, reader_id, expiration_date)
VALUES (1, 2, CURRENT_TIMESTAMP + INTERVAL '3 days');

BEGIN;

-- 1. Оновлюємо запис про видачу (фіксуємо дату повернення)
UPDATE lendings
SET return_date = CURRENT_DATE
WHERE lending_id = 1 AND return_date IS NULL;

-- 2. Збільшуємо кількість доступних примірників книги
UPDATE books
SET available_copies = available_copies + 1
WHERE book_id = (SELECT book_id FROM lendings WHERE lending_id = 1);

-- 3. Знаходимо найперше активне бронювання на цю книгу та позначаємо як виконане
UPDATE reservations
SET status = 'Fulfilled'
WHERE reservation_id = (
    SELECT reservation_id
    FROM reservations
    WHERE book_id = (SELECT book_id FROM lendings WHERE lending_id = 1)
      AND status = 'Active'
    ORDER BY reservation_date
    LIMIT 1
);

COMMIT;

-- Перевірка результату складної транзакції
SELECT
    l.lending_id,
    b.title,
    r1.first_name || ' ' || r1.last_name AS borrower,
    l.return_date,
    b.available_copies,
    r2.first_name || ' ' || r2.last_name AS next_reader,
    res.status AS reservation_status
FROM lendings l
JOIN books b ON l.book_id = b.book_id
JOIN readers r1 ON l.reader_id = r1.reader_id
LEFT JOIN reservations res ON b.book_id = res.book_id AND res.reservation_id = 1
LEFT JOIN readers r2 ON res.reader_id = r2.reader_id
WHERE l.lending_id = 1;
```

![Скріншот 9](images/screenshot9.jpg)

**Пояснення:** Усі три оновлення у таблицях `lendings`, `books` та `reservations` виконались узгоджено. У книзі "Кобзар" кількість `available_copies` повернулась до 7, а бронювання для Андрія Коваленка отримало статус `Fulfilled`.

#### Крок 3. Використання SAVEPOINT

Продемонстровано частковий відкат транзакції за допомогою точок збереження `SAVEPOINT` при спробі вставити книгу з дублікатом ISBN.

```sql
BEGIN;

-- Додаємо нового автора
INSERT INTO authors (first_name, last_name, birth_year, country)
VALUES ('Ольга', 'Кобилянська', 1863, 'Україна');

SAVEPOINT after_author;

-- Додаємо першу книгу
INSERT INTO books (isbn, title, author_id, publication_year, genre, total_copies, available_copies)
VALUES ('978-966-03-4566-7', 'Земля', currval('authors_author_id_seq'), 1902, 'Роман', 3, 3);

SAVEPOINT after_first_book;

-- Навмисна помилка: спроба додати книгу з тим самим ISBN
INSERT INTO books (isbn, title, author_id, publication_year, genre)
VALUES ('978-966-03-4566-7', 'Інша книга', currval('authors_author_id_seq'), 1905, 'Роман');
```

![Скріншот 10](images/screenshot10.jpg)

Після помилки унікальності `SQL state: 23505` виконано відкат до `after_first_book`, додано другу книгу з унікальним ISBN та підтверджено транзакцію:

```sql
-- Відкат тільки до точки після першої книги
ROLLBACK TO SAVEPOINT after_first_book;

-- Додаємо другу книгу з унікальним ISBN
INSERT INTO books (isbn, title, author_id, publication_year, genre, total_copies, available_copies)
VALUES ('978-966-03-4567-4', 'Царівна', currval('authors_author_id_seq'), 1896, 'Повість', 2, 2);

COMMIT;

-- Перевірка результату
SELECT a.author_id, a.first_name, a.last_name, b.book_id, b.title, b.isbn
FROM authors a
JOIN books b ON a.author_id = b.author_id
WHERE a.author_id = currval('authors_author_id_seq')
ORDER BY b.book_id;
```

![Скріншот 11](images/screenshot11.png)

**Пояснення:** Завдяки `SAVEPOINT` вдалося відкотити лише помилкову вставку дубліката ISBN, не втрачаючи доданого автора (`author_id = 8`, Ольга Кобилянська) та її першої книги "Земля" (`book_id = 10`). Після цього успішно додалась друга книга "Царівна" (`book_id = 12`).

#### Крок 4. Каскадні операції

Перевірено роботу `ON DELETE CASCADE` на зв'язку між `books` та `reservations`.

```sql
BEGIN;

-- Створюємо тестового автора, книгу та бронювання
INSERT INTO authors (first_name, last_name, birth_year, country)
VALUES ('Тестовий', 'Автор', 1900, 'Україна');

INSERT INTO books (isbn, title, author_id, publication_year, genre, total_copies, available_copies)
VALUES ('978-966-00-0000-0', 'Тестова книга', currval('authors_author_id_seq'), 2000, 'Тест', 1, 0);

INSERT INTO reservations (book_id, reader_id, expiration_date)
VALUES (currval('books_book_id_seq'), 1, CURRENT_TIMESTAMP + INTERVAL '7 days');

COMMIT;

-- Перевіряємо зв'язок перед видаленням
SELECT b.book_id, b.title, b.isbn, r.reservation_id, r.status
FROM books b
LEFT JOIN reservations r ON b.book_id = r.book_id
WHERE b.isbn = '978-966-00-0000-0';

-- Видаляємо книгу (бронювання видаляється автоматично через ON DELETE CASCADE)
DELETE FROM books
WHERE isbn = '978-966-00-0000-0';

-- Видаляємо тестового автора (тепер у нього немає книг)
DELETE FROM authors
WHERE author_id = currval('authors_author_id_seq');

-- Перевіряємо, що книга і бронювання видалились
SELECT
    (SELECT COUNT(*) FROM books WHERE isbn = '978-966-00-0000-0') AS test_books_left,
    (SELECT COUNT(*) FROM reservations WHERE book_id = currval('books_book_id_seq')) AS test_reservations_left;
```

![Скріншот 12](images/screenshot12.jpg)

**Пояснення:** При видаленні тестової книги пов'язаний запис у таблиці `reservations` видалився автоматично, що підтвердили нульові значення обох лічильників. Після видалення книги вдалося без помилок видалити і тестового автора.

#### Крок 5. Тригери для аудиту

Створено тригерну функцію `log_books_changes()` і тригер `books_audit_trigger` для автоматичного запису операцій `INSERT`, `UPDATE` та `DELETE` у таблицю `audit_log`.

```sql
-- Функція тригера для логування змін у таблиці books
CREATE OR REPLACE FUNCTION log_books_changes()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO audit_log (table_name, operation, record_id, new_data)
        VALUES ('books', 'INSERT', NEW.book_id, row_to_json(NEW)::jsonb);
    ELSIF TG_OP = 'UPDATE' THEN
        INSERT INTO audit_log (table_name, operation, record_id, old_data, new_data)
        VALUES ('books', 'UPDATE', NEW.book_id, row_to_json(OLD)::jsonb, row_to_json(NEW)::jsonb);
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO audit_log (table_name, operation, record_id, old_data)
        VALUES ('books', 'DELETE', OLD.book_id, row_to_json(OLD)::jsonb);
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- Створення тригера
CREATE TRIGGER books_audit_trigger
AFTER INSERT OR UPDATE OR DELETE ON books
FOR EACH ROW
EXECUTE FUNCTION log_books_changes();

-- Тестування INSERT, UPDATE та DELETE
INSERT INTO books (isbn, title, author_id, publication_year, genre, total_copies, available_copies)
VALUES ('978-966-03-9999-9', 'Нова книга', 2, 2024, 'Сучасна', 5, 5);

UPDATE books
SET available_copies = available_copies - 1
WHERE isbn = '978-966-03-9999-9';

DELETE FROM books
WHERE isbn = '978-966-03-9999-9';

-- Перегляд логу змін
SELECT
    log_id,
    operation,
    record_id,
    COALESCE(new_data->>'title', old_data->>'title') AS title,
    old_data->>'available_copies' AS old_copies,
    new_data->>'available_copies' AS new_copies,
    to_char(changed_at, 'YYYY-MM-DD HH24:MI:SS') AS changed_time,
    changed_by
FROM audit_log
WHERE table_name = 'books'
ORDER BY log_id DESC
LIMIT 10;
```

![Скріншот 13](images/screenshot13.jpg)

**Пояснення:** Тригер автоматично зафіксував усі три дії над книгою `record_id = 14` ("Нова книга"): додавання (5 примірників), оновлення (5 -> 4) та видалення. У таблиці збереглися старі та нові дані у JSONB, точний час і користувач `postgres`.

#### Крок 6. Блокування записів

Для перевірки паралельного доступу використано `SELECT ... FOR UPDATE` у двох вкладках одночасно.

Перша сесія блокує рядок `book_id = 1`, імітує затримку на 8 секунд і зменшує `available_copies`:

```sql
-- Сесія 1: блокування запису з затримкою
BEGIN;
SELECT book_id, title, available_copies FROM books WHERE book_id = 1 FOR UPDATE;
SELECT pg_sleep(8);
UPDATE books SET available_copies = available_copies - 1 WHERE book_id = 1 RETURNING book_id, available_copies;
COMMIT;
```

![Скріншот 14](images/screenshot14.png)

Друга сесія звертається до того самого запису через `FOR UPDATE` і виконує оновлення після звільнення блокування:

```sql
-- Сесія 2: оновлення того самого запису з блокуванням
BEGIN;
SELECT book_id, title, available_copies FROM books WHERE book_id = 1 FOR UPDATE;
UPDATE books SET available_copies = available_copies - 1 WHERE book_id = 1 RETURNING book_id, title, available_copies;
COMMIT;
```

![Скріншот 15](images/screenshot15.png)

**Пояснення:** Перша транзакція виконувалась 8 секунд і утримувала блокування рядка, а друга сесія оновила запис одразу після її `COMMIT`. Такий підхід запобігає проблемі втрачених оновлень при одночасній роботі кількох клієнтів.

### Рівень 3. Розширені можливості та аудит

#### Крок 1. Система версіонування

Створено таблицю `books_versions`, тригер `book_versioning_trigger` та функцію `get_book_version()` для отримання стану книги на вказаний момент часу.

```sql
-- Таблиця версій книг
CREATE TABLE books_versions (
    version_id SERIAL PRIMARY KEY,
    book_id INTEGER NOT NULL,
    version_number INTEGER NOT NULL,
    data JSONB NOT NULL,
    valid_from TIMESTAMP DEFAULT clock_timestamp(),
    valid_to TIMESTAMP,
    created_by VARCHAR(100) DEFAULT CURRENT_USER,
    UNIQUE(book_id, version_number)
);

-- Функція створення нової версії
CREATE OR REPLACE FUNCTION create_book_version()
RETURNS TRIGGER AS $$
DECLARE
    v_version_number INTEGER;
BEGIN
    UPDATE books_versions
    SET valid_to = clock_timestamp()
    WHERE book_id = NEW.book_id AND valid_to IS NULL;

    SELECT COALESCE(MAX(version_number), 0) + 1
    INTO v_version_number
    FROM books_versions
    WHERE book_id = NEW.book_id;

    INSERT INTO books_versions (book_id, version_number, data, valid_from)
    VALUES (NEW.book_id, v_version_number, row_to_json(NEW)::jsonb, clock_timestamp());

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER book_versioning_trigger
AFTER INSERT OR UPDATE ON books
FOR EACH ROW
EXECUTE FUNCTION create_book_version();

-- Функція отримання версії на певну дату
CREATE OR REPLACE FUNCTION get_book_version(p_book_id INTEGER, p_date TIMESTAMP)
RETURNS JSONB AS $$
BEGIN
    RETURN (
        SELECT data
        FROM books_versions
        WHERE book_id = p_book_id
          AND valid_from <= p_date
          AND (valid_to IS NULL OR valid_to > p_date)
        LIMIT 1
    );
END;
$$ LANGUAGE plpgsql;

-- Тестування версіонування
INSERT INTO books (isbn, title, author_id, publication_year, genre, total_copies, available_copies)
VALUES ('978-966-03-7777-7', 'Версійована книга', 3, 2020, 'Тест', 10, 10);

SELECT pg_sleep(1);
UPDATE books SET available_copies = 8 WHERE isbn = '978-966-03-7777-7';

SELECT pg_sleep(1);
UPDATE books SET available_copies = 5, genre = 'Оновлений жанр' WHERE isbn = '978-966-03-7777-7';

-- Перегляд історії версій
SELECT
    version_id,
    book_id,
    version_number,
    data->>'title' AS title,
    data->>'available_copies' AS copies,
    data->>'genre' AS genre,
    to_char(valid_from, 'YYYY-MM-DD HH24:MI:SS') AS valid_from,
    to_char(valid_to, 'YYYY-MM-DD HH24:MI:SS') AS valid_to
FROM books_versions
WHERE book_id = (SELECT book_id FROM books WHERE isbn = '978-966-03-7777-7')
ORDER BY version_number;
```

![Скріншот 16](images/screenshot16.jpg)

**Пояснення:** Для книги `book_id = 15` автоматично зберіглись усі 3 версії (10 -> 8 -> 5 примірників та зміна жанру). Попередні версії отримали часову мітку закриття `valid_to`, а актуальна 3-тя версія має `valid_to = NULL`.

#### Крок 2. Відкладені операції

Створено таблицю `scheduled_operations` та функцію `execute_scheduled_operations()`, яка виконує заплановані дії, коли настає час `scheduled_for`.

```sql
-- Таблиця відкладених операцій
CREATE TABLE scheduled_operations (
    operation_id SERIAL PRIMARY KEY,
    operation_type VARCHAR(50) NOT NULL,
    target_table VARCHAR(50) NOT NULL,
    operation_data JSONB NOT NULL,
    scheduled_for TIMESTAMP NOT NULL,
    status VARCHAR(20) DEFAULT 'Pending' CHECK (status IN ('Pending', 'Executed', 'Failed', 'Cancelled')),
    executed_at TIMESTAMP,
    error_message TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Функція виконання відкладених операцій
CREATE OR REPLACE FUNCTION execute_scheduled_operations()
RETURNS INTEGER AS $$
DECLARE
    v_operation RECORD;
    v_count INTEGER := 0;
BEGIN
    FOR v_operation IN
        SELECT * FROM scheduled_operations
        WHERE status = 'Pending' AND scheduled_for <= CURRENT_TIMESTAMP
    LOOP
        BEGIN
            CASE v_operation.operation_type
                WHEN 'UPDATE_BOOK_STATUS' THEN
                    UPDATE books
                    SET available_copies = (v_operation.operation_data->>'available_copies')::INTEGER
                    WHERE book_id = (v_operation.operation_data->>'book_id')::INTEGER;

                WHEN 'EXPIRE_RESERVATION' THEN
                    UPDATE reservations
                    SET status = 'Expired'
                    WHERE reservation_id = (v_operation.operation_data->>'reservation_id')::INTEGER;

                WHEN 'BLOCK_READER' THEN
                    UPDATE readers
                    SET status = 'Blocked'
                    WHERE reader_id = (v_operation.operation_data->>'reader_id')::INTEGER;
            END CASE;

            UPDATE scheduled_operations
            SET status = 'Executed', executed_at = CURRENT_TIMESTAMP
            WHERE operation_id = v_operation.operation_id;

            v_count := v_count + 1;
        EXCEPTION WHEN OTHERS THEN
            UPDATE scheduled_operations
            SET status = 'Failed',
                executed_at = CURRENT_TIMESTAMP,
                error_message = SQLERRM
            WHERE operation_id = v_operation.operation_id;
        END;
    END LOOP;

    RETURN v_count;
END;
$$ LANGUAGE plpgsql;

-- Створюємо бронювання та плануємо 2 операції
INSERT INTO reservations (book_id, reader_id, expiration_date, status)
VALUES (2, 3, CURRENT_TIMESTAMP + INTERVAL '1 minute', 'Active');

INSERT INTO scheduled_operations (operation_type, target_table, operation_data, scheduled_for)
VALUES
    ('EXPIRE_RESERVATION', 'reservations', jsonb_build_object('reservation_id', currval('reservations_reservation_id_seq')), CURRENT_TIMESTAMP - INTERVAL '1 second'),
    ('BLOCK_READER', 'readers', '{"reader_id": 4}'::jsonb, CURRENT_TIMESTAMP + INTERVAL '5 minutes');

-- Виконуємо заплановані операції
SELECT execute_scheduled_operations() AS executed_count;

-- Перевіряємо результат
SELECT operation_id, operation_type, status, scheduled_for, executed_at
FROM scheduled_operations
ORDER BY operation_id;
```

![Скріншот 17](images/screenshot17.jpg)

**Пояснення:** Перша операція (`EXPIRE_RESERVATION`), час якої вже настав, перейшла у статус `Executed` із заповненим полем `executed_at`. Друга операція (`BLOCK_READER`), запланована на 5 хвилин уперед, залишилась у статусі `Pending`.

#### Крок 3. Складна бізнес-логіка

Реалізовано функцію `extend_lending()` для продовження терміну видачі з перевіркою статусу читача та наявності прострочених книг, і протестовано всі 3 сценарії.

```sql
-- Процедура продовження терміну видачі
CREATE OR REPLACE FUNCTION extend_lending(
    p_lending_id INTEGER,
    p_days INTEGER DEFAULT 7
)
RETURNS TABLE (
    success BOOLEAN,
    message TEXT,
    new_due_date DATE
) AS $$
DECLARE
    v_reader_status VARCHAR(20);
    v_overdue_count INTEGER;
    v_current_due_date DATE;
    v_reader_id INTEGER;
BEGIN
    SELECT r.status, l.due_date, l.reader_id
    INTO v_reader_status, v_current_due_date, v_reader_id
    FROM lendings l
    JOIN readers r ON l.reader_id = r.reader_id
    WHERE l.lending_id = p_lending_id AND l.return_date IS NULL;

    IF NOT FOUND THEN
        RETURN QUERY SELECT FALSE, 'Видача не знайдена або книга вже повернена'::TEXT, NULL::DATE;
        RETURN;
    END IF;

    IF v_reader_status = 'Blocked' THEN
        RETURN QUERY SELECT FALSE, 'Читач заблокований'::TEXT, NULL::DATE;
        RETURN;
    END IF;

    SELECT COUNT(*)
    INTO v_overdue_count
    FROM lendings
    WHERE reader_id = v_reader_id
      AND return_date IS NULL
      AND due_date < CURRENT_DATE;

    IF v_overdue_count > 0 THEN
        RETURN QUERY SELECT FALSE, 'У читача є прострочені книги'::TEXT, NULL::DATE;
        RETURN;
    END IF;

    UPDATE lendings
    SET due_date = due_date + p_days
    WHERE lending_id = p_lending_id;

    RETURN QUERY SELECT TRUE, 'Термін продовжено'::TEXT, (v_current_due_date + p_days)::DATE;
END;
$$ LANGUAGE plpgsql;

-- Тестування 3-х сценаріїв
CREATE TEMP TABLE test_extend_results (
    test_case TEXT,
    success BOOLEAN,
    message TEXT,
    new_due_date DATE
);

INSERT INTO lendings (book_id, reader_id, due_date)
VALUES (2, 2, CURRENT_DATE + INTERVAL '7 days');

-- Тест 1: Успішне продовження
INSERT INTO test_extend_results
SELECT '1. Успішне продовження (+14 днів)', * FROM extend_lending(currval('lendings_lending_id_seq')::INTEGER, 14);

-- Тест 2: Заблокований читач
UPDATE readers SET status = 'Blocked' WHERE reader_id = 2;
INSERT INTO test_extend_results
SELECT '2. Читач заблокований', * FROM extend_lending(currval('lendings_lending_id_seq')::INTEGER, 7);

-- Тест 3: Є прострочена книга
UPDATE readers SET status = 'Active' WHERE reader_id = 2;
INSERT INTO lendings (book_id, reader_id, lending_date, due_date)
VALUES (3, 2, CURRENT_DATE - INTERVAL '20 days', CURRENT_DATE - INTERVAL '5 days');
INSERT INTO test_extend_results
SELECT '3. Прострочені книги', * FROM extend_lending(currval('lendings_lending_id_seq')::INTEGER - 1, 7);

SELECT * FROM test_extend_results;
```

![Скріншот 18](images/screenshot18.jpg)

**Пояснення:** Функція коректно обробила всі три випадки: спочатку продовжила термін до `2027-01-03` (`true`), а потім відхилила запит для заблокованого читача та за наявності простроченої книги (`false`).

#### Крок 4. Система прав доступу

Створено ролі `librarian_read`, `librarian_write`, `library_admin` та користувачів `librarian1`, `librarian2`, `admin1` із розмежуванням прав. Для тригерних функцій аудиту та версіонування увімкнено `SECURITY DEFINER`, щоб користувач із правами запису міг оновлювати `books` без прямого доступу до системних таблиць логів.

```sql
-- Тригерні функції виконуються з правами власника
ALTER FUNCTION log_books_changes() SECURITY DEFINER;
ALTER FUNCTION create_book_version() SECURITY DEFINER;

-- Створення ролей
CREATE ROLE librarian_read;
CREATE ROLE librarian_write;
CREATE ROLE library_admin;

-- Надання прав
GRANT SELECT ON ALL TABLES IN SCHEMA public TO librarian_read;

GRANT SELECT, INSERT, UPDATE ON books, lendings, reservations TO librarian_write;
GRANT DELETE ON reservations TO librarian_write;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO librarian_write;

GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO library_admin;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO library_admin;

-- Створення користувачів та призначення ролей
CREATE USER librarian1 WITH PASSWORD 'secure_password1';
CREATE USER librarian2 WITH PASSWORD 'secure_password2';
CREATE USER admin1 WITH PASSWORD 'admin_password';

GRANT librarian_read TO librarian1;
GRANT librarian_write TO librarian2;
GRANT library_admin TO admin1;

-- Тест роботи під роллю librarian2
SET ROLE librarian2;
UPDATE books SET available_copies = 5 WHERE book_id = 1;
RESET ROLE;

-- Перевірка створених ролей та користувачів
SELECT rolname, rolcanlogin, rolsuper
FROM pg_roles
WHERE rolname IN ('librarian_read', 'librarian_write', 'library_admin', 'librarian1', 'librarian2', 'admin1')
ORDER BY rolcanlogin, rolname;
```

![Скріншот 19](images/screenshot19.png)

**Пояснення:** Усі 3 групові ролі (`rolcanlogin = false`) і 3 облікові записи користувачів (`rolcanlogin = true`) створено коректно. Оновлення таблиці `books` від імені `librarian2` пройшло успішно разом зі спрацюванням тригерів.

#### Крок 5. Автоматичне відновлення (контрольні точки)

Реалізовано таблицю `backup_points` та функції `create_backup_point()` і `restore_from_backup()` для збереження знімків даних у JSONB та відновлення з них.

```sql
-- Таблиця контрольних точок
CREATE TABLE backup_points (
    backup_id SERIAL PRIMARY KEY,
    backup_name VARCHAR(100) NOT NULL,
    backup_timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    description TEXT,
    data_snapshot JSONB
);

-- Функція створення контрольної точки
CREATE OR REPLACE FUNCTION create_backup_point(p_name VARCHAR, p_description TEXT DEFAULT NULL)
RETURNS INTEGER AS $$
DECLARE
    v_backup_id INTEGER;
    v_snapshot JSONB;
BEGIN
    SELECT jsonb_build_object(
        'authors',  (SELECT jsonb_agg(row_to_json(a)) FROM authors a),
        'readers',  (SELECT jsonb_agg(row_to_json(r)) FROM readers r),
        'books',    (SELECT jsonb_agg(row_to_json(b)) FROM books b),
        'lendings', (SELECT jsonb_agg(row_to_json(l)) FROM lendings l)
    ) INTO v_snapshot;

    INSERT INTO backup_points (backup_name, description, data_snapshot)
    VALUES (p_name, p_description, v_snapshot)
    RETURNING backup_id INTO v_backup_id;

    RETURN v_backup_id;
END;
$$ LANGUAGE plpgsql;

-- Функція відновлення з контрольної точки
CREATE OR REPLACE FUNCTION restore_from_backup(p_backup_id INTEGER)
RETURNS BOOLEAN AS $$
DECLARE
    v_snapshot JSONB;
    v_record JSONB;
BEGIN
    SELECT data_snapshot INTO v_snapshot
    FROM backup_points
    WHERE backup_id = p_backup_id;

    IF v_snapshot IS NULL THEN
        RAISE EXCEPTION 'Backup point not found';
    END IF;

    TRUNCATE TABLE lendings, books, readers, authors CASCADE;

    FOR v_record IN SELECT * FROM jsonb_array_elements(COALESCE(v_snapshot->'authors', '[]'::jsonb)) LOOP
        INSERT INTO authors SELECT * FROM jsonb_populate_record(NULL::authors, v_record);
    END LOOP;

    FOR v_record IN SELECT * FROM jsonb_array_elements(COALESCE(v_snapshot->'readers', '[]'::jsonb)) LOOP
        INSERT INTO readers SELECT * FROM jsonb_populate_record(NULL::readers, v_record);
    END LOOP;

    FOR v_record IN SELECT * FROM jsonb_array_elements(COALESCE(v_snapshot->'books', '[]'::jsonb)) LOOP
        INSERT INTO books SELECT * FROM jsonb_populate_record(NULL::books, v_record);
    END LOOP;

    FOR v_record IN SELECT * FROM jsonb_array_elements(COALESCE(v_snapshot->'lendings', '[]'::jsonb)) LOOP
        INSERT INTO lendings SELECT * FROM jsonb_populate_record(NULL::lendings, v_record);
    END LOOP;

    RETURN TRUE;
END;
$$ LANGUAGE plpgsql;

-- Створення контрольної точки
SELECT create_backup_point('Before major update', 'Backup before system upgrade') AS created_backup_id;

-- Перегляд контрольних точок
SELECT backup_id, backup_name, backup_timestamp, description,
       jsonb_array_length(data_snapshot->'books') AS books_in_snapshot,
       jsonb_array_length(data_snapshot->'authors') AS authors_in_snapshot
FROM backup_points;
```

![Скріншот 20](images/screenshot20.jpg)

**Пояснення:** Створено контрольну точку `backup_id = 1` ("Before major update"), яка зафіксувала знімок усіх основних таблиць, зокрема 8 книг та 6 авторів. За потреби функція `restore_from_backup(1)` дозволяє відновити таблиці до цього стану.

#### Крок 6. Інтерфейс перегляду історії змін

Створено представлення `books_change_history` для зрозумілого перегляду історії змін книг і функцію `get_changes_report()` для зведення за період.

```sql
-- Представлення для перегляду історії змін книг
CREATE OR REPLACE VIEW books_change_history AS
SELECT
    a.log_id,
    a.operation,
    a.record_id AS book_id,
    COALESCE(a.new_data->>'title', a.old_data->>'title') AS title,
    CASE
        WHEN a.operation = 'INSERT' THEN 'Додано нову книгу'
        WHEN a.operation = 'UPDATE' THEN
            'Оновлено: ' ||
            CASE
                WHEN a.old_data->>'available_copies' IS DISTINCT FROM a.new_data->>'available_copies'
                THEN 'Доступні примірники: ' || COALESCE(a.old_data->>'available_copies', 'NULL') || ' -> ' || COALESCE(a.new_data->>'available_copies', 'NULL')
                ELSE 'Інші поля'
            END
        WHEN a.operation = 'DELETE' THEN 'Видалено книгу'
    END AS change_description,
    a.changed_at,
    a.changed_by
FROM audit_log a
WHERE a.table_name = 'books'
ORDER BY a.changed_at DESC;

-- Функція отримання звіту змін за період
CREATE OR REPLACE FUNCTION get_changes_report(
    p_start_date TIMESTAMP,
    p_end_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP
)
RETURNS TABLE (
    change_date DATE,
    total_changes BIGINT,
    inserts BIGINT,
    updates BIGINT,
    deletes BIGINT
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        DATE(changed_at) AS change_date,
        COUNT(*) AS total_changes,
        COUNT(*) FILTER (WHERE operation = 'INSERT') AS inserts,
        COUNT(*) FILTER (WHERE operation = 'UPDATE') AS updates,
        COUNT(*) FILTER (WHERE operation = 'DELETE') AS deletes
    FROM audit_log
    WHERE changed_at BETWEEN p_start_date AND p_end_date
    GROUP BY DATE(changed_at)
    ORDER BY change_date DESC;
END;
$$ LANGUAGE plpgsql;

-- Перегляд історії змін через представлення
SELECT * FROM books_change_history LIMIT 10;
```

![Скріншот 21](images/screenshot21.jpg)

**Пояснення:** Представлення `books_change_history` виводить читабельний опис кожної зміни на основі сирих JSONB-даних з `audit_log`. У вибірці видно всі виконані операції додавання, оновлення кількості примірників і видалення книг.

## Висновки

Під час виконання лабораторної роботи створено базу даних бібліотеки з обмеженнями цілісності та відпрацьовано безпечні операції `INSERT`, `UPDATE` і `DELETE`. На практиці перевірено роботу транзакцій (`BEGIN`, `COMMIT`, `ROLLBACK`), точок збереження `SAVEPOINT`, каскадного видалення `ON DELETE CASCADE` та блокування записів `FOR UPDATE`. Також реалізовано аудит через тригери, версіонування записів, відкладені операції, бізнес-логіку у функціях, систему ролей, контрольні точки та представлення історії змін.

- **Самооцінка:** 5
- **Обґрунтування:** Виконав усі завдання трьох рівнів складності, налаштував обмеження цілісності, транзакції з SAVEPOINT, тригери аудиту, версіонування та процедури, тому хочу оцінку 5.
