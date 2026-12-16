// ============================================================================
// Лабораторна робота №6 (Рівень 3: завдання 1 і 2)
// Файл: 04_validation_geo_ttl.js
// Мета: Валідація схеми ($jsonSchema), геопросторові індекси (2dsphere) і TTL
// ============================================================================

db = db.getSiblingDB("library");

print("=== 1. Валідація схеми ($jsonSchema) для books та users ===");

const booksSchema = {
  $jsonSchema: {
    bsonType: "object",
    required: ["title", "author", "publication_year", "available"],
    properties: {
      title: {
        bsonType: "string",
        minLength: 1,
        maxLength: 200,
        description: "Назва книги обов'язкова, рядок від 1 до 200 символів"
      },
      author: {
        bsonType: "string",
        minLength: 1,
        description: "Автор обов'язковий, непорожній рядок"
      },
      publication_year: {
        bsonType: "int",
        minimum: 1000,
        maximum: 2100,
        description: "Рік видання має бути цілим числом між 1000 та 2100"
      },
      pages: {
        bsonType: "int",
        minimum: 1,
        maximum: 10000,
        description: "Кількість сторінок має бути цілим числом від 1 до 10000"
      },
      isbn: {
        bsonType: "string",
        pattern: "^978-\\d{1,5}-\\d{1,7}-\\d{1,7}-\\d{1}$",
        description: "ISBN має відповідати формату 978-..."
      },
      genres: {
        bsonType: "array",
        items: { bsonType: "string" },
        description: "Жанри мають бути масивом рядків"
      },
      available: {
        bsonType: "bool",
        description: "Доступність є обов'язковим булевим полем"
      }
    }
  }
};

const usersSchema = {
  $jsonSchema: {
    bsonType: "object",
    required: ["username", "email", "status"],
    properties: {
      username: {
        bsonType: "string",
        minLength: 3,
        maxLength: 50,
        description: "Ім'я користувача від 3 до 50 символів"
      },
      email: {
        bsonType: "string",
        pattern: "^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$",
        description: "Коректна електронна адреса"
      },
      status: {
        enum: ["active", "suspended", "inactive"],
        description: "Статус має бути одним із: active, suspended, inactive"
      }
    }
  }
};

db.runCommand({
  collMod: "books",
  validator: booksSchema,
  validationLevel: "strict",
  validationAction: "error"
});

db.runCommand({
  collMod: "users",
  validator: usersSchema,
  validationLevel: "strict",
  validationAction: "error"
});

print("Порушень схеми у існуючих документах books:", db.books.countDocuments({ $nor: [booksSchema] }));
print("Порушень схеми у існуючих документах users:", db.users.countDocuments({ $nor: [usersSchema] }));

// Негативні тести валідації
const invalidTests = [
  {
    label: "Книга з некоректним роком (3000)",
    run: () => db.books.insertOne({
      title: "Книга з майбутнього",
      author: "Тест",
      publication_year: Int32(3000),
      available: true
    })
  },
  {
    label: "Книга з некоректним ISBN ('123-bad')",
    run: () => db.books.insertOne({
      title: "Книга без валідного ISBN",
      author: "Тест",
      publication_year: Int32(2024),
      isbn: "123-bad",
      available: true
    })
  },
  {
    label: "Користувач з неприпустимим статусом ('banned')",
    run: () => db.users.insertOne({
      username: "bad_user",
      email: "bad@email.com",
      status: "banned"
    })
  }
];

invalidTests.forEach(t => {
  try {
    t.run();
    print("НЕОЧІКУВАНО УСПІШНО:", t.label);
  } catch (err) {
    const details = err.errInfo && err.errInfo.details ? JSON.stringify(err.errInfo.details.schemaRulesNotSatisfied) : err.message;
    print(`Відхилено [${t.label}] -> code: ${err.code} | details: ${details}`);
  }
});

// Позитивний тест валідації (з подальшим очищенням)
const validTestRes = db.books.insertOne({
  title: "Валідна тестова книга",
  author: "Тестовий Автор",
  publication_year: Int32(2024),
  pages: Int32(180),
  isbn: "978-966-03-9999-1",
  genres: ["тест"],
  available: true
});
print("Валідна книга успішно додана, acknowledged:", validTestRes.acknowledged);
db.books.deleteOne({ _id: validTestRes.insertedId });

// ============================================================================
print("\n=== 2. Геопросторові індекси (2dsphere) та запити ===");
db.library_branches.drop();

