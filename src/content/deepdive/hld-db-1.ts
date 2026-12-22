import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   HLD DATABASES (part 1) — SQL vs NoSQL, Indexing, B-trees,
                            Index types, Query optimization
   ════════════════════════════════════════════════════════════════════ */

const SQL_NOSQL: DeepDive = {
  id: "hld-sql-nosql",
  title: "SQL vs NoSQL: choosing a database for real reasons",
  minutes: 25,
  goal: "Pick between a relational database and the main NoSQL families by looking at access patterns, consistency needs and scale, and defend the choice in an interview without buzzwords.",
  prereqs: ["Basic SQL (SELECT, JOIN, WHERE)", "Client-server basics"],
  sections: [
    {
      heading: "Start here: what's the actual difference?",
      blocks: [
        { kind: "prose", md: "A **relational (SQL) database** stores data in tables with a fixed schema and lets you ask *any* question later using joins: Postgres, MySQL, Oracle.\n\nA **NoSQL database** is a family name for everything else. Each one gives up some relational features (joins, flexible queries, multi-row transactions) to get something else: easier horizontal scaling, a flexible document shape, or extreme write speed.\n\n**Analogy.** A SQL database is a library with a catalogue: books are shelved by strict rules, and the librarian can find *any* combination you ask for (\"all books by Indian authors after 1990 about trains\"). A key-value store is a coat-check counter: hand over a ticket, get your coat back instantly, but you can't ask \"show me all blue coats\"." },
        { kind: "callout", tone: "info", title: "The one-line rule", md: "Start with **Postgres** unless you can name the specific access pattern or scale problem it can't handle. \"NoSQL scales better\" is not a reason by itself; a single Postgres box handles tens of thousands of simple queries per second." },
      ],
    },
    {
      heading: "The four NoSQL families, with real uses",
      blocks: [
        { kind: "prose", md: "| Family | Model | Good at | Examples | Real use |\n|---|---|---|---|---|\n| Key-value | `key → blob` | O(1) get/put, caching, sessions | Redis, DynamoDB (also document) | Session store, carts, rate-limit counters |\n| Document | `key → JSON doc` | Whole-object reads, flexible fields | MongoDB, Couchbase, Firestore | Product catalogue where each category has different attributes |\n| Wide-column | `partition key → sorted rows` | Huge write volume, time-ordered data | Cassandra, ScyllaDB, HBase, Bigtable | Chat messages, IoT readings, activity feeds |\n| Graph | nodes + edges | Multi-hop relationship queries | Neo4j, Neptune | Fraud rings, \"friends of friends\", recommendations |\n\nThere are also specialised stores you'll mention in HLD: **search engines** (Elasticsearch, for full-text), **time-series** (TimescaleDB, InfluxDB), **blob stores** (S3, for files) and **OLAP warehouses** (BigQuery, ClickHouse, for analytics)." },
      ],
    },
    {
      heading: "How to decide: five questions",
      blocks: [
        { kind: "prose", md: "1. **Do I know my queries up front?** NoSQL (especially Cassandra/DynamoDB) makes you design tables *per query*. If product managers will invent new filters next month, relational wins.\n2. **Do I need multi-row transactions?** Money moving between accounts, stock reservations, bookings → relational (or a NoSQL with real transactions, used carefully).\n3. **What's the write volume and data size?** Billions of rows growing fast with simple key lookups (messages, events, metrics) → wide-column or key-value scale out more easily.\n4. **How varied is the shape?** Wildly different attributes per item → document store, or Postgres `jsonb` (often enough).\n5. **Are relationships the query?** \"Accounts within 3 hops sharing a device\" → graph database." },
        { kind: "trace", caption: "Worked example: picking stores for a food-delivery app", steps: [
          "Orders, payments, restaurant menus with prices → **Postgres**: transactions, joins for reports, strong consistency.",
          "Driver live locations, updated every 4 seconds → **Redis** (GEO commands) with a short TTL: in-memory, overwritten constantly, losing a point is fine.",
          "Order status events and chat between rider and customer → **Cassandra** partitioned by `order_id`: high write rate, always read by order, time-ordered.",
          "Restaurant and dish search with typo tolerance → **Elasticsearch**, fed from Postgres by change-data-capture.",
          "Menu photos → **S3** + CDN; the database only stores the URL.",
          "This is **polyglot persistence**: each store does the one job it's good at, and Postgres stays the source of truth.",
        ] },
      ],
    },
    {
      heading: "Common myths and traps",
      blocks: [
        { kind: "callout", tone: "warn", title: "Myth: NoSQL means no schema", md: "The schema still exists, it just lives in your application code instead of the database. Old documents with old shapes stay around forever, so every reader must handle every version. Add a `schemaVersion` field and migrate lazily." },
        { kind: "callout", tone: "warn", title: "Myth: SQL can't scale", md: "Read replicas, partitioning, caching and sharding (Vitess for MySQL, Citus for Postgres) take relational systems very far. Instagram, Shopify and GitHub run on sharded MySQL/Postgres." },
        { kind: "callout", tone: "danger", title: "Trap: joining in the application", md: "Teams pick a document store, then need relationships and write loops that fetch user → orders → items one by one (N+1 network calls). If your data is relational, store it relationally." },
      ],
    },
  ],
  outcomes: {
    explain: ["The trade-off each NoSQL family makes", "Why access patterns decide the choice", "What polyglot persistence is"],
    implement: ["Pick a store per data type in a design and justify it", "Model flexible attributes with Postgres jsonb"],
    gaps: ["Specific NoSQL data modelling is covered in 'NoSQL data models'", "Consistency trade-offs are in 'Eventual consistency' and CAP"],
  },
  exercises: [
    { level: "Understand", prompt: "A teammate says \"we'll use MongoDB because it's faster than Postgres.\" What questions do you ask before agreeing?", solution: "Faster at what? Ask what the main queries are (by id? by many filters? aggregations?), whether multi-document transactions are needed, the expected data size and write rate, and whether the data is relational. Speed depends on matching the model to the access pattern, not on the brand." },
    { level: "Design", prompt: "Choose storage for a URL shortener: create short links, redirect by short code (very hot), and show the owner a list of their links with click counts.", hint: "Separate the hot path from the dashboard.", solution: "Redirects are a pure key lookup → key-value store (DynamoDB/Redis cache in front of a durable store). Link ownership and listing by user fit Postgres (index on user_id). Click counts are high-volume increments → aggregate in Redis or a stream and periodically write totals, rather than updating a row per click." },
    { level: "Design", prompt: "An e-commerce catalogue has laptops (RAM, CPU), shirts (size, colour) and books (author, ISBN). Model it without creating 200 columns.", solution: "Postgres table `products(id, category, name, price, attributes jsonb)` with a GIN index on attributes for filtering, plus typed columns for fields every product has. Alternatively a document store keyed by product id. Avoid the EAV (entity-attribute-value) table pattern, which makes queries painful." },
  ],
  interview: [
    { q: "When would you choose Cassandra over Postgres?", a: "When writes are huge and continuous (millions per second across nodes), data is naturally partitioned by a key such as user or device, queries are known up front and always include that key, and you can accept eventual consistency or tunable quorum. Examples: messages, IoT telemetry, activity logs.", bar: "Mentions access-pattern-first modelling and losing joins/ad-hoc queries." },
    { q: "Can a NoSQL database give ACID transactions?", a: "Some do, within limits: MongoDB has multi-document transactions, DynamoDB has TransactWriteItems (up to 100 items), and FoundationDB/Spanner are fully transactional. They cost latency and throughput, so designs still try to keep each transaction inside one partition or document." },
    { q: "What is polyglot persistence and what does it cost?", a: "Using different databases for different data (Postgres for orders, Redis for sessions, Elasticsearch for search). The cost is operating several systems and keeping them in sync, usually with change-data-capture or events, which introduces lag and failure modes you must design for." },
  ],
  references: [
    { title: "Designing Data-Intensive Applications, ch. 2 (Data models)", url: "https://dataintensive.net/", note: "Kleppmann's comparison of relational, document and graph models" },
    { title: "PostgreSQL docs: JSON types", url: "https://www.postgresql.org/docs/current/datatype-json.html" },
  ],
};

