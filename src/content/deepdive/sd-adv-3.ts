import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   SYSTEM DESIGN — Advanced problems (part 3): worked solutions
   Multi-region e-commerce, messaging platform, distributed database,
   flash sale, dating app
   ════════════════════════════════════════════════════════════════════ */

const MR_ECOM: DeepDive = {
  id: "sd-multi-region-ecommerce",
  title: "Worked solution: multi-region active-active e-commerce",
  minutes: 38,
  goal: "Extend an e-commerce platform to active-active regions: classify data by consistency need, home-region ownership for users and orders, global inventory strategies, replication and conflict handling, routing, failover and data residency.",
  prereqs: ["E-commerce platform", "Multi-region architecture", "Eventual consistency"],
  sections: [
    {
      heading: "Start here: classify every piece of data",
      blocks: [
        { kind: "prose", md: "Going active-active is mostly a **data** problem. Start by sorting data into classes, because each class gets a different strategy:\n\n| Data | Writes | Strategy |\n|---|---|---|\n| Product catalogue, prices | Few, from back office | Single writer region, async replicate everywhere, cache at edge |\n| User profile, addresses, cart | Per user | Home region per user; async replica elsewhere; carts can merge (CRDT-style) |\n| Orders, payments | Per user, money | Written only in the user's home region (strong there), replicated async for DR |\n| Inventory | Global contention | Per-warehouse ownership by region, or a globally consistent store for hot items |\n| Sessions, recommendations | Ephemeral | Regional, rebuildable |\n\n**Analogy.** A global company with regional offices: each customer has one 'home office' that keeps their official file; other offices have photocopies to answer questions quickly; the central product catalogue is printed at HQ and mailed out." },
        { kind: "diagram", caption: "Active-active layout", height: 280, uml: { classes: [
          { name: "GlobalRouting", members: ["GeoDNS/anycast", "route to nearest healthy region"] },
          { name: "RegionAP", stereotype: "ap-south-1", members: ["full app stack", "home for IN users"] },
          { name: "RegionEU", stereotype: "eu-central-1", members: ["full app stack", "home for EU users (residency)"] },
          { name: "RegionUS", stereotype: "us-east-1", members: ["full app stack", "catalogue writer"] },
          { name: "Replication", members: ["Kafka MirrorMaker / CDC", "DB async replicas"] },
        ], relations: [
          ["GlobalRouting", "RegionAP", "IN traffic"],
          ["GlobalRouting", "RegionEU", "EU traffic"],
          ["GlobalRouting", "RegionUS", "US traffic"],
          ["RegionAP", "Replication", "events"],
          ["RegionEU", "Replication", "events"],
          ["RegionUS", "Replication", "events"],
        ] } },
      ],
    },
    {
      heading: "Deep dive: orders, inventory and travelling users",
      blocks: [
        { kind: "trace", caption: "An Indian customer shopping while in Germany", steps: [
          "Request lands in eu-central-1 (nearest). The edge/gateway reads the user's home region from the token (claim: home=ap-south-1).",
          "Browsing (catalogue, search, product pages) is served locally in EU from replicated read data.",
          "Cart writes go to the home region (or are merged later); checkout is forwarded to ap-south-1, where the order and payment are written with strong consistency (~150 ms extra, acceptable at checkout).",
          "Inventory: the order reserves stock from the warehouse that will ship it; that warehouse's stock is owned by one region (India warehouses by ap-south-1), so reservations are single-writer.",
          "Order events replicate to other regions asynchronously for order-history reads and analytics.",
          "If ap-south-1 is down: either fail checkout for IN-homed users with a clear message, or re-home them to another region accepting a small RPO (decided per business policy).",
        ] },
        { kind: "prose", md: "**Global hot inventory** (a product sold from one central warehouse to all regions): options are (a) route those reservations to the owning region, (b) pre-split stock into regional allocations that are rebalanced periodically (like quotas in global rate limiting), or (c) use a globally consistent database (Spanner/CockroachDB) for that table and accept latency.\n\n**Conflicts**: avoided by single-writer ownership for money and inventory. For carts and wishlists (multi-region writable), use merge semantics (union of items, per-item last-write-wins) and version vectors.\n\n**Idempotency across regions**: idempotency keys stored in the home region; retries that land in another region are forwarded there, not processed locally." },
      ],
    },
    {
      heading: "Routing, failover and residency",
      blocks: [
        { kind: "prose", md: "- **Routing**: latency-based DNS or anycast load balancers send users to the nearest healthy region; health checks drive automatic evacuation. Sticky routing for websocket/session features.\n- **Failover drills**: regularly evacuate a region in production-like conditions; ensure capacity headroom (each region can absorb another's traffic: N+1 sizing).\n- **Replication monitoring**: lag per stream (Kafka MirrorMaker 2, CDC), alert on growth; it bounds RPO for re-homing.\n- **Data residency**: EU users' personal data homed and stored only in EU regions; replicate only anonymised or allowed data out; separate encryption keys per region.\n- **Deployments**: region-by-region rollouts (one region as canary), schema changes backward-compatible across versions running in different regions.\n- **Cost**: N full stacks + cross-region data transfer; replicate only what's needed." },
        { kind: "callout", tone: "warn", title: "Avoid 'multi-master everything'", md: "Writing the same rows in every region with last-writer-wins will eventually lose orders or oversell stock. Ownership (home region) for critical data is the safe default." },
      ],
    },
  ],
  outcomes: { explain: ["Data classification for multi-region", "Home-region ownership", "Global inventory options", "Residency constraints"], implement: ["Forwarding writes to home region", "Regional stock allocations"], gaps: ["Consensus-based global databases"] },
  exercises: [
    { level: "Design", prompt: "Where is a German user's order written when they shop from India on holiday?", solution: "In the user's home region (EU), because orders are owned there; the Indian region serves reads locally and forwards checkout to EU. Data residency also requires their personal data to stay in the EU." },
    { level: "Design", prompt: "How do you sell stock from a single warehouse to customers in three regions?", solution: "Make the warehouse's owning region the single writer for its stock and route reservations there; or allocate regional quotas of the stock that are rebalanced frequently; or keep that inventory in a globally consistent database." },
    { level: "Design", prompt: "A region fails. What happens to users homed there?", solution: "Traffic is routed to other regions; reads work from replicas; writes for those users either fail gracefully until recovery or users are re-homed to a surviving region after replication catches up, accepting the replication lag as RPO, per a pre-agreed policy." },
  ],
  interview: [
    { q: "How do you make an e-commerce platform active-active?", a: "Classify data; single-writer global data (catalogue) replicated everywhere; per-user data homed in one region with async replicas; orders and payments strongly consistent in the home region; inventory owned per warehouse region or in a global consistent store; route users to nearest region and forward writes to home.", bar: "Avoids multi-master for money." },
    { q: "How do you handle conflicts in multi-region writes?", a: "Prefer avoiding them with ownership; for mergeable data use CRDT-like merges or version vectors; last-writer-wins only for low-value data." },
    { q: "What changes with data residency laws?", a: "Users' personal data must be stored and processed in specific regions; homing and replication rules respect jurisdiction, with regional keys and restricted cross-region flows." },
  ],
  references: [
    { title: "AWS: Multi-Region fundamentals (Prescriptive Guidance)", url: "https://docs.aws.amazon.com/prescriptive-guidance/latest/aws-multi-region-fundamentals/introduction.html" },
    { title: "Shopify Engineering: Pods architecture", url: "https://shopify.engineering/a-pods-architecture-to-allow-shopify-to-scale" },
  ],
};

