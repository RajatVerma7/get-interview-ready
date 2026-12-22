import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   RELIABILITY (part 2) — Rate limiting, backpressure, graceful
                          degradation, disaster recovery, high availability
   ════════════════════════════════════════════════════════════════════ */

const RATE_LIMITING: DeepDive = {
  id: "rel-rate-limiting",
  title: "Rate limiting: algorithms, placement and responses",
  minutes: 24,
  goal: "Compare fixed window, sliding log, sliding window counter, token bucket and leaky bucket; decide where limits live (edge, gateway, service) and what to limit by; and respond correctly with 429 and Retry-After.",
  prereqs: ["Redis strings and sorted sets (helpful)"],
  sections: [
    {
      heading: "Start here: why limit at all?",
      blocks: [
        { kind: "prose", md: "A **rate limiter** caps how many requests a client can make in a period. It protects services from overload and abuse (scrapers, brute-force logins, runaway scripts), enforces fair use between customers, and controls cost for expensive operations (SMS, paid APIs).\n\n**Analogy.** A metro station's ticket gates: they let people through at a steady pace so the platform doesn't overflow, and they stop the same card being used 50 times a minute." },
      ],
    },
    {
      heading: "The algorithms",
      blocks: [
        { kind: "prose", md: "| Algorithm | How | Pros | Cons |\n|---|---|---|---|\n| **Fixed window** | Count per calendar window (`INCR key:minute`) | Simplest, cheap | Burst of 2× at window edges (100 at 0:59 + 100 at 1:00) |\n| **Sliding log** | Store each request timestamp; count those in the last window | Exact | Memory per request |\n| **Sliding window counter** | Weighted mix of current and previous window counts | Smooth, cheap, close to exact | Approximate |\n| **Token bucket** | Bucket of N tokens refilled at rate r; each request takes one | Allows controlled bursts, smooth average | Two parameters to tune |\n| **Leaky bucket** | Requests queue and drain at a fixed rate | Perfectly smooth output | Adds latency; queue can overflow |" },
        { kind: "trace", caption: "Sliding window counter example (limit 100/min)", steps: [
          "Previous minute had 80 requests; current minute so far has 30; we're 25% into the current minute.",
          "Estimated requests in the last 60 s = 30 + 80 × (1 − 0.25) = 30 + 60 = 90.",
          "90 < 100 → allow and increment the current counter.",
          "Only two counters per client, with smoothing that avoids the fixed-window edge burst.",
        ] },
      ],
    },
    {
      heading: "Where and by what",
      blocks: [
        { kind: "prose", md: "- **Edge / CDN / WAF**: coarse per-IP limits to stop floods before they reach you (Cloudflare, AWS WAF).\n- **API gateway**: per-API-key or per-user limits, plans (free vs pro), global limits per route (Kong, Envoy, Spring Cloud Gateway with Redis).\n- **Inside critical services**: protect specific expensive operations (OTP sending, search) and downstream dependencies (concurrency limits).\n- **Keys**: user id or API key (fair per customer), IP (anonymous traffic, but NAT shares IPs), tenant, endpoint, or combinations.\n- **Distributed state**: a shared store (Redis with Lua) gives global limits across instances; local in-memory limiters are faster but per instance." },
        { kind: "code", caption: "Good 429 response", code: `HTTP/1.1 429 Too Many Requests
Retry-After: 12
RateLimit-Limit: 100
RateLimit-Remaining: 0
RateLimit-Reset: 12
Content-Type: application/json

{"error":"rate_limited","message":"Too many requests. Try again in 12 seconds."}` },
        { kind: "callout", tone: "info", title: "Rate limit vs load shedding", md: "Rate limiting is per client fairness. **Load shedding** is protecting the service as a whole: when the system is overloaded, reject (or downgrade) some requests regardless of who sent them, preferring low-priority traffic." },
      ],
    },
  ],
  outcomes: { explain: ["Five algorithms and their trade-offs", "Placement at edge, gateway and service"], implement: ["429 with Retry-After and RateLimit headers", "Choosing limit keys"], gaps: ["A Redis implementation is in the 'distributed rate limiter' exercise and the LLD Rate Limiter case study"] },
  exercises: [
    { level: "Design", prompt: "Where would you put rate limits in a payment API?", solution: "Per-IP coarse limits at the edge/WAF; per-merchant API key limits at the gateway (by plan); stricter limits on sensitive endpoints (card tokenisation, refunds) inside the service; and per-card/per-account velocity limits as fraud controls. Return 429 with Retry-After." },
    { level: "Understand", prompt: "With a fixed window of 100 requests per minute, how can a client make 200 requests in about one second?", solution: "Send 100 at 0:59.5 (end of window 1) and 100 at 1:00.0 (start of window 2). Both windows allow 100, so 200 pass within half a second. Sliding windows or token buckets prevent this." },
    { level: "Design", prompt: "A B2B API has 5,000 customers behind corporate NATs. Limit by IP or by API key?", solution: "By API key (or tenant): many users share a corporate IP, so per-IP limits would punish whole companies. Keep generous per-IP limits only for unauthenticated endpoints and abuse protection." },
  ],
  interview: [
    { q: "Token bucket vs sliding window?", a: "Token bucket allows bursts up to bucket size while enforcing an average rate, with O(1) state. Sliding window (log or counter) enforces a strict count over the trailing window; the log is exact but memory-heavy, the counter is approximate and cheap.", bar: "Explains bursts." },
    { q: "How do you rate limit across many instances?", a: "Keep counters in a shared store like Redis and update them atomically (Lua or INCR + EXPIRE), or use a gateway with a central limiter; optionally layer a local limiter for speed and as a fallback." },
    { q: "What should a client receive when limited?", a: "HTTP 429 with Retry-After (and ideally RateLimit-* headers) so well-behaved clients back off correctly." },
  ],
  references: [
    { title: "Cloudflare blog: How we built rate limiting capable of scaling to millions of domains", url: "https://blog.cloudflare.com/counting-things-a-lot-of-different-things/" },
    { title: "Stripe engineering: Scaling your API with rate limiters", url: "https://stripe.com/blog/rate-limiters" },
  ],
};

