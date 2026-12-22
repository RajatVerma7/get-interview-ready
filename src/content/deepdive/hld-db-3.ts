import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   HLD DATABASES (part 3) — Partitioning, Read replicas,
                            Connection pooling, NoSQL data models
   ════════════════════════════════════════════════════════════════════ */

const PARTITIONING: DeepDive = {
  id: "hld-partitioning",
  title: "Partitioning: splitting big tables by range, list and hash",
  minutes: 24,
  goal: "Split a large table into partitions inside one database (and know how that differs from sharding across machines), choose a partition key, and use partition pruning and cheap data retention.",
  prereqs: ["Indexing", "Query optimization"],
  sections: [
    {
      heading: "Start here: one huge table, many smaller ones",
      blocks: [
        { kind: "prose", md: "**Partitioning** splits one logical table into several physical pieces (partitions) by a rule, such as one partition per month. Your queries still say `SELECT ... FROM orders`; the database routes them to the right pieces.\n\n**Partitioning vs sharding.** Partitioning usually means *inside one database server*. **Sharding** spreads the pieces across *different servers*. Same idea, different scale; sharding has its own lesson.\n\n**Analogy.** Instead of one giant filing cabinet for ten years of invoices, you keep one drawer per month. Looking for March 2026 means opening one drawer, and throwing away 2016 means emptying one drawer instead of picking out pages one by one." },
      ],
    },
    {
      heading: "Three ways to split",
      blocks: [
        { kind: "prose", md: "| Strategy | Rule | Great for | Watch out |\n|---|---|---|---|\n| **Range** | `created_at` by month, `id` ranges | Time series, logs, orders; dropping old data | The newest partition gets all writes (a hot spot) |\n| **List** | `region IN ('IN','SG')` | Data residency, tenant tiers | Uneven sizes if one value dominates |\n| **Hash** | `hash(customer_id) % 16` | Spreading load evenly | Range queries hit every partition; changing the count means moving data |" },
        { kind: "code", caption: "Postgres declarative partitioning by month", code: `CREATE TABLE events (
  id          bigserial,
  tenant_id   bigint      NOT NULL,
  created_at  timestamptz NOT NULL,
  payload     jsonb,
  PRIMARY KEY (id, created_at)          -- the partition key must be part of unique keys
) PARTITION BY RANGE (created_at);

CREATE TABLE events_2026_12 PARTITION OF events
  FOR VALUES FROM ('2026-12-01') TO ('2027-01-01');
CREATE TABLE events_2027_01 PARTITION OF events
  FOR VALUES FROM ('2027-01-01') TO ('2027-02-01');

CREATE INDEX ON events (tenant_id, created_at);   -- created on every partition

-- Retention: instant, no giant DELETE, no vacuum storm
ALTER TABLE events DETACH PARTITION events_2025_12;
DROP TABLE events_2025_12;     -- or archive it to S3 first` },
      ],
    },
    {
      heading: "Partition pruning: the reason it's fast",
      blocks: [
        { kind: "trace", caption: "Querying last week's events", steps: [
          "Query: SELECT ... FROM events WHERE created_at >= '2026-12-14' AND tenant_id = 42.",
          "The planner sees the filter on the partition key and skips every partition whose range can't match (pruning).",
          "Only events_2026_12 is scanned, using its small local index.",
          "Without a created_at filter, the query must visit every partition: partitioning made it slower, not faster.",
          "Lesson: choose the partition key from the filter that appears in almost every query.",
        ] },
        { kind: "callout", tone: "warn", title: "Practical gotchas", md: "Create future partitions ahead of time (pg_partman or a scheduled job), or inserts fail when no partition matches. Keep partition counts in the hundreds, not tens of thousands, since planning time grows. Unique constraints must include the partition key, so global uniqueness on another column needs a separate table or a different design." },
      ],
    },
  ],
  outcomes: {
    explain: ["Partitioning vs sharding", "Range, list and hash strategies", "Partition pruning"],
    implement: ["Monthly range partitions with retention by DETACH/DROP"],
    gaps: ["Spreading data across servers is in 'Sharding'"],
  },
  exercises: [
    { level: "Design", prompt: "An audit_log table grows 200 GB/month, is queried by tenant and date range, and data older than 13 months must be deleted. Design the partitioning.", solution: "Range partition by month on created_at, index (tenant_id, created_at) per partition. A scheduled job creates next month's partition in advance and detaches/drops (or archives) partitions older than 13 months. Queries always include a date range, so pruning limits them to one or two partitions." },
    { level: "Debug", prompt: "After partitioning orders by month, `SELECT * FROM orders WHERE customer_id = ?` got slower. Why?", solution: "The query doesn't filter on the partition key, so it can't prune and must probe every partition's index (dozens of index lookups instead of one). Either add a date range to the query, keep a non-partitioned lookup table for per-customer access, or choose a different partition key if customer lookups dominate." },
    { level: "Understand", prompt: "Why is `DROP TABLE events_2025_12` so much better than `DELETE FROM events WHERE created_at < '2026-01-01'`?", solution: "DELETE marks hundreds of millions of rows dead one by one, writes huge WAL, bloats the table and indexes, and needs vacuum afterwards, all while competing with live traffic. Dropping a partition is a quick metadata change that releases the files immediately." },
  ],
  interview: [
    { q: "What's the difference between partitioning and sharding?", a: "Both split data by a key. Partitioning usually happens within one database instance, which manages and routes to partitions transparently. Sharding places pieces on different servers, adding cross-node queries, routing, rebalancing and distributed transactions.", bar: "Clear on single-node vs multi-node." },
    { q: "How do you choose a partition key?", a: "Pick the column that nearly every query filters on, so pruning works, and that matches lifecycle needs (time for retention). Check it spreads load acceptably; time-range partitions put all new writes in one partition, which is fine on one node but a hot spot if sharding." },
    { q: "When would you use hash partitioning?", a: "When you need even distribution and queries look up by the key exactly (customer_id, user_id), with no natural time order or retention need. Range queries across the key then hit all partitions." },
  ],
  references: [
    { title: "PostgreSQL docs: Table partitioning", url: "https://www.postgresql.org/docs/current/ddl-partitioning.html" },
  ],
};

