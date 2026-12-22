import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   KAFKA (part 2) — Delivery semantics, At-most/at-least once,
                    Exactly-once, Idempotent consumers, Retries, DLQ
   ════════════════════════════════════════════════════════════════════ */

const SEMANTICS: DeepDive = {
  id: "kafka-delivery-semantics",
  title: "Delivery semantics: at-most-once, at-least-once, exactly-once",
  minutes: 20,
  goal: "Define the three delivery guarantees precisely, see which settings produce each in Kafka end to end (producer, broker, consumer), and know which one real systems choose.",
  prereqs: ["Producers and consumers", "Offsets"],
  sections: [
    {
      heading: "Start here: what can go wrong when sending a message?",
      blocks: [
        { kind: "prose", md: "Networks and processes fail at the worst moments. A sender may not know whether its message arrived: the request might be lost, or the reply might be lost. A receiver may crash after acting on a message but before recording that it did. So a system must choose what to risk:\n\n- **At-most-once**: never duplicate, may lose. (Send once, don't retry.)\n- **At-least-once**: never lose, may duplicate. (Retry until confirmed.)\n- **Exactly-once**: the *effect* happens once, even though deliveries may be retried.\n\n**Analogy.** Sending a courier parcel. At-most-once: post it and hope. At-least-once: keep sending until you get a signed receipt; the recipient might get two parcels. Exactly-once: the recipient checks the parcel number and refuses duplicates, so exactly one is kept." },
      ],
    },
    {
      heading: "Where each guarantee is decided",
      blocks: [
        { kind: "prose", md: "There are three hops, and the guarantee is only as strong as the weakest:\n\n| Hop | At-most-once | At-least-once | Exactly-once |\n|---|---|---|---|\n| Producer → broker | acks=0, no retries | acks=all + retries | idempotent producer (+ transactions) |\n| Broker storage | RF=1 or acks=1 | RF=3, min ISR=2 | same |\n| Broker → consumer → effect | commit before processing | commit after processing | transactions (Kafka→Kafka) or idempotent effects (Kafka→DB/API) |" },
        { kind: "callout", tone: "success", title: "What real systems do", md: "The overwhelmingly common choice: **at-least-once delivery + idempotent processing**. It's simple, robust, and gives exactly-once *effects* where it matters. Kafka's built-in exactly-once works only when both input and output are Kafka (stream processing)." },
      ],
    },
    {
      heading: "Choosing per use case",
      blocks: [
        { kind: "prose", md: "- **At-most-once**: metrics, telemetry, click tracking where losing a little is fine and duplicates would skew counts more than losses.\n- **At-least-once + idempotency**: payments, orders, emails, inventory: the default for business events.\n- **Exactly-once (Kafka transactions)**: Kafka Streams/Flink pipelines that read, transform and write Kafka topics, such as aggregations where double counting is wrong." },
      ],
    },
  ],
  outcomes: {
    explain: ["The three guarantees and their failure modes", "That every hop must support the guarantee", "Why at-least-once + idempotency is the norm"],
    implement: ["Map a use case to settings on each hop"],
    gaps: ["Details per mode are in the next three lessons"],
  },
  exercises: [
    { level: "Understand", prompt: "Producer: acks=all with idempotence. Consumer: auto commit with processing on a separate thread pool. What's the end-to-end guarantee?", solution: "At-most-once for some records: the producer side is strong, but the consumer can commit offsets of records still queued on the pool, and a crash then loses them. The weakest hop decides the guarantee." },
    { level: "Design", prompt: "Pick a delivery guarantee for (a) page-view analytics, (b) sending an invoice email, (c) a Kafka Streams job computing per-merchant revenue into another topic.", solution: "(a) At-most-once or at-least-once with approximate counts: losses are tolerable. (b) At-least-once plus an idempotency key (invoice id) so retries don't send twice. (c) Exactly-once with Kafka transactions (processing.guarantee=exactly_once_v2), since both input and output are Kafka." },
    { level: "Understand", prompt: "Why can't any messaging system guarantee exactly-once delivery to an external email API by itself?", solution: "After calling the API, the consumer may crash before recording that it did, and it can't tell whether the call took effect. Only the receiver de-duplicating (idempotency key) or an atomic commit of effect and progress in the same system can make the effect happen once." },
  ],
  interview: [
    { q: "Explain at-most-once, at-least-once and exactly-once.", a: "At-most-once: no retries, commit before processing, may lose. At-least-once: retry and commit after processing, may duplicate. Exactly-once: effects applied once, achieved with idempotent producers and transactions within Kafka, or with idempotent consumers and atomic writes outside Kafka.", bar: "Names how each is configured." },
    { q: "Is exactly-once delivery possible?", a: "Exactly-once delivery over an unreliable network isn't; exactly-once processing (effect) is, by combining retries with de-duplication or atomic commits. Kafka offers it end to end for Kafka-to-Kafka pipelines." },
    { q: "Which guarantee would you use for payments?", a: "At-least-once delivery with idempotent processing keyed by payment id or idempotency key, plus reconciliation. Never at-most-once, since a lost payment event is a real loss." },
  ],
  references: [
    { title: "Apache Kafka documentation: Message delivery semantics", url: "https://kafka.apache.org/documentation/#semantics" },
  ],
};

