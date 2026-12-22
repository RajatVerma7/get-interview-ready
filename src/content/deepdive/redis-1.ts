import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   REDIS (part 1) — Architecture, key-value model, data structures,
                    Pub/Sub, transactions, TTL
   ════════════════════════════════════════════════════════════════════ */

const ARCH: DeepDive = {
  id: "redis-architecture",
  title: "Redis architecture: why one thread is so fast",
  minutes: 20,
  goal: "Explain what Redis is, why it's fast (in-memory, single-threaded command execution, efficient data structures, I/O multiplexing), and what that design means for slow commands and scaling.",
  prereqs: ["Client-server basics", "Big-O basics"],
  sections: [
    {
      heading: "Start here: a data-structure server in RAM",
      blocks: [
        { kind: "prose", md: "**Redis** keeps all its data **in memory** and lets clients run commands on rich data structures (strings, hashes, lists, sets, sorted sets, streams) over a simple TCP protocol. A read is typically well under a millisecond, and one instance can serve over 100,000 operations per second.\n\nTeams use it as a cache, session store, rate limiter, leaderboard, queue, lock service and real-time counter.\n\n**Analogy.** A database is a big library across town; Redis is the sticky notes on your desk. Tiny, limited space, but instant to read and write. You keep there only what you need constantly." },
      ],
    },
    {
      heading: "The single-threaded event loop",
      blocks: [
        { kind: "prose", md: "Redis executes commands on **one main thread**, one after another. It uses I/O multiplexing (epoll/kqueue) so that one thread can handle thousands of client connections, reading a request whenever a socket has data.\n\nWhy one thread is fast:\n- No locks: every command is **atomic** automatically, because nothing else runs at the same time.\n- Work per command is tiny (memory operations, O(1) or O(log n)), so the CPU, not the threading model, is rarely the limit; the network usually is.\n- Since Redis 6, **I/O threads** can parse requests and write responses in parallel, while command execution stays single-threaded. Background threads handle things like freeing big keys (`UNLINK`) and fsync." },
        { kind: "trace", caption: "What one slow command does", steps: [
          "Client A runs KEYS * on a server with 20 million keys.",
          "The main thread spends ~2 seconds walking every key.",
          "Every other client's GET waits behind it: the whole server is frozen for 2 s.",
          "Lesson: avoid O(n) commands on big data in production: KEYS, SMEMBERS/HGETALL on huge collections, DEL on a huge key, long Lua scripts.",
          "Use SCAN/SSCAN/HSCAN (incremental), UNLINK (frees memory in the background), and keep collections bounded.",
        ] },
      ],
    },
    {
      heading: "Durability and scaling at a glance",
      blocks: [
        { kind: "prose", md: "- **Persistence** is optional: RDB snapshots and/or an append-only file (AOF). Without it, a restart loses everything.\n- **Replication**: replicas copy the primary asynchronously, for read scaling and failover.\n- **Sentinel** watches a primary and promotes a replica automatically.\n- **Cluster** shards keys across several primaries (16,384 hash slots).\n- **Managed services**: AWS ElastiCache/MemoryDB, Azure Cache, Upstash, Redis Cloud.\n- **Licensing**: Redis changed licence in 2024 (and added AGPL as an option in Redis 8); the Linux Foundation fork **Valkey** is a drop-in alternative used by several clouds." },
        { kind: "callout", tone: "warn", title: "Memory is the budget", md: "Everything must fit in RAM. Set `maxmemory` and an eviction policy, use TTLs, and watch memory usage. Redis is rarely the source of truth for important data; treat it as fast, possibly-lossy storage unless configured and operated for durability." },
      ],
    },
  ],
  outcomes: {
    explain: ["Why Redis is fast", "Why commands are atomic", "Why O(n) commands are dangerous"],
    implement: ["Replace KEYS with SCAN and DEL with UNLINK for big keys"],
    gaps: ["Persistence, replication and clustering have their own lessons"],
  },
  exercises: [
    { level: "Understand", prompt: "Two clients run INCR counter at exactly the same time. Can the counter lose an increment? Why?", solution: "No. Commands execute one at a time on the main thread, so each INCR reads and writes the value atomically; the two run sequentially and the counter increases by 2." },
    { level: "Debug", prompt: "Every night at 2 AM, Redis latency spikes to seconds. A cleanup job runs then. What would you look for?", solution: "An O(n) command blocking the main thread: KEYS pattern, DEL of a huge key, SMEMBERS/HGETALL on a huge collection, or a long Lua script. Check SLOWLOG GET and LATENCY DOCTOR. Replace with SCAN-based iteration and UNLINK." },
    { level: "Design", prompt: "Name three things you'd store in Redis for an e-commerce site and one you wouldn't.", solution: "Would: product page cache, user sessions and carts (with persistence), rate-limit counters or a 'top sellers' sorted set. Wouldn't: orders and payments as the only copy; they need a durable transactional database." },
  ],
  interview: [
    { q: "Why is Redis single-threaded, and why is it still fast?", a: "Commands are tiny in-memory operations, so a single thread avoids locking and context-switch overhead and makes every command atomic. Networking, not CPU, is usually the bottleneck; I/O threads (Redis 6+) parallelise socket reads and writes while execution stays single-threaded.", bar: "Mentions atomicity and the danger of slow commands." },
    { q: "What happens if you run KEYS * in production?", a: "It walks the entire keyspace on the main thread, blocking every other client until it finishes, which can take seconds. Use SCAN, which iterates incrementally with a cursor." },
    { q: "Is Redis a database or a cache?", a: "Both, depending on configuration. It's often used as a cache in front of a database, but with AOF persistence, replication and careful operation it can be a primary store for some data (sessions, counters, leaderboards)." },
  ],
  references: [
    { title: "Redis docs: Redis introduction", url: "https://redis.io/docs/latest/get-started/" },
    { title: "Redis docs: Diagnosing latency issues", url: "https://redis.io/docs/latest/operate/oss_and_stack/management/optimization/latency/" },
  ],
};