const READ_REPLICAS: DeepDive = {
  id: "hld-read-replicas",
  title: "Read replicas: scaling reads and handling replication lag",
  minutes: 22,
  goal: "Use read replicas to scale read-heavy workloads, route queries correctly in a Spring app, handle replication lag, and understand failover.",
  prereqs: ["Replication", "Eventual consistency"],
  sections: [
    {
      heading: "Start here: one writer, many readers",
      blocks: [
        { kind: "prose", md: "Most apps read far more than they write (often 10 to 100 reads per write). A **read replica** is a copy of the primary database that receives its changes continuously and serves read-only queries. Add more replicas and you add read capacity; writes still all go to the **primary**.\n\n**Analogy.** A teacher (primary) writes notes on the board; students (replicas) copy them into their notebooks a moment later. Anyone can ask a student what the notes say, but only the teacher writes new ones. A student who copies slowly may be a line behind: that's **replication lag**." },
        { kind: "diagram", caption: "Writes to the primary, reads spread across replicas", height: 360, uml: {
          classes: [
            { name: "App", stereotype: "service", members: ["writes → primary", "reads → replicas"] },
            { name: "Primary", stereotype: "database", members: ["accepts writes", "streams WAL"] },
            { name: "Replica1", stereotype: "database", members: ["read-only", "lag ~ms"] },
            { name: "Replica2", stereotype: "database", members: ["read-only", "lag ~ms"] },
          ],
          relations: [
            ["App", "Primary", "INSERT/UPDATE"],
            ["Primary", "Replica1", "WAL stream"],
            ["Primary", "Replica2", "WAL stream"],
            ["App", "Replica1", "SELECT"],
          ],
        } },
      ],
    },
    {
      heading: "Routing queries in Spring",
      blocks: [
        { kind: "code", caption: "Route @Transactional(readOnly = true) to a replica", code: `public class ReadWriteRoutingDataSource extends AbstractRoutingDataSource {
    @Override
    protected Object determineCurrentLookupKey() {
        return TransactionSynchronizationManager.isCurrentTransactionReadOnly()
                ? "replica" : "primary";
    }
}

@Bean
public DataSource dataSource(DataSource primary, DataSource replica) {
    var routing = new ReadWriteRoutingDataSource();
    routing.setTargetDataSources(Map.of("primary", primary, "replica", replica));
    routing.setDefaultTargetDataSource(primary);
    routing.afterPropertiesSet();
    // Lazy proxy so the routing decision happens when a statement runs, after the
    // transaction's read-only flag has been set.
    return new LazyConnectionDataSourceProxy(routing);
}

@Transactional(readOnly = true)
public List<Product> search(String q) { ... }   // -> replica` },
        { kind: "callout", tone: "info", title: "Managed options", md: "AWS Aurora and RDS give a separate reader endpoint that load-balances across replicas; proxies like ProxySQL (MySQL) or Pgpool can split reads automatically. Application-level routing gives you control over which queries can tolerate lag." },
      ],
    },
    {
      heading: "Replication lag and failover",
      blocks: [
        { kind: "prose", md: "**Asynchronous replication** (the default) means the primary commits without waiting for replicas. Lag is usually milliseconds, but it can grow to seconds or minutes during heavy writes, long queries on the replica, or network trouble.\n\n**Handling lag:**\n- Send reads that must be fresh (right after a write, checkout, balance) to the primary.\n- Monitor lag (`pg_stat_replication`, `replica_lag` metrics) and take a replica out of rotation when it exceeds a threshold.\n- Don't run giant analytics queries on replicas that serve users: they can delay replay or get cancelled. Use a dedicated analytics replica.\n\n**Failover.** If the primary dies, a replica is promoted. With async replication, the last few transactions may not have reached it and can be **lost**. **Synchronous replication** to at least one replica avoids that at the cost of commit latency; many teams use one synchronous standby plus async read replicas." },
      ],
    },
  ],
  outcomes: {
    explain: ["Why replicas scale reads but not writes", "Replication lag and its effects", "Failover data-loss risk with async replication"],
    implement: ["Read/write routing with AbstractRoutingDataSource", "Lag-aware routing rules"],
    gaps: ["Scaling writes needs sharding", "Leader-follower vs multi-leader details are in 'Replication'"],
  },
  exercises: [
    { level: "Debug", prompt: "Users click 'Pay', get redirected to the order page, and see 'Payment pending' though it succeeded. Order reads use a replica. Fix it.", solution: "Read-after-write on a lagging replica. Read the order from the primary for that redirect (e.g. a primary-only method, or a session flag routing the user's reads to the primary for a few seconds), or render the page from the payment response data." },
    { level: "Design", prompt: "Your primary is at 80% CPU, 90% of queries are reads, and the product team wants a heavy analytics dashboard too. Plan the database topology.", solution: "Add two or more read replicas behind a reader endpoint for user-facing reads, plus a separate replica (or a warehouse fed by CDC) for analytics so long queries don't affect users. Keep writes and freshness-critical reads on the primary. Add caching for the hottest reads." },
    { level: "Understand", prompt: "Why don't read replicas help a write-heavy workload?", solution: "Every replica must apply every write too, so writes aren't spread out; the primary still handles them all. Scaling writes needs sharding, batching, or a write-optimised store." },
  ],
  interview: [
    { q: "What problems do read replicas introduce?", a: "Replication lag (stale reads, read-your-writes failures), routing complexity, possible data loss on failover with async replication, and replicas falling behind under heavy load or long queries. You need lag monitoring and rules for which reads tolerate staleness.", bar: "Mentions lag and failover." },
    { q: "Synchronous vs asynchronous replication?", a: "Synchronous: the primary waits for the replica to confirm before acknowledging commit; no data loss on failover but higher latency and writes stall if the replica is down. Asynchronous: faster commits, but the replica can be behind and recent commits can be lost when it's promoted." },
    { q: "How would you route reads and writes in a Spring Boot app?", a: "Use an AbstractRoutingDataSource that picks the replica for read-only transactions and the primary otherwise, wrapped in LazyConnectionDataSourceProxy so the decision happens after the transaction's attributes are known. Or use a managed reader endpoint." },
  ],
  references: [
    { title: "PostgreSQL docs: Hot standby", url: "https://www.postgresql.org/docs/current/hot-standby.html" },
    { title: "AWS docs: Working with read replicas (RDS)", url: "https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_ReadRepl.html" },
  ],
};

