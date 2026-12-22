import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   REDIS (part 2) — Caching patterns and cache failure modes
   ════════════════════════════════════════════════════════════════════ */

const CACHE_ASIDE: DeepDive = {
  id: "redis-cache-aside",
  title: "Cache-aside (lazy loading): the default caching pattern",
  minutes: 22,
  goal: "Implement cache-aside correctly (read path, write path with delete-not-update, TTLs), understand the race that serves stale data, and implement it in Spring with @Cacheable.",
  prereqs: ["Redis strings", "TTL and expiration"],
  sections: [
    {
      heading: "Start here: check the cache, then the database",
      blocks: [
        { kind: "prose", md: "In **cache-aside**, the application owns the logic:\n\n1. **Read**: look in Redis. Hit → return it. Miss → read the database, store the result in Redis with a TTL, return it.\n2. **Write**: update the database, then **delete** the cache key so the next read reloads fresh data.\n\nOnly data that's actually requested gets cached, and if Redis goes down the app still works (slower) from the database.\n\n**Analogy.** Keeping a notebook of phone numbers you've looked up. You check the notebook first; if a number isn't there you look it up in the directory and jot it down. When a friend changes number, you cross out the old entry rather than guessing the new one." },
        { kind: "code", caption: "Plain Java", code: `public Product getProduct(long id) {
    String key = "v1:product:" + id;
    String cached = redis.opsForValue().get(key);
    if (cached != null) return fromJson(cached);                 // hit

    Product p = productRepo.findById(id).orElseThrow();           // miss
    long ttl = 600 + ThreadLocalRandom.current().nextInt(60);     // 10-11 min with jitter
    redis.opsForValue().set(key, toJson(p), Duration.ofSeconds(ttl));
    return p;
}

@Transactional
public void updatePrice(long id, BigDecimal price) {
    productRepo.updatePrice(id, price);
    // delete AFTER the DB commit (see the race below)
    TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
        @Override public void afterCommit() { redis.delete("v1:product:" + id); }
    });
}` },
      ],
    },
    {
      heading: "Why delete instead of update, and the stale-data race",
      blocks: [
        { kind: "prose", md: "**Deleting** on write is safer than writing the new value into the cache: two concurrent writers updating the cache in the opposite order of their DB commits can leave the older value cached indefinitely. Deleting means the next reader loads whatever the database now says." },
        { kind: "trace", caption: "The remaining race (rare, but real)", steps: [
          "Key is missing. Reader A reads the DB: price = 100.",
          "Writer B updates the DB to 120 and deletes the key (nothing to delete).",
          "Reader A, slow, now writes the stale 100 into the cache.",
          "Cache serves 100 until the TTL expires.",
          "Mitigations: always set a TTL (bounds staleness); 'delayed double delete' (delete again ~1 s after the write); or version the value and only write if newer (Lua compare).",
        ] },
        { kind: "callout", tone: "warn", title: "Delete after commit", md: "Deleting before the transaction commits lets a reader reload the old value from the database before your commit lands. Use an after-commit hook (as above) or publish an event from the outbox." },
      ],
    },
    {
      heading: "In Spring with @Cacheable",
      blocks: [
        { kind: "code", caption: "Spring Cache abstraction backed by Redis", code: `@Configuration
@EnableCaching
class CacheConfig {
    @Bean
    RedisCacheManager cacheManager(RedisConnectionFactory cf) {
        var defaults = RedisCacheConfiguration.defaultCacheConfig()
            .entryTtl(Duration.ofMinutes(10))
            .disableCachingNullValues()
            .serializeValuesWith(RedisSerializationContext.SerializationPair
                .fromSerializer(new GenericJackson2JsonRedisSerializer()));
        return RedisCacheManager.builder(cf).cacheDefaults(defaults).build();
    }
}

@Cacheable(cacheNames = "product", key = "#id")
public Product getProduct(long id) { return repo.findById(id).orElseThrow(); }

@CacheEvict(cacheNames = "product", key = "#id")
@Transactional
public void updatePrice(long id, BigDecimal price) { repo.updatePrice(id, price); }` },
        { kind: "prose", md: "Caveats: Spring's cache proxy has the same self-invocation limit as @Transactional; `@CacheEvict` runs after the method by default but that can still be before the outer transaction commits if called inside a bigger transaction; use `sync = true` on @Cacheable to collapse concurrent misses within one JVM." },
      ],
    },
  ],
  outcomes: { explain: ["Cache-aside read and write paths", "Why delete-on-write", "The stale-fill race"], implement: ["Cache-aside with TTL jitter and after-commit delete", "@Cacheable/@CacheEvict with RedisCacheManager"], gaps: ["Other write strategies are in 'Write-through' and 'Write-behind'"] },
  exercises: [
    { level: "Understand", prompt: "Why is deleting the key on update usually better than SETting the new value?", solution: "Concurrent writers can SET values in a different order than their DB commits, leaving an old value cached until TTL. Deleting forces the next read to load the committed state. Deletes are also simpler when the cached value is derived from several tables." },
    { level: "Debug", prompt: "After a price update, users see the old price for up to 10 minutes, but only occasionally. Code deletes the key inside the @Transactional method before commit. Explain.", solution: "Between the delete and the commit, a concurrent read misses, reads the old (uncommitted-from-its-view) price from the DB and caches it until TTL. Delete after commit (afterCommit hook or event), and consider a delayed second delete." },
    { level: "Design", prompt: "Redis goes down. What happens to a cache-aside service and what should the code do?", solution: "Reads fall through to the database, so the service keeps working but with higher DB load. The code must catch Redis errors (short timeouts) and treat them as misses, ideally with a circuit breaker, and protect the DB with rate limits or a local cache." },
  ],
  interview: [
    { q: "Explain the cache-aside pattern.", a: "The app reads from the cache, and on a miss loads from the database and populates the cache with a TTL. On writes it updates the database and invalidates the cache key. Simple, caches only hot data, tolerates cache outages; downside is a miss penalty and possible short staleness.", bar: "Mentions invalidate-on-write and TTL." },
    { q: "Can cache-aside serve stale data? How do you bound it?", a: "Yes, through races between a slow reader's fill and a concurrent update, or failed deletes. TTLs bound how long, delayed double-delete and versioned writes reduce it, and critical reads can bypass the cache." },
    { q: "How does Spring's @Cacheable work?", a: "A proxy checks the cache for the computed key before calling the method; on a miss it calls the method and stores the result. @CacheEvict removes entries, @CachePut always calls and updates. Backed by a CacheManager such as RedisCacheManager." },
  ],
  references: [
    { title: "AWS ElastiCache docs: Caching strategies (lazy loading)", url: "https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/Strategies.html" },
    { title: "Spring Framework docs: Cache abstraction", url: "https://docs.spring.io/spring-framework/reference/integration/cache.html" },
  ],
};