const AT_MOST_LEAST: DeepDive = {
  id: "kafka-at-most-least",
  title: "At-most-once and at-least-once in practice",
  minutes: 18,
  goal: "Write consumers that are deliberately at-most-once or at-least-once, see exactly where duplicates and losses come from, and handle the at-least-once duplicates correctly.",
  prereqs: ["Delivery semantics", "Offsets"],
  sections: [
    {
      heading: "Start here: it's all about ordering two steps",
      blocks: [
        { kind: "prose", md: "A consumer does two things per record: **process it** and **commit the offset**. Which comes first decides the guarantee.\n\n- Commit, then process → if you crash in between, the record is skipped: **at-most-once**.\n- Process, then commit → if you crash in between, the record is redone: **at-least-once**.\n\n**Analogy.** Ticking a to-do item. Tick first then do it: forget halfway and it's never done. Do it then tick: forget the tick and you may do it twice." },
        { kind: "code", caption: "The two loops side by side", code: `// AT-MOST-ONCE: commit first
while (running) {
    var records = consumer.poll(Duration.ofMillis(500));
    consumer.commitSync();             // progress saved before work
    for (var r : records) process(r);  // crash here -> these records are lost
}

// AT-LEAST-ONCE: process first
while (running) {
    var records = consumer.poll(Duration.ofMillis(500));
    for (var r : records) process(r);  // crash here -> redelivered after restart
    consumer.commitSync();
}` },
      ],
    },
    {
      heading: "Sources of duplicates in at-least-once",
      blocks: [
        { kind: "prose", md: "- **Consumer crash** after processing, before commit.\n- **Rebalance** mid-batch: partitions move before the commit; the new owner reprocesses.\n- **Slow processing** exceeding `max.poll.interval.ms`: the consumer is kicked out and its batch redelivered.\n- **Producer retries without idempotence**: the same event written twice to the topic.\n- **Upstream resends**: the business itself sends 'OrderPlaced' twice (user double-click, retrying client).\n\nThe first four are handled by idempotent processing; the last needs a business-level idempotency key carried in the event." },
        { kind: "callout", tone: "info", title: "Reduce the window, but don't rely on it", md: "Committing per record shrinks the duplicate window to one record but costs throughput. Committing per batch is faster but can redo a whole batch. Either way, duplicates can happen, so processing must tolerate them." },
      ],
    },
    {
      heading: "In Spring Kafka",
      blocks: [
        { kind: "code", caption: "At-least-once listener with manual acknowledgement", code: `@KafkaListener(topics = "orders", groupId = "invoice-service")
public void onOrder(OrderPlaced e, Acknowledgment ack) {
    invoiceService.createIfAbsent(e.orderId(), e.total());   // idempotent
    ack.acknowledge();                                        // commit after success
}

// application.yml
// spring.kafka.listener.ack-mode: manual_immediate
// spring.kafka.consumer.enable-auto-commit: false` },
      ],
    },
  ],
  outcomes: {
    explain: ["Process/commit order determines the guarantee", "Where duplicates come from"],
    implement: ["At-least-once listeners with manual acks"],
    gaps: ["How to make processing idempotent is in 'Idempotent consumers'"],
  },
  exercises: [
    { level: "Understand", prompt: "Batch of 200 records, commit per batch, crash after processing 150. How many duplicates after restart (at-least-once)?", solution: "150: the last commit was before the batch, so all 200 are redelivered and the 150 already processed are processed again." },
    { level: "Design", prompt: "A telemetry consumer writes sensor readings to a time-series DB. Duplicates double-count, losses are acceptable. Which mode and why?", solution: "At-most-once (commit before processing) is acceptable if double counting is worse than gaps. Better still: at-least-once with idempotent writes keyed by (sensor_id, timestamp) so duplicates overwrite instead of adding, getting neither loss nor double counts." },
    { level: "Debug", prompt: "An email service sends some customers the same confirmation twice, always around deployments. Why?", solution: "Deploys trigger rebalances; records processed but not yet committed are redelivered to the new partition owner, which sends the email again. Make sending idempotent: record sent email ids (unique constraint) before or atomically with sending, or use the provider's idempotency key." },
  ],
  interview: [
    { q: "How do you implement at-least-once consumption in Kafka?", a: "Disable auto commit (or use a synchronous loop), process each record fully, then commit its offset; combine with idempotent processing because crashes and rebalances will redeliver some records.", bar: "Mentions idempotency." },
    { q: "When is at-most-once acceptable?", a: "When occasional loss is harmless and duplicates are worse or not worth handling: metrics sampling, logs, real-time dashboards." },
    { q: "Why do rebalances cause duplicates?", a: "Partitions can be revoked after records were processed but before their offsets were committed; the new owner starts from the last committed offset and processes them again." },
  ],
  references: [
    { title: "Spring for Apache Kafka: Committing offsets", url: "https://docs.spring.io/spring-kafka/reference/kafka/receiving-messages/message-listener-container.html" },
  ],
};

