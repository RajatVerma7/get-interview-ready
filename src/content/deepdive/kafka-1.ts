import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   KAFKA (part 1) — Architecture, Topics & partitions, Producers &
                    consumers, Consumer groups, Offsets, Replication
   ════════════════════════════════════════════════════════════════════ */

const ARCH: DeepDive = {
  id: "kafka-architecture",
  title: "Kafka architecture: a distributed, replayable log",
  minutes: 25,
  goal: "Explain what Kafka is (a durable, partitioned, replicated log), name its parts (brokers, topics, partitions, producers, consumers, controller/KRaft), and say when to use it instead of a queue or a database.",
  prereqs: ["Client-server basics", "Why asynchronous communication helps"],
  sections: [
    {
      heading: "Start here: what problem does Kafka solve?",
      blocks: [
        { kind: "prose", md: "When an order is placed, many systems care: payments, inventory, email, analytics, fraud. If the order service calls each one directly, it becomes slow, fragile (one service down breaks checkout) and tightly coupled (every new consumer means changing the order service).\n\n**Kafka** sits in the middle. The order service writes one event, `OrderPlaced`, to Kafka and moves on. Every interested service reads it at its own pace. Kafka keeps the events on disk for days or forever, so a service that was down, or a brand-new one, can catch up by reading from where it left off or from the beginning.\n\n**Analogy.** A newspaper printing press. The newsroom prints each edition once; any number of subscribers read it when they like, and the archive keeps old editions so a new subscriber can read last week's papers. The newsroom doesn't know or care who reads." },
        { kind: "callout", tone: "info", title: "The core idea: a log", md: "A Kafka topic is an **append-only log**: new events go on the end, nothing is edited in place, and each event has a position number (**offset**). Readers keep their own bookmark. Reading doesn't delete anything, which is the big difference from a traditional queue." },
      ],
    },
    {
      heading: "The parts",
      blocks: [
        { kind: "prose", md: "- **Broker**: a Kafka server. A cluster has several (3 is a common minimum).\n- **Topic**: a named stream of events, e.g. `orders`.\n- **Partition**: a topic is split into partitions, each an ordered log stored on a broker. Partitions are the unit of parallelism and ordering.\n- **Replica**: each partition is copied to several brokers; one is the **leader** (handles reads and writes), others are **followers**.\n- **Producer**: an app that writes events.\n- **Consumer / consumer group**: apps that read; a group shares the partitions among its members.\n- **Controller (KRaft)**: manages cluster metadata, leader election and partition assignment. Older Kafka used ZooKeeper for this; since Kafka 4.0 KRaft is the only mode." },
        { kind: "diagram", caption: "Producers append to partitions on brokers; consumer groups read independently", height: 400, uml: {
          classes: [
            { name: "OrderService", stereotype: "producer", members: ["send(OrderPlaced)"] },
            { name: "Broker1", stereotype: "broker", members: ["orders-P0 (leader)", "orders-P1 (follower)"] },
            { name: "Broker2", stereotype: "broker", members: ["orders-P1 (leader)", "orders-P0 (follower)"] },
            { name: "PaymentGroup", stereotype: "consumer group", members: ["2 instances"] },
            { name: "AnalyticsGroup", stereotype: "consumer group", members: ["1 instance"] },
          ],
          relations: [
            ["OrderService", "Broker1", "append"],
            ["OrderService", "Broker2", "append"],
            ["PaymentGroup", "Broker1", "poll"],
            ["AnalyticsGroup", "Broker2", "poll"],
          ],
        } },
      ],
    },
    {
      heading: "Why it's fast and durable",
      blocks: [
        { kind: "prose", md: "- **Sequential disk I/O**: appending to the end of a file and reading it in order is very fast, even on spinning disks.\n- **OS page cache**: Kafka relies on the operating system to cache recent data in memory; most consumers read from RAM.\n- **Zero-copy**: data goes from the page cache to the network socket without passing through the application (`sendfile`).\n- **Batching and compression**: producers send batches of records, compressed (lz4, zstd), so per-message overhead is tiny.\n- **Replication**: each partition is copied to several brokers, so a broker failure loses nothing that was acknowledged with `acks=all`." },
      ],
    },
    {
      heading: "When to use Kafka (and when not)",
      blocks: [
        { kind: "prose", md: "| Use Kafka for | Prefer something else for |\n|---|---|\n| Event streams many services consume | A simple task queue with per-message acks and priorities (RabbitMQ, SQS) |\n| High throughput (100k+ events/s) | Request-response where the caller needs an answer now (HTTP/gRPC) |\n| Replay and reprocessing history | Tiny apps where running a cluster is overkill |\n| Change data capture, log aggregation, stream processing | Querying data by arbitrary fields (that's a database) |" },
      ],
    },
  ],
  outcomes: {
    explain: ["Kafka as a partitioned, replicated log", "Brokers, topics, partitions, replicas, groups", "Why sequential I/O makes it fast"],
    implement: ["Sketch a Kafka-based event flow for an order system"],
    gaps: ["Partition design is in 'Topics and partitions'", "Delivery guarantees are in 'Delivery semantics'"],
  },
  exercises: [
    { level: "Understand", prompt: "How is reading from a Kafka topic different from taking a message off a RabbitMQ queue?", solution: "In Kafka, reading doesn't remove the event: it stays until retention expires, and each consumer group tracks its own offset, so many groups (and replays) can read the same events. In a classic queue, a consumed and acknowledged message is deleted and goes to only one consumer." },
    { level: "Design", prompt: "A new fraud service must analyse the last 7 days of orders, then keep up with new ones. How does Kafka make this easy?", solution: "Set topic retention to at least 7 days. Start the fraud service in a new consumer group with auto.offset.reset=earliest (or seek to a timestamp 7 days ago). It reads the history, then naturally continues with live events, without touching the order service." },
    { level: "Design", prompt: "Give two reasons not to use Kafka for a 'send a password reset email' task.", solution: "It's a simple one-off task where per-message acknowledgement, delays and retries matter more than replay or fan-out; SQS or RabbitMQ handle that more simply. And running a Kafka cluster for a low-volume task is operational overkill if you don't already have one." },
  ],
  interview: [
    { q: "Why is Kafka so fast?", a: "Append-only sequential writes, reads served from the OS page cache, zero-copy transfer to the network, batching and compression on the producer, and parallelism across partitions and brokers.", bar: "Mentions sequential I/O and batching, not just 'it's distributed'." },
    { q: "What does KRaft replace?", a: "ZooKeeper. Kafka now stores cluster metadata in an internal Raft-replicated log managed by controller nodes, which simplifies operations and allows far more partitions. Kafka 4.0 removed ZooKeeper support." },
    { q: "Kafka vs a database: why not just write events to a table?", a: "A table can work at small scale (the outbox pattern does this), but Kafka gives high-throughput fan-out to many independent readers, per-group offsets, replay, retention policies and partitioned parallelism without polling a database." },
  ],
  references: [
    { title: "Apache Kafka documentation: Introduction", url: "https://kafka.apache.org/documentation/#introduction" },
    { title: "Jay Kreps: The Log (what every engineer should know)", url: "https://engineering.linkedin.com/distributed-systems/log-what-every-software-engineer-should-know-about-real-time-datas-unifying" },
  ],
};