const WRITE_THROUGH: DeepDive = {
  id: "redis-write-through",
  title: "Write-through and read-through caching",
  minutes: 16,
  goal: "Understand write-through (update cache and database together on every write) and read-through (the cache loads misses itself), their consistency benefits and costs.",
  prereqs: ["Cache-aside"],
  sections: [
    {
      heading: "Start here: write to both, every time",
      blocks: [
        { kind: "prose", md: "With **write-through**, every write goes to the cache **and** the database synchronously, so the cache always has the latest value for anything written. Reads after writes hit the cache.\n\nWith **read-through**, the application only talks to the cache; on a miss, the cache layer itself loads from the database (via a loader you provide). Libraries like Caffeine's `LoadingCache`, or a caching library wrapping Redis, provide this.\n\n**Analogy.** A shop that updates both the price tag on the shelf and the price in the computer at the same moment. Customers never see a mismatched tag, but every price change takes a little longer." },
        { kind: "code", caption: "Write-through service method", code: `@Transactional
public Product updateProduct(Product p) {
    Product saved = repo.save(p);                         // 1. database (source of truth)
    afterCommit(() -> redis.opsForValue()                 // 2. cache, once the DB commit succeeded
        .set("v1:product:" + p.getId(), toJson(saved), Duration.ofHours(6)));
    return saved;
}` },
      ],
    },
    {
      heading: "Trade-offs",
      blocks: [
        { kind: "prose", md: "| | Write-through | Cache-aside |\n|---|---|---|\n| Freshness after write | Cache updated immediately | Next read reloads |\n| Write latency | Higher (two writes) | Lower (DB + delete) |\n| Cache contents | Everything written, even if never read | Only what's read |\n| Failure handling | Must handle 'DB ok, cache failed' | Failed delete → bounded staleness |\n\nWrite-through is often **combined** with cache-aside for reads (misses still load lazily) and TTLs (to drop data nobody reads)." },
        { kind: "callout", tone: "warn", title: "Partial failure", md: "If the database write succeeds and the cache write fails, the cache holds old data. Treat a failed cache write by deleting the key (or retrying), and always keep TTLs so mistakes heal." },
      ],
    },
    {
      heading: "When to use it",
      blocks: [
        { kind: "prose", md: "- Data read right after it's written (user settings, profile edits shown immediately).\n- Small datasets where caching everything written is fine.\n- Systems where the cache layer is a product feature (e.g. Redis as the primary store with persistence, written by the app, and a DB as the durable record).\n\nAvoid it for write-heavy data that's rarely read: you pay double writes for nothing." },
      ],
    },
  ],
  outcomes: { explain: ["Write-through vs read-through vs cache-aside", "Partial-failure risk"], implement: ["Write-through with after-commit cache update"], gaps: ["Asynchronous writes are in 'Write-behind'"] },
  exercises: [
    { level: "Design", prompt: "User notification settings are edited rarely but read on every request. Which caching pattern(s)?", solution: "Write-through on edit (update DB, then set cache) so the change is visible instantly, plus cache-aside on reads for users whose settings aren't cached yet, with a long TTL as a safety net." },
    { level: "Understand", prompt: "Why is write-through wasteful for an 'audit events' table?", solution: "Audit events are written constantly and almost never read back individually, so write-through doubles write cost and fills the cache with data nobody reads." },
    { level: "Debug", prompt: "With write-through, a cache occasionally shows an older value than the DB. The app writes the cache before the DB transaction commits. Explain.", solution: "If the transaction later rolls back, the cache holds a value that never committed; and concurrent writers can commit in a different order than their cache writes. Write to the cache after commit and prefer delete-on-failure." },
  ],
  interview: [
    { q: "Write-through vs cache-aside?", a: "Write-through updates the cache synchronously on every write, giving fresh cache data at the cost of write latency and caching unread data. Cache-aside invalidates on write and loads on read, caching only hot data with a miss penalty.", bar: "Names both costs." },
    { q: "What is read-through caching?", a: "The cache layer loads missing entries itself using a configured loader, so the app only calls the cache. It centralises loading logic and can collapse concurrent loads for the same key." },
    { q: "How do you handle a cache write failing after the DB succeeded?", a: "Delete or retry the cache key, alert if persistent, and rely on TTLs so any stale entry expires. Never let a cache failure fail an already-committed business write." },
  ],
  references: [{ title: "AWS ElastiCache docs: Caching strategies (write-through)", url: "https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/Strategies.html" }],
};

