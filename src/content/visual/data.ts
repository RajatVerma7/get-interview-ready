import type { VisualLessonDef } from "../schema.ts";
import { e, f, n } from "./helpers.ts";

/* ───────────── Replication ───────────── */

export const REPLICATION: VisualLessonDef = {
  id: "hld-replication",
  hook: "Copies of your data: for reads, for safety, and for failover.",
  scenes: [
    {
      title: "One database: a bottleneck and a single point of failure",
      text: "Every read and write goes to one machine. If reads grow 10×, or the disk dies, you're stuck.",
      nodes: [n("app", "server", "App", 200, 200), n("p", "db", "Primary DB", 560, 200, { tone: "warn", sub: "reads + writes" })],
      edges: [e("app", "p")],
      flows: [f("app p", "write", { at: 0 }), f("app p", "read", { at: 0.4, tone: "violet" }), f("app p", "read", { at: 0.8, tone: "violet" }), f("app p", "read", { at: 1.2, tone: "violet" })],
    },
    {
      title: "Leader–follower: the primary streams its log",
      text: "Writes go only to the **primary**. It records every change in its write-ahead log (WAL / binlog) and streams that log to **replicas**, which replay it to stay in sync.",
      nodes: [n("app", "server", "App", 160, 200), n("p", "db", "Primary", 470, 200, { tone: "accent", rows: ["WAL: …, #1041, #1042"], w: 180 }), n("r1", "db", "Replica 1", 790, 100, { rows: ["applied #1042"], w: 150 }), n("r2", "db", "Replica 2", 790, 300, { rows: ["applied #1041"], w: 150 })],
      edges: [e("app", "p"), e("p", "r1", { label: "WAL stream" }), e("p", "r2", { label: "WAL stream" })],
      flows: [f("app p", "INSERT", { dur: 1.2 }), f("p r1", "#1042", { at: 1.2, dur: 1.2, tone: "violet" }), f("p r2", "#1042", { at: 1.5, dur: 1.5, tone: "violet" })],
    },
    {
      title: "Scale reads with read replicas",
      text: "Send writes to the primary and spread reads across replicas. Read-heavy systems (10:1 or 100:1) scale almost linearly this way.",
      nodes: [n("app", "server", "App", 160, 200), n("p", "db", "Primary", 470, 200, { tone: "accent", sub: "writes only" }), n("r1", "db", "Replica 1", 790, 100, { tone: "ok", sub: "reads" }), n("r2", "db", "Replica 2", 790, 300, { tone: "ok", sub: "reads" })],
      edges: [e("app", "p"), e("p", "r1", { dashed: true }), e("p", "r2", { dashed: true }), e("app", "r1"), e("app", "r2")],
      flows: [f("app p", "write", { at: 0 }), f("app r1", "read", { at: 0.3, tone: "violet" }), f("app r2", "read", { at: 0.6, tone: "violet" }), f("app r1", "read", { at: 0.9, tone: "violet" }), f("app r2", "read", { at: 1.2, tone: "violet" })],
    },
    {
      title: "Replication lag: \"I saved it, where did it go?\"",
      text: "With **asynchronous** replication the primary confirms the commit before replicas have it. A user updates their name, then immediately reads from a replica that is 300 ms behind — and sees the old name.",
      nodes: [n("u", "user", "User", 90, 200), n("p", "db", "Primary", 470, 90, { rows: ["name = 'Riya'"], w: 160 }), n("r1", "db", "Replica", 470, 310, { tone: "warn", rows: ["name = 'Ria' (old)"], w: 170 })],
      edges: [e("u", "p"), e("u", "r1"), e("p", "r1", { dashed: true, label: "lag 300 ms" })],
      flows: [f("u p", "UPDATE name", { at: 0, dur: 1.2 }), f("p u", "OK", { at: 1.2, dur: 1, tone: "ok" }), f("u r1", "read", { at: 2.3, dur: 1, tone: "violet" }), f("r1 u", "'Ria' ✗", { at: 3.3, dur: 1, tone: "bad" })],
      key: "Fix with read-your-writes: route a user's reads to the primary for a short time after they write (or track the WAL position).",
    },
    {
      title: "Synchronous vs asynchronous",
      text: "**Synchronous**: the primary waits for a replica's acknowledgement before confirming — no committed data is lost if the primary dies, but every write pays the extra round trip. **Async**: fast, but the last few writes can be lost on failover. Many setups use one sync replica plus async ones.",
      nodes: [n("app", "server", "App", 140, 200), n("p", "db", "Primary", 440, 200, { tone: "accent" }), n("s", "db", "Sync replica", 780, 100, { tone: "ok", sub: "same region" }), n("a", "db", "Async replica", 780, 300, { sub: "other region" })],
      edges: [e("app", "p"), e("p", "s", { tone: "ok", label: "wait for ack" }), e("p", "a", { dashed: true, label: "fire and forget" })],
      flows: [f("app p", "COMMIT", { at: 0, dur: 1 }), f("p s", "WAL", { at: 1, dur: 1, tone: "violet" }), f("s p", "ack", { at: 2, dur: 1, tone: "ok" }), f("p app", "OK", { at: 3, dur: 1, tone: "ok" }), f("p a", "WAL", { at: 1, dur: 2.2, tone: "violet" })],
    },
    {
      title: "Failover: promote a replica",
      text: "When the primary dies, a replica is **promoted** and the app is pointed at it (via a proxy, DNS or a cluster manager). Fencing the old primary matters: two primaries accepting writes is **split brain**.",
      nodes: [n("app", "server", "App", 140, 200), n("p", "db", "Old primary", 470, 90, { down: true }), n("r1", "db", "New primary", 470, 310, { tone: "ok", sub: "promoted" }), n("r2", "db", "Replica 2", 800, 310, { sub: "follows new primary" })],
      edges: [e("app", "p", { dashed: true, tone: "bad" }), e("app", "r1", { tone: "ok" }), e("r1", "r2", { label: "WAL stream" })],
      flows: [f("app r1", "writes", { dur: 1.4, tone: "ok" }), f("r1 r2", "WAL", { dur: 1.4, tone: "violet" })],
      notes: [{ x: 470, y: 180, text: "async: un-shipped writes are lost", tone: "warn" }],
    },
  ],
  recap: [
    "Leader–follower: one primary takes writes and ships its log to replicas.",
    "Replicas give read scaling, backups, analytics isolation and failover targets.",
    "Async replication is fast but has lag (stale reads) and can lose recent writes on failover.",
    "Sync replication guarantees durability on a second node at the cost of write latency and availability.",
    "Handle lag with read-your-writes / monotonic reads; handle failover with promotion plus fencing.",
  ],
  mistakes: [
    "Reading from a replica right after a write and calling the result a 'bug'.",
    "Assuming replicas help with write throughput — they don't; sharding does.",
    "Failover without fencing → split brain and diverging data.",
  ],
  interview:
    "\"Postgres runs as a primary with one synchronous replica in another AZ and async read replicas. Reads that must see the user's own writes go to the primary; feeds and search read from replicas and tolerate ~1 s lag. On primary failure we promote the sync replica, so no acknowledged write is lost.\"",
  sources: [
    { title: "Log-shipping standby servers — PostgreSQL docs", url: "https://www.postgresql.org/docs/18/warm-standby.html", note: "Streaming replication, async by default, failover." },
    { title: "Replication settings — PostgreSQL docs", url: "https://www.postgresql.org/docs/17/runtime-config-replication.html", note: "synchronous_standby_names and friends." },
    { title: "Streaming Replication — PostgreSQL wiki", url: "https://wiki.postgresql.org/wiki/Streaming_Replication" },
  ],
};

