import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   BACKEND (part 1) — JVM & Java runtime
   JVM architecture, memory model, GC, memory management, thread pools,
   concurrency in production
   ════════════════════════════════════════════════════════════════════ */

const JVM_ARCH: DeepDive = {
  id: "be-jvm-architecture",
  title: "JVM architecture: from bytecode to running code",
  minutes: 22,
  goal: "Explain class loading and delegation, the interpreter and tiered JIT (C1/C2), deoptimisation and safepoints, and use that to fix warm-up latency after deploys (warm-up traffic, CDS, AOT/CRaC).",
  prereqs: ["Java basics"],
  sections: [
    {
      heading: "Start here: what happens when you run java -jar",
      blocks: [
        { kind: "prose", md: "`javac` compiles your code to **bytecode** (`.class` files): instructions for an imaginary machine. The **JVM** is a program that runs that bytecode on a real CPU. It has three big parts:\n1. **Class loaders** find and load classes on demand.\n2. The **execution engine**: an interpreter that runs bytecode immediately, and **JIT compilers** that turn hot code into fast native machine code.\n3. The **runtime**: memory (heap, stacks, metaspace), garbage collection, threads.\n\n**Analogy.** A tourist with a phrasebook (interpreter) reads each sentence slowly. After saying 'Where is the station?' fifty times, they memorise it and say it fluently (JIT). Right after arriving (a fresh deploy), they're slow at everything." },
      ],
    },
    {
      heading: "Class loading",
      blocks: [
        { kind: "prose", md: "Classes load lazily, the first time they're used. Loaders form a hierarchy:\n- **Bootstrap** loader: core JDK classes (`java.lang.*`).\n- **Platform** loader: other JDK modules.\n- **Application** (system) loader: your classpath / jar.\n- Frameworks add their own (Spring Boot's `LaunchedClassLoader` for nested jars, app servers per web app).\n\n**Parent delegation**: a loader first asks its parent, so `java.lang.String` always comes from the JDK, never your jar. Loading involves *loading* bytes, *linking* (verify, prepare, resolve) and *initialisation* (static initialisers run once).\n\nThe same class loaded by two different loaders is two different types: the cause of baffling `ClassCastException: com.x.Foo cannot be cast to com.x.Foo` and of classloader memory leaks on redeploys." },
      ],
    },
    {
      heading: "Interpreter, tiered JIT and safepoints",
      blocks: [
        { kind: "trace", caption: "Tiered compilation of a hot method", steps: [
          "Tier 0: method runs in the interpreter, collecting profiling data (which branches, which types).",
          "After ~hundreds of calls, C1 compiles it quickly with light optimisation (tiers 1–3), still profiling.",
          "After ~thousands more, C2 compiles an aggressively optimised version (tier 4): inlining, escape analysis, loop unrolling, using the profile ('this call site always sees ArrayList').",
          "If an assumption breaks (a new subclass appears), the JVM deoptimises back to the interpreter and recompiles later.",
          "Result: the first minutes after startup are slower, and p99 latency spikes until hot paths are compiled.",
        ] },
        { kind: "prose", md: "**Safepoints**: points where all Java threads are paused in a known state, needed for some GC phases, deoptimisation, thread dumps and biased-lock revocation (removed in modern JDKs). A long *time-to-safepoint* (one thread in a long counted loop) pauses everyone. Look for it in `-Xlog:safepoint`.\n\n**Fixing warm-up latency:**\n- Readiness probe that only passes after sending synthetic warm-up requests through critical paths.\n- **Class Data Sharing (CDS/AppCDS)**: pre-parsed class metadata archive for faster startup (Spring Boot 3.3+ supports it).\n- **AOT**: GraalVM native image (fast startup, lower peak throughput, reflection config), or Project Leyden's AOT cache in JDK 24+.\n- **CRaC**: checkpoint a warmed-up JVM and restore it.\n- Gradual traffic shift (canary, slow start on the load balancer)." },
        { kind: "code", caption: "Useful flags and commands", code: `# See JIT activity and safepoints
java -Xlog:jit+compilation=debug -Xlog:safepoint -jar app.jar

# Spring Boot 3.3+: create and use a CDS archive
java -XX:ArchiveClassesAtExit=app.jsa -Dspring.context.exit=onRefresh -jar app.jar
java -XX:SharedArchiveFile=app.jsa -jar app.jar

# Live inspection
jcmd <pid> Compiler.codecache
jcmd <pid> VM.classloader_stats
jcmd <pid> Thread.print` },
      ],
    },
  ],
  outcomes: { explain: ["Class loading and delegation", "Interpreter vs C1 vs C2", "Deoptimisation and safepoints"], implement: ["Warm-up strategies: readiness warm-up, CDS, AOT"], gaps: ["GC internals: next lessons"] },
  exercises: [
    { level: "Understand", prompt: "Why is p99 latency worse right after a deploy?", solution: "Code starts interpreted and only gets JIT-compiled after it's hot; classes load lazily on first use; caches and connection pools are cold. Fix with warm-up traffic before readiness, CDS/AOT, pool pre-filling, and gradual traffic shifting." },
    { level: "Understand", prompt: "What is a safepoint and why can it hurt latency?", solution: "A global pause point where all Java threads stop so the JVM can do operations like some GC phases or deoptimisation. If one thread takes long to reach a safepoint (e.g. a long counted loop), all other threads wait, adding latency." },
    { level: "Debug", prompt: "After hot-redeploying a web app several times, the app server runs out of metaspace. Why?", solution: "A classloader leak: something long-lived (a static field, a thread, a JDBC driver registration, a ThreadLocal) still references a class from the old web app's classloader, so none of its classes can be unloaded. Find the GC root path in a heap dump and remove the reference." },
  ],
  interview: [
    { q: "Explain the JVM's architecture.", a: "Class loaders load bytecode lazily with parent delegation; the execution engine interprets and JIT-compiles hot code with tiered C1/C2 compilers; the runtime provides heap, stacks, metaspace, GC and threads.", bar: "Mentions JIT warm-up." },
    { q: "What is the difference between C1 and C2?", a: "C1 compiles quickly with modest optimisation and gathers profiles; C2 compiles more slowly but aggressively optimises using those profiles for peak throughput." },
    { q: "How do you reduce JVM startup and warm-up time for a Spring Boot service?", a: "CDS archives, lazy initialisation where safe, AOT (GraalVM native or Leyden), CRaC checkpoints, and warm-up requests before marking the pod ready." },
  ],
  references: [
    { title: "Oracle: JVM Specification, chapter 5 (Loading, Linking, Initializing)", url: "https://docs.oracle.com/javase/specs/jvms/se21/html/jvms-5.html" },
    { title: "Spring Boot docs: Class Data Sharing", url: "https://docs.spring.io/spring-boot/reference/packaging/class-data-sharing.html" },
  ],
};

