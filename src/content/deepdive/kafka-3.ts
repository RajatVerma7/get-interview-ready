import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   MESSAGING (part 3) — Event ordering, Outbox, Event-driven architecture,
                        RabbitMQ, Monolith-to-microservices migration
   ════════════════════════════════════════════════════════════════════ */

const ORDERING: DeepDive = {
  id: "kafka-ordering",
  title: "Event ordering: what's guaranteed, what breaks it, and how to cope",
  minutes: 24,
  goal: "Know exactly where ordering holds in Kafka (per partition, per producer), the things that break it (retries, repartitioning, parallel processing, retry topics), and techniques to tolerate disorder (versions, sequence numbers, buffering).",
  prereqs: ["Topics and partitions", "Retry mechanisms"],
  sections: [
    {
      heading: "Start here: why order matters",
      blocks: [
        { kind: "prose", md: "If a consumer sees `OrderCancelled` before `OrderPlaced`, it may try to cancel an order that doesn't exist yet, then create it, leaving a live order the customer cancelled. Many business flows assume events for the same thing arrive in the order they happened.\n\nKafka's promise is narrow: **records in one partition are read in the order they were written**. Everything else is up to your design.\n\n**Analogy.** WhatsApp messages from one friend arrive in order in your chat with them. Messages from two different friends in a group can interleave in any order. Keep a conversation in one chat if order matters." },
      ],
    },
    {
      heading: "What breaks ordering",
      blocks: [
        { kind: "prose", md: "- **Different keys / no key**: related events land in different partitions.\n- **Producer retries without idempotence**: with several in-flight requests, batch 1 fails and is retried after batch 2 succeeds. The idempotent producer (default now) keeps order with up to 5 in-flight requests.\n- **Adding partitions**: keys remap, so old and new events for a key sit in different partitions for a while.\n- **Parallel processing inside a consumer**: handing records from one partition to a thread pool processes them concurrently. Parallelise *by key* instead (e.g. Confluent's parallel-consumer with key ordering).\n- **Non-blocking retry topics and DLT replays**: a failed event is processed after later ones.\n- **Multiple producers** for the same entity (two services emitting events about one order): no shared order between them." },
      ],
    },
    {
      heading: "Techniques to cope",
      blocks: [
        { kind: "code", caption: "Version checks: ignore stale events", code: `-- Each event carries the entity's version (incremented by the source on every change)
UPDATE order_view
SET status = :status, version = :version, updated_at = now()
WHERE order_id = :orderId AND version < :version;
-- 0 rows updated => this event is older than what we have: skip it

-- First event for a new order: upsert
INSERT INTO order_view(order_id, status, version) VALUES (:orderId, :status, :version)
ON CONFLICT (order_id) DO UPDATE
  SET status = EXCLUDED.status, version = EXCLUDED.version
  WHERE order_view.version < EXCLUDED.version;` },
        { kind: "prose", md: "- **Single writer per entity**: the service that owns an entity is the only producer of its events, keyed by its id.\n- **Sequence numbers and gap detection**: if event 7 arrives and you've seen up to 5, buffer it briefly (or park it) until 6 arrives; give up after a timeout and reconcile.\n- **State-carrying events** ('event-carried state transfer'): include the full new state, so the latest version wins regardless of the path.\n- **Commutative updates**: design operations whose order doesn't matter (add item to set, max(timestamp)).\n- **Blocking retries for strict domains**, so a failing event holds back later events of the same partition." },
        { kind: "callout", tone: "info", title: "Global ordering?", md: "A single-partition topic gives total order, but caps throughput at one consumer. Systems that truly need global order (some ledgers) use one partition per ledger or a sequencer service. Usually per-entity order is what's really needed." },
      ],
    },
  ],
  outcomes: {
    explain: ["Ordering is per partition", "Six things that break ordering", "Why per-entity order is usually enough"],
    implement: ["Version-checked upserts", "Key-ordered parallel processing"],
    gaps: ["Producer-side guarantees are in 'Producers and consumers'"],
  },
  exercises: [
    { level: "Debug", prompt: "A consumer reads a partition and submits each record to a 16-thread pool for speed. Customers occasionally see their address revert to an old value. Why?", solution: "Two updates for the same customer from one partition run concurrently on different threads; the older one can finish last and overwrite the newer. Process by key (hash key to a fixed worker thread) or add version checks so stale updates are ignored." },
    { level: "Design", prompt: "Order events come from three services (orders, payments, shipping). The read model must show the right final status. Design for disorder.", solution: "Key all events by order_id so they share a partition, but since producers differ, don't rely on arrival order. Model status as a state machine with allowed transitions and timestamps or per-source versions, ignore transitions that go backwards (e.g. PAID after SHIPPED), and periodically reconcile with the source services." },
    { level: "Understand", prompt: "Why does enabling idempotence preserve ordering even with max.in.flight.requests.per.connection = 5?", solution: "Each batch carries a sequence number per partition; the broker rejects out-of-sequence batches, so if batch 1 fails and batch 2 arrives first, batch 2 is rejected until batch 1 is retried and written. Order is maintained without limiting to 1 in-flight request." },
  ],
  interview: [
    { q: "How do you guarantee ordering of events for an order in Kafka?", a: "Use the order id as the key so all its events go to one partition, have a single producer (or idempotent producers), process each partition sequentially or by key, and use blocking retries or version checks so failures and replays don't reorder state.", bar: "Covers key, consumer processing and retries." },
    { q: "Can you get global ordering in Kafka?", a: "Only with a single partition, which limits throughput to one consumer. Most systems only need per-entity ordering, achieved with keys." },
    { q: "How do you handle out-of-order events in a consumer?", a: "Carry a version or sequence number and ignore older ones, carry full state so the latest wins, buffer briefly for gaps, or design commutative operations. Reconcile periodically for critical data." },
  ],
  references: [
    { title: "Apache Kafka documentation: Producer idempotence and ordering", url: "https://kafka.apache.org/documentation/#producerconfigs_enable.idempotence" },
  ],
};