const WRITE_BEHIND: DeepDive = {
  id: "redis-write-behind",
  title: "Write-behind (write-back): fast writes, delayed persistence",
  minutes: 18,
  goal: "Understand write-behind caching, where writes land in the cache and are flushed to the database asynchronously in batches, and design it so data loss and ordering are under control.",
  prereqs: ["Write-through", "Redis Streams (helpful)"],
  sections: [
    {
      heading: "Start here: write now, save later",
      blocks: [
        { kind: "prose", md: "With **write-behind**, the app writes to Redis and returns immediately. A background process later flushes changes to the database, often batching many updates into one.\n\nIt makes writes very fast and absorbs huge spikes, but if Redis loses data before the flush, those writes are gone.\n\n**Analogy.** A waiter jotting orders on a notepad and entering them into the till every few minutes. Faster service at the table, but if the notepad is lost, so are the orders." },
      ],
    },
    {
      heading: "A safe-ish implementation",
      blocks: [
        { kind: "code", caption: "View counts: increment in Redis, flush every 30 s", code: `// Hot path: one O(1) Redis call per view
redis.opsForHash().increment("views:pending", postId, 1);

// Flusher (one instance, e.g. with a lock or leader election)
@Scheduled(fixedDelay = 30_000)
public void flush() {
    // Atomically take the pending map and replace it with an empty one
    redis.rename("views:pending", "views:flushing");          // fails if missing -> nothing to do
    Map<Object, Object> batch = redis.opsForHash().entries("views:flushing");
    jdbc.batchUpdate("UPDATE posts SET views = views + ? WHERE id = ?", toArgs(batch));
    redis.delete("views:flushing");                            // only after the DB commit
}
// If the flusher crashes after RENAME, 'views:flushing' remains: retry it on the next run.` },
        { kind: "prose", md: "For general entity updates, write each change as an entry in a **Redis Stream** and have a consumer group apply them to the database with acknowledgements. That gives retries, ordering per stream, and visibility of the backlog." },
      ],
    },
    {
      heading: "Risks and where it fits",
      blocks: [
        { kind: "callout", tone: "danger", title: "Data loss window", md: "Anything not yet flushed is at risk if Redis crashes without persistence, or fails over to a replica that hadn't received the latest writes. Enable AOF (`appendfsync everysec`), keep the flush interval short, and only use write-behind for data where losing a few seconds is acceptable." },
        { kind: "prose", md: "**Other costs:** the database is behind (reports and other services see old numbers), conflict handling if the DB is also updated elsewhere, and more moving parts to monitor (backlog size, flush failures).\n\n**Good fits:** counters (views, likes), analytics aggregates, IoT readings, game state checkpoints, high-frequency 'last seen' timestamps.\n**Bad fits:** payments, orders, inventory reservations: anything where an acknowledged write must never be lost." },
      ],
    },
  ],
  outcomes: { explain: ["Write-behind's speed and loss window", "Batching and backlog"], implement: ["Counter flush with RENAME", "Stream-based write-behind"], gaps: ["Persistence settings are in 'RDB and AOF'"] },
  exercises: [
    { level: "Design", prompt: "Video view counts get 200k increments/second at peak. Design the write path.", solution: "Increment per-video counters in Redis (sharded across a Redis Cluster; split very hot videos' counters into N sub-keys). Every few seconds, a flusher atomically swaps the pending hash and batch-adds totals to the database. Accept small loss on crash; show counts from Redis + DB." },
    { level: "Understand", prompt: "Why must the flusher delete 'views:flushing' only after the DB commit?", solution: "If it deleted first and then the DB update failed or the process crashed, those increments would be lost. Keeping the key until commit lets a retry re-apply them (accepting possible double-apply if commit succeeded but delete didn't; make the flush idempotent with a batch id if that matters)." },
    { level: "Understand", prompt: "Why is write-behind a poor choice for order placement?", solution: "An order acknowledged to the customer must be durable. With write-behind, a Redis crash before flushing would lose confirmed orders, and other services reading the database wouldn't see them yet." },
  ],
  interview: [
    { q: "What is write-behind caching and when would you use it?", a: "Writes go to the cache and are persisted asynchronously in batches. It gives very fast writes and smooths spikes, at the risk of losing unflushed data and having a lagging database. Use it for counters, metrics and other loss-tolerant high-frequency writes.", bar: "Mentions the loss window." },
    { q: "How do you reduce data loss with write-behind?", a: "Redis persistence (AOF everysec), replication, short flush intervals, durable queues like Streams with acks for the change log, and monitoring backlog and flush failures." },
    { q: "Write-through vs write-behind?", a: "Write-through persists synchronously (durable, slower writes). Write-behind persists asynchronously (fast writes, possible loss, eventual consistency in the DB)." },
  ],
  references: [{ title: "Redis: How to use Redis for write-behind caching", url: "https://redis.io/learn/howtos/solutions/caching-architecture/write-behind" }],
};

