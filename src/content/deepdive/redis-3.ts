import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   REDIS (part 3) — Persistence, replication, Sentinel, Cluster, Lua,
                    distributed locks, Streams, memory management
   ════════════════════════════════════════════════════════════════════ */

const RDB_AOF: DeepDive = {
  id: "redis-rdb-aof",
  title: "RDB and AOF: how Redis saves data to disk",
  minutes: 20,
  goal: "Explain RDB snapshots and the append-only file, how fork and copy-on-write work, AOF fsync policies and rewriting, and what each loses in a crash.",
  prereqs: ["Redis architecture"],
  sections: [
    {
      heading: "Start here: two ways to survive a restart",
      blocks: [
        { kind: "prose", md: "Redis data lives in memory, so a crash or restart would lose it all unless it's saved to disk.\n\n- **RDB (Redis Database file)**: a compact **snapshot** of the whole dataset at a point in time, taken periodically.\n- **AOF (Append Only File)**: a **log of every write command**, replayed on startup to rebuild the data.\n\n**Analogy.** RDB is taking a photo of your whiteboard every hour. AOF is a stenographer writing down every change as it happens. The photo is compact but you lose everything since the last one; the transcript loses almost nothing but is longer to replay." },
      ],
    },
    {
      heading: "RDB: fork and copy-on-write",
      blocks: [
        { kind: "trace", caption: "What happens during BGSAVE", steps: [
          "Redis calls fork(): the child process gets a view of the parent's memory at that instant.",
          "The parent keeps serving clients. The OS uses copy-on-write: memory pages are shared until the parent modifies one, then that page is duplicated.",
          "The child writes the snapshot to a temp file and atomically renames it to dump.rdb.",
          "Write-heavy workloads duplicate many pages during the snapshot, so peak memory can approach 2× the dataset. Leave headroom.",
          "A crash loses all writes since the last completed snapshot (minutes, depending on 'save' rules).",
        ] },
        { kind: "code", caption: "RDB config", code: `save 3600 1 300 100 60 10000   # snapshot if >=1 change in 1h, >=100 in 5min, >=10000 in 1min
dbfilename dump.rdb
rdbcompression yes
# Manual: BGSAVE (background), SAVE (blocks everything; avoid)` },
      ],
    },
    {
      heading: "AOF: the write log",
      blocks: [
        { kind: "prose", md: "Every write command is appended to the AOF. The **fsync policy** decides how often it's forced to disk:\n\n| appendfsync | Durability | Speed |\n|---|---|---|\n| `always` | Lose at most the current command | Slowest (fsync per write) |\n| `everysec` (default) | Lose up to ~1 second | Fast; the usual choice |\n| `no` | OS decides (~30 s) | Fastest, riskiest |\n\nThe log grows forever, so Redis periodically **rewrites** it in the background (`BGREWRITEAOF`, automatic via `auto-aof-rewrite-percentage`) into the minimal commands to rebuild the current state. Since Redis 7, AOF is a **multi-part** set: a base file (RDB or AOF format) plus incremental files, tracked by a manifest." },
        { kind: "callout", tone: "info", title: "Use both", md: "The common production setting is AOF `everysec` (for small loss) **plus** RDB snapshots (for fast restarts, backups and replica sync). With `aof-use-rdb-preamble yes`, the AOF base is itself an RDB snapshot, getting fast loads and fine-grained durability." },
      ],
    },
  ],
  outcomes: { explain: ["RDB snapshots vs AOF logging", "fork + copy-on-write memory cost", "fsync policies"], implement: ["Persistence config for a cache vs a primary store"], gaps: ["Choosing a strategy is in 'Redis persistence trade-offs'"] },
  exercises: [
    { level: "Understand", prompt: "Redis with only RDB (save every 5 minutes) crashes 4 minutes after the last snapshot. What's lost? With AOF everysec?", solution: "RDB only: about 4 minutes of writes. AOF everysec: at most about 1 second of writes." },
    { level: "Debug", prompt: "A 20 GB Redis on a 32 GB machine gets OOM-killed during snapshots under heavy writes. Why?", solution: "fork + copy-on-write: as the parent modifies pages during BGSAVE, they're duplicated, so memory can approach 2× the dataset (40 GB). Leave more headroom (maxmemory well below RAM), reduce write rate during snapshots, disable transparent huge pages (which inflate COW), or snapshot on a replica." },
    { level: "Design", prompt: "Persistence for (a) a pure cache, (b) a session store, (c) a leaderboard that's also stored in Postgres.", solution: "(a) None or occasional RDB for warm restarts. (b) AOF everysec + RDB, plus a replica. (c) RDB is enough since Postgres can rebuild it; AOF if rebuild time is unacceptable." },
  ],
  interview: [
    { q: "RDB vs AOF?", a: "RDB: periodic compact snapshots, fast restarts and backups, but can lose minutes of writes. AOF: logs every write, fsync policy bounds loss to ~1 s or less, larger files and slower replay, needs rewriting. Production often uses both.", bar: "Mentions data-loss windows." },
    { q: "Why can snapshots double memory usage?", a: "fork shares memory pages copy-on-write; every page the parent modifies during the snapshot gets copied, so heavy writes can approach 2× memory." },
    { q: "What is AOF rewriting?", a: "A background process that writes a new compact AOF representing the current dataset (instead of every historical command), then swaps it in, keeping the file from growing forever." },
  ],
  references: [{ title: "Redis docs: Persistence", url: "https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/" }],
};

