const express = require("express");
const { getDB } = require("../db");
const { cache } = require("../cache");

const router = express.Router();

router.get("/health", async (req, res) => {
  try {
    const db = getDB();
    await db.command({ ping: 1 });
    res.json({
      status: "ok",
      database: db.databaseName,
      uptimeSec: Math.round(process.uptime()),
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    res.status(503).json({ status: "error", error: err.message });
  }
});

router.get("/users", async (req, res) => {
  try {
    const db = getDB();
    const filter = {};
    if (req.query.role && ["admin", "author", "reader"].includes(req.query.role)) {
      filter.role = req.query.role;
    }
    const users = await db
      .collection("users")
      .find(filter, { projection: { password_hash: 0 } })
      .sort({ role: 1, username: 1 })
      .toArray();
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/categories", async (req, res) => {
  try {
    const cacheKey = "meta:categories";
    const cached = cache.get(cacheKey);
    if (cached) {
      res.set("X-Cache", "HIT");
      return res.json(cached);
    }

    const db = getDB();
    const categories = await db
      .collection("categories")
      .find({})
      .sort({ name: 1 })
      .toArray();

    cache.set(cacheKey, categories);
    res.set("X-Cache", "MISS");
    res.json(categories);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/tags", async (req, res) => {
  try {
    const cacheKey = "meta:tags";
    const cached = cache.get(cacheKey);
    if (cached) {
      res.set("X-Cache", "HIT");
      return res.json(cached);
    }

    const db = getDB();
    const tags = await db
      .collection("posts")
      .aggregate([
        { $match: { status: "published" } },
        { $unwind: "$tags" },
        { $group: { _id: "$tags", count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
        { $project: { _id: 0, tag: "$_id", count: 1 } }
      ])
      .toArray();

    cache.set(cacheKey, tags);
    res.set("X-Cache", "MISS");
    res.json(tags);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
