import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   RELIABILITY (part 3) — Multi-region, SLI/SLO/SLA, observability, tracing
   SPECIALIZED HLD       — Search internals, distributed counters, geospatial
   ════════════════════════════════════════════════════════════════════ */

const MULTI_REGION: DeepDive = {
  id: "rel-multi-region",
  title: "Multi-region architecture: latency, residency and resilience",
  minutes: 26,
  goal: "Choose between active-passive and active-active, decide where each entity's writes live (home region), route users with GeoDNS/anycast, and handle cross-region replication, conflicts and split brain.",
  prereqs: ["Disaster recovery", "Eventual consistency"],
  sections: [
    {
      heading: "Start here: why more than one region?",
      blocks: [
        { kind: "prose", md: "Running in several cloud regions (say Mumbai, Frankfurt, Virginia) brings:\n- **Lower latency**: users talk to a nearby region (Mumbai to Virginia is ~200 ms round trip).\n- **Resilience**: survive a whole region outage.\n- **Data residency**: laws (e.g. GDPR, India's DPDP rules, RBI payment data localisation) may require some data to stay in a country.\n\nThe hard part is **data**: the speed of light makes synchronous cross-region writes slow, and asynchronous ones can conflict or be lost.\n\n**Analogy.** A company with offices in three countries. Each office serves local customers fast, but if two offices edit the same customer's contract at once, someone must decide whose change wins." },
      ],
    },
    {
      heading: "Active-passive vs active-active",
      blocks: [
        { kind: "prose", md: "| | Active-passive | Active-active |\n|---|---|---|\n| Traffic | All to primary region; standby takes over on failure | Users served by the nearest region |\n| Writes | One region | Several regions |\n| Consistency | Simple (single writer) | Needs a home region per entity, or conflict resolution |\n| Failover | Minutes (promote standby, switch DNS) | Seconds (shift traffic) |\n| Cost/complexity | Lower | Much higher |" },
        { kind: "trace", caption: "Active-active with a home region per user", steps: [
          "Each user is assigned a home region (e.g. by signup country): Asha → ap-south-1.",
          "Asha's writes (orders, profile) always go to ap-south-1, even if she's travelling and hits eu-central-1 (which forwards or redirects).",
          "Her data replicates asynchronously to other regions for local reads and DR.",
          "No two regions accept writes for the same user, so there are no write conflicts.",
          "If ap-south-1 fails, users homed there are re-homed to another region (accepting async replication's RPO).",
          "Truly global data (product catalogue, config) has one writer region and is read everywhere.",
        ] },
      ],
    },
    {
      heading: "The building blocks",
      blocks: [
        { kind: "prose", md: "- **Routing**: GeoDNS / latency-based DNS (Route 53), or anycast global load balancers (Cloudflare, Google Cloud LB, AWS Global Accelerator) that send users to the nearest healthy region.\n- **Data replication**: async DB replication (Aurora Global Database, Postgres logical replication), Kafka MirrorMaker 2, S3 cross-region replication.\n- **Globally distributed databases**: Spanner, CockroachDB, YugabyteDB, DynamoDB Global Tables (last-writer-wins), Cosmos DB with tunable consistency.\n- **Conflict handling** if multiple regions write the same data: last-writer-wins (simple, can lose updates), CRDTs, or application merge logic.\n- **Split brain**: a network partition between regions must not let both sides believe they're the primary for the same data. Use a quorum (3+ regions) or a single authority for leadership, and fencing." },
        { kind: "callout", tone: "warn", title: "Keep critical invariants in one place", md: "Inventory counts, unique usernames and account balances need a single authority. Either route those writes to one region, or use a globally consistent database and pay the latency." },
      ],
    },
  ],
  outcomes: { explain: ["Active-passive vs active-active", "Home-region pattern", "Split brain risks"], implement: ["Routing and replication choices per data type"], gaps: ["Consensus details are in distributed systems lessons"] },
  exercises: [
    { level: "Design", prompt: "Where should a user's orders be written in an active-active setup?", solution: "In the user's home region only, so there's a single writer per user and no conflicts. Other regions forward or redirect writes and serve replicated data for reads. Global inventory decrements go to the inventory owner's region or a globally consistent store." },
    { level: "Understand", prompt: "Why can't you just synchronously replicate every write across three continents?", solution: "Each write would wait for cross-continent round trips (100–300 ms), adding latency to every request and making writes fail when any region is unreachable. It's done only for data where consistency outweighs latency (e.g. via Spanner-style consensus)." },
    { level: "Design", prompt: "How do you avoid split brain between two regions?", solution: "Don't let two regions decide leadership by themselves: use a third region or witness for quorum, or a single external authority (consensus service) to grant leadership with leases and fencing tokens; prefer single-writer-per-entity designs." },
  ],
  interview: [
    { q: "Active-active or active-passive for an e-commerce site?", a: "Often active-active for reads and stateless traffic with a home region per customer for writes, plus single-region authority for inventory and payments. Active-passive is simpler if latency requirements allow serving everyone from one region.", bar: "Addresses where writes go." },
    { q: "What is data residency and how does it affect architecture?", a: "Legal requirements to keep certain data within a jurisdiction. It forces per-region storage and processing for that data, careful replication rules, and routing users' data to compliant regions." },
    { q: "What conflict resolution strategies exist for multi-region writes?", a: "Last-writer-wins by timestamp (may lose updates), version vectors to detect conflicts for app-level merge, CRDTs for automatic convergence, or avoiding conflicts by single-writer ownership." },
  ],
  references: [
    { title: "AWS whitepaper: Multi-Region fundamentals", url: "https://docs.aws.amazon.com/prescriptive-guidance/latest/aws-multi-region-fundamentals/introduction.html" },
  ],
};

