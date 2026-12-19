// Автоматизоване наскрізне тестування REST API блог-системи (Рівні 1, 2, 3)

const BASE = process.env.API_BASE || "http://127.0.0.1:3000";
let passed = 0;
let failed = 0;

function assert(cond, msg) {
  if (cond) {
    console.log(`[PASS] ${msg}`);
    passed += 1;
  } else {
    console.error(`[FAIL] ${msg}`);
    failed += 1;
  }
}

async function req(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch (_) {}
  return {
    status: res.status,
    headers: res.headers,
    data: json,
    text
  };
}

async function run() {
  console.log(`=== Тестування REST API на ${BASE} ===\n`);

  // 1. Health & meta
  const health = await req("/api/health");
  assert(health.status === 200 && health.data?.status === "ok", "GET /api/health -> 200 ok");

  const usersRes = await req("/api/users");
  assert(usersRes.status === 200 && usersRes.data.length === 20, `GET /api/users -> 20 користувачів (фактично: ${usersRes.data?.length})`);
  assert(usersRes.data.every(u => u.password_hash === undefined), "GET /api/users приховує password_hash");

  const catsRes = await req("/api/categories");
  assert(catsRes.status === 200 && catsRes.data.length === 10, `GET /api/categories -> 10 категорій`);

  const tagsRes = await req("/api/tags");
  assert(tagsRes.status === 200 && tagsRes.data.length >= 10, `GET /api/tags -> ${tagsRes.data?.length} тегів`);

  // 1b. Перевірка роздачі тематичної SVG-обкладинки
  const coverRes = await fetch(`${BASE}/covers/mongodb-schema.svg`);
  assert(coverRes.status === 200 && (coverRes.headers.get("content-type") || "").includes("image/svg+xml"), "GET /covers/mongodb-schema.svg -> 200 SVG");

  // 2. Очистка кешу та перевірка MISS -> HIT
  await req("/api/cache", { method: "DELETE" });

  const page1Miss = await req("/api/posts?page=1&perPage=10");
  const missTime = Number(page1Miss.headers.get("x-response-time-ms") || 0);
  assert(page1Miss.status === 200 && page1Miss.data.items.length === 10, "GET /api/posts?page=1&perPage=10 ($facet) -> 10 елементів");
  assert(page1Miss.headers.get("x-cache") === "MISS", `1-й запит кеш MISS (${missTime} мс)`);

  const page1Hit = await req("/api/posts?page=1&perPage=10");
  const hitTime = Number(page1Hit.headers.get("x-response-time-ms") || 0);
  assert(page1Hit.headers.get("x-cache") === "HIT", `2-й ідентичний запит кеш HIT (${hitTime} мс)`);

  const page2 = await req("/api/posts?page=2&perPage=10");
  assert(page2.status === 200 && page2.data.pagination.page === 2 && page2.data.items.length === 10, "GET /api/posts?page=2 -> коректна пагінація");

  // 3. Мультитег-пошук ($all vs $in)
  const tagsAll = await req("/api/posts?tags=mongodb,nodejs&tagMode=all&perPage=50");
  const tagsAny = await req("/api/posts?tags=mongodb,nodejs&tagMode=any&perPage=50");
  assert(tagsAll.status === 200 && tagsAll.data.pagination.total > 0, `Мультитег $all (mongodb,nodejs): ${tagsAll.data.pagination.total}`);
  assert(tagsAny.status === 200 && tagsAny.data.pagination.total >= tagsAll.data.pagination.total, `Мультитег $in (mongodb,nodejs): ${tagsAny.data.pagination.total}`);

  // 4. Повнотекстовий пошук
  const textSearch = await req("/api/posts?q=MongoDB");
  assert(textSearch.status === 200 && textSearch.data.pagination.total > 0 && textSearch.data.searchStrategy === "text", `Повнотекстовий пошук $text ('MongoDB'): знайдено ${textSearch.data.pagination.total}, стратегія=${textSearch.data.searchStrategy}`);

  const fallbackSearch = await req("/api/posts?q=оптимізацією");
  assert(fallbackSearch.status === 200 && ["text", "regex_fallback"].includes(fallbackSearch.data.searchStrategy), `Пошук з фолбеком української словоформи: стратегія=${fallbackSearch.data.searchStrategy}`);

  // 5. Геопросторовий пошук
  const nearby = await req("/api/posts/nearby?lng=25.3254&lat=50.7472&maxDistanceKm=300");
  assert(nearby.status === 200 && nearby.data.count > 0 && nearby.data.items[0].distance_km !== undefined, `GET /api/posts/nearby -> ${nearby.data.count} постів (найближчий: ${nearby.data.items?.[0]?.distance_km} км)`);

  // 6. CRUD + перегляди + голосування + версіонування + відкат
  const author = usersRes.data.find(u => u.role === "author");
  const commenter = usersRes.data.find(u => u.role === "reader");
  const category = catsRes.data[0];

  const createRes = await req("/api/posts", {
    method: "POST",
    body: JSON.stringify({
      title: "Автотест: Версіонування та рекурсивні коментарі у MongoDB",
      content: "Це тестова стаття для автоматичної перевірки повного життєвого циклу REST API блог-системи. Вона має довжину понад сто символів для проходження суворої $jsonSchema валідації MongoDB без жодних помилок.",
      excerpt: "Автотестова стаття",
      author_id: author._id,
      category_id: category._id,
      tags: ["mongodb", "testing"],
      status: "published",
      location: { city: "Луцьк", lng: 25.3254, lat: 50.7472 }
    })
  });
  assert(createRes.status === 201 && createRes.data._id, `POST /api/posts -> 201 створено (${createRes.data?._id})`);
  const postId = createRes.data._id;

  // Перегляди (views 0 -> 1 -> 2)
  const view1 = await req(`/api/posts/${postId}`);
  const view2 = await req(`/api/posts/${postId}`);
  assert(view1.data.statistics.views === 1 && view2.data.statistics.views === 2, `Інкремент переглядів: ${view1.data.statistics.views} -> ${view2.data.statistics.views}`);

  // Голосування: 1 користувач = 1 голос (toggle / switch, без накрутки)
  const voteNoUser = await req(`/api/posts/${postId}/vote`, { method: "POST", body: JSON.stringify({ type: "like" }) });
  assert(voteNoUser.status === 400, "POST /api/posts/:id/vote без user_id -> 400");

  const like1 = await req(`/api/posts/${postId}/vote`, { method: "POST", body: JSON.stringify({ type: "like", user_id: author._id }) });
  assert(like1.status === 200 && like1.data.statistics.likes === 1 && like1.data.userVote === "like", "1-й лайк -> likes=1, userVote='like'");

  const likeToggleOff = await req(`/api/posts/${postId}/vote`, { method: "POST", body: JSON.stringify({ type: "like", user_id: author._id }) });
  assert(likeToggleOff.data.statistics.likes === 0 && likeToggleOff.data.userVote === null, "Повторний лайк тим самим юзером -> знімається (likes=0)");

  await req(`/api/posts/${postId}/vote`, { method: "POST", body: JSON.stringify({ type: "like", user_id: author._id }) });
  const switchDislike = await req(`/api/posts/${postId}/vote`, { method: "POST", body: JSON.stringify({ type: "dislike", user_id: author._id }) });
  assert(switchDislike.data.statistics.likes === 0 && switchDislike.data.statistics.dislikes === 1 && switchDislike.data.statistics.rating_score === -1 && switchDislike.data.userVote === "dislike", "Перемикання like -> dislike: likes=0, dislikes=1, score=-1");

  const otherUserLike = await req(`/api/posts/${postId}/vote`, { method: "POST", body: JSON.stringify({ type: "like", user_id: commenter._id }) });
  assert(otherUserLike.data.statistics.likes === 1 && otherUserLike.data.statistics.dislikes === 1 && otherUserLike.data.statistics.rating_score === 0, "Інший користувач ставить лайк: likes=1, dislikes=1, score=0");

  // Редагування -> v2, історія, відновлення v1 -> v3
  const editRes = await req(`/api/posts/${postId}`, {
    method: "PUT",
    body: JSON.stringify({
      title: "Автотест: Оновлена версія v2",
      content: "Оновлений текст тестової статті довжиною понад сто символів для перевірки створення другої версії документа в окремій колекції post_versions та коректного відновлення попереднього стану.",
      change_summary: "Тестове редагування v2",
      editor_id: author._id
    })
  });
  assert(editRes.status === 200 && editRes.data.version === 2, "PUT /api/posts/:id -> створено версію v2");

  const versionsRes = await req(`/api/posts/${postId}/versions`);
  assert(versionsRes.status === 200 && versionsRes.data.length === 2, "GET /api/posts/:id/versions -> 2 версії");

  const restoreRes = await req(`/api/posts/${postId}/versions/1/restore`, {
    method: "POST",
    body: JSON.stringify({ editor_id: author._id })
  });
  assert(restoreRes.status === 200 && restoreRes.data.version === 3 && restoreRes.data.title.includes("Версіонування"), "POST restore v1 -> неруйнівно створено v3");

  // 7. Вкладені коментарі + сповіщення + модерація
  const rootCm = await req(`/api/posts/${postId}/comments`, {
    method: "POST",
    body: JSON.stringify({
      author_id: commenter._id,
      text: "Кореневий тестовий коментар (очікує модерації)",
      status: "pending"
    })
  });
  assert(rootCm.status === 201 && rootCm.data.notificationsCreated >= 1, "Додавання кореневого коментаря + створення сповіщення");
  const rootCmId = rootCm.data.comment.comment_id;

  const replyCm = await req(`/api/posts/${postId}/comments`, {
    method: "POST",
    body: JSON.stringify({
      author_id: author._id,
      parent_comment_id: rootCmId,
      text: "Вкладена відповідь автора на коментар",
      status: "approved"
    })
  });
  assert(replyCm.status === 201 && replyCm.data.notificationsCreated >= 1, "Рекурсивна відповідь + сповіщення автору коментаря");

  const cmLikeOn = await req(`/api/posts/${postId}/comments/${rootCmId}/like`, { method: "POST", body: JSON.stringify({ user_id: author._id }) });
  const cmLikeOff = await req(`/api/posts/${postId}/comments/${rootCmId}/like`, { method: "POST", body: JSON.stringify({ user_id: author._id }) });
  assert(cmLikeOn.data.likes === 1 && cmLikeOn.data.liked === true && cmLikeOff.data.likes === 0 && cmLikeOff.data.liked === false, "Лайк коментаря toggle (1 -> 0 без накрутки)");

  const modRes = await req(`/api/posts/${postId}/comments/${rootCmId}/moderate`, {
    method: "PATCH",
    body: JSON.stringify({ status: "approved" })
  });
  assert(modRes.status === 200 && modRes.data.status === "approved", "PATCH moderate -> коментар схвалено");

  const postWithReplies = await req(`/api/posts/${postId}`);
  const foundRoot = postWithReplies.data.comments.find(c => c.comment_id === rootCmId);
  assert(foundRoot && foundRoot.replies.length === 1, "Схвалений коментар містить вкладену відповідь (replies.length === 1)");

  const authorNotifs = await req(`/api/notifications?userId=${author._id}&unreadOnly=true`);
  assert(authorNotifs.status === 200 && authorNotifs.data.unreadCount >= 1, `Автор отримав непрочитане сповіщення (unread=${authorNotifs.data.unreadCount})`);

  const firstNotifId = authorNotifs.data.items[0]._id;
  const readRes = await req(`/api/notifications/${firstNotifId}/read`, { method: "PATCH" });
  assert(readRes.status === 200 && readRes.data.is_read === true, "PATCH /api/notifications/:id/read -> позначено прочитаним");

  // 8. Аналітика + статистика кешу
  const analytics = await req("/api/analytics/overview");
  assert(analytics.status === 200 && analytics.data.topAuthors.length === 10 && analytics.data.cacheStats.hits >= 1, "GET /api/analytics/overview -> KPI, Топ-10 та cacheStats");

  const cacheStats = await req("/api/cache/stats");
  console.log(`\nСтатистика кешу: hits=${cacheStats.data.hits}, misses=${cacheStats.data.misses}, hitRate=${cacheStats.data.hitRate}%, size=${cacheStats.data.size}`);

  // 9. Прибирання тестового посту
  const delRes = await req(`/api/posts/${postId}`, { method: "DELETE" });
  assert(delRes.status === 200 && delRes.data.deleted === true, "DELETE /api/posts/:id -> тестовий пост видалено");

  console.log(`\n=== Підсумок тестування: ${passed} PASSED, ${failed} FAILED ===`);
  if (failed > 0) process.exit(1);
}

run().catch(err => {
  console.error("Критична помилка тестування:", err);
  process.exit(1);
});
