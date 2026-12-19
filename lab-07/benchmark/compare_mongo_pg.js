// Порівняльний бенчмарк MongoDB vs PostgreSQL на ідентичному наборі даних:
// 200 користувачів, 10 категорій, 20 тегів, 5 000 постів, 25 000 коментарів.
// Використовуються окремі БД: blog_benchmark_mongo та blog_system_pg.

const fs = require("fs");
const path = require("path");
const { createRequire } = require("module");
const appRequire = createRequire(path.join(__dirname, "..", "blog-app", "package.json"));
const { MongoClient, ObjectId } = appRequire("mongodb");
const { Client: PgClient } = appRequire("pg");

const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017";
const MONGO_BENCH_DB = "blog_benchmark_mongo";
const PG_CONFIG = {
  host: process.env.PG_HOST || "localhost",
  port: parseInt(process.env.PG_PORT, 10) || 1111,
  user: process.env.PG_USER || "postgres",
  password: process.env.PG_PASSWORD || "itsjentelmen17",
  database: "blog_system_pg"
};

const USERS_COUNT = 200;
const CATEGORIES_COUNT = 10;
const POSTS_COUNT = 5000;
const COMMENTS_PER_POST = 5;
const ITERATIONS = 30;
const WARMUP = 5;

const TAG_NAMES = [
  "javascript", "python", "mongodb", "react", "nodejs",
  "docker", "kubernetes", "aws", "typescript", "vue",
  "postgresql", "security", "ai", "devops", "performance",
  "testing", "graphql", "redis", "linux", "cloud"
];

const CAT_NAMES = [
  "Веброзробка", "Мобільні додатки", "Бази даних", "DevOps", "Штучний інтелект",
  "Хмарні технології", "Безпека", "UX/UI", "Архітектура ПЗ", "Тестування"
];

function stats(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const avg = sorted.reduce((s, v) => s + v, 0) / sorted.length;
  const p50 = sorted[Math.floor(sorted.length * 0.5)];
  const p95 = sorted[Math.floor(sorted.length * 0.95)];
  return {
    avgMs: Number(avg.toFixed(3)),
    p50Ms: Number(p50.toFixed(3)),
    p95Ms: Number(p95.toFixed(3))
  };
}

async function measure(fn, warmup = WARMUP, iterations = ITERATIONS) {
  for (let i = 0; i < warmup; i++) await fn(i);
  const times = [];
  for (let i = 0; i < iterations; i++) {
    const t0 = process.hrtime.bigint();
    await fn(i);
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    times.push(ms);
  }
  return stats(times);
}