const INVALIDATION: DeepDive = {
  id: "redis-invalidation",
  title: "Cache invalidation: keeping caches honest",
  minutes: 22,
  goal: "Choose an invalidation strategy (TTL, explicit delete, event-driven/CDC, versioned keys), handle multi-layer caches, and know the failure modes behind the famous 'hard problem'.",
  prereqs: ["Cache-aside", "Event-driven architecture (helpful)"],
  sections: [
    {
      heading: "Start here: when does cached data become wrong?",
      blocks: [
        { kind: "prose", md: "A cache is a copy. The moment the original changes, the copy is wrong until someone fixes or removes it. **Cache invalidation** is deciding *how* and *when* that happens.\n\n**Analogy.** A printed restaurant menu. When prices change you can reprint all menus immediately (explicit invalidation), reprint every month regardless (TTL), or stamp each menu with an edition number and toss old editions (versioned keys)." },
      ],
    },
    {
      heading: "Four strategies",
      blocks: [
        { kind: "prose", md: "1. **TTL only**: simplest, staleness bounded by the TTL. Good for data where a few minutes old is fine (catalogue text, recommendations).\n2. **Explicit delete on write** (cache-aside): the service that writes the data deletes the key after commit. Fresh, but every write path must remember it, including admin tools and batch jobs.\n3. **Event-driven / CDC**: a consumer of database change events (Debezium) or domain events deletes affected keys. Catches every write path, even ones you forgot, at the cost of small lag.\n4. **Versioned keys**: include a version in the key (`product:42:v17` or a namespace version `catalog:v3:...`). Bump the version to invalidate everything at once; old keys expire via TTL." },
        { kind: "trace", caption: "Derived data: who invalidates?", steps: [
          "The cached 'product page' combines product, price, stock and reviews.",
          "A price change must invalidate the page, but the pricing service doesn't know page keys.",
          "Option: the page cache key depends on versions: page:42:p{priceVer}:s{stockVer}. Changing any version makes a new key; old ones expire.",
          "Option: pricing publishes PriceChanged; the page service listens and deletes page:42.",
          "Option: short TTL on the composite page, longer TTLs on components.",
        ] },
      ],
    },
    {
      heading: "Multi-layer caches",
      blocks: [
        { kind: "prose", md: "Real systems cache at several layers: browser, CDN, in-process (Caffeine), Redis, database buffer. Each needs its own invalidation:\n- **CDN**: purge API calls or short `max-age` with `stale-while-revalidate`; versioned asset URLs (`app.3f9a.js`).\n- **In-process caches** on many instances: broadcast invalidations via Redis Pub/Sub (or Redis client-side caching with tracking), and keep local TTLs short.\n- **Redis**: deletes and TTLs as above.\n\nInvalidate from the **inside out** (Redis, then local caches, then CDN), or a fast outer layer may refill from a stale inner one." },
        { kind: "callout", tone: "warn", title: "Failure modes", md: "A failed delete (network blip) leaves stale data until TTL: retry deletes or use events. Forgetting a write path (batch import) bypasses invalidation: CDC catches it. Invalidating too broadly (flush all) causes a stampede on the database." },
      ],
    },
  ],
  outcomes: { explain: ["TTL, explicit, event-driven and versioned invalidation", "Layered caches and invalidation order"], implement: ["CDC-driven key deletion", "Versioned key namespaces"], gaps: ["Mass-miss problems are in 'Cache stampede' and 'Cache avalanche'"] },
  exercises: [
    { level: "Design", prompt: "Products are updated by the API, a nightly CSV import and occasional direct SQL by ops. Cache-aside deletes happen only in the API. How do you keep the cache correct?", solution: "Use CDC (Debezium on the products table) feeding a small consumer that deletes product cache keys for every change, regardless of which path wrote it. Keep TTLs as a safety net." },
    { level: "Implement", prompt: "Invalidate all cached category pages at once after a catalogue restructure, without SCAN+DEL of millions of keys.", solution: "Store a namespace version `catalog:version` (e.g. 7) and build keys as `catalog:v7:category:<id>`. INCR the version to 8; readers now build v8 keys and miss, reloading fresh data. v7 keys expire through their TTL." },
    { level: "Debug", prompt: "After a price update, Redis has the new price but some users still see the old one for 5 minutes. The app also has a Caffeine cache with a 5-minute TTL per instance. Fix it.", solution: "The in-process caches weren't invalidated. Broadcast invalidations (Redis Pub/Sub channel that each instance listens to and evicts locally), or lower the local TTL to seconds for price data." },
  ],
  interview: [
    { q: "How do you invalidate caches?", a: "TTLs as a baseline; explicit delete-after-commit on writes; event or CDC-driven invalidation to catch all write paths; versioned keys for bulk invalidation. Choose per data type based on how stale it may be.", bar: "Mentions more than TTL and covers missed write paths." },
    { q: "How do you invalidate in-memory caches across 50 instances?", a: "Publish invalidation messages (Redis Pub/Sub, Kafka) that every instance subscribes to, keep local TTLs short, or use Redis client-side caching with server-assisted invalidation." },
    { q: "Why is cache invalidation called hard?", a: "Because of concurrency (races between reads and writes), many write paths, derived data built from several sources, multiple cache layers, and partial failures. Each can leave stale data that's hard to notice." },
  ],
  references: [
    { title: "Redis docs: Client-side caching", url: "https://redis.io/docs/latest/develop/reference/client-side-caching/" },
    { title: "Martin Fowler: Two hard things", url: "https://martinfowler.com/bliki/TwoHardThings.html" },
  ],
};

