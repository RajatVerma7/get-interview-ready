import type { VisualLessonDef } from "../schema.ts";
import { e, f, n } from "./helpers.ts";

/* ───────────── Cache-aside ───────────── */

const client = n("c", "client", "Client", 90, 200);
const app = n("app", "server", "App service", 320, 200);

export const CACHE_ASIDE: VisualLessonDef = {
  id: "redis-cache-aside",
  hook: "The default caching pattern — and its sneaky race conditions.",
  scenes: [
    {
      title: "Read path: cache HIT",
      text: "The app owns the logic. It checks Redis first; if the key is there it returns immediately and the database is never touched.",
      nodes: [client, app, n("cache", "cache", "Redis", 640, 100, { tone: "ok", rows: ["user:42 → {name, email}"], w: 190 }), n("db", "db", "PostgreSQL", 640, 310, { tone: "dim" })],
      edges: [e("c", "app"), e("app", "cache"), e("app", "db", { dashed: true, tone: "dim" })],
      flows: [f("c app", "GET /users/42", { dur: 1 }), f("app cache", "GET user:42", { dur: 1 }), f("cache app", "HIT", { dur: 1, tone: "ok" }), f("app c", "200 · 2 ms", { dur: 1, tone: "ok" })],
    },
    {
      title: "Read path: cache MISS",
      text: "On a miss the app reads the database, **writes the result into the cache with a TTL**, and returns it. The next read is a hit. This is why it's also called *lazy loading*.",
      nodes: [client, app, n("cache", "cache", "Redis", 640, 100, { rows: ["(no user:42)"], w: 190 }), n("db", "db", "PostgreSQL", 640, 310, { tone: "accent" })],
      edges: [e("c", "app"), e("app", "cache"), e("app", "db")],
      flows: [f("c app", "GET /users/42", { dur: 0.9 }), f("app cache", "GET user:42", { dur: 0.9 }), f("cache app", "MISS", { dur: 0.9, tone: "warn" }), f("app db", "SELECT …", { dur: 0.9 }), f("db app", "row", { dur: 0.9, tone: "ok" }), f("app cache", "SET user:42 EX 300", { dur: 0.9, tone: "violet" }), f("app c", "200 · 25 ms", { dur: 0.9, tone: "ok" })],
      key: "Only data that's actually read ends up in the cache.",
    },
    {
      title: "Write path: update the DB, then DELETE the key",
      text: "On a write the app updates the database (the source of truth) and then **deletes** the cached entry. The next read misses and reloads the fresh value.",
      nodes: [client, app, n("cache", "cache", "Redis", 640, 100, { tone: "warn", rows: ["user:42 → (deleted)"], w: 190 }), n("db", "db", "PostgreSQL", 640, 310, { tone: "accent", rows: ["email = new@x.com"], w: 170 })],
      edges: [e("c", "app"), e("app", "cache"), e("app", "db")],
      flows: [f("c app", "PATCH email", { dur: 1 }), f("app db", "UPDATE", { dur: 1.2 }), f("app cache", "DEL user:42", { dur: 1.2, tone: "bad" }), f("app c", "200", { dur: 1, tone: "ok" })],
    },
    {
      title: "Why delete instead of updating the cache?",
      text: "Two writers race. A writes v1 to the DB, B writes v2, B sets the cache to v2, **then** A's slow `SET` lands with v1. The DB says v2, the cache says v1 — stale until TTL. Deleting is idempotent, so the order of deletes doesn't matter.",
      nodes: [n("wa", "server", "Writer A", 300, 90, { sub: "slow" }), n("wb", "server", "Writer B", 300, 310), n("db", "db", "PostgreSQL", 680, 310, { rows: ["user:42 = v2"], w: 160 }), n("cache", "cache", "Redis", 680, 90, { tone: "bad", rows: ["user:42 = v1 ✗ stale"], w: 180 })],
      edges: [e("wa", "db"), e("wb", "db"), e("wa", "cache"), e("wb", "cache")],
      flows: [f("wa db", "v1", { at: 0, dur: 1 }), f("wb db", "v2", { at: 1, dur: 1 }), f("wb cache", "SET v2", { at: 2, dur: 1, tone: "violet" }), f("wa cache", "SET v1 (late!)", { at: 3, dur: 1.4, tone: "bad" })],
      key: "Update-the-cache-on-write races; delete-on-write mostly doesn't.",
    },
    {
      title: "The race that remains — and the TTL safety net",
      text: "A reader misses and reads the old row; meanwhile a writer updates the DB and deletes the key; then the reader puts the old value back. It's rare, but possible. A **TTL on every key** bounds how long any stale value can live.",
      nodes: [n("r", "server", "Reader", 300, 90), n("w", "server", "Writer", 300, 310), n("db", "db", "PostgreSQL", 680, 310, { rows: ["v1 → v2"], w: 140 }), n("cache", "cache", "Redis", 680, 90, { tone: "warn", rows: ["user:42 = v1 · TTL 300 s"], w: 200 })],
      edges: [e("r", "db"), e("r", "cache"), e("w", "db"), e("w", "cache")],
      flows: [f("r db", "read v1", { at: 0, dur: 1 }), f("w db", "write v2", { at: 1, dur: 1 }), f("w cache", "DEL", { at: 2, dur: 0.8, tone: "bad" }), f("r cache", "SET v1", { at: 3, dur: 1, tone: "warn" })],
      notes: [{ x: 680, y: 170, text: "stale for ≤ TTL", tone: "warn" }],
      key: "Stronger fixes: delayed double-delete, or invalidate from the DB change stream (CDC).",
    },
    {
      title: "When Redis is down",
      text: "Cache-aside degrades gracefully: on a cache error the app reads the database directly. Protect the DB with short Redis timeouts and a circuit breaker so a dead cache doesn't become a slow cache.",
      nodes: [client, app, n("cache", "cache", "Redis", 640, 100, { down: true }), n("db", "db", "PostgreSQL", 640, 310, { tone: "warn", sub: "load ↑" })],
      edges: [e("c", "app"), e("app", "cache", { dashed: true, tone: "bad", label: "timeout 50 ms" }), e("app", "db", { tone: "warn" })],
      flows: [f("c app db app c", "fallback", { dur: 2.6, tone: "warn" })],
      notes: [{ x: 640, y: 240, text: "can the DB survive 100% of reads?", tone: "bad" }],
    },
  ],
  recap: [
    "Read: cache → on miss read DB → `SET key value EX ttl` → return.",
    "Write: update DB → `DEL key`. The DB is always the source of truth.",
    "Delete, don't update, on writes — and always set a TTL as a safety net.",
    "Consistency is *eventual*: there is a small stale window after writes.",
    "Graceful degradation: the app can fall back to the DB if Redis fails, as long as the DB can take the load.",
  ],
  mistakes: [
    "Writing the new value into the cache on update (race → long-lived stale data).",
    "Caching without TTLs — one missed invalidation lives forever.",
    "Deleting the key *before* updating the DB (a reader can refill the old value in between).",
    "Forgetting what happens to the DB when the cache is cold or down.",
  ],
  interview:
    "\"I'd use cache-aside with Redis: reads check the cache and populate it on a miss with a 5-minute TTL; writes go to Postgres and then delete the key. That gives eventual consistency with a small stale window, which is fine for profiles. If we needed tighter freshness I'd invalidate from the change stream with CDC.\"",
  sources: [
    { title: "Cache-Aside pattern — Azure Architecture Center", url: "https://learn.microsoft.com/azure/architecture/patterns/cache-aside", note: "Problems and considerations: expiry, priming, consistency." },
    { title: "Caching patterns with Azure Managed Redis — Redis blog", url: "https://redis.io/blog/stop-repeating-yourself-integrate-azure-managed-redis-with-your-databases/", note: "Cache-aside vs write-through vs prefetching." },
  ],
};