const OUTBOX: DeepDive = {
  id: "kafka-outbox",
  title: "The transactional outbox: never lose an event, never send a phantom one",
  minutes: 26,
  goal: "Solve the dual-write problem by writing events to an outbox table in the same database transaction as the business change, then relaying them to Kafka with a poller or CDC (Debezium).",
  prereqs: ["Database transactions", "Idempotent consumers"],
  sections: [
    {
      heading: "Start here: the dual-write problem",
      blocks: [
        { kind: "prose", md: "A service saves an order to Postgres **and** publishes `OrderPlaced` to Kafka. These are two different systems; no transaction covers both.\n\n- Save, then publish, and the app crashes in between → the order exists but no one hears about it (lost event).\n- Publish, then save, and the save fails → everyone hears about an order that doesn't exist (phantom event).\n\n**The outbox pattern**: in the **same database transaction** as the business change, insert the event into an `outbox` table. A separate relay reads the outbox and publishes to Kafka. The database commit is now the single source of truth for both.\n\n**Analogy.** Instead of phoning the warehouse right after taking an order (and maybe forgetting), the clerk writes the order and a 'notify warehouse' slip in the same ledger page. A runner checks the ledger every few minutes and delivers any slips not yet delivered." },
        { kind: "diagram", caption: "Outbox: one DB transaction, then a relay to Kafka", height: 380, uml: {
          classes: [
            { name: "OrderService", stereotype: "service", members: ["@Transactional placeOrder()"] },
            { name: "OrdersTable", stereotype: "table", members: ["id, status, total"] },
            { name: "OutboxTable", stereotype: "table", members: ["id, aggregate_id, type, payload"] },
            { name: "Relay", stereotype: "poller / Debezium", members: ["reads new rows", "publishes, marks sent"] },
            { name: "Kafka", stereotype: "broker", members: ["orders topic"] },
          ],
          relations: [
            ["OrderService", "OrdersTable", "INSERT"],
            ["OrderService", "OutboxTable", "INSERT (same tx)"],
            ["Relay", "OutboxTable", "reads"],
            ["Relay", "Kafka", "publish"],
          ],
        } },
      ],
    },
    {
      heading: "Implementation",
      blocks: [
        { kind: "code", caption: "Writing to the outbox", code: `CREATE TABLE outbox (
  id            uuid PRIMARY KEY,
  aggregate_type text NOT NULL,          -- 'order'
  aggregate_id  text NOT NULL,           -- becomes the Kafka key
  event_type    text NOT NULL,           -- 'OrderPlaced'
  payload       jsonb NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  published_at  timestamptz
);

@Transactional
public Order placeOrder(PlaceOrder cmd) {
    Order order = orders.save(Order.from(cmd));
    outbox.save(new OutboxEvent(UUID.randomUUID(), "order", order.getId().toString(),
            "OrderPlaced", json(new OrderPlaced(order.getId(), order.getTotal()))));
    return order;   // both rows commit together, or neither does
}` },
        { kind: "prose", md: "**Relay option 1: polling publisher.** A scheduled job selects unpublished rows (`WHERE published_at IS NULL ORDER BY created_at LIMIT 500 FOR UPDATE SKIP LOCKED`), publishes them with acks=all, then marks them published. Simple; adds polling load and a little latency.\n\n**Relay option 2: change data capture (CDC).** Debezium reads the database's replication log (Postgres WAL, MySQL binlog) and streams outbox inserts to Kafka; its outbox event router routes by `aggregate_type` and uses `aggregate_id` as the key. Near-real-time, no polling, no 'mark as sent' updates; needs Kafka Connect to run." },
        { kind: "callout", tone: "warn", title: "The relay is at-least-once", md: "The relay may publish and crash before marking the row as published, so the event is sent again. Consumers must be idempotent; include the outbox `id` as the event id. Clean up old outbox rows regularly (or delete right after publishing with CDC)." },
      ],
    },
    {
      heading: "Related patterns",
      blocks: [
        { kind: "prose", md: "- **Inbox pattern**: the consumer-side twin: store incoming event ids (processed-events table) in the same transaction as the effect.\n- **Listen to yourself**: publish first, and have the service consume its own event to update its database. Removes dual writes but makes the service's own reads eventually consistent.\n- **Event sourcing**: the events *are* the database; there's nothing to dual-write. Powerful but a much bigger architectural commitment.\n- **@TransactionalEventListener(AFTER_COMMIT)** in Spring publishes after commit, which avoids phantom events, but a crash right after commit still loses the event. The outbox doesn't." },
      ],
    },
  ],
  outcomes: {
    explain: ["The dual-write problem", "Why the outbox makes events atomic with state", "Polling relay vs CDC"],
    implement: ["Outbox table and transactional insert", "Polling relay with SKIP LOCKED", "Debezium outbox routing"],
    gaps: ["Cross-service workflows built on these events are in 'Saga'"],
  },
  exercises: [
    { level: "Understand", prompt: "Why doesn't wrapping `repository.save()` and `kafkaTemplate.send()` in one @Transactional method make them atomic?", solution: "@Transactional covers the database transaction only. The Kafka send is a separate system: it can succeed while the DB commit later fails (phantom), or the app can crash after commit before the send completes (lost). Only writing the event to the same database makes them atomic." },
    { level: "Implement", prompt: "Write the polling relay's main query and steps so several relay instances can run without publishing the same row concurrently.", solution: "In a transaction: `SELECT * FROM outbox WHERE published_at IS NULL ORDER BY created_at LIMIT 500 FOR UPDATE SKIP LOCKED`; publish each with acks=all keyed by aggregate_id and wait for acks; `UPDATE outbox SET published_at = now() WHERE id IN (...)`; commit. SKIP LOCKED lets instances take different rows." },
    { level: "Design", prompt: "Ordering: events for one order must reach Kafka in the order they were created. How does the outbox preserve this?", solution: "Use aggregate_id as the Kafka key so an order's events go to one partition, and publish in commit order: with CDC the WAL order is commit order; with polling, order by a sequence column and avoid parallel publishing of rows for the same aggregate." },
  ],
  interview: [
    { q: "What is the transactional outbox pattern?", a: "Writing the domain change and an event row to an outbox table in one local DB transaction, then a separate relay (poller or CDC like Debezium) publishes outbox rows to the broker. It guarantees an event is published if and only if the change committed, at-least-once.", bar: "Names the dual-write problem and the relay." },
    { q: "Polling vs CDC for the relay?", a: "Polling is simple and needs only the app and DB, but adds query load and latency and needs cleanup. CDC reads the transaction log for low latency and no polling, preserving commit order, but requires Kafka Connect/Debezium operations and log retention care." },
    { q: "Why must outbox consumers be idempotent?", a: "The relay can publish an event and crash before recording it as sent, so it republishes on restart. Consumers de-duplicate using the outbox event id." },
  ],
  references: [
    { title: "microservices.io: Transactional outbox", url: "https://microservices.io/patterns/data/transactional-outbox.html" },
    { title: "Debezium docs: Outbox event router", url: "https://debezium.io/documentation/reference/stable/transformations/outbox-event-router.html" },
  ],
};

