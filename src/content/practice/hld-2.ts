import type { LessonPractice } from "../schema.ts";

export const PRACTICE_HLD_2: Record<string, LessonPractice> = {
  "hld-load-balancers": {
    tryFirst: {
      prompt: "Traffic grows and one server can't keep up. You add 3 more behind a load balancer. How should the LB decide which server gets each request, and how does it avoid sending requests to a server that just crashed?",
      hints: ["Name two balancing algorithms.", "How does the LB learn a server is unhealthy?"],
      answer: "Algorithms: round robin (simple), least connections (good when requests vary in length), weighted (bigger servers get more), consistent hashing (same user/key → same server, useful for caches). Health checks: the LB pings e.g. `/health` every few seconds and removes servers that fail, adding them back when healthy.",
    },
    quiz: [
      { q: "Which algorithm suits requests with very different durations (some take 10 ms, some 5 s)?", options: ["Round robin", "Least connections", "Random", "Alphabetical"], answer: 1, why: "Least connections sends new work to the server with fewest in-flight requests, avoiding piling onto busy ones." },
      { q: "An L7 (application) load balancer can… that an L4 one can't.", options: ["Forward TCP packets", "Route by URL path, host header or cookie", "Use IP addresses", "Handle UDP"], answer: 1, why: "L7 understands HTTP; L4 only sees IPs and ports — faster but less flexible." },
      { q: "How do you avoid the load balancer itself being a single point of failure?", options: ["Use a bigger machine", "Run LBs in an active-passive/active-active pair (or a managed cloud LB) behind a floating IP/DNS", "Turn off health checks", "Use sticky sessions"], answer: 1, why: "Redundancy at every layer: the LB must also be highly available." },
      { q: "A server is slow but still answers health checks. What helps?", options: ["Nothing", "Deeper health checks plus timeouts/outlier detection so the LB stops favouring it", "Restart the LB", "Disable HTTPS"], answer: 1, why: "Shallow 'is the process up' checks miss degraded servers; check dependencies and latency too." },
    ],
  },

  "hld-cdn": {
    tryFirst: {
      prompt: "Your servers are in Mumbai and a user in New York loads your site with a 3 MB hero image. Why is it slow, and what changes when the image is served from a CDN? What happens when you upload a new version of the image?",
      hints: ["Distance → round-trip time.", "Cached copies need to be replaced somehow."],
      answer: "Every request crosses the world (~200+ ms per round trip, several round trips). With a CDN, a nearby edge server (e.g. in New York) caches the image after the first request, so later users get it in a few ms. For a new version: use a **versioned file name** (`hero.v2.jpg` / content hash) so the new URL is fetched fresh, or purge/invalidate the CDN cache.",
    },
    quiz: [
      { q: "What is a 'cache miss' at a CDN edge?", options: ["The edge is down", "The edge doesn't have the file yet, so it fetches it from the origin, then caches it", "The user's browser cache is empty", "DNS failed"], answer: 1, why: "First request in a region pays the origin trip; later ones are served from the edge." },
      { q: "Best way to ship an updated CSS file without users seeing stale styles?", options: ["Tell users to clear their cache", "Fingerprinted file names (app.3f9a.css) with long cache times", "Disable caching", "Rename the domain"], answer: 1, why: "A new content hash means a new URL; old cached files never conflict." },
      { q: "Which content is a poor fit for CDN caching as-is?", options: ["Product images", "JavaScript bundles", "A user's private account balance page", "Fonts"], answer: 2, why: "Personalised, private responses must not be shared from a cache (use `Cache-Control: private`/no-store)." },
      { q: "Besides speed, a CDN also helps by…", options: ["Storing your database", "Absorbing traffic spikes and DDoS, reducing load on the origin", "Writing your code", "Replacing DNS"], answer: 1, why: "Edges serve most requests, so origin servers see far less traffic." },
    ],
  },

  "hld-dns": {
    tryFirst: {
      prompt: "Describe what happens, step by step, when your browser needs the IP of `api.shop.com` for the very first time. Then: you move the API to a new IP — why do some users still hit the old one for a while?",
      hints: ["Resolver → root → TLD → authoritative.", "Answers are cached for how long?"],
      answer: "The OS asks a recursive resolver (ISP/8.8.8.8). With nothing cached it asks a root server (→ who handles `.com`), the `.com` TLD server (→ shop.com's nameservers), then the authoritative nameserver, which returns the IP. Each answer is cached for its **TTL**. Users whose resolvers cached the old record keep using it until the TTL expires — so lower the TTL before migrations.",
    },
    quiz: [
      { q: "A DNS **A** record maps…", options: ["A name to another name", "A name to an IPv4 address", "Mail servers", "A name to an IPv6 address"], answer: 1, why: "AAAA is IPv6, CNAME aliases one name to another, MX is for mail." },
      { q: "Why lower a record's TTL a day before changing servers?", options: ["To speed up the site", "So cached old answers expire quickly once you switch", "TTL controls HTTPS", "It's required by registrars"], answer: 1, why: "Resolvers may cache the old IP for the full TTL; a short TTL shortens the transition." },
      { q: "GeoDNS / latency-based routing lets you…", options: ["Encrypt traffic", "Return different IPs depending on where the user is, sending them to the nearest region", "Avoid caching", "Replace load balancers inside a region"], answer: 1, why: "DNS can steer users to regions and fail over when a region is unhealthy." },
      { q: "A weakness of DNS-based failover?", options: ["None", "Clients and resolvers may ignore or cache beyond TTL, so failover isn't instant", "It only works for IPv6", "It requires WebSockets"], answer: 1, why: "That's why critical failover often combines DNS with anycast or load balancers." },
    ],
  },

  "redis-cache-aside": {
    tryFirst: {
      prompt: "Product pages hit MySQL 20,000 times a second. Write the **read path** and **update path** for a cache-aside design with Redis. On update, would you update the cache or delete the key — and why?",
      hints: ["Read: check cache first. What on a miss?", "Two concurrent writers could write the cache in the wrong order…"],
      answer: "Read: `GET product:42` → hit: return. Miss: read MySQL, `SET product:42 <json> EX 600`, return. Update: write MySQL first, then **delete** `product:42` so the next read reloads fresh data. Deleting is safer than updating because concurrent writes could set the cache to an older value in the wrong order; TTL bounds any leftover staleness.",
    },
    quiz: [
      { q: "In cache-aside, who loads data into the cache?", options: ["The database automatically", "The application, on a cache miss", "Redis itself", "The CDN"], answer: 1, why: "The app checks the cache, falls back to the DB and populates the cache — the cache is a side store." },
      { q: "Why set a TTL even if you invalidate on writes?", options: ["Required by Redis", "Safety net: if an invalidation is missed, stale data still expires", "Makes reads faster", "To save CPU"], answer: 1, why: "Bugs and failures happen; TTL bounds how long stale data can live." },
      { q: "Write-through caching means…", options: ["Writes go to the cache and the DB synchronously together", "Writes go only to the cache", "Cache is never written", "Reads bypass the cache"], answer: 0, why: "Cache stays fresh but every write pays both costs; write-back writes to cache first and flushes later (risk of loss)." },
      { q: "A good candidate for caching?", options: ["A bank balance that must always be exact", "Product details read 1,000× per update", "One-time password checks", "Data never read twice"], answer: 1, why: "Caching pays off for frequently read, rarely changed data that tolerates brief staleness." },
    ],
  },

  "redis-stampede": {
    tryFirst: {
      prompt: "The cached homepage feed (rebuilt by a 2-second DB query) expires at 12:00:00 while 5,000 requests/second are coming in. What happens to the database in that second, and name two techniques to prevent it.",
      hints: ["How many requests miss before the first rebuild finishes?", "Only one should rebuild… or nobody should see it expire."],
      answer: "Thousands of requests miss at once and all run the 2-second query → the DB overloads (a **cache stampede**/dogpile). Fixes: a **lock/single-flight** so only one request rebuilds while others wait or get stale data; **stale-while-revalidate / early refresh** before expiry; **TTL jitter** so many keys don't expire together; background refresh of hot keys.",
    },
    quiz: [
      { q: "What does adding random jitter to TTLs prevent?", options: ["Cache misses entirely", "Many keys expiring at the same moment", "Memory leaks", "Network errors"], answer: 1, why: "Keys created together with identical TTLs expire together; jitter spreads the rebuild load." },
      { q: "`SET lock:feed 1 NX PX 5000` is used to…", options: ["Delete the feed", "Let only one request acquire the rebuild lock for 5 seconds", "Make the feed permanent", "Count requests"], answer: 1, why: "NX = only if not exists; PX = expiry so a crashed holder doesn't block forever." },
      { q: "'Stale-while-revalidate' means…", options: ["Never update the cache", "Serve the slightly old value while one background task refreshes it", "Always block until fresh", "Delete on every read"], answer: 1, why: "Users get fast responses and the DB sees a single refresh." },
      { q: "Requests for IDs that don't exist keep missing the cache and hitting the DB (cache penetration). A fix?", options: ["Bigger cache", "Cache 'not found' briefly and/or use a Bloom filter of valid IDs", "Disable the DB", "Use round robin"], answer: 1, why: "Negative caching and Bloom filters stop repeated lookups for missing keys reaching the DB." },
    ],
  },

  "hld-replication": {
    tryFirst: {
      prompt: "You add 2 read replicas to MySQL. A user updates their profile name and the page immediately reloads showing the **old** name. Explain why, and give two fixes.",
      hints: ["Where did the write go, and where did the read come from?", "Replication isn't instant."],
      answer: "The write went to the primary; the read went to a replica that hadn't applied the change yet (**replication lag**, asynchronous). Fixes: **read-your-writes** — route that user's reads to the primary for a few seconds after they write; or read from a replica only if it has caught up to the write's position (GTID/LSN); or keep critical reads on the primary.",
    },
    quiz: [
      { q: "Main benefit of read replicas?", options: ["Faster writes", "Scaling reads and having a standby copy for failover", "Less storage", "Stronger consistency"], answer: 1, why: "Writes still go to one primary; reads spread across replicas." },
      { q: "Asynchronous replication risk if the primary crashes?", options: ["None", "Recent writes not yet copied to replicas can be lost on failover", "Replicas become faster", "Clients can't read"], answer: 1, why: "Synchronous (or semi-sync) replication reduces this at the cost of write latency." },
      { q: "Multi-leader replication's main challenge?", options: ["Too few writes", "Write conflicts when the same data is changed at two leaders", "It can't replicate", "It needs UDP"], answer: 1, why: "Conflicts need resolution rules (last-write-wins, merges, CRDTs)." },
      { q: "In leaderless systems like Cassandra with N=3, choosing W=2 and R=2 means…", options: ["Reads may miss writes", "R + W > N, so reads overlap with at least one replica that has the latest write", "Writes are async only", "Only one node is used"], answer: 1, why: "Overlapping quorums give stronger read-after-write behaviour." },
    ],
  },

  "hld-sharding": {
    tryFirst: {
      prompt: "An orders table has 5 billion rows and one DB can't hold it. You'll shard it. Which **shard key** would you pick — `order_id`, `user_id`, `created_at` or `country` — and why? What query becomes expensive with your choice?",
      hints: ["The most common query is 'show my orders'.", "Which key spreads load evenly and avoids hot shards?"],
      answer: "`user_id` (hashed): a user's orders live on one shard, so 'my orders' hits one shard, and hashing spreads users evenly. `created_at` creates a hot shard for today's writes; `country` is uneven (India ≫ others). Expensive with `user_id`: queries across all users, e.g. 'all orders today' or 'orders for seller X' → scatter-gather or a separate index/analytics store.",
    },
    quiz: [
      { q: "Why is a timestamp usually a bad shard key for writes?", options: ["Timestamps are too long", "All new writes go to the newest range → one hot shard", "Can't be hashed", "It's not unique"], answer: 1, why: "Range sharding on monotonically increasing keys concentrates current traffic." },
      { q: "Why use consistent hashing instead of `hash(key) % N`?", options: ["It's faster to compute", "Adding/removing a shard moves only ~1/N of the keys, not almost all of them", "It sorts keys", "It avoids replication"], answer: 1, why: "With modulo, changing N remaps nearly every key; consistent hashing limits movement." },
      { q: "A celebrity user causes one shard to overload. This is…", options: ["Replication lag", "A hot key / hot partition", "A deadlock", "Cache penetration"], answer: 1, why: "Mitigate with caching, splitting the key (salting), or dedicated handling." },
      { q: "A cost that sharding introduces?", options: ["Simpler joins", "Cross-shard joins/transactions become hard, and resharding is complex", "Less data", "No need for backups"], answer: 1, why: "Choose keys so most operations stay within one shard." },
    ],
  },

  "kafka-consumer-groups": {
    tryFirst: {
      prompt: "A topic `orders` has **6 partitions**. Your `billing` consumer group runs 3 instances, then you scale to 8. How are partitions assigned in each case? Another group `analytics` also reads the topic — does it steal messages from billing?",
      hints: ["Within a group, one partition → one consumer.", "Different groups each get their own copy."],
      answer: "3 instances: 2 partitions each. 8 instances: 6 get one partition each and **2 sit idle** — parallelism is capped by the partition count. `analytics` is a separate group with its own offsets, so it receives **all** messages too; groups don't compete with each other.",
    },
    quiz: [
      { q: "How is ordering guaranteed in Kafka?", options: ["Across the whole topic", "Within a single partition only", "Never", "Per consumer group"], answer: 1, why: "Use a key (e.g. orderId) so all events for that entity land in the same partition and stay ordered." },
      { q: "What triggers a rebalance in a consumer group?", options: ["A producer sending a message", "A consumer joining, leaving or timing out", "A message being large", "DNS change"], answer: 1, why: "Partitions are reassigned; processing pauses briefly, so avoid flapping consumers." },
      { q: "A consumer processes a message, then crashes before committing its offset. On restart…", options: ["The message is lost", "It's processed again (at-least-once), so processing must be idempotent", "Kafka deletes it", "The topic stops"], answer: 1, why: "Commit after processing for at-least-once; make handlers idempotent to tolerate duplicates." },
      { q: "You need more parallel consumers than partitions. What do you do?", options: ["Add consumers anyway", "Increase the partition count (carefully — key→partition mapping changes)", "Create more groups", "Lower retention"], answer: 1, why: "Max active consumers in a group = number of partitions." },
    ],
  },

  "ds-cap": {
    tryFirst: {
      prompt: "Your database runs in Mumbai and Singapore, and the network link between them breaks. A user in Singapore tries to **book the last seat**. What are your two choices, and which would you choose for seat booking vs a social media 'like' count?",
      hints: ["During a partition you can't have both consistency and availability.", "Which is worse here: an error, or two people with the same seat?"],
      answer: "Either **reject/wait** (stay consistent, lose availability for that region) or **accept locally** (stay available, risk conflicting bookings). Seat booking → choose **consistency** (CP): better to show 'try again' than double-book. Like counts → choose **availability** (AP): accept likes and reconcile later; slight inconsistency is fine.",
    },
    quiz: [
      { q: "CAP says that during a network **partition** you must choose between…", options: ["Speed and cost", "Consistency and availability", "SQL and NoSQL", "Latency and throughput"], answer: 1, why: "Without a partition you can have both; the trade-off is forced only when nodes can't communicate." },
      { q: "Which system would most likely prefer availability (AP)?", options: ["Bank ledger", "Shopping cart / social feed", "Seat reservation", "Inventory for the last item"], answer: 1, why: "Carts and feeds can merge or tolerate staleness; money and unique resources usually prefer consistency." },
      { q: "PACELC extends CAP by noting that even without a partition you trade…", options: ["Cost vs storage", "Latency vs consistency", "Security vs speed", "CPU vs memory"], answer: 1, why: "Synchronous cross-node coordination for consistency adds latency even on a healthy network." },
      { q: "'Eventual consistency' means…", options: ["Data is never consistent", "If no new writes happen, all replicas converge to the same value over time", "Data is consistent immediately", "Only one replica exists"], answer: 1, why: "Reads may be stale for a while, but replicas eventually agree." },
    ],
  },

  "ds-2pc": {
    tryFirst: {
      prompt: "An order must **charge payment** (payment-service DB) and **reserve stock** (inventory-service DB). Describe how two-phase commit would coordinate it, then explain why many microservice systems use a **saga** instead.",
      hints: ["Prepare, then commit.", "What if the coordinator dies between the phases?"],
      answer: "2PC: the coordinator asks both to **prepare** (lock and promise they can commit); if both vote yes, it sends **commit**, otherwise **abort**. Problems: participants hold locks while waiting, and if the coordinator crashes after prepare they're **blocked**. Sagas instead run local transactions in sequence (reserve stock → charge payment) with **compensating actions** (release stock) if a later step fails — no global locks, but intermediate states are visible.",
    },
    quiz: [
      { q: "In 2PC, a participant that voted 'yes' in prepare…", options: ["Can abort on its own any time", "Must keep locks and wait for the coordinator's decision", "Commits immediately", "Forgets the transaction"], answer: 1, why: "That's the blocking problem: it promised to commit and can't decide alone." },
      { q: "A saga handles failure by…", options: ["Rolling back all databases automatically", "Running compensating transactions for steps that already completed", "Retrying forever", "Locking everything"], answer: 1, why: "E.g. if payment fails after stock was reserved, run `releaseStock` — a business-level undo." },
      { q: "Choreography vs orchestration in sagas?", options: ["Same thing", "Choreography: services react to each other's events; orchestration: a central coordinator tells each step what to do", "Orchestration uses no messages", "Choreography needs 2PC"], answer: 1, why: "Orchestration is easier to follow and change for complex flows; choreography is looser but harder to trace." },
      { q: "The outbox pattern solves…", options: ["Slow queries", "Atomically saving a DB change and publishing an event (no 'saved but event lost')", "Cache stampedes", "DNS failover"], answer: 1, why: "Write the event to an outbox table in the same local transaction, then a relay publishes it." },
    ],
  },

  "rel-circuit-breakers": {
    tryFirst: {
      prompt: "The recommendations service becomes very slow (10 s responses). Your product page calls it on every request with a 30 s timeout. What happens to the product service's threads? How would a circuit breaker change this?",
      hints: ["Threads waiting on slow calls aren't serving other requests.", "Closed → open → half-open."],
      answer: "Every request holds a thread for 10–30 s; the pool fills up and the **whole product page** (and other endpoints) stops responding — a cascading failure. A circuit breaker trips **open** after e.g. 50% failures/slow calls: calls fail immediately and return a fallback (no recommendations). After a wait it goes **half-open**, lets a few trial calls through, and closes again if they succeed. Also use a short timeout (e.g. 300 ms).",
    },
    quiz: [
      { q: "When the circuit is **open**, calls…", options: ["Go through normally", "Fail fast without calling the dependency (often returning a fallback)", "Are queued", "Retry 10 times"], answer: 1, why: "That protects your threads and gives the dependency time to recover." },
      { q: "What is half-open for?", options: ["Logging", "Letting a few test requests through to check if the dependency has recovered", "Sending half of traffic forever", "Encrypting calls"], answer: 1, why: "Success closes the circuit; failure opens it again." },
      { q: "Retries without backoff against a struggling service tend to…", options: ["Fix it", "Multiply load and make the outage worse (retry storm)", "Reduce latency", "Have no effect"], answer: 1, why: "Use exponential backoff with jitter, retry budgets, and only retry idempotent operations." },
      { q: "The bulkhead pattern means…", options: ["One big thread pool for everything", "Separate resource pools per dependency so one failure can't exhaust everything", "Disabling timeouts", "A firewall"], answer: 1, why: "Like ship compartments: a flood in one doesn't sink the whole ship." },
    ],
  },

  "rel-rate-limiting": {
    tryFirst: {
      prompt: "Your public API should allow **100 requests per minute per API key**, with short bursts allowed. Pick an algorithm and explain how it works. Then: you run 10 API servers — where do the counters live?",
      hints: ["Tokens refill at a steady rate; a bucket allows bursts.", "Counters in each server's memory would allow 10× the limit."],
      answer: "**Token bucket**: each key has a bucket of capacity (say 100) that refills at 100/min; each request takes a token or gets **429 Too Many Requests**. It allows bursts up to the capacity and a steady average. With 10 servers, counters must be shared — e.g. in **Redis** with an atomic Lua script (refill + take), or the limit is enforced at the API gateway.",
    },
    quiz: [
      { q: "Fixed window counters (per clock minute) have which flaw?", options: ["Too slow", "Bursts at window edges: 100 at 12:00:59 and 100 at 12:01:00 = 200 in two seconds", "Can't count", "Need a queue"], answer: 1, why: "Sliding window logs/counters or token bucket smooth this out." },
      { q: "Which HTTP status signals rate limiting?", options: ["403", "429 Too Many Requests (often with Retry-After)", "500", "302"], answer: 1, why: "It tells clients to slow down and when to retry." },
      { q: "Leaky bucket differs from token bucket because it…", options: ["Allows bigger bursts", "Outputs requests at a constant rate, smoothing bursts into a steady flow", "Has no capacity", "Uses no state"], answer: 1, why: "Leaky bucket shapes traffic; token bucket permits bursts up to capacity." },
      { q: "Why use a Lua script in Redis for the limiter?", options: ["Lua is faster than Java", "The read-check-update runs atomically on Redis, avoiding races between servers", "Redis requires Lua", "To encrypt counters"], answer: 1, why: "Separate GET then SET calls from many servers would race and allow extra requests." },
    ],
  },
};
