const express = require("express");
const { ObjectId } = require("mongodb");
const { getDB } = require("../db");
const { cache } = require("../cache");
const {
  isValidObjectId,
  moderateCommentRecursive,
  flattenCommentsForModeration
} = require("../helpers");

const router = express.Router();

// Список коментарів (включно з вкладеними replies) для панелі модерації
router.get("/moderation/comments", async (req, res) => {
  try {
    const statusFilter = ["pending", "approved", "rejected", "all"].includes(req.query.status)
      ? req.query.status
      : "pending";

    const db = getDB();
    const posts = await db
      .collection("posts")
      .find({}, { projection: { title: 1, comments: 1 } })
      .toArray();

    const allFlat = [];
    for (const p of posts) {
      allFlat.push(...flattenCommentsForModeration(p, "all"));
    }

    const counts = { all: allFlat.length, pending: 0, approved: 0, rejected: 0 };
    for (const cm of allFlat) {
      if (counts[cm.status] !== undefined) counts[cm.status] += 1;
    }

    const filtered = statusFilter === "all" ? allFlat : allFlat.filter(cm => cm.status === statusFilter);
    filtered.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    res.json({ counts, status: statusFilter, items: filtered });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Зміна статусу модерації коментаря (рекурсивний пошук за comment_id)
router.patch("/posts/:id/comments/:commentId/moderate", async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id) || !isValidObjectId(req.params.commentId)) {
      return res.status(400).json({ error: "Некоректний ідентифікатор." });
    }
    const { status } = req.body || {};
    if (!["pending", "approved", "rejected"].includes(status)) {
      return res.status(400).json({ error: "Статус має бути: pending, approved або rejected." });
    }

    const db = getDB();
    const postId = new ObjectId(req.params.id);
    const post = await db.collection("posts").findOne({ _id: postId });
    if (!post) return res.status(404).json({ error: "Пост не знайдено." });

    const commentsCopy = post.comments || [];
    const updated = moderateCommentRecursive(commentsCopy, req.params.commentId, status);
    if (!updated) return res.status(404).json({ error: "Коментар не знайдено." });

    await db.collection("posts").updateOne({ _id: postId }, { $set: { comments: commentsCopy } });
    cache.invalidatePrefix("posts:");
    cache.invalidatePrefix("analytics:");

    res.json({ updated: true, post_id: req.params.id, comment_id: req.params.commentId, status });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
