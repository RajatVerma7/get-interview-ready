import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   BACKEND (part 3) — Infrastructure internals and operations
   Kafka internals, Redis internals, Linux, networking, Docker,
   Kubernetes, AWS
   ════════════════════════════════════════════════════════════════════ */

const KAFKA_INT: DeepDive = {
  id: "be-kafka-internals",
  title: "Kafka internals: segments, page cache, ISR and the high watermark",
  minutes: 24,
  goal: "Explain how a partition is stored (segments and sparse indexes), why Kafka is fast (sequential IO, page cache, zero-copy, batching), how ISR and the high watermark protect data, and how retention and log compaction work.",
  prereqs: ["Kafka architecture", "Kafka replication"],
  sections: [
    {
      heading: "Start here: a partition is a folder of files",
      blocks: [
        { kind: "prose", md: "On disk, each partition is a directory (`orders-3/`) containing **segments**: files of appended records, rolled every 1 GB or 7 days by default. Each segment has:\n- `00000000000000500000.log`: the records (file name = first offset in the segment).\n- `.index`: a **sparse** offset → byte position index (one entry every ~4 KB).\n- `.timeindex`: timestamp → offset, for `offsetsForTimes` and time-based retention.\n\nTo read offset 500,123: pick the segment by file name (binary search), look up the nearest index entry below, scan forward a few KB.\n\n**Analogy.** A diary split into monthly notebooks, each with a few bookmarks. To find a date, pick the right notebook, jump to the nearest bookmark, flip a few pages." },
      ],
    },
    {
      heading: "Why it's fast",
      blocks: [
        { kind: "prose", md: "- **Sequential append-only writes**: disks (even HDDs) are fast sequentially.\n- **OS page cache**: Kafka doesn't cache records in the JVM heap; it writes to the file system and lets the OS cache pages. Consumers reading recent data are served from memory. That's why Kafka brokers want lots of RAM but modest heaps (~6 GB).\n- **Zero-copy**: `sendfile()` moves bytes from page cache to the network socket without copying into user space (not possible with TLS, which needs encryption in user space).\n- **Batching and compression**: producers batch records per partition (`linger.ms`, `batch.size`) and compress whole batches (lz4/zstd); brokers store batches as-is.\n- **Partitioning**: parallelism across brokers and disks." },
      ],
    },
    {
      heading: "Replication, ISR and the high watermark",
      blocks: [
        { kind: "trace", caption: "A write with acks=all, RF=3, min.insync.replicas=2", steps: [
          "Producer sends a batch to the partition leader (broker 1). Leader appends at offsets 900–909; its log end offset (LEO) = 910.",
          "Followers (brokers 2, 3) fetch from the leader. Broker 2 fetches and appends; broker 3 is slow.",
          "ISR = replicas caught up within replica.lag.time.max.ms (30 s). Broker 3 falls out of ISR if it lags too long.",
          "High watermark (HW) = highest offset replicated to all ISR members. When broker 2 confirms, HW moves to 910.",
          "Leader acks the producer (ISR size 2 ≥ min.insync.replicas). Consumers can now read up to HW; never beyond, so they never see data that could be lost.",
          "If the leader dies, a new leader is chosen from the ISR (with a higher leader epoch); followers truncate anything beyond what the new leader has.",
        ] },
        { kind: "prose", md: "**Retention**: whole old segments are deleted when older than `retention.ms` or when the partition exceeds `retention.bytes`. The active segment is never deleted.\n\n**Log compaction** (`cleanup.policy=compact`): a background cleaner keeps only the **latest record per key** in older segments; a record with a null value is a **tombstone** that deletes the key (after `delete.retention.ms`). Use for changelogs and state: latest customer profile, Kafka Streams state store backups, `__consumer_offsets`.\n\n**Consumer group protocol**: a group coordinator broker manages membership and offsets (stored in compacted `__consumer_offsets`). KIP-848's new consumer protocol (Kafka 4.0) moves assignment to the broker with incremental rebalances." },
        { kind: "callout", tone: "info", title: "KRaft", md: "Since Kafka 4.0, ZooKeeper is gone: metadata lives in an internal Raft-replicated log managed by controller nodes, making failover faster and supporting millions of partitions." },
      ],
    },
  ],
  outcomes: { explain: ["Segments and sparse indexes", "Page cache and zero-copy", "ISR, HW and leader epochs", "Retention vs compaction"], implement: ["Pick compaction for changelog topics", "Broker memory sizing"], gaps: ["Producer/consumer API usage: Kafka lessons"] },
  exercises: [
    { level: "Understand", prompt: "What is the high watermark?", solution: "The highest offset that has been replicated to all in-sync replicas. Consumers can only read up to it, so they never consume records that could disappear if the leader fails before replication." },
    { level: "Understand", prompt: "How does log compaction work and when is it useful?", solution: "A background cleaner rewrites old segments keeping only the newest record for each key and eventually dropping tombstoned keys. Useful for topics representing current state (entity changelogs, config, KTable backing), where only the latest value per key matters." },
    { level: "Design", prompt: "Why does a Kafka broker with 64 GB RAM run with only a 6 GB heap?", solution: "Kafka relies on the OS page cache for record data; leaving most RAM to the OS lets recent data be served from memory and keeps GC pauses small with a modest heap." },
  ],
  interview: [
    { q: "Why is Kafka so fast?", a: "Append-only sequential IO, reliance on the OS page cache, zero-copy transfer with sendfile, producer batching and compression, and partition-level parallelism.", bar: "Mentions page cache and batching." },
    { q: "What is the ISR?", a: "The set of replicas fully caught up with the leader within a lag threshold; only ISR members can be elected leader (unless unclean election is enabled), and acks=all waits for them." },
    { q: "How does Kafka find a message by offset?", a: "It picks the segment whose base offset is just below the target, uses the sparse offset index to jump near the position, then scans forward." },
  ],
  references: [
    { title: "Apache Kafka docs: Design", url: "https://kafka.apache.org/documentation/#design" },
    { title: "Confluent: Kafka log compaction", url: "https://docs.confluent.io/kafka/design/log_compaction.html" },
  ],
};