const KV: DeepDive = {
  id: "redis-key-value",
  title: "Key-value storage: naming keys and modelling data in Redis",
  minutes: 18,
  goal: "Design clear key names, choose the right value type per access pattern, and avoid big keys and unbounded growth.",
  prereqs: ["Redis architecture"],
  sections: [
    {
      heading: "Start here: everything is a key",
      blocks: [
        { kind: "prose", md: "Redis is a giant dictionary: every piece of data lives under a **key** (a string), and the **value** has a type (string, hash, list, set, sorted set, stream…). There are no tables and no queries by value: you must know the key.\n\n**Analogy.** A cloakroom with numbered hooks. You can instantly get whatever's on hook `user:42:cart`, but you can't ask 'which hooks have red coats?' unless you've also built a hook that lists red coats." },
        { kind: "prose", md: "**Key naming conventions:**\n- Use `:` as a separator, from general to specific: `user:42:profile`, `session:9f2c…`, `rate:login:203.0.113.7`.\n- Include a version when the format may change: `v2:product:123`, so a deploy doesn't read old shapes.\n- Keep names readable but not huge (they cost memory on every key).\n- In Redis Cluster, use **hash tags** `{...}` to keep related keys in one slot: `cart:{42}`, `cart:{42}:items`." },
      ],
    },
    {
      heading: "Choosing the value type",
      blocks: [
        { kind: "prose", md: "| Need | Type | Example |\n|---|---|---|\n| One value, counter, cached JSON | String | `SET product:1 '{...}'`, `INCR views:1` |\n| Object with fields you update separately | Hash | `HSET user:42 name Asha city Pune` |\n| Queue, recent-items list | List | `LPUSH recent:42 p9; LTRIM recent:42 0 49` |\n| Unique members, membership tests | Set | `SADD online users:42` |\n| Ranking, time-ordered index | Sorted set | `ZADD leaderboard 1520 asha` |\n| Event log with consumer groups | Stream | `XADD orders * id 9f2` |\n| Approximate unique counts | HyperLogLog | `PFADD uv:2026-12-22 u42` |\n| Flags per id | Bitmap | `SETBIT active:2026-12-22 42 1` |" },
        { kind: "callout", tone: "info", title: "Secondary access means a second key", md: "If you need products by category, keep `category:shoes → set of product ids` alongside `product:<id>`, and update both. Redis won't maintain indexes for you (unless you use the Redis Query Engine / search module)." },
      ],
    },
    {
      heading: "Big keys and unbounded growth",
      blocks: [
        { kind: "prose", md: "- A **big key** (a list of 5 million items, a 50 MB string) makes commands on it slow, blocks the main thread on delete, and unbalances a cluster slot.\n- Find them with `redis-cli --bigkeys` or `--memkeys`, and `MEMORY USAGE key`.\n- Keep collections bounded: `LTRIM` lists, cap sorted sets with `ZREMRANGEBYRANK`, split by time (`events:2026-12-22`), and give keys TTLs.\n- Store large blobs (images, big documents) elsewhere (S3) and keep only a reference in Redis." },
      ],
    },
  ],
  outcomes: {
    explain: ["Redis as a typed key-value store", "Why access patterns decide keys"],
    implement: ["Key naming with versions and hash tags", "Bounded collections"],
    gaps: ["Each data type is covered in detail in the following lessons"],
  },
  exercises: [
    { level: "Design", prompt: "Design keys to store user profiles and look users up by email.", solution: "`user:<id>` as a hash with fields (name, email, city), plus `user:email:<lowercased email> → <id>` as a string. Update both when the email changes (in a MULTI/EXEC or Lua script)." },
    { level: "Debug", prompt: "A `notifications:<userId>` list keeps every notification forever. Some users now have millions and LRANGE is slow. Fix it.", solution: "Cap the list on every write: `LPUSH notifications:42 msg` followed by `LTRIM notifications:42 0 199`, keeping only the latest 200. Archive older notifications in the database if needed." },
    { level: "Understand", prompt: "Why prefix keys with a version like `v3:`?", solution: "When the cached value's format changes, new code reads v3 keys and old entries (v2) are ignored and expire naturally. Without it, new code may deserialize old shapes and crash during the deploy." },
  ],
  interview: [
    { q: "How do you design keys in Redis?", a: "Hierarchical names with colons (object:id:field), versions for format changes, hash tags for cluster co-location, TTLs for anything cache-like, and extra keys for any secondary lookups, since Redis can't query by value.", bar: "Mentions secondary keys and TTLs." },
    { q: "What is a big key and why is it a problem?", a: "A key whose value is very large or has huge numbers of elements. Operations on it are slow, deleting it blocks the server, it can't be split across cluster nodes, and it causes memory spikes on replication." },
    { q: "How would you count unique daily visitors cheaply?", a: "A HyperLogLog per day: PFADD uv:<date> <userId> and PFCOUNT, using about 12 KB per key with ~0.81% error, instead of storing every id in a set." },
  ],
  references: [
    { title: "Redis docs: Data types", url: "https://redis.io/docs/latest/develop/data-types/" },
  ],
};

function dsDive(d: DeepDive): DeepDive { return d; }

