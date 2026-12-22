import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   DISTRIBUTED SYSTEMS (part 1) — Consistency & trade-offs
   CAP, PACELC, consistency models, strong and eventual consistency
   ════════════════════════════════════════════════════════════════════ */

const CAP: DeepDive = {
  id: "ds-cap",
  title: "CAP theorem: what you give up during a partition",
  minutes: 18,
  goal: "State CAP precisely (consistency = linearizability, availability = every non-failed node answers), explain why partitions aren't optional, and classify real systems as CP or AP per operation rather than per product.",
  prereqs: ["Replication basics"],
  sections: [
    {
      heading: "Start here: what CAP actually says",
      blocks: [
        { kind: "prose", md: "Data is copied to several machines (replicas) so it survives failures. Now imagine the network cable between two data centres is cut: both sides are alive but can't talk. A user writes to the left side, another user reads from the right side. The system has two choices:\n\n- **Consistency (C)**: refuse to answer (or error) on the side that can't confirm it has the latest data. Correct, but unavailable.\n- **Availability (A)**: answer anyway with possibly stale data. Available, but inconsistent.\n\nThat's CAP: **when a network Partition (P) happens, you must choose C or A.** Because networks *do* partition (switch failures, misconfigurations, GC pauses that look like partitions), P isn't something you get to opt out of.\n\n**Analogy.** Two bank branches lose their phone line. A customer withdraws ₹10,000 at branch A. At branch B, the same customer asks for their balance. Branch B can say 'sorry, systems down' (C) or show the old balance (A). It can't do both." },
        { kind: "callout", tone: "info", title: "Precise definitions matter", md: "In the theorem, **C** means *linearizability* (every read sees the latest completed write, as if there were one copy), not the 'C' in ACID. **A** means *every request to a non-failed node gets a non-error response*, not '99.99% uptime'." },
      ],
    },
    {
      heading: "CP vs AP in practice",
      blocks: [
        { kind: "prose", md: "| | CP (consistent under partition) | AP (available under partition) |\n|---|---|---|\n| Behaviour | Minority side rejects requests | Every side keeps serving, reconciles later |\n| Examples | ZooKeeper, etcd, Consul, HBase, Spanner, single-leader DB with sync replication | Cassandra, DynamoDB (eventually consistent reads), Riak, DNS, CDNs |\n| Good for | Locks, leader election, balances, inventory, unique usernames | Carts, likes, feeds, sessions, product catalogue reads |\n\nReal systems are **tunable per operation**: Cassandra with `QUORUM` reads and writes behaves CP-ish for that query; DynamoDB offers strongly consistent reads as an option. So answer interview questions per *operation*: 'the payment ledger write must be CP; the order history view can be AP'." },
        { kind: "trace", caption: "A partition in a 3-node CP cluster (etcd)", steps: [
          "Nodes A, B, C; A is leader. A network split isolates C.",
          "A and B are a majority (2 of 3): they keep accepting writes.",
          "C can't reach a majority: it rejects writes and linearizable reads (unavailable on that side).",
          "Clients connected to C get errors and retry against A or B.",
          "When the partition heals, C catches up from the leader's log. No conflicts to resolve.",
        ] },
      ],
    },
    {
      heading: "Common misconceptions",
      blocks: [
        { kind: "prose", md: "- **'Pick two of three.'** You can't pick CA for a distributed system; partitions happen. A single-node Postgres is 'CA' only because it isn't distributed: when that node dies it's simply unavailable.\n- **'AP means always inconsistent.'** No: with no partition, AP systems are usually consistent within milliseconds. CAP only describes the partition case.\n- **'CAP covers latency.'** It doesn't. The everyday trade-off (consistency vs latency without any partition) is PACELC.\n- **'CP means the whole system goes down.'** Only the minority side refuses; the majority keeps working." },
      ],
    },
  ],
  outcomes: { explain: ["CAP's precise C and A", "Why P isn't optional", "CP vs AP per operation"], implement: ["Classify each operation in a design"], gaps: ["Latency trade-off: PACELC"] },
  exercises: [
    { level: "Understand", prompt: "Is a single-node Postgres 'CA'? Why is the question misleading?", solution: "It never faces a partition between replicas because there's only one node, so CAP doesn't really apply. When the node or its network fails, it's simply unavailable. Once you add replicas you must decide what happens when they can't talk." },
    { level: "Design", prompt: "Classify a payment ledger and a 'recently viewed products' list as CP or AP.", solution: "Ledger: CP. Double-spending or lost entries are unacceptable, so reject writes that can't reach the authoritative majority. Recently viewed: AP. Showing a slightly stale list is harmless; availability matters more." },
    { level: "Understand", prompt: "During a partition, what does a Cassandra cluster with consistency level ONE do?", solution: "Any reachable replica accepts writes and serves reads, so both sides stay available (AP) but may diverge; conflicts are resolved later with last-write-wins timestamps, read repair and anti-entropy." },
  ],
  interview: [
    { q: "Explain the CAP theorem.", a: "In a distributed system, during a network partition you must choose between consistency (linearizable reads, possibly refusing requests) and availability (every node answers, possibly with stale data). Partitions are unavoidable, so the real choice is C vs A when they happen.", bar: "Says P is not optional." },
    { q: "Is DynamoDB CP or AP?", a: "By default AP with eventually consistent reads; it offers strongly consistent reads within a region and transactions for CP-like behaviour per operation. Global tables are AP with last-writer-wins." },
    { q: "Which parts of a ticket booking system need CP?", a: "Seat reservation and payment state: double-booking must be impossible. Search, event listings and recommendations can be AP." },
  ],
  references: [
    { title: "Martin Kleppmann: A Critique of the CAP Theorem", url: "https://arxiv.org/abs/1509.05393" },
    { title: "Jepsen: Consistency models", url: "https://jepsen.io/consistency" },
  ],
};

