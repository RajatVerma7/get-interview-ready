import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   RELIABILITY (part 1) — Scaling, autoscaling, circuit breakers,
                          retries & backoff, timeouts, bulkheads
   ════════════════════════════════════════════════════════════════════ */

const SCALING: DeepDive = {
  id: "rel-scaling",
  title: "Horizontal vs vertical scaling: growing a system step by step",
  minutes: 22,
  goal: "Know when to scale up (bigger machine) versus out (more machines), what blocks horizontal scaling (state, the database), and the usual order of scaling steps for a web backend.",
  prereqs: ["Client-server basics", "Load balancers"],
  sections: [
    {
      heading: "Start here: bigger truck or more trucks?",
      blocks: [
        { kind: "prose", md: "- **Vertical scaling (scale up)**: give the server more CPU, RAM, faster disks. No code changes, but there's a ceiling (the biggest machine you can buy), it gets expensive fast, and it's still one machine that can fail.\n- **Horizontal scaling (scale out)**: run more servers behind a load balancer. Nearly unlimited and fault-tolerant, but the application must be designed for it.\n\n**Analogy.** Delivering more parcels: buy a bigger truck (vertical) until trucks don't come any bigger, or buy more trucks (horizontal), which needs a dispatcher and a way to split routes." },
      ],
    },
    {
      heading: "What stops you from scaling out",
      blocks: [
        { kind: "prose", md: "- **State in the app server**: in-memory sessions, local file uploads, in-process caches that must be consistent, scheduled jobs that run on every instance. Fix: move state to shared stores (Redis sessions, S3 files), make jobs single-run (ShedLock), accept per-instance caches with short TTLs.\n- **The database**: app servers are easy to multiply; the database is usually the bottleneck. Scale it with caching, read replicas, connection pooling, query tuning, then partitioning and sharding.\n- **Coordination**: anything needing a global lock or strict ordering limits parallelism.\n- **Per-request fan-out**: if each request calls 10 services, scaling one doesn't help." },
        { kind: "trace", caption: "A typical scaling journey for a Spring + Postgres app", steps: [
          "1 server running app + DB. Fine for a few hundred users.",
          "Split the DB onto its own machine; scale the DB vertically (it's the easiest win).",
          "Make the app stateless; run 2+ app instances behind a load balancer (also gives HA).",
          "Add Redis caching for hot reads and a CDN for static assets.",
          "Add read replicas; route read-only queries to them.",
          "Move slow work to queues (Kafka/SQS) and background workers.",
          "Partition big tables; finally shard the database or move specific data to specialised stores.",
        ] },
      ],
    },
    {
      heading: "When vertical is the right call",
      blocks: [
        { kind: "prose", md: "- Databases, where scaling out adds huge complexity: a bigger instance buys years of growth for a fraction of the engineering cost.\n- Early-stage products: one large machine is simpler to operate.\n- Workloads that need lots of memory in one place (in-memory analytics, big caches).\n\nA good interview answer: *'Scale up the database first because it's cheap in engineering effort, scale out the stateless tier from day one for availability, and plan the data partitioning before you hit the ceiling.'*" },
      ],
    },
  ],
  outcomes: { explain: ["Vertical vs horizontal trade-offs", "Why state and the database block scaling out"], implement: ["A staged scaling plan"], gaps: ["Data scaling is covered in Replication, Sharding and Partitioning"] },
  exercises: [
    { level: "Debug", prompt: "After adding a second app instance, users randomly lose their shopping carts. Why?", solution: "Carts were stored in in-memory HTTP sessions on each instance; requests now alternate between instances. Store sessions/carts in Redis (Spring Session) or the database so any instance can serve any request." },
    { level: "Design", prompt: "Your Postgres server is at 85% CPU with 90% reads. List the next three steps in order.", solution: "Find and fix the most expensive queries (indexes, N+1). Add caching for hot reads (Redis) and read replicas for read-only queries. Scale the primary vertically if still needed; partition or shard only after these." },
    { level: "Understand", prompt: "Why does horizontal scaling also improve availability?", solution: "With several instances behind a load balancer, one instance failing (or being deployed) doesn't take the service down; health checks remove it and the others keep serving." },
  ],
  interview: [
    { q: "Vertical vs horizontal scaling?", a: "Vertical adds resources to one machine: simple, but limited and a single point of failure. Horizontal adds machines: scalable and resilient, but requires stateless services, load balancing and data partitioning.", bar: "Mentions state and the database." },
    { q: "What prevents a service from scaling horizontally?", a: "Local state (sessions, files, caches), singleton jobs, sticky assumptions, and a shared database bottleneck or global locks." },
    { q: "When is vertical scaling right?", a: "For databases and stateful systems where scale-out is complex, for early products, and when a bigger machine is cheaper than the engineering work." },
  ],
  references: [{ title: "AWS Well-Architected: Reliability pillar", url: "https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/welcome.html" }],
};