const REDIS_INT: DeepDive = {
  id: "be-redis-internals",
  title: "Redis internals: event loop, encodings and fork",
  minutes: 22,
  goal: "Explain Redis's single-threaded event loop and IO threads, compact encodings (listpack, intset, skiplist, hashtable) and their thresholds, fork with copy-on-write for persistence, and the replication backlog.",
  prereqs: ["Redis architecture", "Redis persistence"],
  sections: [
    {
      heading: "Start here: one very fast chef",
      blocks: [
        { kind: "prose", md: "Redis executes all commands on **one main thread** using an event loop (epoll on Linux): it waits for sockets to be ready, reads commands, executes them one at a time, writes replies. No locks are needed, every command is atomic, and in-memory operations take microseconds.\n\nThe flip side: one slow command (`KEYS *`, `HGETALL` on a 1-million-field hash, a heavy Lua script) blocks **everyone**.\n\nSince Redis 6, optional **IO threads** handle socket reading/writing and parsing, while command execution stays single-threaded.\n\n**Analogy.** One master chef who cooks every dish personally and very fast, with assistants taking orders and plating. If someone orders a dish that takes 10 minutes, every other table waits." },
      ],
    },
    {
      heading: "Encodings: small things are stored compactly",
      blocks: [
        { kind: "prose", md: "Each data type has a compact encoding for small values and a general one for large values. Check with `OBJECT ENCODING key`.\n\n| Type | Small encoding | Large encoding | Default switch thresholds |\n|---|---|---|---|\n| Hash | listpack | hashtable | > 128 fields or value > 64 bytes (`hash-max-listpack-*`) |\n| Set | intset (all integers) / listpack | hashtable | > 512 ints / > 128 entries |\n| Sorted set | listpack | skiplist + hashtable | > 128 entries or member > 64 bytes |\n| List | listpack | quicklist (linked list of listpacks) | size-based |\n| String | int / embstr (≤ 44 bytes) | raw | length |\n\nListpacks are contiguous arrays: tiny memory overhead but O(n) operations, fine for small n. Storing millions of small objects as many small hashes (bucketing user:1234 into hash user:12 field 34) can cut memory several times." },
      ],
    },
    {
      heading: "Fork, persistence and replication",
      blocks: [
        { kind: "trace", caption: "Why latency spikes during BGSAVE", steps: [
          "BGSAVE (RDB snapshot) or AOF rewrite calls fork(). The child process writes the dataset to disk.",
          "fork() must copy the parent's page tables: for a 25 GB dataset, that can take tens to hundreds of ms, during which the main thread is blocked (watch latest_fork_usec in INFO).",
          "Copy-on-write: parent and child share memory pages; any page the parent modifies while the child runs gets copied.",
          "Write-heavy workloads during the snapshot can nearly double memory usage, risking OOM or swapping.",
          "Transparent Huge Pages make CoW copy 2 MB pages instead of 4 KB: disable THP for Redis.",
        ] },
        { kind: "prose", md: "**Mitigations**: keep each instance's dataset moderate (shard with Cluster), leave memory headroom (`maxmemory` ≈ 60–75% of RAM if persistence is on), disable THP, run snapshots on replicas, or disable persistence for pure caches.\n\n**Replication**: replicas connect and request a partial resync with their replication id and offset. The primary keeps a circular **replication backlog** (`repl-backlog-size`); if the replica's offset is still in it, only the missing stream is sent. Otherwise a full resync: primary forks, sends an RDB, then streams new writes. Size the backlog to cover typical disconnects (write rate × seconds of outage).\n\n**Other internals**: lazy freeing (`UNLINK`, `lazyfree-lazy-eviction`) deletes big keys in a background thread; active expiration samples keys with TTLs; eviction uses approximated LRU/LFU by sampling." },
        { kind: "callout", tone: "warn", title: "Commands to avoid in production", md: "`KEYS`, `FLUSHALL` without ASYNC, `SMEMBERS`/`HGETALL`/`LRANGE 0 -1` on huge keys, `DEL` on huge keys (use `UNLINK`). Use `SCAN`/`HSCAN` and check `SLOWLOG GET`." },
      ],
    },
  ],
  outcomes: { explain: ["Event loop and IO threads", "Encodings and thresholds", "Fork, CoW and latency", "Replication backlog"], implement: ["Detect big keys and slow commands", "Configure memory headroom and THP"], gaps: ["Redis latency debugging exercise"] },
  exercises: [
    { level: "Understand", prompt: "Why does Redis latency spike during BGSAVE?", solution: "fork() blocks the main thread while copying page tables (proportional to dataset size), and copy-on-write during the snapshot adds memory pressure and page-copy overhead, especially with Transparent Huge Pages." },
    { level: "Understand", prompt: "What determines whether a hash uses listpack?", solution: "Its number of fields and the size of values: below hash-max-listpack-entries (128) and hash-max-listpack-value (64 bytes) it uses a listpack; exceeding either converts it to a hashtable." },
    { level: "Optimize", prompt: "100 million small user records use too much memory as separate string keys. Reduce it.", solution: "Bucket them into hashes kept under listpack thresholds (e.g. key user:{id/100}, field id%100), which removes per-key overhead; store compact serialised values; consider removing rarely used fields." },
  ],
  interview: [
    { q: "Is Redis single-threaded?", a: "Command execution happens on a single main thread (making commands atomic without locks); since Redis 6 IO threads can handle network reads/writes, and background threads handle lazy freeing and some persistence tasks.", bar: "Explains why slow commands hurt everyone." },
    { q: "What happens when a replica reconnects?", a: "It tries a partial resync using the replication id and offset; if the data is still in the primary's backlog, only missing writes are sent; otherwise a full resync with an RDB snapshot." },
    { q: "How does Redis eviction work?", a: "When maxmemory is reached, it samples keys and evicts per policy (allkeys-lru, allkeys-lfu, volatile-ttl, etc.) using approximate LRU/LFU." },
  ],
  references: [
    { title: "Redis docs: Latency diagnosis", url: "https://redis.io/docs/latest/operate/oss_and_stack/management/optimization/latency/" },
    { title: "Redis docs: Memory optimization", url: "https://redis.io/docs/latest/operate/oss_and_stack/management/optimization/memory-optimization/" },
  ],
};

