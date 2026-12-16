// ============================================================================
// Лабораторна робота №6 (Рівень 1)
// Файл: 01_init_and_crud.js
// Мета: Створення БД library, 3 колекцій (10+ документів у кожній) та CRUD
// ============================================================================

db = db.getSiblingDB("library");
db.dropDatabase();

print("=== 1. Створення колекцій у БД library ===");
db.createCollection("authors");
db.createCollection("books");
db.createCollection("users");
print("Колекції:", JSON.stringify(db.getCollectionNames()));

// ----------------------------------------------------------------------------
// 2. Наповнення колекції authors (10 документів)
// ----------------------------------------------------------------------------
const authorsRes = db.authors.insertMany([
  {
    name: "Тарас Шевченко",
    birth_year: Int32(1814),
    death_year: Int32(1861),
    life_years: { birth: Int32(1814), death: Int32(1861) },
    nationality: "український",
    notable_genres: ["поезія", "романтизм", "драма"],
    awards: ["Академік гравіювання Імператорської академії мистецтв"],
    biography: "Найвідоміший український поет, письменник, художник і мислитель."
  },
  {
    name: "Леся Українка",
    birth_year: Int32(1871),
    death_year: Int32(1913),
    life_years: { birth: Int32(1871), death: Int32(1913) },
    nationality: "український",
    notable_genres: ["драма", "феєрія", "поезія"],
    awards: ["Класик української літератури"],
    biography: "Видатна українська письменниця, поетеса, перекладачка та культурна діячка."
  },
  {
    name: "Іван Франко",
    birth_year: Int32(1856),
    death_year: Int32(1916),
    life_years: { birth: Int32(1856), death: Int32(1916) },
    nationality: "український",
    notable_genres: ["роман", "поезія", "новела", "історична проза"],
    awards: ["Доктор філософії Віденського університету"],
    biography: "Письменник, поет, публіцист, учений, перекладач і громадський діяч."
  },
  {
    name: "Михайло Коцюбинський",
    birth_year: Int32(1864),
    death_year: Int32(1913),
    life_years: { birth: Int32(1864), death: Int32(1913) },
    nationality: "український",
    notable_genres: ["повість", "імпресіонізм", "модернізм"],
    awards: ["Почесний діяч українського модернізму"],
    biography: "Український письменник-модерніст, майстер психологічної та пейзажної прози."
  },
  {
    name: "Панас Мирний",
    birth_year: Int32(1849),
    death_year: Int32(1920),
    life_years: { birth: Int32(1849), death: Int32(1920) },
    nationality: "український",
    notable_genres: ["роман", "реалізм", "драма"],
    awards: ["Корифей соціально-психологічного роману"],
    biography: "Український письменник-реаліст, драматург і громадський діяч."
  },
  {
    name: "Григорій Квітка-Основ'яненко",
    birth_year: Int32(1778),
    death_year: Int32(1843),
    life_years: { birth: Int32(1778), death: Int32(1843) },
    nationality: "український",
    notable_genres: ["повість", "містика", "сентименталізм"],
    awards: ["Засновник художньої прози нової української літератури"],
    biography: "Письменник, засновник новітньої української прози та соціально-побутової комедії."
  },
  {
    name: "Василь Стефаник",
    birth_year: Int32(1871),
    death_year: Int32(1936),
    life_years: { birth: Int32(1871), death: Int32(1936) },
    nationality: "український",
    notable_genres: ["новела", "експресіонізм", "реалізм"],
    awards: ["Майстер експресіоністичної новели"],
    biography: "Письменник-новеліст, майстер психологічної малої прози про життя покутського селянства."
  },
  {
    name: "Іван Багряний",
    birth_year: Int32(1906),
    death_year: Int32(1963),
    life_years: { birth: Int32(1906), death: Int32(1963) },
    nationality: "український",
    notable_genres: ["роман", "пригоди", "політична проза"],
    awards: ["Національна премія України імені Тараса Шевченка (посмертно, 1992)"],
    biography: "Український поет, прозаїк, публіцист і політичний діяч."
  },
  {
    name: "Ольга Кобилянська",
    birth_year: Int32(1863),
    death_year: Int32(1942),
    life_years: { birth: Int32(1863), death: Int32(1942) },
    nationality: "український",
    notable_genres: ["повість", "роман", "модернізм"],
    awards: ["Класик української модерністської прози"],
    biography: "Українська письменниця-модерністка з Буковини, учасниця феміністичного руху."
  },
  {
    name: "Ліна Костенко",
    birth_year: Int32(1930),
    death_year: null,
    life_years: { birth: Int32(1930), death: null },
    nationality: "український",
    notable_genres: ["поезія", "історичний роман у віршах"],
    awards: ["Шевченківська премія (1987)", "Орден Почесного легіону (2022)"],
    biography: "Видатна українська поетеса-шістдесятниця, авторка роману у віршах «Маруся Чурай»."
  }
]);
print("Додано авторів:", Object.keys(authorsRes.insertedIds).length);

