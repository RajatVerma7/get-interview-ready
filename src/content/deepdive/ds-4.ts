import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   DISTRIBUTED SYSTEMS (part 4) — Failures & correctness
   Idempotency, fault tolerance, split brain, network partitions
   ════════════════════════════════════════════════════════════════════ */

const IDEMPOTENCY: DeepDive = {
  id: "ds-idempotency",
  title: "Idempotency: making retries safe",
  minutes: 22,
  goal: "Design idempotent APIs and consumers with idempotency keys, stored responses and state-machine transitions, and handle concurrent duplicates, key scope and expiry.",
  prereqs: ["Retries with backoff"],
  sections: [
    {
      heading: "Start here: the lift button",
      blocks: [
        { kind: "prose", md: "Pressing a lift's call button five times calls it once. That's **idempotent**: doing it many times has the same effect as once.\n\nIn distributed systems, you can't tell whether a request that timed out was processed. The only safe response is to **retry**, which means every operation that might be retried must be idempotent. Otherwise: double charges, duplicate orders, two welcome emails.\n\n- Naturally idempotent: `GET`, `PUT /users/7 {name}`, `DELETE /carts/9`, `SET x = 5`.\n- Not idempotent: `POST /payments`, `x = x + 1`, 'send email', 'append to list'." },
      ],
    },
    {
      heading: "Idempotency keys for APIs",
      blocks: [
        { kind: "trace", caption: "POST /payments with Idempotency-Key", steps: [
          "Client generates a key (UUID) per logical operation and sends Idempotency-Key: 8f1c… with the request.",
          "Server inserts (key, client_id, request_hash, status=IN_PROGRESS) with a unique constraint. Insert succeeds → first time: process.",
          "On completion, store the response (status code + body) with the key in the same transaction as the business change.",
          "Client times out and retries with the same key: insert conflicts → server returns the stored response. No second charge.",
          "Same key with a different request body → 422 error (misuse).",
          "Concurrent duplicate while IN_PROGRESS → return 409 'try again later' (or wait), never process twice.",
        ] },
        { kind: "code", caption: "Spring: idempotent payment endpoint", code: `@Transactional
public PaymentResponse pay(String key, String clientId, PaymentRequest req) {
  String hash = sha256(req);
  int inserted = jdbc.update("""
      INSERT INTO idempotency_keys (key, client_id, request_hash, status, created_at)
      VALUES (?, ?, ?, 'IN_PROGRESS', now()) ON CONFLICT (client_id, key) DO NOTHING""",
      key, clientId, hash);
  if (inserted == 0) {
    var existing = repo.find(clientId, key);
    if (!existing.requestHash().equals(hash)) throw new UnprocessableEntity("key reused");
    if (existing.status().equals("IN_PROGRESS")) throw new Conflict("still processing");
    return existing.response();                        // replay the original result
  }
  PaymentResponse resp = gateway.charge(req, key);   // pass the key downstream too
  repo.complete(clientId, key, resp);
  return resp;
}` },
      ],
    },
    {
      heading: "Idempotent consumers and state transitions",
      blocks: [
        { kind: "prose", md: "- **Dedupe table**: store processed message ids (`INSERT ... ON CONFLICT DO NOTHING`) in the same transaction as the side effect.\n- **State machine guards**: `UPDATE orders SET status='PAID' WHERE id=? AND status='PENDING'`. A repeat affects 0 rows and is ignored.\n- **Upserts with versions**: apply an update only if its version is newer than the stored one.\n- **Natural keys**: unique constraint on (orderId, lineNo) makes duplicate inserts harmless.\n- **External side effects** (emails, third-party calls): record 'sent' before/after with a key and pass idempotency keys to providers (Stripe, Razorpay support them).\n\n**Scope and expiry**: scope keys per client/account, keep them at least as long as clients may retry (e.g. 24 hours to 7 days), then purge." },
        { kind: "callout", tone: "warn", title: "Exactly-once is really idempotent at-least-once", md: "Networks deliver at least once if you retry. 'Exactly-once' end-to-end comes from at-least-once delivery plus idempotent processing." },
      ],
    },
  ],
  outcomes: { explain: ["Why retries require idempotency", "Idempotency keys with stored responses", "Concurrent duplicates"], implement: ["Idempotent POST /payments", "Dedupe tables and guarded state transitions"], gaps: ["Kafka-specific idempotent consumers: Kafka lessons"] },
  exercises: [
    { level: "Design", prompt: "Design idempotent POST /payments.", solution: "Client sends an Idempotency-Key. Server stores key + client + request hash with a unique constraint and status; first request processes and stores the response atomically with the payment record; duplicates return the stored response; mismatched body returns 422; in-progress duplicates return 409; keys expire after a retention window; the key is forwarded to the payment provider." },
    { level: "Understand", prompt: "What happens if two requests with the same key arrive concurrently?", solution: "Both try to insert the key; the unique constraint lets only one succeed. The other sees the IN_PROGRESS row and returns 409 (or waits and then returns the stored result). Without the constraint, both might charge." },
    { level: "Refactor", prompt: "A consumer does 'balance = balance + amount' per Kafka message. Make it idempotent.", solution: "Record the message's transaction id in a processed_transactions table with a unique key in the same DB transaction as the balance update; if the insert conflicts, skip. Or model balances as ledger entries keyed by transaction id and compute the sum." },
  ],
  interview: [
    { q: "What is idempotency and why does it matter?", a: "An operation that has the same effect whether performed once or many times. Since timeouts make outcomes unknown, clients and brokers retry; idempotency makes those retries safe from duplicates.", bar: "Gives an idempotency-key design." },
    { q: "Is PUT idempotent? Is POST?", a: "PUT replaces a resource with the given state, so repeating it is idempotent; POST typically creates or triggers actions and isn't, unless you add idempotency keys." },
    { q: "How long should you keep idempotency keys?", a: "At least as long as any client or system might retry the operation (often 24h–7 days), scoped per client, then purge to bound storage." },
  ],
  references: [
    { title: "Stripe docs: Idempotent requests", url: "https://docs.stripe.com/api/idempotent_requests" },
    { title: "Brandur Leach: Implementing Stripe-like idempotency keys in Postgres", url: "https://brandur.org/idempotency-keys" },
  ],
};