const STRINGS = dsDive({
  id: "redis-strings",
  title: "Redis strings: values, counters and atomic set-if-absent",
  minutes: 16,
  goal: "Use strings for cached values, atomic counters and simple locks, with SET options (NX, XX, EX, GET) used correctly.",
  prereqs: ["Key-value storage"],
  sections: [
    {
      heading: "Start here: the simplest type",
      blocks: [
        { kind: "prose", md: "A Redis **string** is just bytes up to 512 MB: text, JSON, a serialized object, a number. It's the type behind most caches.\n\n**Analogy.** A labelled jar: put one thing in, take it out, or (if it's a number) add to it." },
        { kind: "code", caption: "Core commands", code: `SET product:1 '{"name":"Pen","price":40}' EX 300   # value + 5-minute TTL
GET product:1
MGET product:1 product:2 product:3                 # one round trip for many keys

INCR page:views:home          # atomic +1, returns the new value
INCRBY wallet:42:points 50
INCRBYFLOAT price:1 0.5

SET lock:report owner-7f NX EX 30   # only if absent, with expiry -> simple lock
SET config:v 2 XX                   # only if it already exists
SET session:abc new GET             # set and return the old value` },
      ],
    },
    {
      heading: "Patterns",
      blocks: [
        { kind: "prose", md: "- **Cache an object**: `SET key json EX ttl`; read with `GET`; serialize with a stable format (JSON or a compact binary).\n- **Counters**: `INCR` is atomic; no read-modify-write race like 'GET, +1, SET'.\n- **Fixed-window rate limit**: `INCR rate:<user>:<minute>`; if the result is 1, `EXPIRE` it 60 s; reject above the limit. (Use a Lua script or `SET NX EX` + `INCR` to avoid a key without TTL if the process dies between the two.)\n- **Set-if-absent**: `SET NX` for 'claim this job', idempotency keys, or simple locks (see 'Distributed locks' for the safe version).\n- **Avoid**: `GETSET`/`SETNX` (old commands, replaced by SET options), and storing huge strings." },
        { kind: "callout", tone: "warn", title: "Read-modify-write in the app is a race", md: "`v = GET counter; SET counter v+1` from two app instances loses updates. Use INCR, or a Lua script / WATCH transaction for complex updates." },
      ],
    },
    {
      heading: "In Spring",
      blocks: [
        { kind: "code", caption: "StringRedisTemplate", code: `ValueOperations<String, String> ops = redis.opsForValue();
ops.set("product:1", json, Duration.ofMinutes(5));
String cached = ops.get("product:1");
Long views = ops.increment("page:views:home");
Boolean claimed = ops.setIfAbsent("job:42:claim", workerId, Duration.ofSeconds(30));` },
      ],
    },
  ],
  outcomes: { explain: ["Strings as bytes, numbers and JSON", "Why INCR is safe under concurrency"], implement: ["SET with NX/XX/EX", "Counters and fixed-window limits"], gaps: ["Safe locks are in 'Distributed locks'"] },
  exercises: [
    { level: "Implement", prompt: "Write commands to allow at most 5 login attempts per IP per minute.", solution: "`n = INCR rate:login:<ip>:<yyyyMMddHHmm>`; if n == 1 then `EXPIRE` the key 60; if n > 5 reject. Better as one Lua script so the INCR and EXPIRE are atomic and a crash can't leave a key without TTL." },
    { level: "Debug", prompt: "A 'likes' count sometimes goes backwards under load. Code does GET, parses, adds 1, SETs. Fix it.", solution: "Concurrent requests read the same old value and overwrite each other. Use `INCR likes:<postId>` (atomic) instead of read-modify-write in the application." },
    { level: "Understand", prompt: "What's the difference between `SET k v NX` and `SET k v XX`?", solution: "NX sets only if the key does not exist (create-only: locks, claims, idempotency). XX sets only if it already exists (update-only). Both return nil when the condition fails." },
  ],
  interview: [
    { q: "How do you implement an atomic counter in Redis?", a: "INCR/INCRBY on a string key. Commands are executed one at a time on the main thread, so increments never interleave and no lock is needed.", bar: "Mentions atomicity." },
    { q: "How do you store objects in Redis: string JSON or hash?", a: "String JSON when you always read/write the whole object and want one TTL. Hash when you update or read individual fields often (HINCRBY a field, HGET one field)." },
    { q: "Why use SET with NX and EX in one command?", a: "It sets the value and its expiry atomically. Separate SETNX then EXPIRE can leave a key without a TTL if the client dies in between, creating a lock that never expires." },
  ],
  references: [{ title: "Redis docs: Strings", url: "https://redis.io/docs/latest/develop/data-types/strings/" }],
});