const EDA: DeepDive = {
  id: "hld-event-driven",
  title: "Event-driven architecture: events, commands and choreography",
  minutes: 26,
  goal: "Explain event-driven architecture, tell events from commands, choose between choreography and orchestration, design event schemas that evolve safely, and name the costs.",
  prereqs: ["Kafka architecture", "Outbox pattern"],
  sections: [
    {
      heading: "Start here: announce facts, don't give orders",
      blocks: [
        { kind: "prose", md: "In a request-driven system, the order service *tells* others what to do: 'payments, charge this', 'email, send this'. In an **event-driven** system, it *announces what happened*: '**OrderPlaced**'. Other services decide for themselves how to react.\n\n- An **event** is a fact in the past tense: `OrderPlaced`, `PaymentFailed`. The publisher doesn't know or care who listens.\n- A **command** is a request to do something: `ChargeCard`, `SendEmail`. It has one intended handler and may be refused.\n\n**Analogy.** A town crier announcing 'the market opens tomorrow' (event): bakers, farmers and shoppers each act on it in their own way, and the crier doesn't need to know them. Versus the mayor phoning each baker to say 'bake 200 loaves' (command)." },
      ],
    },
    {
      heading: "Choreography vs orchestration",
      blocks: [
        { kind: "prose", md: "**Choreography**: each service listens for events and emits its own; the overall workflow emerges. OrderPlaced → Payment service charges and emits PaymentCaptured → Inventory reserves and emits StockReserved → Shipping creates a shipment.\n\n**Orchestration**: a central orchestrator (a saga coordinator, Temporal, Camunda, AWS Step Functions) sends commands step by step and tracks state.\n\n| | Choreography | Orchestration |\n|---|---|---|\n| Coupling | Low: services only know events | Orchestrator knows every step |\n| Visibility | Workflow is implicit, spread out | One place shows the whole flow and its state |\n| Change | Add a listener without touching others | Change the orchestrator |\n| Failure handling | Compensation logic scattered | Centralised retries and compensations |\n| Good for | Simple flows, many independent reactions | Long, multi-step business processes with rules |" },
      ],
    },
    {
      heading: "Designing events",
      blocks: [
        { kind: "code", caption: "A well-formed event", code: `{
  "eventId": "6f1c2a0e-...",            // unique, for idempotency
  "eventType": "OrderPlaced",
  "eventVersion": 2,                    // schema version
  "occurredAt": "2026-12-22T10:15:00Z",
  "source": "order-service",
  "aggregateId": "ord_9f2",             // used as the Kafka key
  "data": {
    "orderId": "ord_9f2",
    "customerId": "cus_17",
    "items": [{ "sku": "BK-101", "qty": 1, "price": 3200 }],
    "total": 3200,
    "currency": "INR"
  }
}` },
        { kind: "prose", md: "- **Thin vs fat events**: a thin event ('OrderPlaced, id=9f2') forces consumers to call back for details (coupling, load); a fat event carries the state consumers need. Prefer enough data to act without calling back.\n- **Schema evolution**: use a schema registry (Avro/Protobuf/JSON Schema) with compatibility rules. Safe changes: add optional fields. Breaking changes (rename, remove, change type) need a new event version or topic.\n- **Ownership**: each event type has one owning service; others never publish it.\n- Use **CloudEvents** as a common envelope if many teams share a bus." },
        { kind: "callout", tone: "warn", title: "The costs", md: "Eventual consistency everywhere, harder debugging (use correlation ids and distributed tracing across async hops), duplicate and out-of-order handling in every consumer, schema governance, and 'event spaghetti' when nobody can see the whole flow. Use events where decoupling pays off, not for every call." },
      ],
    },
  ],
  outcomes: {
    explain: ["Events vs commands", "Choreography vs orchestration trade-offs", "Thin vs fat events and schema evolution"],
    implement: ["An event envelope with id, version and key", "Schema compatibility rules"],
    gaps: ["Distributed workflows with compensation are in 'Saga'", "Read models built from events are in 'CQRS'"],
  },
  exercises: [
    { level: "Understand", prompt: "Classify: (a) SendWelcomeEmail, (b) UserRegistered, (c) ReserveStock, (d) StockReserved.", solution: "(a) Command: a request to one handler. (b) Event: a past fact. (c) Command. (d) Event. Events are named in the past tense and can have any number of listeners; commands are imperative and target one handler." },
    { level: "Design", prompt: "A loan approval needs credit check, fraud check, manager approval (may take 2 days), and document signing, with deadlines and reminders. Choreography or orchestration?", solution: "Orchestration (e.g. Temporal or Camunda): a long-running, stateful process with human steps, timers, deadlines and complex failure paths benefits from one place that tracks state, retries and compensations, and shows where each application is." },
    { level: "Refactor", prompt: "An 'OrderPlaced' event has only orderId. Five consumers each call the order service's API to fetch details, which falls over during sales. Fix it.", solution: "Make the event carry the data consumers need (items, totals, customer id, address snapshot). Consumers act without callbacks, the order service is shielded from fan-out load, and events stay meaningful even if the order changes later." },
  ],
  interview: [
    { q: "What's the difference between an event and a command?", a: "An event states a fact that already happened, is broadcast to any interested subscribers, and can't be rejected. A command asks a specific service to do something and may fail or be refused. Mixing them up couples services through events.", bar: "Mentions ownership and number of handlers." },
    { q: "Choreography or orchestration for a checkout flow?", a: "Simple checkout with a few independent reactions can use choreography. Once you need compensations, timeouts and visibility into each order's state, an orchestrator or saga coordinator is easier to reason about. Many systems mix: orchestrate the core flow, choreograph side effects like emails and analytics." },
    { q: "How do you evolve event schemas without breaking consumers?", a: "Use a schema registry with backward/forward compatibility, add only optional fields with defaults, never rename or retype fields in place, and introduce a new version or topic for breaking changes while dual-publishing during migration." },
  ],
  references: [
    { title: "Martin Fowler: What do you mean by 'Event-Driven'?", url: "https://martinfowler.com/articles/201701-event-driven.html" },
    { title: "CloudEvents specification", url: "https://cloudevents.io/" },
  ],
};

