import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   BACKEND (part 4) — Debugging scenarios: worked solutions
   Shown collapsed as "Worked solution" on exercise pages.
   ════════════════════════════════════════════════════════════════════ */

const LATENCY_SPIKE: DeepDive = {
  id: "be-dbg-latency-spike",
  title: "Worked solution: p99 latency spike after every deploy",
  minutes: 20,
  goal: "Investigate a 10-minute p99 latency doubling after each deploy, confirm the cause with metrics, and fix it with warm-up, pool pre-filling and gradual traffic shifting.",
  prereqs: ["JVM architecture", "Kubernetes fundamentals"],
  sections: [
    {
      heading: "Step 1: list hypotheses and the evidence for each",
      blocks: [
        { kind: "prose", md: "Symptom: after each rollout, p99 goes from 180 ms to ~400 ms for about 10 minutes, then recovers. p50 barely moves.\n\n| Hypothesis | What would confirm it |\n|---|---|\n| **JIT warm-up** (code interpreted until hot) | High `jvm.compilation.time` / JIT activity just after start; CPU higher than steady state for the same RPS; latency recovers gradually |\n| **Cold caches** (local Caffeine, Hibernate 2nd-level) | Cache hit ratio near 0 after start, climbing over minutes; more DB queries per request |\n| **Connection pools created lazily** | Hikari `connections.creation` time spikes; HTTP client connection establishment in traces (TLS handshakes) |\n| **Class loading / lazy beans** | First requests to each endpoint are very slow (seconds) |\n| **Autoscaling lag / fewer pods** | Pod count dips during rollout; CPU per pod spikes |\n| **GC with small initial heap** | GC logs show frequent collections as heap grows |" },
      ],
    },
    {
      heading: "Step 2: confirm with data",
      blocks: [
        { kind: "trace", caption: "What the investigation found", steps: [
          "Overlay deploy markers on Grafana: spikes start when new pods become Ready, not when old ones terminate.",
          "Per-pod latency: only new pods are slow; old pods are fine until drained.",
          "New pods' CPU is 2.5× steady state for the same RPS for ~8 minutes (JIT compiling, interpreted code).",
          "Caffeine price cache hit rate starts at 0% and reaches 92% after ~6 minutes; DB queries per request triple meanwhile.",
          "Traces show the first calls to the pricing API include 40–80 ms TLS handshakes (HTTP client pool empty).",
          "Conclusion: new pods receive full traffic share while cold (JIT + caches + connections). Readiness passes as soon as Spring starts.",
        ] },
      ],
    },
    {
      heading: "Step 3: fix and verify",
      blocks: [
        { kind: "prose", md: "1. **Warm up before ready**: an `ApplicationRunner` that, after startup, replays a few hundred representative requests against the app's own endpoints (or service methods) and pre-loads top-N cache entries; only then set readiness to ACCEPTING_TRAFFIC.\n2. **Pre-fill pools**: Hikari `minimumIdle = maximumPoolSize`; open HTTP client connections during warm-up.\n3. **Gradual traffic**: ALB slow start (`slow_start.duration_seconds`) or a service-mesh/Argo Rollouts canary so new pods get increasing traffic.\n4. **Faster JVM start**: CDS archive; consider generational ZGC if GC contributed.\n5. **Capacity during rollout**: `maxUnavailable: 0`, `maxSurge: 25%` so capacity never drops.\n\n**Verify**: compare p99 for the 15 minutes after deploy before and after the change across several deploys; target < 10% above steady state. Keep a dashboard panel 'p99 by pod age'." },
        { kind: "code", caption: "Warm-up before readiness", code: `@Component
class WarmUp implements ApplicationListener<ApplicationReadyEvent> {
  private final ApplicationEventPublisher events;
  private final PricingService pricing; private final ProductService products;
  WarmUp(ApplicationEventPublisher e, PricingService p, ProductService pr) { events = e; pricing = p; products = pr; }

  public void onApplicationEvent(ApplicationReadyEvent e) {
    AvailabilityChangeEvent.publish(events, this, ReadinessState.REFUSING_TRAFFIC);
    products.topSellerIds(500).forEach(id -> { products.get(id); pricing.price(id); });  // JIT + caches + connections
    AvailabilityChangeEvent.publish(events, this, ReadinessState.ACCEPTING_TRAFFIC);
  }
}` },
      ],
    },
  ],
  outcomes: { explain: ["Why new JVMs are slow", "How to separate hypotheses with per-pod metrics"], implement: ["Warm-up before readiness", "Slow start / canary"], gaps: ["Related lessons in the JVM, Spring and infrastructure modules"] },
  exercises: [
    { level: "Debug", prompt: "How would you tell whether the spike comes from new pods or from reduced capacity during the rollout?", solution: "Break latency and CPU down by pod (or pod age): if only new pods are slow while old ones are fine, it's warm-up; if all pods slow down and CPU per pod rises while pod count dips, it's capacity." },
    { level: "Implement", prompt: "Why is setting readiness after warm-up better than a fixed initialDelaySeconds?", solution: "A fixed delay doesn't guarantee hot code or loaded caches and wastes time when startup is fast; explicit readiness after warm-up ties traffic to the actual warmed state." },
    { level: "Design", prompt: "What would you add to monitoring to catch this regression earlier?", solution: "Deployment markers on dashboards, p99 by pod age, cache hit rate and JIT compilation time per pod, and an alert on post-deploy SLO burn." },
  ],
  interview: [
    { q: "Why is latency worse right after a JVM service starts?", a: "Interpreted code before JIT compilation, lazy class loading, empty caches and connection pools; mitigate with warm-up before readiness, pre-filled pools, CDS/AOT and gradual traffic shifting.", bar: "Proposes verification by pod age." },
    { q: "How does an ALB slow start help?", a: "It ramps traffic to newly registered targets over a configured duration instead of sending them a full share immediately." },
    { q: "What would you check first for a post-deploy regression?", a: "Whether it's per-pod warm-up or a code change: compare new and old version latency at equal age, then look at traces for new slow spans." },
  ],
  references: [
    { title: "Spring Boot docs: Application availability", url: "https://docs.spring.io/spring-boot/reference/features/spring-application.html#features.spring-application.application-availability" },
    { title: "AWS docs: ALB slow start mode", url: "https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html#slow-start-mode" },
  ],
};

