import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   REDIS (part 4) — Worked solutions for the 7 hands-on exercises
   ════════════════════════════════════════════════════════════════════ */

const LEADERBOARD: DeepDive = {
  id: "redis-ex-leaderboard",
  title: "Worked solution: a leaderboard API with Spring Boot and sorted sets",
  minutes: 30,
  goal: "Build POST /scores, GET /top and GET /rank on a Redis sorted set, with daily boards, deterministic tie-breaking and a concurrency test.",
  prereqs: ["Sorted sets", "Spring Boot REST basics"],
  sections: [
    {
      heading: "Step 1: data design",
      blocks: [
        { kind: "prose", md: "- All-time board: `lb:all` (sorted set, score = points).\n- Daily board: `lb:day:2026-12-22` with a TTL of 8 days, so the last week stays viewable without cleanup jobs.\n- Ties: if two players have equal points, the one who got there first ranks higher. Store a composite score: `points * 1e10 + (9_999_999_999 - epochSeconds)`; the integer part is still the points when divided back.\n- Durability: Redis is the fast view; also write each score event to Postgres (or a stream) so the board can be rebuilt." },
      ],
    },
    {
      heading: "Step 2: the service",
      blocks: [
        { kind: "code", caption: "LeaderboardService", code: `@Service
public class LeaderboardService {
    private static final double TIE = 1e10;
    private final StringRedisTemplate redis;
    private final Clock clock;

    public void addScore(String player, long delta) {
        String day = "lb:day:" + LocalDate.now(clock);
        // Read current points, compute new composite score atomically in Lua (see below)
        redis.execute(ADD_SCORE, List.of("lb:all", day), player, String.valueOf(delta),
                String.valueOf(clock.instant().getEpochSecond()));
    }

    public List<Entry> top(String board, int k) {
        var tuples = redis.opsForZSet().reverseRangeWithScores(board, 0, k - 1);
        List<Entry> out = new ArrayList<>();
        long rank = 1;
        for (var t : tuples) out.add(new Entry(rank++, t.getValue(), (long) Math.floor(t.getScore() / TIE)));
        return out;
    }

    public Optional<Entry> rank(String board, String player) {
        Long r = redis.opsForZSet().reverseRank(board, player);
        Double s = redis.opsForZSet().score(board, player);
        return r == null ? Optional.empty() : Optional.of(new Entry(r + 1, player, (long) Math.floor(s / TIE)));
    }
}` },
        { kind: "code", caption: "add_score.lua: atomic update of both boards", code: `-- KEYS[1]=lb:all KEYS[2]=lb:day:<date>  ARGV[1]=player ARGV[2]=delta ARGV[3]=epochSec
local TIE = 1e10
local tieBreak = 9999999999 - tonumber(ARGV[3])
for i, key in ipairs(KEYS) do
  local cur = redis.call('ZSCORE', key, ARGV[1])
  local points = 0
  if cur then points = math.floor(tonumber(cur) / TIE) end
  points = points + tonumber(ARGV[2])
  redis.call('ZADD', key, points * TIE + tieBreak, ARGV[1])
end
redis.call('EXPIRE', KEYS[2], 691200)   -- 8 days
return 1
-- In Redis Cluster both keys need a shared hash tag, e.g. lb:{game}:all and lb:{game}:day:...` },
        { kind: "callout", tone: "info", title: "Simpler variant", md: "If ties don't matter, skip Lua: `ZINCRBY lb:all delta player` and `ZINCRBY lb:day:<date> delta player` in a pipeline, plus `EXPIRE` on the daily key." },
      ],
    },
    {
      heading: "Step 3: controller and concurrency test",
      blocks: [
        { kind: "code", caption: "Controller", code: `@RestController
class LeaderboardController {
    private final LeaderboardService svc;
    @PostMapping("/scores") void add(@RequestBody @Valid ScoreRequest r) { svc.addScore(r.player(), r.delta()); }
    @GetMapping("/top") List<Entry> top(@RequestParam(defaultValue = "10") @Max(100) int k,
                                        @RequestParam(defaultValue = "all") String board) {
        return svc.top(board.equals("all") ? "lb:all" : "lb:day:" + board, k);
    }
    @GetMapping("/rank/{player}") ResponseEntity<Entry> rank(@PathVariable String player) {
        return ResponseEntity.of(svc.rank("lb:all", player));
    }
}` },
        { kind: "code", caption: "Concurrency test with Testcontainers", code: `@Test
void concurrentUpdatesAreNotLost() throws Exception {
    int threads = 50, perThread = 200;
    var pool = Executors.newFixedThreadPool(threads);
    var start = new CountDownLatch(1);
    for (int t = 0; t < threads; t++) pool.submit(() -> {
        start.await();
        for (int i = 0; i < perThread; i++) svc.addScore("asha", 1);
        return null;
    });
    start.countDown();
    pool.shutdown(); pool.awaitTermination(30, TimeUnit.SECONDS);
    assertThat(svc.rank("lb:all", "asha").orElseThrow().points()).isEqualTo(threads * perThread);
}` },
      ],
    },
  ],
  outcomes: { explain: ["Composite scores for tie-breaking", "Per-day keys with TTL instead of reset jobs"], implement: ["Sorted-set leaderboard API", "Atomic multi-board update in Lua", "Concurrency test"], gaps: ["Scaling to billions of players needs sharded boards"] },
  exercises: [
    { level: "Implement", prompt: "Add GET /around/{player}?n=2 returning the player with n neighbours above and below.", solution: "r = ZREVRANK lb:all player; fetch ZREVRANGE lb:all max(0, r-n) r+n WITHSCORES; map to entries with rank = start + index + 1." },
    { level: "Design", prompt: "How would you rebuild the leaderboard if Redis lost all data?", solution: "Replay score events from the durable store (Postgres table or Kafka topic) and re-apply them, or aggregate totals per player per day in SQL and bulk-load with ZADD in batches via pipelining." },
    { level: "Optimize", prompt: "The /top endpoint is called 50k times/second. What would you add?", solution: "Cache the top-100 response in each instance's memory for 1 second (or push updates), so Redis sees a handful of calls per second; serve k ≤ 100 from that cached list." },
  ],
  interview: [
    { q: "Why use a sorted set for a leaderboard?", a: "It keeps members ordered by score with O(log n) updates and rank lookups and O(log n + k) top-k queries, all atomic, which is exactly a leaderboard's workload.", bar: "Mentions complexity." },
    { q: "How do you handle ties?", a: "Encode a tie-breaker (e.g. inverted timestamp) into the score so equal points order by who reached them first, or accept lexicographic member ordering." },
    { q: "How do you implement weekly leaderboards?", a: "One key per period (lb:week:2026-W52) with a TTL; writes go to the current period's key. No reset job needed." },
  ],
  references: [{ title: "Redis docs: Sorted sets (leaderboards)", url: "https://redis.io/docs/latest/develop/data-types/sorted-sets/" }],
};

