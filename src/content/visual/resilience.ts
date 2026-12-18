import type { VisualLessonDef } from "../schema.ts";
import { e, f, n } from "./helpers.ts";

/* ───────────── CAP ───────────── */

const ca = n("ca", "user", "Client A", 90, 110);
const cb = n("cb", "user", "Client B", 870, 110);

export const CAP: VisualLessonDef = {
  id: "ds-cap",
  hook: "What a replicated system must give up when the network splits.",
  scenes: [
    {
      title: "Two replicas, kept in sync",
      text: "Data is copied to two nodes so either can serve requests. Normally a write to one is replicated to the other, so both answer `x = 1`.",
      nodes: [ca, cb, n("n1", "db", "Node 1", 330, 250, { tone: "ok", rows: ["x = 1"] }), n("n2", "db", "Node 2", 630, 250, { tone: "ok", rows: ["x = 1"] })],
      edges: [e("ca", "n1"), e("cb", "n2"), e("n1", "n2", { plain: true, label: "replication" })],
      flows: [f("n1 n2", "sync", { dur: 1.4, tone: "violet" }), f("n2 n1", "sync", { dur: 1.4, tone: "violet" })],
    },
    {
      title: "The network partitions",
      text: "A link fails — the nodes are both alive but can't talk to each other. In a distributed system this **will** happen eventually, so partition tolerance isn't optional.",
      nodes: [ca, cb, n("n1", "db", "Node 1", 330, 250, { rows: ["x = 1"] }), n("n2", "db", "Node 2", 630, 250, { rows: ["x = 1"] })],
      edges: [e("ca", "n1"), e("cb", "n2"), e("n1", "n2", { plain: true, dashed: true, tone: "bad", label: "✕ partition" })],
      notes: [{ x: 480, y: 330, text: "P is a given — the choice is between C and A", tone: "bad" }],
    },
    {
      title: "A write lands on one side",
      text: "Client A sets `x = 2` on Node 1. Node 1 can't replicate it. Now Client B asks Node 2 for `x`. What should Node 2 do?",
      nodes: [ca, cb, n("n1", "db", "Node 1", 330, 250, { tone: "accent", rows: ["x = 2"] }), n("n2", "db", "Node 2", 630, 250, { tone: "warn", rows: ["x = 1 ?"] })],
      edges: [e("ca", "n1"), e("cb", "n2"), e("n1", "n2", { plain: true, dashed: true, tone: "bad", label: "✕" })],
      flows: [f("ca n1", "SET x = 2", { at: 0, dur: 1.2 }), f("cb n2", "GET x", { at: 1.6, dur: 1.2, tone: "violet" })],
    },
    {
      title: "Choose Consistency (CP): refuse to answer",
      text: "Node 2 can't prove its value is current, so it returns an error or times out. No one ever reads stale data — but Client B is **unavailable**.",
      nodes: [ca, cb, n("n1", "db", "Node 1", 330, 250, { rows: ["x = 2"] }), n("n2", "db", "Node 2", 630, 250, { tone: "bad", rows: ["x = 1"], sub: "won't serve" })],
      edges: [e("ca", "n1"), e("cb", "n2"), e("n1", "n2", { plain: true, dashed: true, tone: "bad", label: "✕" })],
      flows: [f("cb n2", "GET x", { dur: 1.2, tone: "violet" }), f("n2 cb", "503 / timeout", { dur: 1.2, tone: "bad" })],
      key: "CP fits money, inventory counts, locks, leader election (e.g. ZooKeeper, etcd, Spanner).",
    },
    {
      title: "Choose Availability (AP): answer with what you have",
      text: "Node 2 replies `x = 1`. Client B gets an answer, but it's **stale**. When the partition heals the nodes reconcile (last-write-wins, version vectors, CRDTs).",
      nodes: [ca, cb, n("n1", "db", "Node 1", 330, 250, { rows: ["x = 2"] }), n("n2", "db", "Node 2", 630, 250, { tone: "warn", rows: ["x = 1"], sub: "serves stale" })],
      edges: [e("ca", "n1"), e("cb", "n2"), e("n1", "n2", { plain: true, dashed: true, tone: "bad", label: "✕" })],
      flows: [f("cb n2", "GET x", { dur: 1.2, tone: "violet" }), f("n2 cb", "x = 1", { dur: 1.2, tone: "warn" })],
      key: "AP fits likes, carts, feeds, DNS, shopping wish-lists (e.g. Cassandra, DynamoDB defaults).",
    },
    {
      title: "Beyond CAP: most of the time there's no partition",
      text: "CAP only describes the partition case. Normally the real trade-off is **latency vs consistency** (PACELC): waiting for replicas makes reads/writes correct but slower. Good designs choose per operation — strong for payments, eventual for the like counter.",
      nodes: [n("pay", "service", "Payments", 220, 120, { tone: "accent", sub: "strong · CP" }), n("feed", "service", "Likes / feed", 220, 290, { tone: "ok", sub: "eventual · AP" }), n("db1", "db", "Consensus store", 640, 120, { sub: "quorum writes" }), n("db2", "db", "Replicated store", 640, 290, { sub: "async, any replica" })],
      edges: [e("pay", "db1", { label: "wait for majority" }), e("feed", "db2", { label: "fastest replica" })],
      flows: [f("pay db1", "debit", { at: 0, dur: 2, tone: "accent" }), f("feed db2", "+1 like", { at: 0.3, dur: 0.9, tone: "ok" })],
    },
  ],
  recap: [
    "During a network partition a replicated system must choose: stay consistent (reject some requests) or stay available (possibly serve stale data).",
    "'Pick 2 of 3' is misleading — partitions aren't optional, so the real choice is C vs A *during a partition*.",
    "CP examples: etcd, ZooKeeper, Spanner. AP examples: Cassandra, DynamoDB (default), DNS.",
    "PACELC: Else (no partition) you trade Latency vs Consistency.",
    "Choose per operation and per data type, not per company.",
  ],
  mistakes: [
    "Saying 'we choose CA' for a distributed system.",
    "Confusing the C in CAP (linearizability) with the C in ACID (constraints).",
    "Treating the whole product as one CAP choice instead of per feature.",
  ],
  interview:
    "\"For the wallet balance I need linearizable updates, so during a partition I'd rather reject a debit than double-spend — that's a CP choice backed by a consensus-replicated store. The activity feed is AP: a replica can serve slightly stale data and we reconcile later. Outside partitions, the feed uses async replicas for latency.\"",
  sources: [
    { title: "CAP Twelve Years Later: How the 'Rules' Have Changed — Eric Brewer", url: "https://www.infoq.com/articles/cap-twelve-years-later-how-the-rules-have-changed", note: "The author of CAP on why '2 of 3' misleads." },
    { title: "Perspectives on the CAP Theorem — Gilbert & Lynch", url: "https://groups.csail.mit.edu/tds/papers/Gilbert/Brewer2.pdf", note: "The formal view, plus coping techniques." },
  ],
};

