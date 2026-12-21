import type { LessonPractice } from "../schema.ts";

export const PRACTICE_LLD_JAVA: Record<string, LessonPractice> = {
  "lld-java-generics": {
    tryFirst: {
      prompt: "You need a cache for users (key `Long`), products (key `String`) and sessions (key `UUID`). Without generics you'd write three classes. Write the **signature** of one generic class that serves all three, and its `get` method.",
      hints: ["Two things vary: the key type and the value type.", "What should `get` return when the key is missing?"],
      answer: "`class Cache<K, V> { void put(K key, V value); Optional<V> get(K key); }` — used as `Cache<Long, User>`, `Cache<String, Product>`, `Cache<UUID, Session>`. Returning `Optional<V>` makes 'missing' explicit and type-safe; no casts anywhere.",
    },
    quiz: [
      { q: "Does `List<Integer>` count as a subtype of `List<Number>`?", options: ["Yes — Integer extends Number, so the list types are compatible too", "No — generics are invariant; use `List<? extends Number>`", "Only at runtime, after erasure removes the type arguments", "Only with a cast, which the compiler always allows"], answer: 1, why: "If it were allowed, you could add a Double into a List<Integer> through the List<Number> reference. Wildcards give safe flexibility instead." },
      { q: "You want a method that **adds** Integers into any list that can hold them (`List<Integer>`, `List<Number>`, `List<Object>`). Which parameter type?", options: ["`List<? extends Integer>`", "`List<? super Integer>`", "`List<Integer>`", "`List<?>`"], answer: 1, why: "PECS: the list is a consumer of Integers, so `? super Integer`. `? extends` lists are read-only for adding." },
      { q: "Why can't you write `new T()` inside a generic class?", options: ["T might be abstract, so it may have no usable constructor", "Type erasure: T isn't known at runtime", "It's allowed since Java 17 with the `new T()` syntax", "T must be a primitive, and primitives can't be constructed"], answer: 1, why: "Generic types are erased to their bound (often Object) in bytecode. Pass a `Supplier<T>` or `Class<T>` when you need to create instances." },
      { q: "`<T extends Comparable<T>> T max(List<T> xs)` — what does the bound give you?", options: ["Faster sorting, because the JIT can inline the comparison", "Permission to call `compareTo` on T values", "The ability to pass primitives like `int` directly", "Nothing — the bound is only documentation for readers"], answer: 1, why: "The bound tells the compiler every T has `compareTo`, so the method can compare items; passing a non-comparable type is a compile error." },
    ],
  },

  "lld-java-collections": {
    tryFirst: {
      prompt: "For a **parking lot**, pick a collection for each need and say why: (a) look up an active ticket by id, (b) get *any* free small spot quickly, (c) list floors in order, (d) find the nearest free spot to the entrance.",
      hints: ["Lookup by key → which family?", "'Nearest' means 'smallest distance first'."],
      answer: "(a) `Map<String, Ticket>` (HashMap / ConcurrentHashMap) — O(1) by id. (b) `Deque<Spot>` per size, e.g. `EnumMap<SpotSize, Deque<Spot>>` — O(1) poll/push. (c) `TreeMap<Integer, Floor>` or a `List` in order. (d) `PriorityQueue<Spot>` ordered by distance — O(log n) poll of the nearest.",
    },
    quiz: [
      { q: "You call `list.contains(x)` inside a loop over 100k items. What's the fix?", options: ["Switch to a LinkedList so lookups don't shift elements", "Put the items in a `HashSet` first — contains is ~O(1)", "Sort the list before each lookup so contains is faster", "Copy into an array, since arrays search faster than lists"], answer: 1, why: "`ArrayList.contains` is O(n), making the loop O(n²). A HashSet lookup is about O(1)." },
      { q: "Which collection gives \"the first booking at or after 10:30\" directly?", options: ["HashMap, calling `get` with the value rounded up", "TreeMap via `ceilingKey`/`ceilingEntry`", "ArrayList, scanning from the start each time", "LinkedHashMap, which keeps keys in insertion order"], answer: 1, why: "TreeMap keeps keys sorted and supports navigation queries (floor, ceiling, subMap) in O(log n)." },
      { q: "You put a `Point` in a HashSet, then change its `x` field. `set.contains(point)` now returns false. Why?", options: ["HashSet has a known bug with mutable keys in older JDKs", "The hashCode changed, so it looks in the wrong bucket", "Objects with custom equals can't be stored in sets", "`contains` compares with `==` instead of `equals`"], answer: 1, why: "Mutable keys break hash-based collections. Use immutable keys (records) so equals/hashCode never change." },
      { q: "Easiest way to build an LRU cache in plain Java?", options: ["TreeMap sorted by each key's last-access timestamp", "LinkedHashMap in access order with `removeEldestEntry`", "PriorityQueue ordered by how often each key is used", "Two ArrayLists, one for keys and one for values"], answer: 1, why: "Access order moves read entries to the end; removeEldestEntry evicts the least recently used once size exceeds the limit." },
      { q: "Is `HashMap` safe to share between request threads in a Spring singleton?", options: ["Yes — HashMap's methods are synchronized internally", "No — use ConcurrentHashMap (or don't share mutable state)", "Only if the map field is declared `final`", "Only while the map holds fewer than ~1000 entries"], answer: 1, why: "`final` only fixes the reference. Concurrent writes to a HashMap can lose entries or corrupt it." },
    ],
  },

  "lld-java-immutability": {
    tryFirst: {
      prompt: "Make this class immutable: `class Booking { String id; List<Seat> seats; LocalDateTime at; void addSeat(Seat s) {...} }`. List every change you'd make, including how you'd 'add a seat' afterwards.",
      hints: ["Fields, class, setters… and that List.", "'Changing' an immutable object returns something."],
      answer: "Make the class `final` (or a `record`), fields `private final`, remove setters/`addSeat`, copy the list in the constructor with `List.copyOf(seats)` and expose it unmodifiable. `LocalDateTime` is already immutable. 'Adding' becomes `Booking withSeat(Seat s)` returning a **new** Booking with a new list.",
    },
    quiz: [
      { q: "`private final List<Item> items;` — is the object immutable?", options: ["Yes — the field is `final`, so nothing about it can change", "No, unless the list is an unmodifiable copy", "Yes, as long as the class itself is declared public", "Only after the object has been serialized once"], answer: 1, why: "`final` stops reassigning the reference, not mutating the list. Use `List.copyOf` and never expose a mutable list." },
      { q: "What do Java records give you automatically?", options: ["Setters for each component, generated by the compiler", "Final fields, constructor, accessors, equals/hashCode/toString", "A built-in thread pool so record methods run in parallel", "Deep immutability of everything the fields point to"], answer: 1, why: "Records are shallowly immutable data carriers. If a component is a mutable List, you still need a defensive copy." },
      { q: "Why are immutable objects automatically thread-safe?", options: ["The JVM locks immutable objects automatically on every access", "State can't change after construction, so there's nothing to race on", "They're allocated on each thread's stack, not the shared heap", "The JVM caches them per thread, so each thread has its own copy"], answer: 1, why: "Races need a write. With no writes after (proper) construction, any number of threads can read safely without locks." },
      { q: "`LocalDate d = LocalDate.of(2026, 1, 1); d.plusDays(1);` — what's `d` now?", options: ["2026-01-02, because `plusDays` updates the date", "Still 2026-01-01 — `plusDays` returns a new object", "An exception, because LocalDate is immutable", "null, because the result wasn't assigned"], answer: 1, why: "java.time types are immutable; forgetting to use the returned value is a common bug." },
    ],
  },

  "lld-java-exceptions": {
    tryFirst: {
      prompt: "Design the exceptions for a **parking lot** API. Which failures are possible, would they be checked or unchecked, and which HTTP status should each map to?",
      hints: ["Business rule failures vs infrastructure failures.", "Where would you translate exceptions into HTTP responses?"],
      answer: "Unchecked domain exceptions under `ParkingException extends RuntimeException`: `LotFullException` → 409, `SpotTakenException` → 409, `TicketNotFoundException` → 404, `InvalidVehicleException` → 400. Infrastructure errors (DB down) get wrapped with the cause and map to 500/503. One `@RestControllerAdvice` does the mapping and logs unexpected ones.",
    },
    quiz: [
      { q: "Which is the worst practice?", options: ["Throwing a specific domain exception like `InsufficientFundsException`", "`catch (Exception e) {}` with an empty body", "Wrapping a `SQLException` in your own exception with the cause", "Using try-with-resources so streams close automatically"], answer: 1, why: "Swallowing exceptions hides failures completely; the system continues in a broken state with no log." },
      { q: "`IOException` is…", options: ["Unchecked — callers are free to ignore it", "Checked — the compiler forces you to catch or declare it", "An Error — it signals a problem in the JVM itself", "Deprecated — replaced by UncheckedIOException"], answer: 1, why: "It extends Exception but not RuntimeException, so it's checked." },
      { q: "Why pass the original exception as `cause` when wrapping?", options: ["The compiler refuses to compile a rethrow without the cause", "So the stack trace keeps the root problem for debugging", "Passing the cause makes the new exception unchecked", "It speeds up logging because the old trace is reused"], answer: 1, why: "Without the cause you lose the real reason (e.g. which constraint failed) and debugging becomes guesswork." },
      { q: "With try-with-resources, when is `close()` called?", options: ["Only if no exception occurs in the try block", "Always, even if the body throws", "Only when you call `close()` on it explicitly", "Later, when the object is garbage collected"], answer: 1, why: "Resources are closed automatically in reverse order whether the block completes normally or throws." },
    ],
  },

  "lld-java-multithreading": {
    tryFirst: {
      prompt: "An API endpoint calls 3 services sequentially: 100 ms, 200 ms and 150 ms. How long does it take now? If you ran them on separate threads, roughly how long? What new problem could appear if those threads write into one shared `HashMap` for the result?",
      hints: ["Sequential = sum; parallel ≈ max.", "Shared mutable state + threads = ?"],
      answer: "Sequential ≈ 450 ms; parallel ≈ 200 ms (the slowest call) plus small overhead. Writing into one shared HashMap from several threads is a **race** — entries can be lost or the map corrupted. Use a ConcurrentHashMap, or better, have each thread return its result (Future/CompletableFuture) and combine them on one thread.",
    },
    quiz: [
      { q: "What's the difference between `t.run()` and `t.start()`?", options: ["None — both start a new thread; `run()` is just shorter to type", "`start()` uses a new thread; calling `run()` uses the current one", "`run()` is faster because it skips thread scheduling", "`start()` blocks the caller until the thread has finished"], answer: 1, why: "A very common bug: calling run() gives no concurrency at all." },
      { q: "Which is shared between threads of a process?", options: ["Each thread's local variables, since threads share one stack", "Objects on the heap", "Each thread's call stack and its frames", "Nothing — each thread gets its own copy of every object"], answer: 1, why: "Local variables live on each thread's own stack; heap objects are reachable by any thread with a reference — that's where races happen." },
      { q: "A Spring `@Service` singleton has a field `private User currentUser;` set per request. What happens under load?", options: ["Nothing — each request gets its own copy of the bean", "Concurrent requests overwrite each other's user, leaking data", "Spring detects the field and makes it thread-local", "It only fails in tests, where beans are reused across cases"], answer: 1, why: "Singleton beans are shared by all request threads. Keep per-request data in local variables or request scope." },
      { q: "What are Java 21 virtual threads best for?", options: ["CPU-heavy number crunching like image resizing", "Huge numbers of tasks that mostly wait on I/O", "Replacing every `synchronized` block in old code", "Offloading heavy maths work to the GPU"], answer: 1, why: "They're cheap to block, so thread-per-request scales to many concurrent I/O waits; CPU-bound work is still limited by cores." },
    ],
  },

  "lld-java-synchronization": {
    tryFirst: {
      prompt: "Two entry gates both run: `if (spot.isFree()) { spot.assign(car); }`. Describe the exact interleaving that puts two cars in one spot, then rewrite it safely.",
      hints: ["Both threads can run the `if` before either runs `assign`.", "The check and the act must happen as one step."],
      answer: "Gate 1 checks → free; Gate 2 checks → free; Gate 1 assigns; Gate 2 assigns → two cars. Fix: a single atomic method on the Spot, e.g. `synchronized boolean tryAssign(Car c) { if (vehicle != null) return false; vehicle = c; return true; }` — callers try the next spot when it returns false.",
    },
    quiz: [
      { q: "Is `volatile int count; count++;` thread-safe?", options: ["Yes — volatile makes every operation on it atomic", "No — volatile gives visibility, but `++` is three steps", "Only on 64-bit JVMs, where int writes are atomic", "Only on a machine with a single CPU core"], answer: 1, why: "Use `AtomicInteger.incrementAndGet()` or a lock for compound updates." },
      { q: "`deposit()` and `withdraw()` are synchronized but `getBalance()` is not. Problem?", options: ["None — reads are always safe without a lock", "Readers may see stale or inconsistent values", "Deadlock between the reader and the writer", "A compile error: the field must be locked everywhere"], answer: 1, why: "Synchronization also guarantees visibility; unsynchronized reads have no happens-before relationship with the writes." },
      { q: "What should NOT happen inside a synchronized block?", options: ["Updating a field that the lock protects", "Slow I/O like HTTP calls or DB queries", "Reading a field that the lock protects", "Checking a condition before changing state"], answer: 1, why: "Holding a lock during slow I/O makes every other thread wait and increases deadlock risk; keep critical sections small." },
      { q: "Why synchronize on a `private final Object lock` instead of `this`?", options: ["It's faster, because the JVM optimises private locks", "Outside code can't lock on it and interfere with your locking", "`this` can't be used as the lock in a synchronized block", "Java 21 requires a private lock object for synchronized"], answer: 1, why: "Anyone holding a reference to your object can `synchronized(obj)`; a private lock keeps the locking policy under your control." },
    ],
  },

  "lld-java-locks": {
    tryFirst: {
      prompt: "A config map is read on **every request** (thousands per second) and reloaded **once a minute**. Compare protecting it with `synchronized`, a `ReentrantReadWriteLock`, and simply swapping an immutable map in a `volatile` field. Which would you choose?",
      hints: ["With synchronized, can two readers proceed together?", "What if readers never need a lock at all?"],
      answer: "`synchronized`: correct but readers block each other — wasted throughput. `ReadWriteLock`: readers run in parallel, the writer gets exclusive access — good. **Best and simplest here**: build a new immutable `Map` and assign it to a `volatile` (or `AtomicReference`) field; readers just read the reference with no lock at all.",
    },
    quiz: [
      { q: "Why must `lock.unlock()` be in a finally block?", options: ["Style only — the lock is released when the method returns", "If the code throws, the lock is never released", "Code in `finally` runs faster than normal code after a lock", "The compiler won't accept `lock()` without a `finally`"], answer: 1, why: "Unlike synchronized, explicit locks aren't released automatically." },
      { q: "What does `tryLock(100, ms)` let you do that `synchronized` can't?", options: ["Lock two objects at once without any risk of deadlock", "Give up after a timeout instead of waiting forever", "Lock across several JVMs or servers at once", "Avoid exceptions thrown inside the critical section"], answer: 1, why: "Timed acquisition lets you fail fast or back off, which also helps avoid deadlocks." },
      { q: "Why re-check the condition in a `while` loop around `await()`?", options: ["Style only — an `if` works the same as `while` here", "Spurious wakeups, and the state may have changed again", "A loop keeps the CPU busy so the thread wakes up faster", "`wait()` only compiles when it's inside a loop"], answer: 1, why: "After waking you must confirm the condition still holds; an `if` could proceed on stale assumptions." },
      { q: "Your app runs on 4 instances. Does a `ReentrantLock` per show prevent double booking across instances?", options: ["Yes — ReentrantLock coordinates across all app servers", "No — locks are per JVM; use the DB or a distributed lock", "Only if the lock is created with `fair=true`", "Only if the requests run on virtual threads"], answer: 1, why: "In-JVM locks only coordinate threads in that process." },
    ],
  },

  "lld-java-thread-safety": {
    tryFirst: {
      prompt: "List each field of this singleton and decide how to make it safe: `class RateLimiterService { RateConfig config; Map<String, Bucket> buckets = new HashMap<>(); long totalRequests; }`.",
      hints: ["Is it shared? Is it mutable?", "Order of preference: confine → immutable → thread-safe class → lock."],
      answer: "`config`: make `RateConfig` an immutable record in a `volatile`/`AtomicReference` field (swap on reload). `buckets`: `ConcurrentHashMap` with `computeIfAbsent`, and each `Bucket.tryConsume()` synchronized (tokens + lastRefill change together). `totalRequests`: `LongAdder` (or AtomicLong).",
    },
    quiz: [
      { q: "`if (!map.containsKey(k)) map.put(k, v);` on a ConcurrentHashMap — safe?", options: ["Yes — CHM is thread-safe, so any sequence of calls is too", "No — the two calls aren't atomic together; use `computeIfAbsent`", "Only when the keys are Strings, which are immutable", "Yes, as long as the variable `k` is declared final"], answer: 1, why: "Each call is atomic, the sequence isn't. Compound operations need atomic methods or a lock." },
      { q: "A Spring service with only `private final` injected dependencies and no other fields is…", options: ["Unsafe — singletons shared by threads always race", "Thread-safe — it's stateless", "Safe only when the method is `@Transactional`", "Safe only in tests, where a single thread calls it"], answer: 1, why: "No mutable shared state means nothing to race on; that's the ideal design for singletons." },
      { q: "When do you need a lock even though each field is an Atomic type?", options: ["Never — atomic variables replace locks in every case", "When several fields must change together to keep an invariant", "When you only read the value and never write it", "When the class is a record, since records are immutable"], answer: 1, why: "Two atomics updated separately can be observed in a mixed state between the updates." },
      { q: "What's the risk of `ThreadLocal` in a thread pool?", options: ["None — values are cleared automatically when the request ends", "Values leak to the next task on that thread unless removed", "It's slower than locks, so throughput drops", "It doesn't work with lambdas or streams"], answer: 1, why: "Pool threads are reused; always clear ThreadLocals (e.g. MDC) in a finally block." },
    ],
  },

  "lld-java-executors": {
    tryFirst: {
      prompt: "Your service sends emails in the background. Choose: `newCachedThreadPool()`, `newFixedThreadPool(10)`, or a custom `ThreadPoolExecutor`. What happens to each when 50,000 emails are triggered in a minute and the SMTP server is slow?",
      hints: ["Cached pool: how many threads can it create?", "Fixed pool: where do waiting tasks go, and is that bounded?"],
      answer: "Cached: creates a thread per waiting task → thousands of threads → memory exhaustion. Fixed(10): only 10 threads, but its queue is **unbounded** → 50k tasks pile up in memory. Custom `ThreadPoolExecutor` with bounded queue (e.g. 1,000) and a rejection policy (CallerRuns, or reject + retry later / push to Kafka) gives back-pressure and protects the service.",
    },
    quiz: [
      { q: "What does `future.get()` without a timeout risk?", options: ["Nothing — `get()` returns null if the task is slow", "Blocking the caller forever if the task hangs", "Losing the result if you call `get()` twice", "Running the task a second time on the caller's thread"], answer: 1, why: "Always use `get(timeout, unit)` when the task depends on something external." },
      { q: "An exception thrown inside a task passed to `submit()`…", options: ["Crashes the JVM with an uncaught exception", "Is stored in the Future and surfaces when you call `get()`", "Is printed to stderr and the task is retried once", "Is ignored by design, since executors swallow errors"], answer: 1, why: "If nobody calls get(), the failure is silent — log inside the task or check futures." },
      { q: "Good starting size for a CPU-bound pool?", options: ["1, so tasks never compete for the CPU", "About the number of CPU cores", "1,000, so there is always a free thread", "Unlimited — create one thread per task"], answer: 1, why: "More threads than cores just adds context switching for CPU work. I/O-bound work can use more threads (or virtual threads)." },
      { q: "What does `CallerRunsPolicy` do when the pool is full?", options: ["Drops the task silently and returns", "Runs the task on the submitting thread, slowing it down", "Throws OutOfMemoryError when the queue is full", "Creates more threads beyond the maximum pool size"], answer: 1, why: "It's natural back-pressure: producers can't submit faster than work gets done." },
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
      { q: "`supplyAsync(task)` with no executor runs on…", options: ["A new platform thread for every async call", "ForkJoinPool.commonPool(), shared by the whole JVM", "The caller's thread, so it isn't really async", "Tomcat's request pool, shared with web requests"], answer: 1, why: "Blocking I/O there can starve other work; pass a dedicated executor." },
      { q: "`var a = supplyAsync(x).join(); var b = supplyAsync(y).join();` — parallel?", options: ["Yes — `join` waits for all the tasks at once", "No — each join waits before the next task starts", "Only on machines with several CPU cores", "Only when the tasks run on virtual threads"], answer: 1, why: "Start all futures first, then join; otherwise you've written sequential code with extra steps." },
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
      { q: "Why does ConcurrentHashMap scale better than `Collections.synchronizedMap`?", options: ["It uses far less memory than a synchronized HashMap", "Reads don't lock and writes lock one bin, so keys don't contend", "It keeps keys sorted, so lookups take fewer steps", "It caches values on disk to reduce heap pressure"], answer: 1, why: "synchronizedMap has one lock for everything; CHM's fine-grained locking avoids contention." },
      { q: "Can you put a `null` value in a ConcurrentHashMap?", options: ["Yes — null keys and values work just like in HashMap", "No — null keys and values are rejected", "Only null values are allowed, not null keys", "Only a single null key is allowed"], answer: 1, why: "null would be ambiguous (absent vs mapped to null) in concurrent code, so CHM forbids it." },
      { q: "What should you avoid inside `computeIfAbsent`'s function?", options: ["Creating a new object to use as the value", "Slow calls (DB/HTTP) or modifying the same map", "Reading the key passed into the function", "Returning a value from the function"], answer: 1, why: "The bin is locked while computing; slow work blocks other updates there and touching the same map can deadlock or throw." },
      { q: "During iteration, another thread adds an entry. The CHM iterator…", options: ["Throws ConcurrentModificationException, like HashMap", "No exception; it may or may not show the new entry", "Restarts the iteration from the beginning", "Locks the map until the iteration finishes"], answer: 1, why: "CHM iterators tolerate concurrent changes; size() and iteration are approximations under updates." },
    ],
  },

  "lld-java-race-conditions": {
    tryFirst: {
      prompt: "A flash sale has **1 item left** and 3 app servers. Two users click Buy at the same moment. Write the SQL that guarantees only one succeeds, and say how the app knows who lost.",
      hints: ["Put the check inside the UPDATE itself.", "What does the database return after an UPDATE?"],
      answer: "`UPDATE products SET stock = stock - 1 WHERE id = ? AND stock > 0;` The database row lock makes this atomic. The winner gets **1 row affected**; the loser gets **0** and the app returns 'sold out'. JVM locks wouldn't help because the servers don't share them.",
    },
    quiz: [
      { q: "Which of these is a check-then-act race?", options: ["`counter.incrementAndGet()` on an AtomicInteger", "`if (!usernameTaken(u)) createUser(u);`", "`List.of(1,2,3)` shared across threads", "A read-only query run by many requests"], answer: 1, why: "Two signups can both pass the check before either inserts. Use a unique constraint and handle the duplicate error." },
      { q: "Optimistic locking with `@Version` detects conflicts by…", options: ["Locking the row for the whole request with SELECT FOR UPDATE", "Updating only `WHERE version = ?` and failing when 0 rows match", "Comparing `updatedAt` timestamps in Java before saving", "Wrapping the save method in `synchronized`"], answer: 1, why: "If someone changed the row since you read it, the version differs; JPA throws OptimisticLockException and you retry or report." },
      { q: "Why do race conditions often pass all tests?", options: ["Tests run too fast for the race to happen", "They need rare thread timing that tests rarely produce", "JUnit runs tests in a way that prevents races", "They only happen with Kotlin coroutines, not Java"], answer: 1, why: "You need concurrent stress tests (many threads, a start latch) to make the bad interleaving likely." },
      { q: "A Kafka consumer charges a card, then crashes before committing the offset. What protects against a double charge on redelivery?", options: ["Restarting the consumer faster after a crash", "An idempotency key with a unique constraint", "Adding partitions so each message is read only once", "Disabling retries so a message is never processed twice"], answer: 1, why: "At-least-once delivery means duplicates happen; idempotent writes make them harmless." },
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
      { q: "Two threads keep backing off and retrying at the same moment, forever. This is…", options: ["Deadlock — fix with a global lock order", "Livelock — fix with jittered backoff", "Starvation — fix with a fair lock", "A race condition — fix with synchronized"], answer: 1, why: "They're active but make no progress; randomness breaks the lockstep." },
      { q: "How do you confirm a deadlock in a running JVM?", options: ["Restart it and watch whether it happens again", "Take a thread dump (`jstack`); it reports deadlocks", "Check CPU usage for a thread stuck at 100%", "Read the GC logs for long pauses"], answer: 1, why: "The dump lists the threads, the locks they hold and the locks they wait for." },
      { q: "A task in a 4-thread pool submits subtasks to the same pool and waits for them. All 4 threads do this. What happens?", options: ["It runs fine because the subtasks are small", "Deadlock: no free thread is left to run the subtasks", "The pool grows automatically to fit the subtasks", "The subtasks run on the caller's thread instead"], answer: 1, why: "Use a separate pool for subtasks or compose with CompletableFuture instead of blocking." },
    ],
  },

  "lld-java-concurrent-design": {
    tryFirst: {
      prompt: "In an LLD interview for **BookMyShow**, the interviewer asks: 'Two users select the same seat at the same time — what happens in your design?' Give a 4–5 sentence answer covering in-memory and multi-instance behaviour.",
      hints: ["Seat hold with expiry, then payment, then confirm.", "Where is the final guarantee when there are many servers?"],
      answer: "Selecting a seat creates a **hold** with a TTL (e.g. 10 min). Within one instance the hold is an atomic operation per show (lock per show or CAS on the seat state) so only one user wins. Across instances the guarantee is in the DB: a conditional update `WHERE status='AVAILABLE'` or a unique constraint on (show, seat) for active holds — 0 rows means 'seat just taken'. Payment happens only for a valid hold; expired holds are released by a scheduler. Booking confirmation is idempotent so retries can't double-book.",
    },
    quiz: [
      { q: "First step when making an LLD design concurrent?", options: ["Add `synchronized` to every method, to be safe", "Find which operations run concurrently and what state they share", "Split the system into microservices so nothing is shared", "Switch to virtual threads, which prevent races"], answer: 1, why: "Only shared + mutable state needs protection; everything else can stay simple." },
      { q: "Why lock per floor instead of one global ParkingLot lock?", options: ["It uses less memory than one global lock", "Gates on different floors don't block each other", "Java requires one lock per floor object", "It avoids exceptions when a floor is full"], answer: 1, why: "Finer-grained locks reduce contention; the trade-off is needing clear lock-order rules if you take several." },
      { q: "Single-writer design (one thread owns the state, others send commands through a queue) gives you…", options: ["Unlimited throughput, since there are no locks", "No locks and strict order, but one thread caps throughput", "Automatic persistence of every event to disk", "Safety across multiple app instances at once"], answer: 1, why: "It's how elevator controllers, matching engines and Kafka partitions keep order simply." },
      { q: "How would you prove `park()` never over-assigns spots?", options: ["Manual testing by clicking through the parking flow quickly", "A stress test: start threads together, assert no spot is used twice", "A careful code review by a senior engineer, nothing more", "Ship it to production and watch the error metrics"], answer: 1, why: "Concurrency bugs need concurrent tests that make bad interleavings likely." },
    ],
  },
};