const TOPICS: DeepDive = {
  id: "kafka-topics-partitions",
  title: "Topics and partitions: keys, ordering and how many partitions",
  minutes: 24,
  goal: "Choose a message key so related events stay ordered, pick a partition count from throughput needs, and avoid hot partitions and painful repartitioning.",
  prereqs: ["Kafka architecture"],
  sections: [
    {
      heading: "Start here: why split a topic?",
      blocks: [
        { kind: "prose", md: "One log on one disk can only go so fast, and only one consumer could read it in order. So a topic is split into **partitions**: independent ordered logs spread across brokers. More partitions means more parallel producers and consumers.\n\nThe catch: **ordering is guaranteed only within a partition**, not across the whole topic.\n\n**Analogy.** Checkout lanes in a supermarket. More lanes serve more customers at once. Within one lane, people are served in order; across lanes, who finishes first is anyone's guess. If a family must be served together and in order, they all join the same lane." },
      ],
    },
    {
      heading: "Keys decide the partition",
      blocks: [
        { kind: "prose", md: "When a producer sends a record **with a key**, Kafka picks the partition as `hash(key) % numPartitions` (murmur2 by default). Same key → same partition → events for that key are in order.\n\nWithout a key, the producer spreads records across partitions (the 'sticky' partitioner fills a batch for one partition, then moves on), which balances load but gives no ordering between related events." },
        { kind: "trace", caption: "Choosing the key for order events", steps: [
          "Events: OrderPlaced, OrderPaid, OrderShipped for each order.",
          "Key = order_id → all events of one order land in one partition, so consumers see Placed before Paid before Shipped.",
          "Key = customer_id → also orders a customer's events, useful if consumers need per-customer ordering, but a huge B2B customer may create a hot partition.",
          "No key → maximum spread, but a consumer might process Shipped before Paid.",
          "Rule: key by the entity whose events must be processed in order.",
        ] },
      ],
    },
    {
      heading: "How many partitions?",
      blocks: [
        { kind: "prose", md: "- **Throughput**: if one consumer instance handles ~5,000 events/s and you need 50,000/s, you need at least 10 partitions (a group can't use more consumers than partitions).\n- **Headroom**: add room for growth, because **adding partitions later changes `hash(key) % n`** and moves keys to new partitions, breaking per-key ordering during the switch.\n- **Not too many**: each partition costs file handles, memory and metadata; thousands per broker slows recovery. Tens to low hundreds per topic is typical.\n- A practical default: 12 or 24 partitions for a busy topic (divisible by many consumer counts), 3 to 6 for small ones." },
        { kind: "callout", tone: "warn", title: "Hot partitions", md: "If one key has a huge share of traffic (one celebrity, one big tenant), its partition and the consumer that owns it become the bottleneck. Options: a composite key (`tenant#bucket`) when strict per-tenant ordering isn't required, or a dedicated topic for the giant tenant." },
        { kind: "code", caption: "Creating a topic", code: `kafka-topics.sh --bootstrap-server localhost:9092 --create \\
  --topic orders --partitions 12 --replication-factor 3 \\
  --config min.insync.replicas=2 \\
  --config retention.ms=604800000      # 7 days

# Compacted topic: keep only the latest value per key (e.g. current user profile)
kafka-topics.sh --bootstrap-server localhost:9092 --create \\
  --topic user-profiles --partitions 6 --replication-factor 3 \\
  --config cleanup.policy=compact` },
      ],
    },
    {
      heading: "Retention and compaction",
      blocks: [
        { kind: "prose", md: "- **Delete retention**: keep events for a time (`retention.ms`) or size (`retention.bytes`), then delete whole old segments.\n- **Compaction**: keep at least the latest record per key forever; older values for the same key are cleaned up. A record with a null value (a **tombstone**) deletes the key. Great for 'current state' topics, such as a table of user profiles that a new service can rebuild by reading from the start." },
      ],
    },
  ],
  outcomes: {
    explain: ["Ordering only within a partition", "How keys map to partitions", "Delete retention vs compaction"],
    implement: ["Pick keys and partition counts", "Create compacted topics"],
    gaps: ["Ordering edge cases with retries are in 'Event ordering'"],
  },
  exercises: [
    { level: "Design", prompt: "A payments topic needs 30,000 events/s; each consumer instance processes 2,500/s. Events for one payment must be processed in order. Choose a key and partition count.", solution: "Key = payment_id so a payment's events stay in one partition. Need at least 30,000 / 2,500 = 12 partitions for 12 parallel consumers; choose 24 for growth headroom so you don't have to repartition (which would reshuffle keys) soon." },
    { level: "Debug", prompt: "After increasing a topic from 6 to 12 partitions, a consumer occasionally processed 'OrderShipped' before 'OrderPaid' for the same order. Why?", solution: "hash(key) % 12 differs from hash(key) % 6, so new events for an existing order may go to a different partition than its older events. For a while the order's events live in two partitions processed by different consumers, so order is lost. Plan partitions up front or migrate to a new topic carefully." },
    { level: "Understand", prompt: "When would you use a compacted topic instead of time-based retention?", solution: "When the topic represents the latest state per key (user profile, product price, config) and consumers need the full current picture, not history. Compaction keeps the latest record per key indefinitely, so a new consumer can rebuild state from the beginning." },
  ],
  interview: [
    { q: "Does Kafka guarantee ordering?", a: "Only within a partition. To order related events, give them the same key so they hash to the same partition, and process each partition sequentially. There's no global order across partitions.", bar: "Says 'per partition' and ties it to keys." },
    { q: "How do you choose the number of partitions?", a: "From target throughput divided by per-consumer throughput, plus headroom, because increasing partitions later remaps keys. Avoid huge counts because they cost broker resources and slow failover." },
    { q: "What is log compaction?", a: "A cleanup policy that keeps the latest record for each key and removes older ones in the background; a null-valued tombstone deletes a key. It turns a topic into a durable, replayable key-value changelog." },
  ],
  references: [
    { title: "Apache Kafka documentation: Log compaction", url: "https://kafka.apache.org/documentation/#compaction" },
    { title: "Confluent blog: How to choose the number of partitions", url: "https://www.confluent.io/blog/how-choose-number-topics-partitions-kafka-cluster/" },
  ],
};