const OOMKILLED: DeepDive = {
  id: "be-dbg-oomkilled",
  title: "Worked solution: pod OOMKilled while the heap looks healthy",
  minutes: 20,
  goal: "Account for every JVM memory area, measure native memory with NMT, find the non-heap consumer, and fix limits and settings so the pod stays within its container memory.",
  prereqs: ["JVM memory areas"],
  sections: [
    {
      heading: "Step 1: understand what the kernel sees",
      blocks: [
        { kind: "prose", md: "Symptom: pods restart every few hours with `OOMKilled` (exit code 137). Heap dashboards show 60% usage, no OutOfMemoryError in logs.\n\nKey insight: the kernel kills the container when its **total RSS** exceeds the memory limit. Heap is only one part. With a 2 GiB limit and `-Xmx1600m`, only ~450 MB remain for everything else." },
        { kind: "code", caption: "Measure with Native Memory Tracking", code: `# add to JAVA_TOOL_OPTIONS (small overhead): -XX:NativeMemoryTracking=summary
kubectl exec order-7f9 -- jcmd 1 VM.native_memory summary
Total: reserved=3.9GB, committed=2.05GB
-  Java Heap  (committed=1600MB)
-  Class      (committed=165MB)    metaspace
-  Thread     (committed=260MB)    ~250 threads x 1MB stacks
-  Code       (committed=55MB)
-  GC         (committed=95MB)
-  Other      (committed=310MB)    <- direct ByteBuffers (Netty / Kafka / gRPC)

# take a baseline, wait an hour, diff to see what grows
jcmd 1 VM.native_memory baseline
jcmd 1 VM.native_memory summary.diff` },
      ],
    },
    {
      heading: "Step 2: find what grows",
      blocks: [
        { kind: "trace", caption: "Investigation", steps: [
          "Committed total 2.05 GB vs 2 GiB limit: the pod is at the edge even before growth.",
          "summary.diff over 2 hours: 'Other' (direct memory) +180 MB, 'Thread' +60 MB.",
          "Thread count metric (jvm.threads.live) climbs from 190 to 250: an unbounded executor (Executors.newCachedThreadPool) used for report generation creates threads under bursts.",
          "Direct memory: a WebClient/Netty client is created per request instead of being shared, each allocating its own pooled buffers and event loop.",
          "Also glibc malloc arenas: with many threads, RSS exceeds NMT's total by ~150 MB (known glibc behaviour).",
        ] },
      ],
    },
    {
      heading: "Step 3: fix and guard",
      blocks: [
        { kind: "prose", md: "1. **Right-size heap relative to the container**: replace `-Xmx1600m` with `-XX:MaxRAMPercentage=70` (≈1.4 GB of 2 GiB).\n2. **Bound threads**: replace the cached thread pool with a bounded `ThreadPoolTaskExecutor` (core=max=16, queue=200). Consider `-Xss512k` if deep stacks aren't needed.\n3. **Reuse the HTTP client**: one `WebClient`/`HttpClient` bean shared across requests.\n4. **Cap direct memory**: `-XX:MaxDirectMemorySize=256m` so leaks surface as a Java error with a stack trace instead of a silent OOMKill.\n5. **malloc arenas**: `MALLOC_ARENA_MAX=2` env var (or use jemalloc) to reduce fragmentation.\n6. **Fail loudly**: `-XX:+ExitOnOutOfMemoryError` and heap dump on OOM to a volume.\n7. **Monitor**: container RSS (`container_memory_working_set_bytes`) vs limit, thread count, direct buffer pool usage (`jvm.buffer.memory.used`); alert at 85% of limit.\n\n**Verify**: run a soak test for 24 h at peak load; RSS should plateau well below the limit." },
        { kind: "callout", tone: "info", title: "Exit code 137", md: "137 = 128 + 9 (SIGKILL). In Kubernetes, `kubectl describe pod` shows `Reason: OOMKilled`. A JVM OutOfMemoryError is different: the JVM itself ran out of heap and threw an exception." },
      ],
    },
  ],
  outcomes: { explain: ["Container memory vs heap", "Using NMT baselines and diffs"], implement: ["MaxRAMPercentage, bounded executors, shared clients, direct memory caps"], gaps: ["Related lessons in the JVM, Spring and infrastructure modules"] },
  exercises: [
    { level: "Debug", prompt: "What's the difference between OOMKilled and java.lang.OutOfMemoryError?", solution: "OOMKilled means the kernel killed the container for exceeding its cgroup memory limit (any memory type, no Java exception). OutOfMemoryError is thrown by the JVM when a specific area (heap, metaspace, direct memory, threads) can't allocate within its own limit." },
    { level: "Implement", prompt: "Why set MaxDirectMemorySize explicitly?", solution: "By default it equals the max heap, so direct buffer leaks can grow until the container is killed. A cap makes the JVM throw an OutOfMemoryError with a stack trace pointing at the allocator, which is far easier to debug." },
    { level: "Design", prompt: "What alert would have caught this before restarts?", solution: "Working-set memory above ~85% of the container limit for 10 minutes, plus trends on thread count and direct buffer usage." },
  ],
  interview: [
    { q: "Your pod is OOMKilled but heap is at 60%. What do you do?", a: "Account for non-heap memory (metaspace, thread stacks, code cache, direct buffers, GC, malloc), measure with NMT baselines/diffs, find what grows (threads, direct buffers), then bound it and size heap with MaxRAMPercentage leaving headroom.", bar: "Uses NMT and names non-heap areas." },
    { q: "How many threads can cause memory issues?", a: "Each platform thread reserves a stack (~1 MB default) plus native structures; hundreds of threads add hundreds of MB outside the heap." },
    { q: "What is MALLOC_ARENA_MAX?", a: "A glibc setting limiting per-thread malloc arenas; lowering it reduces native memory fragmentation in JVMs with many threads." },
  ],
  references: [
    { title: "Oracle: Native Memory Tracking", url: "https://docs.oracle.com/en/java/javase/21/vm/native-memory-tracking.html" },
    { title: "Kubernetes docs: Assign memory resources", url: "https://kubernetes.io/docs/tasks/configure-pod-container/assign-memory-resource/" },
  ],
};