/* ───────────── Two-phase commit ───────────── */

const coord = n("co", "server", "Coordinator", 200, 200, { tone: "accent" });

export const TWO_PC: VisualLessonDef = {
  id: "ds-2pc",
  hook: "All-or-nothing across machines — and why it blocks.",
  scenes: [
    {
      title: "The problem: one transaction, two databases",
      text: "Move ₹500 from an account in DB A to one in DB B. Either both changes happen or neither. A local transaction can't span two machines.",
      nodes: [coord, n("a", "db", "DB A", 650, 100, { rows: ["acct 1: −500"], w: 150 }), n("b", "db", "DB B", 650, 300, { rows: ["acct 9: +500"], w: 150 })],
      edges: [e("co", "a"), e("co", "b")],
      notes: [{ x: 650, y: 200, text: "crash in between = money vanishes", tone: "bad" }],
    },
    {
      title: "Phase 1 — PREPARE (voting)",
      text: "The coordinator asks every participant to **prepare**: do the work, lock the rows, write it durably to the log, but don't commit. Each replies YES (I can definitely commit) or NO.",
      nodes: [coord, n("a", "db", "DB A", 650, 100, { tone: "warn", rows: ["prepared · rows locked"], w: 170 }), n("b", "db", "DB B", 650, 300, { tone: "warn", rows: ["prepared · rows locked"], w: 170 })],
      edges: [e("co", "a"), e("co", "b")],
      flows: [f("co a", "PREPARE", { at: 0, dur: 1.2 }), f("co b", "PREPARE", { at: 0, dur: 1.2 }), f("a co", "YES", { at: 1.6, dur: 1.2, tone: "ok" }), f("b co", "YES", { at: 1.8, dur: 1.2, tone: "ok" })],
    },
    {
      title: "Phase 2 — COMMIT",
      text: "All voted YES, so the coordinator writes **COMMIT** to its own log (the point of no return) and tells everyone. Participants commit, release locks, and acknowledge.",
      nodes: [n("co", "server", "Coordinator", 200, 200, { tone: "ok", rows: ["decision: COMMIT"], w: 150 }), n("a", "db", "DB A", 650, 100, { tone: "ok", rows: ["committed"], w: 150 }), n("b", "db", "DB B", 650, 300, { tone: "ok", rows: ["committed"], w: 150 })],
      edges: [e("co", "a"), e("co", "b")],
      flows: [f("co a", "COMMIT", { at: 0, dur: 1.2, tone: "ok" }), f("co b", "COMMIT", { at: 0, dur: 1.2, tone: "ok" }), f("a co", "done", { at: 1.6, dur: 1.2 }), f("b co", "done", { at: 1.8, dur: 1.2 })],
    },
    {
      title: "Any NO → everyone aborts",
      text: "If one participant votes NO (constraint failed, timeout, crash before voting), the coordinator decides **ABORT** and everyone rolls back.",
      nodes: [n("co", "server", "Coordinator", 200, 200, { tone: "bad", rows: ["decision: ABORT"], w: 150 }), n("a", "db", "DB A", 650, 100, { rows: ["rolled back"], w: 150 }), n("b", "db", "DB B", 650, 300, { tone: "bad", rows: ["insufficient funds"], w: 160 })],
      edges: [e("co", "a"), e("co", "b")],
      flows: [f("b co", "NO", { at: 0, dur: 1.2, tone: "bad" }), f("co a", "ABORT", { at: 1.4, dur: 1.2, tone: "bad" }), f("co b", "ABORT", { at: 1.4, dur: 1.2, tone: "bad" })],
    },
    {
      title: "The weakness: a coordinator crash blocks everyone",
      text: "Participants voted YES and then the coordinator died. They **can't** commit (maybe someone voted NO) and **can't** abort (maybe the decision was COMMIT). They wait, holding locks, until the coordinator recovers.",
      nodes: [n("co", "server", "Coordinator", 200, 200, { down: true }), n("a", "db", "DB A", 650, 100, { tone: "warn", rows: ["YES… now what?", "locks held"], w: 160 }), n("b", "db", "DB B", 650, 300, { tone: "warn", rows: ["YES… now what?", "locks held"], w: 160 })],
      edges: [e("co", "a", { dashed: true, tone: "bad" }), e("co", "b", { dashed: true, tone: "bad" })],
      notes: [{ x: 420, y: 200, text: "blocked: other transactions queue on these rows", tone: "bad" }],
      key: "2PC is a blocking protocol — that's the price of atomicity across nodes.",
    },
    {
      title: "In practice",
      text: "2PC works well **inside** one database system (distributed SQL databases replicate the coordinator's state with Paxos/Raft so it can't just vanish). Across independent microservices, prefer a **Saga**: local transactions plus compensating actions, driven by events from an outbox.",
      nodes: [n("o", "service", "Order svc", 160, 200, { tone: "accent" }), n("p", "service", "Payment svc", 480, 110, { tone: "ok" }), n("i", "service", "Inventory svc", 480, 290, { tone: "bad", sub: "out of stock" }), n("comp", "service", "Compensate", 810, 110, { tone: "warn", sub: "refund payment" })],
      edges: [e("o", "p", { label: "event" }), e("p", "i", { label: "event" }), e("i", "comp", { tone: "warn", label: "failed → undo" })],
      flows: [f("o p", "OrderCreated", { dur: 1.2 }), f("p i", "PaymentDone", { dur: 1.2 }), f("i comp", "ReserveFailed", { dur: 1.2, tone: "bad" })],
    },
  ],
  recap: [
    "2PC: Phase 1 PREPARE/vote, Phase 2 COMMIT or ABORT. Unanimous YES required to commit.",
    "Participants log their prepared state durably so they can honour the decision after a crash.",
    "Main weakness: blocking — prepared participants hold locks while the coordinator is unreachable.",
    "Also: extra round trips and locks held across the network hurt latency and throughput.",
    "Use it inside a database system; between microservices prefer Sagas with idempotent steps and compensations.",
  ],
  mistakes: [
    "Proposing 2PC across microservices owned by different teams.",
    "Forgetting that the coordinator is a single point of failure unless it's replicated.",
    "Mixing up two-phase *commit* (atomic commit) with two-phase *locking* (concurrency control).",
  ],
  interview:
    "\"I'd avoid distributed transactions between services. The order flow is a saga: each service commits locally and publishes an event through an outbox; if inventory reservation fails, payment receives a compensating refund. 2PC gives atomicity but blocks if the coordinator fails while participants hold locks, which hurts availability.\"",
  sources: [
    { title: "Two-phase commit protocol — Wikipedia", url: "https://en.wikipedia.org/wiki/Two-phase_commit_protocol", note: "Message flow, logging and the blocking disadvantage." },
    { title: "Two-phase commit — UW CSE 452 lecture slides", url: "https://courses.cs.washington.edu/courses/cse452/18sp/2PC.pdf", note: "Failure cases step by step." },
    { title: "Consensus on Transaction Commit — Gray & Lamport", url: "https://microsoft.com/en-us/research/uploads/prod/2004/01/twophase-revised.pdf", note: "Paxos Commit: making 2PC non-blocking." },
  ],
};

