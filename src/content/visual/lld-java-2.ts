import type { VisualLessonDef } from "../schema.ts";
import { e, f, n } from "./helpers.ts";

/* ───────────── Multithreading basics ───────────── */

export const LLD_MULTITHREADING: VisualLessonDef = {
  id: "lld-java-multithreading",
  hook: "Do several things at once — and know what that costs.",
  intro: {
    what: "A **thread** is an independent path of execution inside your program. A Java process starts with one (the `main` thread) and can start more, so work like handling requests, calling APIs or processing files happens **concurrently**. All threads in a process share the same heap (objects), but each has its own stack (local variables).",
    problem: "A web server handling requests one at a time makes the 100th user wait for the 99 before them — even though most of that time the CPU is idle, waiting on the database. Threads let the server work on many requests at once. The catch: because threads share objects, two of them can change the same data at the same time and corrupt it.",
    analogy: "A restaurant kitchen. One cook (single thread) cooks every dish in turn. Several cooks (threads) work in parallel and share the same fridge and counter (heap). It's much faster — until two cooks grab the same pan.",
    useCases: [
      "Web servers (Tomcat in Spring Boot) handle each request on a pool thread.",
      "Kafka consumers, schedulers (`@Scheduled`), background jobs, async email sending.",
      "Calling several downstream services in parallel to cut latency.",
    ],
    terms: [
      { term: "Thread", meaning: "An independent path of execution with its own call stack." },
      { term: "Concurrency vs parallelism", meaning: "Making progress on many tasks (maybe interleaved) vs literally running at the same instant on multiple cores." },
      { term: "Shared state", meaning: "Objects on the heap reachable from more than one thread." },
      { term: "Thread states", meaning: "NEW → RUNNABLE → (BLOCKED / WAITING / TIMED_WAITING) → TERMINATED." },
      { term: "Context switch", meaning: "The OS pausing one thread and running another on the same core." },
      { term: "Virtual thread", meaning: "Java 21 lightweight thread managed by the JVM — cheap to create in the millions." },
    ],
  },
  scenes: [
    {
      title: "One thread: everything waits in line",
      text: "With a single thread, request 2 waits until request 1 has finished — including the 200 ms request 1 spends just waiting on the database.",
      nodes: [n("q", "queue", "Requests", 140, 200, { rows: ["#1", "#2", "#3"] }), n("t", "worker", "main thread", 480, 200, { tone: "warn", sub: "busy with #1" }), n("db", "db", "Database", 820, 200, { sub: "200 ms" })],
      edges: [e("q", "t"), e("t", "db")],
      flows: [f("q t db t", "#1", { dur: 3 })],
      code: "for (Request r : requests) {\n    handle(r);          // #2 waits for #1 to finish\n}",
    },
    {
      title: "Many threads: work overlaps",
      text: "Each request gets its own thread. While thread 1 waits on the database, threads 2 and 3 make progress. Total time drops from the sum of all requests to roughly the longest one.",
      nodes: [n("t1", "worker", "Thread 1", 200, 80, { tone: "ok" }), n("t2", "worker", "Thread 2", 200, 200, { tone: "ok" }), n("t3", "worker", "Thread 3", 200, 320, { tone: "ok" }), n("db", "db", "Database", 760, 200)],
      edges: [e("t1", "db"), e("t2", "db"), e("t3", "db")],
      flows: [f("t1 db", "#1", { at: 0 }), f("t2 db", "#2", { at: 0.2 }), f("t3 db", "#3", { at: 0.4 })],
      code: "Thread t = new Thread(() -> handle(request));\nt.start();            // start(), NOT run() — run() executes on the current thread",
    },
    {
      title: "Shared heap, private stacks",
      text: "Local variables live on each thread's own **stack** — no one else can see them. Objects live on the shared **heap** — every thread holding a reference can read and change them. That shared part is where all concurrency bugs come from.",
      nodes: [n("s1", "box", "Stack · Thread 1", 170, 110, { rows: ["int i = 3", "ref → counter"], w: 190 }), n("s2", "box", "Stack · Thread 2", 170, 300, { rows: ["int i = 7", "ref → counter"], w: 190 }), n("h", "object", "Heap: Counter", 700, 200, { tone: "warn", rows: ["count = 41", "shared by both!"], w: 200 })],
      edges: [e("s1", "h"), e("s2", "h")],
      zones: [{ label: "private", x: 50, y: 30, w: 240, h: 350 }],
    },
    {
      title: "Thread lifecycle",
      text: "A thread is **NEW** until `start()`, then **RUNNABLE** (running or ready). It becomes **BLOCKED** waiting for a lock, **WAITING/TIMED_WAITING** in `join()`, `sleep()` or `wait()`, and **TERMINATED** when `run()` returns.",
      nodes: [n("new", "box", "NEW", 100, 200), n("run", "box", "RUNNABLE", 330, 200, { tone: "ok" }), n("blk", "box", "BLOCKED", 600, 70, { tone: "warn", sub: "waiting for lock" }), n("wait", "box", "WAITING", 600, 330, { tone: "dim", sub: "join / sleep / wait" }), n("end", "box", "TERMINATED", 850, 200)],
      edges: [e("new", "run", { label: "start()" }), e("run", "blk"), e("blk", "run", { dashed: true }), e("run", "wait"), e("wait", "run", { dashed: true }), e("run", "end")],
    },
    {
      title: "Waiting for results: join()",
      text: "`join()` makes the current thread wait until another thread finishes. Here `main` starts two workers to fetch the price and the stock in parallel, then joins both before building the response.",
      nodes: [n("m", "worker", "main", 140, 200, { sub: "join() both" }), n("a", "worker", "Thread A", 480, 100, { sub: "fetch price" }), n("b", "worker", "Thread B", 480, 300, { sub: "fetch stock" }), n("r", "box", "Response", 820, 200, { tone: "ok" })],
      edges: [e("m", "a"), e("m", "b"), e("a", "r", { dashed: true }), e("b", "r", { dashed: true })],
      flows: [f("m a r", "price", { at: 0 }), f("m b r", "stock", { at: 0.3 })],
      code: "Thread a = new Thread(() -> price = pricing.get(id));\nThread b = new Thread(() -> stock = inventory.get(id));\na.start(); b.start();\na.join();  b.join();          // wait for both\nreturn new Product(price, stock);",
      key: "In real code use an ExecutorService or CompletableFuture instead of raw threads — see those lessons.",
    },
    {
      title: "Virtual threads (Java 21)",
      text: "Platform threads map 1:1 to OS threads (~1 MB stack each), so you can afford only a few thousand. **Virtual threads** are scheduled by the JVM onto a few carrier threads — blocking I/O parks them cheaply — so one-thread-per-request scales to hundreds of thousands.",
      nodes: [n("v", "box", "100,000 virtual threads", 220, 200, { tone: "accent", rows: ["v1 v2 v3 …", "(parked while waiting on I/O)"], w: 250 }), n("c", "box", "Carrier threads", 620, 200, { tone: "ok", rows: ["≈ number of cores"], w: 180 }), n("cpu", "box", "CPU cores", 870, 200, { w: 130 })],
      edges: [e("v", "c", { label: "mounted when runnable" }), e("c", "cpu")],
      code: "try (var exec = Executors.newVirtualThreadPerTaskExecutor()) {\n    for (Request r : requests) exec.submit(() -> handle(r));\n}\n// Spring Boot 3.2+: spring.threads.virtual.enabled=true",
    },
  ],
  examples: [
    { title: "Spring Boot / Tomcat", text: "Every HTTP request is handled on a Tomcat worker thread (200 by default). That's why singleton `@Service` beans must not keep per-request data in fields — all those threads share the same bean." },
    { title: "Kafka listener concurrency", text: "`@KafkaListener(concurrency = \"3\")` runs three consumer threads, each owning some partitions — parallel processing while keeping per-partition order." },
    { title: "Parallel downstream calls", text: "A product page calls pricing, inventory and reviews in parallel on separate threads: latency ≈ slowest call (~120 ms) instead of the sum (~350 ms)." },
    { title: "Background work", text: "`@Async` sends the confirmation email on another thread so the checkout API returns immediately." },
  ],
  recap: [
    "Threads run concurrently and share the heap; each has a private stack.",
    "Use threads to overlap waiting (I/O) and to use multiple cores.",
    "Call start(), not run(); join() waits for a thread to finish.",
    "Shared mutable objects are the source of all concurrency bugs.",
    "Java 21 virtual threads make thread-per-request cheap for I/O-heavy code.",
  ],
  mistakes: [
    "Calling `run()` instead of `start()`.",
    "Creating a new Thread per task in a busy server (use a pool).",
    "Storing request data in fields of singleton Spring beans.",
  ],
  interview:
    "\"Entry and exit gates run on separate threads, so park() and unpark() can run at the same time. The shared state is the spot inventory and the active-ticket map — I'll make those thread-safe and keep everything else immutable or thread-confined.\"",
  sources: [{ title: "Concurrency — Oracle Java Tutorials", url: "https://docs.oracle.com/javase/tutorial/essential/concurrency/", note: "Processes and threads, Thread objects, join." }, { title: "Concurrency — Java SE 21 Core Libraries guide", url: "https://docs.oracle.com/en/java/javase/21/core/concurrency.html" }],
};