const SLO: DeepDive = {
  id: "rel-sli-slo-sla",
  title: "SLI, SLO, SLA and error budgets",
  minutes: 20,
  goal: "Define good SLIs (availability, latency, freshness), set SLOs with error budgets, understand how budgets drive release decisions, and alert on burn rate.",
  prereqs: ["High availability", "Monitoring and observability"],
  sections: [
    {
      heading: "Start here: three related terms",
      blocks: [
        { kind: "prose", md: "- **SLI (indicator)**: a measurement of user experience. *Proportion of checkout requests that succeed in under 500 ms.*\n- **SLO (objective)**: the internal target for an SLI over a window. *99.9% over 28 days.*\n- **SLA (agreement)**: an external, contractual promise with consequences (refunds, credits). *99.5% monthly or we credit 10%.* SLAs are looser than SLOs so you have margin.\n\n**Analogy.** A pizza shop: SLI is the measured delivery time; SLO is the shop's internal goal ('99% under 30 minutes'); SLA is the advertised promise ('late? it's free')." },
      ],
    },
    {
      heading: "Error budgets",
      blocks: [
        { kind: "prose", md: "An SLO of 99.9% means 0.1% of requests may fail: that's the **error budget**. Over 28 days with 10 million requests, you may 'spend' 10,000 bad requests.\n\n- Budget healthy → ship features faster, take risks.\n- Budget exhausted → freeze risky launches, focus on reliability work until it recovers.\n\nThis turns reliability from an argument into a shared, numeric agreement between product and engineering. 100% is the wrong target: it's impossible, and chasing it stops all change." },
        { kind: "trace", caption: "Burn-rate alerting", steps: [
          "Burn rate = how fast you're spending the budget relative to plan. Burn rate 1 = exactly on budget over the window.",
          "A fast-burn alert: burn rate > 14.4 over 1 hour (and over 5 minutes to confirm) → page someone: at that rate the monthly budget is gone in ~2 days.",
          "A slow-burn alert: burn rate > 1 over 3 days → ticket: steady erosion.",
          "This replaces dozens of noisy cause-based alerts (CPU > 80%) with alerts on actual user pain.",
        ] },
      ],
    },
    {
      heading: "Choosing SLIs",
      blocks: [
        { kind: "prose", md: "| Service type | Good SLIs |\n|---|---|\n| Request/response API | Availability (non-5xx ratio), latency (p95/p99 under threshold) |\n| Data pipeline / Kafka consumer | Freshness (age of newest processed event), correctness, throughput |\n| Storage | Durability, read/write availability, latency |\n| Batch jobs | Completed on time, success ratio |\n\nMeasure as close to the user as possible (load balancer logs or client telemetry beat server-side metrics, which miss requests that never arrived). Exclude client errors (4xx) from availability unless they signal your bug." },
        { kind: "code", caption: "PromQL: availability SLI and burn rate", code: `# Availability SLI over 5 minutes for checkout
sum(rate(http_server_requests_seconds_count{uri="/checkout",status!~"5.."}[5m]))
/
sum(rate(http_server_requests_seconds_count{uri="/checkout"}[5m]))

# Burn rate for a 99.9% SLO (error budget = 0.001)
(1 - (sum(rate(http_server_requests_seconds_count{uri="/checkout",status!~"5.."}[1h]))
      / sum(rate(http_server_requests_seconds_count{uri="/checkout"}[1h])))) / 0.001` },
      ],
    },
  ],
  outcomes: { explain: ["SLI vs SLO vs SLA", "Error budgets and release policy", "Burn-rate alerts"], implement: ["Availability SLI and burn rate in PromQL"], gaps: ["Instrumentation is in 'Monitoring and observability'"] },
  exercises: [
    { level: "Design", prompt: "Define SLIs and SLOs for a checkout API.", solution: "Availability: proportion of POST /checkout not returning 5xx (excluding validation 4xx), SLO 99.95% over 28 days. Latency: proportion completing under 800 ms, SLO 99% over 28 days. Plus a correctness SLI from reconciliation (orders charged = orders confirmed)." },
    { level: "Understand", prompt: "What do you do when the error budget is exhausted?", solution: "Follow the agreed policy: pause risky feature launches, prioritise reliability fixes from recent incidents, add tests and safeguards, and resume normal releases when the budget recovers." },
    { level: "Understand", prompt: "Why should an SLA be looser than the SLO?", solution: "So the team gets warned and can react (via the SLO and error budget) before breaching the contractual promise, which carries financial or legal penalties." },
  ],
  interview: [
    { q: "What's the difference between SLI, SLO and SLA?", a: "SLI is the metric (e.g. success ratio), SLO is the internal target for it over a window, SLA is the external contract with penalties, set looser than the SLO.", bar: "Mentions error budgets." },
    { q: "Why alert on SLO burn rate?", a: "It alerts on real user impact at a severity proportional to how fast the budget is being consumed, reducing noisy cause-based alerts and missed slow degradations." },
    { q: "Why not aim for 100% availability?", a: "It's unattainable (dependencies, networks, users' own connectivity) and infinitely expensive; it would block all change. The right target is what users actually need." },
  ],
  references: [
    { title: "Google SRE book: Service Level Objectives", url: "https://sre.google/sre-book/service-level-objectives/" },
    { title: "Google SRE workbook: Alerting on SLOs", url: "https://sre.google/workbook/alerting-on-slos/" },
  ],
};