const POOL_EXHAUSTION: DeepDive = {
  id: "be-dbg-pool-exhaustion",
  title: "Worked solution: connection pool exhaustion",
  minutes: 18,
  goal: "Find what holds database connections too long using Hikari metrics, leak detection and traces; fix remote calls inside transactions; and add guardrails.",
  prereqs: ["Connection pooling", "Spring transactions"],
  sections: [
    {
      heading: "Step 1: read the pool metrics",
      blocks: [
        { kind: "prose", md: "Symptom: during peak, requests fail with `HikariPool-1 - Connection is not available, request timed out after 30000ms`. The database CPU is only 30%.\n\nThe DB isn't overloaded, so connections are probably **held but idle**: borrowed by threads doing something else.\n\nDashboards:\n- `hikaricp.connections.active` = 10 (max) for minutes; `pending` = 80+.\n- `hikaricp.connections.usage` p99 = 2.8 s while typical queries take 5 ms. Connections are held ~500× longer than the SQL needs." },
      ],
    },
    {
      heading: "Step 2: find who holds them",
      blocks: [
        { kind: "trace", caption: "Investigation", steps: [
          "Enable leak-detection-threshold=2000: logs show stack traces of connections held > 2 s, all from CheckoutService.placeOrder.",
          "placeOrder is @Transactional and calls paymentClient.charge() (HTTP, p99 2.5 s) between two repository calls.",
          "The transaction (and its connection) is open for the whole HTTP call. With 10 connections, max throughput ≈ 10 / 2.5 s = 4 checkouts/s.",
          "Traces confirm: span 'POST /charge' sits inside span 'transaction'.",
          "Bonus finding: spring.jpa.open-in-view=true keeps connections through JSON rendering on other endpoints.",
        ] },
      ],
    },
    {
      heading: "Step 3: fix and add guardrails",
      blocks: [
        { kind: "code", caption: "Move the remote call out of the transaction", code: `public OrderResult placeOrder(Cart cart) {
  Order order = tx.execute(s -> orders.save(Order.pending(cart)));        // short tx #1

  PaymentResult pay = paymentClient.charge(order.id(), cart.total());     // no connection held

  return tx.execute(s -> {                                                 // short tx #2
    Order o = orders.findById(order.id()).orElseThrow();
    o.markPayment(pay);                                                    // PAID or FAILED
    outbox.save(OrderEvents.paymentResult(o));
    return OrderResult.from(o);
  });
}
// + reconciler for orders stuck in PENDING (crash between steps), idempotency key = order id` },
        { kind: "prose", md: "**Guardrails:**\n- `spring.jpa.open-in-view=false`.\n- `connection-timeout: 2000` so requests fail fast instead of hanging 30 s and exhausting Tomcat threads too.\n- Keep leak detection on (at a higher threshold, e.g. 10 s) in production.\n- Alerts on `pending > 0` for 1 minute and `usage` p99 > 200 ms.\n- Code review rule / ArchUnit test: no HTTP clients called from `@Transactional` methods.\n- Timeouts on the payment client (connect 1 s, read 3 s) and a circuit breaker.\n\n**Verify**: load test at 3× peak: `usage` p99 ≈ query time (~10 ms), pending stays 0, checkout throughput limited by payment provider rather than the pool." },
        { kind: "callout", tone: "warn", title: "Don't just raise the pool size", md: "Raising the pool to 50 would hide the bug until traffic grew again, and 50 × N pods could exceed the DB's connection limit." },
      ],
    },
  ],
  outcomes: { explain: ["Reading active/pending/usage metrics", "Why remote calls in transactions starve pools"], implement: ["Two short transactions around a remote call", "Leak detection and alerts"], gaps: ["Related lessons in the JVM, Spring and infrastructure modules"] },
  exercises: [
    { level: "Debug", prompt: "DB CPU is low but the pool is exhausted. What does that tell you?", solution: "Connections are being held while not executing SQL: long transactions doing remote calls, slow application logic, open-in-view during rendering, or leaked connections never returned." },
    { level: "Implement", prompt: "What happens if the service crashes between the payment call and transaction #2?", solution: "The order remains PENDING though payment may have succeeded. A reconciler queries the payment provider by idempotency key (order id) for stale PENDING orders and completes or fails them." },
    { level: "Design", prompt: "Compute max throughput with pool 10 and 2.5 s connection hold time.", solution: "By Little's Law, throughput = concurrency / time = 10 / 2.5 s = 4 requests per second per instance, regardless of CPU." },
  ],
  interview: [
    { q: "How do you debug 'Connection is not available, request timed out'?", a: "Check pool active/pending/usage metrics; if usage time is far above query time, enable leak detection and traces to find code holding connections (remote calls in transactions, open-in-view, leaks); fix by shortening transactions.", bar: "Doesn't just increase pool size." },
    { q: "Why is open-in-view risky?", a: "It keeps the persistence context and often the connection open for the entire request including rendering, holding connections longer and hiding lazy-loading queries in the view layer." },
    { q: "What does Little's Law tell you about pools?", a: "Required connections = throughput × hold time; reducing hold time is the most effective way to increase capacity." },
  ],
  references: [
    { title: "HikariCP: Configuration (leakDetectionThreshold)", url: "https://github.com/brettwooldridge/HikariCP#gear-configuration-knobs-baby" },
    { title: "Vlad Mihalcea: The Open Session In View anti-pattern", url: "https://vladmihalcea.com/the-open-session-in-view-anti-pattern/" },
  ],
};

