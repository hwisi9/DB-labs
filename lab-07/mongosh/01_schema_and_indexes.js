// Крок 1-3: Створення БД blog_system, колекцій із $jsonSchema валідацією,
// негативні тести валідації (код 121) та індекси для оптимізації.

const blogDb = db.getSiblingDB("blog_system");
blogDb.dropDatabase();

print("=== Створення колекцій із $jsonSchema валідацією ===");

// 1. Колекція users
blogDb.createCollection("users", {
  validationLevel: "strict",
  validationAction: "error",
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["username", "email", "password_hash", "role", "created_at"],
      properties: {
        username: {
          bsonType: "string",
          minLength: 3,
          maxLength: 30,
          description: "Ім'я користувача має бути рядком від 3 до 30 символів"
        },
        email: {
          bsonType: "string",
          pattern: "^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$",
          description: "Email має відповідати стандартному формату"
        },
        password_hash: {
          bsonType: "string",
          minLength: 60,
          description: "Хеш пароля обов'язковий (мінімум 60 символів)"
        },
        role: {
          enum: ["admin", "author", "reader"],
          description: "Роль має бути одна з: admin, author, reader"
        },
        status: {
          enum: ["active", "suspended", "deleted"],
          description: "Статус користувача"
        },
        profile: {
          bsonType: "object",
          properties: {
            full_name: { bsonType: "string" },
            bio: { bsonType: "string" },
            avatar_url: { bsonType: ["string", "null"] },
            website: { bsonType: ["string", "null"] }
          }
        },
        votes: {
          bsonType: "object",
          description: "Мапа голосів користувачів: { [userId]: 'like' | 'dislike' }"
        },
        statistics: {
          bsonType: "object",
          properties: {
            posts_count: { bsonType: ["int", "long", "double"], minimum: 0 },
            comments_count: { bsonType: ["int", "long", "double"], minimum: 0 }
          }
        },
        created_at: { bsonType: "date" },
        last_login: { bsonType: ["date", "null"] }
      }
    }
  }
});

// 2. Колекція categories
blogDb.createCollection("categories", {
  validationLevel: "strict",
  validationAction: "error",
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["name", "slug", "created_at"],
      properties: {
        name: { bsonType: "string", minLength: 2, maxLength: 50 },
        slug: { bsonType: "string", pattern: "^[a-z0-9-]+$" },
        description: { bsonType: "string" },
        parent_id: { bsonType: ["objectId", "null"] },
        votes: {
          bsonType: "object",
          description: "Мапа голосів користувачів: { [userId]: 'like' | 'dislike' }"
        },
        statistics: {
          bsonType: "object",
          properties: {
            posts_count: { bsonType: ["int", "long", "double"], minimum: 0 }
          }
        },
        created_at: { bsonType: "date" }
      }
    }
  }
});