const HASHES = dsDive({
  id: "redis-hashes",
  title: "Redis hashes: objects with fields",
  minutes: 15,
  goal: "Model objects as hashes, update single fields atomically, and know when a hash beats a JSON string.",
  prereqs: ["Redis strings"],
  sections: [
    {
      heading: "Start here: a mini-dictionary under one key",
      blocks: [
        { kind: "prose", md: "A **hash** stores field → value pairs under one key: perfect for an object like a user profile or a cart. You can read or change one field without touching the rest.\n\n**Analogy.** A form with labelled boxes. You can update just the 'phone number' box without rewriting the whole form." },
        { kind: "code", caption: "Core commands", code: `HSET user:42 name "Asha" city "Pune" plan "free"
HGET user:42 city
HMGET user:42 name plan
HINCRBY cart:42 sku:BK-101 1        # change one item's quantity atomically
HDEL cart:42 sku:PN-7
HLEN cart:42
HGETALL user:42                      # fine for small hashes; use HSCAN for huge ones
HEXPIRE cart:42 3600 FIELDS 1 sku:BK-101   # per-field TTL (Redis 7.4+)` },
      ],
    },
    {
      heading: "Hash vs JSON string",
      blocks: [
        { kind: "prose", md: "| Hash | JSON string |\n|---|---|\n| Update/read single fields cheaply | Read/write the whole thing |\n| Field-level atomic increments (HINCRBY) | Needs a Lua script or full rewrite |\n| Flat only (values are strings) | Nested structures |\n| Small hashes are memory-efficient (listpack encoding) | One blob, simple serialisation |\n\nRule: hashes for flat objects updated piecemeal (carts, counters per field, profiles); JSON strings for nested read-whole objects (a cached API response). The RedisJSON module (built into Redis 8) offers JSONPath updates on nested documents." },
      ],
    },
    {
      heading: "Pattern: shopping cart",
      blocks: [
        { kind: "code", caption: "Cart as a hash with a TTL", code: `HINCRBY cart:42 BK-101 1     # add one book
HINCRBY cart:42 PN-7 3       # add three pens
HINCRBY cart:42 PN-7 -1      # remove one pen (delete the field when it reaches 0)
EXPIRE cart:42 604800        # abandon after 7 days
HGETALL cart:42              # render the cart: {BK-101: 1, PN-7: 2}` },
        { kind: "callout", tone: "info", title: "Memory tip", md: "Small hashes (up to `hash-max-listpack-entries`, 128 by default) use a compact encoding. Splitting millions of tiny keys into buckets of hashes (`user:{id/1000}` → field id%1000) can save a lot of memory." },
      ],
    },
  ],
  outcomes: { explain: ["Hashes as field maps", "Hash vs JSON trade-offs"], implement: ["Cart with HINCRBY", "Per-field TTL"], gaps: ["Memory encodings are in 'Memory management'"] },
  exercises: [
    { level: "Implement", prompt: "Track per-product view and purchase counts for today with one key per product.", solution: "`HINCRBY stats:product:<id>:<date> views 1` and `HINCRBY ... purchases 1`, with `EXPIRE` 2 days. HGETALL returns both counts in one call." },
    { level: "Understand", prompt: "Why can't you set a TTL on one field of a hash in older Redis versions, and what changed?", solution: "Expiry used to apply only to whole keys. Redis 7.4 added HEXPIRE and related commands for per-field expiration; on older versions you'd store fields in separate keys or clean them up yourself." },
    { level: "Design", prompt: "A cached product API response is a nested JSON document read as a whole. Hash or string?", solution: "A string (or RedisJSON). It's nested and always read whole, so a hash would require flattening with no benefit." },
  ],
  interview: [
    { q: "When would you use a Redis hash?", a: "For flat objects where you read or update individual fields: profiles, carts, per-entity counters. HINCRBY gives atomic per-field updates.", bar: "Contrasts with JSON strings." },
    { q: "How is HGETALL risky?", a: "On a huge hash it returns everything at once, blocking the server and creating big responses. Use HSCAN to iterate or HMGET for specific fields." },
    { q: "How can hashes reduce memory?", a: "Small hashes use a compact listpack encoding. Grouping many tiny values into bucketed hashes uses far less memory than one key per value." },
  ],
  references: [{ title: "Redis docs: Hashes", url: "https://redis.io/docs/latest/develop/data-types/hashes/" }],
});

const LISTS = dsDive({
  id: "redis-lists",
  title: "Redis lists: queues, stacks and recent items",
  minutes: 16,
  goal: "Use lists as queues and capped recent-items lists, including blocking pops and reliable queue patterns.",
  prereqs: ["Key-value storage"],
  sections: [
    {
      heading: "Start here: a linked list of strings",
      blocks: [
        { kind: "prose", md: "A **list** is an ordered sequence of strings. Push and pop at either end are O(1), which makes it a natural queue (push left, pop right) or stack (push and pop the same side).\n\n**Analogy.** A queue at a ticket counter: people join at the back and are served from the front." },
        { kind: "code", caption: "Core commands", code: `LPUSH recent:42 p9 p8          # add to the head
LRANGE recent:42 0 9            # first 10 items
LTRIM recent:42 0 49            # keep only the latest 50
RPUSH jobs '{"id":1}'           # enqueue at the tail
LPOP jobs                        # dequeue from the head
BLPOP jobs 5                     # wait up to 5 s for an item (blocking)
LMOVE jobs jobs:processing LEFT RIGHT   # atomically move to a processing list
LLEN jobs` },
      ],
    },
    {
      heading: "Reliable queue pattern",
      blocks: [
        { kind: "prose", md: "A plain `LPOP` removes the job immediately; if the worker crashes mid-job, the job is lost. The reliable pattern:\n\n1. `BLMOVE jobs jobs:processing:<worker> LEFT RIGHT 0`: atomically take a job and park it in the worker's processing list.\n2. Process it.\n3. `LREM jobs:processing:<worker> 1 <job>` when done.\n4. A janitor moves jobs from dead workers' processing lists back to `jobs`.\n\nFor anything bigger (acks, consumer groups, replay), use **Redis Streams** or a real broker." },
        { kind: "callout", tone: "warn", title: "Middle access is O(n)", md: "`LINDEX`, `LINSERT` and `LRANGE` deep into a long list walk the list. Lists are for ends, not random access." },
      ],
    },
    {
      heading: "Use cases",
      blocks: [
        { kind: "prose", md: "- **Recently viewed products**: `LPUSH` + `LTRIM`, plus `LREM` first to avoid duplicates.\n- **Activity feed (small)**: latest N events per user.\n- **Simple job queue** for low-volume background work.\n- **Producer/consumer hand-off** between services with BLPOP." },
      ],
    },
  ],
  outcomes: { explain: ["O(1) ends, O(n) middle", "Why LPOP queues can lose jobs"], implement: ["Capped lists", "Reliable queue with BLMOVE"], gaps: ["Consumer groups and acks are in 'Redis Streams'"] },
  exercises: [
    { level: "Implement", prompt: "Keep the 20 most recently viewed products per user without duplicates.", solution: "`LREM recent:<u> 0 <productId>` (remove existing copies), `LPUSH recent:<u> <productId>`, `LTRIM recent:<u> 0 19`, in one MULTI/EXEC or Lua script." },
    { level: "Debug", prompt: "Workers use LPOP; after a deploy some jobs were never processed. Why?", solution: "Workers popped jobs and were killed before finishing; LPOP removed them so they were lost. Use BLMOVE into a processing list and remove after completion, with recovery for stale processing lists, or switch to Streams with acknowledgements." },
    { level: "Understand", prompt: "Why is BLPOP better than polling LPOP in a loop?", solution: "BLPOP blocks on the server until an item arrives or the timeout passes, so workers get jobs immediately with no busy polling load or added latency." },
  ],
  interview: [
    { q: "How would you build a queue with Redis?", a: "Lists with RPUSH and BLPOP for simple cases; BLMOVE into a processing list for reliability; Redis Streams with consumer groups and XACK when you need acknowledgements, multiple consumers and replay.", bar: "Mentions the loss problem with LPOP." },
    { q: "What's the complexity of LPUSH and LINDEX?", a: "LPUSH is O(1); LINDEX is O(n) because the list must be walked to the index." },
    { q: "How do you cap a list's size?", a: "Follow each push with LTRIM key 0 N-1 so only the newest N elements remain." },
  ],
  references: [{ title: "Redis docs: Lists", url: "https://redis.io/docs/latest/develop/data-types/lists/" }],
});

