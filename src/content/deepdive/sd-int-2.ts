import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   SYSTEM DESIGN — Intermediate problems (part 2): worked solutions
   Food delivery, ride booking, search autocomplete, distributed cache,
   metrics & monitoring.
   ════════════════════════════════════════════════════════════════════ */

const FOOD: DeepDive = {
  id: "sd-food-delivery",
  title: "Worked solution: food delivery platform",
  minutes: 35,
  goal: "Design restaurant discovery, ordering and payment, the order state machine across customer, restaurant and rider, rider assignment using geospatial indexes, live tracking, and ETAs.",
  prereqs: ["Geospatial indexing", "Saga pattern", "WebSockets"],
  sections: [
    {
      heading: "Start here: a three-sided marketplace",
      blocks: [
        { kind: "prose", md: "A food delivery app coordinates **customers**, **restaurants** and **delivery partners (riders)** in real time. Three hard parts: showing *nearby open* restaurants with realistic ETAs, keeping an **order state machine** consistent across all three parties, and **assigning riders** efficiently while tracking them live.\n\n**Analogy.** An air traffic controller for scooters: every order is a flight plan; the controller must pick which pilot flies it, track them on radar, and tell passengers when they'll land.\n\nScale to state: 50M orders/day at peak dinner times (lunch/dinner spikes 3–5× average), ~1M active riders sending GPS every 4–5 s (~200k location updates/s)." },
        { kind: "diagram", caption: "Core services", height: 280, uml: { classes: [
          { name: "DiscoveryService", members: ["restaurants near me", "ETA estimates"] },
          { name: "OrderService", stereotype: "state machine", members: ["PLACED -> ACCEPTED -> PREPARING", "PICKED_UP -> DELIVERED"] },
          { name: "PaymentService", members: ["authorise, capture, refund"] },
          { name: "DispatchService", members: ["match riders to orders"] },
          { name: "LocationService", stereotype: "in-memory geo", members: ["rider positions (H3 cells / Redis GEO)"] },
          { name: "TrackingGateway", members: ["WebSocket/SSE to customers"] },
          { name: "RestaurantApp", members: ["accept, ready"] },
        ], relations: [
          ["OrderService", "PaymentService", "authorise"],
          ["OrderService", "DispatchService", "OrderAccepted"],
          ["DispatchService", "LocationService", "nearby riders"],
          ["LocationService", "TrackingGateway", "position updates"],
          ["RestaurantApp", "OrderService", "status"],
        ] } },
      ],
    },
    {
      heading: "Deep dive 1: the order lifecycle",
      blocks: [
        { kind: "trace", caption: "From checkout to doorstep", steps: [
          "Customer places order (Idempotency-Key). Payment is authorised (not captured). Order = PLACED; restaurant app notified (push + persistent connection).",
          "Restaurant accepts within a timeout (e.g. 3 min) → ACCEPTED with prep time estimate; rejects or times out → order cancelled, authorisation voided, customer notified.",
          "Dispatch starts matching a rider so arrival ≈ food-ready time (not too early: riders waiting; not too late: cold food).",
          "Rider accepts → ASSIGNED; arrives, picks up → PICKED_UP; payment captured (or at delivery).",
          "DELIVERED with proof (OTP/photo). Rider payout and restaurant settlement events go to ledger services.",
          "Every transition is a guarded update (WHERE status = expected) emitting an outbox event; all parties' apps subscribe to order updates.",
        ] },
        { kind: "prose", md: "**Failure handling**: rider cancels → re-dispatch with priority; restaurant runs out of an item → partial refund flow; app offline → state is server-side, apps resync on reconnect. A **timeout scheduler** (delayed jobs) drives transitions that depend on time (restaurant didn't respond, rider not moving)." },
      ],
    },
    {
      heading: "Deep dive 2: dispatch, tracking and ETAs",
      blocks: [
        { kind: "prose", md: "**Rider locations**: riders' apps send GPS every ~4 s to the location service, which keeps the latest position in memory partitioned by city (Redis GEO or an H3-cell index) with a TTL, and streams updates to Kafka for history/analytics.\n\n**Matching**: for an order, find available riders within radius R of the restaurant (cell + neighbours), compute road-network ETAs (routing service), and score by ETA to restaurant, alignment with food-ready time, rider's current load (batching two orders from the same area), fairness and acceptance likelihood. At high volume, solve matching in **batches** every few seconds per zone (assignment problem) rather than greedily per order. Offer to the best rider with a short accept timeout; fall back to the next.\n\n**Live tracking**: the customer's app subscribes (WebSocket/SSE) to their order; the tracking gateway pushes the assigned rider's position every few seconds (throttled), not all riders.\n\n**ETAs**: ML model using prep-time history per restaurant and time of day, rider travel time from routing with live traffic, and pickup/drop-off overheads; continuously updated and shown as a range.\n\n**Discovery**: restaurants indexed geospatially (Elasticsearch geo or PostGIS) with delivery polygons; filter by open hours and rider availability in the area (surge/disable when no riders); cache results per geo cell for 30–60 s." },
        { kind: "callout", tone: "success", title: "Trade-offs to mention", md: "Greedy per-order assignment (simple, fast) vs batched optimisation (better global efficiency); capture payment at order vs delivery; polling vs push for tracking." },
      ],
    },
  ],
  outcomes: { explain: ["Order state machine across three parties", "Rider location indexing and matching", "Live tracking push"], implement: ["Guarded transitions with outbox", "Geo cell lookup for riders"], gaps: ["Pricing and surge models"] },
  exercises: [
    { level: "Design", prompt: "When should a rider be assigned?", solution: "So that rider arrival at the restaurant matches the predicted food-ready time; start matching after the restaurant accepts (with prep estimate), dispatching earlier for distant riders and later for close ones, re-optimising if prep time changes." },
    { level: "Design", prompt: "How do you store 1M riders' live locations?", solution: "In memory partitioned by city/zone (Redis GEO per city or an H3-cell map), overwriting the latest position with TTL; updates batched; history streamed to Kafka and a time-series store asynchronously." },
    { level: "Debug", prompt: "Customers report orders stuck in PLACED for 20 minutes. What failed and how do you prevent it?", solution: "Restaurant acceptance notifications or timeouts didn't fire (app offline, delayed job lost). Use durable timeout scheduling (delayed queue/workflow engine), escalate to phone/call centre, auto-cancel with refund after the timeout, and alert on PLACED age." },
  ],
  interview: [
    { q: "How do you find nearby available riders?", a: "Index latest rider positions by geo cell (geohash/H3/Redis GEO) per city, query the restaurant's cell plus neighbours, filter by availability, rank by road ETA and other factors.", bar: "Mentions routing ETAs, not just straight-line distance." },
    { q: "How do you keep all three apps in sync with order status?", a: "A single server-side state machine with guarded transitions and events; apps receive updates via push/persistent connections and resync state on reconnect." },
    { q: "How would you handle dinner-time peaks?", a: "Autoscale stateless services, partition by city, pre-warm, batch dispatch, degrade non-critical features, and adjust delivery radius/fees when rider supply is low." },
  ],
  references: [
    { title: "Uber H3 documentation", url: "https://h3geo.org/docs/" },
    { title: "DoorDash Engineering blog", url: "https://careersatdoordash.com/engineering-blog/" },
  ],
};