const STAMPEDE: DeepDive = {
  id: "redis-stampede",
  title: "Cache stampede: when one expired key floods the database",
  minutes: 20,
  goal: "Explain the thundering-herd effect on a hot key's expiry and prevent it with request coalescing (locks / single-flight), early probabilistic refresh, and stale-while-revalidate.",
  prereqs: ["Cache-aside", "TTL and expiration"],
  sections: [
    {
      heading: "Start here: everyone misses at once",
      blocks: [
        { kind: "prose", md: "A hot key (the homepage, a celebrity profile) serves 10,000 requests per second from cache. When it expires, all requests in the next few hundred milliseconds miss together and each runs the same expensive database query. The database chokes, queries get slower, more requests pile up: a **cache stampede** (thundering herd).\n\n**Analogy.** A shop's single tray of free samples runs out, and 200 people simultaneously rush the kitchen asking for more, so nobody gets anything quickly." },
      ],
    },
    {
      heading: "Three fixes",
      blocks: [
        { kind: "prose", md: "**1. Request coalescing (mutex / single-flight).** On a miss, only one request rebuilds the value; others wait briefly and re-read the cache (or get a slightly stale copy)." },
        { kind: "code", caption: "Rebuild lock with SET NX", code: `public String getHomepage() {
    String v = redis.opsForValue().get("homepage");
    if (v != null) return v;
    String token = UUID.randomUUID().toString();
    Boolean leader = redis.opsForValue().setIfAbsent("lock:homepage", token, Duration.ofSeconds(10));
    if (Boolean.TRUE.equals(leader)) {
        try {
            v = buildHomepageFromDb();                              // expensive, done once
            redis.opsForValue().set("homepage", v, Duration.ofSeconds(300 + jitter()));
            return v;
        } finally {
            releaseIfOwner("lock:homepage", token);                 // Lua compare-and-delete
        }
    }
    for (int i = 0; i < 20; i++) {                                  // followers: wait up to ~1 s
        sleep(50);
        v = redis.opsForValue().get("homepage");
        if (v != null) return v;
    }
    return buildHomepageFromDb();                                   // last resort (or serve a fallback)
}` },
        { kind: "prose", md: "**2. Early (probabilistic) refresh.** Refresh before expiry: each read, with a probability that rises as expiry approaches, triggers a background rebuild (the 'XFetch' algorithm: refresh if `now - delta * beta * ln(rand()) >= expiry`). Hot keys refresh smoothly and never fully expire.\n\n**3. Stale-while-revalidate.** Store the value with a *soft* expiry inside it and a longer hard TTL. After the soft expiry, serve the stale value immediately and trigger one async refresh (guarded by a lock). Users never wait on a rebuild." },
        { kind: "callout", tone: "info", title: "In-process single-flight", md: "Within one JVM, Caffeine's `AsyncLoadingCache` or Spring's `@Cacheable(sync = true)` make concurrent misses for a key wait for one load. Across many instances you still need the Redis lock or early refresh." },
      ],
    },
    {
      heading: "Choosing",
      blocks: [
        { kind: "prose", md: "| Situation | Fix |\n|---|---|\n| A few very hot keys | Stale-while-revalidate or background refresh job |\n| Many keys, occasional bursts | Rebuild lock (single-flight) + TTL jitter |\n| Expensive rebuild, must never block users | Stale-while-revalidate with a long hard TTL |\n| Single instance | `@Cacheable(sync = true)` / Caffeine |" },
      ],
    },
  ],
  outcomes: { explain: ["Why hot-key expiry causes a stampede", "Coalescing vs early refresh vs serve-stale"], implement: ["SET NX rebuild lock", "Stale-while-revalidate envelope"], gaps: ["Mass expiry of many keys is in 'Cache avalanche'"] },
  exercises: [
    { level: "Implement", prompt: "Design the cached value format for stale-while-revalidate.", solution: "Store JSON like `{\"data\": ..., \"softExpiresAt\": 1734936400}` with a hard Redis TTL several times longer. On read: if now < softExpiresAt return data; else return data immediately and, if `SET refresh:<key> NX EX 30` succeeds, rebuild in the background and overwrite with a new softExpiresAt." },
    { level: "Debug", prompt: "Every 5 minutes, DB CPU spikes to 100% for a few seconds, matching the homepage cache TTL. Explain and fix.", solution: "The homepage key expires and thousands of concurrent requests all miss and rebuild it: a stampede. Add a rebuild lock or stale-while-revalidate so only one request (or a background job) rebuilds while others get the cached copy." },
    { level: "Understand", prompt: "Why must the rebuild lock have a TTL and an owner token?", solution: "TTL: if the rebuilding process crashes, the lock must expire or nobody can rebuild. Owner token: so a slow process whose lock expired doesn't delete a lock now held by another process (compare-and-delete in Lua)." },
  ],
  interview: [
    { q: "What is a cache stampede and how do you prevent it?", a: "Many concurrent requests missing the same hot key at once and all hitting the database. Prevent with single-flight rebuild locks, probabilistic early refresh, stale-while-revalidate, background refresh of hot keys, and TTL jitter.", bar: "Gives at least two techniques." },
    { q: "What is stale-while-revalidate?", a: "Serving a cached value past its freshness time while one background request refreshes it, so users don't wait and the backend sees a single rebuild." },
    { q: "Does @Cacheable(sync = true) solve stampedes in a cluster?", a: "Only within one JVM. With 30 instances, up to 30 rebuilds can still happen at once; add a distributed lock or early refresh for very expensive keys." },
  ],
  references: [
    { title: "Vattani et al.: Optimal Probabilistic Cache Stampede Prevention (XFetch)", url: "https://cseweb.ucsd.edu/~avattani/papers/cache_stampede.pdf" },
    { title: "RFC 5861: HTTP stale-while-revalidate", url: "https://www.rfc-editor.org/rfc/rfc5861" },
  ],
};