const BACKPRESSURE: DeepDive = {
  id: "rel-backpressure",
  title: "Backpressure: slowing producers instead of drowning consumers",
  minutes: 20,
  goal: "Recognise unbounded buffering as a failure mode, apply backpressure with bounded queues, pull-based consumption and reactive demand, and shed load deliberately when demand exceeds capacity.",
  prereqs: ["Thread pools basics", "Kafka consumer groups (helpful)"],
  sections: [
    {
      heading: "Start here: what happens when work arrives faster than you can do it?",
      blocks: [
        { kind: "prose", md: "If a component receives 1,000 tasks/s but can process 800/s, the extra 200/s must go somewhere. An **unbounded queue** absorbs them silently: memory grows, latency grows (tasks wait longer and longer), and eventually the process runs out of memory and crashes, losing everything queued.\n\n**Backpressure** means the slow part pushes back: it tells the producer to slow down or refuses extra work, so the system stays stable.\n\n**Analogy.** A kitchen that's overwhelmed. Taking unlimited orders anyway means customers wait two hours and the kitchen collapses. A good host stops seating people (pushes back) or offers a shorter menu (sheds load)." },
      ],
    },
    {
      heading: "Mechanisms",
      blocks: [
        { kind: "prose", md: "- **Bounded queues + rejection**: a `ThreadPoolExecutor` with a bounded `ArrayBlockingQueue`; when full, the rejection policy decides: `CallerRunsPolicy` (the submitter does the work, slowing itself down: natural backpressure), `AbortPolicy` (fail fast).\n- **Pull instead of push**: consumers fetch work when ready. Kafka consumers poll; a slow consumer just builds lag in Kafka (a durable buffer on disk), not in memory.\n- **Reactive streams demand**: Project Reactor / RxJava let subscribers request N items; publishers can't send more than requested (`limitRate`, `onBackpressureBuffer(max)`, `onBackpressureDrop`).\n- **Protocol-level**: TCP flow control, HTTP/2 stream windows and gRPC flow control already push back on fast senders.\n- **Admission control at the edge**: limit concurrent requests (e.g. Netflix's concurrency-limits library adjusts limits based on latency)." },
        { kind: "code", caption: "Bounded executor with caller-runs", code: `ThreadPoolExecutor pool = new ThreadPoolExecutor(
    16, 16, 0, TimeUnit.SECONDS,
    new ArrayBlockingQueue<>(500),                       // bounded!
    new ThreadPoolExecutor.CallerRunsPolicy());           // full -> submitter runs it, slowing intake

// Reactor: request in batches, cap the buffer, drop with a metric if overwhelmed
events.limitRate(256)
      .onBackpressureBuffer(10_000, dropped -> metrics.counter("events.dropped").increment())
      .flatMap(this::process, 32)                         // at most 32 concurrent
      .subscribe();` },
      ],
    },
    {
      heading: "Load shedding",
      blocks: [
        { kind: "prose", md: "When demand exceeds capacity even after pushing back, choose what to drop rather than letting everything degrade:\n- **Prioritise**: keep checkout and login; shed recommendations, analytics events, prefetches.\n- **Drop early**: reject at the edge with 503 + Retry-After before doing expensive work.\n- **Drop stale work**: if a request has already waited longer than the client's timeout, discard it instead of processing (the client has given up).\n- **LIFO under overload**: some systems process newest requests first because old ones are likely abandoned." },
        { kind: "callout", tone: "warn", title: "Watch queue time, not just queue length", md: "Track how long items wait (age of oldest item, consumer time-lag). A queue of 10,000 might be fine for a batch job and catastrophic for user requests." },
      ],
    },
  ],
  outcomes: { explain: ["Why unbounded buffers fail", "Push vs pull and demand signalling", "Load shedding priorities"], implement: ["Bounded executors with rejection policies", "Reactor backpressure operators"], gaps: ["Per-client limits are in 'Rate limiting'"] },
  exercises: [
    { level: "Understand", prompt: "How does Kafka give you natural backpressure?", solution: "Consumers pull at their own pace; if they're slower than producers, events accumulate as lag in Kafka's durable on-disk log instead of in consumer memory. Producers aren't blocked (within retention), and consumers catch up or scale out." },
    { level: "Debug", prompt: "A service using Executors.newFixedThreadPool(10) gets OOM-killed during traffic spikes. Why?", solution: "newFixedThreadPool uses an unbounded LinkedBlockingQueue; during spikes tasks pile up in memory without limit until the heap is exhausted. Use a bounded queue with a rejection policy (CallerRuns or fail fast with 503)." },
    { level: "Design", prompt: "During a sale, your system is at 150% capacity. What do you shed first?", solution: "Non-critical features: recommendations, reviews, personalisation, analytics/telemetry events, background prefetching. Protect search, product page core data, cart, checkout and payment. Implement with feature flags, priority-based admission control and edge rejection." },
  ],
  interview: [
    { q: "What is backpressure?", a: "A mechanism by which a slower downstream component signals upstream producers to slow down or stop, instead of buffering without limit. Implemented with bounded queues, pull-based consumption, reactive demand and flow control.", bar: "Mentions why unbounded buffering fails." },
    { q: "What would you shed first during overload?", a: "Low-priority, non-revenue or deferrable work (recommendations, analytics, prefetch), keeping core flows like login and checkout. Shed at the edge, before expensive work." },
    { q: "Why is CallerRunsPolicy a form of backpressure?", a: "When the pool's queue is full, the submitting thread executes the task itself, so it can't submit more until it finishes, naturally slowing the producer." },
  ],
  references: [
    { title: "Project Reactor reference: Backpressure", url: "https://projectreactor.io/docs/core/release/reference/" },
    { title: "Netflix concurrency-limits", url: "https://github.com/Netflix/concurrency-limits" },
  ],
};

