import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   BACKEND (part 2) — Spring & persistence
   Boot internals, DI, transactions, Hibernate, query execution, pooling
   ════════════════════════════════════════════════════════════════════ */

const BOOT: DeepDive = {
  id: "be-spring-internals",
  title: "Spring Boot internals: auto-configuration and the context lifecycle",
  minutes: 22,
  goal: "Explain what @SpringBootApplication does, how auto-configuration uses @Conditional annotations, the application context and bean lifecycle, the embedded server, and how to write your own starter.",
  prereqs: ["Dependency injection"],
  sections: [
    {
      heading: "Start here: why it 'just works'",
      blocks: [
        { kind: "prose", md: "Add `spring-boot-starter-web` and a `main` method, and you get Tomcat on port 8080, JSON serialisation, error pages and metrics. No XML. That's **auto-configuration**: Boot ships hundreds of `@Configuration` classes that each say 'create this bean *if* these conditions hold'.\n\n**Analogy.** A smart hotel room: if it detects your phone (a class on the classpath), it turns on the charger; if you've brought your own lamp (your own bean), it doesn't put out its own." },
        { kind: "prose", md: "`@SpringBootApplication` = `@SpringBootConfiguration` (a `@Configuration`) + `@ComponentScan` (find your `@Component`s in this package and below) + `@EnableAutoConfiguration` (load auto-config classes listed in `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports` of every jar)." },
      ],
    },
    {
      heading: "Conditions decide everything",
      blocks: [
        { kind: "code", caption: "How a DataSource gets created (simplified)", code: `@AutoConfiguration(before = SqlInitializationAutoConfiguration.class)
@ConditionalOnClass({ DataSource.class, EmbeddedDatabaseType.class })   // JDBC on classpath?
@EnableConfigurationProperties(DataSourceProperties.class)               // binds spring.datasource.*
public class DataSourceAutoConfiguration {

  @Bean
  @ConditionalOnMissingBean(DataSource.class)                            // you didn't define one
  @ConditionalOnProperty(prefix = "spring.datasource", name = "url")
  HikariDataSource dataSource(DataSourceProperties props) {
    return props.initializeDataSourceBuilder().type(HikariDataSource.class).build();
  }
}` },
        { kind: "prose", md: "Common conditions: `@ConditionalOnClass`, `@ConditionalOnMissingBean` (back off if the user defined one), `@ConditionalOnProperty`, `@ConditionalOnWebApplication`, `@ConditionalOnBean`.\n\n**Debugging**: run with `--debug` (or `debug=true`) to print the **condition evaluation report**: which auto-configs matched and why others didn't. Actuator's `/actuator/conditions` and `/actuator/beans` show the same at runtime.\n\n**Writing a starter**: put your `@AutoConfiguration` class in a module, register it in `AutoConfiguration.imports`, guard beans with `@ConditionalOnMissingBean`, bind settings with `@ConfigurationProperties`, and ship a `-starter` module that depends on it plus required libraries." },
      ],
    },
    {
      heading: "Startup and bean lifecycle",
      blocks: [
        { kind: "trace", caption: "What happens in SpringApplication.run()", steps: [
          "Create the Environment: load application.yml, profiles, env vars, command-line args (with a defined precedence).",
          "Create the ApplicationContext (servlet or reactive) and register bean definitions from component scanning and auto-config.",
          "BeanFactoryPostProcessors run (e.g. property placeholder resolution, @Configuration class processing).",
          "Instantiate singletons: constructor → dependency injection → Aware callbacks → BeanPostProcessors (before init) → @PostConstruct / afterPropertiesSet → BeanPostProcessors (after init, where AOP proxies for @Transactional/@Async are created).",
          "Embedded Tomcat/Jetty/Netty starts; ApplicationReadyEvent fires; readiness state becomes ACCEPTING_TRAFFIC.",
          "On shutdown (SIGTERM): graceful shutdown waits for in-flight requests, then @PreDestroy and destroy methods run.",
        ] },
        { kind: "callout", tone: "info", title: "Why proxies matter", md: "Many Spring features (`@Transactional`, `@Async`, `@Cacheable`, security annotations) work by wrapping your bean in a proxy during post-processing. Calls that bypass the proxy (self-invocation) skip the feature." },
      ],
    },
  ],
  outcomes: { explain: ["@SpringBootApplication parts", "Conditional auto-configuration", "Context and bean lifecycle", "Where proxies come from"], implement: ["Condition evaluation report", "A custom starter"], gaps: ["Transactions in depth: Spring transactions lesson"] },
  exercises: [
    { level: "Understand", prompt: "How does Spring decide to create a DataSource bean?", solution: "DataSourceAutoConfiguration applies only if JDBC classes are on the classpath; it creates a HikariDataSource from spring.datasource.* properties only if you haven't defined your own DataSource bean (@ConditionalOnMissingBean)." },
    { level: "Implement", prompt: "How would you write your own starter for an internal audit client?", solution: "Create an autoconfigure module with @AutoConfiguration AuditAutoConfiguration, @ConfigurationProperties(prefix=\"audit\"), beans marked @ConditionalOnMissingBean and @ConditionalOnProperty(audit.enabled), registered in META-INF/spring/...AutoConfiguration.imports; then a starter module depending on it and the client library." },
    { level: "Debug", prompt: "Your custom ObjectMapper bean breaks Boot's JSON settings (dates now serialised as numbers). Why?", solution: "Defining your own ObjectMapper makes JacksonAutoConfiguration back off (@ConditionalOnMissingBean), so Boot's spring.jackson.* customisations aren't applied. Instead, define a Jackson2ObjectMapperBuilderCustomizer bean to tweak Boot's mapper." },
  ],
  interview: [
    { q: "How does Spring Boot auto-configuration work?", a: "@EnableAutoConfiguration loads configuration classes listed in AutoConfiguration.imports; each is guarded by @Conditional annotations (class present, bean missing, property set) so beans are created only when appropriate and back off when you define your own.", bar: "Mentions conditions and backing off." },
    { q: "Describe the bean lifecycle.", a: "Instantiate, inject dependencies, Aware callbacks, BeanPostProcessor before-init, init methods (@PostConstruct), BeanPostProcessor after-init (proxies), in use, then @PreDestroy/destroy on shutdown." },
    { q: "How do you see why an auto-configuration didn't apply?", a: "Start with --debug for the condition evaluation report, or check /actuator/conditions." },
  ],
  references: [
    { title: "Spring Boot docs: Creating your own auto-configuration", url: "https://docs.spring.io/spring-boot/reference/features/developing-auto-configuration.html" },
    { title: "Spring Boot docs: SpringApplication", url: "https://docs.spring.io/spring-boot/reference/features/spring-application.html" },
  ],
};