const PACELC: DeepDive = {
  id: "ds-pacelc",
  title: "PACELC: the trade-off you pay every day",
  minutes: 15,
  goal: "Extend CAP with the normal-operation trade-off between latency and consistency, place common databases in PACELC, and use it to justify synchronous vs asynchronous replication choices.",
  prereqs: ["CAP theorem"],
  sections: [
    {
      heading: "Start here: CAP only covers bad days",
      blocks: [
        { kind: "prose", md: "Partitions are rare. Most of the time, the network is fine, and you still face a choice: should a write wait until other replicas confirm it?\n\n**PACELC**: if there's a **P**artition, choose **A** or **C**; **E**lse (normal operation), choose **L**atency or **C**onsistency.\n\n- Waiting for replicas (synchronous) = consistent, but every write is as slow as the slowest replica you wait for.\n- Not waiting (asynchronous) = fast, but a read from another replica may be stale, and a crash can lose the last writes.\n\n**Analogy.** Sending a signed contract to three partners. You can wait for all three to sign before telling the customer 'done' (consistent, slow) or tell the customer immediately and collect signatures afterwards (fast, a small risk)." },
      ],
    },
    {
      heading: "Where systems sit",
      blocks: [
        { kind: "prose", md: "| System | Partition | Else | Why |\n|---|---|---|---|\n| Cassandra, DynamoDB (default), Riak | PA | EL | Async replication, tunable quorums |\n| Spanner, CockroachDB, YugabyteDB | PC | EC | Consensus on every write; pays latency |\n| MongoDB (majority write concern) | PC | EC | Waits for majority ack |\n| MySQL/Postgres async replicas | PC on primary, PA if reading replicas | EL for replica reads | Replica lag |\n| PNUTS (Yahoo) | PC | EL | Per-record master, async elsewhere |\n\nTunable systems move along the scale per query: Cassandra `ONE` is EL, `QUORUM` is closer to EC." },
        { kind: "trace", caption: "Latency cost of consistency across regions", steps: [
          "Replicas in Mumbai, Singapore and Frankfurt. Client in Mumbai.",
          "Async (EL): write commits in Mumbai in ~2 ms; replicas update ~50–150 ms later.",
          "Majority sync (EC): write must reach Singapore (~60 ms round trip) before ack: ~62 ms.",
          "All-replica sync: wait for Frankfurt (~120 ms): ~122 ms, and any replica outage blocks writes.",
          "Spanner adds commit wait (TrueTime uncertainty, a few ms) to guarantee external consistency.",
        ] },
      ],
    },
    {
      heading: "Using PACELC in design interviews",
      blocks: [
        { kind: "prose", md: "- Say *which data* needs EC (money, inventory, identity) and accept the latency, ideally keeping replicas close (same region, multiple zones).\n- Say *which data* can be EL (feeds, counters, analytics) and design UX for staleness.\n- Mention **read-your-writes** tricks so EL feels consistent to the writer: read from the leader for a few seconds after a write, or use the write's log position (LSN) to pick a replica that's caught up." },
        { kind: "callout", tone: "success", title: "Good interview phrasing", md: "'Within a region we replicate synchronously across three availability zones (EC, ~2 ms cost). Across regions we replicate asynchronously (EL) and accept a few seconds of RPO for non-financial data.'" },
      ],
    },
  ],
  outcomes: { explain: ["PACELC's two trade-offs", "Placement of common databases"], implement: ["Choose sync vs async replication per data type"], gaps: ["Consistency models in detail: next lesson"] },
  exercises: [
    { level: "Understand", prompt: "Where does Spanner sit in PACELC, and how does TrueTime help?", solution: "PC/EC. It uses Paxos replication for every write and TrueTime (GPS/atomic-clock-bounded time uncertainty) with commit wait so transaction timestamps reflect real-time order, giving external consistency at the cost of extra write latency." },
    { level: "Understand", prompt: "Why is PACELC more useful than CAP day to day?", solution: "Partitions are rare, but the latency vs consistency trade-off applies to every single request. PACELC makes you justify synchronous vs asynchronous replication and read-replica staleness, which shape normal performance." },
    { level: "Design", prompt: "A profile service replicates asynchronously. Users complain their edits 'disappear' right after saving. Fix it without making everything synchronous.", solution: "Provide read-your-writes: route the user's reads to the leader for a short window after a write (or track the write's LSN/version and read from a replica that has applied it), while other users keep reading replicas." },
  ],
  interview: [
    { q: "What is PACELC?", a: "An extension of CAP: during a partition choose availability or consistency; otherwise choose lower latency or stronger consistency. It captures the cost of synchronous replication in normal operation.", bar: "Gives database examples." },
    { q: "Classify Cassandra and Spanner in PACELC.", a: "Cassandra is PA/EL (async replication, tunable). Spanner is PC/EC (consensus writes with commit wait)." },
    { q: "How do you reduce the latency cost of consistency?", a: "Keep synchronous replicas close (zones in one region), use majority not all-replica quorums, place leaders near writers (home region), and use async for data that tolerates staleness." },
  ],
  references: [
    { title: "Daniel Abadi: Consistency Tradeoffs in Modern Distributed Database System Design (PACELC)", url: "https://www.cs.umd.edu/~abadi/papers/abadi-pacelc.pdf" },
  ],
};