const RATE_LIMITER: DeepDive = {
  id: "redis-ex-rate-limiter",
  title: "Worked solution: a distributed token-bucket rate limiter",
  minutes: 32,
  goal: "Implement a token bucket in Lua, call it from a Spring filter with EVALSHA, return 429 with Retry-After, choose fail-open or fail-closed, and verify the global limit with two instances.",
  prereqs: ["Lua scripting", "Rate limiting (reliability)"],
  sections: [
    {
      heading: "Step 1: the algorithm",
      blocks: [
        { kind: "prose", md: "A **token bucket** holds up to `capacity` tokens and refills at `rate` tokens per second. Each request takes one token; if none are left, reject. It allows short bursts (up to capacity) while enforcing an average rate.\n\nState per client: `tokens` and `ts` (last refill time) in a hash. On each request: add `(now - ts) * rate` tokens (capped at capacity), then try to take one. All in one Lua script so concurrent instances can't race." },
        { kind: "code", caption: "token_bucket.lua", code: `-- KEYS[1] = rl:{client}   ARGV: capacity, ratePerSec, nowMs, cost
local capacity = tonumber(ARGV[1])
local rate     = tonumber(ARGV[2])
local now      = tonumber(ARGV[3])
local cost     = tonumber(ARGV[4])

local state  = redis.call('HMGET', KEYS[1], 'tokens', 'ts')
local tokens = tonumber(state[1]) or capacity
local ts     = tonumber(state[2]) or now

tokens = math.min(capacity, tokens + (now - ts) / 1000 * rate)
local allowed = 0
local retryAfterMs = 0
if tokens >= cost then
  tokens = tokens - cost
  allowed = 1
else
  retryAfterMs = math.ceil((cost - tokens) / rate * 1000)
end
redis.call('HSET', KEYS[1], 'tokens', tokens, 'ts', now)
redis.call('PEXPIRE', KEYS[1], math.ceil(capacity / rate * 1000) + 1000)
return { allowed, retryAfterMs }` },
      ],
    },
    {
      heading: "Step 2: the Spring filter",
      blocks: [
        { kind: "code", caption: "RateLimitFilter", code: `@Component
public class RateLimitFilter extends OncePerRequestFilter {
    private static final RedisScript<List> SCRIPT =
        RedisScript.of(new ClassPathResource("scripts/token_bucket.lua"), List.class);
    private final StringRedisTemplate redis;
    private final boolean failOpen;      // from config

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        String client = clientId(req);                       // API key, user id, or IP
        try {
            List<Long> r = redis.execute(SCRIPT, List.of("rl:{" + client + "}"),
                    "20", "10", String.valueOf(System.currentTimeMillis()), "1");   // burst 20, 10 req/s
            if (r.get(0) == 0L) {
                res.setStatus(429);
                res.setHeader("Retry-After", String.valueOf(Math.max(1, r.get(1) / 1000)));
                return;
            }
        } catch (DataAccessException redisDown) {
            if (!failOpen) { res.setStatus(503); return; }     // fail-closed
            // fail-open: let the request through, but log/metric it
        }
        chain.doFilter(req, res);
    }
}` },
        { kind: "callout", tone: "info", title: "Clock source", md: "Using each app server's clock is fine if servers are NTP-synced; skew just shifts refill slightly. For stricter behaviour, read time inside Lua with `redis.call('TIME')` so all instances share Redis's clock." },
      ],
    },
    {
      heading: "Step 3: fail-open vs fail-closed, and verification",
      blocks: [
        { kind: "prose", md: "- **Fail-open** (allow when Redis is down): protects availability; right for most user-facing APIs where the limiter is a fairness tool.\n- **Fail-closed** (reject when Redis is down): protects a fragile downstream or costly resource (SMS sending, paid API calls).\n- Add a small **local fallback limiter** (Guava/Bucket4j in memory, limit ÷ instance count) so a Redis outage still gives rough protection.\n\n**Verification:** run two instances behind a load balancer, drive 100 req/s for one client with a load tool (k6/Gatling) for 60 s, and assert accepted ≈ 10/s × 60 + 20 burst ≈ 620 (± 1%) across both instances combined. Then kill Redis and confirm the configured behaviour." },
      ],
    },
  ],
  outcomes: { explain: ["Token bucket refill maths", "Fail-open vs fail-closed"], implement: ["Lua token bucket", "Spring filter with 429 + Retry-After", "Two-instance load test"], gaps: ["Algorithm comparisons are in 'Rate limiting' (reliability)"] },
  exercises: [
    { level: "Implement", prompt: "Make expensive endpoints cost 5 tokens and cheap ones 1.", solution: "Pass cost as ARGV[4] based on the route (e.g. a map from path pattern to cost, or an annotation read by the filter/interceptor). The script already subtracts cost and computes retry-after from it." },
    { level: "Debug", prompt: "Under load, the limiter lets through about twice the configured rate. Code does HGET tokens, computes in Java, then HSET. Why?", solution: "Read-modify-write across round trips races between instances: both read the same token count and both allow. Do the whole refill-and-take in one Lua script (atomic)." },
    { level: "Design", prompt: "Per-tenant limits differ (free: 10 req/s, pro: 100 req/s). Where does the config live?", solution: "Load tenant plans from the database into a local cache (refreshed every minute) and pass capacity and rate as script arguments per request; the Redis key stays per tenant." },
  ],
  interview: [
    { q: "How would you build a distributed rate limiter?", a: "Store per-client limiter state in Redis and update it atomically with a Lua script (token bucket or sliding window), call it from a gateway or filter, return 429 with Retry-After, and decide fail-open or fail-closed with a local fallback.", bar: "Atomic update across instances." },
    { q: "Token bucket vs fixed window?", a: "Fixed window is simplest but allows bursts of 2× at window edges. Token bucket smooths to an average rate while allowing controlled bursts." },
    { q: "Fail-open or fail-closed?", a: "Fail-open when availability matters more than strict limits (most APIs); fail-closed when the protected resource is fragile or expensive. Often with a local approximate limiter as backup." },
  ],
  references: [
    { title: "Stripe engineering: Scaling your API with rate limiters", url: "https://stripe.com/blog/rate-limiters" },
    { title: "Redis docs: Scripting with Lua", url: "https://redis.io/docs/latest/develop/interact/programmability/eval-intro/" },
  ],
};

