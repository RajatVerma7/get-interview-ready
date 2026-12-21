import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   LLD CASE STUDIES (part 5) — Logging Framework, In-memory Cache,
                               Task Scheduler, File Storage, Inventory
   ════════════════════════════════════════════════════════════════════ */

const LOGGING: DeepDive = {
  id: "lld-logging-framework",
  title: "Case study: Logging Framework (like Log4j / Logback), worked end to end",
  minutes: 32,
  goal: "Design a logging library with levels, hierarchical loggers, pluggable appenders and layouts, and an async mode that never blocks or crashes the application.",
  prereqs: ["Chain of Responsibility, Strategy, Singleton, Observer chapters", "BlockingQueue & executors (LLD Phase 3)"],
  sections: [
    {
      heading: "Step 1: clarify requirements",
      blocks: [
        { kind: "prose", md: "- *API?* → `Logger log = LogManager.getLogger(OrderService.class); log.info(\"placed {}\", id);`\n- *Levels?* → TRACE < DEBUG < INFO < WARN < ERROR < FATAL; a logger prints a message only if its level is ≥ the logger's threshold.\n- *Hierarchy?* → Logger names are dotted (`com.shop.order.OrderService`); config on `com.shop` applies to everything below unless overridden.\n- *Destinations?* → Console, file, rolling file (by size/date), remote (HTTP/Kafka); several at once.\n- *Formats?* → Pattern text and JSON.\n- *Performance?* → Disabled levels must cost almost nothing; optional async mode with a bounded buffer; logging must never throw into application code.\n- *Context?* → MDC (request id, user id) attached automatically." },
      ],
    },
    {
      heading: "Step 2: entities and class diagram",
      blocks: [
        { kind: "prose", md: "- **LogManager** — factory and registry of loggers by name (one Logger per name).\n- **Logger** — name, effective level, parent, appenders; creates **LogEvent**s.\n- **LogEvent** — timestamp, level, logger name, thread, message template + args, throwable, MDC snapshot. Immutable.\n- **Appender** — where events go (Strategy); has a **Layout** (how they're formatted) and optional **Filter**s.\n- **AsyncAppender** — Decorator around any appender with a queue and a background thread." },
        {
          kind: "diagram",
          caption: "Loggers form a tree; each appender pairs a destination with a layout.",
          height: 400,
          uml: {
            classes: [
              { name: "LogManager", members: ["-loggers: ConcurrentMap<String, Logger>", "+getLogger(name)"] },
              { name: "Logger", members: ["-name", "-level", "-parent: Logger", "-appenders", "+info(fmt, args)", "+isEnabled(level)"] },
              { name: "Appender", stereotype: "interface", members: ["+append(LogEvent)"] },
              { name: "Layout", stereotype: "interface", members: ["+format(LogEvent): String"] },
              { name: "RollingFileAppender", members: ["-layout", "-policy"] },
              { name: "AsyncAppender", stereotype: "decorator", members: ["-queue", "-delegate: Appender"] },
            ],
            relations: [
              ["LogManager", "Logger", "creates"],
              ["Logger", "Appender", "has *"],
              ["RollingFileAppender", "Appender", "implements"],
              ["AsyncAppender", "Appender", "implements"],
              ["RollingFileAppender", "Layout", "uses"],
            ],
          },
        },
      ],
    },
    {
      heading: "Step 3: the core code",
      blocks: [
        { kind: "code", caption: "Logger: cheap level check, lazy formatting, walk up the hierarchy.", code: `public final class Logger {
    private final String name;
    private final Logger parent;
    private volatile Level level;                              // null = inherit from parent
    private final List<Appender> appenders = new CopyOnWriteArrayList<>();
    private volatile boolean additive = true;                  // also send to parents' appenders

    public boolean isEnabled(Level l) { return l.ordinal() >= effectiveLevel().ordinal(); }

    Level effectiveLevel() {
        for (Logger lg = this; lg != null; lg = lg.parent) if (lg.level != null) return lg.level;
        return Level.INFO;
    }

    public void info(String fmt, Object... args) { log(Level.INFO, fmt, args, null); }
    public void error(String fmt, Throwable t, Object... args) { log(Level.ERROR, fmt, args, t); }

    private void log(Level l, String fmt, Object[] args, Throwable t) {
        if (!isEnabled(l)) return;                             // disabled: no formatting, no allocation of the event
        LogEvent e = new LogEvent(Instant.now(), l, name, Thread.currentThread().getName(),
                                  fmt, args, t, MDC.copy());
        for (Logger lg = this; lg != null; lg = lg.additive ? lg.parent : null)
            for (Appender a : lg.appenders) safeAppend(a, e);
    }

    private static void safeAppend(Appender a, LogEvent e) {
        try { a.append(e); }
        catch (RuntimeException ex) { InternalStatus.report("appender failed", ex); }   // never throw into app code
    }
}` },
        { kind: "code", caption: "AsyncAppender: bounded queue, background writer, explicit overflow policy.", code: `public final class AsyncAppender implements Appender, AutoCloseable {
    private final Appender delegate;
    private final BlockingQueue<LogEvent> queue;
    private final boolean dropWhenFull;
    private final LongAdder dropped = new LongAdder();
    private final Thread worker;
    private volatile boolean running = true;

    public AsyncAppender(Appender delegate, int capacity, boolean dropWhenFull) {
        this.delegate = delegate; this.queue = new ArrayBlockingQueue<>(capacity); this.dropWhenFull = dropWhenFull;
        this.worker = Thread.ofPlatform().daemon().name("async-log").start(this::drain);
    }

    public void append(LogEvent e) {
        if (!dropWhenFull) { putUninterruptibly(e); return; }   // back-pressure: caller waits
        if (queue.offer(e)) return;                               // there was room
        if (e.level().ordinal() >= Level.ERROR.ordinal()) putUninterruptibly(e);   // never lose ERRORs
        else dropped.increment();                                 // drop low-value events, but count them
    }

    private void drain() {
        while (running || !queue.isEmpty()) {
            try {
                LogEvent e = queue.poll(200, TimeUnit.MILLISECONDS);
                if (e != null) delegate.append(e);
            } catch (InterruptedException ie) { Thread.currentThread().interrupt(); return; }
            catch (RuntimeException ex) { InternalStatus.report("async delegate failed", ex); }
        }
    }

    public void close() throws InterruptedException { running = false; worker.join(5_000); }   // flush on shutdown
}` },
        { kind: "trace", caption: "log.debug(\"cart {}\", cart) when OrderService's effective level is INFO.", steps: [
          "`debug` calls `isEnabled(DEBUG)`. `OrderService` has no level, `com.shop.order` has none, `com.shop` is INFO → effective INFO.",
          "DEBUG < INFO → return immediately. The message was never formatted and `cart.toString()` was never called — that's why parameterised messages (`\"cart {}\"`) beat string concatenation.",
          "`log.info(\"placed {}\", id)` passes the check, builds an immutable LogEvent with an MDC snapshot (request id), and hands it to OrderService's appenders, then its parents' (additivity).",
          "An AsyncAppender just enqueues and returns in microseconds; the background thread formats the event with the layout and writes the file.",
        ] },
      ],
    },
    {
      heading: "Step 4: patterns, follow-ups and mistakes",
      blocks: [
        { kind: "prose", md: "**Patterns:** Factory + registry (`LogManager.getLogger` returns one Logger per name — a 'multiton'); Composite/Chain (events flow up the logger tree); Strategy (appenders, layouts, rolling policies); Decorator (AsyncAppender); Observer-like fan-out to multiple appenders; Facade (SLF4J over implementations).\n\n**Follow-ups:**\n- *Rolling files* → a `RollingPolicy` (size or time) checked before each write: close, rename `app.log` → `app-2026-12-21.log`, open a new file, delete beyond N archives.\n- *Change levels at runtime* → levels are `volatile`; an admin endpoint sets them, and `effectiveLevel` can be cached and invalidated on change.\n- *MDC in async code* → MDC is thread-local; copy it into the event at log time (as above) and into tasks submitted to executors.\n- *Structured logging* → a JSON layout writing fields (`level`, `msg`, `traceId`, ...) for log aggregation." },
        { kind: "callout", tone: "danger", title: "Common mistakes", md: "- Formatting the message before checking the level.\n- An unbounded async queue (out-of-memory under load) or one that silently drops ERRORs.\n- Appender exceptions propagating into business code.\n- Reading MDC on the background thread (it's empty there).\n- A global `synchronized` around all appenders." },
      ],
    },
  ],
  outcomes: {
    explain: ["Effective level via the logger hierarchy", "Why disabled logging must be nearly free", "Async logging trade-offs: block vs drop, and flushing on shutdown"],
    implement: ["Logger with lazy formatting and additivity", "Bounded AsyncAppender with an overflow policy"],
    gaps: ["Eager formatting", "Unbounded queues", "Losing MDC across threads"],
  },
  exercises: [
    { level: "Implement", prompt: "Implement a `PatternLayout` supporting `%d %level [%thread] %logger - %msg%n`.", solution: "Parse the pattern once into a list of tokens (literal text or converter). Converters: `%d` → ISO timestamp, `%level` → level name, `%thread`, `%logger`, `%msg` → `MessageFormatter.format(fmt, args)` replacing `{}` placeholders in order, `%n` → line separator. `format(event)` iterates tokens appending to a `StringBuilder`; append the stack trace if `event.throwable()` is present. Parsing once makes each format call cheap." },
    { level: "Debug", prompt: "Under a traffic spike the service runs out of memory, and heap dumps show millions of LogEvent objects. Explain.", solution: "The async appender uses an unbounded queue (e.g. `LinkedBlockingQueue` without capacity) and the writer (slow disk or remote endpoint) can't keep up, so events accumulate until OOM. Use a bounded queue with an explicit policy — block (back-pressure) or drop lower levels with a counter — and alert on drops." },
    { level: "Understand", prompt: "Why does `log.debug(\"user \" + user)` cost more than `log.debug(\"user {}\", user)` when debug is off?", solution: "String concatenation is evaluated before the method is called, so `user.toString()` and a new String are created even though the call returns immediately. With a placeholder, only the reference is passed; formatting happens after the level check, so a disabled call does almost no work." },
  ],
  interview: [
    { q: "How do loggers find their effective level?", a: "Logger names form a dotted hierarchy. A logger without an explicit level inherits from the nearest ancestor that has one, up to the root. That lets you set `com.shop` to INFO and `com.shop.payment` to DEBUG. Lookups can be cached and invalidated when config changes.", bar: "Hierarchy and inheritance." },
    { q: "How does async logging work and what's the risk?", a: "The logging call builds an immutable event (with an MDC snapshot) and enqueues it on a bounded queue; a background thread formats and writes it. Risks: a full queue — you must choose blocking (back-pressure) or dropping (usually lower levels first, never errors) — and losing buffered events on shutdown, so flush on close.", bar: "Bounded queue, overflow policy, shutdown flush, MDC copy." },
    { q: "Which patterns appear in a logging framework?", a: "Factory/registry for loggers by name, Strategy for appenders, layouts and rolling policies, Decorator for async and filtering wrappers, Chain of Responsibility for events propagating up the logger hierarchy, and Facade in SLF4J over Logback or Log4j.", bar: "Mapping each pattern to a component." },
  ],
  references: [
    { title: "Logback — Architecture (loggers, appenders, layouts)", url: "https://logback.qos.ch/manual/architecture.html" },
    { title: "SLF4J — Parameterized logging FAQ", url: "https://www.slf4j.org/faq.html#logging_performance" },
  ],
};