/* ───────────── Circuit breaker ───────────── */

export const CIRCUIT_BREAKER: VisualLessonDef = {
  id: "rel-circuit-breakers",
  hook: "Fail fast so one sick dependency doesn't take everything down.",
  scenes: [
    {
      title: "A dependency gets slow",
      text: "The payment provider starts taking 10 s per call. The order service keeps calling it, and each call holds a thread while it waits.",
      nodes: [n("c", "client", "Clients", 90, 200), n("o", "service", "Order service", 400, 200, { tone: "warn", rows: ["threads busy 180 / 200"], w: 180 }), n("p", "service", "Payment API", 760, 200, { tone: "bad", sub: "p99 10 s" })],
      edges: [e("c", "o"), e("o", "p")],
      flows: [f("o p", "charge", { at: 0, dur: 3 }), f("o p", "charge", { at: 0.6, dur: 3 }), f("o p", "charge", { at: 1.2, dur: 3 })],
    },
    {
      title: "The failure cascades",
      text: "When all threads are stuck, the order service can't serve **anything** — even requests that never touch payments. Callers of the order service then time out too.",
      nodes: [n("c", "client", "Clients", 90, 200, { tone: "bad", sub: "timeouts" }), n("g", "gateway", "API gateway", 300, 200, { tone: "bad" }), n("o", "service", "Order service", 540, 200, { tone: "bad", rows: ["threads busy 200 / 200"], w: 180 }), n("p", "service", "Payment API", 820, 200, { tone: "bad" })],
      edges: [e("c", "g", { tone: "bad" }), e("g", "o", { tone: "bad" }), e("o", "p", { tone: "bad" })],
      flows: [f("c g o", "GET /orders", { dur: 2.5, tone: "bad" })],
      notes: [{ x: 540, y: 120, text: "even reads fail now", tone: "bad" }],
    },
    {
      title: "CLOSED: calls pass through and are counted",
      text: "Wrap the call in a circuit breaker. While **closed**, calls go through normally and the breaker tracks recent failures and slow calls.",
      nodes: [n("o", "service", "Order service", 160, 200), n("cb", "box", "Circuit breaker", 470, 200, { tone: "ok", rows: ["state: CLOSED", "failures 2 / 5 (last 10 s)"], w: 200 }), n("p", "service", "Payment API", 800, 200)],
      edges: [e("o", "cb"), e("cb", "p")],
      flows: [f("o cb p", "charge", { at: 0, dur: 2 }), f("p cb o", "ok", { at: 2, dur: 2, tone: "ok" }), f("o cb p", "charge", { at: 1, dur: 2 })],
    },
    {
      title: "OPEN: fail fast with a fallback",
      text: "Once failures cross the threshold the breaker **opens**: calls return immediately with an error or fallback (\"payment pending, we'll confirm by email\") without touching the provider. Threads are free, and the provider gets room to recover.",
      nodes: [n("o", "service", "Order service", 160, 200, { tone: "ok", sub: "threads free" }), n("cb", "box", "Circuit breaker", 470, 200, { tone: "bad", rows: ["state: OPEN", "retry in 30 s"], w: 200 }), n("p", "service", "Payment API", 800, 200, { tone: "dim", sub: "recovering" })],
      edges: [e("o", "cb"), e("cb", "p", { dashed: true, tone: "dim" })],
      flows: [f("o cb o", "fallback · 1 ms", { at: 0, dur: 1.4, tone: "warn" }), f("o cb o", "fallback · 1 ms", { at: 0.8, dur: 1.4, tone: "warn" })],
    },
    {
      title: "HALF-OPEN: test the water",
      text: "After the cool-down the breaker lets a few **trial** calls through. If they succeed it closes again; if they fail it re-opens for another cool-down.",
      nodes: [n("o", "service", "Order service", 160, 200), n("cb", "box", "Circuit breaker", 470, 200, { tone: "warn", rows: ["state: HALF-OPEN", "trial calls 1 / 3"], w: 200 }), n("p", "service", "Payment API", 800, 200, { tone: "ok" })],
      edges: [e("o", "cb"), e("cb", "p")],
      flows: [f("o cb p", "trial", { at: 0, dur: 2, tone: "violet" }), f("p cb", "ok → CLOSE", { at: 2, dur: 1.4, tone: "ok" })],
      key: "CLOSED → (too many failures) → OPEN → (cool-down) → HALF-OPEN → success: CLOSED / failure: OPEN.",
    },
    {
      title: "Use it with timeouts, bounded retries and bulkheads",
      text: "Breakers work alongside **timeouts** (never wait forever), **retries with backoff and jitter** (few, inside the breaker), and **bulkheads** (a separate thread pool per dependency). Keep one breaker per dependency and alert on state changes.",
      nodes: [n("o", "service", "Order service", 170, 200, { tone: "accent", rows: ["pool: payments 20", "pool: inventory 20"], w: 170 }), n("cb1", "box", "Breaker: payments", 500, 110, { tone: "bad", sub: "OPEN" }), n("cb2", "box", "Breaker: inventory", 500, 290, { tone: "ok", sub: "CLOSED" }), n("p", "service", "Payment API", 820, 110, { tone: "dim" }), n("i", "service", "Inventory API", 820, 290, { tone: "ok" })],
      edges: [e("o", "cb1"), e("o", "cb2"), e("cb1", "p", { dashed: true, tone: "dim" }), e("cb2", "i")],
      flows: [f("o cb2 i", "reserve", { dur: 2, tone: "ok" }), f("o cb1 o", "fallback", { at: 0.6, dur: 1.4, tone: "warn" })],
    },
  ],
  recap: [
    "A circuit breaker wraps calls to a dependency and stops calling it after repeated failures.",
    "States: CLOSED (normal), OPEN (fail fast), HALF-OPEN (trial calls decide).",
    "It protects your own resources (threads, connections) and gives the dependency time to recover.",
    "Always pair it with timeouts, limited retries with jittered backoff, bulkheads and a sensible fallback.",
    "Libraries: Resilience4j (Java), Polly (.NET), or a service mesh like Envoy/Istio.",
  ],
  mistakes: [
    "No timeout at all — the breaker never sees a failure, just endless waiting.",
    "Retrying aggressively outside the breaker, amplifying load on a struggling service.",
    "One global breaker for a sharded dependency: one bad shard opens the circuit for all of them.",
    "No fallback plan — failing fast is only useful if the product knows what to show.",
  ],
  interview:
    "\"Every outbound call has a timeout and goes through a Resilience4j circuit breaker per dependency, with its own bulkhead pool. If the payment provider's failure rate passes 50% over 20 calls, we open for 30 s and accept the order as 'payment pending', confirming asynchronously. Half-open trial calls close it again once the provider recovers.\"",
  sources: [
    { title: "CircuitBreaker — Martin Fowler", url: "https://www.martinfowler.com/bliki/CircuitBreaker.html", note: "The classic description, with code." },
    { title: "Circuit Breaker pattern — Microsoft patterns & practices", url: "https://msdn.microsoft.com/library/dn589784.aspx", note: "States, thresholds and combining with retry." },
    { title: "Will circuit breakers solve my problems? — Marc Brooker (AWS)", url: "https://brooker.co.za/blog/2022/02/16/circuit-breakers.html", note: "When breakers hurt in sharded systems." },
  ],
};

