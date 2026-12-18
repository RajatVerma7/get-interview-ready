/**
 * Extra HLD topics added after reviewing the Dhruv Tech Bytes HLD roadmap
 * (https://dhruvtechbytes.com/roadmaps/hld). Content below is original;
 * the course's own notes, recordings and simulators are linked, not copied.
 */
import { lesson, type ItemDef, type Resource } from "./schema.ts";

export const DHRUV_LINKS: Resource[] = [
  { title: "Dhruv Tech Bytes — HLD roadmap", url: "https://dhruvtechbytes.com/roadmaps/hld", note: "8-week HLD roadmap (16 classes + bonus)" },
  { title: "Dhruv Tech Bytes — HLD course page", url: "https://dhruvtechbytes.com/hld" },
  { title: "Dhruv Tech Bytes — Class simulators", url: "https://dhruvtechbytes.com/visualize", note: "Interactive simulators; some free, others for cohort students" },
  { title: "Dhruv Tech Bytes — Class hub (notes & recordings)", url: "https://dhruvtechbytes.com/hub", note: "For enrolled students" },
];

export const DHRUV_RESOURCE: ItemDef = {
  id: "res-dhruv-hld-roadmap",
  title: "Dhruv Tech Bytes HLD Roadmap",
  kind: "resource",
  level: "Beginner",
  week: 1,
  body: {
    type: "resource",
    data: {
      url: "https://dhruvtechbytes.com/roadmaps/hld",
      description: "An external 8-week HLD roadmap (foundations → databases → caching → messaging → distributed transactions → large-scale designs, plus a bonus dating-app class). Use it as a cross-check for the HLD and System Design tracks; its simulators are useful for visualising concepts.",
      howToUse: ["Skim the roadmap and compare it with this app's HLD phases — every topic it covers has a lesson here.", "Try the free simulators for load balancing, caching and replication alongside the matching lessons.", "Log time spent here and mark Completed when you have cross-checked every week."],
    },
  },
};

export const HLD_EXTRA_FUNDAMENTALS: ItemDef[] = [
  lesson("hld-design-framework", "Requirements, estimation & bottlenecks framework", "Beginner", 1,
    "A repeatable interview flow: clarify requirements → estimate scale → define APIs and data model → draw the high-level design → find and fix bottlenecks.",
    ["Split functional vs non-functional requirements; pick the 2–3 NFRs that drive the design (latency, availability, consistency).",
      "Back-of-the-envelope: DAU × actions/day ÷ 86,400 ≈ average QPS; peak ≈ 2–10× average; storage = items/day × size × retention × replication.",
      "Data model follows access patterns — list the top queries before choosing tables or keys.",
      "Bottleneck hunt: single points of failure, hot keys/partitions, fan-out, synchronous chains, and the database write path."],
    ["Estimate QPS and yearly storage for 50M DAU posting 2 items/day at 1 KB each.", "Which non-functional requirement drives the design of a payment system vs a news feed?"]),
  lesson("hld-realtime-options", "Real-time communication: polling, long polling, SSE, WebSockets", "Intermediate", 2,
    "Ways to push fresh data to clients, from simplest to most capable, each with different cost and infrastructure needs.",
    ["Short polling: simple, wasteful, latency = poll interval.",
      "Long polling: server holds the request until data or timeout — works everywhere, one request per message.",
      "Server-Sent Events: one-way server → client stream over HTTP, auto-reconnect, great for feeds/notifications.",
      "WebSockets: full duplex, best for chat/collaboration; needs connection registry, sticky routing and heartbeat handling."],
    ["Which option for a live cricket score page? For a multiplayer game?", "How do proxies and load balancers affect long-lived connections?"]),
];

export const HLD_EXTRA_DATABASES: ItemDef[] = [
  lesson("hld-nosql-models", "NoSQL data models & choosing a database", "Intermediate", 3,
    "Key-value, document, wide-column, graph, search and time-series stores each optimise for different access patterns.",
    ["Key-value (Redis, DynamoDB): lookups by key; design composite keys for range access.",
      "Document (MongoDB): aggregate-shaped data read together; avoid unbounded arrays.",
      "Wide-column (Cassandra, Bigtable): huge write throughput, query-first table design, partition + clustering keys.",
      "Graph (Neo4j) for multi-hop relationships; search (Elasticsearch) for full text; time-series (InfluxDB/Timescale) for metrics.",
      "Decision checklist: access patterns, consistency needs, scale, query flexibility, operational maturity of the team."],
    ["Pick stores for: user profiles, chat messages, product search, fraud graph, metrics.", "Why do Cassandra tables get designed per query?"]),
  lesson("hld-index-types", "Index types & access patterns", "Intermediate", 3,
    "Match the index to how data is read: point lookups, ranges, prefixes, text, geo or multi-dimensional queries.",
    ["Hash index: O(1) equality, no ranges.", "B+ tree: equality + range + ordering; composite keys follow leftmost prefix.",
      "LSM tree: write-optimised storage with SSTables, bloom filters and compaction.",
      "Inverted index for text search; geospatial (geohash, R-tree, S2) for proximity; bitmap indexes for low-cardinality analytics.",
      "Secondary indexes in sharded stores are local (scatter-gather reads) or global (async, eventually consistent)."],
    ["Which index answers 'restaurants within 2 km sorted by rating'?", "Local vs global secondary index in a sharded DB — trade-offs?"]),
  lesson("hld-concurrency-control", "Concurrency control & locking", "Advanced", 4,
    "Preventing lost updates and double allocation when many requests touch the same rows.",
    ["Pessimistic: `SELECT ... FOR UPDATE` / row locks — simple, serialises contention, watch for deadlocks.",
      "Optimistic: version column + conditional `UPDATE ... WHERE version = ?` — retries on conflict, great when conflicts are rare.",
      "Atomic conditional updates (`UPDATE seats SET status='HELD' WHERE status='FREE'`) avoid explicit locks.",
      "Distributed locks only when the resource is outside one database; always with TTLs and fencing tokens.",
      "Choose by contention level: hot rows (flash sales) need queueing or sharded counters, not just locks."],
    ["Optimistic or pessimistic locking for seat booking at a blockbuster premiere?", "How does a conditional UPDATE prevent double booking without a lock?"]),
];