const CONN_POOL: DeepDive = {
  id: "hld-connection-pooling",
  title: "Connection pooling: sizing HikariCP and avoiding pool exhaustion",
  minutes: 22,
  goal: "Explain why connections are pooled, size a pool from first principles, read Hikari metrics, and fix pool exhaustion caused by slow queries, long transactions and too many app instances.",
  prereqs: ["Database transactions", "Thread pools basics"],
  sections: [
    {
      heading: "Start here: why pool connections?",
      blocks: [
        { kind: "prose", md: "Opening a database connection is expensive: a TCP handshake, TLS, authentication, and on Postgres a whole new server process (several MB of RAM). Doing that per request would add tens of milliseconds and crush the database.\n\nA **connection pool** opens a fixed set of connections once and lends them out: a request borrows one, runs its queries, and returns it.\n\n**Analogy.** A bike-sharing stand. Building a new bike for every ride is absurd; you take one from the stand and dock it when done. If all bikes are out, you wait, and if people keep bikes for hours, the queue grows." },
      ],
    },
    {
      heading: "Sizing: smaller than you think",
      blocks: [
        { kind: "prose", md: "A database server can only do as much work at once as it has CPU cores and disk bandwidth. Hundreds of active connections don't do more work; they fight over CPU, locks and memory.\n\nA common starting formula (from the PostgreSQL wiki, popularised by HikariCP):\n\n`connections ≈ (CPU cores × 2) + effective spindle count`\n\nFor a 16-core DB server on SSD that's around 30 to 40 **total** active connections, across **all** app instances.\n\n**The multiplication trap.** 20 pods × pool size 20 = 400 connections. Postgres's default `max_connections` is 100, and each connection costs memory. Either shrink per-pod pools or put **PgBouncer** (transaction pooling) in front so thousands of client connections share a few dozen server connections." },
        { kind: "code", caption: "HikariCP settings in Spring Boot", code: `spring:
  datasource:
    hikari:
      maximum-pool-size: 10        # per app instance; total = pods x this
      minimum-idle: 10             # fixed-size pool avoids churn
      connection-timeout: 3000     # ms to wait for a free connection before failing (default 30s is too long)
      max-lifetime: 1500000        # recycle before DB/firewall idle cut-offs (25 min)
      leak-detection-threshold: 20000  # log a stack trace if a connection is held > 20s` },
      ],
    },
    {
      heading: "Pool exhaustion: symptoms and causes",
      blocks: [
        { kind: "trace", caption: "How a slow dependency empties the pool", steps: [
          "Normal: each request holds a connection ~5 ms; a pool of 10 serves ~2,000 requests/second.",
          "A transaction now also calls a slow HTTP service (2 s) while holding its connection.",
          "Each connection now serves 0.5 requests/second; 10 connections → 5 requests/second.",
          "Incoming requests queue for a connection, hit connection-timeout, and fail with 'Connection is not available'.",
          "Metrics show hikaricp_connections_pending climbing and active pinned at max, while the DB itself is nearly idle.",
          "Fix the hold time, not the pool size: move remote calls out of transactions and add query timeouts.",
        ] },
        { kind: "prose", md: "**Other common causes:**\n- Slow queries (missing index) holding connections longer.\n- Long transactions or `open-in-view` (Spring's default `spring.jpa.open-in-view=true` keeps the session, and potentially a connection, open through view rendering). Set it to false.\n- Connection leaks: code that borrows without closing (rare with Spring, common with manual JDBC). The leak detection threshold finds them.\n- Threads > connections: 200 Tomcat threads competing for 10 connections is fine if queries are fast, but queueing amplifies any slowdown.\n\n**Metrics to watch:** active, idle, pending, and connection acquire time (`hikaricp_connections_acquire_seconds`). Rising acquire time is the early warning." },
      ],
    },
  ],
  outcomes: {
    explain: ["Why pooling exists", "Why bigger pools often make things slower", "How hold time drives exhaustion"],
    implement: ["Configure Hikari timeouts and leak detection", "Plan total connections across pods, or use PgBouncer"],
    gaps: ["Debugging walkthrough is in the 'Connection pool exhaustion' debugging exercise"],
  },
  exercises: [
    { level: "Understand", prompt: "Each request holds a connection for 20 ms on average. How many requests/second can a pool of 10 serve at most? What if hold time rises to 200 ms?", solution: "Each connection serves 1 / 0.02 = 50 requests/second, so 10 connections serve about 500/s. At 200 ms, 5/s each, so 50/s in total. Throughput falls tenfold without any change to the pool, which is why hold time matters more than size (Little's law)." },
    { level: "Design", prompt: "You run 30 pods of a service against a Postgres with max_connections = 200. What pool settings or architecture do you choose?", solution: "Budget about 150 for the app (leave room for admin, migrations, replicas): 5 per pod. If 5 is too few under bursts, add PgBouncer in transaction mode so each pod can open more client connections that are multiplexed onto about 50 server connections. Watch acquire-time metrics." },
    { level: "Debug", prompt: "Logs show 'Apparent connection leak detected' with a stack trace pointing at a controller that streams a large CSV from a repository Stream<T>. What's happening?", solution: "A Spring Data Stream keeps the connection and cursor open until the stream is closed, and the controller holds it during the slow HTTP download. Close the stream with try-with-resources inside a read-only transaction, page through results instead, or export asynchronously to a file." },
  ],
  interview: [
    { q: "How would you size a database connection pool?", a: "Start from what the database can do in parallel (about 2 × cores plus disks), divide that budget across app instances, keep pools fixed-size, and adjust using metrics: acquire time, pending threads, DB CPU. Fix slow queries and long transactions before increasing size.", bar: "Mentions total across instances and hold time." },
    { q: "What causes 'Connection is not available, request timed out'?", a: "All pool connections are busy for longer than connection-timeout. Usual causes: slow queries, remote calls inside transactions, long transactions/open-in-view, leaks, or a traffic spike. The DB may be idle while the pool is exhausted." },
    { q: "What does PgBouncer do?", a: "It's a lightweight Postgres connection pooler. In transaction mode it hands a server connection to a client only for the duration of a transaction, letting thousands of clients share a few dozen server connections. Session-level features (prepared statements in older versions, session variables, advisory locks) need care." },
  ],
  references: [
    { title: "HikariCP wiki: About pool sizing", url: "https://github.com/brettwooldridge/HikariCP/wiki/About-Pool-Sizing" },
    { title: "PgBouncer documentation", url: "https://www.pgbouncer.org/usage.html" },
  ],
};