async function seedMongo(mdb) {
  await mdb.dropDatabase();
  const baseNow = Date.now();
  const users = [];
  for (let i = 0; i < USERS_COUNT; i++) {
    users.push({
      _id: new ObjectId(),
      username: `bench_user_${i + 1}`,
      email: `bench${i + 1}@example.com`,
      role: i < 5 ? "admin" : i < 120 ? "author" : "reader",
      created_at: new Date(baseNow - i * 3600_000)
    });
  }
  await mdb.collection("users").insertMany(users);

  const categories = CAT_NAMES.map((name, i) => ({
    _id: new ObjectId(),
    name,
    slug: `cat-${i + 1}`
  }));
  await mdb.collection("categories").insertMany(categories);

  const authors = users.filter(u => u.role === "author");
  const posts = [];
  for (let i = 0; i < POSTS_COUNT; i++) {
    const author = authors[i % authors.length];
    const cat = categories[i % categories.length];
    const t1 = TAG_NAMES[i % TAG_NAMES.length];
    const t2 = TAG_NAMES[(i + 2) % TAG_NAMES.length];
    const t3 = TAG_NAMES[(i + 5) % TAG_NAMES.length];
    const createdAt = new Date(baseNow - i * 600_000);
    const keyword = i % 7 === 0 ? "mongodb optimization aggregation" : "javascript backend architecture";

    const comments = [];
    for (let c = 0; c < COMMENTS_PER_POST; c++) {
      const ca = users[(i + c) % users.length];
      comments.push({
        comment_id: new ObjectId(),
        author: { user_id: ca._id, username: ca.username },
        text: `Коментар ${c + 1} до тестової статті ${i + 1}.`,
        status: "approved",
        created_at: new Date(createdAt.getTime() + c * 60_000)
      });
    }

    posts.push({
      title: `Бенчмарк стаття ${i + 1}: ${keyword}`,
      slug: `bench-post-${i + 1}`,
      content: `Детальний текст тестової статті ${i + 1} про ${keyword}, індекси та масштабування баз даних.`,
      excerpt: `Короткий опис ${i + 1}: ${keyword}`,
      author: { user_id: author._id, username: author.username },
      category: { category_id: cat._id, name: cat.name },
      tags: [...new Set([t1, t2, t3])],
      status: "published",
      views: (i * 17) % 5000,
      likes: (i * 7) % 400,
      comments_count: COMMENTS_PER_POST,
      comments,
      created_at: createdAt,
      published_at: createdAt
    });
  }

  // Вставляємо пакетами по 500
  for (let i = 0; i < posts.length; i += 500) {
    await mdb.collection("posts").insertMany(posts.slice(i, i + 500));
  }

  // Індекси, аналогічні PostgreSQL
  await mdb.collection("posts").createIndex({ slug: 1 }, { unique: true });
  await mdb.collection("posts").createIndex({ "author.user_id": 1 });
  await mdb.collection("posts").createIndex({ "category.category_id": 1 });
  await mdb.collection("posts").createIndex({ status: 1, published_at: -1 });
  await mdb.collection("posts").createIndex({ tags: 1 });
  await mdb.collection("posts").createIndex(
    { title: "text", excerpt: "text", content: "text" },
    { default_language: "none" }
  );

  const samplePost = await mdb.collection("posts").findOne({ slug: "bench-post-100" });
  const targetAuthor = authors[0];
  return { samplePostId: samplePost._id, targetAuthorId: targetAuthor._id, sampleUser: users[0] };
}

