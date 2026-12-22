import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   SYSTEM DESIGN — Advanced problems (part 1): worked solutions
   Payments, ticket booking, job scheduler, web crawler, video streaming
   ════════════════════════════════════════════════════════════════════ */

const PAYMENTS: DeepDive = {
  id: "sd-payment-system",
  title: "Worked solution: payment processing system",
  minutes: 40,
  goal: "Design a Stripe/Razorpay-like platform: payment intents and state machine, idempotency end to end, routing to acquirers/networks, a double-entry ledger, webhooks to merchants, and daily reconciliation and settlement.",
  prereqs: ["Idempotency", "Saga pattern", "Transactions and ACID"],
  sections: [
    {
      heading: "Start here: moving money correctly",
      blocks: [
        { kind: "prose", md: "A payment platform sits between **merchants** (shops) and the **financial network** (card networks like Visa/RuPay, UPI, banks). It must never lose money, never charge twice, and be able to prove every rupee's movement.\n\n**Key vocabulary:** *authorisation* (bank reserves funds), *capture* (money actually moves), *refund*, *settlement* (funds paid out to the merchant's bank, usually T+1/T+2), *acquirer* (bank processing card payments for merchants), *PSP* (payment service provider: you).\n\n**Analogy.** An escrow office with a meticulous accountant: every payment is a file moving through stamps (created → authorised → captured → settled), and the accountant records every movement twice (debit one account, credit another) so the books always balance.\n\nPriorities: correctness > availability > latency. Throughput is modest (thousands of TPS at peak), but external calls are slow and unreliable." },
        { kind: "diagram", caption: "Core components", height: 300, uml: { classes: [
          { name: "PaymentAPI", members: ["POST /payment_intents", "Idempotency-Key"] },
          { name: "PaymentStateMachine", members: ["CREATED -> AUTHORIZED -> CAPTURED", "FAILED / REFUNDED"] },
          { name: "Router", members: ["choose acquirer/UPI PSP", "retry on decline types"] },
          { name: "AcquirerAdapters", members: ["ISO 8583 / UPI / bank APIs"] },
          { name: "Ledger", stereotype: "double-entry, append-only", members: ["journal entries", "balances"] },
          { name: "WebhookDispatcher", members: ["signed events", "retries"] },
          { name: "Reconciliation", stereotype: "batch", members: ["match bank files vs ledger"] },
        ], relations: [
          ["PaymentAPI", "PaymentStateMachine", "commands"],
          ["PaymentStateMachine", "Router", "authorise/capture"],
          ["Router", "AcquirerAdapters", "calls"],
          ["PaymentStateMachine", "Ledger", "entries"],
          ["PaymentStateMachine", "WebhookDispatcher", "events (outbox)"],
          ["Reconciliation", "Ledger", "verifies"],
        ] } },
      ],
    },
    {
      heading: "Deep dive 1: the payment flow and unknown outcomes",
      blocks: [
        { kind: "trace", caption: "A card payment", steps: [
          "Merchant server: POST /payment_intents {amount, currency, merchant_order_id} with Idempotency-Key. We store intent CREATED (key + request hash unique).",
          "Customer confirms with card details (tokenised by our PCI-scoped vault; merchants never touch raw card numbers). 3-D Secure challenge if required.",
          "Router picks an acquirer (by card network, cost, success rate, health). We send an authorisation with our own unique reference (idempotent at the acquirer).",
          "Response approved → AUTHORIZED; ledger: debit customer-funds-receivable, credit merchant-pending. Declined → FAILED with reason.",
          "Timeout (unknown outcome!) → mark AUTH_PENDING, never blindly retry with a new reference. Query the acquirer's status API by our reference; if still unknown, a reconciliation job resolves it later; void any duplicate authorisations.",
          "Capture (immediately or later) → CAPTURED; ledger entries; outbox event → webhook payment.succeeded to the merchant (signed, retried with backoff until 2xx).",
        ] },
        { kind: "prose", md: "**State machine discipline**: every transition is a guarded update (`WHERE state = expected`), so duplicate callbacks or retries are harmless. **Idempotency** at every boundary: merchant → us (Idempotency-Key), us → acquirer (unique reference), acquirer callbacks → us (dedupe by event id), us → merchant webhooks (event ids so merchants dedupe)." },
      ],
    },
    {
      heading: "Deep dive 2: ledger, reconciliation and settlement",
      blocks: [
        { kind: "prose", md: "**Double-entry ledger**: every money movement is a journal entry with ≥2 lines whose debits equal credits. Entries are **append-only** (corrections are new reversing entries, never updates). Balances are derived (sum of lines) and cached in balance rows updated in the same transaction. This gives an audit trail and an invariant you can check continuously (total debits = total credits)." },
        { kind: "code", caption: "Ledger tables", code: `CREATE TABLE journal_entries (
  id uuid PRIMARY KEY, payment_id uuid, type text NOT NULL,      -- AUTH, CAPTURE, REFUND, FEE, PAYOUT
  created_at timestamptz NOT NULL DEFAULT now(),
  idempotency_key text UNIQUE                                     -- same event can't post twice
);
CREATE TABLE ledger_lines (
  entry_id uuid REFERENCES journal_entries(id),
  account_id text NOT NULL,                                       -- merchant:42:pending, platform:fees, ...
  direction char(1) CHECK (direction IN ('D','C')),
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),          -- paise, never floats
  currency char(3) NOT NULL
);
-- invariant per entry: SUM(D) = SUM(C), enforced in the posting service and checked by a job` },
        { kind: "prose", md: "**Reconciliation**: daily (and intraday) files from acquirers, networks and banks are matched against our ledger by reference and amount. Mismatches (we think captured, bank says not; amounts differ; unknown transactions) go to an exceptions queue with automated rules and human review. This is how 'unknown outcome' timeouts finally get resolved.\n\n**Settlement**: compute each merchant's net (captures − refunds − fees − chargebacks) per cycle, post payout entries, send bank transfers in batches, and reconcile bank confirmations.\n\n**Other essentials**: PCI DSS scope minimisation (tokenisation, isolated vault, HSMs for keys); fraud/risk scoring before authorisation; multi-AZ strongly consistent database (Postgres with synchronous standby, or Spanner-like); exactly-once effects via idempotency, not exactly-once delivery; amounts as integers in minor units; currency conversion with recorded FX rates." },
        { kind: "callout", tone: "danger", title: "Never retry a money movement blindly", md: "A timeout means 'unknown', not 'failed'. Always retry with the same idempotency reference or query status first, and let reconciliation be the final judge." },
      ],
    },
  ],
  outcomes: { explain: ["Payment lifecycle and unknown outcomes", "Idempotency at every boundary", "Double-entry ledger", "Reconciliation and settlement"], implement: ["Guarded state transitions", "Ledger schema with invariants"], gaps: ["Chargeback and dispute workflows"] },
  exercises: [
    { level: "Design", prompt: "The acquirer call times out. What do you do?", solution: "Mark the payment as pending/unknown, query the acquirer's status by our unique reference (retrying with the same reference only), never create a second authorisation with a new reference, and let reconciliation resolve remaining unknowns; void duplicates if any appear." },
    { level: "Design", prompt: "Why a double-entry, append-only ledger?", solution: "Every movement balances (debits = credits), errors are detectable by invariant checks, history is immutable and auditable, and corrections are explicit reversing entries rather than silent updates." },
    { level: "Design", prompt: "How do you deliver webhooks reliably to merchants?", solution: "Write events via the outbox in the same transaction as state changes; a dispatcher sends signed HTTP requests with event ids, retries with exponential backoff for days, records attempts, lets merchants replay events, and merchants dedupe by event id." },
  ],
  interview: [
    { q: "How do you prevent double charges?", a: "Idempotency keys on merchant requests stored with results, unique references to acquirers, guarded state transitions, dedupe of callbacks, and reconciliation; never blind retries with new references.", bar: "Treats timeouts as unknown." },
    { q: "What is reconciliation and why is it needed?", a: "Matching our ledger with external records (acquirer, bank, network files) to find and resolve mismatches, because external systems can fail silently or report late; it's the final source of correctness." },
    { q: "Which database properties matter for payments?", a: "ACID transactions, strong consistency with synchronous replication across zones, durable writes, and auditability; throughput is modest so correctness wins over scale tricks." },
  ],
  references: [
    { title: "Stripe docs: Idempotent requests", url: "https://docs.stripe.com/api/idempotent_requests" },
    { title: "Martin Fowler: Patterns for accounting", url: "https://martinfowler.com/eaaDev/AccountingNarrative.html" },
  ],
};

