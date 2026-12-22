import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   SYSTEM DESIGN — Advanced problems (part 2): worked solutions
   Google Drive, distributed logging, real-time analytics,
   ad click aggregation, global rate limiter
   ════════════════════════════════════════════════════════════════════ */

const DRIVE: DeepDive = {
  id: "sd-google-drive",
  title: "Worked solution: Google Drive / Dropbox",
  minutes: 38,
  goal: "Design file sync across devices with chunking and content-addressed dedupe, a metadata service with versions and a per-user change journal, conflict handling, sharing permissions, and notifications.",
  prereqs: ["File storage system", "Eventual consistency", "WebSockets"],
  sections: [
    {
      heading: "Start here: the same folder on every device",
      blocks: [
        { kind: "prose", md: "Drive/Dropbox keep a folder identical across your laptop, phone and the web. Hard parts: **uploading big files efficiently** (only changed parts), **telling every device what changed** quickly, **conflicts** when two devices edit the same file offline, and **sharing** with permissions.\n\n**Analogy.** A shared binder: pages are numbered blocks; when you edit page 7, you only send a new page 7, and everyone's binder index is updated to point at it. If two people rewrote page 7 at the same time, both versions are kept and someone decides." },
        { kind: "diagram", caption: "Components", height: 280, uml: { classes: [
          { name: "SyncClient", members: ["file watcher", "chunker + hashes", "local DB of state"] },
          { name: "BlockService", members: ["upload/download chunks by hash"] },
          { name: "BlockStore", stereotype: "object storage", members: ["content-addressed chunks"] },
          { name: "MetadataService", stereotype: "strongly consistent", members: ["files, versions, chunk lists", "per-user journal"] },
          { name: "NotificationService", members: ["long poll / WebSocket: 'changes after cursor'"] },
          { name: "SharingACL", members: ["owners, editors, viewers, links"] },
        ], relations: [
          ["SyncClient", "BlockService", "missing chunks"],
          ["BlockService", "BlockStore", "store"],
          ["SyncClient", "MetadataService", "commit version"],
          ["MetadataService", "NotificationService", "change events"],
          ["NotificationService", "SyncClient", "notify"],
          ["MetadataService", "SharingACL", "checks"],
        ] } },
      ],
    },
    {
      heading: "Deep dive 1: upload and sync",
      blocks: [
        { kind: "trace", caption: "Editing a 200 MB video project on the laptop", steps: [
          "The client watcher notices the file changed. It splits the file into chunks (fixed 4 MB, or content-defined chunking so an insert near the start doesn't shift every chunk) and hashes each (SHA-256).",
          "Client asks the metadata service which hashes the server lacks: only 3 of 50 chunks changed.",
          "Client uploads the 3 new chunks to the block service (resumable, parallel). Chunks are content-addressed: identical chunks across all users are stored once (dedupe), with encryption considerations.",
          "Client commits a new version: {fileId, baseVersion=17, chunkList=[h1..h50]}. Metadata service accepts only if the current version is still 17 (optimistic concurrency), writes version 18, and appends an entry to the journal of every user with access.",
          "Other devices hold a long-poll/WebSocket 'notify me after cursor C'. They wake up, fetch changes since C, download only missing chunks, assemble the file, update their cursor.",
        ] },
        { kind: "prose", md: "**The per-user journal** (ordered change log with a cursor) is the heart of sync: devices never scan everything; they ask 'what changed since cursor X?'. Shared folders: a change is journaled for each member (or per shared namespace that members subscribe to, which scales better for big teams)." },
      ],
    },
    {
      heading: "Deep dive 2: conflicts, sharing and scale",
      blocks: [
        { kind: "prose", md: "**Conflicts**: if the commit's baseVersion is stale (another device committed first), the server rejects it. The client then saves its version as a **conflicted copy** ('report (Asha's laptop conflicted copy).docx') rather than silently overwriting. Google Docs-style real-time co-editing uses OT/CRDTs instead, a different design.\n\n**Versions and deletes**: keep previous versions (chunk lists) for N days; deleted files go to trash; chunk garbage collection uses reference counts or periodic mark-and-sweep, never deleting a chunk still referenced by any version.\n\n**Sharing**: ACL entries on files/folders (owner, editor, commenter, viewer) inherited down the tree; link sharing with tokens; permission checks on every metadata read and chunk download (chunk URLs are short-lived signed URLs, so content-addressed sharing doesn't leak). Google's Zanzibar-style relationship-based authorisation fits well at scale.\n\n**Scale**: metadata sharded by user/namespace id (MySQL/Spanner/Edgestore), chunks in object storage (exabytes), heavy client-side work (hashing, diffing) to reduce server load, bandwidth throttling and LAN sync between devices on the same network (Dropbox).\n\n**Mobile**: on-demand download (placeholders), thumbnails generated server-side, battery-friendly push notifications instead of long polls." },
        { kind: "callout", tone: "success", title: "Trade-offs to mention", md: "Fixed-size vs content-defined chunks (simplicity vs better dedupe on inserts); global vs per-user dedupe (storage savings vs privacy/side channels); conflicted copies vs automatic merges." },
      ],
    },
  ],
  outcomes: { explain: ["Chunking and content-addressed dedupe", "Per-user change journal with cursors", "Optimistic version commits and conflicted copies", "ACL inheritance"], implement: ["Missing-chunk negotiation", "Long-poll notifications"], gaps: ["Real-time co-editing with OT/CRDTs"] },
  exercises: [
    { level: "Design", prompt: "How do you sync only the changed parts of a large file?", solution: "Split into chunks, hash each, ask the server which hashes it lacks, upload only those, then commit a new version listing all chunk hashes; other devices download only chunks they don't have." },
    { level: "Design", prompt: "Two devices edit the same file offline. What happens when both come online?", solution: "The first commit wins (version 18). The second's commit is based on version 17 and is rejected; the client keeps its changes as a conflicted copy so no data is lost, and the user resolves it." },
    { level: "Design", prompt: "How do devices learn about changes quickly without polling everything?", solution: "Each user (or shared namespace) has an ordered journal; devices keep a cursor and hold a long poll/WebSocket that returns when new entries exist; they then fetch changes since the cursor." },
  ],
  interview: [
    { q: "Why chunk files?", a: "To upload/download only changed parts, resume interrupted transfers, deduplicate identical content, and parallelise transfers.", bar: "Mentions content hashing." },
    { q: "How does the metadata service stay consistent?", a: "It's a strongly consistent, sharded store; commits use optimistic concurrency on file versions, and journal appends happen atomically with version writes." },
    { q: "How do you check permissions efficiently for shared folders?", a: "Store ACLs on nodes with inheritance, cache effective permissions, or use a relationship-based authorisation service (Zanzibar-like) checked on metadata and download requests." },
  ],
  references: [
    { title: "Dropbox Tech: Rewriting the heart of our sync engine", url: "https://dropbox.tech/infrastructure/rewriting-the-heart-of-our-sync-engine" },
    { title: "Google: Zanzibar, Google's consistent global authorization system", url: "https://research.google/pubs/zanzibar-googles-consistent-global-authorization-system/" },
  ],
};