const LINUX: DeepDive = {
  id: "be-linux",
  title: "Linux for backend engineers",
  minutes: 22,
  goal: "Use processes, signals, file descriptors and memory concepts to debug services; read load average, CPU and IO wait correctly; diagnose 'Too many open files'; and implement graceful shutdown on SIGTERM.",
  prereqs: [],
  sections: [
    {
      heading: "Start here: everything is a process and a file",
      blocks: [
        { kind: "prose", md: "Your Java service is a **process** with threads, memory, and **file descriptors** (fds): numbered handles for open files, sockets, pipes. Every TCP connection uses an fd. The kernel schedules threads on CPUs, manages memory, and delivers **signals** (SIGTERM: please stop; SIGKILL: die now).\n\nWhen production misbehaves, you ask the kernel: who's using CPU, memory, disk, network, and how many fds?" },
      ],
    },
    {
      heading: "The toolbox",
      blocks: [
        { kind: "prose", md: "| Question | Tools |\n|---|---|\n| CPU, load, memory overview | `top`/`htop`, `uptime`, `free -m`, `vmstat 1` |\n| Disk IO | `iostat -xz 1` (await, %util), `iotop` |\n| Network sockets | `ss -tanp` (states, counts), `ss -s`, `netstat` |\n| Open files of a process | `lsof -p <pid>`, `ls /proc/<pid>/fd | wc -l`, `cat /proc/<pid>/limits` |\n| System calls | `strace -f -p <pid>` (slow but revealing) |\n| Java specifics | `jcmd`, `jstack`, async-profiler |\n| Logs | `journalctl -u svc`, `dmesg -T` (OOM killer messages!) |\n\n**Load average ≠ CPU usage.** Load = average number of runnable tasks **plus tasks in uninterruptible sleep (usually disk IO)**. Load 16 on 8 cores could mean CPU saturation, or threads stuck on slow disk/NFS. Check `vmstat`: `r` (run queue) vs `wa` (IO wait) and `st` (steal time on VMs)." },
        { kind: "code", caption: "Diagnosing 'Too many open files'", code: `# How many fds does the process have vs its limit?
ls /proc/$(pgrep -f app.jar)/fd | wc -l
grep "open files" /proc/$(pgrep -f app.jar)/limits      # e.g. 1024 soft limit

# What are they?
lsof -p <pid> | awk '{print $5}' | sort | uniq -c | sort -rn   # IPv4 sockets? REG files?
ss -tanp | grep <pid> | awk '{print $1}' | sort | uniq -c       # CLOSE_WAIT piling up = we never close sockets

# Fix: close resources (try-with-resources, response bodies), reuse HTTP connections,
# and raise the limit (systemd LimitNOFILE=65536, container ulimits) if usage is legitimate.` },
      ],
    },
    {
      heading: "Signals and graceful shutdown",
      blocks: [
        { kind: "trace", caption: "How Kubernetes stops your pod", steps: [
          "Pod marked Terminating; it's removed from Service endpoints (asynchronously, may take a few seconds to propagate).",
          "preStop hook runs if defined (e.g. sleep 5 to let load balancers stop sending traffic).",
          "SIGTERM sent to PID 1 in the container.",
          "Spring Boot with server.shutdown=graceful stops accepting new requests, waits for in-flight ones (spring.lifecycle.timeout-per-shutdown-phase), closes pools, Kafka consumers commit offsets and leave the group.",
          "If still running after terminationGracePeriodSeconds (30 s default), SIGKILL: immediate death, no cleanup.",
        ] },
        { kind: "callout", tone: "warn", title: "PID 1 and shell wrappers", md: "If your Dockerfile uses `CMD java -jar app.jar` in shell form or a wrapper script without `exec`, the shell is PID 1 and may not forward SIGTERM to Java, so the JVM is SIGKILLed after the grace period. Use exec form (`ENTRYPOINT [\"java\", \"-jar\", \"app.jar\"]`) or `exec java ...` in scripts." },
        { kind: "prose", md: "**Memory basics**: RSS (resident memory) is what counts against container limits; page cache is reclaimable; the **OOM killer** picks a process when memory runs out (check `dmesg` for 'Killed process'). Swap is usually disabled in Kubernetes nodes." },
      ],
    },
  ],
  outcomes: { explain: ["Processes, fds and signals", "Load average vs CPU", "Graceful termination flow"], implement: ["Diagnose fd exhaustion", "Configure graceful shutdown"], gaps: ["Networking specifics: next lesson"] },
  exercises: [
    { level: "Debug", prompt: "A service throws 'Too many open files'. Diagnose it.", solution: "Compare the process's open fd count (/proc/<pid>/fd) with its limit (/proc/<pid>/limits); categorise fds with lsof/ss. Many sockets in CLOSE_WAIT means the app doesn't close connections (e.g. unclosed HTTP responses); many files means leaked streams. Fix the leak, then raise the limit if needed." },
    { level: "Understand", prompt: "How does Kubernetes stop a pod and what should your app do?", solution: "It removes the pod from endpoints, runs preStop, sends SIGTERM, waits terminationGracePeriodSeconds, then SIGKILLs. The app should stop taking new work, finish in-flight requests, commit offsets/close consumers, close pools, and exit within the grace period." },
    { level: "Debug", prompt: "Load average is 20 on an 8-core box but CPU usage is 15%. What's happening?", solution: "Tasks are in uninterruptible sleep, typically waiting on disk or network storage IO; vmstat would show high wa and blocked processes (b column). Investigate iostat for a saturated or slow disk/NFS." },
  ],
  interview: [
    { q: "What's the difference between SIGTERM and SIGKILL?", a: "SIGTERM asks a process to terminate and can be handled for graceful cleanup; SIGKILL can't be caught and kills immediately.", bar: "Connects to graceful shutdown." },
    { q: "What does load average measure?", a: "The average number of tasks runnable or in uninterruptible sleep over 1, 5 and 15 minutes; compare to core count and check IO wait." },
    { q: "What are file descriptors?", a: "Per-process integer handles to open files, sockets and pipes; limited by ulimit, so leaks or many connections can exhaust them." },
  ],
  references: [
    { title: "Brendan Gregg: Linux performance analysis in 60 seconds", url: "https://www.brendangregg.com/Articles/Netflix_Linux_Perf_Analysis_60s.pdf" },
    { title: "Kubernetes docs: Pod termination", url: "https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/#pod-termination" },
  ],
};