const TICKETS: DeepDive = {
  id: "sd-ticket-booking",
  title: "Worked solution: ticket booking (BookMyShow/Ticketmaster)",
  minutes: 38,
  goal: "Design seat selection with temporary holds and no double booking, payment within the hold window, and survive blockbuster on-sales with a virtual waiting room, admission control and caching.",
  prereqs: ["Distributed locking", "Redis", "Saga pattern"],
  sections: [
    {
      heading: "Start here: one seat, many hands",
      blocks: [
        { kind: "prose", md: "The core invariant: **a seat is sold at most once**. The flow: browse shows → pick seats → seats are **held** for a few minutes while you pay → booking confirmed or hold expires.\n\nThe twist: on-sale events (a big concert, opening night of a blockbuster) bring millions of users at the same second for a few thousand seats.\n\n**Analogy.** A theatre box office with a queue rope outside. People are let in a few at a time; the clerk puts a 'reserved' tag on seats while you count your cash; if you take too long, the tag comes off." },
      ],
    },
    {
      heading: "Deep dive 1: holds without double booking",
      blocks: [
        { kind: "trace", caption: "Selecting seats A7 and A8", steps: [
          "Seat map read from cache (layout static; availability bitmap refreshed every second or pushed via WebSocket).",
          "User clicks A7, A8 → POST /holds {showId, seats}. Server does an atomic conditional update for all requested seats in one transaction.",
          "UPDATE show_seats SET status='HELD', hold_id=:h, hold_expires_at=now()+interval '8 min' WHERE show_id=:s AND seat_no IN ('A7','A8') AND (status='AVAILABLE' OR (status='HELD' AND hold_expires_at < now())). If affected rows ≠ 2 → rollback, tell user which seats were taken.",
          "User pays (payment with idempotency key = holdId). On success: UPDATE ... SET status='BOOKED', booking_id=... WHERE hold_id=:h AND status='HELD' (still valid). Issue tickets.",
          "If payment succeeds after the hold expired and seats were taken by someone else: automatic refund and apology (rare; minimised by extending holds while payment is in progress).",
          "Expired holds become available again lazily (conditions above) and via a sweeper that also updates the cached availability.",
        ] },
        { kind: "prose", md: "**Why the database row approach works**: each seat is a row; the conditional update is atomic; no distributed lock service needed. For extreme contention, a **Redis gate** in front (Lua script: SETNX per seat with TTL for the hold) absorbs the burst, then the DB is updated asynchronously with reconciliation. Partition data by show (a show's seats are on one shard) so a hold is a single-shard transaction." },
      ],
    },
    {
      heading: "Deep dive 2: surviving the on-sale stampede",
      blocks: [
        { kind: "prose", md: "**Virtual waiting room**: before sale time, users land on a static page served from the CDN. At sale time each gets a randomised queue position (fairer than 'who refreshed fastest'), stored as a signed token. An **admission controller** lets in N users per second, sized to what the booking backend can handle; admitted users get a short-lived access token checked at the API gateway. Everyone else sees their position and ETA.\n\n**Protecting the backend**:\n- Seat maps and event pages: CDN and in-memory caches; availability updates via pub/sub, not per-user polling of the DB.\n- Rate limits per user/device; bot detection and CAPTCHAs; limits on seats per account.\n- Best-available allocation (server picks seats) for general admission or huge demand, which avoids users fighting over the same visible seats.\n- Pre-scale everything; load-test with production-like traffic; feature flags to disable non-essential features (recommendations, reviews).\n\n**Data model**: `shows`, `show_seats(show_id, seat_no, status, hold_id, hold_expires_at, booking_id, version)`, `bookings`, `payments`. Search/browse in a separate read store." },
        { kind: "callout", tone: "success", title: "Trade-offs to mention", md: "User-chosen seats vs best-available (contention vs choice); hold length (conversion vs seat lock-up); DB-only vs Redis gate (simplicity vs burst capacity); FIFO vs randomised queue at opening." },
      ],
    },
  ],
  outcomes: { explain: ["Seat holds with expiry", "Atomic multi-seat hold", "Virtual waiting room and admission control"], implement: ["Conditional seat updates", "Hold-to-booking with idempotent payment"], gaps: ["Dynamic pricing"] },
  exercises: [
    { level: "Design", prompt: "How do you hold several seats atomically?", solution: "Update all requested seat rows in one transaction with a condition that each is available (or its hold expired); if the number of affected rows differs from the request, roll back so either all seats are held or none." },
    { level: "Design", prompt: "Payment succeeded but the hold had expired and seats were rebooked. What now?", solution: "Detect at confirmation (conditional update fails), refund automatically, notify the user, and offer alternatives; reduce occurrences by extending holds when payment starts and making expiry checks consistent." },
    { level: "Design", prompt: "How does a virtual waiting room protect the system?", solution: "It absorbs the spike with static CDN pages, assigns queue positions, and admits users at a controlled rate with tokens validated at the gateway, so the booking backend only sees load it can handle." },
  ],
  interview: [
    { q: "How do you prevent double booking?", a: "Model seats as rows and use atomic conditional updates for holds (available or expired) and for confirmation (still held by this hold id); partition by show for single-shard transactions.", bar: "Mentions hold expiry." },
    { q: "How do you handle millions of users at on-sale time?", a: "Waiting room with randomised queue and admission control, CDN/static pages, caching seat maps, rate limiting and bot protection, best-available allocation, pre-scaling." },
    { q: "Why not use a distributed lock per seat?", a: "A conditional update on the seat row already provides mutual exclusion atomically and durably; an extra lock service adds latency and failure modes." },
  ],
  references: [
    { title: "AWS: Virtual waiting room on AWS", url: "https://aws.amazon.com/solutions/implementations/virtual-waiting-room-on-aws/" },
    { title: "Martin Kleppmann: How to do distributed locking", url: "https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html" },
  ],
};