const JVM_MEMORY: DeepDive = {
  id: "be-jvm-memory-model",
  title: "JVM memory areas and the Java Memory Model",
  minutes: 24,
  goal: "Account for every JVM memory area in a container (heap, metaspace, stacks, code cache, direct and native memory), size them correctly, and explain the Java Memory Model's happens-before, volatile and safe publication.",
  prereqs: ["JVM architecture"],
  sections: [
    {
      heading: "Start here: two different 'memory models'",
      blocks: [
        { kind: "prose", md: "People mean two things by 'JVM memory model':\n1. **Memory areas**: where the JVM keeps data (heap, stacks, metaspace...). This decides whether your pod gets OOMKilled.\n2. **The Java Memory Model (JMM)**: the rules for when a write by one thread becomes visible to another. This decides whether your concurrent code is correct.\n\n**Analogy for the JMM.** Each thread works at its own desk with a notepad (CPU caches and registers). Writing on your notepad doesn't update the shared whiteboard (main memory) immediately. The JMM defines the moments when notepads must sync with the whiteboard." },
      ],
    },
    {
      heading: "Memory areas and container sizing",
      blocks: [
        { kind: "prose", md: "| Area | Holds | Controlled by |\n|---|---|---|\n| **Heap** (young: eden + survivors; old) | Objects | `-Xmx` or `-XX:MaxRAMPercentage` |\n| **Metaspace** | Class metadata | `-XX:MaxMetaspaceSize` (unbounded by default) |\n| **Thread stacks** | Frames per platform thread | `-Xss` (default ~1 MB) × thread count |\n| **Code cache** | JIT-compiled code | `-XX:ReservedCodeCacheSize` (~240 MB) |\n| **Direct buffers** | Off-heap NIO buffers (Netty, Kafka clients) | `-XX:MaxDirectMemorySize` (defaults to heap max) |\n| **GC structures, symbols, malloc arenas** | Native bookkeeping | Partly via GC choice, `MALLOC_ARENA_MAX` |\n\n**Container memory ≈ heap + metaspace + threads × stack + code cache + direct + native overhead.** If you set heap to 90% of the container limit, the rest doesn't fit and the kernel OOMKills the pod, even though the heap looks fine. Rule of thumb: `-XX:MaxRAMPercentage=70-75` and leave the rest for non-heap; measure with Native Memory Tracking." },
        { kind: "code", caption: "Measuring all JVM memory", code: `java -XX:MaxRAMPercentage=75 -XX:NativeMemoryTracking=summary -jar app.jar
jcmd <pid> VM.native_memory summary
#   Java Heap (reserved=1536MB, committed=1100MB)
#   Class     (committed=140MB)        <- metaspace
#   Thread    (committed=210MB)        <- 200 threads x ~1MB
#   Code      (committed=60MB)
#   GC        (committed=90MB)
#   Internal / Other (direct buffers)   (committed=300MB)` },
      ],
    },
    {
      heading: "The Java Memory Model",
      blocks: [
        { kind: "prose", md: "Without synchronisation, the compiler and CPU may **reorder** instructions and threads may see **stale values**. The JMM guarantees visibility only along **happens-before** edges:\n- Program order within a thread.\n- Unlocking a monitor happens-before every later lock of the same monitor (`synchronized`, `Lock`).\n- A write to a **volatile** field happens-before every later read of it.\n- `Thread.start()` happens-before the started thread's actions; a thread's actions happen-before another thread's successful `join()` on it.\n- Actions before submitting to an `ExecutorService` / completing a `Future` happen-before the task / `get()`.\n- Final fields are safely visible after the constructor finishes (if `this` doesn't escape).\n\n**volatile** gives visibility and ordering for that field, but not atomicity of compound actions (`count++` is still a race). Use `AtomicLong`/`LongAdder` or locks." },
        { kind: "code", caption: "A classic visibility bug and fix", code: `class Worker implements Runnable {
  private boolean running = true;          // BUG: may never see the update; loop can be hoisted
  // private volatile boolean running = true;  // FIX: write is visible to the reading thread

  public void run() { while (running) { doWork(); } }
  public void stop() { running = false; }
}

// Safe publication of a fully built object
private volatile Config config;            // or final field / concurrent collection / lock
void reload() { config = new Config(load()); }  // readers see a fully constructed Config` },
      ],
    },
  ],
  outcomes: { explain: ["JVM memory areas and their limits", "Happens-before rules", "volatile vs atomic"], implement: ["Container-safe heap sizing", "NMT diagnostics", "Safe publication"], gaps: ["GC algorithms: next lesson"] },
  exercises: [
    { level: "Debug", prompt: "Your pod is OOMKilled but heap is only 60%. Where did memory go?", solution: "To non-heap areas: thread stacks (many threads × 1 MB), metaspace, code cache, direct buffers from Netty/Kafka, GC structures and malloc arenas. Measure with Native Memory Tracking, then lower MaxRAMPercentage, cap direct memory/metaspace, reduce thread counts, or raise the container limit." },
    { level: "Understand", prompt: "What does volatile do in JMM terms?", solution: "A write to a volatile field happens-before every subsequent read of that field, so readers see the latest value and all writes made before it; it also prevents reordering across the access. It doesn't make compound operations atomic." },
    { level: "Understand", prompt: "Why is double-checked locking broken without volatile?", solution: "Another thread can see a non-null reference before the object's constructor writes are visible (reordering), and use a partially constructed object. Declaring the field volatile establishes happens-before and fixes it." },
  ],
  interview: [
    { q: "What memory areas does the JVM have?", a: "Heap (young and old generations), metaspace for class metadata, thread stacks, code cache, direct/off-heap buffers, and native memory for GC and JVM internals.", bar: "Connects to container limits." },
    { q: "What is happens-before?", a: "The JMM relation that guarantees one action's effects are visible to another; established by program order, locks, volatile, thread start/join, and concurrency utilities." },
    { q: "volatile vs AtomicInteger?", a: "volatile ensures visibility and ordering of single reads/writes; AtomicInteger adds atomic read-modify-write operations (incrementAndGet, compareAndSet) via CAS." },
  ],
  references: [
    { title: "JSR-133 (Java Memory Model) FAQ", url: "https://www.cs.umd.edu/~pugh/java/memoryModel/jsr-133-faq.html" },
    { title: "Oracle docs: Native Memory Tracking", url: "https://docs.oracle.com/en/java/javase/21/troubleshoot/diagnostic-tools.html" },
  ],
};