const PRODCONS: DeepDive = {
  id: "kafka-producers-consumers",
  title: "Producers and consumers: acks, batching, polling and commits",
  minutes: 27,
  goal: "Configure a producer for durability (acks=all, idempotence) and throughput (batching, compression), write a correct consumer poll loop, and understand what each setting trades off.",
  prereqs: ["Topics and partitions"],
  sections: [
    {
      heading: "Start here: the two sides",
      blocks: [
        { kind: "prose", md: "A **producer** turns your objects into bytes (serialisation), picks a partition, batches records, and sends them to the partition leader. A **consumer** repeatedly asks the broker for new records (**polling**), processes them, and records its progress (**commits offsets**).\n\n**Analogy.** A post office. Producers drop letters in a sorting bin that's emptied into a van every few minutes (batching); consumers visit their PO box regularly, take what's there and note which letters they've handled." },
      ],
    },
    {
      heading: "Producer settings that matter",
      blocks: [
        { kind: "prose", md: "| Setting | What it does | Typical |\n|---|---|---|\n| `acks` | How many replicas must have the record before success: `0` (fire and forget), `1` (leader only), `all` (all in-sync replicas) | `all` for anything important |\n| `enable.idempotence` | Broker de-duplicates producer retries using a producer id + sequence number | `true` (default since Kafka 3.0) |\n| `retries`, `delivery.timeout.ms` | Retry transient errors until the overall deadline | defaults are good; set the timeout (e.g. 2 min) |\n| `linger.ms`, `batch.size` | Wait a few ms to fill bigger batches | 5–20 ms, 64 KB+ for throughput |\n| `compression.type` | Compress batches | `lz4` or `zstd` |\n| `max.in.flight.requests.per.connection` | Parallel unacked requests | ≤ 5 keeps ordering with idempotence |" },
        { kind: "code", caption: "Spring Kafka producer", code: `spring:
  kafka:
    bootstrap-servers: kafka:9092
    producer:
      acks: all
      key-serializer: org.apache.kafka.common.serialization.StringSerializer
      value-serializer: org.springframework.kafka.support.serializer.JsonSerializer
      compression-type: zstd
      properties:
        enable.idempotence: true
        linger.ms: 10
        delivery.timeout.ms: 120000

// Sending, keyed by order id so an order's events stay ordered
kafkaTemplate.send("orders", order.id(), new OrderPlaced(order.id(), order.total()))
    .whenComplete((result, ex) -> {
        if (ex != null) log.error("Publish failed for {}", order.id(), ex);  // alert / outbox retry
    });` },
        { kind: "callout", tone: "warn", title: "send() is asynchronous", md: "`send()` returns immediately and the record sits in a buffer. If the app crashes before the batch is sent, it's lost. For must-not-lose events, use the outbox pattern, or at least check the future and flush on shutdown." },
      ],
    },
    {
      heading: "The consumer poll loop",
      blocks: [
        { kind: "code", caption: "Plain Java consumer with manual commits", code: `Properties p = new Properties();
p.put("bootstrap.servers", "kafka:9092");
p.put("group.id", "payment-service");
p.put("enable.auto.commit", "false");          // commit only after processing
p.put("auto.offset.reset", "earliest");        // where a NEW group starts
p.put("max.poll.records", "200");
p.put("key.deserializer", StringDeserializer.class.getName());
p.put("value.deserializer", StringDeserializer.class.getName());

try (var consumer = new KafkaConsumer<String, String>(p)) {
    consumer.subscribe(List.of("orders"));
    while (running) {
        ConsumerRecords<String, String> records = consumer.poll(Duration.ofMillis(500));
        for (var r : records) {
            handle(r);                         // must be idempotent: may run again after a crash
        }
        consumer.commitSync();                 // records up to here are done
    }
}` },
        { kind: "prose", md: "**Rules of the loop:**\n- `poll()` must be called at least every `max.poll.interval.ms` (default 5 min), or the consumer is considered dead and its partitions are reassigned. Slow processing → reduce `max.poll.records` or hand work to a bounded worker pool carefully.\n- A `KafkaConsumer` is **not thread-safe**: one thread per consumer instance.\n- Commit **after** processing for at-least-once; before processing gives at-most-once.\n\nIn Spring, `@KafkaListener` runs this loop for you; set `ack-mode: record` or `batch` and `concurrency` up to the partition count." },
      ],
    },
  ],
  outcomes: {
    explain: ["acks 0/1/all", "Why batching and compression raise throughput", "The poll loop and max.poll.interval.ms"],
    implement: ["Durable idempotent producer config", "Manual-commit consumer loop", "Spring @KafkaListener settings"],
    gaps: ["Offsets in depth are in 'Offsets'", "Guarantees are in 'Delivery semantics'"],
  },
  exercises: [
    { level: "Understand", prompt: "With acks=1, how can an acknowledged message be lost?", solution: "The leader writes the record and acks before followers copy it. If the leader then crashes and a follower that didn't have the record becomes leader, the record is gone. acks=all with min.insync.replicas=2 prevents this." },
    { level: "Debug", prompt: "A consumer keeps getting kicked out of its group with 'member has been removed... max.poll.interval.ms exceeded', and the same records are processed again and again. Why and how to fix?", solution: "Processing one poll's batch takes longer than max.poll.interval.ms (e.g. 500 records × slow HTTP call). The group rebalances, the uncommitted batch is redelivered, and the cycle repeats. Fix: lower max.poll.records, speed up processing, or raise max.poll.interval.ms; make processing idempotent." },
    { level: "Optimize", prompt: "A producer sends 50,000 small JSON events/s and the brokers' network is saturated. What do you tune?", solution: "Enable compression (zstd or lz4), increase linger.ms (10–20 ms) and batch.size so batches are bigger and compress better, and consider a more compact format (Avro/Protobuf) instead of verbose JSON." },
  ],
  interview: [
    { q: "What does acks=all actually guarantee?", a: "The leader responds only after all in-sync replicas have the record. Combined with min.insync.replicas=2 on a replication factor of 3, an acknowledged write survives the loss of any single broker. If fewer than min ISR are available, the producer gets an error instead of silently weaker durability.", bar: "Mentions min.insync.replicas." },
    { q: "What does the idempotent producer prevent?", a: "Duplicates caused by producer retries: if a send succeeded but the ack was lost, the retry carries the same producer id and sequence number, and the broker discards the duplicate. It also preserves order with up to 5 in-flight requests. It doesn't de-duplicate across app restarts or business-level resends." },
    { q: "Why is KafkaConsumer not shared across threads?", a: "It isn't thread-safe and its poll loop also drives group heartbeats and rebalances. Scale with more consumer instances (up to the partition count) or with a careful worker pool that tracks per-partition completion before committing." },
  ],
  references: [
    { title: "Apache Kafka documentation: Producer configs", url: "https://kafka.apache.org/documentation/#producerconfigs" },
    { title: "Spring for Apache Kafka reference", url: "https://docs.spring.io/spring-kafka/reference/" },
  ],
};

