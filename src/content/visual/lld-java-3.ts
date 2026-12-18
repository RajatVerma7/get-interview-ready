import type { VisualLessonDef } from "../schema.ts";
import { e, f, n } from "./helpers.ts";

/* ───────────── CompletableFuture ───────────── */

export const LLD_COMPLETABLE_FUTURE: VisualLessonDef = {
  id: "lld-java-completablefuture",
  hook: "Describe an async pipeline instead of blocking for each step.",
  intro: {
    what: "A **CompletableFuture** is a result that will arrive later, which you can **chain** on: \"when the user is loaded, fetch their orders; when both the orders and the recommendations are ready, build the page; if anything fails, use a fallback\". Each step runs when the previous one completes, without a thread sitting idle waiting.",
    problem: "A plain `Future` only offers `get()`, which blocks. Calling three services means either waiting for each in turn, or juggling threads and `get()` calls by hand, with error handling scattered everywhere. CompletableFuture lets you run independent calls in parallel, combine them, and handle failures and timeouts in one readable chain.",
    analogy: "Ordering at a food court. You order at three stalls, each gives you a buzzer (future). You don't stand at each counter waiting; when all three buzzers have gone off, you sit down to eat (combine). If one stall is out of stock, you grab something else (fallback).",
    useCases: [
      "Aggregating several microservice calls for one API response (BFF / API composition).",
      "Async pipelines: validate → enrich → persist → publish an event.",
      "Non-blocking HTTP: Java's `HttpClient.sendAsync` returns a CompletableFuture.",
    ],
    terms: [
      { term: "supplyAsync / runAsync", meaning: "Start an async task returning a value / returning nothing." },
      { term: "thenApply", meaning: "Transform the result (like map)." },
      { term: "thenCompose", meaning: "Chain another async call that returns a future (like flatMap)." },
      { term: "thenCombine / allOf", meaning: "Wait for two / many futures and combine their results." },
      { term: "exceptionally / handle", meaning: "Recover from a failure with a fallback value." },
      { term: "orTimeout / completeOnTimeout", meaning: "Fail / use a default if not complete in time (Java 9+)." },
    ],
  },
  scenes: [
    {
      title: "Blocking: each call waits for the last",
      text: "Sequential calls: 120 + 150 + 80 = 350 ms, and the request thread is idle the whole time, just waiting on the network.",
      nodes: [n("t", "worker", "request thread", 130, 200, { tone: "warn", sub: "blocked 350 ms" }), n("u", "service", "users 120ms", 470, 80), n("o", "service", "orders 150ms", 470, 200), n("r", "service", "recs 80ms", 470, 320), n("p", "box", "page", 820, 200)],
      edges: [e("t", "u"), e("t", "o"), e("t", "r"), e("t", "p", { dashed: true })],
      flows: [f("t u t", "", { at: 0, dur: 1.2 }), f("t o t", "", { at: 1.2, dur: 1.4 }), f("t r t", "", { at: 2.6, dur: 1 })],
      code: "User u = users.get(id);              // 120 ms\nList<Order> o = orders.get(id);      // 150 ms\nList<Item> r = recs.get(id);         // 80 ms\nreturn new Page(u, o, r);            // total ≈ 350 ms",
    },
    {
      title: "Start them all at once",
      text: "`supplyAsync` starts each call on a pool and returns immediately. All three run in parallel; total time ≈ the slowest (150 ms). Always pass your own executor for I/O.",
      nodes: [n("t", "worker", "request thread", 130, 200, { tone: "ok", sub: "not blocked" }), n("u", "service", "users", 470, 80, { tone: "ok" }), n("o", "service", "orders", 470, 200, { tone: "ok" }), n("r", "service", "recs", 470, 320, { tone: "ok" }), n("p", "box", "page in ~150 ms", 820, 200, { tone: "ok" })],
      edges: [e("t", "u"), e("t", "o"), e("t", "r"), e("u", "p", { dashed: true }), e("o", "p", { dashed: true }), e("r", "p", { dashed: true })],
      flows: [f("t u p", "", { at: 0 }), f("t o p", "", { at: 0 }), f("t r p", "", { at: 0 })],
      code: "var userF   = CompletableFuture.supplyAsync(() -> users.get(id), ioPool);\nvar ordersF = CompletableFuture.supplyAsync(() -> orders.get(id), ioPool);\nvar recsF   = CompletableFuture.supplyAsync(() -> recs.get(id), ioPool);",
    },
    {
      title: "Combine results: thenCombine and allOf",
      text: "`thenCombine` joins two futures. `allOf` waits for any number; after it completes, `join()` on each is instant because they're all done.",
      nodes: [n("a", "object", "userF", 180, 80), n("b", "object", "ordersF", 180, 200), n("c", "object", "recsF", 180, 320), n("all", "box", "allOf(...)", 520, 200, { tone: "accent" }), n("p", "box", "Page", 830, 200, { tone: "ok" })],
      edges: [e("a", "all"), e("b", "all"), e("c", "all"), e("all", "p", { label: "thenApply" })],
      flows: [f("a all p", "", { at: 0 }), f("b all p", "", { at: 0.4 }), f("c all p", "", { at: 0.2 })],
      code: "CompletableFuture<Page> page = CompletableFuture.allOf(userF, ordersF, recsF)\n    .thenApply(v -> new Page(userF.join(), ordersF.join(), recsF.join()));",
    },
    {
      title: "Dependent steps: thenApply vs thenCompose",
      text: "Use `thenApply` for a plain transformation. When the next step is **itself async** (returns a future) use `thenCompose`, otherwise you get a `CompletableFuture<CompletableFuture<…>>`.",
      nodes: [n("u", "object", "user", 140, 200), n("addr", "box", "thenApply(User::address)", 450, 100, { sub: "sync transform" }), n("cr", "box", "thenCompose(credit::fetchAsync)", 450, 300, { tone: "accent", sub: "next async call", w: 280 }), n("out", "object", "result", 820, 200, { tone: "ok" })],
      edges: [e("u", "addr"), e("u", "cr"), e("addr", "out"), e("cr", "out")],
      code: "CompletableFuture<Score> score =\n    userF.thenApply(User::panNumber)                  // String\n         .thenCompose(pan -> credit.fetchAsync(pan)); // CompletableFuture<Score>",
    },
    {
      title: "Failures and timeouts",
      text: "If recommendations fail or take more than 200 ms, show the page without them. `completeOnTimeout` supplies a default; `exceptionally` recovers from errors. One bad dependency no longer breaks the page.",
      nodes: [n("r", "service", "recs", 160, 200, { tone: "bad", sub: "slow / 500" }), n("h", "box", "completeOnTimeout + exceptionally", 500, 200, { tone: "warn", w: 300 }), n("d", "object", "List.of() (fallback)", 840, 200, { tone: "ok", w: 190 })],
      edges: [e("r", "h", { tone: "bad" }), e("h", "d", { tone: "ok" })],
      flows: [f("r h d", "fallback", { dur: 2, tone: "warn" })],
      code: "var recsF = CompletableFuture.supplyAsync(() -> recs.get(id), ioPool)\n    .completeOnTimeout(List.of(), 200, TimeUnit.MILLISECONDS)\n    .exceptionally(ex -> {\n        log.warn(\"recs failed\", ex);\n        return List.of();\n    });",
    },
    {
      title: "Use your own executor",
      text: "Without an executor argument, async steps run on `ForkJoinPool.commonPool()` — sized for CPU work and shared by the whole JVM. Blocking I/O there can starve everything else. Pass a dedicated pool (or virtual threads) for I/O.",
      nodes: [n("cp", "box", "commonPool (≈ cores-1)", 250, 200, { tone: "bad", rows: ["shared by parallel streams,", "other async code…"], w: 250 }), n("io", "box", "ioPool / virtual threads", 700, 200, { tone: "ok", rows: ["sized for blocking I/O", "isolated"], w: 240 })],
      code: "ExecutorService ioPool = Executors.newVirtualThreadPerTaskExecutor();\nCompletableFuture.supplyAsync(() -> http.get(url), ioPool);",
    },
  ],
  examples: [
    { title: "Order details API", text: "Fetch order, payment status and shipment tracking in parallel with three `supplyAsync` calls, combine with `allOf`, and fall back to \"tracking unavailable\" if shipping times out." },
    { title: "Spring @Async", text: "`@Async public CompletableFuture<Report> build()` returns a future the controller can compose; Spring MVC also accepts a CompletableFuture return type and completes the response when it's ready." },
    { title: "Java HttpClient", text: "`client.sendAsync(req, BodyHandlers.ofString()).thenApply(HttpResponse::body).thenApply(this::parse)` — a fully non-blocking call chain." },
    { title: "Fan-out to shards", text: "Query 8 shards with `supplyAsync`, `allOf` them, then merge-sort the partial top-10 lists into a global top-10." },
  ],
  recap: [
    "CompletableFuture = a future you can chain, combine and recover from.",
    "supplyAsync starts work; thenApply transforms; thenCompose chains async calls.",
    "thenCombine / allOf wait for several results in parallel.",
    "exceptionally / handle / completeOnTimeout give fallbacks and deadlines.",
    "Pass a dedicated executor for I/O; avoid the common pool.",
  ],
  mistakes: [
    "Calling `.join()` right after each `supplyAsync` (back to sequential).",
    "Blocking I/O on the common ForkJoinPool.",
    "No timeout — a hung dependency hangs the request forever.",
    "Forgetting that exceptions arrive wrapped in `CompletionException`.",
  ],
  interview:
    "\"The product page is an API composition: price, stock and reviews are fetched in parallel with supplyAsync on a dedicated I/O pool, combined with allOf, and each has a timeout and fallback so one slow service degrades the page instead of failing it.\"",
  sources: [{ title: "CompletableFuture — Java SE API (JDK 21)", url: "https://cs-214.epfl.ch/jdk-21.0.9-docs/api/java.base/java/util/concurrent/CompletableFuture.html", note: "Every method, including orTimeout and completeOnTimeout." }, { title: "CompletionStage — Java SE API (JDK 21)", url: "https://cs-214.epfl.ch/jdk-21.0.9-docs/api/java.base/java/util/concurrent/CompletionStage.html", note: "Chaining semantics and exception handling." }],
};