const KAFKA_LAG: DeepDive = {
  id: "be-dbg-kafka-lag",
  title: "Worked solution: Kafka consumer lag keeps growing",
  minutes: 22,
  goal: "Diagnose growing lag by comparing produce rate with consume throughput, find per-record bottlenecks and rebalance storms, and fix with batching, parallelism within ordering constraints and scaling.",
  prereqs: ["Kafka consumer groups", "Kafka offsets"],
  sections: [
    {
      heading: "Step 1: quantify the gap",
      blocks: [
        { kind: "prose", md: "Symptom: lag on `order-events` (12 partitions) grows from 0 to 2 million during 7–10 PM and takes hours to recover. Six consumer instances.\n\nLag grows when **produce rate > consume rate**. Measure both:\n- Produce rate at peak: 3,000 records/s.\n- Consume rate: 6 instances × 2 partitions each; each consumer processes ~200 records/s → 1,200 records/s. Deficit 1,800/s.\n- Per-record processing time: 1 / 200 = **5 ms**, consumed one record at a time." },
        { kind: "code", caption: "Check lag and assignments", code: `kafka-consumer-groups.sh --bootstrap-server $BROKERS --describe --group order-projector
GROUP            TOPIC         PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG     CONSUMER-ID
order-projector  order-events  0          88120311        88301115        180804  consumer-1-...
order-projector  order-events  1          87990002        88250010        260008  consumer-1-...
...
# Also check: are all partitions assigned? Is lag uneven (hot partition / skewed key)?` },
      ],
    },
    {
      heading: "Step 2: find the bottleneck",
      blocks: [
        { kind: "trace", caption: "Investigation", steps: [
          "Traces of record processing: each record does a DB upsert (2 ms) + HTTP call to the loyalty service (3 ms), sequentially.",
          "Consumer logs show rebalances every few minutes at peak: max.poll.records=500 × 5 ms = 2.5 s per poll normally, but when loyalty slows to 600 ms, a batch takes minutes and exceeds max.poll.interval.ms (300 s). The consumer is kicked out, partitions reassigned, uncommitted work reprocessed.",
          "Partition count 12 limits parallelism to 12 consumers; scaling beyond doesn't help.",
          "One partition has 3× the lag: a hot key (a marketplace seller with huge order volume).",
        ] },
      ],
    },
    {
      heading: "Step 3: fix",
      blocks: [
        { kind: "prose", md: "1. **Batch the database work**: process records per poll in a batch listener; one multi-row upsert per batch (JDBC batch) instead of 500 single upserts. DB time per record drops from 2 ms to ~0.1 ms.\n2. **Get the HTTP call off the hot path**: loyalty updates go to their own topic consumed by a separate group (independent lag and failure), or call loyalty in parallel with bounded concurrency.\n3. **Parallelise within a partition by key** where ordering is only per key: Confluent Parallel Consumer, or Spring Kafka with a keyed executor, preserving per-key order and committing only contiguous completed offsets.\n4. **Stop rebalance storms**: smaller `max.poll.records` (e.g. 100), timeouts on downstream calls, cooperative-sticky assignor (or the new consumer protocol), static membership (`group.instance.id`) to avoid rebalances on restarts.\n5. **Scale**: increase partitions (e.g. 12 → 48) for future headroom (note: changes key→partition mapping for new records), then scale consumers; KEDA autoscaling on lag.\n6. **Hot key**: if order per seller isn't required, add a sub-key; else isolate that seller to a dedicated topic/partition handling.\n\n**Verify**: at peak, consume rate ≥ 1.5× produce rate; lag returns to near zero within minutes; no rebalances logged; alert on lag in time (seconds behind) rather than raw count." },
        { kind: "callout", tone: "info", title: "Measure lag in time", md: "2 million records means little without rates. 'Consumer is 4 minutes behind' (via kafka-lag-exporter / Burrow / Confluent metrics) maps directly to user impact and SLOs." },
      ],
    },
  ],
  outcomes: { explain: ["Lag as produce vs consume rate", "max.poll.interval.ms rebalance storms", "Partition count as the parallelism cap"], implement: ["Batch listeners and bulk upserts", "Keyed parallel processing", "Lag-based autoscaling"], gaps: ["Related lessons in the JVM, Spring and infrastructure modules"] },
  exercises: [
    { level: "Debug", prompt: "Adding more consumer instances beyond 12 didn't reduce lag. Why?", solution: "A consumer group can have at most one active consumer per partition; with 12 partitions, extra instances sit idle. Increase partitions or parallelise processing within each consumer." },
    { level: "Understand", prompt: "How do slow downstream calls cause repeated rebalances?", solution: "If processing one poll's records exceeds max.poll.interval.ms, the consumer is considered dead and removed from the group; its partitions are reassigned and uncommitted records are reprocessed, wasting more time and causing more rebalances." },
    { level: "Design", prompt: "How do you keep per-order ordering while processing in parallel?", solution: "Partition by order id, and within a consumer dispatch records to workers by hash of the key so the same key always goes to the same worker sequentially; commit offsets only up to the lowest fully processed offset per partition." },
  ],
  interview: [
    { q: "Consumer lag keeps growing. What do you check?", a: "Produce vs consume rate, per-record processing time and its breakdown (DB, HTTP), partition count vs consumers, uneven lag per partition (hot keys), rebalances and max.poll settings, then batch, parallelise, offload slow work and scale.", bar: "Quantifies rates." },
    { q: "What limits consumer parallelism in Kafka?", a: "The number of partitions in the topic for a single consumer group, unless you parallelise within a consumer." },
    { q: "What is static membership?", a: "Setting group.instance.id so a restarting consumer rejoins with the same identity within session timeout without triggering a rebalance." },
  ],
  references: [
    { title: "Confluent Parallel Consumer (GitHub)", url: "https://github.com/confluentinc/parallel-consumer" },
    { title: "Apache Kafka docs: Consumer configs", url: "https://kafka.apache.org/documentation/#consumerconfigs" },
  ],
};