const PERSISTENCE: DeepDive = {
  id: "redis-persistence",
  title: "Redis persistence trade-offs: how much can you afford to lose?",
  minutes: 16,
  goal: "Pick a persistence and replication setup from the data's loss tolerance and restart-time needs, and know Redis's durability limits compared with a database.",
  prereqs: ["RDB and AOF", "Redis replication (helpful)"],
  sections: [
    {
      heading: "Start here: decide by what losing data costs",
      blocks: [
        { kind: "prose", md: "There's no single right setting; it depends on **what happens if the last few seconds (or all) of data vanish** and **how long a restart may take**.\n\n**Analogy.** Insurance. You don't insure a paper cup; you do insure your car. Pick the policy that matches the value of what's covered." },
        { kind: "prose", md: "| Data | Loss tolerance | Setup |\n|---|---|---|\n| Pure cache (rebuildable from DB) | Total loss OK | No persistence (or RDB for warm restart); maybe a replica for availability |\n| Rate-limit counters | Losing recent counts OK | No persistence or RDB |\n| Sessions, carts | A second or two OK, total loss annoying | AOF everysec + RDB + replica with failover |\n| Leaderboard backed by DB | Can rebuild, but slowly | RDB + replica |\n| Queue / Streams as the only copy | Very low | AOF everysec (or always) + replicas + WAIT, or use a durable broker/DB instead |" },
      ],
    },
    {
      heading: "The limits",
      blocks: [
        { kind: "prose", md: "- **Replication is asynchronous**: a write acknowledged by the primary can be lost if it fails before the replica receives it, even with AOF on the primary.\n- `WAIT numreplicas timeout` makes the client wait until N replicas acknowledged the write, which narrows the window but isn't a full consensus guarantee (a failover can still pick a lagging replica).\n- `WAITAOF` (Redis 7.2) waits until the write is fsynced to the AOF locally and/or on replicas.\n- For strongly durable in-memory storage, managed options like **Amazon MemoryDB** use a distributed transaction log; otherwise keep the source of truth in a database." },
        { kind: "callout", tone: "warn", title: "Restart time", md: "Loading a large AOF can take minutes per tens of GB. RDB loads faster. During loading Redis doesn't serve normal traffic, so plan for failover to a replica rather than waiting for a restart." },
      ],
    },
    {
      heading: "Backups",
      blocks: [
        { kind: "prose", md: "- Copy RDB files off the machine regularly (to S3) and test restores.\n- Take backups from a replica to avoid fork cost on the primary.\n- Persistence protects against process restarts, not against a mistaken `FLUSHALL`: backups and ACLs (disable or rename dangerous commands) do." },
      ],
    },
  ],
  outcomes: { explain: ["Matching persistence to loss tolerance", "Async replication's loss window", "WAIT and WAITAOF"], implement: ["Persistence plans per data type"], gaps: ["Failover mechanics are in 'Redis Sentinel'"] },
  exercises: [
    { level: "Design", prompt: "A team wants to use Redis Streams as the only store for payment events. What do you advise?", solution: "Payment events must not be lost. Async replication and AOF everysec still leave loss windows. Store the source of truth in a durable DB or Kafka with acks=all; if Redis is used, enable AOF, replicas, WAIT/WAITAOF and accept it's a buffer, not the ledger." },
    { level: "Understand", prompt: "Does AOF appendfsync always guarantee no data loss on failover?", solution: "No. It protects the primary's own disk, but failover promotes a replica that may not have received the last writes (async replication). Those writes are lost unless WAIT confirmed replication." },
    { level: "Design", prompt: "A pure cache in front of Postgres: what persistence would you choose and why?", solution: "None (or occasional RDB for a warm restart). The data is rebuildable, persistence costs fork memory and disk I/O, and availability is better served by a replica and good fallback to the database." },
  ],
  interview: [
    { q: "How do you choose Redis persistence?", a: "By loss tolerance and restart time: none for pure caches, RDB for rebuildable data, AOF everysec + RDB + replicas for data that must survive restarts, and a real database or Kafka for data that must never be lost.", bar: "Ties choice to data value." },
    { q: "Can Redis lose acknowledged writes?", a: "Yes: within the fsync window, and on failover because replication is asynchronous. WAIT and WAITAOF reduce but don't fully eliminate this." },
    { q: "What does WAIT do?", a: "Blocks the client until the preceding writes are acknowledged by at least N replicas or a timeout passes, returning how many acknowledged." },
  ],
  references: [{ title: "Redis docs: Persistence", url: "https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/" }],
};

