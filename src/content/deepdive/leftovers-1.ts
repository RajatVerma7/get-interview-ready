import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   Remaining topics: HLD replication & sharding, beginner system design
   problems (URL shortener, Pastebin, rate limiter, key-value store,
   notification service).
   ════════════════════════════════════════════════════════════════════ */

const REPLICATION: DeepDive = {
  id: "hld-replication",
  title: "Replication: copies for availability and read scaling",
  minutes: 22,
  goal: "Compare leader-follower, multi-leader and leaderless replication, choose sync vs async, handle replication lag anomalies, and fail over safely without losing writes or creating split brain.",
  prereqs: ["SQL vs NoSQL", "Read replicas"],
  sections: [
    {
      heading: "Start here: why keep copies?",
      blocks: [
        { kind: "prose", md: "**Replication** keeps the same data on several machines. It gives:\n- **Availability**: if one machine dies, another has the data.\n- **Read scaling**: spread reads across copies.\n- **Latency**: copies near users in other regions.\n\nThe hard part is keeping copies in sync while writes keep coming.\n\n**Analogy.** A teacher (leader) writes notes on the board; students (followers) copy them into notebooks. If the teacher leaves, a student with the most complete notes takes over. Students who copy slowly show outdated notes to anyone who asks them." },
      ],
    },
    {
      heading: "Three replication models",
      blocks: [
        { kind: "prose", md: "| Model | How writes work | Pros | Cons | Examples |\n|---|---|---|---|---|\n| **Leader-follower** | One leader accepts writes, streams its log to followers | Simple, no write conflicts | Leader is a write bottleneck; failover needed | Postgres, MySQL, MongoDB, Redis |\n| **Multi-leader** | Several leaders (e.g. one per region) accept writes and replicate to each other | Local writes in each region, tolerates region outage | Write conflicts must be resolved | Multi-region MySQL setups, CouchDB, collaborative apps |\n| **Leaderless** | Clients write to several replicas; quorums (W + R > N) | No failover, high availability | Weaker guarantees, read repair, sloppy quorums | Cassandra, DynamoDB, Riak |\n\n**Sync vs async:**\n- *Synchronous*: leader waits for follower ack before confirming the write. No data loss on leader failure, but slower and blocked if the follower is down. Usually one sync follower ('semi-sync') plus async others.\n- *Asynchronous*: leader confirms immediately. Fast, but recent writes can be lost on failover, and followers lag." },
        { kind: "trace", caption: "Replication lag anomalies", steps: [
          "Read-your-writes violation: Asha updates her bio (leader), refreshes, the read hits a lagging follower: old bio. Fix: read own data from leader for a short window, or wait for the follower to reach her write's position.",
          "Monotonic reads violation: two refreshes hit two followers with different lag; a comment appears then disappears. Fix: pin each user to one replica.",
          "Consistent prefix violation: a reply is visible before the question in a partitioned system. Fix: keep causally related writes in the same partition or track causality.",
        ] },
      ],
    },
    {
      heading: "Failover done right",
      blocks: [
        { kind: "prose", md: "When the leader dies: detect (timeouts), choose a new leader (most up-to-date follower, via consensus or an orchestrator), reconfigure clients/proxies to the new leader, and **fence** the old one so it can't accept writes if it comes back.\n\n**Risks:**\n- **Lost writes** with async replication: writes acked by the old leader but not replicated are gone (or conflict when it rejoins). Bound with semi-sync replication.\n- **Split brain**: two leaders after a network partition. Use a quorum-based tool (Patroni with etcd, managed RDS/Aurora failover) and fencing.\n- **Timeout tuning**: too short → unnecessary failovers on GC pauses; too long → longer outages.\n\n**Replication mechanisms**: statement-based (fragile with non-deterministic functions), WAL/physical shipping (Postgres streaming replication), logical/row-based (MySQL binlog row format, Postgres logical replication, enables CDC to Kafka)." },
        { kind: "callout", tone: "info", title: "Replication is not a backup", md: "A bad `DELETE` replicates to every copy in milliseconds. Keep point-in-time backups (WAL archiving, snapshots) separately." },
      ],
    },
  ],
  outcomes: { explain: ["Leader-follower vs multi-leader vs leaderless", "Sync vs async trade-off", "Lag anomalies", "Safe failover"], implement: ["Read-your-writes routing", "Semi-sync replication choice"], gaps: ["Quorum details: strong consistency lesson"] },
  exercises: [
    { level: "Design", prompt: "How do you guarantee read-your-writes with async replicas?", solution: "Route a user's reads to the leader for a short period after they write (or for their own profile always), or record the write's log position and read only from replicas that have replayed past it." },
    { level: "Understand", prompt: "What happens to unreplicated writes when the leader dies?", solution: "With async replication, writes acknowledged by the old leader but not yet on the promoted follower are lost; if the old leader rejoins, those writes conflict and are usually discarded. Semi-synchronous replication bounds this loss." },
    { level: "Design", prompt: "Which replication model for a multi-region shopping cart?", solution: "Multi-leader or leaderless with merge-friendly conflict resolution (union of cart items with per-item versions), since carts tolerate merging; for orders and payments, use single-leader per user's home region." },
  ],
  interview: [
    { q: "Compare synchronous and asynchronous replication.", a: "Synchronous waits for replicas before acking: durable but slower and sensitive to replica failures. Asynchronous acks immediately: fast but may lose recent writes on failover and creates replica lag.", bar: "Mentions semi-sync." },
    { q: "What is replication lag and what problems does it cause?", a: "The delay before a follower applies the leader's writes; it causes stale reads, read-your-writes and monotonic-read violations, and RPO on failover." },
    { q: "How do you fail over safely?", a: "Use a quorum-based failover manager, promote the most up-to-date replica, fence the old leader, update routing, and monitor for lost writes." },
  ],
  references: [
    { title: "PostgreSQL docs: High availability, load balancing and replication", url: "https://www.postgresql.org/docs/current/high-availability.html" },
    { title: "Designing Data-Intensive Applications, ch. 5 (Kleppmann)", url: "https://dataintensive.net/" },
  ],
};