const INDEXING: DeepDive = {
  id: "hld-indexing",
  title: "Indexing: making queries fast without killing writes",
  minutes: 28,
  goal: "Know what an index physically is, design composite and covering indexes for real queries using the leftmost-prefix rule, and recognise when an index hurts more than it helps.",
  prereqs: ["SQL basics", "Big-O intuition (scan vs lookup)"],
  sections: [
    {
      heading: "Start here: what is an index?",
      blocks: [
        { kind: "prose", md: "Without an index, finding `WHERE email = 'a@b.com'` in a 50-million-row table means reading **every row** (a full table scan). An **index** is a separate, sorted copy of one or more columns, with a pointer back to each row, so the database can jump straight to the match.\n\n**Analogy.** The index at the back of a textbook. To find \"photosynthesis\" you don't read 600 pages; you look it up alphabetically and get page 214. But every time the author adds a page, the index must be updated too. That's the write cost." },
        { kind: "trace", caption: "What happens with and without an index (50M users)", steps: [
          "No index: read ~50M rows from disk, compare each email. Seconds, and heavy I/O for everyone else.",
          "B-tree index on email: walk ~4 tree levels (root → branch → leaf), find the pointer, fetch 1 row. About a millisecond.",
          "Cost: every INSERT now also inserts into the index; every UPDATE of email moves an index entry; the index takes disk and RAM.",
        ] },
      ],
    },
    {
      heading: "Composite indexes and the leftmost-prefix rule",
      blocks: [
        { kind: "prose", md: "A composite index on `(user_id, created_at)` is sorted by `user_id` first, then by `created_at` **within** each user, like a phone book sorted by surname then first name.\n\n- `WHERE user_id = 7` → uses the index (leftmost column).\n- `WHERE user_id = 7 ORDER BY created_at DESC LIMIT 20` → perfect: jump to user 7, read the last 20 entries already in order. No sort.\n- `WHERE created_at > now() - interval '1 day'` alone → can't use it efficiently, just as a phone book sorted by surname can't find \"everyone named Priya\".\n\n**Rule of thumb for column order:** equality filters first, then range or sort columns." },
        { kind: "code", caption: "Designing the index for a feed query", code: `-- The query (runs 5,000 times/second):
SELECT id, title, created_at
FROM posts
WHERE author_id = $1 AND status = 'PUBLISHED'
ORDER BY created_at DESC
LIMIT 20;

-- Good: equality columns first, then the sort column.
CREATE INDEX idx_posts_author_status_created
  ON posts (author_id, status, created_at DESC);

-- Even better for this query: a covering index, so the table is never touched.
CREATE INDEX idx_posts_feed_covering
  ON posts (author_id, status, created_at DESC) INCLUDE (title);

-- Or a partial index if most rows are drafts/deleted:
CREATE INDEX idx_posts_published
  ON posts (author_id, created_at DESC) WHERE status = 'PUBLISHED';` },
        { kind: "callout", tone: "success", title: "Covering index", md: "If every column the query needs is inside the index, the database answers from the index alone (an **index-only scan**) and skips the random reads into the table. That's often a 2 to 10 times speed-up for hot queries." },
      ],
    },
    {
      heading: "When indexes don't help, or hurt",
      blocks: [
        { kind: "prose", md: "- **Low selectivity.** An index on `gender` or `is_active` (2 values) rarely helps: half the table matches, so a scan is cheaper than millions of pointer lookups. The planner will ignore it.\n- **Functions on the column.** `WHERE LOWER(email) = ?` can't use an index on `email`. Create an expression index `ON users (LOWER(email))`.\n- **Leading wildcard.** `LIKE '%son'` can't use a B-tree. Use a trigram (GIN) index or a search engine.\n- **Type mismatch.** Comparing a `varchar` column to a number can force a cast on every row.\n- **Too many indexes.** A table with 12 indexes does 13 writes per insert. Write-heavy tables (events, logs) should have very few.\n- **Unused indexes.** Postgres `pg_stat_user_indexes.idx_scan = 0` finds indexes nobody uses: drop them." },
        { kind: "callout", tone: "warn", title: "Building an index on a live table", md: "A plain `CREATE INDEX` locks out writes while it builds, which can take minutes on a big table. In Postgres use `CREATE INDEX CONCURRENTLY`; in MySQL use online DDL or a tool like gh-ost." },
      ],
    },
    {
      heading: "In a Spring Boot app",
      blocks: [
        { kind: "code", caption: "Declare indexes next to the entity (and still manage them through migrations)", code: `@Entity
@Table(name = "orders", indexes = {
    @Index(name = "idx_orders_customer_created", columnList = "customer_id, created_at DESC"),
    @Index(name = "idx_orders_status", columnList = "status")   // only if status is selective!
})
public class Order { ... }

// Repository method this index serves:
List<Order> findTop20ByCustomerIdOrderByCreatedAtDesc(long customerId);

// In production, create indexes with Flyway/Liquibase migrations:
// V12__orders_customer_idx.sql
// CREATE INDEX CONCURRENTLY idx_orders_customer_created ON orders (customer_id, created_at DESC);` },
      ],
    },
  ],
  outcomes: {
    explain: ["What an index is and its write cost", "The leftmost-prefix rule", "Covering and partial indexes"],
    implement: ["Design a composite index for a given query", "Spot queries that can't use an index"],
    gaps: ["How the B-tree works inside is in 'B-tree and B+ tree'", "Hash, GIN, GiST and others are in 'Index types'", "Reading EXPLAIN plans is in 'Query optimization'"],
  },
  exercises: [
    { level: "Implement", prompt: "Design one index for: `SELECT * FROM orders WHERE customer_id = ? AND status = 'PENDING' ORDER BY created_at`.", solution: "`CREATE INDEX ON orders (customer_id, status, created_at)`. Both equality columns come first so the database jumps to one (customer, status) group, which is already sorted by created_at, so no extra sort step is needed." },
    { level: "Debug", prompt: "You have an index on `users(email)` but `SELECT * FROM users WHERE LOWER(email) = 'x@y.com'` does a full scan. Why, and two fixes?", solution: "Applying LOWER() to the column means the stored sorted values don't match what's compared, so the index can't be used. Fix 1: an expression index `CREATE INDEX ON users (LOWER(email))`. Fix 2: store emails already lower-cased (or use the citext type) and query the plain column." },
    { level: "Optimize", prompt: "An events table gets 20,000 inserts/second and has 9 indexes. Inserts are slowing down. What do you do?", solution: "Check index usage stats and drop unused or duplicate indexes (an index on (a) is redundant if (a, b) exists). Move analytical queries to a replica or warehouse so their indexes aren't needed on the primary. Consider partitioning by time so indexes per partition stay small, and batch inserts." },
  ],
  interview: [
    { q: "Which index serves `WHERE user_id = ? ORDER BY created_at DESC LIMIT 20`?", a: "A composite index on (user_id, created_at DESC). The database seeks to the user's section and reads the first 20 entries in order, so there's no sort and it stops after 20 rows. Adding the selected columns with INCLUDE makes it an index-only scan.", bar: "Explains why column order matters." },
    { q: "Why might Postgres ignore your index?", a: "The planner estimates a scan is cheaper: the filter matches a large share of rows (low selectivity), statistics are stale (run ANALYZE), the query wraps the column in a function or casts it, uses a leading wildcard, or the table is tiny. Check with EXPLAIN ANALYZE." },
    { q: "What does an index cost?", a: "Extra disk and memory, slower inserts, updates and deletes (each index must be maintained), possible lock contention on hot index pages, and longer vacuum/maintenance. You index for the queries you actually run, not every column." },
  ],
  references: [
    { title: "Use The Index, Luke! (free book on SQL indexing)", url: "https://use-the-index-luke.com/" },
    { title: "PostgreSQL docs: Multicolumn indexes", url: "https://www.postgresql.org/docs/current/indexes-multicolumn.html" },
    { title: "PostgreSQL docs: Index-only scans and covering indexes", url: "https://www.postgresql.org/docs/current/indexes-index-only-scans.html" },
  ],
};