const PENETRATION: DeepDive = {
  id: "redis-penetration",
  title: "Cache penetration: requests for things that don't exist",
  minutes: 16,
  goal: "Stop requests for non-existent keys from always reaching the database, using negative caching, Bloom filters and input validation.",
  prereqs: ["Cache-aside"],
  sections: [
    {
      heading: "Start here: the cache can't help with 'nothing'",
      blocks: [
        { kind: "prose", md: "Cache-aside caches what it finds. If someone asks for `product:99999999` that doesn't exist, the database returns nothing, nothing is cached, and the **next** request for it hits the database again. A bot (or a bug) requesting random ids bypasses the cache entirely: **cache penetration**.\n\n**Analogy.** People keep asking a librarian for a book the library never owned. Each time, the librarian searches the whole stack. A sign saying 'we don't have this book' would save hours." },
      ],
    },
    {
      heading: "Fixes",
      blocks: [
        { kind: "prose", md: "**1. Cache the miss (negative caching).** Store a sentinel like `\"__NULL__\"` with a short TTL (30–120 s). Repeated requests for the same missing id hit Redis. Keep the TTL short so newly created items appear quickly (or delete the sentinel on create).\n\n**2. Bloom filter in front.** Keep a Bloom filter of all existing ids. If the filter says 'definitely not present', reject without touching cache or DB. False positives (says 'maybe' for a missing id) just fall through to the normal path. Redis 8 includes Bloom filters (`BF.ADD`, `BF.EXISTS`); add ids on create.\n\n**3. Validate input.** Reject obviously invalid ids (wrong format, out of range, negative) at the API edge.\n\n**4. Rate-limit** abusive clients and IPs." },
        { kind: "code", caption: "Negative caching + Bloom filter", code: `public Optional<Product> find(long id) {
    if (!bloomExists("bf:products", id)) return Optional.empty();   // BF.EXISTS: definitely absent

    String key = "v1:product:" + id;
    String cached = redis.opsForValue().get(key);
    if ("__NULL__".equals(cached)) return Optional.empty();          // cached miss
    if (cached != null) return Optional.of(fromJson(cached));

    Optional<Product> p = repo.findById(id);
    if (p.isPresent()) redis.opsForValue().set(key, toJson(p.get()), Duration.ofMinutes(10));
    else redis.opsForValue().set(key, "__NULL__", Duration.ofSeconds(60));
    return p;
}` },
      ],
    },
    {
      heading: "Trade-offs",
      blocks: [
        { kind: "prose", md: "- Negative caching uses memory for junk keys; random-id attacks can fill Redis with sentinels, so pair it with a Bloom filter or rate limits and keep TTLs short.\n- Bloom filters can't delete items (use a Cuckoo filter if deletions matter) and must be rebuilt if they get out of sync.\n- Keep the 'not found' response identical whether it came from the filter, the cache or the DB, so attackers learn nothing." },
      ],
    },
  ],
  outcomes: { explain: ["Why misses for absent keys bypass the cache"], implement: ["Negative caching", "Bloom filter guard"], gaps: ["Hot existing keys are in 'Hot keys'"] },
  exercises: [
    { level: "Design", prompt: "A scraper requests /users/{random id} at 5,000 req/s; 99% don't exist. Protect the database.", solution: "Rate-limit by client, validate id format, put a Bloom filter of existing user ids in front (reject definite misses), and negative-cache misses for a short TTL. The DB sees only requests for ids that probably exist." },
    { level: "Understand", prompt: "Why must a negative-cache TTL be short?", solution: "If the item is created later, the cached 'not found' hides it until the sentinel expires. Short TTLs (or deleting the sentinel on create) keep this window small." },
    { level: "Understand", prompt: "A Bloom filter says 'maybe present' for an id that doesn't exist. What happens, and is it a problem?", solution: "It's a false positive: the request continues to the cache and DB, finds nothing, and is negative-cached. That's acceptable; the filter only needs to block the vast majority of absent ids. Size it for a low false-positive rate (e.g. 1%)." },
  ],
  interview: [
    { q: "What is cache penetration?", a: "Requests for keys that don't exist in the cache or the database, so they always fall through to the database. Malicious or buggy random-id requests can overload it.", bar: "Differentiates from stampede and avalanche." },
    { q: "How do you prevent it?", a: "Negative caching with short TTLs, a Bloom filter of valid ids in front, input validation, and rate limiting." },
    { q: "Why is a Bloom filter suitable?", a: "It answers 'definitely not present' with no false negatives using little memory, so it can safely reject absent ids before any lookup; false positives only cost a normal lookup." },
  ],
  references: [{ title: "Redis docs: Bloom filter", url: "https://redis.io/docs/latest/develop/data-types/probabilistic/bloom-filter/" }],
};

const AVALANCHE: DeepDive = {
  id: "redis-avalanche",
  title: "Cache avalanche: when many keys, or the whole cache, fail together",
  minutes: 16,
  goal: "Prevent mass simultaneous expiry and survive a full cache outage with TTL jitter, warm-up, multi-level caching, circuit breakers and database protection.",
  prereqs: ["Cache stampede"],
  sections: [
    {
      heading: "Start here: the cache disappears",
      blocks: [
        { kind: "prose", md: "A **cache avalanche** is a stampede at scale: a large share of keys becomes unavailable at once and the database takes the full load. Two common causes:\n\n- **Synchronised expiry**: a warm-up job or deploy cached a million keys with the same TTL, so they all expire together.\n- **Cache outage**: Redis crashes or restarts empty, or a network partition cuts the app off.\n\n**Analogy.** A dam holding back a river. A small leak (one key) is fine; if the dam fails, the whole river floods the valley (the database) at once." },
      ],
    },
    {
      heading: "Prevention",
      blocks: [
        { kind: "prose", md: "- **TTL jitter**: `ttl = base × (1 + random(0, 0.2))` spreads expiry over time.\n- **High availability**: replicas with Sentinel or Cluster so one node failure doesn't empty the cache; persistence (RDB/AOF) so a restart isn't cold.\n- **Warm-up before traffic**: pre-load hot keys after a deploy or failover, and ramp traffic gradually.\n- **Multi-level caching**: a small in-process cache (Caffeine, seconds-long TTL) for the hottest data keeps serving if Redis vanishes.\n- **Never-expire hot keys** refreshed by a background job." },
      ],
    },
    {
      heading: "Survival when it happens anyway",
      blocks: [
        { kind: "code", caption: "Short timeouts, circuit breaker and a DB bulkhead", code: `// Redis client: fail fast instead of hanging threads
spring.data.redis.timeout=200ms
spring.data.redis.connect-timeout=200ms

@CircuitBreaker(name = "redis", fallbackMethod = "fromDb")
public Product get(long id) { return cache.get(id); }

// Limit how many threads may hit the database at once (Resilience4j bulkhead);
// excess requests get a degraded response instead of crushing the DB.
@Bulkhead(name = "productDb", type = Bulkhead.Type.SEMAPHORE)
public Product fromDb(long id, Throwable t) { return repo.findById(id).orElseThrow(); }` },
        { kind: "prose", md: "- **Load shedding / degraded mode**: serve default content (cached static homepage, 'prices temporarily unavailable') rather than failing everything.\n- **Rate limits at the edge** protect the database during recovery.\n- **Practise it**: kill Redis in a staging load test and watch what happens." },
      ],
    },
  ],
  outcomes: { explain: ["Causes of avalanches", "Difference from stampede and penetration"], implement: ["TTL jitter", "Circuit breaker and bulkhead around cache and DB", "Local fallback cache"], gaps: ["HA setup is in 'Redis Sentinel' and 'Redis Cluster'"] },
  exercises: [
    { level: "Design", prompt: "Your Redis primary fails and the replica is promoted with an empty cache (no persistence). Traffic is 20x what the database can handle. What should already be in place?", solution: "Persistence or a warm replica so the promoted node isn't empty; a local in-process cache for hottest keys; short Redis timeouts and a circuit breaker; a bulkhead/rate limit in front of the DB; degraded responses for non-critical data; and a warm-up job for hot keys." },
    { level: "Understand", prompt: "Compare stampede, penetration and avalanche in one line each.", solution: "Stampede: one hot key expires and many requests rebuild it at once. Penetration: requests for keys that don't exist anywhere always hit the DB. Avalanche: many keys (or the whole cache) become unavailable together." },
    { level: "Implement", prompt: "Write a jittered TTL function for a base of 1 hour.", solution: "`Duration ttl(){ long base = 3600; long jitter = ThreadLocalRandom.current().nextLong(0, 360); return Duration.ofSeconds(base + jitter); }`: 60 to 66 minutes, spreading expiry." },
  ],
  interview: [
    { q: "What is a cache avalanche and how do you mitigate it?", a: "A large number of cache entries expiring or becoming unavailable at once, sending all traffic to the database. Mitigate with TTL jitter, HA and persistence for Redis, warm-up, local fallback caches, circuit breakers, bulkheads and load shedding.", bar: "Covers both causes." },
    { q: "Why set short timeouts on the Redis client?", a: "So a slow or dead Redis makes requests fail fast and fall back, instead of tying up all request threads waiting and taking down the service." },
    { q: "How would you test resilience to cache loss?", a: "Chaos experiments in staging under realistic load: kill Redis, fail over, block the network, and verify fallbacks, DB protection and recovery behave as designed." },
  ],
  references: [{ title: "Resilience4j (circuit breaker, bulkhead)", url: "https://github.com/resilience4j/resilience4j" }],
};