const LOGGING: DeepDive = {
  id: "sd-distributed-logging",
  title: "Worked solution: distributed logging system",
  minutes: 34,
  goal: "Design log ingestion from thousands of services: agents, a Kafka buffer, parsing and enrichment, indexed hot storage vs cheap cold storage, search, retention tiers, log-based alerting, and cost and PII controls.",
  prereqs: ["Kafka basics", "Search engine internals", "Monitoring and observability"],
  sections: [
    {
      heading: "Start here: every service's diary, searchable",
      blocks: [
        { kind: "prose", md: "Every service writes logs. Centralised logging collects them so engineers can search 'all errors for order 123 across 20 services in the last hour'. The challenge is **volume and cost**: 10,000 pods × 100 lines/s = 1M lines/s ≈ 1 GB/s ≈ 80 TB/day raw.\n\n**Analogy.** A city's CCTV system: cameras (agents) stream footage to a central office (pipeline); recent footage is instantly searchable (hot), older footage is archived on cheaper tapes (cold) and retrieved only when needed." },
        { kind: "diagram", caption: "Pipeline", height: 270, uml: { classes: [
          { name: "Agents", stereotype: "per node", members: ["Fluent Bit / Vector / OTel", "tail stdout, batch, compress"] },
          { name: "Kafka", members: ["buffer, partition by service"] },
          { name: "Processors", members: ["parse JSON", "enrich (k8s labels)", "redact PII", "drop/sample"] },
          { name: "HotStore", members: ["indexed: Elasticsearch / OpenSearch", "or label-indexed: Loki"] },
          { name: "ColdStore", members: ["object storage (Parquet)", "query with Athena/Trino"] },
          { name: "QueryUI", members: ["search, tail, dashboards"] },
          { name: "Alerting", members: ["log-based rules", "streaming matchers"] },
        ], relations: [
          ["Agents", "Kafka", "ship"],
          ["Kafka", "Processors", "consume"],
          ["Processors", "HotStore", "index"],
          ["Processors", "ColdStore", "archive"],
          ["QueryUI", "HotStore", "search"],
          ["QueryUI", "ColdStore", "rehydrate/scan"],
          ["Processors", "Alerting", "stream"],
        ] } },
      ],
    },
    {
      heading: "Ingestion and storage choices",
      blocks: [
        { kind: "prose", md: "**Agents**: a DaemonSet per node tails container logs, adds metadata (pod, namespace, node), batches and compresses, buffers on disk if the pipeline is down, and applies backpressure rather than blocking applications (apps write to stdout; never synchronously to the network).\n\n**Kafka buffer**: decouples producers from storage; absorbs spikes (a bad deploy logging errors in a loop); allows multiple consumers (indexing, archive, alerting, security SIEM).\n\n**Processing**: parse structured JSON (encourage structured logging), extract fields, normalise levels, **redact PII/secrets** (card numbers, tokens) by pattern and field rules, drop debug logs in production, sample noisy info logs, enforce per-team quotas.\n\n**Storage tiers**:\n| Tier | Tech | Retention | Query |\n|---|---|---|---|\n| Hot | Elasticsearch/OpenSearch (full-text index) or Loki/ClickHouse (label index + compressed chunks) | 3–7 days | seconds |\n| Warm | Fewer replicas, cheaper nodes, searchable snapshots | 30 days | slower |\n| Cold | Object storage, Parquet partitioned by date/service | 1 year+ (compliance) | minutes via Athena/Trino |\n\nFull-text indexing everything is expensive (index can be as big as the data). Loki-style 'index only labels, grep chunks' is far cheaper for most debugging." },
      ],
    },
    {
      heading: "Search, alerting and cost control",
      blocks: [
        { kind: "prose", md: "- **Indexing layout**: time-based indices per day (or per service-day), rollover by size, ILM policies to move between tiers; shards sized ~20–50 GB; avoid mapping explosions from arbitrary JSON keys.\n- **Queries**: always time-bounded; filter by service/env labels first; correlation via trace ids linking logs to traces.\n- **Alerting**: streaming rules on the processed stream (e.g. 'payment-service ERROR rate > 50/min', 'OutOfMemoryError appears') rather than repeated heavy searches; dedupe and route alerts like metrics alerts.\n- **Multi-tenancy**: per-team quotas, ingestion rate limits, and cost showback so teams see what their logs cost.\n- **Reliability**: at-least-once from agents (with disk buffers), idempotent indexing using event ids where possible; losing a tiny fraction of debug logs is acceptable, audit logs are not (separate, stricter pipeline).\n- **Security**: access control per service/team, audit who searched what, encryption, retention limits for privacy laws." },
        { kind: "callout", tone: "warn", title: "Logs are often the biggest observability bill", md: "Cut volume at the source: structured logs, sensible levels, no request/response bodies by default, sampling for high-volume success logs, and metrics instead of logs for counts." },
      ],
    },
  ],
  outcomes: { explain: ["Agent → Kafka → processing → tiered storage", "Full-text vs label indexing", "PII redaction and quotas"], implement: ["Time-based indices with lifecycle policies", "Streaming log alerts"], gaps: ["SIEM/security analytics"] },
  exercises: [
    { level: "Design", prompt: "Why put Kafka between agents and Elasticsearch?", solution: "It buffers spikes and storage outages, decouples producers from indexing speed, allows replay after failures or mapping changes, and lets multiple consumers (archive, alerting, security) read the same stream." },
    { level: "Design", prompt: "How do you keep a year of logs affordable?", solution: "Index only recent days in a hot store, move older data to warm/searchable snapshots, archive to object storage in compressed columnar format partitioned by date and service, and query it with on-demand engines; reduce volume at source." },
    { level: "Debug", prompt: "A deploy causes a service to log 50k errors/s and the logging cluster falls over for everyone. Prevent this.", solution: "Per-service ingestion quotas and rate limits at agents/processors, drop or sample excess with a counter metric, Kafka buffering, autoscaling indexers, and alerting on log volume anomalies." },
  ],
  interview: [
    { q: "Design a centralised logging system.", a: "Node agents ship structured logs to Kafka; processors parse, enrich, redact and sample; data is indexed in a hot store for recent search and archived to object storage for long retention; queries are time-bounded with label filters; alerting runs on the stream; quotas control cost.", bar: "Mentions tiers and cost." },
    { q: "Elasticsearch vs Loki for logs?", a: "Elasticsearch full-text indexes fields for fast arbitrary search at high storage/compute cost; Loki indexes only labels and scans compressed chunks, much cheaper but slower for needle-in-haystack queries." },
    { q: "How do you handle PII in logs?", a: "Avoid logging it, redact known patterns and fields in the pipeline, restrict access, audit queries and enforce retention limits." },
  ],
  references: [
    { title: "Grafana Loki docs: Architecture", url: "https://grafana.com/docs/loki/latest/get-started/architecture/" },
    { title: "Elastic docs: Index lifecycle management", url: "https://www.elastic.co/docs/manage-data/lifecycle/index-lifecycle-management" },
  ],
};