const RIDE: DeepDive = {
  id: "sd-ride-booking",
  title: "Worked solution: ride booking (Uber-style)",
  minutes: 35,
  goal: "Design rider requests, driver location ingestion and geospatial matching, trip state management, surge pricing by area, payments, and resilience for a city-partitioned real-time system.",
  prereqs: ["Geospatial indexing", "Food delivery design"],
  sections: [
    {
      heading: "Start here: matching moving supply with demand",
      blocks: [
        { kind: "prose", md: "Ride booking is a real-time matching problem: drivers move constantly, riders request at random, and a match must happen within seconds. The challenges: ingesting **hundreds of thousands of location updates per second**, finding nearby drivers fast, making sure **one driver gets one trip** (no double dispatch), and pricing by supply/demand per area.\n\n**Analogy.** A taxi stand dispatcher with a giant live map: they see every free taxi's dot, pick the closest one for a caller, and radio them. If many callers and few taxis are in one neighbourhood, the fare goes up to attract taxis there.\n\nScale: 5M drivers online at peak sending GPS every 4 s → 1.25M updates/s globally; 20M trips/day; match within ~5 s." },
      ],
    },
    {
      heading: "Location and matching",
      blocks: [
        { kind: "trace", caption: "Requesting a ride", steps: [
          "Driver apps send location + status every 4 s → location ingestion (UDP-friendly/HTTP2 gateways) → in-memory geo index sharded by city and H3 cell (driverId → cell, cell → drivers). Updates also go to Kafka for history and ETA models.",
          "Rider requests a ride: pickup, destination, product (Go, XL). Pricing service quotes a fare using distance/time estimates and the current surge multiplier for the pickup's H3 cell.",
          "Dispatch queries drivers in the pickup cell and neighbouring rings, filters by status AVAILABLE and product, ranks by road ETA (routing service), acceptance rate and other signals.",
          "Dispatch offers the trip to the top driver: atomically set driver status AVAILABLE → OFFERED (conditional update/lock with TTL) so no other request can offer them simultaneously.",
          "Driver accepts within ~10 s → trip ASSIGNED; declines/timeouts → release and offer to the next candidate.",
          "Trip states: ASSIGNED → ARRIVED → IN_PROGRESS → COMPLETED (or CANCELLED with fees). Each transition guarded and emitted as an event.",
        ] },
        { kind: "prose", md: "**Avoiding double dispatch**: driver state lives in one authoritative place per city shard; offers use compare-and-set with expiry. **Batching**: in dense cities, collect requests for 1–2 s and solve a matching problem per zone for better global ETAs.\n\n**City partitioning**: dispatch, location and pricing are partitioned by city/region (Uber's approach with ring-pop consistent hashing). A city's shard failing affects only that city; trips in progress are persisted so they survive." },
      ],
    },
    {
      heading: "Pricing, payments and reliability",
      blocks: [
        { kind: "prose", md: "**Surge pricing**: every ~1 minute per H3 cell, compute demand (requests, app opens) vs supply (available drivers) with smoothing across neighbouring cells; multiplier stored in a cache and applied to quotes; the quote is locked for the rider for a few minutes (quote id) to avoid price changes at booking.\n\n**Payments**: pre-authorise at request time, capture final fare after completion (time + distance from the GPS trace, tolls), with idempotency keys; driver earnings written to a ledger; payouts batched.\n\n**Trip tracking**: rider app subscribes to the trip channel and receives the driver's location every few seconds; ETA updates from routing with live traffic.\n\n**Reliability**:\n- Location index is soft state rebuilt from incoming updates within seconds after a failure.\n- Trips persisted durably (Cassandra/sharded SQL) with state machine; apps cache state and resync.\n- Datacenter failover: replicate trip state across regions; Uber famously stored a trip 'backup' on the driver's phone for recovery.\n- Graceful degradation: if ETAs or surge services fail, fall back to straight-line estimates and default multipliers." },
        { kind: "callout", tone: "info", title: "Numbers sanity check", md: "1.25M updates/s × ~100 bytes ≈ 125 MB/s of ingestion: memory-resident, partitioned by city, and never synchronously written to a disk database per update." },
      ],
    },
  ],
  outcomes: { explain: ["High-rate location ingestion", "Geo matching with atomic driver offers", "Surge pricing by cell", "City partitioning"], implement: ["Conditional driver state transitions", "H3-based supply/demand aggregation"], gaps: ["Routing engines and ETA ML"] },
  exercises: [
    { level: "Design", prompt: "How do you ensure a driver isn't offered two trips at once?", solution: "Keep driver state in an authoritative per-city store and transition AVAILABLE → OFFERED with a compare-and-set that includes an expiry; only one dispatch can win; release on decline/timeout." },
    { level: "Design", prompt: "How is surge computed?", solution: "Periodically per H3 cell, compute demand (requests/app opens) and supply (available drivers), apply a smoothed function to get a multiplier, blend with neighbours, cap it, cache it, and lock quotes for riders for a short period." },
    { level: "Understand", prompt: "Why partition by city?", solution: "Matching is local, so partitioning by city keeps data and computation close, limits blast radius of failures, and lets each shard scale with its own demand." },
  ],
  interview: [
    { q: "How do you design the driver location service?", a: "Drivers push GPS every few seconds to stateless ingestion, which updates an in-memory geo index (H3/geohash cells) partitioned by city with TTLs, and streams to Kafka for history; queries look up cells around the pickup.", bar: "Keeps per-update writes off disk databases." },
    { q: "How does the matching flow work?", a: "Find candidates in nearby cells, rank by road ETA and other factors, offer to the best with an atomic state change and timeout, then confirm or move to the next." },
    { q: "How do you recover in-progress trips after a datacenter failure?", a: "Trip state is persisted and replicated; apps hold the current trip state and resync; location soft state rebuilds quickly from new updates." },
  ],
  references: [
    { title: "Uber Engineering: H3: Uber's hexagonal hierarchical spatial index", url: "https://www.uber.com/blog/h3/" },
    { title: "Uber Engineering blog", url: "https://www.uber.com/blog/engineering/" },
  ],
};