// 3. Колекція posts (з вбудованими рекурсивними коментарями та GeoJSON location)
blogDb.createCollection("posts", {
  validationLevel: "strict",
  validationAction: "error",
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["title", "slug", "content", "author", "category", "status", "created_at"],
      properties: {
        title: {
          bsonType: "string",
          minLength: 3,
          maxLength: 200,
          description: "Назва має бути від 3 до 200 символів"
        },
        slug: {
          bsonType: "string",
          pattern: "^[a-z0-9-]+$",
          description: "Slug має містити тільки малі латинські літери, цифри та дефіси"
        },
        content: {
          bsonType: "string",
          minLength: 100,
          description: "Контент має містити мінімум 100 символів"
        },
        excerpt: { bsonType: "string" },
        author: {
          bsonType: "object",
          required: ["user_id", "username"],
          properties: {
            user_id: { bsonType: "objectId" },
            username: { bsonType: "string" },
            avatar_url: { bsonType: ["string", "null"] }
          }
        },
        category: {
          bsonType: "object",
          required: ["category_id", "name"],
          properties: {
            category_id: { bsonType: "objectId" },
            name: { bsonType: "string" },
            slug: { bsonType: "string" }
          }
        },
        tags: {
          bsonType: "array",
          items: { bsonType: "string" }
        },
        featured_image: { bsonType: ["string", "null"] },
        status: {
          enum: ["draft", "published", "archived"],
          description: "Статус посту"
        },
        version: { bsonType: ["int", "long", "double"], minimum: 1 },
        location: {
          bsonType: ["object", "null"],
          properties: {
            type: { enum: ["Point"] },
            coordinates: {
              bsonType: "array",
              minItems: 2,
              maxItems: 2,
              items: { bsonType: ["double", "int", "long"] }
            },
            city: { bsonType: "string" }
          }
        },
        comments: {
          bsonType: "array",
          items: {
            bsonType: "object",
            required: ["comment_id", "author", "text", "created_at", "status"],
            properties: {
              comment_id: { bsonType: "objectId" },
              author: {
                bsonType: "object",
                required: ["user_id", "username"],
                properties: {
                  user_id: { bsonType: "objectId" },
                  username: { bsonType: "string" }
                }
              },
              text: { bsonType: "string", minLength: 1 },
              created_at: { bsonType: "date" },
              status: { enum: ["pending", "approved", "rejected"] },
              likes: { bsonType: ["int", "long", "double"], minimum: 0 },
              liked_by: { bsonType: "array", items: { bsonType: "string" } },
              replies: { bsonType: "array" }
            }
          }
        },
        votes: {
          bsonType: "object",
          description: "Мапа голосів користувачів: { [userId]: 'like' | 'dislike' }"
        },
        statistics: {
          bsonType: "object",
          properties: {
            views: { bsonType: ["int", "long", "double"], minimum: 0 },
            likes: { bsonType: ["int", "long", "double"], minimum: 0 },
            dislikes: { bsonType: ["int", "long", "double"], minimum: 0 },
            rating_score: { bsonType: ["int", "long", "double"] },
            comments_count: { bsonType: ["int", "long", "double"], minimum: 0 }
          }
        },
        created_at: { bsonType: "date" },
        updated_at: { bsonType: ["date", "null"] },
        published_at: { bsonType: ["date", "null"] }
      }
    }
  }
});

// 4. Колекція post_versions (історія редагувань постів)
blogDb.createCollection("post_versions", {
  validationLevel: "strict",
  validationAction: "error",
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["post_id", "version", "title", "content", "edited_by", "edited_at"],
      properties: {
        post_id: { bsonType: "objectId" },
        version: { bsonType: ["int", "long", "double"], minimum: 1 },
        title: { bsonType: "string", minLength: 3, maxLength: 200 },
        content: { bsonType: "string", minLength: 100 },
        excerpt: { bsonType: "string" },
        tags: { bsonType: "array", items: { bsonType: "string" } },
        status: { enum: ["draft", "published", "archived"] },
        change_summary: { bsonType: "string" },
        edited_by: {
          bsonType: "object",
          required: ["user_id", "username"],
          properties: {
            user_id: { bsonType: "objectId" },
            username: { bsonType: "string" }
          }
        },
        edited_at: { bsonType: "date" }
      }
    }
  }
});

// 5. Колекція notifications (сповіщення авторів)
blogDb.createCollection("notifications", {
  validationLevel: "strict",
  validationAction: "error",
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["recipient_id", "post_id", "actor", "type", "message", "is_read", "created_at"],
      properties: {
        recipient_id: { bsonType: "objectId" },
        post_id: { bsonType: "objectId" },
        post_title: { bsonType: "string" },
        comment_id: { bsonType: ["objectId", "null"] },
        actor: {
          bsonType: "object",
          required: ["user_id", "username"],
          properties: {
            user_id: { bsonType: "objectId" },
            username: { bsonType: "string" }
          }
        },
        type: { enum: ["new_comment", "comment_reply"] },
        message: { bsonType: "string", minLength: 1 },
        is_read: { bsonType: "bool" },
        created_at: { bsonType: "date" }
      }
    }
  }
});