const HOT_KEYS: DeepDive = {
  id: "redis-hot-keys",
  title: "Hot keys: one key, too much traffic",
  minutes: 18,
  goal: "Detect hot keys and spread their load with local caching, key replication/splitting and read replicas, in single-node and cluster setups.",
  prereqs: ["Redis Cluster (helpful)", "Cache-aside"],
  sections: [
    {
      heading: "Start here: one celebrity, one node",
      blocks: [
        { kind: "prose", md: "In Redis Cluster each key lives on exactly one shard. If one key (a celebrity's profile, a flash-sale counter, the homepage) gets 200,000 reads per second, that single shard's CPU or network maxes out while the others idle. Adding nodes doesn't help, because the key can't be split by the cluster.\n\n**Analogy.** One cashier assigned to a celebrity's autograph line while ten other cashiers have no customers. More cashiers don't help unless the line can be split." },
      ],
    },
    {
      heading: "Detecting",
      blocks: [
        { kind: "prose", md: "- `redis-cli --hotkeys` (needs an LFU `maxmemory-policy`) samples access frequency.\n- `MONITOR` briefly in staging (expensive), or per-command stats in your client/metrics.\n- Uneven CPU or network across cluster nodes is the classic symptom.\n- Application metrics: count cache key accesses (sampled) and report top-N." },
      ],
    },
    {
      heading: "Fixes for read-hot keys",
      blocks: [
        { kind: "prose", md: "1. **Local in-process cache** (Caffeine) for a few seconds: 50 app instances each hit Redis once per few seconds instead of thousands of times. The single most effective fix.\n2. **Replicate the key**: store copies `profile:42#0 … profile:42#9` on different shards; readers pick a random copy; writers update all.\n3. **Read from replicas** (`READONLY` in Cluster, or replica reads in the client) to spread reads, accepting slight lag.\n4. **CDN or edge cache** for public content." },
        { kind: "code", caption: "Write-hot counter: split and sum", code: `// Write: pick a random shard of the counter
int shard = ThreadLocalRandom.current().nextInt(16);
redis.opsForValue().increment("likes:post:9#" + shard);

// Read: sum the shards (cache the total locally for a second or two)
List<String> keys = IntStream.range(0, 16).mapToObj(i -> "likes:post:9#" + i).toList();
long total = redis.opsForValue().multiGet(keys).stream()
    .filter(Objects::nonNull).mapToLong(Long::parseLong).sum();
// In Cluster these keys hash to different slots on purpose (no {hash tag}),
// so MGET must be split per slot by the client, or read them with a pipeline.` },
        { kind: "callout", tone: "warn", title: "Big hot keys", md: "A hot key that's also big (a 2 MB JSON homepage) multiplies network load: 50k reads/s × 2 MB = 100 GB/s. Shrink the value, compress it, or cache locally." },
      ],
    },
  ],
  outcomes: { explain: ["Why hot keys can't be fixed by adding shards"], implement: ["Local caching for hot reads", "Key replication and counter splitting"], gaps: ["Cluster slot mechanics are in 'Redis Cluster'"] },
  exercises: [
    { level: "Design", prompt: "A cricket final's live score key gets 500k reads/s. Design the read path.", solution: "Push updates to clients (WebSockets/SSE) instead of polling where possible. For reads, cache the score in each app instance's memory for 1 second (refreshed by one call or by a Pub/Sub update), serve from a CDN with a 1-second TTL for anonymous users, and keep Redis as the source the local caches refresh from." },
    { level: "Understand", prompt: "Why doesn't adding 10 more shards to a Redis Cluster fix a hot key?", solution: "A key maps to one hash slot on one shard; all its traffic still goes to that shard. More shards only help when load is spread over many keys." },
    { level: "Implement", prompt: "How would you keep 10 replicated copies of a hot read-mostly key consistent on update?", solution: "Write all copies on update (pipeline, or MULTI per copy since they're on different slots), give them the same TTL, and accept that readers may see old or new for a moment. Alternatively delete all copies and let readers repopulate." },
  ],
  interview: [
    { q: "How do you handle a hot key in Redis?", a: "Detect it (hotkeys, uneven node load), then add short-lived local caching in the application, replicate the key across shards with random reads, read from replicas, or split write-hot counters into sub-keys summed on read.", bar: "Mentions local caching." },
    { q: "Why are hot keys worse in Redis Cluster than on a single node?", a: "The cluster spreads keys, not load per key; one key's traffic lands on one shard, creating an imbalance that adding nodes can't fix." },
    { q: "How would you count likes for a viral post?", a: "Split the counter into N sub-keys, increment a random one, sum them on read (cached briefly), and periodically persist the total to the database." },
  ],
  references: [{ title: "Redis docs: redis-cli (--hotkeys, --bigkeys)", url: "https://redis.io/docs/latest/develop/tools/cli/" }],
};