const BTREE: DeepDive = {
  id: "hld-btree",
  title: "B-tree, B+ tree and LSM tree: how databases store indexes",
  minutes: 26,
  goal: "Explain why databases use wide, shallow B+ trees instead of binary trees, how a lookup and a range scan work, and when an LSM tree (Cassandra, RocksDB) is the better choice.",
  prereqs: ["Indexing", "Binary search trees (DSA)"],
  sections: [
    {
      heading: "Start here: why not just a binary tree?",
      blocks: [
        { kind: "prose", md: "Disks (even SSDs) read data in **pages**, usually 8 KB in Postgres or 16 KB in MySQL. Reading one page costs about the same whether you use 10 bytes or all 8 KB of it.\n\nA binary search tree holds one key per node, so 1 billion keys needs about 30 levels, which means 30 page reads per lookup. A **B-tree** packs **hundreds of keys into each node** (one node = one page), so the same billion keys fit in just 3 or 4 levels. And the top levels stay cached in RAM, so a lookup is usually just one or two disk reads.\n\n**Analogy.** A dictionary's thumb tabs (A, B, C…), then the guide words at the top of each page, then the word itself. Three quick hops for any word among 100,000." },
        { kind: "trace", caption: "Fan-out maths: why depth stays tiny", steps: [
          "One 8 KB page holds about 400 keys with child pointers, so fan-out ≈ 400.",
          "Level 1 (root): 1 page → 400 children.",
          "Level 2: 400 pages → 160,000 children.",
          "Level 3: 160,000 leaf pages × ~400 keys ≈ 64 million keys.",
          "Level 4 ≈ 25 billion keys. Root and level 2 (≈ 3 MB) live in memory, so a lookup is about 1–2 real disk reads.",
        ] },
      ],
    },
    {
      heading: "B+ tree: what relational databases actually use",
      blocks: [
        { kind: "prose", md: "In a **B+ tree** (Postgres, MySQL InnoDB, SQL Server):\n\n- **Inner nodes hold only keys** used for routing, so more of them fit per page (higher fan-out).\n- **All values (or row pointers) live in the leaves.**\n- **Leaves are linked** left to right like a linked list.\n\nThat last point makes range queries fast: `WHERE created_at BETWEEN x AND y` finds the first leaf once, then walks sideways reading leaves in order, without going back up the tree.\n\n**Inserts.** Find the right leaf and insert in sorted position. If the page is full, **split** it in two and push the middle key up to the parent; splits can ripple up, and if the root splits the tree grows one level taller. That's how it stays balanced." },
        { kind: "callout", tone: "info", title: "Clustered vs secondary index (MySQL InnoDB)", md: "In InnoDB the table **is** a B+ tree ordered by primary key (a clustered index): leaves hold whole rows. Secondary indexes store the primary key as the pointer, so a lookup by email goes email-index → primary key → clustered tree (two tree walks). That's one reason random UUID primary keys hurt InnoDB: inserts land on random pages and cause splits everywhere. Prefer sequential keys (auto-increment, UUIDv7, Snowflake IDs)." },
      ],
    },
    {
      heading: "LSM tree: the write-optimised alternative",
      blocks: [
        { kind: "prose", md: "A **Log-Structured Merge tree** (Cassandra, RocksDB, LevelDB, ScyllaDB, HBase) never updates data in place:\n\n1. Writes go to an append-only **commit log** (for durability) and an in-memory sorted table, the **memtable**.\n2. When the memtable is full, it's flushed to disk as an immutable sorted file, an **SSTable**.\n3. Background **compaction** merges SSTables, dropping overwritten and deleted values.\n4. Reads check the memtable, then SSTables from newest to oldest; **Bloom filters** let it skip files that definitely don't contain the key.\n\n**Analogy.** Instead of re-filing every letter into a cabinet immediately (B-tree), you drop letters into today's tray, and once a week you merge the trays into the cabinet in one go." },
        { kind: "prose", md: "| | B+ tree | LSM tree |\n|---|---|---|\n| Writes | Random in-place page updates | Sequential appends: very fast |\n| Reads | One tree walk: predictable | May check several files: Bloom filters help |\n| Range scans | Excellent (linked leaves) | Good, merges several files |\n| Space / overhead | Page fragmentation | Compaction uses CPU and I/O in bursts |\n| Typical users | Postgres, MySQL, Oracle | Cassandra, RocksDB, ScyllaDB, Bigtable |" },
      ],
    },
  ],
  outcomes: {
    explain: ["Why fan-out keeps B-trees shallow", "How B+ trees serve range scans", "Memtable, SSTable and compaction in LSM trees"],
    implement: ["Estimate tree depth for a given row count", "Choose sequential primary keys for InnoDB"],
    gaps: ["Hash, GIN and GiST indexes are in 'Index types'"],
  },
  exercises: [
    { level: "Understand", prompt: "With a fan-out of 500, how many levels does a B+ tree need for 100 million keys? How many disk reads per lookup if the top two levels are cached?", solution: "500 × 500 = 250,000 leaf pages at level 3 holding ~500 keys each = 125 million keys, so 3 levels suffice. With root and level 2 cached, a lookup needs about 1 disk read (the leaf), plus one more to fetch the row if it's not in the index." },
    { level: "Debug", prompt: "A MySQL table with a random UUIDv4 primary key gets slower on inserts as it grows. Explain why.", solution: "InnoDB clusters rows by primary key. Random UUIDs insert into random leaf pages across the whole tree, so the working set no longer fits in the buffer pool, every insert risks a page read, and pages split constantly leaving them half-full. Sequential keys (auto-increment, UUIDv7, Snowflake) always append to the rightmost page." },
    { level: "Design", prompt: "You're storing 1 million sensor readings per second, read mostly as 'last hour for sensor X'. B+ tree or LSM-based store? Why?", solution: "LSM (Cassandra/ScyllaDB), partitioned by sensor id and clustered by time. The workload is write-dominated and append-only; LSM turns writes into sequential appends and batches merges. Reads are a range on one partition, which LSM handles well, especially with time-window compaction." },
  ],
  interview: [
    { q: "Why are B+ trees better than binary trees on disk?", a: "Disk I/O is per page. B+ trees put hundreds of keys in each page-sized node, so depth is 3–4 even for billions of keys, and the top levels fit in RAM. A binary tree would need ~30 random page reads. Linked leaves also make range scans sequential.", bar: "Mentions pages/fan-out, not just O(log n)." },
    { q: "When does an LSM tree beat a B+ tree?", a: "Write-heavy workloads: ingest, logs, time series, messaging. Appends are sequential and writes are batched. The costs are read amplification (several SSTables per read), compaction CPU/IO spikes, and space overhead until compaction runs." },
    { q: "What is a Bloom filter doing in an LSM store?", a: "Each SSTable has a small probabilistic bitmap that answers 'definitely not here' or 'maybe here'. Reads skip files that definitely don't contain the key, which avoids most of the extra disk reads that LSM's multiple files would otherwise cause." },
  ],
  references: [
    { title: "Use The Index, Luke!: Anatomy of an index", url: "https://use-the-index-luke.com/sql/anatomy" },
    { title: "PostgreSQL docs: B-Tree indexes", url: "https://www.postgresql.org/docs/current/btree.html" },
    { title: "RocksDB wiki: Overview", url: "https://github.com/facebook/rocksdb/wiki/RocksDB-Overview" },
  ],
};