const NETWORKING: DeepDive = {
  id: "be-networking",
  title: "Networking fundamentals for production services",
  minutes: 22,
  goal: "Understand TCP connection states (TIME_WAIT, CLOSE_WAIT), connection reuse, ephemeral port exhaustion, DNS in containers, TLS handshakes, and debug intermittent network failures with curl, dig, ss and tcpdump.",
  prereqs: ["TCP and UDP", "DNS"],
  sections: [
    {
      heading: "Start here: what a single HTTP call really does",
      blocks: [
        { kind: "trace", caption: "A new HTTPS call from order-service to payments", steps: [
          "DNS lookup of payments.internal (maybe several queries due to search domains in Kubernetes).",
          "TCP three-way handshake: SYN, SYN-ACK, ACK (1 round trip).",
          "TLS 1.3 handshake (1 round trip; TLS 1.2 needs 2) plus certificate verification.",
          "HTTP request and response.",
          "Connection either kept alive in a pool for reuse, or closed (FIN exchange; the side that closes first enters TIME_WAIT for 60 s on Linux).",
          "Reusing a pooled connection skips the first three steps: often 5–50 ms saved per call.",
        ] },
      ],
    },
    {
      heading: "Connection states that cause incidents",
      blocks: [
        { kind: "prose", md: "- **TIME_WAIT**: after actively closing, a socket lingers ~60 s to absorb late packets. Thousands of short-lived outbound connections → thousands of TIME_WAIT sockets, each holding a local ephemeral port to that destination.\n- **Ephemeral port exhaustion**: the client side uses a local port per connection from a range (~28,000 ports by default, `net.ipv4.ip_local_port_range`). At high RPS to one destination without reuse, ports run out → 'Cannot assign requested address'. NAT gateways have similar per-destination limits. **Fix: keep-alive connection pools**, not kernel tuning first.\n- **CLOSE_WAIT**: the remote side closed, but *our* application never closed its socket. Accumulating CLOSE_WAIT = a resource leak in our code (unclosed response bodies/streams).\n- **SYN backlog / accept queue overflow**: server too slow to accept connections; clients see timeouts. Check `ss -lnt` Recv-Q on listening sockets and `netstat -s | grep -i listen`.\n- **Idle connection drops**: load balancers and NATs drop idle connections (AWS NLB ~350 s, ALB 60 s default). Pools reuse a dead connection → 'connection reset'. Set client idle timeouts shorter than the middlebox's, and enable keepalive/validation." },
        { kind: "code", caption: "Debugging commands", code: `curl -v -w "dns:%{time_namelookup} connect:%{time_connect} tls:%{time_appconnect} ttfb:%{time_starttransfer} total:%{time_total}\\n" -o /dev/null -s https://payments.internal/health
dig +search payments.internal          # what DNS actually returns (and how long)
ss -tan state time-wait | wc -l        # TIME_WAIT count
ss -tanp state close-wait              # who is leaking sockets
tcpdump -i any -nn host 10.0.4.12 and port 443 -w /tmp/cap.pcap   # inspect in Wireshark` },
      ],
    },
    {
      heading: "DNS and TLS in containers",
      blocks: [
        { kind: "prose", md: "**Kubernetes DNS**: `/etc/resolv.conf` has `ndots:5` and several search domains, so resolving `api.stripe.com` may first try `api.stripe.com.default.svc.cluster.local`, etc.: multiple wasted queries per lookup. Use fully qualified names with a trailing dot for external hosts, lower ndots, or enable NodeLocal DNSCache. CoreDNS overload shows up as intermittent 5 s delays (UDP retries).\n\n**JVM DNS caching**: Java caches successful lookups (`networkaddress.cache.ttl`, default 30 s without a security manager). Too long and you won't follow failovers; too short and you hammer DNS.\n\n**TLS**: handshakes cost CPU and round trips; reuse connections and enable session resumption. Common failures: expired certificates, missing intermediate certificates, clock skew, SNI mismatch, and JVM truststores lacking a corporate CA." },
        { kind: "callout", tone: "info", title: "Checklist for 'intermittent failures at high RPS'", md: "Connection pool reuse enabled? Pool max per route large enough? TIME_WAIT and ephemeral port usage? NAT gateway port limits? DNS latency/timeouts? Idle timeouts vs load balancer? Accept queue overflows on the server? TLS handshake CPU?" },
      ],
    },
  ],
  outcomes: { explain: ["TCP lifecycle and problematic states", "Ephemeral port exhaustion", "DNS ndots and JVM caching", "TLS costs and failures"], implement: ["curl timing breakdown", "ss/tcpdump diagnostics"], gaps: ["HTTP/2 and gRPC multiplexing"] },
  exercises: [
    { level: "Debug", prompt: "Outbound calls fail intermittently at high RPS. What do you check?", solution: "Whether HTTP clients reuse connections (pool size per route, keep-alive), TIME_WAIT count and ephemeral port usage, NAT gateway connection limits, DNS lookup latency and failures, idle timeouts vs load balancer causing resets, and downstream accept-queue overflows." },
    { level: "Understand", prompt: "What causes many CLOSE_WAIT sockets?", solution: "The peer closed its side, but our application hasn't closed the socket, typically because response bodies or streams aren't closed or a pool doesn't evict dead connections. It's a leak in our code." },
    { level: "Optimize", prompt: "A Kubernetes service calling an external API sees 5 extra DNS queries per request. Why and fix?", solution: "ndots:5 with search domains makes the resolver try cluster-local suffixes first for names with fewer than 5 dots. Use a fully qualified name with a trailing dot, set dnsConfig ndots to 1–2 for that pod, and rely on JVM DNS caching or NodeLocal DNSCache." },
  ],
  interview: [
    { q: "What is TIME_WAIT and why can it be a problem?", a: "A state the actively-closing side keeps for ~60 s to handle delayed packets; many short-lived outbound connections create many TIME_WAIT sockets that consume ephemeral ports, potentially exhausting them.", bar: "Recommends connection reuse." },
    { q: "Why use connection pooling for HTTP clients?", a: "Reusing connections avoids DNS, TCP and TLS handshakes per request, reducing latency, CPU and port usage." },
    { q: "How do you debug a slow HTTP call?", a: "Break down timing with curl -w (DNS, connect, TLS, TTFB), check server-side latency and traces, inspect packets with tcpdump if needed." },
  ],
  references: [
    { title: "Cloudflare blog: This is strictly a violation of the TCP specification (CLOSE_WAIT)", url: "https://blog.cloudflare.com/this-is-strictly-a-violation-of-the-tcp-specification/" },
    { title: "Kubernetes docs: DNS for Services and Pods", url: "https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/" },
  ],
};