const AUTOSCALING: DeepDive = {
  id: "rel-autoscaling",
  title: "Auto-scaling: matching capacity to load automatically",
  minutes: 20,
  goal: "Configure autoscaling on the right signal (RPS, queue lag, concurrency rather than only CPU), account for warm-up and cooldowns, and avoid scaling that makes a downstream outage worse.",
  prereqs: ["Horizontal vs vertical scaling"],
  sections: [
    {
      heading: "Start here: add servers when busy, remove when quiet",
      blocks: [
        { kind: "prose", md: "**Autoscaling** watches a metric and changes the number of instances to keep it near a target: Kubernetes HPA, AWS Auto Scaling Groups, KEDA for event-driven workloads.\n\n**Analogy.** A supermarket opening more checkout lanes when queues get long and closing them when it's quiet. Open lanes too late and queues explode; open and close them every minute and staff run back and forth for nothing." },
        { kind: "code", caption: "Kubernetes HPA on CPU and a custom metric", code: `apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata: { name: order-api }
spec:
  scaleTargetRef: { apiVersion: apps/v1, kind: Deployment, name: order-api }
  minReplicas: 3                    # HA floor, across zones
  maxReplicas: 40                   # protect downstreams and budget
  metrics:
    - type: Resource
      resource: { name: cpu, target: { type: Utilization, averageUtilization: 60 } }
    - type: Pods
      pods:
        metric: { name: http_requests_per_second }
        target: { type: AverageValue, averageValue: "150" }
  behavior:
    scaleUp:   { stabilizationWindowSeconds: 0,   policies: [{ type: Percent, value: 100, periodSeconds: 60 }] }
    scaleDown: { stabilizationWindowSeconds: 300, policies: [{ type: Percent, value: 20,  periodSeconds: 60 }] }` },
      ],
    },
    {
      heading: "Choosing the signal",
      blocks: [
        { kind: "prose", md: "- **CPU** is a lagging, indirect signal; fine for CPU-bound services, misleading for I/O-bound ones (threads waiting on the DB use little CPU while latency explodes).\n- **Requests per second per instance** or **concurrency** (in-flight requests) track load directly.\n- **Queue depth / consumer lag** for workers (KEDA scales Kafka consumers on lag, SQS workers on queue length). Remember the partition limit for Kafka consumer groups.\n- **Scheduled scaling** for known peaks (sales, 9 AM logins): scale before the spike." },
        { kind: "callout", tone: "warn", title: "Warm-up time", md: "A new JVM pod needs time to start, pass readiness, and warm up its JIT and connection pools; the first minute may be slow. Scale earlier (lower targets), keep a buffer, use readiness probes that reflect warm-up, and consider class data sharing or CRaC for faster starts." },
      ],
    },
    {
      heading: "When autoscaling makes things worse",
      blocks: [
        { kind: "prose", md: "- **Downstream bottleneck**: the database is slow, so latency rises, so the autoscaler adds 30 more pods, each opening a connection pool: the database gets more connections and more load and falls over. Cap max replicas and total connections, and scale on signals that reflect your own capacity, not a dependency's slowness.\n- **Flapping**: scaling up and down repeatedly. Use stabilisation windows and slower scale-down.\n- **Retry storms**: failing requests retried by clients look like more load. Fix the failure, don't scale into it.\n- **Cold caches**: new instances with empty local caches hit the DB harder." },
      ],
    },
  ],
  outcomes: { explain: ["Leading vs lagging scaling signals", "Warm-up, cooldown and flapping"], implement: ["HPA with CPU and RPS metrics", "KEDA lag-based scaling idea"], gaps: ["Protecting downstreams is in 'Bulkheads' and 'Backpressure'"] },
  exercises: [
    { level: "Design", prompt: "What would you autoscale a Kafka consumer on, and what's its limit?", solution: "Consumer lag (or time lag) per partition, e.g. with KEDA's Kafka scaler. The maximum useful replicas equals the number of partitions in the topic; beyond that, extra consumers sit idle." },
    { level: "Debug", prompt: "During a DB slowdown, the API scaled from 6 to 40 pods and the DB crashed with 'too many connections'. Explain and fix.", solution: "Slow DB → high latency/CPU waiting → autoscaler added pods → each pod's pool added connections → DB overwhelmed. Cap maxReplicas, size pools so pods × pool ≤ DB budget (or use PgBouncer), scale on RPS rather than latency, and add circuit breakers." },
    { level: "Implement", prompt: "A sale starts at 8 PM daily and traffic jumps 5× within a minute. How do you handle it?", solution: "Scheduled scale-up at 7:45 PM to the expected capacity (e.g. raise minReplicas via a CronJob or KEDA cron scaler), pre-warm caches, then let the HPA handle variation and scale down slowly after." },
  ],
  interview: [
    { q: "Which metric would you autoscale on?", a: "A leading indicator of load for that workload: RPS or concurrency for APIs, queue lag for workers, CPU only for CPU-bound services. Add scheduled scaling for predictable peaks.", bar: "Explains why CPU can mislead." },
    { q: "Why can autoscaling make a DB outage worse?", a: "More instances mean more connections and queries against a struggling database, amplifying the overload. Cap replicas and connections and protect the DB with breakers and bulkheads." },
    { q: "How do you prevent flapping?", a: "Stabilisation windows, slower scale-down policies, sensible targets with headroom, and metrics smoothed over time." },
  ],
  references: [
    { title: "Kubernetes docs: Horizontal Pod Autoscaling", url: "https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale/" },
    { title: "KEDA: Kubernetes event-driven autoscaling", url: "https://keda.sh/" },
  ],
};