const DEGRADATION: DeepDive = {
  id: "rel-graceful-degradation",
  title: "Graceful degradation: keep the core working when parts fail",
  minutes: 18,
  goal: "Separate critical from optional functionality, design fallbacks per feature (stale data, defaults, reduced fidelity, async), and control them with feature flags and kill switches.",
  prereqs: ["Circuit breakers", "Bulkheads"],
  sections: [
    {
      heading: "Start here: fail partially, not totally",
      blocks: [
        { kind: "prose", md: "A product page might call ten services. If reviews are down, should the whole page fail? No: show the page without reviews. **Graceful degradation** means deciding, ahead of time, how each feature behaves when its dependency fails, so users still get the core experience.\n\n**Analogy.** A power cut in a hospital: the backup generator keeps operating theatres and life support running, while the cafeteria's coffee machine stays off." },
        { kind: "prose", md: "**Classify features:**\n\n| Product page part | Critical? | Degraded behaviour |\n|---|---|---|\n| Title, images, price | Yes | Serve from cache; if price unknown, disable 'Buy' rather than guess |\n| Add to cart | Yes | Must work; protect with bulkheads and HA |\n| Stock level | Mostly | Show 'In stock' from cache or 'Check at checkout'; re-validate at checkout |\n| Reviews, Q&A | No | Hide the section or show cached snapshot |\n| Recommendations | No | Show popular items (static list) or nothing |\n| Delivery estimate | No | Generic '3–5 days' |" },
      ],
    },
    {
      heading: "Techniques",
      blocks: [
        { kind: "prose", md: "- **Fallback values**: cached/stale data, defaults, empty sections.\n- **Reduced fidelity**: lower-resolution images, fewer search results, simpler ranking, no personalisation.\n- **Asynchronous fallback**: accept the order now, confirm payment or send email later.\n- **Feature flags / kill switches**: turn off expensive features instantly during incidents (LaunchDarkly, Unleash, a config flag).\n- **Read-only mode**: if writes are failing, keep browsing working and show a clear banner.\n- **Client-side resilience**: the UI renders sections independently and tolerates missing data." },
        { kind: "code", caption: "Parallel calls with per-section fallbacks", code: `CompletableFuture<Product>      core    = async(() -> catalog.get(id));                      // critical
CompletableFuture<List<Review>> reviews = async(() -> reviewsClient.top(id))
        .completeOnTimeout(List.of(), 300, MILLISECONDS)
        .exceptionally(t -> List.of());                                                          // optional
CompletableFuture<List<Product>> recs   = async(() -> recsClient.similar(id))
        .completeOnTimeout(popular.top10(), 200, MILLISECONDS)
        .exceptionally(t -> popular.top10());                                                    // optional

return new ProductPage(core.join(), reviews.join(), recs.join());   // core failure -> real error` },
      ],
    },
    {
      heading: "Make it real",
      blocks: [
        { kind: "prose", md: "- Write down the degradation plan per feature and review it in design reviews.\n- Test it: chaos experiments that disable each dependency in staging and check the page still renders and metrics show degraded mode.\n- Monitor degraded responses separately (a 200 with an empty reviews section is still an incident signal).\n- Be honest in the UI: 'Prices may have changed' or 'Reviews unavailable right now' is better than silently wrong data." },
      ],
    },
  ],
  outcomes: { explain: ["Critical vs optional features", "Types of fallbacks"], implement: ["Per-section timeouts and fallbacks", "Kill switches for expensive features"], gaps: ["Overload-driven shedding is in 'Backpressure'"] },
  exercises: [
    { level: "Design", prompt: "Which features of an e-commerce product page can degrade, and how?", solution: "Reviews, Q&A, recommendations, delivery estimates and personalisation can be hidden, cached or replaced by generic content. Price and stock can be served from cache with re-validation at checkout. Add-to-cart and checkout must stay up and are protected rather than degraded." },
    { level: "Understand", prompt: "How do feature flags support degradation?", solution: "They let operators switch off expensive or failing features at runtime without a deploy (kill switches), or switch to a cheaper implementation, reducing load and blast radius during incidents." },
    { level: "Design", prompt: "The payment provider is down for 20 minutes. What degraded behaviour would you offer?", solution: "Offer alternative payment methods if available; otherwise accept orders as 'pending payment' with a short hold and a payment link sent later (if the business accepts the risk), or show a clear message and save the cart. Never mark unpaid orders as paid." },
  ],
  interview: [
    { q: "What is graceful degradation?", a: "Designing a system so that when components fail, non-critical features are reduced or disabled while core functionality keeps working, using fallbacks, cached data, feature flags and independent rendering.", bar: "Distinguishes critical and optional." },
    { q: "How do you implement it in a backend aggregating many services?", a: "Call dependencies in parallel with individual timeouts, circuit breakers and fallbacks per section; only critical data failures fail the whole response; expose degraded-mode metrics." },
    { q: "When should you not degrade?", a: "When showing approximate data would cause wrong irreversible actions: charging the wrong price, confirming unavailable stock, permissions. Then fail clearly instead." },
  ],
  references: [
    { title: "AWS Well-Architected: Implement graceful degradation", url: "https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_mitigate_interaction_failure_graceful_degradation.html" },
  ],
};