async function seedPostgres(pg) {
  const schemaSql = fs.readFileSync(path.join(__dirname, "pg_schema.sql"), "utf8");
  await pg.query(schemaSql);

  // Користувачі (200)
  const userValues = [];
  const userParams = [];
  for (let i = 0; i < USERS_COUNT; i++) {
    const role = i < 5 ? "admin" : i < 120 ? "author" : "reader";
    userValues.push(`($${i * 4 + 1}, $${i * 4 + 2}, $${i * 4 + 3}, $${i * 4 + 4})`);
    userParams.push(`bench_user_${i + 1}`, `bench${i + 1}@example.com`, "hash60", role);
  }
  const uRes = await pg.query(
    `INSERT INTO users (username, email, password_hash, role) VALUES ${userValues.join(",")} RETURNING user_id, role`,
    userParams
  );
  const allUserIds = uRes.rows.map(r => r.user_id);
  const authorIds = uRes.rows.filter(r => r.role === "author").map(r => r.user_id);

  // Категорії (10)
  const catValues = CAT_NAMES.map((_, i) => `($${i * 2 + 1}, $${i * 2 + 2})`).join(",");
  const catParams = CAT_NAMES.flatMap((n, i) => [n, `cat-${i + 1}`]);
  const cRes = await pg.query(
    `INSERT INTO categories (name, slug) VALUES ${catValues} RETURNING category_id`,
    catParams
  );
  const catIds = cRes.rows.map(r => r.category_id);

  // Теги (20)
  const tRes = await pg.query(
    `INSERT INTO tags (name) VALUES ${TAG_NAMES.map((_, i) => `($${i + 1})`).join(",")} RETURNING tag_id, name`,
    TAG_NAMES
  );
  const tagIds = tRes.rows.map(r => r.tag_id);
  const tagIdByName = Object.fromEntries(tRes.rows.map(r => [r.name, r.tag_id]));

  // Пости (5000) пакетами по 500
  const baseNow = Date.now();
  const postIds = [];
  for (let start = 0; start < POSTS_COUNT; start += 500) {
    const vals = [];
    const params = [];
    let pIdx = 1;
    const end = Math.min(start + 500, POSTS_COUNT);
    for (let i = start; i < end; i++) {
      const uid = authorIds[i % authorIds.length];
      const cid = catIds[i % catIds.length];
      const createdAt = new Date(baseNow - i * 600_000);
      const keyword = i % 7 === 0 ? "mongodb optimization aggregation" : "javascript backend architecture";
      vals.push(`($${pIdx},$${pIdx+1},$${pIdx+2},$${pIdx+3},$${pIdx+4},$${pIdx+5},'published',$${pIdx+6},$${pIdx+7},$${pIdx+8},$${pIdx+8})`);
      params.push(
        `Бенчмарк стаття ${i + 1}: ${keyword}`,
        `bench-post-${i + 1}`,
        `Детальний текст тестової статті ${i + 1} про ${keyword}, індекси та масштабування баз даних.`,
        `Короткий опис ${i + 1}: ${keyword}`,
        uid,
        cid,
        (i * 17) % 5000,
        (i * 7) % 400,
        createdAt
      );
      pIdx += 9;
    }
    const pRes = await pg.query(
      `INSERT INTO posts (title, slug, content, excerpt, user_id, category_id, status, views, likes, created_at, published_at)
       VALUES ${vals.join(",")} RETURNING post_id`,
      params
    );
    postIds.push(...pRes.rows.map(r => r.post_id));
  }

  // Зв'язки post_tags пакетами
  for (let start = 0; start < POSTS_COUNT; start += 500) {
    const vals = [];
    const end = Math.min(start + 500, POSTS_COUNT);
    for (let i = start; i < end; i++) {
      const pid = postIds[i];
      const uniq = [...new Set([
        tagIds[i % tagIds.length],
        tagIds[(i + 2) % tagIds.length],
        tagIds[(i + 5) % tagIds.length]
      ])];
      for (const tid of uniq) vals.push(`(${pid},${tid})`);
    }
    await pg.query(`INSERT INTO post_tags (post_id, tag_id) VALUES ${vals.join(",")}`);
  }

  // Коментарі (25 000) пакетами по 500 постів
  for (let start = 0; start < POSTS_COUNT; start += 250) {
    const vals = [];
    const params = [];
    let pIdx = 1;
    const end = Math.min(start + 250, POSTS_COUNT);
    for (let i = start; i < end; i++) {
      const pid = postIds[i];
      for (let c = 0; c < COMMENTS_PER_POST; c++) {
        const uid = allUserIds[(i + c) % allUserIds.length];
        vals.push(`($${pIdx},$${pIdx+1},$${pIdx+2},'approved')`);
        params.push(pid, uid, `Коментар ${c + 1} до тестової статті ${i + 1}.`);
        pIdx += 3;
      }
    }
    await pg.query(`INSERT INTO comments (post_id, user_id, text, status) VALUES ${vals.join(",")}`, params);
  }

  await pg.query("ANALYZE;");
  return {
    samplePostId: postIds[99],
    targetAuthorId: authorIds[0],
    sampleUserId: allUserIds[0],
    tagMongodb: tagIdByName.mongodb,
    tagNodejs: tagIdByName.nodejs
  };
}