const MESSAGING: DeepDive = {
  id: "sd-messaging-platform",
  title: "Worked solution: multi-tenant Kafka-like messaging platform",
  minutes: 38,
  goal: "Design a durable pub/sub log service: partitioned append-only logs, replication with ISR and leader epochs, consumer groups and offsets, retention and compaction, tiered storage, and multi-tenancy with quotas and isolation.",
  prereqs: ["Kafka internals", "Raft"],
  sections: [
    {
      heading: "Start here: a shared, replayable log as a service",
      blocks: [
        { kind: "prose", md: "The product: tenants create **topics**, producers append messages, many consumer groups read independently and can **replay** history. Think Confluent Cloud, AWS MSK Serverless, or Pulsar. Requirements: durability (no acked message lost), ordering per partition, high throughput, retention from hours to forever, and **isolation** so one noisy tenant doesn't hurt others.\n\n**Analogy.** A ledger book per topic, split into chapters (partitions) kept by different clerks, each chapter copied by two assistants. Readers keep their own bookmark and can flip back to any page still in the book." },
        { kind: "diagram", caption: "Architecture", height: 280, uml: { classes: [
          { name: "Producers", members: ["batch, compress", "key -> partition"] },
          { name: "Brokers", stereotype: "stateless-ish compute + local log", members: ["partition leaders/followers", "page cache"] },
          { name: "MetadataQuorum", stereotype: "Raft (KRaft)", members: ["topics, partitions, leaders, ACLs, quotas"] },
          { name: "TieredStorage", members: ["old segments in object storage"] },
          { name: "Consumers", members: ["groups, offsets", "fetch by offset"] },
          { name: "ControlPlane", members: ["tenants, billing, provisioning"] },
        ], relations: [
          ["Producers", "Brokers", "produce"],
          ["Consumers", "Brokers", "fetch"],
          ["Brokers", "MetadataQuorum", "metadata, leadership"],
          ["Brokers", "TieredStorage", "offload segments"],
          ["ControlPlane", "MetadataQuorum", "configures"],
        ] } },
      ],
    },
    {
      heading: "Core data path",
      blocks: [
        { kind: "prose", md: "**Partitioned logs**: each partition is an append-only sequence of segments on disk with sparse indexes; producers choose partition by key hash (ordering per key) or round-robin. Sequential writes + page cache + zero-copy reads give high throughput.\n\n**Replication**: each partition has a leader and followers (RF=3 across zones). Followers fetch from the leader; the in-sync replica set (ISR) tracks caught-up followers; the high watermark marks what's committed (replicated to ISR). `acks=all` + `min.insync.replicas=2` means an acked write survives one broker loss. **Leader epochs** let a new leader truncate divergent followers safely after failover.\n\n**Metadata**: a Raft quorum (KRaft) stores cluster metadata and elects partition leaders; brokers cache metadata and clients discover leaders from brokers.\n\n**Consumers**: pull model (consumers fetch at their own pace, batching), consumer groups divide partitions among members; committed offsets stored in an internal compacted topic; rebalancing protocol (incremental/cooperative) when members change.\n\n**Retention**: time/size-based deletion of whole segments; **compaction** for keyed changelogs; **tiered storage** offloads older segments to object storage so brokers keep only recent data locally (cheap infinite retention, faster broker replacement)." },
        { kind: "trace", caption: "Broker failure", steps: [
          "Broker 4 dies; it led 300 partitions.",
          "Metadata quorum detects missed heartbeats and elects new leaders from each partition's ISR, bumping leader epochs.",
          "Producers/consumers get NOT_LEADER errors, refresh metadata and reconnect to new leaders (seconds).",
          "A replacement broker joins; with tiered storage it only needs to replicate recent segments before rejoining ISR.",
          "No acked data lost because every acked message was on ≥2 in-sync replicas.",
        ] },
      ],
    },
    {
      heading: "Multi-tenancy and operations",
      blocks: [
        { kind: "prose", md: "- **Isolation**: per-tenant quotas on produce/fetch bytes per second and request rate (throttle by delaying responses), partition and storage limits, separate clusters ('cells') for large tenants; noisy-neighbour detection.\n- **Security**: authentication (mTLS/SASL/OAuth), ACLs per topic and group, encryption in transit and at rest, tenant namespaces in topic names.\n- **Elasticity**: separate compute and storage (tiered storage) so brokers scale quickly; automated partition reassignment and balancing (Cruise Control); serverless pricing by throughput/storage.\n- **Schema governance**: schema registry with compatibility rules.\n- **Geo**: cross-region replication (MirrorMaker 2 / cluster linking) for DR and locality.\n- **Observability**: per-tenant throughput, lag, request latency, under-replicated partitions, ISR shrinks, disk usage." },
        { kind: "callout", tone: "info", title: "Log vs queue", md: "A log keeps messages after consumption (replay, many independent groups, ordering per partition). A queue (RabbitMQ/SQS) deletes on ack and supports per-message routing and priorities. Offer both semantics only if needed (Pulsar does)." },
      ],
    },
  ],
  outcomes: { explain: ["Partitioned replicated logs", "ISR, high watermark and leader epochs", "Consumer groups and offsets", "Tiered storage and multi-tenant quotas"], implement: ["Failure handling flow", "Quota-based throttling"], gaps: ["Exactly-once transactions internals"] },
  exercises: [
    { level: "Design", prompt: "How do you guarantee an acknowledged message isn't lost?", solution: "Replicate each partition across zones (RF=3); ack only when the write is in the leader's log and replicated to at least min.insync.replicas in-sync followers; elect new leaders only from the ISR; use leader epochs to truncate divergent logs." },
    { level: "Design", prompt: "How do you stop one tenant from saturating brokers?", solution: "Enforce per-tenant byte-rate and request-rate quotas by throttling (delaying responses), limit partitions/storage, monitor per-tenant usage, and isolate very large tenants on dedicated cells." },
    { level: "Understand", prompt: "What does tiered storage change?", solution: "Older segments live in object storage instead of broker disks, so retention becomes cheap and nearly unlimited, brokers hold less data, and replacing or rebalancing brokers is much faster." },
  ],
  interview: [
    { q: "Design a Kafka-like system.", a: "Topics split into partitioned append-only logs on brokers, replicated with leader/followers and ISR, metadata and leader election via a Raft quorum, pull-based consumer groups with committed offsets, time/size retention and compaction, tiered storage, and quotas/ACLs for multi-tenancy.", bar: "Explains commit point (high watermark)." },
    { q: "Why pull-based consumers?", a: "Consumers control their pace and batch sizes, the broker stays simple and stateless per consumer, and slow consumers don't need broker-side buffering." },
    { q: "How is ordering guaranteed?", a: "Only within a partition: messages with the same key go to the same partition and are appended in order; consumers read sequentially." },
  ],
  references: [
    { title: "Apache Kafka docs: Design", url: "https://kafka.apache.org/documentation/#design" },
    { title: "KIP-405: Kafka Tiered Storage", url: "https://cwiki.apache.org/confluence/display/KAFKA/KIP-405%3A+Kafka+Tiered+Storage" },
  ],
};