// ----------------------------------------------------------------------------
// 3. Наповнення колекції books (12 документів)
// ----------------------------------------------------------------------------
const booksRes = db.books.insertMany([
  {
    title: "Кобзар",
    author: "Тарас Шевченко",
    publication_year: Int32(1840),
    pages: Int32(238),
    isbn: "978-966-03-4421-6",
    genres: ["поезія", "романтизм"],
    available: true,
    borrowed_count: Int32(14),
    publisher: { name: "А-БА-БА-ГА-ЛА-МА-ГА", city: "Київ" },
    description: "Збірка віршів і поем Тараса Шевченка, основа української поезії.",
    ratings: [
      { user: "ivan_petrov", score: Int32(5), date: new Date("2025-02-10") },
      { user: "maria_kovalenko", score: Int32(5), date: new Date("2025-03-01") }
    ]
  },
  {
    title: "Лісова пісня",
    author: "Леся Українка",
    publication_year: Int32(1911),
    pages: Int32(128),
    isbn: "978-966-03-3918-2",
    genres: ["драма", "феєрія", "романтизм"],
    available: true,
    borrowed_count: Int32(11),
    publisher: { name: "Основи", city: "Київ" },
    description: "Драма-феєрія за мотивами українського фольклору Волинського Полісся.",
    ratings: [
      { user: "maria_kovalenko", score: Int32(5), date: new Date("2025-02-22") }
    ]
  },
  {
    title: "Захар Беркут",
    author: "Іван Франко",
    publication_year: Int32(1883),
    pages: Int32(256),
    isbn: "978-966-03-6127-5",
    genres: ["роман", "історична проза"],
    available: false,
    borrowed_count: Int32(9),
    publisher: { name: "Фоліо", city: "Харків" },
    description: "Історичний роман про боротьбу карпатських горян проти монгольської навали.",
    ratings: [
      { user: "dmytro_bondar", score: Int32(5), date: new Date("2025-01-29") },
      { user: "olena_kravchuk", score: Int32(4), date: new Date("2025-04-02") }
    ]
  },
  {
    title: "Тіні забутих предків",
    author: "Михайло Коцюбинський",
    publication_year: Int32(1911),
    pages: Int32(96),
    isbn: "978-966-03-5214-3",
    genres: ["повість", "романтизм", "модернізм"],
    available: true,
    borrowed_count: Int32(15),
    publisher: { name: "Видавництво Старого Лева", city: "Львів" },
    description: "Поетична повість про трагічне кохання Івана та Марічки в Карпатах.",
    ratings: [
      { user: "ivan_petrov", score: Int32(5), date: new Date("2025-02-18") }
    ]
  },
  {
    title: "Хіба ревуть воли, як ясла повні",
    author: "Панас Мирний",
    publication_year: Int32(1880),
    pages: Int32(384),
    isbn: "978-966-03-4856-6",
    genres: ["роман", "реалізм"],
    available: true,
    borrowed_count: Int32(7),
    publisher: { name: "Фоліо", city: "Харків" },
    description: "Соціально-психологічний роман про важке життя селян та долю Чіпки Варениченка.",
    ratings: [
      { user: "anna_melnyk", score: Int32(4), date: new Date("2025-03-12") }
    ]
  },
  {
    title: "Каменярі",
    author: "Іван Франко",
    publication_year: Int32(1878),
    pages: Int32(64),
    isbn: "978-966-03-7841-9",
    genres: ["поезія", "реалізм"],
    available: true,
    borrowed_count: Int32(5),
    publisher: { name: "Світ", city: "Львів" },
    description: "Збірка громадянської та соціальної поезії про незламних борців за правду.",
    ratings: [
      { user: "dmytro_bondar", score: Int32(4), date: new Date("2025-02-05") }
    ]
  },
  {
    title: "Конотопська відьма",
    author: "Григорій Квітка-Основ'яненко",
    publication_year: Int32(1837),
    pages: Int32(112),
    isbn: "978-966-03-3762-1",
    genres: ["повість", "містика"],
    available: true,
    borrowed_count: Int32(8),
    publisher: { name: "Клуб Сімейного Дозвілля", city: "Харків" },
    description: "Сатирично-фантастична українська повість про сотника Забрьоху та Явдоху Зубиху.",
    ratings: [
      { user: "taras_lysenko", score: Int32(5), date: new Date("2025-03-19") }
    ]
  },
  {
    title: "Маруся",
    author: "Григорій Квітка-Основ'яненко",
    publication_year: Int32(1834),
    pages: Int32(96),
    isbn: "978-966-03-4125-3",
    genres: ["повість", "сентименталізм"],
    available: false,
    borrowed_count: Int32(6),
    publisher: { name: "Знання", city: "Київ" },
    description: "Сентиментальна повість про чисте й нещасливе кохання сільської дівчини.",
    ratings: [
      { user: "sofia_tkachenko", score: Int32(4), date: new Date("2025-01-25") }
    ]
  },
  {
    title: "Камінний хрест",
    author: "Василь Стефаник",
    publication_year: Int32(1900),
    pages: Int32(48),
    isbn: "978-966-03-5427-7",
    genres: ["новела", "реалізм"],
    available: true,
    borrowed_count: Int32(4),
    publisher: { name: "Апріорі", city: "Львів" },
    description: "Психологічна збірка новел про важке життя селян і прощання емігрантів із рідною землею.",
    ratings: [
      { user: "bohdan_savchuk", score: Int32(5), date: new Date("2025-04-01") }
    ]
  },
  {
    title: "Intermezzo",
    author: "Михайло Коцюбинський",
    publication_year: Int32(1909),
    pages: Int32(72),
    isbn: "978-966-03-6843-4",
    genres: ["повість", "імпресіонізм"],
    available: true,
    borrowed_count: Int32(6),
    publisher: { name: "Веселка", city: "Київ" },
    description: "Імпресіоністична новела-повість про внутрішнє очищення митця серед природи.",
    ratings: [
      { user: "kateryna_moroz", score: Int32(5), date: new Date("2025-03-27") }
    ]
  },
  {
    title: "Тигролови",
    author: "Іван Багряний",
    publication_year: Int32(1944),
    pages: Int32(416),
    isbn: "978-966-03-3527-6",
    genres: ["роман", "пригоди", "політична проза"],
    available: true,
    borrowed_count: Int32(18),
    publisher: { name: "Школа", city: "Харків" },
    description: "Пригодницький роман про незламного Григорія Многогрішного в тайзі.",
    ratings: [
      { user: "ivan_petrov", score: Int32(5), date: new Date("2025-03-15") },
      { user: "yulia_polishchuk", score: Int32(5), date: new Date("2025-04-05") }
    ]
  },
  {
    title: "Маруся Чурай",
    author: "Ліна Костенко",
    publication_year: Int32(1979),
    pages: Int32(224),
    isbn: "978-966-03-8112-4",
    genres: ["поезія", "історична проза"],
    available: true,
    borrowed_count: Int32(12),
    publisher: { name: "А-БА-БА-ГА-ЛА-МА-ГА", city: "Київ" },
    description: "Історичний роман у віршах про талановиту піснярку з Полтави.",
    ratings: [
      { user: "maria_kovalenko", score: Int32(5), date: new Date("2025-04-08") }
    ]
  }
]);
print("Додано книг:", Object.keys(booksRes.insertedIds).length);

