import type { VisualLessonDef } from "../schema.ts";
import { e, f, n } from "./helpers.ts";

/* ───────────── Rate limiter (design problem) ───────────── */

export const SD_RATE_LIMITER: VisualLessonDef = {
  id: "sd-rate-limiter",
  hook: "Design the component every API gateway needs.",
  intro: {
    what: "Here you **design a rate-limiting system** — the component an API gateway uses to decide, for every single request, \"is this client still within its limit?\" It must answer in about a millisecond, stay accurate across many gateway servers, and let teams change limits without redeploying.",
    problem: "Your API gets 1 million requests per second through 50 gateway servers. Each customer has limits (100/s for free tier, 2,000/s for enterprise; 5/min on the OTP endpoint). If every gateway counts on its own, a client spread across 50 servers gets 50× its limit. If the check is slow, every request in the company gets slower.",
    analogy: "Turnstiles at a metro station that share one live counter per ticket type. Whichever gate you use, the system knows how many times your pass was used this minute and blocks you instantly at the limit — without slowing everyone else in the queue.",
    useCases: [
      "Public API platforms (Stripe, GitHub, Razorpay) limiting per API key.",
      "Login/OTP protection against brute force and SMS abuse.",
      "Protecting expensive internal services from overload.",
    ],
    terms: [
      { term: "Rule", meaning: "A limit definition: who (key type), which endpoint, how many per time window." },
      { term: "Key", meaning: "What you count against: API key, user id, IP, or a combination." },
      { term: "Token bucket", meaning: "Counter that refills at a fixed rate; each request spends one token." },
      { term: "Lua script", meaning: "Code Redis runs atomically — no other command interleaves." },
      { term: "Fail-open / fail-closed", meaning: "If the limiter breaks: allow traffic (open) or block it (closed)." },
      { term: "Hot key", meaning: "One key receiving a huge share of the traffic (a big customer)." },
    ],
  },
  scenes: [
    {
      title: "Step 1 · Requirements",
      text: "Limit requests per client/key per rule; return **429** with retry info; change rules without redeploying. Non-functional: adds **< 2 ms**, accurate across all gateway nodes, highly available, with a clear fail-open/fail-closed policy.",
      nodes: [n("fr", "box", "Functional", 280, 200, { tone: "accent", rows: ["limit per key + rule", "429 + Retry-After", "rules change live"], w: 220 }), n("nfr", "box", "Non-functional", 690, 200, { tone: "violet", rows: ["< 2 ms overhead", "accurate across nodes", "highly available", "fail-open policy"], w: 220 })],
    },
    {
      title: "Step 2 · Scale",
      text: "**1M requests/s** across gateways, ~**10M distinct keys**. A token bucket needs ~50 bytes per key → about **500 MB** — easily fits in memory in a Redis cluster. Every request means one read-modify-write on its key.",
      nodes: [n("t", "box", "Traffic", 200, 200, { rows: ["1M req/s", "= 1M limiter checks/s"], w: 200 }), n("k", "box", "Keys", 520, 200, { rows: ["10M keys × 50 B", "≈ 500 MB"], w: 180 }), n("x", "cache", "Fits in Redis memory", 830, 200, { tone: "ok" })],
      edges: [e("t", "k"), e("k", "x")],
    },
    {
      title: "Step 3 · Where it lives",
      text: "Put the limiter **in the API gateway** as middleware, before requests reach any service. Rules come from a config service and are cached in each gateway; counters live in a shared Redis cluster.",
      nodes: [n("c", "client", "Clients", 90, 200), n("g", "gateway", "API gateway", 360, 200, { tone: "accent", rows: ["limiter middleware", "rules (cached)"], w: 190 }), n("r", "cache", "Redis cluster", 360, 350, { sub: "counters" }), n("cfg", "box", "Rules service", 360, 55, { sub: "push config" }), n("svc", "service", "Backend services", 780, 200)],
      edges: [e("c", "g"), e("g", "r"), e("cfg", "g", { dashed: true }), e("g", "svc")],
      flows: [f("c g svc", "allowed", { at: 0, dur: 2, tone: "ok" }), f("c g c", "429", { at: 1.2, dur: 1.4, tone: "bad" })],
    },
    {
      title: "Step 4 · Choosing the algorithm",
      text: "**Fixed window**: simplest, but allows double bursts at window edges. **Sliding log**: exact, but stores every timestamp. **Sliding window counter**: good accuracy, low memory. **Token bucket**: allows controlled bursts — the common default.",
      nodes: [n("fw", "box", "Fixed window", 200, 100, { rows: ["simple", "✗ edge bursts"], w: 170 }), n("sl", "box", "Sliding log", 200, 300, { rows: ["exact", "✗ memory per request"], w: 190 }), n("sw", "box", "Sliding counter", 560, 100, { rows: ["accurate enough", "low memory"], w: 180 }), n("tb", "box", "Token bucket", 560, 300, { tone: "accent", rows: ["bursts + steady rate", "2 numbers per key"], w: 200 }), n("pick", "box", "Pick", 860, 300, { tone: "ok", sub: "token bucket" })],
      edges: [e("tb", "pick")],
    },
    {
      title: "Step 5 · Atomic check in Redis",
      text: "Each check runs a small **Lua script** in Redis: read `{tokens, lastRefill}`, add tokens for the time passed, take one if available, write back, return allowed + remaining. Because Redis runs the script atomically, two gateways can't both grab the last token.",
      nodes: [n("g1", "gateway", "Gateway 1", 200, 110), n("g2", "gateway", "Gateway 2", 200, 290), n("r", "cache", "Redis", 640, 200, { tone: "accent", rows: ["bucket:key_9f3", "tokens 1 → 0", "EVALSHA token_bucket"], w: 210 })],
      edges: [e("g1", "r"), e("g2", "r")],
      flows: [f("g1 r g1", "allowed ✓", { at: 0, dur: 1.6, tone: "ok" }), f("g2 r g2", "denied (0 left)", { at: 0.3, dur: 1.6, tone: "bad" })],
    },
    {
      title: "Step 6 · Response to the client",
      text: "Allowed requests pass through with headers like `X-RateLimit-Remaining`. Rejected ones get **429 Too Many Requests** with `Retry-After`, so well-behaved clients back off instead of hammering.",
      nodes: [n("c", "client", "Client", 160, 200), n("g", "gateway", "API gateway", 560, 200, { tone: "accent" })],
      edges: [e("c", "g")],
      flows: [f("g c", "200 · Remaining: 3", { at: 0, dur: 1.2, tone: "ok" }), f("g c", "200 · Remaining: 0", { at: 1.3, dur: 1.2, tone: "warn" }), f("g c", "429 · Retry-After: 2", { at: 2.6, dur: 1.2, tone: "bad" })],
    },
    {
      title: "Step 7 · Hot keys and scale",
      text: "Redis Cluster shards keys across nodes. For one giant customer doing 50k req/s on a single key, gateways can **pre-fetch a batch of tokens** (say 100) and spend them locally, syncing with Redis only once per batch — slight inaccuracy for a huge reduction in Redis calls.",
      nodes: [n("g", "gateway", "Gateway", 200, 200, { tone: "accent", rows: ["local tokens for key_big: 87"], w: 230 }), n("r1", "cache", "Redis shard 1", 660, 90), n("r2", "cache", "Redis shard 2", 660, 200, { tone: "warn", sub: "key_big" }), n("r3", "cache", "Redis shard 3", 660, 310)],
      edges: [e("g", "r1", { dashed: true }), e("g", "r2"), e("g", "r3", { dashed: true })],
      flows: [f("g r2 g", "take 100 tokens", { dur: 2, tone: "violet" })],
    },
    {
      title: "Step 8 · When Redis fails",
      text: "Decide up front. Most APIs **fail open** (allow traffic, use a rough local in-memory limit) so a limiter outage doesn't become a full outage. Sensitive endpoints like login/OTP **fail closed**. Alert on it either way.",
      nodes: [n("c", "client", "Clients", 110, 200), n("g", "gateway", "API gateway", 400, 200, { tone: "warn", rows: ["/search → fail open", "/otp → fail closed"], w: 200 }), n("r", "cache", "Redis", 740, 90, { down: true }), n("svc", "service", "Services", 740, 300, { tone: "ok" })],
      edges: [e("c", "g"), e("g", "r", { dashed: true, tone: "bad" }), e("g", "svc")],
      flows: [f("c g svc", "/search allowed", { at: 0, dur: 2, tone: "ok" }), f("c g c", "/otp 503", { at: 1, dur: 1.5, tone: "bad" })],
    },
  ],
  recap: [
    "Limiter runs as gateway middleware; rules from a config service; counters in a shared Redis cluster.",
    "Token bucket is the usual choice; know fixed window, sliding log and sliding counter trade-offs.",
    "Atomic Lua scripts prevent races between gateways.",
    "Return 429 + Retry-After; expose remaining quota in headers.",
    "Handle hot keys with local token batches; decide fail-open vs fail-closed per endpoint.",
  ],
  mistakes: [
    "Per-gateway in-memory counters → real limit multiplied by number of gateways.",
    "Two separate Redis calls (GET then SET) instead of one atomic operation.",
    "Limiting only by IP — many users share an IP behind NAT/mobile carriers.",
  ],
  interview:
    "\"The limiter is gateway middleware. Rules are pushed from a config service; counters are token buckets in Redis Cluster updated by an atomic Lua script, adding about 1 ms. Clients over the limit get 429 with Retry-After. For very hot keys gateways lease token batches locally. If Redis is down we fail open with a local fallback limit, except for auth/OTP endpoints which fail closed.\"",
  sources: [
    { title: "Scaling your API with rate limiters — Stripe", url: "https://stripe.com/blog/rate-limiters", note: "Token bucket in Redis, plus concurrency limiters and load shedding." },
    { title: "Rate limiting, cells and GCRA — Brandur Leach", url: "https://brandur.org/rate-limiting" },
  ],
};