const DIST_DB: DeepDive = {
  id: "sd-distributed-database",
  title: "Worked solution: distributed SQL database (Spanner/CockroachDB-like)",
  minutes: 40,
  goal: "Design a horizontally scalable, strongly consistent SQL database at a high level: range partitioning with automatic splits, Raft per range, MVCC with timestamps, distributed transactions (2PC over Raft groups), clock handling, and a distributed query layer.",
  prereqs: ["Raft", "Two-phase commit", "Clocks and ordering", "Isolation levels"],
  sections: [
    {
      heading: "Start here: SQL that scales out",
      blocks: [
        { kind: "prose", md: "Traditional SQL databases scale up (bigger machine) and shard manually. Distributed SQL databases (Spanner, CockroachDB, YugabyteDB, TiDB) give you **SQL + ACID transactions + strong consistency** while automatically spreading data across many nodes.\n\nThe layered design:\n1. **SQL layer**: parse, plan, execute queries; stateless nodes.\n2. **Transaction layer**: distributed ACID transactions with MVCC.\n3. **Distribution layer**: key space split into ranges, mapped to nodes.\n4. **Replication layer**: each range replicated with Raft.\n5. **Storage engine**: an LSM-tree KV store per node (RocksDB/Pebble).\n\n**Analogy.** A library whose catalogue is split alphabetically into sections (ranges), each section managed by a committee of three librarians who vote on every change (Raft). A loan involving books from two sections needs both committees to agree (distributed transaction)." },
      ],
    },
    {
      heading: "Distribution and replication",
      blocks: [
        { kind: "prose", md: "**Rows become key-value pairs**: key = /table/index/primary-key, value = columns. The ordered key space is cut into **ranges** (~512 MB). Ranges **split** automatically when large or hot and **merge** when small; a rebalancer moves replicas to even out load and respect placement rules (zones, regions).\n\n**Raft per range**: each range is a Raft group of 3 or 5 replicas across zones; the leader (often holding a lease to serve consistent reads locally) handles writes; a write commits when a majority persists it. Thousands of Raft groups per node, with heartbeats coalesced.\n\n**Locating data**: a meta range (itself replicated) maps key ranges to replicas; gateways cache it.\n\n**Locality**: place range leaders near the users who write them (geo-partitioning by region column), keeping cross-region latency off common paths." },
        { kind: "trace", caption: "A transfer transaction touching two ranges", steps: [
          "BEGIN; UPDATE accounts SET bal = bal − 100 WHERE id = 7; UPDATE accounts SET bal = bal + 100 WHERE id = 9842; COMMIT. Rows live in ranges R1 and R5.",
          "The gateway assigns a transaction timestamp (hybrid logical clock) and creates a transaction record in the range of the first key (R1).",
          "Writes are laid down as provisional 'intents' (MVCC versions marked uncommitted) in R1 and R5, each replicated through its Raft group.",
          "Commit: the transaction record flips to COMMITTED via Raft in R1 (the atomic commit point, like 2PC's decision log, but itself replicated so the coordinator can't be lost).",
          "Intents are resolved asynchronously into committed versions; readers encountering an intent check the transaction record to decide visibility.",
          "Conflicts (another transaction wrote the same key with a newer timestamp) cause one side to retry/restart at a higher timestamp, preserving serializable isolation.",
        ] },
      ],
    },
    {
      heading: "Time, isolation and queries",
      blocks: [
        { kind: "prose", md: "**MVCC**: every write is a new version at a timestamp; reads at timestamp T see the latest version ≤ T, without blocking writers. Old versions are garbage collected after a TTL (enabling time-travel queries until then).\n\n**Clocks**: transaction ordering needs timestamps that respect real time across nodes. **Spanner** uses TrueTime (GPS/atomic clocks with bounded uncertainty ε) and **commit wait** (wait out ε before acknowledging) for external consistency. **CockroachDB** uses hybrid logical clocks with a maximum clock offset; reads that see a value within the uncertainty window restart at a higher timestamp. Nodes with clock skew beyond the limit shut themselves down.\n\n**Isolation**: serializable by default (Spanner: strict serializable), with optional read committed in some systems. Follower reads / stale reads ('AS OF SYSTEM TIME −10s') for cheap, slightly stale queries from nearby replicas.\n\n**Distributed SQL execution**: the planner pushes filters and partial aggregations to the nodes holding the ranges (distributed scans), then merges; joins via lookup joins or distributed hash joins; secondary indexes are themselves ranges updated transactionally.\n\n**Schema changes online**: multi-step state machine (delete-only → write-only → backfill → public) so nodes on different schema versions stay correct (from Google's F1 paper)." },
        { kind: "callout", tone: "info", title: "Trade-offs to state", md: "Strong consistency and SQL at scale, paid for with write latency (Raft round trips, cross-region if replicas span regions), transaction retries under contention, and operational complexity. Hot single keys still bottleneck on one range leader." },
      ],
    },
  ],
  outcomes: { explain: ["Range partitioning with Raft per range", "Transaction records and intents", "MVCC and timestamp ordering", "TrueTime vs HLC"], implement: ["Geo-partitioning for locality", "Stale follower reads"], gaps: ["Storage engine (LSM) internals"] },
  exercises: [
    { level: "Design", prompt: "Why use many small Raft groups instead of one for the whole database?", solution: "A single group's leader would bottleneck all writes and hold all data; many range-sized groups spread leadership, storage and load across nodes and let ranges split, move and scale independently." },
    { level: "Understand", prompt: "How does a distributed SQL database avoid 2PC's blocking problem?", solution: "The coordinator's decision (transaction record) and participants' intents are stored in Raft-replicated ranges, so their state survives node failures and any node can resolve the transaction by reading the record." },
    { level: "Understand", prompt: "What does Spanner's commit wait achieve?", solution: "By waiting until TrueTime guarantees the commit timestamp is in the past on all clocks, any transaction that starts after the commit is acknowledged gets a later timestamp, giving external consistency (real-time order)." },
  ],
  interview: [
    { q: "How does a database like CockroachDB scale writes while staying consistent?", a: "It splits the key space into ranges, each replicated by its own Raft group with leaders spread across nodes; transactions across ranges use replicated transaction records and MVCC intents with timestamp ordering for serializability.", bar: "Mentions per-range Raft and MVCC." },
    { q: "Why do distributed databases care so much about clocks?", a: "Timestamps order transactions and determine visibility; clock skew can violate real-time ordering, so they bound uncertainty (TrueTime) or use hybrid logical clocks with max offset and read restarts." },
    { q: "What causes transaction retries?", a: "Conflicting writes or reads that encounter newer or uncertain versions force a transaction to restart at a higher timestamp to maintain serializability; clients should retry such errors." },
  ],
  references: [
    { title: "Google: Spanner, Google's globally distributed database", url: "https://research.google/pubs/spanner-googles-globally-distributed-database-2/" },
    { title: "CockroachDB docs: Architecture overview", url: "https://docs.cockroachlabs.com/docs/stable/architecture/overview" },
  ],
};

