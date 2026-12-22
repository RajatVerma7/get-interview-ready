import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   DISTRIBUTED SYSTEMS (part 2) — Transactions & coordination
   Distributed transactions, 2PC, sagas, CQRS/event sourcing, locking
   ════════════════════════════════════════════════════════════════════ */

const DIST_TX: DeepDive = {
  id: "ds-distributed-transactions",
  title: "Distributed transactions: atomic changes across services",
  minutes: 22,
  goal: "Explain why atomicity across databases/services is hard, compare 2PC, sagas and redrawing boundaries, and choose the right approach with outbox and idempotency for microservices.",
  prereqs: ["Transactions and ACID", "Transactional outbox"],
  sections: [
    {
      heading: "Start here: one action, many databases",
      blocks: [
        { kind: "prose", md: "Placing an order touches the order service's database, inventory's database and the payment provider. In a monolith with one database, a single transaction makes it all-or-nothing. Across services there's no shared transaction: any step can fail after others succeeded, the network can lose replies, and a service can crash mid-way.\n\n**Analogy.** Buying a house: the buyer's bank, the seller and the land registry must all complete, or none should. Real estate uses an escrow agent (a coordinator, like 2PC) or a sequence of steps with agreed undo actions (like a saga)." },
      ],
    },
    {
      heading: "Three options",
      blocks: [
        { kind: "prose", md: "| Approach | Guarantee | Cost | Use when |\n|---|---|---|---|\n| **Two-phase commit (2PC/XA)** | Atomic, isolated | Blocking on coordinator failure, locks held across round trips, all participants must support it | Inside one database system (Spanner, CockroachDB), or a few XA resources you control |\n| **Saga** | Eventually consistent, each step atomic locally; failures undone by compensations | No isolation between steps (others can see intermediate states); compensation design | Microservices, long-running business processes |\n| **Redraw boundaries** | Single local transaction | Requires changing service ownership | When two pieces of data always change together, they probably belong to one service |\n\nIn microservices the usual toolkit is: **saga + transactional outbox + idempotent consumers + reconciliation**." },
        { kind: "trace", caption: "Why 'just call them in order' fails", steps: [
          "Order service commits order PENDING.",
          "Calls inventory: reserved. Calls payment: request times out.",
          "Was the customer charged? Unknown. Retrying may double charge without an idempotency key.",
          "Order service crashes before updating the order. Inventory stays reserved forever.",
          "Fix: an idempotency key for payment, an outbox so events aren't lost, a saga that compensates (release inventory) on failure, and timeouts that query payment status.",
        ] },
      ],
    },
    {
      heading: "Questions to ask first",
      blocks: [
        { kind: "prose", md: "1. **Does this really need to be atomic?** Usually the business needs *eventually correct and auditable*, not instant atomicity. Banks themselves settle in batches.\n2. **What's the pivot step?** The step after which you can't undo (shipping, sending money out). Put reversible steps before it and retryable steps after.\n3. **What does the user see in between?** Use explicit states: PENDING, CONFIRMED, FAILED.\n4. **How do we detect stuck flows?** Timeouts, a reconciliation job comparing systems (orders vs payments vs provider reports)." },
        { kind: "callout", tone: "warn", title: "Dual writes are the classic bug", md: "Writing to your database and publishing to Kafka as two separate steps loses or duplicates events on crashes. Use the transactional outbox (write the event in the same DB transaction) or CDC." },
      ],
    },
  ],
  outcomes: { explain: ["Why cross-service atomicity is hard", "2PC vs saga vs boundary redesign"], implement: ["Saga + outbox + idempotency toolkit"], gaps: ["Details in 2PC and saga lessons"] },
  exercises: [
    { level: "Understand", prompt: "Why do most microservice architectures avoid 2PC?", solution: "It couples services' availability (any participant or the coordinator down blocks commits), holds locks during network round trips, hurts latency and throughput, and many resources (Kafka, external APIs, NoSQL stores) don't support XA." },
    { level: "Refactor", prompt: "A 'wallet' service and a 'wallet-ledger' service always update together in a 2PC. How would you redesign?", solution: "Merge them into one service owning both tables so a single local ACID transaction updates balance and ledger entry. Other services learn about changes through outbox events." },
    { level: "Design", prompt: "How do you detect and fix orders stuck in PENDING because a step was lost?", solution: "A scheduled reconciler finds orders PENDING beyond a timeout, queries the downstream systems (payment status by idempotency key, reservation status), then completes or compensates the saga; alerts if counts exceed a threshold." },
  ],
  interview: [
    { q: "How do you handle a transaction spanning order, inventory and payment services?", a: "A saga: local transactions per service with events via outbox, compensations (release inventory, refund) on failure, idempotency keys on every step, explicit order states, and a reconciliation job for stuck flows.", bar: "Mentions compensations and idempotency." },
    { q: "When is 2PC acceptable?", a: "Within a single distributed database that implements it internally with replicated coordinators (Spanner, CockroachDB), or with a small number of XA-capable resources in one trust boundary where latency is acceptable." },
    { q: "What is the dual-write problem?", a: "Updating a database and a message broker in two separate operations; a crash between them leaves them inconsistent. Solved with the outbox pattern or CDC." },
  ],
  references: [
    { title: "microservices.io: Saga pattern", url: "https://microservices.io/patterns/data/saga.html" },
    { title: "microservices.io: Transactional outbox", url: "https://microservices.io/patterns/data/transactional-outbox.html" },
  ],
};