/* ───────────── Key-value store ───────────── */

export const SD_KV_STORE: VisualLessonDef = {
  id: "sd-key-value-store",
  hook: "Build a mini DynamoDB: partitioning, replication and quorums.",
  intro: {
    what: "A **distributed key-value store** saves data as simple pairs — a key like `cart:42` and a value (any bytes) — spread across many machines. You can `put`, `get` and `delete` by key, and it keeps working even when some machines fail. Amazon's Dynamo, Cassandra and Riak work this way.",
    problem: "Amazon's shopping cart must accept \"add to cart\" during the busiest sale of the year, even if a few servers or a network link fail. One database server can't hold 100 TB or serve a million operations per second, and taking the cart offline for a failover is unacceptable. You need data spread across hundreds of nodes, with copies, and no single point of failure.",
    analogy: "A huge coat-check run by many attendants. A rule (hashing) tells everyone which attendant stores each ticket number, and each coat is also copied to the next two attendants. If one attendant takes a break, the others can still find your coat.",
    useCases: [
      "Shopping carts, sessions, user preferences (Amazon Dynamo / DynamoDB).",
      "Messaging and feeds at large scale (Cassandra at Discord, Netflix).",
      "Interview favourite: tests consistent hashing, replication, quorums and failure handling.",
    ],
    terms: [
      { term: "Consistent hashing", meaning: "Placing nodes and keys on a ring so adding a node moves only a small slice of keys." },
      { term: "Virtual nodes", meaning: "Each machine owns many small slices of the ring, for even balance." },
      { term: "Replication factor (N)", meaning: "How many copies of each key are stored (often 3)." },
      { term: "Quorum (R / W)", meaning: "How many replicas must answer a read (R) or acknowledge a write (W)." },
      { term: "Coordinator", meaning: "The node that receives a request and talks to the replicas for that key." },
      { term: "Hinted handoff", meaning: "Temporarily storing a write for a down node and delivering it when it returns." },
    ],
  },
  scenes: [
    {
      title: "Step 1 · Requirements",
      text: "API: `put(key, value)`, `get(key)`, `delete(key)`. Must scale to **100 TB** and **1M ops/s**, stay available when nodes fail, keep latency in single-digit milliseconds, and let callers choose consistency per request.",
      nodes: [n("fr", "box", "Functional", 280, 200, { tone: "accent", rows: ["put / get / delete", "tunable consistency"], w: 210 }), n("nfr", "box", "Non-functional", 690, 200, { tone: "violet", rows: ["100 TB · 1M ops/s", "always writable", "survive node failures", "< 10 ms"], w: 210 })],
    },
    {
      title: "Step 2 · Partition keys with consistent hashing",
      text: "Arrange nodes on a **hash ring**. Hash each key to a point on the ring and walk clockwise to the first node — that node owns the key. Adding a node only takes over the keys between it and its neighbour, instead of reshuffling everything.",
      nodes: [n("a", "db", "Node A", 480, 50), n("b", "db", "Node B", 820, 200), n("c", "db", "Node C", 480, 350), n("d", "db", "Node D", 140, 200), n("k", "box", "hash(cart:42)", 480, 200, { tone: "accent", w: 160 })],
      edges: [e("a", "b", { plain: true, dashed: true }), e("b", "c", { plain: true, dashed: true }), e("c", "d", { plain: true, dashed: true }), e("d", "a", { plain: true, dashed: true }), e("k", "b", { tone: "accent", label: "clockwise → B" })],
      key: "Each physical machine gets many virtual positions on the ring to spread load evenly.",
    },
    {
      title: "Step 3 · Replicate to the next N nodes",
      text: "With **N = 3**, the key is stored on its owner and the next two nodes clockwise. Any one of them can fail and the data is still there.",
      nodes: [n("a", "db", "Node A", 480, 50), n("b", "db", "Node B", 820, 200, { tone: "accent", rows: ["cart:42 (owner)"], w: 160 }), n("c", "db", "Node C", 480, 350, { tone: "ok", rows: ["cart:42 (replica)"], w: 160 }), n("d", "db", "Node D", 140, 200, { tone: "ok", rows: ["cart:42 (replica)"], w: 160 })],
      edges: [e("b", "c", { tone: "ok" }), e("c", "d", { tone: "ok" })],
      flows: [f("b c", "copy", { dur: 1.2, tone: "ok" }), f("c d", "copy", { dur: 1.2, tone: "ok" })],
    },
    {
      title: "Step 4 · Writes: wait for W acknowledgements",
      text: "A client can send to any node; it becomes the **coordinator**, forwards the write to the 3 replicas, and returns success once **W = 2** have acknowledged. The third catches up shortly after.",
      nodes: [n("cl", "client", "Client", 120, 200), n("co", "server", "Coordinator", 400, 200, { tone: "accent", sub: "W = 2" }), n("r1", "db", "Replica B", 780, 80, { tone: "ok" }), n("r2", "db", "Replica C", 780, 200, { tone: "ok" }), n("r3", "db", "Replica D", 780, 320, { sub: "slow" })],
      edges: [e("cl", "co"), e("co", "r1"), e("co", "r2"), e("co", "r3", { dashed: true })],
      flows: [f("cl co", "put cart:42", { at: 0, dur: 1 }), f("co r1 co", "ack", { at: 1, dur: 1.4, tone: "ok" }), f("co r2 co", "ack", { at: 1.1, dur: 1.4, tone: "ok" }), f("co cl", "OK (2 of 3)", { at: 2.6, dur: 1, tone: "ok" }), f("co r3", "late", { at: 1, dur: 3, tone: "dim" })],
    },
    {
      title: "Step 5 · Reads: ask R replicas, newest wins",
      text: "Reads go to **R = 2** replicas and return the value with the newest version. Because **R + W > N** (2 + 2 > 3), at least one of the replicas read must hold the latest write. If a replica returns an old version, the coordinator fixes it (**read repair**).",
      nodes: [n("cl", "client", "Client", 120, 200), n("co", "server", "Coordinator", 400, 200, { tone: "accent", sub: "R = 2" }), n("r1", "db", "Replica B", 780, 110, { tone: "ok", rows: ["v7 (new)"] }), n("r3", "db", "Replica D", 780, 300, { tone: "warn", rows: ["v6 (old)"] })],
      edges: [e("cl", "co"), e("co", "r1"), e("co", "r3")],
      flows: [f("co r1 co", "v7", { at: 0, dur: 1.4, tone: "ok" }), f("co r3 co", "v6", { at: 0.1, dur: 1.4, tone: "warn" }), f("co cl", "return v7", { at: 1.6, dur: 1, tone: "ok" }), f("co r3", "repair → v7", { at: 1.7, dur: 1.2, tone: "violet" })],
      key: "Tune per request: W = 1 for fast writes, R = W = 2 for stronger reads, etc.",
    },
    {
      title: "Step 6 · A node is down: hinted handoff",
      text: "Replica C is down during a write. Instead of failing, the coordinator writes to the next healthy node with a **hint** (\"this belongs to C\"). When C returns, the hint is delivered and deleted. Writes stay available.",
      nodes: [n("co", "server", "Coordinator", 180, 200, { tone: "accent" }), n("b", "db", "Replica B", 560, 70, { tone: "ok" }), n("c", "db", "Replica C", 560, 200, { down: true }), n("e2", "db", "Node E", 560, 330, { tone: "violet", rows: ["hint: for C"], w: 150 })],
      edges: [e("co", "b"), e("co", "c", { dashed: true, tone: "bad" }), e("co", "e2", { tone: "violet" }), e("e2", "c", { dashed: true, label: "later" })],
      flows: [f("co b", "write", { at: 0, dur: 1.2, tone: "ok" }), f("co e2", "write + hint", { at: 0.2, dur: 1.2, tone: "violet" })],
    },
    {
      title: "Step 7 · Inside one node: fast writes on disk",
      text: "Each node writes to a **commit log** (for durability) and an in-memory table; when it's full, it's flushed to an immutable sorted file (**SSTable**). Reads check memory, then files, using **bloom filters** to skip files that can't contain the key. Background **compaction** merges files.",
      nodes: [n("w", "box", "Write", 120, 200), n("log", "box", "Commit log", 380, 90, { sub: "append-only" }), n("mem", "box", "Memtable", 380, 300, { tone: "accent", sub: "in memory" }), n("ss", "db", "SSTables", 760, 300, { rows: ["sst-1 · sst-2 · sst-3"], w: 190 }), n("cmp", "worker", "Compaction", 760, 90, { sub: "merge files" })],
      edges: [e("w", "log"), e("w", "mem"), e("mem", "ss", { label: "flush" }), e("cmp", "ss", { dashed: true })],
      flows: [f("w log", "append", { at: 0, dur: 1 }), f("w mem", "insert", { at: 0, dur: 1 }), f("mem ss", "flush", { at: 1.5, dur: 1.4, tone: "violet" })],
    },
    {
      title: "Step 8 · Trade-offs and conflicts",
      text: "This **leaderless** design favours availability: two clients can write the same key on different replicas during a partition. Resolve with **last-write-wins** (simple, may drop an update) or **version vectors** (keep both, let the app merge — Amazon merged shopping carts). Nodes detect each other's failures by **gossip**.",
      nodes: [n("a", "db", "Replica B", 220, 120, { rows: ["cart: [shoes]"], w: 160 }), n("b", "db", "Replica D", 220, 300, { rows: ["cart: [socks]"], w: 160 }), n("m", "server", "Merge", 580, 200, { tone: "accent", sub: "version vectors" }), n("r", "box", "Result", 850, 200, { tone: "ok", rows: ["[shoes, socks]"], w: 160 })],
      edges: [e("a", "m"), e("b", "m"), e("m", "r")],
      flows: [f("a m r", "", { at: 0, dur: 2 }), f("b m r", "", { at: 0.3, dur: 2 })],
    },
  ],
  recap: [
    "Partition with consistent hashing + virtual nodes; replicate each key to N nodes.",
    "Quorums: write waits for W acks, read asks R replicas; R + W > N gives overlap.",
    "Stay available through failures: sloppy quorum + hinted handoff; fix drift with read repair and anti-entropy.",
    "Per-node storage: commit log + memtable + SSTables + compaction (LSM tree).",
    "Conflicts: last-write-wins vs version vectors with app-level merge.",
  ],
  mistakes: [
    "Using `hash(key) % numNodes` — adding a node moves almost every key.",
    "Claiming R + W > N gives full linearizability in all failure cases (sloppy quorums weaken it).",
    "Forgetting to explain how a node failure is detected and repaired.",
  ],
  interview:
    "\"Keys are placed on a consistent-hash ring with virtual nodes and replicated to the next 3 nodes. Any node can coordinate; writes return after W = 2 acks and reads query R = 2 and repair stale replicas, so R + W > N. When a replica is down we use hinted handoff, and Merkle-tree anti-entropy fixes long-term drift. Each node uses an LSM engine. Conflicts are resolved by last-write-wins by default, version vectors where merging matters.\"",
  sources: [
    { title: "Dynamo: Amazon's Highly Available Key-value Store (SOSP 2007)", url: "https://allthingsdistributed.com/2007/10/amazons_dynamo.html", note: "The original paper: consistent hashing, quorums, hinted handoff, vector clocks." },
    { title: "Dynamo paper (PDF)", url: "https://www.cs.princeton.edu/courses/archive/fall15/cos518/papers/dynamo.pdf" },
  ],
};

