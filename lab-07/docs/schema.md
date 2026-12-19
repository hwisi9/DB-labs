# Документна схема бази даних `blog_system` (MongoDB)

Лабораторна робота №7 (Рівень 3) — Блог-система.

## Застосовані патерни проєктування NoSQL

1. **Гібридний підхід (Embedded + Reference):**
   - У документах `posts` вбудовані компактні знімки автора (`author: { user_id, username, avatar_url }`) і категорії (`category: { category_id, name, slug }`), щоб відображати стрічку та картки постів одним запитом без `$lookup`.
   - Повні профілі користувачів та ієрархія категорій зберігаються в окремих колекціях `users` і `categories` та пов'язуються через `ObjectId`.
2. **Патерн Computed (попередньо обчислені лічильники):**
   - `users.statistics` (`posts_count`, `comments_count`)
   - `categories.statistics` (`posts_count`)
   - `posts.statistics` (`views`, `likes`, `dislikes`, `rating_score`, `comments_count`)
   Це дозволяє будувати списки, сортування та більшість агрегацій без повторного сканування вкладених масивів.
3. **Рекурсивне дерево (Embedded Tree):**
   - Коментарі в `posts.comments` містять масив `replies: [...]` тієї самої структури, що дозволяє зберігати й відображати багаторівневі гілки обговорень.
4. **Патерн Versioning (історія редагувань):**
   - Окрема колекція `post_versions` зберігає незмінні знімки кожної версії статті (`version: 1, 2, 3, ...`), щоб сам документ `posts` залишався компактним для читання стрічки.
5. **Окремий потік сповіщень (Outbox / Feed pattern):**
   - Колекція `notifications` зберігає події про нові коментарі та відповіді для авторів із індексом за `(recipient_id, is_read, created_at)`.

---

## Опис колекцій

### 1. `users`
| Поле | Тип BSON | Обмеження / Опис |
| :--- | :--- | :--- |
| `_id` | `ObjectId` | Первинний ключ |
| `username` | `string` | Обов'язкове, унікальне, 3–30 символів |
| `email` | `string` | Обов'язкове, унікальне, валідний формат email |
| `password_hash` | `string` | Обов'язкове, `minLength: 60` (bcrypt-сумісний хеш) |
| `role` | `string` | Обов'язкове, `enum: ["admin", "author", "reader"]` |
| `profile` | `object` | `{ full_name, bio, avatar_url, website }` |
| `statistics` | `object` | `{ posts_count: int >= 0, comments_count: int >= 0 }` |
| `created_at` | `date` | Обов'язкове, дата реєстрації |
| `last_login` | `date` | Дата останнього входу |
| `status` | `string` | `enum: ["active", "suspended", "deleted"]` |

**Індекси `users`:**
- `{ username: 1 }` (`unique: true`)
- `{ email: 1 }` (`unique: true`)
- `{ created_at: -1 }`
- `{ role: 1 }`

---

### 2. `categories`
| Поле | Тип BSON | Обмеження / Опис |
| :--- | :--- | :--- |
| `_id` | `ObjectId` | Первинний ключ |
| `name` | `string` | Обов'язкове, унікальне, 2–50 символів |
| `slug` | `string` | Обов'язкове, унікальне, `^[a-z0-9-]+$` |
| `description` | `string` | Опис категорії |
| `parent_id` | `ObjectId \| null` | Посилання на батьківську категорію (для вкладеності) |
| `statistics` | `object` | `{ posts_count: int >= 0 }` |
| `created_at` | `date` | Обов'язкове, дата створення |

**Індекси `categories`:**
- `{ slug: 1 }` (`unique: true`)
- `{ name: 1 }` (`unique: true`)

---