const OBSERVABILITY: DeepDive = {
  id: "rel-observability",
  title: "Monitoring and observability: metrics, logs and traces",
  minutes: 24,
  goal: "Instrument services with RED and USE metrics, structured logs with correlation ids, and traces; build useful dashboards; and alert on symptoms rather than every cause.",
  prereqs: ["SLI, SLO and SLA (helpful)"],
  sections: [
    {
      heading: "Start here: monitoring vs observability",
      blocks: [
        { kind: "prose", md: "**Monitoring** answers questions you knew to ask: is CPU high, is the error rate up? **Observability** is being able to answer new questions about production without shipping new code: *why are only Android users in Pune seeing slow checkouts since 3 PM?*\n\nThe three pillars:\n- **Metrics**: cheap numeric time series (request rate, latency histograms). Great for dashboards and alerts.\n- **Logs**: detailed event records. Great for 'what exactly happened to this request'.\n- **Traces**: the path of one request across services, with timing per step.\n\n**Analogy.** A car dashboard (metrics) tells you speed and engine temperature; the mechanic's diagnostic log (logs) records each fault code; a GPS trip replay (trace) shows exactly where you were slow." },
      ],
    },
    {
      heading: "What to measure",
      blocks: [
        { kind: "prose", md: "- **RED** for every service/endpoint: **R**ate, **E**rrors, **D**uration (latency histograms, p50/p95/p99).\n- **USE** for every resource: **U**tilisation, **S**aturation, **E**rrors (CPU, memory, disk, connection pools, thread pools, queues).\n- **Google's four golden signals**: latency, traffic, errors, saturation.\n- **Business metrics**: orders/minute, payment success rate, signups. Often the first sign something is wrong.\n- **Dependency metrics**: per downstream call latency and errors, circuit breaker state, Kafka consumer lag." },
        { kind: "code", caption: "Spring Boot: Micrometer + structured logs", code: `# application.yml
management:
  endpoints.web.exposure.include: health,prometheus
  metrics.distribution.percentiles-histogram.http.server.requests: true
  tracing.sampling.probability: 0.1          # Micrometer Tracing / OpenTelemetry
logging:
  structured:
    format:
      console: ecs                           # JSON logs (Spring Boot 3.4+)

// Custom business metric
Counter ordersPlaced = Counter.builder("orders.placed").tag("channel", "app").register(registry);
ordersPlaced.increment();

// Logs: key-value context, never string-concatenated secrets or PII
log.atInfo().addKeyValue("orderId", order.id()).addKeyValue("amount", order.total())
   .log("Order placed");          // traceId/spanId added automatically via MDC` },
      ],
    },
    {
      heading: "Dashboards and alerts",
      blocks: [
        { kind: "prose", md: "- **Dashboard per service**: RED at the top, then dependencies, then resources (USE), then business metrics. Same layout for every service so on-call engineers know where to look.\n- **Alert on symptoms**: SLO burn rate, error rate, latency that users feel. Use cause metrics (CPU, disk, GC) on dashboards and for capacity tickets, not pages.\n- **Every alert must be actionable** and link to a runbook. If nobody acts on an alert, delete it.\n- **Cardinality**: don't put user ids or order ids in metric labels (millions of series); put them in logs and traces.\n- **Cost control**: sample traces, set log retention, drop debug logs in production." },
        { kind: "callout", tone: "info", title: "Correlation ids", md: "Every request gets a trace id (W3C `traceparent`) propagated through HTTP calls and Kafka headers, and included in every log line. Then a single id finds every log and span for a failing request across ten services." },
      ],
    },
  ],
  outcomes: { explain: ["Metrics vs logs vs traces", "RED, USE and golden signals", "Symptom vs cause alerting"], implement: ["Micrometer metrics, JSON logs with trace ids", "Service dashboard layout"], gaps: ["Trace propagation is in 'Distributed tracing'"] },
  exercises: [
    { level: "Design", prompt: "Which four golden signals would you dashboard for a Kafka consumer?", solution: "Latency: end-to-end processing time / event age. Traffic: records consumed per second. Errors: processing failures, retries, DLT rate. Saturation: consumer lag (and time-lag), plus thread/connection pool usage." },
    { level: "Debug", prompt: "Your Prometheus bill exploded after adding a 'userId' label to the request metric. Why?", solution: "High cardinality: each unique userId creates a new time series, so millions of series are stored. Remove the label; put userId in logs/traces instead, and keep metric labels to small bounded sets (endpoint, status, method)." },
    { level: "Refactor", prompt: "On-call gets 40 alerts a night (CPU > 80%, GC pauses, disk 70%), most ignored. Improve it.", solution: "Replace cause-based pages with SLO burn-rate alerts on user-facing symptoms; move resource thresholds to dashboards or low-urgency tickets; ensure each remaining alert is actionable with a runbook; review alerts weekly and delete noisy ones." },
  ],
  interview: [
    { q: "What's the difference between monitoring and observability?", a: "Monitoring checks known failure conditions with predefined metrics and alerts. Observability is the ability to explore and explain unknown problems using rich telemetry (high-cardinality logs, traces, metrics) without new code.", bar: "Names the three pillars." },
    { q: "RED vs USE?", a: "RED (rate, errors, duration) describes request-driven services from the user's view. USE (utilisation, saturation, errors) describes resources like CPU, memory, pools and queues." },
    { q: "Why alert on symptoms rather than causes?", a: "Users feel symptoms; causes are many and often harmless (high CPU can be fine). Symptom alerts reduce noise and catch unknown causes too." },
  ],
  references: [
    { title: "Google SRE book: Monitoring distributed systems", url: "https://sre.google/sre-book/monitoring-distributed-systems/" },
    { title: "Spring Boot docs: Observability", url: "https://docs.spring.io/spring-boot/reference/actuator/observability.html" },
  ],
};