/* ───────────── synchronized & volatile ───────────── */

export const LLD_SYNCHRONIZATION: VisualLessonDef = {
  id: "lld-java-synchronization",
  hook: "Let only one thread into the critical section.",
  intro: {
    what: "`synchronized` makes a block or method **mutually exclusive**: only one thread at a time can hold an object's monitor lock and run the code guarded by it. It also guarantees **visibility** — changes made inside the block are seen by the next thread that takes the same lock. `volatile` gives visibility (no caching of stale values) but **not** mutual exclusion.",
    problem: "Two threads run `count++` on the same counter 1,000 times each. You expect 2,000; you get 1,612. `count++` is really three steps (read, add, write), and the threads interleave them, overwriting each other's updates. Also, a thread may keep reading a cached `running = true` forever after another thread set it to false.",
    analogy: "A single-occupancy restroom with one key. Whoever holds the key goes in; everyone else waits outside. When they leave and hand back the key, the next person goes in — and sees the room exactly as it was left.",
    useCases: [
      "Protecting small critical sections: counters, check-then-act, updating two fields together.",
      "Making a class's methods atomic (e.g. `BankAccount.withdraw`).",
      "`volatile` stop flags and safely published references.",
    ],
    terms: [
      { term: "Critical section", meaning: "Code that touches shared state and must not run in two threads at once." },
      { term: "Monitor / intrinsic lock", meaning: "Every Java object has one; `synchronized` acquires it." },
      { term: "Mutual exclusion", meaning: "Only one thread inside at a time." },
      { term: "Visibility", meaning: "Whether one thread's writes are seen by another (caches/reordering can hide them)." },
      { term: "happens-before", meaning: "Java Memory Model rule: unlocking a monitor happens-before every later lock of the same monitor." },
      { term: "Reentrant", meaning: "A thread already holding a lock can acquire it again (e.g. one synchronized method calling another)." },
    ],
  },
  scenes: [
    {
      title: "The lost update",
      text: "Both threads read `count = 41`, both add 1, both write 42. One increment is lost. `count++` is read-modify-write — three steps that can interleave.",
      nodes: [n("t1", "worker", "Thread 1", 160, 100, { sub: "read 41 → write 42" }), n("t2", "worker", "Thread 2", 160, 300, { sub: "read 41 → write 42" }), n("c", "object", "Counter", 620, 200, { tone: "bad", rows: ["count = 42 (should be 43)"], w: 230 })],
      edges: [e("t1", "c"), e("t2", "c")],
      flows: [f("t1 c", "count++", { at: 0, tone: "bad" }), f("t2 c", "count++", { at: 0.15, tone: "bad" })],
      code: "class Counter {\n    private int count;\n    void increment() { count++; }   // read, add, write — not atomic!\n}",
    },
    {
      title: "synchronized: one thread at a time",
      text: "Making `increment()` synchronized means a thread must hold the Counter's lock to enter. Thread 2 **blocks** until Thread 1 leaves, so the read-add-write can't interleave.",
      nodes: [n("t1", "worker", "Thread 1", 160, 100, { tone: "ok", sub: "inside" }), n("t2", "worker", "Thread 2", 160, 300, { tone: "warn", sub: "BLOCKED" }), n("l", "lock", "Counter's lock", 480, 200, { tone: "accent" }), n("c", "object", "Counter", 820, 200, { tone: "ok", rows: ["count = 43 ✓"] })],
      edges: [e("t1", "l", { tone: "ok" }), e("t2", "l", { dashed: true, tone: "warn" }), e("l", "c")],
      flows: [f("t1 l c", "increment()", { at: 0, tone: "ok" }), f("t2 l c", "then me", { at: 1.8, tone: "ok" })],
      code: "class Counter {\n    private int count;\n    synchronized void increment() { count++; }\n    synchronized int get() { return count; }   // reads need the lock too (visibility)\n}",
    },
    {
      title: "Synchronized blocks: lock less",
      text: "Lock only the lines that touch shared state, and use a private lock object so outside code can't grab your lock. Slow work (logging, I/O) stays outside.",
      nodes: [n("m", "box", "withdraw()", 480, 200, { rows: ["validate(amount)      ← outside", "synchronized (lock) { balance -= amount }", "audit.log(…)          ← outside"], w: 380, tone: "accent" })],
      code: "private final Object lock = new Object();\n\nvoid withdraw(long amount) {\n    validate(amount);\n    synchronized (lock) {\n        if (balance < amount) throw new InsufficientFundsException();\n        balance -= amount;\n    }\n    audit.log(\"withdraw\", amount);\n}",
    },
    {
      title: "Check-then-act must be atomic",
      text: "\"If the spot is free, take it\" is two steps. Two gates can both see it free and both assign it. The check **and** the act must be inside the same synchronized region.",
      nodes: [n("g1", "worker", "Gate 1", 160, 100), n("g2", "worker", "Gate 2", 160, 300), n("s", "object", "Spot A-12", 620, 200, { tone: "bad", rows: ["isFree()? yes / yes", "→ two cars, one spot 💥"], w: 230 })],
      edges: [e("g1", "s"), e("g2", "s")],
      flows: [f("g1 s", "isFree?", { at: 0, tone: "bad" }), f("g2 s", "isFree?", { at: 0.1, tone: "bad" })],
      code: "// ✗ race\nif (spot.isFree()) spot.assign(car);\n\n// ✓ atomic\nsynchronized boolean tryAssign(Car car) {\n    if (vehicle != null) return false;\n    vehicle = car;\n    return true;\n}",
    },
    {
      title: "volatile: visibility, not atomicity",
      text: "Without `volatile`, the worker may keep a cached `running = true` and never stop. `volatile` forces every read to see the latest write. But `volatile int count; count++` is **still** a race — use synchronized or `AtomicInteger` for compound updates.",
      nodes: [n("m", "worker", "main", 160, 200, { sub: "running = false" }), n("f", "object", "volatile boolean running", 480, 200, { tone: "accent", w: 240 }), n("w", "worker", "Worker loop", 820, 200, { tone: "ok", sub: "sees false → stops" })],
      edges: [e("m", "f"), e("f", "w")],
      flows: [f("m f w", "false", { dur: 2, tone: "ok" })],
      code: "private volatile boolean running = true;\nvoid stop() { running = false; }\nvoid loop() { while (running) poll(); }\n\nAtomicInteger hits = new AtomicInteger();\nhits.incrementAndGet();       // atomic counter without locks",
    },
    {
      title: "Same lock for every access",
      text: "A lock only protects data if **every** read and write of that data uses the **same** lock. Synchronizing writes but not reads, or using two different lock objects, still races.",
      nodes: [n("a", "box", "deposit()", 200, 90, { tone: "ok", sub: "synchronized(lock)" }), n("b", "box", "withdraw()", 200, 200, { tone: "ok", sub: "synchronized(lock)" }), n("c", "box", "getBalance()", 200, 310, { tone: "bad", sub: "no lock ✗" }), n("bal", "object", "balance", 700, 200, { tone: "warn" })],
      edges: [e("a", "bal"), e("b", "bal"), e("c", "bal", { tone: "bad", dashed: true })],
    },
  ],
  examples: [
    { title: "Bank account", text: "`deposit`, `withdraw` and `getBalance` all synchronized on the account — a transfer between two accounts needs both locks (see Deadlocks for safe ordering)." },
    { title: "Singleton with lazy init", text: "Double-checked locking needs `volatile` on the instance field; simpler: use an enum singleton or a holder class.", code: "private static volatile Config instance;\nstatic Config get() {\n    if (instance == null) {\n        synchronized (Config.class) {\n            if (instance == null) instance = load();\n        }\n    }\n    return instance;\n}" },
    { title: "Graceful shutdown flag", text: "A Kafka poll loop checks `volatile boolean running`; a shutdown hook sets it to false and calls `consumer.wakeup()`." },
    { title: "Rate-limiter bucket", text: "`synchronized boolean tryConsume()` refills tokens and decrements in one atomic step, so concurrent requests can't overspend the bucket." },
  ],
  recap: [
    "Compound actions (count++, check-then-act) aren't atomic.",
    "synchronized = mutual exclusion + visibility on one monitor lock.",
    "Keep synchronized blocks small; use a private final lock object.",
    "Guard every access to shared state with the same lock.",
    "volatile = visibility only; use Atomic* or locks for read-modify-write.",
  ],
  mistakes: [
    "Synchronizing only the writes.",
    "Doing I/O or remote calls while holding a lock.",
    "Thinking `volatile` makes `count++` safe.",
    "Synchronizing on a public object or a String literal that other code may also lock.",
  ],
  interview:
    "\"Spot assignment is check-then-act, so tryAssign() is synchronized on the spot — two gates can't take the same spot. The lock covers only the in-memory state change; persisting the ticket happens after we release it.\"",
  sources: [{ title: "Synchronization — Oracle Java Tutorials", url: "https://docs.oracle.com/javase/tutorial/essential/concurrency/sync.html", note: "Thread interference, memory consistency, synchronized methods, intrinsic locks." }, { title: "Locks — MIT 6.031 reading", url: "https://web.mit.edu/6.031/www/fa20/classes/22-locks/", note: "Locking discipline and monitor pattern." }],
};