/* ───────────── Sharding ───────────── */

export const SHARDING: VisualLessonDef = {
  id: "hld-sharding",
  hook: "When one machine can't hold the data or take the writes.",
  scenes: [
    {
      title: "Outgrowing one database",
      text: "Replicas help reads, but every write still lands on one primary, and the dataset no longer fits comfortably on one disk.",
      nodes: [n("app", "server", "App", 200, 200), n("db", "db", "One database", 580, 200, { tone: "bad", rows: ["4 TB data", "40k writes/s"], w: 160 })],
      edges: [e("app", "db")],
      flows: [f("app db", "write", { at: 0 }), f("app db", "write", { at: 0.3 }), f("app db", "write", { at: 0.6 }), f("app db", "write", { at: 0.9 })],
    },
    {
      title: "Split rows by a shard key",
      text: "**Sharding** (horizontal partitioning) splits rows across independent databases. A router decides where each row lives from its **shard key** — here, ranges of `user_id`.",
      nodes: [n("app", "server", "App", 120, 200), n("r", "box", "Shard router", 360, 200, { tone: "accent", sub: "key → shard" }), n("s1", "db", "Shard 1", 720, 80, { sub: "users 1 – 1M" }), n("s2", "db", "Shard 2", 720, 200, { sub: "users 1M – 2M" }), n("s3", "db", "Shard 3", 720, 320, { sub: "users 2M – 3M" })],
      edges: [e("app", "r"), e("r", "s1"), e("r", "s2"), e("r", "s3")],
      flows: [f("app r s2", "user 1,400,021", { dur: 2 }), f("app r s1", "user 42", { at: 1.2, dur: 2, tone: "violet" })],
      key: "Each shard holds a slice of the data and takes a slice of the writes.",
    },
    {
      title: "Range sharding can create hot spots",
      text: "Ranges keep related keys together (great for range scans), but if new users or time-ordered keys always land in the last range, one shard takes every write.",
      nodes: [n("app", "server", "App", 120, 200), n("r", "box", "Shard router", 360, 200, { tone: "accent", sub: "range" }), n("s1", "db", "Shard 1", 720, 80, { tone: "dim", sub: "old users" }), n("s2", "db", "Shard 2", 720, 200, { tone: "dim", sub: "old users" }), n("s3", "db", "Shard 3", 720, 320, { tone: "bad", sub: "all new signups" })],
      edges: [e("app", "r"), e("r", "s3", { tone: "bad" })],
      flows: [f("app r s3", "new", { at: 0 }), f("app r s3", "new", { at: 0.5 }), f("app r s3", "new", { at: 1 })],
    },
    {
      title: "Hash sharding spreads load evenly",
      text: "Hash the key and map the hash to a shard. Neighbouring keys scatter, so load evens out — but range queries must now ask every shard.",
      nodes: [n("app", "server", "App", 120, 200), n("r", "box", "Shard router", 360, 200, { tone: "accent", sub: "hash(user_id)" }), n("s1", "db", "Shard 1", 720, 80, { tone: "ok" }), n("s2", "db", "Shard 2", 720, 200, { tone: "ok" }), n("s3", "db", "Shard 3", 720, 320, { tone: "ok" })],
      edges: [e("app", "r"), e("r", "s1"), e("r", "s2"), e("r", "s3")],
      flows: [f("app r s3", "user 1001", { at: 0, dur: 1.8 }), f("app r s1", "user 1002", { at: 0.6, dur: 1.8 }), f("app r s2", "user 1003", { at: 1.2, dur: 1.8 })],
    },
    {
      title: "Adding a shard: don't use hash % N",
      text: "With `hash % 3`, going to 4 shards changes the home of roughly **3 out of 4 keys** — a huge migration. Use many fixed logical partitions mapped to machines (Redis Cluster uses 16,384 slots), or consistent hashing, so only a small slice moves.",
      nodes: [n("r", "box", "Router", 160, 200, { tone: "accent", rows: ["slot = hash % 1024", "slots → shard map"], w: 170 }), n("s1", "db", "Shard 1", 520, 70, { sub: "slots 0–255" }), n("s2", "db", "Shard 2", 520, 200, { sub: "slots 256–511" }), n("s3", "db", "Shard 3", 520, 330, { sub: "slots 512–1023" }), n("s4", "db", "Shard 4 (new)", 840, 330, { tone: "ok", sub: "slots 768–1023" })],
      edges: [e("r", "s1"), e("r", "s2"), e("r", "s3"), e("s3", "s4", { tone: "ok", label: "move 256 slots" })],
      flows: [f("s3 s4", "slot 768…", { dur: 2.2, tone: "ok" })],
      key: "Rebalancing should move a fraction of the data, not all of it.",
    },
    {
      title: "Choose the key from your queries",
      text: "A query that includes the shard key hits one shard. A query that doesn't must **scatter–gather** to all of them, and cross-shard joins/transactions get hard. Pick the key that your hottest queries filter on (e.g. `user_id`, `tenant_id`), and add a lookup table for other access paths.",
      nodes: [n("app", "server", "App", 140, 200), n("r", "box", "Router", 380, 200, { tone: "warn", sub: "WHERE email = ?" }), n("s1", "db", "Shard 1", 720, 80), n("s2", "db", "Shard 2", 720, 200), n("s3", "db", "Shard 3", 720, 320)],
      edges: [e("app", "r"), e("r", "s1", { tone: "warn" }), e("r", "s2", { tone: "warn" }), e("r", "s3", { tone: "warn" })],
      flows: [f("r s1", "?", { at: 0, tone: "warn" }), f("r s2", "?", { at: 0, tone: "warn" }), f("r s3", "?", { at: 0, tone: "warn" }), f("s2 r", "found", { at: 1.8, tone: "ok" })],
      notes: [{ x: 380, y: 120, text: "slowest shard sets the latency", tone: "warn" }],
    },
  ],
  recap: [
    "Sharding splits rows across independent databases to scale writes and storage.",
    "Range sharding: ordered, good for scans, risk of hot spots. Hash sharding: even spread, no range scans.",
    "Plan for resharding: fixed logical partitions/slots or consistent hashing, never plain `% N`.",
    "Choose the shard key from the access pattern; other lookups need an index table or scatter-gather.",
    "Each shard is usually also replicated — sharding and replication solve different problems.",
  ],
  mistakes: [
    "Sharding too early — vertical scaling, replicas and caching often go a long way first.",
    "Picking a key with low cardinality or skew (e.g. country, or a celebrity's user_id).",
    "Forgetting that cross-shard transactions and joins become application problems.",
  ],
  interview:
    "\"Once writes exceed what one primary can take, I'd shard by `user_id`, since almost every query filters on it. Keys hash into 4,096 logical partitions mapped to physical shards, so adding capacity moves whole partitions. Lookups by email go through a small email→user_id index table. Each shard has its own replicas for failover.\"",
  sources: [
    { title: "Sharding pattern — Azure Architecture Center", url: "https://learn.microsoft.com/azure/architecture/patterns/sharding", note: "Lookup, range and hash strategies with trade-offs." },
    { title: "Data partitioning guidance — Azure", url: "https://learn.microsoft.com/en-in/azure/architecture/best-practices/data-partitioning", note: "Horizontal, vertical and functional partitioning." },
  ],
};