const TRACING: DeepDive = {
  id: "rel-tracing",
  title: "Distributed tracing with OpenTelemetry",
  minutes: 22,
  goal: "Explain traces, spans and context propagation (W3C traceparent, Kafka headers), instrument a Spring Boot service with OpenTelemetry, and choose head- vs tail-based sampling.",
  prereqs: ["Monitoring and observability"],
  sections: [
    {
      heading: "Start here: following one request",
      blocks: [
        { kind: "prose", md: "A checkout request goes through the gateway, order service, inventory, pricing, payment and Kafka to the email service. When it's slow, logs from each service don't tell you *which* hop was slow for *this* request.\n\nA **trace** is the full journey of one request. It's made of **spans**: one per unit of work (an HTTP call, a DB query, a Kafka publish), each with a start time, duration, attributes and a parent span. Tools like Jaeger, Grafana Tempo, Zipkin or Datadog draw it as a waterfall.\n\n**Analogy.** A parcel tracking page: every hub scans the parcel with the same tracking number, so you can see exactly where it waited two days." },
        { kind: "trace", caption: "Reading a trace waterfall", steps: [
          "POST /checkout: 1,840 ms total (root span, gateway).",
          "→ order-service createOrder: 1,800 ms.",
          "   → inventory GET /stock: 40 ms; pricing GET /price: 35 ms (sequential, could be parallel).",
          "   → payment POST /charge: 1,650 ms ← the culprit.",
          "      → payment-gateway HTTPS call: 1,600 ms (external provider slow).",
          "   → Kafka publish OrderPlaced: 5 ms.",
          "Answer in seconds: the provider is slow; also inventory and pricing calls could run in parallel.",
        ] },
      ],
    },
    {
      heading: "Context propagation",
      blocks: [
        { kind: "prose", md: "For spans in different services to join one trace, the trace id and parent span id must travel with the request:\n- **HTTP/gRPC**: the W3C `traceparent` header (`00-<traceId>-<spanId>-01`) plus optional `tracestate` and `baggage`.\n- **Kafka**: the producer writes trace headers into the record headers; the consumer extracts them and starts a span linked to the producer span.\n- **Thread hops**: async executors must carry context (OpenTelemetry's context wrappers, Micrometer's context propagation for Reactor and `@Async`).\n\nAuto-instrumentation (the OpenTelemetry Java agent, or Spring Boot's Micrometer Tracing with an OTel bridge) handles common libraries: Spring MVC/WebFlux, RestClient, JDBC, Kafka clients, Redis." },
        { kind: "code", caption: "Spring Boot with OpenTelemetry export", code: `<dependency>
  <groupId>io.micrometer</groupId>
  <artifactId>micrometer-tracing-bridge-otel</artifactId>
</dependency>
<dependency>
  <groupId>io.opentelemetry</groupId>
  <artifactId>opentelemetry-exporter-otlp</artifactId>
</dependency>

management:
  tracing:
    sampling.probability: 0.1
  otlp:
    tracing.endpoint: http://otel-collector:4318/v1/traces

// A custom span around business logic
@Observed(name = "pricing.calculate", contextualName = "calculate-price")
public Price calculate(Cart cart) { ... }` },
      ],
    },
    {
      heading: "Sampling",
      blocks: [
        { kind: "prose", md: "Recording every span for every request is expensive. **Sampling** decides which traces to keep:\n- **Head-based**: decide at the start (e.g. keep 10%), propagated downstream so traces are complete. Cheap and simple, but you may miss the rare slow or failed request.\n- **Tail-based**: buffer spans in a collector and decide after the trace finishes: keep all errors, all slow traces (> 2 s), and a small % of normal ones. Catches the interesting traces but needs collector memory and coordination (OpenTelemetry Collector tail sampling processor).\n\nUse trace ids in logs (exemplars in metrics too) so you can jump from a latency spike on a dashboard to an example trace to its logs." },
      ],
    },
  ],
  outcomes: { explain: ["Traces and spans", "W3C traceparent and Kafka header propagation", "Head vs tail sampling"], implement: ["Micrometer Tracing + OTLP export", "Custom spans with @Observed"], gaps: ["Metrics and logs are in 'Monitoring and observability'"] },
  exercises: [
    { level: "Understand", prompt: "How do you propagate trace context through Kafka?", solution: "The producer injects the current trace context (traceparent) into Kafka record headers; the consumer extracts it when processing and starts a new span with the producer's span as parent or link. OpenTelemetry's Kafka instrumentation does this automatically." },
    { level: "Design", prompt: "Head vs tail sampling for a payment system where rare failures matter most?", solution: "Tail-based sampling at the collector: keep 100% of error and slow traces plus a small percentage of successful ones. Head sampling at 1–10% would miss most rare failures. Accept the collector cost." },
    { level: "Debug", prompt: "Traces stop at the order service; spans from work done in a @Async method appear as separate, orphaned traces. Why?", solution: "The trace context didn't propagate to the async thread. Enable context propagation for the executor (Micrometer's ContextPropagation / a context-aware TaskDecorator, or OpenTelemetry's Context.taskWrapping) so child spans attach to the parent." },
  ],
  interview: [
    { q: "What problem does distributed tracing solve?", a: "It shows the end-to-end path and timing of a single request across many services, revealing which hop is slow or failing, hidden serial calls and fan-out, which per-service logs and metrics can't show.", bar: "Mentions spans and propagation." },
    { q: "Head vs tail sampling trade-offs?", a: "Head sampling is cheap and keeps whole traces but samples blindly; tail sampling keeps interesting traces (errors, slow) by deciding after completion, at the cost of buffering and collector complexity." },
    { q: "What is OpenTelemetry?", a: "A vendor-neutral standard and set of SDKs, agents and a collector for generating and exporting traces, metrics and logs, so you can switch backends without re-instrumenting." },
  ],
  references: [
    { title: "OpenTelemetry docs: Traces", url: "https://opentelemetry.io/docs/concepts/signals/traces/" },
    { title: "W3C Trace Context specification", url: "https://www.w3.org/TR/trace-context/" },
  ],
};