const AUTOCOMPLETE: DeepDive = {
  id: "sd-search-autocomplete",
  title: "Worked solution: search autocomplete",
  minutes: 30,
  goal: "Design typeahead suggestions with sub-100 ms latency: offline aggregation of query logs, a prefix trie with precomputed top-k per node, serving and caching, personalisation, and freshness for trending queries.",
  prereqs: ["Search engine internals", "Caching strategies"],
  sections: [
    {
      heading: "Start here: suggestions on every keystroke",
      blocks: [
        { kind: "prose", md: "As you type 'ipho', the box suggests 'iphone 16', 'iphone 16 pro case'. That means a request on (nearly) every keystroke, from hundreds of millions of users, each answered in well under 100 ms. The trick is **precomputation**: don't search at request time; look up a ready-made answer for each prefix.\n\n**Analogy.** A dictionary with thumb tabs: you don't read every word starting with 'ph'; you jump straight to the tab and the most common words are listed right there.\n\nScale: 10B searches/day, ~5 keystroke requests each → ~500k requests/s peak. Suggestions can be minutes to hours stale, except trending topics." },
      ],
    },
    {
      heading: "Data pipeline and the trie",
      blocks: [
        { kind: "trace", caption: "Building suggestions", steps: [
          "Search logs stream to Kafka; a batch/stream job aggregates query frequencies over a time window with decay (recent searches weigh more), filtering spam, PII and blocked terms.",
          "Build a trie: each node is a prefix; each node stores the precomputed top-k (e.g. 10) completions with scores.",
          "Serialize the trie (or a prefix → top-k key-value table) and distribute it to serving nodes; shard by prefix range or replicate fully if it fits in memory.",
          "Serving: GET /suggest?q=ipho → lookup node 'ipho' → return its top-k in O(prefix length). No traversal of subtrees at query time.",
          "Trending: a streaming job (e.g. Flink with 5-minute windows) detects spikes and injects fresh terms into an overlay that's merged with the base trie results.",
        ] },
        { kind: "code", caption: "Simplified prefix → top-k table", code: `// Instead of a pointer-based trie, many systems store prefix -> topK in a KV store
"i"       -> ["instagram", "iphone 16", "ipl score", ...]
"ip"      -> ["iphone 16", "ipl score", "ip address", ...]
"iph"     -> ["iphone 16", "iphone 16 pro", "iphone 15", ...]
"ipho"    -> ["iphone 16", "iphone 16 pro", "iphone 16 pro case", ...]

// Size control: only prefixes up to ~20 chars, only queries above a frequency threshold,
// top-k of 10; long-tail prefixes fall back to their parent prefix result.` },
      ],
    },
    {
      heading: "Serving, caching and quality",
      blocks: [
        { kind: "prose", md: "- **Client-side**: debounce (send after ~100–150 ms pause), cancel in-flight requests when the user types more, cache results per prefix in the browser, and prefetch next likely prefixes.\n- **Edge/CDN caching**: popular prefixes are identical for everyone in a locale, so cache responses at the CDN for a few minutes (key = locale + prefix).\n- **Servers**: in-memory tries per locale; shard by first characters if too large; replicate for throughput.\n- **Personalisation**: blend global suggestions with the user's recent searches and context (location, language) at request time; small per-user lists in a fast KV store.\n- **Ranking signals**: frequency with time decay, click-through on suggestions, freshness, locale; filter offensive and legally removed terms (a blocklist applied at build and serve time).\n- **Typos**: fuzzy matching (edit distance on short prefixes) or query rewriting, but keep the fast exact-prefix path primary.\n- **Updates**: rebuild hourly/daily with blue/green swap of trie snapshots; trending overlay updates every few minutes." },
        { kind: "callout", tone: "info", title: "Why not just query Elasticsearch?", md: "Completion suggesters exist and work for smaller scale, but at 500k req/s with p99 < 50 ms, precomputed top-k lookups in memory (and CDN caching) are much cheaper and more predictable." },
      ],
    },
  ],
  outcomes: { explain: ["Precomputed top-k per prefix", "Offline aggregation with decay", "Trending overlay", "Client and edge caching"], implement: ["Prefix → top-k table", "Debounce and cancel on the client"], gaps: ["Full search ranking"] },
  exercises: [
    { level: "Design", prompt: "Why store top-k at every trie node?", solution: "So a query is answered by a single node lookup in O(prefix length), instead of traversing the subtree and sorting at request time, which would be too slow at high QPS." },
    { level: "Design", prompt: "How do you surface a breaking news term within minutes?", solution: "A streaming job detects frequency spikes over short windows and writes them to a trending overlay store; serving merges overlay results with the base trie for matching prefixes; the base rebuild later absorbs them." },
    { level: "Optimize", prompt: "Autocomplete traffic is too high for the backend. What do you do?", solution: "Client debounce and caching, CDN caching per locale+prefix, minimum prefix length, prefetching, and returning results for parent prefixes for rare long prefixes." },
  ],
  interview: [
    { q: "How would you design typeahead?", a: "Aggregate query logs offline with time decay into a trie or prefix→top-k table, serve lookups from memory per locale with CDN and client caching, add a trending overlay and light personalisation.", bar: "Precomputes rather than searching at request time." },
    { q: "How do you keep it fresh?", a: "Periodic rebuilds with snapshot swaps for the base, plus a streaming trending layer updated every few minutes." },
    { q: "How do you prevent bad suggestions?", a: "Filter at build and serve time with blocklists and classifiers for offensive, spam or legally removed terms, and use quality signals like click-through." },
  ],
  references: [
    { title: "Elasticsearch docs: Suggesters (incl. completion suggester)", url: "https://www.elastic.co/docs/reference/elasticsearch/rest-apis/search-suggesters" },
    { title: "Wikipedia: Trie", url: "https://en.wikipedia.org/wiki/Trie" },
  ],
};