export const HLD_EXTRA_MICROSERVICES: ItemDef[] = [
  lesson("hld-microservices-migration", "Decomposition & monolith-to-microservices migration", "Advanced", 6,
    "Splitting a system by business capability and migrating incrementally without a big-bang rewrite.",
    ["Find seams with domain-driven design: bounded contexts, aggregates, and which data changes together.",
      "Strangler fig: route a slice of traffic to the new service behind a gateway, expand gradually, retire the old path.",
      "Data migration: dual writes are risky — prefer CDC from the monolith DB, backfill, then switch reads, then writes.",
      "Avoid a distributed monolith: synchronous call chains and shared databases recreate coupling with worse failure modes."],
    ["Plan the extraction of 'payments' from an e-commerce monolith step by step.", "What signals show you have built a distributed monolith?"]),
];

export const HLD_EXTRA_SPECIALIZED: ItemDef[] = [
  lesson("hld-search-internals", "Search engine internals", "Advanced", 10,
    "How full-text search works: tokenisation, inverted indexes, ranking and distributed query execution.",
    ["Analysis pipeline: tokenise, lowercase, stem, remove stop words; store term → posting list (doc ids, positions).",
      "Ranking with TF-IDF/BM25 plus business signals; top-k via heaps over posting lists.",
      "Sharded index: query fans out to shards, merges top-k; replicas for read throughput.",
      "Near-real-time indexing: segments + refresh interval; sync from the DB with CDC."],
    ["Why is a SQL LIKE '%term%' query not a search engine?", "How do you keep Elasticsearch in sync with Postgres?"]),
  lesson("hld-distributed-counters", "Distributed counters", "Advanced", 10,
    "Counting at high write rates (likes, views, stock) without a single hot row.",
    ["Sharded counters: N sub-counters, increment a random shard, sum on read (or cache the sum).",
      "Buffer increments in memory/Redis and flush in batches to the DB.",
      "Approximate counts (HyperLogLog for uniques, count-min sketch for frequencies) when exactness isn't required.",
      "Exact counters that gate correctness (inventory) need atomic decrements per shard with rebalancing."],
    ["Design a view counter for a video with 1M views/minute.", "How do you decrement inventory across sharded counters without overselling?"]),
  lesson("hld-geospatial", "Location databases & geospatial indexing", "Advanced", 10,
    "Finding nearby things fast: geohash, quadtrees, S2/H3 cells and geo-enabled databases.",
    ["Geohash: interleaved lat/lng bits as a string prefix; query the cell + 8 neighbours.",
      "Quadtree: adaptive cells — dense cities split deeper; good for in-memory indexes.",
      "S2 / H3: hierarchical cells on a sphere with uniform-ish areas; used by Google and Uber.",
      "Stores: Redis GEO (geohash in sorted sets), PostGIS (R-tree/GiST), Elasticsearch geo queries.",
      "Moving objects (drivers) need frequent cheap updates — keep them in memory, sharded by cell."],
    ["Geohash vs quadtree for drivers that update every 4 seconds?", "Why query neighbouring cells, not just the user's cell?"]),
];

export const DS_EXTRA: ItemDef[] = [
  lesson("ds-cqrs", "CQRS & event sourcing", "Advanced", 9,
    "Separate the write model (commands) from read models (queries); optionally store state as an append-only event log.",
    ["Write side validates commands and emits events; read side builds denormalised views per query.",
      "Read models are eventually consistent — design UX and APIs for that lag.",
      "Event sourcing gives full audit history and replay, at the cost of schema evolution and snapshotting complexity.",
      "Use where reads and writes have very different shapes/scale (order history, ledgers) — not for simple CRUD."],
    ["Design CQRS for an order system: which events, which read models?", "What problems does event sourcing introduce?"]),
];