const INDEX_TYPES: DeepDive = {
  id: "hld-index-types",
  title: "Index types: B-tree, hash, GIN, GiST, BRIN, bitmap and full-text",
  minutes: 22,
  goal: "Match the index type to the query: equality, range, array/JSON containment, geospatial, huge append-only tables, or full-text search.",
  prereqs: ["Indexing", "B-tree and B+ tree"],
  sections: [
    {
      heading: "Start here: one size doesn't fit all",
      blocks: [
        { kind: "prose", md: "A B-tree is great for *sorted* questions: equal to, greater than, between, order by. But some questions aren't about order at all: \"which documents contain the word *refund*?\", \"which restaurants are within 2 km?\", \"which products have the tag *vegan*?\". Each of those needs a differently shaped index.\n\n**Analogy.** A library has an alphabetical catalogue (B-tree), a subject index listing every book that mentions a topic (inverted/GIN index), and a map of which shelf is in which room (spatial/GiST). Different questions, different lookup tools." },
      ],
    },
    {
      heading: "The menu, with when to use each",
      blocks: [
        { kind: "prose", md: "| Type | Answers | Example query | Notes |\n|---|---|---|---|\n| **B-tree** (default) | `=`, `<`, `>`, `BETWEEN`, `ORDER BY`, prefix `LIKE 'abc%'` | `WHERE created_at > ?` | Use this 90% of the time |\n| **Hash** | `=` only | `WHERE session_id = ?` | Rarely better than B-tree in Postgres; no ranges or sorting |\n| **GIN** (inverted) | \"contains\" on arrays, `jsonb`, full-text, trigrams | `WHERE tags @> '{vegan}'`, `WHERE doc @> '{\"color\":\"red\"}'` | Slower to update, fast to search |\n| **GiST / SP-GiST** | Geometry, ranges, nearest-neighbour | `ORDER BY location <-> point LIMIT 10` (PostGIS) | Overlap and distance queries |\n| **BRIN** | Ranges on naturally ordered huge tables | `WHERE ts BETWEEN ...` on a 2 TB append-only log | Tiny (stores min/max per block range) |\n| **Bitmap** (Oracle, warehouses) | Low-cardinality filters combined with AND/OR | `WHERE region='IN' AND status='ACTIVE'` | Great for analytics, bad for OLTP writes |\n| **Full-text / inverted** (Elasticsearch, Postgres tsvector) | Words, relevance, typos | `to_tsvector(body) @@ to_tsquery('refund')` | Use a search engine at scale |" },
        { kind: "code", caption: "Postgres examples", code: `-- JSONB containment (product attributes)
CREATE INDEX idx_products_attrs ON products USING GIN (attributes jsonb_path_ops);
SELECT * FROM products WHERE attributes @> '{"ram_gb": 16}';

-- Fuzzy / contains search on names (pg_trgm extension)
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX idx_restaurants_name_trgm ON restaurants USING GIN (name gin_trgm_ops);
SELECT * FROM restaurants WHERE name ILIKE '%biryani%';

-- Geospatial nearest (PostGIS)
CREATE INDEX idx_drivers_loc ON drivers USING GIST (location);
SELECT id FROM drivers ORDER BY location <-> ST_MakePoint(77.59, 12.97)::geography LIMIT 5;

-- Huge time-ordered log table: BRIN is ~1000x smaller than a B-tree
CREATE INDEX idx_events_ts_brin ON events USING BRIN (created_at);` },
      ],
    },
    {
      heading: "Inverted index: how search engines work",
      blocks: [
        { kind: "trace", caption: "Building an inverted index for three reviews", steps: [
          "Doc 1: \"great biryani fast delivery\". Doc 2: \"cold biryani\". Doc 3: \"fast and friendly\".",
          "Tokenise and normalise (lowercase, remove stop words like \"and\", stem \"delivery\" → \"deliver\").",
          "Build term → posting list: biryani → [1, 2]; fast → [1, 3]; cold → [2]; great → [1]; deliver → [1]; friendly → [3].",
          "Query \"fast biryani\": intersect [1, 3] ∩ [1, 2] = [1]. Rank with BM25 (rarer terms count more).",
          "That's GIN in Postgres and the core of Lucene/Elasticsearch.",
        ] },
        { kind: "callout", tone: "warn", title: "GIN write cost", md: "A single document insert may touch hundreds of posting lists. Postgres softens this with a pending list (`fastupdate`), but bulk loads are faster if you create the GIN index afterwards." },
      ],
    },
  ],
  outcomes: {
    explain: ["Which index type fits which query shape", "How an inverted index answers word queries", "Why BRIN is tiny"],
    implement: ["GIN on jsonb and trigrams", "GiST for nearest-neighbour with PostGIS"],
    gaps: ["Search engine internals at scale are in 'Search internals'", "Geohash and quadtrees are in 'Geospatial'"],
  },
  exercises: [
    { level: "Implement", prompt: "Users search products by any tag, e.g. all products tagged both 'vegan' and 'gluten-free'. Tags are stored as `text[]`. Which index and query?", solution: "`CREATE INDEX ON products USING GIN (tags);` and `SELECT * FROM products WHERE tags @> ARRAY['vegan','gluten-free'];`. GIN stores tag → product list and intersects the lists. A B-tree can't answer array containment." },
    { level: "Design", prompt: "A 3 TB append-only audit log is queried by time range a few times a day. A B-tree on created_at is 90 GB. What would you use?", solution: "A BRIN index on created_at: since rows arrive in time order, each block range has a tight min/max, so BRIN (a few MB) skips almost all blocks. Combine with time partitioning so old partitions can be detached or archived." },
    { level: "Understand", prompt: "Why does `WHERE name LIKE '%pizza%'` not use a normal B-tree index, and what can?", solution: "A B-tree is sorted by the beginning of the string; a leading wildcard means the match can start anywhere, so the sort order is useless. A trigram GIN index (pg_trgm) indexes 3-letter chunks and can, or move to a full-text search engine." },
  ],
  interview: [
    { q: "How would you implement 'restaurants near me' in Postgres?", a: "Store location as a PostGIS geography point, create a GiST index, and query with ORDER BY location <-> my_point LIMIT 20 or ST_DWithin for a radius. The GiST index supports nearest-neighbour and bounding-box searches. At bigger scale, use geohash keys in Redis or a dedicated service." },
    { q: "When is a hash index useful?", a: "Only for exact-match lookups. In Postgres a B-tree handles equality nearly as well and also supports ranges and ordering, so hash indexes are rarely worth it. In-memory stores (Redis, hash joins) use hashing heavily, though." },
    { q: "Why not just use Postgres full-text search instead of Elasticsearch?", a: "For modest data and simple search, Postgres tsvector + GIN is enough and avoids syncing another system. Elasticsearch wins for large corpora, relevance tuning, typo tolerance, faceting, autocomplete and horizontal scale, at the cost of an eventually-consistent copy of the data." },
  ],
  references: [
    { title: "PostgreSQL docs: Index types", url: "https://www.postgresql.org/docs/current/indexes-types.html" },
    { title: "PostgreSQL docs: pg_trgm", url: "https://www.postgresql.org/docs/current/pgtrgm.html" },
  ],
};