const DR: DeepDive = {
  id: "rel-disaster-recovery",
  title: "Disaster recovery: RPO, RTO and the four strategies",
  minutes: 22,
  goal: "Define RPO and RTO, choose among backup & restore, pilot light, warm standby and active-active by cost and requirements, and run DR tests so the plan actually works.",
  prereqs: ["High availability", "Replication"],
  sections: [
    {
      heading: "Start here: what if the whole region goes away?",
      blocks: [
        { kind: "prose", md: "High availability handles a server or a data centre failing. **Disaster recovery (DR)** handles bigger events: a whole cloud region outage, a ransomware attack, an accidental `DROP TABLE`, a bad migration that corrupts data.\n\nTwo numbers define your goals:\n- **RPO (Recovery Point Objective)**: how much data you can afford to lose, measured in time (e.g. 5 minutes of transactions).\n- **RTO (Recovery Time Objective)**: how long you can be down (e.g. 1 hour).\n\n**Analogy.** A house fire plan. RPO is how recent your photo backups are; RTO is how quickly you can move into a rented flat and carry on with life." },
      ],
    },
    {
      heading: "The four strategies",
      blocks: [
        { kind: "prose", md: "| Strategy | What runs in the DR region | Typical RPO / RTO | Cost |\n|---|---|---|---|\n| **Backup & restore** | Nothing; backups copied there | Hours / hours–days | Lowest |\n| **Pilot light** | Core data replicated (DB replica); app infra defined but off | Minutes / tens of minutes–hours | Low |\n| **Warm standby** | Scaled-down full copy running, data replicated | Seconds–minutes / minutes | Medium |\n| **Active-active (multi-site)** | Full capacity in 2+ regions serving traffic | ~0–seconds / ~0–minutes | Highest, most complex |\n\nAsync cross-region replication gives RPO ≈ replication lag (seconds); synchronous replication across regions gives RPO ≈ 0 but adds latency to every write." },
        { kind: "callout", tone: "danger", title: "Replication is not a backup", md: "Replication copies mistakes instantly: a bad migration or deleted table is gone in every replica. You also need point-in-time recovery (Postgres WAL archiving, RDS PITR), immutable/versioned backups (S3 object lock), and backups in a separate account to survive compromised credentials." },
      ],
    },
    {
      heading: "Making DR real",
      blocks: [
        { kind: "trace", caption: "A DR game day", steps: [
          "Announce a scenario: 'Region ap-south-1 is unavailable'.",
          "Follow the runbook: promote the DR database replica, scale up app servers in the DR region (IaC: Terraform), switch DNS / global load balancer.",
          "Measure actual RTO (time to serve traffic) and RPO (last transaction present).",
          "Verify integrations: payment provider callbacks, third-party IP allowlists, secrets, certificates, queues.",
          "Fail back later, which is often harder than failing over.",
          "Record gaps and fix them. An untested DR plan is a hope, not a plan.",
        ] },
        { kind: "prose", md: "Also: automate everything with infrastructure as code, keep runbooks current, restore backups regularly into a test environment (untested backups don't exist), and decide in advance who can declare a disaster." },
      ],
    },
  ],
  outcomes: { explain: ["RPO vs RTO", "Four DR strategies and their costs", "Why replication isn't backup"], implement: ["A DR runbook and game day"], gaps: ["Serving from several regions continuously is in 'Multi-region architecture'"] },
  exercises: [
    { level: "Design", prompt: "Choose a DR strategy for a payments ledger (RPO near zero, RTO 15 minutes).", solution: "Warm standby or active-passive with synchronous (or semi-synchronous) replication to a second region/zone for near-zero RPO, automated promotion and traffic switch within minutes, plus PITR backups in a separate account and regular game days. Active-active writes for a ledger are complex; prefer a single writer region with fast failover." },
    { level: "Understand", prompt: "What RPO does asynchronous cross-region replication give you?", solution: "Roughly the replication lag at the moment of disaster, typically seconds but potentially minutes under load. Writes not yet replicated are lost on failover." },
    { level: "Design", prompt: "An internal reporting tool can be down for a day and lose a day of data. Which strategy?", solution: "Backup & restore: daily backups copied to another region, with infrastructure as code to rebuild. Anything more is wasted money for these requirements." },
  ],
  interview: [
    { q: "What are RPO and RTO?", a: "RPO is the maximum acceptable data loss measured in time; RTO is the maximum acceptable downtime. They drive the DR strategy and cost.", bar: "Defines both correctly." },
    { q: "Describe DR strategies from cheapest to most resilient.", a: "Backup & restore, pilot light, warm standby, active-active. Each reduces RPO/RTO at higher cost and complexity." },
    { q: "Why test restores regularly?", a: "Backups can be incomplete, corrupt, missing permissions or slower to restore than assumed. Only a real restore proves your RPO/RTO." },
  ],
  references: [
    { title: "AWS whitepaper: Disaster recovery options in the cloud", url: "https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-options-in-the-cloud.html" },
  ],
};

