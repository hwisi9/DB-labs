// Резервні демонстраційні дані на випадок запуску index.html без Express-сервера
const mockPosts = [
  {
    _id: "mock-1",
    title: "Вступ до NoSQL баз даних",
    excerpt: "Детальний огляд переваг MongoDB та документного підходу над реляційними БД.",
    author: { username: "ivan_dev" },
    category: { name: "Бази даних" },
    tags: ["mongodb", "nosql"],
    location: { city: "Луцьк" },
    version: 1,
    featured_image: "/covers/mongodb-schema.svg",
    statistics: { views: 542, likes: 34, dislikes: 1, rating_score: 33, comments_count: 2 },
    created_at: "2026-12-10T10:00:00Z",
    content: "Демонстраційний режим: запустіть node server.js для повної інтеграції з MongoDB.",
    comments: [
      {
        comment_id: "mc-1",
        author: { username: "anna_reader" },
        text: "Чудова стаття!",
        status: "approved",
        likes: 3,
        created_at: "2026-12-11T12:00:00Z",
        replies: []
      }
    ]
  }
];

const state = {
  users: [],
  categories: [],
  tags: [],
  currentUserId: "",
  selectedTags: new Set(),
  page: 1,
  perPage: 9,
  apiOnline: true,
  modStatus: "pending",
  activePost: null,
  replyParentId: null,
  charts: {}
};

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));
}

function formatDate(value) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("uk-UA", {
    day: "2-digit", month: "2-digit", year: "numeric"
  });
}

function showToast(msg, type = "ok") {
  const box = document.getElementById("toastContainer");
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

async function apiFetch(url, options = {}) {
  const t0 = performance.now();
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options
  });
  const elapsed = (performance.now() - t0).toFixed(1);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return {
    data,
    cacheHeader: res.headers.get("X-Cache") || "—",
    serverTime: res.headers.get("X-Response-Time-Ms") || elapsed
  };
}

// ---------- Ініціалізація ----------
async function init() {
  bindEvents();
  try {
    const [usersRes, catsRes, tagsRes] = await Promise.all([
      apiFetch("/api/users"),
      apiFetch("/api/categories"),
      apiFetch("/api/tags")
    ]);
    state.users = usersRes.data;
    state.categories = catsRes.data;
    state.tags = tagsRes.data;
    state.apiOnline = true;
    document.getElementById("offlineBanner").classList.add("hidden");

    populateSelects();
    renderTagChips();
    await Promise.all([loadPosts(), loadNotifications(), loadModerationBadge()]);
  } catch (err) {
    state.apiOnline = false;
    document.getElementById("offlineBanner").classList.remove("hidden");
    renderPosts(mockPosts);
    document.getElementById("resultsCount").textContent = "Демо-режим: 1 пост";
    showToast("API недоступне — увімкнено mockPosts", "err");
  }
}

function populateSelects() {
  const userSelect = document.getElementById("currentUserSelect");
  const authorFilter = document.getElementById("authorFilter");
  const formAuthor = document.getElementById("formAuthor");
  const catFilter = document.getElementById("categoryFilter");
  const formCat = document.getElementById("formCategory");

  userSelect.innerHTML = state.users
    .map(u => `<option value="${esc(u._id)}">${esc(u.username)} (${esc(u.role)})</option>`)
    .join("");
  if (!state.currentUserId && state.users.length) {
    const def = state.users.find(u => u.role === "author") || state.users[0];
    state.currentUserId = def._id;
    userSelect.value = def._id;
  }

  const authors = state.users.filter(u => u.role === "author" || u.role === "admin");
  authorFilter.innerHTML = `<option value="">Усі автори</option>` +
    authors.map(u => `<option value="${esc(u._id)}">${esc(u.profile?.full_name || u.username)}</option>`).join("");
  formAuthor.innerHTML = authors
    .map(u => `<option value="${esc(u._id)}">${esc(u.username)} — ${esc(u.profile?.full_name || "")}</option>`)
    .join("");

  catFilter.innerHTML = `<option value="">Усі категорії</option>` +
    state.categories.map(c => `<option value="${esc(c._id)}">${esc(c.name)}</option>`).join("");
  formCat.innerHTML = state.categories
    .map(c => `<option value="${esc(c._id)}">${esc(c.name)}</option>`)
    .join("");
}