/* ───────────── ConcurrentHashMap ───────────── */

export const LLD_CHM: VisualLessonDef = {
  id: "lld-java-chm",
  hook: "A map many threads can read and update at once.",
  intro: {
    what: "**ConcurrentHashMap** is a thread-safe `Map` built for high concurrency. Reads never block. Writes lock only the single **bin** (bucket) they touch, so threads updating different keys run in parallel. It also offers **atomic** compound operations — `putIfAbsent`, `computeIfAbsent`, `compute`, `merge` — that replace error-prone check-then-act code.",
    problem: "A plain `HashMap` shared between threads can lose entries or corrupt its internal structure. Wrapping it with `Collections.synchronizedMap` is safe but uses one lock for the whole map: every request waits for every other. And even with a thread-safe map, `if (!map.containsKey(k)) map.put(k, v)` is still a race.",
    analogy: "A post office with many separate counters instead of one. Customers at different counters are served at the same time; only people at the *same* counter queue. Anyone can read the notice board (reads) without queuing at all.",
    useCases: [
      "In-memory caches, session stores, idempotency-key maps.",
      "Counters per key (rate limits, hit counts, word frequency).",
      "Registries: active connections, locks per resource, handlers by type.",
    ],
    terms: [
      { term: "Bin / bucket", meaning: "One slot of the hash table; writes lock just this slot." },
      { term: "Lock-free reads", meaning: "get() never blocks and sees the latest completed update." },
      { term: "putIfAbsent", meaning: "Insert only if the key is missing — atomically." },
      { term: "computeIfAbsent", meaning: "Create the value only if missing; the function runs at most once per key." },
      { term: "merge", meaning: "Atomically combine a new value with the existing one (e.g. sum)." },
      { term: "Weakly consistent iteration", meaning: "Iterators don't throw ConcurrentModificationException; they may or may not see concurrent updates." },
    ],
  },
  scenes: [
    {
      title: "One big lock vs per-bin locking",
      text: "`synchronizedMap` puts one lock around the entire map: threads touching different keys still wait for each other. ConcurrentHashMap locks per bin, so they proceed in parallel.",
      nodes: [n("sm", "box", "synchronizedMap", 200, 200, { tone: "bad", rows: ["🔒 one lock for all keys"], w: 220 }), n("b1", "box", "bin 1", 660, 60, { tone: "ok", sub: "Thread A" }), n("b2", "box", "bin 2", 660, 170, { tone: "ok", sub: "Thread B" }), n("b3", "box", "bin 3", 660, 280, { tone: "ok", sub: "Thread C" }), n("lbl", "box", "ConcurrentHashMap", 870, 170, { tone: "accent", w: 170 })],
    },
    {
      title: "Reads don't block",
      text: "Readers never take a lock, even while a writer is updating another (or the same) bin. Read-heavy workloads like caches scale almost linearly.",
      nodes: [n("r1", "worker", "reader", 150, 70, { tone: "ok" }), n("r2", "worker", "reader", 150, 200, { tone: "ok" }), n("r3", "worker", "reader", 150, 330, { tone: "ok" }), n("m", "box", "ConcurrentHashMap", 520, 200, { tone: "accent", rows: ["user:1 → …", "user:2 → …"], w: 220 }), n("w", "worker", "writer", 850, 200, { tone: "warn", sub: "locks one bin" })],
      edges: [e("r1", "m"), e("r2", "m"), e("r3", "m"), e("w", "m")],
      flows: [f("r1 m", "get", { at: 0 }), f("r2 m", "get", { at: 0.1 }), f("r3 m", "get", { at: 0.2 }), f("w m", "put", { at: 0.3, tone: "warn" })],
    },
    {
      title: "Thread-safe map ≠ thread-safe logic",
      text: "Each call is atomic, but **two** calls in a row are not. Two threads both see the key missing and both create a session — one overwrites the other.",
      nodes: [n("t1", "worker", "Thread 1", 160, 100, { tone: "bad", sub: "containsKey → false" }), n("t2", "worker", "Thread 2", 160, 300, { tone: "bad", sub: "containsKey → false" }), n("m", "box", "map", 620, 200, { tone: "bad", rows: ["k → session#2 (session#1 lost)"], w: 280 })],
      edges: [e("t1", "m"), e("t2", "m")],
      flows: [f("t1 m", "put #1", { at: 0, tone: "bad" }), f("t2 m", "put #2", { at: 0.2, tone: "bad" })],
      code: "// ✗ race between the check and the put\nif (!sessions.containsKey(userId)) {\n    sessions.put(userId, new Session(userId));\n}",
    },
    {
      title: "computeIfAbsent: create exactly once",
      text: "The check and the insert happen as **one atomic step** under the bin's lock. If many threads ask for the same missing key, the function runs at most once and all get the same value. Keep the function short and never touch the same map inside it.",
      nodes: [n("t1", "worker", "Thread 1", 160, 100, { tone: "ok" }), n("t2", "worker", "Thread 2", 160, 300, { tone: "ok" }), n("m", "box", "bin for userId", 560, 200, { tone: "accent", sub: "locked while computing" }), n("s", "object", "Session (one)", 850, 200, { tone: "ok" })],
      edges: [e("t1", "m"), e("t2", "m"), e("m", "s")],
      flows: [f("t1 m s", "create", { at: 0, tone: "ok" }), f("t2 m", "waits → same", { at: 0.3 })],
      code: "Session s = sessions.computeIfAbsent(userId, Session::new);",
    },
    {
      title: "Counters per key: merge or LongAdder",
      text: "`merge(key, 1, Integer::sum)` adds atomically. For very hot counters, keep a `LongAdder` per key — the pattern shown in the JDK docs.",
      nodes: [n("ev", "queue", "events", 150, 200, { rows: ["#java", "#kafka", "#java"] }), n("m", "box", "ConcurrentHashMap<String, LongAdder>", 560, 200, { tone: "accent", rows: ["#java → 2", "#kafka → 1"], w: 330 })],
      edges: [e("ev", "m")],
      flows: [f("ev m", "#java +1", { at: 0, tone: "ok" }), f("ev m", "#kafka +1", { at: 0.6, tone: "ok" })],
      code: "counts.merge(tag, 1L, Long::sum);\n\n// high contention:\nfreqs.computeIfAbsent(tag, k -> new LongAdder()).increment();",
    },
    {
      title: "What it doesn't do",
      text: "Size and iteration are **estimates** under concurrent updates. No null keys or values (null would be ambiguous: missing or mapped to null?). And it only protects the map — if the values are mutable objects, you still need to make *those* thread-safe.",
      nodes: [n("a", "box", "size() / iteration", 200, 200, { tone: "warn", sub: "approximate while changing" }), n("b", "box", "no null keys/values", 480, 200, { tone: "warn" }), n("c", "box", "mutable values?", 760, 200, { tone: "bad", sub: "your job" })],
    },
  ],
  examples: [
    { title: "Idempotency keys", text: "`processed.putIfAbsent(requestId, Boolean.TRUE) == null` — only the first request with that id proceeds; retries are ignored (per instance; use Redis/DB across instances)." },
    { title: "Lock per resource", text: "`locks.computeIfAbsent(showId, id -> new ReentrantLock())` lazily creates exactly one lock per show." },
    { title: "Rate limiter", text: "`buckets.computeIfAbsent(userId, id -> new TokenBucket(100, perMinute))` then `bucket.tryConsume()` — the bucket itself is synchronized." },
    { title: "Word / hashtag counts", text: "Parallel consumers call `counts.merge(word, 1L, Long::sum)`; a scheduled job snapshots the top-K every minute." },
  ],
  recap: [
    "ConcurrentHashMap: lock-free reads, per-bin locking for writes.",
    "Much more scalable than synchronizedMap/Hashtable.",
    "Use atomic compound ops (putIfAbsent, computeIfAbsent, compute, merge) instead of check-then-act.",
    "Keep compute functions short; don't modify the same map inside them.",
    "No nulls; size/iteration are weakly consistent; values must be thread-safe themselves.",
  ],
  mistakes: [
    "`containsKey` + `put` instead of `putIfAbsent`/`computeIfAbsent`.",
    "Slow work (DB/HTTP calls) inside `compute*` — blocks other updates to that bin.",
    "Storing mutable, unsynchronized objects as values and assuming they're safe.",
  ],
  interview:
    "\"Active sessions live in a ConcurrentHashMap keyed by user id, created with computeIfAbsent so concurrent logins create exactly one session. Per-key counters use merge. Since it's per-JVM, anything that must be global across instances goes to Redis.\"",
  sources: [{ title: "ConcurrentHashMap — Java SE API", url: "https://oop.polito.it/api/java.base/java/util/concurrent/ConcurrentHashMap.html", note: "Retrieval/update semantics, LongAdder frequency-map idiom." }, { title: "ConcurrentMap — Java SE 8 API", url: "https://docs.oracle.com/javase/8/docs/api/java/util/concurrent/ConcurrentMap.html", note: "Atomic putIfAbsent / compute contracts." }, { title: "JDK-8231592 — compute functions are called at most once", url: "https://bugs.openjdk.org/browse/JDK-8231592" }],
};