print("Створені колекції:", JSON.stringify(blogDb.getCollectionNames()));

print("\n=== Негативні тести валідації $jsonSchema ===");
function testInvalidInsert(label, fn) {
  try {
    fn();
    print(`[FAIL] ${label}: невалідний документ було прийнято!`);
  } catch (err) {
    print(`[OK] ${label}: відхилено (code=${err.code}, msg=${err.errInfo ? "Document failed validation" : err.message})`);
  }
}

testInvalidInsert("users (невалідний email і короткий пароль)", () => {
  blogDb.users.insertOne({
    username: "bad",
    email: "not-an-email",
    password_hash: "short",
    role: "guest",
    created_at: new Date()
  });
});

testInvalidInsert("posts (короткий content < 100 і поганий slug)", () => {
  blogDb.posts.insertOne({
    title: "Тест",
    slug: "Bad Slug!",
    content: "Занадто короткий текст",
    author: { user_id: new ObjectId(), username: "tester" },
    category: { category_id: new ObjectId(), name: "Тест" },
    status: "published",
    created_at: new Date()
  });
});

testInvalidInsert("categories (поганий slug)", () => {
  blogDb.categories.insertOne({
    name: "Нова Категорія",
    slug: "Invalid_Slug",
    created_at: new Date()
  });
});

print("\n=== Створення індексів ===");

// Індекси users
blogDb.users.createIndex({ username: 1 }, { unique: true, name: "ux_users_username" });
blogDb.users.createIndex({ email: 1 }, { unique: true, name: "ux_users_email" });
blogDb.users.createIndex({ created_at: -1 }, { name: "ix_users_created_at" });
blogDb.users.createIndex({ role: 1 }, { name: "ix_users_role" });

// Індекси categories
blogDb.categories.createIndex({ slug: 1 }, { unique: true, name: "ux_categories_slug" });
blogDb.categories.createIndex({ name: 1 }, { unique: true, name: "ux_categories_name" });

// Індекси posts
blogDb.posts.createIndex({ slug: 1 }, { unique: true, name: "ux_posts_slug" });
blogDb.posts.createIndex({ "author.user_id": 1, created_at: -1 }, { name: "ix_posts_author_created" });
blogDb.posts.createIndex({ "category.category_id": 1, status: 1 }, { name: "ix_posts_category_status" });
blogDb.posts.createIndex({ status: 1, published_at: -1 }, { name: "ix_posts_status_published" });
blogDb.posts.createIndex(
  { created_at: -1 },
  { partialFilterExpression: { status: "published" }, name: "ix_posts_published_created_partial" }
);
blogDb.posts.createIndex({ tags: 1 }, { name: "ix_posts_tags_multikey" });
blogDb.posts.createIndex(
  { title: "text", content: "text", excerpt: "text" },
  {
    default_language: "none",
    weights: { title: 10, excerpt: 5, content: 1 },
    name: "ix_posts_text_search"
  }
);
blogDb.posts.createIndex({ location: "2dsphere" }, { name: "ix_posts_location_2dsphere" });

// Індекси post_versions
blogDb.post_versions.createIndex({ post_id: 1, version: -1 }, { unique: true, name: "ux_post_versions_post_ver" });

// Індекси notifications
blogDb.notifications.createIndex({ recipient_id: 1, is_read: 1, created_at: -1 }, { name: "ix_notifications_recipient" });

for (const col of blogDb.getCollectionNames()) {
  const idxs = blogDb.getCollection(col).getIndexes().map(i => i.name);
  print(`Індекси [${col}]: ${idxs.join(", ")}`);
}

print("\nСхему та індекси успішно створено.");