const DIST_CACHE: DeepDive = {
  id: "sd-distributed-cache",
  title: "Worked solution: distributed cache (Memcached/Redis-like)",
  minutes: 32,
  goal: "Design an in-memory distributed cache: consistent hashing with virtual nodes, eviction (LRU/LFU), replication and failover, client vs proxy routing, hot keys, and consistency with the database.",
  prereqs: ["Consistent hashing", "Cache invalidation", "Redis cluster"],
  sections: [
    {
      heading: "Start here: memory, spread over many machines",
      blocks: [
        { kind: "prose", md: "A distributed cache stores key → value pairs in RAM across many nodes so reads take ~1 ms instead of 10–50 ms from a database. Design questions: **which node owns a key**, **what to evict** when memory is full, **what happens when a node dies**, and **how stale** cached data may be.\n\n**Analogy.** A library's popular books kept on carts near the entrance (cache) across several desks. A rule tells you which desk holds which book; if a desk closes, its books are re-shelved at neighbouring desks." },
      ],
    },
    {
      heading: "Partitioning, eviction and replication",
      blocks: [
        { kind: "prose", md: "**Partitioning with consistent hashing**: place nodes on a hash ring with many **virtual nodes** each (e.g. 100–200) for even distribution; a key goes to the first node clockwise. Adding/removing a node moves only ~1/N of keys (vs `hash % N`, which remaps almost everything and causes a miss storm). Redis Cluster uses 16,384 fixed **hash slots** assigned to nodes instead, which is easier to rebalance explicitly.\n\n**Routing**: smart clients (know the ring/slot map, route directly: lowest latency) or a proxy layer (twemproxy, Envoy, mcrouter: simpler clients, one more hop).\n\n**Node internals**: a hash table plus an eviction structure. **LRU** via a doubly linked list (move to head on access, evict tail) or approximated LRU via sampling (Redis); **LFU** for skewed workloads; TTL expiry lazily on access plus active sampling. Memory allocation with slab classes (Memcached) to limit fragmentation.\n\n**Replication**: each partition has a primary and 1–2 replicas in other zones; asynchronous replication (a cache can tolerate losing a few writes); failover promotes a replica via a coordinator or gossip-based failure detection with quorum." },
        { kind: "code", caption: "Consistent hashing with virtual nodes", code: `class Ring {
  private final TreeMap<Long, String> ring = new TreeMap<>();
  void addNode(String node) {
    for (int v = 0; v < 160; v++) ring.put(hash(node + "#" + v), node);
  }
  void removeNode(String node) {
    for (int v = 0; v < 160; v++) ring.remove(hash(node + "#" + v));
  }
  String nodeFor(String key) {
    var e = ring.ceilingEntry(hash(key));
    return (e != null ? e : ring.firstEntry()).getValue();   // wrap around
  }
  private long hash(String s) { return Hashing.murmur3_128().hashString(s, UTF_8).asLong(); }
}` },
      ],
    },
    {
      heading: "Hot keys, consistency and operations",
      blocks: [
        { kind: "prose", md: "- **Hot keys** (one product on a sale day): replicate the key to several nodes with suffixes (`key#1..#8`) and read a random one; add a small in-process L1 cache with short TTL; request coalescing so concurrent misses trigger one DB load.\n- **Stampede protection**: single-flight locks or 'stale-while-revalidate' (serve stale while one request refreshes), TTL jitter to avoid synchronized expiry.\n- **Consistency with the DB**: cache-aside with delete-on-write (delete after DB commit, possibly delayed double delete), TTLs as a safety net, versioned values to reject stale writes; or CDC-driven invalidation.\n- **Cold start / node replacement**: warm from a replica, or accept a temporary miss spike with DB protection (rate limits).\n- **Observability**: hit ratio per key prefix, evictions, memory, latency p99, hot key detection (sampling).\n- **Security & multi-tenancy**: namespaces per service, quotas, auth, TLS." },
        { kind: "callout", tone: "info", title: "Memcached vs Redis framing", md: "Memcached: simple, multi-threaded, pure cache, client-side sharding. Redis: rich data types, persistence, replication and clustering built in. Your design can borrow from both." },
      ],
    },
  ],
  outcomes: { explain: ["Consistent hashing vs modulo", "Eviction policies", "Replication and failover", "Hot keys and stampedes"], implement: ["Ring with virtual nodes", "Key replication for hot keys"], gaps: ["Persistence-heavy KV store: key-value store design"] },
  exercises: [
    { level: "Understand", prompt: "Why are virtual nodes needed in consistent hashing?", solution: "With few physical nodes, their positions on the ring split it unevenly, overloading some nodes; many virtual positions per node smooth the distribution and spread the load of a failed node across many others." },
    { level: "Design", prompt: "One key receives 500k reads/s. How do you serve it?", solution: "Replicate it across multiple nodes with suffixed keys and read randomly, add an in-process L1 cache with a short TTL, and coalesce misses; push static values to a CDN if applicable." },
    { level: "Design", prompt: "How do you add 10 nodes to a 50-node cluster without a miss storm?", solution: "With consistent hashing or hash slots only ~1/6 of keys move; migrate slots gradually (copying keys before switching ownership) or add nodes in steps during low traffic, keeping the database protected with rate limits." },
  ],
  interview: [
    { q: "How do you distribute keys across cache nodes?", a: "Consistent hashing with virtual nodes (or fixed hash slots), routed by smart clients or a proxy, so membership changes move only a small fraction of keys.", bar: "Contrasts with hash mod N." },
    { q: "How do you implement LRU in O(1)?", a: "A hash map from key to node in a doubly linked list; on access move the node to the head; on eviction remove the tail." },
    { q: "What happens when a cache node fails?", a: "Its keys miss until a replica is promoted or keys rehash to other nodes; protect the database from the miss spike with request coalescing and rate limits." },
  ],
  references: [
    { title: "Facebook: Scaling Memcache at Facebook (NSDI '13)", url: "https://www.usenix.org/system/files/conference/nsdi13/nsdi13-final170_update.pdf" },
    { title: "Redis docs: Cluster specification", url: "https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/" },
  ],
};