const ANALYTICS: DeepDive = {
  id: "sd-realtime-analytics",
  title: "Worked solution: real-time analytics platform",
  minutes: 34,
  goal: "Design event ingestion, stream processing with windows and late events, a real-time OLAP store (Druid/Pinot/ClickHouse), pre-aggregation vs raw storage, approximate percentiles and distinct counts, and dashboards with seconds of freshness.",
  prereqs: ["Kafka basics", "Distributed counters"],
  sections: [
    {
      heading: "Start here: dashboards that move live",
      blocks: [
        { kind: "prose", md: "Product teams want live charts: active users right now, orders per minute by city, p95 page load time, funnel conversion. That needs events turned into **aggregates within seconds**, queryable by many dimensions (country, device, app version).\n\n**Analogy.** A cricket scoreboard: every ball (event) updates runs, run rate and partnerships immediately; commentators can slice stats by bowler or over without recounting every ball." },
        { kind: "trace", caption: "Event to dashboard in ~5 seconds", steps: [
          "Apps send events (page_view, add_to_cart, order_placed) to a collector API (batching, compression) → Kafka topics partitioned by user or event type.",
          "Stream processor (Flink/Kafka Streams) validates schemas, enriches (geo from IP, user segment), dedupes by event id, and computes windowed aggregates (1-minute tumbling windows by dimensions).",
          "Aggregates and/or raw events are ingested by a real-time OLAP store (Apache Pinot/Druid/ClickHouse) that indexes columns and serves sub-second group-by queries.",
          "Dashboards query the OLAP store via an API with caching (same query from 500 viewers hits cache).",
          "Raw events also land in a data lake (Parquet on object storage) for batch reprocessing and deep analysis.",
        ] },
      ],
    },
    {
      heading: "Stream processing details",
      blocks: [
        { kind: "prose", md: "**Event time vs processing time**: aggregate by when events happened, not when they arrived (mobile apps send late batches). Use **watermarks** to decide when a window is 'complete enough', allow **late events** up to a bound (e.g. 10 minutes) that update already-emitted results (upserts in the OLAP store), and route very late events to a correction path.\n\n**Windows**: tumbling (fixed 1-min buckets), sliding (last 5 min every 10 s), session windows (activity gaps for user sessions).\n\n**Exactly-once aggregates**: Flink checkpoints + transactional sinks or idempotent upserts keyed by (window, dimensions), so failures don't double count.\n\n**Approximate algorithms** for heavy queries:\n- Distinct users: **HyperLogLog** sketches mergeable across windows/dimensions.\n- Percentiles (p95 latency): **t-digest** or DDSketch, mergeable.\n- Top-K: Count-Min Sketch + heap.\nSketches let you roll up minute data to hours/days without raw events." },
        { kind: "code", caption: "Flink-style windowed aggregation (pseudocode)", code: `events
  .assignTimestampsAndWatermarks(boundedOutOfOrderness(Duration.ofSeconds(30)))
  .keyBy(e -> new Key(e.city(), e.platform()))
  .window(TumblingEventTimeWindows.of(Time.minutes(1)))
  .allowedLateness(Time.minutes(10))
  .aggregate(new OrdersAgg())              // count, sum(amount), HLL(userId), tdigest(latency)
  .addSink(pinotUpsertSink);               // upsert by (window_start, city, platform)` },
      ],
    },
    {
      heading: "Serving layer choices",
      blocks: [
        { kind: "prose", md: "- **Real-time OLAP stores** (Pinot, Druid, ClickHouse): columnar storage, segment-based, ingest directly from Kafka, inverted/star-tree indexes for fast slicing; Pinot/Druid excel at high-QPS user-facing analytics, ClickHouse at flexible SQL.\n- **Pre-aggregate vs raw**: pre-aggregation (rollups) gives fast, cheap queries on known dimensions; raw events allow arbitrary drill-down but cost more. Common: both, with rollups for dashboards and raw for ad-hoc.\n- **Lambda vs Kappa**: Lambda runs batch and streaming paths and merges them (complex); Kappa uses a single streaming path with replay from Kafka for reprocessing (simpler, now common).\n- **Dimension cardinality**: limit high-cardinality dimensions (user id) in rollups; use sketches.\n- **Multi-tenant query protection**: query timeouts, cost limits, result caching, separate clusters for internal ad-hoc vs customer-facing dashboards." },
        { kind: "callout", tone: "info", title: "Freshness vs correctness", md: "Dashboards show near-real-time numbers that may be revised slightly as late events arrive; billing-grade numbers come from reconciled batch jobs. Say which numbers are which." },
      ],
    },
  ],
  outcomes: { explain: ["Event time, watermarks and late data", "Mergeable sketches", "Real-time OLAP stores", "Lambda vs Kappa"], implement: ["Windowed aggregation with upsert sinks"], gaps: ["Ad click billing correctness: next design"] },
  exercises: [
    { level: "Design", prompt: "Mobile events arrive up to an hour late. How do you handle them?", solution: "Aggregate by event time with watermarks; allow lateness for a bounded period with upserts updating past windows; send events later than that to a correction pipeline that recomputes affected aggregates in batch from the data lake." },
    { level: "Understand", prompt: "Why use HyperLogLog for unique users?", solution: "Exact distinct counts require storing every id; HLL estimates cardinality with ~1% error in kilobytes and sketches can be merged across time windows and dimensions." },
    { level: "Design", prompt: "Lambda or Kappa architecture?", solution: "Prefer Kappa (single streaming path, reprocess by replaying Kafka or the lake) for simplicity; use Lambda-like batch correction only where batch-quality numbers (finance) must override streaming estimates." },
  ],
  interview: [
    { q: "How do you build real-time dashboards over billions of events?", a: "Ingest via Kafka, process with Flink using event-time windows, watermarks and dedupe, write rollups and sketches to a real-time OLAP store like Pinot/Druid, cache dashboard queries, and keep raw data in a lake for reprocessing.", bar: "Handles late events." },
    { q: "What is a watermark?", a: "A stream processor's estimate that no more events older than a timestamp will arrive, used to close event-time windows." },
    { q: "How do you compute p95 latency across many servers?", a: "Each produces mergeable sketches (t-digest/DDSketch/histograms); merge them per window and dimension, rather than averaging percentiles." },
  ],
  references: [
    { title: "Apache Flink docs: Timely stream processing", url: "https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/time/" },
    { title: "Apache Pinot docs: Architecture", url: "https://docs.pinot.apache.org/basics/architecture" },
  ],
};

