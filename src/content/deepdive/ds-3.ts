import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   DISTRIBUTED SYSTEMS (part 3) — Leader election, consensus, Raft, clocks
   ════════════════════════════════════════════════════════════════════ */

const LEADER: DeepDive = {
  id: "ds-leader-election",
  title: "Leader election: one node in charge, safely",
  minutes: 20,
  goal: "Elect a single leader using consensus (etcd/Raft), ZooKeeper ephemeral nodes or database leases; handle lease expiry, GC pauses and epochs/terms so an old leader can't act after being replaced.",
  prereqs: ["Distributed locking"],
  sections: [
    {
      heading: "Start here: why one leader?",
      blocks: [
        { kind: "prose", md: "Many systems need exactly one node to do something: a scheduler that triggers jobs, the primary database that accepts writes, the Kafka controller managing partitions, a Kubernetes controller reconciling resources. Electing a leader makes decisions simple (one writer, one decision maker). The challenge is switching leaders when one fails, **without ever having two**.\n\n**Analogy.** A class monitor. If the monitor is absent, the class picks a new one. But if the old monitor walks back in, everyone must know they're no longer in charge: the teacher writes 'Monitor: term 2, Priya' on the board." },
      ],
    },
    {
      heading: "Ways to elect",
      blocks: [
        { kind: "prose", md: "- **Consensus systems (etcd, Consul)**: candidates try to create a key with a lease (`campaign`); the first wins; the lease is renewed by heartbeats; if the leader dies, the lease expires and others campaign. etcd's revision acts as an epoch/fencing token.\n- **ZooKeeper**: each candidate creates an *ephemeral sequential* node; the lowest sequence number is leader; others watch the node just before theirs. If the leader's session dies, its node disappears and the next takes over.\n- **Database lease row**: `UPDATE leader SET holder=?, expires=now()+15s, epoch=epoch+1 WHERE name='scheduler' AND (expires < now() OR holder=?)`. Simple, uses existing infrastructure.\n- **Kubernetes Lease objects**: client-go leader election, used by controllers; Spring Integration and Spring Cloud Kubernetes have helpers.\n- **Built-in Raft**: systems like Kafka KRaft, etcd, CockroachDB elect leaders as part of their consensus protocol." },
        { kind: "code", caption: "Leader election with a Postgres lease", code: `-- one row per role
CREATE TABLE leases (name text PRIMARY KEY, holder text, epoch bigint NOT NULL, expires_at timestamptz NOT NULL);

-- try to acquire or renew every 5 s; lease 15 s
UPDATE leases
SET holder = :me,
    epoch = CASE WHEN holder = :me THEN epoch ELSE epoch + 1 END,
    expires_at = now() + interval '15 seconds'
WHERE name = 'scheduler' AND (holder = :me OR expires_at < now())
RETURNING epoch;          -- no row returned → not leader; stop leader work immediately` },
      ],
    },
    {
      heading: "Staying safe after you lose leadership",
      blocks: [
        { kind: "trace", caption: "The GC pause problem again", steps: [
          "Node A is leader with a 15 s lease, epoch 7.",
          "A pauses for 20 s (GC). Its lease expires; node B becomes leader with epoch 8.",
          "A resumes and, before its next renewal, tries to trigger jobs.",
          "Defence 1: A checks the lease's remaining time against a local monotonic clock before each action and stops if it can't be sure (with a safety margin).",
          "Defence 2: every action carries epoch 7; downstream systems that have seen epoch 8 reject it (fencing).",
        ] },
        { kind: "callout", tone: "warn", title: "Leader work must be idempotent too", md: "Even with fencing, an action might have been half done when leadership changed. The new leader should be able to re-run it safely (idempotent job triggers keyed by job + scheduled time)." },
      ],
    },
  ],
  outcomes: { explain: ["Why leader election", "etcd, ZooKeeper, DB lease and K8s Lease approaches", "Epochs/terms and fencing"], implement: ["Postgres lease-based election"], gaps: ["How Raft elects internally: Raft lesson"] },
  exercises: [
    { level: "Understand", prompt: "How does a leader know it's still the leader after a GC pause?", solution: "It can't be sure from its own memory; it must check the lease expiry using a monotonic clock with a safety margin before acting, renew the lease, and rely on fencing (epoch numbers checked by downstream systems) to reject actions if it was replaced." },
    { level: "Implement", prompt: "Implement leader election with a Postgres lease row.", solution: "A leases table keyed by role. Every few seconds, UPDATE ... SET holder=me, expires=now()+ttl, epoch incremented on takeover WHERE holder=me OR expired RETURNING epoch. If a row returns, act as leader with that epoch; otherwise stop. Keep ttl several times the renew interval." },
    { level: "Design", prompt: "Why should the lease TTL be several times the renewal interval?", solution: "So a few delayed or failed renewals (network blips, brief DB slowness) don't cause needless leadership flapping, while still failing over within an acceptable time when the leader truly dies." },
  ],
  interview: [
    { q: "How would you ensure a cron-like scheduler runs on only one instance?", a: "Leader election via a lease (etcd, Kubernetes Lease, or a DB row) renewed by heartbeats, with epoch-based fencing and idempotent job triggers so a brief overlap can't double-run jobs.", bar: "Mentions leases and fencing." },
    { q: "How does ZooKeeper leader election work?", a: "Candidates create ephemeral sequential znodes; the smallest is leader; each watches its predecessor to avoid herd effects; when the leader's session ends its znode is deleted and the next becomes leader." },
    { q: "What is a term or epoch?", a: "A monotonically increasing number identifying a leadership period; messages carry it so nodes can reject commands from leaders of older terms." },
  ],
  references: [
    { title: "Kubernetes docs: Leases", url: "https://kubernetes.io/docs/concepts/architecture/leases/" },
    { title: "Apache ZooKeeper recipes: Leader election", url: "https://zookeeper.apache.org/doc/current/recipes.html" },
  ],
};