const MONITORING: DeepDive = {
  id: "sd-monitoring-system",
  title: "Worked solution: metrics and monitoring system",
  minutes: 32,
  goal: "Design a Prometheus/Datadog-style system: metric collection (pull vs push), a time-series database with compression and downsampling, querying and dashboards, alerting with deduplication, and cardinality control.",
  prereqs: ["Monitoring and observability", "Kafka basics"],
  sections: [
    {
      heading: "Start here: numbers over time, at huge volume",
      blocks: [
        { kind: "prose", md: "A monitoring system collects **metrics** (name + labels + timestamp + value), stores them as **time series**, lets people graph and query them, and **alerts** when something's wrong. The challenge is volume: 10,000 services × hundreds of metrics × many label combinations = tens of millions of active series, each sampled every 10–15 s.\n\n**Analogy.** A hospital's patient monitors: every bed reports heart rate every second; the system stores history, shows charts at the nurses' station, and beeps when a value crosses a threshold, without paging the nurse five times for the same patient.\n\nScale: 50M active series, 10 s interval → 5M samples/s ingested; retention 15 days raw, 1 year downsampled." },
        { kind: "diagram", caption: "Pipeline", height: 260, uml: { classes: [
          { name: "Targets", members: ["/metrics endpoints", "agents"] },
          { name: "Collectors", members: ["scrape (pull) or receive (push)"] },
          { name: "Kafka", members: ["buffer, partition by series hash"] },
          { name: "TSDBIngesters", members: ["in-memory head block", "WAL"] },
          { name: "ObjectStorage", members: ["compressed blocks", "downsampled"] },
          { name: "QueryService", members: ["PromQL", "fan-out + merge"] },
          { name: "AlertEvaluator", members: ["rules", "dedupe, route"] },
        ], relations: [
          ["Collectors", "Targets", "scrape"],
          ["Collectors", "Kafka", "samples"],
          ["Kafka", "TSDBIngesters", "consume"],
          ["TSDBIngesters", "ObjectStorage", "flush blocks"],
          ["QueryService", "TSDBIngesters", "recent"],
          ["QueryService", "ObjectStorage", "historical"],
          ["AlertEvaluator", "QueryService", "evaluate"],
        ] } },
      ],
    },
    {
      heading: "Collection and storage",
      blocks: [
        { kind: "prose", md: "**Pull vs push:** Prometheus **pulls** (scrapes) `/metrics` from targets found via service discovery: easy to tell when a target is down, central control of rate. **Push** (StatsD, OTLP, Datadog agents) suits short-lived jobs, serverless and networks where scraping isn't possible. Large systems support both via agents/collectors (OpenTelemetry Collector).\n\n**TSDB design** (Prometheus/Gorilla style):\n- Series identified by labels; an **inverted index** from label pairs to series ids for queries like `{service=\"checkout\", status=~\"5..\"}`.\n- Recent data in an in-memory **head block** with a write-ahead log; every 2 hours flushed to an immutable block on disk/object storage.\n- **Compression**: delta-of-delta timestamps and XOR-encoded float values (Facebook Gorilla) → ~1.3 bytes/sample instead of 16.\n- **Compaction** merges blocks; **downsampling** (5 min, 1 h aggregates) for long retention.\n- **Horizontal scale**: shard series across ingesters by hash (Cortex/Mimir/Thanos/VictoriaMetrics designs), replicate ×3 for availability, long-term blocks in object storage." },
      ],
    },
    {
      heading: "Querying, alerting and cardinality",
      blocks: [
        { kind: "prose", md: "**Queries**: a query service parses PromQL, finds matching series via the index, fetches chunks from ingesters (recent) and storage (historical), and aggregates; split long ranges by time and cache results per step (query frontend). Recording rules precompute expensive aggregations.\n\n**Alerting**: rule evaluators run queries every 30–60 s; alerts have `for:` durations to avoid flapping; an **Alertmanager** layer groups related alerts, deduplicates across HA evaluators, silences during maintenance, and routes by team/severity to PagerDuty/Slack. Prefer SLO burn-rate alerts.\n\n**Cardinality control**: the main threat. A label like `user_id` or `request_id` creates millions of series and can take the system down. Enforce per-tenant series limits, reject/drop high-cardinality labels at ingestion, and expose cardinality dashboards so teams see their usage.\n\n**Meta-monitoring**: the monitoring system must be monitored by something independent (a small separate stack or external heartbeat) so you know when alerting itself is broken." },
        { kind: "callout", tone: "info", title: "Logs and traces are different systems", md: "Metrics are cheap aggregates; logs are high-volume text (indexed differently, e.g. Loki/Elasticsearch); traces are sampled request trees. Mention them as related but separate designs." },
      ],
    },
  ],
  outcomes: { explain: ["Pull vs push collection", "TSDB head blocks, compression, compaction", "Alert grouping and dedupe", "Cardinality limits"], implement: ["Series sharding across ingesters", "Recording rules and query caching"], gaps: ["Distributed logging design"] },
  exercises: [
    { level: "Design", prompt: "Pull or push for metrics collection?", solution: "Pull for long-running services (target health visible, central rate control, service discovery); push for short-lived batch jobs, serverless and edge devices. Support both via agents that forward to the same pipeline." },
    { level: "Understand", prompt: "How does Gorilla compression shrink time-series data?", solution: "Timestamps at regular intervals become delta-of-deltas (mostly zero, a few bits), and consecutive float values are XORed with the previous, so similar values encode in very few bits; average ~1.37 bytes/sample." },
    { level: "Design", prompt: "A team adds a request_id label and ingestion collapses. What guardrails do you build?", solution: "Per-tenant active series limits and per-metric label cardinality limits enforced at ingestion (reject or drop labels), relabelling rules, cardinality usage dashboards and alerts, and documentation on label hygiene." },
  ],
  interview: [
    { q: "How would you store billions of metric samples efficiently?", a: "A TSDB with an in-memory head block and WAL, immutable compressed blocks (delta-of-delta + XOR), an inverted label index, compaction and downsampling, sharded across ingesters with replication, and object storage for long-term data.", bar: "Mentions compression and cardinality." },
    { q: "How do you avoid alert storms?", a: "Group related alerts, deduplicate across HA evaluators, use for-durations and inhibition rules, route by severity, and alert on symptoms/SLOs rather than every cause." },
    { q: "Why is high cardinality dangerous?", a: "Each unique label combination is a new series consuming memory and index space; unbounded labels explode series counts and can crash the TSDB." },
  ],
  references: [
    { title: "Facebook: Gorilla, a fast, scalable, in-memory time series database", url: "https://www.vldb.org/pvldb/vol8/p1816-teller.pdf" },
    { title: "Prometheus docs: Storage", url: "https://prometheus.io/docs/prometheus/latest/storage/" },
  ],
};

export const SD_INT_DIVES_2: DeepDive[] = [FOOD, RIDE, AUTOCOMPLETE, DIST_CACHE, MONITORING];