const CIRCUIT: DeepDive = {
  id: "rel-circuit-breakers",
  title: "Circuit breakers: failing fast to let dependencies recover",
  minutes: 22,
  goal: "Explain the closed/open/half-open state machine, configure Resilience4j failure-rate and slow-call thresholds, and design meaningful fallbacks.",
  prereqs: ["Timeouts"],
  sections: [
    {
      heading: "Start here: the fuse box",
      blocks: [
        { kind: "prose", md: "When a dependency (payment gateway, recommendations service) is failing or very slow, every call to it wastes a thread and time, and hammering it stops it recovering. A **circuit breaker** watches calls and, when failures cross a threshold, **opens**: calls fail immediately (or go to a fallback) for a while. Then it lets a few trial calls through; if they succeed, it **closes** again.\n\n**Analogy.** A fuse in your house. When there's a fault, it trips to protect the wiring; you don't keep plugging in the kettle. After the fault is fixed, you reset it and try again." },
        { kind: "trace", caption: "The state machine", steps: [
          "CLOSED: calls pass through; the breaker records outcomes in a sliding window (e.g. the last 50 calls).",
          "Failure rate (or slow-call rate) exceeds the threshold, e.g. 50% → OPEN.",
          "OPEN: calls are rejected instantly with CallNotPermittedException → fallback. No load on the dependency.",
          "After waitDurationInOpenState (e.g. 30 s) → HALF_OPEN.",
          "HALF_OPEN: a few trial calls are allowed. Enough succeed → CLOSED. Failures → back to OPEN.",
        ] },
      ],
    },
    {
      heading: "Resilience4j in Spring Boot",
      blocks: [
        { kind: "code", caption: "Configuration and usage", code: `resilience4j:
  circuitbreaker:
    instances:
      pricing:
        sliding-window-type: COUNT_BASED
        sliding-window-size: 50
        minimum-number-of-calls: 20          # don't trip on 2 failures out of 3
        failure-rate-threshold: 50
        slow-call-duration-threshold: 800ms  # slow calls count as failures too
        slow-call-rate-threshold: 60
        wait-duration-in-open-state: 30s
        permitted-number-of-calls-in-half-open-state: 5
        record-exceptions: [java.io.IOException, java.util.concurrent.TimeoutException]
        ignore-exceptions: [com.shop.ProductNotFoundException]   # business errors aren't outages
  timelimiter:
    instances:
      pricing: { timeout-duration: 1s }

@CircuitBreaker(name = "pricing", fallbackMethod = "cachedPrice")
@TimeLimiter(name = "pricing")
public CompletableFuture<Price> price(String sku) {
    return CompletableFuture.supplyAsync(() -> pricingClient.get(sku), pricingExecutor);
}

private CompletableFuture<Price> cachedPrice(String sku, Throwable t) {
    return CompletableFuture.completedFuture(priceCache.lastKnown(sku).orElseThrow(() -> new PricingUnavailable(sku)));
}` },
        { kind: "callout", tone: "warn", title: "Order of decorators", md: "With annotations Resilience4j applies, from outermost: Retry → CircuitBreaker → RateLimiter → TimeLimiter → Bulkhead. So retries happen around the breaker: when it's open, retries fail fast too. Be deliberate: don't retry CallNotPermittedException in tight loops." },
      ],
    },
    {
      heading: "Designing fallbacks",
      blocks: [
        { kind: "prose", md: "A breaker without a sensible fallback just turns slow errors into fast errors. Good fallbacks:\n- **Cached / last known value**: prices from a few minutes ago (with a 'may have changed' note), cached recommendations.\n- **Default or empty**: no recommendations section, default shipping estimate.\n- **Queue for later**: accept the order and process payment asynchronously when the gateway recovers.\n- **Clear error** for critical paths that can't be faked: 'Payments are temporarily unavailable'.\n\nMonitor breaker state (`resilience4j_circuitbreaker_state`) and alert when a critical breaker stays open." },
      ],
    },
  ],
  outcomes: { explain: ["Closed, open, half-open", "Failure-rate vs slow-call thresholds", "Fallback design"], implement: ["Resilience4j breaker + time limiter config", "Fallback methods"], gaps: ["Combining with retries is in 'Retries with exponential backoff'"] },
  exercises: [
    { level: "Implement", prompt: "Configure a breaker for a payment gateway call. What's the fallback?", solution: "Count-based window ~50, minimum calls 20, failure threshold 50%, slow-call threshold at the gateway's p99 (e.g. 2 s), open for 30 s, 3–5 half-open trial calls; record timeouts and 5xx, ignore declines. Fallback: don't fake success; mark the order PAYMENT_PENDING and retry asynchronously, or show 'payment temporarily unavailable, try another method'." },
    { level: "Debug", prompt: "A breaker opens every time a few users request non-existent products. Why?", solution: "ProductNotFound (a 404 business result) is being recorded as a failure. Add it to ignore-exceptions so only infrastructure failures (timeouts, 5xx, connection errors) count." },
    { level: "Understand", prompt: "Why is minimum-number-of-calls important?", solution: "Without it, 1 failure out of the first 2 calls is a 50% failure rate and would trip the breaker during low traffic. A minimum makes the decision statistically meaningful." },
  ],
  interview: [
    { q: "How does a circuit breaker work?", a: "It tracks recent call outcomes; when the failure or slow-call rate passes a threshold it opens and rejects calls immediately (using a fallback) for a cool-off period, then half-opens to test a few calls and closes if they succeed.", bar: "States the three states and why it helps the dependency recover." },
    { q: "What should the fallback be when pricing is down?", a: "Last-known cached prices with a staleness limit and a UI note, or hide prices and disable checkout for affected items. Never invent prices; for checkout, re-validate when pricing returns." },
    { q: "Circuit breaker vs retry?", a: "Retries handle brief transient failures by trying again; breakers handle sustained failure by stopping calls. Used together, retries sit inside a budget and the breaker prevents retry storms against a dead service." },
  ],
  references: [
    { title: "Resilience4j docs: CircuitBreaker", url: "https://resilience4j.readme.io/docs/circuitbreaker" },
    { title: "Martin Fowler: CircuitBreaker", url: "https://martinfowler.com/bliki/CircuitBreaker.html" },
  ],
};

