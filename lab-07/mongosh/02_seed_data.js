// Крок 4: Детерміноване заповнення БД blog_system реалістичними даними:
// 20 користувачів, 10 категорій, 60 постів, 300+ коментарів (із вкладеними replies
// і статусами модерації), історія версій post_versions та сповіщення notifications.

const blogDb = db.getSiblingDB("blog_system");

// Очищення перед повторним заповненням
blogDb.users.deleteMany({});
blogDb.categories.deleteMany({});
blogDb.posts.deleteMany({});
blogDb.post_versions.deleteMany({});
blogDb.notifications.deleteMany({});

// Детермінований PRNG (Mulberry32)
let seed = 20261219;
function rand() {
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function randInt(min, max) {
  return Math.floor(rand() * (max - min + 1)) + min;
}
function pick(arr) {
  return arr[Math.floor(rand() * arr.length)];
}

const baseNow = new Date("2026-12-18T18:00:00Z").getTime();
const fakeHash = (tag) => "$2b$10$" + (tag + "x".repeat(53)).slice(0, 53);

// 1. 20 користувачів (2 admin, 12 author, 6 reader)
const userProfiles = [
  { username: "mark_admin", full_name: "Марк Гапяк", role: "admin", bio: "Архітектор блог-системи, студент групи ІПЗ-32." },
  { username: "olena_admin", full_name: "Олена Коваленко", role: "admin", bio: "Головна редакторка та модераторка платформи." },
  { username: "ivan_dev", full_name: "Іван Петренко", role: "author", bio: "Senior Backend Engineer. Пишу про MongoDB, PostgreSQL та Go." },
  { username: "maria_js", full_name: "Марія Бондаренко", role: "author", bio: "Frontend-розробниця. React, TypeScript, вебперформанс." },
  { username: "oleksandr_ops", full_name: "Олександр Ткаченко", role: "author", bio: "DevOps інженер. Docker, Kubernetes, CI/CD та Terraform." },
  { username: "andriy_ai", full_name: "Андрій Мельник", role: "author", bio: "ML-інженер. Досліджую LLM, NLP та Python." },
  { username: "natalia_ux", full_name: "Наталія Кравченко", role: "author", bio: "UX/UI дизайнерка. Доступність інтерфейсів і дизайн-системи." },
  { username: "dmytro_sec", full_name: "Дмитро Шевченко", role: "author", bio: "Спеціаліст із кібербезпеки, OWASP, аудит API." },
  { username: "sofia_cloud", full_name: "Софія Мороз", role: "author", bio: "Cloud Solutions Architect (AWS / Azure / GCP)." },
  { username: "taras_arch", full_name: "Тарас Бойко", role: "author", bio: "Software Architect. Мікросервіси, DDD, Event-Driven системи." },
  { username: "yulia_qa", full_name: "Юлія Лисенко", role: "author", bio: "QA Automation Lead. Playwright, Jest, навантажувальне тестування." },
  { username: "maxym_mob", full_name: "Максим Савченко", role: "author", bio: "Мобільний розробник (Flutter, React Native, Kotlin)." },
  { username: "kateryna_data", full_name: "Катерина Поліщук", role: "author", bio: "Data Engineer. ETL, ClickHouse, MongoDB Aggregation." },
  { username: "viktor_node", full_name: "Віктор Романюк", role: "author", bio: "Fullstack-інженер на Node.js, Express та Next.js." },
  { username: "anna_reader", full_name: "Анна Дорошенко", role: "reader", bio: "Цікавлюсь веброзробкою та тестуванням ПЗ." },
  { username: "petro_reader", full_name: "Петро Захарченко", role: "reader", bio: "Вивчаю бази даних та Linux-адміністрування." },
  { username: "iryna_reader", full_name: "Ірина Павленко", role: "reader", bio: "Junior Frontend Developer." },
  { username: "sergiy_reader", full_name: "Сергій Іваненко", role: "reader", bio: "Читаю статті про DevOps і хмарні технології." },
  { username: "daryna_reader", full_name: "Дарина Гнатюк", role: "reader", bio: "Студентка, захоплююсь штучним інтелектом." },
  { username: "bogdan_reader", full_name: "Богдан Олійник", role: "reader", bio: "Системний аналітик, любитель архітектури ПЗ." }
];

const userDocs = userProfiles.map((u, idx) => ({
  username: u.username,
  email: `${u.username}@techblog.ua`,
  password_hash: fakeHash(`user${idx + 1}hash`),
  role: u.role,
  profile: {
    full_name: u.full_name,
    bio: u.bio,
    avatar_url: `https://api.dicebear.com/9.x/avataaars/svg?seed=${u.username}`,
    website: idx % 3 === 0 ? `https://${u.username.replace("_", "")}.dev` : null
  },
  statistics: { posts_count: 0, comments_count: 0 },
  created_at: new Date(baseNow - randInt(90, 360) * 86400000),
  last_login: new Date(baseNow - randInt(0, 14) * 86400000),
  status: "active"
}));

blogDb.users.insertMany(userDocs);
const allUsers = blogDb.users.find().toArray();
const authors = allUsers.filter(u => u.role === "author");

// 2. 10 категорій (з вкладеністю через parent_id)
const rawCategories = [
  { name: "Веброзробка", slug: "web-development", description: "Статті про фронтенд, бекенд та сучасні вебтехнології." },
  { name: "Мобільні додатки", slug: "mobile-apps", description: "Розробка мобільних застосунків під Android та iOS." },
  { name: "Бази даних", slug: "databases", description: "NoSQL та SQL бази даних, оптимізація запитів та індекси." },
  { name: "DevOps", slug: "devops", description: "Автоматизація, контейнеризація Docker, Kubernetes та CI/CD." },
  { name: "Штучний інтелект", slug: "ai", description: "Машинне навчання, нейромережі, LLM та аналіз даних." },
  { name: "Хмарні технології", slug: "cloud", description: "AWS, Azure, Google Cloud та serverless-архітектури.", parentSlug: "devops" },
  { name: "Безпека", slug: "security", description: "Кібербезпека, автентифікація, захист API та даних." },
  { name: "UX/UI", slug: "ux-ui", description: "Проєктування інтерфейсів, дизайн-системи та юзабіліті.", parentSlug: "web-development" },
  { name: "Архітектура ПЗ", slug: "architecture", description: "Патерни проєктування, мікросервіси та DDD." },
  { name: "Тестування", slug: "testing", description: "Модульне, інтеграційне, E2E та навантажувальне тестування." }
];

const insertedCats = {};
for (const c of rawCategories) {
  const res = blogDb.categories.insertOne({
    name: c.name,
    slug: c.slug,
    description: c.description,
    parent_id: c.parentSlug && insertedCats[c.parentSlug] ? insertedCats[c.parentSlug] : null,
    statistics: { posts_count: 0 },
    created_at: new Date(baseNow - randInt(200, 400) * 86400000)
  });
  insertedCats[c.slug] = res.insertedId;
}
const allCategories = blogDb.categories.find().toArray();

// 3. Українські міста (GeoJSON: [lng, lat])
const cities = [
  { city: "Луцьк", coordinates: [25.3254, 50.7472] },
  { city: "Львів", coordinates: [24.0297, 49.8397] },
  { city: "Київ", coordinates: [30.5234, 50.4501] },
  { city: "Харків", coordinates: [36.2304, 49.9935] },
  { city: "Одеса", coordinates: [30.7233, 46.4825] },
  { city: "Дніпро", coordinates: [35.0462, 48.4647] },
  { city: "Івано-Франківськ", coordinates: [24.7111, 48.9226] },
  { city: "Вінниця", coordinates: [28.4682, 49.2331] },
  { city: "Рівне", coordinates: [26.2516, 50.6199] },
  { city: "Тернопіль", coordinates: [25.5948, 49.5535] }
];

// 4. Шаблони заголовків, контенту та тегів (60 реалістичних постів)
const topicTemplates = [
  {
    title: "Проєктування документних схем у MongoDB для високонавантажених систем",
    catSlug: "databases",
    cover: "/covers/mongodb-schema.svg",
    tags: ["mongodb", "nosql", "architecture"],
    excerpt: "Практичні патерни Embedded, Reference, Bucket та Computed для реальних проєктів.",
    body: "При роботі з MongoDB ключовим фактором продуктивності є не нормалізація до 3НФ, а проєктування документів під реальні сценарії читання та запису. У статті розглядаємо гібридний підхід: коли доречно вбудовувати компактні знімки пов'язаних сутностей, а коли виносити дані в окремі колекції з індексованими посиланнями ObjectId. Також аналізуємо патерн Computed для попереднього обчислення лічильників та уникнення дорогих агрегацій на кожному HTTP-запиті."
  },
  {
    title: "Індекси в MongoDB: B-tree, multikey, text та 2dsphere на практиці",
    catSlug: "databases",
    cover: "/covers/mongodb-indexes.svg",
    tags: ["mongodb", "postgresql", "performance"],
    excerpt: "Як читати explain('executionStats') і уникати повного сканування колекцій COLLSCAN.",
    body: "Навіть на кількох тисячах документів відсутність правильного індексу перетворює швидкий запит на повний перебір COLLSCAN. Ми розбираємо правило ESR (Equality, Sort, Range) для складених індексів, багатоключові індекси для масивів тегів, часткові індекси для опублікованих статей та геопросторові індекси 2dsphere. Особливу увагу приділено текстовому пошуку з default_language: 'none' для україномовного контенту."
  },
  {
    title: "Оптимізація REST API на Node.js та Express 5 із кешуванням",
    catSlug: "web-development",
    cover: "/covers/nodejs-cache.svg",
    tags: ["nodejs", "javascript", "performance"],
    excerpt: "Впроваджуємо LRU-кеш із TTL та автоматичною інвалідацією для популярних запитів.",
    body: "Коли API отримує багато однакових запитів на читання стрічки новин або аналітики, найпростіший спосіб зменшити навантаження на MongoDB — додати рівень кешування у пам'яті. У матеріалі показано реалізацію компактного LRU-кешу на основі JavaScript Map з підтримкою TTL, обмеженням розміру та префіксною інвалідацією після операцій POST, PUT, PATCH і DELETE. Також налаштовуємо заголовки X-Cache та X-Response-Time-Ms для діагностики."
  },
  {
    title: "Агрегаційний pipeline у MongoDB: від $match до $facet пагінації",
    catSlug: "databases",
    cover: "/covers/aggregation-pipeline.svg",
    tags: ["mongodb", "nodejs", "analytics"],
    excerpt: "Будуємо складну аналітику, рейтинги авторів та пагінацію одним запитом до БД.",
    body: "Агрегаційний конвеєр MongoDB дозволяє перенести обчислення статистики безпосередньо на сторону СУБД. Розглянемо етапи $match, $group, $unwind, $project та $facet, які дають можливість отримати і поточну сторінку постів, і загальну кількість записів за один мережевий round-trip. Додатково порівнюємо пагінацію через skip/limit та курсорну пагінацію для великих колекцій."
  },
  {
    title: "Контейнеризація MongoDB та Express застосунку в Docker",
    catSlug: "devops",
    cover: "/covers/docker-containers.svg",
    tags: ["docker", "mongodb", "nodejs"],
    excerpt: "Налаштовуємо multi-stage Dockerfile, docker-compose та постійні томи даних.",
    body: "Запуск вебзастосунку разом із базою даних у контейнерах забезпечує відтворюваність середовища розробки та продакшену. У статті крок за кроком створюємо оптимізований Dockerfile для Node.js, підключаємо MongoDB із healthcheck і налаштовуємо іменовані volumes, щоб дані не втрачались під час перезапуску. Окремо пояснюємо роботу внутрішніх мереж Docker та змінних середовища."
  },
  {
    title: "Kubernetes для веброзробників: розгортання та масштабування API",
    catSlug: "devops",
    cover: "/covers/kubernetes-cluster.svg",
    tags: ["kubernetes", "docker", "cloud"],
    excerpt: "Огляд Deployment, Service, ConfigMap та горизонтального автоскейлінгу HPA.",
    body: "Коли один екземпляр Node.js сервера не справляється з піковим трафіком, на допомогу приходить оркестрація контейнерів у Kubernetes. Пояснюємо базові маніфести YAML, стратегії оновлення без простою (Rolling Update), налаштування liveness і readiness probes для безпечного підключення до MongoDB та збереження секретів у Kubernetes Secrets."
  },
  {
    title: "TypeScript у великих React-проєктах: типізація стану та API",
    catSlug: "web-development",
    cover: "/covers/typescript-react.svg",
    tags: ["typescript", "react", "javascript"],
    excerpt: "Зменшуємо кількість помилок у рантаймі за допомогою строгих контрактів даних.",
    body: "Сучасна веброзробка потребує чітких контрактів між фронтендом і REST API. У цій статті ми розглянемо generic-типи для пагінованих відповідей MongoDB, утиліти Partial/Pick/Omit, дискриміновані об'єднання для станів завантаження та валідацію вхідних даних на межі застосунку. Правильна типізація значно спрощує рефакторинг та командну розробку."
  },
  {
    title: "Захист Express.js API: валідація, XSS-екранування та CORS",
    catSlug: "security",
    cover: "/covers/api-security.svg",
    tags: ["security", "nodejs", "javascript"],
    excerpt: "Обов'язковий чекліст безпеки для блог-платформ та публічних вебсервісів.",
    body: "Користувацький контент у блогах — статті, коментарі та теги — є потенційним вектором для XSS-атак і NoSQL-ін'єкцій. Ми розбираємо санітизацію параметрів запиту, сувору перевірку ObjectId, екранування HTML під час рендерингу, захист від операторів $where/$ne у вхідному JSON та обмеження частоти запитів (rate limiting). Наведені приклади легко інтегрувати у будь-який Express-проєкт."
  },
  {
    title: "Сучасні підходи до RAG та векторного пошуку на Python",
    catSlug: "ai",
    cover: "/covers/python-rag-ai.svg",
    tags: ["python", "ai", "mongodb"],
    excerpt: "Поєднуємо семантичні ембедінги з документною базою знань для розумного пошуку.",
    body: "Ключовий пошук часто не знаходить статті, якщо користувач використовує синоніми або іншу словоформу українською мовою. Архітектура Retrieval-Augmented Generation (RAG) вирішує цю проблему за рахунок векторних представлень тексту. У статті розглядаємо підготовку чанків статей, індексацію векторів, гібридне ранжування результатів та інтеграцію Python-сервісу з існуючим блогом."
  },
  {
    title: "Порівняння PostgreSQL та MongoDB: чесні вимірювання на однакових даних",
    catSlug: "databases",
    cover: "/covers/postgres-vs-mongo.svg",
    tags: ["postgresql", "mongodb", "performance"],
    excerpt: "Коли виграє JOIN у реляційній базі, а коли — вбудований документ NoSQL.",
    body: "Вибір між реляційною та документо-орієнтованою СУБД має спиратися на вимірювання, а не на міфи. Ми моделюємо ту саму блог-систему у PostgreSQL (6 нормалізованих таблиць) та MongoDB (денормалізована колекція posts) і порівнюємо час читання одного посту, вибірки стрічки, пошуку за тегами, повнотекстового пошуку, агрегації топ-авторів, оновлення імені автора та вставки коментаря."
  },
  {
    title: "Автоматизоване тестування REST API та інтеграція в CI/CD",
    catSlug: "testing",
    cover: "/covers/api-testing-cicd.svg",
    tags: ["testing", "nodejs", "devops"],
    excerpt: "Пишемо швидкі smoke- та інтеграційні тести для CRUD, кешування та модерації.",
    body: "Надійна система потребує регулярної перевірки кожного ендпоінта після змін у коді. За допомогою вбудованого fetch у сучасному Node.js можна без зайвих залежностей створити набір наскрізних тестів для перевірки статус-кодів, заголовків кешу, версіонування, вкладених коментарів і пагінації. Також показуємо, як запускати тести у GitHub Actions разом із сервісом MongoDB."
  },
  {
    title: "Дизайн-системи та адаптивна сітка карток у чистому CSS",
    catSlug: "ux-ui",
    cover: "/covers/css-design-system.svg",
    tags: ["css", "javascript", "react"],
    excerpt: "Створюємо чистий інтерфейс блогу без важких CSS-фреймворків.",
    body: "CSS Grid із repeat(auto-fill, minmax(320px, 1fr)), змінні :root, плавні стани фокусу та продумана типографіка дозволяють побудувати швидкий і приємний інтерфейс блог-платформи лише кількома сотнями рядків CSS. У статті ділимося принципами контрастності, побудови модальних вікон, відображення ієрархії коментарів із відступами та адаптації під мобільні екрани."
  }
];

const tagsPool = [
  "javascript", "python", "mongodb", "react", "nodejs",
  "docker", "kubernetes", "aws", "typescript", "vue",
  "postgresql", "security", "ai", "devops", "performance"
];

const commentTexts = [
  "Дуже корисна стаття, якраз застосовую цей підхід у курсовому проєкті!",
  "Дякую за чіткі приклади запитів та пояснення індексів.",
  "Цікаво, як це поводитиметься при навантаженні понад 100 тисяч записів?",
  "Варто ще згадати про ліміт розміру документа 16 МБ у MongoDB.",
  "Чудовий розбір! Особливо сподобалась частина про пагінацію через $facet.",
  "Чи плануєте продовження статті з прикладами на Docker Compose?",
  "Гарна структурованість матеріалу, легко читати навіть новачку.",
  "А як щодо безпеки при передачі користувацького тексту у $regex?",
  "Дякую, це зекономило мені кілька годин налагодження продуктивності.",
  "Порівняння з PostgreSQL дуже наочне, чекаю на наступні тести."
];

const replyTexts = [
  "Повністю підтримую, теж звернув увагу на цей момент!",
  "Хороше запитання: при великих обсягах краще виносити коментарі в окрему колекцію.",
  "Дякую за відгук! Обов'язково доповню статтю у наступній версії.",
  "У тесті ми екрануємо спецсимволи перед формуванням регулярного виразу.",
  "Погоджуюсь, індекси реально прискорюють вибірку у десятки разів."
];

const categoryBySlug = Object.fromEntries(allCategories.map(c => [c.slug, c]));
const postDocs = [];
const versionDocs = [];
const notificationDocs = [];

const TOTAL_POSTS = 60;
let totalCommentsAll = 0;

for (let i = 0; i < TOTAL_POSTS; i++) {
  const tpl = topicTemplates[i % topicTemplates.length];
  const cycle = Math.floor(i / topicTemplates.length);
  const author = authors[i % authors.length];
  const category = categoryBySlug[tpl.catSlug] || allCategories[i % allCategories.length];
  const cityInfo = cities[i % cities.length];

  // Невеликий випадковий зсув координат у межах міста
  const lng = Number((cityInfo.coordinates[0] + (rand() - 0.5) * 0.08).toFixed(4));
  const lat = Number((cityInfo.coordinates[1] + (rand() - 0.5) * 0.08).toFixed(4));

  const tags = [...tpl.tags];
  const extraTag = pick(tagsPool);
  if (!tags.includes(extraTag)) tags.push(extraTag);
  if (i % 4 === 0 && !tags.includes("mongodb")) tags.push("mongodb");
  if (i % 5 === 0 && !tags.includes("nodejs")) tags.push("nodejs");

  const status = i < 55 ? "published" : i < 58 ? "draft" : "archived";
  const createdDate = new Date(baseNow - randInt(2, 175) * 86400000 - randInt(0, 86000) * 1000);
  const suffix = cycle === 0 ? "" : ` (Частина ${cycle + 1})`;
  const title = `${tpl.title}${suffix}`;
  const slug = `post-${String(i + 1).padStart(2, "0")}-${tpl.catSlug}-${cycle + 1}`;
  const content = `${tpl.body}\n\nПрактичний кейс №${i + 1} (${cityInfo.city}): у цьому прикладі ми поєднуємо теорію з реальними запитами MongoDB, перевіряємо плани виконання індексів та аналізуємо типові помилки під час інтеграції з вебінтерфейсом на Express.js.`;

  // Коментарі (4–6 кореневих на пост + частина вкладених відповідей)
  const rootCount = randInt(4, 6);
  const comments = [];
  let postCommentTotal = 0;

  for (let c = 0; c < rootCount; c++) {
    const cAuthor = pick(allUsers);
    const cDate = new Date(createdDate.getTime() + randInt(1, 30) * 3600000 * 6);
    const r = rand();
    const cStatus = r < 0.80 ? "approved" : r < 0.93 ? "pending" : "rejected";
    const commentId = new ObjectId();

    const replies = [];
    // Кожному ~40% коментарю додаємо вкладені відповіді (глибина 1–2)
    if (rand() < 0.42) {
      const replyCount = randInt(1, 2);
      for (let rp = 0; rp < replyCount; rp++) {
        const rpAuthor = pick(allUsers);
        const rpDate = new Date(cDate.getTime() + randInt(1, 24) * 3600000);
        const rpId = new ObjectId();
        const nestedReplies = [];
        // Іноді додаємо 2-й рівень вкладеності для перших постів
        if (i < 12 && rp === 0 && rand() < 0.5) {
          const deepAuthor = pick(allUsers);
          nestedReplies.push({
            comment_id: new ObjectId(),
            author: { user_id: deepAuthor._id, username: deepAuthor.username },
            text: "Підтверджую! Перевірив це рішення на власному тестовому стенді.",
            created_at: new Date(rpDate.getTime() + 3600000),
            status: "approved",
            likes: randInt(0, 6),
            liked_by: [],
            replies: []
          });
          postCommentTotal++;
        }

        replies.push({
          comment_id: rpId,
          author: { user_id: rpAuthor._id, username: rpAuthor.username },
          text: pick(replyTexts),
          created_at: rpDate,
          status: cStatus === "rejected" ? "rejected" : "approved",
          likes: randInt(0, 12),
          liked_by: [],
          replies: nestedReplies
        });
        postCommentTotal++;
      }
    }

    comments.push({
      comment_id: commentId,
      author: { user_id: cAuthor._id, username: cAuthor.username },
      text: pick(commentTexts),
      created_at: cDate,
      status: cStatus,
      likes: randInt(0, 25),
      liked_by: [],
      replies
    });
    postCommentTotal++;
  }

  totalCommentsAll += postCommentTotal;
  const views = randInt(120, 2400);
  const likes = randInt(15, 220);
  const dislikes = randInt(0, 18);
  const postId = new ObjectId();

  const postDoc = {
    _id: postId,
    title,
    slug,
    content,
    excerpt: `${tpl.excerpt} (${cityInfo.city}).`,
    author: {
      user_id: author._id,
      username: author.username,
      avatar_url: author.profile.avatar_url
    },
    category: {
      category_id: category._id,
      name: category.name,
      slug: category.slug
    },
    tags,
    featured_image: tpl.cover,
    status,
    location: {
      type: "Point",
      coordinates: [lng, lat],
      city: cityInfo.city
    },
    version: i < 2 ? (i === 0 ? 3 : 2) : 1,
    comments,
    votes: {},
    statistics: {
      views,
      likes,
      dislikes,
      rating_score: likes - dislikes,
      comments_count: postCommentTotal
    },
    created_at: createdDate,
    updated_at: createdDate,
    published_at: status === "published" ? createdDate : null
  };

  postDocs.push(postDoc);

  // Історія версій для перших постів + v1 для решти
  if (i === 0) {
    versionDocs.push({
      post_id: postId,
      version: 1,
      title: tpl.title + " (чернетка)",
      content: tpl.body + " Початкова версія матеріалу без практичного кейсу.",
      excerpt: "Перша версія статті про проєктування схем MongoDB.",
      tags: ["mongodb", "nosql"],
      status: "draft",
      change_summary: "Початкове створення статті",
      edited_by: { user_id: author._id, username: author.username },
      edited_at: new Date(createdDate.getTime() - 2 * 86400000)
    });
    versionDocs.push({
      post_id: postId,
      version: 2,
      title: tpl.title,
      content: tpl.body + " Додано пояснення патернів Embedded та Reference.",
      excerpt: tpl.excerpt,
      tags: ["mongodb", "nosql", "architecture"],
      status: "published",
      change_summary: "Розширено приклади патернів та опубліковано",
      edited_by: { user_id: author._id, username: author.username },
      edited_at: new Date(createdDate.getTime() - 86400000)
    });
    versionDocs.push({
      post_id: postId,
      version: 3,
      title,
      content,
      excerpt: postDoc.excerpt,
      tags,
      status,
      change_summary: "Додано практичний кейс та геолокацію",
      edited_by: { user_id: allUsers[1]._id, username: allUsers[1].username },
      edited_at: createdDate
    });
  } else if (i === 1) {
    versionDocs.push({
      post_id: postId,
      version: 1,
      title,
      content: tpl.body + " Попередня редакція статті про індекси.",
      excerpt: tpl.excerpt,
      tags: ["mongodb", "performance"],
      status: "published",
      change_summary: "Початкова публікація",
      edited_by: { user_id: author._id, username: author.username },
      edited_at: new Date(createdDate.getTime() - 86400000)
    });
    versionDocs.push({
      post_id: postId,
      version: 2,
      title,
      content,
      excerpt: postDoc.excerpt,
      tags,
      status,
      change_summary: "Уточнено приклади explain('executionStats')",
      edited_by: { user_id: author._id, username: author.username },
      edited_at: createdDate
    });
  } else {
    versionDocs.push({
      post_id: postId,
      version: 1,
      title,
      content,
      excerpt: postDoc.excerpt,
      tags,
      status,
      change_summary: "Початкова публікація",
      edited_by: { user_id: author._id, username: author.username },
      edited_at: createdDate
    });
  }

  // Початкові сповіщення для авторів (2–3 останні коментарі)
  if (i < 15 && comments.length > 0) {
    const latestC = comments[0];
    if (!latestC.author.user_id.equals(author._id)) {
      notificationDocs.push({
        recipient_id: author._id,
        post_id: postId,
        post_title: title,
        comment_id: latestC.comment_id,
        actor: latestC.author,
        type: "new_comment",
        message: `${latestC.author.username} залишив(ла) коментар до вашої статті "${title.slice(0, 45)}..."`,
        is_read: i % 3 === 0,
        created_at: latestC.created_at
      });
    }
  }
}

blogDb.posts.insertMany(postDocs);
blogDb.post_versions.insertMany(versionDocs);
if (notificationDocs.length > 0) {
  blogDb.notifications.insertMany(notificationDocs);
}

// Синхронізація лічильників Computed у users та categories
const userPostCounts = {};
const userCommentCounts = {};
const catPostCounts = {};

function walkComments(list) {
  for (const cm of list) {
    const uid = cm.author.user_id.toString();
    userCommentCounts[uid] = (userCommentCounts[uid] || 0) + 1;
    if (Array.isArray(cm.replies) && cm.replies.length > 0) {
      walkComments(cm.replies);
    }
  }
}

for (const p of postDocs) {
  const aid = p.author.user_id.toString();
  const cid = p.category.category_id.toString();
  userPostCounts[aid] = (userPostCounts[aid] || 0) + 1;
  catPostCounts[cid] = (catPostCounts[cid] || 0) + 1;
  walkComments(p.comments);
}

for (const u of allUsers) {
  const uid = u._id.toString();
  blogDb.users.updateOne(
    { _id: u._id },
    {
      $set: {
        "statistics.posts_count": userPostCounts[uid] || 0,
        "statistics.comments_count": userCommentCounts[uid] || 0
      }
    }
  );
}

for (const c of allCategories) {
  const cid = c._id.toString();
  blogDb.categories.updateOne(
    { _id: c._id },
    { $set: { "statistics.posts_count": catPostCounts[cid] || 0 } }
  );
}

print("=== Підсумок заповнення БД blog_system ===");
print("users:", blogDb.users.countDocuments());
print("categories:", blogDb.categories.countDocuments());
print("posts (усього):", blogDb.posts.countDocuments());
print("posts (published):", blogDb.posts.countDocuments({ status: "published" }));
print("post_versions:", blogDb.post_versions.countDocuments());
print("notifications:", blogDb.notifications.countDocuments());
print("усього коментарів (кореневі + вкладені replies):", totalCommentsAll);