const DI: DeepDive = {
  id: "be-di",
  title: "Dependency injection: the container builds your objects",
  minutes: 18,
  goal: "Explain inversion of control and DI, why constructor injection is preferred, bean scopes and the singleton-depends-on-prototype problem, resolving multiple candidates, and why circular dependencies signal a design issue.",
  prereqs: ["SOLID (dependency inversion)"],
  sections: [
    {
      heading: "Start here: don't build what you need, ask for it",
      blocks: [
        { kind: "prose", md: "Without DI, `OrderService` does `new PaymentClient(new HttpClient(...), config)`. It's welded to that implementation and hard to test.\n\nWith **dependency injection**, `OrderService` declares what it needs in its constructor; a container (Spring's ApplicationContext) creates objects (**beans**) and passes them in. This is **inversion of control**: the framework controls object creation, your class just declares dependencies.\n\n**Analogy.** A chef doesn't grow vegetables or forge knives; the restaurant supplies them. The chef can switch suppliers (test doubles) without changing recipes." },
        { kind: "code", caption: "Constructor injection", code: `@Service
public class OrderService {
  private final PaymentGateway payments;     // final: immutable, always set
  private final OrderRepository orders;

  public OrderService(PaymentGateway payments, OrderRepository orders) {   // single constructor: no @Autowired needed
    this.payments = payments;
    this.orders = orders;
  }
}

// In a unit test: no Spring needed
var service = new OrderService(new FakePaymentGateway(), new InMemoryOrderRepository());` },
      ],
    },
    {
      heading: "Injection styles, scopes and qualifiers",
      blocks: [
        { kind: "prose", md: "**Constructor vs field vs setter injection:**\n- Constructor: dependencies are explicit, `final`, object is always valid, easy to test, circular dependencies fail fast. **Preferred.**\n- Field (`@Autowired private X x;`): hidden dependencies, can't be final, needs reflection or Spring to test, encourages classes with too many dependencies.\n- Setter: for truly optional dependencies.\n\n**Scopes:** `singleton` (default, one per context; must be thread-safe and stateless), `prototype` (new instance per lookup), `request`, `session`, `application` (web).\n\n**Singleton depends on prototype**: the prototype is injected **once** when the singleton is created, so you effectively get one shared instance. Fix: inject `ObjectProvider<T>` and call `getObject()` each time, use `@Lookup` methods, or a scoped proxy.\n\n**Multiple candidates** (two `PaymentGateway` beans): use `@Primary` for the default, `@Qualifier(\"razorpay\")` to choose, or inject `List<PaymentGateway>` / `Map<String, PaymentGateway>` for strategy-style selection." },
        { kind: "code", caption: "Strategy selection via a map of beans", code: `@Service
public class PaymentRouter {
  private final Map<String, PaymentGateway> gateways;   // bean name -> bean
  public PaymentRouter(Map<String, PaymentGateway> gateways) { this.gateways = gateways; }

  public PaymentGateway forMethod(String method) {      // "upi", "card", ...
    return Optional.ofNullable(gateways.get(method + "Gateway"))
        .orElseThrow(() -> new IllegalArgumentException("Unsupported: " + method));
  }
}` },
      ],
    },
    {
      heading: "Circular dependencies",
      blocks: [
        { kind: "prose", md: "If A needs B and B needs A, constructor injection fails at startup (Spring Boot 2.6+ also forbids field-injection cycles by default). That's a feature: cycles mean responsibilities are tangled.\n\nFixes: extract the shared logic into a third class C that both use; invert one dependency with an event (`ApplicationEventPublisher`) or an interface; merge the two if they're really one concept. `@Lazy` hides the problem and should be a last resort." },
        { kind: "callout", tone: "success", title: "Rule of thumb", md: "A constructor with 7+ dependencies is a design smell (Single Responsibility). DI makes that visible; field injection hides it." },
      ],
    },
  ],
  outcomes: { explain: ["IoC and DI", "Constructor vs field injection", "Scopes and the prototype-in-singleton issue", "Circular dependencies"], implement: ["Constructor injection", "Qualifiers and bean maps"], gaps: ["How beans are created: Spring Boot internals"] },
  exercises: [
    { level: "Understand", prompt: "Why is field injection discouraged?", solution: "Dependencies are hidden, fields can't be final, objects can exist in an invalid state, unit tests need reflection or a Spring context, and it hides classes with too many dependencies." },
    { level: "Understand", prompt: "What happens when a singleton depends on a prototype bean?", solution: "The prototype is created and injected once, at singleton creation, so the singleton always uses the same instance. Use ObjectProvider.getObject(), @Lookup, or a scoped proxy to get a fresh instance per use." },
    { level: "Refactor", prompt: "OrderService and CustomerService depend on each other. How do you fix it?", solution: "Find what each needs from the other and extract it into a new component (e.g. CustomerLookup) used by both, or have OrderService publish an OrderPlaced event that CustomerService listens to, removing the reverse dependency." },
  ],
  interview: [
    { q: "What is dependency injection?", a: "A technique where an object's dependencies are provided from outside (by a container) rather than created inside it, enabling loose coupling, substitution and testing; an application of inversion of control.", bar: "Prefers constructor injection with reasons." },
    { q: "What are Spring bean scopes?", a: "singleton (default), prototype, and web scopes request, session, application, websocket." },
    { q: "How do you choose between two beans of the same type?", a: "@Primary for a default, @Qualifier by name, or inject a List/Map of all implementations and select at runtime." },
  ],
  references: [
    { title: "Spring Framework docs: Dependency injection", url: "https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-collaborators.html" },
    { title: "Spring Framework docs: Bean scopes", url: "https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html" },
  ],
};