const SCHEDULER: DeepDive = {
  id: "sd-job-scheduler",
  title: "Worked solution: distributed job scheduler",
  minutes: 36,
  goal: "Design a scheduler for millions of cron and delayed jobs: storing schedules, finding due jobs efficiently (time-bucketed tables or timing wheels), leasing to workers, at-least-once execution with idempotency, retries and observability.",
  prereqs: ["Leader election", "Idempotency", "Kafka basics"],
  sections: [
    {
      heading: "Start here: 'run this at that time', millions of times",
      blocks: [
        { kind: "prose", md: "Use cases: send a reminder in 24 h, retry a failed webhook in 5 min, run a report every day at 6 AM per tenant, expire a reservation in 15 min. Requirements: jobs run **on time** (within seconds), **at least once** (never silently skipped), ideally not twice, and the system survives node failures.\n\n**Analogy.** A hotel wake-up call desk: a big book sorted by time; every minute the clerk checks which calls are due, hands each to an available operator, and ticks it off when the guest answers. If an operator fails to call, someone else retries." },
        { kind: "diagram", caption: "Components", height: 260, uml: { classes: [
          { name: "JobAPI", members: ["create/update/cancel", "cron or run_at"] },
          { name: "JobStore", stereotype: "partitioned DB", members: ["jobs", "next_run_at index"] },
          { name: "Dispatcher", stereotype: "per partition", members: ["poll due jobs", "lease + enqueue"] },
          { name: "Queue", members: ["Kafka/SQS per job type"] },
          { name: "Workers", members: ["execute (idempotent)", "report result"] },
          { name: "ExecutionLog", members: ["attempts, status, output"] },
        ], relations: [
          ["JobAPI", "JobStore", "writes"],
          ["Dispatcher", "JobStore", "claims due"],
          ["Dispatcher", "Queue", "enqueue"],
          ["Workers", "Queue", "consume"],
          ["Workers", "ExecutionLog", "record"],
          ["Workers", "JobStore", "next_run_at"],
        ] } },
      ],
    },
    {
      heading: "Finding and claiming due jobs",
      blocks: [
        { kind: "code", caption: "Claiming due jobs safely in Postgres", code: `-- jobs partitioned (e.g. 256 logical partitions by hash(job_id)); each dispatcher owns some partitions
WITH due AS (
  SELECT id FROM jobs
  WHERE partition = ANY(:myPartitions)
    AND next_run_at <= now() AND status = 'SCHEDULED'
  ORDER BY next_run_at
  LIMIT 500
  FOR UPDATE SKIP LOCKED               -- concurrent dispatchers never grab the same rows
)
UPDATE jobs j SET status = 'ENQUEUED', lease_until = now() + interval '5 minutes', attempt = attempt + 1
FROM due WHERE j.id = due.id
RETURNING j.id, j.type, j.payload, j.attempt;` },
        { kind: "prose", md: "**Scaling the 'what's due' query**: index on `(partition, status, next_run_at)`; partition the job space so each dispatcher scans only its share (partitions assigned via leader election/consistent hashing; reassigned when a dispatcher dies).\n\nAlternatives at larger scale:\n- **Time-bucketed tables**: Cassandra rows keyed by `(minute_bucket, shard)`; dispatchers read the current minute's buckets (Netflix/Uber-style).\n- **Hierarchical timing wheels** in memory for near-term jobs (Kafka uses them for delayed operations), loaded from the store a few minutes ahead.\n- **Delayed queues**: SQS delay (≤15 min), Redis sorted sets scored by run time (ZRANGEBYSCORE + atomic claim via Lua).\n\n**Cron jobs**: store the cron expression and time zone; after each run compute next_run_at (handle DST correctly: run once, not twice or zero times)." },
      ],
    },
    {
      heading: "Execution guarantees and operations",
      blocks: [
        { kind: "trace", caption: "Lifecycle of one execution", steps: [
          "Dispatcher enqueues {jobId, attempt} to the job type's queue and sets a lease (5 min).",
          "Worker consumes, executes with the job's idempotency key (jobId + scheduled time) so a duplicate execution has no double effect.",
          "Success → record in execution log, compute next_run_at (cron) or mark DONE; commit queue offset.",
          "Failure → retry with exponential backoff (next_run_at = now + backoff), up to max attempts, then DEAD with alert.",
          "Worker crash → lease expires → a sweeper resets status to SCHEDULED → job runs again (at-least-once).",
        ] },
        { kind: "prose", md: "**Exactly-once?** Not achievable in general; provide at-least-once with idempotency keys and leases with fencing (attempt number checked when reporting results, so a zombie worker's late result is ignored).\n\n**Fairness and isolation**: per-tenant quotas and queues so one tenant scheduling 10M jobs at midnight doesn't delay others; spread 'midnight' jobs with jitter if allowed.\n\n**Observability**: schedule lag (now − next_run_at for due jobs), success/failure rates by type, queue depth, dead jobs; UI to inspect history, rerun and pause.\n\n**Workflow engines** (Temporal, Airflow) add dependencies and long-running workflows; mention them as alternatives for DAGs." },
        { kind: "callout", tone: "info", title: "Thundering herd at :00", md: "Many cron jobs fire on the hour. Pre-load and pre-enqueue a few seconds early, scale workers on schedule, and add optional jitter windows for jobs that don't need exact timing." },
      ],
    },
  ],
  outcomes: { explain: ["Efficiently finding due jobs", "Leases and at-least-once execution", "Cron next-run computation and DST", "Tenant isolation"], implement: ["FOR UPDATE SKIP LOCKED claiming", "Retry with backoff and dead state"], gaps: ["DAG workflow engines"] },
  exercises: [
    { level: "Design", prompt: "How do you avoid two dispatchers enqueuing the same job?", solution: "Partition jobs across dispatchers (ownership via leases/leader election) and claim rows atomically with FOR UPDATE SKIP LOCKED and a status change; even if ownership overlaps briefly, the atomic claim prevents duplicates." },
    { level: "Design", prompt: "A worker dies mid-job. What happens?", solution: "Its lease expires; a sweeper resets the job to SCHEDULED (or re-enqueues it); another worker runs it again; idempotency keys make the repeat safe; the zombie's late result is rejected by attempt-number fencing." },
    { level: "Understand", prompt: "How should a daily 2:30 AM job behave on a DST change day?", solution: "Compute next run in the job's time zone with a proper library: on spring-forward, run at the next valid time (or skip per policy); on fall-back, run once, not twice, by tracking the last executed instant." },
  ],
  interview: [
    { q: "How do you find due jobs efficiently among millions?", a: "Index by next_run_at within partitions and poll with LIMIT + SKIP LOCKED, or use time-bucketed storage/timing wheels/sorted sets for near-term jobs, with partitions owned by dispatchers.", bar: "Mentions partitioning and atomic claim." },
    { q: "What delivery guarantee does your scheduler give?", a: "At-least-once with leases, retries and idempotency keys; exactly-once effects depend on idempotent job handlers." },
    { q: "How do you prevent one tenant from starving others?", a: "Per-tenant quotas, separate queues or weighted fair scheduling, and rate limits on job creation." },
  ],
  references: [
    { title: "PostgreSQL docs: SELECT ... FOR UPDATE SKIP LOCKED", url: "https://www.postgresql.org/docs/current/sql-select.html#SQL-FOR-UPDATE-SHARE" },
    { title: "Confluent: Apache Kafka, Purgatory, and Hierarchical Timing Wheels", url: "https://www.confluent.io/blog/apache-kafka-purgatory-hierarchical-timing-wheels/" },
  ],
};