const MODELS: DeepDive = {
  id: "ds-consistency-models",
  title: "Consistency models: from linearizable to eventual",
  minutes: 22,
  goal: "Describe linearizable, sequential, causal and eventual consistency plus session guarantees (read-your-writes, monotonic reads, monotonic writes, writes-follow-reads), and pick the weakest model each feature can tolerate.",
  prereqs: ["CAP theorem", "Replication"],
  sections: [
    {
      heading: "Start here: a promise about what reads can see",
      blocks: [
        { kind: "prose", md: "A **consistency model** is a contract: 'if you write X, here is what later reads are allowed to return.' Stronger contracts are easier to program against but cost latency and availability.\n\n**Analogy: a shared Google Doc.**\n- *Linearizable*: everyone sees every keystroke instantly, in the same order, as if there were one copy.\n- *Causal*: if Asha replies to Ravi's comment, nobody sees the reply before the comment, but unrelated edits may appear in different orders.\n- *Eventual*: everyone ends up with the same document, but for a while people may see different versions." },
      ],
    },
    {
      heading: "The spectrum",
      blocks: [
        { kind: "prose", md: "| Model | Guarantee | Cost | Example systems |\n|---|---|---|---|\n| **Linearizable** | Each operation appears to take effect instantly at one point between call and return; reads see the latest completed write | Consensus or single leader; slow across regions; unavailable on minority side | etcd, ZooKeeper (writes), Spanner |\n| **Sequential** | All nodes see operations in the same order, consistent with each client's program order, but not necessarily real time | Still coordination | ZooKeeper reads (without sync) |\n| **Causal** | Operations that are causally related (A happened before and could influence B) are seen in that order by everyone | Track dependencies (vector clocks); stays available under partition | MongoDB causal sessions, COPS |\n| **Eventual** | If writes stop, replicas converge | Cheapest, always available | Cassandra (ONE), DNS, S3 replication |" },
        { kind: "trace", caption: "Why causal matters", steps: [
          "Ravi posts 'My phone was stolen' (write 1).",
          "Ravi then posts 'Found it, never mind!' (write 2), which depends on write 1.",
          "Under eventual consistency, Asha's replica could show write 2 without write 1: a confusing reply to nothing.",
          "Under causal consistency, write 2 is never shown before write 1.",
          "Comments, chat replies and permission changes ('remove Bob, then post secret') need at least causal ordering.",
        ] },
      ],
    },
    {
      heading: "Session guarantees: what one user experiences",
      blocks: [
        { kind: "prose", md: "Often you don't need global guarantees, just sensible behaviour for each user:\n- **Read-your-writes**: after I update my profile, I see the update. (Read from leader after writes, or wait for replica to reach my write's version.)\n- **Monotonic reads**: I never see newer data then older data on refresh. (Pin a user to one replica, or track the highest version seen.)\n- **Monotonic writes**: my writes apply in the order I made them.\n- **Writes-follow-reads**: if I reply to a post I read, my reply is ordered after that post.\n\nThese are cheap to provide with sticky sessions and version tokens, and fix most 'weird staleness' bugs users notice." },
        { kind: "code", caption: "Read-your-writes with a version token", code: `// After a write, return the commit position (e.g. Postgres LSN) to the client
String lsn = jdbc.queryForObject("SELECT pg_current_wal_lsn()::text", String.class);
response.setHeader("X-Min-Version", lsn);

// On a read, pick a replica that has replayed at least that position
boolean caughtUp = replicaJdbc.queryForObject(
    "SELECT pg_last_wal_replay_lsn() >= ?::pg_lsn", Boolean.class, minVersion);
DataSource ds = caughtUp ? replica : primary;` },
      ],
    },
  ],
  outcomes: { explain: ["The four main models and their costs", "Session guarantees"], implement: ["Read-your-writes via version tokens or leader reads", "Monotonic reads via sticky replicas"], gaps: ["Conflict resolution under eventual consistency: next lessons"] },
  exercises: [
    { level: "Design", prompt: "Which guarantee does a user editing their profile need?", solution: "Read-your-writes (and monotonic reads) for that user: they must see their own change immediately and not flip back on refresh. Other users can tolerate eventual consistency for a profile picture." },
    { level: "Understand", prompt: "What is causal consistency and where does it matter?", solution: "Everyone sees causally related operations in the same order (cause before effect), while unrelated ones may be reordered. It matters for comment threads, chat replies, and permission changes followed by content that depends on them." },
    { level: "Debug", prompt: "A user refreshes the orders page and sometimes sees a new order, then it disappears, then reappears. Diagnose.", solution: "The load balancer sends reads to different replicas with different lag, violating monotonic reads. Pin the user's session to one replica or track the highest version seen and only read from replicas at or beyond it." },
  ],
  interview: [
    { q: "What is linearizability?", a: "Every operation appears to take effect atomically at a single point between its start and end, so all clients see a single, real-time-respecting order; reads return the latest completed write.", bar: "Distinguishes from serializability." },
    { q: "Linearizability vs serializability?", a: "Linearizability is a recency guarantee on single objects in real time; serializability is an isolation guarantee that transactions appear in some serial order (not necessarily real time). Strict serializability combines both." },
    { q: "How do you give read-your-writes on top of async replicas?", a: "Read from the leader for that user for a window after writing, or pass the write's log position and read only from replicas that have applied it." },
  ],
  references: [
    { title: "Jepsen: Consistency models", url: "https://jepsen.io/consistency" },
    { title: "Werner Vogels: Eventually Consistent", url: "https://www.allthingsdistributed.com/2008/12/eventually_consistent.html" },
  ],
};