const RETRIES: DeepDive = {
  id: "rel-retries-backoff",
  title: "Retries with exponential backoff and jitter",
  minutes: 20,
  goal: "Retry only safe, transient failures with capped exponential backoff and full jitter, use retry budgets to stop retry storms across layers, and make writes idempotent so retrying is safe.",
  prereqs: ["Timeouts", "Idempotent consumers (helpful)"],
  sections: [
    {
      heading: "Start here: try again, but politely",
      blocks: [
        { kind: "prose", md: "Many failures are momentary: a dropped connection, a pod restarting, a brief 503. Retrying often succeeds. But retrying **immediately** and **in sync** with thousands of other clients hammers a struggling service exactly when it can least cope.\n\n**Exponential backoff** waits longer after each failure (100 ms, 200 ms, 400 ms…). **Jitter** randomises the wait so clients don't retry in lockstep.\n\n**Analogy.** A busy phone line. Redialling every second with everyone else keeps it jammed. Waiting a bit longer each time, and a random extra few seconds, gives the line a chance to clear." },
        { kind: "code", caption: "Full jitter", code: `// attempt = 0, 1, 2, ...
long backoffMs(int attempt) {
    long base = 100, cap = 5_000;
    long exp = Math.min(cap, base * (1L << attempt));     // 100, 200, 400, ... capped at 5 s
    return ThreadLocalRandom.current().nextLong(0, exp + 1);  // full jitter: random in [0, exp]
}` },
      ],
    },
    {
      heading: "What to retry, and what not to",
      blocks: [
        { kind: "prose", md: "**Retry**: connection resets, timeouts (careful: the request may have succeeded), 502/503/504, 429 (respect `Retry-After`), deadlocks and serialization failures in databases.\n\n**Don't retry**: 400/401/403/404/409/422 (the request itself is wrong), business rule failures, and **non-idempotent writes without an idempotency key**: a timed-out 'charge card' might have charged; retrying charges twice.\n\n**Make writes retry-safe**: send an `Idempotency-Key` header that the server stores with the result; repeated requests return the stored result instead of acting again." },
        { kind: "code", caption: "Spring Retry / Resilience4j", code: `resilience4j:
  retry:
    instances:
      inventory:
        max-attempts: 3                      # 1 try + 2 retries
        wait-duration: 100ms
        enable-exponential-backoff: true
        exponential-backoff-multiplier: 2
        enable-randomized-wait: true         # jitter
        randomized-wait-factor: 0.5
        retry-exceptions: [java.net.SocketTimeoutException, org.springframework.web.client.HttpServerErrorException]
        ignore-exceptions: [org.springframework.web.client.HttpClientErrorException]

@Retry(name = "inventory")
public Stock check(String sku) { return inventoryClient.get(sku); }` },
      ],
    },
    {
      heading: "Retry storms and budgets",
      blocks: [
        { kind: "trace", caption: "How retries multiply across layers", steps: [
          "Gateway retries 3×, API retries 3×, the service calling the DB retries 3×.",
          "One failing DB call becomes up to 3 × 3 × 3 = 27 attempts.",
          "During an outage, that multiplies load 27× on the component that's already failing.",
          "Fixes: retry at one layer only (usually the one closest to the failure), use retry budgets (e.g. retries ≤ 10% of requests), and pair with circuit breakers.",
          "Also respect the caller's deadline: don't retry if there isn't time left to succeed.",
        ] },
      ],
    },
  ],
  outcomes: { explain: ["Exponential backoff and full jitter", "Which errors are retryable", "Retry amplification"], implement: ["Resilience4j retry config", "Idempotency keys for safe write retries", "Retry budgets"], gaps: ["Kafka-specific retries are in 'Retry mechanisms'"] },
  exercises: [
    { level: "Understand", prompt: "Why is jitter essential?", solution: "Without it, clients that failed at the same moment retry at the same moments (100 ms, 200 ms…), creating synchronised waves that keep the service overloaded. Random delays spread retries evenly so the service can recover." },
    { level: "Debug", prompt: "Customers were charged twice during a payment-gateway slowdown. The client retried on timeout. Fix it.", solution: "The first request timed out on the client side but succeeded at the gateway. Send an idempotency key per payment attempt (e.g. order id + attempt) so the gateway de-duplicates retries, and treat timeouts as 'unknown' to be reconciled, not as failures." },
    { level: "Design", prompt: "Three layers each retry 3 times. Redesign the retry policy.", solution: "Retry only at the layer nearest the failing dependency (e.g. the service calling the DB) with 2 retries, backoff and jitter; outer layers don't retry (or only on connection errors before sending). Add a retry budget and circuit breakers, and propagate deadlines." },
  ],
  interview: [
    { q: "How should retries be implemented?", a: "Only for transient errors and idempotent operations (or with idempotency keys), with capped exponential backoff and jitter, a small maximum number of attempts, respect for deadlines and Retry-After, and at a single layer with a budget.", bar: "Mentions idempotency and jitter." },
    { q: "How do retries at three layers multiply load?", a: "Attempts multiply: 3 at each of three layers is up to 27 calls for one request, overwhelming a failing dependency. Retry at one layer and use budgets." },
    { q: "Should you retry a timeout?", a: "Only if the operation is idempotent or protected by an idempotency key, because a timeout means 'unknown outcome': the work may have completed." },
  ],
  references: [
    { title: "AWS Builders' Library: Timeouts, retries and backoff with jitter", url: "https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/" },
    { title: "AWS Architecture Blog: Exponential backoff and jitter", url: "https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/" },
  ],
};