const CONSENSUS: DeepDive = {
  id: "ds-consensus",
  title: "Consensus fundamentals: getting nodes to agree",
  minutes: 20,
  goal: "Define consensus (agreement, validity, termination), explain majorities and why 2f+1 nodes tolerate f failures, the FLP result, safety vs liveness, and what consensus is (and isn't) used for.",
  prereqs: ["Leader election"],
  sections: [
    {
      heading: "Start here: agreeing over a bad phone line",
      blocks: [
        { kind: "prose", md: "**Consensus** = several nodes agree on a single value (or a sequence of values, a log), even if some crash and messages are delayed. Once decided, the decision never changes.\n\nIt's the foundation for leader election, distributed locks, configuration stores and replicated databases.\n\n**Analogy.** Five friends choosing a restaurant over a flaky group chat. They need a rule so that once a choice is 'final', nobody ends up at a different restaurant, even if two friends' phones die. Rule: a choice is final once at least three of five agree." },
      ],
    },
    {
      heading: "Majorities and fault tolerance",
      blocks: [
        { kind: "prose", md: "Any two majorities of the same group overlap in at least one node. So if a value was accepted by a majority, any future majority includes someone who knows about it. That's how consensus stays safe across leader changes.\n\n| Cluster size | Majority | Failures tolerated |\n|---|---|---|\n| 3 | 2 | 1 |\n| 4 | 3 | 1 (no better than 3!) |\n| 5 | 3 | 2 |\n| 7 | 4 | 3 |\n\nTo tolerate **f** crash failures you need **2f + 1** nodes. Even sizes add cost without extra tolerance. More nodes also slow writes (more acks), so 3 or 5 is typical; 7 for very critical systems.\n\n**Byzantine** faults (nodes lying or malicious) need 3f + 1 nodes and different protocols (PBFT, blockchains); typical datacentre systems assume crash faults only." },
        { kind: "trace", caption: "Safety vs liveness", steps: [
          "Safety: nothing bad happens. Two nodes never decide different values. Must hold always, even during partitions.",
          "Liveness: something good eventually happens. A value eventually gets decided.",
          "FLP impossibility (1985): in a fully asynchronous network with even one crash-prone node, no deterministic algorithm can guarantee both.",
          "Practice: Raft and Paxos always keep safety, and achieve liveness when the network is 'stable enough', using timeouts and randomised elections.",
          "So during a bad partition, a consensus cluster may stop making progress, but it never makes a wrong decision.",
        ] },
      ],
    },
    {
      heading: "What consensus is used for",
      blocks: [
        { kind: "prose", md: "- **Coordination metadata**: leaders, locks, membership, configuration, service discovery (etcd for Kubernetes, ZooKeeper for older Kafka/HBase, Consul).\n- **Replicated state machines**: every node applies the same log of commands in the same order, so all reach the same state. CockroachDB, TiKV, Spanner run consensus per data range.\n- **Not for bulk data at huge scale on a single group**: every write needs a majority round trip through one leader. Systems shard data into many consensus groups instead.\n\nAlgorithms: **Paxos** (classic, hard to understand), **Multi-Paxos**, **Raft** (designed for understandability), **Zab** (ZooKeeper), **Viewstamped Replication**." },
        { kind: "callout", tone: "info", title: "Don't build your own", md: "Use etcd, ZooKeeper, Consul or a database with built-in consensus. Implementations need years of testing (Jepsen has found bugs in many)." },
      ],
    },
  ],
  outcomes: { explain: ["Consensus properties", "Majority overlap and 2f+1", "FLP, safety vs liveness", "Uses of consensus"], implement: ["Size a consensus cluster"], gaps: ["Raft mechanics: next lesson"] },
  exercises: [
    { level: "Understand", prompt: "Why 5 nodes instead of 4 for a consensus cluster?", solution: "A 4-node cluster needs 3 for a majority and tolerates only 1 failure, same as 3 nodes, while costing more and needing more acks. 5 nodes need 3 and tolerate 2 failures." },
    { level: "Understand", prompt: "What does FLP impossibility say in practice?", solution: "You can't guarantee a decision in bounded time in a fully asynchronous system with failures. Real systems keep safety unconditionally and use timeouts and randomisation so they make progress when the network behaves reasonably." },
    { level: "Design", prompt: "Where would you place 5 etcd nodes across 3 availability zones?", solution: "2-2-1. Losing any single zone leaves at least 3 nodes, a majority. Putting all in two zones risks losing a majority with one zone failure." },
  ],
  interview: [
    { q: "What is consensus and why is it hard?", a: "Getting nodes to agree on a value that never changes once decided, despite crashes and arbitrary message delays. Hard because you can't distinguish slow from dead nodes and must avoid two groups deciding differently.", bar: "Mentions majorities." },
    { q: "How many nodes tolerate 2 failures?", a: "Five, since you need 2f + 1 for crash faults." },
    { q: "Why not store all application data in a single Raft group?", a: "Every write goes through one leader and needs majority acks, limiting throughput; large data needs sharding into many groups (as CockroachDB/TiKV do)." },
  ],
  references: [
    { title: "Raft: In Search of an Understandable Consensus Algorithm", url: "https://raft.github.io/raft.pdf" },
    { title: "Jepsen analyses", url: "https://jepsen.io/analyses" },
  ],
};