const DUP_PAYMENTS: DeepDive = {
  id: "be-dbg-duplicate-payments",
  title: "Worked solution: duplicate payment events",
  minutes: 24,
  goal: "Trace every place duplicates enter a payment flow (client retries, producer retries, consumer redelivery, webhook redelivery), make each side effect idempotent, and measure duplicates.",
  prereqs: ["Idempotency", "Kafka delivery semantics"],
  sections: [
    {
      heading: "Step 1: map where duplicates can be introduced",
      blocks: [
        { kind: "trace", caption: "The flow and its duplicate sources", steps: [
          "Mobile app → POST /payments. Duplicate source: user double-taps; app retries after a timeout.",
          "Payment service → Razorpay/Stripe. Duplicate source: our HTTP retry after a timeout that actually succeeded.",
          "Provider → our webhook /payments/webhook. Duplicate source: provider redelivers until it gets a 2xx (and may deliver twice even then).",
          "Payment service → Kafka 'PaymentSucceeded'. Duplicate source: producer retry without idempotence; publishing from both the API path and the webhook path.",
          "Consumers (email, loyalty) → side effects. Duplicate source: rebalance or crash after processing but before committing offsets (at-least-once).",
        ] },
        { kind: "prose", md: "Evidence from the incident: duplicate emails correlate with consumer rebalances during a deploy (crash after send, before commit), and some duplicates came from the same payment being published by both the synchronous response path and the webhook handler." },
      ],
    },
    {
      heading: "Step 2: make every hop idempotent",
      blocks: [
        { kind: "prose", md: "| Hop | Fix |\n|---|---|\n| Client → API | `Idempotency-Key` header per checkout attempt; server stores key + response; duplicates get the stored response |\n| API → provider | Pass our idempotency key (payment intent id) to the provider; on timeout, query status instead of blind retry |\n| Webhook | Dedupe by provider event id (unique constraint); state transition `PENDING → SUCCEEDED` guarded with `WHERE status='PENDING'`; return 200 for already-processed events |\n| Publishing | Publish `PaymentSucceeded` only when the guarded state transition actually changed a row, via the outbox in the same transaction; producer `enable.idempotence=true` |\n| Consumers | Dedupe table keyed by (consumer, paymentId) in the same transaction as the side effect, or naturally idempotent writes (`INSERT loyalty_credit ... ON CONFLICT (payment_id) DO NOTHING`) |\n| Email | Record `email_sent(payment_id, template)` with a unique constraint before calling the email provider; use provider idempotency where available |" },
        { kind: "code", caption: "Single source of truth for 'payment succeeded'", code: `@Transactional
public void markSucceeded(String paymentId, String providerEventId) {
  if (processedEvents.insertIfAbsent(providerEventId) == 0) return;     // duplicate webhook

  int changed = jdbc.update(
      "UPDATE payments SET status='SUCCEEDED', updated_at=now() WHERE id=? AND status='PENDING'",
      paymentId);
  if (changed == 1) {                                                    // only the first transition emits
    outbox.save(new PaymentSucceeded(paymentId));                        // same transaction
  }
}
// Both the API response path and the webhook call markSucceeded(); only one emits the event.` },
      ],
    },
    {
      heading: "Step 3: detect and alert",
      blocks: [
        { kind: "prose", md: "- Metric `duplicates_ignored_total{consumer=...}`: should be low and stable; spikes indicate upstream problems (rebalances, retries).\n- Daily reconciliation: count of loyalty credits vs succeeded payments; emails sent vs succeeded payments; provider settlement report vs our ledger.\n- Alert if any payment has more than one credit/email (query on unique business keys).\n- Customer remediation for the incident: reverse duplicate loyalty points with an audit trail and an apology note.\n\n**Acceptance:** replaying the entire day's events through consumers changes nothing (idempotent), and chaos tests killing consumers mid-batch produce zero duplicate side effects." },
        { kind: "callout", tone: "success", title: "Principle", md: "You can't prevent duplicate *delivery* in distributed systems; you make duplicate *effects* impossible. At-least-once delivery + idempotent processing = effectively once." },
      ],
    },
  ],
  outcomes: { explain: ["Every source of duplicates in a payment flow", "Why exactly-once delivery isn't the fix"], implement: ["Idempotency keys, webhook dedupe, guarded transitions, outbox, consumer dedupe"], gaps: ["Related lessons in the JVM, Spring and infrastructure modules"] },
  exercises: [
    { level: "Debug", prompt: "Duplicate emails appear only during deploys. What's the likely cause?", solution: "Consumers are stopped or rebalanced after sending emails but before committing offsets, so the new owner reprocesses those records. Make the email consumer idempotent with a dedupe record per payment and template, and shut down consumers gracefully to commit progress." },
    { level: "Implement", prompt: "Why guard the status update with WHERE status='PENDING'?", solution: "It makes the transition idempotent and race-safe: only the first caller changes the row (1 row affected) and emits the event; concurrent or repeated callers affect 0 rows and do nothing." },
    { level: "Design", prompt: "How would you prove the system is now idempotent?", solution: "Replay a day's events into staging consumers and check side effects are unchanged; run chaos tests killing consumers mid-batch; inject duplicate webhooks and client retries; reconcile counts of business effects against unique payments." },
  ],
  interview: [
    { q: "How do you prevent duplicate charges and duplicate side effects?", a: "Idempotency keys at the API and towards the payment provider, webhook event dedupe, guarded state transitions as the single source of truth, outbox publishing on actual transitions, idempotent consumers with dedupe keys, and reconciliation.", bar: "Covers every hop." },
    { q: "Does Kafka exactly-once solve this?", a: "Only within Kafka read-process-write; external side effects like emails, DB writes in other systems and provider calls still need idempotency." },
    { q: "How should a webhook handler respond to a duplicate event?", a: "Detect it via the provider event id, do nothing, and return 2xx so the provider stops retrying." },
  ],
  references: [
    { title: "Stripe docs: Webhooks best practices (duplicate events)", url: "https://docs.stripe.com/webhooks#handle-duplicate-events" },
    { title: "Stripe docs: Idempotent requests", url: "https://docs.stripe.com/api/idempotent_requests" },
  ],
};