/* ───────────── Cache stampede ───────────── */

const apps = [
  n("a1", "server", "App 1", 300, 80),
  n("a2", "server", "App 2", 300, 200),
  n("a3", "server", "App 3", 300, 320),
];

export const CACHE_STAMPEDE: VisualLessonDef = {
  id: "redis-stampede",
  hook: "One expired key can take your database down.",
  scenes: [
    {
      title: "A hot key, served from cache",
      text: "The home feed is computed by an expensive query (800 ms) and cached. Thousands of requests per second are served from Redis.",
      nodes: [n("c", "client", "Traffic", 90, 200, { sub: "5k req/s" }), ...apps, n("cache", "cache", "Redis", 620, 200, { tone: "ok", rows: ["home:feed · TTL 3 s left"], w: 190 }), n("db", "db", "Database", 860, 200, { tone: "dim" })],
      edges: [e("c", "a1"), e("c", "a2"), e("c", "a3"), e("a1", "cache"), e("a2", "cache"), e("a3", "cache"), e("cache", "db", { dashed: true, tone: "dim", plain: true })],
      flows: [f("a1 cache a1", "HIT", { at: 0, dur: 1.2, tone: "ok" }), f("a2 cache a2", "HIT", { at: 0.4, dur: 1.2, tone: "ok" }), f("a3 cache a3", "HIT", { at: 0.8, dur: 1.2, tone: "ok" })],
    },
    {
      title: "The key expires — everyone misses at once",
      text: "At expiry, every in-flight request sees a MISS in the same instant, and every one of them starts the 800 ms query.",
      nodes: [n("c", "client", "Traffic", 90, 200, { sub: "5k req/s" }), ...apps, n("cache", "cache", "Redis", 620, 200, { tone: "warn", rows: ["home:feed · expired"], w: 190 }), n("db", "db", "Database", 860, 200, { tone: "warn" })],
      edges: [e("a1", "cache"), e("a2", "cache"), e("a3", "cache"), e("a1", "db", { tone: "warn" }), e("a2", "db", { tone: "warn" }), e("a3", "db", { tone: "warn" })],
      flows: [f("a1 db", "SELECT …", { at: 0, dur: 1.8, tone: "warn" }), f("a2 db", "SELECT …", { at: 0, dur: 1.8, tone: "warn" }), f("a3 db", "SELECT …", { at: 0, dur: 1.8, tone: "warn" }), f("a1 db", "SELECT …", { at: 0.3, dur: 1.8, tone: "warn" }), f("a3 db", "SELECT …", { at: 0.3, dur: 1.8, tone: "warn" })],
      notes: [{ x: 860, y: 130, text: "1 query → 2,000 identical queries", tone: "bad" }],
    },
    {
      title: "The database collapses",
      text: "The DB slows down, so the queries take longer, so more requests miss while the key is still empty, and clients retry. Hit rate goes to zero — a **cache stampede** (thundering herd).",
      nodes: [n("c", "client", "Traffic", 90, 200, { sub: "+ retries" }), ...apps.map((a) => ({ ...a, tone: "bad" as const })), n("cache", "cache", "Redis", 620, 200, { tone: "warn", rows: ["home:feed · (empty)"], w: 190 }), n("db", "db", "Database", 860, 200, { down: true, sub: "CPU 100%" })],
      edges: [e("a1", "db", { tone: "bad" }), e("a2", "db", { tone: "bad" }), e("a3", "db", { tone: "bad" })],
      flows: [f("c a2", "retry", { at: 0, dur: 1, tone: "bad" }), f("c a1", "retry", { at: 0.4, dur: 1, tone: "bad" }), f("c a3", "retry", { at: 0.8, dur: 1, tone: "bad" })],
      notes: [{ x: 860, y: 280, text: "timeouts everywhere", tone: "bad" }],
    },
    {
      title: "Fix 1 — let only one request rebuild (a lock)",
      text: "On a miss, try `SET lock:home:feed 1 NX EX 5`. Only the winner runs the query and refreshes the cache; the others wait briefly and re-read, or serve the last stale copy.",
      nodes: [...apps, n("lock", "lock", "lock:home:feed", 620, 70, { tone: "accent", sub: "owner: App 1" }), n("cache", "cache", "Redis", 620, 220, { rows: ["home:feed (stale copy)"], w: 190 }), n("db", "db", "Database", 860, 220, { tone: "ok", sub: "1 query" })],
      edges: [e("a1", "lock"), e("a2", "lock", { dashed: true }), e("a3", "lock", { dashed: true }), e("a1", "db", { tone: "ok" }), e("a2", "cache"), e("a3", "cache")],
      flows: [f("a1 lock", "NX ✓", { at: 0, dur: 0.9, tone: "ok" }), f("a2 lock", "NX ✗", { at: 0.1, dur: 0.9, tone: "bad" }), f("a3 lock", "NX ✗", { at: 0.2, dur: 0.9, tone: "bad" }), f("a1 db", "SELECT", { at: 1.1, dur: 1.2 }), f("a2 cache", "serve stale", { at: 1.2, dur: 1, tone: "warn" }), f("a3 cache", "serve stale", { at: 1.3, dur: 1, tone: "warn" })],
      key: "Keep a stale copy (logical expiry > physical TTL) so losers have something to serve.",
    },
    {
      title: "Fix 2 — refresh early, probabilistically",
      text: "Before the key expires, each request rolls a die; the closer to expiry, the more likely it is to refresh. Usually **one** request refreshes slightly early and nobody ever sees a miss (the XFetch algorithm).",
      nodes: [...apps, n("cache", "cache", "Redis", 620, 200, { tone: "ok", rows: ["home:feed · 2 s left", "refresh chance: high"], w: 190 }), n("db", "db", "Database", 860, 200, { tone: "ok" })],
      edges: [e("a1", "cache"), e("a2", "cache"), e("a3", "cache"), e("a2", "db", { tone: "ok" })],
      flows: [f("a1 cache a1", "HIT", { at: 0, dur: 1.1, tone: "ok" }), f("a2 db", "early refresh", { at: 0.3, dur: 1.5, tone: "violet" }), f("a3 cache a3", "HIT", { at: 0.6, dur: 1.1, tone: "ok" }), f("a2 cache", "SET new", { at: 1.9, dur: 0.9, tone: "violet" })],
      key: "No lock needed, no request ever waits.",
    },
    {
      title: "Fix 3 — coalesce inside each server, and add jitter",
      text: "**Single-flight**: within one process, concurrent misses for the same key share one in-flight load. **TTL jitter** (300 s ± 10%) stops thousands of keys written together from expiring together (that's a cache *avalanche*).",
      nodes: [n("r1", "user", "req", 90, 90), n("r2", "user", "req", 90, 200), n("r3", "user", "req", 90, 310), n("a1", "server", "App 1", 360, 200, { tone: "accent", sub: "single-flight" }), n("db", "db", "Database", 760, 200, { tone: "ok", sub: "1 query per server" })],
      edges: [e("r1", "a1"), e("r2", "a1"), e("r3", "a1"), e("a1", "db")],
      flows: [f("r1 a1", "", { at: 0, dur: 0.8 }), f("r2 a1", "", { at: 0.1, dur: 0.8 }), f("r3 a1", "", { at: 0.2, dur: 0.8 }), f("a1 db", "one load", { at: 1.1, dur: 1.3, tone: "ok" })],
    },
  ],
  recap: [
    "Stampede = a hot key expires and many concurrent misses recompute it at once.",
    "Fixes: a rebuild lock (`SET NX EX`), serving stale while revalidating, probabilistic early refresh, in-process single-flight.",
    "TTL jitter prevents many keys expiring together (avalanche); it doesn't help one hot key on its own.",
    "Hot, expensive keys can also be refreshed by a background job before they expire.",
  ],
  mistakes: [
    "A lock without a timeout (`EX`) — if the winner crashes, nobody ever rebuilds.",
    "Making losers spin on the lock instead of serving a stale copy.",
    "Retrying immediately on DB timeouts, which multiplies the herd.",
  ],
  interview:
    "\"The feed key is hot and expensive, so I'd protect it from a stampede: store a logical expiry inside the value, refresh it early with a probability that rises near expiry, and fall back to a `SET NX EX` rebuild lock where only one instance recomputes while others serve the stale copy. TTLs get ±10% jitter so bulk-loaded keys don't expire together.\"",
  sources: [
    { title: "Cache stampede — Wikipedia", url: "https://en.wikipedia.org/wiki/Cache_stampede", note: "Locking, external recomputation and probabilistic early expiration." },
    { title: "Optimal Probabilistic Cache Stampede Prevention (VLDB 2015)", url: "http://www.vldb.org/pvldb/vol8/p886-vattani.pdf", note: "The XFetch paper." },
    { title: "Sometimes I cache: lock-free probabilistic caching — Cloudflare", url: "https://blog.cloudflare.com/sometimes-i-cache/", note: "Locks vs probabilistic revalidation in production." },
  ],
};

export const CACHING_VISUALS = [CACHE_ASIDE, CACHE_STAMPEDE];