// ----------------------------------------------------------------------------
// 4. Наповнення колекції users (10 документів)
// ----------------------------------------------------------------------------
const usersRes = db.users.insertMany([
  {
    username: "ivan_petrov",
    email: "ivan.petrov@email.com",
    registration_date: new Date("2024-01-15"),
    borrowed_books: ["Кобзар", "Тіні забутих предків", "Тигролови"],
    favorite_genres: ["поезія", "пригоди"],
    profile: { full_name: "Іван Петров", city: "Луцьк", membership_tier: "premium" },
    status: "active"
  },
  {
    username: "maria_kovalenko",
    email: "maria.kovalenko@email.com",
    registration_date: new Date("2024-02-20"),
    borrowed_books: ["Лісова пісня", "Маруся Чурай"],
    favorite_genres: ["драма", "поезія"],
    profile: { full_name: "Марія Коваленко", city: "Київ", membership_tier: "standard" },
    status: "active"
  },
  {
    username: "oleksandr_sydorov",
    email: "alex.sydorov@email.com",
    registration_date: new Date("2024-03-10"),
    borrowed_books: [],
    favorite_genres: ["роман", "історична проза"],
    profile: { full_name: "Олександр Сидоров", city: "Львів", membership_tier: "standard" },
    status: "active"
  },
  {
    username: "anna_melnyk",
    email: "anna.melnyk@email.com",
    registration_date: new Date("2023-11-05"),
    borrowed_books: ["Хіба ревуть воли, як ясла повні"],
    favorite_genres: ["роман", "реалізм"],
    profile: { full_name: "Анна Мельник", city: "Рівне", membership_tier: "premium" },
    status: "active"
  },
  {
    username: "dmytro_bondar",
    email: "dmytro.bondar@email.com",
    registration_date: new Date("2024-01-28"),
    borrowed_books: ["Захар Беркут", "Каменярі"],
    favorite_genres: ["історична проза", "поезія"],
    profile: { full_name: "Дмитро Бондар", city: "Луцьк", membership_tier: "standard" },
    status: "suspended"
  },
  {
    username: "olena_kravchuk",
    email: "olena.kravchuk@email.com",
    registration_date: new Date("2024-04-12"),
    borrowed_books: ["Конотопська відьма", "Маруся"],
    favorite_genres: ["містика", "повість"],
    profile: { full_name: "Олена Кравчук", city: "Тернопіль", membership_tier: "standard" },
    status: "active"
  },
  {
    username: "taras_lysenko",
    email: "taras.lysenko@email.com",
    registration_date: new Date("2024-05-03"),
    borrowed_books: ["Камінний хрест"],
    favorite_genres: ["новела", "реалізм"],
    profile: { full_name: "Тарас Лисенко", city: "Харків", membership_tier: "standard" },
    status: "active"
  },
  {
    username: "sofia_tkachenko",
    email: "sofia.tkachenko@email.com",
    registration_date: new Date("2024-06-18"),
    borrowed_books: ["Intermezzo", "Тіні забутих предків"],
    favorite_genres: ["імпресіонізм", "модернізм"],
    profile: { full_name: "Софія Ткаченко", city: "Полтава", membership_tier: "premium" },
    status: "active"
  },
  {
    username: "bohdan_savchuk",
    email: "bohdan.savchuk@email.com",
    registration_date: new Date("2024-07-09"),
    borrowed_books: [],
    favorite_genres: ["пригоди", "роман"],
    profile: { full_name: "Богдан Савчук", city: "Луцьк", membership_tier: "standard" },
    status: "inactive"
  },
  {
    username: "yulia_polishchuk",
    email: "yulia.polishchuk@email.com",
    registration_date: new Date("2024-08-21"),
    borrowed_books: ["Тигролови", "Лісова пісня", "Кобзар", "Захар Беркут"],
    favorite_genres: ["пригоди", "поезія", "драма"],
    profile: { full_name: "Юлія Поліщук", city: "Одеса", membership_tier: "premium" },
    status: "active"
  }
]);
print("Додано користувачів:", Object.keys(usersRes.insertedIds).length);