const SPRING_CACHE: DeepDive = {
  id: "redis-ex-spring-cache",
  title: "Worked solution: a Redis caching layer in Spring Boot, measured",
  minutes: 28,
  goal: "Add Redis-backed caching with Spring Cache, per-cache TTLs and JSON serialisation, evict on writes, avoid the self-invocation trap, and prove the impact with hit-ratio and latency metrics.",
  prereqs: ["Cache-aside", "Spring Boot basics"],
  sections: [
    {
      heading: "Step 1: dependencies and configuration",
      blocks: [
        { kind: "code", caption: "pom.xml and application.yml", code: `<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-data-redis</artifactId>
</dependency>
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-cache</artifactId>
</dependency>

spring:
  data.redis:
    host: localhost
    port: 6379
    timeout: 200ms
  cache:
    type: redis
    redis:
      enable-statistics: true        # exposes cache.gets{result=hit|miss} metrics` },
        { kind: "code", caption: "Per-cache TTLs and JSON values", code: `@Configuration
@EnableCaching
class CacheConfig {
    @Bean
    RedisCacheManagerBuilderCustomizer caches() {
        var json = RedisSerializationContext.SerializationPair
            .fromSerializer(new GenericJackson2JsonRedisSerializer());
        var base = RedisCacheConfiguration.defaultCacheConfig()
            .serializeValuesWith(json)
            .disableCachingNullValues()
            .prefixCacheNameWith("v1:");
        return b -> b
            .withCacheConfiguration("product", base.entryTtl(Duration.ofMinutes(10)))
            .withCacheConfiguration("category", base.entryTtl(Duration.ofHours(1)))
            .withCacheConfiguration("price", base.entryTtl(Duration.ofSeconds(30)));
    }
}` },
      ],
    },
    {
      heading: "Step 2: annotate reads and writes",
      blocks: [
        { kind: "code", caption: "ProductService", code: `@Service
public class ProductService {
    @Cacheable(cacheNames = "product", key = "#id", sync = true)   // sync: one load per key per JVM
    public ProductDto get(long id) { return mapper.toDto(repo.findById(id).orElseThrow()); }

    @CacheEvict(cacheNames = "product", key = "#id")
    @Transactional
    public void rename(long id, String name) { repo.findById(id).orElseThrow().setName(name); }

    @Caching(evict = {
        @CacheEvict(cacheNames = "product", key = "#id"),
        @CacheEvict(cacheNames = "category", allEntries = true)    // use sparingly
    })
    @Transactional
    public void moveToCategory(long id, long categoryId) { ... }
}` },
        { kind: "callout", tone: "warn", title: "Self-invocation", md: "Calling `this.get(id)` from another method in `ProductService` bypasses the proxy, so no caching happens. Call it from another bean, or inject the bean into itself (`@Lazy` self-reference) as a last resort." },
        { kind: "prose", md: "**Cache DTOs, not JPA entities**: entities carry lazy proxies and Hibernate state that don't serialise cleanly and may leak more data than intended. Version your cache prefix (`v1:`) so changing the DTO shape doesn't break deserialisation of old entries." },
      ],
    },
    {
      heading: "Step 3: measure",
      blocks: [
        { kind: "prose", md: "1. Expose Micrometer metrics (`/actuator/prometheus`): `cache_gets_total{cache=\"product\",result=\"hit\"|\"miss\"}` and `http_server_requests_seconds`.\n2. Run a load test (k6/Gatling) with a realistic id distribution (e.g. 80% of traffic on 20% of products) before and after enabling caching.\n3. Report: hit ratio = hits / (hits + misses); p50/p95 latency; DB query rate.\n\nTypical result: hit ratio 85–95%, p95 dropping from ~40 ms (DB) to ~3 ms, DB QPS down by an order of magnitude. If the hit ratio is low, check TTLs, key design and whether traffic is too spread out to benefit." },
      ],
    },
  ],
  outcomes: { explain: ["Spring Cache abstraction with Redis", "Why cache DTOs and version prefixes"], implement: ["Per-cache TTLs", "@Cacheable/@CacheEvict/@Caching", "Hit-ratio and latency measurement"], gaps: ["Stampede protection across instances is in 'Cache stampede'"] },
  exercises: [
    { level: "Debug", prompt: "After adding @Cacheable, the cache stays empty. The method is called from a @Scheduled method in the same class. Why?", solution: "Self-invocation: the scheduled method calls the cached method on `this`, bypassing the Spring proxy, so the cache interceptor never runs. Move one of the methods to another bean." },
    { level: "Debug", prompt: "Deserialisation errors appear right after a deploy that added a field to ProductDto. Fix and prevent.", solution: "Old cached JSON lacks or mismatches the new shape (or class name changed). Bump the cache prefix (v1 → v2) on incompatible changes, configure Jackson to ignore unknown properties, and keep TTLs so old entries age out." },
    { level: "Design", prompt: "Prices change often and must be at most 30 s stale; descriptions change rarely. How do you configure caching?", solution: "Separate caches: `price` with a 30-second TTL (or no cache plus a fast query), and `product` description data with a long TTL and eviction on update." },
  ],
  interview: [
    { q: "How do you add Redis caching to a Spring Boot service?", a: "spring-boot-starter-data-redis + @EnableCaching, a RedisCacheManager with per-cache TTLs and JSON serialisation, @Cacheable on reads, @CacheEvict on writes, and metrics to confirm hit ratio and latency gains.", bar: "Mentions TTLs and measurement." },
    { q: "What are common pitfalls with @Cacheable?", a: "Self-invocation bypassing the proxy, caching JPA entities, missing evictions on some write paths, no TTL, keys that collide across methods, and serialisation breaking on class changes." },
    { q: "What does sync = true do?", a: "Ensures that within one JVM only one thread computes the value for a missing key while others wait, reducing duplicate loads. It doesn't coordinate across instances." },
  ],
  references: [
    { title: "Spring Boot docs: Caching (Redis)", url: "https://docs.spring.io/spring-boot/reference/io/caching.html" },
  ],
};