const SETS = dsDive({
  id: "redis-sets",
  title: "Redis sets: uniqueness, membership and set maths",
  minutes: 14,
  goal: "Use sets for unique membership, tagging and set operations, and know when HyperLogLog or Bloom filters are better.",
  prereqs: ["Key-value storage"],
  sections: [
    {
      heading: "Start here: a bag of unique strings",
      blocks: [
        { kind: "prose", md: "A **set** is an unordered collection of unique strings. Adding an existing member does nothing; checking membership is O(1).\n\n**Analogy.** A guest list at a party: each name appears once, and the bouncer instantly checks whether you're on it." },
        { kind: "code", caption: "Core commands", code: `SADD post:9:likes u42 u7 u42        # u42 stored once
SISMEMBER post:9:likes u42           # 1 = yes
SCARD post:9:likes                   # how many likes
SREM post:9:likes u7
SINTER user:42:follows user:7:follows      # mutual follows
SUNION tag:vegan tag:gluten-free
SDIFF user:42:follows user:42:blocked
SRANDMEMBER giveaway:entries 3       # pick 3 random winners
SSCAN big:set 0 COUNT 100            # iterate safely` },
      ],
    },
    {
      heading: "Use cases",
      blocks: [
        { kind: "prose", md: "- **Likes / votes**: one per user, automatically.\n- **Tags and filters**: `tag:<name> → product ids`, intersect for multi-tag filters.\n- **Online users**: `SADD online:<minute> u42`, union the last 5 minutes.\n- **De-duplication**: 'have we processed event X?' (with a TTL per time bucket).\n- **Social graphs (small)**: followers, mutual friends via SINTER." },
        { kind: "callout", tone: "info", title: "When a set gets too big", md: "Counting 100 million unique visitors in a set costs gigabytes. A **HyperLogLog** counts uniques approximately in 12 KB. A **Bloom filter** (built into Redis 8, or the RedisBloom module) answers 'definitely not seen / maybe seen' compactly." },
      ],
    },
    {
      heading: "Gotchas",
      blocks: [
        { kind: "prose", md: "- `SMEMBERS` on a big set blocks: use `SSCAN`.\n- `SINTER` across huge sets is O(N×M) worst case: keep sets bounded or precompute.\n- Sets are unordered: if you need ranking or time order, use a sorted set." },
      ],
    },
  ],
  outcomes: { explain: ["Unique membership in O(1)", "Set operations"], implement: ["Likes, tags, mutual follows"], gaps: ["Ordered collections are in 'Sorted Sets'"] },
  exercises: [
    { level: "Implement", prompt: "Show products that are tagged both 'vegan' and 'organic' but not 'contains-nuts'.", solution: "`SINTERSTORE tmp:q tag:vegan tag:organic`, then `SDIFF tmp:q tag:contains-nuts` (and DEL/EXPIRE the temp key), or SINTER then filter in the app for small sets." },
    { level: "Design", prompt: "Count daily unique visitors for 50 million users. Set or HyperLogLog?", solution: "HyperLogLog (PFADD/PFCOUNT): ~12 KB per day with under 1% error, versus several GB for a set holding 50 million ids. Use a set only if you need the actual member list." },
    { level: "Understand", prompt: "Why is a set better than a list for storing 'users who liked a post'?", solution: "A set prevents duplicate likes automatically and checks membership in O(1); a list allows duplicates and needs an O(n) scan to check whether a user liked it." },
  ],
  interview: [
    { q: "How would you implement 'mutual friends' in Redis?", a: "Keep a set of friend ids per user and use SINTER user:a:friends user:b:friends. For huge graphs, precompute or use a graph database.", bar: "Uses set intersection." },
    { q: "Set vs HyperLogLog?", a: "Sets store every member exactly (memory grows with size, exact counts, can list members). HyperLogLog only estimates the count in fixed ~12 KB with small error, and can't list members." },
    { q: "Why avoid SMEMBERS on large sets?", a: "It returns every member in one blocking call, freezing the server and producing a huge response. Use SSCAN to iterate incrementally." },
  ],
  references: [{ title: "Redis docs: Sets", url: "https://redis.io/docs/latest/develop/data-types/sets/" }],
});