// ----------------------------------------------------------------------------
// 5. Базові CRUD операції (Рівень 1)
// ----------------------------------------------------------------------------
print("\n=== 2. CRUD: CREATE (insertOne / insertMany для тимчасових записів) ===");
const oneIns = db.books.insertOne({
  title: "Застарілий довідник",
  author: "Невідомий автор",
  publication_year: Int32(1995),
  pages: Int32(120),
  isbn: "978-966-03-0001-1",
  genres: ["довідник"],
  available: false,
  borrowed_count: Int32(0),
  description: "Тимчасовий довідник для демонстрації insertOne/deleteOne."
});
print("insertOne acknowledged:", oneIns.acknowledged, "insertedId:", oneIns.insertedId);

const manyIns = db.books.insertMany([
  {
    title: "Тимчасова книга 1",
    author: "Тест",
    publication_year: Int32(2000),
    pages: Int32(50),
    isbn: "978-966-03-0002-8",
    genres: ["тест"],
    available: false,
    temp: true
  },
  {
    title: "Тимчасова книга 2",
    author: "Тест",
    publication_year: Int32(2001),
    pages: Int32(60),
    isbn: "978-966-03-0003-5",
    genres: ["тест"],
    available: false,
    temp: true
  }
]);
print("insertMany count:", Object.keys(manyIns.insertedIds).length);

