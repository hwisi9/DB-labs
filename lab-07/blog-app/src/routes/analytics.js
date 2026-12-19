const express = require("express");
const { getDB } = require("../db");
const { cache } = require("../cache");

const router = express.Router();

router.get("/analytics/overview", async (req, res) => {
  try {
    const cacheKey = "analytics:overview";
    const cached = cache.get(cacheKey);
    if (cached) {
      res.set("X-Cache", "HIT");
      return res.json({ ...cached, cacheStats: cache.getStats() });
    }

    const db = getDB();
    const postsCol = db.collection("posts");

    const [topAuthors, topCategories, commentStatsArr, topTags, monthlyActivity, totalsArr, usersCount, categoriesCount, versionsCount] =
      await Promise.all([
        postsCol
          .aggregate([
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
          ])
          .toArray(),

        postsCol
          .aggregate([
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
          ])
          .toArray(),

        postsCol
          .aggregate([
            { $match: { status: "published" } },
            {
              $group: {
                _id: null,
                total_posts: { $sum: 1 },
                total_comments: { $sum: "$statistics.comments_count" },
                avg_comments_per_post: { $avg: "$statistics.comments_count" },
                max_comments: { $max: "$statistics.comments_count" },
                total_views: { $sum: "$statistics.views" },
                total_likes: { $sum: "$statistics.likes" }
              }
            },
            {
              $project: {
                _id: 0,
                total_posts: 1,
                total_comments: 1,
                avg_comments_per_post: { $round: ["$avg_comments_per_post", 2] },
                max_comments: 1,
                total_views: 1,
                total_likes: 1
              }
            }
          ])
          .toArray(),

        postsCol
          .aggregate([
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
          ])
          .toArray(),

        postsCol
          .aggregate([
            { $match: { status: "published", published_at: { $ne: null } } },
            {
              $group: {
                _id: { $dateToString: { format: "%Y-%m", date: "$published_at" } },
                posts_count: { $sum: 1 },
                views: { $sum: "$statistics.views" }
              }
            },
            { $sort: { _id: 1 } },
            { $project: { _id: 0, month: "$_id", posts_count: 1, views: 1 } }
          ])
          .toArray(),

        postsCol.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]).toArray(),
        db.collection("users").countDocuments(),
        db.collection("categories").countDocuments(),
        db.collection("post_versions").countDocuments()
      ]);

    const statusCounts = { published: 0, draft: 0, archived: 0 };
    for (const s of totalsArr) statusCounts[s._id] = s.count;

    const payload = {
      kpis: {
        ...(commentStatsArr[0] || {
          total_posts: 0,
          total_comments: 0,
          avg_comments_per_post: 0,
          max_comments: 0,
          total_views: 0,
          total_likes: 0
        }),
        all_posts: statusCounts.published + statusCounts.draft + statusCounts.archived,
        statusCounts,
        users_count: usersCount,
        categories_count: categoriesCount,
        versions_count: versionsCount
      },
      topAuthors,
      topCategories,
      topTags,
      monthlyActivity
    };

    cache.set(cacheKey, payload);
    res.set("X-Cache", "MISS");
    res.json({ ...payload, cacheStats: cache.getStats() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/cache/stats", (req, res) => {
  res.json(cache.getStats());
});

router.delete("/cache", (req, res) => {
  const cleared = cache.clear();
  res.json({ cleared, stats: cache.getStats() });
});

module.exports = router;