const SLOW_QUERY: DeepDive = {
  id: "be-dbg-slow-query",
  title: "Worked solution: slow query after data growth",
  minutes: 20,
  goal: "Diagnose an order-history query that degraded from 20 ms to 4 s at 200M rows using EXPLAIN ANALYZE, fix it with the right composite index and keyset pagination, and roll out safely with CREATE INDEX CONCURRENTLY.",
  prereqs: ["Query execution", "Indexing"],
  sections: [
    {
      heading: "Step 1: get the plan",
      blocks: [
        { kind: "code", caption: "The query and its plan", code: `SELECT id, status, total, created_at
FROM orders
WHERE customer_id = $1 AND status IN ('PAID','SHIPPED','DELIVERED')
ORDER BY created_at DESC
OFFSET 40 LIMIT 20;

EXPLAIN (ANALYZE, BUFFERS) ...
Limit (actual time=4012.5..4012.6 rows=20)
  -> Sort (actual time=4012.4..4012.5 rows=60)  Sort Method: top-N heapsort
     -> Bitmap Heap Scan on orders (actual time=35.1..4005.9 rows=18234)
          Recheck Cond: (customer_id = 9182)
          Filter: (status = ANY (...))   Rows Removed by Filter: 412
          Heap Blocks: exact=17950       Buffers: shared read=18020    <- ~18k random disk reads
          -> Bitmap Index Scan on orders_customer_id_idx (rows=18646)` },
        { kind: "prose", md: "Reading the plan:\n- The only usable index is on `customer_id`, so Postgres fetches **all 18,646 orders** of this (large B2B) customer from the heap, scattered across ~18k pages read from disk, then sorts them to return 20.\n- At 20M rows, the table fit in cache; at 200M it doesn't, so those heap reads became disk reads: that's the jump from 20 ms to 4 s.\n- `OFFSET 40` means deeper pages read even more rows." },
      ],
    },
    {
      heading: "Step 2: fix the access path",
      blocks: [
        { kind: "code", caption: "Composite index matching filter + sort, and keyset pagination", code: `-- Equality column first, then the sort column; INCLUDE columns for index-only scans
CREATE INDEX CONCURRENTLY orders_customer_created_idx
  ON orders (customer_id, created_at DESC)
  INCLUDE (status, total);

-- Optional: partial index if most queries exclude cancelled/pending orders
-- CREATE INDEX CONCURRENTLY ... WHERE status IN ('PAID','SHIPPED','DELIVERED');

-- Keyset pagination instead of OFFSET
SELECT id, status, total, created_at
FROM orders
WHERE customer_id = $1
  AND status IN ('PAID','SHIPPED','DELIVERED')
  AND (created_at, id) < ($2, $3)              -- cursor from last row of previous page
ORDER BY created_at DESC, id DESC
LIMIT 20;

-- New plan: Index Only Scan using orders_customer_created_idx ... rows=20, actual time=0.09 ms` },
        { kind: "prose", md: "Now Postgres walks the index for this customer in `created_at` order and stops after 20 matching rows; with INCLUDE columns and a well-vacuumed table it doesn't touch the heap at all.\n\n**Longer term at 200M+ rows:** partition `orders` by month (range on `created_at`) so old partitions are cold and maintenance (vacuum, reindex) is per partition; archive orders older than N years to cheaper storage; ensure autovacuum keeps up so index-only scans stay effective." },
      ],
    },
    {
      heading: "Step 3: roll out safely",
      blocks: [
        { kind: "prose", md: "1. `CREATE INDEX CONCURRENTLY` builds without blocking writes (takes longer, can't run in a transaction; if it fails it leaves an INVALID index to drop and retry). Plain `CREATE INDEX` would lock writes on a 200M-row table for many minutes.\n2. Check disk space (index ~ several GB) and replication lag on replicas during the build.\n3. Deploy the API change to keyset pagination (cursor in the response), keeping OFFSET support briefly for old clients.\n4. Drop the now-redundant `orders_customer_id_idx` (the composite index's leading column covers it), after confirming no plans rely on it (`pg_stat_user_indexes.idx_scan`).\n5. Verify with `pg_stat_statements`: mean time for the query < 5 ms, p99 < 50 ms; add the query to a performance regression test with production-like data volumes." },
        { kind: "callout", tone: "info", title: "Why it was fine at 20M rows", md: "Many 'slow after growth' issues are working-set problems: the plan was always inefficient, but RAM hid it. Test with production-scale data and watch `shared read` vs `shared hit` in plans." },
      ],
    },
  ],
  outcomes: { explain: ["Reading a bitmap heap scan with many random reads", "Why growth exposed the problem"], implement: ["Composite index with INCLUDE", "Keyset pagination", "CREATE INDEX CONCURRENTLY rollout"], gaps: ["Related lessons in the JVM, Spring and infrastructure modules"] },
  exercises: [
    { level: "Understand", prompt: "Why put customer_id before created_at in the index?", solution: "The query filters by equality on customer_id and sorts by created_at; with customer_id first, all of one customer's entries are contiguous and already ordered by created_at, so the scan can stop after LIMIT rows." },
    { level: "Understand", prompt: "Why is OFFSET pagination slow on deep pages?", solution: "The database must find and discard all OFFSET rows before returning the page, so cost grows linearly with page depth. Keyset pagination seeks directly to the cursor position." },
    { level: "Debug", prompt: "CREATE INDEX CONCURRENTLY failed halfway. What now?", solution: "It leaves an INVALID index that still slows writes. Drop it (DROP INDEX CONCURRENTLY), fix the cause (e.g. a uniqueness violation, timeout, disk space) and run the build again." },
  ],
  interview: [
    { q: "A query got slow as the table grew. How do you fix it?", a: "Capture EXPLAIN (ANALYZE, BUFFERS), find the expensive node (often many heap reads or sorts), add an index matching filter and sort order (with INCLUDE for index-only scans), switch to keyset pagination, and roll out with CREATE INDEX CONCURRENTLY; consider partitioning long-term.", bar: "Mentions safe online index creation." },
    { q: "What does INCLUDE do in a Postgres index?", a: "Stores extra non-key columns in the index leaf entries so queries needing them can use index-only scans without affecting the key order." },
    { q: "Why might a query be fast in staging but slow in production?", a: "Different data volume and distribution, cold caches where the working set exceeds RAM, different statistics and plans, and concurrent load." },
  ],
  references: [
    { title: "PostgreSQL docs: CREATE INDEX (CONCURRENTLY)", url: "https://www.postgresql.org/docs/current/sql-createindex.html" },
    { title: "Use The Index, Luke: Pagination done the right way", url: "https://use-the-index-luke.com/no-offset" },
  ],
};

