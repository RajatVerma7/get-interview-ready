import type { VisualLessonDef } from "../schema.ts";
import { e, f, n } from "./helpers.ts";

/* ───────────── Generics ───────────── */

export const LLD_GENERICS: VisualLessonDef = {
  id: "lld-java-generics",
  hook: "Write code once that works safely for many types.",
  intro: {
    what: "**Generics** let a class or method work with a type that's filled in later: `List<Order>`, `Repository<User, Long>`, `Optional<Payment>`. The compiler checks you only put the right type in and gives you the right type out — no casts, no surprises at runtime.",
    problem: "Before generics, a `List` held plain `Object`s. You could add an `Order` and a `String` to the same list, and you only found out when a cast like `(Order) list.get(1)` crashed in production with `ClassCastException`. You also had to write separate `UserCache`, `ProductCache` classes doing identical work.",
    analogy: "A labelled storage box. A box labelled \"Shoes\" only accepts shoes, so whatever you take out is definitely a shoe. The box design is the same for any label — you just stick a different label on it.",
    useCases: [
      "Collections: `List<T>`, `Map<K, V>`, `Set<T>`.",
      "Spring Data: `JpaRepository<User, Long>`, `ResponseEntity<OrderDto>`.",
      "Your own reusable code: `Cache<K, V>`, `Result<T>`, `Page<T>`, event handlers `Handler<E extends Event>`.",
    ],
    terms: [
      { term: "Type parameter", meaning: "The placeholder in `class Box<T>` — T is filled in when you use it." },
      { term: "Type argument", meaning: "The real type you supply: `Box<String>`." },
      { term: "Bounded type", meaning: "`<T extends Comparable<T>>` — T must be (a subtype of) something." },
      { term: "Wildcard ?", meaning: "An unknown type: `List<?>`, `List<? extends Number>`, `List<? super Integer>`." },
      { term: "PECS", meaning: "Producer `extends`, Consumer `super` — the rule for choosing wildcards." },
      { term: "Type erasure", meaning: "Generic types are checked at compile time and erased in bytecode; no runtime cost." },
    ],
  },
  scenes: [
    {
      title: "Without generics: errors appear at runtime",
      text: "A raw `List` accepts anything. The bug (a `String` in a list of orders) compiles fine and only crashes later, far from where it was added.",
      nodes: [n("l", "box", "List (raw)", 260, 200, { tone: "bad", rows: ["Order#1", "\"oops\"", "Order#2"], w: 180 }), n("c", "service", "Billing code", 720, 200, { tone: "bad", sub: "ClassCastException" })],
      edges: [e("l", "c", { tone: "bad" })],
      flows: [f("l c", "(Order) \"oops\"", { dur: 1.6, tone: "bad" })],
      code: "List orders = new ArrayList();\norders.add(new Order(1));\norders.add(\"oops\");                 // compiles!\nOrder o = (Order) orders.get(1);   // 💥 ClassCastException at runtime",
    },
    {
      title: "With generics: the compiler stops the bug",
      text: "`List<Order>` only accepts orders. Adding a String is a **compile error**, and reading needs no cast.",
      nodes: [n("l", "box", "List<Order>", 260, 200, { tone: "ok", rows: ["Order#1", "Order#2"], w: 180 }), n("s", "box", "\"oops\"", 720, 110, { tone: "bad", sub: "rejected by compiler" }), n("c", "service", "Billing code", 720, 300, { tone: "ok", sub: "no casts" })],
      edges: [e("s", "l", { dashed: true, tone: "bad" }), e("l", "c")],
      code: "List<Order> orders = new ArrayList<>();\norders.add(\"oops\");          // ✗ compile error\nOrder o = orders.get(0);     // ✓ no cast",
    },
    {
      title: "Write your own generic class",
      text: "One `Cache<K, V>` class serves users, products and sessions. The type parameters are filled in by whoever uses it.",
      nodes: [n("g", "class", "Cache<K, V>", 480, 80, { tone: "accent", rows: ["put(K, V)", "Optional<V> get(K)"], w: 200 }), n("a", "object", "Cache<Long, User>", 200, 300, { w: 190 }), n("b", "object", "Cache<String, Product>", 480, 300, { w: 220 }), n("c", "object", "Cache<UUID, Session>", 780, 300, { w: 210 })],
      edges: [e("a", "g", { dashed: true }), e("b", "g", { dashed: true }), e("c", "g", { dashed: true })],
      code: "public class Cache<K, V> {\n    private final Map<K, V> data = new ConcurrentHashMap<>();\n    public void put(K key, V value) { data.put(key, value); }\n    public Optional<V> get(K key) { return Optional.ofNullable(data.get(key)); }\n}\nCache<Long, User> users = new Cache<>();",
    },
    {
      title: "Bounded types: require abilities",
      text: "`<T extends Comparable<T>>` means \"any T that can be compared\", so the method can call `compareTo`. Bounds let generic code use methods of the bound type.",
      nodes: [n("m", "class", "max(List<T>)", 480, 90, { tone: "accent", rows: ["<T extends Comparable<T>>"], w: 240 }), n("ok", "box", "List<Integer>", 250, 300, { tone: "ok", sub: "✓ comparable" }), n("bad", "box", "List<Object>", 720, 300, { tone: "bad", sub: "✗ compile error" })],
      edges: [e("ok", "m", { tone: "ok" }), e("bad", "m", { dashed: true, tone: "bad" })],
      code: "static <T extends Comparable<T>> T max(List<T> items) {\n    T best = items.get(0);\n    for (T t : items) if (t.compareTo(best) > 0) best = t;\n    return best;\n}",
    },
    {
      title: "Wildcards and PECS",
      text: "`List<Integer>` is **not** a `List<Number>`. To accept lists of any number type, read from `List<? extends Number>` (a **producer**). To write integers into a list of Integers/Numbers/Objects, use `List<? super Integer>` (a **consumer**). **P**roducer **E**xtends, **C**onsumer **S**uper.",
      nodes: [n("src", "box", "List<? extends Number>", 230, 200, { tone: "ok", sub: "read: producer" }), n("fn", "class", "copy()", 520, 200, { tone: "accent" }), n("dst", "box", "List<? super Integer>", 800, 200, { tone: "violet", sub: "write: consumer" })],
      edges: [e("src", "fn"), e("fn", "dst")],
      flows: [f("src fn dst", "values", { dur: 2, tone: "ok" })],
      code: "double sum(List<? extends Number> nums) {          // works for List<Integer>, List<Double>\n    return nums.stream().mapToDouble(Number::doubleValue).sum();\n}\nvoid fill(List<? super Integer> out) { out.add(42); } // works for List<Number>, List<Object>",
    },
    {
      title: "Type erasure: checked at compile time only",
      text: "After compiling, `List<Order>` and `List<User>` are both just `List` in bytecode. That's why generics cost nothing at runtime — and why you can't do `new T()`, `T.class` or `instanceof List<Order>`.",
      nodes: [n("src", "class", "Source code", 230, 200, { rows: ["List<Order>", "List<User>"], w: 180 }), n("bc", "box", "Bytecode", 720, 200, { tone: "dim", rows: ["List", "List"], w: 160 })],
      edges: [e("src", "bc", { label: "javac erases types" })],
      code: "// not allowed because T is erased:\n// T item = new T();\n// if (list instanceof List<Order>) ...\n// pass a Class<T> or Supplier<T> instead:\n<T> T create(Supplier<T> factory) { return factory.get(); }",
    },
  ],
  examples: [
    { title: "Spring Data repositories", text: "`interface OrderRepository extends JpaRepository<Order, Long>` — two type arguments give you typed `save`, `findById` and `findAll` methods for free." },
    { title: "API response wrapper", text: "One generic envelope for every endpoint:", code: "public record ApiResponse<T>(boolean success, T data, String error) {\n    static <T> ApiResponse<T> ok(T data) { return new ApiResponse<>(true, data, null); }\n}\nApiResponse<OrderDto> r = ApiResponse.ok(dto);" },
    { title: "Event handlers", text: "`interface EventHandler<E extends DomainEvent> { void handle(E event); }` — `OrderPlacedHandler implements EventHandler<OrderPlaced>` gets a typed event without casts." },
    { title: "Collections.sort / Comparator", text: "`Comparator<Order> byTotal = Comparator.comparing(Order::total);` — the generic type makes the method reference type-safe." },
  ],
  recap: [
    "Generics move type errors from runtime to compile time and remove casts.",
    "Write reusable classes/methods with type parameters (`Cache<K, V>`).",
    "Bounds (`T extends X`) let generic code use X's methods.",
    "Wildcards: `? extends` to read (producer), `? super` to write (consumer) — PECS.",
    "Type erasure: no runtime cost, but no `new T()` or generic `instanceof`.",
  ],
  mistakes: [
    "Using raw types (`List` instead of `List<Order>`).",
    "Expecting `List<Integer>` to be assignable to `List<Number>`.",
    "Over-using wildcards in return types — return concrete types, accept wildcards.",
  ],
  interview:
    "\"I'd make the repository generic — `Repository<T, ID>` — and the in-memory cache `Cache<K, V>`, so each entity gets type-safe methods without duplication. Utility methods accept `List<? extends Vehicle>` so they work with lists of any vehicle subtype.\"",
  sources: [{ title: "Generics — dev.java", url: "https://dev.java/learn/generics/", note: "Type inference, wildcards, erasure, restrictions." }, { title: "Type Erasure — Oracle Java Tutorials", url: "https://docs.oracle.com/javase/tutorial/java/generics/erasure.html" }, { title: "Wildcards — dev.java", url: "https://dev.java/learn/generics/wildcards/", note: "Upper/lower bounds and the guidelines for wildcard use." }],
};

