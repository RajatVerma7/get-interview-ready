import type { LessonPractice } from "../schema.ts";

export const PRACTICE_SD: Record<string, LessonPractice> = {
  "sd-url-shortener": {
    tryFirst: {
      prompt: "Design the core of a URL shortener (like bit.ly): 100M new links per month, reads 100× writes. How would you generate the short code, how long should it be, and how would you make redirects fast?",
      hints: ["How many codes does 62^7 give you?", "Redirect is a read: what sits in front of the database?"],
      answer: "Code: base62-encode a unique id (from a counter/ID range service or Snowflake), or hash + collision check. 62^7 ≈ 3.5 trillion — 7 characters lasts centuries at 1.2B/year. Store `code → longUrl` in a KV/SQL store. Reads (~40k/s peak): cache hot codes in Redis, return 301/302 from stateless servers behind a LB, optionally at a CDN edge. Use 302 if you need click analytics on every hit.",
    },
    quiz: [
      { q: "Why base62 (a–z, A–Z, 0–9)?", options: ["It's encrypted", "URL-safe characters with a compact encoding: 7 chars ≈ 3.5 trillion codes", "It's required by HTTP", "It sorts better"], answer: 1, why: "More symbols per character means shorter codes without special characters." },
      { q: "301 vs 302 redirect for a shortener?", options: ["Same", "301 is cached permanently by browsers (fewer hits, less analytics); 302 makes every click reach you", "302 is faster", "301 only works on HTTPS"], answer: 1, why: "Choose based on whether per-click analytics matter." },
      { q: "Hashing the long URL (e.g. MD5) and taking 7 chars risks…", options: ["Nothing", "Collisions between different URLs — you must detect and resolve them", "Slow reads", "Non-URL-safe output only"], answer: 1, why: "Truncated hashes collide; counter-based IDs avoid collisions by construction." },
      { q: "The read path is read-heavy. The biggest win is…", options: ["More write replicas", "Caching popular codes (Redis/CDN)", "Longer codes", "Sharding by created_at"], answer: 1, why: "A small set of links gets most traffic; caching them removes most DB reads." },
    ],
  },

  "sd-pastebin": {
    tryFirst: {
      prompt: "Pastebin lets users store text up to 10 MB and share a link. Where would you store the **paste content** vs the **metadata** (id, owner, expiry), and how do you delete expired pastes?",
      hints: ["Large blobs vs small rows.", "Do you need to delete exactly at expiry time?"],
      answer: "Content → **object storage** (S3) keyed by paste id (cheap, durable, large objects; CDN in front for popular pastes). Metadata → database (id, s3Key, owner, createdAt, expiresAt, visibility). Expiry: check `expiresAt` on read (treat as gone), and a background job / S3 lifecycle rule deletes expired objects and rows in batches.",
    },
    quiz: [
      { q: "Why not store 10 MB pastes directly in MySQL rows?", options: ["MySQL can't store text", "Large blobs bloat the DB, slow backups/replication and cost more than object storage", "It's faster", "No reason"], answer: 1, why: "Keep databases for structured metadata; put big immutable blobs in object storage." },
      { q: "Pastes are immutable once created. This makes caching…", options: ["Impossible", "Easy — content never changes, so it can be cached for a long time", "Unsafe", "Irrelevant"], answer: 1, why: "Immutable content can have long cache lifetimes at CDNs and browsers." },
      { q: "Making paste ids unguessable matters because…", options: ["They look nicer", "Unlisted pastes would otherwise be discoverable by enumerating ids", "Databases need random ids", "It speeds up reads"], answer: 1, why: "Sequential ids let attackers scrape private pastes; use random/long ids for unlisted content." },
      { q: "Expired pastes are best removed…", options: ["Synchronously at the exact second", "By a lazy check on read plus periodic batch cleanup / storage lifecycle rules", "Never", "By the client"], answer: 1, why: "Exact-time deletion is unnecessary; reads already hide expired items." },
    ],
  },

  "sd-rate-limiter": {
    tryFirst: {
      prompt: "Design a **distributed** rate limiter for an API gateway with 50 instances, limiting each user to 1,000 requests/hour. Where is state kept, which algorithm, and what happens if Redis is down?",
      hints: ["Shared fast store + atomic operation.", "Fail open or fail closed?"],
      answer: "State in **Redis** (sharded by user key) using a token bucket or sliding window counter updated atomically via a Lua script; gateways call it per request (~1 ms). Rules loaded from config. If Redis is down: usually **fail open** (allow traffic, maybe with a local in-memory approximate limiter) to avoid an outage, except for sensitive endpoints like login where you may fail closed. Return 429 + `Retry-After`, plus `X-RateLimit-Remaining` headers.",
    },
    quiz: [
      { q: "Why not keep counters in each gateway's memory only?", options: ["Memory is slow", "Each instance sees only part of a user's traffic, so the effective limit becomes ~50× higher", "Gateways can't count", "It's illegal"], answer: 1, why: "Limits must be global; local counters are only approximations (limit/N per node)." },
      { q: "'Fail open' for a rate limiter means…", options: ["Block all traffic when the limiter fails", "Allow traffic when the limiter is unavailable", "Open a circuit breaker", "Delete counters"], answer: 1, why: "It favours availability; failing closed would turn a Redis outage into a full API outage." },
      { q: "Sliding window counter improves on fixed window by…", options: ["Using no memory", "Weighting the previous window's count to approximate a rolling window, avoiding edge bursts", "Being exact with no memory", "Using queues"], answer: 1, why: "It's a cheap, close approximation of a true sliding log." },
      { q: "Where can rate limiting be applied?", options: ["Only in the database", "At the edge/CDN, API gateway, and inside services for expensive operations", "Only in the client", "Only in DNS"], answer: 1, why: "Layered limits stop abuse early and protect costly internals." },
    ],
  },

  "sd-key-value-store": {
    tryFirst: {
      prompt: "Design a distributed key-value store (like Dynamo) that keeps working when a node fails. How are keys spread across nodes, how many copies, and how does a read get the latest value?",
      hints: ["Consistent hashing ring + virtual nodes.", "N, W, R."],
      answer: "Keys placed on a **consistent hashing ring** with virtual nodes for even spread; each key replicated to the next **N=3** nodes. Writes succeed after **W** acks, reads query **R** replicas; with W+R>N (e.g. 2+2) reads overlap the latest write. Versions (vector clocks/timestamps) resolve conflicts; read repair, hinted handoff and anti-entropy (Merkle trees) fix divergent replicas; gossip detects failures.",
    },
    quiz: [
      { q: "What do virtual nodes on a hash ring achieve?", options: ["Encryption", "More even key distribution and smoother rebalancing when nodes join/leave", "Fewer replicas", "Faster disks"], answer: 1, why: "Each physical node owns many small ranges, so load spreads evenly." },
      { q: "N=3, W=1, R=1 gives…", options: ["Strong consistency", "Fast, highly available operations but reads may be stale", "No availability", "Exactly-once writes"], answer: 1, why: "W+R ≤ N means read and write sets may not overlap." },
      { q: "Hinted handoff is used when…", options: ["A key is hot", "A replica is temporarily down: another node stores the write and hands it over later", "Reading", "Compacting"], answer: 1, why: "It keeps writes available during short failures." },
      { q: "LSM-tree storage engines (memtable + SSTables) are optimised for…", options: ["Random in-place updates", "High write throughput via sequential appends, with compaction later", "Joins", "Small datasets only"], answer: 1, why: "Writes go to memory and append-only files; reads may check several files (Bloom filters help)." },
    ],
  },

  "sd-notification-service": {
    tryFirst: {
      prompt: "Design a notification service that sends **email, SMS and push** for many internal services (order shipped, OTP, promotions). How do you avoid one slow provider blocking everything, and how do you make sure OTPs go out before promotions?",
      hints: ["Decouple with queues.", "Separate lanes for different priorities and channels."],
      answer: "Services call a Notification API (validates, applies user preferences/opt-outs, templates) which writes to **Kafka/queues per channel and priority** (e.g. `otp-high`, `email-bulk`). Dedicated workers per channel call providers with timeouts, retries with backoff and circuit breakers, falling back to a second provider. OTP topics get their own workers and capacity, so bulk promotions never delay them. Idempotency keys prevent duplicates; delivery status is stored and failures go to a DLQ.",
    },
    quiz: [
      { q: "Why put a queue between the API and the senders?", options: ["To make it slower", "To absorb spikes, retry independently and isolate slow providers from callers", "Queues are required for email", "To store templates"], answer: 1, why: "Callers get a fast acknowledgement; workers process at their own pace." },
      { q: "How do you stop a promotion blast from delaying OTPs?", options: ["Send OTPs by email", "Separate high-priority queues/workers for transactional messages", "Bigger servers only", "Disable promotions"], answer: 1, why: "Priority isolation (separate lanes) guarantees capacity for critical messages." },
      { q: "A provider times out after possibly sending the SMS. Retrying might…", options: ["Never cause problems", "Send a duplicate — use idempotency keys/dedupe where the provider supports it", "Lose the message", "Crash Kafka"], answer: 1, why: "Timeouts are ambiguous; design for at-least-once with deduplication." },
      { q: "Where should user preferences (opt-outs, quiet hours) be checked?", options: ["In every calling service", "Centrally in the notification service before enqueueing/sending", "In the SMS provider", "Nowhere"], answer: 1, why: "One place enforces consent and rules consistently (and legally)." },
    ],
  },
};