const RAFT: DeepDive = {
  id: "ds-raft",
  title: "Raft: leader election and log replication",
  minutes: 24,
  goal: "Walk through Raft's roles and terms, randomised election timeouts, log replication, the commit rule, the election restriction, and how reads are kept linearizable.",
  prereqs: ["Consensus fundamentals"],
  sections: [
    {
      heading: "Start here: a classroom with a scribe",
      blocks: [
        { kind: "prose", md: "Raft keeps a **replicated log**: an ordered list of commands that every node applies in the same order. One node is the **leader** (the scribe); it writes entries and tells the others (followers) to copy them. An entry is **committed** once a majority has it.\n\nEvery node is in one of three roles: **follower**, **candidate**, **leader**. Time is divided into **terms** (1, 2, 3...), each starting with an election; at most one leader per term." },
      ],
    },
    {
      heading: "Leader election",
      blocks: [
        { kind: "trace", caption: "Electing a leader in a 5-node cluster", steps: [
          "All nodes start as followers. Each has a randomised election timeout (e.g. 150–300 ms).",
          "Node C times out first without hearing a heartbeat: increments term to 4, becomes candidate, votes for itself, sends RequestVote to all.",
          "Each node grants at most one vote per term, and only if C's log is at least as up-to-date as its own (election restriction).",
          "C gets 3 votes (a majority) → leader for term 4. Sends heartbeats (empty AppendEntries) so others don't start elections.",
          "If two candidates split the vote, nobody wins; random timeouts make a repeat split unlikely and a new term starts.",
          "A node that sees a higher term in any message steps down to follower immediately.",
        ] },
      ],
    },
    {
      heading: "Log replication and commit",
      blocks: [
        { kind: "trace", caption: "Replicating 'SET x=5'", steps: [
          "Client sends the command to leader C. C appends entry (term 4, index 12) to its log.",
          "C sends AppendEntries with the entry plus the previous entry's (term, index) to followers.",
          "Followers check that previous entry matches theirs (log matching); if not, they reject and the leader backs up and resends earlier entries until logs match.",
          "When a majority (C + 2 followers) have stored index 12, C marks it committed, applies it to its state machine, and replies to the client.",
          "Later heartbeats carry the commit index so followers apply it too.",
        ] },
        { kind: "prose", md: "**Key safety properties:**\n- **Election safety**: at most one leader per term (each node votes once per term; a majority is needed).\n- **Log matching**: if two logs have an entry with the same index and term, all earlier entries are identical.\n- **Leader completeness**: a committed entry is present in the logs of all future leaders, guaranteed by the election restriction (voters refuse candidates with less up-to-date logs).\n- A leader only counts replicas for entries from its **own term** to decide commitment (subtle rule avoiding a known anomaly).\n\n**Linearizable reads**: a leader might be deposed without knowing. Options: append a no-op/read entry through the log, **ReadIndex** (confirm leadership with a heartbeat round to a majority before serving), or **leader leases** (bounded clock assumption).\n\n**Practicalities**: snapshots compact the log; membership changes use joint consensus or single-server changes; pre-vote avoids disruptive elections from partitioned nodes." },
        { kind: "callout", tone: "info", title: "Where Raft runs", md: "etcd (Kubernetes' brain), Consul, CockroachDB and TiKV (per data range), Kafka KRaft (metadata), RabbitMQ quorum queues, Redpanda, MongoDB's replication protocol is Raft-like." },
      ],
    },
  ],
  outcomes: { explain: ["Roles and terms", "Election with randomised timeouts", "Log replication and the commit rule", "Election restriction"], implement: ["Reason about failover behaviour of etcd/Kafka KRaft"], gaps: ["Membership changes and snapshots in depth"] },
  exercises: [
    { level: "Understand", prompt: "What prevents two leaders in the same term?", solution: "Each node votes for at most one candidate per term, and winning requires a majority. Two majorities always overlap, so two candidates can't both collect a majority in the same term." },
    { level: "Understand", prompt: "When is a log entry considered committed?", solution: "When the leader that created it in its current term has replicated it to a majority of servers. Then it's safe to apply, and all future leaders will contain it." },
    { level: "Debug", prompt: "A partitioned etcd node keeps incrementing its term; when it rejoins, it disrupts the healthy leader. What Raft extension prevents this?", solution: "Pre-vote: before incrementing its term, a node asks peers if they'd vote for it; they refuse if they've heard from a current leader recently, so the rejoining node doesn't force an election." },
  ],
  interview: [
    { q: "How does Raft elect a leader?", a: "Followers that don't hear heartbeats within a randomised timeout become candidates, increment the term and request votes; nodes vote once per term for candidates whose log is at least as up-to-date; a majority wins.", bar: "Mentions randomised timeouts and terms." },
    { q: "How does Raft replicate the log?", a: "The leader appends entries and sends AppendEntries with consistency checks on the previous entry; followers reject mismatches and the leader backtracks; entries commit when stored on a majority." },
    { q: "How do Raft systems serve linearizable reads?", a: "Via the log, ReadIndex (confirm leadership with a majority before reading), or time-based leader leases." },
  ],
  references: [
    { title: "The Raft consensus algorithm (visualisation and paper)", url: "https://raft.github.io/" },
    { title: "The Secret Lives of Data: Raft visualisation", url: "https://thesecretlivesofdata.com/raft/" },
  ],
};