/* ───────────── Explicit locks ───────────── */

export const LLD_LOCKS: VisualLessonDef = {
  id: "lld-java-locks",
  hook: "When synchronized isn't flexible enough.",
  intro: {
    what: "`java.util.concurrent.locks` gives explicit lock objects. **ReentrantLock** does what `synchronized` does, plus: try to lock without waiting (`tryLock`), wait with a timeout, be interrupted while waiting, and use fair ordering. **ReadWriteLock** lets many readers in at once but only one writer. **Condition** lets threads wait for a specific state (\"queue not empty\").",
    problem: "With `synchronized`, a thread that can't get the lock waits forever — no timeout, no giving up, no way to avoid a deadlock by backing off. And a cache that's read 1,000× for every write still makes readers wait for each other, wasting throughput.",
    analogy: "`synchronized` is a door with one key where you must wait in line. `ReentrantLock` is the same door, but you can check if it's free and leave if not (tryLock), or wait at most 5 minutes. A `ReadWriteLock` is a museum room: many visitors can look at once, but when the curator rearranges it, everyone must leave.",
    useCases: [
      "tryLock with timeout to avoid deadlocks when taking multiple locks.",
      "ReadWriteLock for read-heavy caches, configuration, routing tables.",
      "Conditions for bounded buffers / producer–consumer.",
    ],
    terms: [
      { term: "ReentrantLock", meaning: "Explicit mutual-exclusion lock; same thread may lock it again." },
      { term: "lock() / unlock()", meaning: "Acquire/release — unlock must be in a finally block." },
      { term: "tryLock(timeout)", meaning: "Try to acquire; return false if not obtained in time." },
      { term: "Fair lock", meaning: "Grants the lock in arrival order (less starvation, lower throughput)." },
      { term: "ReadWriteLock", meaning: "Shared read lock + exclusive write lock." },
      { term: "Condition", meaning: "await()/signal() tied to a lock; like wait/notify but you can have several." },
    ],
  },
  scenes: [
    {
      title: "Always unlock in finally",
      text: "Unlike `synchronized`, an explicit lock isn't released automatically. If the code throws and you forgot `finally`, the lock is held forever and every other thread hangs.",
      nodes: [n("t", "worker", "Thread", 160, 200), n("l", "lock", "ReentrantLock", 480, 200, { tone: "accent" }), n("cs", "box", "critical section", 800, 200, { sub: "may throw" })],
      edges: [e("t", "l", { label: "lock()" }), e("l", "cs")],
      flows: [f("t l cs l t", "unlock() in finally", { dur: 3, tone: "ok" })],
      code: "private final ReentrantLock lock = new ReentrantLock();\n\nvoid update() {\n    lock.lock();\n    try {\n        // critical section\n    } finally {\n        lock.unlock();      // always runs\n    }\n}",
    },
    {
      title: "tryLock: don't wait forever",
      text: "`tryLock(200, ms)` waits at most 200 ms. If the lock is busy, the thread gives up and does something sensible — return \"busy, retry\", pick another resource, or back off to avoid deadlock.",
      nodes: [n("t1", "worker", "Thread 1", 160, 100, { tone: "ok", sub: "holds lock" }), n("t2", "worker", "Thread 2", 160, 300, { tone: "warn", sub: "tryLock(200ms)" }), n("l", "lock", "Seat lock", 520, 200, { tone: "accent" }), n("alt", "box", "\"Seat busy, try another\"", 820, 300, { tone: "warn", w: 230 })],
      edges: [e("t1", "l", { tone: "ok" }), e("t2", "l", { dashed: true }), e("t2", "alt", { tone: "warn" })],
      flows: [f("t2 alt", "timed out", { at: 1, tone: "warn" })],
      code: "if (lock.tryLock(200, TimeUnit.MILLISECONDS)) {\n    try { reserve(seat); } finally { lock.unlock(); }\n} else {\n    throw new SeatBusyException(seat);\n}",
    },
    {
      title: "ReadWriteLock: many readers, one writer",
      text: "Readers share the **read lock** and run in parallel. A writer takes the **write lock**, which waits for readers to finish and blocks new ones while it writes.",
      nodes: [n("r1", "worker", "Reader 1", 150, 60, { tone: "ok" }), n("r2", "worker", "Reader 2", 150, 170, { tone: "ok" }), n("r3", "worker", "Reader 3", 150, 280, { tone: "ok" }), n("rw", "lock", "ReadWriteLock", 480, 200, { tone: "accent", rows: ["read: shared", "write: exclusive"] }), n("w", "worker", "Writer", 820, 200, { tone: "warn", sub: "waits for readers" })],
      edges: [e("r1", "rw"), e("r2", "rw"), e("r3", "rw"), e("w", "rw", { dashed: true })],
      flows: [f("r1 rw", "read", { at: 0 }), f("r2 rw", "read", { at: 0 }), f("r3 rw", "read", { at: 0 })],
      code: "private final ReadWriteLock rw = new ReentrantReadWriteLock();\nprivate final Map<String, Route> routes = new HashMap<>();\n\nRoute find(String k) {\n    rw.readLock().lock();\n    try { return routes.get(k); } finally { rw.readLock().unlock(); }\n}\nvoid reload(Map<String, Route> fresh) {\n    rw.writeLock().lock();\n    try { routes.clear(); routes.putAll(fresh); } finally { rw.writeLock().unlock(); }\n}",
    },
    {
      title: "Conditions: wait for a state",
      text: "A bounded buffer: producers wait on `notFull`, consumers wait on `notEmpty`. `await()` releases the lock while waiting; `signal()` wakes one waiter. Always re-check the condition in a `while` loop.",
      nodes: [n("p", "worker", "Producer", 140, 200, { sub: "await notFull" }), n("b", "queue", "Buffer (cap 3)", 480, 200, { rows: ["job1", "job2", "job3"] }), n("c", "worker", "Consumer", 820, 200, { sub: "signal notFull" })],
      edges: [e("p", "b"), e("b", "c")],
      flows: [f("b c", "take", { at: 0 }), f("p b", "put (after signal)", { at: 1.4, tone: "ok" })],
      code: "void put(T item) throws InterruptedException {\n    lock.lock();\n    try {\n        while (items.size() == capacity) notFull.await();\n        items.add(item);\n        notEmpty.signal();\n    } finally { lock.unlock(); }\n}",
      key: "In practice use ArrayBlockingQueue — it's exactly this, already tested.",
    },
    {
      title: "Lock striping: one lock per part",
      text: "One global lock makes every booking wait for every other. Lock per **resource** (per show, per spot, per account) so unrelated operations run in parallel.",
      nodes: [n("g", "lock", "one global lock", 200, 200, { tone: "bad", sub: "everyone waits" }), n("l1", "lock", "lock: show #1", 650, 70, { tone: "ok" }), n("l2", "lock", "lock: show #2", 650, 200, { tone: "ok" }), n("l3", "lock", "lock: show #3", 650, 330, { tone: "ok" })],
      code: "private final ConcurrentHashMap<String, ReentrantLock> locks = new ConcurrentHashMap<>();\n\nReentrantLock lockFor(String showId) {\n    return locks.computeIfAbsent(showId, id -> new ReentrantLock());\n}",
    },
    {
      title: "synchronized or ReentrantLock?",
      text: "Default to `synchronized` — it's simpler and can't be left locked. Reach for `ReentrantLock` when you need tryLock, timeouts, interruptible waits, fairness or multiple conditions; `ReadWriteLock` when reads vastly outnumber writes. Across multiple servers, neither helps — you need a distributed lock (Redis, DB row lock).",
      nodes: [n("s", "box", "synchronized", 220, 200, { tone: "ok", rows: ["simple, auto-release", "default choice"], w: 210 }), n("r", "box", "ReentrantLock", 500, 200, { tone: "accent", rows: ["tryLock / timeout", "fair, conditions"], w: 210 }), n("d", "box", "Distributed lock", 790, 200, { tone: "violet", rows: ["many JVMs", "Redis / DB"], w: 200 })],
    },
  ],
  examples: [
    { title: "BookMyShow seat hold", text: "Per-show `ReentrantLock` with `tryLock(100 ms)`: if busy, return \"seats being booked, retry\" instead of piling up threads. Across instances, the DB row (`SELECT … FOR UPDATE`) or a Redis lock is the real guard." },
    { title: "Feature-flag / config cache", text: "Read on every request, reloaded every minute — `ReadWriteLock` (or simply swap an immutable map in a `volatile` field)." },
    { title: "Money transfer", text: "Lock both accounts with `tryLock` and back off + retry if the second isn't available — avoids deadlock without global ordering." },
    { title: "Job queue", text: "Workers block on a `Condition` (or `BlockingQueue.take()`) until a job arrives, instead of polling in a busy loop." },
  ],
  recap: [
    "ReentrantLock = synchronized + tryLock, timeouts, interruptibility, fairness.",
    "Always unlock() in a finally block.",
    "ReadWriteLock lets readers run in parallel; writers get exclusive access.",
    "Conditions let threads wait for a specific state; re-check in a while loop.",
    "Lock per resource, not globally; JVM locks don't work across servers.",
  ],
  mistakes: [
    "Forgetting `unlock()` in finally.",
    "Using ReadWriteLock for write-heavy data (it's slower than a plain lock).",
    "`if` instead of `while` around `await()` (spurious wakeups).",
    "Assuming a JVM lock protects data shared by multiple app instances.",
  ],
  interview:
    "\"Each show has its own ReentrantLock, so bookings for different shows never contend. Holding seats uses tryLock with a short timeout and fails fast. Since we run several instances, the database constraint or a Redis lock is the final guard; the in-JVM lock just reduces contention.\"",
  sources: [{ title: "Lock Objects — Oracle Java Tutorials", url: "https://docs.oracle.com/javase/tutorial/essential/concurrency/newlocks.html", note: "tryLock to avoid deadlock." }, { title: "Concurrency — Java SE 21 Core Libraries guide", url: "https://docs.oracle.com/en/java/javase/21/core/concurrency.html" }],
};