const DIST_LOCK: DeepDive = {
  id: "redis-ex-distributed-lock",
  title: "Worked solution: a settlement-job lock with fencing tokens",
  minutes: 30,
  goal: "Protect a daily settlement job across instances with a Redis lease lock, issue fencing tokens, enforce them at the database, and prove a paused stale holder can't corrupt data.",
  prereqs: ["Distributed locks", "Lua scripting"],
  sections: [
    {
      heading: "Step 1: lock with a fencing token",
      blocks: [
        { kind: "code", caption: "acquire.lua: lock + monotonically increasing token", code: `-- KEYS[1] = lock:settlement   KEYS[2] = fence:settlement   ARGV[1] = owner   ARGV[2] = ttlMs
if redis.call('SET', KEYS[1], ARGV[1], 'NX', 'PX', ARGV[2]) then
  return redis.call('INCR', KEYS[2])      -- fencing token for this grant
end
return 0
-- Cluster: use a hash tag so both keys share a slot: lock:{settlement}, fence:{settlement}` },
        { kind: "code", caption: "release.lua", code: `if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end
return 0` },
      ],
    },
    {
      heading: "Step 2: enforce the token at the resource",
      blocks: [
        { kind: "code", caption: "The database rejects stale tokens", code: `CREATE TABLE settlement_runs (
  run_date     date PRIMARY KEY,
  fence_token  bigint NOT NULL,
  status       text NOT NULL,
  updated_at   timestamptz NOT NULL DEFAULT now()
);

-- Every write by the job carries its token; a lower token loses.
INSERT INTO settlement_runs(run_date, fence_token, status)
VALUES (:date, :token, 'RUNNING')
ON CONFLICT (run_date) DO UPDATE
  SET fence_token = EXCLUDED.fence_token, status = EXCLUDED.status, updated_at = now()
  WHERE settlement_runs.fence_token < EXCLUDED.fence_token;
-- rows affected = 0  => a newer holder exists: abort` },
        { kind: "code", caption: "The job", code: `@Scheduled(cron = "0 0 2 * * *")
public void settle() {
    String owner = hostname() + ":" + UUID.randomUUID();
    Long token = redis.execute(ACQUIRE, List.of("lock:{settlement}", "fence:{settlement}"), owner, "600000");
    if (token == null || token == 0L) return;                    // another instance has it
    try {
        if (!claimRun(LocalDate.now(), token)) return;            // fenced out
        for (Batch b : batches()) {
            settleBatch(b, token);                                // each write includes 'AND fence_token = :token' check
        }
        markDone(LocalDate.now(), token);
    } finally {
        redis.execute(RELEASE, List.of("lock:{settlement}"), owner);
    }
}` },
      ],
    },
    {
      heading: "Step 3: prove it with a simulated pause",
      blocks: [
        { kind: "trace", caption: "Test scenario", steps: [
          "Instance A acquires the lock with TTL 2 s and gets token 41; writes RUNNING with token 41.",
          "Test pauses A for 3 s (a latch in the job, simulating GC).",
          "Lock expires; instance B acquires it, gets token 42, writes RUNNING with token 42 and starts settling.",
          "A resumes and tries to write a batch with token 41: the WHERE fence_token check fails, 0 rows updated, A aborts.",
          "Assert: only B's writes exist; A logged 'fenced out'.",
        ] },
        { kind: "callout", tone: "info", title: "Belt and braces", md: "Make each batch idempotent too (unique key per merchant per date), so even a bug in fencing can't double-pay. Locks reduce duplicate work; constraints guarantee correctness." },
      ],
    },
  ],
  outcomes: { explain: ["Why fencing tokens are needed with leases"], implement: ["Lock + INCR token in Lua", "Token-checked database writes", "Pause simulation test"], gaps: ["Consensus-based alternatives (etcd, ZooKeeper) are in distributed systems"] },
  exercises: [
    { level: "Implement", prompt: "Add lease renewal for a job that may take longer than the TTL.", solution: "A background scheduled task every ttl/3 runs a Lua script: if GET lock == owner then PEXPIRE lock ttl. Stop renewing when the job finishes or if renewal fails (then abort the job). Fencing still protects against pauses." },
    { level: "Understand", prompt: "Why put the INCR for the token inside the same script as the SET NX?", solution: "So a token is issued only to a successful acquirer and tokens strictly increase with each grant; doing them separately could issue tokens to non-holders or out of order." },
    { level: "Design", prompt: "Could you drop Redis entirely and use Postgres for this lock?", solution: "Yes: `pg_try_advisory_lock(hashtext('settlement'))` held for the session, or a row in a locks table updated with a lease and version. Since the job writes to Postgres anyway, a DB lock plus constraints is often simpler and stronger." },
  ],
  interview: [
    { q: "How do you make sure only one instance runs a scheduled job?", a: "A lease lock (Redis SET NX PX with a token, or ShedLock backed by a DB/Redis), released with compare-and-delete, plus idempotent job logic or fencing tokens so a stale holder can't do damage.", bar: "Mentions what happens when the lease expires." },
    { q: "What is ShedLock?", a: "A Java library that ensures scheduled tasks run at most once at a time across nodes, storing locks in a database, Redis, Mongo or ZooKeeper with lockAtMostFor/lockAtLeastFor durations." },
    { q: "Where must a fencing token be checked?", a: "At the protected resource (database, storage service) on every write, rejecting tokens lower than the highest seen. Checking only in the client is useless." },
  ],
  references: [
    { title: "Martin Kleppmann: How to do distributed locking (fencing)", url: "https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html" },
    { title: "ShedLock on GitHub", url: "https://github.com/lukas-krecan/ShedLock" },
  ],
};