/* ───────────── Collections ───────────── */

export const LLD_COLLECTIONS: VisualLessonDef = {
  id: "lld-java-collections",
  hook: "Pick the right container — it decides your performance.",
  intro: {
    what: "The **Java Collections Framework** is the standard set of data containers: **List** (ordered, duplicates allowed), **Set** (no duplicates), **Map** (key → value), **Queue/Deque** (process in order). Each interface has several implementations — `ArrayList`, `HashSet`, `HashMap`, `TreeMap`, `ArrayDeque`, `PriorityQueue` — with very different speed and ordering.",
    problem: "A parking lot needs to find a free spot quickly, keep tickets by id, list floors in order, and process exit requests in arrival order. Using an `ArrayList` for everything means scanning thousands of items for each lookup — slow, and easy to get wrong. Choosing the right collection makes the code both faster and clearer about its intent.",
    analogy: "Containers in a kitchen: a spice rack in a fixed order (List), a jar where every spice appears once (Set), labelled drawers you open by name (Map), and a queue of orders on the counter handled first-come-first-served (Queue).",
    useCases: [
      "Map for lookups by id (tickets, sessions, caches).",
      "Set for uniqueness (visited nodes, unique users, dedupe ids).",
      "Deque/Queue for BFS, task queues, undo stacks; PriorityQueue for schedulers and top-K.",
      "TreeMap for sorted data and range queries (time-based bookings, leaderboards).",
    ],
    terms: [
      { term: "List / ArrayList", meaning: "Ordered by index; fast get(i); add at end is cheap; insert in middle is O(n)." },
      { term: "Set / HashSet", meaning: "No duplicates; contains() is ~O(1) using hashCode/equals." },
      { term: "Map / HashMap", meaning: "Key → value lookup in ~O(1); no ordering guarantee." },
      { term: "TreeMap / TreeSet", meaning: "Kept sorted (red-black tree); O(log n); supports floor/ceiling/range." },
      { term: "LinkedHashMap", meaning: "HashMap that remembers insertion (or access) order — LRU caches." },
      { term: "ArrayDeque / PriorityQueue", meaning: "Fast stack/queue at both ends / always gives the smallest (or largest) item first." },
    ],
  },
  scenes: [
    {
      title: "Four families of collections",
      text: "Choose by the question you'll ask most: \"the i-th item?\" → **List**. \"Is X present?\" → **Set**. \"Value for key K?\" → **Map**. \"Next one to process?\" → **Queue/Deque**.",
      nodes: [n("l", "interface", "List", 160, 110, { rows: ["[A, B, B, C]"], w: 160 }), n("s", "interface", "Set", 160, 300, { rows: ["{A, B, C}"], w: 160 }), n("m", "interface", "Map", 520, 110, { rows: ["T-17 → Ticket", "T-18 → Ticket"], w: 190 }), n("q", "interface", "Queue / Deque", 520, 300, { rows: ["→ [r1, r2, r3] →"], w: 190 }), n("ask", "user", "What will you ask?", 840, 200, { w: 180 })],
      edges: [e("ask", "l", { dashed: true }), e("ask", "s", { dashed: true }), e("ask", "m", { dashed: true }), e("ask", "q", { dashed: true })],
    },
    {
      title: "HashMap: instant lookup by key",
      text: "`HashMap` uses `key.hashCode()` to jump straight to a bucket, then `equals()` to find the entry. Lookup is ~O(1) no matter how many items — versus scanning a list in O(n).",
      nodes: [n("k", "box", "key \"T-17\"", 150, 200, { sub: "hashCode → bucket 3" }), n("b0", "box", "bucket 0", 560, 50, { tone: "dim" }), n("b3", "box", "bucket 3", 560, 200, { tone: "accent", rows: ["T-17 → Ticket ✓"], w: 180 }), n("b7", "box", "bucket 7", 560, 340, { tone: "dim" })],
      edges: [e("k", "b3", { tone: "accent" })],
      flows: [f("k b3", "get(\"T-17\")", { dur: 1.6 })],
      code: "Map<String, Ticket> active = new HashMap<>();\nactive.put(ticket.id(), ticket);\nTicket t = active.get(\"T-17\");   // ~O(1)",
      key: "Keys must have correct, consistent equals() and hashCode() — records do this for you.",
    },
    {
      title: "TreeMap: sorted keys and range queries",
      text: "`TreeMap` keeps keys sorted. Besides get/put in O(log n) it answers questions like \"first slot at or after 10:30\" (`ceilingKey`) or \"all bookings between 2 and 4 pm\" (`subMap`).",
      nodes: [n("t", "box", "TreeMap<LocalTime, Booking>", 480, 200, { tone: "accent", rows: ["09:00 → B1", "10:00 → B2", "11:30 → B3", "14:00 → B4"], w: 280 }), n("q", "user", "ceilingKey(10:30)", 140, 200, { w: 180 })],
      edges: [e("q", "t")],
      flows: [f("q t q", "→ 11:30", { dur: 1.8, tone: "ok" })],
      code: "TreeMap<LocalTime, Booking> slots = new TreeMap<>();\nLocalTime next = slots.ceilingKey(LocalTime.of(10, 30));    // 11:30\nvar afternoon = slots.subMap(LocalTime.of(14, 0), LocalTime.of(16, 0));",
    },
    {
      title: "Deque and PriorityQueue: processing order",
      text: "`ArrayDeque` is the go-to stack and FIFO queue (faster than `Stack`/`LinkedList`). `PriorityQueue` always hands out the most urgent item — perfect for schedulers and nearest-spot search.",
      nodes: [n("dq", "box", "ArrayDeque", 260, 110, { rows: ["offer → [r1, r2, r3] → poll"], w: 260 }), n("pq", "box", "PriorityQueue (by distance)", 260, 300, { tone: "accent", rows: ["peek() → spot 3m away"], w: 260 }), n("w", "worker", "Worker", 760, 200)],
      edges: [e("dq", "w"), e("pq", "w")],
      flows: [f("dq w", "r1 (FIFO)", { at: 0, dur: 1.4 }), f("pq w", "nearest spot", { at: 0.7, dur: 1.4, tone: "ok" })],
      code: "Deque<Request> queue = new ArrayDeque<>();\nqueue.offer(r); Request next = queue.poll();\n\nPriorityQueue<Spot> nearest = new PriorityQueue<>(Comparator.comparingInt(Spot::distance));\nSpot best = nearest.poll();",
    },
    {
      title: "LinkedHashMap: an LRU cache in 6 lines",
      text: "With access order on, `LinkedHashMap` moves an entry to the end every time you read it. Override `removeEldestEntry` and it evicts the least-recently-used item automatically.",
      nodes: [n("m", "box", "LinkedHashMap (accessOrder)", 480, 200, { tone: "accent", rows: ["oldest: A", "B", "C  ← just read"], w: 260 }), n("ev", "box", "evicted", 860, 200, { tone: "bad", rows: ["A"] })],
      edges: [e("m", "ev", { dashed: true, label: "size > 3" })],
      code: "class LruCache<K, V> extends LinkedHashMap<K, V> {\n    private final int max;\n    LruCache(int max) { super(16, 0.75f, true); this.max = max; }   // accessOrder = true\n    @Override protected boolean removeEldestEntry(Map.Entry<K, V> e) { return size() > max; }\n}",
    },
    {
      title: "Program to the interface; know the costs",
      text: "Declare variables as `List`, `Map`, `Set` so you can swap implementations. Remember: none of the general-purpose collections are thread-safe — use `ConcurrentHashMap`, `CopyOnWriteArrayList` or `BlockingQueue` when threads share them. Prefer immutable `List.of()` / `Map.of()` for constants.",
      nodes: [n("a", "box", "ArrayList", 160, 110, { rows: ["get O(1)", "insert mid O(n)"], w: 170 }), n("b", "box", "HashMap", 400, 110, { rows: ["get/put ~O(1)", "no order"], w: 170 }), n("c", "box", "TreeMap", 640, 110, { rows: ["O(log n)", "sorted, ranges"], w: 170 }), n("d", "box", "Not thread-safe!", 400, 300, { tone: "warn", rows: ["use ConcurrentHashMap,", "BlockingQueue, …"], w: 220 })],
    },
  ],
  examples: [
    { title: "Parking lot", text: "`Map<String, Ticket>` active tickets by id · `EnumMap<SpotSize, Deque<Spot>>` free spots per size (O(1) take) · `TreeMap<Integer, Floor>` floors in order." },
    { title: "Elevator scheduler", text: "Two `TreeSet<Integer>` of requested floors (up and down); `ceiling(current)` gives the next stop going up." },
    { title: "Top-K trending hashtags", text: "Count with `HashMap<String, Integer>`, then keep a min-heap `PriorityQueue` of size K — O(n log K)." },
    { title: "Dedupe Kafka events", text: "A bounded `LinkedHashMap`-based LRU of recent event ids (or a `Set` in Redis) drops duplicates on redelivery." },
  ],
  recap: [
    "List = by position, Set = uniqueness, Map = by key, Queue/Deque = processing order.",
    "HashMap/HashSet: ~O(1), needs good equals/hashCode; TreeMap/TreeSet: sorted, O(log n), range queries.",
    "ArrayDeque for stacks/queues; PriorityQueue for 'most urgent first'.",
    "LinkedHashMap with access order makes an LRU cache.",
    "General-purpose collections aren't thread-safe — use java.util.concurrent ones when shared.",
  ],
  mistakes: [
    "Mutable objects as HashMap keys (hashCode changes → entry 'disappears').",
    "Using `List.contains` inside a loop (O(n²)) instead of a Set.",
    "Sharing a HashMap between threads.",
  ],
  interview:
    "\"Free spots are kept per size in an EnumMap of Deques so park() is O(1); active tickets are a Map by ticket id; floor ordering uses a TreeMap. Because park() and unpark() run concurrently from multiple gates, the shared maps are ConcurrentHashMaps and spot allocation is atomic.\"",
  sources: [{ title: "Collections trail — Oracle Java Tutorials", url: "https://docs.oracle.com/javase/tutorial/collections/", note: "Interfaces, implementations, algorithms." }, { title: "Implementations — Oracle Java Tutorials", url: "https://docs.oracle.com/javase/tutorial/collections/implementations/index.html", note: "Which implementation to use when." }],
};