const DOCKER: DeepDive = {
  id: "be-docker",
  title: "Docker: images, layers and small secure Java containers",
  minutes: 20,
  goal: "Explain images, layers and containers, write a multi-stage Dockerfile with layered jars for a Spring Boot app, run as non-root on a slim base image, and make the JVM respect container limits.",
  prereqs: [],
  sections: [
    {
      heading: "Start here: shipping your app with its environment",
      blocks: [
        { kind: "prose", md: "'Works on my machine' happens because environments differ (JDK version, OS libraries, config). A **container image** packages your app with everything it needs; a **container** is a running instance of it, isolated with Linux namespaces (own process tree, network, filesystem view) and limited with cgroups (CPU, memory). Unlike VMs, containers share the host kernel, so they start in milliseconds.\n\n**Analogy.** A shipping container: whatever's inside, every port, ship and truck handles it the same way.\n\nImages are built from **layers**: each Dockerfile instruction adds a read-only layer. Layers are cached and shared; if a layer hasn't changed, it's reused in builds and pulls." },
      ],
    },
    {
      heading: "A production Dockerfile for Spring Boot",
      blocks: [
        { kind: "code", caption: "Multi-stage build with layered jar", code: `# ---- build stage ----
FROM eclipse-temurin:21-jdk AS build
WORKDIR /src
COPY mvnw pom.xml ./
COPY .mvn .mvn
RUN ./mvnw -q dependency:go-offline              # cached unless pom.xml changes
COPY src src
RUN ./mvnw -q package -DskipTests
RUN java -Djarmode=tools -jar target/app.jar extract --layers --launcher --destination /extracted

# ---- runtime stage ----
FROM eclipse-temurin:21-jre-alpine               # or a distroless java image
RUN addgroup -S app && adduser -S app -G app
USER app
WORKDIR /app
# least-frequently-changing layers first
COPY --from=build /extracted/dependencies/ ./
COPY --from=build /extracted/spring-boot-loader/ ./
COPY --from=build /extracted/snapshot-dependencies/ ./
COPY --from=build /extracted/application/ ./
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError"
EXPOSE 8080
ENTRYPOINT ["java", "org.springframework.boot.loader.launch.JarLauncher"]` },
        { kind: "prose", md: "**Why each choice:**\n- **Multi-stage**: the JDK, Maven and sources stay in the build stage; the runtime image only has a JRE and your app (smaller, fewer vulnerabilities).\n- **Layered jar**: dependencies (~100 MB, rarely change) and your code (~1 MB, changes every commit) are separate layers, so rebuilds and pushes move only the small layer.\n- **Non-root user**: limits damage if the app is compromised.\n- **Slim/distroless base**: fewer packages, smaller attack surface (distroless has no shell, harder to debug; use ephemeral debug containers).\n- **Exec-form ENTRYPOINT**: Java is PID 1 and receives SIGTERM.\n- **MaxRAMPercentage**: modern JVMs read cgroup limits; this sets heap relative to the container limit, leaving room for non-heap memory.\n- Alternative: `./mvnw spring-boot:build-image` (Cloud Native Buildpacks) or Jib build good images without a Dockerfile." },
      ],
    },
    {
      heading: "Operational tips",
      blocks: [
        { kind: "prose", md: "- Pin base image versions (or digests) and rebuild regularly for security patches; scan images (Trivy, Grype, Docker Scout).\n- Use `.dockerignore` (exclude `target/`, `.git`, secrets).\n- Never bake secrets into images; inject at runtime (env vars from a secret store, mounted files).\n- One process per container; logs to stdout/stderr.\n- Add a `HEALTHCHECK` for plain Docker, but in Kubernetes use probes instead.\n- Networking: containers on a user-defined bridge network reach each other by name; `-p 8080:8080` publishes to the host." },
        { kind: "callout", tone: "info", title: "Image vs container", md: "Image = class, container = object. You can run many containers from one image; each gets its own writable layer that disappears when the container is removed (use volumes for data that must persist)." },
      ],
    },
  ],
  outcomes: { explain: ["Images, layers, containers", "Namespaces and cgroups", "Why multi-stage and layered jars"], implement: ["Production Dockerfile for Spring Boot"], gaps: ["Orchestration: Kubernetes lesson"] },
  exercises: [
    { level: "Implement", prompt: "Write a multi-stage Dockerfile for a Spring Boot app.", solution: "Stage 1 uses a JDK image to download dependencies (cached by copying pom first), build the jar, and extract layers. Stage 2 uses a JRE/distroless image, creates a non-root user, copies dependency, loader, snapshot and application layers in that order, sets MaxRAMPercentage, and uses an exec-form ENTRYPOINT." },
    { level: "Understand", prompt: "Why do layered jars speed up builds?", solution: "Docker caches layers; by putting rarely changing dependencies in their own layers and the frequently changing application classes last, a code change only rebuilds and pushes the small application layer." },
    { level: "Debug", prompt: "Containers take 30 s to stop and then are killed. Logs show no shutdown messages. Why?", solution: "The JVM isn't receiving SIGTERM: the image uses shell-form CMD or a wrapper script, so the shell is PID 1 and doesn't forward signals. Use exec-form ENTRYPOINT or exec in the script (or tini as init)." },
  ],
  interview: [
    { q: "Container vs virtual machine?", a: "Containers share the host kernel and isolate processes with namespaces and cgroups, so they're lightweight and fast to start; VMs virtualise hardware with their own kernel, giving stronger isolation at higher overhead.", bar: "Mentions namespaces/cgroups." },
    { q: "How do you make Docker images small and secure?", a: "Multi-stage builds, slim or distroless bases, non-root users, no secrets in images, .dockerignore, pinned versions and regular vulnerability scanning." },
    { q: "How does the JVM behave in containers?", a: "Modern JVMs detect cgroup CPU and memory limits; set heap via MaxRAMPercentage and leave headroom for non-heap memory to avoid OOMKills." },
  ],
  references: [
    { title: "Spring Boot docs: Efficient container images", url: "https://docs.spring.io/spring-boot/reference/packaging/container-images/efficient-images.html" },
    { title: "Docker docs: Multi-stage builds", url: "https://docs.docker.com/build/building/multi-stage/" },
  ],
};