const SESSION: DeepDive = {
  id: "redis-ex-session-store",
  title: "Worked solution: Redis-backed sessions with Spring Session",
  minutes: 24,
  goal: "Make a stateful Spring app scale horizontally without sticky sessions using Spring Session Data Redis, configure timeouts and cookies, and inspect what's stored.",
  prereqs: ["Redis hashes", "TTL and expiration"],
  sections: [
    {
      heading: "Step 1: why sessions break when you scale",
      blocks: [
        { kind: "prose", md: "By default a servlet container keeps `HttpSession` in the memory of one instance. With two instances behind a load balancer, a user logs in on A; the next request lands on B, which has no session, so they're logged out. Sticky sessions hide this but break on deploys and uneven load.\n\n**Fix:** store sessions in Redis so any instance can read them." },
        { kind: "code", caption: "Setup", code: `<dependency>
  <groupId>org.springframework.session</groupId>
  <artifactId>spring-session-data-redis</artifactId>
</dependency>

spring:
  session:
    timeout: 30m                    # idle timeout
    redis:
      namespace: myapp:session
      flush-mode: on-save
  data.redis:
    host: redis
    port: 6379

server:
  servlet:
    session:
      cookie:
        http-only: true
        secure: true
        same-site: lax
        name: SESSION` },
      ],
    },
    {
      heading: "Step 2: verify across instances",
      blocks: [
        { kind: "trace", caption: "Test plan", steps: [
          "Run two instances (ports 8081, 8082) behind nginx round-robin with no stickiness.",
          "Log in; the response sets the SESSION cookie.",
          "Call /me 10 times: requests alternate between instances, and every call returns the user.",
          "Stop instance A: the user stays logged in via B.",
          "Wait past the idle timeout: the next call is unauthenticated.",
        ] },
        { kind: "code", caption: "What's in Redis", code: `redis-cli --scan --pattern 'myapp:session:*' | head
# myapp:session:sessions:7b1c...            (hash: creationTime, lastAccessedTime,
#                                             maxInactiveInterval, sessionAttr:SPRING_SECURITY_CONTEXT ...)
# myapp:session:sessions:expires:7b1c...    (helper key for expiry events, with the default repository)
TTL myapp:session:sessions:7b1c...` },
      ],
    },
    {
      heading: "Step 3: production concerns",
      blocks: [
        { kind: "prose", md: "- **Keep sessions small**: store ids, not whole objects; big sessions cost memory and serialisation time on every request.\n- **Serialisation**: default JDK serialisation breaks when classes change; configure JSON (`GenericJackson2JsonRedisSerializer` via a `springSessionDefaultRedisSerializer` bean).\n- **Durability**: sessions are annoying to lose, so use a replica with failover and AOF `everysec`.\n- **Logout everywhere**: `FindByIndexNameSessionRepository` finds all sessions for a username so you can invalidate them on password change.\n- **Alternative**: stateless JWTs avoid server-side sessions but make revocation harder; many apps combine short-lived JWTs with a Redis deny-list." },
      ],
    },
  ],
  outcomes: { explain: ["Why in-memory sessions break horizontal scaling"], implement: ["Spring Session Data Redis config", "Secure cookie settings", "Cross-instance verification"], gaps: ["JWT vs sessions trade-offs belong to auth design"] },
  exercises: [
    { level: "Implement", prompt: "Invalidate all sessions of a user when they change their password.", solution: "Use FindByIndexNameSessionRepository: findByPrincipalName(username) returns their sessions; call deleteById for each (except optionally the current one)." },
    { level: "Debug", prompt: "After a deploy, all users are logged out with SerializationException in logs. Why?", solution: "Session attributes were stored with JDK serialisation and a class changed (serialVersionUID mismatch), so old sessions can't be read. Use JSON serialisation and keep session contents to simple types." },
    { level: "Design", prompt: "Sticky sessions vs Redis sessions: give one reason for each.", solution: "Sticky: no extra infrastructure, lowest latency. Redis: users survive instance restarts and deploys, load balances evenly, and enables autoscaling and global logout." },
  ],
  interview: [
    { q: "How do you scale a stateful web app horizontally?", a: "Externalise session state to a shared store like Redis (Spring Session), or go stateless with tokens. Avoid relying on sticky sessions, which break on deploys and failures.", bar: "Names the shared store." },
    { q: "What should you store in a session?", a: "Small identifiers and security context, not large objects or cached data. Large sessions increase memory and per-request latency." },
    { q: "How does Spring Session expire sessions in Redis?", a: "Session hashes get a TTL based on maxInactiveInterval, refreshed on access; the indexed repository also keeps helper keys to publish expiry events." },
  ],
  references: [{ title: "Spring Session docs: Redis", url: "https://docs.spring.io/spring-session/reference/configuration/redis.html" }],
};