const REPLICATION: DeepDive = {
  id: "redis-replication",
  title: "Redis replication: primary, replicas and resync",
  minutes: 18,
  goal: "Explain asynchronous primary-replica replication, full vs partial resync, replica reads and lag, and the settings that keep replicas healthy.",
  prereqs: ["RDB and AOF"],
  sections: [
    {
      heading: "Start here: live copies",
      blocks: [
        { kind: "prose", md: "A Redis **replica** is a live copy of a **primary**. The primary streams every write command to its replicas; replicas are read-only by default. Replicas give you read scaling, a hot standby for failover, and a place to take backups.\n\n**Analogy.** A lecturer speaking while students take notes. If the lecturer leaves, a student with good notes can carry on, though they might have missed the last sentence." },
        { kind: "code", caption: "Setting up", code: `# On the replica
replicaof 10.0.0.5 6379
masterauth <password>
replica-read-only yes

# Check
INFO replication   # role, connected_slaves, master_repl_offset, slave lag` },
      ],
    },
    {
      heading: "Full vs partial resync",
      blocks: [
        { kind: "prose", md: "- **Full sync**: a new or far-behind replica asks the primary for everything. The primary does a BGSAVE (fork), streams the RDB, then sends the writes that happened meanwhile. Expensive on large datasets.\n- **Partial sync (PSYNC)**: if a replica briefly disconnects, it reconnects with its replication ID and offset; if the missing writes are still in the primary's **replication backlog** (a ring buffer), only those are sent.\n- Size `repl-backlog-size` so typical network blips (seconds to minutes of writes) fit, avoiding repeated full syncs.\n- `repl-diskless-sync yes` streams the snapshot straight to the socket without writing to disk first." },
        { kind: "callout", tone: "warn", title: "Replica lag and reads", md: "Replication is asynchronous; replicas can be behind. Reads from replicas may be stale, and a replica that's far behind can be promoted on failover and lose writes. `min-replicas-to-write 1` + `min-replicas-max-lag 10` makes the primary refuse writes if no replica is reasonably current, limiting loss in a partition." },
      ],
    },
    {
      heading: "Topologies",
      blocks: [
        { kind: "prose", md: "- One primary, 1–2 replicas: the standard HA setup (with Sentinel or a managed service).\n- Chained replicas (replica of a replica) reduce load on the primary for many readers.\n- In Redis Cluster each shard primary has its own replicas.\n- Spring/Lettuce can route reads to replicas with `ReadFrom.REPLICA_PREFERRED`." },
      ],
    },
  ],
  outcomes: { explain: ["Async replication", "Full sync vs PSYNC and the backlog", "Replica lag risks"], implement: ["replicaof, backlog sizing, min-replicas-to-write", "Lettuce replica reads"], gaps: ["Automatic failover is in 'Redis Sentinel'"] },
  exercises: [
    { level: "Debug", prompt: "A replica repeatedly does full resyncs after short network glitches, spiking primary memory. Why?", solution: "The replication backlog is too small: during the glitch more writes happen than fit in the ring buffer, so partial resync isn't possible. Increase repl-backlog-size to cover typical outage duration × write rate." },
    { level: "Design", prompt: "A read-heavy leaderboard needs 300k reads/s. One primary does 100k. Plan it.", solution: "Add replicas (e.g. 3–4) and route reads to them with replica-preferred reads, accepting milliseconds of lag; keep writes on the primary. Add short local caching for the top-10 view." },
    { level: "Understand", prompt: "What does min-replicas-to-write protect against?", solution: "A primary isolated from its replicas (network partition) continuing to accept writes that will be lost when a replica is promoted elsewhere. With the setting, it stops accepting writes if not enough replicas are connected with acceptable lag." },
  ],
  interview: [
    { q: "How does Redis replication work?", a: "Asynchronously: the primary streams write commands to replicas. New replicas do a full sync via an RDB snapshot; reconnecting replicas use partial resync from the replication backlog when possible.", bar: "Mentions async and the backlog." },
    { q: "Can you read from Redis replicas?", a: "Yes, for read scaling, but data can be slightly stale. Use it for tolerant reads and keep read-your-writes paths on the primary." },
    { q: "Why might a Redis failover lose data?", a: "Because replicas lag asynchronously; writes acknowledged by the old primary but not yet replicated disappear when a replica is promoted." },
  ],
  references: [{ title: "Redis docs: Replication", url: "https://redis.io/docs/latest/operate/oss_and_stack/management/replication/" }],
};

const SENTINEL: DeepDive = {
  id: "redis-sentinel",
  title: "Redis Sentinel: automatic failover for a primary and replicas",
  minutes: 18,
  goal: "Explain how Sentinel detects failure (subjective/objective down, quorum), elects a leader and promotes a replica, and how clients discover the new primary.",
  prereqs: ["Redis replication"],
  sections: [
    {
      heading: "Start here: a watchtower",
      blocks: [
        { kind: "prose", md: "**Sentinel** is a set of small processes that watch a Redis primary and its replicas. If the primary dies, Sentinels agree on it, pick a replica, promote it to primary, reconfigure the other replicas, and tell clients where the new primary is.\n\n**Analogy.** Three lifeguards watching a pool's head coach. If two of them agree the coach has collapsed, they appoint the assistant coach as the new head and announce it over the loudspeaker." },
      ],
    },
    {
      heading: "How failover happens",
      blocks: [
        { kind: "trace", caption: "Failover sequence", steps: [
          "Each Sentinel pings the primary. No valid reply for down-after-milliseconds → that Sentinel marks it subjectively down (SDOWN).",
          "Sentinels ask each other. If at least 'quorum' agree → objectively down (ODOWN).",
          "Sentinels elect a leader among themselves (needs a majority of all Sentinels).",
          "The leader picks the best replica: by replica-priority, then most replication offset (least behind), then run id.",
          "It sends REPLICAOF NO ONE to that replica, then points other replicas at it.",
          "Clients asking Sentinel 'who is the primary for mymaster?' now get the new address. Typical failover: a few seconds to tens of seconds.",
        ] },
        { kind: "code", caption: "sentinel.conf and Spring client", code: `# sentinel.conf (run 3 Sentinels on separate machines/AZs)
sentinel monitor mymaster 10.0.0.5 6379 2      # quorum = 2
sentinel down-after-milliseconds mymaster 5000
sentinel failover-timeout mymaster 60000
sentinel parallel-syncs mymaster 1

# Spring Boot (Lettuce discovers the primary through Sentinel)
spring.data.redis.sentinel.master=mymaster
spring.data.redis.sentinel.nodes=10.0.1.1:26379,10.0.1.2:26379,10.0.1.3:26379` },
      ],
    },
    {
      heading: "Pitfalls",
      blocks: [
        { kind: "prose", md: "- **Run at least 3 Sentinels** on independent failure domains; 2 can't form a majority if one fails.\n- **Split brain**: during a partition the old primary may keep accepting writes from clients on its side; when it rejoins as a replica, those writes are discarded. `min-replicas-to-write` limits this.\n- Clients must be Sentinel-aware (Lettuce, Jedis, redis-py) or use a stable endpoint; hard-coding the primary's IP defeats failover.\n- Sentinel gives HA for **one** dataset on one primary. For sharding across many primaries, use **Redis Cluster**, which has failover built in." },
      ],
    },
  ],
  outcomes: { explain: ["SDOWN, ODOWN, quorum and leader election", "Replica selection", "Split-brain risk"], implement: ["Sentinel config and Spring client setup"], gaps: ["Sharding is in 'Redis Cluster'"] },
  exercises: [
    { level: "Understand", prompt: "You run 3 Sentinels with quorum 2. One Sentinel host dies. Can failover still happen?", solution: "Yes: 2 Sentinels can still agree the primary is down (quorum 2) and form a majority (2 of 3) to elect a leader and perform the failover." },
    { level: "Debug", prompt: "After a failover, the app keeps writing to the old primary IP and gets READONLY errors. Why?", solution: "The app connects directly to a fixed IP instead of asking Sentinel. The old primary rejoined as a replica (read-only). Configure the client with Sentinel nodes and the master name so it discovers and follows the current primary." },
    { level: "Design", prompt: "Sentinel or Cluster for a 10 GB session store with high availability needs?", solution: "Sentinel (or a managed primary/replica service): the data fits on one node, so sharding adds complexity without benefit; Sentinel provides automatic failover. Choose Cluster when data or throughput exceeds one node." },
  ],
  interview: [
    { q: "How does Redis Sentinel perform failover?", a: "Sentinels monitor the primary; when a quorum agrees it's down, they elect a leader Sentinel which promotes the most up-to-date suitable replica, repoints the others, and publishes the new primary address to clients.", bar: "Mentions quorum and client discovery." },
    { q: "Why do you need at least three Sentinels?", a: "Failover needs a majority to authorise; with three, one can fail and two still form a majority. With two, a single failure blocks failover." },
    { q: "Sentinel vs Cluster?", a: "Sentinel provides HA for a single primary's dataset. Cluster shards data across multiple primaries and includes its own failover, for datasets or throughput beyond one node." },
  ],
  references: [{ title: "Redis docs: High availability with Sentinel", url: "https://redis.io/docs/latest/operate/oss_and_stack/management/sentinel/" }],
};

