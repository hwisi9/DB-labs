/**
 * Компактний LRU-кеш у пам'яті з підтримкою TTL (Time To Live)
 * на основі Map (порядок ключів відповідає порядку використання).
 */
class QueryCache {
  constructor({ maxSize = 200, defaultTtlMs = 60_000 } = {}) {
    this.maxSize = maxSize;
    this.defaultTtlMs = defaultTtlMs;
    this.store = new Map();
    this.hits = 0;
    this.misses = 0;
    this.evictions = 0;
  }

  get(key) {
    const entry = this.store.get(key);
    if (!entry) {
      this.misses += 1;
      return undefined;
    }

    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      this.misses += 1;
      return undefined;
    }

    // Оновлюємо позицію ключа (LRU: найбільш свіжий у кінці)
    this.store.delete(key);
    this.store.set(key, entry);
    this.hits += 1;
    return entry.value;
  }

  set(key, value, ttlMs = this.defaultTtlMs) {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxSize) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
        this.evictions += 1;
      }
    }

    this.store.set(key, {
      value,
      createdAt: Date.now(),
      expiresAt: Date.now() + ttlMs
    });
  }

  invalidatePrefix(prefix) {
    let removed = 0;
    for (const key of Array.from(this.store.keys())) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
        removed += 1;
      }
    }
    return removed;
  }

  clear() {
    const size = this.store.size;
    this.store.clear();
    return size;
  }

  getStats() {
    const total = this.hits + this.misses;
    return {
      hits: this.hits,
      misses: this.misses,
      hitRate: total === 0 ? 0 : Number(((this.hits / total) * 100).toFixed(2)),
      evictions: this.evictions,
      size: this.store.size,
      maxSize: this.maxSize,
      defaultTtlMs: this.defaultTtlMs,
      keys: Array.from(this.store.keys())
    };
  }
}

const cache = new QueryCache({ maxSize: 200, defaultTtlMs: 60_000 });

module.exports = { QueryCache, cache };