const QUERY_OPT: DeepDive = {
  id: "hld-query-optimization",
  title: "Query optimization: reading EXPLAIN and fixing slow queries",
  minutes: 27,
  goal: "Read an EXPLAIN ANALYZE plan, recognise scans, joins and sorts that cost the most, and fix the usual culprits: missing indexes, N+1 queries, OFFSET pagination and stale statistics.",
  prereqs: ["Indexing", "SQL joins"],
  sections: [
    {
      heading: "Start here: the database has a planner",
      blocks: [
        { kind: "prose", md: "SQL says *what* you want, not *how* to get it. The **query planner** looks at statistics about your tables (row counts, value distributions) and picks a plan: which index, which join order, which join algorithm. `EXPLAIN` shows the plan it chose; `EXPLAIN ANALYZE` actually runs the query and shows real times and row counts.\n\n**Analogy.** Google Maps choosing a route. It uses traffic data to estimate. If the data is stale (statistics out of date), it confidently sends you down a jammed road." },
      ],
    },
    {
      heading: "Reading a plan",
      blocks: [
        { kind: "code", caption: "A slow query and its plan (Postgres)", code: `EXPLAIN (ANALYZE, BUFFERS)
SELECT o.id, o.total
FROM orders o
JOIN customers c ON c.id = o.customer_id
WHERE c.city = 'Pune' AND o.created_at > now() - interval '7 days';

Hash Join  (cost=..., rows=120) (actual time=0.9..812.4 rows=9800 loops=1)
  Hash Cond: (o.customer_id = c.id)
  ->  Seq Scan on orders o  (actual time=0.01..640.2 rows=2100000 loops=1)
        Filter: (created_at > (now() - '7 days'::interval))
        Rows Removed by Filter: 38000000
  ->  Hash  (actual rows=41000)
        ->  Index Scan using idx_customers_city on customers c
              Index Cond: (city = 'Pune')
Execution Time: 815.0 ms` },
        { kind: "trace", caption: "How to read it", steps: [
          "Read from the innermost (most indented) nodes outwards; each node feeds its parent.",
          "Find the node with the biggest actual time: the **Seq Scan on orders** (640 ms), reading 40M rows and throwing away 38M.",
          "Compare estimated rows (120) to actual rows (9,800): an 80× miss means the planner's statistics are off, so it may pick bad join strategies. Run ANALYZE.",
          "Fix: `CREATE INDEX ON orders (created_at)` or better `(customer_id, created_at)` so the join can probe per customer. Re-run: an Index Scan on orders, about 15 ms.",
        ] },
        { kind: "prose", md: "**Node names to know:**\n- **Seq Scan**: reads the whole table. Fine for small tables or when most rows match.\n- **Index Scan / Index Only Scan**: uses an index (only = never touched the table).\n- **Bitmap Heap Scan**: collects matching pages from one or more indexes first, then reads them in order. Good middle ground.\n- **Nested Loop**: for each outer row, probe the inner side. Great when the outer side is small and the inner side has an index.\n- **Hash Join**: build a hash table from the smaller side, stream the bigger. Good for big unsorted joins.\n- **Merge Join**: both inputs sorted by the key; walk them together.\n- **Sort** with \"external merge Disk\": the sort spilled to disk; raise `work_mem` or add an index that provides the order." },
      ],
    },
    {
      heading: "The usual culprits and fixes",
      blocks: [
        { kind: "callout", tone: "danger", title: "N+1 queries (the ORM classic)", md: "Loading 50 orders and then lazily touching `order.getCustomer()` in a loop fires 1 + 50 queries. Each is fast, but 51 network round trips add up. Fix with `JOIN FETCH`, `@EntityGraph`, or batch fetching (`hibernate.default_batch_fetch_size`). Turn on SQL logging in tests to catch it." },
        { kind: "code", caption: "OFFSET pagination vs keyset (seek) pagination", code: `-- Page 5,000 with OFFSET: the DB still reads and discards 100,000 rows.
SELECT * FROM posts ORDER BY created_at DESC, id DESC LIMIT 20 OFFSET 100000;

-- Keyset: remember the last row of the previous page and seek past it.
SELECT * FROM posts
WHERE (created_at, id) < ($lastCreatedAt, $lastId)
ORDER BY created_at DESC, id DESC
LIMIT 20;
-- With an index on (created_at DESC, id DESC) every page costs the same.` },
        { kind: "prose", md: "**More fixes:**\n- `SELECT *` on wide rows: fetch only the columns you need (and enable index-only scans).\n- Stale statistics after big loads: `ANALYZE table`.\n- `OR` across different columns can block index use: rewrite as `UNION ALL` or add indexes for each branch.\n- `COUNT(*)` on huge tables is slow in Postgres (MVCC must check visibility): keep a counter table or show an estimate.\n- Find the worst queries first with `pg_stat_statements` (total time = calls × mean time), not by guessing." },
      ],
    },
  ],
  outcomes: {
    explain: ["What the planner does and why statistics matter", "Scan and join node types", "Why OFFSET gets slower with page number"],
    implement: ["Read EXPLAIN ANALYZE to find the expensive node", "Fix N+1 with JOIN FETCH or entity graphs", "Keyset pagination"],
    gaps: ["Connection-level bottlenecks are in 'Connection pooling'", "Scaling reads beyond one machine is in 'Read replicas'"],
  },
  exercises: [
    { level: "Debug", prompt: "An endpoint lists 100 orders with customer names. Logs show 101 SQL queries per request. Explain and fix it in Spring Data JPA.", solution: "N+1: the orders query, then one lazy customer load per order. Fix with `@EntityGraph(attributePaths = \"customer\")` on the repository method or a JPQL `SELECT o FROM Order o JOIN FETCH o.customer`, or set `hibernate.default_batch_fetch_size=100` so customers load in one IN query." },
    { level: "Optimize", prompt: "An admin page uses `LIMIT 50 OFFSET ?` and page 2,000 takes 4 seconds. Fix it.", solution: "Switch to keyset pagination: order by (created_at, id), pass the last row's values as a cursor, and query `WHERE (created_at, id) < (?, ?) ORDER BY created_at DESC, id DESC LIMIT 50` with a matching index. Each page is then an index seek. Offer 'next/previous' instead of jumping to page 2,000." },
    { level: "Debug", prompt: "EXPLAIN shows estimated rows=10, actual rows=500,000 for a filter, and the plan uses a Nested Loop that's very slow. What's going on?", solution: "The planner thought the filter was very selective (stale or missing statistics, or correlated columns), so it chose a nested loop expecting 10 probes. Run ANALYZE; if columns are correlated, create extended statistics (CREATE STATISTICS). With correct estimates it will pick a hash join." },
  ],
  interview: [
    { q: "How do you find and fix a slow query in production?", a: "Find it with pg_stat_statements or slow-query logs, ranked by total time. Run EXPLAIN (ANALYZE, BUFFERS) on a replica or with realistic parameters. Look for the most expensive node, seq scans throwing away most rows, bad estimates, sorts spilling to disk. Fix with an index, rewrite, ANALYZE or caching, then verify with the plan and metrics.", bar: "Measures first, uses EXPLAIN ANALYZE, checks estimates vs actuals." },
    { q: "Why is OFFSET pagination slow for deep pages?", a: "The database must produce and discard every skipped row, so page N costs O(N × page size). Keyset pagination seeks directly past the last seen key using an index, so every page costs the same. It also avoids rows shifting between pages when new data arrives." },
    { q: "What is the N+1 problem?", a: "Fetching a list with one query and then one more query per item to load a relation, usually through ORM lazy loading. Fix with join fetches, entity graphs, batch loading, or a DTO projection query." },
  ],
  references: [
    { title: "PostgreSQL docs: Using EXPLAIN", url: "https://www.postgresql.org/docs/current/using-explain.html" },
    { title: "Use The Index, Luke!: Paging through results", url: "https://use-the-index-luke.com/no-offset" },
  ],
};

export const HLD_DB_DIVES_1: DeepDive[] = [SQL_NOSQL, INDEXING, BTREE, INDEX_TYPES, QUERY_OPT];