const K8S: DeepDive = {
  id: "be-kubernetes",
  title: "Kubernetes fundamentals for backend services",
  minutes: 26,
  goal: "Deploy a Spring Boot service on Kubernetes with Deployments, Services, probes, resource requests/limits, HPA, PodDisruptionBudgets and graceful rolling updates; understand CPU throttling and OOMKills.",
  prereqs: ["Docker"],
  sections: [
    {
      heading: "Start here: a manager for your containers",
      blocks: [
        { kind: "prose", md: "Kubernetes runs containers across a cluster of machines (nodes) and keeps reality matching your **desired state**: 'run 4 copies of order-service v1.8, reachable at order-service:8080'. If a pod crashes or a node dies, it replaces it.\n\n**Core objects:**\n- **Pod**: one or more containers sharing a network namespace; the unit of scheduling.\n- **Deployment**: manages ReplicaSets of identical pods; handles rolling updates and rollbacks.\n- **Service**: a stable virtual IP/DNS name load-balancing across matching pods.\n- **Ingress / Gateway**: HTTP routing from outside the cluster.\n- **ConfigMap / Secret**: configuration and credentials.\n- **HPA**: scales replicas based on metrics.\n\n**Analogy.** A restaurant manager with a staffing plan: 'four cooks on the grill at all times'. If one goes home sick, the manager calls in a replacement without you asking." },
      ],
    },
    {
      heading: "A production-ready Deployment",
      blocks: [
        { kind: "code", caption: "deployment.yaml (excerpt)", code: `apiVersion: apps/v1
kind: Deployment
metadata: { name: order-service }
spec:
  replicas: 4
  strategy: { rollingUpdate: { maxSurge: 25%, maxUnavailable: 0 } }
  template:
    spec:
      terminationGracePeriodSeconds: 45
      containers:
      - name: app
        image: registry/order-service:1.8.0
        resources:
          requests: { cpu: "1", memory: "1536Mi" }    # used for scheduling
          limits:   { memory: "1536Mi" }               # memory limit = OOMKill line; CPU limit often omitted
        startupProbe:                                   # slow JVM start: up to 30 x 3s = 90s
          httpGet: { path: /actuator/health/liveness, port: 8080 }
          periodSeconds: 3
          failureThreshold: 30
        readinessProbe:                                 # gates traffic
          httpGet: { path: /actuator/health/readiness, port: 8080 }
          periodSeconds: 5
        livenessProbe:                                  # restarts if stuck; keep it shallow
          httpGet: { path: /actuator/health/liveness, port: 8080 }
          periodSeconds: 10
          failureThreshold: 3
        lifecycle:
          preStop: { sleep: { seconds: 5 } }            # let endpoints update before SIGTERM` },
        { kind: "prose", md: "**Probes:**\n- **Startup** probe protects slow-starting JVMs from being killed by liveness during boot.\n- **Readiness** removes a pod from Service endpoints when it can't serve (warming up, dependency down, shutting down).\n- **Liveness** restarts a pod that's deadlocked. Don't check databases or downstreams in liveness, or a DB blip restarts every pod at once.\n\n**Requests vs limits:**\n- *Requests* reserve capacity for scheduling.\n- *Memory limit*: exceeding it → **OOMKilled**. Set it equal to the request for predictability.\n- *CPU limit*: exceeding it → **throttling** (CFS quota). A JVM with many threads (GC, JIT, request threads) can burn its 100 ms quota in 20 ms and be paused for 80 ms, causing latency spikes. Many teams set CPU requests but no CPU limit for latency-sensitive services, and monitor `container_cpu_cfs_throttled_periods_total`." },
      ],
    },
    {
      heading: "Scaling and zero-downtime operations",
      blocks: [
        { kind: "prose", md: "- **HPA**: scale on CPU utilisation (relative to requests) or custom metrics (RPS, Kafka lag via KEDA). Set min replicas for baseline and stabilisation windows to avoid flapping. JVM warm-up means new pods are briefly slower; scale earlier.\n- **Rolling updates**: `maxUnavailable: 0` + readiness probes = no capacity drop; failed readiness stops the rollout. `kubectl rollout undo` to roll back.\n- **PodDisruptionBudget**: `minAvailable: 75%` prevents node drains/upgrades from evicting too many pods at once.\n- **Spread**: `topologySpreadConstraints` across zones and nodes, so one zone failure doesn't take all replicas.\n- **Graceful shutdown**: preStop sleep + `server.shutdown=graceful` + grace period longer than the longest request/consumer batch." },
        { kind: "callout", tone: "warn", title: "Common failure: restart storms", md: "A liveness probe that checks the database: DB slows → all pods fail liveness → all restart at once → cold JVMs hammer the DB → worse. Keep liveness about the process itself." },
      ],
    },
  ],
  outcomes: { explain: ["Pods, Deployments, Services, HPA", "Startup vs readiness vs liveness", "Requests, limits, throttling, OOMKill"], implement: ["Production Deployment manifest", "PDB and topology spread"], gaps: ["Service meshes and operators"] },
  exercises: [
    { level: "Understand", prompt: "Why might a CPU limit hurt Java latency?", solution: "CFS quotas cap CPU time per 100 ms period; a JVM with many threads can exhaust the quota early in the period and be throttled for the rest, adding tens of ms of latency even when the node has idle CPU. Remove CPU limits or set them generously and monitor throttling." },
    { level: "Implement", prompt: "Configure probes for a Spring Boot app with a 40 s startup.", solution: "startupProbe on /actuator/health/liveness with periodSeconds 5 and failureThreshold ~12–15 (60–75 s budget); readinessProbe on /actuator/health/readiness every 5 s; livenessProbe on /actuator/health/liveness every 10 s with failureThreshold 3, not checking external dependencies." },
    { level: "Design", prompt: "How do you guarantee no dropped requests during a rolling deploy?", solution: "maxUnavailable 0 with maxSurge, readiness probes, a preStop sleep so endpoints update before SIGTERM, Spring graceful shutdown with a grace period longer than the slowest request, idempotent retries at clients, and warm-up before readiness." },
  ],
  interview: [
    { q: "Readiness vs liveness probe?", a: "Readiness decides whether a pod receives traffic (temporary unready is fine); liveness decides whether to restart it (for deadlocks). Liveness shouldn't depend on external systems.", bar: "Mentions startup probe for slow JVMs." },
    { q: "What happens when a container exceeds its memory limit?", a: "The kernel OOM-kills it (status OOMKilled) and Kubernetes restarts it according to the restart policy." },
    { q: "What does a PodDisruptionBudget do?", a: "Limits how many pods of an app can be voluntarily evicted at once (drains, upgrades), preserving minimum availability." },
  ],
  references: [
    { title: "Kubernetes docs: Liveness, readiness and startup probes", url: "https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/" },
    { title: "Spring Boot docs: Kubernetes probes", url: "https://docs.spring.io/spring-boot/reference/actuator/endpoints.html#actuator.endpoints.kubernetes-probes" },
  ],
};