const GROUPS: DeepDive = {
  id: "kafka-consumer-groups",
  title: "Consumer groups: scaling reads and surviving rebalances",
  minutes: 22,
  goal: "Explain how a consumer group splits partitions among its members, what triggers a rebalance and why it pauses processing, and use cooperative rebalancing and static membership to reduce the pain.",
  prereqs: ["Producers and consumers"],
  sections: [
    {
      heading: "Start here: one group, shared work",
      blocks: [
        { kind: "prose", md: "All consumers with the same `group.id` form a **consumer group**. Kafka assigns each partition to **exactly one** member of the group, so the group processes the topic in parallel without two members handling the same partition.\n\nDifferent groups are independent: the payment group and the analytics group each get every event.\n\n**Analogy.** A team of cashiers (group) sharing checkout lanes (partitions): each lane has one cashier. A second team in another shop (another group) serves its own copy of the same customers." },
        { kind: "trace", caption: "Scaling a group on a 6-partition topic", steps: [
          "1 consumer: it owns all 6 partitions.",
          "2 consumers: 3 partitions each.",
          "3 consumers: 2 each.",
          "6 consumers: 1 each, the maximum useful parallelism.",
          "8 consumers: 6 busy, 2 idle. Extra consumers beyond the partition count do nothing (but can be hot standbys).",
        ] },
      ],
    },
    {
      heading: "Rebalances",
      blocks: [
        { kind: "prose", md: "A **rebalance** reassigns partitions when the group changes: a consumer joins, leaves, crashes (missed heartbeats within `session.timeout.ms`), or is too slow (no poll within `max.poll.interval.ms`), or when partitions are added.\n\nWith the older **eager** protocol, every member stops, gives up all partitions, and waits for the new assignment: a stop-the-world pause. During a rolling deploy of 10 pods this can happen 20 times.\n\n**Improvements:**\n- **Cooperative (incremental) rebalancing**: `CooperativeStickyAssignor` moves only the partitions that need to move; others keep processing.\n- **Static membership**: set `group.instance.id` per pod (e.g. the pod name). A restart within the session timeout doesn't trigger a rebalance at all.\n- **The new consumer group protocol** (KIP-848, `group.protocol=consumer`, generally available in Kafka 4.0) moves assignment to the broker and makes rebalances incremental and much faster." },
        { kind: "callout", tone: "warn", title: "Commit before you lose a partition", md: "When partitions are revoked, commit the offsets of what you've finished (Spring does this for you in most ack modes; with the plain client use a `ConsumerRebalanceListener.onPartitionsRevoked`). Otherwise the next owner reprocesses work you already did." },
      ],
    },
    {
      heading: "Lag: is the group keeping up?",
      blocks: [
        { kind: "prose", md: "**Consumer lag** = latest offset in the partition − the group's committed offset. Growing lag means consumers are slower than producers.\n\n- Check with `kafka-consumer-groups.sh --describe --group payment-service` or metrics (Burrow, Prometheus exporters).\n- Fixes: add consumers (up to the partition count), speed up processing (batching DB writes, fewer remote calls), or add partitions (with the key-remapping caveat).\n- Alert on lag growing over time or on 'time lag' (age of the oldest unprocessed event), not on a fixed number." },
        { kind: "code", caption: "Spring: one listener, 6 threads, cooperative assignor", code: `spring:
  kafka:
    consumer:
      group-id: payment-service
      enable-auto-commit: false
      properties:
        partition.assignment.strategy: org.apache.kafka.clients.consumer.CooperativeStickyAssignor
        group.instance.id: \${HOSTNAME}      # static membership per pod
    listener:
      ack-mode: record
      concurrency: 6                         # <= partitions across all pods` },
      ],
    },
  ],
  outcomes: {
    explain: ["One partition per group member", "What triggers a rebalance and why it pauses work", "Consumer lag"],
    implement: ["Cooperative assignor and static membership", "Lag monitoring"],
    gaps: ["Commit strategies are in 'Offsets'"],
  },
  exercises: [
    { level: "Understand", prompt: "A topic has 4 partitions. You run 6 instances of a consumer in one group. How many are busy? What changes if you put 3 of them in a different group?", solution: "One group of 6: only 4 are busy, 2 idle. Two groups of 3: each group independently reads all 4 partitions; within each group one member gets 2 partitions and the others 1 each, and both groups see every event." },
    { level: "Debug", prompt: "Every deploy causes a 2-minute spike in consumer lag. Pods restart one at a time. Explain and give two fixes.", solution: "Each pod stopping and starting triggers rebalances; with eager rebalancing all consumers pause each time. Use static membership (group.instance.id) so a quick restart doesn't rebalance, and the cooperative sticky assignor (or the new consumer protocol) so only moved partitions pause." },
    { level: "Design", prompt: "Lag on an email-sending consumer grows every evening peak and recovers overnight. The topic has 12 partitions and you run 4 pods with concurrency 1. What do you do?", solution: "Increase parallelism up to 12 consumers (e.g. 4 pods × concurrency 3), check per-message work (batch template rendering, connection pooling to the email provider), and autoscale on lag. Only add partitions if 12 consumers still can't keep up." },
  ],
  interview: [
    { q: "What happens if there are more consumers than partitions?", a: "The extras get no partitions and sit idle (useful only as standbys). Parallelism within a group is capped by the partition count.", bar: "States the cap clearly." },
    { q: "What causes rebalances, and how do you reduce their impact?", a: "Members joining, leaving, crashing (session timeout) or being slow (max.poll.interval), and partition changes. Reduce impact with cooperative sticky assignment, static membership, keeping processing within poll intervals, and the KIP-848 consumer protocol." },
    { q: "How do you monitor whether consumers are keeping up?", a: "Track consumer lag per partition (log end offset minus committed offset) and the age of the oldest unprocessed message, alert on sustained growth, and autoscale consumers within the partition limit." },
  ],
  references: [
    { title: "Apache Kafka documentation: Consumer configs", url: "https://kafka.apache.org/documentation/#consumerconfigs" },
    { title: "KIP-848: The next generation of the consumer rebalance protocol", url: "https://cwiki.apache.org/confluence/display/KAFKA/KIP-848%3A+The+Next+Generation+of+the+Consumer+Rebalance+Protocol" },
  ],
};