const LRU_LFU: DeepDive = {
  id: "redis-lru-lfu",
  title: "Eviction: LRU, LFU and maxmemory policies",
  minutes: 18,
  goal: "Configure maxmemory and choose an eviction policy (allkeys-lru, allkeys-lfu, volatile-*, noeviction), and understand Redis's approximated algorithms.",
  prereqs: ["TTL and expiration"],
  sections: [
    {
      heading: "Start here: what to throw out when memory is full",
      blocks: [
        { kind: "prose", md: "Redis lives in RAM, so you set a ceiling with `maxmemory`. When it's reached and a write needs space, the **eviction policy** decides which keys to delete.\n\n- **LRU (least recently used)**: evict what hasn't been touched for the longest time.\n- **LFU (least frequently used)**: evict what's used least often, even if touched recently.\n\n**Analogy.** A small wardrobe. LRU throws out clothes you haven't worn for the longest time. LFU throws out the ones you rarely wear at all, so your favourite jacket stays even if you skipped it last week." },
      ],
    },
    {
      heading: "The policies",
      blocks: [
        { kind: "prose", md: "| Policy | Evicts | Use when |\n|---|---|---|\n| `noeviction` | Nothing; writes fail with OOM error | Redis is a primary store (queues, sessions) and losing keys is worse than failing writes |\n| `allkeys-lru` | Least recently used among all keys | General-purpose cache: the usual default |\n| `allkeys-lfu` | Least frequently used among all keys | Skewed popularity, avoid evicting hot keys after a one-off scan |\n| `volatile-lru` / `volatile-lfu` | Same, but only keys with a TTL | Mixed use: cache keys (with TTL) evictable, permanent keys protected |\n| `volatile-ttl` | Keys with the nearest expiry | Prefer evicting things about to expire |\n| `allkeys-random` / `volatile-random` | Random | Uniform access patterns |" },
        { kind: "code", caption: "Configuration", code: `maxmemory 6gb                     # leave headroom for fragmentation, replication buffers, fork
maxmemory-policy allkeys-lfu
maxmemory-samples 10              # more samples = closer to true LRU/LFU, a bit more CPU

# Inspect
INFO memory                       # used_memory, maxmemory, mem_fragmentation_ratio
INFO stats                        # evicted_keys, keyspace_hits, keyspace_misses
OBJECT FREQ some:key              # LFU counter (with an LFU policy)` },
      ],
    },
    {
      heading: "How Redis approximates it",
      blocks: [
        { kind: "prose", md: "True LRU needs a linked list over all keys, which costs memory on every key. Redis instead stores a small access clock per key and, on eviction, **samples** a few keys (`maxmemory-samples`, default 5) and evicts the best candidate from a pool. It's close to real LRU at a fraction of the cost.\n\nLFU uses a logarithmic 8-bit counter per key that increments probabilistically and **decays** over time (`lfu-decay-time`), so yesterday's hot key can eventually be evicted." },
        { kind: "callout", tone: "warn", title: "Watch evictions", md: "A steadily rising `evicted_keys` with a dropping hit rate means the cache is too small for the working set. Either add memory, shorten TTLs on low-value data, or cache less. With `noeviction`, alert well before memory fills, because writes will start failing." },
      ],
    },
  ],
  outcomes: { explain: ["LRU vs LFU", "Each maxmemory policy", "Sampling-based approximation"], implement: ["maxmemory and policy config", "Eviction monitoring"], gaps: ["Memory internals are in 'Memory management'"] },
  exercises: [
    { level: "Design", prompt: "One Redis serves both a product cache and a job queue (lists without TTL). Which policy?", solution: "volatile-lru or volatile-lfu with TTLs on all cache keys and none on queue keys, so eviction only removes cache entries. Better still: separate instances for cache and queue, with allkeys-lfu and noeviction respectively." },
    { level: "Understand", prompt: "A nightly report scans millions of old products once, and the next morning the cache hit rate drops. Which policy helps and why?", solution: "allkeys-lfu: with LRU the one-off scan makes old keys 'recently used' and evicts genuinely hot ones. LFU keeps frequently used keys because a single access barely raises the scanned keys' frequency." },
    { level: "Debug", prompt: "Writes fail with 'OOM command not allowed when used memory > maxmemory'. What's the policy, and what are the options?", solution: "The policy is noeviction (or volatile-* with no keys having TTLs). Options: switch to an evicting policy if the data is cache, add TTLs, delete unneeded keys, increase maxmemory, or scale out." },
  ],
  interview: [
    { q: "What eviction policy would you choose for a Redis cache?", a: "allkeys-lru for general caching, or allkeys-lfu when popularity is skewed and scans shouldn't evict hot keys. volatile-* if some keys must never be evicted; noeviction only when Redis holds data you can't lose.", bar: "Explains why." },
    { q: "Is Redis's LRU exact?", a: "No, it's approximated by sampling a handful of keys per eviction and evicting the oldest candidate, which saves memory and is close to true LRU in practice." },
    { q: "What metrics tell you the cache is too small?", a: "Rising evicted_keys, falling hit ratio (keyspace_hits / (hits + misses)), and used memory pinned at maxmemory." },
  ],
  references: [{ title: "Redis docs: Key eviction", url: "https://redis.io/docs/latest/develop/reference/eviction/" }],
};

export const REDIS_DIVES_2: DeepDive[] = [CACHE_ASIDE, WRITE_THROUGH, WRITE_BEHIND, INVALIDATION, STAMPEDE, PENETRATION, AVALANCHE, HOT_KEYS, LRU_LFU];