const FAULT_TOLERANCE: DeepDive = {
  id: "ds-fault-tolerance",
  title: "Fault tolerance: designing for things that will break",
  minutes: 22,
  goal: "Classify failure modes (crash-stop, crash-recovery, omission, Byzantine, gray failures), apply redundancy, isolation, timeouts and retries systematically, and verify assumptions with chaos engineering.",
  prereqs: ["Circuit breakers", "Retries", "Timeouts"],
  sections: [
    {
      heading: "Start here: faults vs failures",
      blocks: [
        { kind: "prose", md: "A **fault** is one component misbehaving (a disk dies, a node crashes, a dependency slows). A **failure** is the whole system not delivering its service to users. Fault tolerance means faults happen but failures don't.\n\nAt scale, faults are constant: with 10,000 disks, several die every day. You don't prevent faults; you contain them.\n\n**Analogy.** An aircraft has multiple engines, hydraulic systems and pilots. Any single one can fail and the plane still lands." },
      ],
    },
    {
      heading: "Failure modes",
      blocks: [
        { kind: "prose", md: "| Mode | What happens | Example |\n|---|---|---|\n| **Crash-stop** | Node stops and never returns | Hardware dies |\n| **Crash-recovery** | Node stops, restarts with durable state (memory lost) | Pod OOMKilled and restarted |\n| **Omission** | Messages lost | Dropped packets, full queues |\n| **Timing / performance** | Responds, but too slowly | GC pauses, noisy neighbours |\n| **Byzantine** | Arbitrary or malicious behaviour | Corrupted data, compromised node |\n| **Gray failure** | Partially failing; health checks pass but users suffer | NIC dropping 5% of packets, one disk slow, a single bad host in a pool |\n\nGray failures are the most common cause of big incidents: the system's own detectors think everything is fine. Detect them with user-facing metrics (per-host error rates and latency), outlier detection, and differential observability (compare what clients see with what servers report)." },
        { kind: "trace", caption: "Failure modes of a Kafka consumer and how each is handled", steps: [
          "Consumer crashes mid-batch → group rebalances, another consumer resumes from last committed offset; idempotent processing handles re-processing.",
          "Poison message throws forever → bounded retries then dead-letter topic; alert.",
          "Downstream DB slow → timeouts, circuit breaker, pause partitions (backpressure) rather than piling up.",
          "Consumer too slow → lag alerts; scale consumers up to partition count; optimise batch processing.",
          "Rebalance storms due to long processing → tune max.poll.interval.ms, smaller batches, cooperative rebalancing.",
          "Broker failure → replication factor 3 with min.insync.replicas 2; clients reconnect to new leaders.",
        ] },
      ],
    },
    {
      heading: "The toolkit",
      blocks: [
        { kind: "prose", md: "- **Redundancy**: N+1 or N+2 instances across zones; replicated storage; no single points of failure (including DNS, load balancers, secrets stores).\n- **Isolation**: bulkheads, cell-based architecture (independent copies serving subsets of users), separate critical and non-critical paths.\n- **Detection**: health checks (liveness vs readiness), heartbeats, SLO alerts, outlier ejection.\n- **Recovery**: automatic restarts, failover, retries with backoff and jitter, idempotency, replaying from logs.\n- **Containment**: timeouts everywhere, circuit breakers, rate limiting, load shedding, graceful degradation.\n- **Verification**: chaos engineering (kill instances, inject latency, drop packets with toxiproxy/AWS FIS/Chaos Mesh) in staging and carefully in production; game days; failure-mode reviews (FMEA) in design docs.\n- **Blast radius control**: progressive rollouts, feature flags, per-cell deployments." },
        { kind: "callout", tone: "info", title: "Cell-based architecture", md: "Split the system into identical, independent cells (each with its own app servers and database) serving a subset of customers. A bad deploy or overloaded database hurts one cell (say 5% of customers), not everyone. Used by AWS, Slack, DoorDash." },
      ],
    },
  ],
  outcomes: { explain: ["Fault vs failure", "Failure modes including gray failures", "Redundancy, isolation, detection, recovery"], implement: ["Failure-mode table for a component", "Chaos experiment plan"], gaps: ["Split brain and partitions: next lessons"] },
  exercises: [
    { level: "Understand", prompt: "What is a gray failure? Give an example and how to detect it.", solution: "A partial failure that the system's own health checks don't catch, e.g. one host with a flaky NIC dropping 3% of packets while /health still returns 200. Detect with per-host user-facing error and latency metrics and outlier detection that ejects bad hosts." },
    { level: "Design", prompt: "Write a chaos experiment for an order service that depends on payment.", solution: "Hypothesis: if payment latency rises to 5 s, checkout error rate stays under 2% and other endpoints are unaffected. Inject 5 s latency on payment calls for 10% of traffic in staging using toxiproxy; observe circuit breaker opening, fallback (order queued as PENDING), thread pools not exhausted; abort if SLO burn exceeds threshold; record findings." },
    { level: "Design", prompt: "List single points of failure in a typical 'two app servers + one Postgres' setup.", solution: "The single Postgres primary (no replica/failover), the load balancer if not managed/redundant, a single AZ, DNS provider, the secrets/config store, a single NAT gateway, and any cron job running on one instance." },
  ],
  interview: [
    { q: "How do you make a system fault tolerant?", a: "Assume components fail: redundancy across zones, replication, timeouts, retries with idempotency, circuit breakers and bulkheads for isolation, health checks and failover, graceful degradation, and chaos testing to verify.", bar: "Mentions isolation and verification." },
    { q: "Crash-stop vs crash-recovery?", a: "Crash-stop nodes never come back; crash-recovery nodes restart with durable state but lose memory, so protocols must handle nodes rejoining with stale state." },
    { q: "What is chaos engineering?", a: "Deliberately injecting failures (instance kills, latency, partitions) under controlled conditions to test that the system behaves as expected and to find weaknesses before real incidents do." },
  ],
  references: [
    { title: "Principles of Chaos Engineering", url: "https://principlesofchaos.org/" },
    { title: "Microsoft Research: Gray Failure", url: "https://www.microsoft.com/en-us/research/publication/gray-failure-achilles-heel-cloud-scale-systems/" },
  ],
};