db.users.insertOne({
  username: "old_user",
  email: "old.user@email.com",
  registration_date: new Date("2020-01-01"),
  borrowed_books: [],
  favorite_genres: [],
  status: "suspended"
});

print("\n=== 3. CRUD: READ (рівність, порівняння, логіка, проєкція, сортування) ===");
print("Книги Івана Франка:", db.books.find({ author: "Іван Франко" }, { title: 1, publication_year: 1, _id: 0 }).toArray().map(b => `${b.title} (${b.publication_year})`).join(", "));
print("Книги > 200 сторінок:", db.books.find({ pages: { $gt: 200 } }, { title: 1, pages: 1, _id: 0 }).toArray().map(b => `${b.title}: ${b.pages} с.`).join(", "));
print("Доступні книги (від найновіших, топ 3):", JSON.stringify(db.books.find({ available: true }, { title: 1, author: 1, publication_year: 1, _id: 0 }).sort({ publication_year: -1 }).limit(3).toArray()));
print("Тарас Шевченко АБО жанр романтизм ($or):", db.books.find({ $or: [{ author: "Тарас Шевченко" }, { genres: "романтизм" }] }, { title: 1, _id: 0 }).toArray().map(b => b.title).join(", "));
print("Пошук за regex (/Лісова/i):", db.books.findOne({ title: { $regex: /Лісова/i } }, { title: 1, author: 1, _id: 0 }).title);

print("\n=== 4. CRUD: UPDATE (updateOne, updateMany, $push, $inc, $unset, replaceOne) ===");
// Додавання тимчасової нотатки та видалення через $unset
db.books.updateOne({ title: "Захар Беркут" }, { $set: { temporary_note: "На реставрації" } });
const unsetRes = db.books.updateOne({ title: "Захар Беркут" }, { $unset: { temporary_note: "" } });
print("updateOne + $unset modifiedCount:", unsetRes.modifiedCount);

// Додавання рейтингу до книги "Лісова пісня" через $push
const pushRes = db.books.updateOne(
  { title: "Лісова пісня" },
  { $push: { ratings: { user: "ivan_petrov", score: Int32(5), date: new Date("2025-04-10") } } }
);
print("updateOne $push modifiedCount:", pushRes.modifiedCount);

// Масове оновлення класики XIX століття
const manyUpd = db.books.updateMany(
  { publication_year: { $lt: 1900 } },
  { $set: { category: "класика XIX століття" } }
);
print("updateMany (publication_year < 1900) matched/modified:", manyUpd.matchedCount, "/", manyUpd.modifiedCount);

// Інкрементування лічильника видач
const incRes = db.books.updateOne(
  { title: "Тіні забутих предків" },
  { $inc: { borrowed_count: Int32(1) } }
);
print("updateOne $inc borrowed_count modifiedCount:", incRes.modifiedCount);

// Демонстрація replaceOne на тимчасовому документі (повна заміна документа)
const repRes = db.books.replaceOne(
  { title: "Тимчасова книга 1" },
  {
    title: "Тимчасова книга 1 (замінена)",
    author: "Тест",
    publication_year: Int32(2025),
    pages: Int32(99),
    isbn: "978-966-03-0002-8",
    genres: ["тест"],
    available: false,
    temp: true
  }
);
print("replaceOne modifiedCount:", repRes.modifiedCount);

print("\n=== 5. CRUD: DELETE (deleteOne, deleteMany для тимчасових записів) ===");
const delOneBook = db.books.deleteOne({ title: "Застарілий довідник" });
const delManyBooks = db.books.deleteMany({ temp: true, available: false });
const delOldUser = db.users.deleteOne({ status: "suspended", username: "old_user" });
print("deleteOne(Застарілий довідник):", delOneBook.deletedCount);
print("deleteMany(temp: true, available: false):", delManyBooks.deletedCount);
print("deleteOne(old_user):", delOldUser.deletedCount);

print("\n=== 6. Підсумкова кількість документів у колекціях ===");
print("authors:", db.authors.countDocuments());
print("books:", db.books.countDocuments());
print("users:", db.users.countDocuments());