const REDIS_LATENCY: DeepDive = {
  id: "be-dbg-redis-latency",
  title: "Worked solution: Redis latency spikes",
  minutes: 20,
  goal: "Diagnose periodic 200 ms Redis spikes using SLOWLOG, big-key scans, fork timing and client metrics; correlate with jobs and deploys; and fix with SCAN, key redesign, persistence changes and monitoring.",
  prereqs: ["Redis internals"],
  sections: [
    {
      heading: "Step 1: collect evidence",
      blocks: [
        { kind: "code", caption: "Redis-side checks", code: `redis-cli SLOWLOG GET 20             # commands slower than slowlog-log-slower-than (10 ms default)
1) 1) (integer) 88121
   2) (integer) 1766400012
   3) (integer) 187334              # 187 ms!
   4) 1) "HGETALL"  2) "cart:sessions"
redis-cli --bigkeys                   # sampling scan for largest keys per type
redis-cli --latency-history -i 5      # latency over time from the client side
redis-cli INFO persistence | grep -E "rdb_last_bgsave|latest_fork_usec|aof_rewrite"
redis-cli INFO stats | grep -E "evicted_keys|expired_keys"
redis-cli LATENCY DOCTOR              # requires latency-monitor-threshold set` },
        { kind: "prose", md: "Findings:\n1. `HGETALL cart:sessions` takes ~190 ms: a single hash with 1.8 million fields (all users' carts in one key!). It's called by an admin dashboard that refreshes every 5 minutes.\n2. `latest_fork_usec: 410000`: BGSAVE every 5 minutes on a 28 GB instance blocks for ~400 ms during fork.\n3. Client metrics: Lettuce command latency p99 spikes align with both. Application timeouts at 100 ms turn into errors and retries, adding more load." },
      ],
    },
    {
      heading: "Step 2: fix each cause",
      blocks: [
        { kind: "prose", md: "**Big key:**\n- Redesign: one key per cart (`cart:{userId}` hash with TTL) instead of one giant hash. Each read touches only the user's small hash (listpack encoding, microseconds).\n- The admin dashboard should never read everything from Redis: compute stats from the database or maintain counters (`HINCRBY cart:stats ...`).\n- Delete the old giant key with `UNLINK` (background free), not `DEL`.\n\n**Fork latency:**\n- Move persistence to replicas (disable RDB on the primary) or disable it entirely if Redis is purely a cache that can be rebuilt.\n- Shard the dataset (Redis Cluster) so each node holds less memory → shorter forks.\n- Disable Transparent Huge Pages; ensure memory headroom for copy-on-write.\n\n**Client side:**\n- Timeouts with jittered retries and a cap; circuit breaker to fall back to the database for cache reads.\n- Connection pool sized properly; avoid blocking commands on shared connections." },
        { kind: "trace", caption: "Correlating with schedules", steps: [
          "Spikes every 5 minutes at :00, :05 → matches both the dashboard refresh cron and BGSAVE schedule (save 300 10).",
          "After moving the dashboard to DB-based stats: spikes drop to ~400 ms only at BGSAVE times.",
          "After disabling RDB on the primary and enabling it on a replica: p99 stable at ~1 ms.",
        ] },
      ],
    },
    {
      heading: "Step 3: prevent recurrence",
      blocks: [
        { kind: "prose", md: "- Rename or disable dangerous commands (`rename-command KEYS \"\"`) or restrict via ACLs.\n- Alert on SLOWLOG entries > 50 ms, `latest_fork_usec` > 100 ms, memory fragmentation and evictions.\n- Periodic big-key scans (`redis-cli --memkeys` / `MEMORY USAGE`) in CI against a staging snapshot.\n- Code review rule: no unbounded collections in a single key; collections must be bounded or paginated with HSCAN/SSCAN/ZRANGE with limits.\n- Dashboard: Redis p99 from the client perspective (Lettuce/Jedis metrics), not just server stats." },
        { kind: "callout", tone: "warn", title: "One slow command blocks everyone", md: "Because commands run on a single thread, a 190 ms command means every other client waits up to 190 ms. That's why one admin page could cause API timeouts across the site." },
      ],
    },
  ],
  outcomes: { explain: ["Big keys and single-thread blocking", "Fork latency from BGSAVE"], implement: ["SLOWLOG/bigkeys/latency tooling", "Key redesign and persistence on replicas"], gaps: ["Related lessons in the JVM, Spring and infrastructure modules"] },
  exercises: [
    { level: "Debug", prompt: "Why did an admin dashboard cause API timeouts for all users?", solution: "Its HGETALL on a 1.8M-field hash took ~190 ms on Redis's single command thread, blocking every other command for that time; APIs with 100 ms timeouts failed and retried." },
    { level: "Implement", prompt: "How should you delete a 2 GB key in production?", solution: "Use UNLINK (or enable lazyfree options) so memory is reclaimed in a background thread instead of blocking the main thread as DEL would." },
    { level: "Design", prompt: "Redis is used purely as a cache. What would you change about persistence?", solution: "Disable RDB/AOF on the primary (data can be rebuilt from the source of truth) to avoid fork latency and memory spikes; rely on replicas for availability and accept a cold cache after full failures, with stampede protection." },
  ],
  interview: [
    { q: "How do you troubleshoot Redis latency spikes?", a: "Check SLOWLOG for slow commands, scan for big keys, look at fork times and persistence schedule, evictions, network and client metrics; correlate spikes with cron jobs and deploys; fix commands/keys, move persistence, shard, and alert.", bar: "Mentions single-threaded blocking." },
    { q: "What are big keys and why are they bad?", a: "Keys holding very large values or collections; operations on them take long on the single thread, block other clients, cause uneven cluster memory and slow migrations and deletes." },
    { q: "Why does fork cause latency?", a: "Copying the page tables of a large process takes time on the main thread, and copy-on-write afterwards adds memory and CPU overhead." },
  ],
  references: [
    { title: "Redis docs: Diagnosing latency issues", url: "https://redis.io/docs/latest/operate/oss_and_stack/management/optimization/latency/" },
    { title: "Redis docs: SLOWLOG GET", url: "https://redis.io/docs/latest/commands/slowlog-get/" },
  ],
};