const FLASH_SALE: DeepDive = {
  id: "sd-flash-sale",
  title: "Worked solution: flash sale (100k units, 10M users)",
  minutes: 36,
  goal: "Sell a fixed stock at a fixed time to millions of users without overselling or melting down: waiting room and admission, a Redis atomic stock gate, asynchronous order creation via a queue, payment windows, bot defence and reconciliation.",
  prereqs: ["Ticket booking", "Distributed counters", "Redis Lua scripting"],
  sections: [
    {
      heading: "Start here: a stampede at 12:00:00",
      blocks: [
        { kind: "prose", md: "10 million people press 'Buy' within seconds for 100,000 phones. 99% will be disappointed no matter what, so the goal is: **never oversell**, **decide quickly and fairly** who gets a unit, and **don't let the stampede take down the rest of the site**.\n\nKey insight: most requests should be rejected cheaply as early as possible. Only ~100k purchases need the expensive path (order, payment).\n\n**Analogy.** A concert with 100k tickets at a stadium gate: tokens are handed out at the outer gate; only token holders reach the counters; once tokens run out, a sign says 'sold out' and everyone else goes home without queueing at the counter." },
      ],
    },
    {
      heading: "The funnel",
      blocks: [
        { kind: "trace", caption: "From 10M clicks to 100k orders", steps: [
          "Before the sale: product page and countdown are static, served from the CDN. Users must be logged in and pre-registered (filters bots, lets you pre-scale and estimate demand).",
          "At 12:00:00, 'Buy' requests hit the edge: per-user and per-IP rate limits, bot checks (device fingerprint, CAPTCHA/proof-of-work for suspicious clients). Optional virtual waiting room admitting N users/second.",
          "Admitted requests reach the stock gate: a Redis Lua script atomically checks the user hasn't bought already and stock > 0, then decrements stock and records the user. ~100k succeed; the rest get 'sold out' in milliseconds.",
          "Winners get a purchase token and an order-creation message is put on Kafka (orderId, userId, sku). The user sees 'You got it! Complete payment in 10 minutes'.",
          "Order workers consume at a steady rate, create orders in the database (idempotent by orderId), and the user pays within the window.",
          "Unpaid after 10 minutes: order cancelled, stock returned to the Redis gate (and possibly released to a waitlist).",
        ] },
        { kind: "code", caption: "Atomic stock gate (Redis Lua)", code: `-- KEYS[1] = stock key, KEYS[2] = buyers set; ARGV[1] = userId
if redis.call('SISMEMBER', KEYS[2], ARGV[1]) == 1 then return -1 end   -- one per user
local stock = tonumber(redis.call('GET', KEYS[1]) or '0')
if stock <= 0 then return 0 end                                       -- sold out
redis.call('DECR', KEYS[1])
redis.call('SADD', KEYS[2], ARGV[1])
return 1                                                              -- winner
-- Hot single key? Split stock into N buckets (stock:{sku}:0..N-1) on different shards
-- and try a random bucket, falling back to others when empty.` },
      ],
    },
    {
      heading: "Correctness and protecting everything else",
      blocks: [
        { kind: "prose", md: "- **Source of truth**: the Redis gate is fast but can fail. Persist each win (Kafka message, AOF on the Redis replica) and reconcile: total orders + returned stock must equal initial stock. The database order table enforces uniqueness (user, sale) and the final count with a conditional decrement if you want belt-and-braces.\n- **Redis failure mid-sale**: fail closed (pause the sale) rather than risk overselling; a replica with AOF `everysec` might lose the last second of decrements, so reconcile against Kafka records of winners.\n- **Isolation**: run the sale path on separate infrastructure (own gateway routes, own services, own Redis), so the rest of the site keeps working. Degrade non-essential features during the sale.\n- **Payments**: idempotency keys; payment provider capacity planned (100k payments in minutes); handle failures by returning stock.\n- **Fairness**: first-come via the atomic gate, or a lottery among everyone who clicked in the first N seconds (fairer against bots and network latency).\n- **Pre-scaling and testing**: load test at 2–3× expected peak; warm caches and connections; set autoscaling minimums before the event." },
        { kind: "callout", tone: "success", title: "The principle", md: "Turn a write-heavy stampede into a cheap read-mostly problem: reject early at the edge, decide winners with one atomic in-memory operation, and process the small number of winners asynchronously at a controlled pace." },
      ],
    },
  ],
  outcomes: { explain: ["Early rejection funnel", "Atomic stock gate", "Asynchronous order creation", "Reconciliation and fail-closed"], implement: ["Redis Lua gate with per-user limit", "Bucketed stock keys"], gaps: ["Payment provider capacity planning"] },
  exercises: [
    { level: "Design", prompt: "Why decrement stock in Redis instead of the database?", solution: "A single database row receiving millions of conditional updates per second would serialize on its lock and collapse; an in-memory atomic Lua script handles hundreds of thousands of operations per second, and the database only processes the ~100k winners asynchronously." },
    { level: "Design", prompt: "How do you guarantee no overselling if Redis crashes?", solution: "Persist every win durably (Kafka record) before telling the user; on Redis failure, pause the sale and rebuild remaining stock from initial stock minus recorded winners plus released stock; enforce a final conditional check in the database." },
    { level: "Design", prompt: "How do you keep bots from buying everything?", solution: "Require pre-registration and logged-in accounts with history, per-account/device/IP limits, device fingerprinting, CAPTCHAs or proof-of-work for suspicious traffic, one unit per user enforced atomically, and possibly a lottery instead of pure speed." },
  ],
  interview: [
    { q: "Design a flash sale system.", a: "Static CDN pages and pre-registration; edge rate limits, bot defence and a waiting room; an atomic Redis Lua stock gate with per-user limits; winners enqueued to Kafka for asynchronous order creation and a payment window; stock returned on timeout; isolation from the main site; reconciliation.", bar: "Rejects early and never oversells." },
    { q: "How do you handle a hot stock key?", a: "Split stock into multiple bucket keys across shards and pick randomly, or allocate stock to gateway nodes in batches." },
    { q: "What happens to unpaid reservations?", a: "They expire after a payment window; the order is cancelled and stock is returned to the gate or offered to a waitlist." },
  ],
  references: [
    { title: "Redis docs: Scripting with Lua", url: "https://redis.io/docs/latest/develop/interact/programmability/eval-intro/" },
    { title: "AWS: Virtual waiting room on AWS", url: "https://aws.amazon.com/solutions/implementations/virtual-waiting-room-on-aws/" },
  ],
};