const ZSETS = dsDive({
  id: "redis-sorted-sets",
  title: "Sorted sets: leaderboards, rankings and time-ordered indexes",
  minutes: 20,
  goal: "Use sorted sets for leaderboards, top-N, time-window queries and sliding-window rate limits, and know their complexity.",
  prereqs: ["Redis sets"],
  sections: [
    {
      heading: "Start here: a set where every member has a score",
      blocks: [
        { kind: "prose", md: "A **sorted set** (ZSET) is a set of unique members, each with a numeric **score**, kept sorted by score. You can add, update, rank and fetch ranges in O(log n).\n\nInternally it combines a hash (member → score) with a **skip list** (ordered by score).\n\n**Analogy.** A live cricket points table: every team appears once with its points, the table is always sorted, and you can instantly see the top 4 or any team's position." },
        { kind: "code", caption: "Core commands", code: `ZADD leaderboard 1520 asha 1490 ravi 1610 meera
ZINCRBY leaderboard 30 ravi                  # ravi now 1520
ZRANGE leaderboard 0 9 REV WITHSCORES        # top 10, highest first
ZREVRANK leaderboard asha                    # 0-based rank from the top
ZSCORE leaderboard meera
ZCOUNT leaderboard 1500 +inf                 # how many at or above 1500
ZRANGE events:42 1734850000 1734936400 BYSCORE   # scores as timestamps
ZREMRANGEBYRANK leaderboard 0 -1001          # keep only the top 1000` },
      ],
    },
    {
      heading: "Patterns",
      blocks: [
        { kind: "prose", md: "- **Leaderboard**: score = points; ZINCRBY on each game, ZRANGE REV for top N, ZREVRANK for 'your rank'.\n- **Time-ordered index**: score = timestamp; fetch 'last hour' by score range; trim old entries with ZREMRANGEBYSCORE.\n- **Sliding-window rate limiter**: per user, add `ZADD rl:u42 <now> <requestId>`, remove entries older than the window, `ZCARD` to count, all in a Lua script.\n- **Priority queue / delayed jobs**: score = run-at time; workers `ZRANGE ... BYSCORE -inf now LIMIT 0 10` then claim with ZREM (atomic in Lua) or use `ZPOPMIN`.\n- **Autocomplete (simple)**: members with score 0 and lexicographic ranges (`ZRANGE ... BYLEX`)." },
        { kind: "callout", tone: "info", title: "Ties", md: "Members with equal scores are ordered lexicographically by member. For 'earlier achiever ranks higher' combine score and time: `score = points * 10^10 + (MAX_TS - achievedAt)`." },
      ],
    },
    {
      heading: "Complexity and scale",
      blocks: [
        { kind: "prose", md: "ZADD, ZINCRBY, ZREM, ZRANK: O(log n). ZRANGE: O(log n + m) for m returned. A leaderboard of 10 million players works fine on one node. For billions or global sharding, split by region or bucket and merge top-N results." },
      ],
    },
  ],
  outcomes: { explain: ["Scores, ranking and skip lists", "O(log n) operations"], implement: ["Leaderboards", "Time windows and sliding-window limits", "Delayed jobs"], gaps: ["A full leaderboard build is in the 'Build a leaderboard' exercise"] },
  exercises: [
    { level: "Implement", prompt: "Show a player their rank and the 2 players directly above and below them.", solution: "`r = ZREVRANK lb player`; then `ZRANGE lb (r-2) (r+2) REV WITHSCORES` (clamping r-2 at 0). Ranks are 0-based, so display r+1." },
    { level: "Implement", prompt: "Implement a 100-requests-per-60-seconds sliding window for user u42.", solution: "In a Lua script: `ZREMRANGEBYSCORE rl:u42 0 now-60000`; `n = ZCARD rl:u42`; if n < 100 then `ZADD rl:u42 now <uniqueId>`, `PEXPIRE rl:u42 60000`, allow; else reject. Atomic, exact sliding window; costs one entry per request." },
    { level: "Design", prompt: "Weekly leaderboard that resets every Monday.", solution: "Use a key per week: `lb:2026-W52`. Writes go to the current week's key with an EXPIRE a few weeks out; no reset job needed, and last week's board stays readable." },
  ],
  interview: [
    { q: "How would you build a real-time leaderboard?", a: "A Redis sorted set with score = points: ZINCRBY on score changes, ZRANGE REV for top N, ZREVRANK for a player's rank, all O(log n). Persist scores in a database for durability, and use per-period keys for weekly/monthly boards.", bar: "Mentions complexity and durability." },
    { q: "What data structure underlies a sorted set?", a: "A skip list for ordering plus a hash table for member-to-score lookups (small sets use a compact listpack encoding)." },
    { q: "How do you implement delayed jobs with Redis?", a: "A sorted set scored by run-at time. Workers atomically fetch and remove due members (Lua or ZPOPMIN after checking the score) and process them, with a re-queue on failure." },
  ],
  references: [{ title: "Redis docs: Sorted sets", url: "https://redis.io/docs/latest/develop/data-types/sorted-sets/" }],
});