const SPLIT_BRAIN: DeepDive = {
  id: "ds-split-brain",
  title: "Split brain: when two nodes both think they're in charge",
  minutes: 18,
  goal: "Explain how naive failover creates two leaders, the damage it causes, and how quorums, witnesses, fencing (STONITH, tokens) and odd-sized clusters prevent it.",
  prereqs: ["Leader election", "Consensus fundamentals"],
  sections: [
    {
      heading: "Start here: two captains, one ship",
      blocks: [
        { kind: "prose", md: "**Split brain** happens when a cluster is divided (usually by a network partition) and each side decides the other is dead and promotes its own leader. Now two leaders accept writes, data diverges, and merging it later may be impossible (two customers sold the same seat; two different balances).\n\n**Analogy.** Two co-pilots lose radio contact with each other and both decide they're flying the plane." },
        { kind: "trace", caption: "Naive primary/replica failover going wrong", steps: [
          "Postgres primary P in zone A, replica R in zone B. A failover script runs in zone B.",
          "The link between zones breaks. The script can't reach P, assumes it's dead, promotes R.",
          "But P is alive and app servers in zone A keep writing to it.",
          "App servers in zone B write to R. Two primaries for 10 minutes.",
          "Link heals: conflicting rows, duplicate IDs, money in two versions of reality. Manual cleanup.",
        ] },
      ],
    },
    {
      heading: "Prevention",
      blocks: [
        { kind: "prose", md: "- **Quorum**: only act as leader with a majority's agreement. With 3 voters (P, R and a witness in zone C), the side with 2 votes wins; the isolated side can't promote. That's why consensus clusters use odd sizes.\n- **Witness / tie-breaker node**: a lightweight voter in a third location (cloud region, small VM) that holds no data but breaks ties.\n- **Fencing the old leader**:\n  - *STONITH* ('shoot the other node in the head'): power off or isolate the old primary via a management API before promoting.\n  - *Fencing tokens / epochs*: storage and clients reject writes from older epochs.\n  - *Revoking access*: remove the old primary from the load balancer / DNS / service discovery; revoke its storage lease.\n- **Leader self-demotion**: a leader that can't reach a quorum steps down and stops accepting writes (Patroni does this using its etcd/Consul lease)." },
        { kind: "callout", tone: "success", title: "Use proven tooling", md: "Patroni (Postgres, with etcd/Consul as the source of truth), managed databases (RDS Multi-AZ, Cloud SQL HA), Redis Sentinel with a quorum of at least 3 sentinels, Kafka KRaft. Hand-written failover scripts are a classic split-brain source." },
      ],
    },
    {
      heading: "If it happens anyway",
      blocks: [
        { kind: "prose", md: "- Detect: alerts on 'more than one node reports itself as primary', diverging replication positions, write activity on a node marked replica.\n- Stop the bleeding: fence one side immediately (pick the side with the most recent or most important writes).\n- Reconcile: export the divergent writes from the losing side (WAL/binlog, audit logs), replay or manually merge with business rules, notify affected customers.\n- Postmortem: why did failover act without a quorum?" },
      ],
    },
  ],
  outcomes: { explain: ["How split brain arises", "Quorums and witnesses", "STONITH and fencing tokens"], implement: ["Safe failover design with a third voter"], gaps: ["Partitions in general: next lesson"] },
  exercises: [
    { level: "Understand", prompt: "How do quorums prevent split brain?", solution: "A node may act as leader only with votes from a majority. Two disjoint groups can't both have a majority, so at most one side of a partition can elect or keep a leader; the other side stops accepting writes." },
    { level: "Design", prompt: "You run Postgres primary + replica across two zones. How do you make failover split-brain safe?", solution: "Use Patroni with a 3-node etcd cluster spread across three zones (or a witness in a third zone). The primary holds a leader key with TTL; if it can't renew (lost quorum), it demotes itself; a replica is promoted only after acquiring the key. Also fence via removing the old primary from service discovery." },
    { level: "Understand", prompt: "Why is a 2-node cluster with automatic failover dangerous?", solution: "When the link between them breaks, each sees the other as dead and neither has a majority to break the tie. Either both promote (split brain) or neither can safely act. A third voter is needed." },
  ],
  interview: [
    { q: "What is split brain and how do you prevent it?", a: "Two parts of a partitioned cluster each elect a leader and accept conflicting writes. Prevent with majority quorums (odd sizes or a witness), leader leases with self-demotion, and fencing (STONITH, epoch tokens).", bar: "Mentions quorum and fencing." },
    { q: "What is STONITH?", a: "Shoot The Other Node In The Head: forcibly powering off or isolating the old leader before promoting a new one, so it can't keep accepting writes." },
    { q: "How does Redis Sentinel avoid split brain?", a: "Failover requires a quorum of sentinels to agree the primary is down and a majority to authorise the failover; min-replicas-to-write on the old primary limits writes when it is isolated." },
  ],
  references: [
    { title: "Patroni docs: Replication modes and failover", url: "https://patroni.github.io/latest/replication_modes.html" },
    { title: "Redis docs: Sentinel", url: "https://redis.io/docs/latest/operate/oss_and_stack/management/sentinel/" },
  ],
};