function renderTagChips() {
  const bar = document.getElementById("tagChipsBar");
  bar.innerHTML = state.tags.slice(0, 14).map(t => {
    const active = state.selectedTags.has(t.tag) ? "active" : "";
    return `<button type="button" class="chip-btn ${active}" data-tag="${esc(t.tag)}">#${esc(t.tag)} (${t.count})</button>`;
  }).join("");

  bar.querySelectorAll(".chip-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const tag = btn.dataset.tag;
      if (state.selectedTags.has(tag)) state.selectedTags.delete(tag);
      else state.selectedTags.add(tag);
      state.page = 1;
      renderTagChips();
      loadPosts();
    });
  });
}

// ---------- Стрічка постів ----------
async function loadPosts() {
  if (!state.apiOnline) {
    renderPosts(mockPosts);
    return;
  }
  const params = new URLSearchParams();
  params.set("page", state.page);
  params.set("perPage", state.perPage);

  const q = document.getElementById("searchInput").value.trim();
  const catId = document.getElementById("categoryFilter").value;
  const authorId = document.getElementById("authorFilter").value;
  const sort = document.getElementById("sortFilter").value;
  const tagMode = document.querySelector('input[name="tagMode"]:checked')?.value || "all";

  if (q) params.set("q", q);
  if (catId) params.set("categoryId", catId);
  if (authorId) params.set("authorId", authorId);
  if (sort) params.set("sort", sort);
  if (state.selectedTags.size > 0) {
    params.set("tags", Array.from(state.selectedTags).join(","));
    params.set("tagMode", tagMode);
  }

  try {
    const { data, cacheHeader, serverTime } = await apiFetch(`/api/posts?${params.toString()}`);
    renderPosts(data.items);
    renderPagination(data.pagination);

    document.getElementById("resultsCount").textContent =
      `Знайдено ${data.pagination.total} постів • сторінка ${data.pagination.page} із ${data.pagination.totalPages}`;

    const cachePill = document.getElementById("cachePill");
    cachePill.textContent = `Кеш: ${cacheHeader}`;
    cachePill.className = `pill ${cacheHeader === "HIT" ? "pill-hit" : "pill-miss"}`;

    document.getElementById("latencyPill").textContent = `Час: ${serverTime} мс`;

    const stratPill = document.getElementById("strategyPill");
    if (data.searchStrategy && data.searchStrategy !== "none") {
      stratPill.textContent = data.searchStrategy === "text" ? "Пошук: $text" : "Пошук: $regex fallback";
      stratPill.classList.remove("hidden");
    } else {
      stratPill.classList.add("hidden");
    }
  } catch (err) {
    showToast(`Помилка завантаження постів: ${err.message}`, "err");
  }
}