const EXACTLY_ONCE: DeepDive = {
  id: "kafka-exactly-once",
  title: "Exactly-once in Kafka: idempotent producers and transactions",
  minutes: 26,
  goal: "Explain how Kafka achieves exactly-once for read-process-write pipelines (idempotent producer, transactions, read_committed consumers, offsets in the transaction), and what it doesn't cover.",
  prereqs: ["Delivery semantics", "Producers and consumers"],
  sections: [
    {
      heading: "Start here: the read-process-write loop",
      blocks: [
        { kind: "prose", md: "A stream-processing app reads from topic A, computes something, writes to topic B, and commits its offset on A. A crash between 'write to B' and 'commit A' means the input is reprocessed and the output written twice.\n\nKafka's fix is to make **the output writes and the input offset commit one atomic transaction**: either all become visible or none do.\n\n**Analogy.** A bank transfer between two of your own accounts at the same bank: the debit and credit are one atomic operation because the bank controls both ledgers. Kafka can do this because it controls both the output topic and the offsets topic." },
      ],
    },
    {
      heading: "The three building blocks",
      blocks: [
        { kind: "prose", md: "1. **Idempotent producer** (`enable.idempotence=true`): each producer has an id and per-partition sequence numbers; brokers drop duplicate retries. Removes duplicates caused by producer retries.\n2. **Transactions** (`transactional.id`): the producer begins a transaction, writes to several partitions, adds the consumer's offsets with `sendOffsetsToTransaction`, then commits. A transaction coordinator writes commit or abort markers to all involved partitions. The `transactional.id` lets a restarted instance fence off its old 'zombie' self.\n3. **read_committed consumers** (`isolation.level=read_committed`): downstream consumers skip records from aborted transactions and wait for open ones to finish." },
        { kind: "code", caption: "Transactional read-process-write (plain client)", code: `producer.initTransactions();
while (running) {
    var records = consumer.poll(Duration.ofMillis(200));
    if (records.isEmpty()) continue;
    producer.beginTransaction();
    try {
        for (var r : records) {
            producer.send(new ProducerRecord<>("revenue-by-merchant", r.key(), compute(r)));
        }
        producer.sendOffsetsToTransaction(nextOffsets(records), consumer.groupMetadata());
        producer.commitTransaction();          // outputs + input offsets, atomically
    } catch (ProducerFencedException e) {
        producer.close(); throw e;             // a newer instance took over
    } catch (KafkaException e) {
        producer.abortTransaction();           // nothing becomes visible; batch is redone
        rewindToLastCommitted(consumer);
    }
}

// Kafka Streams does all of this with one setting:
// processing.guarantee=exactly_once_v2` },
      ],
    },
    {
      heading: "Limits: what exactly-once does not cover",
      blocks: [
        { kind: "callout", tone: "warn", title: "Side effects outside Kafka", md: "Writing to Postgres, calling Stripe or sending an email inside the loop is **not** covered. If the transaction aborts and is retried, those effects happen again. For external effects use idempotent writes (upsert by event id), store offsets in the same DB transaction as the result, or the outbox pattern." },
        { kind: "prose", md: "**Other costs:** extra latency (consumers in read_committed wait for commits, so commit interval sets end-to-end delay), throughput overhead per transaction (batch generously), and operational complexity (transaction timeouts, coordinator load).\n\n**The DB alternative.** For Kafka → database, a simple exactly-once pattern is: in one DB transaction, write the result **and** the consumed offset into a table; on startup, seek the consumer to the stored offset instead of using Kafka's commits." },
      ],
    },
  ],
  outcomes: {
    explain: ["Idempotent producer, transactions, read_committed", "Why offsets go inside the transaction", "Zombie fencing via transactional.id"],
    implement: ["Transactional consume-transform-produce", "exactly_once_v2 in Kafka Streams"],
    gaps: ["External side effects need 'Idempotent consumers' or 'Outbox pattern'"],
  },
  exercises: [
    { level: "Understand", prompt: "Why must the consumer's offsets be committed through the producer's transaction instead of with consumer.commitSync()?", solution: "If offsets were committed separately, a crash between the output commit and the offset commit would leave outputs visible but input unconsumed (duplicates on retry), or the reverse (loss). Putting offsets in the transaction makes output and progress atomic." },
    { level: "Debug", prompt: "A pipeline uses Kafka transactions, but the downstream consumer still sees duplicate records from aborted attempts. What's missing?", solution: "The downstream consumer uses the default isolation.level=read_uncommitted, so it reads records from aborted transactions. Set isolation.level=read_committed." },
    { level: "Design", prompt: "A consumer reads 'PaymentCaptured' events and writes ledger rows to Postgres. How do you get exactly-once effects without Kafka transactions?", solution: "In one Postgres transaction: insert the ledger row with a unique constraint on event_id (or upsert), and update a consumer_offsets table for (topic, partition) with offset + 1. On startup, seek to the stored offsets. Duplicates are rejected by the constraint, and progress and effect commit together." },
  ],
  interview: [
    { q: "How does Kafka achieve exactly-once semantics?", a: "Idempotent producers remove retry duplicates; transactions make writes to multiple partitions plus consumer offsets atomic; read_committed consumers ignore aborted data; transactional.id fences zombies. Kafka Streams wraps it as exactly_once_v2.", bar: "Mentions offsets in the transaction." },
    { q: "Does Kafka EOS cover writing to a database?", a: "No. It covers Kafka-to-Kafka. External effects need idempotent writes, offsets stored atomically with the result, or an outbox/CDC approach." },
    { q: "What is a zombie producer and how is it fenced?", a: "An old instance that was presumed dead (e.g. a long GC pause) but wakes up and keeps writing. With the same transactional.id, the new instance's initTransactions bumps the epoch; the broker rejects the old one with ProducerFencedException." },
  ],
  references: [
    { title: "Confluent blog: Exactly-once semantics are possible", url: "https://www.confluent.io/blog/exactly-once-semantics-are-possible-heres-how-apache-kafka-does-it/" },
    { title: "Apache Kafka documentation: Message delivery semantics", url: "https://kafka.apache.org/documentation/#semantics" },
  ],
};