const CRAWLER: DeepDive = {
  id: "sd-web-crawler",
  title: "Worked solution: web crawler",
  minutes: 36,
  goal: "Design a crawler for billions of pages: URL frontier with priority and per-host politeness, robots.txt, DNS caching, fetching, content dedupe (hashes, SimHash), URL normalisation, recrawl scheduling, and storage for indexing.",
  prereqs: ["Kafka basics", "Bloom filters (helpful)"],
  sections: [
    {
      heading: "Start here: exploring the web politely",
      blocks: [
        { kind: "prose", md: "A crawler starts from seed URLs, downloads pages, extracts links, and repeats. Simple in a loop; hard at **billions of pages** because you must: not overload any single website (**politeness**), not fetch the same thing twice (**dedupe**), prioritise important and changing pages (**freshness**), and avoid traps (infinite calendars, session ids in URLs).\n\n**Analogy.** Librarians visiting every bookshop in the world to catalogue new books: they keep a to-visit list ordered by importance, never send ten librarians to the same small shop at once, and skip books they've already catalogued, even if the cover looks slightly different.\n\nScale: 5B pages per month → ~2,000 pages/s average; ~100 KB/page → 500 TB/month raw (compressed much less)." },
        { kind: "diagram", caption: "Crawler pipeline", height: 280, uml: { classes: [
          { name: "URLFrontier", members: ["priority queues", "per-host queues + next-allowed time"] },
          { name: "Fetchers", members: ["async HTTP", "robots.txt cache", "DNS cache"] },
          { name: "ContentStore", members: ["raw pages (object storage, WARC)"] },
          { name: "Parser", members: ["extract links, text, metadata"] },
          { name: "Dedupe", members: ["URL seen set", "content hash / SimHash"] },
          { name: "Scheduler", members: ["recrawl intervals", "priority scores"] },
        ], relations: [
          ["URLFrontier", "Fetchers", "next URL per host"],
          ["Fetchers", "ContentStore", "store"],
          ["ContentStore", "Parser", "process"],
          ["Parser", "Dedupe", "new links"],
          ["Dedupe", "URLFrontier", "unseen URLs"],
          ["Scheduler", "URLFrontier", "recrawls"],
        ] } },
      ],
    },
    {
      heading: "The URL frontier and politeness",
      blocks: [
        { kind: "prose", md: "The frontier has two layers (Mercator design):\n1. **Front queues by priority**: URLs scored by PageRank-like importance, change frequency, freshness need.\n2. **Back queues by host**: each host has its own FIFO and a `next_allowed_fetch_time`. A fetcher thread takes the host whose time has come, fetches one URL, then sets the next time (respecting `Crawl-delay`, typically ≥1 s per host, adaptive to response times and errors).\n\nPartition the frontier across crawler nodes **by host hash**, so one node owns all URLs for a host: politeness becomes a local decision, and DNS/robots caches are per node.\n\n**robots.txt**: fetch and cache per host (refresh daily); obey disallow rules and crawl delays; identify with a clear User-Agent.\n**DNS**: resolution is a hidden bottleneck; use a local caching resolver and async lookups.\n**Fetching**: async IO (thousands of concurrent connections per node), timeouts, max page size, redirects limit, conditional GETs (`If-Modified-Since`, `ETag`) on recrawls." },
      ],
    },
    {
      heading: "Dedupe, traps and recrawl",
      blocks: [
        { kind: "prose", md: "- **URL normalisation** before dedupe: lowercase host, remove default ports, fragments, sort or strip tracking query params (`utm_*`), resolve relative links, canonical tags.\n- **URL seen test**: billions of URLs → a distributed key-value store of URL hashes, with a **Bloom filter** in memory as a fast first check (false positives skip a few URLs; acceptable).\n- **Content dedupe**: exact duplicates by content hash (SHA-256 of normalised text); near-duplicates by **SimHash** (fingerprints differing in few bits = similar pages) to skip mirrors and boilerplate variations.\n- **Spider traps**: limit URL length and path depth, cap pages per host per crawl cycle, detect repeating path patterns, ignore session ids.\n- **Recrawl scheduling**: estimate each page's change rate from history (did content hash change?) and importance; news homepages every few minutes, static pages monthly. Use sitemaps and feeds as hints.\n- **Storage**: raw pages in object storage (WARC files), metadata (URL, fetch time, status, hash, links) in a wide-column store; parsed output streamed to indexing via Kafka.\n- **Failure handling**: frontier state persisted (it's huge; disk-backed queues), fetchers stateless; retries with backoff for 5xx; respect 429 and back off per host." },
        { kind: "callout", tone: "warn", title: "Be a good citizen", md: "Politeness isn't optional: aggressive crawling gets your IPs blocked and can take small sites down. Respect robots.txt, rate limit per host and per IP range, and provide a contact URL in the User-Agent." },
      ],
    },
  ],
  outcomes: { explain: ["Frontier with priority and per-host queues", "Politeness and robots.txt", "URL and content dedupe", "Recrawl scheduling"], implement: ["Host-partitioned crawling", "Bloom filter + KV seen set", "SimHash near-dup detection"], gaps: ["Indexing and ranking pipeline"] },
  exercises: [
    { level: "Design", prompt: "How do you guarantee politeness with 1,000 fetcher machines?", solution: "Partition URLs by host hash so each host is owned by exactly one node; that node keeps a per-host queue and next-allowed time, so at most one request per host is in flight according to its crawl delay." },
    { level: "Design", prompt: "How do you avoid re-fetching the same page under different URLs?", solution: "Normalise URLs (case, ports, fragments, tracking params, canonical links) before the seen check; after fetching, detect exact duplicates via content hash and near-duplicates via SimHash and skip indexing/following them." },
    { level: "Design", prompt: "How do you decide how often to recrawl a page?", solution: "Track how often its content changed across past crawls and its importance; schedule high-change, high-importance pages frequently and static, low-value pages rarely; use sitemaps' lastmod and conditional GETs to save bandwidth." },
  ],
  interview: [
    { q: "What is the URL frontier?", a: "The data structure holding URLs to crawl: prioritised front queues feeding per-host back queues with next-allowed fetch times, partitioned by host across crawler nodes.", bar: "Mentions politeness." },
    { q: "How do you check whether a URL was seen among billions?", a: "Normalise and hash it; check an in-memory Bloom filter first, then a distributed KV store of seen hashes for confirmation." },
    { q: "How do you handle spider traps?", a: "Limit URL length, depth and pages per host, detect repetitive patterns and session parameters, and use per-host budgets." },
  ],
  references: [
    { title: "Heydon & Najork: Mercator, a scalable, extensible web crawler", url: "https://courses.cs.washington.edu/courses/cse454/15wi/papers/mercator.pdf" },
    { title: "Google Search Central: Introduction to robots.txt", url: "https://developers.google.com/search/docs/crawling-indexing/robots/intro" },
  ],
};