const TWO_PC: DeepDive = {
  id: "ds-2pc",
  title: "Two-phase commit: prepare, vote, commit",
  minutes: 18,
  goal: "Walk through 2PC's prepare and commit phases, explain the blocking problem when the coordinator fails, and how systems like Spanner make it practical with replicated participants.",
  prereqs: ["Distributed transactions"],
  sections: [
    {
      heading: "Start here: a wedding ceremony",
      blocks: [
        { kind: "prose", md: "The officiant (coordinator) asks each partner (participant) 'Do you?' (**prepare**). Only if both say 'I do' does the officiant declare them married (**commit**). If either says no, nobody is married (**abort**). Once someone says 'I do', they can't walk away; they wait for the declaration.\n\nIn databases, 'I do' means: *I've written everything durably and locked the rows; I promise I can commit if told to.*" },
        { kind: "trace", caption: "2PC transferring ₹500 between two databases", steps: [
          "Coordinator → DB-A: PREPARE (debit ₹500). DB-A writes to its log, locks the row, replies YES.",
          "Coordinator → DB-B: PREPARE (credit ₹500). DB-B does the same, replies YES.",
          "Coordinator durably logs the decision COMMIT.",
          "Coordinator → both: COMMIT. Each commits and releases locks, replies ACK.",
          "If any participant replied NO or timed out in phase 1, the coordinator logs ABORT and tells everyone to roll back.",
        ] },
      ],
    },
    {
      heading: "The blocking problem",
      blocks: [
        { kind: "prose", md: "After a participant votes YES, it is **in doubt**: it may not commit or abort on its own, because the coordinator might have decided either way. If the coordinator crashes now:\n- Participants hold locks indefinitely, blocking other transactions on those rows.\n- They can't safely decide alone (some other participant might have voted NO, or the coordinator might have logged COMMIT and told one participant).\n- Only the coordinator's recovery (reading its decision log) or manual intervention resolves it.\n\nOther costs: two round trips plus disk syncs, latency of the slowest participant, and every participant must support prepare (XA). Three-phase commit tries to fix blocking but fails under network partitions, so it's rarely used." },
        { kind: "callout", tone: "info", title: "How Spanner makes 2PC practical", md: "Each participant and the coordinator is itself a Paxos-replicated group, not a single machine. If a leader dies, another replica takes over with the full prepare/decision state, so the protocol doesn't block on one node's failure." },
      ],
    },
    {
      heading: "Where you'll meet it",
      blocks: [
        { kind: "prose", md: "- **Inside distributed databases**: Spanner, CockroachDB, YugabyteDB, TiDB for multi-shard transactions.\n- **XA transactions** in Java (JTA with Atomikos/Narayana) across two databases or a database and a JMS broker. Workable but operationally painful; most teams replace it with outbox.\n- **Kafka transactions** use a two-phase-commit-like protocol internally (transaction coordinator, markers) to make produce + offset commit atomic." },
      ],
    },
  ],
  outcomes: { explain: ["Prepare and commit phases", "In-doubt participants and blocking", "Replicated 2PC in Spanner"], implement: ["Recognise when XA is in play and alternatives"], gaps: ["Consensus: Raft lesson"] },
  exercises: [
    { level: "Understand", prompt: "What happens if the coordinator crashes between phases?", solution: "Participants that voted YES are in doubt: they keep locks and wait. On recovery, the coordinator reads its log: if it recorded COMMIT, it re-sends commit; if not, it aborts. Until then those rows are blocked." },
    { level: "Understand", prompt: "Why does a participant need to fsync before voting YES?", solution: "A YES is a promise it can commit even after a crash. Without durably logging the prepared changes, it could crash, forget, and be unable to honour a COMMIT, breaking atomicity." },
    { level: "Design", prompt: "Replace an XA transaction between Postgres and a JMS queue.", solution: "Use a transactional outbox: write the business change and the outgoing message to an outbox table in one Postgres transaction; a relay (or CDC) publishes outbox rows to the broker, and consumers are idempotent to handle redelivery." },
  ],
  interview: [
    { q: "Explain two-phase commit.", a: "A coordinator asks all participants to prepare (durably stage and lock, then vote). If all vote yes it logs commit and tells them to commit; otherwise it tells them to abort.", bar: "Explains the blocking problem." },
    { q: "Why is 2PC called blocking?", a: "Prepared participants can't decide independently; if the coordinator fails they hold locks until it recovers." },
    { q: "How does Spanner avoid 2PC blocking?", a: "Participants and coordinator are Paxos groups, so their state survives individual node failures and a new leader continues the protocol." },
  ],
  references: [
    { title: "Designing Data-Intensive Applications, ch. 9: Atomic commit and 2PC", url: "https://dataintensive.net/" },
    { title: "Google: Spanner paper", url: "https://research.google/pubs/spanner-googles-globally-distributed-database-2/" },
  ],
};

