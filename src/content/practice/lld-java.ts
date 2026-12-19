import type { LessonPractice } from "../schema.ts";

export const PRACTICE_LLD_JAVA: Record<string, LessonPractice> = {
  "lld-java-generics": {
    tryFirst: {
      prompt: "You need a cache for users (key `Long`), products (key `String`) and sessions (key `UUID`). Without generics you'd write three classes. Write the **signature** of one generic class that serves all three, and its `get` method.",
      hints: ["Two things vary: the key type and the value type.", "What should `get` return when the key is missing?"],
      answer: "`class Cache<K, V> { void put(K key, V value); Optional<V> get(K key); }` — used as `Cache<Long, User>`, `Cache<String, Product>`, `Cache<UUID, Session>`. Returning `Optional<V>` makes 'missing' explicit and type-safe; no casts anywhere.",
    },
    quiz: [
      { q: "Does `List<Integer>` count as a subtype of `List<Number>`?", options: ["Yes, because Integer extends Number", "No — generics are invariant; use `List<? extends Number>` to accept both", "Only at runtime", "Only for arrays"], answer: 1, why: "If it were allowed, you could add a Double into a List<Integer> through the List<Number> reference. Wildcards give safe flexibility instead." },
      { q: "You want a method that **adds** Integers into any list that can hold them (`List<Integer>`, `List<Number>`, `List<Object>`). Which parameter type?", options: ["`List<? extends Integer>`", "`List<? super Integer>`", "`List<Integer>`", "`List<?>`"], answer: 1, why: "PECS: the list is a consumer of Integers, so `? super Integer`. `? extends` lists are read-only for adding." },
      { q: "Why can't you write `new T()` inside a generic class?", options: ["T might be abstract", "Type erasure: T isn't known at runtime", "It's allowed since Java 17", "T must be a primitive"], answer: 1, why: "Generic types are erased to their bound (often Object) in bytecode. Pass a `Supplier<T>` or `Class<T>` when you need to create instances." },
      { q: "`<T extends Comparable<T>> T max(List<T> xs)` — what does the bound give you?", options: ["Faster sorting", "Permission to call `compareTo` on T values", "Ability to pass primitives", "Nothing, it's documentation"], answer: 1, why: "The bound tells the compiler every T has `compareTo`, so the method can compare items; passing a non-comparable type is a compile error." },
    ],
  },

  "lld-java-collections": {
    tryFirst: {
      prompt: "For a **parking lot**, pick a collection for each need and say why: (a) look up an active ticket by id, (b) get *any* free small spot quickly, (c) list floors in order, (d) find the nearest free spot to the entrance.",
      hints: ["Lookup by key → which family?", "'Nearest' means 'smallest distance first'."],
      answer: "(a) `Map<String, Ticket>` (HashMap / ConcurrentHashMap) — O(1) by id. (b) `Deque<Spot>` per size, e.g. `EnumMap<SpotSize, Deque<Spot>>` — O(1) poll/push. (c) `TreeMap<Integer, Floor>` or a `List` in order. (d) `PriorityQueue<Spot>` ordered by distance — O(log n) poll of the nearest.",
    },
    quiz: [
      { q: "You call `list.contains(x)` inside a loop over 100k items. What's the fix?", options: ["Use a LinkedList", "Put the items in a `HashSet` first — contains becomes ~O(1)", "Sort the list each time", "Use an array"], answer: 1, why: "`ArrayList.contains` is O(n), making the loop O(n²). A HashSet lookup is about O(1)." },
      { q: "Which collection gives \"the first booking at or after 10:30\" directly?", options: ["HashMap", "TreeMap via `ceilingKey`/`ceilingEntry`", "ArrayList", "LinkedHashMap"], answer: 1, why: "TreeMap keeps keys sorted and supports navigation queries (floor, ceiling, subMap) in O(log n)." },
      { q: "You put a `Point` in a HashSet, then change its `x` field. `set.contains(point)` now returns false. Why?", options: ["HashSet is buggy", "The hashCode changed, so it looks in the wrong bucket", "Points can't be in sets", "contains uses ==" ], answer: 1, why: "Mutable keys break hash-based collections. Use immutable keys (records) so equals/hashCode never change." },
      { q: "Easiest way to build an LRU cache in plain Java?", options: ["TreeMap", "LinkedHashMap with accessOrder=true and `removeEldestEntry` overridden", "PriorityQueue", "Two ArrayLists"], answer: 1, why: "Access order moves read entries to the end; removeEldestEntry evicts the least recently used once size exceeds the limit." },
      { q: "Is `HashMap` safe to share between request threads in a Spring singleton?", options: ["Yes", "No — use ConcurrentHashMap (or don't share mutable state)", "Only if it's final", "Only for reads and writes under 1000 entries"], answer: 1, why: "`final` only fixes the reference. Concurrent writes to a HashMap can lose entries or corrupt it." },
    ],
  },

  "lld-java-immutability": {
    tryFirst: {
      prompt: "Make this class immutable: `class Booking { String id; List<Seat> seats; LocalDateTime at; void addSeat(Seat s) {...} }`. List every change you'd make, including how you'd 'add a seat' afterwards.",
      hints: ["Fields, class, setters… and that List.", "'Changing' an immutable object returns something."],
      answer: "Make the class `final` (or a `record`), fields `private final`, remove setters/`addSeat`, copy the list in the constructor with `List.copyOf(seats)` and expose it unmodifiable. `LocalDateTime` is already immutable. 'Adding' becomes `Booking withSeat(Seat s)` returning a **new** Booking with a new list.",
    },
    quiz: [
      { q: "`private final List<Item> items;` — is the object immutable?", options: ["Yes, the field is final", "Not necessarily — the list itself can still be modified unless it's an unmodifiable copy", "Yes, if the class is public", "Only after serialization"], answer: 1, why: "`final` stops reassigning the reference, not mutating the list. Use `List.copyOf` and never expose a mutable list." },
      { q: "What do Java records give you automatically?", options: ["Setters", "Private final fields, canonical constructor, accessors, equals/hashCode/toString", "Thread pools", "Deep immutability of all field contents"], answer: 1, why: "Records are shallowly immutable data carriers. If a component is a mutable List, you still need a defensive copy." },
      { q: "Why are immutable objects automatically thread-safe?", options: ["The JVM locks them", "Their state can't change after construction, so there's nothing for threads to race on", "They live on the stack", "They're always cached"], answer: 1, why: "Races need a write. With no writes after (proper) construction, any number of threads can read safely without locks." },
      { q: "`LocalDate d = LocalDate.of(2026, 1, 1); d.plusDays(1);` — what's `d` now?", options: ["2026-01-02", "Still 2026-01-01 — plusDays returns a new object you ignored", "Exception", "null"], answer: 1, why: "java.time types are immutable; forgetting to use the returned value is a common bug." },
    ],
  },

  "lld-java-exceptions": {
    tryFirst: {
      prompt: "Design the exceptions for a **parking lot** API. Which failures are possible, would they be checked or unchecked, and which HTTP status should each map to?",
      hints: ["Business rule failures vs infrastructure failures.", "Where would you translate exceptions into HTTP responses?"],
      answer: "Unchecked domain exceptions under `ParkingException extends RuntimeException`: `LotFullException` → 409, `SpotTakenException` → 409, `TicketNotFoundException` → 404, `InvalidVehicleException` → 400. Infrastructure errors (DB down) get wrapped with the cause and map to 500/503. One `@RestControllerAdvice` does the mapping and logs unexpected ones.",
    },
    quiz: [
      { q: "Which is the worst practice?", options: ["Throwing a specific domain exception", "`catch (Exception e) {}` with an empty body", "Wrapping SQLException with a cause", "Using try-with-resources"], answer: 1, why: "Swallowing exceptions hides failures completely; the system continues in a broken state with no log." },
      { q: "`IOException` is…", options: ["Unchecked", "Checked — the compiler forces you to catch or declare it", "An Error", "Deprecated"], answer: 1, why: "It extends Exception but not RuntimeException, so it's checked." },
      { q: "Why pass the original exception as `cause` when wrapping?", options: ["It's required by the compiler", "So the stack trace keeps the root problem for debugging", "To make it unchecked", "To speed up logging"], answer: 1, why: "Without the cause you lose the real reason (e.g. which constraint failed) and debugging becomes guesswork." },
      { q: "With try-with-resources, when is `close()` called?", options: ["Only if no exception occurs", "Always, even if the body throws", "Only if you call it", "At garbage collection"], answer: 1, why: "Resources are closed automatically in reverse order whether the block completes normally or throws." },
    ],
  },

  "lld-java-multithreading": {
    tryFirst: {
      prompt: "An API endpoint calls 3 services sequentially: 100 ms, 200 ms and 150 ms. How long does it take now? If you ran them on separate threads, roughly how long? What new problem could appear if those threads write into one shared `HashMap` for the result?",
      hints: ["Sequential = sum; parallel ≈ max.", "Shared mutable state + threads = ?"],
      answer: "Sequential ≈ 450 ms; parallel ≈ 200 ms (the slowest call) plus small overhead. Writing into one shared HashMap from several threads is a **race** — entries can be lost or the map corrupted. Use a ConcurrentHashMap, or better, have each thread return its result (Future/CompletableFuture) and combine them on one thread.",
    },
    quiz: [
      { q: "What's the difference between `t.run()` and `t.start()`?", options: ["None", "`start()` creates a new thread that runs `run()`; calling `run()` directly runs it on the current thread", "`run()` is faster", "`start()` blocks until done"], answer: 1, why: "A very common bug: calling run() gives no concurrency at all." },
      { q: "Which is shared between threads of a process?", options: ["Each thread's local variables", "Objects on the heap", "Each thread's call stack", "Nothing"], answer: 1, why: "Local variables live on each thread's own stack; heap objects are reachable by any thread with a reference — that's where races happen." },
      { q: "A Spring `@Service` singleton has a field `private User currentUser;` set per request. What happens under load?", options: ["Each request gets its own copy", "Requests on different Tomcat threads overwrite each other's user — data leaks between users", "Spring prevents it", "It only fails in tests"], answer: 1, why: "Singleton beans are shared by all request threads. Keep per-request data in local variables or request scope." },
      { q: "What are Java 21 virtual threads best for?", options: ["CPU-heavy number crunching", "Huge numbers of tasks that mostly wait on I/O (HTTP, DB)", "Replacing synchronized", "GPU work"], answer: 1, why: "They're cheap to block, so thread-per-request scales to many concurrent I/O waits; CPU-bound work is still limited by cores." },
    ],
  },

  "lld-java-synchronization": {
    tryFirst: {
      prompt: "Two entry gates both run: `if (spot.isFree()) { spot.assign(car); }`. Describe the exact interleaving that puts two cars in one spot, then rewrite it safely.",
      hints: ["Both threads can run the `if` before either runs `assign`.", "The check and the act must happen as one step."],
      answer: "Gate 1 checks → free; Gate 2 checks → free; Gate 1 assigns; Gate 2 assigns → two cars. Fix: a single atomic method on the Spot, e.g. `synchronized boolean tryAssign(Car c) { if (vehicle != null) return false; vehicle = c; return true; }` — callers try the next spot when it returns false.",
    },
    quiz: [
      { q: "Is `volatile int count; count++;` thread-safe?", options: ["Yes, volatile makes it atomic", "No — volatile gives visibility only; `++` is read-modify-write", "Only on 64-bit JVMs", "Only with one CPU"], answer: 1, why: "Use `AtomicInteger.incrementAndGet()` or a lock for compound updates." },
      { q: "`deposit()` and `withdraw()` are synchronized but `getBalance()` is not. Problem?", options: ["None", "Readers may see stale or inconsistent values — every access to shared state needs the same lock", "Deadlock", "Compile error"], answer: 1, why: "Synchronization also guarantees visibility; unsynchronized reads have no happens-before relationship with the writes." },
      { q: "What should NOT happen inside a synchronized block?", options: ["Updating a field", "Slow I/O like HTTP calls or DB queries", "Reading a field", "Checking a condition"], answer: 1, why: "Holding a lock during slow I/O makes every other thread wait and increases deadlock risk; keep critical sections small." },
      { q: "Why synchronize on a `private final Object lock` instead of `this`?", options: ["It's faster", "Outside code can't lock on it, so it can't interfere with or deadlock your locking", "`this` can't be locked", "Required by Java 21"], answer: 1, why: "Anyone holding a reference to your object can `synchronized(obj)`; a private lock keeps the locking policy under your control." },
    ],
  },

  "lld-java-locks": {
    tryFirst: {
      prompt: "A config map is read on **every request** (thousands per second) and reloaded **once a minute**. Compare protecting it with `synchronized`, a `ReentrantReadWriteLock`, and simply swapping an immutable map in a `volatile` field. Which would you choose?",
      hints: ["With synchronized, can two readers proceed together?", "What if readers never need a lock at all?"],
      answer: "`synchronized`: correct but readers block each other — wasted throughput. `ReadWriteLock`: readers run in parallel, the writer gets exclusive access — good. **Best and simplest here**: build a new immutable `Map` and assign it to a `volatile` (or `AtomicReference`) field; readers just read the reference with no lock at all.",
    },
    quiz: [
      { q: "Why must `lock.unlock()` be in a finally block?", options: ["Style only", "If the critical section throws, the lock would otherwise never be released and other threads hang forever", "finally is faster", "The compiler requires it"], answer: 1, why: "Unlike synchronized, explicit locks aren't released automatically." },
      { q: "What does `tryLock(100, ms)` let you do that `synchronized` can't?", options: ["Lock two objects at once", "Give up after a timeout instead of waiting forever", "Lock across JVMs", "Avoid exceptions"], answer: 1, why: "Timed acquisition lets you fail fast or back off, which also helps avoid deadlocks." },
      { q: "Why re-check the condition in a `while` loop around `await()`?", options: ["Style", "Spurious wakeups and other threads may change the state before you reacquire the lock", "To use more CPU", "It's required syntax"], answer: 1, why: "After waking you must confirm the condition still holds; an `if` could proceed on stale assumptions." },
      { q: "Your app runs on 4 instances. Does a `ReentrantLock` per show prevent double booking across instances?", options: ["Yes", "No — each JVM has its own lock; use DB constraints/row locks or a distributed lock", "Only with fair=true", "Only with virtual threads"], answer: 1, why: "In-JVM locks only coordinate threads in that process." },
    ],
  },

  "lld-java-thread-safety": {
    tryFirst: {
      prompt: "List each field of this singleton and decide how to make it safe: `class RateLimiterService { RateConfig config; Map<String, Bucket> buckets = new HashMap<>(); long totalRequests; }`.",
      hints: ["Is it shared? Is it mutable?", "Order of preference: confine → immutable → thread-safe class → lock."],
      answer: "`config`: make `RateConfig` an immutable record in a `volatile`/`AtomicReference` field (swap on reload). `buckets`: `ConcurrentHashMap` with `computeIfAbsent`, and each `Bucket.tryConsume()` synchronized (tokens + lastRefill change together). `totalRequests`: `LongAdder` (or AtomicLong).",
    },
    quiz: [
      { q: "`if (!map.containsKey(k)) map.put(k, v);` on a ConcurrentHashMap — safe?", options: ["Yes, CHM is thread-safe", "No — two calls are not atomic together; use `putIfAbsent` or `computeIfAbsent`", "Only for String keys", "Yes if k is final"], answer: 1, why: "Each call is atomic, the sequence isn't. Compound operations need atomic methods or a lock." },
      { q: "A Spring service with only `private final` injected dependencies and no other fields is…", options: ["Unsafe", "Thread-safe — it's stateless", "Safe only with @Transactional", "Safe only in tests"], answer: 1, why: "No mutable shared state means nothing to race on; that's the ideal design for singletons." },
      { q: "When do you need a lock even though each field is an Atomic type?", options: ["Never", "When several fields must change together to keep an invariant", "When reading", "When using records"], answer: 1, why: "Two atomics updated separately can be observed in a mixed state between the updates." },
      { q: "What's the risk of `ThreadLocal` in a thread pool?", options: ["None", "Values leak to the next task on the same thread unless you `remove()` them", "It's slower than locks", "It doesn't work with lambdas"], answer: 1, why: "Pool threads are reused; always clear ThreadLocals (e.g. MDC) in a finally block." },
    ],
  },

  "lld-java-executors": {
    tryFirst: {
      prompt: "Your service sends emails in the background. Choose: `newCachedThreadPool()`, `newFixedThreadPool(10)`, or a custom `ThreadPoolExecutor`. What happens to each when 50,000 emails are triggered in a minute and the SMTP server is slow?",
      hints: ["Cached pool: how many threads can it create?", "Fixed pool: where do waiting tasks go, and is that bounded?"],
      answer: "Cached: creates a thread per waiting task → thousands of threads → memory exhaustion. Fixed(10): only 10 threads, but its queue is **unbounded** → 50k tasks pile up in memory. Custom `ThreadPoolExecutor` with bounded queue (e.g. 1,000) and a rejection policy (CallerRuns, or reject + retry later / push to Kafka) gives back-pressure and protects the service.",
    },
    quiz: [
      { q: "What does `future.get()` without a timeout risk?", options: ["Nothing", "Blocking the caller forever if the task hangs", "Losing the result", "Running the task twice"], answer: 1, why: "Always use `get(timeout, unit)` when the task depends on something external." },
      { q: "An exception thrown inside a task passed to `submit()`…", options: ["Crashes the JVM", "Is stored in the Future and only surfaces when you call `get()`", "Is printed and retried", "Is ignored by design"], answer: 1, why: "If nobody calls get(), the failure is silent — log inside the task or check futures." },
      { q: "Good starting size for a CPU-bound pool?", options: ["1", "About the number of CPU cores", "1,000", "Unlimited"], answer: 1, why: "More threads than cores just adds context switching for CPU work. I/O-bound work can use more threads (or virtual threads)." },
      { q: "What does `CallerRunsPolicy` do when the pool is full?", options: ["Drops the task", "Runs the task on the submitting thread, slowing the producer down", "Throws OutOfMemoryError", "Creates more threads"], answer: 1, why: "It's natural back-pressure: producers can't submit faster than work gets done." },
    ],
  },

  "lld-java-completablefuture": {
    tryFirst: {
      prompt: "A product page needs `price` (80 ms), `stock` (120 ms) and `reviews` (300 ms, sometimes fails). Sketch with CompletableFuture how you'd fetch them in parallel, wait for all, and show the page **without reviews** if they're slow or failing.",
      hints: ["supplyAsync for each, with your own executor.", "Which methods give a fallback on timeout or error?"],
      answer: "`priceF = supplyAsync(() -> price(id), io)`, `stockF = supplyAsync(...)`, `reviewsF = supplyAsync(...).completeOnTimeout(List.of(), 150, MILLISECONDS).exceptionally(e -> List.of())`. Then `allOf(priceF, stockF, reviewsF).thenApply(v -> new Page(priceF.join(), stockF.join(), reviewsF.join()))`. Page time ≈ 150 ms instead of 500 ms.",
    },
    quiz: [
      { q: "The next step itself returns a `CompletableFuture`. Which method do you chain with?", options: ["thenApply", "thenCompose", "thenAccept", "join"], answer: 1, why: "thenCompose flattens the nested future (like flatMap); thenApply would give CompletableFuture<CompletableFuture<T>>." },
      { q: "`supplyAsync(task)` with no executor runs on…", options: ["A new thread every time", "ForkJoinPool.commonPool(), shared by the whole JVM", "The caller's thread", "Tomcat's pool"], answer: 1, why: "Blocking I/O there can starve other work; pass a dedicated executor." },
      { q: "`var a = supplyAsync(x).join(); var b = supplyAsync(y).join();` — parallel?", options: ["Yes", "No — each join waits before the next task starts", "Only on multi-core", "Only with virtual threads"], answer: 1, why: "Start all futures first, then join; otherwise you've written sequential code with extra steps." },
      { q: "Which recovers from a failure with a default value?", options: ["thenRun", "exceptionally", "allOf", "thenCombine"], answer: 1, why: "`exceptionally(ex -> fallback)` (or `handle`) replaces a failed result." },
    ],
  },

  "lld-java-chm": {
    tryFirst: {
      prompt: "You keep a per-user rate-limit counter in a `ConcurrentHashMap<String, Integer>`. Write the line that increments a user's count **atomically**, creating it if missing. Then explain why `map.put(u, map.get(u) + 1)` is wrong.",
      hints: ["There's a CHM method that combines a new value with the old one.", "get and put are separate steps."],
      answer: "`counts.merge(userId, 1, Integer::sum);` (or `compute`). `put(u, get(u) + 1)` is read-modify-write across two calls: two threads read 5 and both write 6, losing an increment (and it throws NPE when missing). For very hot keys, `computeIfAbsent(u, k -> new LongAdder()).increment()`.",
    },
    quiz: [
      { q: "Why does ConcurrentHashMap scale better than `Collections.synchronizedMap`?", options: ["It uses less memory", "Reads don't lock and writes lock only one bin, so threads on different keys run in parallel", "It's sorted", "It caches values on disk"], answer: 1, why: "synchronizedMap has one lock for everything; CHM's fine-grained locking avoids contention." },
      { q: "Can you put a `null` value in a ConcurrentHashMap?", options: ["Yes", "No — null keys and values are rejected", "Only null values", "Only null keys"], answer: 1, why: "null would be ambiguous (absent vs mapped to null) in concurrent code, so CHM forbids it." },
      { q: "What should you avoid inside `computeIfAbsent`'s function?", options: ["Creating an object", "Slow calls (DB/HTTP) or modifying the same map", "Using the key", "Returning a value"], answer: 1, why: "The bin is locked while computing; slow work blocks other updates there and touching the same map can deadlock or throw." },
      { q: "During iteration, another thread adds an entry. The CHM iterator…", options: ["Throws ConcurrentModificationException", "Is weakly consistent: no exception; may or may not show the new entry", "Restarts", "Locks the map"], answer: 1, why: "CHM iterators tolerate concurrent changes; size() and iteration are approximations under updates." },
    ],
  },

  "lld-java-race-conditions": {
    tryFirst: {
      prompt: "A flash sale has **1 item left** and 3 app servers. Two users click Buy at the same moment. Write the SQL that guarantees only one succeeds, and say how the app knows who lost.",
      hints: ["Put the check inside the UPDATE itself.", "What does the database return after an UPDATE?"],
      answer: "`UPDATE products SET stock = stock - 1 WHERE id = ? AND stock > 0;` The database row lock makes this atomic. The winner gets **1 row affected**; the loser gets **0** and the app returns 'sold out'. JVM locks wouldn't help because the servers don't share them.",
    },
    quiz: [
      { q: "Which of these is a check-then-act race?", options: ["`counter.incrementAndGet()`", "`if (!usernameTaken(u)) createUser(u);`", "`List.of(1,2,3)`", "A read-only query"], answer: 1, why: "Two signups can both pass the check before either inserts. Use a unique constraint and handle the duplicate error." },
      { q: "Optimistic locking with `@Version` detects conflicts by…", options: ["Locking the row for the whole request", "Updating only `WHERE version = ?` and failing when 0 rows match", "Comparing timestamps in Java", "Using synchronized"], answer: 1, why: "If someone changed the row since you read it, the version differs; JPA throws OptimisticLockException and you retry or report." },
      { q: "Why do race conditions often pass all tests?", options: ["Tests run too fast", "They depend on rare timing between threads/requests that single-threaded tests never produce", "JUnit prevents them", "They only happen in Kotlin"], answer: 1, why: "You need concurrent stress tests (many threads, a start latch) to make the bad interleaving likely." },
      { q: "A Kafka consumer charges a card, then crashes before committing the offset. What protects against a double charge on redelivery?", options: ["Restarting faster", "An idempotency key with a unique constraint so the second attempt is a no-op", "Using more partitions", "Disabling retries"], answer: 1, why: "At-least-once delivery means duplicates happen; idempotent writes make them harmless." },
    ],
  },

  "lld-java-deadlocks": {
    tryFirst: {
      prompt: "Thread 1 runs `transfer(A, B)` and Thread 2 runs `transfer(B, A)`, each locking `from` then `to`. Explain the deadlock step by step, then give two different fixes.",
      hints: ["What does each thread hold, and what is it waiting for?", "Break the cycle… or stop holding while waiting."],
      answer: "T1 locks A, T2 locks B; T1 waits for B (held by T2), T2 waits for A (held by T1) → cycle, forever. Fix 1: **global lock order** — always lock the lower account id first, so both threads lock A first. Fix 2: **tryLock with timeout** — if the second lock isn't available, release the first, wait a random short time and retry.",
    },
    quiz: [
      { q: "Which condition does consistent lock ordering break?", options: ["Mutual exclusion", "Circular wait", "No preemption", "Hold and wait"], answer: 1, why: "If everyone acquires locks in the same global order, a cycle of waits can't form." },
      { q: "Two threads keep backing off and retrying at the same moment, forever. This is…", options: ["Deadlock", "Livelock — fix with random (jittered) backoff", "Starvation", "A race condition"], answer: 1, why: "They're active but make no progress; randomness breaks the lockstep." },
      { q: "How do you confirm a deadlock in a running JVM?", options: ["Restart it", "Take a thread dump (`jstack`/`jcmd Thread.print`) — it reports Java-level deadlocks", "Check CPU usage", "Read GC logs"], answer: 1, why: "The dump lists the threads, the locks they hold and the locks they wait for." },
      { q: "A task in a 4-thread pool submits subtasks to the same pool and waits for them. All 4 threads do this. What happens?", options: ["It runs fine", "Pool-induced deadlock: no thread is free to run the subtasks", "Pool grows automatically", "Subtasks run on the caller"], answer: 1, why: "Use a separate pool for subtasks or compose with CompletableFuture instead of blocking." },
    ],
  },

  "lld-java-concurrent-design": {
    tryFirst: {
      prompt: "In an LLD interview for **BookMyShow**, the interviewer asks: 'Two users select the same seat at the same time — what happens in your design?' Give a 4–5 sentence answer covering in-memory and multi-instance behaviour.",
      hints: ["Seat hold with expiry, then payment, then confirm.", "Where is the final guarantee when there are many servers?"],
      answer: "Selecting a seat creates a **hold** with a TTL (e.g. 10 min). Within one instance the hold is an atomic operation per show (lock per show or CAS on the seat state) so only one user wins. Across instances the guarantee is in the DB: a conditional update `WHERE status='AVAILABLE'` or a unique constraint on (show, seat) for active holds — 0 rows means 'seat just taken'. Payment happens only for a valid hold; expired holds are released by a scheduler. Booking confirmation is idempotent so retries can't double-book.",
    },
    quiz: [
      { q: "First step when making an LLD design concurrent?", options: ["Add synchronized to every method", "Identify which operations run concurrently and what shared mutable state they touch", "Switch to microservices", "Use virtual threads"], answer: 1, why: "Only shared + mutable state needs protection; everything else can stay simple." },
      { q: "Why lock per floor instead of one global ParkingLot lock?", options: ["It uses less memory", "Gates working on different floors don't block each other — higher throughput", "It's required by Java", "It avoids exceptions"], answer: 1, why: "Finer-grained locks reduce contention; the trade-off is needing clear lock-order rules if you take several." },
      { q: "Single-writer design (one thread owns the state, others send commands through a queue) gives you…", options: ["Unlimited throughput", "No locks and strict ordering, at the cost of a one-thread throughput ceiling", "Automatic persistence", "Multi-instance safety"], answer: 1, why: "It's how elevator controllers, matching engines and Kafka partitions keep order simply." },
      { q: "How would you prove `park()` never over-assigns spots?", options: ["Manual testing", "A stress test: many threads start together (CountDownLatch) and you assert occupied ≤ capacity and no spot used twice", "Code review only", "Run it in production"], answer: 1, why: "Concurrency bugs need concurrent tests that make bad interleavings likely." },
    ],
  },
};