/* ───────────── Race conditions ───────────── */

export const LLD_RACE_CONDITIONS: VisualLessonDef = {
  id: "lld-java-race-conditions",
  hook: "When the result depends on who gets there first.",
  intro: {
    what: "A **race condition** is a bug where the outcome depends on the unpredictable timing of threads (or requests). It passes every test on your laptop and then double-books a seat in production under load. The usual shapes are **read-modify-write** (`count++`), **check-then-act** (`if free then take`), and **unsafe publication** (another thread sees a half-built object).",
    problem: "Two users click \"Book\" on the last seat within the same millisecond. Both requests check availability (free!), both book it, and now two people have the same seat. Nothing crashed — the data is just silently wrong, which makes races some of the most expensive bugs to find.",
    analogy: "Two people sharing one bank account, at two ATMs at the same moment. Both see ₹1,000, both withdraw ₹800 — the bank just lost ₹600 because each ATM acted on a balance that was already out of date.",
    useCases: [
      "Inventory / seat / spot allocation (overselling).",
      "Wallet and balance updates, coupon redemption limits.",
      "Lazy initialisation, caches, counters, unique-username checks.",
    ],
    terms: [
      { term: "Race condition", meaning: "Correctness depends on thread/request timing." },
      { term: "Data race", meaning: "Two threads access the same variable, at least one writes, with no synchronization." },
      { term: "Read-modify-write", meaning: "Read value, compute, write back — another write can sneak in between." },
      { term: "Check-then-act", meaning: "Decide based on a check whose result may be stale by the time you act." },
      { term: "Atomicity", meaning: "An operation happens completely or not at all, with no visible middle state." },
      { term: "Optimistic locking", meaning: "Update only if the version hasn't changed since you read it; else retry." },
    ],
  },
  scenes: [
    {
      title: "Check-then-act: double booking",
      text: "Both requests read \"seat 7 is free\", both write \"booked\". Each step is fine on its own; the bug is the gap between check and act.",
      nodes: [n("a", "user", "User A", 150, 90), n("b", "user", "User B", 150, 310), n("svc", "service", "BookingService", 480, 200), n("seat", "object", "Seat 7", 820, 200, { tone: "bad", rows: ["booked by A… and B 💥"], w: 210 })],
      edges: [e("a", "svc"), e("b", "svc"), e("svc", "seat")],
      flows: [f("a svc seat", "free? → book", { at: 0, tone: "bad" }), f("b svc seat", "free? → book", { at: 0.2, tone: "bad" })],
      code: "if (seat.getStatus() == FREE) {   // both see FREE\n    seat.setStatus(BOOKED);       // both book\n    seat.setUser(user);\n}",
    },
    {
      title: "Read-modify-write: lost update",
      text: "Two withdrawals of ₹800 from ₹1,000. Both read 1,000, both write 200. One withdrawal vanished, and the account was overdrawn without anyone noticing.",
      nodes: [n("t1", "worker", "ATM 1", 160, 100, { sub: "read 1000 → write 200" }), n("t2", "worker", "ATM 2", 160, 300, { sub: "read 1000 → write 200" }), n("acc", "db", "balance", 620, 200, { tone: "bad", rows: ["200 (should reject #2)"], w: 210 })],
      edges: [e("t1", "acc"), e("t2", "acc")],
      flows: [f("t1 acc", "-800", { at: 0, tone: "bad" }), f("t2 acc", "-800", { at: 0.15, tone: "bad" })],
    },
    {
      title: "Fix in one JVM: make it atomic",
      text: "Put the check and the act inside one critical section (synchronized / lock), or use an atomic primitive (`compareAndSet`, `computeIfAbsent`). Now the second request sees BOOKED.",
      nodes: [n("a", "user", "User A", 150, 90, { tone: "ok" }), n("b", "user", "User B", 150, 310, { tone: "warn" }), n("seat", "object", "Seat 7", 560, 200, { tone: "ok", sub: "tryBook() synchronized" }), n("no", "box", "B: 'Seat taken'", 860, 310, { tone: "warn" })],
      edges: [e("a", "seat"), e("b", "seat"), e("seat", "no", { dashed: true })],
      flows: [f("a seat", "book ✓", { at: 0, tone: "ok" }), f("b seat no", "rejected", { at: 1, tone: "warn" })],
      code: "private final AtomicReference<String> holder = new AtomicReference<>();\n\nboolean tryBook(String userId) {\n    return holder.compareAndSet(null, userId);   // only one wins\n}",
    },
    {
      title: "Many servers: let the database decide",
      text: "With 4 app instances, JVM locks don't help — each has its own. Push atomicity into the database: a **conditional update** that only succeeds if the row is still free, and check the affected row count.",
      nodes: [n("i1", "server", "instance 1", 160, 100), n("i2", "server", "instance 2", 160, 300), n("db", "db", "MySQL", 620, 200, { tone: "ok", rows: ["UPDATE … WHERE status='FREE'", "1 row ✓ / 0 rows ✗"], w: 280 })],
      edges: [e("i1", "db"), e("i2", "db")],
      flows: [f("i1 db", "1 row", { at: 0, tone: "ok" }), f("i2 db", "0 rows", { at: 0.3, tone: "warn" })],
      code: "int rows = jdbc.update(\n    \"UPDATE seats SET status='BOOKED', user_id=? WHERE id=? AND status='FREE'\",\n    userId, seatId);\nif (rows == 0) throw new SeatTakenException(seatId);",
    },
    {
      title: "Optimistic locking with a version",
      text: "Read the row with its `version`. Update `WHERE version = ?` and bump it. If someone else updated first, 0 rows change → reload and retry (or tell the user). JPA does this with `@Version`.",
      nodes: [n("r", "box", "read: balance 1000, v=7", 200, 120, { w: 230 }), n("w1", "box", "UPDATE … WHERE v=7 → v=8", 560, 120, { tone: "ok", sub: "first writer ✓", w: 260 }), n("w2", "box", "UPDATE … WHERE v=7", 560, 300, { tone: "warn", sub: "0 rows → retry", w: 220 })],
      edges: [e("r", "w1"), e("r", "w2")],
      code: "@Entity\nclass Wallet {\n    @Id Long id;\n    long balance;\n    @Version long version;   // JPA throws OptimisticLockException on conflict\n}",
    },
    {
      title: "Unique constraints and idempotency",
      text: "\"Check username not taken, then insert\" races too. The robust fix is a **unique index**: let the database reject the duplicate, and catch that error. Same idea for duplicate payments: a unique idempotency key.",
      nodes: [n("a", "user", "signup A", 160, 100), n("b", "user", "signup B", 160, 300), n("db", "db", "users", 560, 200, { tone: "ok", rows: ["UNIQUE(username)"] }), n("err", "box", "DuplicateKeyException → 409", 820, 300, { tone: "warn", w: 220 })],
      edges: [e("a", "db"), e("b", "db"), e("db", "err", { dashed: true })],
      code: "try {\n    userRepo.save(new User(username));\n} catch (DataIntegrityViolationException e) {\n    throw new UsernameTakenException(username);\n}",
    },
  ],
  examples: [
    { title: "Flash sale inventory", text: "`UPDATE products SET stock = stock - 1 WHERE id = ? AND stock > 0` — atomic decrement that can never oversell; or Redis `DECR` with a check." },
    { title: "Coupon with usage limit", text: "`UPDATE coupons SET used = used + 1 WHERE code = ? AND used < max_uses` — check rows affected." },
    { title: "Kafka redelivery", text: "A consumer crashes after charging but before committing the offset; the message is redelivered. A unique constraint on `payment_id` makes the second charge a no-op." },
    { title: "Lazy cache population", text: "Many threads miss the cache for the same key at once → use `computeIfAbsent` locally, or a Redis lock / request coalescing to avoid a stampede." },
  ],
  recap: [
    "Races come from read-modify-write, check-then-act and unsafe publication.",
    "They're timing-dependent: tests pass, production corrupts data.",
    "In one JVM: make check+act atomic (locks, Atomic*, CHM compute methods).",
    "Across servers: atomic conditional SQL, optimistic locking (@Version), unique constraints.",
    "Design writes to be idempotent so retries can't double-apply.",
  ],
  mistakes: [
    "Assuming a request-level `synchronized` protects data across multiple instances.",
    "Reading, computing in Java, then writing back (`balance = balance - x`) instead of updating atomically in SQL.",
    "Testing concurrency only with single-threaded unit tests.",
  ],
  interview:
    "\"Seat booking is a check-then-act race, and we run several instances, so I enforce it in the database: a conditional UPDATE … WHERE status='HELD_BY_ME' and a unique constraint on (show_id, seat_id) in the bookings table. If 0 rows update, the user gets 'seat taken'. Payments carry an idempotency key so retries are safe.\"",
  sources: [{ title: "Thread Interference — Oracle Java Tutorials", url: "https://docs.oracle.com/javase/tutorial/essential/concurrency/sync.html", note: "Interleaving and memory consistency errors." }, { title: "Locks and synchronization — MIT 6.031", url: "https://web.mit.edu/6.031/www/fa20/classes/22-locks/" }],
};