db.library_branches.insertMany([
  {
    name: "Волинська обласна наукова бібліотека ім. Олени Пчілки",
    city: "Луцьк",
    address: "вул. Шопена, 11",
    books_capacity: Int32(450000),
    location: { type: "Point", coordinates: [25.3254, 50.7472] }
  },
  {
    name: "Луцька центральна міська бібліотека",
    city: "Луцьк",
    address: "вул. Декабристів, 25",
    books_capacity: Int32(120000),
    location: { type: "Point", coordinates: [25.3358, 50.7495] }
  },
  {
    name: "Бібліотека ВНУ імені Лесі Українки",
    city: "Луцьк",
    address: "вул. Винниченка, 30а",
    books_capacity: Int32(780000),
    location: { type: "Point", coordinates: [25.3245, 50.7510] }
  },
  {
    name: "Львівська національна наукова бібліотека ім. В. Стефаника",
    city: "Львів",
    address: "вул. Стефаника, 2",
    books_capacity: Int32(8000000),
    location: { type: "Point", coordinates: [24.0273, 49.8364] }
  },
  {
    name: "Національна бібліотека України ім. В. І. Вернадського",
    city: "Київ",
    address: "просп. Голосіївський, 3",
    books_capacity: Int32(15000000),
    location: { type: "Point", coordinates: [30.5177, 50.4046] }
  },
  {
    name: "Національна бібліотека України ім. Ярослава Мудрого",
    city: "Київ",
    address: "вул. Михайла Грушевського, 1",
    books_capacity: Int32(4700000),
    location: { type: "Point", coordinates: [30.5290, 50.4510] }
  },
  {
    name: "Одеська національна наукова бібліотека",
    city: "Одеса",
    address: "вул. Пастера, 13",
    books_capacity: Int32(5400000),
    location: { type: "Point", coordinates: [30.7316, 46.4856] }
  },
  {
    name: "Харківська державна наукова бібліотека ім. В. Г. Короленка",
    city: "Харків",
    address: "пров. Короленка, 18",
    books_capacity: Int32(7000000),
    location: { type: "Point", coordinates: [36.2356, 49.9912] }
  }
]);

db.library_branches.createIndex({ location: "2dsphere" }, { name: "idx_branches_2dsphere" });
print("Додано філій бібліотек:", db.library_branches.countDocuments());

const lutskCenter = [25.3254, 50.7472];

// 2.1 $near у радіусі 5 км від центру Луцька
const nearLutsk = db.library_branches.find(
  {
    location: {
      $near: {
        $geometry: { type: "Point", coordinates: lutskCenter },
        $maxDistance: 5000
      }
    }
  },
  { _id: 0, name: 1, city: 1, address: 1 }
).toArray();
print("2.1 $near (до 5 км від Луцька):", JSON.stringify(nearLutsk));

// 2.2 $geoWithin ($centerSphere) у радіусі 200 км від Луцька (радіус Землі ~ 6378.1 км)
const within200km = db.library_branches.find(
  {
    location: {
      $geoWithin: {
        $centerSphere: [lutskCenter, 200 / 6378.1]
      }
    }
  },
  { _id: 0, name: 1, city: 1 }
).toArray();
print("2.2 $geoWithin (радіус 200 км від Луцька):", JSON.stringify(within200km));

// 2.3 Агрегація $geoNear з точним розрахунком відстані в км
const geoNearAgg = db.library_branches.aggregate([
  {
    $geoNear: {
      near: { type: "Point", coordinates: lutskCenter },
      distanceField: "distance_meters",
      spherical: true
    }
  },
  {
    $project: {
      _id: 0,
      name: 1,
      city: 1,
      distance_km: { $round: [{ $divide: ["$distance_meters", 1000] }, 2] }
    }
  }
]).toArray();
print("2.3 $geoNear (відстань від Луцька до всіх філій):", JSON.stringify(geoNearAgg));

// ============================================================================
print("\n=== 3. TTL-індекс (автоматичне видалення сесій читачів) ===");
db.reading_sessions.drop();

const now = new Date();
db.reading_sessions.insertMany([
  { username: "ivan_petrov", book_title: "Кобзар", created_at: now },
  { username: "maria_kovalenko", book_title: "Лісова пісня", created_at: now },
  { username: "yulia_polishchuk", book_title: "Тигролови", created_at: now }
]);

db.reading_sessions.createIndex(
  { created_at: 1 },
  { expireAfterSeconds: 3600, name: "idx_sessions_ttl_1h" }
);

print("Індекси reading_sessions:", JSON.stringify(db.reading_sessions.getIndexes()));
print("Активних сесій у reading_sessions:", db.reading_sessions.countDocuments());