const PUBSUB = dsDive({
  id: "redis-pubsub",
  title: "Redis Pub/Sub: fire-and-forget broadcast",
  minutes: 15,
  goal: "Use Pub/Sub for live, lossy broadcasts (notifications to connected clients, cache invalidation) and know why it's not a durable queue.",
  prereqs: ["Redis architecture"],
  sections: [
    {
      heading: "Start here: a radio broadcast",
      blocks: [
        { kind: "prose", md: "With **Pub/Sub**, publishers send messages to a **channel** and every client currently subscribed receives them instantly. Nothing is stored: if no one is listening, or a subscriber is disconnected, the message is gone.\n\n**Analogy.** A live radio broadcast. Tuned in, you hear it; switched off, you miss it, and there's no recording." },
        { kind: "code", caption: "Commands", code: `SUBSCRIBE chat:room:7
PSUBSCRIBE chat:room:*                # pattern subscription
PUBLISH chat:room:7 '{"from":"asha","text":"hi"}'   # returns number of receivers

# Redis 7 sharded pub/sub (scales in Cluster: channel lives on one shard)
SSUBSCRIBE orders:updates
SPUBLISH orders:updates '...'` },
      ],
    },
    {
      heading: "Good uses",
      blocks: [
        { kind: "prose", md: "- **Fan-out to WebSocket servers**: a user connected to server 3 must get a message published on server 1. Each server subscribes; the publisher PUBLISHes; whichever server holds the user's socket delivers it.\n- **Local cache invalidation**: instances subscribe to `cache:invalidate` and drop their in-memory entries.\n- **Live dashboards and presence** where a missed update is replaced by the next one." },
        { kind: "callout", tone: "danger", title: "Not for important messages", md: "No persistence, no acknowledgement, no replay, and slow subscribers get disconnected when their output buffer overflows (`client-output-buffer-limit pubsub`). For orders, payments or anything that must be processed, use Redis Streams, Kafka or RabbitMQ." },
      ],
    },
    {
      heading: "Pub/Sub vs Streams vs Kafka",
      blocks: [
        { kind: "prose", md: "| | Pub/Sub | Redis Streams | Kafka |\n|---|---|---|---|\n| Stored | No | Yes (in memory, trimmed) | Yes (disk, retention) |\n| Offline consumers catch up | No | Yes | Yes |\n| Acks / consumer groups | No | Yes | Yes |\n| Latency | Lowest | Low | Low-ish |\n| Best for | Live, lossy broadcasts | Lightweight durable queues | High-volume event streams |" },
      ],
    },
  ],
  outcomes: { explain: ["Fire-and-forget delivery", "Why Pub/Sub loses messages"], implement: ["Cross-server WebSocket fan-out", "Cache invalidation broadcast"], gaps: ["Durable messaging is in 'Redis Streams'"] },
  exercises: [
    { level: "Design", prompt: "A chat app runs 10 WebSocket servers. How do you deliver a message from a user on server A to a user on server F?", solution: "Each server subscribes to channels for the rooms/users it hosts (or one channel per room). Server A persists the message (DB/Streams) and PUBLISHes to the room channel; server F receives it and pushes it over the socket. The DB copy covers users who were offline." },
    { level: "Debug", prompt: "Some order-confirmation notifications are randomly missing. The service uses Redis Pub/Sub between the order service and the notifier. Why?", solution: "Pub/Sub drops messages when the notifier is restarting, disconnected, or too slow (output buffer limit). Switch to a durable mechanism (Redis Streams with consumer groups, or Kafka) with acknowledgements." },
    { level: "Understand", prompt: "PUBLISH returned 0. What does that mean?", solution: "No client was subscribed to that channel at that moment, so the message was delivered to nobody and discarded." },
  ],
  interview: [
    { q: "When would you use Redis Pub/Sub?", a: "For real-time, loss-tolerant broadcasts to currently connected subscribers: WebSocket fan-out across servers, cache invalidation, live updates. Not for anything that must be processed reliably.", bar: "States the no-persistence limitation." },
    { q: "Pub/Sub vs Streams?", a: "Pub/Sub delivers only to connected subscribers and stores nothing. Streams persist entries, support consumer groups, acknowledgements, pending lists and replay." },
    { q: "How does Pub/Sub behave in Redis Cluster?", a: "Classic PUBLISH is broadcast to all nodes, which doesn't scale well. Sharded Pub/Sub (SPUBLISH/SSUBSCRIBE, Redis 7) maps channels to slots so each message stays on one shard." },
  ],
  references: [{ title: "Redis docs: Pub/Sub", url: "https://redis.io/docs/latest/develop/pubsub/" }],
});

const TX = dsDive({
  id: "redis-transactions",
  title: "Redis transactions: MULTI/EXEC, WATCH and when to use Lua instead",
  minutes: 18,
  goal: "Group commands with MULTI/EXEC, use WATCH for optimistic check-and-set, and understand why Redis transactions don't roll back.",
  prereqs: ["Redis strings", "Database transactions"],
  sections: [
    {
      heading: "Start here: a batch that runs without interruption",
      blocks: [
        { kind: "prose", md: "`MULTI` starts queuing commands; `EXEC` runs them all **back to back**, with no other client's command in between. That's isolation. But there's **no rollback**: if one command fails at runtime (e.g. INCR on a non-number), the others still apply.\n\n**Analogy.** Handing a cashier a list of five items to ring up in one go so nobody cuts in. If one item has no price tag, the other four are still rung up." },
        { kind: "code", caption: "MULTI/EXEC", code: `MULTI
DECRBY wallet:asha 500
INCRBY wallet:ravi 500
LPUSH ledger '{"from":"asha","to":"ravi","amt":500}'
EXEC        # runs all three atomically (no interleaving); returns each reply` },
      ],
    },
    {
      heading: "WATCH: optimistic check-and-set",
      blocks: [
        { kind: "prose", md: "To make a decision based on a value (\"only transfer if balance ≥ 500\"), `WATCH` the key first. If any watched key changes before EXEC, EXEC aborts (returns nil) and you retry." },
        { kind: "code", caption: "Check-and-set with WATCH", code: `WATCH wallet:asha
balance = GET wallet:asha          # read in the app
# if balance < 500 -> UNWATCH and fail
MULTI
DECRBY wallet:asha 500
INCRBY wallet:ravi 500
EXEC                                # nil if wallet:asha changed since WATCH -> retry` },
        { kind: "callout", tone: "success", title: "Usually simpler: a Lua script", md: "A Lua script runs atomically on the server and can read, decide and write in one round trip, with no retry loop:\n\n`if tonumber(redis.call('GET', KEYS[1])) >= tonumber(ARGV[1]) then redis.call('DECRBY', KEYS[1], ARGV[1]); redis.call('INCRBY', KEYS[2], ARGV[1]); return 1 end return 0`" },
      ],
    },
    {
      heading: "Limits",
      blocks: [
        { kind: "prose", md: "- No rollback on runtime errors (syntax errors before EXEC abort the whole transaction).\n- In Redis Cluster, all keys must be in the same hash slot (use hash tags).\n- **Pipelining** is different: it batches commands to save round trips but gives no atomicity.\n- Redis is not your ledger: for real money, the durable database is the source of truth." },
      ],
    },
  ],
  outcomes: { explain: ["Isolation without rollback", "WATCH-based optimistic locking", "Pipelining vs transactions"], implement: ["MULTI/EXEC batches", "Check-and-set with WATCH or Lua"], gaps: ["Lua in depth is in 'Lua scripting'"] },
  exercises: [
    { level: "Understand", prompt: "Inside MULTI you queue SET a 1, INCR b (b holds 'hello'), SET c 3. What happens on EXEC?", solution: "SET a and SET c succeed; INCR b returns an error for that command only. There's no rollback, so a and c are changed." },
    { level: "Implement", prompt: "Claim a coupon only if fewer than 100 have been claimed, using WATCH.", solution: "WATCH coupon:count; n = GET; if n >= 100 UNWATCH and fail; MULTI; INCR coupon:count; SADD coupon:claimed <user>; EXEC; retry if EXEC returns nil. (A Lua script doing the check and both writes is simpler.)" },
    { level: "Understand", prompt: "Is a pipeline of 100 commands atomic?", solution: "No. Pipelining only sends commands together to save round trips; other clients' commands can interleave. Use MULTI/EXEC or Lua for atomicity." },
  ],
  interview: [
    { q: "Do Redis transactions roll back?", a: "No. MULTI/EXEC guarantees the queued commands run sequentially without interleaving, but if one fails at runtime the others still apply. Validate first or use Lua.", bar: "Distinguishes isolation from atomic rollback." },
    { q: "How does WATCH work?", a: "It marks keys; if any is modified by another client before EXEC, the transaction is aborted and EXEC returns nil, letting the client retry: optimistic concurrency control." },
    { q: "MULTI/EXEC or Lua?", a: "Lua when logic depends on values read (check-then-act) because it's atomic in one round trip without retry loops. MULTI/EXEC for simple unconditional batches." },
  ],
  references: [{ title: "Redis docs: Transactions", url: "https://redis.io/docs/latest/develop/using-commands/transactions/" }],
});