const HA: DeepDive = {
  id: "rel-high-availability",
  title: "High availability: nines, redundancy and removing single points of failure",
  minutes: 22,
  goal: "Calculate availability for serial and parallel components, translate nines into downtime, find single points of failure in a typical stack, and apply redundancy, health checks and automated failover.",
  prereqs: ["Load balancers", "Replication"],
  sections: [
    {
      heading: "Start here: what does 99.9% mean?",
      blocks: [
        { kind: "prose", md: "**Availability** is the fraction of time a system works: uptime ÷ total time. It's quoted in 'nines':\n\n| Availability | Downtime per year | Per month |\n|---|---|---|\n| 99% | 3.65 days | 7.3 hours |\n| 99.9% | 8.8 hours | 43.8 minutes |\n| 99.95% | 4.4 hours | 21.9 minutes |\n| 99.99% | 52.6 minutes | 4.4 minutes |\n| 99.999% | 5.3 minutes | 26 seconds |\n\n**Analogy.** A shop that promises to be open 99.9% of the time can be closed for about 9 hours a year in total, including unexpected closures and maintenance." },
      ],
    },
    {
      heading: "The maths of dependencies",
      blocks: [
        { kind: "trace", caption: "Serial vs parallel", steps: [
          "Serial (all needed): availability multiplies. App 99.9% × DB 99.9% × cache 99.9% ≈ 99.7%. More dependencies, lower availability.",
          "Parallel (any one is enough): unavailability multiplies. Two independent replicas at 99% each: 1 − (0.01 × 0.01) = 99.99%.",
          "So redundancy raises availability; long synchronous chains lower it.",
          "Caveat: replicas must fail independently. Two servers in the same rack, or a shared config bug, fail together.",
        ] },
      ],
    },
    {
      heading: "Removing single points of failure",
      blocks: [
        { kind: "prose", md: "Typical Spring + Postgres + Redis stack and its SPOFs:\n\n| Component | SPOF risk | HA fix |\n|---|---|---|\n| One app instance | Crash or deploy = outage | ≥ 2–3 instances across availability zones behind a load balancer, rolling deploys, readiness probes |\n| Load balancer | Single box | Managed LB (multi-AZ) or redundant pair with VRRP |\n| Postgres primary | Failure loses writes | Standby replica in another AZ with automatic failover (Patroni, RDS Multi-AZ) |\n| Redis | Restart loses cache/sessions | Replica + Sentinel / managed Multi-AZ |\n| DNS, certificates, secrets | Expiry or misconfig | Managed DNS, auto-renewing certs, alerts on expiry |\n| One region | Regional outage | DR or multi-region (see those lessons) |\n| Deploys | Bad release takes everything down | Canary releases, feature flags, fast rollback |" },
        { kind: "callout", tone: "info", title: "Health checks that tell the truth", md: "Liveness checks should only fail when the process is broken (restart it). Readiness checks should fail when the instance can't serve right now (remove it from the load balancer). Don't make liveness depend on the database, or a DB blip restarts every pod at once." },
      ],
    },
  ],
  outcomes: { explain: ["Nines to downtime", "Serial vs parallel availability maths", "Common SPOFs"], implement: ["Multi-AZ redundancy with automated failover", "Correct liveness/readiness probes"], gaps: ["Region-level failure is in 'Disaster recovery' and 'Multi-region architecture'"] },
  exercises: [
    { level: "Understand", prompt: "Compute availability of a service with three serial 99.9% dependencies (plus itself at 99.9%).", solution: "0.999^4 ≈ 0.996 = 99.6%, about 35 hours of downtime per year. Each serial dependency lowers overall availability." },
    { level: "Design", prompt: "List SPOFs in a typical Spring + Postgres + Redis stack and fix each.", solution: "Single app instance → multiple instances across AZs behind an LB. Single Postgres → Multi-AZ standby with automatic failover. Single Redis → replica + Sentinel/managed failover. Single LB → managed multi-AZ LB. Manual deploys → canary/rolling with rollback. Single region → DR plan." },
    { level: "Debug", prompt: "During a 30-second database failover, Kubernetes restarted all app pods, extending the outage to 5 minutes. Why?", solution: "The liveness probe checked database connectivity; when the DB was briefly unavailable, all pods failed liveness and were restarted (cold JVMs, cache warm-up). Liveness should check only the process itself; put dependency checks in readiness (or not at all)." },
  ],
  interview: [
    { q: "How do you design for 99.99% availability?", a: "Remove single points of failure with redundancy across availability zones, automated health checks and failover, rolling/canary deploys with fast rollback, graceful degradation, and minimise serial dependencies. Measure with SLOs and error budgets.", bar: "Mentions AZs and deploy safety." },
    { q: "How does availability combine across components?", a: "Serial components multiply availabilities (lowering it); parallel redundant components multiply unavailabilities (raising it), assuming independent failures." },
    { q: "Liveness vs readiness probes?", a: "Liveness: is the process healthy or should it be restarted? Readiness: can it serve traffic now? Dependencies belong in readiness, if anywhere, to avoid mass restarts." },
  ],
  references: [
    { title: "Google SRE book: Embracing risk", url: "https://sre.google/sre-book/embracing-risk/" },
    { title: "Kubernetes docs: Liveness, readiness and startup probes", url: "https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/" },
  ],
};

export const REL_DIVES_2: DeepDive[] = [RATE_LIMITING, BACKPRESSURE, DEGRADATION, DR, HA];
