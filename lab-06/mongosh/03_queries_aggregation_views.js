// ============================================================================
// Лабораторна робота №6 (Рівень 2)
// Файл: 03_queries_aggregation_views.js
// Мета: Складні запити ($and/$or/$in/$regex/$all/$size/$elemMatch),
//       агрегаційний pipeline, $lookup, представлення (views), текстовий пошук
// ============================================================================

db = db.getSiblingDB("library");

print("=== 1. Складні запити (Рівень 2) ===");

// 1.1 $and: доступні книги XX століття обсягом від 90 до 250 сторінок
const qAnd = db.books.find(
  {
    $and: [
      { available: true },
      { publication_year: { $gte: 1900, $lte: 1999 } },
      { pages: { $gte: 90, $lte: 250 } }
    ]
  },
  { title: 1, author: 1, publication_year: 1, pages: 1, _id: 0 }
).toArray();
print("1.1 $and (доступні XX ст., 90-250 с.):", JSON.stringify(qAnd));

// 1.2 $or: книги, видані у Львові АБО написані до 1845 року
const qOr = db.books.find(
  {
    $or: [
      { "publisher.city": "Львів" },
      { publication_year: { $lt: 1845 } }
    ]
  },
  { title: 1, publication_year: 1, "publisher.city": 1, _id: 0 }
).toArray();
print("1.2 $or (видано у Львові АБО до 1845 р.):", JSON.stringify(qOr));

// 1.3 $in: книги жанрів "драма" або "пригоди" або "містика"
const qIn = db.books.find(
  { genres: { $in: ["драма", "пригоди", "містика"] } },
  { title: 1, genres: 1, _id: 0 }
).toArray();
print("1.3 $in (драма/пригоди/містика):", JSON.stringify(qIn));

// 1.4 $regex: пошук книг, де в описі згадується фольклор або кохання (без урахування регістру)
const qRegex = db.books.find(
  { description: { $regex: /(фольклор|кохання)/i } },
  { title: 1, description: 1, _id: 0 }
).toArray();
print("1.4 $regex (/фольклор|кохання/i):", JSON.stringify(qRegex));

// 1.5 $all та $size: книги, які одночасно мають жанри "повість" і "романтизм" (або рівно 3 жанри)
const qAll = db.books.find(
  { genres: { $all: ["повість", "романтизм"] } },
  { title: 1, genres: 1, _id: 0 }
).toArray();
const qSize = db.books.find(
  { genres: { $size: 3 } },
  { title: 1, genres: 1, _id: 0 }
).toArray();
print("1.5a $all ([повість, романтизм]):", JSON.stringify(qAll));
print("1.5b $size (рівно 3 жанри):", JSON.stringify(qSize));

// 1.6 $elemMatch: книги, де користувач ivan_petrov поставив оцінку 5
const qElem = db.books.find(
  { ratings: { $elemMatch: { user: "ivan_petrov", score: 5 } } },
  { title: 1, _id: 0 }
).toArray();
print("1.6 $elemMatch (оцінка 5 від ivan_petrov):", JSON.stringify(qElem));

// ============================================================================
print("\n=== 2. Агрегаційні запити (Aggregation Pipeline) ===");

// 2.1 Підрахунок кількості книг за жанрами
const aggGenres = db.books.aggregate([
  { $unwind: "$genres" },
  { $group: { _id: "$genres", books_count: { $sum: 1 }, titles: { $push: "$title" } } },
  { $sort: { books_count: -1, _id: 1 } }
]).toArray();
print("2.1 Кількість книг за жанрами:", JSON.stringify(aggGenres));

// 2.2 Середня, мінімальна та максимальна кількість сторінок за автором
const aggAuthors = db.books.aggregate([
  {
    $group: {
      _id: "$author",
      total_books: { $sum: 1 },
      avg_pages: { $avg: "$pages" },
      min_pages: { $min: "$pages" },
      max_pages: { $max: "$pages" },
      total_borrowed: { $sum: "$borrowed_count" }
    }
  },
  {
    $project: {
      _id: 0,
      author: "$_id",
      total_books: 1,
      avg_pages: { $round: ["$avg_pages", 1] },
      min_pages: 1,
      max_pages: 1,
      total_borrowed: 1
    }
  },
  { $sort: { avg_pages: -1 } }
]).toArray();
print("2.2 Статистика сторінок за автором:", JSON.stringify(aggAuthors));

// 2.3 Групування за століттями
const aggCentury = db.books.aggregate([
  {
    $project: {
      title: 1,
      author: 1,
      century: { $ceil: { $divide: ["$publication_year", 100] } }
    }
  },
  {
    $group: {
      _id: "$century",
      books_count: { $sum: 1 },
      authors: { $addToSet: "$author" }
    }
  },
  { $sort: { _id: 1 } }
]).toArray();
print("2.3 Статистика за століттями:", JSON.stringify(aggCentury));