const STRONG: DeepDive = {
  id: "ds-strong-consistency",
  title: "Strong consistency: how systems behave like one copy",
  minutes: 20,
  goal: "Explain how single-leader synchronous replication, quorums (R + W > N) and consensus provide strong consistency, what each costs, and which operations truly need it.",
  prereqs: ["Consistency models"],
  sections: [
    {
      heading: "Start here: one copy, even though there are many",
      blocks: [
        { kind: "prose", md: "**Strong consistency** (linearizability) means users can't tell there are replicas: every read returns the latest completed write.\n\n**Analogy.** A single scoreboard in a stadium versus fans each keeping their own score. Strong consistency is making every fan's notebook behave like the one scoreboard: before anyone writes a score, enough fans must agree on it." },
      ],
    },
    {
      heading: "Three ways to get it",
      blocks: [
        { kind: "prose", md: "**1. Single leader, synchronous followers, reads from the leader.** Simple and common (Postgres with synchronous replication). The leader is a bottleneck and failover must be careful not to lose acknowledged writes or create two leaders.\n\n**2. Quorums.** With N replicas, write to W and read from R. If **R + W > N**, every read set overlaps every write set, so a read sees the latest write (with versions to pick the newest). Example N=3, W=2, R=2. Caveat: quorums alone aren't fully linearizable under concurrent writes and failures without extra mechanisms (read repair before returning, no sloppy quorums).\n\n**3. Consensus (Raft/Paxos).** A replicated log agreed by a majority; reads go through the leader with a lease or a read index check. Used by etcd, ZooKeeper, Spanner, CockroachDB." },
        { kind: "trace", caption: "Quorum read and write, N = 3, W = 2, R = 2", steps: [
          "Write x = 5 (version 7) goes to replicas A, B, C; A and B ack → success (W = 2). C is slow and still has version 6.",
          "Read contacts B and C (R = 2). B returns version 7, C returns version 6.",
          "Client picks the highest version: x = 5. Overlap guaranteed because 2 + 2 > 3.",
          "Read repair updates C to version 7 in the background (or synchronously, for stricter guarantees).",
        ] },
      ],
    },
    {
      heading: "Costs and where it's worth it",
      blocks: [
        { kind: "prose", md: "**Costs:** extra round trips on every write (and often reads), lower throughput, the minority side becomes unavailable during partitions, and cross-region latency.\n\n**Need it for:** account balances and ledgers, inventory decrements and seat booking, unique constraints (usernames, emails), locks and leader election, idempotency key stores, configuration that must not diverge.\n\n**Don't need it for:** feeds, likes, view counts, recommendations, analytics, search indexes (derived data)." },
        { kind: "callout", tone: "warn", title: "Strong storage, weak cache", md: "A linearizable database behind a cache with TTLs is no longer strongly consistent to readers. For data that must be fresh, read from the authoritative store or use versioned cache entries with invalidation on write." },
      ],
    },
  ],
  outcomes: { explain: ["Leader, quorum and consensus approaches", "R + W > N", "When to pay for strong consistency"], implement: ["Pick per-operation consistency in a design"], gaps: ["Consensus mechanics: Raft lesson"] },
  exercises: [
    { level: "Understand", prompt: "How do quorum reads/writes (R + W > N) give strong consistency?", solution: "Every set of R replicas overlaps every set of W replicas by at least one node, so a read always contacts at least one replica holding the latest acknowledged write; versions identify which value is newest." },
    { level: "Design", prompt: "Which operations in a booking system require strong consistency?", solution: "Seat hold/confirm (no double-booking), payment status, idempotency key storage, and the user's own booking confirmation view. Event browsing, search and seat-map previews can be eventually consistent with a final strongly consistent check at hold time." },
    { level: "Understand", prompt: "With N = 5, which (W, R) pairs give overlap? Which is best for a read-heavy workload?", solution: "Any with W + R > 5, e.g. (3,3), (4,2), (5,1). For read-heavy, W = 4, R = 2 or W = 5, R = 1 makes reads cheaper, at the cost of slower writes and lower write availability." },
  ],
  interview: [
    { q: "How do you achieve strong consistency in a replicated store?", a: "Single leader with synchronous replication and leader reads, quorum reads/writes with R + W > N plus versioning and read repair, or a consensus protocol such as Raft for a replicated log.", bar: "Mentions the latency/availability cost." },
    { q: "Why can't strongly consistent systems stay available during a partition?", a: "To guarantee the latest value, a node must coordinate with a majority; the minority side can't, so it must reject requests rather than risk stale or conflicting data (CAP)." },
    { q: "Does R + W > N always mean linearizable?", a: "Not strictly: sloppy quorums, concurrent writes and partial failures can still produce anomalies. Linearizability needs extra care such as synchronous read repair or consensus." },
  ],
  references: [
    { title: "Designing Data-Intensive Applications, ch. 9 (Kleppmann)", url: "https://dataintensive.net/" },
    { title: "Cassandra docs: Tunable consistency", url: "https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html" },
  ],
};