const IDEMPOTENT: DeepDive = {
  id: "kafka-idempotent-consumers",
  title: "Idempotent consumers: making duplicates harmless",
  minutes: 22,
  goal: "Make event processing safe to repeat using natural idempotency, de-duplication tables, upserts, version checks and idempotency keys for external APIs.",
  prereqs: ["At-most-once and at-least-once", "Database transactions"],
  sections: [
    {
      heading: "Start here: what does idempotent mean?",
      blocks: [
        { kind: "prose", md: "An operation is **idempotent** if doing it twice has the same effect as doing it once. 'Set the order status to PAID' is idempotent. 'Add ₹500 to the balance' is not.\n\nWith at-least-once delivery, every consumer will eventually see some events twice, so every consumer that changes state must be idempotent.\n\n**Analogy.** A lift call button. Pressing it five times still brings one lift. A vending machine that drops a can per press is not idempotent." },
      ],
    },
    {
      heading: "Five techniques",
      blocks: [
        { kind: "prose", md: "1. **Naturally idempotent writes**: set absolute values instead of deltas (`status = 'SHIPPED'`, `balance = 1500` from an event carrying the new balance).\n2. **Upsert by a unique business key**: `INSERT ... ON CONFLICT (order_id) DO NOTHING/UPDATE`.\n3. **Processed-events table**: insert the event id in the same transaction as the effect; a duplicate violates the unique key, and you skip.\n4. **Version / sequence checks**: apply an update only if `event.version > row.version`, which also drops old out-of-order events.\n5. **Idempotency keys for external APIs**: pass the event id as Stripe's `Idempotency-Key` or the email provider's message id, so their side de-duplicates." },
        { kind: "code", caption: "De-duplication table in the same transaction", code: `CREATE TABLE processed_events (
  consumer   text   NOT NULL,
  event_id   uuid   NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (consumer, event_id)
);

@Transactional
public void onPaymentCaptured(PaymentCaptured e) {
    int inserted = jdbc.update(
        "INSERT INTO processed_events(consumer, event_id) VALUES ('ledger', ?) ON CONFLICT DO NOTHING",
        e.eventId());
    if (inserted == 0) return;                      // duplicate: already applied
    ledger.credit(e.merchantId(), e.amount());      // non-idempotent delta, now safe
}` },
        { kind: "callout", tone: "warn", title: "Check-then-act is not enough", md: "`if (!exists(eventId)) { apply(); save(eventId); }` races when two consumers (or a rebalance overlap) handle the same event concurrently. Let a **unique constraint** decide, inside the same transaction as the effect." },
      ],
    },
    {
      heading: "Practical details",
      blocks: [
        { kind: "prose", md: "- **Where does the event id come from?** The producer generates a UUID per business event and puts it in the payload or a header. Kafka offsets are not stable ids across topics or reprocessing pipelines.\n- **Cleaning up** the dedup table: delete rows older than the maximum replay window (e.g. 30 days), ideally by partitioned table.\n- **External calls** that can't take an idempotency key: record 'intent' first, call, then record the result; on redelivery, check the provider's status before calling again.\n- **Order-sensitive updates**: combine dedup with version checks so a late old event doesn't overwrite newer state." },
      ],
    },
  ],
  outcomes: {
    explain: ["Idempotency and why at-least-once needs it", "Why unique constraints beat check-then-act"],
    implement: ["Processed-events table", "Upserts and version checks", "Idempotency keys for payment APIs"],
    gaps: ["Ordering issues are in 'Event ordering'"],
  },
  exercises: [
    { level: "Implement", prompt: "Make 'UserEmailChanged {userId, newEmail, version}' idempotent and safe against out-of-order delivery.", solution: "`UPDATE users SET email = :newEmail, version = :version WHERE id = :userId AND version < :version`. A duplicate or older event matches 0 rows and is ignored; the newest version wins." },
    { level: "Debug", prompt: "A consumer checks `processedRepo.existsById(eventId)` before applying, yet duplicates still occasionally slip through. Why?", solution: "Two threads or two consumers (e.g. during a rebalance overlap) can both see 'not exists' before either saves. Replace the check with an insert into a table with a unique key in the same transaction as the effect, and treat a conflict as 'already processed'." },
    { level: "Design", prompt: "A refund consumer calls a payment gateway. How do you prevent double refunds on redelivery?", solution: "Send the gateway a deterministic idempotency key (e.g. refund-<refundId>) so a repeated call returns the original result. Also store refund state (REQUESTED → SUCCEEDED) and, on redelivery, check the stored state or query the gateway before calling." },
  ],
  interview: [
    { q: "How do you make a Kafka consumer idempotent?", a: "Use a stable business event id; apply effects with upserts or absolute values where possible; otherwise record the event id in a processed table with a unique key in the same DB transaction as the effect; use version checks for ordering and idempotency keys for external APIs.", bar: "Uses a unique constraint in the same transaction." },
    { q: "Why not use the Kafka offset as the de-duplication key?", a: "Offsets identify a position in one partition of one topic. The same business event can appear at different offsets after producer retries without idempotence, upstream resends, or replays into another topic. A producer-assigned event id is stable." },
    { q: "Is 'increment the counter' idempotent? How do you make it so?", a: "No, each delivery adds again. Make it idempotent by recording the event id with the increment atomically (dedup table), or by storing per-event contributions and computing the sum." },
  ],
  references: [
    { title: "Stripe docs: Idempotent requests", url: "https://docs.stripe.com/api/idempotent_requests" },
    { title: "microservices.io: Idempotent consumer pattern", url: "https://microservices.io/patterns/communication-style/idempotent-consumer.html" },
  ],
};

