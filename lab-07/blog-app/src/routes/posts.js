const express = require("express");
const { ObjectId } = require("mongodb");
const { getDB } = require("../db");
const { cache } = require("../cache");
const {
  slugify,
  escapeRegex,
  isValidObjectId,
  insertReplyRecursive,
  likeCommentRecursive,
  filterApprovedComments
} = require("../helpers");

const router = express.Router();

function invalidateBlogCaches() {
  cache.invalidatePrefix("posts:");
  cache.invalidatePrefix("analytics:");
  cache.invalidatePrefix("meta:");
}

function parseLocation(loc) {
  if (!loc || typeof loc !== "object") return null;
  const lng = Number(loc.lng ?? loc.coordinates?.[0]);
  const lat = Number(loc.lat ?? loc.coordinates?.[1]);
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  if (lng < -180 || lng > 180 || lat < -90 || lat > 90) return null;
  return {
    type: "Point",
    coordinates: [Number(lng.toFixed(4)), Number(lat.toFixed(4))],
    city: String(loc.city || "Невідоме місто").trim().slice(0, 60)
  };
}

// 1. Геопросторовий пошук — обов'язково ДО маршруту /:id
router.get("/nearby", async (req, res) => {
  try {
    const lng = Number(req.query.lng);
    const lat = Number(req.query.lat);
    const maxDistanceKm = Math.min(Math.max(Number(req.query.maxDistanceKm) || 200, 1), 2000);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 50);

    if (!Number.isFinite(lng) || !Number.isFinite(lat) || lng < -180 || lng > 180 || lat < -90 || lat > 90) {
      return res.status(400).json({ error: "Передайте коректні координати lng (-180..180) та lat (-90..90)." });
    }

    const db = getDB();
    const items = await db
      .collection("posts")
      .aggregate([
        {
          $geoNear: {
            near: { type: "Point", coordinates: [lng, lat] },
            distanceField: "distance_meters",
            maxDistance: maxDistanceKm * 1000,
            spherical: true,
            query: { status: "published" }
          }
        },
        { $limit: limit },
        {
          $project: {
            title: 1,
            slug: 1,
            excerpt: 1,
            author: 1,
            category: 1,
            tags: 1,
            featured_image: 1,
            location: 1,
            statistics: 1,
            version: 1,
            published_at: 1,
            created_at: 1,
            distance_km: { $round: [{ $divide: ["$distance_meters", 1000] }, 1] }
          }
        }
      ])
      .toArray();

    res.json({
      center: { lng, lat },
      maxDistanceKm,
      count: items.length,
      items
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. Список постів: $facet-пагінація, фільтри, мультитеги, $text пошук, LRU-кеш
router.get("/", async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const perPage = Math.min(Math.max(parseInt(req.query.perPage, 10) || 9, 1), 50);
    const q = String(req.query.q || "").trim();
    const tagsRaw = String(req.query.tags || "").trim();
    const tagMode = req.query.tagMode === "any" ? "any" : "all";
    const categoryId = String(req.query.categoryId || "").trim();
    const authorId = String(req.query.authorId || "").trim();
    const status = String(req.query.status || "published").trim();
    const sortKey = String(req.query.sort || "newest").trim();
    const searchMode = String(req.query.searchMode || "auto").trim();

    const cacheKey = `posts:${JSON.stringify({ page, perPage, q, tagsRaw, tagMode, categoryId, authorId, status, sortKey, searchMode })}`;
    const cached = cache.get(cacheKey);
    if (cached) {
      res.set("X-Cache", "HIT");
      return res.json(cached);
    }

    const baseFilter = {};
    if (status !== "all" && ["draft", "published", "archived"].includes(status)) {
      baseFilter.status = status;
    }

    if (categoryId) {
      if (!isValidObjectId(categoryId)) return res.status(400).json({ error: "Некоректний categoryId." });
      baseFilter["category.category_id"] = new ObjectId(categoryId);
    }

    if (authorId) {
      if (!isValidObjectId(authorId)) return res.status(400).json({ error: "Некоректний authorId." });
      baseFilter["author.user_id"] = new ObjectId(authorId);
    }

    if (tagsRaw) {
      const tags = tagsRaw
        .split(",")
        .map(t => t.trim().toLowerCase())
        .filter(Boolean);
      if (tags.length > 0) {
        baseFilter.tags = tagMode === "any" ? { $in: tags } : { $all: tags };
      }
    }

    const db = getDB();
    const postsCol = db.collection("posts");

    async function runFacetQuery(matchFilter, isTextSearch) {
      const sortStage = (() => {
        if (isTextSearch && sortKey === "newest") {
          return { score: { $meta: "textScore" }, published_at: -1, _id: -1 };
        }
        switch (sortKey) {
          case "popular":
            return { "statistics.views": -1, _id: -1 };
          case "likes":
            return { "statistics.rating_score": -1, "statistics.likes": -1, _id: -1 };
          case "comments":
            return { "statistics.comments_count": -1, _id: -1 };
          default:
            return { published_at: -1, created_at: -1, _id: -1 };
        }
      })();

      const projectFields = {
        title: 1,
        slug: 1,
        excerpt: 1,
        author: 1,
        category: 1,
        tags: 1,
        featured_image: 1,
        status: 1,
        location: 1,
        version: 1,
        statistics: 1,
        created_at: 1,
        updated_at: 1,
        published_at: 1
      };
      if (isTextSearch) {
        projectFields.score = { $meta: "textScore" };
      }

      const [agg] = await postsCol
        .aggregate([
          { $match: matchFilter },
          { $sort: sortStage },
          {
            $facet: {
              items: [
                { $skip: (page - 1) * perPage },
                { $limit: perPage },
                { $project: projectFields }
              ],
              total: [{ $count: "count" }]
            }
          }
        ])
        .toArray();

      const total = agg?.total?.[0]?.count || 0;
      const items = agg?.items || [];
      return { items, total };
    }

    let searchStrategy = "none";
    let result;

    if (q) {
      if (searchMode === "regex") {
        const rx = new RegExp(escapeRegex(q), "i");
        result = await runFacetQuery(
          { ...baseFilter, $or: [{ title: rx }, { excerpt: rx }, { content: rx }] },
          false
        );
        searchStrategy = "regex";
      } else {
        result = await runFacetQuery({ ...baseFilter, $text: { $search: q } }, true);
        searchStrategy = "text";

        // Якщо українська словоформа не знайшлась через default_language: "none", фолбек на $regex
        if (result.total === 0 && searchMode === "auto") {
          const rx = new RegExp(escapeRegex(q), "i");
          result = await runFacetQuery(
            { ...baseFilter, $or: [{ title: rx }, { excerpt: rx }, { content: rx }] },
            false
          );
          searchStrategy = "regex_fallback";
        }
      }
    } else {
      result = await runFacetQuery(baseFilter, false);
    }

    const totalPages = Math.max(Math.ceil(result.total / perPage), 1);
    const payload = {
      items: result.items,
      pagination: {
        page,
        perPage,
        total: result.total,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1
      },
      searchStrategy
    };

    cache.set(cacheKey, payload);
    res.set("X-Cache", "MISS");
    res.json(payload);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. Деталі посту + атомарна інкрементація переглядів
router.get("/:id", async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Некоректний ідентифікатор посту." });
    }
    const db = getDB();
    const postId = new ObjectId(req.params.id);
    const includeAll = req.query.includeAllComments === "true";

    const post = await db.collection("posts").findOneAndUpdate(
      { _id: postId },
      { $inc: { "statistics.views": 1 } },
      { returnDocument: "after" }
    );

    if (!post) {
      return res.status(404).json({ error: "Пост не знайдено." });
    }

    if (!includeAll) {
      post.comments = filterApprovedComments(post.comments || []);
    }

    const userId = String(req.query.userId || "").trim();
    post.userVote = userId && post.votes ? post.votes[userId] || null : null;

    res.json(post);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 4. Створення нового посту (+ версія v1 у post_versions)
router.post("/", async (req, res) => {
  try {
    const {
      title,
      content,
      excerpt,
      author_id,
      category_id,
      tags,
      featured_image,
      status = "published",
      location
    } = req.body || {};

    const cleanTitle = String(title || "").trim();
    const cleanContent = String(content || "").trim();

    if (cleanTitle.length < 3 || cleanTitle.length > 200) {
      return res.status(400).json({ error: "Заголовок має містити від 3 до 200 символів." });
    }
    if (cleanContent.length < 100) {
      return res.status(400).json({ error: "Текст статті має містити щонайменше 100 символів (вимога $jsonSchema)." });
    }
    if (!isValidObjectId(author_id)) {
      return res.status(400).json({ error: "Вкажіть коректний author_id." });
    }
    if (!isValidObjectId(category_id)) {
      return res.status(400).json({ error: "Вкажіть коректний category_id." });
    }
    if (!["draft", "published", "archived"].includes(status)) {
      return res.status(400).json({ error: "Некоректний статус посту." });
    }

    const db = getDB();
    const [author, category] = await Promise.all([
      db.collection("users").findOne({ _id: new ObjectId(author_id) }),
      db.collection("categories").findOne({ _id: new ObjectId(category_id) })
    ]);

    if (!author) return res.status(404).json({ error: "Автора не знайдено." });
    if (!category) return res.status(404).json({ error: "Категорію не знайдено." });

    const baseSlug = slugify(cleanTitle);
    const existingSlug = await db.collection("posts").findOne({ slug: baseSlug });
    const slug = existingSlug ? `${baseSlug}-${Date.now().toString().slice(-5)}` : baseSlug;

    const cleanTags = Array.isArray(tags)
      ? tags.map(t => String(t).trim().toLowerCase()).filter(Boolean)
      : String(tags || "")
          .split(",")
          .map(t => t.trim().toLowerCase())
          .filter(Boolean);

    const parsedLocation = parseLocation(location) || {
      type: "Point",
      coordinates: [25.3254, 50.7472],
      city: "Луцьк"
    };

    const now = new Date();
    const cleanExcerpt = String(excerpt || cleanContent.slice(0, 140) + "...").trim();

    const newPost = {
      title: cleanTitle,
      slug,
      content: cleanContent,
      excerpt: cleanExcerpt,
      author: {
        user_id: author._id,
        username: author.username,
        avatar_url: author.profile?.avatar_url || null
      },
      category: {
        category_id: category._id,
        name: category.name,
        slug: category.slug
      },
      tags: [...new Set(cleanTags)],
      featured_image: featured_image && String(featured_image).trim() ? String(featured_image).trim() : null,
      status,
      location: parsedLocation,
      version: 1,
      comments: [],
      votes: {},
      statistics: {
        views: 0,
        likes: 0,
        dislikes: 0,
        rating_score: 0,
        comments_count: 0
      },
      created_at: now,
      updated_at: now,
      published_at: status === "published" ? now : null
    };

    const insertRes = await db.collection("posts").insertOne(newPost);

    await db.collection("post_versions").insertOne({
      post_id: insertRes.insertedId,
      version: 1,
      title: newPost.title,
      content: newPost.content,
      excerpt: newPost.excerpt,
      tags: newPost.tags,
      status: newPost.status,
      change_summary: "Початкове створення статті",
      edited_by: { user_id: author._id, username: author.username },
      edited_at: now
    });

    await Promise.all([
      db.collection("users").updateOne({ _id: author._id }, { $inc: { "statistics.posts_count": 1 } }),
      db.collection("categories").updateOne({ _id: category._id }, { $inc: { "statistics.posts_count": 1 } })
    ]);

    invalidateBlogCaches();
    res.status(201).json({ ...newPost, _id: insertRes.insertedId });
  } catch (err) {
    res.status(err.code === 121 ? 400 : 500).json({ error: err.message });
  }
});

// 5. Редагування посту (зі збереженням нової версії в post_versions)
router.put("/:id", async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Некоректний ідентифікатор посту." });
    }
    const db = getDB();
    const postId = new ObjectId(req.params.id);
    const existing = await db.collection("posts").findOne({ _id: postId });
    if (!existing) return res.status(404).json({ error: "Пост не знайдено." });

    const { title, content, excerpt, tags, category_id, status, location, change_summary, editor_id } = req.body || {};

    const nextTitle = title !== undefined ? String(title).trim() : existing.title;
    const nextContent = content !== undefined ? String(content).trim() : existing.content;
    const nextExcerpt = excerpt !== undefined ? String(excerpt).trim() : existing.excerpt;
    const nextStatus = status !== undefined ? status : existing.status;

    if (nextTitle.length < 3 || nextTitle.length > 200) {
      return res.status(400).json({ error: "Заголовок має містити від 3 до 200 символів." });
    }
    if (nextContent.length < 100) {
      return res.status(400).json({ error: "Текст статті має містити щонайменше 100 символів." });
    }
    if (!["draft", "published", "archived"].includes(nextStatus)) {
      return res.status(400).json({ error: "Некоректний статус." });
    }

    let nextCategory = existing.category;
    if (category_id && isValidObjectId(category_id) && category_id !== existing.category.category_id.toString()) {
      const catDoc = await db.collection("categories").findOne({ _id: new ObjectId(category_id) });
      if (!catDoc) return res.status(404).json({ error: "Нову категорію не знайдено." });
      nextCategory = { category_id: catDoc._id, name: catDoc.name, slug: catDoc.slug };
      await Promise.all([
        db.collection("categories").updateOne({ _id: existing.category.category_id }, { $inc: { "statistics.posts_count": -1 } }),
        db.collection("categories").updateOne({ _id: catDoc._id }, { $inc: { "statistics.posts_count": 1 } })
      ]);
    }

    const nextTags =
      tags !== undefined
        ? Array.isArray(tags)
          ? [...new Set(tags.map(t => String(t).trim().toLowerCase()).filter(Boolean))]
          : [...new Set(String(tags).split(",").map(t => t.trim().toLowerCase()).filter(Boolean))]
        : existing.tags;

    const nextLocation = location !== undefined ? parseLocation(location) || existing.location : existing.location;

    let editor = existing.author;
    if (editor_id && isValidObjectId(editor_id)) {
      const edUser = await db.collection("users").findOne({ _id: new ObjectId(editor_id) });
      if (edUser) editor = { user_id: edUser._id, username: edUser.username };
    }

    const nextVersion = (existing.version || 1) + 1;
    const now = new Date();

    const updated = await db.collection("posts").findOneAndUpdate(
      { _id: postId },
      {
        $set: {
          title: nextTitle,
          content: nextContent,
          excerpt: nextExcerpt,
          category: nextCategory,
          tags: nextTags,
          status: nextStatus,
          location: nextLocation,
          version: nextVersion,
          updated_at: now,
          published_at: nextStatus === "published" ? existing.published_at || now : existing.published_at
        }
      },
      { returnDocument: "after" }
    );

    await db.collection("post_versions").insertOne({
      post_id: postId,
      version: nextVersion,
      title: nextTitle,
      content: nextContent,
      excerpt: nextExcerpt,
      tags: nextTags,
      status: nextStatus,
      change_summary: String(change_summary || "Редагування статті").trim().slice(0, 200),
      edited_by: { user_id: editor.user_id, username: editor.username },
      edited_at: now
    });

    invalidateBlogCaches();
    res.json(updated);
  } catch (err) {
    res.status(err.code === 121 ? 400 : 500).json({ error: err.message });
  }
});

// 6. Видалення посту
router.delete("/:id", async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Некоректний ідентифікатор посту." });
    }
    const db = getDB();
    const postId = new ObjectId(req.params.id);
    const deleted = await db.collection("posts").findOneAndDelete({ _id: postId });
    if (!deleted) return res.status(404).json({ error: "Пост не знайдено." });

    await Promise.all([
      db.collection("post_versions").deleteMany({ post_id: postId }),
      db.collection("notifications").deleteMany({ post_id: postId }),
      db.collection("users").updateOne({ _id: deleted.author.user_id }, { $inc: { "statistics.posts_count": -1 } }),
      db.collection("categories").updateOne({ _id: deleted.category.category_id }, { $inc: { "statistics.posts_count": -1 } })
    ]);

    invalidateBlogCaches();
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 7. Історія версій посту
router.get("/:id/versions", async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Некоректний ідентифікатор посту." });
    }
    const db = getDB();
    const versions = await db
      .collection("post_versions")
      .find({ post_id: new ObjectId(req.params.id) })
      .sort({ version: -1 })
      .toArray();
    res.json(versions);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 8. Неруйнівне відновлення версії (створює нову версію N+1)
router.post("/:id/versions/:version/restore", async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Некоректний ідентифікатор посту." });
    }
    const targetVersion = parseInt(req.params.version, 10);
    if (!Number.isInteger(targetVersion) || targetVersion < 1) {
      return res.status(400).json({ error: "Некоректний номер версії." });
    }

    const db = getDB();
    const postId = new ObjectId(req.params.id);
    const [existing, oldVer] = await Promise.all([
      db.collection("posts").findOne({ _id: postId }),
      db.collection("post_versions").findOne({ post_id: postId, version: targetVersion })
    ]);

    if (!existing) return res.status(404).json({ error: "Пост не знайдено." });
    if (!oldVer) return res.status(404).json({ error: `Версію v${targetVersion} не знайдено.` });

    let editor = existing.author;
    if (req.body?.editor_id && isValidObjectId(req.body.editor_id)) {
      const edUser = await db.collection("users").findOne({ _id: new ObjectId(req.body.editor_id) });
      if (edUser) editor = { user_id: edUser._id, username: edUser.username };
    }

    const nextVersion = (existing.version || 1) + 1;
    const now = new Date();

    const updated = await db.collection("posts").findOneAndUpdate(
      { _id: postId },
      {
        $set: {
          title: oldVer.title,
          content: oldVer.content,
          excerpt: oldVer.excerpt || oldVer.content.slice(0, 140),
          tags: oldVer.tags || existing.tags,
          status: oldVer.status || existing.status,
          version: nextVersion,
          updated_at: now
        }
      },
      { returnDocument: "after" }
    );

    await db.collection("post_versions").insertOne({
      post_id: postId,
      version: nextVersion,
      title: updated.title,
      content: updated.content,
      excerpt: updated.excerpt,
      tags: updated.tags,
      status: updated.status,
      change_summary: `Відновлення стану з версії v${targetVersion}`,
      edited_by: { user_id: editor.user_id, username: editor.username },
      edited_at: now
    });

    invalidateBlogCaches();
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 9. Голосування (лайк / дизлайк: 1 голос на користувача — toggle / перемикання)
router.post("/:id/vote", async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Некоректний ідентифікатор посту." });
    }
    const { type, user_id } = req.body || {};
    if (!["like", "dislike"].includes(type)) {
      return res.status(400).json({ error: "Поле type має бути 'like' або 'dislike'." });
    }
    if (!isValidObjectId(user_id)) {
      return res.status(400).json({ error: "Вкажіть коректний user_id для голосування." });
    }

    const db = getDB();
    const postId = new ObjectId(req.params.id);
    const post = await db.collection("posts").findOne(
      { _id: postId },
      { projection: { title: 1, statistics: 1, votes: 1 } }
    );
    if (!post) return res.status(404).json({ error: "Пост не знайдено." });

    const votes = { ...(post.votes || {}) };
    const prevVote = votes[user_id] || null;
    let likes = post.statistics?.likes ?? 0;
    let dislikes = post.statistics?.dislikes ?? 0;
    let userVote = null;

    if (prevVote === type) {
      // Повторний клік по тій самій кнопці — знімаємо голос
      delete votes[user_id];
      if (type === "like") likes = Math.max(0, likes - 1);
      else dislikes = Math.max(0, dislikes - 1);
      userVote = null;
    } else {
      // Новий голос або перемикання like <-> dislike
      if (prevVote === "like") likes = Math.max(0, likes - 1);
      if (prevVote === "dislike") dislikes = Math.max(0, dislikes - 1);
      votes[user_id] = type;
      if (type === "like") likes += 1;
      else dislikes += 1;
      userVote = type;
    }

    const rating_score = likes - dislikes;
    const nextStats = {
      ...(post.statistics || {}),
      likes,
      dislikes,
      rating_score
    };

    await db.collection("posts").updateOne(
      { _id: postId },
      { $set: { votes, statistics: nextStats } }
    );

    invalidateBlogCaches();
    res.json({ _id: post._id, title: post.title, statistics: nextStats, userVote, votes });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 10. Додавання коментаря або рекурсивної відповіді + створення сповіщень
router.post("/:id/comments", async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Некоректний ідентифікатор посту." });
    }
    const { author_id, text, parent_comment_id, status = "pending" } = req.body || {};
    const cleanText = String(text || "").trim();

    if (!cleanText) return res.status(400).json({ error: "Текст коментаря не може бути порожнім." });
    if (!isValidObjectId(author_id)) return res.status(400).json({ error: "Некоректний author_id." });
    if (!["pending", "approved", "rejected"].includes(status)) {
      return res.status(400).json({ error: "Некоректний статус коментаря." });
    }

    const db = getDB();
    const postId = new ObjectId(req.params.id);
    const [post, user] = await Promise.all([
      db.collection("posts").findOne({ _id: postId }),
      db.collection("users").findOne({ _id: new ObjectId(author_id) })
    ]);

    if (!post) return res.status(404).json({ error: "Пост не знайдено." });
    if (!user) return res.status(404).json({ error: "Користувача не знайдено." });

    const now = new Date();
    const commentId = new ObjectId();
    const newComment = {
      comment_id: commentId,
      author: { user_id: user._id, username: user.username },
      text: cleanText,
      created_at: now,
      status,
      likes: 0,
      liked_by: [],
      replies: []
    };

    const notificationsToCreate = [];

    if (parent_comment_id) {
      if (!isValidObjectId(parent_comment_id)) {
        return res.status(400).json({ error: "Некоректний parent_comment_id." });
      }
      const commentsCopy = post.comments || [];
      const resInsert = insertReplyRecursive(commentsCopy, parent_comment_id, newComment);
      if (!resInsert.found) {
        return res.status(404).json({ error: "Батьківський коментар не знайдено." });
      }

      await db.collection("posts").updateOne(
        { _id: postId },
        {
          $set: { comments: commentsCopy },
          $inc: { "statistics.comments_count": 1 }
        }
      );

      // Сповіщення автору батьківського коментаря
      if (resInsert.parentAuthor && resInsert.parentAuthor.user_id.toString() !== user._id.toString()) {
        notificationsToCreate.push({
          recipient_id: resInsert.parentAuthor.user_id,
          post_id: postId,
          post_title: post.title,
          comment_id: commentId,
          actor: { user_id: user._id, username: user.username },
          type: "comment_reply",
          message: `${user.username} відповів(ла) на ваш коментар у статті "${post.title.slice(0, 45)}"`,
          is_read: false,
          created_at: now
        });
      }
    } else {
      await db.collection("posts").updateOne(
        { _id: postId },
        {
          $push: { comments: newComment },
          $inc: { "statistics.comments_count": 1 }
        }
      );
    }

    // Сповіщення автору посту
    const postAuthorIdStr = post.author.user_id.toString();
    const alreadyNotified = notificationsToCreate.some(n => n.recipient_id.toString() === postAuthorIdStr);
    if (postAuthorIdStr !== user._id.toString() && !alreadyNotified) {
      notificationsToCreate.push({
        recipient_id: post.author.user_id,
        post_id: postId,
        post_title: post.title,
        comment_id: commentId,
        actor: { user_id: user._id, username: user.username },
        type: "new_comment",
        message: `${user.username} залишив(ла) новий коментар під статтею "${post.title.slice(0, 45)}"`,
        is_read: false,
        created_at: now
      });
    }

    if (notificationsToCreate.length > 0) {
      await db.collection("notifications").insertMany(notificationsToCreate);
    }

    await db.collection("users").updateOne({ _id: user._id }, { $inc: { "statistics.comments_count": 1 } });

    invalidateBlogCaches();
    res.status(201).json({ comment: newComment, notificationsCreated: notificationsToCreate.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 11. Лайк коментаря (рекурсивно, 1 лайк на користувача — toggle)
router.post("/:id/comments/:commentId/like", async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id) || !isValidObjectId(req.params.commentId)) {
      return res.status(400).json({ error: "Некоректний ідентифікатор." });
    }
    const userId = req.body?.user_id ? String(req.body.user_id).trim() : "";
    if (!isValidObjectId(userId)) {
      return res.status(400).json({ error: "Вкажіть коректний user_id." });
    }

    const db = getDB();
    const postId = new ObjectId(req.params.id);
    const post = await db.collection("posts").findOne({ _id: postId });
    if (!post) return res.status(404).json({ error: "Пост не знайдено." });

    const commentsCopy = post.comments || [];
    const liked = likeCommentRecursive(commentsCopy, req.params.commentId, userId);
    if (!liked.found) return res.status(404).json({ error: "Коментар не знайдено." });

    await db.collection("posts").updateOne({ _id: postId }, { $set: { comments: commentsCopy } });
    res.json({
      comment_id: req.params.commentId,
      likes: liked.likes,
      liked: liked.liked,
      liked_by: liked.liked_by
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