const PARTITIONS: DeepDive = {
  id: "ds-network-partitions",
  title: "Network partitions: alive but unreachable",
  minutes: 18,
  goal: "Explain why timeouts can't distinguish slow from dead, what each side of a partition should do (CP vs AP behaviour), partial and asymmetric partitions, and how to test partition handling.",
  prereqs: ["CAP theorem", "Split brain"],
  sections: [
    {
      heading: "Start here: the silent phone",
      blocks: [
        { kind: "prose", md: "A **network partition** splits nodes into groups that can't communicate, though all are running. From any one node's view, a partitioned peer looks exactly like a crashed or very slow one: requests just time out.\n\n**Analogy.** You call a friend and it rings out. Are they asleep, is their phone dead, or is your network down? You can't tell; you can only decide how long to wait and what to do next." },
        { kind: "prose", md: "**Kinds of partitions:**\n- *Complete*: two groups fully cut off (zone link failure).\n- *Partial*: A can reach B and C, but B can't reach C. Confuses leader elections.\n- *Asymmetric*: A can send to B but not receive from B (misconfigured firewall rule).\n- *Flapping*: links up and down every few seconds; causes repeated elections and rebalances.\n- *Effective partitions*: long GC pauses or overloaded nodes that stop responding to heartbeats behave like partitions." },
      ],
    },
    {
      heading: "What each side should do",
      blocks: [
        { kind: "prose", md: "- **CP behaviour**: the minority side stops accepting writes (and linearizable reads). Clients get errors and retry elsewhere. Example: etcd, ZooKeeper, Kafka partitions whose leader is on the minority side with `min.insync.replicas` unmet reject produces with acks=all.\n- **AP behaviour**: both sides keep accepting writes and reconcile later (LWW, CRDTs, merge). Example: Cassandra at ONE, DynamoDB global tables, shopping carts.\n- **Per-operation choice**: during a partition, a store might keep serving catalogue reads (AP) while refusing payments (CP).\n\nTimeouts are the only detector, so tune them: too short and you fail over on a GC pause (causing flapping and split-brain risk); too long and users wait during real failures. Use **phi-accrual** failure detectors (Cassandra, Akka) that adapt to observed heartbeat timing." },
        { kind: "trace", caption: "A Kafka broker partitioned from the controller", steps: [
          "Broker 3 leads partition P7. Broker 3 loses connectivity to the controller and other brokers but clients in its zone can still reach it.",
          "Followers stop fetching from broker 3, so they drop out of its ISR; with min.insync.replicas = 2 and acks=all, produces to P7 on broker 3 fail.",
          "The controller elects a new leader for P7 from in-sync replicas on brokers 1 or 2 with a higher leader epoch.",
          "Producers refresh metadata and write to the new leader.",
          "When broker 3 returns, it sees the higher epoch, truncates any unreplicated entries and becomes a follower.",
        ] },
      ],
    },
    {
      heading: "Testing partition behaviour",
      blocks: [
        { kind: "prose", md: "- **Toxiproxy** between services to add latency, drop connections or blackhole traffic in tests.\n- **iptables / tc netem** rules on hosts or containers to drop or delay packets between specific nodes.\n- **Chaos Mesh / Litmus** (Kubernetes) and **AWS Fault Injection Service** for network faults.\n- **Jepsen-style tests**: run concurrent operations while injecting partitions, then check the history for consistency violations.\n- Verify: no acknowledged write is lost, no split brain, clients recover after healing, alerts fire." },
        { kind: "code", caption: "Blocking traffic between two containers", code: `# On node B: drop all packets from node C (simulates a partition B <-> C)
iptables -A INPUT -s 10.0.0.13 -j DROP
iptables -A OUTPUT -d 10.0.0.13 -j DROP

# Add 300 ms latency with jitter instead
tc qdisc add dev eth0 root netem delay 300ms 50ms

# Heal
iptables -F && tc qdisc del dev eth0 root` },
      ],
    },
  ],
  outcomes: { explain: ["Why timeouts can't distinguish slow and dead", "Types of partitions", "CP vs AP behaviour per side"], implement: ["Partition tests with toxiproxy/iptables"], gaps: ["Kafka replication internals: Kafka lessons"] },
  exercises: [
    { level: "Understand", prompt: "What should the minority side of a partitioned cluster do?", solution: "For CP data, stop accepting writes and strongly consistent reads (it can't reach a majority), returning errors so clients go elsewhere. For AP data, it may continue serving and accept writes, reconciling after the partition heals." },
    { level: "Design", prompt: "How do you test partition behaviour of your service and its database?", solution: "In a staging environment, run a load generator with verifiable operations, inject partitions between app and DB nodes and between DB nodes (toxiproxy, iptables, Chaos Mesh), observe errors, failover and recovery, then verify no acknowledged writes were lost and no conflicting leaders existed." },
    { level: "Debug", prompt: "Your cluster keeps electing new leaders every few seconds during peak load. Diagnose.", solution: "Heartbeats are delayed by overload or GC pauses, so followers time out and start elections (effective partitions). Increase election timeouts, fix GC/CPU saturation, isolate consensus traffic, and use pre-vote or adaptive failure detection." },
  ],
  interview: [
    { q: "Why are network partitions hard to handle?", a: "Nodes can't tell a partitioned peer from a crashed or slow one; any action (failover, accepting writes) risks inconsistency or split brain, while waiting risks unavailability.", bar: "Links to CAP choices." },
    { q: "What is an asymmetric partition?", a: "Traffic flows in one direction but not the other, so one node thinks the other is fine while the other thinks it's dead, confusing heartbeats and elections." },
    { q: "How does Kafka handle a partitioned leader?", a: "The controller elects a new leader from the ISR with a higher epoch; with acks=all and min.insync.replicas the old leader can't acknowledge writes alone; on return it truncates and follows." },
  ],
  references: [
    { title: "Kyle Kingsbury and Peter Bailis: The Network is Reliable (ACM Queue)", url: "https://queue.acm.org/detail.cfm?id=2655736" },
    { title: "Toxiproxy (Shopify)", url: "https://github.com/Shopify/toxiproxy" },
  ],
};

export const DS_DIVES_4: DeepDive[] = [IDEMPOTENCY, FAULT_TOLERANCE, SPLIT_BRAIN, PARTITIONS];