const SAGA: DeepDive = {
  id: "ds-saga",
  title: "Saga pattern: local transactions and compensations",
  minutes: 24,
  goal: "Design sagas with compensating actions, choose between choreography and orchestration (e.g. Temporal), place the pivot transaction, and handle lack of isolation with semantic locks and idempotency.",
  prereqs: ["Distributed transactions", "Transactional outbox"],
  sections: [
    {
      heading: "Start here: a trip booking",
      blocks: [
        { kind: "prose", md: "Booking a trip: reserve a flight, then a hotel, then a car. If the car fails, you cancel the hotel and the flight. Each booking is its own transaction; 'cancel' is the **compensating action**.\n\nA **saga** is a sequence of local transactions T1, T2, ... Tn. If Tk fails, run compensations Ck-1 ... C1 in reverse. Compensations are *semantic* undo (refund, release seat), not database rollback: the original step really happened and may have been visible." },
      ],
    },
    {
      heading: "Choreography vs orchestration",
      blocks: [
        { kind: "diagram", caption: "Orchestrated order saga", height: 260, uml: { classes: [
          { name: "OrderSagaOrchestrator", stereotype: "workflow", members: ["start(order)", "onReserved()", "onPaymentFailed()"] },
          { name: "InventoryService", members: ["reserve()", "release()"] },
          { name: "PaymentService", members: ["charge(idemKey)", "refund()"] },
          { name: "ShippingService", members: ["createShipment()"] },
        ], relations: [
          ["OrderSagaOrchestrator", "InventoryService", "commands"],
          ["OrderSagaOrchestrator", "PaymentService", "commands"],
          ["OrderSagaOrchestrator", "ShippingService", "commands"],
        ] } },
        { kind: "prose", md: "| | Choreography | Orchestration |\n|---|---|---|\n| How | Each service reacts to events and emits the next | A central orchestrator sends commands and tracks state |\n| Pros | No central component, loose coupling | Flow visible in one place, easier timeouts, retries, compensation, testing |\n| Cons | Flow is implicit and spread out; cyclic dependencies; hard to see where it's stuck | Orchestrator is extra infrastructure; risk of putting business logic in one place |\n| Good for | 2–4 simple steps | Longer flows, many failure paths (Temporal, Camunda, AWS Step Functions) |" },
      ],
    },
    {
      heading: "Designing a robust saga",
      blocks: [
        { kind: "trace", caption: "Order saga: reserve → charge → ship", steps: [
          "T1 Order: create order PENDING (outbox: OrderCreated).",
          "T2 Inventory: reserve items (compensation C2: release).",
          "T3 Payment: charge with idempotency key = orderId (compensation C3: refund). This is the pivot: after it succeeds, we go forward only.",
          "T4 Shipping: create shipment (retryable until it succeeds; no compensation needed).",
          "T5 Order: mark CONFIRMED.",
          "If T3 fails: run C2 (release), mark order FAILED, notify user.",
        ] },
        { kind: "prose", md: "**Rules:**\n- Every step and compensation must be **idempotent** (messages get redelivered).\n- Compensations must be **retryable** until they succeed; they can't 'fail'.\n- Order steps so the risky/irreversible one (pivot) comes after reversible ones; steps after the pivot must be retryable.\n- **Lack of isolation**: other transactions can see intermediate states. Use semantic locks (status PENDING blocks conflicting actions), commutative updates, or re-read values before acting.\n- Persist saga state so a crashed orchestrator resumes." },
        { kind: "code", caption: "Temporal-style orchestration (Java)", code: `public class OrderWorkflowImpl implements OrderWorkflow {
  private final Activities acts = Workflow.newActivityStub(Activities.class, options);

  public void placeOrder(Order order) {
    Saga saga = new Saga(new Saga.Options.Builder().build());
    try {
      acts.reserveInventory(order);
      saga.addCompensation(acts::releaseInventory, order);

      acts.charge(order.id(), order.total());           // idempotent by orderId; pivot
      saga.addCompensation(acts::refund, order.id());

      acts.createShipment(order);                         // retried by Temporal until success
      acts.markConfirmed(order.id());
    } catch (ActivityFailure e) {
      saga.compensate();                                  // runs compensations in reverse
      acts.markFailed(order.id());
    }
  }
}` },
      ],
    },
  ],
  outcomes: { explain: ["Compensating transactions", "Choreography vs orchestration", "Pivot transaction and isolation anomalies"], implement: ["An orchestrated order saga with Temporal"], gaps: ["Outbox implementation details in Kafka lessons"] },
  exercises: [
    { level: "Design", prompt: "Design the order saga: reserve inventory → charge → ship. Include compensations.", solution: "Create order PENDING; reserve inventory (compensate: release); charge with idempotency key (pivot; compensate: refund only if a later reversible step fails before shipping); create shipment (retry until success); confirm order. On payment failure release inventory and mark FAILED. All steps idempotent, state persisted, outbox for events." },
    { level: "Understand", prompt: "Choreography vs orchestration: when each?", solution: "Choreography for short flows with few participants where events naturally fan out. Orchestration for longer flows with branching, timeouts and compensations, where visibility and testability matter." },
    { level: "Debug", prompt: "Customers were refunded twice during an incident. What went wrong in the saga?", solution: "The refund compensation wasn't idempotent: redelivered compensation commands issued new refunds. Use a refund idempotency key (e.g. orderId + 'refund'), record compensation completion in saga state, and have the payment provider dedupe." },
  ],
  interview: [
    { q: "What is a saga?", a: "A sequence of local transactions where each publishes an event or is driven by an orchestrator; on failure, compensating transactions semantically undo completed steps. It gives eventual consistency without distributed locks.", bar: "Mentions idempotent compensations." },
    { q: "What's a pivot transaction?", a: "The go/no-go step after which the saga can't be compensated and must complete; steps after it must be retryable." },
    { q: "How do sagas handle isolation?", a: "They don't provide it; use semantic locks (status flags), commutative operations, version checks, and design so intermediate states are acceptable or hidden." },
  ],
  references: [
    { title: "microservices.io: Saga pattern", url: "https://microservices.io/patterns/data/saga.html" },
    { title: "Temporal blog: Saga design pattern explained", url: "https://temporal.io/blog/saga-pattern-made-easy" },
  ],
};

