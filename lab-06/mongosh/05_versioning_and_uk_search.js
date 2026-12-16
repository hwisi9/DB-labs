// ============================================================================
// Лабораторна робота №6 (Рівень 3: завдання 3 і 4)
// Файл: 05_versioning_and_uk_search.js
// Мета: Система версіонування документів (books_history + rollback) та
//       повнотекстовий пошук із підтримкою української мови + українська collation
// ============================================================================

db = db.getSiblingDB("library");

print("=== 1. Система версіонування документів (books_history) ===");

// Ініціалізуємо початкову версію 1 на всіх книгах
db.books.updateMany(
  {},
  { $set: { version: Int32(1), updated_at: new Date() } }
);

db.books_history.drop();
db.createCollection("books_history");
db.books_history.createIndex({ book_id: 1, version: -1 }, { unique: true, name: "idx_history_book_version" });

function updateBookWithVersion(filter, updates, updatedBy, reason) {
  const current = db.books.findOne(filter);
  if (!current) {
    throw new Error("Книгу для оновлення не знайдено");
  }

  // Зберігаємо повний знімок поточної версії в історію
  const snapshot = Object.assign({}, current);
  delete snapshot._id;

  db.books_history.insertOne({
    book_id: current._id,
    version: current.version || Int32(1),
    snapshot: snapshot,
    archived_at: new Date(),
    changed_by: updatedBy,
    reason: reason
  });

  const nextVersion = Int32((current.version ? Number(current.version) : 1) + 1);
  const updateDoc = {};
  if (updates.$set) {
    updateDoc.$set = Object.assign({}, updates.$set, {
      version: nextVersion,
      updated_at: new Date()
    });
  } else {
    updateDoc.$set = {
      version: nextVersion,
      updated_at: new Date()
    };
  }
  if (updates.$push) updateDoc.$push = updates.$push;
  if (updates.$addToSet) updateDoc.$addToSet = updates.$addToSet;
  if (updates.$inc) updateDoc.$inc = updates.$inc;

  db.books.updateOne({ _id: current._id }, updateDoc);
  return db.books.findOne({ _id: current._id });
}

function rollbackBookToVersion(bookId, targetVersion, updatedBy) {
  const current = db.books.findOne({ _id: bookId });
  const histEntry = db.books_history.findOne({ book_id: bookId, version: Int32(targetVersion) });
  if (!current || !histEntry) {
    throw new Error(`Не знайдено книгу або версію ${targetVersion}`);
  }

  // Архівуємо поточний стан перед відкатом, щоб не втрачати аудит-історію
  const currentSnapshot = Object.assign({}, current);
  delete currentSnapshot._id;
  db.books_history.insertOne({
    book_id: current._id,
    version: current.version,
    snapshot: currentSnapshot,
    archived_at: new Date(),
    changed_by: updatedBy,
    reason: `Стан перед відкатом до версії v${targetVersion}`
  });

  const nextVersion = Int32(Number(current.version) + 1);
  const restored = Object.assign({}, histEntry.snapshot, {
    version: nextVersion,
    updated_at: new Date()
  });

  db.books.replaceOne({ _id: bookId }, restored);
  return db.books.findOne({ _id: bookId });
}

// Демонстрація життєвого циклу змін на книзі "Кобзар"
const kobzarV1 = db.books.findOne({ title: "Кобзар" });
print("Початковий стан (v1):", JSON.stringify({
  title: kobzarV1.title,
  pages: kobzarV1.pages,
  available: kobzarV1.available,
  genres: kobzarV1.genres,
  version: kobzarV1.version
}));

const kobzarV2 = updateBookWithVersion(
  { _id: kobzarV1._id },
  { $set: { pages: Int32(256), available: false } },
  "librarian_olena",
  "Доповнене видання + видача читачу"
);
print("Після оновлення 1 (v2):", JSON.stringify({
  pages: kobzarV2.pages,
  available: kobzarV2.available,
  version: kobzarV2.version
}));

const kobzarV3 = updateBookWithVersion(
  { _id: kobzarV1._id },
  {
    $addToSet: { genres: "класика" },
    $set: { description: "Повна академічна збірка віршів і поем Тараса Шевченка." }
  },
  "catalog_admin",
  "Оновлення каталожного опису"
);
print("Після оновлення 2 (v3):", JSON.stringify({
  genres: kobzarV3.genres,
  description: kobzarV3.description,
  version: kobzarV3.version
}));

const kobzarRollback = rollbackBookToVersion(kobzarV1._id, 1, "catalog_admin");
print("Після відкату до v1 (нова версія v4):", JSON.stringify({
  pages: kobzarRollback.pages,
  available: kobzarRollback.available,
  genres: kobzarRollback.genres,
  description: kobzarRollback.description,
  version: kobzarRollback.version
}));

