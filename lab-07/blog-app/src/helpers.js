const { ObjectId } = require("mongodb");

const UK_TO_LAT = {
  а: "a", б: "b", в: "v", г: "h", ґ: "g", д: "d", е: "e", є: "ye",
  ж: "zh", з: "z", и: "y", і: "i", ї: "yi", й: "y", к: "k", л: "l",
  м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u",
  ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "shch", ь: "",
  ю: "yu", я: "ya", "'": "", "’": "", "ʼ": ""
};

function slugify(text) {
  const lowered = String(text || "").toLowerCase().trim();
  let translit = "";
  for (const ch of lowered) {
    translit += Object.prototype.hasOwnProperty.call(UK_TO_LAT, ch) ? UK_TO_LAT[ch] : ch;
  }
  const slug = translit
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return slug || `post-${Date.now()}`;
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isValidObjectId(id) {
  return typeof id === "string" && ObjectId.isValid(id) && String(new ObjectId(id)) === id;
}

function countCommentsRecursive(comments = []) {
  let total = 0;
  for (const cm of comments) {
    total += 1;
    if (Array.isArray(cm.replies) && cm.replies.length > 0) {
      total += countCommentsRecursive(cm.replies);
    }
  }
  return total;
}

function insertReplyRecursive(comments = [], parentIdStr, replyDoc) {
  for (const cm of comments) {
    if (cm.comment_id && cm.comment_id.toString() === parentIdStr) {
      if (!Array.isArray(cm.replies)) cm.replies = [];
      cm.replies.push(replyDoc);
      return { found: true, parentAuthor: cm.author };
    }
    if (Array.isArray(cm.replies) && cm.replies.length > 0) {
      const nested = insertReplyRecursive(cm.replies, parentIdStr, replyDoc);
      if (nested.found) return nested;
    }
  }
  return { found: false, parentAuthor: null };
}

function moderateCommentRecursive(comments = [], commentIdStr, newStatus) {
  for (const cm of comments) {
    if (cm.comment_id && cm.comment_id.toString() === commentIdStr) {
      cm.status = newStatus;
      return true;
    }
    if (Array.isArray(cm.replies) && cm.replies.length > 0) {
      if (moderateCommentRecursive(cm.replies, commentIdStr, newStatus)) {
        return true;
      }
    }
  }
  return false;
}

function likeCommentRecursive(comments = [], commentIdStr, userIdStr = null) {
  for (const cm of comments) {
    if (cm.comment_id && cm.comment_id.toString() === commentIdStr) {
      if (!Array.isArray(cm.liked_by)) cm.liked_by = [];
      let liked = true;
      if (userIdStr) {
        const idx = cm.liked_by.indexOf(userIdStr);
        if (idx >= 0) {
          cm.liked_by.splice(idx, 1);
          cm.likes = Math.max(0, (cm.likes || 0) - 1);
          liked = false;
        } else {
          cm.liked_by.push(userIdStr);
          cm.likes = (cm.likes || 0) + 1;
          liked = true;
        }
      } else {
        cm.likes = (cm.likes || 0) + 1;
      }
      return { found: true, likes: cm.likes, liked, liked_by: cm.liked_by };
    }
    if (Array.isArray(cm.replies) && cm.replies.length > 0) {
      const nested = likeCommentRecursive(cm.replies, commentIdStr, userIdStr);
      if (nested.found) return nested;
    }
  }
  return { found: false, likes: 0, liked: false, liked_by: [] };
}

function filterApprovedComments(comments = []) {
  const result = [];
  for (const cm of comments) {
    if (cm.status !== "approved") continue;
    result.push({
      ...cm,
      replies: Array.isArray(cm.replies) ? filterApprovedComments(cm.replies) : []
    });
  }
  return result;
}

function flattenCommentsForModeration(post, statusFilter = "all") {
  const flat = [];
  function walk(list, depth, parentId) {
    for (const cm of list || []) {
      if (statusFilter === "all" || cm.status === statusFilter) {
        flat.push({
          comment_id: cm.comment_id,
          post_id: post._id,
          post_title: post.title,
          author: cm.author,
          text: cm.text,
          status: cm.status,
          likes: cm.likes || 0,
          created_at: cm.created_at,
          depth,
          parent_comment_id: parentId
        });
      }
      if (Array.isArray(cm.replies) && cm.replies.length > 0) {
        walk(cm.replies, depth + 1, cm.comment_id);
      }
    }
  }
  walk(post.comments || [], 0, null);
  return flat;
}

module.exports = {
  slugify,
  escapeRegex,
  isValidObjectId,
  countCommentsRecursive,
  insertReplyRecursive,
  moderateCommentRecursive,
  likeCommentRecursive,
  filterApprovedComments,
  flattenCommentsForModeration
};