const GC: DeepDive = {
  id: "be-gc",
  title: "Garbage collection: G1, ZGC and reading GC logs",
  minutes: 24,
  goal: "Explain generational collection, how G1 and ZGC work and differ, read GC logs for pauses and allocation rate, and fix frequent or long collections by reducing garbage and tuning sensibly.",
  prereqs: ["JVM memory areas"],
  sections: [
    {
      heading: "Start here: who cleans up?",
      blocks: [
        { kind: "prose", md: "In Java you create objects with `new` but never free them. The **garbage collector** finds objects no longer reachable from **GC roots** (thread stacks, static fields, JNI references) and reclaims their memory.\n\n**Generational hypothesis**: most objects die young (request DTOs, temporary strings). So the heap is split into a **young generation** (collected often and cheaply) and an **old generation** (collected rarely). Survivors of a few young collections get **promoted** to old.\n\n**Analogy.** A restaurant clears tables (young gen) constantly because most diners leave quickly; the storeroom (old gen) gets a deep clean only occasionally." },
      ],
    },
    {
      heading: "Collectors you should know",
      blocks: [
        { kind: "prose", md: "| Collector | How | Pauses | Use when |\n|---|---|---|---|\n| **G1** (default since JDK 9) | Heap split into equal regions; collects regions with most garbage first; concurrent marking; pause-time goal (`-XX:MaxGCPauseMillis=200`) | Tens to low hundreds of ms | General-purpose services, heaps 2–32 GB |\n| **ZGC** (generational in JDK 21+, default mode in 23+) | Concurrent marking and relocation using coloured pointers and load barriers | Sub-millisecond, independent of heap size | Latency-sensitive services, large heaps |\n| **Shenandoah** | Concurrent compaction with forwarding pointers | Low ms | Similar to ZGC (Red Hat builds) |\n| **Parallel** | Stop-the-world, multi-threaded | Long, but best throughput | Batch jobs |\n| **Serial** | Single-threaded | Long | Tiny containers (< 2 CPUs and small heaps; JVM may pick it automatically!) |\n\nTrade-off triangle: **throughput, latency (pause times), memory footprint**. Concurrent low-pause collectors spend extra CPU and memory to avoid pauses." },
        { kind: "callout", tone: "warn", title: "Small containers silently get SerialGC", md: "If the JVM sees fewer than 2 CPUs or < 1792 MB memory, it picks SerialGC. A pod with a 1-CPU limit may suffer long pauses. Set the collector explicitly (`-XX:+UseG1GC`) and give at least 2 CPUs for latency-sensitive services." },
      ],
    },
    {
      heading: "Diagnosing GC problems",
      blocks: [
        { kind: "code", caption: "Enable and read GC logs", code: `java -Xlog:gc*:file=/logs/gc.log:time,uptime,level,tags:filecount=5,filesize=20m -jar app.jar

[2026-12-22T10:00:01.123+0530][gc] GC(41) Pause Young (Normal) (G1 Evacuation Pause) 1800M->420M(2048M) 38.512ms
[2026-12-22T10:00:09.880+0530][gc] GC(42) Pause Young (Normal) (G1 Evacuation Pause) 1810M->430M(2048M) 41.003ms
#  ~1.4 GB freed every ~8 s  =>  allocation rate ~175 MB/s
[2026-12-22T10:03:12.004+0530][gc] GC(97) Pause Full (G1 Compaction Pause) 2040M->1980M(2048M) 2875.1ms
#  Full GC that frees almost nothing  =>  live set ~ heap size: leak or heap too small` },
        { kind: "prose", md: "**What to look at:**\n- **Pause times** (p99) vs your latency SLO.\n- **Allocation rate**: high rates mean frequent young GCs. Usually the root cause; reduce garbage (avoid building giant strings, reuse buffers, stream large results, avoid boxing in hot loops, fix chatty logging).\n- **Live set after full/mixed GC**: if it keeps growing, you have a leak.\n- **Full GCs** in G1 mean concurrent marking couldn't keep up (humongous objects, too small heap, too high allocation). Look for 'to-space exhausted'.\n- **GC CPU time** (via `jstat -gcutil` or Micrometer's `jvm.gc.*` metrics).\n\n**Tuning order:** fix allocation first → size the heap properly (`MaxRAMPercentage`) → set a realistic pause goal → switch to ZGC if pauses still breach SLO. Avoid piles of obscure flags." },
      ],
    },
  ],
  outcomes: { explain: ["Generational GC and GC roots", "G1 vs ZGC vs Parallel", "Allocation rate and live set"], implement: ["GC logging and reading pause/allocation data"], gaps: ["Leaks and heap dumps: next lesson"] },
  exercises: [
    { level: "Design", prompt: "When would you switch from G1 to ZGC?", solution: "When GC pauses (often 50–300 ms with G1 on large heaps or high allocation) breach latency SLOs and allocation has already been reduced; ZGC's sub-millisecond pauses suit latency-critical services and big heaps, at the cost of some throughput and memory overhead." },
    { level: "Debug", prompt: "How do you diagnose frequent full GCs?", solution: "Read GC logs: if live data after full GC stays near heap max, it's a leak or undersized heap (take a heap dump, check dominators); if caused by humongous allocations or allocation spikes, reduce large-object creation or increase region size/heap; also check for explicit System.gc() calls." },
    { level: "Optimize", prompt: "A service allocates 1 GB/s and runs young GC every second. Name three code-level fixes.", solution: "Stream large DB results instead of loading full lists; avoid string concatenation and JSON re-serialisation in hot paths (log with parameters, reuse ObjectMapper); avoid boxing and intermediate collections in tight loops (primitive streams, reuse buffers)." },
  ],
  interview: [
    { q: "How does G1 work?", a: "It divides the heap into regions, does young collections by evacuating live objects from eden/survivor regions, runs concurrent marking of the old gen, then mixed collections that evacuate the regions with most garbage first, trying to meet a pause-time goal.", bar: "Mentions regions and pause goal." },
    { q: "What causes long GC pauses?", a: "Large live sets, high allocation and promotion rates, humongous objects, full GCs from concurrent mode failure, too small heap, or Serial GC in small containers." },
    { q: "How does ZGC achieve tiny pauses?", a: "It does marking and relocation concurrently with application threads using coloured pointers and load barriers, so pauses only handle roots and are independent of heap size." },
  ],
  references: [
    { title: "Oracle: HotSpot GC Tuning Guide (JDK 21)", url: "https://docs.oracle.com/en/java/javase/21/gctuning/" },
    { title: "OpenJDK: ZGC wiki", url: "https://wiki.openjdk.org/display/zgc/Main" },
  ],
};