async function main() {
  console.log("=== Порівняльний бенчмарк MongoDB vs PostgreSQL ===");
  console.log(`Обсяг: ${USERS_COUNT} users, ${CATEGORIES_COUNT} categories, ${POSTS_COUNT} posts, ${POSTS_COUNT * COMMENTS_PER_POST} comments`);
  console.log(`Вимірювань на сценарій: ${WARMUP} warmup + ${ITERATIONS} iterations\n`);

  const mongoClient = new MongoClient(MONGO_URI);
  await mongoClient.connect();
  const mdb = mongoClient.db(MONGO_BENCH_DB);

  const pg = new PgClient(PG_CONFIG);
  await pg.connect();

  try {
    console.log("Заповнення MongoDB...");
    const mSeedT0 = Date.now();
    const mCtx = await seedMongo(mdb);
    const mSeedMs = Date.now() - mSeedT0;
    console.log(`MongoDB заповнено за ${mSeedMs} мс`);

    console.log("Заповнення PostgreSQL...");
    const pSeedT0 = Date.now();
    const pCtx = await seedPostgres(pg);
    const pSeedMs = Date.now() - pSeedT0;
    console.log(`PostgreSQL заповнено за ${pSeedMs} мс\n`);

    const scenarios = [];

    // 1. Читання 1 посту з усіма деталями та коментарями
    const s1Mongo = await measure(async () => {
      await mdb.collection("posts").findOne({ _id: mCtx.samplePostId });
    });
    const s1Pg = await measure(async () => {
      await pg.query(
        `SELECT p.*, u.username, c.name AS category_name,
                array_agg(DISTINCT t.name) AS tags,
                (SELECT json_agg(cm) FROM comments cm WHERE cm.post_id = p.post_id) AS comments
         FROM posts p
         JOIN users u ON u.user_id = p.user_id
         JOIN categories c ON c.category_id = p.category_id
         LEFT JOIN post_tags pt ON pt.post_id = p.post_id
         LEFT JOIN tags t ON t.tag_id = pt.tag_id
         WHERE p.post_id = $1
         GROUP BY p.post_id, u.username, c.name`,
        [pCtx.samplePostId]
      );
    });
    scenarios.push({ key: "read_single_post", name: "Читання 1 посту з коментарями", mongo: s1Mongo, pg: s1Pg });

    // 2. Пагінована стрічка (10 найновіших постів)
    const s2Mongo = await measure(async () => {
      await mdb.collection("posts")
        .find({ status: "published" }, { projection: { content: 0, comments: 0 } })
        .sort({ published_at: -1 })
        .skip(10)
        .limit(10)
        .toArray();
    });
    const s2Pg = await measure(async () => {
      await pg.query(
        `SELECT p.post_id, p.title, p.excerpt, u.username, c.name AS category_name,
                p.views, p.likes, p.published_at, COUNT(cm.comment_id) AS comments_count
         FROM posts p
         JOIN users u ON u.user_id = p.user_id
         JOIN categories c ON c.category_id = p.category_id
         LEFT JOIN comments cm ON cm.post_id = p.post_id
         WHERE p.status = 'published'
         GROUP BY p.post_id, u.username, c.name
         ORDER BY p.published_at DESC
         OFFSET 10 LIMIT 10`
      );
    });
    scenarios.push({ key: "feed_page_10", name: "Стрічка (10 постів + лічильники)", mongo: s2Mongo, pg: s2Pg });

    // 3. Пошук постів за 2 тегами одночасно
    const s3Mongo = await measure(async () => {
      await mdb.collection("posts")
        .find({ status: "published", tags: { $all: ["mongodb", "nodejs"] } }, { projection: { title: 1, tags: 1 } })
        .limit(20)
        .toArray();
    });
    const s3Pg = await measure(async () => {
      await pg.query(
        `SELECT p.post_id, p.title
         FROM posts p
         JOIN post_tags pt ON pt.post_id = p.post_id
         WHERE p.status = 'published' AND pt.tag_id IN ($1, $2)
         GROUP BY p.post_id, p.title
         HAVING COUNT(DISTINCT pt.tag_id) = 2
         LIMIT 20`,
        [pCtx.tagMongodb, pCtx.tagNodejs]
      );
    });
    scenarios.push({ key: "multi_tag_all", name: "Пошук за 2 тегами (AND)", mongo: s3Mongo, pg: s3Pg });

    // 4. Повнотекстовий пошук
    const s4Mongo = await measure(async () => {
      await mdb.collection("posts")
        .find({ $text: { $search: "optimization" }, status: "published" }, { projection: { title: 1, score: { $meta: "textScore" } } })
        .sort({ score: { $meta: "textScore" } })
        .limit(20)
        .toArray();
    });
    const s4Pg = await measure(async () => {
      await pg.query(
        `SELECT post_id, title
         FROM posts
         WHERE status = 'published'
           AND to_tsvector('simple', coalesce(title,'') || ' ' || coalesce(excerpt,'') || ' ' || coalesce(content,'')) @@ plainto_tsquery('simple', 'optimization')
         LIMIT 20`
      );
    });
    scenarios.push({ key: "full_text_search", name: "Повнотекстовий пошук", mongo: s4Mongo, pg: s4Pg });

    // 5. Агрегація: Топ-10 авторів
    const s5Mongo = await measure(async () => {
      await mdb.collection("posts").aggregate([
        { $match: { status: "published" } },
        { $group: { _id: "$author.user_id", username: { $first: "$author.username" }, posts_count: { $sum: 1 }, total_views: { $sum: "$views" } } },
        { $sort: { posts_count: -1, total_views: -1 } },
        { $limit: 10 }
      ]).toArray();
    });
    const s5Pg = await measure(async () => {
      await pg.query(
        `SELECT u.username, COUNT(p.post_id) AS posts_count, SUM(p.views) AS total_views
         FROM posts p
         JOIN users u ON u.user_id = p.user_id
         WHERE p.status = 'published'
         GROUP BY u.user_id, u.username
         ORDER BY posts_count DESC, total_views DESC
         LIMIT 10`
      );
    });
    scenarios.push({ key: "agg_top_authors", name: "Агрегація: Топ-10 авторів", mongo: s5Mongo, pg: s5Pg });

    // 6. Оновлення username автора (ціна денормалізації!)
    const s6Mongo = await measure(async i => {
      const nextName = `bench_author_v${i}`;
      await mdb.collection("users").updateOne({ _id: mCtx.targetAuthorId }, { $set: { username: nextName } });
      await mdb.collection("posts").updateMany({ "author.user_id": mCtx.targetAuthorId }, { $set: { "author.username": nextName } });
    }, 2, 15);
    const s6Pg = await measure(async i => {
      const nextName = `bench_author_v${i}`;
      await pg.query("UPDATE users SET username = $1 WHERE user_id = $2", [nextName, pCtx.targetAuthorId]);
    }, 2, 15);
    scenarios.push({ key: "update_author_name", name: "Оновлення username автора", mongo: s6Mongo, pg: s6Pg });

    // 7. Додавання нового коментаря
    const s7Mongo = await measure(async i => {
      await mdb.collection("posts").updateOne(
        { _id: mCtx.samplePostId },
        {
          $push: {
            comments: {
              comment_id: new ObjectId(),
              author: { user_id: mCtx.sampleUser._id, username: mCtx.sampleUser.username },
              text: `Новий бенчмарк коментар ${i}`,
              status: "approved",
              created_at: new Date()
            }
          },
          $inc: { comments_count: 1 }
        }
      );
    });
    const s7Pg = await measure(async i => {
      await pg.query(
        "INSERT INTO comments (post_id, user_id, text, status) VALUES ($1, $2, $3, 'approved')",
        [pCtx.samplePostId, pCtx.sampleUserId, `Новий бенчмарк коментар ${i}`]
      );
    });
    scenarios.push({ key: "insert_comment", name: "Додавання нового коментаря", mongo: s7Mongo, pg: s7Pg });

    const output = {
      timestamp: new Date().toISOString(),
      dataset: {
        users: USERS_COUNT,
        categories: CATEGORIES_COUNT,
        tags: TAG_NAMES.length,
        posts: POSTS_COUNT,
        comments: POSTS_COUNT * COMMENTS_PER_POST
      },
      seedTimeMs: { mongo: mSeedMs, pg: pSeedMs },
      scenarios
    };

    const outPath = path.join(__dirname, "results.json");
    fs.writeFileSync(outPath, JSON.stringify(output, null, 2), "utf8");

    console.log("Сценарій                              | MongoDB avg | PG avg  | Швидший");
    console.log("--------------------------------------|-------------|---------|--------");
    for (const s of scenarios) {
      const winner = s.mongo.avgMs < s.pg.avgMs
        ? `MongoDB (${(s.pg.avgMs / s.mongo.avgMs).toFixed(2)}x)`
        : `PostgreSQL (${(s.mongo.avgMs / s.pg.avgMs).toFixed(2)}x)`;
      console.log(`${s.name.padEnd(37)} | ${s.mongo.avgMs.toFixed(3).padStart(8)} мс | ${s.pg.avgMs.toFixed(3).padStart(5)} мс | ${winner}`);
    }
    console.log(`\nРезультати збережено у ${outPath}`);
  } finally {
    await mongoClient.close();
    await pg.end();
  }
}

main().catch(err => {
  console.error("Помилка бенчмарку:", err);
  process.exit(1);
});