/* ───────────── Deadlocks ───────────── */

export const LLD_DEADLOCKS: VisualLessonDef = {
  id: "lld-java-deadlocks",
  hook: "Two threads, each waiting for the other — forever.",
  intro: {
    what: "A **deadlock** happens when threads wait for each other in a cycle: Thread 1 holds lock A and wants B, Thread 2 holds B and wants A. Neither can proceed, ever. Related liveness problems: **livelock** (threads keep reacting to each other and make no progress) and **starvation** (a thread never gets the resource because others keep taking it).",
    problem: "A money transfer locks the source account, then the destination. Transfer A→B and transfer B→A start at the same moment. Each locks its source and waits for the other's — and both request threads hang forever, holding DB connections, until the service runs out of threads.",
    analogy: "Two cars meeting on a one-lane bridge from opposite sides. Each is waiting for the other to back up, and neither does. A livelock is two people in a corridor who both step aside the same way, again and again.",
    useCases: [
      "Transfers between accounts, swapping items between two inventories.",
      "Any code holding a lock while calling into another locked object.",
      "Databases: two transactions updating the same rows in opposite order.",
    ],
    terms: [
      { term: "Deadlock", meaning: "A cycle of threads, each holding a resource the next one needs." },
      { term: "Coffman conditions", meaning: "Mutual exclusion, hold-and-wait, no preemption, circular wait — all four are needed." },
      { term: "Lock ordering", meaning: "Always acquire locks in one global order — breaks circular wait." },
      { term: "Timeout / tryLock", meaning: "Give up instead of waiting forever — breaks hold-and-wait." },
      { term: "Livelock", meaning: "Threads stay busy reacting to each other but make no progress." },
      { term: "Starvation", meaning: "A thread is perpetually denied access while others proceed." },
    ],
  },
  scenes: [
    {
      title: "The deadly embrace",
      text: "T1 runs transfer(A→B): locks A, then wants B. T2 runs transfer(B→A): locks B, then wants A. Each holds what the other needs — a **cycle**.",
      nodes: [n("t1", "worker", "T1: A → B", 200, 90, { tone: "bad", sub: "holds A, wants B" }), n("t2", "worker", "T2: B → A", 760, 90, { tone: "bad", sub: "holds B, wants A" }), n("la", "lock", "lock A", 200, 310, { tone: "warn" }), n("lb", "lock", "lock B", 760, 310, { tone: "warn" })],
      edges: [e("t1", "la", { label: "holds", tone: "warn" }), e("t2", "lb", { label: "holds", tone: "warn" }), e("t1", "lb", { label: "waits", dashed: true, tone: "bad" }), e("t2", "la", { label: "waits", dashed: true, tone: "bad" })],
      code: "void transfer(Account from, Account to, long amt) {\n    synchronized (from) {\n        synchronized (to) {          // 💥 opposite order in another thread\n            from.debit(amt); to.credit(amt);\n        }\n    }\n}",
    },
    {
      title: "Four conditions — break one",
      text: "A deadlock needs **all four**: exclusive resources, hold-and-wait, no preemption, and a circular wait. Remove any one and deadlock is impossible. In practice we break circular wait (ordering) or hold-and-wait (timeouts / take all at once).",
      nodes: [n("a", "box", "Mutual exclusion", 200, 100, { tone: "dim" }), n("b", "box", "Hold and wait", 720, 100, { tone: "warn", sub: "break: tryLock + back off" }), n("c", "box", "No preemption", 200, 300, { tone: "dim" }), n("d", "box", "Circular wait", 720, 300, { tone: "ok", sub: "break: lock ordering" })],
    },
    {
      title: "Fix 1: global lock ordering",
      text: "Always lock the account with the **smaller id first**, no matter the transfer direction. Both threads now try A first; one waits, the other completes. No cycle can form.",
      nodes: [n("t1", "worker", "T1: A → B", 200, 90, { tone: "ok", sub: "lock A, then B" }), n("t2", "worker", "T2: B → A", 760, 90, { tone: "warn", sub: "lock A first → waits" }), n("la", "lock", "lock A (id 1)", 480, 230, { tone: "accent" }), n("lb", "lock", "lock B (id 2)", 480, 350)],
      edges: [e("t1", "la", { tone: "ok" }), e("t2", "la", { dashed: true }), e("la", "lb")],
      code: "void transfer(Account from, Account to, long amt) {\n    Account first  = from.id() < to.id() ? from : to;\n    Account second = first == from ? to : from;\n    synchronized (first) {\n        synchronized (second) {\n            from.debit(amt); to.credit(amt);\n        }\n    }\n}",
    },
    {
      title: "Fix 2: tryLock with timeout and back off",
      text: "Try to take both locks; if the second isn't free within the timeout, **release the first**, wait a random moment, and retry. Nobody holds-and-waits forever.",
      nodes: [n("t", "worker", "Thread", 150, 200), n("la", "lock", "from.lock", 450, 110, { tone: "ok", sub: "tryLock ✓" }), n("lb", "lock", "to.lock", 450, 290, { tone: "warn", sub: "tryLock ✗" }), n("r", "box", "unlock from, sleep random, retry", 790, 200, { tone: "warn", w: 280 })],
      edges: [e("t", "la"), e("t", "lb", { dashed: true }), e("lb", "r", { tone: "warn" })],
      code: "while (true) {\n    if (from.lock.tryLock(50, MILLISECONDS)) {\n        try {\n            if (to.lock.tryLock(50, MILLISECONDS)) {\n                try { move(from, to, amt); return; } finally { to.lock.unlock(); }\n            }\n        } finally { from.lock.unlock(); }\n    }\n    Thread.sleep(ThreadLocalRandom.current().nextInt(10, 50));   // random backoff avoids livelock\n}",
    },
    {
      title: "Livelock and starvation",
      text: "**Livelock**: both threads back off and retry in perfect sync, forever polite, never progressing — fixed by **random** backoff. **Starvation**: a thread never wins the lock because others keep grabbing it — fair locks or queues help.",
      nodes: [n("a", "worker", "T1", 200, 200, { tone: "warn", sub: "retry, retry…" }), n("b", "worker", "T2", 520, 200, { tone: "warn", sub: "retry, retry…" }), n("s", "worker", "T3", 830, 200, { tone: "dim", sub: "starved" })],
      edges: [e("a", "b", { dashed: true, label: "after you" }), e("b", "a", { dashed: true })],
    },
    {
      title: "Find it and prevent it",
      text: "A thread dump (`jstack <pid>` or `jcmd <pid> Thread.print`) prints \"Found one Java-level deadlock\" with the threads and locks involved. Prevention: hold locks briefly, never call unknown/external code while holding a lock, and keep a documented lock order. Databases detect deadlocks and abort one transaction — retry it.",
      nodes: [n("dump", "box", "jstack <pid>", 220, 200, { tone: "accent", rows: ["Found one Java-level deadlock:", "\"T1\" waiting for lock B", "\"T2\" waiting for lock A"], w: 280 }), n("db", "db", "MySQL / Postgres", 720, 200, { tone: "warn", rows: ["detects cycle", "aborts one tx → retry"], w: 210 })],
      code: "@Retryable(retryFor = DeadlockLoserDataAccessException.class, maxAttempts = 3)\n@Transactional\npublic void transfer(long fromId, long toId, long amt) { ... }",
    },
  ],
  examples: [
    { title: "Bank transfers", text: "Order locks (or SQL `SELECT … FOR UPDATE`) by account id ascending; the DB-level equivalent is updating rows in a consistent primary-key order." },
    { title: "Inventory swap between warehouses", text: "Lock warehouses in a fixed order (by code), or use one transaction with rows updated in sorted order." },
    { title: "Callbacks under a lock", text: "A listener called while holding the Order lock tries to lock Inventory, while another thread holds Inventory and calls back into Order — release locks before notifying listeners." },
    { title: "Thread pool self-deadlock", text: "A task in a 4-thread pool submits subtasks to the same pool and waits for them; once all 4 threads are waiting, nothing runs. Use a separate pool or CompletableFuture composition." },
  ],
  recap: [
    "Deadlock = circular wait on locks; all four Coffman conditions must hold.",
    "Break circular wait with a global lock order (e.g. by id).",
    "Break hold-and-wait with tryLock + timeout + random backoff.",
    "Livelock = busy but stuck; starvation = one thread never progresses.",
    "Detect with thread dumps; databases abort a deadlocked tx — retry it.",
  ],
  mistakes: [
    "Calling other objects' synchronized methods while holding your own lock.",
    "Waiting on futures from inside the same bounded pool.",
    "Fixed (not random) backoff — turns deadlock into livelock.",
  ],
  interview:
    "\"Transfers lock both accounts, so I always acquire them in ascending account-id order — the same rule in SQL with SELECT … FOR UPDATE ordered by id. If the DB still reports a deadlock, the transaction is retried up to 3 times. No external calls happen while locks are held.\"",
  sources: [{ title: "Deadlock — Oracle Java Tutorials", url: "https://docs.oracle.com/javase/tutorial/essential/concurrency/deadlock.html" }, { title: "Starvation and Livelock — Oracle Java Tutorials", url: "https://docs.oracle.com/javase/tutorial/essential/concurrency/starvelive.html" }, { title: "Deadlock, livelock and starvation — Baeldung", url: "https://www.baeldung.com/java-deadlock-livelock" }],
};