const TTL = dsDive({
  id: "redis-ttl",
  title: "TTL and expiration: how keys disappear",
  minutes: 15,
  goal: "Set and inspect TTLs, understand lazy and active expiration, add jitter to avoid mass expiry, and know which commands clear a TTL.",
  prereqs: ["Key-value storage"],
  sections: [
    {
      heading: "Start here: keys with a self-destruct timer",
      blocks: [
        { kind: "prose", md: "A **TTL** (time to live) makes Redis delete a key automatically after a set time. It's how caches stay fresh and how sessions, OTPs and rate-limit windows clean themselves up.\n\n**Analogy.** Milk with an expiry date: after the date, it's thrown away even if nobody remembered to check." },
        { kind: "code", caption: "Commands", code: `SET otp:+9198xxxx 482913 EX 300     # value with 5-minute expiry
EXPIRE session:abc 1800             # (re)set TTL to 30 minutes
PEXPIRE lock:x 30000                # milliseconds
EXPIREAT promo:diwali 1798741800    # absolute Unix time
TTL session:abc                     # seconds left; -1 = no TTL; -2 = key missing
PERSIST session:abc                 # remove the TTL
SET k v KEEPTTL                     # overwrite but keep the existing TTL
EXPIRE k 60 NX                      # set TTL only if none exists (Redis 7)` },
      ],
    },
    {
      heading: "How expiry actually happens",
      blocks: [
        { kind: "prose", md: "- **Lazy**: when a client touches an expired key, Redis deletes it and acts as if it never existed.\n- **Active**: a background cycle samples keys with TTLs and deletes expired ones, so untouched keys don't pile up forever.\n- Expired keys can briefly use memory until collected; under heavy expiry Redis spends more CPU on the active cycle.\n- Replicas don't expire keys themselves; they wait for the primary's DEL (but report them as missing on read)." },
        { kind: "callout", tone: "warn", title: "Commands that remove a TTL", md: "A plain `SET` on an existing key **clears** its TTL (use `KEEPTTL`). `GETSET`, and renaming into a key, also affect TTLs. Commands that modify the value in place (INCR, LPUSH, HSET) keep it." },
      ],
    },
    {
      heading: "TTL design tips",
      blocks: [
        { kind: "prose", md: "- **Add jitter**: `ttl = base + random(0, 10%)` so thousands of keys cached at the same moment don't all expire together (a cache avalanche).\n- **Sliding sessions**: refresh EXPIRE on each request so active users stay logged in.\n- **Every cache key should have a TTL** as a safety net, even if you also invalidate explicitly.\n- **Short TTL vs freshness**: short TTLs mean fresher data but more database load; pick per data type (prices: seconds, product descriptions: hours)." },
      ],
    },
  ],
  outcomes: { explain: ["Lazy vs active expiration", "Which commands clear TTLs"], implement: ["TTL with jitter", "Sliding session expiry"], gaps: ["Eviction when memory is full is in 'LRU and LFU'"] },
  exercises: [
    { level: "Debug", prompt: "Cached keys that should expire after 10 minutes live forever. The code does `SET key value` on every refresh, then EXPIRE only on first creation. Why?", solution: "A plain SET on an existing key removes its TTL, so after the first refresh the key has no expiry. Use `SET key value EX 600` on every write, or KEEPTTL if you intend to preserve the original TTL." },
    { level: "Implement", prompt: "Store an OTP that expires in 5 minutes and can be used only once.", solution: "`SET otp:<phone> <code> EX 300`; on verify, `GETDEL otp:<phone>` (Redis 6.2+) and compare, so a second attempt finds nothing. Also count attempts with INCR + EXPIRE to block brute force." },
    { level: "Design", prompt: "At 9 AM a job warms 1 million product cache entries with a 1-hour TTL. What happens at 10 AM and how do you fix it?", solution: "All million keys expire together, flooding the database with misses (cache avalanche). Add random jitter to each TTL (e.g. 60 ± 6 min), or refresh entries in the background before expiry." },
  ],
  interview: [
    { q: "How does Redis expire keys?", a: "Lazily on access and actively via a background cycle that samples keys with TTLs and deletes expired ones. So expired keys never appear in reads, but memory is reclaimed gradually.", bar: "Mentions both mechanisms." },
    { q: "Why add jitter to TTLs?", a: "So keys created together don't expire together and cause a sudden spike of cache misses and database load." },
    { q: "Does SET preserve an existing TTL?", a: "No, SET without KEEPTTL removes it. Commands like INCR, HSET or LPUSH that modify the value keep the TTL." },
  ],
  references: [{ title: "Redis docs: EXPIRE", url: "https://redis.io/docs/latest/commands/expire/" }],
});

export const REDIS_DIVES_1: DeepDive[] = [ARCH, KV, STRINGS, HASHES, LISTS, SETS, ZSETS, PUBSUB, TX, TTL];