const AWS: DeepDive = {
  id: "be-aws",
  title: "AWS architecture for a highly available backend",
  minutes: 24,
  goal: "Lay out a 3-AZ AWS deployment (VPC, subnets, ALB, ECS/EKS, RDS Multi-AZ, ElastiCache, MSK, S3, CloudFront), explain Multi-AZ vs read replicas, apply IAM least privilege and Secrets Manager, and use the Well-Architected pillars.",
  prereqs: ["High availability", "Kubernetes fundamentals (helpful)"],
  sections: [
    {
      heading: "Start here: regions, zones and the building blocks",
      blocks: [
        { kind: "prose", md: "AWS has **regions** (e.g. ap-south-1 Mumbai), each with several **availability zones** (AZs): separate data centres with independent power and networking, a few ms apart. Designing across **3 AZs** means one data centre failure doesn't take you down.\n\n**Analogy.** A company with three branch offices in one city: if one floods, the other two keep working, and they're close enough to sync instantly." },
        { kind: "diagram", caption: "A typical 3-AZ backend", height: 300, uml: { classes: [
          { name: "Route53_CloudFront", stereotype: "edge", members: ["DNS", "CDN + WAF"] },
          { name: "ALB", stereotype: "public subnets x3", members: ["TLS termination", "health checks"] },
          { name: "ECS_or_EKS", stereotype: "private subnets x3", members: ["order-service tasks/pods", "auto scaling"] },
          { name: "RDS_MultiAZ", stereotype: "data subnets", members: ["primary + sync standby", "read replicas"] },
          { name: "ElastiCache_Redis", members: ["cluster mode, replicas per shard"] },
          { name: "MSK_Kafka", members: ["brokers in 3 AZs"] },
          { name: "S3", members: ["files, backups"] },
        ], relations: [
          ["Route53_CloudFront", "ALB", "routes"],
          ["ALB", "ECS_or_EKS", "forwards"],
          ["ECS_or_EKS", "RDS_MultiAZ", "SQL"],
          ["ECS_or_EKS", "ElastiCache_Redis", "cache"],
          ["ECS_or_EKS", "MSK_Kafka", "events"],
          ["ECS_or_EKS", "S3", "objects"],
        ] } },
      ],
    },
    {
      heading: "Key services and choices",
      blocks: [
        { kind: "prose", md: "- **VPC**: public subnets (ALB, NAT gateways) and private subnets (apps, databases) in each AZ. Security groups as stateful firewalls (app SG allows 8080 only from ALB SG; DB SG allows 5432 only from app SG). VPC endpoints for S3/DynamoDB avoid NAT costs.\n- **Compute**: ECS on Fargate (simplest), EKS (Kubernetes ecosystem), Lambda (event-driven, spiky workloads; watch cold starts and connection limits, use RDS Proxy).\n- **RDS Multi-AZ vs read replicas**:\n  - *Multi-AZ*: a synchronous standby in another AZ for **availability**; automatic failover in ~60–120 s (Multi-AZ DB clusters faster). The classic standby isn't readable.\n  - *Read replicas*: asynchronous copies for **read scaling** (and cross-region DR); can be promoted manually; replica lag applies.\n  - Aurora: storage replicated 6 ways across 3 AZs, up to 15 readers, fast failover.\n- **ElastiCache** (Redis/Valkey): cluster mode with replicas in other AZs and automatic failover.\n- **MSK**: managed Kafka across 3 AZs (RF 3, min ISR 2).\n- **S3**: 11 nines durability; lifecycle policies; versioning; CloudFront in front for public assets.\n- **SQS/SNS/EventBridge**: managed queues and pub/sub when Kafka is overkill." },
        { kind: "callout", tone: "info", title: "Security basics", md: "IAM roles for tasks/pods (no access keys in code), least-privilege policies scoped to specific resources, Secrets Manager or Parameter Store for DB passwords (with rotation), KMS encryption at rest, TLS everywhere, WAF on CloudFront/ALB, CloudTrail for audit, GuardDuty for threat detection." },
      ],
    },
    {
      heading: "Well-Architected and cost",
      blocks: [
        { kind: "prose", md: "The **six Well-Architected pillars**: operational excellence, security, reliability, performance efficiency, cost optimisation, sustainability. Interviewers like hearing trade-offs framed this way.\n\n**Cost traps**: NAT gateway data processing (use VPC endpoints), cross-AZ data transfer (chatty services across AZs), over-provisioned RDS, idle environments, CloudWatch log ingestion volumes. Use Savings Plans/Reserved Instances for steady load, Spot for batch and stateless workers, autoscaling to match demand.\n\n**Observability**: CloudWatch metrics/logs/alarms, X-Ray or OpenTelemetry to a managed backend, Container Insights." },
      ],
    },
  ],
  outcomes: { explain: ["Regions and AZs", "Typical 3-AZ architecture", "Multi-AZ vs read replicas", "Well-Architected pillars"], implement: ["Security group layering", "IAM roles and Secrets Manager"], gaps: ["Multi-region: multi-region lesson"] },
  exercises: [
    { level: "Design", prompt: "Draw a 3-AZ deployment for a payment service.", solution: "Route 53 → CloudFront/WAF → ALB in public subnets across 3 AZs → ECS/EKS tasks spread across 3 private subnets with autoscaling → Aurora/RDS Multi-AZ (plus read replica) in data subnets, ElastiCache with replicas in other AZs, MSK across 3 AZs; secrets in Secrets Manager, IAM task roles, KMS encryption, CloudTrail, alarms on SLOs; cross-region backups for DR." },
    { level: "Understand", prompt: "RDS Multi-AZ vs read replicas: what does each give you?", solution: "Multi-AZ gives high availability via a synchronous standby and automatic failover (not for read scaling in the classic setup). Read replicas give read scaling and DR options via asynchronous replication, with lag and manual promotion." },
    { level: "Optimize", prompt: "The AWS bill shows huge NAT gateway charges. Why and what do you do?", solution: "Private-subnet services send lots of traffic (S3, DynamoDB, ECR pulls, external APIs) through NAT, billed per GB. Add gateway VPC endpoints for S3/DynamoDB and interface endpoints for ECR/other AWS services, cache images, and reduce unnecessary external traffic." },
  ],
  interview: [
    { q: "How do you make a service highly available on AWS?", a: "Spread across at least two (ideally three) AZs: load balancer across AZs, stateless compute in each AZ with autoscaling, Multi-AZ databases and caches with automatic failover, replicated messaging, health checks, and backups to another region.", bar: "Mentions AZ spread for every tier." },
    { q: "How should an app get database credentials on AWS?", a: "Via an IAM role for the task/pod that can read the secret from Secrets Manager (with rotation), or IAM database authentication; never hard-coded keys." },
    { q: "Name the Well-Architected pillars.", a: "Operational excellence, security, reliability, performance efficiency, cost optimisation, sustainability." },
  ],
  references: [
    { title: "AWS Well-Architected Framework", url: "https://docs.aws.amazon.com/wellarchitected/latest/framework/welcome.html" },
    { title: "Amazon RDS docs: Multi-AZ deployments", url: "https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZ.html" },
  ],
};

export const BE_DIVES_3: DeepDive[] = [KAFKA_INT, REDIS_INT, LINUX, NETWORKING, DOCKER, K8S, AWS];