const SHARDING: DeepDive = {
  id: "hld-sharding",
  title: "Sharding: splitting data across machines",
  minutes: 24,
  goal: "Choose a shard key, compare hash, range, directory and consistent-hash sharding, avoid hot shards, handle cross-shard queries and transactions, and reshard with zero downtime.",
  prereqs: ["Replication", "Partitioning"],
  sections: [
    {
      heading: "Start here: one database isn't enough",
      blocks: [
        { kind: "prose", md: "When a single database can't hold the data or handle the writes, you **shard**: split rows across several databases (shards), each holding a subset. Each shard is usually also replicated.\n\n**Analogy.** A phone book too big for one volume is split into A–F, G–M, N–S, T–Z. To find 'Kumar' you go straight to volume G–M. The rule that picks the volume is the **shard key**." },
      ],
    },
    {
      heading: "Strategies and the shard key",
      blocks: [
        { kind: "prose", md: "| Strategy | How | Pros | Cons |\n|---|---|---|---|\n| **Hash** | shard = hash(key) mod N (or hash ranges) | Even spread | Range queries hit all shards; `mod N` remaps most keys when N changes |\n| **Consistent hashing / hash slots** | Key → position on ring or one of fixed slots | Adding shards moves few keys | Still no range locality |\n| **Range** | Key ranges per shard (A–F, dates) | Efficient range scans | Hotspots (all new rows in latest range) |\n| **Directory / lookup** | Mapping table key → shard | Flexible, move tenants individually | Lookup service must be fast and available |\n| **Geo / tenant** | By region or customer | Locality, isolation, residency | Uneven tenant sizes |\n\n**Choosing the shard key** (the most important decision):\n- High cardinality and even distribution (user_id, not country).\n- Matches the dominant query pattern, so most queries hit one shard ('all orders for user X').\n- Avoid monotonically increasing keys with range sharding (timestamps → all writes to one shard).\n- Keep data that's transacted together on the same shard (an order and its items share order's user_id)." },
        { kind: "trace", caption: "Choosing a shard key for chat messages", steps: [
          "Option: message_id → messages of one conversation scattered across all shards; loading a chat is a scatter-gather. Bad.",
          "Option: sender_id → a conversation is split between participants' shards. Bad.",
          "Option: conversation_id → a chat's history is on one shard; 'latest 50 messages' is a single-shard range scan. Good.",
          "Risk: a huge group chat becomes a hot partition → add a time bucket: (conversation_id, month).",
        ] },
      ],
    },
    {
      heading: "Living with shards",
      blocks: [
        { kind: "prose", md: "**Cross-shard queries**: 'top products across all users' requires scatter-gather to every shard; avoid in hot paths by maintaining separate denormalised views (analytics store, search index) fed by CDC.\n\n**Cross-shard transactions**: avoid by co-locating related data; otherwise sagas or a distributed database.\n\n**Global uniqueness**: unique constraints only hold per shard; use globally unique ids (Snowflake, UUIDv7) and a separate uniqueness table for things like usernames.\n\n**Resharding with zero downtime**:\n1. Prefer many logical shards (e.g. 1,024) mapped onto fewer physical databases from day one; resharding then means moving logical shards, not rehashing.\n2. To move a logical shard: copy a snapshot to the new database, stream ongoing changes (CDC/logical replication), verify, briefly pause writes for that shard (or use dual writes), switch the mapping, resume.\n3. Tools: Vitess (MySQL), Citus (Postgres), MongoDB and Cassandra/DynamoDB do it automatically.\n\n**Hot shards**: a celebrity tenant or viral key overloads one shard: split that key further (salting), move the tenant to a dedicated shard (directory), or cache aggressively." },
        { kind: "callout", tone: "warn", title: "Shard late, but plan early", md: "Sharding adds lots of complexity. Vertical scaling, read replicas, caching and partitioning go a long way first. But choose ids and keys early so sharding later is possible." },
      ],
    },
  ],
  outcomes: { explain: ["Hash vs range vs directory sharding", "Shard key criteria", "Cross-shard costs", "Zero-downtime resharding"], implement: ["Logical shards mapped to physical databases", "Choosing a shard key for a workload"], gaps: ["Automatic sharding in distributed databases"] },
  exercises: [
    { level: "Design", prompt: "Pick a shard key for a chat app's messages table.", solution: "conversation_id (optionally with a time bucket such as month) so all messages of a conversation are on one shard and ordered; avoids scatter-gather for loading chats and bounds partition sizes for huge groups." },
    { level: "Design", prompt: "How do you reshard with zero downtime?", solution: "Use logical shards mapped to physical nodes; move a logical shard by snapshot + change streaming to the new node, verify, cut over the mapping with a brief write pause or dual-write period, and clean up; repeat shard by shard." },
    { level: "Debug", prompt: "One shard has 10× the load of others. Causes and fixes?", solution: "A skewed shard key (a huge tenant or hot key) or range sharding on a monotonic key. Fix by salting/splitting the hot key, moving the tenant to its own shard via a directory, switching to hash-based keys, and caching hot reads." },
  ],
  interview: [
    { q: "How do you choose a shard key?", a: "High cardinality, even distribution, aligned with the most common queries so they hit one shard, keeps transactional data together, and avoids monotonic hotspots.", bar: "Uses a concrete example." },
    { q: "Hash vs range sharding?", a: "Hash spreads load evenly but loses range locality; range keeps related keys together for scans but risks hot spots on popular or newest ranges." },
    { q: "What problems does sharding introduce?", a: "Cross-shard queries and transactions, global uniqueness, rebalancing, hot shards, operational complexity and harder joins/reporting." },
  ],
  references: [
    { title: "Vitess docs: Sharding", url: "https://vitess.io/docs/reference/features/sharding/" },
    { title: "Designing Data-Intensive Applications, ch. 6 (Kleppmann)", url: "https://dataintensive.net/" },
  ],
};