const CLUSTER: DeepDive = {
  id: "redis-cluster",
  title: "Redis Cluster: sharding with hash slots",
  minutes: 22,
  goal: "Explain how Redis Cluster shards keys over 16,384 hash slots, how clients route with MOVED/ASK redirects, hash tags for multi-key operations, resharding and built-in failover.",
  prereqs: ["Redis replication", "Redis Sentinel"],
  sections: [
    {
      heading: "Start here: splitting the data across primaries",
      blocks: [
        { kind: "prose", md: "When data or traffic exceeds one machine, **Redis Cluster** splits the keyspace across several primaries (shards), each with its own replicas. Every key maps to one of **16,384 hash slots**: `slot = CRC16(key) mod 16384`. Each primary owns a range of slots.\n\n**Analogy.** A huge library split into floors by call-number range. Any librarian can tell you 'that's on floor 3', and if a section moves floors, you're redirected." },
        { kind: "trace", caption: "A request in a 3-shard cluster", steps: [
          "Slots: A owns 0–5460, B owns 5461–10922, C owns 10923–16383.",
          "Client wants GET user:42. CRC16('user:42') mod 16384 = 7,326, which belongs to B.",
          "A smart client (Lettuce, Jedis Cluster) caches the slot map and sends the command straight to B.",
          "If the client's map is stale, the node replies MOVED 7326 10.0.0.6:6379; the client updates its map and retries.",
          "During resharding of that slot, a node may reply ASK, meaning 'try the target node for this one request'.",
        ] },
      ],
    },
    {
      heading: "Multi-key operations and hash tags",
      blocks: [
        { kind: "prose", md: "Commands touching several keys (MGET, MULTI/EXEC, Lua scripts, SINTER, RENAME) work only if all keys are in the **same slot**. Otherwise you get `CROSSSLOT` errors.\n\n**Hash tags** fix this: if a key contains `{...}`, only the part inside braces is hashed. `cart:{42}` and `cart:{42}:coupons` share a slot.\n\nUse tags deliberately: tagging too much onto one value (e.g. `{global}`) recreates a hot shard." },
        { kind: "code", caption: "Spring Boot cluster config", code: `spring.data.redis.cluster.nodes=10.0.0.5:6379,10.0.0.6:6379,10.0.0.7:6379
spring.data.redis.cluster.max-redirects=3
# Lettuce: refresh topology periodically and on MOVED/ASK
spring.data.redis.lettuce.cluster.refresh.adaptive=true
spring.data.redis.lettuce.cluster.refresh.period=30s` },
      ],
    },
    {
      heading: "Resharding and failover",
      blocks: [
        { kind: "prose", md: "- **Adding a shard**: move some slots to the new node (`redis-cli --cluster reshard` / `rebalance`). Keys migrate slot by slot while serving traffic (ASK redirects cover keys mid-move).\n- **Failover**: nodes gossip over a cluster bus; if a majority of primaries agree a primary is unreachable, one of its replicas is promoted. No Sentinel needed.\n- **Availability rule**: by default, if any slot has no reachable primary, the cluster stops accepting writes (`cluster-require-full-coverage yes`) to avoid serving partial data.\n- **Limits**: only database 0, cross-slot operations restricted, client must support cluster mode, and big keys can't be split." },
        { kind: "callout", tone: "info", title: "Why hash slots instead of consistent hashing?", md: "A fixed number of slots makes ownership explicit and easy to move: resharding just reassigns slot ranges, and every node knows the full slot map. It's a form of fixed partitioning with a mapping table." },
      ],
    },
  ],
  outcomes: { explain: ["16,384 hash slots and CRC16", "MOVED vs ASK", "Hash tags and CROSSSLOT", "Built-in failover"], implement: ["Cluster client config", "Hash-tagged key design"], gaps: ["Hot keys in a cluster are in 'Hot keys'"] },
  exercises: [
    { level: "Debug", prompt: "A Lua script using `KEYS[1] = cart:42` and `KEYS[2] = stock:BK-101` fails with CROSSSLOT in Cluster. Fix it.", solution: "The keys hash to different slots. Redesign so the script only touches keys sharing a hash tag (e.g. everything about one cart: `cart:{42}`, `cart:{42}:reservations`), or split the operation into per-slot steps with application-level coordination." },
    { level: "Understand", prompt: "What's the difference between MOVED and ASK?", solution: "MOVED means the slot permanently lives on another node: update the slot map and send future requests there. ASK means the slot is migrating: send just this request to the target node (preceded by ASKING) without updating the map." },
    { level: "Design", prompt: "A 120 GB dataset with 400k ops/s. Design the cluster.", solution: "E.g. 6 primaries (~20 GB and ~70k ops/s each, leaving headroom), each with one replica in a different AZ, smart cluster-aware clients, keys designed with hash tags only where multi-key atomicity is needed, and monitoring per-shard memory and CPU for imbalance." },
  ],
  interview: [
    { q: "How does Redis Cluster shard data?", a: "Keys map to one of 16,384 hash slots via CRC16(key) mod 16384; slots are assigned to primaries. Clients route by slot, following MOVED/ASK redirects; replicas per shard provide failover.", bar: "Mentions slots and redirects." },
    { q: "What are hash tags for?", a: "Forcing related keys into the same slot by hashing only the substring inside {}, so multi-key commands, transactions and Lua scripts work across them." },
    { q: "What happens when a shard's primary fails?", a: "Other primaries detect it via gossip; with a majority agreeing, one of its replicas is promoted. If no replica exists, its slots are unavailable and by default the cluster stops accepting writes." },
  ],
  references: [{ title: "Redis docs: Scaling with Redis Cluster", url: "https://redis.io/docs/latest/operate/oss_and_stack/management/scaling/" }],
};