/* ───────────── Designing concurrent systems (LLD) ───────────── */

export const LLD_CONCURRENT_DESIGN: VisualLessonDef = {
  id: "lld-java-concurrent-design",
  hook: "Put it all together in an LLD answer.",
  intro: {
    what: "Designing for concurrency in an LLD interview means: identify which operations can happen **at the same time**, find the **shared mutable state** they touch, and pick the simplest safe strategy for each — immutable objects, thread-safe collections, fine-grained locks, queues that serialize work, and database guarantees when there are multiple servers.",
    problem: "Most LLD answers work for one user. The interviewer then asks \"what if two cars arrive at the same time?\" or \"two users book the same seat?\" — and a design with a single global `synchronized` (slow) or none at all (wrong) falls apart. Having a repeatable approach turns this follow-up into a strength.",
    analogy: "Organising a busy airport: most passengers move independently (no coordination), security lanes process one person at a time each (fine-grained locks), boarding uses a queue (serialization), and the runway is reserved through the control tower (single source of truth).",
    useCases: [
      "Parking lot, elevator, BookMyShow, rate limiter, LRU cache, logger, pub-sub — classic LLD rounds.",
      "Real services: booking, inventory, wallets, job schedulers.",
      "Explaining trade-offs: throughput vs simplicity vs consistency.",
    ],
    terms: [
      { term: "Contention", meaning: "Threads competing for the same lock/resource — the enemy of throughput." },
      { term: "Lock granularity", meaning: "How much state one lock protects (global → per object → per field)." },
      { term: "Single-writer principle", meaning: "Only one thread mutates a piece of state; others send it messages." },
      { term: "Producer–consumer", meaning: "Threads hand off work through a BlockingQueue." },
      { term: "Thread confinement", meaning: "State owned by exactly one thread needs no locks." },
      { term: "Source of truth", meaning: "Where correctness is finally enforced — often the database across instances." },
    ],
  },
  scenes: [
    {
      title: "Step 1: list concurrent operations",
      text: "For a parking lot: several entry gates call `park()`, exit gates call `unpark()`, and a display board reads free counts — all at the same time.",
      nodes: [n("g1", "worker", "Entry gate 1", 160, 70), n("g2", "worker", "Entry gate 2", 160, 200), n("ex", "worker", "Exit gate", 160, 330), n("lot", "class", "ParkingLot", 520, 200, { tone: "accent" }), n("disp", "worker", "Display board", 840, 200, { sub: "reads counts" })],
      edges: [e("g1", "lot", { label: "park" }), e("g2", "lot", { label: "park" }), e("ex", "lot", { label: "unpark" }), e("disp", "lot", { dashed: true })],
      flows: [f("g1 lot", "", { at: 0 }), f("g2 lot", "", { at: 0.1 }), f("ex lot", "", { at: 0.2 })],
    },
    {
      title: "Step 2: classify the state",
      text: "Immutable: Vehicle, Ticket, rates → share freely. Shared mutable: free spots per floor and the active-ticket map → protect. Local: everything inside a method → no work needed.",
      nodes: [n("imm", "box", "Immutable", 200, 200, { tone: "ok", rows: ["Vehicle, Ticket", "PricingPolicy"], w: 200 }), n("mut", "box", "Shared + mutable", 480, 200, { tone: "warn", rows: ["free spots per floor", "activeTickets"], w: 210 }), n("loc", "box", "Thread-local", 770, 200, { tone: "dim", rows: ["method variables"], w: 180 })],
    },
    {
      title: "Step 3: fine-grained locks, not a global one",
      text: "A global lock on `ParkingLot` serializes every gate. Lock **per floor** (or per spot type) instead: gates parking on different floors don't block each other. Ticket map → ConcurrentHashMap; ids → AtomicLong.",
      nodes: [n("g", "lock", "ParkingLot lock", 200, 200, { tone: "bad", sub: "all gates wait ✗" }), n("f1", "lock", "Floor 1 lock", 620, 70, { tone: "ok" }), n("f2", "lock", "Floor 2 lock", 620, 200, { tone: "ok" }), n("chm", "box", "ConcurrentHashMap tickets", 620, 330, { tone: "ok", w: 250 })],
      code: "class Floor {\n    private final Deque<Spot> free = new ArrayDeque<>();\n    synchronized Optional<Spot> take()  { return Optional.ofNullable(free.poll()); }\n    synchronized void release(Spot s)   { free.push(s); }\n    synchronized int freeCount()        { return free.size(); }\n}",
    },
    {
      title: "Alternative: single writer + queue",
      text: "Instead of locks, let **one thread own** the state and send it commands through a `BlockingQueue`. No locks at all, strict ordering, easy reasoning — at the cost of a throughput ceiling. This is how elevator controllers, matching engines and Kafka partitions work.",
      nodes: [n("p1", "worker", "Gate 1", 140, 90), n("p2", "worker", "Gate 2", 140, 310), n("q", "queue", "BlockingQueue<Command>", 470, 200, { rows: ["Park(car7)", "Unpark(T-12)"], w: 220 }), n("w", "worker", "Lot owner thread", 820, 200, { tone: "ok", sub: "only writer" })],
      edges: [e("p1", "q"), e("p2", "q"), e("q", "w")],
      flows: [f("p1 q w", "Park", { at: 0 }), f("p2 q w", "Unpark", { at: 0.7 })],
      code: "BlockingQueue<Request> requests = new LinkedBlockingQueue<>();\n// elevator controller thread:\nwhile (running) {\n    Request r = requests.take();    // blocks until a request arrives\n    scheduler.add(r);               // only this thread touches scheduler state\n}",
    },
    {
      title: "Step 4: many instances → the database decides",
      text: "In-JVM locks protect one instance only. When several servers share data, enforce correctness in the shared store: conditional updates, unique constraints, `SELECT … FOR UPDATE`, optimistic `@Version`, or a Redis lock with TTL for short critical sections.",
      nodes: [n("i1", "server", "app 1", 150, 90), n("i2", "server", "app 2", 150, 200), n("i3", "server", "app 3", 150, 310), n("db", "db", "Database", 560, 140, { tone: "ok", sub: "constraints, row locks" }), n("r", "cache", "Redis", 560, 300, { tone: "accent", sub: "SET NX PX lock" })],
      edges: [e("i1", "db"), e("i2", "db"), e("i3", "db"), e("i2", "r", { dashed: true })],
    },
    {
      title: "Step 5: say the trade-offs out loud",
      text: "Close your answer with what you chose and why: coarse locks are simple but limit throughput; fine-grained locks scale but need ordering rules; single-writer queues remove locks but add latency; DB constraints are the final safety net across instances. Mention testing: concurrent stress tests with `CountDownLatch`/`ExecutorService`.",
      nodes: [n("a", "box", "Coarse lock", 160, 200, { rows: ["simple", "low throughput"], w: 170 }), n("b", "box", "Fine-grained", 380, 200, { tone: "ok", rows: ["scales", "needs lock order"], w: 170 }), n("c", "box", "Single writer", 600, 200, { tone: "accent", rows: ["no locks, ordered", "one-thread ceiling"], w: 180 }), n("d", "box", "DB / Redis", 820, 200, { tone: "violet", rows: ["cross-instance", "network cost"], w: 170 })],
      code: "// stress test: 100 threads park at once, lot must never over-assign\nCountDownLatch start = new CountDownLatch(1);\ntry (var pool = Executors.newFixedThreadPool(100)) {\n    for (int i = 0; i < 100; i++) pool.submit(() -> { start.await(); return lot.park(car()); });\n    start.countDown();\n}\nassertEquals(capacity, lot.occupiedCount());",
    },
  ],
  examples: [
    { title: "Parking lot", text: "Lock per floor for spot allocation, ConcurrentHashMap for active tickets, AtomicLong for ticket ids, immutable Ticket/Vehicle; DB unique constraint on (spot_id, active) when multi-instance." },
    { title: "Elevator system", text: "Each elevator is a single-writer thread consuming a BlockingQueue of requests; the dispatcher only enqueues. No shared locks between elevators." },
    { title: "Rate limiter", text: "`ConcurrentHashMap<userId, TokenBucket>` with synchronized `tryConsume()` per bucket (single node); a Redis Lua script for the distributed version." },
    { title: "Logger / pub-sub", text: "Callers enqueue log events or messages to a bounded BlockingQueue; a background writer thread drains it — fast callers, ordered output, back-pressure when full." },
  ],
  recap: [
    "List the operations that run concurrently, then the shared mutable state they touch.",
    "Make most things immutable or confined; protect only what's left.",
    "Prefer fine-grained locks and thread-safe collections over one global lock.",
    "Single-writer + BlockingQueue removes locks for ordered workflows.",
    "Across instances, correctness lives in the database/Redis; state trade-offs and how you'd test.",
  ],
  mistakes: [
    "Marking every method synchronized and calling it done.",
    "Ignoring multi-instance deployments in the concurrency story.",
    "Not mentioning how to test concurrent behaviour.",
  ],
  interview:
    "\"Concurrent callers are the gates and the display. Value objects are immutable; tickets live in a ConcurrentHashMap; each Floor guards its own free-spot deque, so gates on different floors never contend. With multiple instances the spot row is claimed via a conditional UPDATE. I'd verify with a stress test of 100 simultaneous park() calls against a lot of 50.\"",
  sources: [{ title: "High Level Concurrency Objects — Oracle Java Tutorials", url: "https://docs.oracle.com/javase/tutorial/essential/concurrency/", note: "Locks, executors, concurrent collections, atomics." }, { title: "Locks and synchronization — MIT 6.031", url: "https://web.mit.edu/6.031/www/fa20/classes/22-locks/", note: "Designing thread-safe types and lock discipline." }, { title: "Liveness — Oracle Java Tutorials", url: "https://docs.oracle.com/javase/tutorial/essential/concurrency/liveness.html" }],
};

export const LLD_JAVA_3 = [LLD_COMPLETABLE_FUTURE, LLD_CHM, LLD_RACE_CONDITIONS, LLD_DEADLOCKS, LLD_CONCURRENT_DESIGN];