const URL_SHORTENER: DeepDive = {
  id: "sd-url-shortener",
  title: "Worked solution: URL shortener",
  minutes: 28,
  goal: "Present a complete beginner-level design: requirements and estimates, short code generation (counter ranges + base62 vs random), the read-heavy redirect path with caching, 301 vs 302, analytics off the hot path, and abuse handling.",
  prereqs: ["Caching basics", "Load balancers"],
  sections: [
    {
      heading: "Start here: what we're building and the numbers",
      blocks: [
        { kind: "prose", md: "A URL shortener turns `https://shop.example.com/products/12345?ref=newsletter` into `sho.rt/aZ3kP9q` and redirects anyone who opens the short link. It's the classic first system design problem because it covers **ID generation, caching, read-heavy scaling and analytics**.\n\n**Analogy.** A cloakroom: you hand over a big coat (long URL) and get a small numbered token (short code). Anyone with the token gets the coat back instantly.\n\n**Estimates** (say them out loud): 100M new links/month (~40 writes/s), 10B redirects/month (~4k reads/s, peaks 20k/s): read:write ≈ 100:1. Over 5 years ~6B links × ~500 B ≈ 3 TB. Seven base62 characters give 62⁷ ≈ 3.5 trillion codes: plenty." },
      ],
    },
    {
      heading: "Generating short codes",
      blocks: [
        { kind: "prose", md: "| Approach | How | Pros | Cons |\n|---|---|---|---|\n| **Counter + base62** | Unique integer ids encoded in base62 | No collisions, short | Sequential codes are guessable; needs a distributed counter |\n| **Counter ranges per server** | Each app server leases a block (e.g. 1,000,000 ids) from a coordinator (DB row/ZooKeeper) | No per-request coordination | Gaps if a server dies (fine) |\n| **Random 7 chars** | Random base62 + insert with uniqueness check | Unguessable | Collision check (rare retries) |\n| **Hash of URL** | First 7 chars of hash(longURL) | Same URL → same code | Collisions must be handled; not unique per user |\n\nGood answer: counter ranges + base62, optionally shuffled with a reversible bijection (or random codes) if unguessability matters. Custom aliases are checked for uniqueness with a conditional insert." },
        { kind: "code", caption: "Base62 encoding", code: `private static final String ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

static String toBase62(long id) {
  StringBuilder sb = new StringBuilder();
  do { sb.append(ALPHABET.charAt((int) (id % 62))); id /= 62; } while (id > 0);
  return sb.reverse().toString();
}
// id 125_000_000_000L -> "2bXbbBC"-style 7-char code` },
      ],
    },
    {
      heading: "The redirect path and the rest",
      blocks: [
        { kind: "trace", caption: "GET sho.rt/aZ3kP9q", steps: [
          "DNS → CDN/edge. Very popular links may be cached at the edge itself.",
          "Load balancer → stateless redirect service.",
          "Look up code in Redis (cache-aside). Hit (~95%+): return immediately.",
          "Miss: read from the key-value store (DynamoDB/Cassandra or sharded Postgres by hash(code)), populate cache with a TTL ≤ link expiry.",
          "Return 302 (or 301) with Location: long URL. Publish a click event to Kafka asynchronously (never block the redirect on analytics).",
        ] },
        { kind: "prose", md: "**301 vs 302**: 301 (permanent) lets browsers cache the redirect, reducing load but hiding repeat clicks from analytics and making later changes hard. 302 (temporary) hits your service every time: better analytics and control. Most shorteners use 302 (or 307).\n\n**Analytics**: click events → Kafka → aggregation per code per minute → analytics store; dashboards read aggregates.\n\n**Abuse**: scan destination URLs against malware/phishing lists at creation and periodically; rate limit creation per user/IP; allow takedowns.\n\n**Expiry**: store expires_at; check on redirect; TTL in cache; background cleanup.\n\n**Availability**: redirects are the critical path: multi-AZ, cache replicas, read from replicas if the primary is down; creation can degrade without hurting redirects." },
        { kind: "callout", tone: "success", title: "Interview flow recap", md: "Requirements → estimates → API (POST /urls, GET /{code}) → schema (code PK, long_url, user_id, created_at, expires_at) → ID generation → redirect path with caching → analytics async → scaling and failures." },
      ],
    },
  ],
  outcomes: { explain: ["Code generation options", "Read-heavy redirect path", "301 vs 302", "Async analytics"], implement: ["Base62 encoding", "Counter range leasing"], gaps: ["Distributed ID generation details"] },
  exercises: [
    { level: "Design", prompt: "How do you generate unique codes across 50 app servers without coordination per request?", solution: "Each server leases a range of integer ids from a central counter (a DB row updated atomically or ZooKeeper) and encodes ids from its range in base62; when the range runs out it leases another. Unused ids from crashed servers are simply skipped." },
    { level: "Understand", prompt: "Why use 302 instead of 301?", solution: "302 makes every click reach the service, enabling accurate analytics, expiry and destination changes; 301 lets browsers cache the redirect permanently." },
    { level: "Design", prompt: "How do you stop the shortener being used for phishing?", solution: "Check destinations against safe-browsing/malware lists at creation and periodically, rate limit and require accounts for bulk creation, show interstitial warnings for suspicious links, and support fast takedowns." },
  ],
  interview: [
    { q: "How would you design a URL shortener?", a: "Generate unique base62 codes (counter ranges or random with uniqueness check), store code → URL in a KV store, serve redirects cache-first behind a load balancer and CDN with 302s, and process click analytics asynchronously via Kafka.", bar: "Gives estimates and read:write ratio." },
    { q: "How many characters do you need?", a: "With base62, 7 characters give ~3.5 trillion combinations, far more than billions of links over years." },
    { q: "How do you scale redirects?", a: "Stateless services, Redis cache with high hit rate, CDN caching for hot links, KV store partitioned by code, replicas across zones." },
  ],
  references: [
    { title: "Bitly Engineering blog", url: "https://word.bitly.com/" },
    { title: "MDN: HTTP redirections", url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Redirections" },
  ],
};

const PASTEBIN: DeepDive = {
  id: "sd-pastebin",
  title: "Worked solution: Pastebin",
  minutes: 24,
  goal: "Design a paste-sharing service: separating metadata from content in object storage, key generation, expiry and cleanup, CDN caching for popular pastes, private/unlisted access, and size limits and abuse controls.",
  prereqs: ["URL shortener", "Object storage"],
  sections: [
    {
      heading: "Start here: like a URL shortener, but you store the content",
      blocks: [
        { kind: "prose", md: "Users paste text (code, logs), get a link, and others view it. Differences from a URL shortener: **content can be large** (up to a few MB), pastes **expire**, and some are **private**.\n\n**Analogy.** A noticeboard with numbered slots: you pin a sheet (paste) and get a slot number (key). Sheets have a 'remove after' date; some are in locked cabinets (private).\n\nEstimates: 10M new pastes/day (~120/s), average 10 KB → 100 GB/day; reads 10× writes; keep pastes 1 year by default → ~36 TB content." },
      ],
    },
    {
      heading: "Design",
      blocks: [
        { kind: "trace", caption: "Create and view", steps: [
          "POST /pastes {content, syntax, expiresIn, visibility}. Server validates size (e.g. ≤ 10 MB) and rate limits per user/IP.",
          "Generate a random 8-char base62 key (unguessable for unlisted pastes); insert metadata with uniqueness check.",
          "Write content to object storage at pastes/{key} (compressed). Small pastes could be stored inline in the DB to save a round trip.",
          "Metadata row: key, owner, created_at, expires_at, visibility, size, content_location, syntax.",
          "GET /{key}: check metadata (cache), check expiry and access (private → auth), fetch content from object storage or via CDN (public pastes cacheable; private ones use short-lived signed URLs).",
        ] },
        { kind: "prose", md: "**Why separate metadata and content**: databases are expensive for large blobs; object storage is cheap, durable and CDN-friendly. Metadata stays small and fast to query (by user, by expiry).\n\n**Expiry**: reads check `expires_at` (so expired pastes are never served even before cleanup); a background job deletes expired metadata in batches using an index on expires_at; object storage lifecycle rules or the job delete content. Burn-after-reading pastes are deleted on first successful read (conditional delete).\n\n**Popular pastes**: CDN caching with TTL ≤ remaining lifetime; metadata in Redis.\n\n**Abuse**: scan for secrets (API keys) and illegal content, rate limits, report button, size limits, CAPTCHA for anonymous bursts.\n\n**Search** (optional): index public pastes' text in a search engine asynchronously." },
        { kind: "callout", tone: "info", title: "Reuse from the URL shortener", md: "Key generation, caching and the read path are the same ideas; the new parts are blob storage, expiry and access control. Saying this shows you see patterns across problems." },
      ],
    },
    {
      heading: "Data model and scaling",
      blocks: [
        { kind: "code", caption: "Metadata schema", code: `CREATE TABLE pastes (
  key           varchar(8) PRIMARY KEY,
  owner_id      bigint,
  visibility    text NOT NULL CHECK (visibility IN ('public','unlisted','private')),
  syntax        text,
  size_bytes    int NOT NULL,
  storage_ref   text NOT NULL,                -- s3://bucket/pastes/{key} or 'inline'
  inline_body   text,                         -- for pastes under ~4 KB
  burn_after_read boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now(),
  expires_at    timestamptz
);
CREATE INDEX ON pastes (expires_at) WHERE expires_at IS NOT NULL;
CREATE INDEX ON pastes (owner_id, created_at DESC);` },
        { kind: "prose", md: "Scale: metadata grows to billions of rows over years: partition by created month or shard by key hash; object storage scales on its own. Reads are cached at CDN and Redis; writes are modest." },
      ],
    },
  ],
  outcomes: { explain: ["Metadata vs content storage", "Expiry enforcement and cleanup", "Access control for unlisted/private"], implement: ["Schema with expiry index", "Signed URLs for private content"], gaps: ["Search over public pastes"] },
  exercises: [
    { level: "Design", prompt: "Where should paste content live and why?", solution: "In object storage (with inline storage for tiny pastes), because it's cheaper and more scalable for blobs, integrates with CDNs and lifecycle rules, while the database holds small searchable metadata." },
    { level: "Design", prompt: "How do you make sure expired pastes are never shown?", solution: "Check expires_at on every read (in addition to cache TTL ≤ remaining lifetime), and run a cleanup job plus lifecycle rules to delete expired data later." },
    { level: "Design", prompt: "How do you implement burn-after-reading safely under concurrency?", solution: "On read, perform a conditional delete (or mark as consumed) of the paste row; only the request that succeeds returns the content, others get 404; delete the blob afterwards." },
  ],
  interview: [
    { q: "How is Pastebin different from a URL shortener?", a: "It stores potentially large content (object storage), needs expiry and access control (private/unlisted), and may need abuse scanning; key generation and caching are similar.", bar: "Separates metadata and blobs." },
    { q: "How do you clean up expired pastes?", a: "Index on expires_at with batched deletes by a background job, object lifecycle rules for content, and read-time expiry checks." },
    { q: "How do you serve private pastes securely?", a: "Authenticate requests, check ownership/ACL, and serve content through short-lived signed URLs or proxy, never via public CDN caching." },
  ],
  references: [
    { title: "AWS docs: Managing your storage lifecycle (S3)", url: "https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lifecycle-mgmt.html" },
    { title: "AWS docs: Sharing objects with presigned URLs", url: "https://docs.aws.amazon.com/AmazonS3/latest/userguide/ShareObjectPreSignedURL.html" },
  ],
};

const RATE_LIMITER: DeepDive = {
  id: "sd-rate-limiter",
  title: "Worked solution: rate limiter",
  minutes: 26,
  goal: "Design an API rate limiter: where it sits, algorithms (fixed window, sliding log, sliding window counter, token bucket, leaky bucket), a Redis-backed implementation with atomic scripts, rules configuration, response headers, and failure behaviour.",
  prereqs: ["Rate limiting (reliability lesson)", "Redis"],
  sections: [
    {
      heading: "Start here: a bouncer for your API",
      blocks: [
        { kind: "prose", md: "A rate limiter rejects requests beyond a limit, e.g. '100 requests per minute per API key' or '5 login attempts per minute per IP'. Purposes: protect services from overload, stop abuse (brute force, scraping), and enforce paid plans fairly.\n\n**Analogy.** A nightclub bouncer with a clicker: only so many people per hour get in; the rest wait or leave.\n\n**Where it sits**: in the API gateway or a sidecar (before your services do work), backed by a shared store so all gateway instances agree. Also client-side limits and per-service limits for defence in depth." },
      ],
    },
    {
      heading: "Algorithms",
      blocks: [
        { kind: "prose", md: "| Algorithm | How | Pros | Cons |\n|---|---|---|---|\n| **Fixed window** | Counter per key per minute (INCR + EXPIRE) | Simple, cheap | Burst of 2× at window boundaries |\n| **Sliding window log** | Store timestamps of requests; count those in last 60 s | Exact | Memory per request |\n| **Sliding window counter** | Weighted mix of current and previous window counts | Cheap, smooths boundaries | Approximate |\n| **Token bucket** | Bucket refills at rate r up to capacity b; each request takes a token | Allows bursts up to b, smooth average | Two parameters to tune |\n| **Leaky bucket** | Queue drained at a constant rate | Smooth output rate | Adds latency; queue can fill |\n\nMost APIs use **token bucket** (Stripe, AWS) or **sliding window counter**." },
        { kind: "code", caption: "Sliding window counter in Redis (Lua, atomic)", code: `-- KEYS[1] = current window key, KEYS[2] = previous window key
-- ARGV: limit, window_ms, now_ms
local limit, window, now = tonumber(ARGV[1]), tonumber(ARGV[2]), tonumber(ARGV[3])
local curr = tonumber(redis.call('GET', KEYS[1]) or '0')
local prev = tonumber(redis.call('GET', KEYS[2]) or '0')
local elapsed = now % window
local estimated = prev * ((window - elapsed) / window) + curr
if estimated >= limit then return 0 end
redis.call('INCR', KEYS[1])
redis.call('PEXPIRE', KEYS[1], window * 2)
return 1
-- keys like rl:{apiKey}:{floor(now/window)} and the previous window's index` },
      ],
    },
    {
      heading: "Rules, responses and failures",
      blocks: [
        { kind: "prose", md: "- **Rules**: configurable per plan, endpoint and identity (API key, user, IP), stored in a config service and cached in gateways; e.g. `{plan: free, endpoint: /search, limit: 60/min, burst: 10}`. Weighted costs for expensive endpoints.\n- **Response**: HTTP 429 Too Many Requests with `Retry-After` and rate-limit headers (limit, remaining, reset). Clients back off with jitter.\n- **Performance**: one Redis round trip per request (~0.5 ms); shard Redis by key; pipeline; local in-memory pre-check for clients already over limit.\n- **Failures**: if Redis is down, fail open (allow, with coarse local per-instance limits) for general APIs, or fail closed for security limits (login attempts).\n- **Distributed accuracy**: all gateways share Redis, so limits are global within a region; multi-region needs a different design (see the global rate limiter problem).\n- **Monitoring**: rejection rates per rule (spikes may indicate abuse or a misconfigured client), Redis latency." },
        { kind: "callout", tone: "info", title: "Race conditions", md: "Doing GET then SET from the application lets two concurrent requests both pass. Use atomic Redis operations (INCR) or Lua scripts so check-and-update is a single step." },
      ],
    },
  ],
  outcomes: { explain: ["Rate limiting algorithms and trade-offs", "Gateway placement", "Fail-open vs fail-closed"], implement: ["Atomic Redis Lua limiter", "429 responses with headers"], gaps: ["Multi-region limits: global rate limiter design"] },
  exercises: [
    { level: "Understand", prompt: "What's wrong with a fixed window limiter?", solution: "A client can send the full limit at the end of one window and again at the start of the next, getting up to 2× the limit within a short span around the boundary." },
    { level: "Design", prompt: "Why must the check-and-increment be atomic?", solution: "Concurrent requests from different gateway instances could each read the same count and all pass, exceeding the limit; INCR or Lua scripts make the read-modify-write a single atomic operation." },
    { level: "Design", prompt: "Choose limits for a login endpoint.", solution: "Per IP and per account limits (e.g. 5 attempts/minute per account, 20/minute per IP) with exponential lockout or CAPTCHA after repeated failures; fail closed if the limiter store is unavailable." },
  ],
  interview: [
    { q: "Design a rate limiter.", a: "Place it in the API gateway, identify clients (API key/user/IP), apply rules per plan/endpoint using a token bucket or sliding window counter in Redis with atomic Lua scripts, return 429 with Retry-After and headers, and decide fail-open vs fail-closed.", bar: "Compares at least two algorithms." },
    { q: "Token bucket vs leaky bucket?", a: "Token bucket allows bursts up to capacity while enforcing an average rate; leaky bucket smooths requests to a constant outflow, queueing or dropping bursts." },
    { q: "How do multiple gateway instances share limits?", a: "Use a shared fast store (Redis) with atomic operations, sharded by key; optionally batch tokens locally for very high throughput." },
  ],
  references: [
    { title: "Stripe blog: Scaling your API with rate limiters", url: "https://stripe.com/blog/rate-limiters" },
    { title: "Cloudflare blog: How we built rate limiting capable of scaling to millions of domains", url: "https://blog.cloudflare.com/counting-things-a-lot-of-different-things/" },
  ],
};

const KV_STORE: DeepDive = {
  id: "sd-key-value-store",
  title: "Worked solution: distributed key-value store (Dynamo-style)",
  minutes: 30,
  goal: "Design a Dynamo-like KV store: consistent hashing with virtual nodes, replication across N nodes with tunable quorums, versioning and conflict resolution, failure handling (hinted handoff, read repair, anti-entropy), and an LSM-tree storage engine.",
  prereqs: ["Consistent hashing", "Eventual consistency", "Strong consistency"],
  sections: [
    {
      heading: "Start here: put(key, value), get(key), at scale",
      blocks: [
        { kind: "prose", md: "A key-value store's API is tiny: `put(key, value)`, `get(key)`, `delete(key)`. The design is about scaling to many machines while staying available when some fail. Amazon's Dynamo paper is the classic blueprint (Cassandra, Riak, DynamoDB descend from it).\n\n**Analogy.** A chain of storage lockers across a city: a rule tells you which three branches hold copies of your locker; you can drop off or pick up at any of them, and the branches sync among themselves." },
      ],
    },
    {
      heading: "Partitioning, replication and quorums",
      blocks: [
        { kind: "prose", md: "**Partitioning**: consistent hashing ring with virtual nodes; each key maps to a position, and the next N distinct physical nodes clockwise form its **preference list** (replicas), spread across racks/zones.\n\n**Tunable quorums**: write to W replicas, read from R; with N = 3, W = 2, R = 2 (R + W > N) reads see the latest acknowledged write in normal operation; W = 1, R = 1 for maximum availability and speed with eventual consistency. Any node can be the **coordinator** for a request.\n\n**Versioning**: each value carries a version (vector clock or timestamp). Concurrent writes produce siblings; resolve with last-write-wins (simple, may lose updates) or return siblings to the client to merge (Dynamo's shopping cart), or CRDTs.\n\n**Membership and failure detection**: gossip protocol spreads membership and heartbeat state; phi-accrual failure detection." },
        { kind: "trace", caption: "A write when one replica is down", steps: [
          "put('cart:42', v) → coordinator finds preference list [A, B, C]. C is unreachable.",
          "Sloppy quorum: coordinator writes to A, B and to D (next healthy node) with a hint 'this belongs to C'. W = 2 satisfied by A and B (and D).",
          "Client gets success: write availability preserved despite C's failure.",
          "When C recovers, D hands off the hinted write to C (hinted handoff) and deletes its copy.",
          "Later reads that see divergent versions trigger read repair; background anti-entropy with Merkle trees syncs any remaining differences.",
        ] },
      ],
    },
    {
      heading: "Storage engine and operations",
      blocks: [
        { kind: "prose", md: "**LSM-tree storage** (write-optimised): writes go to a commit log (durability) and an in-memory memtable; when full, it's flushed as an immutable sorted SSTable on disk. Reads check memtable, then SSTables newest-first, using **Bloom filters** to skip SSTables that can't contain the key. **Compaction** merges SSTables, dropping overwritten values and expired **tombstones** (deletes are markers until compaction).\n\n**Operations**:\n- Adding nodes: they take over ranges (virtual nodes) and stream data; little movement thanks to consistent hashing.\n- TTLs per key; large values discouraged (store blobs in object storage, keep references).\n- Monitoring: p99 latency per operation, pending compactions, hinted handoff backlog, repair status.\n\n**Consistency options**: offer per-request consistency (ONE, QUORUM, ALL) so callers choose; offer conditional writes (compare-and-set with Paxos/LWT) for operations that need them." },
        { kind: "callout", tone: "success", title: "Name the trade-offs", md: "Leaderless + sloppy quorums favour availability (AP); conflict resolution moves complexity to reads or clients; LSM trees favour writes over reads; tombstones and compaction need tuning." },
      ],
    },
  ],
  outcomes: { explain: ["Consistent hashing preference lists", "Tunable quorums", "Hinted handoff, read repair, anti-entropy", "LSM-tree storage"], implement: ["Quorum settings per use case", "Bloom filters on SSTables"], gaps: ["Consensus-based strongly consistent KV stores"] },
  exercises: [
    { level: "Understand", prompt: "With N = 3, what do W = 1, R = 3 and W = 3, R = 1 optimise for?", solution: "W = 1, R = 3: fast, highly available writes with reads that check all replicas (consistent if all respond, but reads are slow and fail if any replica is down). W = 3, R = 1: slow writes that fail if any replica is down but very fast reads of the latest value." },
    { level: "Understand", prompt: "What is hinted handoff?", solution: "When a replica is temporarily down, another node accepts the write along with a hint naming the intended replica, then forwards the write when that replica recovers, preserving write availability." },
    { level: "Understand", prompt: "Why do deletes leave tombstones?", solution: "In a replicated, compacting store, simply removing data could let an old replica's copy resurrect the value during repair; a tombstone marks the deletion so it propagates and wins, until it's safely purged after a grace period." },
  ],
  interview: [
    { q: "Design a distributed key-value store.", a: "Partition with consistent hashing and virtual nodes; replicate to N nodes with tunable W/R quorums; version values and resolve conflicts; handle failures with sloppy quorums, hinted handoff, read repair and Merkle-tree anti-entropy; gossip membership; LSM-tree storage with Bloom filters and compaction.", bar: "Explains quorum math and failure handling." },
    { q: "Why use an LSM tree?", a: "It turns random writes into sequential appends (memtable + SSTables), giving high write throughput; reads use Bloom filters and compaction keeps them efficient." },
    { q: "How are conflicts resolved?", a: "Last-write-wins by timestamp, vector clocks with client-side merge of siblings, or CRDTs for automatic merges." },
  ],
  references: [
    { title: "Amazon: Dynamo, Amazon's highly available key-value store", url: "https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf" },
    { title: "Cassandra docs: Dynamo architecture", url: "https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html" },
  ],
};

const NOTIFICATIONS: DeepDive = {
  id: "sd-notification-service",
  title: "Worked solution: notification service",
  minutes: 28,
  goal: "Design a multi-channel notification service (push, SMS, email, in-app): API and templates, user preferences and quiet hours, queues per channel and priority, provider integrations with retries and failover, dedupe, rate limiting and tracking.",
  prereqs: ["Kafka basics", "Idempotency", "Retries with backoff"],
  sections: [
    {
      heading: "Start here: one API, many channels",
      blocks: [
        { kind: "prose", md: "Every product needs to notify users: OTPs by SMS, order updates by push, receipts by email, badges in-app. A central notification service gives teams one API while handling **preferences, templates, delivery providers, retries, rate limits and tracking**.\n\n**Analogy.** A company mailroom: departments drop off messages with an address and urgency; the mailroom checks whether the recipient wants letters or phone calls, picks the courier, retries failed deliveries, and keeps a log." },
        { kind: "diagram", caption: "Architecture", height: 280, uml: { classes: [
          { name: "NotifyAPI", members: ["POST /notifications", "idempotency key"] },
          { name: "Orchestrator", members: ["preferences", "templates + locale", "dedupe, rate limit"] },
          { name: "ChannelQueues", stereotype: "Kafka/SQS", members: ["push", "sms", "email", "in-app", "priority lanes"] },
          { name: "ChannelWorkers", members: ["provider adapters", "retries, failover"] },
          { name: "Providers", members: ["APNs/FCM", "SMS gateways", "SES/SendGrid"] },
          { name: "TrackingStore", members: ["status per notification", "opens/clicks"] },
        ], relations: [
          ["NotifyAPI", "Orchestrator", "requests"],
          ["Orchestrator", "ChannelQueues", "enqueue per channel"],
          ["ChannelQueues", "ChannelWorkers", "consume"],
          ["ChannelWorkers", "Providers", "send"],
          ["ChannelWorkers", "TrackingStore", "status"],
          ["Providers", "TrackingStore", "delivery callbacks"],
        ] } },
      ],
    },
    {
      heading: "The pipeline",
      blocks: [
        { kind: "trace", caption: "Order shipped notification", steps: [
          "Order service calls POST /notifications {userId, type: ORDER_SHIPPED, data: {orderId, eta}, idempotencyKey: 'ship-123'}.",
          "Orchestrator dedupes by idempotency key, loads the user's preferences (push on, email on, SMS only for OTPs) and quiet hours (no push 11 PM–8 AM unless critical), and contact info (device tokens, email).",
          "Renders templates per channel and locale ('Your order is on the way!' in Hindi/English).",
          "Enqueues one message per channel into priority lanes: OTPs and security alerts in a high-priority lane, marketing in a low-priority lane that can be delayed.",
          "Channel workers send via providers with timeouts; retry transient failures with backoff; fail over to a secondary SMS/email provider if the primary errors; remove invalid device tokens on APNs/FCM feedback.",
          "Status (queued, sent, delivered, failed, opened) recorded per notification; delivery webhooks from providers update it.",
        ] },
        { kind: "prose", md: "**Why separate queues per channel**: SMS providers being slow shouldn't delay push; each channel scales independently and has its own rate limits (providers throttle, and users shouldn't get 20 pushes an hour).\n\n**Rate limiting and batching**: per-user caps per channel per hour/day; digest low-priority notifications ('5 new likes'); global send rate per provider account." },
      ],
    },
    {
      heading: "Reliability and scale",
      blocks: [
        { kind: "prose", md: "- **At-least-once delivery** inside the system with idempotent sends (dedupe by notification id + channel before calling providers, as providers may not dedupe).\n- **Scheduling**: 'send at 9 AM user local time' via a delayed-job scheduler.\n- **Bulk campaigns** (10M users): fan out in batches through low-priority lanes, throttled so transactional messages aren't delayed; respect unsubscribes (legal requirement for marketing email).\n- **In-app notifications**: stored per user (inbox table with unread counts), delivered live via WebSocket if online.\n- **Observability**: send/delivery rates per channel and provider, latency from request to delivery (OTP SLO: < 10 s), failure reasons, provider health dashboards.\n- **Compliance**: opt-in/opt-out handling, DND registries for SMS (e.g. TRAI DLT templates in India), unsubscribe links, data retention." },
        { kind: "callout", tone: "info", title: "Scale numbers to quote", md: "50M notifications/day ≈ 600/s average, but campaigns and events create spikes of 50k/s: queues absorb the spikes, workers autoscale, and priorities protect critical messages." },
      ],
    },
  ],
  outcomes: { explain: ["Preferences, templates and channel routing", "Priority lanes and per-channel queues", "Provider retries and failover", "Dedupe and rate limiting"], implement: ["Idempotent notification API", "Delivery status tracking"], gaps: ["Real-time in-app delivery: chat design"] },
  exercises: [
    { level: "Design", prompt: "How do you make sure OTP SMS aren't delayed by a marketing campaign?", solution: "Separate priority lanes/queues and worker pools per priority and channel, with dedicated capacity for transactional messages; campaigns are throttled in a low-priority lane." },
    { level: "Design", prompt: "The primary SMS provider starts failing. What happens?", solution: "Workers detect errors/timeouts (circuit breaker), retry with backoff, and fail over to a secondary provider for that traffic; health checks route back when the primary recovers; delivery status tracking shows the impact." },
    { level: "Design", prompt: "How do you prevent duplicate notifications?", solution: "Idempotency keys on the API, dedupe by notification id + channel before sending (recorded atomically), and idempotent handling of retries and redelivered queue messages." },
  ],
  interview: [
    { q: "Design a notification service.", a: "An API with idempotency, an orchestrator applying preferences, quiet hours and templates, per-channel priority queues, workers integrating with providers with retries/failover, rate limits and digests, and tracking of delivery status.", bar: "Mentions priorities and preferences." },
    { q: "How do you handle user preferences and quiet hours?", a: "Store per-user, per-type, per-channel settings and time zone; the orchestrator filters and schedules messages accordingly, allowing overrides for critical alerts." },
    { q: "How do you scale to campaign spikes?", a: "Queue-based buffering, batch fan-out, autoscaled workers, low-priority lanes and provider rate limits so transactional messages remain fast." },
  ],
  references: [
    { title: "Firebase docs: Cloud Messaging", url: "https://firebase.google.com/docs/cloud-messaging" },
    { title: "Apple docs: Sending notification requests to APNs", url: "https://developer.apple.com/documentation/usernotifications/sending-notification-requests-to-apns" },
  ],
};

export const LEFTOVER_DIVES: DeepDive[] = [REPLICATION, SHARDING, URL_SHORTENER, PASTEBIN, RATE_LIMITER, KV_STORE, NOTIFICATIONS];