/* ───────────── Rate limiting ───────────── */

export const RATE_LIMITING: VisualLessonDef = {
  id: "rel-rate-limiting",
  hook: "Keep one noisy client from hurting everyone else.",
  scenes: [
    {
      title: "One client floods the API",
      text: "A buggy script sends 2,000 requests per second. Without limits it uses most of the capacity and every other customer slows down.",
      nodes: [n("bad", "client", "Buggy script", 90, 100, { tone: "bad", sub: "2,000 req/s" }), n("ok", "client", "Normal users", 90, 300, { sub: "5 req/s each" }), n("api", "server", "API", 520, 200, { tone: "bad", sub: "overloaded" })],
      edges: [e("bad", "api", { tone: "bad" }), e("ok", "api")],
      flows: [f("bad api", "", { at: 0, dur: 1, tone: "bad" }), f("bad api", "", { at: 0.2, dur: 1, tone: "bad" }), f("bad api", "", { at: 0.4, dur: 1, tone: "bad" }), f("bad api", "", { at: 0.6, dur: 1, tone: "bad" }), f("ok api", "slow…", { at: 0.3, dur: 2.2, tone: "warn" })],
    },
    {
      title: "Token bucket: each request spends a token",
      text: "Each client (API key) has a bucket holding up to **N tokens** that refills at **r tokens/second**. A request takes one token; if the bucket is empty the request is rejected with **429 Too Many Requests**.",
      nodes: [n("cl", "client", "Client", 90, 200), n("rl", "box", "Rate limiter", 400, 200, { tone: "accent", rows: ["tokens ●●●●○", "refill 10 / s · max 20"], w: 190 }), n("api", "server", "API", 760, 200, { tone: "ok" })],
      edges: [e("cl", "rl"), e("rl", "api")],
      flows: [f("cl rl api", "req (token ✓)", { at: 0, dur: 2, tone: "ok" }), f("cl rl api", "req (token ✓)", { at: 1, dur: 2, tone: "ok" })],
      key: "Capacity allows short bursts; refill rate sets the long-run average.",
    },
    {
      title: "Burst, then throttle",
      text: "A burst drains the bucket. Further requests get `429` with a `Retry-After` header until tokens refill — the client is slowed to the refill rate, not cut off.",
      nodes: [n("cl", "client", "Client", 90, 200, { tone: "warn", sub: "bursting" }), n("rl", "box", "Rate limiter", 400, 200, { tone: "bad", rows: ["tokens ○○○○○", "next token in 100 ms"], w: 190 }), n("api", "server", "API", 760, 200, { tone: "ok", sub: "protected" })],
      edges: [e("cl", "rl"), e("rl", "api", { dashed: true })],
      flows: [f("cl rl cl", "429 Retry-After: 1", { at: 0, dur: 1.4, tone: "bad" }), f("cl rl cl", "429", { at: 0.5, dur: 1.4, tone: "bad" }), f("cl rl api", "req (refilled)", { at: 1.6, dur: 2, tone: "ok" })],
    },
    {
      title: "Window algorithms and their edge problem",
      text: "A **fixed window** counter (100 per minute) is simple but lets 100 requests at 0:59 and 100 more at 1:00 — 200 in two seconds. **Sliding window** (log or weighted counters) smooths the boundary at a bit more cost.",
      nodes: [n("w1", "clock", "Window 0:00–1:00", 300, 120, { rows: ["count 100 / 100 (at 0:59)"], w: 210 }), n("w2", "clock", "Window 1:00–2:00", 660, 120, { rows: ["count 100 / 100 (at 1:00)"], w: 210 }), n("api", "server", "API", 480, 310, { tone: "warn", sub: "200 req in 2 s" })],
      edges: [e("w1", "api", { tone: "warn" }), e("w2", "api", { tone: "warn" })],
      flows: [f("w1 api", "100", { at: 0, dur: 1.2, tone: "warn" }), f("w2 api", "100", { at: 0.4, dur: 1.2, tone: "warn" })],
    },
    {
      title: "Distributed limits: share state in Redis",
      text: "With many API servers, counters must be shared. Each server runs an atomic Redis script (Lua) that refills and takes tokens in one step, so concurrent requests can't both take the last token.",
      nodes: [n("cl", "client", "Client", 90, 200), n("lb", "lb", "Load balancer", 280, 200), n("a1", "server", "API 1", 520, 100), n("a2", "server", "API 2", 520, 300), n("r", "cache", "Redis", 820, 200, { tone: "accent", rows: ["rl:key_9f3 tokens 7", "EVAL token_bucket.lua"], w: 200 })],
      edges: [e("cl", "lb"), e("lb", "a1"), e("lb", "a2"), e("a1", "r"), e("a2", "r")],
      flows: [f("cl lb a1 r", "take 1", { at: 0, dur: 2.2, tone: "violet" }), f("cl lb a2 r", "take 1", { at: 0.4, dur: 2.2, tone: "violet" })],
      key: "If Redis is unavailable, decide up front: fail open (allow) or fail closed (deny).",
    },
    {
      title: "Where and what to limit",
      text: "Limit at the edge/gateway per API key, user and IP, with tighter limits on expensive endpoints. Behind it, **concurrency limits** and **load shedding** drop low-priority work when the fleet itself is overloaded.",
      nodes: [n("cl", "client", "Clients", 90, 200), n("gw", "gateway", "API gateway", 330, 200, { tone: "accent", rows: ["per key 100/s", "per IP 20/s", "/search 5/s"], w: 170 }), n("svc", "service", "Services", 640, 200, { rows: ["concurrency limit", "shed low priority"], w: 170 })],
      edges: [e("cl", "gw"), e("gw", "svc")],
      flows: [f("cl gw svc", "allowed", { at: 0, dur: 2, tone: "ok" }), f("cl gw cl", "429", { at: 0.8, dur: 1.4, tone: "bad" })],
    },
  ],
  recap: [
    "Rate limiting caps how many requests a client can make in a period, protecting availability and fairness.",
    "Token bucket (Stripe's choice): bursty-friendly, two numbers — capacity and refill rate. Leaky bucket: smooth output.",
    "Fixed window is simplest but has boundary bursts; sliding window fixes them.",
    "Distributed limiters keep counters in Redis and update them atomically (Lua / INCR + EXPIRE).",
    "Return 429 with Retry-After; decide fail-open vs fail-closed; add load shedding for fleet-level overload.",
  ],
  mistakes: [
    "Per-server in-memory counters behind a load balancer — the real limit becomes N × the configured one.",
    "Non-atomic read-then-write on the counter, letting concurrent requests slip through.",
    "Returning 500/503 instead of 429, so well-behaved clients don't know to back off.",
  ],
  interview:
    "\"At the gateway I'd apply a token bucket per API key — 100 req/s sustained with a burst of 200 — stored in Redis and updated by a Lua script so it's atomic across gateway nodes. Rejected calls get 429 with Retry-After. If Redis is down we fail open for reads and closed for expensive writes. Inside services, concurrency limits shed low-priority traffic first.\"",
  sources: [
    { title: "Scaling your API with rate limiters — Stripe", url: "https://stripe.com/blog/rate-limiters", note: "Request limiters, concurrency limiters and load shedders." },
    { title: "Rate limiting, cells and GCRA — Brandur Leach", url: "https://brandur.org/rate-limiting", note: "Token/leaky bucket intuition and GCRA." },
    { title: "What is rate limiting? — Cloudflare", url: "https://www.cloudflare.com/en-gb/learning/bots/what-is-rate-limiting/" },
  ],
};

export const RESILIENCE_VISUALS = [CAP, TWO_PC, CIRCUIT_BREAKER, RATE_LIMITING];
