// ============================================================================
// Лабораторна робота №6 (Рівні 1 і 2)
// Файл: 02_indexes_and_benchmark.js
// Мета: Створення простих, унікального та складених індексів, аналіз explain()
//       на колекції books і бенчмарк продуктивності на 100 000 документах
// ============================================================================

db = db.getSiblingDB("library");

function extractPlanStats(explainOut) {
  const exec = explainOut.executionStats;
  const win = explainOut.queryPlanner.winningPlan;

  function findLeafStage(node) {
    if (!node) return "UNKNOWN";
    if (node.inputStage) return findLeafStage(node.inputStage);
    if (node.inputStages && node.inputStages.length > 0) return findLeafStage(node.inputStages[0]);
    return node.stage || "UNKNOWN";
  }

  return {
    topStage: win.stage,
    leafStage: findLeafStage(win),
    executionTimeMillis: exec.executionTimeMillis,
    nReturned: exec.nReturned,
    totalKeysExamined: exec.totalKeysExamined,
    totalDocsExamined: exec.totalDocsExamined
  };
}

print("=== ЧАСТИНА A: Індексація робочої колекції books (12 документів) ===");
db.books.dropIndexes();

const beforeBooks = extractPlanStats(
  db.books.find({ author: "Іван Франко" }).explain("executionStats")
);
print("ДО індексації { author: 'Іван Франко' }:", JSON.stringify(beforeBooks));

// Рівень 1: 3 індекси (простий за title, простий за author, унікальний за isbn)
db.books.createIndex({ title: 1 }, { name: "idx_books_title" });
db.books.createIndex({ author: 1 }, { name: "idx_books_author" });
db.books.createIndex({ isbn: 1 }, { unique: true, name: "idx_books_isbn_unique" });

// Рівень 2: 2 складені індекси (compound + multikey compound)
db.books.createIndex({ author: 1, publication_year: -1 }, { name: "idx_books_author_year" });
db.books.createIndex({ genres: 1, available: 1, pages: -1 }, { name: "idx_books_genres_avail_pages" });

print("\nСтворені індекси на books:");
db.books.getIndexes().forEach(idx => print(" -", idx.name, JSON.stringify(idx.key), idx.unique ? "(UNIQUE)" : ""));

const afterBooks1 = extractPlanStats(
  db.books.find({ author: "Іван Франко" }).explain("executionStats")
);
const afterBooks2 = extractPlanStats(
  db.books.find({ author: "Михайло Коцюбинський", publication_year: { $gte: 1905 } }).explain("executionStats")
);
const afterBooks3 = extractPlanStats(
  db.books.find({ genres: "повість", available: true }).sort({ pages: -1 }).explain("executionStats")
);

print("\nПІСЛЯ індексації:");
print("1) { author: 'Іван Франко' }:", JSON.stringify(afterBooks1));
print("2) { author: 'Михайло Коцюбинський', publication_year: { $gte: 1905 } }:", JSON.stringify(afterBooks2));
print("3) { genres: 'повість', available: true } sort({ pages: -1 }):", JSON.stringify(afterBooks3));

// Перевірка унікальності ISBN
print("\nПеревірка унікального індексу idx_books_isbn_unique:");
try {
  db.books.insertOne({
    title: "Дублікат ISBN",
    author: "Тест",
    publication_year: Int32(2020),
    pages: Int32(100),
    isbn: "978-966-03-4421-6",
    available: true
  });
} catch (e) {
  print("Очікувана помилка дубліката -> code:", e.code, "| message:", e.message.split("\n")[0]);
}

// ============================================================================
// ЧАСТИНА B: Масштабний бенчмарк на 100 000 документів (books_benchmark)
// ============================================================================
print("\n=== ЧАСТИНА B: Бенчмарк продуктивності на 100 000 документах ===");
db.books_benchmark.drop();

const authorsPool = [];
for (let i = 1; i <= 50; i++) {
  authorsPool.push(`Автор Тестовий ${String(i).padStart(2, "0")}`);
}
const genresPool = [
  "поезія", "роман", "повість", "драма", "новела", "історична проза",
  "реалізм", "модернізм", "романтизм", "пригоди", "фантастика", "есе"
];

const totalDocs = 100000;
const batchSize = 10000;
const tStart = Date.now();