const STAMPEDE_EX: DeepDive = {
  id: "redis-ex-stampede",
  title: "Worked solution: reproduce and fix a cache stampede",
  minutes: 30,
  goal: "Reproduce a stampede on a hot key, measure DB hits per expiry, fix it with a rebuild lock plus stale-while-revalidate, and compare DB load and p99 latency.",
  prereqs: ["Cache stampede", "Lua scripting"],
  sections: [
    {
      heading: "Step 1: reproduce",
      blocks: [
        { kind: "code", caption: "Naive cache-aside around a 200 ms query", code: `AtomicLong dbHits = new AtomicLong();

String naive(String key) {
    String v = redis.opsForValue().get(key);
    if (v != null) return v;
    dbHits.incrementAndGet();
    v = slowQuery();                                   // sleeps 200 ms
    redis.opsForValue().set(key, v, Duration.ofSeconds(5));
    return v;
}

@Test
void stampede() throws Exception {
    redis.delete("hot");
    var start = new CountDownLatch(1);
    var pool = Executors.newFixedThreadPool(500);
    for (int i = 0; i < 500; i++) pool.submit(() -> { start.await(); return naive("hot"); });
    start.countDown(); pool.shutdown(); pool.awaitTermination(10, TimeUnit.SECONDS);
    System.out.println("DB hits: " + dbHits.get());   // typically 400-500
}` },
      ],
    },
    {
      heading: "Step 2: fix with stale-while-revalidate + rebuild lock",
      blocks: [
        { kind: "code", caption: "Envelope with soft expiry", code: `record Envelope(String data, long softExpiresAtMs) {}

String protectedGet(String key) {
    Envelope e = read(key);                                       // JSON from Redis, hard TTL = 10 min
    long now = System.currentTimeMillis();
    if (e != null && now < e.softExpiresAtMs()) return e.data();  // fresh

    boolean leader = Boolean.TRUE.equals(redis.opsForValue()
        .setIfAbsent("rebuild:" + key, "1", Duration.ofSeconds(5)));
    if (e != null) {                                              // stale but present
        if (leader) refreshAsync(key);                            // one background rebuild
        return e.data();                                          // everyone gets stale data instantly
    }
    if (leader) return rebuild(key);                              // cold start: leader loads
    return waitForValue(key, Duration.ofMillis(500))              // followers poll briefly
        .orElseGet(() -> rebuild(key));                           // fallback
}

String rebuild(String key) {
    dbHits.incrementAndGet();
    String v = slowQuery();
    write(key, new Envelope(v, System.currentTimeMillis() + 5_000), Duration.ofMinutes(10));
    redis.delete("rebuild:" + key);
    return v;
}` },
      ],
    },
    {
      heading: "Step 3: compare",
      blocks: [
        { kind: "prose", md: "| Metric (500 concurrent requests at expiry) | Naive | Protected |\n|---|---|---|\n| DB hits per expiry | ~450 | 1 |\n| p50 latency | ~200 ms | ~2 ms |\n| p99 latency | 600+ ms (DB contention) | ~5 ms (stale served) |\n| Cold start (no value at all) | ~450 DB hits | 1 DB hit, followers wait ≤ 500 ms |\n\nExplain the trade-off in your write-up: users may see data up to (soft TTL + rebuild time) old, in exchange for a flat DB load and fast responses." },
      ],
    },
  ],
  outcomes: { explain: ["Why naive cache-aside stampedes"], implement: ["Load test that counts DB hits", "Soft-expiry envelope with rebuild lock"], gaps: ["Probabilistic early refresh (XFetch) is an alternative"] },
  exercises: [
    { level: "Implement", prompt: "Replace the fixed soft TTL with probabilistic early refresh (XFetch).", solution: "Store delta (rebuild duration) and expiry. On read, refresh if `now - delta * beta * ln(random()) >= expiry` (beta≈1). Hot keys almost always refresh before expiry, and only occasionally does a request trigger the rebuild." },
    { level: "Debug", prompt: "After the fix, DB hits are still ~30 per expiry with 30 app instances. Why?", solution: "The rebuild lock is in-process (e.g. sync=true) rather than in Redis, so each instance rebuilds once. Use the Redis SET NX lock shown so only one instance rebuilds." },
    { level: "Understand", prompt: "Why does the rebuild lock need a TTL?", solution: "If the leader crashes mid-rebuild, the lock would block rebuilds forever; the TTL lets another request take over after a few seconds." },
  ],
  interview: [
    { q: "How did you verify the stampede fix?", a: "A concurrent load test at the moment of expiry counting DB calls and latency percentiles before and after: DB hits per expiry dropped from hundreds to one, p99 from hundreds of ms to single digits.", bar: "Quantifies results." },
    { q: "What's the cost of stale-while-revalidate?", a: "Users can see slightly outdated data during the refresh window; you need a soft/hard TTL design and background refresh logic." },
    { q: "When would you not serve stale data?", a: "When correctness matters more than speed: account balances, stock at checkout, permissions. Use a lock and make followers wait, or skip caching." },
  ],
  references: [{ title: "Vattani et al.: Optimal probabilistic cache stampede prevention", url: "https://cseweb.ucsd.edu/~avattani/papers/cache_stampede.pdf" }],
};