const TIMEOUTS: DeepDive = {
  id: "rel-timeouts",
  title: "Timeouts: the most important line of resilience code",
  minutes: 18,
  goal: "Set connect and read timeouts on every remote call, choose values from latency percentiles, propagate deadlines, and understand how missing timeouts cause cascading failure.",
  prereqs: ["Client-server basics", "Thread pools basics"],
  sections: [
    {
      heading: "Start here: never wait forever",
      blocks: [
        { kind: "prose", md: "When you call another service, it might never answer: it's hung, the network dropped packets, a firewall silently ate the connection. Without a **timeout**, your thread waits forever. Under load, all threads end up waiting, and your service stops responding to everyone, even for requests that don't touch the broken dependency.\n\n**Analogy.** Calling a shop to ask about stock. If they put you on hold, you hang up after a few minutes and try something else. A caller who never hangs up can't do anything else all day." },
        { kind: "trace", caption: "How one hung dependency takes down a service", steps: [
          "Service A has 200 Tomcat threads; each request calls recommendations (normally 50 ms).",
          "Recommendations hangs. Default HTTP client read timeout: infinite (or 60 s+).",
          "At 100 req/s, all 200 threads are stuck within 2 seconds.",
          "New requests queue, then fail. Health checks time out; the orchestrator restarts pods; they fill up again.",
          "Service A is now down, and so are services that depend on A: a cascading failure.",
          "With a 300 ms timeout, each stuck call costs at most 300 ms, threads recycle, and A degrades instead of dying.",
        ] },
      ],
    },
    {
      heading: "Setting timeouts in Java",
      blocks: [
        { kind: "code", caption: "Spring RestClient / WebClient / JDBC", code: `// RestClient with the JDK HttpClient
HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofMillis(200)).build();
var factory = new JdkClientHttpRequestFactory(http);
factory.setReadTimeout(Duration.ofMillis(800));
RestClient client = RestClient.builder().requestFactory(factory).baseUrl("http://pricing").build();

// WebClient (Reactor Netty)
HttpClient netty = HttpClient.create()
    .option(ChannelOption.CONNECT_TIMEOUT_MILLIS, 200)
    .responseTimeout(Duration.ofMillis(800));

// Database: statement timeout so one slow query can't hold a connection forever
spring.jpa.properties.jakarta.persistence.query.timeout=3000       # ms
spring.datasource.hikari.connection-timeout=3000                   # wait for a pooled connection
# Postgres side: ALTER ROLE app SET statement_timeout = '5s';` },
      ],
    },
    {
      heading: "Choosing values and propagating deadlines",
      blocks: [
        { kind: "prose", md: "- **Start from the dependency's latency distribution**: a timeout a bit above its p99 (e.g. p99 = 300 ms → timeout 500 ms). Too tight and you fail healthy slow-ish requests; too loose and you hold threads.\n- **Connect timeout** short (100–500 ms in the same region); **read timeout** per operation.\n- **Budget down the call chain**: if the user-facing request has 2 s, and A calls B calls C, each layer's timeout must be shorter than its caller's, leaving time for a fallback.\n- **Propagate deadlines**: pass the remaining time (gRPC deadlines do this natively; for HTTP use a header like `X-Request-Deadline`) so downstream services stop work that nobody is waiting for.\n- **Timeouts + retries**: total time = attempts × timeout + backoff. Keep it within the caller's budget." },
        { kind: "callout", tone: "warn", title: "A timeout is not a failure confirmation", md: "When a write times out, the server may still have completed it. Treat the outcome as unknown: use idempotency keys and reconciliation rather than assuming it failed." },
      ],
    },
  ],
  outcomes: { explain: ["Why missing timeouts cascade", "Connect vs read timeouts", "Deadline propagation"], implement: ["Timeouts in RestClient, WebClient, JDBC and Hikari"], gaps: ["Fail-fast after repeated timeouts is in 'Circuit breakers'"] },
  exercises: [
    { level: "Design", prompt: "A checkout request has a 3 s budget and calls inventory (p99 200 ms), pricing (p99 300 ms) and payment (p99 1.2 s) in sequence. Choose timeouts.", solution: "Inventory ~400 ms, pricing ~500 ms, payment ~1.8 s: total worst case ~2.7 s, leaving a little time for the response. Prefer calling inventory and pricing in parallel to free up budget, and give payment one retry only if the budget remains and an idempotency key is used." },
    { level: "Debug", prompt: "A service's thread pool is always exhausted when an external tax API is slow, even though the tax call is wrapped in try/catch. Why?", solution: "try/catch doesn't limit waiting; with no read timeout, threads block until the slow API responds. Set connect/read timeouts (and a circuit breaker), and possibly isolate the tax calls in a bulkhead." },
    { level: "Understand", prompt: "Why should a downstream timeout be shorter than the caller's?", solution: "So the caller still has time to handle the failure (fallback, error message) before its own deadline; otherwise both time out together and the user gets a generic failure with no chance of degradation." },
  ],
  interview: [
    { q: "How do you choose a timeout for a downstream call?", a: "From the dependency's measured latency (slightly above p99), within the caller's overall budget, shorter than the caller's own timeout, with connect timeouts short. Revisit with real metrics.", bar: "Uses percentiles and budgets." },
    { q: "What happens to a thread pool when a dependency hangs with no timeout?", a: "Threads block indefinitely; the pool is exhausted, all requests queue or fail, health checks fail, and the failure cascades to callers." },
    { q: "What is deadline propagation?", a: "Passing the remaining time budget along the call chain so each service knows how long it may work and abandons work that has no waiting caller. gRPC supports it natively." },
  ],
  references: [
    { title: "AWS Builders' Library: Timeouts, retries and backoff with jitter", url: "https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/" },
    { title: "gRPC docs: Deadlines", url: "https://grpc.io/docs/guides/deadlines/" },
  ],
};