const SEARCH: DeepDive = {
  id: "hld-search-internals",
  title: "Search engine internals: from text to ranked results",
  minutes: 28,
  goal: "Explain the analysis pipeline, inverted indexes, BM25 ranking, segments and near-real-time refresh, and how a distributed search cluster (Elasticsearch/OpenSearch) shards, replicates and executes queries.",
  prereqs: ["Index types (inverted index)", "Sharding"],
  sections: [
    {
      heading: "Start here: why a database LIKE isn't search",
      blocks: [
        { kind: "prose", md: "`WHERE description LIKE '%running shoes%'` scans every row, can't handle 'run' vs 'running', typos, or synonyms ('sneakers'), and can't rank the best matches first. A **search engine** pre-processes text into an **inverted index** (word → documents) and ranks results by relevance.\n\n**Analogy.** The index at the back of a cookbook lists every ingredient with page numbers. To find recipes with 'paneer' and 'spinach', you intersect two short lists instead of reading every recipe, then pick the ones that use them most." },
      ],
    },
    {
      heading: "Indexing: the analysis pipeline",
      blocks: [
        { kind: "trace", caption: "Indexing 'Men's Running Shoes – Lightweight'", steps: [
          "Character filters: strip HTML, normalise characters.",
          "Tokenizer: split into tokens: [Men's, Running, Shoes, Lightweight].",
          "Token filters: lowercase → [men's, running, shoes, lightweight]; possessive/stop-word removal → [men, running, shoes, lightweight]; stemming → [men, run, shoe, lightweight]; synonyms → add 'sneaker' for shoe.",
          "Inverted index: run → [doc7, doc19…], shoe → [doc7, doc42…], each posting with term frequency and positions (for phrase queries).",
          "The same analyser runs on the query, so 'running shoe' matches 'run' + 'shoe'.",
        ] },
        { kind: "prose", md: "**Storage internals (Lucene):** documents are written into immutable **segments**. New documents go to an in-memory buffer; a **refresh** (default every 1 s in Elasticsearch) turns it into a searchable segment, which is why search is **near real-time**. Segments are periodically **merged**; deletes are just marked and removed at merge time. A translog provides durability between flushes." },
      ],
    },
    {
      heading: "Ranking and distributed queries",
      blocks: [
        { kind: "prose", md: "**BM25** (the default relevance score) rewards documents where the query terms appear often (term frequency, with diminishing returns), terms that are rare across the corpus (inverse document frequency), and shorter fields (length normalisation). Real products blend BM25 with business signals: popularity, ratings, recency, personalisation, often in a second **re-ranking** stage (learning-to-rank, or vector similarity for semantic search).\n\n**Distributed execution (scatter-gather):**\n1. An index is split into **primary shards** (each a Lucene index) with **replicas** on other nodes.\n2. A query hits a coordinating node, which sends it to one copy of every shard (query phase); each returns its top-k ids and scores.\n3. The coordinator merges them into the global top-k and fetches those documents (fetch phase).\n4. Deep pagination is expensive (each shard returns from + size results): use `search_after` instead of large `from`." },
        { kind: "callout", tone: "info", title: "Keep search in sync with the database", md: "The database stays the source of truth; search is a derived, eventually consistent view. Feed it via CDC (Debezium → Kafka → indexer) or an outbox, make indexing idempotent (document id = entity id, versioned), and support full reindexing into a new index with an alias swap." },
      ],
    },
  ],
  outcomes: { explain: ["Analysis pipeline and inverted index", "BM25 factors", "Segments, refresh and near-real-time search", "Scatter-gather query execution"], implement: ["CDC-based index sync with alias swaps"], gaps: ["Autocomplete-specific design is in the search autocomplete system design problem"] },
  exercises: [
    { level: "Understand", prompt: "Why does a newly indexed product take about a second to appear in Elasticsearch results?", solution: "Documents become searchable only after a refresh creates a new segment from the in-memory buffer, by default every second. That's near-real-time search; you can force a refresh but it's costly at high write rates." },
    { level: "Design", prompt: "How do you reindex 50 million products with a new analyser without downtime?", solution: "Create a new index with the new mappings, bulk-load it from the source of truth (or reindex API) while continuing to apply live changes to both (or replaying CDC from a recorded position), verify counts and sample queries, then atomically switch the read alias to the new index and delete the old one." },
    { level: "Optimize", prompt: "Users paging to page 500 of search results cause cluster CPU spikes. Why and what to do?", solution: "With from=10,000 and size=20, every shard must find and return its top 10,020 hits for the coordinator to merge. Cap the maximum page depth, and use search_after (cursor on sort values) for deep scrolling or exports." },
  ],
  interview: [
    { q: "How does a search engine find documents quickly?", a: "At index time it analyses text into normalised terms and builds an inverted index of term → posting lists. Queries are analysed the same way, posting lists are intersected or unioned, and matches are scored with BM25 plus other signals.", bar: "Mentions analysis and inverted index." },
    { q: "How does Elasticsearch execute a query across shards?", a: "Scatter-gather: the coordinating node queries one copy of each shard, each returns its top-k ids and scores, the coordinator merges to the global top-k and fetches those documents." },
    { q: "How do you keep a search index consistent with the database?", a: "Treat it as a derived view: stream changes via CDC or an outbox into an idempotent indexer, monitor lag, and support full rebuilds with alias swaps." },
  ],
  references: [
    { title: "Elasticsearch guide: Text analysis", url: "https://www.elastic.co/docs/manage-data/data-store/text-analysis" },
    { title: "Elastic blog: Practical BM25", url: "https://www.elastic.co/blog/practical-bm25-part-2-the-bm25-algorithm-and-its-variables" },
  ],
};