const NOSQL_MODELS: DeepDive = {
  id: "hld-nosql-models",
  title: "NoSQL data modelling: design for your queries",
  minutes: 30,
  goal: "Model data in document, key-value and wide-column stores starting from access patterns: choose partition and sort keys, embed vs reference, denormalise deliberately, and avoid hot partitions.",
  prereqs: ["SQL vs NoSQL", "Partitioning"],
  sections: [
    {
      heading: "Start here: queries first, tables second",
      blocks: [
        { kind: "prose", md: "In a relational database you model the *entities* (users, orders) and write any query later with joins. In most NoSQL stores there are no joins and queries must hit a key, so you do the opposite: **list the queries first, then shape the data so each query is a single lookup.**\n\n**Analogy.** A relational database is a well-organised warehouse where a picker can assemble any order. NoSQL modelling is pre-packing gift boxes: you decide in advance which boxes people will ask for, and each request is grabbing one ready box. Very fast, but a new kind of box means packing again." },
      ],
    },
    {
      heading: "Wide-column / DynamoDB: partition key + sort key",
      blocks: [
        { kind: "prose", md: "- The **partition key** decides which node stores the data. All items with the same partition key live together.\n- The **sort key** (clustering key in Cassandra) orders items inside a partition, enabling range queries like \"latest 50\".\n- A query must give the partition key; it can then filter or range on the sort key.\n\nGood partition keys have **high cardinality** and **even traffic** (user_id, order_id). Bad ones concentrate traffic: `country`, `status`, today's date, a celebrity's id." },
        { kind: "code", caption: "Cassandra: chat messages", code: `-- Query: "latest 50 messages in a conversation, newest first"
CREATE TABLE messages_by_conversation (
  conversation_id uuid,
  bucket          int,          -- e.g. yyyymm, keeps partitions bounded in size
  message_id      timeuuid,     -- time-ordered, unique
  sender_id       uuid,
  body            text,
  PRIMARY KEY ((conversation_id, bucket), message_id)
) WITH CLUSTERING ORDER BY (message_id DESC);

SELECT * FROM messages_by_conversation
WHERE conversation_id = ? AND bucket = 202612
LIMIT 50;

-- Query: "conversations for a user, most recent first" -> a SECOND table
CREATE TABLE conversations_by_user (
  user_id          uuid,
  last_message_at  timestamp,
  conversation_id  uuid,
  title            text,
  PRIMARY KEY ((user_id), last_message_at, conversation_id)
) WITH CLUSTERING ORDER BY (last_message_at DESC, conversation_id ASC);` },
        { kind: "callout", tone: "info", title: "One table per query is normal", md: "Writing the same message into two tables (denormalisation) is expected in Cassandra: storage is cheap, and reads are the thing to optimise. The cost is keeping copies in sync: write both (logged batch) or derive one from events." },
      ],
    },
    {
      heading: "Document stores: embed or reference?",
      blocks: [
        { kind: "prose", md: "**Embed** child data inside the parent document when it's read together, owned by the parent, and bounded in size: an order with its line items and shipping address.\n\n**Reference** (store an id) when the child is shared, updated independently, or unbounded: an order's customer (shared across orders), a post's comments (could be 100,000).\n\n| Embed when | Reference when |\n|---|---|\n| Read together almost always | Read separately |\n| One-to-few, bounded | One-to-many or unbounded |\n| Child has no life of its own | Child is shared or updated on its own |\n| Atomic update of parent+child matters | Document would exceed size limits (16 MB in MongoDB) |" },
        { kind: "code", caption: "MongoDB order document", code: `{
  "_id": "ord_9f2",
  "customerId": "cus_17",                 // reference: customers change independently
  "customerName": "Asha Rao",             // denormalised snapshot for display
  "status": "PAID",
  "items": [                               // embedded: bounded, owned, read together
    { "sku": "BK-101", "title": "DDIA", "qty": 1, "price": 3200 },
    { "sku": "PN-7",   "title": "Pen",  "qty": 3, "price": 40 }
  ],
  "shipping": { "city": "Pune", "pin": "411001" },
  "createdAt": ISODate("2026-12-22T10:00:00Z")
}
// Index for "a customer's recent orders":
db.orders.createIndex({ customerId: 1, createdAt: -1 })` },
      ],
    },
    {
      heading: "Hot partitions and other traps",
      blocks: [
        { kind: "prose", md: "- **Hot partition**: one key receives a huge share of traffic (a viral post's likes, a big tenant). Fix by **write sharding**: append a suffix `post_123#0..9`, spread writes, and read all ten and sum.\n- **Unbounded partitions**: one partition per user for all their events grows forever. Add a time bucket to the partition key.\n- **Scans**: `Scan` in DynamoDB or `ALLOW FILTERING` in Cassandra read everything. If you need it often, model a table or index for it.\n- **Secondary indexes** exist (DynamoDB GSIs, Cassandra SAI/materialised views) but have their own cost and consistency caveats; GSIs are eventually consistent.\n- **Single-table design** (DynamoDB): several entity types share one table with generic keys like `PK = USER#17`, `SK = ORDER#2026-12-22#9f2`, so one query fetches a user and their orders. Powerful, but harder to read and evolve." },
      ],
    },
  ],
  outcomes: {
    explain: ["Why NoSQL modelling starts from queries", "Partition key vs sort key", "Embed vs reference rules"],
    implement: ["Cassandra tables per query with time buckets", "MongoDB documents with bounded embedding", "Write sharding for hot keys"],
    gaps: ["Consistency tuning is in 'Eventual consistency'", "Full system designs using these models are in the system design problems"],
  },
  exercises: [
    { level: "Design", prompt: "Model 'all orders for a customer, newest first' and 'order by id' in DynamoDB.", solution: "Base table keyed by `PK = ORDER#<id>` for direct lookup. A GSI with partition key `customerId` and sort key `createdAt` for the customer's history (query with ScanIndexForward=false, Limit 20). Or single-table: PK = CUSTOMER#<id>, SK = ORDER#<createdAt>#<id>, plus the order item under its own key." },
    { level: "Debug", prompt: "A Cassandra table `events_by_day (day, event_id, ...)` with PRIMARY KEY ((day), event_id) has terrible write latency on one node. Why?", solution: "Every write for today goes to the single partition `day = today`, which lives on one replica set: a hot partition, and it grows huge. Add more components to the partition key (e.g. (day, shard) with shard = hash(event_id) % 32, or partition by source id plus day) to spread writes." },
    { level: "Design", prompt: "Blog posts with comments: a few posts get 50,000 comments. Embed comments in the post document or not?", solution: "Reference: a separate comments collection with postId and createdAt (indexed on postId, createdAt) so they page naturally and never hit the 16 MB document limit. Optionally embed the latest 3 comments and a count in the post for the list view (subset pattern)." },
  ],
  interview: [
    { q: "How do you choose a partition key in Cassandra or DynamoDB?", a: "From the main query: it must include the key. Pick high-cardinality values with even traffic (user, device, order), avoid low-cardinality or time-only keys, bound partition size with time buckets, and use write sharding for known hot keys.", bar: "Mentions access patterns, cardinality and hot partitions." },
    { q: "When do you embed vs reference in MongoDB?", a: "Embed bounded, owned data read with the parent (order items, address). Reference shared, independently updated or unbounded data (customer, comments). Denormalise small display fields when it saves a lookup, and accept updating copies." },
    { q: "Why is denormalisation acceptable in NoSQL?", a: "There are no joins, so data needed together must be stored together. Storage is cheap and reads dominate. The cost is write amplification and keeping copies consistent, handled with batches, events or periodic repair." },
  ],
  references: [
    { title: "AWS docs: NoSQL design for DynamoDB", url: "https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-general-nosql-design.html" },
    { title: "Apache Cassandra docs: Data modeling", url: "https://cassandra.apache.org/doc/latest/cassandra/developing/data-modeling/index.html" },
    { title: "MongoDB docs: Data modeling", url: "https://www.mongodb.com/docs/manual/data-modeling/" },
  ],
};

export const HLD_DB_DIVES_3: DeepDive[] = [PARTITIONING, READ_REPLICAS, CONN_POOL, NOSQL_MODELS];