const TX: DeepDive = {
  id: "be-spring-transactions",
  title: "Spring transactions: proxies, propagation and pitfalls",
  minutes: 24,
  goal: "Explain how @Transactional works through proxies, rollback rules, propagation (REQUIRED, REQUIRES_NEW, NESTED) and isolation, and avoid self-invocation, remote calls inside transactions and REQUIRES_NEW pool deadlocks.",
  prereqs: ["Transactions and ACID", "Spring Boot internals"],
  sections: [
    {
      heading: "Start here: the annotation is a wrapper",
      blocks: [
        { kind: "prose", md: "`@Transactional` doesn't change your method. Spring wraps the bean in a **proxy**; when someone calls the method *through the proxy*, it: gets a connection, begins a transaction, binds it to the current thread, calls your method, then commits (or rolls back on exception) and releases the connection.\n\n**Analogy.** A receptionist (proxy) who opens a meeting room booking before you enter and closes it when you leave. If you walk in through the back door (calling `this.method()`), there's no booking." },
        { kind: "code", caption: "The self-invocation trap", code: `@Service
public class OrderService {
  public void placeAll(List<Order> orders) {
    orders.forEach(o -> this.place(o));     // BUG: 'this' is the raw object, not the proxy
  }

  @Transactional
  public void place(Order o) { ... }        // runs WITHOUT a transaction when called above
}
// Fixes: move place() to another bean; or annotate placeAll(); or inject self via ObjectProvider;
// or use TransactionTemplate for programmatic control.` },
      ],
    },
    {
      heading: "Rollback, propagation and isolation",
      blocks: [
        { kind: "prose", md: "**Rollback rules:** by default, roll back on unchecked exceptions (`RuntimeException`, `Error`), **commit on checked exceptions**. Use `@Transactional(rollbackFor = Exception.class)` if you throw checked exceptions. Catching an exception inside the method means no rollback (unless you rethrow or mark rollback-only).\n\n**Propagation:**\n| Value | Behaviour |\n|---|---|\n| `REQUIRED` (default) | Join the current transaction or start one |\n| `REQUIRES_NEW` | Suspend the current one and start a new, independent transaction (**needs a second connection**) |\n| `NESTED` | Savepoint inside the current transaction (JDBC only) |\n| `SUPPORTS` / `NOT_SUPPORTED` / `MANDATORY` / `NEVER` | Join if present / run without / require existing / forbid |\n\n**'Transaction silently rolled back because it has been marked as rollback-only'**: an inner `REQUIRED` method threw, marking the shared transaction rollback-only; the outer caught the exception and tried to commit.\n\n**Isolation**: `@Transactional(isolation = REPEATABLE_READ)` maps to the database's levels; default uses the DB default (READ COMMITTED in Postgres).\n\n**readOnly = true**: hints to Hibernate to skip dirty checking and can route to replicas with a routing DataSource." },
        { kind: "trace", caption: "REQUIRES_NEW deadlocking the pool", steps: [
          "Pool size 10. 10 concurrent requests each enter an outer @Transactional method: all 10 connections taken.",
          "Each calls auditService.log() annotated REQUIRES_NEW, which needs a new connection while holding the outer one.",
          "No connections free; every thread waits for a connection that only another waiting thread can release.",
          "After connectionTimeout (30 s) all fail. Classic self-inflicted pool deadlock under load.",
          "Fix: avoid REQUIRES_NEW on hot paths (write audit via outbox in the same transaction or after commit), or size the pool for nested needs.",
        ] },
      ],
    },
    {
      heading: "Keep transactions short",
      blocks: [
        { kind: "prose", md: "A transaction holds a DB connection (and often row locks) from start to end. So:\n- **No remote calls inside transactions** (HTTP, Kafka send-and-wait, email). A 2 s payment call holds a connection for 2 s, starving the pool and holding locks.\n- Do: read/validate → call external services → short transaction to persist. Or persist intent first, then call, then update status.\n- Publish events **after commit**: `@TransactionalEventListener(phase = AFTER_COMMIT)` or the outbox pattern, so consumers never see uncommitted data.\n- `spring.jpa.open-in-view=false` to avoid holding connections through view rendering (and accidental lazy loading in controllers)." },
        { kind: "callout", tone: "warn", title: "Other ways @Transactional is ignored", md: "Private or final methods (proxies can't intercept), calling from a constructor or @PostConstruct, objects created with `new` instead of by Spring, and wrong transaction manager when there are several DataSources." },
      ],
    },
  ],
  outcomes: { explain: ["Proxy-based transactions", "Rollback rules", "Propagation types", "Why transactions must be short"], implement: ["Fix self-invocation", "After-commit events", "Avoid REQUIRES_NEW pool deadlock"], gaps: ["Isolation anomalies: HLD isolation lesson"] },
  exercises: [
    { level: "Debug", prompt: "Why does this.save() inside the same class ignore @Transactional?", solution: "Transactions are applied by a proxy around the bean; calling a method on 'this' bypasses the proxy, so no transaction interceptor runs. Move the method to another bean, annotate the caller, or use TransactionTemplate." },
    { level: "Understand", prompt: "What is the risk of REQUIRES_NEW under load?", solution: "Each REQUIRES_NEW call needs a second connection while the outer transaction holds one; under concurrency all connections can be held by outer transactions waiting for inner ones, deadlocking the pool until timeouts." },
    { level: "Refactor", prompt: "A @Transactional method saves an order, calls the payment API (1–3 s), then updates the order. Restructure it.", solution: "Transaction 1: save order PENDING (short). Outside any transaction: call payment with an idempotency key. Transaction 2: update order to PAID/FAILED. Publish events via outbox in transaction 2. Add a reconciler for orders stuck in PENDING." },
  ],
  interview: [
    { q: "How does @Transactional work?", a: "Spring creates a proxy that, on calls through it, obtains a connection, begins a transaction bound to the thread, invokes the method, then commits or rolls back based on exceptions and rollback rules.", bar: "Mentions self-invocation." },
    { q: "Does Spring roll back on checked exceptions?", a: "No, only on unchecked exceptions and errors by default; configure rollbackFor to include checked ones." },
    { q: "REQUIRED vs REQUIRES_NEW vs NESTED?", a: "REQUIRED joins or starts a transaction; REQUIRES_NEW suspends the outer and runs an independent transaction on another connection; NESTED uses a savepoint inside the outer transaction." },
  ],
  references: [
    { title: "Spring Framework docs: Declarative transaction management", url: "https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative.html" },
    { title: "Spring Framework docs: Transaction propagation", url: "https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-propagation.html" },
  ],
};