### 3. `posts`
| Поле | Тип BSON | Обмеження / Опис |
| :--- | :--- | :--- |
| `_id` | `ObjectId` | Первинний ключ |
| `title` | `string` | Обов'язкове, 3–200 символів |
| `slug` | `string` | Обов'язкове, унікальне, `^[a-z0-9-]+$` |
| `content` | `string` | Обов'язкове, `minLength: 100` |
| `excerpt` | `string` | Короткий опис для карток |
| `author` | `object` | Обов'язкове, `{ user_id: ObjectId, username: string, avatar_url: string }` |
| `category` | `object` | Обов'язкове, `{ category_id: ObjectId, name: string, slug: string }` |
| `tags` | `array<string>` | Список тегів (нижній регістр) |
| `featured_image` | `string` | URL зображення-обкладинки |
| `status` | `string` | Обов'язкове, `enum: ["draft", "published", "archived"]` |
| `location` | `object` | GeoJSON Point: `{ type: "Point", coordinates: [lng, lat], city: string }` |
| `version` | `int` | Поточний номер версії (`>= 1`) |
| `comments` | `array<object>` | Рекурсивна структура: `{ comment_id, author: { user_id, username }, text, created_at, status: "pending\|approved\|rejected", likes, replies: [...] }` |
| `statistics` | `object` | `{ views, likes, dislikes, rating_score, comments_count }` |
| `created_at` | `date` | Обов'язкове |
| `updated_at` | `date` | Дата останнього редагування |
| `published_at` | `date \| null` | Дата публікації |

**Індекси `posts`:**
- `{ slug: 1 }` (`unique: true`)
- `{ "author.user_id": 1, created_at: -1 }`
- `{ "category.category_id": 1, status: 1 }`
- `{ status: 1, published_at: -1 }`
- Частковий `{ created_at: -1 }` (`partialFilterExpression: { status: "published" }`)
- Multikey `{ tags: 1 }`
- Повнотекстовий `{ title: "text", content: "text", excerpt: "text" }` (`default_language: "none"`, `weights: { title: 10, excerpt: 5, content: 1 }`)
- Геопросторовий `{ location: "2dsphere" }`

---

### 4. `post_versions` (версіонування постів)
| Поле | Тип BSON | Обмеження / Опис |
| :--- | :--- | :--- |
| `_id` | `ObjectId` | Первинний ключ |
| `post_id` | `ObjectId` | Обов'язкове, посилання на `posts._id` |
| `version` | `int` | Обов'язкове, `>= 1` |
| `title` | `string` | Заголовок у цій версії |
| `content` | `string` | Повний текст у цій версії |
| `excerpt` | `string` | Короткий опис |
| `tags` | `array<string>` | Теги |
| `category` | `object` | Категорія на момент версії |
| `location` | `object` | Геолокація на момент версії |
| `status` | `string` | `draft \| published \| archived` |
| `change_summary` | `string` | Короткий опис змін |
| `edited_by` | `object` | `{ user_id: ObjectId, username: string }` |
| `edited_at` | `date` | Час збереження версії |

**Індекси `post_versions`:**
- `{ post_id: 1, version: -1 }` (`unique: true`)

---

### 5. `notifications` (сповіщення для авторів)
| Поле | Тип BSON | Обмеження / Опис |
| :--- | :--- | :--- |
| `_id` | `ObjectId` | Первинний ключ |
| `recipient_id` | `ObjectId` | Обов'язкове, отримувач (`users._id`) |
| `post_id` | `ObjectId` | Обов'язкове, пов'язаний пост |
| `post_title` | `string` | Заголовок посту |
| `comment_id` | `ObjectId` | ID коментаря або відповіді |
| `actor` | `object` | Обов'язкове, `{ user_id: ObjectId, username: string }` |
| `type` | `string` | Обов'язкове, `enum: ["new_comment", "comment_reply"]` |
| `message` | `string` | Обов'язкове, текст сповіщення |
| `is_read` | `bool` | Обов'язкове, ознака прочитання |
| `created_at` | `date` | Обов'язкове |

**Індекси `notifications`:**
- `{ recipient_id: 1, is_read: 1, created_at: -1 }`