const EVENTUAL: DeepDive = {
  id: "ds-eventual-consistency",
  title: "Eventual consistency: convergence, conflicts and CRDTs",
  minutes: 22,
  goal: "Explain what eventual consistency guarantees, how replicas converge (read repair, anti-entropy with Merkle trees, hinted handoff), how conflicts are resolved (LWW, version vectors, CRDTs), and how to design UX around staleness.",
  prereqs: ["Consistency models"],
  sections: [
    {
      heading: "Start here: 'it'll catch up'",
      blocks: [
        { kind: "prose", md: "**Eventual consistency**: if no new writes arrive, all replicas will eventually hold the same value. Until then, different readers may see different values.\n\nIt buys low latency and availability under partitions. The two problems it creates: (1) **staleness** and (2) **conflicts**, when two replicas accept different writes to the same item.\n\n**Analogy.** WhatsApp group members editing a shared shopping list offline. When everyone reconnects, the lists must be merged. If Asha added 'milk' and Ravi added 'eggs', easy. If Asha changed 'milk' to '2 milk' and Ravi deleted 'milk', someone needs a rule." },
      ],
    },
    {
      heading: "How replicas converge",
      blocks: [
        { kind: "prose", md: "- **Read repair**: when a read sees replicas disagree, it writes the newest value back to stale ones.\n- **Anti-entropy**: background processes compare replicas using **Merkle trees** (hashes of key ranges), so only differing ranges are exchanged.\n- **Hinted handoff**: if a replica is down, another node stores a 'hint' and forwards the write when it returns.\n- **Gossip**: nodes spread membership and state to random peers until everyone knows." },
      ],
    },
    {
      heading: "Resolving conflicts",
      blocks: [
        { kind: "prose", md: "| Strategy | How | Risk |\n|---|---|---|\n| **Last-writer-wins (LWW)** | Keep the write with the highest timestamp | Clock skew picks the 'wrong' winner; concurrent updates silently lost |\n| **Version vectors** | Each replica's counter per item detects concurrent versions (siblings) | Application must merge siblings |\n| **CRDTs** | Data types whose merge is commutative, associative and idempotent, so replicas always converge | Limited set of types; metadata overhead |\n| **Application merge** | Domain rule (union of cart items, max of counters) | Custom code per type |\n\n**CRDT examples:** G-Counter (each replica increments its own slot; value = sum), PN-Counter (increments and decrements), OR-Set (add/remove with unique tags so 'add wins' after concurrent add/remove), LWW-Register, sequence CRDTs for collaborative text (used by Figma-like and Google Docs-like editors via OT/CRDT)." },
        { kind: "code", caption: "A G-Counter CRDT", code: `record GCounter(Map<String, Long> counts) {
  GCounter increment(String replicaId) {
    var m = new HashMap<>(counts);
    m.merge(replicaId, 1L, Long::sum);
    return new GCounter(m);
  }
  long value() { return counts.values().stream().mapToLong(Long::longValue).sum(); }
  GCounter merge(GCounter other) {               // element-wise max: order and duplicates don't matter
    var m = new HashMap<>(counts);
    other.counts().forEach((k, v) -> m.merge(k, v, Math::max));
    return new GCounter(m);
  }
}` },
        { kind: "callout", tone: "info", title: "Design UX for staleness", md: "Show '1.2K likes', not an exact count. Optimistically update the UI after the user's own action. Label data with 'updated 2 minutes ago'. Avoid eventual consistency where users would make wrong decisions (balance, seat availability at checkout)." },
      ],
    },
  ],
  outcomes: { explain: ["Convergence mechanisms", "LWW vs version vectors vs CRDTs"], implement: ["G-Counter CRDT", "Union merge for a shopping cart"], gaps: ["Clocks behind LWW: clock synchronization lesson"] },
  exercises: [
    { level: "Understand", prompt: "How do CRDTs avoid conflicts?", solution: "Their state and merge function are designed so merging is commutative, associative and idempotent. Replicas can apply updates in any order, any number of times, and still converge to the same value without coordination." },
    { level: "Understand", prompt: "What can go wrong with last-write-wins?", solution: "With skewed clocks, an older write with a later timestamp wins; and with truly concurrent writes, one is silently discarded (e.g. two users adding different items to a cart, one addition lost)." },
    { level: "Design", prompt: "Design conflict handling for an offline-capable shopping cart.", solution: "Model the cart as an OR-Set of line items (or merge by union with per-item quantities as PN-counters). Concurrent adds both survive; removal applies only to the items the remover had seen. Re-validate prices and stock at checkout against the strongly consistent source." },
  ],
  interview: [
    { q: "What does eventual consistency guarantee?", a: "Only that replicas converge if writes stop; it says nothing about how stale a read can be meanwhile. In practice lag is usually milliseconds to seconds.", bar: "Mentions conflict resolution." },
    { q: "How does Cassandra repair divergent replicas?", a: "Read repair on reads, hinted handoff for briefly unavailable nodes, and anti-entropy repair using Merkle trees to sync differing ranges." },
    { q: "When would you choose CRDTs?", a: "For data updated concurrently on multiple replicas or offline clients where you want automatic convergence without coordination: counters, sets, collaborative editing, presence." },
  ],
  references: [
    { title: "Werner Vogels: Eventually Consistent", url: "https://www.allthingsdistributed.com/2008/12/eventually_consistent.html" },
    { title: "crdt.tech: CRDT resources", url: "https://crdt.tech/" },
  ],
};

export const DS_DIVES_1: DeepDive[] = [CAP, PACELC, MODELS, STRONG, EVENTUAL];