const HIBERNATE: DeepDive = {
  id: "be-hibernate",
  title: "Hibernate internals: persistence context, dirty checking and N+1",
  minutes: 24,
  goal: "Explain the persistence context and entity states, dirty checking and flush, lazy loading proxies and LazyInitializationException, fix N+1 with fetch joins/entity graphs/batch fetching, and use optimistic locking.",
  prereqs: ["Spring transactions"],
  sections: [
    {
      heading: "Start here: a tracked workspace",
      blocks: [
        { kind: "prose", md: "Hibernate (the JPA implementation in Spring Data JPA) keeps a **persistence context**: a per-transaction cache of the entities you've loaded. It remembers their original state, so at flush time it compares and writes only what changed. You don't call `update()`; you just modify objects.\n\n**Analogy.** A teacher photocopies your exam before you start editing. At the end, they compare your paper to the copy and record only the changes." },
        { kind: "prose", md: "**Entity states:** *transient* (new object, not tracked) → `persist()` → *managed* (tracked in the persistence context) → transaction ends → *detached* (no longer tracked; changes ignored unless `merge()`d) → `remove()` → *removed*.\n\nWithin one persistence context, loading the same id twice returns the **same object** (first-level cache / identity map)." },
      ],
    },
    {
      heading: "Dirty checking and flush",
      blocks: [
        { kind: "code", caption: "No save() needed", code: `@Transactional
public void rename(long id, String name) {
  Customer c = repo.findById(id).orElseThrow();   // SELECT; snapshot stored
  c.setName(name);                                // just a field change
}                                                 // flush at commit: compares with snapshot -> UPDATE customer SET name=? ...

// Flush also happens before a JPQL query that touches affected tables (FlushMode.AUTO),
// so the query sees pending changes.` },
        { kind: "prose", md: "Dirty checking costs CPU and memory for every managed entity. For bulk reads, use `@Transactional(readOnly = true)` (Hibernate skips snapshots), DTO projections, or `StatelessSession`. For bulk updates, use JPQL/SQL `UPDATE` statements or JDBC batching (`hibernate.jdbc.batch_size`, and avoid `IDENTITY` ids which disable insert batching; prefer `SEQUENCE` with pooled optimiser)." },
      ],
    },
    {
      heading: "Lazy loading and the N+1 problem",
      blocks: [
        { kind: "prose", md: "Associations like `@OneToMany` are **lazy** by default (`@ManyToOne` is eager by default: make it lazy explicitly). Hibernate gives you a **proxy**; the first access runs a query. Outside an open session that throws **LazyInitializationException**.\n\n**N+1**: load 50 orders (1 query), then access `order.getCustomer().getName()` for each → 50 more queries. Fine on a laptop, disastrous at scale." },
        { kind: "code", caption: "Fixing N+1", code: `// 1) Fetch join in JPQL
@Query("select o from Order o join fetch o.customer where o.createdAt > :since")
List<Order> recentWithCustomer(Instant since);

// 2) Entity graph on a repository method
@EntityGraph(attributePaths = {"customer", "items"})
List<Order> findByStatus(Status status);

// 3) Batch fetching: load lazy associations in groups (IN (...)) instead of one by one
spring.jpa.properties.hibernate.default_batch_fetch_size=50

// 4) DTO projection: select only what the screen needs
@Query("select new com.shop.OrderRow(o.id, c.name, o.total) from Order o join o.customer c")
List<OrderRow> orderRows();` },
        { kind: "callout", tone: "info", title: "Detect N+1 in tests", md: "Enable `hibernate.generate_statistics` and assert query counts, or use libraries like datasource-proxy / Hypersistence Utils' SQLStatementCountValidator. Log SQL with `logging.level.org.hibernate.SQL=debug` locally." },
        { kind: "prose", md: "**Optimistic locking**: add `@Version private long version;`. Updates include `WHERE id=? AND version=?`; if another transaction updated first, 0 rows match and Hibernate throws `OptimisticLockException`, which you retry or report as a conflict. Good for low-contention edits (profiles, carts); use pessimistic locks (`@Lock(PESSIMISTIC_WRITE)`, SELECT FOR UPDATE) for hot contention." },
      ],
    },
  ],
  outcomes: { explain: ["Persistence context and entity states", "Dirty checking and flush", "Lazy proxies and N+1", "Optimistic locking"], implement: ["Fetch joins, entity graphs, batch fetching", "@Version"], gaps: ["Query plans: next lesson"] },
  exercises: [
    { level: "Understand", prompt: "Explain dirty checking.", solution: "When entities are loaded into the persistence context, Hibernate keeps a snapshot of their state. At flush (commit or before relevant queries), it compares each managed entity with its snapshot and issues UPDATEs for changed fields, so no explicit save is needed." },
    { level: "Implement", prompt: "How do you detect N+1 queries in tests?", solution: "Enable Hibernate statistics or wrap the DataSource with a query-counting proxy, run the repository/service method in an integration test with realistic data, and assert the number of SELECT statements stays constant regardless of result size." },
    { level: "Debug", prompt: "A controller throws LazyInitializationException when serialising order.items to JSON. Fix it properly.", solution: "The transaction (and session) closed before serialisation touched the lazy collection. Fetch what the response needs inside the service (fetch join, entity graph) and map to a DTO, rather than enabling open-in-view or eager fetching globally." },
  ],
  interview: [
    { q: "What is the N+1 select problem?", a: "Loading N parent entities with one query and then triggering one additional query per parent when accessing a lazy association, causing N+1 queries. Fix with fetch joins, entity graphs, batch fetching or projections.", bar: "Gives at least two fixes." },
    { q: "What is the persistence context?", a: "A per-transaction identity map and change tracker of managed entities: one instance per id, with snapshots used for dirty checking at flush." },
    { q: "Why can IDENTITY ids hurt performance?", a: "Hibernate must execute each INSERT immediately to get the generated id, preventing JDBC insert batching; SEQUENCE with a pooled optimiser allows batching." },
  ],
  references: [
    { title: "Hibernate ORM User Guide", url: "https://docs.jboss.org/hibernate/orm/6.6/userguide/html_single/Hibernate_User_Guide.html" },
    { title: "Vlad Mihalcea: N+1 query problem", url: "https://vladmihalcea.com/n-plus-1-query-problem/" },
  ],
};