const BULKHEADS: DeepDive = {
  id: "rel-bulkheads",
  title: "Bulkheads: isolating failures so one problem can't sink everything",
  minutes: 18,
  goal: "Isolate resources per dependency or traffic class (thread pools, semaphores, connection pools, separate deployments, cells) so one slow dependency can't exhaust shared capacity.",
  prereqs: ["Timeouts", "Circuit breakers"],
  sections: [
    {
      heading: "Start here: watertight compartments",
      blocks: [
        { kind: "prose", md: "Ships are divided into watertight compartments (bulkheads): if the hull is breached, only one compartment floods and the ship stays afloat. In software, a **bulkhead** gives each dependency or kind of work its own limited share of resources, so a problem in one can only consume its own share.\n\n**Analogy.** A restaurant where the dessert station has its own two chefs. If desserts get swamped, main courses keep going out, because dessert can't steal the grill chefs." },
        { kind: "trace", caption: "Without and with bulkheads", steps: [
          "Product page calls: inventory, pricing, reviews, recommendations. All share 200 Tomcat threads.",
          "Recommendations becomes slow (5 s). Threads pile up waiting on it.",
          "Without bulkheads: all 200 threads stuck on recommendations; the product page and checkout both die.",
          "With a bulkhead of 20 concurrent calls for recommendations: at most 20 threads wait; call 21 is rejected immediately and the page renders without recommendations.",
          "Checkout, inventory and pricing keep working.",
        ] },
      ],
    },
    {
      heading: "Kinds of bulkheads",
      blocks: [
        { kind: "prose", md: "- **Semaphore bulkhead**: limit concurrent calls (Resilience4j `SEMAPHORE`). Cheap; the calling thread does the work.\n- **Thread-pool bulkhead**: run calls to a dependency on its own fixed pool with a bounded queue (`THREADPOOL`). Stronger isolation, and works with timeouts on the caller side.\n- **Separate connection pools** per database or per workload (OLTP vs reporting).\n- **Separate deployments / instance groups** for critical vs non-critical traffic (e.g. checkout pods separate from browse pods; internal batch jobs on their own workers).\n- **Cell-based architecture**: split the whole system into independent cells (each with its own app, DB, cache) serving a subset of customers, so a bad deploy or poison request affects one cell, not everyone." },
        { kind: "code", caption: "Resilience4j bulkheads", code: `resilience4j:
  bulkhead:                         # semaphore
    instances:
      recommendations: { max-concurrent-calls: 20, max-wait-duration: 0 }
  thread-pool-bulkhead:
    instances:
      reviews: { core-thread-pool-size: 8, max-thread-pool-size: 8, queue-capacity: 50 }

@Bulkhead(name = "recommendations", fallbackMethod = "noRecs")
public List<Product> recommendations(long userId) { return recsClient.forUser(userId); }

public List<Product> noRecs(long userId, Throwable t) { return List.of(); }` },
      ],
    },
    {
      heading: "Sizing and combining",
      blocks: [
        { kind: "prose", md: "- Size from normal concurrency (Little's law: concurrency ≈ throughput × latency) plus headroom: 100 req/s × 0.1 s = 10 concurrent; allow ~20.\n- Combine with **timeouts** (so permits are released) and **circuit breakers** (so you stop trying when the dependency is clearly down).\n- Prioritise: give critical paths (checkout, login) guaranteed capacity; let non-critical features be shed first." },
      ],
    },
  ],
  outcomes: { explain: ["Bulkheads as resource isolation", "Semaphore vs thread-pool bulkheads", "Cells as system-level bulkheads"], implement: ["Resilience4j bulkheads with fallbacks", "Sizing with Little's law"], gaps: ["Dropping work under overload is in 'Backpressure'"] },
  exercises: [
    { level: "Design", prompt: "The recommendations service is slow. How do bulkheads protect checkout?", solution: "Limit concurrent recommendation calls per instance (semaphore or dedicated pool) with a fast-fail fallback (empty list), so only a small slice of threads can wait on it; checkout's calls use their own capacity. Better still, run checkout on separate pods from browsing." },
    { level: "Understand", prompt: "Thread-pool vs semaphore bulkhead?", solution: "Semaphore limits concurrency on the caller's thread: cheap, but the caller blocks for the call's duration. Thread-pool runs calls on a dedicated pool with a queue: stronger isolation and the caller can time out independently, at the cost of thread handoff overhead." },
    { level: "Implement", prompt: "A dependency handles 200 req/s at p99 150 ms per instance. Size its bulkhead.", solution: "Concurrency ≈ 200 × 0.15 = 30; add headroom, e.g. max 45–60 concurrent calls, and reject beyond that with a fallback. Validate under load." },
  ],
  interview: [
    { q: "What is the bulkhead pattern?", a: "Partitioning resources (threads, connections, instances) per dependency or workload so that a failure or slowdown in one can only exhaust its own partition, keeping the rest of the system working.", bar: "Gives a concrete example." },
    { q: "Thread-pool vs semaphore bulkhead?", a: "Semaphore: limits concurrent calls, lightweight. Thread pool: isolated threads and queue, stronger isolation and supports async timeouts, more overhead." },
    { q: "What is a cell-based architecture?", a: "Splitting a system into independent copies (cells), each serving a subset of users with its own resources, so failures and bad deploys are contained to one cell. A bulkhead at system scale." },
  ],
  references: [
    { title: "Resilience4j docs: Bulkhead", url: "https://resilience4j.readme.io/docs/bulkhead" },
    { title: "AWS Well-Architected: Cell-based architecture", url: "https://docs.aws.amazon.com/wellarchitected/latest/reducing-scope-of-impact-with-cell-based-architecture/what-is-a-cell-based-architecture.html" },
  ],
};

export const REL_DIVES_1: DeepDive[] = [SCALING, AUTOSCALING, CIRCUIT, RETRIES, TIMEOUTS, BULKHEADS];
