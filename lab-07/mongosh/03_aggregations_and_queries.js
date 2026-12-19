// Крок 5 + Рівні 2-3: Агрегаційні запити, $facet-пагінація, мультитеги, $text, $geoNear і explain()

const blogDb = db.getSiblingDB("blog_system");

print("=== 1. Топ-10 авторів за кількістю постів ===");
const topAuthors = blogDb.posts.aggregate([
  { $match: { status: "published" } },
  {
    $group: {
      _id: "$author.user_id",
      username: { $first: "$author.username" },
      posts_count: { $sum: 1 },
      total_views: { $sum: "$statistics.views" },
      total_likes: { $sum: "$statistics.likes" }
    }
  },
  { $sort: { posts_count: -1, total_views: -1 } },
  { $limit: 10 },
  {
    $project: {
      _id: 0,
      username: 1,
      posts_count: 1,
      total_views: 1,
      total_likes: 1,
      avg_views_per_post: { $round: [{ $divide: ["$total_views", "$posts_count"] }, 1] }
    }
  }
]).toArray();
printjson(topAuthors);

print("\n=== 2. Популярні категорії ===");
const topCategories = blogDb.posts.aggregate([
  { $match: { status: "published" } },
  {
    $group: {
      _id: "$category.category_id",
      category_name: { $first: "$category.name" },
      posts_count: { $sum: 1 },
      total_views: { $sum: "$statistics.views" },
      avg_likes: { $avg: "$statistics.likes" }
    }
  },
  { $sort: { posts_count: -1, total_views: -1 } },
  {
    $project: {
      _id: 0,
      category_name: 1,
      posts_count: 1,
      total_views: 1,
      avg_likes: { $round: ["$avg_likes", 1] }
    }
  }
]).toArray();
printjson(topCategories);

print("\n=== 3. Статистика коментарів (зведення по постах) ===");
const commentStats = blogDb.posts.aggregate([
  { $match: { status: "published" } },
  {
    $group: {
      _id: null,
      total_posts: { $sum: 1 },
      total_comments: { $sum: "$statistics.comments_count" },
      avg_comments_per_post: { $avg: "$statistics.comments_count" },
      max_comments: { $max: "$statistics.comments_count" },
      min_comments: { $min: "$statistics.comments_count" },
      root_comments_count: { $sum: { $size: "$comments" } }
    }
  },
  {
    $project: {
      _id: 0,
      total_posts: 1,
      root_comments_count: 1,
      total_comments: 1,
      avg_comments_per_post: { $round: ["$avg_comments_per_post", 2] },
      min_comments: 1,
      max_comments: 1
    }
  }
]).toArray();
printjson(commentStats);

print("\n=== 3b. Розподіл кореневих коментарів за статусами модерації ===");
const modStats = blogDb.posts.aggregate([
  { $unwind: "$comments" },
  { $group: { _id: "$comments.status", count: { $sum: 1 } } },
  { $sort: { count: -1 } }
]).toArray();
printjson(modStats);

print("\n=== 4. Розподіл постів за тегами (Топ-10) ===");
const topTags = blogDb.posts.aggregate([
  { $match: { status: "published" } },
  { $unwind: "$tags" },
  {
    $group: {
      _id: "$tags",
      posts_count: { $sum: 1 },
      avg_views: { $avg: "$statistics.views" }
    }
  },
  { $sort: { posts_count: -1 } },
  { $limit: 10 },
  {
    $project: {
      _id: 0,
      tag: "$_id",
      posts_count: 1,
      avg_views: { $round: ["$avg_views", 0] }
    }
  }
]).toArray();
printjson(topTags);

print("\n=== 5. Пагінація через $facet (сторінка 2, по 5 постів) ===");
const page = 2;
const perPage = 5;
const facetPage = blogDb.posts.aggregate([
  { $match: { status: "published" } },
  { $sort: { published_at: -1, _id: -1 } },
  {
    $facet: {
      items: [
        { $skip: (page - 1) * perPage },
        { $limit: perPage },
        { $project: { _id: 0, title: 1, "author.username": 1, "category.name": 1, published_at: 1 } }
      ],
      total: [{ $count: "count" }]
    }
  }
]).toArray();
printjson(facetPage);

print("\n=== 6. Пошук за множинними тегами ($all vs $in) ===");
const bothTagsCount = blogDb.posts.countDocuments({ status: "published", tags: { $all: ["mongodb", "nodejs"] } });
const anyTagsCount = blogDb.posts.countDocuments({ status: "published", tags: { $in: ["mongodb", "nodejs"] } });
print(`Пости з ОБИДВОМА тегами (mongodb, nodejs) [$all]: ${bothTagsCount}`);
print(`Пости з БУДЬ-ЯКИМ тегом (mongodb, nodejs) [$in]: ${anyTagsCount}`);

print("\n=== 7. Повнотекстовий пошук ($text: 'MongoDB') ===");
const textResults = blogDb.posts.find(
  { $text: { $search: "MongoDB" }, status: "published" },
  { _id: 0, title: 1, score: { $meta: "textScore" } }
).sort({ score: { $meta: "textScore" } }).limit(5).toArray();
printjson(textResults);

print("\n=== 8. Геопросторовий пошук ($geoNear, радіус 150 км від Луцька) ===");
const nearbyPosts = blogDb.posts.aggregate([
  {
    $geoNear: {
      near: { type: "Point", coordinates: [25.3254, 50.7472] },
      distanceField: "distance_meters",
      maxDistance: 150000,
      spherical: true,
      query: { status: "published" }
    }
  },
  { $limit: 5 },
  {
    $project: {
      _id: 0,
      title: 1,
      city: "$location.city",
      distance_km: { $round: [{ $divide: ["$distance_meters", 1000] }, 1] }
    }
  }
]).toArray();
printjson(nearbyPosts);

print("\n=== 9. Перевірка планів виконання explain('executionStats') ===");
const sampleAuthor = blogDb.users.findOne({ role: "author" });
const sampleCat = blogDb.categories.findOne({ slug: "databases" });

function showPlan(label, cursor) {
  const exp = cursor.explain("executionStats");
  const win = exp.queryPlanner.winningPlan;
  const stage = win.inputStage ? `${win.stage} -> ${win.inputStage.stage} (${win.inputStage.indexName || "no-index"})` : win.stage;
  print(`${label}: stage=${stage}, nReturned=${exp.executionStats.nReturned}, totalDocsExamined=${exp.executionStats.totalDocsExamined}, totalKeysExamined=${exp.executionStats.totalKeysExamined}, timeMs=${exp.executionStats.executionTimeMillis}`);
}

showPlan("За автором + датою", blogDb.posts.find({ "author.user_id": sampleAuthor._id }).sort({ created_at: -1 }));
showPlan("За категорією + статусом", blogDb.posts.find({ "category.category_id": sampleCat._id, status: "published" }));
showPlan("За тегом 'mongodb'", blogDb.posts.find({ tags: "mongodb" }));
showPlan("За статусом + датою публікації", blogDb.posts.find({ status: "published" }).sort({ published_at: -1 }).limit(10));