// 2.4 Топ-5 користувачів за кількістю взятих книг
const aggTopUsers = db.users.aggregate([
  {
    $project: {
      _id: 0,
      username: 1,
      city: "$profile.city",
      status: 1,
      borrowed_count: { $size: "$borrowed_books" }
    }
  },
  { $sort: { borrowed_count: -1, username: 1 } },
  { $limit: 5 }
]).toArray();
print("2.4 Топ-5 читачів:", JSON.stringify(aggTopUsers));

// 2.5 Середній рейтинг кожної книги
const aggRatings = db.books.aggregate([
  { $unwind: "$ratings" },
  {
    $group: {
      _id: "$title",
      avg_score: { $avg: "$ratings.score" },
      reviews_count: { $sum: 1 }
    }
  },
  {
    $project: {
      _id: 0,
      title: "$_id",
      avg_score: { $round: ["$avg_score", 2] },
      reviews_count: 1
    }
  },
  { $sort: { avg_score: -1, reviews_count: -1, title: 1 } }
]).toArray();
print("2.5 Середній рейтинг книг:", JSON.stringify(aggRatings));

// ============================================================================
print("\n=== 3. Об'єднання колекцій через $lookup ===");

// Прив'язка author_id у books до _id з authors
db.authors.find().forEach(function (author) {
  db.books.updateMany(
    { author: author.name },
    { $set: { author_id: author._id } }
  );
});

const lookupBooksAuthors = db.books.aggregate([
  {
    $lookup: {
      from: "authors",
      localField: "author_id",
      foreignField: "_id",
      as: "author_details"
    }
  },
  { $unwind: "$author_details" },
  {
    $project: {
      _id: 0,
      title: 1,
      publication_year: 1,
      pages: 1,
      author_name: "$author_details.name",
      author_birth_year: "$author_details.birth_year"
    }
  },
  { $sort: { publication_year: 1 } }
]).toArray();
print("3.1 $lookup books + authors (перші 4):", JSON.stringify(lookupBooksAuthors.slice(0, 4)));

const lookupUsersBooks = db.users.aggregate([
  { $match: { status: "active", "borrowed_books.0": { $exists: true } } },
  {
    $lookup: {
      from: "books",
      localField: "borrowed_books",
      foreignField: "title",
      as: "borrowed_details"
    }
  },
  {
    $project: {
      _id: 0,
      username: 1,
      city: "$profile.city",
      borrowed_titles: "$borrowed_details.title",
      total_pages_borrowed: { $sum: "$borrowed_details.pages" }
    }
  },
  { $sort: { total_pages_borrowed: -1 } }
]).toArray();
print("3.2 $lookup users + books:", JSON.stringify(lookupUsersBooks));

// ============================================================================
print("\n=== 4. Представлення (Views) ===");
if (db.getCollectionNames().includes("available_books")) {
  db.available_books.drop();
}
if (db.getCollectionNames().includes("books_with_authors")) {
  db.books_with_authors.drop();
}

db.createView("available_books", "books", [
  { $match: { available: true } },
  { $project: { _id: 0, title: 1, author: 1, publication_year: 1, pages: 1, genres: 1 } }
]);

db.createView("books_with_authors", "books", [
  {
    $lookup: {
      from: "authors",
      localField: "author_id",
      foreignField: "_id",
      as: "author_info"
    }
  },
  { $unwind: "$author_info" },
  {
    $project: {
      _id: 0,
      title: 1,
      publication_year: 1,
      pages: 1,
      available: 1,
      author_name: "$author_info.name",
      author_birth_year: "$author_info.birth_year"
    }
  }
]);

print("4.1 View available_books (publication_year < 1900):", JSON.stringify(db.available_books.find({ publication_year: { $lt: 1900 } }).toArray()));
print("4.2 View books_with_authors (count):", db.books_with_authors.countDocuments());

// ============================================================================
print("\n=== 5. Текстовий пошук (Рівень 2) ===");
db.books.getIndexes().forEach(idx => {
  if (idx.textIndexVersion) {
    db.books.dropIndex(idx.name);
  }
});

db.books.createIndex(
  { title: "text", description: "text" },
  {
    default_language: "none",
    weights: { title: 3, description: 1 },
    name: "idx_books_text_basic"
  }
);

const textSearch1 = db.books.find(
  { $text: { $search: "кохання Карпатах" } },
  { _id: 0, title: 1, description: 1 }
).toArray();
print("5.1 $text 'кохання Карпатах':", JSON.stringify(textSearch1));

const textSearch2 = db.books.find(
  { $text: { $search: "повість кохання" } },
  { _id: 0, title: 1, score: { $meta: "textScore" } }
).sort({ score: { $meta: "textScore" } }).toArray();
print("5.2 $text 'повість кохання' з textScore:", JSON.stringify(textSearch2));