const OFFSETS: DeepDive = {
  id: "kafka-offsets",
  title: "Offsets: the bookmark that decides duplicates and losses",
  minutes: 20,
  goal: "Understand committed offsets, auto vs manual commit, auto.offset.reset, and how to rewind or skip safely with offset resets.",
  prereqs: ["Consumer groups"],
  sections: [
    {
      heading: "Start here: a bookmark per partition",
      blocks: [
        { kind: "prose", md: "Every record in a partition has an **offset**: 0, 1, 2… A consumer group stores, per partition, the **committed offset**: the position of the *next* record it should read. Kafka keeps these in an internal topic, `__consumer_offsets`.\n\nIf a consumer restarts, or its partition moves to another member, reading resumes from the committed offset. So **when** you commit decides what happens after a crash.\n\n**Analogy.** A bookmark in a novel. Move the bookmark before reading a chapter and fall asleep: you'll skip that chapter tomorrow (lost). Move it after reading: if you fall asleep mid-chapter, you'll re-read part of it (duplicate). Re-reading is usually the safer mistake." },
        { kind: "trace", caption: "Commit timing after a crash", steps: [
          "Committed offset = 100. The consumer polls records 100–149.",
          "It processes 100–129, then crashes.",
          "Commit-after-processing (at-least-once): nothing beyond 100 was committed, so the new owner starts at 100 and reprocesses 100–129. Duplicates, no loss.",
          "Commit-before-processing (at-most-once): 150 was committed first, so 130–149 are never processed. Loss, no duplicates.",
        ] },
      ],
    },
    {
      heading: "Auto commit vs manual commit",
      blocks: [
        { kind: "prose", md: "- **Auto commit** (`enable.auto.commit=true`, every 5 s by default) commits the offsets returned by the last `poll()` during a later poll. In a simple synchronous loop that's effectively at-least-once, but if you hand records to other threads, it can commit records that aren't processed yet, so a crash loses them.\n- **Manual commit**: `commitSync()` after processing (simple, blocks briefly) or `commitAsync()` (faster; use a final `commitSync()` on shutdown). You can commit specific offsets per partition: `offset of last processed + 1`.\n- In Spring Kafka, use `AckMode.RECORD`/`BATCH` (container commits after the listener returns) or `MANUAL` with `Acknowledgment.acknowledge()`." },
        { kind: "callout", tone: "info", title: "auto.offset.reset", md: "Applies only when the group has **no committed offset** (a new group, or offsets expired after `offsets.retention.minutes`, 7 days by default). `earliest` reads from the start of retained data, `latest` only new events, `none` throws. New groups for important processing usually want `earliest`." },
      ],
    },
    {
      heading: "Rewinding and skipping",
      blocks: [
        { kind: "code", caption: "Resetting a group's offsets (group must be stopped)", code: `# Reprocess the last 2 hours after fixing a bug
kafka-consumer-groups.sh --bootstrap-server kafka:9092 --group invoice-service \\
  --topic invoices --reset-offsets --to-datetime 2026-12-22T08:00:00.000 --execute

# Skip one poison record at partition 3, offset 81723
kafka-consumer-groups.sh --bootstrap-server kafka:9092 --group invoice-service \\
  --topic invoices:3 --reset-offsets --to-offset 81724 --execute

# Dry run first: omit --execute (or use --dry-run) to see the planned offsets` },
        { kind: "callout", tone: "warn", title: "Replays need idempotent consumers", md: "Rewinding is one of Kafka's superpowers, but it only works safely if processing the same record twice is harmless. Design consumers with that in mind from day one (see 'Idempotent consumers')." },
      ],
    },
  ],
  outcomes: {
    explain: ["Committed offset = next record to read", "How commit timing causes loss or duplicates", "auto.offset.reset"],
    implement: ["Manual commits in plain Java and Spring", "Offset resets by time or offset"],
    gaps: ["Guarantees overall are in 'Delivery semantics'"],
  },
  exercises: [
    { level: "Debug", prompt: "A team uses auto commit and processes records on a thread pool. After a crash, some orders were never processed. Why?", solution: "The poll loop keeps polling while workers are still busy; auto commit commits the offsets of records already returned by poll, including ones still queued in the pool. After a crash those records are past the committed offset and are skipped. Commit manually per partition only after workers finish." },
    { level: "Implement", prompt: "Write the commit for 'processed up to and including offset 4521 on partition 2 of topic orders'.", solution: "`consumer.commitSync(Map.of(new TopicPartition(\"orders\", 2), new OffsetAndMetadata(4522)));`. The committed offset is the next one to read, so it's last processed + 1." },
    { level: "Understand", prompt: "A consumer group was shut down for 10 days and restarted with auto.offset.reset=latest. What happened to the events from those 10 days?", solution: "Committed offsets expire after offsets.retention.minutes (7 days by default) once the group is empty, so the group had no offsets and 'latest' made it skip straight to new events. The 10 days were never processed (if still retained, you can reset to a timestamp to recover)." },
  ],
  interview: [
    { q: "When should a consumer commit offsets?", a: "After the records' effects are durable (DB write committed, downstream call done) for at-least-once, combined with idempotent processing. Committing before processing risks losing records on a crash.", bar: "Links commit timing to loss vs duplicates." },
    { q: "What does auto.offset.reset do?", a: "It decides where to start when the group has no valid committed offset: earliest, latest or error. It doesn't apply when committed offsets exist." },
    { q: "How would you reprocess the last day of events after fixing a bug?", a: "Stop the consumer group, reset its offsets to a timestamp with kafka-consumer-groups --reset-offsets --to-datetime (dry run first), restart, and rely on idempotent processing so already-correct results aren't duplicated. Alternatively use a new group id for a side-by-side reprocess." },
  ],
  references: [
    { title: "Apache Kafka documentation: Consumer position and offsets", url: "https://kafka.apache.org/documentation/#design_consumerposition" },
  ],
};