const AD_CLICKS: DeepDive = {
  id: "sd-ad-click-aggregation",
  title: "Worked solution: ad click aggregation",
  minutes: 36,
  goal: "Aggregate ad clicks per ad per minute for billing with exactly-once correctness: click capture and dedupe, fraud filtering, stream aggregation with checkpoints, idempotent sinks, reconciliation with batch, and query serving.",
  prereqs: ["Real-time analytics platform", "Kafka exactly-once"],
  sections: [
    {
      heading: "Start here: counting money, not just numbers",
      blocks: [
        { kind: "prose", md: "Advertisers pay per click. So click counts **are money**: double counting overcharges advertisers, losing clicks loses revenue. Requirements: aggregate clicks per ad per minute (and by country, device), show near-real-time numbers to advertisers, and produce **exactly-correct** billing totals.\n\n**Analogy.** A toll plaza: cars (clicks) pass sensors; each must be billed exactly once even if a sensor double-reads a plate or the network drops a record. A nightly audit compares camera footage with sensor logs.\n\nScale: 1B clicks/day (~12k/s avg, 50k/s peak), 2M active ads." },
      ],
    },
    {
      heading: "Capture, dedupe and aggregate",
      blocks: [
        { kind: "trace", caption: "From click to billed count", steps: [
          "User clicks an ad: request goes to a click tracker endpoint with a signed impression id; tracker logs the click (clickId = unique, impressionId, adId, ts, ip, userAgent) to Kafka and redirects (302) to the advertiser's page quickly.",
          "Dedupe stage keyed by clickId (and impressionId: one billable click per impression): state store with TTL (e.g. 24 h) in Flink/Kafka Streams.",
          "Fraud filtering: bot user agents, impossible click rates per IP/device, data-centre IPs, click spamming patterns; flagged clicks are recorded but not billed (and reviewed).",
          "Aggregation: keyBy(adId) → 1-minute event-time tumbling windows → count; watermarks with allowed lateness.",
          "Sink: upsert (adId, minute) → count into the OLAP/serving store and a billing database, idempotent by key, written transactionally with Flink checkpoints (two-phase commit sink) or using Kafka transactions to an output topic.",
          "Raw clicks archived to the data lake for batch recomputation.",
        ] },
        { kind: "prose", md: "**Exactly-once end to end** = Kafka (durable, replayable input) + dedupe by click id + stream processor checkpoints (consistent state and input offsets) + idempotent/transactional output. If a job crashes, it restarts from the last checkpoint, re-reads input and produces the same aggregates; upserts by key overwrite rather than add." },
      ],
    },
    {
      heading: "Reconciliation, hot ads and serving",
      blocks: [
        { kind: "prose", md: "**Reconciliation**: a daily batch job recomputes per-ad totals from raw archived clicks (with final fraud decisions) and compares with streaming totals. Billing uses the reconciled numbers; differences above a threshold alert engineers. This catches bugs and late fraud determinations.\n\n**Hot ads** (a Super Bowl ad): a single key overwhelms one partition. Pre-aggregate with a random sub-key (`adId#0..15`) in a first stage, then combine per adId in a second stage.\n\n**Serving**: advertisers query 'clicks per minute for my campaigns last 24 h' → OLAP store (Pinot/Druid/ClickHouse) with rollups by hour/day; results cached briefly. Budget pacing systems consume the real-time stream to stop serving ads that hit their daily budget.\n\n**Data model**: `ad_clicks_minute(ad_id, minute, country, device, clicks, valid_clicks)`, partitioned by date; raw clicks in Parquet by date/hour." },
        { kind: "callout", tone: "info", title: "Why not just a database counter?", md: "`UPDATE ads SET clicks = clicks + 1` at 50k/s creates hot rows, loses idempotency (retries double count), and can't be recomputed. Event log + stream aggregation + reconciliation is auditable and replayable." },
      ],
    },
  ],
  outcomes: { explain: ["Exactly-once via replayable input, dedupe, checkpoints and idempotent sinks", "Fraud filtering", "Streaming vs reconciled billing numbers", "Two-stage aggregation for hot keys"], implement: ["Windowed counts with upsert sinks", "Daily reconciliation job"], gaps: ["Ad serving and auctions"] },
  exercises: [
    { level: "Design", prompt: "How do you guarantee clicks aren't double counted when the stream job restarts?", solution: "Restore state and input offsets from the last checkpoint, dedupe by click id in state, and write aggregates via transactional or idempotent upserts keyed by (adId, window), so replayed events produce the same results instead of adding again." },
    { level: "Design", prompt: "A single ad gets 30% of all clicks. How do you aggregate it?", solution: "Two-stage aggregation: first key by adId plus a random salt to spread across partitions and compute partial counts per window; then key by adId to sum partials." },
    { level: "Understand", prompt: "Why reconcile with a batch job if streaming is exactly-once?", solution: "Bugs, late events beyond allowed lateness, and fraud decisions made later can change the correct totals; recomputing from raw archived events gives an authoritative number for billing and validates the streaming pipeline." },
  ],
  interview: [
    { q: "How do you aggregate ad clicks with exactly-once semantics?", a: "Durable Kafka input with unique click ids, dedupe in stateful stream processing, event-time windows, checkpointed state and offsets, transactional/idempotent sinks, plus batch reconciliation from raw data.", bar: "Covers dedupe and idempotent output." },
    { q: "How do you detect click fraud?", a: "Rules and models on IP/device rates, bot signatures, data-centre IPs, click-to-conversion anomalies and timing patterns; mark invalid clicks, exclude them from billing, and refine with later batch analysis." },
    { q: "What do advertisers query and how is it served?", a: "Per-campaign/ad time series by dimensions, served from a real-time OLAP store with rollups and caching." },
  ],
  references: [
    { title: "Apache Flink docs: Fault tolerance guarantees (exactly-once)", url: "https://nightlies.apache.org/flink/flink-docs-stable/docs/connectors/datastream/guarantees/" },
    { title: "Confluent: Exactly-once semantics in Apache Kafka", url: "https://www.confluent.io/blog/exactly-once-semantics-are-possible-heres-how-apache-kafka-does-it/" },
  ],
};