const CQRS: DeepDive = {
  id: "ds-cqrs",
  title: "CQRS and event sourcing",
  minutes: 24,
  goal: "Separate write models from read models, build projections from events, decide when event sourcing is worth it, and handle replay, snapshots, schema evolution and read-model lag.",
  prereqs: ["Kafka basics", "Eventual consistency"],
  sections: [
    {
      heading: "Start here: different shapes for reading and writing",
      blocks: [
        { kind: "prose", md: "**CQRS (Command Query Responsibility Segregation)**: use one model to handle **commands** (place order, cancel order: validate rules, change state) and separate, denormalised models for **queries** (order history page, admin dashboard, search).\n\n**Event sourcing**: instead of storing the current state, store the **sequence of events** that led to it (OrderPlaced, ItemAdded, OrderShipped). Current state = replay of events.\n\n**Analogy.** A bank statement is event sourcing: every transaction is recorded; the balance is computed from them. The summary card on your banking app home screen is a read model, built for fast display." },
      ],
    },
    {
      heading: "How it fits together",
      blocks: [
        { kind: "diagram", caption: "CQRS with event sourcing", height: 260, uml: { classes: [
          { name: "CommandHandler", members: ["handle(PlaceOrder)", "validate invariants"] },
          { name: "EventStore", stereotype: "append-only", members: ["append(streamId, events, expectedVersion)"] },
          { name: "Projector", members: ["on(OrderPlaced)", "on(OrderShipped)"] },
          { name: "ReadModels", members: ["order_history (Postgres)", "search (Elasticsearch)", "stats (Redis)"] },
          { name: "QueryAPI", members: ["GET /orders"] },
        ], relations: [
          ["CommandHandler", "EventStore", "appends"],
          ["EventStore", "Projector", "streams events"],
          ["Projector", "ReadModels", "updates"],
          ["QueryAPI", "ReadModels", "reads"],
        ] } },
        { kind: "trace", caption: "Placing an order", steps: [
          "Command PlaceOrder arrives. Handler loads the Order aggregate by replaying its events (or snapshot + recent events).",
          "Handler checks rules (stock reserved, valid address) and produces OrderPlaced.",
          "Event appended with expected version 0 (optimistic concurrency: fails if someone else appended first).",
          "Projectors consume OrderPlaced: insert into order_history table, index in search, increment daily stats.",
          "The user's order list updates a few hundred ms later: read models are eventually consistent.",
        ] },
      ],
    },
    {
      heading: "Costs and when to use",
      blocks: [
        { kind: "prose", md: "**Benefits:** read models optimised per screen, independent scaling of reads and writes, full audit history, temporal queries ('what did this look like last Tuesday'), rebuild new read models by replaying events, natural integration via events.\n\n**Costs:**\n- Read-model lag: UI must handle it (optimistic updates, return the new version to the client, read-your-writes from the write side).\n- **Schema evolution**: old events live forever; use upcasters or versioned event types; never change the meaning of an old event.\n- **Snapshots** for long-lived aggregates to avoid replaying thousands of events.\n- Idempotent projectors that track their position; replays must be deterministic (no calling external APIs from projections).\n- More moving parts; harder for newcomers; GDPR deletion in immutable logs (crypto-shredding).\n\n**Use** for ledgers, order lifecycles, audit-heavy domains, or where reads and writes have very different shapes. **Don't use** for simple CRUD." },
        { kind: "code", caption: "Event store append with optimistic concurrency (Postgres)", code: `CREATE TABLE events (
  stream_id   text    NOT NULL,
  version     int     NOT NULL,
  type        text    NOT NULL,
  payload     jsonb   NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (stream_id, version)            -- a concurrent append with the same version fails
);

INSERT INTO events (stream_id, version, type, payload)
VALUES ('order-123', 4, 'OrderShipped', '{"carrier":"BlueDart"}');` },
      ],
    },
  ],
  outcomes: { explain: ["CQRS vs event sourcing", "Projections and read-model lag", "Snapshots and schema evolution"], implement: ["Event table with optimistic concurrency", "Idempotent projector"], gaps: ["Kafka as event transport: Kafka lessons"] },
  exercises: [
    { level: "Design", prompt: "Design CQRS for an order system: which events, which read models?", solution: "Events: OrderPlaced, PaymentCaptured, OrderShipped, OrderDelivered, OrderCancelled, RefundIssued. Read models: customer order history (by userId, sorted by date), order detail page, ops dashboard (orders by status per hour), search index for support agents, finance daily totals. Each projector consumes the event stream idempotently." },
    { level: "Understand", prompt: "What problems does event sourcing introduce?", solution: "Event schema evolution forever, the need for snapshots, eventual consistency of read models, complex debugging, deletion/GDPR challenges in immutable logs, and steeper learning curve for the team." },
    { level: "Implement", prompt: "How do you build a brand-new read model six months after launch?", solution: "Write the new projector, run it from event position zero into a new table (or index) while live events continue, wait until it catches up to the head, then switch queries to it. Projectors must be deterministic and idempotent." },
  ],
  interview: [
    { q: "What is CQRS?", a: "Separating the model that handles writes (commands, invariants) from models optimised for reads (denormalised projections), often synchronised via events, so each can scale and evolve independently.", bar: "Notes eventual consistency of reads." },
    { q: "CQRS vs event sourcing?", a: "Independent ideas: CQRS separates read and write models; event sourcing stores state as an event log. They pair well because the event log feeds projections, but either can be used alone." },
    { q: "How do you handle the UI after a command if read models lag?", a: "Return the new state or version from the command, update the UI optimistically, or have the query wait until the projection reaches that version." },
  ],
  references: [
    { title: "Martin Fowler: CQRS", url: "https://martinfowler.com/bliki/CQRS.html" },
    { title: "Martin Fowler: Event Sourcing", url: "https://martinfowler.com/eaaDev/EventSourcing.html" },
  ],
};