const historyList = db.books_history.find(
  { book_id: kobzarV1._id },
  { _id: 0, version: 1, changed_by: 1, reason: 1, "snapshot.pages": 1, "snapshot.available": 1 }
).sort({ version: 1 }).toArray();
print("Історія версій у books_history:", JSON.stringify(historyList));

// ============================================================================
print("\n=== 2. Повнотекстовий пошук із підтримкою української мови ===");

// 2.1 Демонстрація обмеження базового $text (default_language: "none")
if (!db.books.getIndexes().some(idx => idx.textIndexVersion)) {
  db.books.createIndex(
    { title: "text", description: "text" },
    { default_language: "none", weights: { title: 3, description: 1 }, name: "idx_books_text_basic" }
  );
}
const basicMiss = db.books.find(
  { $text: { $search: "Карпати" } },
  { _id: 0, title: 1 }
).toArray();
print("Базовий $text без стемінгу за словом 'Карпати':", JSON.stringify(basicMiss), "(0 збігів через словоформи 'Карпатах' / 'карпатських')");

// 2.2 Простий стемер/нормалізатор українських слів
const UK_STOPWORDS = new Set([
  "і", "й", "та", "в", "у", "на", "про", "за", "із", "з", "зі", "до",
  "від", "для", "як", "що", "не", "або", "чи", "але", "уже", "вже", "під",
  "над", "при", "без", "через", "між", "їх", "його", "її"
]);

function ukStem(word) {
  let w = word.toLowerCase().replace(/^['’`-]+|['’`-]+$/g, "");
  if (w.length <= 3) return w;

  // Прикметникові та іменникові флексії української мови (від довших до коротших)
  const suffixes = [
    "ського", "ському", "ською", "ських", "ським", "ський", "ська", "ське", "ські",
    "ання", "ення", "іння",
    "ами", "ями", "ові", "еві", "єві", "ими", "іми", "ого", "ому", "ої",
    "ах", "ях", "ом", "ем", "єм", "ою", "ею", "єю", "ів", "їв", "ей",
    "ий", "ій", "ая", "яя", "ое", "ее",
    "а", "я", "у", "ю", "о", "е", "и", "і", "ї", "ь"
  ];

  for (const s of suffixes) {
    if (w.endsWith(s) && w.length - s.length >= 4) {
      return w.slice(0, w.length - s.length);
    }
  }
  return w;
}

function extractUkTokens(text) {
  if (!text) return "";
  const rawWords = String(text)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);

  const stems = new Set();
  for (const w of rawWords) {
    if (!UK_STOPWORDS.has(w) && w.length > 1) {
      stems.add(ukStem(w));
    }
  }
  return Array.from(stems).join(" ");
}

// Оновлюємо нормалізовані стеми у полі search_tokens для всіх книг
db.books.find().forEach(book => {
  const combined = [
    book.title,
    book.author,
    book.description || "",
    (book.genres || []).join(" ")
  ].join(" ");
  db.books.updateOne(
    { _id: book._id },
    { $set: { search_tokens: extractUkTokens(combined) } }
  );
});

// Перестворюємо текстовий індекс з урахуванням search_tokens
db.books.getIndexes().forEach(idx => {
  if (idx.textIndexVersion) {
    db.books.dropIndex(idx.name);
  }
});

db.books.createIndex(
  { title: "text", description: "text", search_tokens: "text" },
  {
    default_language: "none",
    weights: { title: 4, search_tokens: 3, description: 1 },
    name: "idx_books_text_uk"
  }
);

function searchUkBooks(queryText) {
  const normalizedQuery = extractUkTokens(queryText);
  return db.books.find(
    { $text: { $search: normalizedQuery } },
    { _id: 0, title: 1, author: 1, description: 1, score: { $meta: "textScore" } }
  ).sort({ score: { $meta: "textScore" } }).toArray();
}

print("Пошук з укр. стемінгом 'Карпати':", JSON.stringify(searchUkBooks("Карпати")));
print("Пошук з укр. стемінгом 'селяни життя':", JSON.stringify(searchUkBooks("селяни життя")));

// 2.3 Українська локаль (Collation) для коректного сортування абетки (І, Ї, Є, Ґ)
db.authors.createIndex(
  { name: 1 },
  { collation: { locale: "uk", strength: 2 }, name: "idx_authors_name_uk" }
);

const binarySort = db.authors.find({}, { _id: 0, name: 1 }).sort({ name: 1 }).toArray().map(a => a.name);
const ukCollationSort = db.authors.find({}, { _id: 0, name: 1 }).collation({ locale: "uk", strength: 2 }).sort({ name: 1 }).toArray().map(a => a.name);

print("Сортування авторів БЕЗ collation (бінарне UTF-8):", JSON.stringify(binarySort));
print("Сортування авторів З collation { locale: 'uk' }:", JSON.stringify(ukCollationSort));