const GLOBAL_RL: DeepDive = {
  id: "sd-global-rate-limiter",
  title: "Worked solution: global rate limiting across regions",
  minutes: 34,
  goal: "Enforce per-customer limits globally with low latency: local token buckets with periodic global sync, quota allocation per region, Redis-based counters, accuracy vs latency trade-offs, and failure modes (fail open vs closed).",
  prereqs: ["Rate limiting", "Multi-region architecture"],
  sections: [
    {
      heading: "Start here: one limit, many doors",
      blocks: [
        { kind: "prose", md: "An API sells plans like '10,000 requests per minute per customer'. Requests arrive at gateways in Mumbai, Frankfurt and Virginia. Checking a single central counter for every request would add 100–200 ms cross-region latency and a global single point of failure. Checking only locally lets a customer get 3× their limit by spreading requests.\n\n**Analogy.** A family shares a monthly mobile data plan across three phones. Each phone gets an allowance and can ask for more from the family pool if it runs low. Usage might overshoot slightly before phones sync, but nobody waits for permission on every web page." },
      ],
    },
    {
      heading: "Design: local enforcement, global coordination",
      blocks: [
        { kind: "trace", caption: "Quota allocation with periodic sync", steps: [
          "Each region's rate-limit service holds, per customer, a local token bucket with a share of the global limit (initially limit / regions, or weighted by recent traffic).",
          "Gateways check limits against their region's service (or an in-process cache backed by regional Redis): ~1 ms, no cross-region call.",
          "Every second (or few), each region reports its consumption to a global coordinator (or gossips to peers) and receives an updated allocation: regions with more traffic get larger shares.",
          "A region that runs low before the next sync can request an extra lease of tokens from the coordinator asynchronously, while continuing to serve from what's left.",
          "Result: global accuracy within a small overshoot (bounded by sync interval × rate), with local latency.",
        ] },
        { kind: "prose", md: "**Within a region**: token bucket or sliding-window counters in Redis with Lua scripts (atomic check-and-decrement), sharded by customer id; gateways keep a tiny local cache of 'definitely over limit' customers to shed load cheaply. For extreme throughput, gateways batch: take 100 tokens at a time from Redis and spend them locally.\n\n**Choosing algorithms**: token bucket (bursts allowed up to bucket size, smooth refill), sliding window log (exact, memory heavy), sliding window counter (approximation, cheap), fixed window (simple, boundary bursts).\n\n**Response**: 429 with `Retry-After` and rate-limit headers (`RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset`) so clients can back off." },
        { kind: "code", caption: "Regional token bucket in Redis (Lua)", code: `-- KEYS[1] = bucket key, ARGV: capacity, refill_per_ms, now_ms, requested
local b = redis.call('HMGET', KEYS[1], 'tokens', 'ts')
local tokens = tonumber(b[1]) or tonumber(ARGV[1])
local ts = tonumber(b[2]) or tonumber(ARGV[3])
tokens = math.min(tonumber(ARGV[1]), tokens + (tonumber(ARGV[3]) - ts) * tonumber(ARGV[2]))
local allowed = tokens >= tonumber(ARGV[4])
if allowed then tokens = tokens - tonumber(ARGV[4]) end
redis.call('HSET', KEYS[1], 'tokens', tokens, 'ts', ARGV[3])
redis.call('PEXPIRE', KEYS[1], 120000)
return allowed and 1 or 0` },
      ],
    },
    {
      heading: "Failure modes and trade-offs",
      blocks: [
        { kind: "prose", md: "- **Regional Redis down**: fail open (allow traffic, protect backends with coarse local limits) for availability, or fail closed for strict quotas (e.g. paid expensive operations). Most public APIs fail open with conservative local caps.\n- **Coordinator down**: regions keep their last allocation; slight inaccuracy until it recovers.\n- **Partition between regions**: each enforces its share; total can't exceed the sum of shares (accept under-use rather than overshoot, or allow bounded overshoot).\n- **Hot customer**: their keys concentrated on one Redis shard; local batching of tokens reduces load.\n- **Different limit types**: per-second burst limits are enforced locally only (sync too slow); per-minute/day quotas use global coordination; monthly billing quotas come from metered usage pipelines.\n- **Fairness/abuse**: separate limits per API key, per IP for unauthenticated traffic, and per endpoint cost (weighted tokens)." },
        { kind: "callout", tone: "success", title: "Say the trade-off explicitly", md: "Perfect global accuracy requires synchronous coordination (latency and availability cost). Real systems accept a bounded overshoot or undershoot in exchange for local, millisecond decisions." },
      ],
    },
  ],
  outcomes: { explain: ["Why central counters fail globally", "Local buckets with periodic global allocation", "Fail-open vs fail-closed"], implement: ["Redis Lua token bucket", "Token batching at gateways"], gaps: ["Basic single-region rate limiter design"] },
  exercises: [
    { level: "Design", prompt: "How much can a customer overshoot with 1-second sync and 3 regions?", solution: "Roughly up to the tokens each region can grant between syncs beyond the fair share: bounded by sync interval × the customer's per-second rate per region; e.g. a limit of 600/min (10/s) might overshoot by a few tens of requests in a minute, which is usually acceptable." },
    { level: "Design", prompt: "Fail open or fail closed when the limiter's Redis is unavailable?", solution: "Depends on the purpose: for protecting backends from overload or for paid quotas where overuse is cheap, fail open with coarse in-process limits; for security-sensitive limits (login attempts) or very expensive operations, fail closed." },
    { level: "Optimize", prompt: "Redis handles 2M rate-limit checks/s and is overloaded. Reduce load.", solution: "Gateways take tokens in batches (lease 50–100 at a time) and decrement locally, cache 'over limit' decisions briefly, and shard Redis by customer id; use local-only checks for short burst limits." },
  ],
  interview: [
    { q: "How do you rate limit globally across regions?", a: "Enforce locally per region with token buckets holding a share of the global quota, sync usage periodically to rebalance shares, allow async top-ups, and accept bounded inaccuracy for millisecond decisions.", bar: "Explains accuracy vs latency." },
    { q: "Token bucket vs sliding window?", a: "Token bucket allows controlled bursts and smooth refill with O(1) state; sliding window logs are exact but store timestamps; sliding window counters approximate with two buckets." },
    { q: "What headers should a rate-limited API return?", a: "429 status with Retry-After and rate-limit headers indicating limit, remaining and reset time." },
  ],
  references: [
    { title: "Stripe blog: Scaling your API with rate limiters", url: "https://stripe.com/blog/rate-limiters" },
    { title: "IETF draft: RateLimit header fields for HTTP", url: "https://datatracker.ietf.org/doc/draft-ietf-httpapi-ratelimit-headers/" },
  ],
};

export const SD_ADV_DIVES_2: DeepDive[] = [DRIVE, LOGGING, ANALYTICS, AD_CLICKS, GLOBAL_RL];