const LUA: DeepDive = {
  id: "redis-lua",
  title: "Lua scripting: atomic server-side logic",
  minutes: 20,
  goal: "Write Lua scripts (EVAL/EVALSHA or Redis Functions) for atomic check-and-act logic, pass keys correctly for Cluster, and keep scripts fast.",
  prereqs: ["Redis transactions"],
  sections: [
    {
      heading: "Start here: run your logic inside Redis",
      blocks: [
        { kind: "prose", md: "A **Lua script** runs on the Redis server **atomically**: no other command runs until it finishes. That lets you read a value, decide, and write, all in one step and one network round trip, with no race.\n\n**Analogy.** Instead of phoning a bank clerk three times ('what's my balance?', 'OK, withdraw 500', 'now log it'), you hand them one written instruction: 'if balance ≥ 500, withdraw and log; otherwise refuse'. They do it all before serving anyone else." },
        { kind: "code", caption: "Sliding-window rate limiter as one script", code: `-- KEYS[1] = rl:<user>   ARGV[1] = now(ms)  ARGV[2] = window(ms)  ARGV[3] = limit  ARGV[4] = requestId
redis.call('ZREMRANGEBYSCORE', KEYS[1], 0, tonumber(ARGV[1]) - tonumber(ARGV[2]))
local count = redis.call('ZCARD', KEYS[1])
if count < tonumber(ARGV[3]) then
  redis.call('ZADD', KEYS[1], ARGV[1], ARGV[4])
  redis.call('PEXPIRE', KEYS[1], ARGV[2])
  return 1        -- allowed
end
return 0          -- rejected` },
        { kind: "code", caption: "Calling it from Spring", code: `private static final RedisScript<Long> RATE_LIMIT =
    RedisScript.of(new ClassPathResource("scripts/rate_limit.lua"), Long.class);

boolean allowed = redis.execute(RATE_LIMIT, List.of("rl:" + userId),
        String.valueOf(System.currentTimeMillis()), "60000", "100", UUID.randomUUID().toString()) == 1L;
// Spring uses EVALSHA and falls back to EVAL if the script isn't cached yet.` },
      ],
    },
    {
      heading: "Rules for good scripts",
      blocks: [
        { kind: "prose", md: "- **Declare every key in KEYS**, never build key names inside the script. Cluster routes by KEYS, and all must be in one slot (hash tags).\n- **Keep scripts short**: they block the whole server. `lua-time-limit` / `busy-reply-threshold` (5 s) only lets you kill a read-only script; avoid loops over big collections.\n- **Deterministic writes**: since Redis 5, scripts are replicated as their effects, so time and randomness are allowed, but pass time as an argument for testability.\n- **Use EVALSHA**: load once (`SCRIPT LOAD`), call by SHA to avoid sending the source each time.\n- **Redis Functions** (Redis 7, `FUNCTION LOAD` / `FCALL`) store named libraries persistently and replicate them: a cleaner home for production scripts." },
        { kind: "callout", tone: "warn", title: "No rollback here either", md: "If a script errors halfway, the writes already made stay applied. Validate inputs at the top before writing." },
      ],
    },
    {
      heading: "Common uses",
      blocks: [
        { kind: "prose", md: "- Rate limiters (fixed window with INCR+EXPIRE, sliding window, token bucket)\n- Safe lock release: delete only if the value equals my token\n- Inventory reservation: decrement only if enough stock, and record the reservation\n- Compare-and-set with versions\n- Atomic 'pop from sorted set where score ≤ now' for delayed jobs" },
      ],
    },
  ],
  outcomes: { explain: ["Atomicity of scripts", "KEYS vs ARGV and Cluster rules", "Why long scripts are dangerous"], implement: ["Rate limiter script", "Spring RedisScript with EVALSHA", "Redis Functions"], gaps: ["Locks specifically are in 'Distributed locks'"] },
  exercises: [
    { level: "Implement", prompt: "Write a script that reserves `qty` units of stock only if enough are available.", solution: "`local s = tonumber(redis.call('GET', KEYS[1]) or '0'); local q = tonumber(ARGV[1]); if s >= q then redis.call('DECRBY', KEYS[1], q); return 1 end; return 0`. Call with KEYS[1] = stock:<sku>." },
    { level: "Implement", prompt: "Write the safe lock-release script.", solution: "`if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) else return 0 end`. It deletes the lock only if it still holds this client's token." },
    { level: "Debug", prompt: "A script loops over SMEMBERS of a set with 2 million items, and during it all clients time out. Fix it.", solution: "The script blocks the single thread for the whole loop. Don't process huge collections in Lua: iterate with SSCAN from the client in batches, or restructure data so the script touches a bounded number of elements." },
  ],
  interview: [
    { q: "Why use Lua scripts in Redis?", a: "To run multi-step read-decide-write logic atomically on the server in one round trip, avoiding races and network chatter: rate limiters, safe lock release, conditional updates.", bar: "Mentions atomicity and round trips." },
    { q: "What are the risks?", a: "Long scripts block all clients; no rollback on mid-script errors; keys must be declared and co-located in Cluster; scripts must be managed and versioned." },
    { q: "EVAL vs EVALSHA vs Functions?", a: "EVAL sends the source every time; EVALSHA calls a cached script by hash; Functions (Redis 7) store named, persistent, replicated libraries called with FCALL." },
  ],
  references: [{ title: "Redis docs: Scripting with Lua", url: "https://redis.io/docs/latest/develop/interact/programmability/eval-intro/" }],
};