const RABBIT: DeepDive = {
  id: "rabbitmq-fundamentals",
  title: "RabbitMQ fundamentals: exchanges, queues and acknowledgements",
  minutes: 24,
  goal: "Explain RabbitMQ's model (producers → exchanges → bindings → queues → consumers), the exchange types, acks and prefetch, quorum queues and dead-lettering, and when to pick RabbitMQ over Kafka.",
  prereqs: ["Kafka architecture (for comparison)"],
  sections: [
    {
      heading: "Start here: a smart post office",
      blocks: [
        { kind: "prose", md: "RabbitMQ is a **message broker** built around queues. Producers don't write to queues directly; they send to an **exchange**, which routes each message to zero or more **queues** according to **bindings**. Consumers take messages from queues and **acknowledge** them; acknowledged messages are deleted.\n\n**Analogy.** A post office sorting room. You drop a letter at the counter (exchange); sorting rules (bindings) put it in the right PO boxes (queues); the box owner collects and signs for it (ack). Once collected, it's gone from the box. Kafka by contrast is a newspaper archive: reading doesn't remove anything." },
      ],
    },
    {
      heading: "Exchange types",
      blocks: [
        { kind: "prose", md: "| Exchange | Routes by | Example |\n|---|---|---|\n| **Direct** | Exact routing key match | key `email.send` → `email-queue` |\n| **Topic** | Pattern on dotted keys (`*` one word, `#` many) | `order.*.created`, `order.#` |\n| **Fanout** | Ignores keys; copies to every bound queue | Broadcast 'cache invalidate' to all instances |\n| **Headers** | Message header values | Route by `region=IN` and `tier=gold` |\n\nThe default exchange routes a message with routing key `X` straight to the queue named `X`, which is why simple examples look like 'send to queue'." },
        { kind: "code", caption: "Spring AMQP: topic exchange, queue, binding, listener", code: `@Bean TopicExchange orders() { return new TopicExchange("orders"); }

@Bean Queue invoiceQueue() {
    return QueueBuilder.durable("invoice-service")
        .quorum()                                        // replicated, safe queue type
        .deadLetterExchange("orders.dlx")                // rejected/expired -> DLX
        .build();
}

@Bean Binding invoiceBinding() {
    return BindingBuilder.bind(invoiceQueue()).to(orders()).with("order.*.placed");
}

@RabbitListener(queues = "invoice-service")
public void onPlaced(OrderPlaced e) { invoices.createIfAbsent(e); }   // auto-ack after success

// Producer
rabbitTemplate.convertAndSend("orders", "order.in.placed", new OrderPlaced(...));` },
      ],
    },
    {
      heading: "Reliability knobs",
      blocks: [
        { kind: "prose", md: "- **Consumer acks**: a message stays unacked until the consumer acks it; if the consumer dies, it's redelivered to another. `nack`/`reject` with `requeue=false` sends it to the **dead letter exchange**.\n- **Prefetch (QoS)**: how many unacked messages a consumer may hold. Low (1–10) spreads work fairly across slow consumers; high increases throughput.\n- **Publisher confirms**: the broker confirms when a message is safely stored (the equivalent of Kafka's acks).\n- **Durability**: durable queues + persistent messages survive restarts. **Quorum queues** (Raft-replicated across nodes) are the recommended type for important data; classic mirrored queues are deprecated and removed in RabbitMQ 4.\n- **TTL and delayed retry**: per-queue message TTL with dead-lettering creates retry-after-delay queues.\n- **Streams**: RabbitMQ also has a Kafka-like append-only stream type for replayable fan-out." },
      ],
    },
    {
      heading: "RabbitMQ or Kafka?",
      blocks: [
        { kind: "prose", md: "| Pick RabbitMQ when | Pick Kafka when |\n|---|---|\n| Task/work queues with per-message ack, retry and priority | Event streams consumed by many independent services |\n| Complex routing rules (topic/headers exchanges) | Replay, reprocessing, long retention |\n| Moderate throughput, low latency per message | Very high throughput, stream processing |\n| Request/reply over messaging (RPC) | Event sourcing, CDC, log aggregation |" },
      ],
    },
  ],
  outcomes: {
    explain: ["Exchanges, bindings, queues, acks", "The four exchange types", "Quorum queues and dead-lettering"],
    implement: ["Spring AMQP topology and listeners", "Prefetch and publisher confirms"],
    gaps: ["Kafka-specific semantics are in the Kafka lessons"],
  },
  exercises: [
    { level: "Design", prompt: "Route order events so the invoice service gets only 'placed' events from all regions, and the India analytics service gets every event for India. Use one topic exchange with keys like order.<region>.<event>.", solution: "Invoice queue bound with `order.*.placed`; India analytics queue bound with `order.in.#`. A message `order.in.placed` goes to both; `order.sg.placed` only to invoices; `order.in.cancelled` only to India analytics." },
    { level: "Debug", prompt: "One slow consumer holds thousands of messages while three other consumers sit idle. What setting explains it?", solution: "Prefetch is too high (or unlimited), so RabbitMQ pushed a large batch of unacked messages to the first consumer. Set a low prefetch (e.g. 10) so messages go to whichever consumer has capacity." },
    { level: "Implement", prompt: "Build 'retry after 30 seconds, up to 3 times' with RabbitMQ primitives.", solution: "On failure, reject without requeue to a retry exchange that routes to a 'wait-30s' queue with x-message-ttl=30000 and x-dead-letter-exchange set back to the main exchange. Track attempts in a header (or x-death count) and send to a final parking queue after 3." },
  ],
  interview: [
    { q: "How does RabbitMQ differ from Kafka?", a: "RabbitMQ is a smart broker with queues: it routes via exchanges, pushes to consumers, tracks per-message acks and deletes consumed messages. Kafka is a distributed log: consumers pull and track offsets, messages stay for the retention period, enabling replay and many consumer groups at very high throughput.", bar: "Mentions consumption model and retention." },
    { q: "What are quorum queues?", a: "Durable queues replicated across several nodes with the Raft consensus algorithm, providing data safety and leader failover. They replace classic mirrored queues for important workloads." },
    { q: "What does prefetch control?", a: "The maximum number of unacknowledged messages delivered to a consumer at once. It balances throughput against fair distribution and memory per consumer." },
  ],
  references: [
    { title: "RabbitMQ docs: AMQP 0-9-1 model explained", url: "https://www.rabbitmq.com/tutorials/amqp-concepts" },
    { title: "RabbitMQ docs: Quorum queues", url: "https://www.rabbitmq.com/docs/quorum-queues" },
  ],
};

