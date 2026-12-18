import type { VisualIntro } from "../schema.ts";

/** Beginner-first "Start here" sections, keyed by learning item id. */
export const INTROS: Record<string, VisualIntro> = {
  "hld-load-balancers": {
    what: "A **load balancer** is a server that sits in front of your application servers and decides which one handles each incoming request. Users only ever see the load balancer's address; it quietly spreads the work across many machines behind it.",
    problem: "Your app runs on one server. It works fine for 1,000 users. Then you get 100,000 users and that one machine can't keep up — pages take 5 seconds, and if it crashes the whole site is down. You buy 10 servers… but users' browsers only know one address. Who decides which server gets which user? The load balancer.",
    analogy: "A restaurant host at the door. Guests don't pick a waiter themselves — the host looks at which waiters are free and seats each guest at a table that a free waiter is handling. If a waiter goes home sick, the host simply stops seating people in their section.",
    useCases: [
      "Any website or API with more than one server (practically all of them).",
      "Removing crashed servers automatically so users don't notice.",
      "Deploying new code one server at a time without downtime.",
      "Sending `/api` traffic and `/images` traffic to different groups of servers.",
    ],
    terms: [
      { term: "Server pool", meaning: "The group of identical servers behind the load balancer." },
      { term: "Stateless server", meaning: "A server that keeps nothing about the user in its own memory, so any server can handle any request." },
      { term: "Health check", meaning: "A small test request the load balancer sends regularly to see if a server is alive." },
      { term: "L4 / L7", meaning: "L4 routes by IP address and port only; L7 understands HTTP (URLs, headers, cookies)." },
      { term: "Single point of failure", meaning: "One part whose failure takes the whole system down." },
    ],
  },

  "hld-cdn": {
    what: "A **CDN (Content Delivery Network)** is a network of servers spread across many cities around the world that keep **copies** of your website's files — images, videos, CSS, JavaScript. When a user opens your site, those files are delivered from the copy nearest to them instead of from your own server far away.",
    problem: "Your server is in the USA. A user in Mumbai opens your shopping site, which has 80 product images. Each image has to travel ~13,000 km there and back — the page feels slow no matter how fast your code is, because distance adds delay to every request. And every user on Earth hits that same one server, so a big sale day can overload it.",
    analogy: "Amazon doesn't ship every order from one warehouse in Seattle. It keeps popular products in warehouses near every major city, so your order arrives the next day. A CDN does the same thing for files: keep copies close to the people who need them.",
    useCases: [
      "Images, CSS and JavaScript of almost every website (Flipkart, Amazon, Instagram).",
      "Video streaming — Netflix, YouTube and Hotstar serve video chunks from servers near you.",
      "Software downloads and game updates.",
      "Absorbing huge traffic spikes and DDoS attacks before they reach your servers.",
    ],
    terms: [
      { term: "Origin", meaning: "Your own server — the original source of the files." },
      { term: "Edge server / PoP", meaning: "A CDN server in a particular city (Point of Presence) that stores copies." },
      { term: "Cache", meaning: "A saved copy of something, kept so it can be reused quickly." },
      { term: "Cache hit / miss", meaning: "Hit = the edge already has the copy. Miss = it doesn't, so it fetches from the origin first." },
      { term: "TTL", meaning: "Time To Live — how long a saved copy stays valid before it must be refreshed." },
      { term: "Latency", meaning: "The delay before data arrives. Distance is a big part of it." },
    ],
  },

  "hld-dns": {
    what: "**DNS (Domain Name System)** turns a name people can remember, like `google.com`, into the numeric **IP address** that computers actually use to find each other, like `142.250.183.14`. It's the very first step of loading any website.",
    problem: "Computers on the Internet only understand numbers (IP addresses). Nobody wants to type `142.250.183.14` to search something, and a company's servers change addresses as it grows or moves. We need a global, always-up-to-date directory that maps names to addresses — and it has to answer billions of questions a day, quickly.",
    analogy: "The contacts app on your phone. You tap \"Mom\", and the phone looks up her number for you. If she changes her number, you update the contact once and everything still works. DNS is that contacts list, for the whole Internet.",
    useCases: [
      "Every time you open a website or an app talks to its API.",
      "Sending users to the nearest data centre (geo-routing).",
      "Moving traffic away from a failed region (failover).",
      "Releasing to 5% of users first by returning different addresses (weighted routing).",
    ],
    terms: [
      { term: "IP address", meaning: "The numeric address of a machine on the Internet." },
      { term: "Resolver", meaning: "The server (from your ISP, or 8.8.8.8 / 1.1.1.1) that does the lookup on your behalf." },
      { term: "Root / TLD server", meaning: "Directory servers for the top of the tree and for endings like .com, .in, .org." },
      { term: "Authoritative server", meaning: "The server that holds the real records for one domain." },
      { term: "A record", meaning: "A DNS entry saying “this name → this IPv4 address”." },
      { term: "TTL", meaning: "How many seconds an answer may be cached before asking again." },
    ],
  },

  "redis-cache-aside": {
    what: "**Cache-aside** is the most common way to use a cache like Redis. Your application first looks in the fast cache; if the data isn't there, it reads it from the database and saves a copy in the cache for next time. When data changes, the app deletes the old copy from the cache.",
    problem: "Every time someone opens a profile page, your app runs a database query that takes 30 ms. With 50,000 page views a second, the database is overwhelmed — mostly answering the same questions again and again for data that rarely changes. Redis answers in under 1 ms from memory, but you need a clear rule for what goes into it and when it gets cleaned up.",
    analogy: "Keeping your most-used notes on your desk instead of walking to the library each time. If the note isn't on your desk, you go to the library (database), photocopy the page, and leave the copy on your desk. If the book gets a new edition, you throw away your old photocopy.",
    useCases: [
      "User profiles, product details, settings — read often, changed rarely.",
      "Results of expensive queries (\"top 10 products in a category\").",
      "Reducing database cost and load on read-heavy apps.",
    ],
    terms: [
      { term: "Cache", meaning: "Fast, temporary storage (usually in memory) holding copies of data." },
      { term: "Redis", meaning: "A popular in-memory key–value store used as a cache." },
      { term: "Hit / miss", meaning: "Hit = found in the cache. Miss = not there, so read the database." },
      { term: "TTL", meaning: "Expiry time on a cached key; after it, Redis deletes the key automatically." },
      { term: "Stale data", meaning: "An old copy in the cache that no longer matches the database." },
      { term: "Source of truth", meaning: "The system whose data is considered correct — here, the database." },
    ],
  },

  "redis-stampede": {
    what: "A **cache stampede** (also called *thundering herd*) happens when a very popular cached item expires and thousands of requests notice at the same moment. They all rush to the database to rebuild the same data at once, which can crash the database.",
    problem: "The home-page feed is cached and served 5,000 times a second. Building it from the database takes 1 second. When the cached copy expires, the next second's 5,000 requests all find it missing and all run that 1-second query together. The database, normally handling one such query, suddenly gets thousands — and falls over, taking the whole site with it.",
    analogy: "A shop announces \"free samples at 10 am\". At 10:00:00 everyone rushes the single counter at once and the staff are overwhelmed. Fix: one person refills the samples while everyone else waits with what's already on the table.",
    useCases: [
      "Home pages, trending lists, leaderboards — any hot key that's expensive to rebuild.",
      "Right after a deployment or cache restart, when everything is cold.",
      "Flash sales and live events where one item is requested by everyone.",
    ],
    terms: [
      { term: "Hot key", meaning: "A cache key that's requested extremely often." },
      { term: "Expiry / TTL", meaning: "When the cached copy is automatically removed." },
      { term: "Lock (SET NX)", meaning: "A Redis key that only one server can create, used to say “I'm rebuilding this, others wait”." },
      { term: "Stale copy", meaning: "An older version you're allowed to serve briefly while a fresh one is built." },
      { term: "Jitter", meaning: "A small random amount added to expiry times so keys don't all expire together." },
    ],
  },

  "hld-replication": {
    what: "**Replication** means keeping identical copies of your database on several machines. One machine (the **primary**) accepts changes and sends every change to the others (**replicas**), which apply them so they stay in sync.",
    problem: "Your whole business lives in one database server. If its disk dies, you lose data. If it's down for maintenance, your app is down. And as traffic grows, that one machine can't answer all the read queries. You need copies — for safety, for spreading reads, and for a backup that can take over.",
    analogy: "A teacher writing notes on the board while students copy them into their notebooks. The board is the primary; the notebooks are replicas. If the board gets erased, any student's notebook has the notes. But a student who writes slowly might be a line behind for a moment.",
    useCases: [
      "Read replicas to handle heavy read traffic (feeds, product pages).",
      "Automatic failover when the main database crashes.",
      "Copies in another region for disaster recovery.",
      "Running heavy reports on a replica so they don't slow the main database.",
    ],
    terms: [
      { term: "Primary (leader)", meaning: "The database copy that accepts writes." },
      { term: "Replica (follower)", meaning: "A copy that receives changes from the primary; usually read-only." },
      { term: "WAL / binlog", meaning: "The database's log of every change, which is what gets sent to replicas." },
      { term: "Replication lag", meaning: "How far behind a replica is — the delay before a change shows up there." },
      { term: "Sync / async", meaning: "Sync = primary waits for the replica before confirming a write. Async = it doesn't wait." },
      { term: "Failover", meaning: "Promoting a replica to primary when the old primary dies." },
    ],
  },

  "hld-sharding": {
    what: "**Sharding** splits one big database into several smaller databases (**shards**), each holding a different part of the data — for example, users 1–1M on shard 1, users 1M–2M on shard 2. Together they act like one huge database.",
    problem: "Your users table has 2 billion rows and 40,000 new writes per second. No single machine has enough disk, memory or write capacity for that. Adding replicas doesn't help, because every write still has to go to the one primary. You need to divide the data itself across machines.",
    analogy: "A library that outgrew its building opens branches: books by authors A–H in one building, I–P in another, Q–Z in a third. Each branch is manageable, and a librarian at the front desk tells you which building to go to.",
    useCases: [
      "Huge user bases — Instagram, WhatsApp and Discord shard by user or chat id.",
      "Multi-tenant SaaS: each company's data lives on one shard.",
      "Write-heavy systems like logs, events and messages.",
    ],
    terms: [
      { term: "Shard", meaning: "One of the smaller databases holding a slice of the data." },
      { term: "Shard key", meaning: "The column used to decide which shard a row belongs to (e.g. user_id)." },
      { term: "Range sharding", meaning: "Each shard holds a continuous range of keys (A–H, I–P…)." },
      { term: "Hash sharding", meaning: "A hash function scrambles the key to spread rows evenly." },
      { term: "Hot spot", meaning: "One shard getting far more traffic than the others." },
      { term: "Resharding", meaning: "Moving data around when you add or remove shards." },
    ],
  },

  "kafka-consumer-groups": {
    what: "**Kafka** is a system where services publish events (\"order placed\", \"payment done\") into named streams called **topics**, and other services read them. A **consumer group** is a team of identical workers that share the job of reading one topic, so the work is split between them.",
    problem: "Your shop places 50,000 orders a minute. The billing service must process every order event, but one billing server can only handle 10,000 a minute. You start 5 billing servers — but how do you make sure each event is handled by exactly one of them, events for the same order stay in order, and a crashed server's work is picked up by others?",
    analogy: "A post office with several counters (partitions) and a team of clerks (consumers). Each clerk is assigned some counters and handles every letter arriving there, in order. If a clerk goes on break, the manager reassigns their counter to another clerk. A second team (another group) can also read every letter for a different purpose, like statistics.",
    useCases: [
      "Order processing, payments, notifications — any work that must scale across many servers.",
      "Feeding the same events to several services (billing, analytics, search indexing).",
      "Activity tracking, logs and metrics pipelines.",
    ],
    terms: [
      { term: "Topic", meaning: "A named stream of events, like `orders`." },
      { term: "Partition", meaning: "A topic is split into partitions; each is an ordered log of events." },
      { term: "Producer / consumer", meaning: "Producer writes events; consumer reads them." },
      { term: "Consumer group", meaning: "Consumers sharing one name; each partition is read by exactly one of them." },
      { term: "Offset", meaning: "The position of an event in a partition — like a page number." },
      { term: "Rebalance", meaning: "Reassigning partitions when a consumer joins, leaves or crashes." },
    ],
  },

  "ds-cap": {
    what: "The **CAP theorem** says that when your data is copied across several machines and the network between them breaks, you must choose: either keep every answer **correct** (Consistency) by refusing some requests, or keep **answering** everyone (Availability) even if some answers are out of date.",
    problem: "Your database has copies in Mumbai and Singapore. The link between them goes down. A user in Mumbai changes their balance. A moment later, someone in Singapore asks for the same balance. Singapore doesn't know about the change. Should it answer with the old number, or refuse to answer? There's no option that gives both — and you need to decide before it happens.",
    analogy: "Two bank branches that update each other by phone. The phone line goes dead. A customer walks into branch B. B can either say \"sorry, we can't confirm your balance right now\" (consistent but unavailable) or show the last balance it knows (available but possibly wrong).",
    useCases: [
      "Choosing databases: etcd/ZooKeeper/Spanner lean consistent; Cassandra/DynamoDB lean available.",
      "Deciding behaviour per feature: payments must be correct; like counts can be slightly stale.",
      "Explaining trade-offs in any system design interview with replicated data.",
    ],
    terms: [
      { term: "Consistency (C)", meaning: "Every read sees the latest write — everyone gets the same, current answer." },
      { term: "Availability (A)", meaning: "Every request gets a (non-error) response." },
      { term: "Partition (P)", meaning: "A network failure that splits machines into groups that can't talk." },
      { term: "Replica / node", meaning: "One machine holding a copy of the data." },
      { term: "Stale read", meaning: "Reading an old value because the latest write hasn't arrived yet." },
    ],
  },

  "ds-2pc": {
    what: "**Two-phase commit (2PC)** is a way to make a change that spans several databases happen **completely or not at all**. A coordinator first asks every database \"can you commit?\" and only if all say yes does it tell them all to commit.",
    problem: "Transferring ₹500 between two accounts that live in different databases: subtract from A, add to B. If the system crashes after subtracting but before adding, ₹500 just disappears. A normal database transaction can't cover two separate machines, so you need a protocol that coordinates them.",
    analogy: "A wedding ceremony. The officiant asks each person \"do you agree?\" (phase 1). Only if both say yes does the officiant declare them married (phase 2). If either says no, nothing happens. But if the officiant faints after both said yes, everyone is stuck waiting — not married, not free to leave.",
    useCases: [
      "Distributed SQL databases committing transactions across nodes.",
      "XA transactions across a database and a message queue (older enterprise systems).",
      "Understanding why microservices usually use Sagas instead.",
    ],
    terms: [
      { term: "Coordinator", meaning: "The component running the protocol and making the final decision." },
      { term: "Participant", meaning: "Each database taking part in the transaction." },
      { term: "Prepare / vote", meaning: "Phase 1: participants get ready, lock data and reply yes or no." },
      { term: "Commit / abort", meaning: "Phase 2: make the change permanent, or cancel it everywhere." },
      { term: "Blocking", meaning: "Being stuck waiting (holding locks) because a decision hasn't arrived." },
      { term: "Saga", meaning: "An alternative: a sequence of local steps with “undo” steps if something fails." },
    ],
  },

  "rel-circuit-breakers": {
    what: "A **circuit breaker** is a small piece of code around calls to another service. If that service keeps failing or timing out, the breaker \"trips\" and stops calling it for a while, returning a quick fallback instead. Later it tests the service again and resumes when it's healthy.",
    problem: "Your order service calls a payment provider. The provider starts taking 10 seconds to respond. Every order request now waits 10 seconds, holding a server thread. Soon all threads are stuck waiting, and your order service can't respond to anything — even requests that have nothing to do with payments. One slow dependency has taken down your service, and then the services that depend on you.",
    analogy: "The electrical circuit breaker in your house. When there's a fault, it cuts the power to that circuit so the wiring doesn't catch fire. Once the fault is fixed, you flip it back on.",
    useCases: [
      "Calls to payment gateways, SMS/email providers and other third-party APIs.",
      "Calls between microservices.",
      "Database or cache calls that might hang.",
    ],
    terms: [
      { term: "Dependency", meaning: "Another service your service calls." },
      { term: "Timeout", meaning: "The maximum time you're willing to wait for a response." },
      { term: "Cascading failure", meaning: "One failure causing failures in the services that depend on it, and so on." },
      { term: "Closed / Open / Half-open", meaning: "Breaker states: calling normally / blocking calls / testing with a few calls." },
      { term: "Fallback", meaning: "What you return when the call isn't made (cached value, default, “try later”)." },
      { term: "Bulkhead", meaning: "A separate pool of threads per dependency, so one can't use them all up." },
    ],
  },

  "rel-rate-limiting": {
    what: "**Rate limiting** puts a cap on how many requests a user, API key or IP address can make in a period of time — for example 100 requests per second. Requests beyond the limit are rejected with HTTP **429 Too Many Requests**.",
    problem: "One customer's buggy script calls your API 2,000 times a second in a loop. Your servers spend all their capacity on it, and thousands of normal users get slow responses or errors. Without limits, any single client — careless or malicious — can hurt everyone else.",
    analogy: "An ATM that lets you withdraw at most ₹25,000 a day. It doesn't matter how many times you try; once you hit the limit you have to wait. That protects the bank and keeps cash available for other customers.",
    useCases: [
      "Public APIs (Stripe, GitHub, Twitter/X) limiting each API key.",
      "Login and OTP endpoints, to stop password guessing and SMS abuse.",
      "Protecting expensive endpoints like search or report generation.",
      "Keeping one tenant in a SaaS product from starving the others.",
    ],
    terms: [
      { term: "Token bucket", meaning: "A counter that refills at a steady rate; each request uses one token." },
      { term: "Burst", meaning: "A short spike of many requests at once." },
      { term: "Fixed / sliding window", meaning: "Counting requests per fixed minute vs. over the last 60 seconds at any moment." },
      { term: "429", meaning: "The HTTP status code for “Too Many Requests”." },
      { term: "Retry-After", meaning: "A response header telling the client how long to wait." },
      { term: "Atomic", meaning: "Done as one indivisible step, so two requests can't both take the last token." },
    ],
  },
};