const CACHE: DeepDive = {
  id: "lld-in-memory-cache",
  title: "Case study: In-memory Cache with LRU/LFU and TTL, worked end to end",
  minutes: 34,
  goal: "Build a thread-safe generic cache with O(1) LRU and LFU eviction, TTL expiry, a read-through loader that avoids stampedes, and stats.",
  prereqs: ["Collections internals (HashMap, LinkedHashMap)", "Locks & ConcurrentHashMap (LLD Phase 3)", "Strategy and Proxy chapters"],
  sections: [
    {
      heading: "Step 1: clarify requirements",
      blocks: [
        { kind: "prose", md: "- *API?* → `get(k)`, `put(k, v)`, `put(k, v, ttl)`, `remove(k)`, `stats()`; optionally `get(k, loader)` (read-through).\n- *Capacity?* → By entry count (bytes is a follow-up).\n- *Eviction?* → LRU by default, LFU pluggable.\n- *Expiry?* → Per-entry TTL.\n- *Concurrency?* → Many threads; gets must be fast.\n- *Scope?* → Single process (a distributed cache is a different design)." },
      ],
    },
    {
      heading: "Step 2: O(1) LRU — HashMap + doubly linked list",
      blocks: [
        { kind: "prose", md: "LRU must answer two questions in O(1): *where is key k?* (a hash map) and *which entry was used least recently?* (a doubly linked list ordered by recency: most recent at the head, least recent at the tail). On every `get` or `put`, move the node to the head — O(1) because the map gives you the node and the list is doubly linked. On overflow, remove the tail.\n\nIn Java, `LinkedHashMap(capacity, 0.75f, true)` with `removeEldestEntry` already does this (access order). Interviewers usually want you to build it by hand first, then mention the shortcut." },
        { kind: "code", caption: "Eviction policy as a strategy; LRU with a hand-built list.", code: `public interface EvictionPolicy<K> {
    void onAccess(K key);
    void onInsert(K key);
    void onRemove(K key);
    K victim();                                   // key to evict when full
}

public final class LruPolicy<K> implements EvictionPolicy<K> {
    private static final class Node<K> { K key; Node<K> prev, next; Node(K k) { key = k; } }
    private final Map<K, Node<K>> nodes = new HashMap<>();
    private final Node<K> head = new Node<>(null), tail = new Node<>(null);   // sentinels
    public LruPolicy() { head.next = tail; tail.prev = head; }

    public void onInsert(K k) { Node<K> n = new Node<>(k); nodes.put(k, n); addFirst(n); }
    public void onAccess(K k) { Node<K> n = nodes.get(k); if (n != null) { unlink(n); addFirst(n); } }
    public void onRemove(K k) { Node<K> n = nodes.remove(k); if (n != null) unlink(n); }
    public K victim()         { return tail.prev == head ? null : tail.prev.key; }

    private void addFirst(Node<K> n) { n.next = head.next; n.prev = head; head.next.prev = n; head.next = n; }
    private void unlink(Node<K> n)   { n.prev.next = n.next; n.next.prev = n.prev; }
}` },
      ],
    },
    {
      heading: "Step 3: O(1) LFU — frequency buckets",
      blocks: [
        { kind: "prose", md: "LFU evicts the key used **least often**; ties broken by least recent. A heap would be O(log n). The O(1) trick: keep `freq` per key and, for each frequency, a `LinkedHashSet` of keys in recency order; track `minFreq`. On access, move the key from bucket f to bucket f+1 and bump `minFreq` if bucket f became empty and was the minimum. A new key always starts at frequency 1, so `minFreq = 1` after an insert. The victim is the first key in bucket `minFreq`." },
        { kind: "code", caption: "LFU policy in O(1).", code: `public final class LfuPolicy<K> implements EvictionPolicy<K> {
    private final Map<K, Integer> freq = new HashMap<>();
    private final Map<Integer, LinkedHashSet<K>> buckets = new HashMap<>();
    private int minFreq = 0;

    public void onInsert(K k) { freq.put(k, 1); buckets.computeIfAbsent(1, f -> new LinkedHashSet<>()).add(k); minFreq = 1; }

    public void onAccess(K k) {
        Integer f = freq.get(k); if (f == null) return;
        LinkedHashSet<K> b = buckets.get(f); b.remove(k);
        if (b.isEmpty()) { buckets.remove(f); if (minFreq == f) minFreq = f + 1; }
        freq.put(k, f + 1);
        buckets.computeIfAbsent(f + 1, x -> new LinkedHashSet<>()).add(k);
    }

    public void onRemove(K k) {
        Integer f = freq.remove(k); if (f == null) return;
        LinkedHashSet<K> b = buckets.get(f); b.remove(k);
        if (b.isEmpty()) buckets.remove(f);      // minFreq may be stale; victim() repairs it
    }

    public K victim() {
        if (freq.isEmpty()) return null;
        while (!buckets.containsKey(minFreq)) minFreq++;
        return buckets.get(minFreq).iterator().next();
    }
}` },
      ],
    },
    {
      heading: "Step 4: the cache — TTL, concurrency, read-through",
      blocks: [
        {
          kind: "diagram",
          caption: "Cache delegates eviction to a policy and loading to a loader.",
          height: 340,
          uml: {
            classes: [
              { name: "Cache<K,V>", members: ["-entries: Map<K, Entry>", "-policy", "-lock", "+get(k)", "+put(k, v, ttl)", "+get(k, loader)"] },
              { name: "EvictionPolicy<K>", stereotype: "interface", members: ["+onAccess", "+onInsert", "+victim()"] },
              { name: "LruPolicy", members: [] },
              { name: "LfuPolicy", members: [] },
              { name: "CacheStats", members: ["-hits", "-misses", "-evictions"] },
            ],
            relations: [
              ["Cache<K,V>", "EvictionPolicy<K>", "uses"],
              ["LruPolicy", "EvictionPolicy<K>", "implements"],
              ["LfuPolicy", "EvictionPolicy<K>", "implements"],
              ["Cache<K,V>", "CacheStats", "has-a"],
            ],
          },
        },
        { kind: "code", caption: "Cache with TTL (lazy expiry), one lock, and stampede-free loading.", code: `public final class Cache<K, V> {
    private record Entry<V>(V value, long expiresAtNanos) {
        boolean expired(long now) { return expiresAtNanos > 0 && now >= expiresAtNanos; }
    }
    private final int capacity;
    private final Map<K, Entry<V>> map = new HashMap<>();
    private final EvictionPolicy<K> policy;
    private final ReentrantLock lock = new ReentrantLock();
    private final ConcurrentHashMap<K, CompletableFuture<V>> inFlight = new ConcurrentHashMap<>();
    private final LongAdder hits = new LongAdder(), misses = new LongAdder(), evictions = new LongAdder();
    private final LongSupplier clock;   // System::nanoTime, injectable for tests

    public Optional<V> get(K k) {
        lock.lock();
        try {
            Entry<V> e = map.get(k);
            if (e == null) { misses.increment(); return Optional.empty(); }
            if (e.expired(clock.getAsLong())) { map.remove(k); policy.onRemove(k); misses.increment(); return Optional.empty(); }
            policy.onAccess(k);                       // LRU/LFU bookkeeping mutates -> needs the lock
            hits.increment();
            return Optional.of(e.value());
        } finally { lock.unlock(); }
    }

    public void put(K k, V v, Duration ttl) {
        long exp = ttl == null ? 0 : clock.getAsLong() + ttl.toNanos();
        lock.lock();
        try {
            if (map.containsKey(k)) { map.put(k, new Entry<>(v, exp)); policy.onAccess(k); return; }
            if (map.size() >= capacity) {
                K victim = policy.victim();
                map.remove(victim); policy.onRemove(victim); evictions.increment();
            }
            map.put(k, new Entry<>(v, exp)); policy.onInsert(k);
        } finally { lock.unlock(); }
    }

    /** Read-through: concurrent misses for the same key trigger ONE load. */
    public V get(K k, Function<K, V> loader, Duration ttl) {
        Optional<V> hit = get(k);
        if (hit.isPresent()) return hit.get();
        CompletableFuture<V> mine = new CompletableFuture<>();
        CompletableFuture<V> existing = inFlight.putIfAbsent(k, mine);
        if (existing != null) return existing.join();             // someone else is loading: wait for it
        try {
            V v = loader.apply(k);                                 // called outside the cache lock
            put(k, v, ttl);
            mine.complete(v);
            return v;
        } catch (RuntimeException ex) { mine.completeExceptionally(ex); throw ex; }
        finally { inFlight.remove(k, mine); }
    }
}` },
        { kind: "callout", tone: "warn", title: "Why a lock even for get()", md: "In LRU and LFU, a **read mutates** the eviction structure (move to head, bump frequency). So `get` can't be lock-free with these simple structures. Production caches (Caffeine) avoid the contention by recording accesses in lock-free buffers and replaying them in batches, and by striping. For an interview, a single lock is correct; mention striping/segmenting as the scaling step." },
      ],
    },
    {
      heading: "Step 5: follow-ups and mistakes",
      blocks: [
        { kind: "prose", md: "- *Background expiry* → lazy expiry alone leaves dead entries occupying capacity; add a sweeper every few seconds that samples or scans entries (Redis samples 20 random keys with TTLs and repeats if many were expired).\n- *Capacity in bytes* → a `Weigher` per entry; evict until total weight fits.\n- *Better hit rates* → W-TinyLFU (used by Caffeine) combines a small LRU window with an LFU main area guarded by a frequency sketch.\n- *Write-through / write-behind* → a `CacheWriter` called on put (sync) or queued (async)." },
        { kind: "callout", tone: "danger", title: "Common mistakes", md: "- O(n) eviction by scanning for the oldest entry.\n- Calling the loader while holding the cache lock (blocks every other key).\n- Concurrent misses all hitting the database (no single-flight).\n- Using `System.currentTimeMillis()` for TTL (it can jump; prefer `nanoTime` for durations).\n- Forgetting to update the policy on removal, leaving ghost keys to be 'evicted' later." },
      ],
    },
  ],
  outcomes: {
    explain: ["How HashMap + doubly linked list gives O(1) LRU", "How frequency buckets give O(1) LFU", "Why reads need the lock, and how to prevent cache stampedes"],
    implement: ["Pluggable LRU and LFU policies", "A cache with TTL, stats and single-flight read-through"],
    gaps: ["Loading under the lock", "O(n) eviction", "Stale policy state after removals"],
  },
  exercises: [
    { level: "Implement", prompt: "Implement an LRU cache in 10 lines using LinkedHashMap.", solution: "`class Lru<K, V> extends LinkedHashMap<K, V> { private final int cap; Lru(int cap){ super(16, 0.75f, true); this.cap = cap; } @Override protected boolean removeEldestEntry(Map.Entry<K, V> e){ return size() > cap; } }` — `true` = access order; wrap with `Collections.synchronizedMap` or a lock for thread safety." },
    { level: "Debug", prompt: "When a popular key expires, the database CPU spikes to 100% for a few seconds. Why, and what in this design prevents it?", solution: "Cache stampede: hundreds of concurrent requests miss at once and all query the database. The `inFlight` map makes loads single-flight: the first miss registers a future and loads; others wait on that future. Additional mitigations: refresh-ahead (reload shortly before expiry) and TTL jitter so many keys don't expire at the same moment." },
    { level: "Understand", prompt: "Walk through LFU with capacity 2: put(a), put(b), get(a), put(c). Which key is evicted?", solution: "put(a): freq a=1, minFreq 1. put(b): b=1. get(a): a moves to bucket 2; bucket 1 still has b, so minFreq stays 1. put(c): full, victim = first key in bucket 1 = b → evict b. Insert c with freq 1, minFreq 1. Remaining: a (2), c (1)." },
  ],
  interview: [
    { q: "How do you implement LRU in O(1)?", a: "A hash map from key to node plus a doubly linked list ordered by recency. Get and put move the node to the head in O(1); eviction removes the tail in O(1). Java's LinkedHashMap in access order with removeEldestEntry does exactly this.", bar: "Both structures and why each is needed." },
    { q: "How would you make the cache thread-safe and fast?", a: "Correct first: one lock around map and policy updates, because LRU/LFU reads mutate state. To scale: stripe the cache into segments by key hash each with its own lock, or buffer access events lock-free and apply them in batches like Caffeine. Never call loaders under the lock; use single-flight futures per key.", bar: "Understanding that reads mutate eviction state." },
    { q: "How do you handle TTL?", a: "Store an expiry timestamp per entry (nanoTime-based). Check on read and treat expired entries as misses (lazy expiry), plus a periodic sweeper that removes expired entries so they don't occupy capacity. Add jitter to TTLs to avoid synchronized mass expiry.", bar: "Lazy + active expiry, plus jitter." },
  ],
  references: [
    { title: "Caffeine — Design (W-TinyLFU)", url: "https://github.com/ben-manes/caffeine/wiki/Design" },
    { title: "LinkedHashMap (Java SE API)", url: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/LinkedHashMap.html" },
  ],
};

const TASK_SCHEDULER: DeepDive = {
  id: "lld-task-scheduler",
  title: "Case study: Task Scheduler, worked end to end",
  minutes: 32,
  goal: "Build a scheduler for one-off, delayed and recurring (cron) jobs with a priority queue, worker pool, retries, overlap rules and clean cancellation.",
  prereqs: ["Command chapter", "PriorityQueue, DelayQueue and executors (LLD Phase 3)"],
  sections: [
    {
      heading: "Step 1: clarify requirements",
      blocks: [
        { kind: "prose", md: "- *Job types?* → Run once at a time, run after a delay, run on a fixed interval, run on a cron expression.\n- *Operations?* → schedule, cancel, pause/resume, list, history.\n- *Failures?* → Retry with backoff up to N times, then mark FAILED.\n- *Concurrency?* → A worker pool of size W; a recurring job must not overlap with itself (configurable).\n- *Missed runs?* → If the app was down at 9:00, on restart either fire once or skip (configurable).\n- *Persistence?* → In-process for the core design; persistence is a follow-up." },
      ],
    },
    {
      heading: "Step 2: design and class diagram",
      blocks: [
        { kind: "prose", md: "The core idea: a **min-heap of 'next run times'**. A single dispatcher thread sleeps until the earliest job is due, hands it to a worker pool, and — for recurring jobs — computes the next run time and pushes it back. Workers never decide timing; the dispatcher never runs job code." },
        {
          kind: "diagram",
          caption: "Dispatcher waits on a time-ordered queue; workers execute; triggers compute next times.",
          height: 380,
          uml: {
            classes: [
              { name: "Scheduler", members: ["-queue: PriorityQueue<ScheduledRun>", "-workers: ExecutorService", "+schedule(job, trigger)", "+cancel(jobId)"] },
              { name: "Job", stereotype: "interface", members: ["+run(ctx)"] },
              { name: "Trigger", stereotype: "interface", members: ["+next(after): Optional<Instant>"] },
              { name: "CronTrigger", members: ["-expression"] },
              { name: "FixedRateTrigger", members: ["-period"] },
              { name: "JobRecord", members: ["-id", "-status", "-attempts", "-running: AtomicBoolean"] },
            ],
            relations: [
              ["Scheduler", "Job", "runs"],
              ["Scheduler", "Trigger", "asks next()"],
              ["CronTrigger", "Trigger", "implements"],
              ["FixedRateTrigger", "Trigger", "implements"],
              ["Scheduler", "JobRecord", "tracks"],
            ],
          },
        },
      ],
    },
    {
      heading: "Step 3: the core code",
      blocks: [
        { kind: "code", caption: "Triggers as strategies.", code: `public interface Trigger { Optional<Instant> next(Instant after); }

public record OnceAt(Instant at) implements Trigger {
    public Optional<Instant> next(Instant after) { return at.isAfter(after) ? Optional.of(at) : Optional.empty(); }
}
public record FixedRate(Instant start, Duration period) implements Trigger {
    public Optional<Instant> next(Instant after) {
        if (after.isBefore(start)) return Optional.of(start);
        long n = Duration.between(start, after).toNanos() / period.toNanos() + 1;
        return Optional.of(start.plus(period.multipliedBy(n)));      // aligned to start: no drift
    }
}
public record Cron(CronExpression expr, ZoneId zone) implements Trigger {   // e.g. Spring's CronExpression
    public Optional<Instant> next(Instant after) {
        return Optional.ofNullable(expr.next(after.atZone(zone))).map(ZonedDateTime::toInstant);
    }
}` },
        { kind: "code", caption: "Dispatcher loop with a condition variable, overlap guard and retries.", code: `public final class Scheduler {
    private record Run(Instant at, String jobId, int attempt) {}
    private final PriorityQueue<Run> queue = new PriorityQueue<>(Comparator.comparing(Run::at));
    private final Map<String, JobRecord> jobs = new ConcurrentHashMap<>();
    private final ReentrantLock lock = new ReentrantLock();
    private final Condition changed = lock.newCondition();
    private final ExecutorService workers;
    private final Clock clock;

    public String schedule(Job job, Trigger trigger, RetryPolicy retry) {
        JobRecord r = new JobRecord(UUID.randomUUID().toString(), job, trigger, retry);
        jobs.put(r.id(), r);
        trigger.next(clock.instant()).ifPresent(t -> enqueue(new Run(t, r.id(), 0)));
        return r.id();
    }

    public void cancel(String id) { JobRecord r = jobs.remove(id); if (r != null) r.cancel(); }   // lazy: skipped when popped

    private void enqueue(Run run) {
        lock.lock();
        try { queue.add(run); changed.signal(); }      // wake the dispatcher: maybe this is earlier than what it waits for
        finally { lock.unlock(); }
    }

    void dispatchLoop() throws InterruptedException {
        while (!Thread.currentThread().isInterrupted()) {
            Run due;
            lock.lock();
            try {
                while (queue.isEmpty()) changed.await();
                Duration wait = Duration.between(clock.instant(), queue.peek().at());
                if (!wait.isNegative() && !wait.isZero()) { changed.awaitNanos(wait.toNanos()); continue; }   // re-check after waking
                due = queue.poll();
            } finally { lock.unlock(); }
            JobRecord r = jobs.get(due.jobId());
            if (r == null || r.cancelled()) continue;
            if (!r.allowOverlap() && !r.running().compareAndSet(false, true)) {         // previous run still going
                scheduleNext(r, due.at()); continue;                                     // skip this occurrence
            }
            workers.submit(() -> execute(r, due));
        }
    }

    private void execute(JobRecord r, Run run) {
        try {
            r.job().run(new JobContext(r.id(), run.attempt()));
            r.recordSuccess(clock.instant());
            scheduleNext(r, run.at());
        } catch (Exception ex) {
            r.recordFailure(ex);
            if (run.attempt() + 1 < r.retry().maxAttempts())
                enqueue(new Run(clock.instant().plus(r.retry().backoff(run.attempt() + 1)), r.id(), run.attempt() + 1));
            else scheduleNext(r, run.at());               // give up on this occurrence, keep the schedule
        } finally { r.running().set(false); }
    }

    private void scheduleNext(JobRecord r, Instant after) {
        if (!r.cancelled()) r.trigger().next(after).ifPresent(t -> enqueue(new Run(t, r.id(), 0)));
    }
}` },
        { kind: "trace", caption: "A 5-minute fixed-rate job whose run at 10:05 takes 7 minutes (no overlap allowed).", steps: [
          "10:05 — dispatcher pops the run, `running` flips false→true, a worker starts it.",
          "10:10 — the next occurrence is due, but the job only reschedules its next run when it finishes. Nothing is queued yet, so nothing overlaps.",
          "10:12 — the run finishes: `scheduleNext(after = 10:05)` → FixedRate returns 10:10, which is already past, so it's dispatched immediately (a catch-up run). With a 'skip missed' policy, compute `next(after = now)` instead → 10:15.",
          "Which behaviour is right is a product decision — exactly the 'missed-run policy' question to clarify up front.",
        ] },
      ],
    },
    {
      heading: "Step 4: follow-ups and mistakes",
      blocks: [
        { kind: "prose", md: "- *Why not one thread per job sleeping until its time?* → thousands of sleeping threads; a single dispatcher with a heap scales.\n- *Java built-ins* → `ScheduledThreadPoolExecutor` (a `DelayedWorkQueue` heap) covers delay and fixed-rate; cron, retries, overlap policy and history are what you add.\n- *Persistence and multiple instances* → store jobs and next-run times in a DB; instances claim due runs with `SELECT ... FOR UPDATE SKIP LOCKED` (that's how Quartz clustering and db-scheduler work) so each run executes once.\n- *Graceful shutdown* → stop the dispatcher, `workers.shutdown()`, await termination; persisted schedules resume later.\n- *Time zones and DST* → evaluate cron in the job's zone; a 2:30 AM job may not exist on a DST-forward night." },
        { kind: "callout", tone: "danger", title: "Common mistakes", md: "- Busy-waiting (`while(true) { check; sleep(100); }`).\n- Running job code on the dispatcher thread, so one slow job delays every other job.\n- Not waking the dispatcher when an earlier job is scheduled.\n- Fixed-rate computed as `lastRun + period`, drifting over time.\n- Retrying forever and losing the recurring schedule after a failure." },
      ],
    },
  ],
  outcomes: {
    explain: ["Dispatcher + heap + worker pool architecture", "Overlap and missed-run policies", "How clustered schedulers claim runs exactly once"],
    implement: ["Once/FixedRate/Cron triggers", "A dispatcher using a Condition with timed waits", "Retries with backoff that keep the recurring schedule"],
    gaps: ["Busy-waiting", "Running jobs on the dispatcher", "Schedule drift"],
  },
  exercises: [
    { level: "Implement", prompt: "Add pause/resume: a paused job keeps its schedule but its occurrences are skipped until resumed.", solution: "`JobRecord` gets `volatile boolean paused`. In `dispatchLoop`, after popping a due run: `if (r.paused()) { scheduleNext(r, due.at()); continue; }` — the chain of future occurrences continues but nothing executes. `resume(id)` just clears the flag. Alternatively stop rescheduling while paused and, on resume, enqueue `trigger.next(now)`." },
    { level: "Debug", prompt: "Jobs scheduled for 'in 5 seconds' sometimes run 10 minutes late. The dispatcher sleeps until the earliest job in the queue. Why?", solution: "The dispatcher was sleeping until the previous earliest job (10 minutes away) and wasn't woken when a new, earlier job was added. `enqueue` must signal the condition so the dispatcher re-reads the head and recomputes its wait — as in the code above." },
    { level: "Design", prompt: "Three instances of the service run the same scheduler. How do you make each occurrence run exactly once?", solution: "Persist runs in a table (`job_id, run_at, status`). Each instance polls: `SELECT * FROM runs WHERE run_at <= now() AND status='PENDING' ORDER BY run_at LIMIT 10 FOR UPDATE SKIP LOCKED`, marks them RUNNING with its instance id and a heartbeat, commits, executes, then marks DONE and inserts the next occurrence in the same transaction. Stuck RUNNING rows with stale heartbeats are reclaimed. Jobs should still be idempotent, since a crash after executing but before marking DONE causes a re-run." },
  ],
  interview: [
    { q: "How does your scheduler decide what to run next?", a: "A min-heap ordered by next run time. One dispatcher thread waits on a condition until the head is due (timed wait), pops it and submits it to a worker pool. Recurring jobs compute their next time via a Trigger strategy and are re-enqueued. Adding an earlier job signals the dispatcher to recompute its wait.", bar: "Heap + timed condition wait + separate workers." },
    { q: "What happens if a recurring job takes longer than its interval?", a: "That's an explicit policy: disallow overlap (an AtomicBoolean per job; the occurrence is skipped or delayed) or allow parallel runs. Missed occurrences are either caught up once or skipped by computing the next time from now. I'd clarify which the product needs.", bar: "Naming both overlap and missed-run policies." },
    { q: "How would you run it on multiple servers?", a: "Persist schedules and claim due runs with SELECT ... FOR UPDATE SKIP LOCKED, so each run is taken by one instance; heartbeats detect crashed workers; jobs are idempotent because at-least-once is the realistic guarantee. Quartz's JDBC job store and db-scheduler work this way.", bar: "SKIP LOCKED, heartbeats, idempotency." },
  ],
  references: [
    { title: "ScheduledThreadPoolExecutor (Java SE API)", url: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ScheduledThreadPoolExecutor.html" },
    { title: "db-scheduler (persistent cluster-friendly scheduler)", url: "https://github.com/kagkarlsson/db-scheduler" },
  ],
};

const FILE_STORAGE: DeepDive = {
  id: "lld-file-storage",
  title: "Case study: File Storage system (directories, permissions, versions), worked end to end",
  minutes: 32,
  goal: "Model a file system as a Composite tree with path resolution, permission checks, moves without cycles, and file versioning with restore.",
  prereqs: ["Composite, Proxy and Memento-style versioning ideas", "Iterator chapter"],
  sections: [
    {
      heading: "Step 1: clarify requirements",
      blocks: [
        { kind: "prose", md: "- *Operations?* → mkdir, create/read/write/delete file, list a directory, move/rename, absolute paths like `/docs/2026/report.pdf`.\n- *Users and permissions?* → Every node has an owner; owners can share a node with READ or WRITE; permissions on a directory apply to everything inside unless overridden.\n- *Versions?* → Each write creates a new version; list versions and restore one.\n- *Delete?* → Soft delete to a trash, restorable for 30 days.\n- *Quotas?* → Per-user storage quota (follow-up).\n- *Out of scope*: sync protocol, chunked uploads, search." },
      ],
    },
    {
      heading: "Step 2: Composite tree and class diagram",
      blocks: [
        { kind: "prose", md: "Files and directories share a lot (name, parent, owner, permissions, timestamps, size) and differ in one thing: a directory has children. That's the **Composite** pattern: `Node` is the component, `File` a leaf, `Directory` a composite. `size()` of a directory is the sum of its children; `delete` on a directory recurses." },
        {
          kind: "diagram",
          caption: "Nodes form a tree; files keep a list of immutable versions.",
          height: 380,
          uml: {
            classes: [
              { name: "Node", stereotype: "abstract", members: ["-id", "-name", "-parent: Directory", "-owner", "-acl: Map<User, Perm>", "+size()", "+path()"] },
              { name: "Directory", members: ["-children: Map<String, Node>", "+child(name)", "+add(node)"] },
              { name: "File", members: ["-versions: List<FileVersion>", "+write(bytes, by)", "+restore(v)"] },
              { name: "FileVersion", members: ["-number", "-blobId", "-size", "-createdBy", "-createdAt"] },
              { name: "FileSystem", stereotype: "Facade", members: ["+resolve(path)", "+mkdir()", "+write()", "+move()", "+delete()"] },
            ],
            relations: [
              ["Directory", "Node", "extends"],
              ["File", "Node", "extends"],
              ["Directory", "Node", "contains *"],
              ["File", "FileVersion", "composition 1..*"],
              ["FileSystem", "Directory", "root"],
            ],
          },
        },
      ],
    },
    {
      heading: "Step 3: the core code",
      blocks: [
        { kind: "code", caption: "Path resolution and inherited permissions.", code: `public final class FileSystem {
    private final Directory root;
    private final BlobStore blobs;                 // content stored by hash; nodes hold only metadata
    private final ReentrantReadWriteLock treeLock = new ReentrantReadWriteLock();

    Node resolve(String path) {
        if (!path.startsWith("/")) throw new InvalidPathException(path);
        Node cur = root;
        for (String part : path.split("/")) {
            if (part.isEmpty() || part.equals(".")) continue;
            if (part.equals("..")) { cur = cur.parent() == null ? cur : cur.parent(); continue; }
            if (!(cur instanceof Directory d)) throw new NotADirectoryException(cur.path());
            cur = d.child(part).orElseThrow(() -> new NoSuchFileException(path));
        }
        return cur;
    }

    /** Effective permission: nearest explicit ACL entry walking up the tree; owners have WRITE. */
    Perm permission(User u, Node n) {
        for (Node cur = n; cur != null; cur = cur.parent()) {
            if (cur.owner().equals(u)) return Perm.WRITE;
            Perm p = cur.acl().get(u);
            if (p != null) return p;
        }
        return Perm.NONE;
    }

    private void require(User u, Node n, Perm needed) {
        if (permission(u, n).ordinal() < needed.ordinal()) throw new AccessDeniedException(n.path());
    }
}` },
        { kind: "code", caption: "Versioned write and restore (new version, never overwrite).", code: `public byte[] read(User u, String path) {
    treeLock.readLock().lock();
    try {
        File f = asFile(resolve(path)); require(u, f, Perm.READ);
        return blobs.get(f.latest().blobId());
    } finally { treeLock.readLock().unlock(); }
}

public FileVersion write(User u, String path, byte[] data) {
    String blobId = blobs.put(data);                       // upload content first (outside the tree lock)
    treeLock.writeLock().lock();
    try {
        File f = asFile(resolve(path)); require(u, f, Perm.WRITE);
        return f.addVersion(blobId, data.length, u, clock.instant());   // version n+1
    } finally { treeLock.writeLock().unlock(); }
}

public FileVersion restore(User u, String path, int version) {
    treeLock.writeLock().lock();
    try {
        File f = asFile(resolve(path)); require(u, f, Perm.WRITE);
        FileVersion old = f.version(version);
        return f.addVersion(old.blobId(), old.size(), u, clock.instant()); // restoring = new version pointing at old content
    } finally { treeLock.writeLock().unlock(); }
}` },
        { kind: "code", caption: "Move without creating a cycle.", code: `public void move(User u, String from, String toDir) {
    treeLock.writeLock().lock();
    try {
        Node n = resolve(from);
        Directory target = asDirectory(resolve(toDir));
        require(u, n.parent(), Perm.WRITE); require(u, target, Perm.WRITE);
        for (Node cur = target; cur != null; cur = cur.parent())       // is target inside n?
            if (cur == n) throw new IllegalArgumentException("cannot move a folder into itself");
        if (target.child(n.name()).isPresent()) throw new FileAlreadyExistsException(n.name());
        n.parent().remove(n.name());
        target.add(n);                                                  // sets n.parent = target
    } finally { treeLock.writeLock().unlock(); }
}` },
        { kind: "trace", caption: "move('/docs', '/docs/2026') is rejected.", steps: [
          "Resolve `/docs` (n) and `/docs/2026` (target).",
          "Walk up from target: `/docs/2026` → `/docs` — that's n itself.",
          "Throw 'cannot move a folder into itself'. Without the check, `/docs` would become its own descendant, detached from the root, and recursive size/delete would loop forever.",
        ] },
      ],
    },
    {
      heading: "Step 4: follow-ups and mistakes",
      blocks: [
        { kind: "prose", md: "- *Content storage* → content-addressed blobs (hash of bytes): identical files and restored versions don't duplicate storage; nodes hold only metadata. Garbage-collect blobs no version references.\n- *Soft delete* → move the node under a per-user `/.trash` with original path and deletion time; a job purges after 30 days.\n- *Quotas* → track bytes per owner on each version add; reject writes over quota (count versions too, or only latest — decide).\n- *Concurrency at scale* → a single tree lock is simple and correct; finer-grained options are per-directory locks acquired in a consistent order (root to leaf) or optimistic versions on nodes. Concurrent edits of the same file → each write creates a version; conflicts are surfaced as 'conflicted copy' like Dropbox, or with an ETag check (`write only if latest version == v`).\n- *Proxy* → a `PermissionCheckingFileSystem` proxy can wrap a raw tree so checks aren't scattered." },
        { kind: "callout", tone: "danger", title: "Common mistakes", md: "- Separate unrelated classes for File and Directory with duplicated logic, instead of Composite.\n- Storing file bytes inside the node object (huge memory, no dedup).\n- Overwriting content on write (no history).\n- Allowing a folder to be moved into its own subfolder.\n- Checking permissions only on the node itself, ignoring inherited directory permissions." },
      ],
    },
  ],
  outcomes: {
    explain: ["Composite for files and directories", "Inherited permissions resolved up the tree", "Versioning by appending immutable versions over content-addressed blobs"],
    implement: ["Path resolution with . and ..", "Versioned write/restore", "Cycle-safe move"],
    gaps: ["Moving a directory into itself", "Overwriting files without versions"],
  },
  exercises: [
    { level: "Implement", prompt: "Implement `du(path)` returning total bytes of the latest versions under a directory, without recursion depth issues on very deep trees.", solution: "Iterative DFS with an explicit stack: `long total = 0; Deque<Node> stack = new ArrayDeque<>(List.of(resolve(path))); while (!stack.isEmpty()){ Node n = stack.pop(); if (n instanceof File f) total += f.latest().size(); else ((Directory) n).children().values().forEach(stack::push); } return total;` — no StackOverflowError on deep trees. For speed, cache sizes on directories and update ancestors on each write." },
    { level: "Design", prompt: "Two users edit `/shared/plan.docx` offline and both upload. How do you avoid silently losing one person's changes?", solution: "Conditional writes: each client sends the version it based its edit on (`If-Match: v7`). The first upload creates v8. The second still says v7, which is no longer latest → reject with a conflict, and either save it as `plan (conflicted copy, Asha).docx` or ask the user to merge. Versions mean nothing is lost either way." },
    { level: "Understand", prompt: "Why store content by hash in a blob store instead of in the File object?", solution: "Metadata (tree, permissions, versions) stays small and fast to lock and traverse; large content lives elsewhere. Hash-addressing gives deduplication (same bytes stored once — many versions, copies and restores are free), integrity checks, and easy caching. Restore just points a new version at an existing blob." },
  ],
  interview: [
    { q: "Which pattern fits a file system and why?", a: "Composite: files and directories share a Node abstraction; directories contain nodes. Operations like size, delete, permission inheritance and traversal work uniformly and recursively, and client code doesn't special-case files vs folders except where it must.", bar: "Uniform treatment plus a concrete recursive operation." },
    { q: "How do permissions work in your design?", a: "Each node can have an ACL; the effective permission is found by walking up from the node to the root and taking the first explicit entry (owners always have write). So sharing a folder shares its contents unless a child overrides it. Checks happen in one place, or in a proxy around the file system.", bar: "Inheritance with override." },
    { q: "How do you implement versions and restore?", a: "Every write appends an immutable FileVersion pointing at a content-addressed blob. Restore creates a new latest version that points at the old blob, so history is never rewritten and storage isn't duplicated. Old blobs are garbage-collected when no version references them.", bar: "Append-only versions, restore as new version." },
  ],
  references: [
    { title: "Refactoring.Guru — Composite", url: "https://refactoring.guru/design-patterns/composite" },
    { title: "ReentrantReadWriteLock (Java SE API)", url: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/locks/ReentrantReadWriteLock.html" },
  ],
};

const INVENTORY: DeepDive = {
  id: "lld-inventory-management",
  title: "Case study: Inventory Management (multi-warehouse), worked end to end",
  minutes: 34,
  goal: "Track on-hand, reserved and available stock per SKU per warehouse, reserve on checkout without overselling, commit or release reservations, and keep an auditable movement log.",
  prereqs: ["BookMyShow case study (holds with expiry)", "Payment case study (ledger idea)", "Strategy and Observer chapters"],
  sections: [
    {
      heading: "Step 1: clarify requirements",
      blocks: [
        { kind: "prose", md: "- *Quantities?* → Per SKU per warehouse: **on-hand** (physically there), **reserved** (promised to unpaid/unshipped orders), **available = on-hand − reserved**.\n- *Checkout?* → Reserve stock for 15 minutes; commit when payment succeeds; release on cancel or expiry.\n- *Which warehouse?* → Choose by a policy (nearest to customer, then most stock); split shipments are a follow-up.\n- *Stock in?* → Goods receipts, transfers between warehouses, manual adjustments (damage, count corrections) — all audited.\n- *Alerts?* → Low-stock alert and reorder suggestion when available falls below a threshold.\n- *Non-negotiable*: **never oversell** during a sale with thousands of concurrent checkouts." },
      ],
    },
    {
      heading: "Step 2: entities and class diagram",
      blocks: [
        { kind: "prose", md: "- **Sku**, **Warehouse** (location).\n- **StockLevel** — (sku, warehouse) → onHand, reserved, version. The hot row.\n- **Reservation** — order id, lines (sku, warehouse, qty), status (ACTIVE → COMMITTED / RELEASED / EXPIRED), expiresAt.\n- **StockMovement** — append-only log of every change: type (RECEIPT, RESERVE, RELEASE, SHIP, TRANSFER_OUT/IN, ADJUST), qty, reason, actor, time. Like a ledger: quantities can be rebuilt from it.\n- **FulfilmentStrategy** — picks warehouses for an order.\n- **InventoryService** — facade." },
        {
          kind: "diagram",
          caption: "StockLevel holds current numbers; StockMovement records why they changed.",
          height: 380,
          uml: {
            classes: [
              { name: "InventoryService", stereotype: "Facade", members: ["+reserve(orderId, lines)", "+commit(orderId)", "+release(orderId)", "+receive(sku, wh, qty)"] },
              { name: "StockLevel", members: ["-sku", "-warehouse", "-onHand", "-reserved", "+available()"] },
              { name: "Reservation", members: ["-orderId", "-lines", "-status", "-expiresAt"] },
              { name: "StockMovement", members: ["-type", "-qty", "-reason", "-actor", "-at"] },
              { name: "FulfilmentStrategy", stereotype: "interface", members: ["+allocate(lines, address): List<Allocation>"] },
            ],
            relations: [
              ["InventoryService", "StockLevel", "updates"],
              ["InventoryService", "Reservation", "manages"],
              ["InventoryService", "StockMovement", "appends"],
              ["InventoryService", "FulfilmentStrategy", "uses"],
            ],
          },
        },
      ],
    },
    {
      heading: "Step 3: reserving without overselling",
      blocks: [
        { kind: "prose", md: "The same pattern as seat booking: one **conditional UPDATE** per line that only succeeds if enough stock is available, all lines in one transaction, comparing affected rows. A database CHECK constraint (`reserved <= on_hand`) is a second safety net." },
        { kind: "code", caption: "Reserve, commit and release.", code: `@Transactional
public Reservation reserve(UUID orderId, List<Line> lines, Address shipTo) {
    Optional<Reservation> existing = reservations.findByOrderId(orderId);
    if (existing.isPresent()) return existing.get();                        // idempotent on retries

    List<Allocation> plan = fulfilment.allocate(lines, shipTo);             // which warehouse for each line
    List<Allocation> sorted = plan.stream()
            .sorted(Comparator.comparing(Allocation::sku).thenComparing(Allocation::warehouse)).toList();  // fixed lock order: no deadlocks
    for (Allocation a : sorted) {
        int n = jdbc.update("""
            UPDATE stock_level SET reserved = reserved + ?
             WHERE sku = ? AND warehouse_id = ? AND on_hand - reserved >= ?""",
            a.qty(), a.sku(), a.warehouse(), a.qty());
        if (n == 0) throw new OutOfStockException(a.sku());                // rolls back earlier lines too
        movements.append(StockMovement.reserve(a, orderId));
    }
    return reservations.save(Reservation.active(orderId, sorted, clock.instant().plus(Duration.ofMinutes(15))));
}

@Transactional
public void commit(UUID orderId) {             // payment succeeded: stock leaves the building when shipped
    Reservation r = reservations.lockByOrderId(orderId);
    if (r.status() != ACTIVE) return;          // already committed / released: idempotent
    for (Allocation a : r.lines()) {
        jdbc.update("UPDATE stock_level SET reserved = reserved - ?, on_hand = on_hand - ? WHERE sku = ? AND warehouse_id = ?",
                    a.qty(), a.qty(), a.sku(), a.warehouse());
        movements.append(StockMovement.ship(a, orderId));
    }
    r.markCommitted();
}

@Transactional
public void release(UUID orderId, ReleaseReason why) {   // cancel, payment failed, or expiry job
    Reservation r = reservations.lockByOrderId(orderId);
    if (r.status() != ACTIVE) return;
    for (Allocation a : r.lines()) {
        jdbc.update("UPDATE stock_level SET reserved = reserved - ? WHERE sku = ? AND warehouse_id = ?", a.qty(), a.sku(), a.warehouse());
        movements.append(StockMovement.release(a, orderId, why));
    }
    r.markReleased(why);
}` },
        { kind: "trace", caption: "Flash sale: 1 unit left, two checkouts at once.", steps: [
          "Both transactions run `UPDATE ... WHERE on_hand - reserved >= 1`. The row lock lets one go first.",
          "Winner: reserved 0 → 1, 1 row updated, reservation saved.",
          "Loser: after the lock is released the WHERE clause is re-evaluated: 1 − 1 = 0 < 1 → 0 rows → OutOfStockException → 'sold out'.",
          "If the winner never pays, the expiry job calls `release(orderId, EXPIRED)` after 15 minutes and the unit becomes available again.",
        ] },
      ],
    },
    {
      heading: "Step 4: warehouses, alerts and follow-ups",
      blocks: [
        { kind: "code", caption: "Fulfilment strategy: nearest warehouse that can ship the whole line.", code: `public final class NearestWithStock implements FulfilmentStrategy {
    public List<Allocation> allocate(List<Line> lines, Address to) {
        List<Allocation> out = new ArrayList<>();
        for (Line l : lines) {
            Warehouse w = warehouses.sortedByDistance(to).stream()
                    .filter(wh -> stock.available(l.sku(), wh.id()) >= l.qty())     // a hint; the UPDATE decides
                    .findFirst().orElseThrow(() -> new OutOfStockException(l.sku()));
            out.add(new Allocation(l.sku(), w.id(), l.qty()));
        }
        return out;
    }
}` },
        { kind: "prose", md: "- **Low-stock alerts (Observer)**: after a commit, publish `StockChanged`; a listener compares available with the SKU's reorder point and raises a purchase suggestion (reorder quantity ≈ expected demand over lead time + safety stock).\n- **Transfers**: TRANSFER_OUT at the source (on-hand −) and TRANSFER_IN at the destination when received; in-transit stock is tracked separately so it's not sellable twice.\n- **Audit / rebuild**: because every change is a StockMovement, a nightly job can recompute on-hand from movements and flag drift; physical counts create ADJUST movements with a reason.\n- **Hot SKUs**: a single row for a viral product becomes a contention point. Options: split stock into N sub-buckets (rows) and reserve from a random one; or pre-reserve via Redis `DECRBY` with the DB as the system of record; or a queue that serialises reservations per SKU.\n- **Backorders**: allow available to go negative for flagged SKUs, with expected restock dates." },
        { kind: "callout", tone: "danger", title: "Common mistakes", md: "- A single `quantity` field (no on-hand vs reserved), so unpaid carts either oversell or block stock forever.\n- Read available in Java, then write (`if (available >= qty) save(available - qty)`) — oversells under load.\n- Locking rows in random order across lines, causing deadlocks between two multi-item orders.\n- Updating quantities with no movement log, so discrepancies can't be explained.\n- Forgetting reservation expiry." },
      ],
    },
  ],
  outcomes: {
    explain: ["On-hand vs reserved vs available", "Conditional updates and fixed lock ordering to avoid oversell and deadlock", "Why a movement log matters"],
    implement: ["Idempotent reserve/commit/release", "A nearest-warehouse fulfilment strategy"],
    gaps: ["Read-then-write stock checks", "No reservation expiry", "Random lock order"],
  },
  exercises: [
    { level: "Implement", prompt: "Write the reservation expiry job.", solution: "Every minute: `SELECT order_id FROM reservation WHERE status='ACTIVE' AND expires_at < now() LIMIT 500 FOR UPDATE SKIP LOCKED` (so multiple instances share work), then for each call `release(orderId, EXPIRED)`. Because `release` checks `status == ACTIVE` under a lock, a payment commit racing with expiry is safe: whichever runs first wins, and the other becomes a no-op (the late payment is then refunded by the order flow)." },
    { level: "Debug", prompt: "Two customers each order SKU A and SKU B together; occasionally both checkouts fail with 'deadlock detected'. Why?", solution: "One transaction locked A then B, the other B then A (lines in different orders), so each waits for the other's row. Sort allocations by a stable key (sku, warehouse) before updating, so all transactions acquire row locks in the same order; also keep transactions short and retry on deadlock errors." },
    { level: "Design", prompt: "A phone launch sells 50,000 units in 2 minutes and the single stock row becomes a bottleneck. Propose a design.", solution: "Shard the stock: split 50,000 into, say, 20 rows of 2,500 (bucket id), reserve from a random bucket and try another on failure; total available = sum of buckets. Put a virtual queue in front to cap concurrency. Optionally use Redis `DECRBY` on a counter as a fast gate (reject when it would go negative) with the DB reservation as the source of truth, reconciling periodically." },
  ],
  interview: [
    { q: "How do you prevent overselling?", a: "Reservation is a conditional UPDATE that increments reserved only if on_hand − reserved is enough, checking the affected row count; all lines of an order in one transaction with rows locked in a fixed order, so a failure rolls everything back and multi-line orders don't deadlock. A CHECK constraint backs it up.", bar: "Conditional update + ordering + rollback." },
    { q: "Why separate on-hand and reserved?", a: "On-hand is physical stock; reserved is stock promised to orders that haven't shipped. Available = on-hand − reserved is what can be sold. Reservations expire if payment doesn't complete, commit reduces both on shipment, and release returns stock to available.", bar: "Clear lifecycle of a unit." },
    { q: "How do you keep inventory auditable?", a: "Every change is an append-only StockMovement with type, quantity, reason, actor and reference. Current stock levels are a projection that can be rebuilt and reconciled against movements and physical counts; adjustments are explicit movements, never silent edits.", bar: "Ledger-style movements." },
  ],
  references: [
    { title: "PostgreSQL — SELECT ... FOR UPDATE SKIP LOCKED", url: "https://www.postgresql.org/docs/current/sql-select.html#SQL-FOR-UPDATE-SHARE" },
    { title: "Safety stock — Wikipedia", url: "https://en.wikipedia.org/wiki/Safety_stock" },
  ],
};

export const LLD_CASE_STUDIES_5: DeepDive[] = [LOGGING, CACHE, TASK_SCHEDULER, FILE_STORAGE, INVENTORY];