const JAVA_MEMORY: DeepDive = {
  id: "be-java-memory",
  title: "Java memory management: leaks, references and heap dumps",
  minutes: 22,
  goal: "Find and fix memory leaks in long-running services using heap dumps and the dominator tree; understand escape analysis, object overhead and weak/soft references; avoid common leak patterns.",
  prereqs: ["Garbage collection"],
  sections: [
    {
      heading: "Start here: leaks in a garbage-collected language",
      blocks: [
        { kind: "prose", md: "GC frees objects nobody references. A Java **memory leak** is an object you no longer need that's **still referenced** by something long-lived, so GC can never free it. Memory grows over hours or days until OutOfMemoryError or OOMKill.\n\n**Analogy.** A library where books are only removed when nobody has them on their borrowing record. If a forgotten record still lists a book, it stays on the shelf forever." },
      ],
    },
    {
      heading: "Common leak patterns",
      blocks: [
        { kind: "prose", md: "- **Unbounded caches**: a static `HashMap` used as a cache with no size limit or eviction. Use Caffeine with `maximumSize`/`expireAfterWrite`.\n- **ThreadLocals in thread pools**: pool threads live forever, so values set and never `remove()`d stay forever (and can pin classloaders).\n- **Listeners and callbacks**: registered but never unregistered.\n- **Collections that only grow**: maps keyed by session/request id that are never cleaned.\n- **Classloader leaks** on redeploy (static references into the old app).\n- **Non-closed resources**: streams, result sets, HTTP responses holding native buffers.\n- **Large objects held by long-lived ones**: a cached DTO holding a reference to an entire request or entity graph.\n- **Wrong `equals/hashCode`** on keys so 'same' keys are added again and again." },
        { kind: "code", caption: "Fixes for two common leaks", code: `// 1) Bounded cache instead of a static HashMap
Cache<String, Price> prices = Caffeine.newBuilder()
    .maximumSize(100_000)
    .expireAfterWrite(Duration.ofMinutes(10))
    .recordStats()
    .build();

// 2) Always clear ThreadLocals in pooled threads
private static final ThreadLocal<TenantContext> CTX = new ThreadLocal<>();
try {
  CTX.set(tenant);
  handle(request);
} finally {
  CTX.remove();               // otherwise the value lives as long as the pool thread
}` },
      ],
    },
    {
      heading: "Finding a leak with a heap dump",
      blocks: [
        { kind: "trace", caption: "From growing memory to root cause", steps: [
          "Confirm: old-gen usage after GC grows steadily over hours (GC logs or jvm_memory_used after GC).",
          "Capture a heap dump: jcmd <pid> GC.heap_dump /tmp/heap.hprof (or -XX:+HeapDumpOnOutOfMemoryError). Note it pauses the JVM and contains sensitive data.",
          "Open in Eclipse MAT. Run the Leak Suspects report.",
          "Dominator tree: sort by retained size. A single ConcurrentHashMap retaining 1.2 GB stands out.",
          "Path to GC roots (excluding weak refs): shows it's PriceService.CACHE, a static field.",
          "Fix: replace with a bounded Caffeine cache; verify old-gen stays flat in a soak test.",
        ] },
        { kind: "prose", md: "**Reference types:**\n- **Strong**: normal references; never collected while reachable.\n- **Soft**: collected only under memory pressure. Tempting for caches but unpredictable and causes GC thrash; prefer bounded caches.\n- **Weak**: collected at next GC once only weakly reachable (`WeakHashMap` keys, canonicalising maps).\n- **Phantom**: for post-mortem cleanup; use `java.lang.ref.Cleaner` instead of `finalize()` (deprecated).\n\n**Escape analysis**: C2 can allocate objects that never leave a method on the stack or remove them entirely (scalar replacement), so short-lived small objects are often free. **Object overhead**: each object has a 12–16-byte header; a `HashMap<Long, Long>` entry costs ~70+ bytes for 16 bytes of data, which matters for large in-memory structures (use primitive collections)." },
      ],
    },
  ],
  outcomes: { explain: ["What a Java leak is", "Reference types", "Escape analysis and object overhead"], implement: ["Heap dump analysis with MAT", "Bounded caches, ThreadLocal hygiene"], gaps: ["Native memory issues: OOMKilled debugging exercise"] },
  exercises: [
    { level: "Debug", prompt: "Find a leak from a heap dump: what do you look at first?", solution: "The dominator tree sorted by retained size (or MAT's leak suspects), then the path to GC roots for the biggest retainer to see which long-lived reference (static field, thread, cache) holds it." },
    { level: "Understand", prompt: "Why do ThreadLocals leak in thread pools?", solution: "Pooled threads never die, so a ThreadLocal value stays attached to the thread until it's removed or overwritten. Values set per request and not removed accumulate or pin large objects and classloaders." },
    { level: "Understand", prompt: "Why are SoftReferences a poor cache?", solution: "The GC decides when to clear them, typically only under memory pressure, causing large sudden evictions, longer GCs and unpredictable hit rates. A size- or time-bounded cache gives predictable memory and behaviour." },
  ],
  interview: [
    { q: "How can Java have memory leaks with a GC?", a: "Objects that are no longer needed but still reachable from GC roots (static collections, thread locals, listeners, caches) can't be collected, so memory grows.", bar: "Names concrete patterns." },
    { q: "How do you investigate an OutOfMemoryError in production?", a: "Enable HeapDumpOnOutOfMemoryError, analyse the dump's dominator tree and GC root paths in MAT, correlate with GC logs showing live-set growth, then fix and verify with a soak test." },
    { q: "What is escape analysis?", a: "A JIT optimisation that detects objects not escaping a method/thread and avoids heap allocation (scalar replacement) or removes locking on them." },
  ],
  references: [
    { title: "Eclipse Memory Analyzer (MAT)", url: "https://eclipse.dev/mat/" },
    { title: "Caffeine cache (GitHub)", url: "https://github.com/ben-manes/caffeine" },
  ],
};