/* ───────────── Thread safety strategies ───────────── */

export const LLD_THREAD_SAFETY: VisualLessonDef = {
  id: "lld-java-thread-safety",
  hook: "Four ways to make shared state safe — locking is the last one.",
  intro: {
    what: "A class is **thread-safe** if it behaves correctly when used from many threads at once, without callers adding their own synchronization. There are four main strategies: **don't share** (confinement), **don't mutate** (immutability), **delegate** to thread-safe classes (`ConcurrentHashMap`, `AtomicLong`, `BlockingQueue`), and finally **synchronize** access yourself.",
    problem: "Developers often sprinkle `synchronized` everywhere \"to be safe\" — and get slow code that still has races (one forgotten method) or deadlocks. Thinking about *which* state is shared, and choosing the cheapest strategy for each, gives code that's both correct and fast.",
    analogy: "Making a shared office safe: give everyone their own desk (confinement), laminate the posters so nobody can scribble on them (immutability), use a proper bank vault instead of a drawer (delegation), and only for the one shared whiteboard set a rule \"one person at a time\" (locking).",
    useCases: [
      "Designing Spring singleton beans that serve many requests at once.",
      "LLD interviews: parking lot, elevator, rate limiter, cache, booking systems.",
      "Code reviews: spotting unsafe shared fields.",
    ],
    terms: [
      { term: "Thread-safe", meaning: "Correct under concurrent use with no extra caller synchronization." },
      { term: "Stateless", meaning: "No fields with mutable data — always thread-safe." },
      { term: "Thread confinement", meaning: "Data only ever touched by one thread (local variables, ThreadLocal)." },
      { term: "Atomic variable", meaning: "AtomicInteger/AtomicLong/AtomicReference: lock-free single-variable updates using CAS." },
      { term: "CAS", meaning: "Compare-and-set: update only if the value is still what you expected; retry otherwise." },
      { term: "Invariant", meaning: "A rule that must always hold, e.g. freeSpots + occupied = total." },
    ],
  },
  scenes: [
    {
      title: "Step 1: find the shared mutable state",
      text: "Ask of each field: is it **shared** between threads, and is it **mutable**? Only fields that are both need protection. Here only `activeTickets` and the spot counters qualify.",
      nodes: [n("svc", "class", "ParkingService (singleton)", 300, 200, { rows: ["final PricingPolicy policy      → immutable ✓", "final Clock clock               → immutable ✓", "Map activeTickets               → shared + mutable ⚠", "int freeSpots                   → shared + mutable ⚠"], w: 430 }), n("q", "user", "Shared? Mutable?", 800, 200, { w: 170 })],
      edges: [e("q", "svc", { dashed: true })],
    },
    {
      title: "Strategy 1: don't share (confinement)",
      text: "Local variables and objects created inside a method belong to that thread alone — no locking needed. Prefer building results locally and publishing them once.",
      nodes: [n("t1", "worker", "Thread 1", 160, 110, { rows: ["local: List<Line> lines"], w: 200 }), n("t2", "worker", "Thread 2", 160, 300, { rows: ["local: List<Line> lines"], w: 200 }), n("ok", "box", "nothing shared", 640, 200, { tone: "ok", sub: "no locks needed" })],
      code: "Invoice build(Order o) {\n    List<Line> lines = new ArrayList<>();   // confined to this call\n    for (Item i : o.items()) lines.add(price(i));\n    return new Invoice(List.copyOf(lines));\n}",
    },
    {
      title: "Strategy 2: don't mutate (immutability)",
      text: "Immutable objects (records, `List.of`) can be shared freely. To \"change\" shared config, build a new immutable object and swap the reference atomically.",
      nodes: [n("old", "object", "Rates v1", 220, 200, { tone: "dim" }), n("ref", "object", "AtomicReference<Rates>", 520, 200, { tone: "accent", w: 230 }), n("new", "object", "Rates v2", 820, 200, { tone: "ok" })],
      edges: [e("ref", "new", { label: "set(v2)" }), e("ref", "old", { dashed: true })],
      code: "private final AtomicReference<Rates> rates = new AtomicReference<>(Rates.load());\nMoney price(Duration d) { return rates.get().priceFor(d); }  // readers: no lock\nvoid reload() { rates.set(Rates.load()); }                    // writer: swap",
    },
    {
      title: "Strategy 3: delegate to thread-safe classes",
      text: "Let battle-tested classes do the hard part: `ConcurrentHashMap` for maps, `AtomicLong`/`LongAdder` for counters, `BlockingQueue` for hand-offs, `CopyOnWriteArrayList` for rarely-changed listener lists.",
      nodes: [n("a", "box", "ConcurrentHashMap", 200, 110, { tone: "ok", sub: "maps" }), n("b", "box", "AtomicLong / LongAdder", 500, 110, { tone: "ok", sub: "counters" }), n("c", "box", "BlockingQueue", 200, 300, { tone: "ok", sub: "producer–consumer" }), n("d", "box", "CopyOnWriteArrayList", 500, 300, { tone: "ok", sub: "listeners" }), n("you", "class", "Your class", 820, 200, { sub: "delegates" })],
      edges: [e("you", "b", { dashed: true }), e("you", "d", { dashed: true })],
      code: "private final ConcurrentHashMap<String, Ticket> active = new ConcurrentHashMap<>();\nprivate final AtomicLong ticketSeq = new AtomicLong();\n\nTicket issue(Vehicle v) {\n    Ticket t = new Ticket(\"T-\" + ticketSeq.incrementAndGet(), v);\n    active.put(t.id(), t);\n    return t;\n}",
    },
    {
      title: "Atomics use CAS, not locks",
      text: "`incrementAndGet()` reads the value, computes the new one, and does **compare-and-set**: write only if nobody changed it meanwhile, otherwise retry. No thread ever blocks.",
      nodes: [n("t1", "worker", "Thread 1", 160, 100, { tone: "ok", sub: "CAS(41→42) ✓" }), n("t2", "worker", "Thread 2", 160, 300, { tone: "warn", sub: "CAS(41→42) ✗ → retry 42→43" }), n("a", "object", "AtomicLong", 640, 200, { tone: "ok", rows: ["value = 43 ✓"] })],
      edges: [e("t1", "a"), e("t2", "a")],
      flows: [f("t1 a", "CAS", { at: 0, tone: "ok" }), f("t2 a", "retry", { at: 0.6, tone: "warn" })],
    },
    {
      title: "Strategy 4: lock to protect invariants",
      text: "When several variables must change **together** (free count and spot map), individual thread-safe fields aren't enough — between the two updates another thread sees an inconsistent state. Guard the whole invariant with one lock.",
      nodes: [n("l", "lock", "lot lock", 480, 70, { tone: "accent" }), n("a", "object", "freeSpots", 300, 250), n("b", "object", "spotMap", 660, 250), n("inv", "box", "invariant: freeSpots == count(free in spotMap)", 480, 360, { tone: "warn", w: 420 })],
      edges: [e("l", "a"), e("l", "b")],
      code: "synchronized Optional<Spot> park(Vehicle v) {\n    Spot s = findFree(v.size());\n    if (s == null) return Optional.empty();\n    s.assign(v);\n    freeSpots--;              // both change under the same lock\n    return Optional.of(s);\n}",
    },
  ],
  examples: [
    { title: "Stateless Spring services", text: "A `@Service` with only `final` injected dependencies and no mutable fields is thread-safe for free — the default you should aim for." },
    { title: "Request-scoped data", text: "User/trace ids in `ThreadLocal` (MDC in logging) — confined per thread. Remember to clear it in thread pools, or it leaks into the next request." },
    { title: "Metrics counters", text: "`LongAdder` for high-contention counters like request counts: it spreads updates over cells and sums on read — faster than AtomicLong under heavy load." },
    { title: "Rate limiter", text: "Per-user token buckets in a `ConcurrentHashMap<String, Bucket>`; each bucket's `tryConsume()` is synchronized because tokens and lastRefill change together." },
  ],
  recap: [
    "Protect only state that is both shared and mutable.",
    "Prefer, in order: confinement → immutability → thread-safe classes → your own locks.",
    "Atomic classes give lock-free single-variable updates via CAS.",
    "Multi-variable invariants need one lock around all of them.",
    "Stateless singletons are thread-safe by design.",
  ],
  mistakes: [
    "Two individually thread-safe calls in sequence (`if (!map.containsKey(k)) map.put(k, v)`) — still a race; use `putIfAbsent`/`computeIfAbsent`.",
    "Leaving ThreadLocal values in pooled threads.",
    "Adding synchronized to everything instead of reasoning about shared state.",
  ],
  interview:
    "\"I keep services stateless; config and value objects are immutable; ticket ids come from an AtomicLong; active tickets live in a ConcurrentHashMap. The only real lock is around spot allocation per floor, because the free count and the spot state must change together.\"",
  sources: [{ title: "Thread safety — MIT 6.031 reading", url: "https://web.mit.edu/6.031/www/fa20/classes/22-locks/", note: "Confinement, immutability, thread-safe types, synchronization." }, { title: "Concurrency — Java SE 21 Core Libraries guide", url: "https://docs.oracle.com/en/java/javase/21/core/concurrency.html", note: "Atomic variables, concurrent collections, ThreadLocal." }],
};