const LOCKS: DeepDive = {
  id: "redis-distributed-locks",
  title: "Distributed locks with Redis: doing it safely",
  minutes: 24,
  goal: "Implement a Redis lock correctly (SET NX PX with a unique token, compare-and-delete release, renewal), understand why locks can still fail (pauses, failover), and use fencing tokens or the database when correctness matters.",
  prereqs: ["Redis strings", "Lua scripting"],
  sections: [
    {
      heading: "Start here: only one worker at a time",
      blocks: [
        { kind: "prose", md: "Sometimes only one instance of a service should do something at a time: run the nightly settlement job, refresh a token, process a given user's import. A **distributed lock** lets instances on different machines agree on who holds the right.\n\n**Analogy.** A single bathroom key on a hook at reception. Whoever has the key uses the bathroom; you must return it, and if someone walks off with it, reception has a spare that 'expires' after a while." },
        { kind: "code", caption: "Correct acquire and release", code: `// Acquire: set only if absent, with an expiry, and a token unique to this holder
String token = UUID.randomUUID().toString();
Boolean ok = redis.opsForValue().setIfAbsent("lock:settlement", token, Duration.ofSeconds(30));
if (!Boolean.TRUE.equals(ok)) return;                 // someone else holds it

try {
    runSettlement();
} finally {
    // Release only if we still own it (compare-and-delete in one atomic step)
    redis.execute(RELEASE_SCRIPT, List.of("lock:settlement"), token);
}
// RELEASE_SCRIPT:
// if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end return 0` },
      ],
    },
    {
      heading: "The three classic bugs",
      blocks: [
        { kind: "prose", md: "1. **No expiry**: the holder crashes and the lock is held forever. Always set a TTL atomically with the lock (`SET NX PX`).\n2. **Releasing someone else's lock**: holder A runs longer than the TTL, the lock expires, B acquires it, then A finishes and DELs B's lock. The token + compare-and-delete prevents this.\n3. **Work outlives the lock**: A pauses (GC, slow network) past the TTL, B takes the lock, and both now do the work. Renew the lease while working (a 'watchdog', as Redisson does), but renewal can't save you from a pause that happens right before a write." },
        { kind: "trace", caption: "Why a lease alone can't guarantee mutual exclusion", steps: [
          "Client A acquires the lock (TTL 30 s) and starts writing to storage.",
          "A hits a 40-second stop-the-world GC pause.",
          "The lock expires; client B acquires it and writes to storage.",
          "A wakes up, still believing it holds the lock, and writes too. Corruption.",
          "Fix: fencing tokens. The lock service hands out an increasing number with each grant (33 for A, 34 for B). Storage rejects writes with a token lower than the highest it has seen, so A's late write (33) is refused.",
        ] },
      ],
    },
    {
      heading: "Redlock, Redisson and alternatives",
      blocks: [
        { kind: "prose", md: "- **Single Redis instance** locks are lost if that Redis fails over before the lock key replicated.\n- **Redlock** acquires the lock on a majority of N independent Redis nodes; it's debated (Martin Kleppmann's critique: it depends on timing assumptions and offers no fencing), so don't rely on it for correctness-critical mutual exclusion.\n- **Redisson** (Java) provides `RLock` with watchdog renewal, reentrancy and fair locks: convenient for efficiency locks.\n- **When correctness matters** (money, unique allocation): use the database (row locks, unique constraints, `SELECT FOR UPDATE`, Postgres advisory locks) or a consensus system (ZooKeeper, etcd) with fencing.\n\n**Rule of thumb:** a Redis lock is fine for *efficiency* (avoid doing the same work twice; occasional duplicates are harmless). For *correctness*, make the protected operation itself safe (idempotent, constrained, fenced)." },
      ],
    },
  ],
  outcomes: { explain: ["SET NX PX with tokens", "Why leases can't fully guarantee exclusion", "Fencing tokens", "Efficiency vs correctness locks"], implement: ["Acquire/release with compare-and-delete", "Redisson RLock with watchdog"], gaps: ["Consensus-based locking is in 'Distributed locking' (distributed systems)"] },
  exercises: [
    { level: "Debug", prompt: "A job lock uses `SETNX lock 1` then `EXPIRE lock 30`. Once, the lock never expired and the job stopped running for days. Why?", solution: "The process crashed between SETNX and EXPIRE, leaving a lock with no TTL. Use a single atomic `SET lock <token> NX PX 30000`." },
    { level: "Design", prompt: "Several instances process 'generate monthly invoice for customer X'. Duplicate invoices would be a serious bug. Is a Redis lock enough?", solution: "No. Use a Redis lock to avoid wasted work, but guarantee correctness in the database: a unique constraint on (customer_id, month) for invoices, so a second attempt fails or is a no-op, regardless of lock timing." },
    { level: "Understand", prompt: "How does a fencing token prevent a paused client from corrupting data?", solution: "Each lock grant carries a monotonically increasing number. The storage remembers the highest token used and rejects writes with lower tokens. A client that paused and lost its lock has an old token, so its late writes are rejected." },
  ],
  interview: [
    { q: "How do you implement a distributed lock with Redis?", a: "SET key token NX PX ttl to acquire atomically with expiry; release with a Lua compare-and-delete so you only delete your own lock; renew the lease for long work; use fencing or DB constraints if correctness depends on exclusivity.", bar: "Mentions token, TTL and the limits." },
    { q: "What's wrong with Redlock?", a: "Critics argue it relies on bounded clock drift, network delay and process pauses, and doesn't provide fencing tokens, so a paused client can still act after its lock expired. It's fine for efficiency, risky for correctness." },
    { q: "Efficiency lock vs correctness lock?", a: "Efficiency locks prevent duplicate work where occasional duplicates are harmless (Redis is fine). Correctness locks protect invariants where duplicates are bugs; use consensus systems with fencing, or make the operation safe in the database." },
  ],
  references: [
    { title: "Redis docs: Distributed locks with Redis", url: "https://redis.io/docs/latest/develop/clients/patterns/distributed-locks/" },
    { title: "Martin Kleppmann: How to do distributed locking", url: "https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html" },
  ],
};