const COUNTERS: DeepDive = {
  id: "hld-distributed-counters",
  title: "Distributed counters: likes, views and stock at high write rates",
  minutes: 22,
  goal: "Count at very high write rates without a hot row: sharded counters, buffered/batched increments, approximate counting (HyperLogLog, Count-Min Sketch), and exact counters where correctness matters (stock).",
  prereqs: ["Concurrency control", "Redis hot keys"],
  sections: [
    {
      heading: "Start here: why counting is hard at scale",
      blocks: [
        { kind: "prose", md: "`UPDATE posts SET likes = likes + 1 WHERE id = 9` is perfect at 10 likes a second. At 50,000 a second on a viral post, every update locks the same row: they queue up, latency explodes, and the database burns CPU on lock contention.\n\n**Analogy.** One clicker counter at a stadium gate with 50,000 fans: a hopeless queue. Put clickers at 20 gates and add up the totals at the end." },
      ],
    },
    {
      heading: "Techniques",
      blocks: [
        { kind: "prose", md: "**1. Sharded counters.** Split one counter into N rows/keys; each increment picks a random shard; reads sum all N (and cache the sum briefly). Writes spread across N rows or Redis keys.\n\n**2. Buffer and batch.** Increment in memory or Redis, flush aggregated totals to the database every few seconds (`UPDATE ... SET likes = likes + 1734`). One write replaces thousands. Accept a small loss window on crash, or log increments to Kafka first.\n\n**3. Stream aggregation.** Publish 'like' events to Kafka; a stream processor (Kafka Streams/Flink) aggregates per post per window and writes totals. Exactly-once processing avoids double counting.\n\n**4. Approximate counting** when exact numbers don't matter:\n- Unique viewers: **HyperLogLog** (~12 KB per counter, ~0.8% error).\n- Top-K / heavy hitters: **Count-Min Sketch** + heap.\n- Display: '1.2M likes' doesn't need to be exact to the unit." },
        { kind: "code", caption: "Sharded counter in SQL", code: `CREATE TABLE like_counter_shards (
  post_id bigint, shard smallint, count bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (post_id, shard)
);

-- Increment: random shard 0..15
INSERT INTO like_counter_shards (post_id, shard, count) VALUES (:postId, :shard, 1)
ON CONFLICT (post_id, shard) DO UPDATE SET count = like_counter_shards.count + 1;

-- Read (cache for a few seconds)
SELECT COALESCE(SUM(count), 0) FROM like_counter_shards WHERE post_id = :postId;` },
      ],
    },
    {
      heading: "When the count must be exact: inventory",
      blocks: [
        { kind: "prose", md: "Likes can be approximate; **stock** can't oversell. Options:\n- Single-row atomic decrement with a condition (`WHERE qty > 0`) is fine up to thousands per second per SKU.\n- For flash sales: pre-split stock into buckets (e.g. 1,000 units into 10 buckets of 100) and decrement any bucket with stock: a sharded counter with a floor of zero per bucket.\n- Or reserve in Redis with a Lua script (`DECR` only if > 0) as a gate, then confirm in the database asynchronously, with reconciliation.\n- Use idempotency keys so retries don't double-decrement." },
        { kind: "callout", tone: "warn", title: "Idempotency for 'like' and 'unlike'", md: "A user double-tapping or a retried request must not count twice. Store the relationship (user liked post) with a unique key; count changes only when the relationship row is actually inserted or deleted." },
      ],
    },
  ],
  outcomes: { explain: ["Why hot rows fail", "Sharded, buffered, streamed and approximate counting"], implement: ["Sharded counter table", "Batched flush", "Bucketed inventory"], gaps: ["Redis-specific hot key handling is in 'Hot keys'"] },
  exercises: [
    { level: "Design", prompt: "Design YouTube-style view counts (billions/day) shown on video pages.", solution: "Emit view events to Kafka; stream-aggregate per video per minute (dedupe/fraud filtering), and write totals to a store (Cassandra/Bigtable counters or batched SQL updates). Pages read a cached total updated every few seconds or minutes. Exactness isn't needed in real time; eventual totals are reconciled." },
    { level: "Implement", prompt: "Make likes idempotent and still fast.", solution: "INSERT INTO post_likes(user_id, post_id) ON CONFLICT DO NOTHING; only if a row was inserted, increment a sharded/buffered counter. Unlike deletes the row and decrements only if a row was deleted." },
    { level: "Understand", prompt: "Why does a sharded counter make reads more expensive, and how do you fix that?", solution: "Reads must sum N shards instead of reading one row. Cache the summed value for a few seconds, or maintain a periodically materialised total; most counters tolerate slight staleness." },
  ],
  interview: [
    { q: "How do you count likes on a viral post?", a: "Avoid a single hot row: store like relationships idempotently, and maintain the count with sharded counters or buffered increments flushed in batches (or stream aggregation), with reads served from a briefly cached total.", bar: "Mentions hot-row contention and idempotency." },
    { q: "When is approximate counting acceptable?", a: "For analytics and display numbers (unique visitors, view counts, trending), using HyperLogLog or Count-Min Sketch. Not for money or inventory." },
    { q: "How do you prevent overselling under very high concurrency?", a: "Atomic conditional decrements, bucketed stock to spread contention, a Redis Lua gate in front of the DB with reconciliation, and idempotency keys for retries." },
  ],
  references: [
    { title: "Google Cloud docs: Distributed counters (Firestore)", url: "https://firebase.google.com/docs/firestore/solutions/counters" },
    { title: "Redis docs: HyperLogLog", url: "https://redis.io/docs/latest/develop/data-types/probabilistic/hyperloglogs/" },
  ],
};