const THREAD_POOLS: DeepDive = {
  id: "be-thread-pools",
  title: "Thread pools in production: Tomcat, executors, Hikari and virtual threads",
  minutes: 22,
  goal: "Understand how request threads, executor pools and connection pools interact, size them using Little's Law, choose queue and rejection policies, and know what virtual threads do and don't fix.",
  prereqs: ["Executors (LLD Java)", "Connection pooling"],
  sections: [
    {
      heading: "Start here: a restaurant with three kinds of staff",
      blocks: [
        { kind: "prose", md: "A Spring MVC request flows through several pools:\n- **Tomcat worker threads** (`server.tomcat.threads.max`, default 200): one per in-flight request.\n- **Executor pools** for `@Async`, `CompletableFuture`, schedulers.\n- **Connection pools** (Hikari, default 10) and HTTP client pools for downstream calls.\n\n**Analogy.** 200 waiters (Tomcat threads) but only 10 cooks (DB connections). If every order needs a cook, at most 10 orders progress; 190 waiters stand at the kitchen door. Hiring more waiters doesn't cook food faster." },
      ],
    },
    {
      heading: "Sizing with Little's Law",
      blocks: [
        { kind: "prose", md: "**Little's Law: concurrency = throughput × latency.** At 500 requests/s and 40 ms per request, you need on average 500 × 0.04 = 20 busy threads. If each request holds a DB connection for 10 ms: 500 × 0.01 = 5 connections busy on average; size for peaks (×2–3).\n\n**CPU-bound pools**: about the number of cores. **IO-bound pools**: cores × (1 + wait time / compute time), but downstream capacity is the real limit.\n\n**Bounded queues and rejection**: `Executors.newFixedThreadPool` uses an unbounded queue: under overload, tasks pile up, latency grows without bound, memory fills. Use `ThreadPoolExecutor` with a bounded queue and a rejection policy (`CallerRunsPolicy` applies backpressure; `AbortPolicy` fails fast)." },
        { kind: "code", caption: "A bounded, observable executor", code: `@Bean
ThreadPoolTaskExecutor reportExecutor(MeterRegistry registry) {
  var ex = new ThreadPoolTaskExecutor();
  ex.setCorePoolSize(8);
  ex.setMaxPoolSize(8);
  ex.setQueueCapacity(200);                                   // bounded!
  ex.setRejectedExecutionHandler(new ThreadPoolExecutor.CallerRunsPolicy());
  ex.setThreadNamePrefix("report-");
  ex.setTaskDecorator(new ContextPropagatingTaskDecorator()); // MDC, security, tracing
  ex.initialize();
  ExecutorServiceMetrics.monitor(registry, ex.getThreadPoolExecutor(), "report");
  return ex;
}` },
      ],
    },
    {
      heading: "Virtual threads (JDK 21+)",
      blocks: [
        { kind: "prose", md: "**Virtual threads** are lightweight threads managed by the JVM; blocking IO unmounts them from a small set of carrier threads, so you can have millions. In Spring Boot: `spring.threads.virtual.enabled=true`.\n\n**What they fix:** running out of platform threads when most requests are waiting on IO; simpler code than reactive.\n\n**What they don't fix:**\n- A slow database or 10-connection pool: now 10,000 virtual threads wait for 10 connections. Downstream limits still apply; use semaphores/bulkheads.\n- CPU-bound work.\n- **Pinning**: in JDK 21–23, blocking inside `synchronized` pins the carrier thread (fixed in JDK 24 via JEP 491). Native calls still pin.\n- ThreadLocal-heavy code: millions of threads × ThreadLocals = memory; prefer scoped values.\n\nDon't pool virtual threads; create one per task." },
        { kind: "callout", tone: "info", title: "Metrics to watch", md: "Tomcat: `tomcat.threads.busy` vs max. Executors: active, queued, rejected. Hikari: `hikaricp.connections.active`, `pending`, `acquire` time. Pending > 0 for long periods = pool starvation." },
      ],
    },
  ],
  outcomes: { explain: ["How pools interact", "Little's Law sizing", "Virtual threads' benefits and limits"], implement: ["Bounded executors with metrics and context propagation"], gaps: ["Pool exhaustion debugging exercise"] },
  exercises: [
    { level: "Understand", prompt: "200 Tomcat threads, Hikari pool 10: what happens under load?", solution: "Only 10 requests can use the database at once; other threads block waiting for a connection up to connectionTimeout (30 s default). Under heavy load, threads pile up waiting, latency rises, and requests start failing with connection timeouts while the DB itself might be fine." },
    { level: "Understand", prompt: "Do virtual threads fix a slow database?", solution: "No. They remove the platform-thread limit for blocking IO, but the database and connection pool still cap concurrency; more waiting threads just queue on the pool. Fix the slow queries or capacity, and bound concurrency." },
    { level: "Design", prompt: "Size a Hikari pool: 300 req/s per instance, each request does 2 queries of 5 ms, 6 instances, DB max_connections 200.", solution: "Per instance: 300 × 0.010 s = 3 connections busy on average; size ~10 for peaks. 6 × 10 = 60 connections, well within 200 (leave room for admin, migrations, other services)." },
  ],
  interview: [
    { q: "How do you size a thread pool?", a: "Use Little's Law (concurrency = throughput × latency), about core count for CPU-bound work, larger for IO-bound, capped by downstream capacity; use bounded queues with explicit rejection and monitor active/queued/rejected.", bar: "Mentions downstream limits." },
    { q: "Why avoid Executors.newFixedThreadPool in services?", a: "Its unbounded queue hides overload: tasks accumulate, latency and memory grow without bound instead of rejecting or applying backpressure." },
    { q: "What are virtual threads good for?", a: "High-concurrency blocking IO workloads with simple imperative code; not for CPU-bound work or bypassing downstream limits." },
  ],
  references: [
    { title: "Oracle docs: Virtual threads", url: "https://docs.oracle.com/en/java/javase/21/core/virtual-threads.html" },
    { title: "HikariCP: About pool sizing", url: "https://github.com/brettwooldridge/HikariCP/wiki/About-Pool-Sizing" },
  ],
};