for (let offset = 0; offset < totalDocs; offset += batchSize) {
  const batch = [];
  for (let i = 0; i < batchSize; i++) {
    const id = offset + i + 1;
    const g1 = genresPool[id % genresPool.length];
    const g2 = genresPool[(id * 3 + 5) % genresPool.length];
    const genres = g1 === g2 ? [g1] : [g1, g2];
    batch.push({
      title: `Книга №${id}`,
      author: authorsPool[id % authorsPool.length],
      publication_year: Int32(1800 + (id % 227)),
      pages: Int32(50 + ((id * 17) % 850)),
      isbn: `978-966-${String(Math.floor(id / 10000)).padStart(2, "0")}-${String(id % 10000).padStart(4, "0")}-0`,
      genres: genres,
      available: id % 4 !== 0
    });
  }
  db.books_benchmark.insertMany(batch, { ordered: false });
}
print(`Згенеровано ${db.books_benchmark.countDocuments()} документів за ${Date.now() - tStart} мс.`);

// Прогрів кешу перед вимірюванням
db.books_benchmark.find({ author: "Автор Тестовий 07" }).toArray();

// Заміри ДО індексації
const q1Before = extractPlanStats(
  db.books_benchmark.find({ author: "Автор Тестовий 15" }).explain("executionStats")
);
const q2Before = extractPlanStats(
  db.books_benchmark.find({ author: "Автор Тестовий 22", publication_year: { $gte: 2000 } }).sort({ publication_year: -1 }).explain("executionStats")
);
const q3Before = extractPlanStats(
  db.books_benchmark.find({ genres: "історична проза", available: true, pages: { $gte: 700 } }).sort({ pages: -1 }).limit(20).explain("executionStats")
);

print("\nДО індексації (100 000 документів):");
print("Q1 (author):", JSON.stringify(q1Before));
print("Q2 (author + year >= 2000 + sort):", JSON.stringify(q2Before));
print("Q3 (genres + available + pages >= 700 + sort + limit 20):", JSON.stringify(q3Before));

// Створення індексів на benchmark-колекції
db.books_benchmark.createIndex({ author: 1 }, { name: "idx_bench_author" });
db.books_benchmark.createIndex({ author: 1, publication_year: -1 }, { name: "idx_bench_author_year" });
db.books_benchmark.createIndex({ genres: 1, available: 1, pages: -1 }, { name: "idx_bench_genres_avail_pages" });

// Заміри ПІСЛЯ індексації
const q1After = extractPlanStats(
  db.books_benchmark.find({ author: "Автор Тестовий 15" }).explain("executionStats")
);
const q2After = extractPlanStats(
  db.books_benchmark.find({ author: "Автор Тестовий 22", publication_year: { $gte: 2000 } }).sort({ publication_year: -1 }).explain("executionStats")
);
const q3After = extractPlanStats(
  db.books_benchmark.find({ genres: "історична проза", available: true, pages: { $gte: 700 } }).sort({ pages: -1 }).limit(20).explain("executionStats")
);

print("\nПІСЛЯ індексації (100 000 документів):");
print("Q1 (author):", JSON.stringify(q1After));
print("Q2 (author + year >= 2000 + sort):", JSON.stringify(q2After));
print("Q3 (genres + available + pages >= 700 + sort + limit 20):", JSON.stringify(q3After));

function fmtSpeedup(beforeMs, afterMs) {
  if (afterMs === 0) return `${beforeMs} ms -> <1 ms (не менше ${beforeMs}x)`;
  return `${beforeMs} ms -> ${afterMs} ms (${(beforeMs / afterMs).toFixed(1)}x)`;
}

print("\nПорівняння часу виконання:");
print("Q1:", fmtSpeedup(q1Before.executionTimeMillis, q1After.executionTimeMillis), "| docsExamined:", q1Before.totalDocsExamined, "->", q1After.totalDocsExamined);
print("Q2:", fmtSpeedup(q2Before.executionTimeMillis, q2After.executionTimeMillis), "| docsExamined:", q2Before.totalDocsExamined, "->", q2After.totalDocsExamined);
print("Q3:", fmtSpeedup(q3Before.executionTimeMillis, q3After.executionTimeMillis), "| docsExamined:", q3Before.totalDocsExamined, "->", q3After.totalDocsExamined);

// Прибираємо тимчасову колекцію бенчмарку
db.books_benchmark.drop();
print("\nКолекцію books_benchmark видалено. Поточні колекції:", JSON.stringify(db.getCollectionNames()));
