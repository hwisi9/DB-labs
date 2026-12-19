const express = require("express");
const { ObjectId } = require("mongodb");
const { getDB } = require("../db");
const { isValidObjectId } = require("../helpers");

const router = express.Router();

router.get("/", async (req, res) => {
  try {
    const db = getDB();
    const filter = {};
    if (req.query.userId) {
      if (!isValidObjectId(req.query.userId)) {
        return res.status(400).json({ error: "Некоректний userId." });
      }
      filter.recipient_id = new ObjectId(req.query.userId);
    }
    const unreadFilter = { ...filter, is_read: false };
    if (req.query.unreadOnly === "true") {
      filter.is_read = false;
    }

    const [items, unreadCount] = await Promise.all([
      db.collection("notifications").find(filter).sort({ created_at: -1 }).limit(30).toArray(),
      db.collection("notifications").countDocuments(unreadFilter)
    ]);

    res.json({ unreadCount, items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch("/read-all", async (req, res) => {
  try {
    const db = getDB();
    const filter = { is_read: false };
    if (req.body?.userId) {
      if (!isValidObjectId(req.body.userId)) {
        return res.status(400).json({ error: "Некоректний userId." });
      }
      filter.recipient_id = new ObjectId(req.body.userId);
    }
    const result = await db.collection("notifications").updateMany(filter, { $set: { is_read: true } });
    res.json({ modifiedCount: result.modifiedCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch("/:id/read", async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Некоректний id сповіщення." });
    }
    const db = getDB();
    const updated = await db.collection("notifications").findOneAndUpdate(
      { _id: new ObjectId(req.params.id) },
      { $set: { is_read: true } },
      { returnDocument: "after" }
    );
    if (!updated) return res.status(404).json({ error: "Сповіщення не знайдено." });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