const CONCURRENCY: DeepDive = {
  id: "be-concurrency",
  title: "Concurrency in production services",
  minutes: 22,
  goal: "Parallelise downstream calls safely with CompletableFuture or structured concurrency, use @Async with explicit executors, propagate context (MDC, security, tracing), and avoid shared-state bugs.",
  prereqs: ["Thread pools", "CompletableFuture (LLD Java)"],
  sections: [
    {
      heading: "Start here: doing things at the same time, safely",
      blocks: [
        { kind: "prose", md: "A product page needs price (80 ms), stock (60 ms) and reviews (120 ms). Sequentially: 260 ms. In parallel: ~120 ms. But concurrency brings new failure modes: lost context, unbounded parallelism, shared mutable state, and errors that vanish in background threads.\n\n**Analogy.** Sending three friends to three shops at once is faster than going yourself to each. But you must give each a shopping list (context), a time limit (timeout), and decide what to do if one shop is closed (fallback)." },
      ],
    },
    {
      heading: "Parallel fan-out",
      blocks: [
        { kind: "code", caption: "CompletableFuture with timeouts and fallbacks", code: `public ProductPage page(long id) {
  var price   = CompletableFuture.supplyAsync(() -> pricing.get(id), ioExecutor)
                  .orTimeout(300, MILLISECONDS);
  var stock   = CompletableFuture.supplyAsync(() -> inventory.get(id), ioExecutor)
                  .completeOnTimeout(Stock.unknown(), 200, MILLISECONDS);
  var reviews = CompletableFuture.supplyAsync(() -> reviewsClient.top(id), ioExecutor)
                  .exceptionally(ex -> List.of());              // optional data: degrade

  return CompletableFuture.allOf(price, stock, reviews)
      .thenApply(v -> new ProductPage(price.join(), stock.join(), reviews.join()))
      .join();                                                 // price failure propagates
}` },
        { kind: "prose", md: "**Rules:**\n- Always pass an **explicit executor**. The default `ForkJoinPool.commonPool()` is shared JVM-wide and sized for CPU work; blocking IO in it starves everything else.\n- Put **timeouts** on every future; decide which parts are required (fail) vs optional (fallback).\n- Prefer **immutable** results and messages between threads.\n- With virtual threads, **structured concurrency** (`StructuredTaskScope`, preview in recent JDKs) makes fan-out simpler: subtasks are scoped, cancelled together, and errors propagate." },
      ],
    },
    {
      heading: "@Async, context and shared state",
      blocks: [
        { kind: "prose", md: "**@Async pitfalls:**\n- Like `@Transactional`, it works via a proxy: calling an `@Async` method from the same class runs synchronously.\n- Without a configured executor, older Spring versions used `SimpleAsyncTaskExecutor` (a new thread per task, unbounded). Define a bounded `ThreadPoolTaskExecutor`.\n- Exceptions in `void` async methods are swallowed unless you set an `AsyncUncaughtExceptionHandler`.\n- Transactions don't span threads: the async method runs in its own transaction (or none).\n\n**Context propagation**: MDC (correlation ids), `SecurityContextHolder`, tracing spans and tenant ids are ThreadLocal-based and don't follow you to another thread. Use a `TaskDecorator` (Spring's `ContextPropagatingTaskDecorator` with Micrometer context-propagation), `DelegatingSecurityContextExecutor`, or OpenTelemetry's context wrappers.\n\n**Shared state bugs**: singleton Spring beans are shared by all request threads, so mutable fields in a `@Service` are a race (classic: a `SimpleDateFormat` field). Keep beans stateless; use `ConcurrentHashMap`/atomics where shared state is needed; use `LongAdder` for hot counters." },
        { kind: "callout", tone: "warn", title: "Testing races", md: "Races hide in unit tests. Use load tests with concurrency, `jcstress` for low-level primitives, thread-safety reviews, and assertions on invariants (e.g. total stock never negative) in integration tests running parallel requests." },
      ],
    },
  ],
  outcomes: { explain: ["Safe fan-out", "@Async pitfalls", "Context propagation", "Shared-state bugs in singletons"], implement: ["CompletableFuture with explicit executors and timeouts", "TaskDecorator for context"], gaps: ["Low-level primitives: LLD Java concurrency lessons"] },
  exercises: [
    { level: "Implement", prompt: "How would you parallelise three downstream calls safely?", solution: "Use CompletableFuture.supplyAsync with a bounded IO executor (or virtual threads / StructuredTaskScope), add per-call timeouts, define fallbacks for optional data, combine with allOf, propagate context via a TaskDecorator, and bound total concurrency to protect downstreams." },
    { level: "Implement", prompt: "How do you propagate the security context to async threads?", solution: "Wrap the executor with DelegatingSecurityContextAsyncTaskExecutor (or a TaskDecorator that copies SecurityContextHolder's context and restores/clears it after the task), or set SecurityContextHolder strategy appropriately for managed executors." },
    { level: "Debug", prompt: "Dates in a report are occasionally garbled under load. The service has a private SimpleDateFormat field. Why?", solution: "SimpleDateFormat isn't thread-safe and the singleton bean is shared by concurrent request threads, so internal state gets corrupted. Use the immutable, thread-safe DateTimeFormatter instead." },
  ],
  interview: [
    { q: "What's wrong with using the common ForkJoinPool for IO calls?", a: "It's shared across the JVM and sized to CPU cores; blocking IO tasks occupy its few threads and starve parallel streams and other async work. Use a dedicated executor.", bar: "Mentions explicit executors." },
    { q: "Why does @Async sometimes not run asynchronously?", a: "Self-invocation bypasses the Spring proxy, @EnableAsync is missing, or the method isn't public; then the call runs on the caller's thread." },
    { q: "How do you keep correlation ids in logs across threads?", a: "Propagate MDC/tracing context with a TaskDecorator or context-propagation library and clear it after the task; OpenTelemetry instrumentation can do this automatically." },
  ],
  references: [
    { title: "Spring docs: Task execution and scheduling", url: "https://docs.spring.io/spring-framework/reference/integration/scheduling.html" },
    { title: "OpenJDK JEP 505: Structured Concurrency", url: "https://openjdk.org/jeps/505" },
  ],
};

export const BE_DIVES_1: DeepDive[] = [JVM_ARCH, JVM_MEMORY, GC, JAVA_MEMORY, THREAD_POOLS, CONCURRENCY];