const STREAMING: DeepDive = {
  id: "sd-video-streaming",
  title: "Worked solution: Netflix-style video streaming",
  minutes: 36,
  goal: "Design on-demand streaming with per-title encoding, an Open Connect-style CDN with proactive caching, playback sessions and DRM, a personalised home page, and resilient control-plane services.",
  prereqs: ["YouTube design", "CDN", "Multi-region architecture"],
  sections: [
    {
      heading: "Start here: a catalogue known in advance",
      blocks: [
        { kind: "prose", md: "Unlike YouTube (anyone uploads anything), Netflix has a **curated catalogue** known days ahead. That enables two big ideas: **encode each title very carefully** (expensive, but once) and **pre-position content** in caches near viewers during off-peak hours.\n\nThe system splits into:\n- **Control plane** (in the cloud): sign-in, browsing, personalised home page, playback authorisation, DRM licences.\n- **Data plane** (the CDN): actually streaming the video bytes, ~95% of traffic.\n\n**Analogy.** A bookshop chain that knows next month's bestsellers: it prints them in every format and ships copies to every branch before release day, so on launch night nobody waits for the warehouse." },
      ],
    },
    {
      heading: "Data plane: encoding and delivery",
      blocks: [
        { kind: "prose", md: "**Per-title / per-shot encoding**: instead of one bitrate ladder for all, analyse each title's complexity (cartoons compress well, action films don't) and choose bitrates per scene for the best quality per bit. Encode in multiple codecs (H.264, HEVC, AV1) and resolutions; package as DASH/HLS with DRM encryption.\n\n**Open Connect-style CDN**: cache appliances inside ISPs and at internet exchanges. Each night, a fill process pushes the content predicted to be popular in that region (based on viewing history and upcoming releases). During the evening peak, almost all bytes come from a box inside the viewer's ISP.\n\n**Steering**: when a user presses play, the playback service returns a manifest with a ranked list of nearby cache URLs that hold the needed files; the client measures and picks, falling back to others on failure. ABR adapts quality to bandwidth.\n\n**Cost & quality**: more encoding compute saves enormous bandwidth; measure perceptual quality (VMAF) to choose ladders." },
        { kind: "trace", caption: "Pressing play", steps: [
          "Client → playback API: titleId, device capabilities (codecs, DRM, resolution), network hints.",
          "Service checks entitlement (subscription plan, region licensing), picks streams the device supports, and returns a manifest plus a ranked list of cache server URLs.",
          "Client requests a DRM licence (Widevine/FairPlay/PlayReady) from the licence service.",
          "Client fetches segments from the closest healthy cache, adapting bitrate; reports QoE metrics (startup time, rebuffers, bitrate).",
          "Heartbeats record viewing progress ('continue watching') and enforce concurrent-stream limits.",
        ] },
      ],
    },
    {
      heading: "Control plane: personalisation and resilience",
      blocks: [
        { kind: "prose", md: "**Home page**: rows of titles ranked per user. Offline: ML models produce candidate rankings per user and row type; online: a page assembly service picks rows, ranks titles within rows using fresh context (time of day, device), chooses artwork per user, and caches the result. Precompute for active users; fall back to popular rows if personalisation is down.\n\n**Data stores**: Cassandra for viewing history and bookmarks (multi-region, high write volume), EVCache (memcached-based) for caching, Kafka for events, a data lake for training.\n\n**Resilience** (Netflix's famous practices): multi-region active-active control plane with traffic evacuation when a region fails; bulkheads and circuit breakers (Hystrix lineage) with fallbacks; chaos engineering (Chaos Monkey/Kong) to continuously test.\n\n**Metrics that matter**: startup time, rebuffer ratio, video quality delivered, playback errors, stream starts per second (a key health signal: a drop means something broke)." },
        { kind: "callout", tone: "info", title: "Contrast with YouTube", md: "YouTube: user uploads, long tail, fast publish, encode quickly then improve. Netflix: curated catalogue, heavy per-title encoding, proactive caching in ISPs. Saying this contrast shows understanding." },
      ],
    },
  ],
  outcomes: { explain: ["Control vs data plane", "Per-title encoding", "Proactive ISP caching and steering", "Personalised home page assembly"], implement: ["Playback flow with entitlement and DRM", "Fallbacks for personalisation"], gaps: ["Recommendation model details"] },
  exercises: [
    { level: "Design", prompt: "Why can Netflix pre-position content while YouTube can't as much?", solution: "Netflix's catalogue is curated and releases are known in advance, so popularity can be predicted and content pushed to ISP caches during off-peak hours; YouTube's long-tail, user-generated uploads are less predictable and appear continuously." },
    { level: "Design", prompt: "What happens when the personalisation service fails?", solution: "Page assembly falls back to cached personalised pages or generic popular/trending rows, so users can still browse and play; circuit breakers prevent cascading failures." },
    { level: "Understand", prompt: "What is per-title encoding?", solution: "Choosing the bitrate ladder (and even per-shot parameters) based on each title's visual complexity, so simple content uses fewer bits and complex content gets enough, improving quality per bit." },
  ],
  interview: [
    { q: "How would you design video delivery for 200M subscribers?", a: "Encode titles into ABR ladders per codec, distribute via a CDN with appliances inside ISPs filled proactively off-peak, steer clients to the closest healthy cache, and keep the control plane in multi-region cloud services.", bar: "Separates control and data plane." },
    { q: "How is the home page personalised quickly?", a: "Offline models generate candidates; an online assembly service ranks rows and titles with real-time context, chooses artwork, caches results, and falls back to popular content." },
    { q: "Which metrics show streaming health?", a: "Stream starts per second, startup latency, rebuffering rate, delivered bitrate/quality, and playback error rate." },
  ],
  references: [
    { title: "Netflix Open Connect overview", url: "https://openconnect.netflix.com/en/" },
    { title: "Netflix TechBlog: Per-title encode optimization", url: "https://netflixtechblog.com/per-title-encode-optimization-7e99442b62a2" },
  ],
};

export const SD_ADV_DIVES_1: DeepDive[] = [PAYMENTS, TICKETS, SCHEDULER, CRAWLER, STREAMING];