const LOCKING: DeepDive = {
  id: "ds-distributed-locking",
  title: "Distributed locking: leases and fencing tokens",
  minutes: 20,
  goal: "Implement mutual exclusion across nodes with leases, understand why a paused process can still corrupt data, use fencing tokens, and prefer conditional updates when they suffice.",
  prereqs: ["Redis distributed locks (helpful)", "Strong consistency"],
  sections: [
    {
      heading: "Start here: one key to the room",
      blocks: [
        { kind: "prose", md: "Sometimes only one worker should do something at a time: run the nightly billing job, process a given account, refresh a cache entry. Inside one JVM, `synchronized` works; across machines you need a **distributed lock**.\n\nLocks across a network must expire (a **lease**), otherwise a crashed holder blocks everyone forever. But expiry creates the hard problem: what if the holder isn't dead, just paused?\n\n**Analogy.** A hotel key card that stops working at checkout time. If a guest falls asleep past checkout, the hotel gives the room to someone else. When the first guest wakes, their old card shouldn't still open the minibar." },
      ],
    },
    {
      heading: "The paused-holder problem and fencing tokens",
      blocks: [
        { kind: "trace", caption: "Why leases alone aren't safe", steps: [
          "Worker A acquires the lock with a 10 s lease.",
          "A hits a 15 s GC pause (or VM migration, or network stall).",
          "The lease expires; worker B acquires the lock and starts writing to storage.",
          "A wakes up, still believes it holds the lock, and writes too. Data corrupted.",
          "Fix: the lock service issues a monotonically increasing fencing token (A got 33, B got 34). Storage rejects writes with a token lower than the highest it has seen, so A's write with 33 fails.",
        ] },
        { kind: "code", caption: "Fencing at the storage layer", code: `-- Each lock acquisition returns an increasing token (etcd revision, ZooKeeper zxid, DB sequence)
UPDATE billing_jobs
SET status = 'RUNNING', last_token = :token, updated_at = now()
WHERE job_id = :jobId AND last_token < :token;     -- stale holder's write affects 0 rows` },
      ],
    },
    {
      heading: "Choosing an implementation",
      blocks: [
        { kind: "prose", md: "| Option | Safety | Notes |\n|---|---|---|\n| **Database conditional update / unique constraint** | Strong (linearizable within one DB) | Often all you need: `UPDATE seats SET held_by=? WHERE id=? AND held_by IS NULL` |\n| **Postgres advisory lock** | Strong while the session lives | Tied to a connection; careful with poolers |\n| **etcd / ZooKeeper** | Linearizable, leases, revisions as fencing tokens | Best for correctness-critical coordination |\n| **Redis SET NX PX** (single instance) | Efficiency-level | Fine to avoid duplicate work; failover can lose locks |\n| **Redlock** | Debated | Assumes bounded clock drift and pauses; prefer etcd for correctness |\n\n**Rule of thumb:** if two holders would only waste work, a Redis lock is fine (*efficiency lock*). If two holders would corrupt data or lose money, use a consensus-backed lock with fencing, or better, avoid the lock with a conditional write (*correctness lock*)." },
        { kind: "callout", tone: "success", title: "Often you don't need a lock", md: "Seat booking, inventory decrement, idempotency, job claiming: a single conditional UPDATE or INSERT with a unique constraint gives mutual exclusion without any lock service." },
      ],
    },
  ],
  outcomes: { explain: ["Leases and why they're needed", "Paused-holder problem", "Fencing tokens", "Efficiency vs correctness locks"], implement: ["Fenced writes", "Conditional-update alternative"], gaps: ["Leader election builds on the same ideas"] },
  exercises: [
    { level: "Understand", prompt: "Why are fencing tokens necessary even with a correct lock service?", solution: "The lock service can be correct, but a client can be paused or partitioned after acquiring the lock and keep acting after its lease expired. Only the resource itself can reject that stale client, using the increasing token." },
    { level: "Refactor", prompt: "Replace a distributed lock with a conditional update for seat booking.", solution: "UPDATE seats SET status='HELD', held_by=:user, hold_expires=now()+interval '10 min' WHERE show_id=:s AND seat_no=:n AND (status='AVAILABLE' OR hold_expires < now()); success iff 1 row updated. The database's row lock provides mutual exclusion." },
    { level: "Design", prompt: "Ensure a nightly report job runs on exactly one of five instances.", solution: "Use a lease row in Postgres or an etcd lease: the instance that inserts/updates the job row for tonight's date wins (unique constraint on job_date), records the token, and others skip. Make the job idempotent so a rare double-run is harmless." },
  ],
  interview: [
    { q: "How do you implement a distributed lock?", a: "Use a linearizable store (etcd, ZooKeeper, or a database) to grant a lease with expiry; renew while working; include a fencing token checked by the protected resource; and release on completion.", bar: "Mentions fencing tokens." },
    { q: "Is Redis safe for distributed locks?", a: "For efficiency (avoid duplicate work), yes. For correctness, single-instance locks can be lost on failover and Redlock relies on timing assumptions; prefer consensus-backed locks with fencing." },
    { q: "What's an alternative to a distributed lock?", a: "Conditional writes or unique constraints in the database, idempotent operations, or partitioning work so each item has a single owner (e.g. Kafka partition per key)." },
  ],
  references: [
    { title: "Martin Kleppmann: How to do distributed locking", url: "https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html" },
    { title: "etcd docs: Concurrency (locks and leases)", url: "https://etcd.io/docs/v3.5/dev-guide/api_concurrency_reference_v3/" },
  ],
};

export const DS_DIVES_2: DeepDive[] = [DIST_TX, TWO_PC, SAGA, CQRS, LOCKING];