const QUERY_EXEC: DeepDive = {
  id: "be-db-query-execution",
  title: "Query execution: how the planner picks scans and joins",
  minutes: 24,
  goal: "Read EXPLAIN ANALYZE output, distinguish seq, index, index-only and bitmap scans, understand nested loop, hash and merge joins, and fix bad plans caused by stale statistics, missing indexes or non-sargable predicates.",
  prereqs: ["Indexing", "B-trees"],
  sections: [
    {
      heading: "Start here: SQL says what, the planner decides how",
      blocks: [
        { kind: "prose", md: "SQL is declarative: you describe the result. The **query planner** considers many possible strategies (which index, which join order, which join algorithm), estimates the cost of each using **table statistics** (row counts, value distributions), and picks the cheapest.\n\n**Analogy.** You tell a cab app your destination; it picks the route using traffic estimates. If its traffic data is stale, it picks a terrible route. Bad plans usually come from bad estimates." },
      ],
    },
    {
      heading: "Scan and join types",
      blocks: [
        { kind: "prose", md: "| Scan | When | Notes |\n|---|---|---|\n| **Seq scan** | Reading a large fraction of the table, or no usable index | Not always bad: for 30% of rows it's faster than an index |\n| **Index scan** | Few rows match an indexed condition | Walks the B-tree, then fetches each row from the heap (random IO) |\n| **Index-only scan** | All needed columns are in the index | Skips the heap if the visibility map says pages are all-visible (needs regular VACUUM) |\n| **Bitmap index/heap scan** | Medium selectivity or combining indexes (OR/AND) | Builds a bitmap of matching pages, then reads them in order |\n\n| Join | Best when |\n|---|---|\n| **Nested loop** | Outer side small, inner side has an index on the join key |\n| **Hash join** | Large unsorted inputs, equality join; builds a hash table of the smaller side in memory (`work_mem`) |\n| **Merge join** | Both inputs already sorted on the key (or indexes provide order) |" },
        { kind: "code", caption: "Reading EXPLAIN (ANALYZE, BUFFERS)", code: `EXPLAIN (ANALYZE, BUFFERS)
SELECT o.id, o.total FROM orders o
WHERE o.customer_id = 42 AND o.status = 'PAID'
ORDER BY o.created_at DESC LIMIT 20;

Limit  (cost=0.56..85.10 rows=20 width=24) (actual time=0.045..0.210 rows=20 loops=1)
  ->  Index Scan using orders_customer_created_idx on orders o
        (cost=0.56..4210.33 rows=996 width=24) (actual time=0.044..0.205 rows=20 loops=1)
        Index Cond: (customer_id = 42)
        Filter: (status = 'PAID')
        Rows Removed by Filter: 3
        Buffers: shared hit=24
Planning Time: 0.180 ms
Execution Time: 0.240 ms
-- Check: estimated rows vs actual rows; 'Rows Removed by Filter'; shared read (disk) vs hit (cache);
-- 'loops' multiplies inner node costs in nested loops; Sort nodes with 'external merge' spilled to disk.` },
      ],
    },
    {
      heading: "Why plans go bad and how to fix them",
      blocks: [
        { kind: "prose", md: "- **Stale statistics** (after a big load or skewed data): estimates are wildly off (rows=10, actual=2,000,000). Run `ANALYZE`; increase statistics target for skewed columns; extended statistics for correlated columns (`CREATE STATISTICS`).\n- **Non-sargable predicates** prevent index use: `WHERE lower(email) = ?` (use an expression index), `WHERE created_at::date = ?` (use a range), `WHERE col + 1 = ?`, leading-wildcard `LIKE '%x'`, implicit type casts (varchar column compared with a numeric parameter).\n- **Wrong composite index order**: index on (status, customer_id) can't efficiently serve `WHERE customer_id = ?` alone. Equality columns first, then range/sort columns.\n- **OFFSET pagination** on big tables reads and discards rows: use keyset pagination (`WHERE created_at < :last ORDER BY created_at DESC LIMIT 20`).\n- **Parameter-sensitive plans**: prepared statements with generic plans can pick a plan that's bad for skewed values (`plan_cache_mode`).\n- **Sorts and hashes spilling to disk**: raise `work_mem` per session for reporting queries, or add an index providing order." },
        { kind: "callout", tone: "info", title: "Find the slow queries first", md: "Use `pg_stat_statements` (top total time, mean time, calls), slow query logs (`log_min_duration_statement`) and `auto_explain` to capture plans of slow queries in production." },
      ],
    },
  ],
  outcomes: { explain: ["Planner and statistics", "Scan types", "Join algorithms"], implement: ["Read EXPLAIN ANALYZE", "Fix non-sargable predicates and pagination"], gaps: ["Slow query debugging exercise"] },
  exercises: [
    { level: "Debug", prompt: "EXPLAIN shows 'rows=12' estimated but 'actual rows=1,800,000' with a nested loop. What's wrong and how do you fix it?", solution: "The planner badly underestimated rows (stale or insufficient statistics, or correlated columns), so it chose a nested loop that's terrible at that size. Run ANALYZE, raise the statistics target or create extended statistics, then re-check: it should pick a hash join." },
    { level: "Understand", prompt: "Why might a hash join be chosen over a nested loop?", solution: "When both inputs are large and there's no selective index on the inner side, building a hash table of the smaller input once and probing it is far cheaper than looping and doing an index lookup per outer row." },
    { level: "Refactor", prompt: "WHERE DATE(created_at) = '2026-12-22' does a seq scan despite an index on created_at. Fix it.", solution: "Applying a function to the column makes it non-sargable. Rewrite as WHERE created_at >= '2026-12-22' AND created_at < '2026-12-23', which can use the B-tree index range scan." },
  ],
  interview: [
    { q: "How do you approach a slow query?", a: "Find it via pg_stat_statements/slow logs, run EXPLAIN (ANALYZE, BUFFERS), compare estimated vs actual rows, look for seq scans on large tables, filters removing many rows, bad join choices and disk sorts, then fix with indexes, query rewrites, statistics or pagination changes.", bar: "Uses EXPLAIN ANALYZE." },
    { q: "When is a sequential scan better than an index scan?", a: "When a large fraction of rows is needed or the table is small: sequential IO beats many random heap fetches." },
    { q: "What is an index-only scan?", a: "A scan that answers the query entirely from the index because it contains all needed columns, skipping heap access for all-visible pages." },
  ],
  references: [
    { title: "PostgreSQL docs: Using EXPLAIN", url: "https://www.postgresql.org/docs/current/using-explain.html" },
    { title: "Use The Index, Luke", url: "https://use-the-index-luke.com/" },
  ],
};