const CASCADING: DeepDive = {
  id: "be-dbg-cascading-failure",
  title: "Worked solution: cascading failure from one slow dependency",
  minutes: 22,
  goal: "Explain how a slow, non-critical recommendation service exhausted threads and pools and took down checkout, then contain it with timeouts, bulkheads, circuit breakers, fallbacks and retry budgets, verified by a chaos test.",
  prereqs: ["Circuit breakers", "Bulkheads", "Timeouts"],
  sections: [
    {
      heading: "Step 1: reconstruct the propagation path",
      blocks: [
        { kind: "trace", caption: "How a slow recommendations service took down checkout", steps: [
          "Recommendations' database slows; its p99 goes from 50 ms to 8 s.",
          "The product page service calls recommendations synchronously with the default HTTP client timeout (none / 30 s).",
          "Each product page request now holds a Tomcat thread for up to 30 s. At 400 req/s, all 200 threads are busy within a second.",
          "Checkout endpoints run in the same service and the same Tomcat thread pool: no threads left, so checkout requests queue and time out.",
          "Clients and the API gateway retry (3 attempts each), tripling load on an already saturated service.",
          "Health checks time out too; Kubernetes restarts pods (liveness), new cold pods get overwhelmed. Site-wide outage from a 'nice-to-have' widget.",
        ] },
      ],
    },
    {
      heading: "Step 2: contain the blast radius",
      blocks: [
        { kind: "code", caption: "Resilience4j: timeout, bulkhead, circuit breaker, fallback", code: `resilience4j:
  timelimiter.instances.recs.timeout-duration: 300ms
  bulkhead.instances.recs:                     # at most 20 concurrent calls to recommendations
    max-concurrent-calls: 20
    max-wait-duration: 0
  circuitbreaker.instances.recs:
    sliding-window-size: 50
    failure-rate-threshold: 50
    slow-call-duration-threshold: 300ms
    slow-call-rate-threshold: 50
    wait-duration-in-open-state: 30s
  retry.instances.recs.max-attempts: 1          # no retries for optional data

@CircuitBreaker(name = "recs", fallbackMethod = "popularItems")
@Bulkhead(name = "recs")
@TimeLimiter(name = "recs")
public CompletableFuture<List<Item>> recommendations(long userId) {
  return CompletableFuture.supplyAsync(() -> recsClient.forUser(userId), recsExecutor);
}
CompletableFuture<List<Item>> popularItems(long userId, Throwable t) {
  return CompletableFuture.completedFuture(popularCache.top20());   // cached, static fallback
}` },
        { kind: "prose", md: "**Layers of defence:**\n1. **Timeouts** on every outbound call (connect ~200 ms, read based on the dependency's p99 and your budget). Optional data gets a short timeout.\n2. **Bulkheads**: a dedicated, small executor/semaphore for recommendations so it can only consume 20 threads, never all 200. Even better, separate critical flows (checkout) into their own service or thread pool.\n3. **Circuit breaker** on failure and slow-call rates: fail fast while open, probe with half-open.\n4. **Fallbacks**: popular items, cached recommendations, or simply hide the widget.\n5. **Retry budgets**: no retries for optional calls; for critical calls, at most one retry with jittered backoff, and only at one layer (not gateway + client + service).\n6. **Load shedding** at the edge: reject excess requests early with 503 rather than queueing.\n7. **Liveness probes** that don't depend on downstream health to avoid restart storms.\n8. Make the widget **asynchronous**: load recommendations client-side after the page renders." },
      ],
    },
    {
      heading: "Step 3: verify with a chaos test",
      blocks: [
        { kind: "prose", md: "**Hypothesis**: with recommendations returning after 10 s (or failing 100%), checkout success rate stays ≥ 99.5% and p99 < 800 ms; product pages render without recommendations.\n\n**Method**: in staging under production-like load, inject 10 s latency into recommendations with toxiproxy/Chaos Mesh for 15 minutes; then 100% errors; then recovery.\n\n**Observe**: circuit breaker transitions (closed → open → half-open → closed), bulkhead rejections, Tomcat busy threads (should stay well below max), checkout SLO, error budgets; no pod restarts.\n\n**Abort condition**: checkout error rate > 2% for 2 minutes.\n\nRepeat as a regular game day; add the scenario to the runbook with the dashboards to watch." },
        { kind: "callout", tone: "success", title: "Principle", md: "A non-critical dependency must never be able to consume shared resources (threads, connections, retries) needed by critical paths. Isolate, time out, fail fast, degrade." },
      ],
    },
  ],
  outcomes: { explain: ["Thread exhaustion propagation", "Retry amplification", "Restart storms"], implement: ["Resilience4j timeout + bulkhead + circuit breaker + fallback", "Chaos test plan"], gaps: ["Related lessons in the JVM, Spring and infrastructure modules"] },
  exercises: [
    { level: "Debug", prompt: "Why did a slow recommendations service break checkout, which doesn't even use it?", solution: "Both endpoints share the same Tomcat thread pool; product page requests waiting on slow recommendations without timeouts occupied all threads, so checkout requests couldn't get a thread. Retries and restarts amplified the overload." },
    { level: "Design", prompt: "Where should retries happen in a gateway → service → dependency chain?", solution: "At one layer only, typically closest to the failing call, with a small attempt count, jittered backoff and a retry budget; other layers shouldn't retry, to avoid multiplicative amplification (3 × 3 × 3 = 27 attempts)." },
    { level: "Implement", prompt: "What fallback would you use for recommendations?", solution: "A cached list of popular or trending items per category, refreshed periodically, or hiding the widget entirely; never a call to another slow dependency." },
  ],
  interview: [
    { q: "How do you prevent cascading failures?", a: "Timeouts on all calls, bulkheads isolating dependencies and critical paths, circuit breakers on errors and slow calls, fallbacks/graceful degradation, controlled retries with budgets, load shedding, and probes that don't restart pods for downstream issues.", bar: "Explains thread exhaustion." },
    { q: "Circuit breaker vs bulkhead?", a: "A circuit breaker stops calling a failing dependency for a while; a bulkhead limits the resources (threads/connections) one dependency can use so it can't starve others." },
    { q: "How do you verify resilience patterns work?", a: "Chaos experiments injecting latency and errors under load in staging (and carefully in production), observing SLOs, breaker states and resource usage." },
  ],
  references: [
    { title: "Resilience4j documentation", url: "https://resilience4j.readme.io/docs" },
    { title: "AWS Builders' Library: Timeouts, retries and backoff with jitter", url: "https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/" },
  ],
};

export const BE_DIVES_4: DeepDive[] = [LATENCY_SPIKE, OOMKILLED, POOL_EXHAUSTION, KAFKA_LAG, DUP_PAYMENTS, SLOW_QUERY, REDIS_LATENCY, CASCADING];