/* ───────────── Notification service ───────────── */

export const SD_NOTIFICATIONS: VisualLessonDef = {
  id: "sd-notification-service",
  hook: "One platform that sends every push, SMS and email in the company.",
  intro: {
    what: "A **notification service** is a shared platform that other teams call to notify users: \"send user 42 the *order shipped* message by push and email\". It applies user preferences, fills in templates, and delivers through outside providers — Apple/Google for push, an SMS gateway, an email provider — tracking whether each one arrived.",
    problem: "Without it, every team (orders, payments, marketing, security) builds its own sending code: users get duplicate or 3 a.m. messages, opt-outs are ignored, and when the SMS provider goes down, OTPs silently fail and nobody can log in. During a sale, a marketing blast of 10 million messages can delay critical OTPs by an hour.",
    analogy: "A post office for the whole company. Departments drop off letters with an address and a form; the post office checks the recipient's preferences (\"no calls after 10 pm\"), uses the right courier for each kind of delivery, retries failed deliveries, and keeps express mail (OTPs) away from the bulk-mail queue.",
    useCases: [
      "OTPs and security alerts (must arrive in seconds).",
      "Order, delivery and payment updates (Swiggy, Amazon, banks).",
      "Marketing campaigns to millions of users.",
    ],
    terms: [
      { term: "Channel", meaning: "How a message is delivered: push, SMS, email, in-app." },
      { term: "Provider", meaning: "The outside service that actually delivers: APNs/FCM (push), Twilio/MSG91 (SMS), SES/SendGrid (email)." },
      { term: "Template", meaning: "A message with placeholders: “Hi {name}, your order {id} has shipped”." },
      { term: "Idempotency key", meaning: "A unique id per request so retries don't send the same notification twice." },
      { term: "Priority queue", meaning: "Separate queues so urgent messages aren't stuck behind bulk ones." },
      { term: "DLQ", meaning: "Dead-letter queue: where messages go after repeated failures, for inspection and replay." },
    ],
  },
  scenes: [
    {
      title: "Step 1 · Requirements",
      text: "Internal services send a request (user, template, channels, priority). The platform applies **preferences, opt-outs and quiet hours**, supports scheduling, and tracks delivery. Non-functional: **50M/day** with bursts of 100k/min, **OTPs within seconds**, no duplicates, survive provider outages.",
      nodes: [n("fr", "box", "Functional", 280, 200, { tone: "accent", rows: ["send by template", "push · SMS · email", "preferences & quiet hours", "delivery tracking"], w: 230 }), n("nfr", "box", "Non-functional", 690, 200, { tone: "violet", rows: ["50M / day, 10× bursts", "OTP < 5 s", "no duplicates", "provider failover"], w: 220 })],
    },
    {
      title: "Step 2 · Accept fast, process asynchronously",
      text: "The API validates the request, checks the **idempotency key** (drop duplicates), stores it, puts it on **Kafka**, and immediately returns `202 Accepted`. The calling service never waits for SMS gateways or Apple's servers.",
      nodes: [n("svc", "service", "Order service", 110, 200), n("api", "server", "Notification API", 390, 200, { tone: "accent", rows: ["validate", "dedupe by key"], w: 180 }), n("db", "db", "Notifications DB", 390, 360), n("k", "queue", "Kafka", 720, 200, { tone: "violet" })],
      edges: [e("svc", "api"), e("api", "db"), e("api", "k")],
      flows: [f("svc api", "send ORDER_SHIPPED", { at: 0, dur: 1.2 }), f("api k", "enqueue", { at: 1.3, dur: 1.2, tone: "violet" }), f("api svc", "202 Accepted", { at: 1.3, dur: 1.2, tone: "ok" })],
    },
    {
      title: "Step 3 · Route: preferences and templates",
      text: "A router consumes the request, loads the user's **preferences** (channels allowed, quiet hours, opt-outs) and **device tokens/contacts**, renders the **template** in the user's language, and emits one job per channel.",
      nodes: [n("k", "queue", "Kafka", 110, 200, { tone: "violet" }), n("rt", "worker", "Router", 400, 200, { tone: "accent" }), n("pref", "db", "Preferences", 400, 60, { rows: ["push ✓ · SMS ✗ · email ✓"], w: 210 }), n("tpl", "box", "Templates", 400, 350, { rows: ["Hi {name}, order {id} shipped"], w: 240 }), n("push", "queue", "push jobs", 780, 120), n("mail", "queue", "email jobs", 780, 280)],
      edges: [e("k", "rt"), e("pref", "rt", { dashed: true }), e("tpl", "rt", { dashed: true }), e("rt", "push"), e("rt", "mail")],
      flows: [f("k rt", "", { at: 0, dur: 1 }), f("rt push", "push job", { at: 1.2, dur: 1.2, tone: "ok" }), f("rt mail", "email job", { at: 1.3, dur: 1.2, tone: "ok" })],
    },
    {
      title: "Step 4 · Channel workers talk to providers",
      text: "Each channel has its own workers that call the external provider — **FCM/APNs** for push, an SMS gateway, an email service — respecting each provider's rate limits.",
      nodes: [n("pq", "queue", "push jobs", 120, 90), n("sq", "queue", "SMS jobs", 120, 200), n("eq", "queue", "email jobs", 120, 310), n("pw", "worker", "Push workers", 430, 90), n("sw", "worker", "SMS workers", 430, 200), n("ew", "worker", "Email workers", 430, 310), n("fcm", "box", "FCM / APNs", 780, 90, { tone: "ok" }), n("sms", "box", "SMS gateway", 780, 200, { tone: "ok" }), n("ses", "box", "Email provider", 780, 310, { tone: "ok" })],
      edges: [e("pq", "pw"), e("sq", "sw"), e("eq", "ew"), e("pw", "fcm"), e("sw", "sms"), e("ew", "ses")],
      flows: [f("pq pw fcm", "", { at: 0, dur: 2, tone: "ok" }), f("sq sw sms", "", { at: 0.4, dur: 2, tone: "ok" }), f("eq ew ses", "", { at: 0.8, dur: 2, tone: "ok" })],
    },
    {
      title: "Step 5 · Separate lanes by priority",
      text: "A 10-million-user marketing blast must never delay an OTP. Use **separate topics/queues and worker pools per priority** so critical messages always have their own fast lane.",
      nodes: [n("api", "server", "Notification API", 130, 200), n("hi", "queue", "HIGH · OTP, security", 500, 90, { tone: "ok", rows: ["queue: 12"], w: 220 }), n("lo", "queue", "LOW · marketing", 500, 310, { tone: "warn", rows: ["queue: 9,800,000"], w: 220 }), n("hw", "worker", "Dedicated workers", 840, 90, { tone: "ok" }), n("lw", "worker", "Bulk workers", 840, 310)],
      edges: [e("api", "hi"), e("api", "lo"), e("hi", "hw"), e("lo", "lw")],
      flows: [f("api hi hw", "OTP 482913", { at: 0, dur: 1.6, tone: "ok" }), f("api lo", "campaign", { at: 0.4, dur: 1.4, tone: "warn" })],
    },
    {
      title: "Step 6 · Track delivery",
      text: "Providers report back (accepted, delivered, bounced) through **webhooks**. A status updater records each attempt in a delivery log, so support can answer \"did the OTP actually go out?\" and dashboards show success rate per provider.",
      nodes: [n("prov", "box", "SMS gateway", 140, 200, { tone: "ok" }), n("wh", "server", "Webhook receiver", 460, 200, { tone: "accent", sub: "verifies signature" }), n("log", "db", "Delivery log", 800, 200, { rows: ["n_77 · SMS · DELIVERED · 1.8 s"], w: 240 })],
      edges: [e("prov", "wh"), e("wh", "log")],
      flows: [f("prov wh log", "DELIVERED", { dur: 2, tone: "ok" })],
    },
    {
      title: "Step 7 · Retries, failover and the DLQ",
      text: "If a provider fails, retry with **exponential backoff**; a **circuit breaker** stops hammering a dead provider and switches to a **backup provider**. Messages that still fail go to a **dead-letter queue** for inspection and replay. Retries are safe because each notification has an id the workers dedupe on.",
      nodes: [n("sw", "worker", "SMS workers", 150, 200, { tone: "accent" }), n("p1", "box", "SMS provider A", 520, 80, { down: true }), n("p2", "box", "SMS provider B", 520, 210, { tone: "ok", sub: "failover" }), n("dlq", "queue", "Dead-letter queue", 520, 340, { tone: "warn" })],
      edges: [e("sw", "p1", { dashed: true, tone: "bad", label: "breaker OPEN" }), e("sw", "p2", { tone: "ok" }), e("sw", "dlq", { dashed: true })],
      flows: [f("sw p2", "OTP", { at: 0, dur: 1.4, tone: "ok" }), f("sw dlq", "gave up after 5", { at: 1, dur: 1.4, tone: "warn" })],
    },
    {
      title: "Step 8 · The whole picture",
      text: "Services → API (dedupe) → Kafka by priority → router (preferences + templates) → channel workers (rate-limited, retries, failover) → providers → webhooks → delivery log. Exactly-once delivery is impossible over SMS/push, so aim for **at-least-once + idempotency** and a tiny duplicate rate.",
      nodes: [n("s", "service", "Services", 90, 200), n("api", "server", "API", 260, 200, { tone: "accent" }), n("k", "queue", "Kafka", 420, 200, { tone: "violet" }), n("rt", "worker", "Router", 580, 200), n("w", "worker", "Workers", 740, 200), n("p", "box", "Providers", 880, 110, { tone: "ok" }), n("log", "db", "Delivery log", 880, 300)],
      edges: [e("s", "api"), e("api", "k"), e("k", "rt"), e("rt", "w"), e("w", "p"), e("p", "log", { dashed: true, label: "webhooks" })],
      flows: [f("s api k rt w p", "notification", { dur: 3.4, tone: "ok" })],
    },
  ],
  recap: [
    "Accept quickly (202) with idempotency, then process asynchronously via Kafka.",
    "Router applies preferences, opt-outs, quiet hours and templates; emits per-channel jobs.",
    "Per-channel, per-priority queues and workers keep OTPs fast during marketing blasts.",
    "Retries with backoff, circuit breakers, provider failover and a DLQ for what still fails.",
    "Delivery tracking via provider webhooks into a delivery log; at-least-once + dedupe.",
  ],
  mistakes: [
    "Calling SMS/email providers synchronously inside the caller's request.",
    "One shared queue for OTPs and marketing.",
    "No idempotency key — retries and duplicate requests spam users.",
  ],
  interview:
    "\"Services call the notification API with an idempotency key; we persist, publish to Kafka by priority and return 202. A router applies preferences and renders templates, then per-channel workers send via providers with rate limits, retries and circuit-breaker failover to a secondary provider. OTPs have a dedicated topic and worker pool. Provider webhooks update a delivery log in Cassandra, and failures land in a DLQ we can replay.\"",
  sources: [
    { title: "FCM architectural overview — Firebase docs", url: "https://firebase.google.com/docs/cloud-messaging/fcm-architecture", note: "How push messages flow from your server through FCM/APNs to devices." },
    { title: "Scaling your API with rate limiters — Stripe", url: "https://stripe.com/blog/rate-limiters", note: "Useful for provider-side and per-tenant limits." },
  ],
};

export const SD_BEGINNER_2 = [SD_RATE_LIMITER, SD_KV_STORE, SD_NOTIFICATIONS];