/* ───────────── Immutability ───────────── */

export const LLD_IMMUTABILITY: VisualLessonDef = {
  id: "lld-java-immutability",
  hook: "Objects that can't change can't be corrupted.",
  intro: {
    what: "An **immutable** object's state can never change after it's created. Every \"modification\" returns a new object. In Java you build them with `final` fields, no setters, defensive copies of mutable inputs — or simply a `record`.",
    problem: "A `Money` object is shared between the cart, the invoice and a discount calculator. One of them calls `money.setAmount(0)` to compute something, and the invoice silently changes too. With threads involved it's worse: two threads modify the same object and you get half-updated values. Immutable objects make these bugs impossible.",
    analogy: "A printed receipt. Nobody can change the amount on it; if there's a correction, a new receipt is printed. You can hand copies to anyone without worrying they'll alter yours.",
    useCases: [
      "Value objects: `Money`, `Address`, `DateRange`, `Coordinates`, ids.",
      "Events and messages (Kafka events, DTOs) — they describe something that already happened.",
      "Config and keys of HashMaps/caches; anything shared across threads.",
    ],
    terms: [
      { term: "Immutable", meaning: "State fixed at construction; no method changes it." },
      { term: "final field", meaning: "Can be assigned only once, in the constructor." },
      { term: "Defensive copy", meaning: "Copying a mutable input/output (like a List) so outsiders can't modify internal state." },
      { term: "record", meaning: "Java 16+ compact syntax for immutable data classes with equals/hashCode/toString." },
      { term: "Wither", meaning: "A method returning a modified copy: `withStatus(PAID)`." },
      { term: "Safe publication", meaning: "Properly constructed immutable objects are visible correctly to all threads." },
    ],
  },
  scenes: [
    {
      title: "The danger of shared mutable objects",
      text: "Cart and Invoice hold the **same** `Money` object. The discount code mutates it to compute a value, and the invoice total silently changes too.",
      nodes: [n("cart", "class", "Cart", 180, 100), n("inv", "class", "Invoice", 180, 300), n("m", "object", "Money", 520, 200, { tone: "bad", rows: ["amount = 1999 → 0 ✗"], w: 200 }), n("d", "service", "DiscountCalc", 850, 200, { tone: "bad" })],
      edges: [e("cart", "m"), e("inv", "m"), e("d", "m", { tone: "bad" })],
      flows: [f("d m", "setAmount(0)", { dur: 1.6, tone: "bad" })],
      code: "Money price = cart.total();\ndiscountCalc.apply(price);        // calls price.setAmount(...) inside 😱\ninvoice.total();                  // changed too!",
    },
    {
      title: "Make it immutable",
      text: "All fields `private final`, no setters, class `final` (no sneaky subclasses). Validate in the constructor so invalid objects can't exist.",
      nodes: [n("m", "class", "final class Money", 480, 200, { tone: "ok", rows: ["private final long paise", "private final Currency currency", "no setters"], w: 260 })],
      code: "public final class Money {\n    private final long paise;\n    private final Currency currency;\n\n    public Money(long paise, Currency currency) {\n        if (paise < 0) throw new IllegalArgumentException(\"negative\");\n        this.paise = paise;\n        this.currency = Objects.requireNonNull(currency);\n    }\n    public long paise() { return paise; }\n}",
    },
    {
      title: "\"Changes\" return new objects",
      text: "`plus()` and `minus()` build and return a **new** Money; the original never changes. Everyone holding the old one is unaffected.",
      nodes: [n("a", "object", "₹1,999", 200, 200, { rows: ["unchanged"], w: 150 }), n("b", "object", "₹1,799", 520, 200, { tone: "ok", rows: ["new object"], w: 150 }), n("c", "object", "₹1,999 + GST", 830, 200, { tone: "ok", rows: ["another new object"], w: 190 })],
      edges: [e("a", "b", { label: "minus(₹200)" }), e("a", "c", { label: "plus(gst)" })],
      code: "public Money minus(Money other) {\n    return new Money(paise - other.paise, currency);   // new object\n}",
    },
    {
      title: "Records do it in one line",
      text: "A `record` gives you private final fields, a constructor, accessors, `equals`, `hashCode` and `toString`. Add validation in a compact constructor.",
      nodes: [n("r", "class", "record Money", 480, 200, { tone: "accent", rows: ["(long paise, Currency currency)", "equals / hashCode / toString ✓"], w: 290 })],
      code: "public record Money(long paise, Currency currency) {\n    public Money {                                  // compact constructor\n        if (paise < 0) throw new IllegalArgumentException(\"negative\");\n    }\n    public Money plus(Money o) { return new Money(paise + o.paise, currency); }\n}",
    },
    {
      title: "Beware mutable fields inside",
      text: "`final List<Item> items` only stops reassigning the reference — the list itself can still be changed. Copy it in (`List.copyOf`) and expose only unmodifiable views.",
      nodes: [n("o", "class", "Order", 260, 200, { tone: "warn", rows: ["final List<Item> items"], w: 220 }), n("x", "service", "Caller", 720, 200, { tone: "bad" })],
      edges: [e("x", "o", { tone: "bad" })],
      flows: [f("x o", "order.items().add(hack)", { dur: 1.8, tone: "bad" })],
      code: "public record Order(String id, List<Item> items) {\n    public Order {\n        items = List.copyOf(items);   // defensive, unmodifiable copy\n    }\n}",
    },
    {
      title: "Free thread safety",
      text: "Because nothing can change, immutable objects can be shared by any number of threads with **no locks**. They also make perfect HashMap keys and cache values.",
      nodes: [n("t1", "worker", "Thread 1", 160, 80), n("t2", "worker", "Thread 2", 160, 200), n("t3", "worker", "Thread 3", 160, 320), n("m", "object", "Money ₹1,999", 640, 200, { tone: "ok", sub: "read by all, no locks" })],
      edges: [e("t1", "m"), e("t2", "m"), e("t3", "m")],
      flows: [f("t1 m", "read", { at: 0 }), f("t2 m", "read", { at: 0.2 }), f("t3 m", "read", { at: 0.4 })],
    },
  ],
  examples: [
    { title: "Java's own immutables", text: "`String`, `Integer`, `BigDecimal`, `LocalDate`, `Instant` — every operation like `date.plusDays(1)` returns a new object." },
    { title: "Kafka event payloads", text: "`record OrderPlaced(String orderId, String userId, Money total, Instant at)` — events describe facts that never change, so records fit perfectly." },
    { title: "Configuration", text: "`@ConfigurationProperties` bound to a record gives immutable, thread-safe config injected across the app." },
    { title: "Status changes as new objects", text: "`Order paid = order.withStatus(PAID)` keeps a clean history and is easy to test.", code: "public Order withStatus(Status s) { return new Order(id, items, s); }" },
  ],
  recap: [
    "Immutable = state set once in the constructor; no setters; fields final; class final (or a record).",
    "Operations return new objects instead of changing the existing one.",
    "Defensively copy mutable inputs and outputs (collections, arrays, Dates).",
    "Records are the easiest way to build immutable data types.",
    "Immutable objects are inherently thread-safe and safe as map keys.",
  ],
  mistakes: [
    "Thinking `final List` means the list can't change.",
    "Leaking `this` from the constructor (e.g. registering a listener) before it's fully built.",
    "Making large, frequently-updated aggregates immutable when copying them is expensive — use it for values, not everything.",
  ],
  interview:
    "\"Money, Ticket and Address are immutable records — they're shared across threads and used as map keys, so immutability removes a whole class of bugs. Mutable state is confined to a few entities like Spot, whose changes go through synchronized methods.\"",
  sources: [{ title: "Core Java Concurrency refcard — DZone", url: "https://dzone.com/refcardz/core-java-concurrency", note: "Requirements for immutable objects and why they are thread-safe." }, { title: "Concurrency — Java SE 21 Core Libraries guide", url: "https://docs.oracle.com/en/java/javase/21/core/concurrency.html" }],
};