const STREAMS: DeepDive = {
  id: "redis-streams",
  title: "Redis Streams: a durable log with consumer groups",
  minutes: 22,
  goal: "Use Redis Streams for lightweight durable messaging: XADD, consumer groups, XREADGROUP, acknowledgements, pending entries, claiming stuck messages and trimming.",
  prereqs: ["Redis lists", "Kafka consumer groups (helpful)"],
  sections: [
    {
      heading: "Start here: a mini-Kafka inside Redis",
      blocks: [
        { kind: "prose", md: "A **stream** is an append-only log of entries, each with an auto-generated id (`<ms-timestamp>-<seq>`) and field-value pairs. Unlike Pub/Sub, entries are **stored**; unlike lists, many consumer groups can read the same stream, and each tracks its own progress with acknowledgements.\n\n**Analogy.** A shared order book in a restaurant kitchen. Each station (consumer group) works through the same book, each cook (consumer) takes the next ticket, ticks it off when done, and unfinished tickets stay visible for someone else to pick up." },
        { kind: "code", caption: "Producing and consuming", code: `XADD orders MAXLEN ~ 1000000 * orderId 9f2 total 3200     # append; trim to ~1M entries
XGROUP CREATE orders invoicing $ MKSTREAM                     # group starts at new entries

# Consumer 'worker-1' in group 'invoicing': read up to 10 new entries, block 5 s
XREADGROUP GROUP invoicing worker-1 COUNT 10 BLOCK 5000 STREAMS orders >
# ... process ...
XACK orders invoicing 1734850000000-0                         # done

XPENDING orders invoicing - + 10                              # delivered but not acked
XAUTOCLAIM orders invoicing worker-2 60000 0-0 COUNT 10       # take entries idle > 60 s` },
      ],
    },
    {
      heading: "Reliability model",
      blocks: [
        { kind: "prose", md: "- Each group has a **last-delivered id** and a **Pending Entries List (PEL)**: entries delivered to a consumer but not yet acknowledged.\n- If a consumer crashes, its entries stay pending. Another consumer reclaims them with `XAUTOCLAIM` (or `XCLAIM`) after an idle timeout: at-least-once delivery, so handlers must be idempotent.\n- The delivery count per entry lets you move poison messages to a dead-letter stream after N attempts.\n- On restart, a consumer first reads its own pending entries (`XREADGROUP ... STREAMS orders 0`) before new ones (`>`).\n- **Trimming**: `MAXLEN ~ N` or `MINID` keeps memory bounded (the `~` allows efficient approximate trimming)." },
        { kind: "code", caption: "Spring Data Redis stream listener", code: `@Bean
Subscription orderSubscription(RedisConnectionFactory cf, StringRedisTemplate redis) {
    var options = StreamMessageListenerContainer.StreamMessageListenerContainerOptions.builder()
        .pollTimeout(Duration.ofSeconds(1)).build();
    var container = StreamMessageListenerContainer.create(cf, options);
    var sub = container.receive(
        Consumer.from("invoicing", hostname()),
        StreamOffset.create("orders", ReadOffset.lastConsumed()),
        message -> {
            invoices.createIfAbsent(message.getValue().get("orderId"));       // idempotent
            redis.opsForStream().acknowledge("orders", "invoicing", message.getId());
        });
    container.start();
    return sub;
}` },
      ],
    },
    {
      heading: "Streams vs Kafka",
      blocks: [
        { kind: "prose", md: "| Redis Streams | Kafka |\n|---|---|\n| In memory (persisted via AOF/RDB), bounded by RAM | On disk, retention of days to forever |\n| Very low latency, simple to run if you already have Redis | Very high throughput, partitions across brokers |\n| One stream lives on one shard (in Cluster): scale by many streams | Partitions spread a topic across brokers |\n| Per-entry acks and claiming | Per-partition offsets |\n\nGood fits for Streams: background jobs, notifications, activity feeds, lightweight event buses, IoT ingestion at moderate scale. Use Kafka for large, long-retention event backbones." },
      ],
    },
  ],
  outcomes: { explain: ["Stream entries and ids", "Consumer groups, PEL and acknowledgements", "Streams vs Kafka vs Pub/Sub"], implement: ["XADD/XREADGROUP/XACK", "Reclaiming stuck entries with XAUTOCLAIM", "Spring stream listener"], gaps: ["Durability depends on 'Redis persistence trade-offs'"] },
  exercises: [
    { level: "Implement", prompt: "Design poison-message handling for a stream consumer group.", solution: "Periodically run XPENDING with details; for entries whose delivery count exceeds, say, 5, XADD them to `orders:dead` with error info and XACK them in the main group. Other stuck entries are reclaimed with XAUTOCLAIM after an idle timeout and retried." },
    { level: "Debug", prompt: "A stream's memory keeps growing even though all groups acknowledge entries. Why?", solution: "Acknowledging doesn't delete entries from the stream; it only clears them from the group's pending list. Trim the stream with MAXLEN/MINID on XADD or periodically (XTRIM)." },
    { level: "Understand", prompt: "Why must stream consumers be idempotent?", solution: "Entries are delivered at-least-once: a consumer may process an entry and crash before XACK, after which another consumer claims and processes it again." },
  ],
  interview: [
    { q: "How do Redis Streams consumer groups work?", a: "Each group tracks the last delivered id and a pending entries list. Consumers read new entries with XREADGROUP, acknowledge with XACK; unacknowledged entries can be reclaimed by others with XAUTOCLAIM. Delivery is at-least-once.", bar: "Mentions PEL and claiming." },
    { q: "Redis Streams or Kafka?", a: "Streams for lightweight, low-latency queues and event flows that fit in memory, especially when Redis is already present. Kafka for high-volume, long-retention, partitioned event streaming and replay at scale." },
    { q: "How do you keep a stream from using all memory?", a: "Trim with XADD MAXLEN ~ N or MINID, or periodic XTRIM, based on how much history consumers need." },
  ],
  references: [{ title: "Redis docs: Streams", url: "https://redis.io/docs/latest/develop/data-types/streams/" }],
};