function renderPosts(items, targetId = "postsGrid") {
  const grid = document.getElementById(targetId);
  if (!items || items.length === 0) {
    grid.innerHTML = `<div class="empty-state">За обраними фільтрами постів не знайдено.</div>`;
    return;
  }

  grid.innerHTML = items.map(post => {
    const dist = post.distance_km !== undefined
      ? `<span class="dist-badge">📍 ${esc(post.distance_km)} км</span>`
      : (post.location?.city ? `<span class="muted">📍 ${esc(post.location.city)}</span>` : "");

    const imgHtml = post.featured_image
      ? `<img class="post-card-img" src="${esc(post.featured_image)}" alt="${esc(post.title)}" loading="lazy" onerror="this.style.display='none'" />`
      : "";

    return `
      <article class="post-card" data-post-id="${esc(post._id)}">
        ${imgHtml}
        <div class="post-card-body">
          <div class="post-card-top">
            <span class="cat-badge">${esc(post.category?.name || "Інше")}</span>
            ${dist}
          </div>
          <h3 class="post-title">${esc(post.title)}</h3>
          <p class="post-excerpt">${esc(post.excerpt || "")}</p>
          <div class="post-tags">
            ${(post.tags || []).map(t => `<span class="tag">#${esc(t)}</span>`).join("")}
          </div>
          <div class="post-footer">
            <span>👤 ${esc(post.author?.username || "—")} • v${post.version || 1}</span>
            <div class="post-stats">
              <span title="Перегляди">👁 ${post.statistics?.views ?? 0}</span>
              <span title="Рейтинг">👍 ${post.statistics?.likes ?? 0}</span>
              <span title="Коментарі">💬 ${post.statistics?.comments_count ?? 0}</span>
            </div>
          </div>
        </div>
      </article>
    `;
  }).join("");

  grid.querySelectorAll(".post-card").forEach(card => {
    card.addEventListener("click", () => openPostModal(card.dataset.postId));
  });
}

function renderPagination(p) {
  const bar = document.getElementById("paginationBar");
  if (!p || p.totalPages <= 1) {
    bar.innerHTML = "";
    return;
  }
  let html = `<button class="page-btn" data-page="${p.page - 1}" ${!p.hasPrev ? "disabled" : ""}>‹</button>`;
  for (let i = 1; i <= p.totalPages; i++) {
    html += `<button class="page-btn ${i === p.page ? "active" : ""}" data-page="${i}">${i}</button>`;
  }
  html += `<button class="page-btn" data-page="${p.page + 1}" ${!p.hasNext ? "disabled" : ""}>›</button>`;
  bar.innerHTML = html;

  bar.querySelectorAll(".page-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const target = parseInt(btn.dataset.page, 10);
      if (!target || target === state.page) return;
      state.page = target;
      loadPosts();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });
}

// ---------- Деталі посту, версії, лайки, рекурсивні коментарі ----------
async function openPostModal(postId) {
  if (!state.apiOnline) {
    const post = mockPosts.find(p => p._id === postId) || mockPosts[0];
    state.activePost = post;
    renderPostDetails(post);
    document.getElementById("postModal").classList.remove("hidden");
    return;
  }
  try {
    const { data } = await apiFetch(`/api/posts/${postId}?userId=${encodeURIComponent(state.currentUserId)}`);
    state.activePost = data;
    state.replyParentId = null;
    renderPostDetails(data);
    document.getElementById("postModal").classList.remove("hidden");
    loadPosts(); // оновити лічильник переглядів у сітці
  } catch (err) {
    showToast(`Не вдалося відкрити пост: ${err.message}`, "err");
  }
}

function renderCommentsTree(comments, depth = 0) {
  if (!comments || comments.length === 0) {
    return depth === 0 ? `<p class="muted">Схвалених коментарів поки немає. Додайте перший!</p>` : "";
  }
  return comments.map(cm => {
    const isLiked = Array.isArray(cm.liked_by) && cm.liked_by.includes(state.currentUserId);
    return `
    <div class="comment-node">
      <div class="comment-head">
        <strong>${esc(cm.author?.username || "Анонім")}</strong>
        <span class="muted">${formatDate(cm.created_at)}</span>
      </div>
      <p>${esc(cm.text)}</p>
      <div class="comment-actions">
        <button class="link-btn ${isLiked ? "liked-active" : ""}" data-like-comment="${esc(cm.comment_id)}">👍 ${cm.likes || 0}</button>
        <button class="link-btn" data-reply-comment="${esc(cm.comment_id)}" data-reply-author="${esc(cm.author?.username || "")}">↩ Відповісти</button>
      </div>
      ${cm.replies && cm.replies.length > 0 ? `<div class="comment-replies">${renderCommentsTree(cm.replies, depth + 1)}</div>` : ""}
    </div>
  `;
  }).join("");
}

function renderPostDetails(post) {
  const details = document.getElementById("postDetails");
  const locText = post.location?.city ? `📍 ${esc(post.location.city)}` : "";
  details.innerHTML = `
    ${post.featured_image ? `<img class="detail-hero" src="${esc(post.featured_image)}" alt="${esc(post.title)}" onerror="this.style.display='none'" />` : ""}
    <h2>${esc(post.title)}</h2>
    <div class="detail-meta">
      <span class="cat-badge">${esc(post.category?.name || "—")}</span>
      <span>👤 ${esc(post.author?.username || "—")}</span>
      <span>📅 ${formatDate(post.published_at || post.created_at)}</span>
      ${locText ? `<span>${locText}</span>` : ""}
      <span>👁 ${post.statistics?.views ?? 0}</span>
      <span>Версія: <strong>v${post.version || 1}</strong></span>
    </div>
    <div class="post-tags">${(post.tags || []).map(t => `<span class="tag">#${esc(t)}</span>`).join("")}</div>
    <div class="detail-content">${esc(post.content)}</div>

    <div class="detail-toolbar">
      <div class="vote-group">
        <button class="btn btn-sm btn-ghost btn-vote-like ${post.userVote === "like" ? "active" : ""}" id="btnLikePost" title="${post.userVote === "like" ? "Натисніть, щоб прибрати лайк" : "Поставити лайк"}">👍 Лайк (${post.statistics?.likes ?? 0})</button>
        <button class="btn btn-sm btn-ghost btn-vote-dislike ${post.userVote === "dislike" ? "active" : ""}" id="btnDislikePost" title="${post.userVote === "dislike" ? "Натисніть, щоб прибрати дизлайк" : "Поставити дизлайк"}">👎 Дизлайк (${post.statistics?.dislikes ?? 0})</button>
        <span class="pill">Рейтинг: ${post.statistics?.rating_score ?? 0}</span>
      </div>
      <div class="action-group">
        <button class="btn btn-sm btn-ghost" id="btnToggleVersions">🕘 Історія версій</button>
        <button class="btn btn-sm btn-primary" id="btnEditPost">✏️ Редагувати</button>
        <button class="btn btn-sm btn-danger-outline" id="btnDeletePost">🗑 Видалити</button>
      </div>
    </div>

    <div id="versionsBox" class="versions-box hidden"></div>

    <div class="comments-section">
      <h3>Коментарі (усього в БД: ${post.statistics?.comments_count ?? 0})</h3>
      <form id="commentForm" class="comment-form">
        <div id="replyIndicator" class="muted hidden"></div>
        <textarea id="commentText" rows="2" required placeholder="Напишіть коментар..."></textarea>
        <div class="comment-form-row">
          <label>
            <input type="checkbox" id="commentAutoApprove" checked /> Одразу опублікувати (інакше — в чергу модерації)
          </label>
          <div style="display:flex; gap:0.4rem;">
            <button type="button" id="cancelReplyBtn" class="btn btn-sm btn-ghost hidden">Скасувати відповідь</button>
            <button type="submit" class="btn btn-sm btn-primary">Надіслати</button>
          </div>
        </div>
      </form>
      <div id="commentsTree">${renderCommentsTree(post.comments)}</div>
    </div>
  `;

  if (!state.apiOnline) return;

  document.getElementById("btnLikePost").addEventListener("click", () => votePost(post._id, "like"));
  document.getElementById("btnDislikePost").addEventListener("click", () => votePost(post._id, "dislike"));
  document.getElementById("btnToggleVersions").addEventListener("click", () => toggleVersions(post._id));
  document.getElementById("btnEditPost").addEventListener("click", () => openEditorModal(post));
  document.getElementById("btnDeletePost").addEventListener("click", () => deletePost(post._id));

  document.getElementById("commentForm").addEventListener("submit", submitComment);
  document.getElementById("cancelReplyBtn").addEventListener("click", () => {
    state.replyParentId = null;
    document.getElementById("replyIndicator").classList.add("hidden");
    document.getElementById("cancelReplyBtn").classList.add("hidden");
  });

  details.querySelectorAll("[data-like-comment]").forEach(btn => {
    btn.addEventListener("click", async () => {
      try {
        const { data } = await apiFetch(`/api/posts/${post._id}/comments/${btn.dataset.likeComment}/like`, {
          method: "POST",
          body: JSON.stringify({ user_id: state.currentUserId })
        });
        btn.textContent = `👍 ${data.likes}`;
        btn.classList.toggle("liked-active", Boolean(data.liked));
      } catch (err) {
        showToast(err.message, "err");
      }
    });
  });

  details.querySelectorAll("[data-reply-comment]").forEach(btn => {
    btn.addEventListener("click", () => {
      state.replyParentId = btn.dataset.replyComment;
      const ind = document.getElementById("replyIndicator");
      ind.textContent = `Відповідь на коментар користувача @${btn.dataset.replyAuthor}`;
      ind.classList.remove("hidden");
      document.getElementById("cancelReplyBtn").classList.remove("hidden");
      document.getElementById("commentText").focus();
    });
  });
}

async function votePost(postId, type) {
  try {
    const { data } = await apiFetch(`/api/posts/${postId}/vote`, {
      method: "POST",
      body: JSON.stringify({ type, user_id: state.currentUserId })
    });
    state.activePost.statistics = data.statistics;
    state.activePost.userVote = data.userVote;
    state.activePost.votes = data.votes;
    renderPostDetails(state.activePost);
    loadPosts();
  } catch (err) {
    showToast(err.message, "err");
  }
}

async function toggleVersions(postId) {
  const box = document.getElementById("versionsBox");
  if (!box.classList.contains("hidden")) {
    box.classList.add("hidden");
    return;
  }
  try {
    const { data } = await apiFetch(`/api/posts/${postId}/versions`);
    box.innerHTML = `<strong>Історія версій (${data.length}):</strong>` +
      data.map(v => `
        <div class="version-item">
          <div>
            <strong>v${v.version}</strong> — ${esc(v.change_summary || "Редагування")}
            <div class="muted">${esc(v.edited_by?.username || "—")} • ${formatDate(v.edited_at)} • ${esc(v.title)}</div>
          </div>
          ${v.version !== state.activePost.version
            ? `<button class="btn btn-sm btn-ghost" data-restore-ver="${v.version}">Відновити</button>`
            : `<span class="pill pill-hit">Поточна</span>`}
        </div>
      `).join("");
    box.classList.remove("hidden");

    box.querySelectorAll("[data-restore-ver]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const ver = btn.dataset.restoreVer;
        try {
          const { data: updated } = await apiFetch(`/api/posts/${postId}/versions/${ver}/restore`, {
            method: "POST",
            body: JSON.stringify({ editor_id: state.currentUserId })
          });
          state.activePost = updated;
          renderPostDetails(updated);
          showToast(`Відновлено стан із v${ver} як нову версію v${updated.version}`);
          loadPosts();
        } catch (err) {
          showToast(err.message, "err");
        }
      });
    });
  } catch (err) {
    showToast(err.message, "err");
  }
}

async function submitComment(e) {
  e.preventDefault();
  const text = document.getElementById("commentText").value.trim();
  const autoApprove = document.getElementById("commentAutoApprove").checked;
  if (!text) return;

  try {
    await apiFetch(`/api/posts/${state.activePost._id}/comments`, {
      method: "POST",
      body: JSON.stringify({
        author_id: state.currentUserId,
        text,
        parent_comment_id: state.replyParentId || undefined,
        status: autoApprove ? "approved" : "pending"
      })
    });
    showToast(autoApprove ? "Коментар додано!" : "Коментар відправлено на модерацію!");
    await Promise.all([
      openPostModal(state.activePost._id),
      loadNotifications(),
      loadModerationBadge()
    ]);
  } catch (err) {
    showToast(err.message, "err");
  }
}

async function deletePost(postId) {
  if (!confirm("Видалити цей пост, історію його версій та сповіщення?")) return;
  try {
    await apiFetch(`/api/posts/${postId}`, { method: "DELETE" });
    document.getElementById("postModal").classList.add("hidden");
    showToast("Пост видалено.");
    await Promise.all([loadPosts(), loadNotifications(), loadModerationBadge()]);
  } catch (err) {
    showToast(err.message, "err");
  }
}

// ---------- Форма створення / редагування ----------
function openEditorModal(post = null) {
  document.getElementById("formError").classList.add("hidden");
  const isEdit = Boolean(post);
  document.getElementById("editorTitle").textContent = isEdit ? `Редагувати пост (v${post.version})` : "Новий пост";
  document.getElementById("editPostId").value = isEdit ? post._id : "";
  document.getElementById("formTitle").value = isEdit ? post.title : "";
  document.getElementById("formAuthor").value = isEdit ? post.author?.user_id : state.currentUserId;
  document.getElementById("formAuthor").disabled = isEdit;
  document.getElementById("formCategory").value = isEdit ? post.category?.category_id : (state.categories[0]?._id || "");
  document.getElementById("formStatus").value = isEdit ? post.status : "published";
  document.getElementById("formExcerpt").value = isEdit ? (post.excerpt || "") : "";
  document.getElementById("formContent").value = isEdit ? (post.content || "") : "";
  document.getElementById("formTags").value = isEdit ? (post.tags || []).join(", ") : "mongodb, nodejs";
  document.getElementById("formChangeSummary").value = "";
  document.getElementById("changeSummaryWrap").classList.toggle("hidden", !isEdit);
  document.getElementById("contentLen").textContent = String(document.getElementById("formContent").value.length);
  document.getElementById("editorModal").classList.remove("hidden");
}

async function handleSavePost(e) {
  e.preventDefault();
  const errEl = document.getElementById("formError");
  errEl.classList.add("hidden");

  const editId = document.getElementById("editPostId").value;
  const [city, lng, lat] = document.getElementById("formCity").value.split("|");
  const payload = {
    title: document.getElementById("formTitle").value.trim(),
    author_id: document.getElementById("formAuthor").value,
    category_id: document.getElementById("formCategory").value,
    status: document.getElementById("formStatus").value,
    excerpt: document.getElementById("formExcerpt").value.trim(),
    content: document.getElementById("formContent").value.trim(),
    tags: document.getElementById("formTags").value,
    location: { city, lng: Number(lng), lat: Number(lat) }
  };

  if (payload.content.length < 100) {
    errEl.textContent = "Текст статті має містити щонайменше 100 символів.";
    errEl.classList.remove("hidden");
    return;
  }

  try {
    if (editId) {
      payload.change_summary = document.getElementById("formChangeSummary").value.trim() || "Редагування через вебінтерфейс";
      payload.editor_id = state.currentUserId;
      const { data } = await apiFetch(`/api/posts/${editId}`, { method: "PUT", body: JSON.stringify(payload) });
      showToast(`Пост оновлено (версія v${data.version})`);
      document.getElementById("editorModal").classList.add("hidden");
      state.activePost = data;
      renderPostDetails(data);
    } else {
      await apiFetch("/api/posts", { method: "POST", body: JSON.stringify(payload) });
      showToast("Новий пост створено!");
      document.getElementById("editorModal").classList.add("hidden");
    }
    // Оновлюємо список тегів та стрічку
    const tagsRes = await apiFetch("/api/tags");
    state.tags = tagsRes.data;
    renderTagChips();
    await loadPosts();
  } catch (err) {
    errEl.textContent = err.message;
    errEl.classList.remove("hidden");
  }
}

// ---------- Геопошук ----------
async function runGeoSearch() {
  const lng = document.getElementById("geoLng").value;
  const lat = document.getElementById("geoLat").value;
  const radius = document.getElementById("geoRadius").value;
  try {
    const { data, serverTime } = await apiFetch(
      `/api/posts/nearby?lng=${encodeURIComponent(lng)}&lat=${encodeURIComponent(lat)}&maxDistanceKm=${encodeURIComponent(radius)}`
    );
    document.getElementById("geoResultsMeta").textContent =
      `Знайдено ${data.count} постів у радіусі ${data.maxDistanceKm} км (${serverTime} мс).`;
    renderPosts(data.items, "geoResultsGrid");
  } catch (err) {
    showToast(err.message, "err");
  }
}

// ---------- Модерація ----------
async function loadModerationBadge() {
  if (!state.apiOnline) return;
  try {
    const { data } = await apiFetch("/api/moderation/comments?status=pending");
    const badge = document.getElementById("modBadge");
    badge.textContent = data.counts.pending;
    badge.classList.toggle("hidden", data.counts.pending === 0);
  } catch (_e) {}
}

async function loadModeration() {
  if (!state.apiOnline) return;
  try {
    const { data } = await apiFetch(`/api/moderation/comments?status=${state.modStatus}`);
    ["pending", "approved", "rejected", "all"].forEach(k => {
      document.getElementById(`mc-${k}`).textContent = data.counts[k] ?? 0;
    });
    const badge = document.getElementById("modBadge");
    badge.textContent = data.counts.pending;
    badge.classList.toggle("hidden", data.counts.pending === 0);

    const list = document.getElementById("moderationList");
    if (data.items.length === 0) {
      list.innerHTML = `<div class="empty-state">У цій категорії немає коментарів.</div>`;
      return;
    }

    list.innerHTML = data.items.map(cm => `
      <div class="mod-card">
        <div class="mod-card-body">
          <div class="mod-meta">
            <span class="status-pill status-${esc(cm.status)}">${esc(cm.status)}</span>
            <strong>${esc(cm.author?.username || "—")}</strong>
            <span>• ${formatDate(cm.created_at)}</span>
            ${cm.depth > 0 ? `<span class="pill">Відповідь (рівень ${cm.depth})</span>` : ""}
          </div>
          <div class="muted" style="margin-bottom:0.35rem;">Стаття: ${esc(cm.post_title)}</div>
          <p>${esc(cm.text)}</p>
        </div>
        <div class="mod-actions">
          ${cm.status !== "approved" ? `<button class="btn btn-sm btn-ok" data-mod-post="${esc(cm.post_id)}" data-mod-cm="${esc(cm.comment_id)}" data-mod-status="approved">Схвалити</button>` : ""}
          ${cm.status !== "rejected" ? `<button class="btn btn-sm btn-danger" data-mod-post="${esc(cm.post_id)}" data-mod-cm="${esc(cm.comment_id)}" data-mod-status="rejected">Відхилити</button>` : ""}
        </div>
      </div>
    `).join("");

    list.querySelectorAll("[data-mod-status]").forEach(btn => {
      btn.addEventListener("click", async () => {
        try {
          await apiFetch(`/api/posts/${btn.dataset.modPost}/comments/${btn.dataset.modCm}/moderate`, {
            method: "PATCH",
            body: JSON.stringify({ status: btn.dataset.modStatus })
          });
          showToast(`Статус змінено на "${btn.dataset.modStatus}"`);
          loadModeration();
        } catch (err) {
          showToast(err.message, "err");
        }
      });
    });
  } catch (err) {
    showToast(err.message, "err");
  }
}

// ---------- Сповіщення ----------
async function loadNotifications() {
  if (!state.apiOnline || !state.currentUserId) return;
  try {
    const { data } = await apiFetch(`/api/notifications?userId=${encodeURIComponent(state.currentUserId)}`);
    const badge = document.getElementById("notifBadge");
    badge.textContent = data.unreadCount;
    badge.classList.toggle("hidden", data.unreadCount === 0);

    const list = document.getElementById("notifList");
    if (data.items.length === 0) {
      list.innerHTML = `<div class="notif-item muted">Немає сповіщень для цього користувача.</div>`;
      return;
    }
    list.innerHTML = data.items.map(n => `
      <div class="notif-item ${n.is_read ? "" : "unread"}" data-nid="${esc(n._id)}" data-pid="${esc(n.post_id)}">
        <div>${esc(n.message)}</div>
        <div class="notif-time">${formatDate(n.created_at)} • ${n.type === "comment_reply" ? "Відповідь" : "Новий коментар"}</div>
      </div>
    `).join("");

    list.querySelectorAll(".notif-item[data-nid]").forEach(el => {
      el.addEventListener("click", async () => {
        try {
          await apiFetch(`/api/notifications/${el.dataset.nid}/read`, { method: "PATCH" });
          document.getElementById("notifDropdown").classList.add("hidden");
          loadNotifications();
          openPostModal(el.dataset.pid);
        } catch (_e) {}
      });
    });
  } catch (_e) {}
}

// ---------- Аналітика (Chart.js) ----------
function drawChart(key, canvasId, config) {
  if (state.charts[key]) {
    state.charts[key].destroy();
  }
  const ctx = document.getElementById(canvasId);
  if (!ctx || typeof Chart === "undefined") return;
  state.charts[key] = new Chart(ctx, config);
}

async function loadAnalytics() {
  if (!state.apiOnline) return;
  try {
    const { data } = await apiFetch("/api/analytics/overview");
    const k = data.kpis;
    const cs = data.cacheStats;

    document.getElementById("kpiGrid").innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">Опубліковані пости</div>
        <div class="kpi-value">${k.total_posts}</div>
        <div class="kpi-sub">Усього з чернетками: ${k.all_posts}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Усього коментарів</div>
        <div class="kpi-value">${k.total_comments}</div>
        <div class="kpi-sub">У середньому ${k.avg_comments_per_post} на пост</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Перегляди</div>
        <div class="kpi-value">${Number(k.total_views || 0).toLocaleString("uk-UA")}</div>
        <div class="kpi-sub">Лайків: ${Number(k.total_likes || 0).toLocaleString("uk-UA")}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Версії / Користувачі</div>
        <div class="kpi-value">${k.versions_count} / ${k.users_count}</div>
        <div class="kpi-sub">Категорій: ${k.categories_count}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Cache Hit Rate</div>
        <div class="kpi-value">${cs.hitRate}%</div>
        <div class="kpi-sub">HIT: ${cs.hits} • MISS: ${cs.misses} • Ключів: ${cs.size}</div>
      </div>
    `;

    drawChart("authors", "chartAuthors", {
      type: "bar",
      data: {
        labels: data.topAuthors.map(a => a.username),
        datasets: [{ label: "Постів", data: data.topAuthors.map(a => a.posts_count), backgroundColor: "#0f766e" }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
    });

    drawChart("categories", "chartCategories", {
      type: "doughnut",
      data: {
        labels: data.topCategories.map(c => c.category_name),
        datasets: [{
          data: data.topCategories.map(c => c.posts_count),
          backgroundColor: ["#0f766e", "#2563eb", "#f59e0b", "#7c3aed", "#dc2626", "#10b981", "#64748b", "#ec4899"]
        }]
      },
      options: { responsive: true, maintainAspectRatio: false }
    });

    drawChart("tags", "chartTags", {
      type: "bar",
      data: {
        labels: data.topTags.map(t => `#${t.tag}`),
        datasets: [{ label: "Постів", data: data.topTags.map(t => t.posts_count), backgroundColor: "#2563eb" }]
      },
      options: { indexAxis: "y", responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
    });

    drawChart("monthly", "chartMonthly", {
      type: "line",
      data: {
        labels: data.monthlyActivity.map(m => m.month),
        datasets: [{
          label: "Опубліковано",
          data: data.monthlyActivity.map(m => m.posts_count),
          borderColor: "#0f766e",
          backgroundColor: "rgba(15, 118, 110, 0.14)",
          fill: true,
          tension: 0.35
        }]
      },
      options: { responsive: true, maintainAspectRatio: false }
    });
  } catch (err) {
    showToast(err.message, "err");
  }
}

// ---------- Події ----------
function bindEvents() {
  document.querySelectorAll(".nav-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const tab = btn.dataset.tab;
      document.querySelectorAll(".nav-btn").forEach(b => b.classList.toggle("active", b === btn));
      document.querySelectorAll(".tab-panel").forEach(p => p.classList.toggle("active", p.id === `tab-${tab}`));
      if (tab === "geo") runGeoSearch();
      if (tab === "moderation") loadModeration();
      if (tab === "analytics") loadAnalytics();
    });
  });

  document.getElementById("currentUserSelect").addEventListener("change", e => {
    state.currentUserId = e.target.value;
    loadNotifications();
    if (state.activePost && !document.getElementById("postModal").classList.contains("hidden")) {
      state.activePost.userVote = state.activePost.votes ? state.activePost.votes[state.currentUserId] || null : null;
      renderPostDetails(state.activePost);
    }
  });

  document.getElementById("notifToggleBtn").addEventListener("click", e => {
    e.stopPropagation();
    document.getElementById("notifDropdown").classList.toggle("hidden");
  });
  document.addEventListener("click", e => {
    const dd = document.getElementById("notifDropdown");
    if (!dd.contains(e.target) && e.target.id !== "notifToggleBtn") {
      dd.classList.add("hidden");
    }
  });
  document.getElementById("markAllReadBtn").addEventListener("click", async () => {
    if (!state.apiOnline) return;
    await apiFetch("/api/notifications/read-all", {
      method: "PATCH",
      body: JSON.stringify({ userId: state.currentUserId })
    });
    loadNotifications();
  });

  document.getElementById("searchBtn").addEventListener("click", () => { state.page = 1; loadPosts(); });
  document.getElementById("searchInput").addEventListener("keydown", e => {
    if (e.key === "Enter") { state.page = 1; loadPosts(); }
  });
  ["categoryFilter", "authorFilter", "sortFilter"].forEach(id => {
    document.getElementById(id).addEventListener("change", () => { state.page = 1; loadPosts(); });
  });
  document.querySelectorAll('input[name="tagMode"]').forEach(r => {
    r.addEventListener("change", () => { state.page = 1; loadPosts(); });
  });
  document.getElementById("resetFiltersBtn").addEventListener("click", () => {
    document.getElementById("searchInput").value = "";
    document.getElementById("categoryFilter").value = "";
    document.getElementById("authorFilter").value = "";
    document.getElementById("sortFilter").value = "newest";
    state.selectedTags.clear();
    state.page = 1;
    renderTagChips();
    loadPosts();
  });

  document.getElementById("newPostBtn").addEventListener("click", () => openEditorModal(null));
  document.getElementById("postForm").addEventListener("submit", handleSavePost);
  document.getElementById("formContent").addEventListener("input", e => {
    document.getElementById("contentLen").textContent = String(e.target.value.length);
  });

  document.querySelectorAll("[data-close]").forEach(btn => {
    btn.addEventListener("click", () => document.getElementById(btn.dataset.close).classList.add("hidden"));
  });
  document.querySelectorAll(".modal").forEach(m => {
    m.addEventListener("click", e => {
      if (e.target === m) m.classList.add("hidden");
    });
  });

  document.getElementById("geoCityPreset").addEventListener("change", e => {
    const [lng, lat] = e.target.value.split(",");
    document.getElementById("geoLng").value = lng;
    document.getElementById("geoLat").value = lat;
  });
  document.getElementById("geoRadius").addEventListener("input", e => {
    document.getElementById("geoRadiusVal").textContent = e.target.value;
  });
  document.getElementById("geoSearchBtn").addEventListener("click", runGeoSearch);

  document.querySelectorAll("#modStatusFilters .chip-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      state.modStatus = btn.dataset.status;
      document.querySelectorAll("#modStatusFilters .chip-btn").forEach(b => b.classList.toggle("active", b === btn));
      loadModeration();
    });
  });

  document.getElementById("refreshAnalyticsBtn").addEventListener("click", loadAnalytics);
  document.getElementById("clearCacheBtn").addEventListener("click", async () => {
    const { data } = await apiFetch("/api/cache", { method: "DELETE" });
    showToast(`Кеш очищено (видалено ключів: ${data.cleared})`);
    loadAnalytics();
  });
}

document.addEventListener("DOMContentLoaded", init);