/* ───────────── Executors ───────────── */

export const LLD_EXECUTORS: VisualLessonDef = {
  id: "lld-java-executors",
  hook: "Submit tasks, not threads.",
  intro: {
    what: "An **ExecutorService** is a thread pool: a fixed set of worker threads plus a queue of tasks. You `submit()` a task (Runnable or Callable) and get a **Future** for its result; the pool reuses threads instead of creating one per task. `Executors` has factory methods for common pools, and `ThreadPoolExecutor` lets you tune every setting.",
    problem: "Creating a new `Thread` per request is slow (each thread costs memory and setup) and dangerous — a traffic spike creates 10,000 threads and the server runs out of memory. You also have no easy way to get results, handle errors, or shut down cleanly.",
    analogy: "A call centre. Calls (tasks) go into a queue; a fixed team of agents (threads) picks them up one after another. You don't hire a new agent for each call, and when the queue overflows, you play \"please call back later\" instead of collapsing.",
    useCases: [
      "Background jobs, parallel downstream calls, batch processing.",
      "Spring's `@Async` and `ThreadPoolTaskExecutor`, Tomcat's request pool.",
      "Scheduled tasks with `ScheduledExecutorService` (cleanup, heartbeats, retries).",
    ],
    terms: [
      { term: "ExecutorService", meaning: "Interface for submitting tasks and managing the pool's lifecycle." },
      { term: "Runnable / Callable", meaning: "Task with no result / task that returns a value and may throw." },
      { term: "Future", meaning: "Handle to a pending result: get(), get(timeout), cancel()." },
      { term: "Core / max pool size", meaning: "Threads kept alive / upper limit when the queue is full." },
      { term: "Work queue", meaning: "Where tasks wait; bounded queues give back-pressure." },
      { term: "Rejection policy", meaning: "What happens when queue and pool are full (throw, run in caller, drop)." },
    ],
  },
  scenes: [
    {
      title: "A pool = queue + reusable workers",
      text: "Tasks are queued; a fixed set of worker threads takes them one by one. When a worker finishes, it takes the next task — threads are reused, not recreated.",
      nodes: [n("c", "client", "submit()", 110, 200), n("q", "queue", "Work queue", 380, 200, { rows: ["task4", "task5", "task6"] }), n("w1", "worker", "worker-1", 700, 80, { tone: "ok" }), n("w2", "worker", "worker-2", 700, 200, { tone: "ok" }), n("w3", "worker", "worker-3", 700, 320, { tone: "ok" })],
      edges: [e("c", "q"), e("q", "w1"), e("q", "w2"), e("q", "w3")],
      flows: [f("c q w1", "task", { at: 0 }), f("c q w2", "task", { at: 0.5 }), f("c q w3", "task", { at: 1 })],
      code: "ExecutorService pool = Executors.newFixedThreadPool(3);\npool.submit(() -> sendEmail(order));",
    },
    {
      title: "Callable + Future: get results back",
      text: "`submit(Callable)` returns a `Future`. Fire off several calls in parallel, then `get()` each result — with a timeout so one slow service can't hang the request.",
      nodes: [n("m", "worker", "request thread", 140, 200, { sub: "future.get(1s)" }), n("p", "service", "pricing", 520, 80), n("i", "service", "inventory", 520, 200), n("r", "service", "reviews", 520, 320), n("out", "box", "Product page", 840, 200, { tone: "ok" })],
      edges: [e("m", "p"), e("m", "i"), e("m", "r"), e("p", "out", { dashed: true }), e("i", "out", { dashed: true }), e("r", "out", { dashed: true })],
      flows: [f("m p out", "", { at: 0 }), f("m i out", "", { at: 0.1 }), f("m r out", "", { at: 0.2 })],
      code: "Future<Price> price = pool.submit(() -> pricing.get(id));\nFuture<Stock> stock = pool.submit(() -> inventory.get(id));\nreturn new Page(price.get(1, SECONDS), stock.get(1, SECONDS));",
    },
    {
      title: "Common pool types",
      text: "**Fixed**: N threads, good default for steady work. **Cached**: grows without limit — risky under spikes. **Single**: one thread, tasks run in order. **Scheduled**: delayed/periodic tasks. **Virtual-thread-per-task**: Java 21, for lots of blocking I/O.",
      nodes: [n("a", "box", "newFixedThreadPool(n)", 220, 70, { tone: "ok", sub: "bounded threads" }), n("b", "box", "newCachedThreadPool()", 680, 70, { tone: "warn", sub: "unbounded threads ⚠" }), n("c", "box", "newSingleThreadExecutor()", 220, 200, { sub: "ordered, one at a time" }), n("d", "box", "newScheduledThreadPool(n)", 680, 200, { sub: "delays / periodic" }), n("e", "box", "newVirtualThreadPerTaskExecutor()", 450, 330, { tone: "accent", sub: "Java 21, I/O-heavy" })],
    },
    {
      title: "Tune it: ThreadPoolExecutor",
      text: "In production, configure explicitly: core and max threads, a **bounded** queue, named threads, and a rejection policy. `Executors.newFixedThreadPool` uses an **unbounded** queue — under overload tasks pile up until memory runs out.",
      nodes: [n("tpe", "class", "ThreadPoolExecutor", 480, 200, { tone: "accent", rows: ["core = 8, max = 16", "queue = ArrayBlockingQueue(500)", "threadFactory = \"email-%d\"", "rejection = CallerRunsPolicy"], w: 320 })],
      code: "ExecutorService emailPool = new ThreadPoolExecutor(\n    8, 16, 60, TimeUnit.SECONDS,\n    new ArrayBlockingQueue<>(500),\n    Thread.ofPlatform().name(\"email-\", 0).factory(),\n    new ThreadPoolExecutor.CallerRunsPolicy());",
    },
    {
      title: "When it's full: back-pressure",
      text: "Bounded queue full and all threads busy? The rejection policy decides: **Abort** (throw — caller can return 429/503), **CallerRuns** (the submitting thread runs it, naturally slowing producers), or discard. Failing fast beats crashing slowly.",
      nodes: [n("c", "client", "producer", 120, 200), n("q", "queue", "queue (full)", 420, 200, { tone: "bad", rows: ["■■■■■ 500/500"] }), n("w", "worker", "16 busy workers", 720, 120, { tone: "warn" }), n("rej", "box", "RejectedExecution → 503", 720, 300, { tone: "bad", w: 240 })],
      edges: [e("c", "q"), e("q", "w"), e("q", "rej", { tone: "bad" })],
      flows: [f("c q rej", "task #517", { dur: 2, tone: "bad" })],
    },
    {
      title: "Shut down cleanly",
      text: "Pool threads are non-daemon: forget to shut down and the JVM never exits. `shutdown()` stops new tasks and lets queued ones finish; `awaitTermination` waits; `shutdownNow()` interrupts what's left. Since Java 19, `ExecutorService` is AutoCloseable.",
      nodes: [n("a", "box", "shutdown()", 180, 200, { sub: "no new tasks" }), n("b", "box", "awaitTermination(30s)", 480, 200, { sub: "let queue drain" }), n("c", "box", "shutdownNow()", 790, 200, { tone: "warn", sub: "interrupt the rest" })],
      edges: [e("a", "b"), e("b", "c", { label: "if timed out" })],
      code: "pool.shutdown();\nif (!pool.awaitTermination(30, TimeUnit.SECONDS)) {\n    pool.shutdownNow();\n}\n// or: try (ExecutorService pool = Executors.newFixedThreadPool(4)) { ... }",
    },
  ],
  examples: [
    { title: "Spring @Async", text: "Define a `ThreadPoolTaskExecutor` bean (core 8, max 16, queue 500, prefix \"async-\") and annotate `sendConfirmation()` with `@Async(\"mailExecutor\")` — the API returns while email runs in the pool." },
    { title: "Bulkheads", text: "Separate pools for the payment client and the recommendation client: if recommendations hang, they exhaust only their own 10 threads, and checkout keeps working." },
    { title: "Scheduled cleanup", text: "`scheduler.scheduleAtFixedRate(this::expireHolds, 0, 30, SECONDS)` releases seat holds older than 10 minutes in a booking system." },
    { title: "Batch import", text: "Split a 1M-row CSV into chunks, submit each chunk as a Callable to a pool sized to CPU cores, and collect the per-chunk counts via Futures." },
  ],
  recap: [
    "Submit tasks to a pool instead of creating threads per task.",
    "Callable + Future returns results; always use get(timeout).",
    "Use bounded queues and an explicit rejection policy in production.",
    "Size CPU-bound pools ≈ cores; I/O-bound pools larger (or virtual threads).",
    "Shut pools down (shutdown → awaitTermination → shutdownNow).",
  ],
  mistakes: [
    "`newCachedThreadPool` or unbounded queues on a public endpoint.",
    "`future.get()` without timeout.",
    "Submitting blocking tasks to the common ForkJoinPool or a CPU-sized pool.",
    "Swallowed exceptions: an exception in a submitted task is only visible via `future.get()`.",
  ],
  interview:
    "\"Notifications go through a dedicated ThreadPoolExecutor with a bounded queue and CallerRuns policy, so a burst slows producers instead of exhausting memory. Each external dependency gets its own pool as a bulkhead, and every Future is read with a timeout.\"",
  sources: [{ title: "Executors — Oracle Java Tutorials", url: "https://docs.oracle.com/javase/tutorial/essential/concurrency/executors.html", note: "Executor interfaces, thread pools, fork/join." }, { title: "Concurrency — Java SE 21 Core Libraries guide", url: "https://docs.oracle.com/en/java/javase/21/core/concurrency.html", note: "Thread pools and the executor framework." }],
};

export const LLD_JAVA_2 = [LLD_MULTITHREADING, LLD_SYNCHRONIZATION, LLD_LOCKS, LLD_THREAD_SAFETY, LLD_EXECUTORS];