const MIGRATION: DeepDive = {
  id: "hld-microservices-migration",
  title: "Decomposition and monolith-to-microservices migration",
  minutes: 30,
  goal: "Decide whether to split a monolith at all, find service boundaries with domain-driven design, and migrate incrementally with the strangler fig pattern, data separation and change data capture, without a big-bang rewrite.",
  prereqs: ["Monolith vs microservices", "Event-driven architecture", "Outbox pattern"],
  sections: [
    {
      heading: "Start here: should you split at all?",
      blocks: [
        { kind: "prose", md: "Microservices trade **code complexity** for **operational complexity**: network calls, partial failures, distributed data, many deployments. They pay off when **many teams** step on each other in one codebase, parts need **different scaling** or release speeds, or one component's failures must be **isolated**.\n\nIf a team of eight is fighting a messy codebase, a **modular monolith** (clear modules with enforced boundaries, one deployment) usually solves it more cheaply. Split later along those module lines.\n\n**Analogy.** A growing restaurant. First you organise the one kitchen into stations (modular monolith). Only when the bakery supplies five restaurants does it become a separate bakery (a service) with its own staff and delivery schedule." },
      ],
    },
    {
      heading: "Finding boundaries",
      blocks: [
        { kind: "prose", md: "- **Bounded contexts** (DDD): areas where a word means one thing. 'Product' in Catalogue (descriptions, images) is different from 'Product' in Inventory (stock per warehouse) and in Pricing. Each context is a candidate service.\n- **Business capabilities**: ordering, payments, fulfilment, notifications.\n- **Change patterns**: code that always changes together belongs together. Splitting it creates distributed changes and lockstep deploys.\n- **Data ownership**: a service owns its data; nobody else writes its tables.\n\n**Warning signs of bad boundaries**: chatty synchronous calls for every request, shared database tables, releases that must be coordinated across services (a 'distributed monolith')." },
      ],
    },
    {
      heading: "Migrating: the strangler fig",
      blocks: [
        { kind: "trace", caption: "Extracting Notifications from an e-commerce monolith", steps: [
          "Put a routing layer (API gateway or proxy) in front of the monolith. All traffic still goes to the monolith.",
          "Pick a low-risk, well-bounded capability first: notifications (few dependencies, easy to verify).",
          "Build the new Notification service. Inside the monolith, replace direct email calls with an interface; publish 'NotificationRequested' events via an outbox.",
          "Run in shadow mode: both old and new paths run, compare results, only old one actually sends.",
          "Flip traffic gradually with a feature flag (1% → 10% → 100%), watching error rates and latency.",
          "Delete the old code from the monolith. Repeat with the next capability. The monolith shrinks like a tree strangled by a fig.",
        ] },
        { kind: "prose", md: "**Splitting the data** is the hard part:\n1. Give the new service its own schema; at first it may read monolith data through an API, not shared tables.\n2. Sync data during the transition with **CDC** (Debezium streams monolith table changes to the new service) or dual writes via outbox.\n3. Move the write ownership to the new service; the monolith now reads through the service's API or events.\n4. Remove cross-schema joins; replace with API composition or local read models built from events." },
        { kind: "callout", tone: "danger", title: "Don't do the big-bang rewrite", md: "Rewriting everything at once means months without delivering value, chasing a moving target as the old system keeps changing, and a risky cutover day. Incremental extraction delivers value at each step and can be paused or reversed." },
      ],
    },
    {
      heading: "What you need in place first",
      blocks: [
        { kind: "prose", md: "- CI/CD per service and infrastructure as code\n- Centralised logging, metrics and **distributed tracing** with correlation ids\n- Service discovery, timeouts, retries and circuit breakers on every remote call\n- Contract tests between services, versioned APIs and event schemas\n- Clear team ownership: 'you build it, you run it'\n\nWithout these, each new service adds pain faster than it removes it." },
      ],
    },
  ],
  outcomes: {
    explain: ["When microservices pay off and when a modular monolith is better", "Bounded contexts and data ownership", "The strangler fig pattern"],
    implement: ["An incremental extraction plan with shadowing and feature flags", "CDC-based data migration"],
    gaps: ["Cross-service consistency is in 'Saga' and 'Distributed transactions'"],
  },
  exercises: [
    { level: "Design", prompt: "A 6-developer startup's monolith has slow builds and tangled code. The CTO wants 12 microservices. What do you recommend?", solution: "A modular monolith first: define module boundaries by business capability, enforce them (ArchUnit, separate packages/modules, no cross-module table access), speed up the build. Extract a service only where there's a concrete need (independent scaling, separate team, failure isolation). Twelve services for six people mostly adds operational load." },
    { level: "Design", prompt: "You're extracting Inventory from a monolith where 40 queries join the inventory tables with orders and products. Plan the data migration.", solution: "Create the Inventory service with its own database. Initially sync inventory tables via CDC from the monolith while the monolith still writes. Replace monolith joins with calls to the Inventory API or with a local read model fed by inventory events. Then move writes to the Inventory service (monolith calls its API), stop CDC, and drop the old tables." },
    { level: "Debug", prompt: "After splitting into 8 services, every feature needs changes in 4 services deployed together, and one service being down breaks checkout. What went wrong?", solution: "A distributed monolith: boundaries cut across things that change together, and services call each other synchronously in long chains. Re-draw boundaries around business capabilities, merge services that always change together, replace synchronous chains with events where possible, and add timeouts, fallbacks and circuit breakers." },
  ],
  interview: [
    { q: "How would you migrate a monolith to microservices?", a: "Incrementally with the strangler fig: put a routing layer in front, extract a well-bounded low-risk capability, give it its own data synced via CDC or events, shadow and gradually shift traffic with flags, remove the old code, repeat. Invest first in CI/CD, observability and resilience patterns.", bar: "No big-bang rewrite; addresses data separation." },
    { q: "How do you find service boundaries?", a: "Use bounded contexts and business capabilities, check which code and data change together, and make each service own its data. Avoid boundaries that need chatty synchronous calls or shared tables." },
    { q: "What is a distributed monolith?", a: "A system split into services that are still tightly coupled: they share databases, must be deployed together, or depend on long synchronous call chains. It has the costs of microservices with none of the benefits." },
  ],
  references: [
    { title: "Martin Fowler: Strangler Fig Application", url: "https://martinfowler.com/bliki/StranglerFigApplication.html" },
    { title: "Martin Fowler: Monolith First", url: "https://martinfowler.com/bliki/MonolithFirst.html" },
  ],
};

export const MESSAGING_DIVES: DeepDive[] = [ORDERING, OUTBOX, EDA, RABBIT, MIGRATION];