/* ───────────── Exceptions ───────────── */

export const LLD_EXCEPTIONS: VisualLessonDef = {
  id: "lld-java-exceptions",
  hook: "Fail clearly, recover where you can, never hide errors.",
  intro: {
    what: "An **exception** is Java's way of signalling that something went wrong and normal flow can't continue. It's thrown, travels up the call stack, and is either **caught** where it can be handled or ends the request. Java has **checked** exceptions (must be declared/caught, e.g. `IOException`) and **unchecked** ones (`RuntimeException` and subclasses, e.g. `IllegalArgumentException`).",
    problem: "A payment call fails. If the code returns `null` or `-1`, the next line uses it and fails in a confusing place. If it catches `Exception` and logs nothing, the bug disappears silently and the customer is charged twice. Good exception design makes failures loud, specific, and handled at the right level.",
    analogy: "A fire alarm in a building. When smoke is detected (problem), the alarm goes off (throw) and travels up to whoever is responsible for that floor (catch). If nobody handles it on that floor, it goes to building security (global handler). Disabling the alarm (empty catch) is the worst thing you can do.",
    useCases: [
      "Domain rule violations: `InsufficientFundsException`, `SpotNotAvailableException`.",
      "Spring `@RestControllerAdvice` turning exceptions into proper HTTP error responses.",
      "Closing resources safely with try-with-resources (files, DB connections, streams).",
    ],
    terms: [
      { term: "throw / throws", meaning: "`throw` raises an exception; `throws` declares that a method may raise it." },
      { term: "try / catch / finally", meaning: "Run code, handle specific exceptions, always run cleanup." },
      { term: "Checked exception", meaning: "Compiler forces you to handle or declare it (subclasses of Exception, not RuntimeException)." },
      { term: "Unchecked exception", meaning: "RuntimeException/Error and subclasses; not forced by the compiler." },
      { term: "try-with-resources", meaning: "`try (var r = …)` closes AutoCloseable resources automatically." },
      { term: "Cause / chaining", meaning: "Wrapping a low-level exception inside a higher-level one, keeping the original as `cause`." },
    ],
  },
  scenes: [
    {
      title: "An exception travels up the call stack",
      text: "`Spot.occupy()` finds the spot taken and **throws**. The exception skips the rest of `ParkingLot.park()` and travels up until someone **catches** it — here the controller, which returns a clear error.",
      nodes: [n("c", "gateway", "Controller", 140, 200, { tone: "ok", sub: "catches → 409" }), n("s", "class", "ParkingService", 400, 200), n("pl", "class", "ParkingLot", 640, 200), n("sp", "class", "Spot", 870, 200, { tone: "bad", sub: "throws" })],
      edges: [e("c", "s"), e("s", "pl"), e("pl", "sp")],
      flows: [f("c s pl sp", "park()", { at: 0, dur: 2 }), f("sp pl s c", "SpotTakenException", { at: 2.2, dur: 2, tone: "bad" })],
      code: "void occupy(Vehicle v) {\n    if (vehicle != null) throw new SpotTakenException(id);\n    this.vehicle = v;\n}",
    },
    {
      title: "Checked vs unchecked",
      text: "**Checked** (`IOException`, `SQLException`): the compiler forces callers to handle or declare them — use for recoverable conditions the caller must think about. **Unchecked** (`IllegalArgumentException`, your domain exceptions extending `RuntimeException`): programming errors or rule violations; most modern Spring code uses these.",
      nodes: [n("t", "class", "Throwable", 480, 50), n("ex", "class", "Exception", 300, 180, { tone: "accent", sub: "checked" }), n("err", "class", "Error", 700, 180, { tone: "bad", sub: "don't catch (OOM)" }), n("rt", "class", "RuntimeException", 300, 320, { tone: "violet", sub: "unchecked" }), n("io", "class", "IOException", 620, 320, { tone: "accent", sub: "checked" })],
      edges: [e("ex", "t"), e("err", "t"), e("rt", "ex"), e("io", "ex")],
    },
    {
      title: "Create specific domain exceptions",
      text: "`throw new RuntimeException(\"error\")` tells callers nothing. A specific exception with useful fields lets the handler decide what to do and what HTTP status to return.",
      nodes: [n("base", "class", "ParkingException", 480, 80, { tone: "accent", sub: "extends RuntimeException" }), n("a", "class", "LotFullException", 200, 300), n("b", "class", "SpotTakenException", 480, 300), n("c", "class", "TicketNotFoundException", 790, 300, { w: 220 })],
      edges: [e("a", "base"), e("b", "base"), e("c", "base")],
      code: "public class LotFullException extends ParkingException {\n    public LotFullException(String lotId) { super(\"Lot \" + lotId + \" is full\"); }\n}",
    },
    {
      title: "Wrap low-level errors, keep the cause",
      text: "The repository hits `SQLException`. Don't leak JDBC details upward, but don't lose them either: wrap in a meaningful exception and pass the original as the **cause** so the stack trace keeps the root problem.",
      nodes: [n("db", "db", "JDBC", 820, 200, { tone: "bad", sub: "SQLException" }), n("repo", "class", "TicketRepository", 480, 200, { tone: "warn" }), n("svc", "class", "ParkingService", 160, 200)],
      edges: [e("svc", "repo"), e("repo", "db")],
      flows: [f("db repo", "SQLException", { at: 0, dur: 1.2, tone: "bad" }), f("repo svc", "DataAccessException(cause)", { at: 1.3, dur: 1.6, tone: "warn" })],
      code: "try {\n    jdbc.update(sql, ticket.id());\n} catch (SQLException e) {\n    throw new TicketStoreException(\"saving ticket \" + ticket.id(), e);   // keep cause\n}",
    },
    {
      title: "try-with-resources always cleans up",
      text: "Resources like files, sockets and connections must be closed even when something fails. `try (var r = …)` closes them automatically, in reverse order, even if an exception is thrown.",
      nodes: [n("t", "box", "try (var conn = ds.getConnection())", 480, 120, { tone: "accent", w: 330 }), n("ok", "box", "success", 260, 300, { tone: "ok", sub: "conn.close() ✓" }), n("bad", "box", "exception", 700, 300, { tone: "bad", sub: "conn.close() ✓ still" })],
      edges: [e("t", "ok"), e("t", "bad")],
      code: "try (Connection conn = dataSource.getConnection();\n     PreparedStatement ps = conn.prepareStatement(sql)) {\n    ps.executeUpdate();\n}   // both closed automatically, even on exception",
    },
    {
      title: "Handle at the boundary, once",
      text: "Don't catch-log-rethrow at every layer (you get the same error logged five times). Let domain exceptions bubble up and map them **once** at the edge — in Spring, a `@RestControllerAdvice` turns them into clean HTTP responses.",
      nodes: [n("svc", "class", "Services", 160, 200, { sub: "throw, don't swallow" }), n("adv", "class", "@RestControllerAdvice", 480, 200, { tone: "accent", rows: ["LotFull → 409", "NotFound → 404", "Validation → 400", "other → 500 + log"], w: 230 }), n("cl", "client", "Client", 820, 200)],
      edges: [e("svc", "adv"), e("adv", "cl")],
      flows: [f("svc adv cl", "409 {\"error\":\"LOT_FULL\"}", { dur: 2.4, tone: "warn" })],
      code: "@RestControllerAdvice\nclass ApiErrors {\n    @ExceptionHandler(LotFullException.class)\n    ResponseEntity<ApiError> lotFull(LotFullException e) {\n        return ResponseEntity.status(409).body(new ApiError(\"LOT_FULL\", e.getMessage()));\n    }\n}",
    },
  ],
  examples: [
    { title: "Bank transfer", text: "`withdraw()` throws `InsufficientFundsException` (unchecked, domain rule) → mapped to HTTP 422 with the available balance in the body." },
    { title: "Reading a file upload", text: "`Files.readAllLines(path)` throws checked `IOException`; the importer catches it, records the failed row count, and wraps it in `ImportFailedException` with the cause." },
    { title: "Kafka consumer", text: "Retryable failures (timeouts) are rethrown so the listener retries; non-retryable ones (bad payload) go straight to a dead-letter topic instead of retrying forever." },
    { title: "Anti-pattern to spot in reviews", text: "Swallowing exceptions hides real failures:", code: "try { payment.charge(o); }\ncatch (Exception e) { }          // ✗ silent failure\n\ncatch (PaymentDeclinedException e) {\n    order.markPaymentFailed(e.reason());   // ✓ specific + handled\n}" },
  ],
  recap: [
    "Throw specific exceptions; don't return null or error codes for failures.",
    "Checked = caller must handle (recoverable I/O); unchecked = rule violations and bugs.",
    "Wrap low-level exceptions with context and keep the cause.",
    "Use try-with-resources for anything that must be closed.",
    "Handle and log once at the boundary (e.g. @RestControllerAdvice).",
  ],
  mistakes: [
    "Empty catch blocks or `catch (Exception e)` everywhere.",
    "Logging and rethrowing at every layer.",
    "Using exceptions for normal control flow (e.g. to exit loops).",
    "Catching `Error` (like OutOfMemoryError) and continuing.",
  ],
  interview:
    "\"Domain rule violations are unchecked exceptions in a small hierarchy — LotFullException, SpotTakenException, TicketNotFoundException — thrown from the entities that own the rules. Infrastructure errors are wrapped with context and the cause. A single controller advice maps them to 409/404/400 and logs unexpected ones as 500.\"",
  sources: [{ title: "Exceptions — Oracle Java Tutorials", url: "https://docs.oracle.com/javase/tutorial/essential/exceptions/", note: "try/catch/finally, try-with-resources, throwing." }, { title: "Unchecked Exceptions — The Controversy — Oracle", url: "https://docs.oracle.com/javase/tutorial/essential/exceptions/runtime.html", note: "When to use checked vs unchecked." }],
};

export const LLD_JAVA_1 = [LLD_GENERICS, LLD_COLLECTIONS, LLD_IMMUTABILITY, LLD_EXCEPTIONS];