const DATING: DeepDive = {
  id: "sd-dating-app",
  title: "Worked solution: dating app (Tinder-like)",
  minutes: 34,
  goal: "Design profiles and photos, a location-based recommendation deck with filters and ranking, high-volume swipe storage, mutual match detection, chat after match, and privacy and safety concerns.",
  prereqs: ["Geospatial indexing", "Chat application", "Instagram"],
  sections: [
    {
      heading: "Start here: deck, swipe, match, chat",
      blocks: [
        { kind: "prose", md: "The core loop: show me a **deck** of nearby people who fit my preferences → I **swipe** left/right → if both swiped right, it's a **match** → we can **chat**.\n\nHard parts: generating good decks fast (geo + preferences + ranking + not showing people I've already seen), storing billions of swipes, detecting mutual likes instantly, and protecting user privacy (exact location must never leak).\n\n**Analogy.** A matchmaker with a card file sorted by neighbourhood: for each visitor, they pull cards from nearby boxes that match the visitor's wishes, skip cards already shown, and ring a bell when two people pick each other.\n\nScale: 50M DAU, ~100 swipes/user/day → 5B swipes/day (~60k/s avg); deck requests ~10k/s." },
      ],
    },
    {
      heading: "Deck generation",
      blocks: [
        { kind: "trace", caption: "Building Priya's deck", steps: [
          "Candidate retrieval: query a geo index (Elasticsearch geo_point or an H3-cell index) for active users within her distance setting, filtered by her preferences (age, gender) and *their* preferences including her (two-sided filter).",
          "Exclude people she already swiped (a per-user 'seen' set: Bloom filter or recent swipes cache) and blocked/reported users.",
          "Rank: ML model predicting mutual-like probability (attractiveness/engagement signals, recency of activity, compatibility, distance), plus boosts (paid features) and fairness constraints so popular profiles don't dominate everyone's decks.",
          "Return a batch of ~50 profiles (ids + photo CDN URLs + approximate distance); prefetch the next batch in the background.",
          "Decks for active users can be precomputed periodically and refreshed incrementally when location changes significantly.",
        ] },
        { kind: "prose", md: "**Location updates**: update the geo index when the user moves more than a threshold (e.g. 1 km) or opens the app, not continuously. **Privacy**: store precise location server-side only; show rounded distances ('3 km away'), add noise and never return coordinates, to prevent trilateration attacks." },
      ],
    },
    {
      heading: "Swipes, matches and chat",
      blocks: [
        { kind: "prose", md: "**Swipe storage**: write-heavy and keyed by user: Cassandra/DynamoDB table `swipes(swiper_id, swipee_id, direction, ts)` partitioned by swiper_id. Writes acknowledged quickly; events also go to Kafka for ranking models.\n\n**Match detection**: on a right swipe A→B, check whether B already right-swiped A: a point lookup `swipes(swiper=B, swipee=A)` (or a Redis set of 'likes received' per user for speed). If yes, create a match atomically (idempotent match id = sorted pair of ids) and notify both via push/WebSocket. Race where both swipe right at the same instant: both checks may miss; resolve with a conditional insert of the match keyed by the pair, or a periodic reconciler, so exactly one match exists.\n\n**Chat**: only between matched users (authorisation check on match existence); reuse the chat design (WebSocket gateways, message store partitioned by match/conversation id). Unmatch removes chat access and hides history.\n\n**Photos**: upload via presigned URLs, processed into sizes, moderated (nudity/violence models plus human review), served from CDN.\n\n**Safety**: report/block flows, rate limits on swipes/messages to catch spam bots, verification (selfie liveness), abuse detection on messages, data deletion on account removal." },
        { kind: "callout", tone: "success", title: "Trade-offs to mention", md: "Precomputed decks (fast, may be stale) vs on-demand (fresh, costly); exact seen-sets vs Bloom filters (memory vs occasional repeats or skips); ranking for engagement vs fairness for less popular profiles." },
      ],
    },
  ],
  outcomes: { explain: ["Two-sided geo + preference retrieval", "Seen filtering and ranking", "Mutual match detection and races", "Location privacy"], implement: ["Swipe table partitioned by swiper", "Idempotent match creation by sorted pair id"], gaps: ["Recommendation model details"] },
  exercises: [
    { level: "Design", prompt: "How do you detect a match when both users swipe right at the same time?", solution: "Each right swipe writes the swipe, then checks for the reverse like; to handle the race, create the match with a conditional insert keyed by the sorted pair of user ids (idempotent), triggered by whichever check sees both likes, plus a reconciler scanning recent mutual likes without a match." },
    { level: "Design", prompt: "How do you avoid showing profiles a user already swiped?", solution: "Maintain a per-user seen set (recent swipes in Redis, older ones summarised in a Bloom filter) and filter candidates against it during deck generation." },
    { level: "Understand", prompt: "Why round distances shown to users?", solution: "Exact distances from multiple fake locations allow trilateration of a user's precise position; rounding, noise and server-side-only coordinates protect privacy." },
  ],
  interview: [
    { q: "How would you generate the swipe deck?", a: "Geo index query for nearby active users with two-sided preference filters, exclude seen and blocked users, rank with a model plus fairness/boosts, return batches with prefetching; precompute for active users.", bar: "Mentions two-sided filtering and seen filtering." },
    { q: "How do you store billions of swipes?", a: "In a write-optimised, partitioned store (Cassandra/DynamoDB) keyed by swiper id with swipee as clustering key, with events streamed to Kafka for analytics and ranking." },
    { q: "What privacy risks are specific to dating apps?", a: "Location leakage via precise distances, exposure of sensitive attributes, harassment; mitigate with rounded/noised distances, strict access control, blocking/reporting and safety tooling." },
  ],
  references: [
    { title: "Tinder Engineering: Geosharded recommendations", url: "https://medium.com/tinder/geosharded-recommendations-part-1-sharding-approach-d5d54e0ec77a" },
    { title: "Elasticsearch docs: Geo queries", url: "https://www.elastic.co/docs/reference/query-languages/query-dsl/geo-queries" },
  ],
};

export const SD_ADV_DIVES_3: DeepDive[] = [MR_ECOM, MESSAGING, DIST_DB, FLASH_SALE, DATING];