const FAILURES: DeepDive = {
  id: "redis-ex-failures",
  title: "Worked solution: graceful degradation when Redis fails",
  minutes: 32,
  goal: "Keep a service within its SLO when Redis is slow or down: tight timeouts, a circuit breaker with DB fallback, a bulkhead protecting the database, and a chaos test that proves it.",
  prereqs: ["Cache avalanche", "Circuit breakers (reliability)"],
  sections: [
    {
      heading: "Step 1: fail fast",
      blocks: [
        { kind: "code", caption: "Lettuce timeouts", code: `spring:
  data:
    redis:
      timeout: 150ms            # command timeout
      connect-timeout: 200ms
      lettuce:
        pool:
          max-active: 32
          max-wait: 50ms        # don't queue forever for a connection` },
        { kind: "prose", md: "Without timeouts, a hung Redis makes every request thread wait seconds; Tomcat's thread pool fills and the whole service stops, even endpoints that don't use Redis. With 150 ms timeouts, each failed cache call costs at most 150 ms." },
      ],
    },
    {
      heading: "Step 2: circuit breaker and bulkhead",
      blocks: [
        { kind: "code", caption: "Resilience4j around the cache and the database", code: `resilience4j:
  circuitbreaker:
    instances:
      redis:
        sliding-window-size: 50
        failure-rate-threshold: 50          # open after 50% failures
        slow-call-duration-threshold: 100ms
        slow-call-rate-threshold: 80
        wait-duration-in-open-state: 10s
        permitted-number-of-calls-in-half-open-state: 5
  bulkhead:
    instances:
      productDb:
        max-concurrent-calls: 40            # what the DB can safely take from this instance
        max-wait-duration: 20ms

@Service
class ProductReader {
    @CircuitBreaker(name = "redis", fallbackMethod = "fromDb")
    public ProductDto get(long id) {
        return cache.get(id).orElseGet(() -> fromDb(id, null));
    }

    @Bulkhead(name = "productDb", fallbackMethod = "degraded")
    public ProductDto fromDb(long id, Throwable cause) {
        return mapper.toDto(repo.findById(id).orElseThrow());
    }

    public ProductDto degraded(long id, Throwable cause) {
        return localCache.getIfPresent(id) != null ? localCache.getIfPresent(id)   // tiny Caffeine cache
                : ProductDto.placeholder(id);                                       // 'details temporarily unavailable'
    }
}` },
        { kind: "callout", tone: "info", title: "Why both", md: "The circuit breaker stops wasting time on a dead Redis. The bulkhead stops the sudden flood of cache misses from overwhelming the database. Without the bulkhead, a Redis outage becomes a database outage." },
      ],
    },
    {
      heading: "Step 3: chaos test",
      blocks: [
        { kind: "trace", caption: "Experiment plan", steps: [
          "Baseline: 2,000 req/s for 5 minutes; record error rate, p99 latency, DB QPS. Expect 95% cache hits.",
          "Minute 2: stop the Redis container (or add 2 s latency with toxiproxy).",
          "Observe: the circuit opens within seconds; requests go to the DB up to the bulkhead limit; overflow gets degraded responses.",
          "Check the SLO: error rate (5xx) under the threshold, p99 within target; DB CPU stays below its limit.",
          "Minute 4: restart Redis. The breaker goes half-open, probes succeed, closes; the cache refills and DB QPS returns to baseline.",
          "Write up the numbers and any surprises (e.g. connection pool settings, cold-cache refill rate).",
        ] },
        { kind: "prose", md: "Track metrics: `resilience4j_circuitbreaker_state`, bulkhead available permits, cache hit ratio, DB connections in use, HTTP error rate by endpoint. Alert on the breaker being open for more than a minute." },
      ],
    },
  ],
  outcomes: { explain: ["Why timeouts come first", "Circuit breaker vs bulkhead roles"], implement: ["Lettuce timeouts", "Resilience4j breaker + bulkhead + degraded fallback", "Chaos test plan"], gaps: ["General resilience patterns are in the reliability module"] },
  exercises: [
    { level: "Debug", prompt: "When Redis went down, the whole service including /health stopped responding. Why?", solution: "No (or very long) Redis timeouts: request threads blocked waiting on Redis until the Tomcat pool was exhausted, so even endpoints not using Redis couldn't get a thread. Set short timeouts and a circuit breaker." },
    { level: "Design", prompt: "Which endpoints should fail-closed vs degrade when Redis (rate limiter + cache) is down?", solution: "Product pages and search: degrade (DB fallback with bulkhead, placeholders). Rate-limited costly actions like sending OTP SMS: fail-closed or use a strict local limiter. Login/session: needs the session store, so prioritise Redis HA there." },
    { level: "Implement", prompt: "How do you size the bulkhead's max-concurrent-calls?", solution: "From the database's safe capacity divided across instances: if the DB handles ~400 concurrent queries comfortably and you run 10 instances, about 40 per instance, adjusted with load tests and DB connection pool size." },
  ],
  interview: [
    { q: "How do you make a service resilient to a cache outage?", a: "Short client timeouts, a circuit breaker that bypasses the cache, a bulkhead or rate limit protecting the database from the miss flood, degraded responses and small local caches, HA for Redis, and chaos tests to verify.", bar: "Protects the database, not just the caller." },
    { q: "What does a bulkhead do?", a: "Limits how many concurrent calls go to a dependency, isolating failures so one slow or overloaded dependency can't consume all threads or overwhelm the downstream." },
    { q: "How do you test this?", a: "Inject failures under realistic load (kill Redis, add latency with toxiproxy), measure error rate, latency and DB load against the SLO, and verify automatic recovery." },
  ],
  references: [
    { title: "Resilience4j on GitHub", url: "https://github.com/resilience4j/resilience4j" },
    { title: "Toxiproxy (network fault injection)", url: "https://github.com/Shopify/toxiproxy" },
  ],
};

export const REDIS_DIVES_4: DeepDive[] = [LEADERBOARD, RATE_LIMITER, SPRING_CACHE, DIST_LOCK, SESSION, STAMPEDE_EX, FAILURES];