const POOLING: DeepDive = {
  id: "be-connection-pooling",
  title: "Connection pooling with HikariCP",
  minutes: 20,
  goal: "Configure HikariCP (pool size, timeouts, maxLifetime, leak detection), read its metrics to spot starvation, size pools across instances against database limits, and know when to add PgBouncer.",
  prereqs: ["Thread pools"],
  sections: [
    {
      heading: "Start here: why pool connections?",
      blocks: [
        { kind: "prose", md: "Opening a database connection costs a TCP handshake, TLS, authentication, and on Postgres a new server process (several MB of memory): tens of milliseconds. A **connection pool** keeps a set of open connections and lends them out per transaction.\n\n**Analogy.** A bike-sharing stand: borrowing a bike is instant; building a new bike for every trip would be absurd. But if there are only 10 bikes, the 11th rider waits." },
      ],
    },
    {
      heading: "The important HikariCP settings",
      blocks: [
        { kind: "code", caption: "application.yml", code: `spring:
  datasource:
    hikari:
      maximum-pool-size: 10           # start small; more is often slower (DB contention)
      minimum-idle: 10                # fixed-size pool recommended by Hikari
      connection-timeout: 2000        # ms to wait for a connection before failing (default 30000 is too long for APIs)
      max-lifetime: 1680000           # 28 min: below DB/proxy/firewall idle limits so Hikari retires first
      idle-timeout: 600000
      keepalive-time: 300000          # ping idle connections so middleboxes don't drop them silently
      leak-detection-threshold: 20000 # log a stack trace if a connection is held > 20 s
      pool-name: orders-db` },
        { kind: "prose", md: "**Pool size:** Hikari's guidance: connections ≈ (core_count × 2) + effective_spindle_count *on the database server*, i.e. surprisingly small. A database with 8 cores does best with roughly 20–30 active connections total; beyond that, contention (locks, context switching) makes throughput worse.\n\n**Across instances:** total = pool size × instances (× services sharing the DB). 30 pods × 20 = 600 connections will overwhelm Postgres (`max_connections` often 100–500). Options: smaller pools, fewer bigger instances, or **PgBouncer** in transaction mode to multiplex many client connections onto few server connections (careful: session features like prepared statements, `SET`, advisory locks behave differently).\n\n**maxLifetime below the DB's idle/wait timeout** (MySQL `wait_timeout`, cloud proxies, NAT gateways) so the pool retires connections before something in the network silently kills them, which otherwise shows up as 'connection reset' errors." },
      ],
    },
    {
      heading: "Metrics and failure modes",
      blocks: [
        { kind: "prose", md: "Micrometer exposes `hikaricp.connections.active`, `.idle`, `.pending`, `.timeout`, `.acquire` (time to get a connection), `.usage` (time held).\n\n| Symptom | Likely cause |\n|---|---|\n| `pending` > 0 and `acquire` time rising | Pool starvation: long transactions, remote calls inside transactions, too small pool for load |\n| `usage` p99 in seconds | Slow queries or work done while holding a connection |\n| Leak detection warnings | Connections not returned (manual JDBC without try-with-resources, streaming results never closed) |\n| `Connection is not available, request timed out after 30000ms` | Starvation for 30 s; usually a symptom, not the root cause |\n| Errors after idle periods | Network devices dropping idle connections; set keepalive and maxLifetime |" },
        { kind: "callout", tone: "warn", title: "Bigger pool is rarely the fix", md: "If connections are held too long, doubling the pool doubles load on an already struggling database. Find what holds connections (usage time, leak detection, slow query logs) first." },
      ],
    },
  ],
  outcomes: { explain: ["Why pools exist", "Key Hikari settings", "Pool sizing across instances", "Starvation symptoms"], implement: ["Hikari config with sane timeouts", "Reading pool metrics"], gaps: ["Pool exhaustion debugging exercise"] },
  exercises: [
    { level: "Understand", prompt: "Which Hikari metrics show pool starvation?", solution: "hikaricp.connections.pending staying above zero, rising hikaricp.connections.acquire time, active equal to max, and hikaricp.connections.timeout counts increasing." },
    { level: "Understand", prompt: "Why set maxLifetime below the DB's wait_timeout?", solution: "So Hikari retires connections before the database or network equipment closes them on its own; otherwise the pool may hand out a dead connection, causing errors on the next query." },
    { level: "Design", prompt: "40 pods each with a pool of 20 hit a Postgres with max_connections=300. What do you do?", solution: "800 potential connections exceed the limit. Reduce per-pod pools (e.g. 5–7 based on measured usage), and/or put PgBouncer in transaction mode in front of Postgres so many client connections share ~50–100 server connections; check session-level feature compatibility." },
  ],
  interview: [
    { q: "How do you size a connection pool?", a: "Start small, based on database cores rather than app threads; measure active/pending/usage; ensure pool × instances fits the DB's connection limit; use PgBouncer when many instances must share a DB.", bar: "Mentions multiplying by instances." },
    { q: "What does leakDetectionThreshold do?", a: "Logs a warning with a stack trace if a connection is borrowed longer than the threshold, pointing at code that doesn't return connections promptly." },
    { q: "Why is a 30 s connectionTimeout bad for APIs?", a: "Requests hang for 30 s holding threads during starvation, cascading into thread exhaustion; a short timeout fails fast and lets callers degrade or retry." },
  ],
  references: [
    { title: "HikariCP: Configuration", url: "https://github.com/brettwooldridge/HikariCP#gear-configuration-knobs-baby" },
    { title: "HikariCP: About pool sizing", url: "https://github.com/brettwooldridge/HikariCP/wiki/About-Pool-Sizing" },
  ],
};

export const BE_DIVES_2: DeepDive[] = [BOOT, DI, TX, HIBERNATE, QUERY_EXEC, POOLING];