const GEO: DeepDive = {
  id: "hld-geospatial",
  title: "Geospatial indexing: geohash, quadtrees, S2/H3 and 'nearby' queries",
  minutes: 26,
  goal: "Explain why plain lat/lng indexes don't answer 'nearby' well, how geohashes, quadtrees and S2/H3 cells turn 2-D search into 1-D lookups, and how to build 'drivers near me' with Redis GEO or PostGIS.",
  prereqs: ["Indexing", "Index types (GiST)"],
  sections: [
    {
      heading: "Start here: the 'nearby' problem",
      blocks: [
        { kind: "prose", md: "'Find drivers within 2 km of me' with an index on latitude and another on longitude doesn't work well: a range on latitude alone returns a thin strip around the whole planet, and intersecting two big ranges is slow. We need an index that keeps **nearby points close together**.\n\n**Analogy.** Postal codes. Instead of comparing exact coordinates, you divide the map into areas with codes; nearby houses share a code (or a prefix), so finding neighbours means looking up a few codes." },
      ],
    },
    {
      heading: "Three ways to divide the map",
      blocks: [
        { kind: "prose", md: "**Geohash.** Recursively split the world into a grid, interleaving latitude and longitude bits, encoded as a base-32 string. Longer strings are smaller cells: 5 characters ≈ 4.9 km × 4.9 km, 6 ≈ 1.2 km × 0.6 km, 7 ≈ 150 m. Points sharing a prefix are near each other, so a B-tree index on the geohash string turns 'nearby' into a prefix lookup. Edge problem: two points across a cell border can be metres apart with different prefixes, so always query the cell **and its 8 neighbours**.\n\n**Quadtree.** Split a square into 4 children only where there are many points: dense cities get small cells, oceans stay as one big cell. Good for in-memory indexes with uneven density (e.g. a driver-location service).\n\n**S2 (Google) and H3 (Uber).** Hierarchical cells on a sphere: S2 uses squares projected from a cube with a Hilbert curve; H3 uses hexagons, whose neighbours are all equidistant, which is great for aggregation (surge pricing by hexagon) and smoothing." },
        { kind: "trace", caption: "Finding drivers within 1 km with geohash", steps: [
          "Driver updates: compute geohash-6 of their location every 4 s, store in an index keyed by cell: cell 'tdr1y7' → {driver ids}.",
          "Rider at 12.9716, 77.5946 → geohash-6 'tdr1y7'.",
          "Fetch drivers in 'tdr1y7' and its 8 neighbours (~3.6 km × 1.8 km area).",
          "Compute exact distances for those candidates (Haversine), filter ≤ 1 km, sort by distance or ETA.",
          "If too few results, widen to geohash-5 cells; if too many, use geohash-7.",
        ] },
      ],
    },
    {
      heading: "Tools",
      blocks: [
        { kind: "code", caption: "Redis GEO and PostGIS", code: `# Redis GEO (a sorted set with geohash-encoded scores)
GEOADD drivers:blr 77.5946 12.9716 driver:42
GEOSEARCH drivers:blr FROMLONLAT 77.5950 12.9720 BYRADIUS 2 km ASC COUNT 20 WITHDIST
# Stale drivers: keep last-seen in a separate key with TTL, or rebuild per city every few seconds

-- PostGIS
CREATE INDEX ON restaurants USING GIST (location);        -- location geography(Point)
SELECT id, name, ST_Distance(location, ST_MakePoint(77.59, 12.97)::geography) AS m
FROM restaurants
WHERE ST_DWithin(location, ST_MakePoint(77.59, 12.97)::geography, 2000)
ORDER BY location <-> ST_MakePoint(77.59, 12.97)::geography
LIMIT 20;` },
        { kind: "prose", md: "- **Moving objects** (drivers, delivery partners): in-memory (Redis GEO, or a custom quadtree/H3 service) with frequent updates and TTLs; partition by city.\n- **Static places** (restaurants, stores): PostGIS, Elasticsearch `geo_point`/`geo_shape`, MongoDB 2dsphere.\n- **Aggregation and analytics**: H3 cells as group-by keys (demand per hexagon).\n- **Distance vs ETA**: straight-line distance is a filter; real ranking uses road-network ETAs from a routing service." },
      ],
    },
  ],
  outcomes: { explain: ["Why 2-D proximity needs special indexes", "Geohash prefixes and the neighbour problem", "Quadtrees, S2 and H3"], implement: ["Redis GEOSEARCH", "PostGIS ST_DWithin with GiST"], gaps: ["Full ride-matching design is in the ride booking system design problem"] },
  exercises: [
    { level: "Understand", prompt: "Why must a geohash query include the 8 neighbouring cells?", solution: "A point near a cell's edge can be closer to points in the adjacent cell than to most points in its own cell, but those neighbours have a different prefix. Querying only the own cell would miss them." },
    { level: "Design", prompt: "Design storage for 500,000 drivers sending locations every 4 seconds, with 'nearest 10 drivers' queries.", solution: "~125k updates/s: keep locations in memory, partitioned by city (Redis GEO per city shard, or an H3/quadtree service). Each update overwrites the driver's position and refreshes a last-seen TTL. Queries search the rider's cell + neighbours, filter by availability, rank by ETA. Persist location history asynchronously to a time-series store." },
    { level: "Understand", prompt: "Why does Uber's H3 use hexagons?", solution: "All six neighbours of a hexagon are the same distance from its centre (squares have diagonal neighbours farther away), which makes neighbourhood queries, smoothing and aggregation (e.g. surge pricing) more uniform." },
  ],
  interview: [
    { q: "How would you find restaurants near a user?", a: "Store points with a geospatial index (PostGIS GiST, Elasticsearch geo_point, or geohash prefixes), query the user's cell plus neighbours or a radius with ST_DWithin, then compute exact distance and rank, possibly by ETA.", bar: "Mentions the neighbour/edge issue or a spatial index." },
    { q: "Geohash vs quadtree?", a: "Geohash is a fixed grid encoded as string prefixes, easy to index in any database. Quadtrees adapt cell size to density, efficient in memory for uneven data but need custom code." },
    { q: "How do you handle rapidly moving objects?", a: "Keep only latest positions in memory with TTLs, partitioned by region, update frequently, and avoid writing every update to a disk database synchronously." },
  ],
  references: [
    { title: "Uber H3 documentation", url: "https://h3geo.org/docs/" },
    { title: "Redis docs: Geospatial", url: "https://redis.io/docs/latest/develop/data-types/geospatial/" },
  ],
};

export const REL_DIVES_3: DeepDive[] = [MULTI_REGION, SLO, OBSERVABILITY, TRACING];
export const SPECIALIZED_DIVES: DeepDive[] = [SEARCH, COUNTERS, GEO];