const REPLICATION: DeepDive = {
  id: "kafka-replication",
  title: "Kafka replication: leaders, ISR and not losing data",
  minutes: 22,
  goal: "Explain leader/follower replication, the in-sync replica set, high watermark, and how replication factor, min.insync.replicas and acks combine to define durability and availability.",
  prereqs: ["Kafka architecture", "Producers and consumers"],
  sections: [
    {
      heading: "Start here: copies on several brokers",
      blocks: [
        { kind: "prose", md: "Each partition has a **replication factor** (usually 3): one **leader** replica on one broker and **followers** on others. Producers and (by default) consumers talk to the leader; followers continuously fetch from it.\n\n**Analogy.** A head chef (leader) writes each order on the ticket rail; two sous-chefs (followers) copy every ticket into their own notebooks. If the head chef leaves, a sous-chef with a complete notebook takes over. One who stopped copying an hour ago must not." },
      ],
    },
    {
      heading: "ISR and the high watermark",
      blocks: [
        { kind: "prose", md: "- **ISR (in-sync replicas)**: the leader plus followers that have caught up recently (within `replica.lag.time.max.ms`, 30 s by default). A slow or dead follower drops out of the ISR and rejoins after catching up.\n- **High watermark**: the highest offset copied to **all** ISR members. Consumers only see records up to the high watermark, so they never read something that could disappear in a failover.\n- **Leader election**: when a leader dies, the controller picks a new leader from the ISR. With `unclean.leader.election.enable=false` (the default), an out-of-sync replica is never elected, which favours no-data-loss over availability." },
        { kind: "trace", caption: "RF=3, min.insync.replicas=2, acks=all", steps: [
          "All three replicas in sync: writes succeed after all 3 have the record.",
          "Broker C dies: ISR = {A, B}. 2 ≥ min ISR, so writes still succeed (after A and B have them).",
          "Broker B also dies: ISR = {A}. 1 < 2, so producers with acks=all get NotEnoughReplicas errors. Writes stop rather than risk data living on only one disk.",
          "Reads of already-committed data continue from A.",
          "This is the standard production setting: survives one broker loss with no data loss and no downtime.",
        ] },
      ],
    },
    {
      heading: "Choosing settings",
      blocks: [
        { kind: "prose", md: "| Goal | Settings |\n|---|---|\n| Don't lose acknowledged data, tolerate 1 broker down | RF=3, min.insync.replicas=2, acks=all, unclean election off |\n| Maximum availability, can lose some data (metrics, logs) | RF=3 or 2, acks=1, maybe unclean election on |\n| Survive a whole availability zone | Spread replicas across 3 AZs with rack awareness (`broker.rack`) |\n| Read from a nearby replica | `replica.selector.class` rack-aware + consumer `client.rack` (follower fetching) |" },
        { kind: "callout", tone: "warn", title: "Replication isn't backup", md: "A bad producer that writes garbage, or a mistaken topic deletion, is replicated faithfully. For disaster recovery use cross-cluster replication (MirrorMaker 2, Cluster Linking) and, for critical data, sink to durable storage like S3." },
      ],
    },
  ],
  outcomes: {
    explain: ["Leader/follower replication", "ISR and high watermark", "How RF, min ISR and acks combine"],
    implement: ["Durable topic and producer settings", "Rack-aware replica placement"],
    gaps: ["Cross-region replication strategies are in 'Multi-region' (reliability)"],
  },
  exercises: [
    { level: "Understand", prompt: "With RF=3 and min.insync.replicas=3, what happens when one broker is down for maintenance?", solution: "Only 2 replicas are in sync, fewer than 3, so acks=all producers fail until the broker returns. min ISR = RF means zero tolerance for a down broker; RF=3 with min ISR=2 is the usual balance." },
    { level: "Debug", prompt: "A follower keeps dropping out of the ISR during peak hours. What could cause it and why does it matter?", solution: "The follower can't fetch fast enough: overloaded broker, slow disk, network saturation, or GC pauses. While it's out, the partition has less redundancy, and if ISR shrinks below min.insync.replicas, acks=all writes fail. Investigate broker load, rebalance partitions, or add capacity." },
    { level: "Design", prompt: "Design Kafka durability for a payments event stream in one region with three availability zones.", solution: "Brokers spread across the 3 AZs with broker.rack set; topics with RF=3 so each partition has a replica per AZ; min.insync.replicas=2; producers with acks=all and idempotence; unclean leader election disabled. This survives an AZ outage without losing acknowledged events. Add MirrorMaker 2 to another region for DR." },
  ],
  interview: [
    { q: "What is the ISR?", a: "The set of replicas (leader included) that are fully caught up with the leader within a time threshold. Only ISR members count for acks=all and only they can be elected leader with unclean election disabled.", bar: "Connects ISR to acks and elections." },
    { q: "What's the high watermark?", a: "The offset up to which all in-sync replicas have the data. Consumers can read only up to it, so they never see records that might be lost if the leader fails before followers copy them." },
    { q: "What is unclean leader election?", a: "Allowing an out-of-sync replica to become leader when no ISR member is available. It restores availability faster but loses the records the old leader had that this replica didn't. It's off by default." },
  ],
  references: [
    { title: "Apache Kafka documentation: Replication", url: "https://kafka.apache.org/documentation/#replication" },
  ],
};

export const KAFKA_DIVES_1: DeepDive[] = [ARCH, TOPICS, PRODCONS, GROUPS, OFFSETS, REPLICATION];