const RETRIES: DeepDive = {
  id: "kafka-retries",
  title: "Retry mechanisms: blocking retries, retry topics and backoff",
  minutes: 24,
  goal: "Classify failures as transient or permanent, retry transient ones with backoff without blocking the partition forever, and implement non-blocking retry topics in Spring Kafka.",
  prereqs: ["Idempotent consumers", "Consumer groups"],
  sections: [
    {
      heading: "Start here: not every failure deserves a retry",
      blocks: [
        { kind: "prose", md: "When processing a record fails, ask: will trying again help?\n\n- **Transient**: database timeout, 503 from a downstream service, a lock conflict. Retrying later probably works.\n- **Permanent**: malformed JSON, a missing required field, a business rule violation ('order not found' forever). Retrying is pointless and blocks everything behind it.\n\n**Analogy.** Calling a friend: if the line is busy (transient), call back in a few minutes, then a bit later. If the number doesn't exist (permanent), calling again won't help: write it down and deal with it separately." },
      ],
    },
    {
      heading: "Blocking vs non-blocking retries",
      blocks: [
        { kind: "prose", md: "**Blocking retries** retry in place: the consumer keeps retrying the same record with backoff before moving on. Simple, keeps strict order, but the whole partition stalls while it waits. Fine for a few short retries.\n\n**Non-blocking retries** move the failed record to a **retry topic** (e.g. `orders-retry-10s`, `orders-retry-1m`) and continue with the next record. A separate consumer processes the retry topic after the delay, and after the last attempt the record goes to a **dead letter topic**. The partition keeps flowing, at the cost of **per-key ordering** (a retried event may be processed after later events for the same key)." },
        { kind: "trace", caption: "Non-blocking retry flow", steps: [
          "orders: processing record 42 fails with a timeout.",
          "Publish it to orders-retry-0 (delay 10 s) with headers: attempt=1, original topic/partition/offset, exception message. Commit 42 and continue with 43.",
          "Retry consumer reads it after 10 s, fails again, publishes to orders-retry-1 (delay 1 min).",
          "Succeeds on the third attempt, or after the final attempt goes to orders-dlt for investigation.",
        ] },
      ],
    },
    {
      heading: "Spring Kafka implementation",
      blocks: [
        { kind: "code", caption: "Non-blocking retries with @RetryableTopic", code: `@RetryableTopic(
    attempts = "4",                                        // 1 original + 3 retries
    backoff = @Backoff(delay = 10_000, multiplier = 6.0, maxDelay = 600_000),  // 10s, 1m, 6m
    exclude = { ValidationException.class, JsonParseException.class },        // permanent -> DLT now
    dltTopicSuffix = "-dlt")
@KafkaListener(topics = "orders", groupId = "fulfilment")
public void onOrder(OrderPlaced e) {
    fulfilment.reserveStock(e);                           // idempotent
}

@DltHandler
public void onDlt(OrderPlaced e, @Header(KafkaHeaders.EXCEPTION_MESSAGE) String error) {
    alerts.raise("Order " + e.orderId() + " failed permanently: " + error);
}` },
        { kind: "code", caption: "Blocking retries with DefaultErrorHandler", code: `@Bean
DefaultErrorHandler errorHandler(KafkaTemplate<Object, Object> template) {
    var recoverer = new DeadLetterPublishingRecoverer(template);       // -> <topic>-dlt
    var backoff = new ExponentialBackOffWithMaxRetries(3);
    backoff.setInitialInterval(500); backoff.setMultiplier(2.0);       // 0.5s, 1s, 2s
    var handler = new DefaultErrorHandler(recoverer, backoff);
    handler.addNotRetryableExceptions(ValidationException.class);
    return handler;
}` },
        { kind: "callout", tone: "warn", title: "Retry hygiene", md: "Always add jitter and a cap, keep total blocking time well under `max.poll.interval.ms`, and make the handler idempotent because a retried record may have partly succeeded. If a downstream is completely down, retrying every record just floods retry topics: pause the container or use a circuit breaker." },
      ],
    },
  ],
  outcomes: {
    explain: ["Transient vs permanent failures", "Blocking vs non-blocking retries and the ordering trade-off"],
    implement: ["@RetryableTopic with backoff and exclusions", "DefaultErrorHandler with a recoverer"],
    gaps: ["What to do with dead letters is in 'Dead Letter Queues'"],
  },
  exercises: [
    { level: "Understand", prompt: "Why are non-blocking retry topics a bad fit for a topic where per-account event order must be strict?", solution: "A failed event for account A moves to a retry topic while later events for A continue on the main topic, so they may be applied before the earlier one. Use blocking retries (or park the whole key until the failed event succeeds)." },
    { level: "Debug", prompt: "A consumer retries each failed record 10 times with 30-second waits in place. The group keeps rebalancing. Why?", solution: "10 × 30 s = 5 minutes of blocking within one poll, exceeding max.poll.interval.ms (5 min default), so the broker considers the consumer dead and rebalances; the record is redelivered and the cycle repeats. Use fewer, shorter blocking retries and move longer waits to retry topics." },
    { level: "Design", prompt: "Classify these failures as retry or DLT immediately: (a) DB deadlock, (b) JSON missing 'orderId', (c) 429 Too Many Requests, (d) customer account closed.", solution: "(a) Retry, transient. (b) DLT immediately, permanent. (c) Retry with backoff, respecting Retry-After. (d) Business-permanent: DLT or a business-handling path (notify), not blind retries." },
  ],
  interview: [
    { q: "How do you handle failures in a Kafka consumer?", a: "Classify errors; retry transient ones a few times with exponential backoff and jitter (in place for short waits, retry topics for longer ones); send permanent failures and exhausted retries to a dead letter topic with error metadata; alert on DLT volume; keep processing idempotent.", bar: "Separates transient from permanent and mentions DLT." },
    { q: "What's the downside of retry topics?", a: "They break per-key ordering, add topics and consumers to operate, and delayed records may be processed after newer data, so handlers must cope with stale events (version checks)." },
    { q: "Why add jitter to backoff?", a: "Without jitter, many consumers that failed at the same time retry at the same moments, hammering the recovering dependency in synchronised waves. Randomising spreads the load." },
  ],
  references: [
    { title: "Spring for Apache Kafka: Non-blocking retries", url: "https://docs.spring.io/spring-kafka/reference/retrytopic.html" },
    { title: "AWS Builders' Library: Timeouts, retries and backoff with jitter", url: "https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/" },
  ],
};