const MEMORY: DeepDive = {
  id: "redis-memory",
  title: "Redis memory management: encodings, fragmentation and sizing",
  minutes: 20,
  goal: "Estimate and reduce Redis memory use (compact encodings, key and value design), read INFO memory, handle fragmentation, and size instances with headroom.",
  prereqs: ["Eviction: LRU and LFU", "RDB and AOF"],
  sections: [
    {
      heading: "Start here: where the bytes go",
      blocks: [
        { kind: "prose", md: "Every key costs more than its raw data: a dictionary entry, an object header, the key string, the value, and allocator rounding. Tiny values can cost 50–100 bytes of overhead each, so 100 million tiny keys can use many GB.\n\n**Analogy.** Packing for a trip. Fifty tiny items each in its own box wastes most of the suitcase on cardboard; putting them in one organiser holds the same things in far less space." },
        { kind: "code", caption: "Inspecting memory", code: `INFO memory
# used_memory_human:        5.12G   <- data + overhead as allocated
# used_memory_rss_human:    6.40G   <- what the OS sees
# mem_fragmentation_ratio:  1.25    <- rss / used
# maxmemory_human:          7.00G

MEMORY USAGE user:42            # bytes for one key
MEMORY DOCTOR                   # advice
redis-cli --bigkeys             # largest keys per type
redis-cli --memkeys             # keys by memory usage` },
      ],
    },
    {
      heading: "Reducing memory",
      blocks: [
        { kind: "prose", md: "- **Compact encodings**: small hashes, lists, sets and sorted sets use a packed **listpack** (and small integer sets an **intset**) instead of full hash tables or skip lists. Limits like `hash-max-listpack-entries 128` and `hash-max-listpack-value 64` control the switch. Grouping data into many small hashes can cut memory dramatically.\n- **Shorter keys** when you have hundreds of millions (`u:42:p` vs `user:42:profile`), within readability.\n- **Compact values**: binary serialisation (Protobuf, MessagePack) or compressed JSON instead of verbose JSON; store numbers as numbers.\n- **TTLs everywhere** for cache data; trim collections.\n- **Probabilistic structures**: HyperLogLog, Bloom filters, Count-Min Sketch instead of exact sets and counters.\n- Don't store blobs: keep files in S3 and a pointer in Redis." },
      ],
    },
    {
      heading: "Fragmentation and sizing",
      blocks: [
        { kind: "prose", md: "- **Fragmentation ratio** > ~1.5 means the allocator holds lots of freed but unusable memory (common after deleting many keys of varied sizes). Enable **active defragmentation** (`activedefrag yes`) or restart a replica and fail over.\n- Ratio < 1 means the OS is **swapping** Redis memory: latency will be terrible. Fix immediately.\n- **Sizing**: dataset + replication/client buffers + fork copy-on-write headroom. A common rule: set `maxmemory` to ~60–75% of RAM on nodes that persist or replicate.\n- Watch client output buffers (big responses, slow Pub/Sub subscribers) and replication backlog, which also consume memory." },
        { kind: "callout", tone: "warn", title: "Disable transparent huge pages", md: "With THP on, fork's copy-on-write copies 2 MB pages instead of 4 KB, inflating memory and latency during snapshots. Redis warns about this at startup." },
      ],
    },
  ],
  outcomes: { explain: ["Per-key overhead", "Listpack/intset encodings", "Fragmentation ratio meaning"], implement: ["Memory inspection commands", "Bucketing small values into hashes", "maxmemory headroom"], gaps: ["Eviction policy choice is in 'LRU and LFU'"] },
  exercises: [
    { level: "Optimize", prompt: "You store 200 million `flag:<userId> = 1` string keys and it uses 18 GB. Reduce it.", solution: "Use a bitmap: SETBIT flags <userId> 1 uses 1 bit per user id (~25 MB for 200M ids), or bucket into hashes `flags:{id/1000}` with field id%1000 to benefit from listpack encoding. Either is far smaller than 200M separate keys." },
    { level: "Debug", prompt: "used_memory is 4 GB but RSS is 9 GB (ratio 2.25) after a big cleanup job deleted many keys. What's happening?", solution: "Memory fragmentation: freed memory is scattered and not returned to the OS. Enable activedefrag, or restart (fail over to a replica, restart the old primary) to compact memory." },
    { level: "Design", prompt: "Size a Redis node for a 20 GB dataset with AOF + RDB and one replica.", solution: "Allow for copy-on-write during snapshots and rewrites, replication buffers and fragmentation: maxmemory ~22 GB on a 32 GB machine at minimum, more (e.g. 48 GB) if writes are heavy. Snapshot on the replica to reduce primary fork pressure." },
  ],
  interview: [
    { q: "How do you reduce Redis memory usage?", a: "Use compact encodings by keeping collections small or bucketing values into hashes, compact serialisation, shorter keys at scale, TTLs and trimming, probabilistic structures, and avoid storing large blobs.", bar: "Mentions encodings." },
    { q: "What does mem_fragmentation_ratio tell you?", a: "RSS divided by used memory. Much above 1 means fragmentation (wasted RAM); below 1 means swapping, which destroys latency." },
    { q: "Why leave memory headroom on Redis servers?", a: "fork-based snapshots and AOF rewrites duplicate modified pages, replication and client buffers need space, and fragmentation adds overhead. Without headroom the OS may kill Redis." },
  ],
  references: [{ title: "Redis docs: Memory optimization", url: "https://redis.io/docs/latest/operate/oss_and_stack/management/optimization/memory-optimization/" }],
};

export const REDIS_DIVES_3: DeepDive[] = [RDB_AOF, PERSISTENCE, REPLICATION, SENTINEL, CLUSTER, LUA, LOCKS, STREAMS, MEMORY];