/* ───────────── Kafka consumer groups ───────────── */

const producer = n("prod", "service", "Producer", 90, 200, { sub: "order-service" });
const parts = [
  n("p0", "topic", "Partition 0", 350, 80, { rows: ["… 41 42 43"], w: 140 }),
  n("p1", "topic", "Partition 1", 350, 200, { rows: ["… 17 18 19"], w: 140 }),
  n("p2", "topic", "Partition 2", 350, 320, { rows: ["… 88 89 90"], w: 140 }),
];
const partZone = { x: 265, y: 20, w: 170, h: 370, label: "topic: orders" };

export const KAFKA_CONSUMER_GROUPS: VisualLessonDef = {
  id: "kafka-consumer-groups",
  hook: "How Kafka parallelises consumption — and why partitions cap it.",
  scenes: [
    {
      title: "A topic is split into partitions",
      text: "Producers append events to a topic. The topic is split into **partitions** — ordered, append-only logs. Events with the same key (e.g. `order_id`) always go to the same partition, so their order is preserved.",
      nodes: [producer, ...parts],
      zones: [partZone],
      edges: [e("prod", "p0"), e("prod", "p1"), e("prod", "p2")],
      flows: [f("prod p1", "key=A", { at: 0 }), f("prod p0", "key=B", { at: 0.5 }), f("prod p1", "key=A", { at: 1 }), f("prod p2", "key=C", { at: 1.5 })],
      key: "Ordering is guaranteed per partition, not across the whole topic.",
    },
    {
      title: "One consumer in the group reads everything",
      text: "Consumers join a **consumer group** (same `group.id`). Kafka assigns each partition to exactly one consumer in the group. With one consumer, it owns all three.",
      nodes: [producer, ...parts, n("c1", "consumer", "Consumer 1", 720, 200, { tone: "warn", sub: "P0, P1, P2" })],
      zones: [partZone, { x: 620, y: 120, w: 200, h: 160, label: "group: billing" }],
      edges: [e("p0", "c1"), e("p1", "c1"), e("p2", "c1")],
      flows: [f("p0 c1", "", { at: 0, dur: 1.2 }), f("p1 c1", "", { at: 0.4, dur: 1.2 }), f("p2 c1", "", { at: 0.8, dur: 1.2 })],
    },
    {
      title: "Scale out: one partition per consumer",
      text: "Start two more consumers with the same group id. The group **rebalances** and each consumer gets one partition — three times the throughput, still in order within each partition.",
      nodes: [producer, ...parts, n("c1", "consumer", "Consumer 1", 720, 80, { tone: "ok", sub: "P0" }), n("c2", "consumer", "Consumer 2", 720, 200, { tone: "ok", sub: "P1" }), n("c3", "consumer", "Consumer 3", 720, 320, { tone: "ok", sub: "P2" })],
      zones: [partZone, { x: 620, y: 20, w: 200, h: 370, label: "group: billing" }],
      edges: [e("p0", "c1"), e("p1", "c2"), e("p2", "c3")],
      flows: [f("p0 c1", "", { at: 0, dur: 1.2, tone: "ok" }), f("p1 c2", "", { at: 0.2, dur: 1.2, tone: "ok" }), f("p2 c3", "", { at: 0.4, dur: 1.2, tone: "ok" })],
    },
    {
      title: "More consumers than partitions = idle consumers",
      text: "A fourth consumer gets nothing: a partition is never shared within a group. **Partition count is the ceiling on parallelism**, so choose it with growth in mind.",
      nodes: [producer, ...parts, n("c1", "consumer", "Consumer 1", 720, 60, { sub: "P0" }), n("c2", "consumer", "Consumer 2", 720, 160, { sub: "P1" }), n("c3", "consumer", "Consumer 3", 720, 260, { sub: "P2" }), n("c4", "consumer", "Consumer 4", 720, 350, { tone: "dim", sub: "idle" })],
      zones: [partZone],
      edges: [e("p0", "c1"), e("p1", "c2"), e("p2", "c3")],
      flows: [f("p0 c1", "", { at: 0, dur: 1.2 }), f("p1 c2", "", { at: 0.2, dur: 1.2 }), f("p2 c3", "", { at: 0.4, dur: 1.2 })],
      notes: [{ x: 860, y: 350, text: "no partition left", tone: "warn" }],
    },
    {
      title: "A consumer dies → rebalance → replay from the committed offset",
      text: "Consumer 2 stops sending heartbeats. The group coordinator reassigns P1 to Consumer 1, which resumes from the **last committed offset**. Anything processed but not yet committed is delivered again.",
      nodes: [producer, ...parts, n("c1", "consumer", "Consumer 1", 720, 120, { tone: "accent", sub: "P0 + P1 now" }), n("c2", "consumer", "Consumer 2", 720, 220, { down: true }), n("c3", "consumer", "Consumer 3", 720, 330, { sub: "P2" })],
      zones: [partZone],
      edges: [e("p0", "c1"), e("p1", "c1", { tone: "accent", label: "from offset 18" }), e("p2", "c3")],
      flows: [f("p1 c1", "18 (again)", { at: 0, dur: 1.5, tone: "warn" }), f("p1 c1", "19", { at: 1, dur: 1.5 }), f("p0 c1", "", { at: 0.5, dur: 1.5 })],
      key: "At-least-once delivery means consumers must be idempotent.",
    },
    {
      title: "Different groups each get every event",
      text: "Groups are independent: `billing` and `analytics` each read the whole topic at their own pace, with their own offsets. That's how one event stream feeds many services.",
      nodes: [producer, ...parts, n("b", "consumer", "billing group", 720, 110, { tone: "ok", sub: "offset 43 / 19 / 90" }), n("a", "consumer", "analytics group", 720, 300, { tone: "violet", sub: "offset 12 / 5 / 60" })],
      zones: [partZone],
      edges: [e("p0", "b"), e("p1", "b"), e("p2", "b"), e("p0", "a", { dashed: true }), e("p1", "a", { dashed: true }), e("p2", "a", { dashed: true })],
      flows: [f("p1 b", "", { at: 0, dur: 1.2, tone: "ok" }), f("p1 a", "", { at: 0.4, dur: 1.6, tone: "violet" }), f("p2 b", "", { at: 0.8, dur: 1.2, tone: "ok" })],
    },
  ],
  recap: [
    "Topic → partitions (ordered logs). Same key → same partition → ordered.",
    "Within a consumer group each partition has exactly one owner; across groups, every group sees every event.",
    "Max useful consumers in a group = number of partitions.",
    "Membership changes trigger a rebalance; processing resumes from committed offsets → at-least-once, so be idempotent.",
  ],
  mistakes: [
    "Expecting global ordering across a topic — you only get it per partition (per key).",
    "Adding consumers beyond the partition count to 'go faster'.",
    "Committing offsets before processing (data loss on crash) or never handling duplicates (double processing).",
    "Slow processing that exceeds `max.poll.interval.ms`, causing endless rebalances.",
  ],
  interview:
    "\"Order events are keyed by `order_id` so each order's events stay ordered in one partition. The topic has 24 partitions, which caps the billing consumer group at 24 instances — enough headroom. Consumers commit offsets after processing and dedupe on an event id, so redelivery after a rebalance is harmless. Analytics reads the same topic in its own group.\"",
  sources: [
    { title: "Kafka Consumer — Confluent docs", url: "https://docs.confluent.io/platform/current/clients/consumer.html", note: "Groups, rebalance protocols, offset management." },
    { title: "Consumer Group Protocol — Confluent Developer", url: "https://developer.confluent.io/courses/architecture/consumer-group-protocol", note: "Coordinator, group leader, assignment, illustrated." },
    { title: "Kafka rebalancing explained — Confluent", url: "https://www.confluent.io/es-mx/learn/kafka-rebalancing/" },
  ],
};

export const DATA_VISUALS = [REPLICATION, SHARDING, KAFKA_CONSUMER_GROUPS];