const CLOCKS: DeepDive = {
  id: "ds-clocks",
  title: "Clocks and ordering: wall clocks, Lamport, vector and hybrid clocks",
  minutes: 22,
  goal: "Explain clock drift and NTP skew, why wall-clock ordering across machines is unsafe, and how Lamport clocks, vector clocks, hybrid logical clocks and TrueTime order events.",
  prereqs: ["Eventual consistency"],
  sections: [
    {
      heading: "Start here: whose watch is right?",
      blocks: [
        { kind: "prose", md: "Every server has a quartz clock that drifts (tens of ppm, i.e. seconds per day). NTP corrects it, but skew between machines is typically milliseconds and can be seconds during NTP trouble, leap seconds or VM pauses. Clocks can even **jump backwards**.\n\nSo 'event A at 10:00:00.120 on server 1 happened before event B at 10:00:00.118 on server 2' may be false.\n\n**Analogy.** Two friends texting without timestamps from a shared clock. If Asha's phone runs 5 seconds fast, her 'see you there' might look like it was sent before Ravi's 'where shall we meet?'." },
        { kind: "callout", tone: "danger", title: "Two clocks in every machine", md: "**Wall clock** (System.currentTimeMillis): time of day, can jump. Use for display and logs. **Monotonic clock** (System.nanoTime): only moves forward, meaningless across machines. Use for measuring durations, timeouts and lease checks." },
      ],
    },
    {
      heading: "Logical clocks",
      blocks: [
        { kind: "prose", md: "**Lamport clock**: each node keeps a counter. Increment before each event; send it with messages; on receive, set counter = max(local, received) + 1. If A caused B, then L(A) < L(B). Gives a total order (ties broken by node id) consistent with causality, but L(A) < L(B) does **not** mean A caused B.\n\n**Vector clock**: each node keeps a vector of counters, one per node. Compare vectors: if every entry of V(A) ≤ V(B), A happened before B; if neither dominates, they are **concurrent**. This detects conflicts (Dynamo, Riak siblings). Cost: grows with number of nodes.\n\n**Hybrid logical clock (HLC)**: combines physical time with a logical counter, so timestamps stay close to wall time but still respect causality. Used by CockroachDB, YugabyteDB, MongoDB.\n\n**TrueTime (Spanner)**: GPS and atomic clocks give an interval [earliest, latest] with bounded uncertainty (a few ms). Spanner waits out the uncertainty before committing (commit wait) so timestamp order matches real-time order." },
        { kind: "trace", caption: "Vector clocks detecting a conflict", steps: [
          "Cart starts at {A:1, B:0} on replica A.",
          "Replica A updates (adds milk): {A:2, B:0}.",
          "Concurrently, replica B (which had {A:1, B:0}) updates (adds eggs): {A:1, B:1}.",
          "Compare {A:2,B:0} and {A:1,B:1}: neither ≤ the other → concurrent → conflict.",
          "Keep both as siblings and merge (union: milk + eggs) → {A:2, B:1}. LWW with timestamps would have dropped one item.",
        ] },
      ],
    },
    {
      heading: "Practical rules",
      blocks: [
        { kind: "prose", md: "- Don't use wall-clock timestamps to decide which write wins across machines unless you accept losing updates (LWW).\n- Use **database-generated** sequence numbers or versions for ordering within one store.\n- Use **Kafka partition offsets** for ordering within a key.\n- Use **monotonic clocks** for timeouts, rate limiters and lease checks.\n- Use **UUIDv7/ULID/Snowflake IDs** for roughly time-ordered unique IDs, knowing they're only approximately ordered across nodes.\n- Monitor NTP offset (alert if > 100 ms) and use chrony; cloud providers offer precise time services (Amazon Time Sync, Google's leap-smeared NTP)." },
      ],
    },
  ],
  outcomes: { explain: ["Clock drift and skew", "Lamport vs vector clocks", "HLC and TrueTime"], implement: ["Monotonic clocks for durations", "Ordering with versions and offsets"], gaps: ["CRDTs: eventual consistency lesson"] },
  exercises: [
    { level: "Understand", prompt: "Why is last-write-wins with wall clocks dangerous?", solution: "Clock skew can give an earlier write a later timestamp, so it wins and the truly latest update is silently lost; concurrent writes also lose one of the updates without anyone knowing." },
    { level: "Understand", prompt: "What do vector clocks give you that Lamport clocks don't?", solution: "They can tell whether two events are causally ordered or concurrent. Lamport timestamps give an order consistent with causality but can't distinguish concurrency from causation." },
    { level: "Debug", prompt: "A rate limiter occasionally lets bursts through after the server's clock was adjusted by NTP. Fix it.", solution: "It used wall-clock time to compute windows; when the clock jumped, windows reset. Use a monotonic clock (System.nanoTime) for interval calculations, or let Redis compute time server-side consistently." },
  ],
  interview: [
    { q: "Why can't you order events across servers by timestamp?", a: "Physical clocks drift and NTP only bounds skew loosely; clocks can jump backward. So timestamps from different machines don't reliably reflect real order or causality.", bar: "Mentions logical clocks." },
    { q: "Explain Lamport clocks.", a: "Each process keeps a counter, increments it per event, attaches it to messages, and on receipt sets it to max(local, received)+1. This yields a total order consistent with happens-before." },
    { q: "How does Spanner achieve external consistency?", a: "TrueTime exposes bounded clock uncertainty; Spanner assigns commit timestamps and waits until the uncertainty passes before making the commit visible, so timestamp order matches real time." },
  ],
  references: [
    { title: "Leslie Lamport: Time, Clocks, and the Ordering of Events", url: "https://lamport.azurewebsites.net/pubs/time-clocks.pdf" },
    { title: "Martin Kleppmann: Designing Data-Intensive Applications, ch. 8", url: "https://dataintensive.net/" },
  ],
};

export const DS_DIVES_3: DeepDive[] = [LEADER, CONSENSUS, RAFT, CLOCKS];