const DLQ: DeepDive = {
  id: "kafka-dlq",
  title: "Dead letter queues: parking poison messages safely",
  minutes: 20,
  goal: "Use a dead letter topic to stop poison messages from blocking a partition, capture enough metadata to debug them, and build a safe replay process.",
  prereqs: ["Retry mechanisms"],
  sections: [
    {
      heading: "Start here: the poison message",
      blocks: [
        { kind: "prose", md: "A **poison message** is a record that will fail every time: bad format, a bug in the consumer, data that violates an assumption. Because a consumer processes a partition in order, one poison message can block every record behind it forever.\n\nA **dead letter queue (DLQ)** or **dead letter topic (DLT)** is where such records go after retries are exhausted, so the consumer can move on and humans or tools can inspect them later.\n\n**Analogy.** The post office's 'undeliverable mail' desk. A letter with an unreadable address doesn't stop the postman's whole round; it's set aside, someone investigates, and it's re-sent once fixed." },
      ],
    },
    {
      heading: "What to put in a dead letter",
      blocks: [
        { kind: "prose", md: "The original key and value, **unchanged**, plus headers:\n- original topic, partition, offset and timestamp\n- exception class, message and a short stack trace\n- consumer group and application version\n- number of attempts and first/last failure time\n\nSpring's `DeadLetterPublishingRecoverer` adds most of these automatically (`kafka_dlt-original-topic`, `kafka_dlt-exception-message`, …). Keep the same key and, ideally, the same partition number, so per-key order can be reasoned about when replaying." },
        { kind: "callout", tone: "info", title: "Deserialisation failures", md: "If the record can't even be deserialised, the listener never sees it. Use Spring's `ErrorHandlingDeserializer` so the failure becomes a normal exception that the error handler routes to the DLT, instead of an infinite loop on the same offset." },
      ],
    },
    {
      heading: "Operating a DLT",
      blocks: [
        { kind: "prose", md: "- **Alert** on DLT arrivals (rate, not just presence). A sudden spike usually means a deploy introduced a bug or an upstream schema changed.\n- **Inspect** with a small admin UI or CLI that shows the payload and error headers.\n- **Fix the cause** (deploy the bug fix, correct the data), then **replay**: a tool reads from the DLT and republishes to the original topic (or a dedicated replay topic). Consumers must be idempotent.\n- **Retention**: keep the DLT longer than normal topics (e.g. 14–30 days) so nothing expires before someone looks.\n- **Don't** let the DLT become a graveyard nobody checks: assign an owner and track its size as an SLO." },
        { kind: "code", caption: "A minimal replay job", code: `// Republish DLT records whose error matches a fixed bug, back to the original topic
try (var consumer = dltConsumer("orders-dlt", "dlt-replayer")) {
    for (var r : pollUntilEmpty(consumer)) {
        String error = header(r, "kafka_dlt-exception-message");
        if (!error.contains("NullPointerException at PriceCalculator")) continue;
        String originalTopic = header(r, "kafka_dlt-original-topic");
        producer.send(new ProducerRecord<>(originalTopic, r.key(), r.value()));
    }
    producer.flush();
    consumer.commitSync();
}` },
        { kind: "callout", tone: "warn", title: "Ordering on replay", md: "Replayed events arrive after newer events for the same key. If state can be overwritten by stale data, guard writes with version checks, or for strict-order domains park the whole key until its failed event is resolved." },
      ],
    },
  ],
  outcomes: {
    explain: ["Poison messages and why they block partitions", "What metadata a dead letter needs"],
    implement: ["DeadLetterPublishingRecoverer and ErrorHandlingDeserializer", "A replay job"],
    gaps: ["Ordering-sensitive designs are in 'Event ordering'"],
  },
  exercises: [
    { level: "Debug", prompt: "A consumer is stuck: lag grows on one partition and logs repeat the same deserialisation error at the same offset. Fix it.", solution: "It's a poison record the deserializer can't parse, so poll fails before the listener runs and the offset never advances. Configure ErrorHandlingDeserializer delegating to the JSON deserializer, plus a DefaultErrorHandler with DeadLetterPublishingRecoverer so the bad record goes to the DLT and the partition continues." },
    { level: "Design", prompt: "500 records landed in the DLT after a bad deploy that threw NullPointerException. Describe the recovery.", solution: "Roll back or fix the bug and deploy. Confirm with a sample replay. Run a replay job that selects DLT records with that error and republishes them to the original topic. Consumers are idempotent, so partial earlier effects are safe. Watch the DLT and lag, then document the incident." },
    { level: "Understand", prompt: "Why keep the original record unchanged in the DLT rather than a 'cleaned' version?", solution: "So you can debug the real input and replay exactly what failed after fixing the code. Modifying it hides the cause and risks replaying something different from what producers actually sent." },
  ],
  interview: [
    { q: "What is a dead letter queue and why use one?", a: "A separate topic or queue for messages that can't be processed after retries. It stops poison messages blocking the partition, preserves them with error context for debugging, and allows replay after a fix.", bar: "Mentions metadata and replay." },
    { q: "How do you replay messages from a DLQ safely?", a: "Fix the root cause first, replay a sample, then republish matching records to the original or a replay topic. Consumers must be idempotent and tolerate stale order (version checks). Monitor while replaying." },
    { q: "What should trigger an alert on a DLQ?", a: "Any arrival for critical flows, and a rate above baseline for others. Spikes usually indicate a bad deploy or an upstream schema change." },
  ],
  references: [
    { title: "Spring for Apache Kafka: Publishing dead-letter records", url: "https://docs.spring.io/spring-kafka/reference/kafka/annotation-error-handling.html" },
    { title: "Confluent blog: Error handling patterns in Kafka", url: "https://www.confluent.io/blog/error-handling-patterns-in-kafka/" },
  ],
};

export const KAFKA_DIVES_2: DeepDive[] = [SEMANTICS, AT_MOST_LEAST, EXACTLY_ONCE, IDEMPOTENT, RETRIES, DLQ];
