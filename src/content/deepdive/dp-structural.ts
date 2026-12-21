import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   STRUCTURAL — Adapter, Decorator, Proxy, Facade, Composite, Bridge
   ════════════════════════════════════════════════════════════════════ */

const ADAPTER: DeepDive = {
  id: "dp-adapter",
  title: "Adapter: make an incompatible interface fit",
  minutes: 20,
  goal: "Wrap a third-party or legacy class so it matches the interface your code expects, keeping vendor details at the edge of your system.",
  prereqs: ["Interfaces & composition", "Dependency Inversion Principle"],
  sections: [
    {
      heading: "The problem: the plug doesn't fit the socket",
      blocks: [
        { kind: "prose", md: "Your checkout depends on your own interface `PaymentGateway { PaymentResult charge(Money amount, CardToken card); }`. Business decides to add a new provider whose SDK looks like this:" },
        {
          kind: "code",
          caption: "The vendor's SDK — different names, units and error model.",
          code: `// Third-party class: you cannot change it
public class AcmePayClient {
    public AcmeResponse makePayment(long amountInPaise, String currency, String tokenId)
            throws AcmeException { ... }
}`,
        },
        { kind: "prose", md: "Method name differs, amount is in paise as a `long` instead of your `Money`, errors come as a checked `AcmeException` instead of your `PaymentResult`. The naive fix is to sprinkle `if (provider == ACME)` and conversion code inside checkout. Now vendor details leak into business logic, and replacing the vendor later means editing checkout again." },
        { kind: "callout", tone: "info", title: "Everyday analogy", md: "A travel plug adapter. Your laptop charger (client) expects an Indian socket; the hotel has a UK socket (adaptee). You don't rewire the hotel or your charger — you put a small adapter in between that converts one shape to the other." },
      ],
    },
    {
      heading: "The core idea and structure",
      blocks: [
        { kind: "prose", md: "**Intent (GoF):** *Convert the interface of a class into another interface clients expect. Adapter lets classes work together that couldn't otherwise because of incompatible interfaces.*\n\n- **Target** — the interface your code wants (`PaymentGateway`).\n- **Adaptee** — the existing class with the wrong interface (`AcmePayClient`).\n- **Adapter** — implements Target and holds an Adaptee, translating every call (`AcmePayAdapter`).\n- **Client** — talks only to Target." },
        {
          kind: "diagram",
          caption: "Object adapter: implements the target, wraps the adaptee.",
          height: 340,
          uml: {
            classes: [
              { name: "CheckoutService", stereotype: "Client", members: ["-gateway: PaymentGateway"] },
              { name: "PaymentGateway", stereotype: "Target", members: ["+charge(Money, CardToken)"] },
              { name: "AcmePayAdapter", stereotype: "Adapter", members: ["-client: AcmePayClient", "+charge(Money, CardToken)"] },
              { name: "AcmePayClient", stereotype: "Adaptee", members: ["+makePayment(long, String, String)"] },
            ],
            relations: [
              ["CheckoutService", "PaymentGateway", "has-a"],
              ["AcmePayAdapter", "PaymentGateway", "implements"],
              ["AcmePayAdapter", "AcmePayClient", "wraps"],
            ],
          },
        },
        { kind: "prose", md: "There are two variants. An **object adapter** (above) uses composition: it holds the adaptee. A **class adapter** uses inheritance: `class AcmePayAdapter extends AcmePayClient implements PaymentGateway`. Java has single inheritance, so the class adapter is rarer and less flexible; prefer the object adapter." },
      ],
    },
    {
      heading: "A complete Java implementation",
      blocks: [
        { kind: "code", caption: "The adapter translates names, units and errors.", code: `public final class AcmePayAdapter implements PaymentGateway {
    private final AcmePayClient client;

    public AcmePayAdapter(AcmePayClient client) { this.client = client; }

    @Override
    public PaymentResult charge(Money amount, CardToken card) {
        long paise = amount.amount().movePointRight(2).longValueExact();   // unit conversion
        try {
            AcmeResponse r = client.makePayment(paise, amount.currency().getCurrencyCode(), card.value());
            return r.isSuccess()
                    ? PaymentResult.success(r.getTxnRef())
                    : PaymentResult.declined(mapReason(r.getCode()));     // vocabulary conversion
        } catch (AcmeException e) {
            throw new PaymentProviderException("acme", e);                 // error-model conversion
        }
    }

    private DeclineReason mapReason(String code) {
        return switch (code) {
            case "INSUFFICIENT_FUNDS" -> DeclineReason.INSUFFICIENT_FUNDS;
            case "CARD_EXPIRED"       -> DeclineReason.EXPIRED;
            default                   -> DeclineReason.OTHER;
        };
    }
}` },
        { kind: "code", caption: "Checkout never learns that Acme exists.", code: `PaymentGateway gateway = new AcmePayAdapter(new AcmePayClient(apiKey));
CheckoutService checkout = new CheckoutService(gateway);` },
        { kind: "callout", tone: "success", title: "What we bought", md: "All Acme-specific knowledge lives in **one class**. Swapping vendors means writing a new adapter. Checkout tests use a fake `PaymentGateway`. And the adapter itself can be unit-tested against a mocked `AcmePayClient` to pin down the conversion rules." },
      ],
    },
    {
      heading: "How it behaves internally (execution trace)",
      blocks: [
        { kind: "trace", caption: "checkout calls gateway.charge(₹499.00, token).", steps: [
          "Checkout calls `charge()` on a `PaymentGateway` reference. Runtime type is `AcmePayAdapter`.",
          "The adapter converts ₹499.00 to `49900` paise and the `CardToken` to its string id.",
          "It calls `client.makePayment(49900, \"INR\", \"tok_...\")` — the adaptee's real API.",
          "The response or exception is mapped into your own `PaymentResult` / `PaymentProviderException`.",
          "Checkout receives a domain object it understands. No Acme type crossed the boundary.",
        ] },
      ],
    },
    {
      heading: "Where you see it for real",
      blocks: [
        { kind: "prose", md: "- `Arrays.asList(array)` — adapts an array to the `List` interface.\n- `InputStreamReader` — adapts a byte `InputStream` to a character `Reader`.\n- `Collections.enumeration(collection)` / `Collections.list(enumeration)` — adapt between old `Enumeration` and modern collections.\n- **Spring MVC `HandlerAdapter`** — the `DispatcherServlet` calls every kind of handler (annotated controllers, `HttpRequestHandler`, functional endpoints) through one `HandlerAdapter` interface.\n- **SLF4J bindings** — adapt the SLF4J API to Logback, Log4j2 or java.util.logging.\n- **Hexagonal architecture** — every 'outbound adapter' (DB repository, HTTP client, message publisher) is an Adapter from your port interface to a technology." },
      ],
    },
    {
      heading: "Adapter vs Decorator vs Facade vs Proxy",
      blocks: [
        { kind: "prose", md: "All four wrap something. The difference is **what happens to the interface**:\n\n| Pattern | Interface exposed | Purpose |\n|---|---|---|\n| Adapter | **Different** from the wrapped object | Make an incompatible thing fit |\n| Decorator | **Same** as the wrapped object | Add behaviour |\n| Proxy | **Same** as the wrapped object | Control access (lazy, remote, security, caching) |\n| Facade | **New, simpler** interface over **many** objects | Simplify a subsystem |" },
      ],
    },
    {
      heading: "Edge cases and when NOT to use it",
      blocks: [
        { kind: "callout", tone: "warn", title: "Leaky adapters", md: "If your adapter returns `AcmeResponse` or throws `AcmeException`, the vendor has leaked through and the adapter isn't doing its job. Convert **types, units, errors and vocabulary** — all four." },
        { kind: "prose", md: "- **Semantic mismatch**: some differences can't be adapted (one API is synchronous, the other only offers callbacks; one supports refunds, the other doesn't). Make these explicit in the target interface or throw `UnsupportedOperationException` with a clear message.\n- **Adapter chains** (A → B → C) are a smell; adapt directly to your target.\n- **When not to use**: if you own both sides, just change one interface. An adapter between two of your own classes usually means a missed refactor." },
      ],
    },
  ],
  outcomes: {
    explain: ["Object vs class adapter and why object adapters are preferred", "How Adapter differs from Decorator, Proxy and Facade", "Why adapters keep vendor details at the edge"],
    implement: ["An adapter that converts types, units, errors and vocabulary", "Unit tests for an adapter against a mocked adaptee"],
    gaps: ["Letting vendor exceptions or types leak through the adapter", "Adapting between two classes you own instead of refactoring"],
  },
  exercises: [
    { level: "Implement", prompt: "Your code expects `interface SmsSender { void send(PhoneNumber to, String text); }`. A vendor offers `VendorSms.push(String e164, String body, int priority) returns int statusCode` (200 = ok). Write the adapter.", solution: "`final class VendorSmsAdapter implements SmsSender { private final VendorSms v; VendorSmsAdapter(VendorSms v){ this.v = v; } public void send(PhoneNumber to, String text){ int code = v.push(to.e164(), text, 1); if (code != 200) throw new SmsDeliveryException(\"vendor status \" + code); } }`. It converts the phone type to E.164, supplies a default priority, and maps the status code to your exception model." },
    { level: "Understand", prompt: "Classify each wrapper as Adapter, Decorator, Proxy or Facade: (a) `BufferedInputStream`, (b) `Arrays.asList`, (c) a `CachingUserRepository` implementing `UserRepository`, (d) a `VideoConverter` class hiding 6 codec classes behind `convert(file, format)`.", solution: "(a) Decorator — same `InputStream` interface, adds buffering. (b) Adapter — array to `List`. (c) Proxy (caching proxy) — same interface, controls access to the real repository; also defensible as a Decorator, but intent is access control/caching. (d) Facade — new simple interface over a subsystem." },
    { level: "Design", prompt: "In a hexagonal architecture, where do adapters sit and what do they adapt between?", solution: "The domain defines **ports** (interfaces like `OrderRepository`, `PaymentGateway`). **Adapters** sit at the boundary: outbound adapters implement those ports using a technology (JPA, an HTTP SDK, Kafka); inbound adapters (REST controllers, message listeners) translate external input into calls on the domain. The domain depends on no adapter, so technologies can be swapped and the core tested in isolation." },
  ],
  interview: [
    { q: "Explain the Adapter pattern with a real example.", a: "Adapter converts one interface into another that clients expect. The adapter implements the target interface and holds the incompatible object, translating calls, units and errors. In the JDK, `InputStreamReader` adapts a byte stream into a character `Reader`; in backend code, I'd wrap a payment vendor's SDK in an adapter implementing our own `PaymentGateway` so vendor types never reach business logic.", bar: "A JDK example plus the 'keep vendors at the edge' architectural reason." },
    { q: "What's the difference between Adapter and Facade?", a: "Adapter makes one existing interface match a specific interface the client already expects; it's about compatibility. Facade defines a new, simpler interface over a whole subsystem of many classes; it's about simplification. An adapter usually wraps one object; a facade coordinates several.", bar: "Compatibility vs simplification; one vs many." },
    { q: "Object adapter or class adapter in Java?", a: "Object adapter, using composition. Java allows only single class inheritance, so a class adapter that extends the adaptee can't extend anything else and is tied to one concrete adaptee class. Composition can wrap any subclass of the adaptee and is easier to test.", bar: "Linking the choice to single inheritance and testability." },
  ],
  references: [
    { title: "Refactoring.Guru — Adapter", url: "https://refactoring.guru/design-patterns/adapter" },
    { title: "Spring — HandlerAdapter", url: "https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/web/servlet/HandlerAdapter.html", note: "Adapter at the heart of Spring MVC." },
  ],
};

const DECORATOR: DeepDive = {
  id: "dp-decorator",
  title: "Decorator: add behaviour by wrapping, not subclassing",
  minutes: 22,
  goal: "Add responsibilities to an object dynamically by stacking wrappers that share its interface, avoiding a subclass for every combination.",
  prereqs: ["Composition over inheritance", "Adapter chapter"],
  sections: [
    {
      heading: "The problem: subclass explosion",
      blocks: [
        { kind: "prose", md: "You have a `DataSource` that reads and writes bytes to a file. Requirements arrive: sometimes compress, sometimes encrypt, sometimes both, sometimes also log. With inheritance you'd write `CompressedFileDataSource`, `EncryptedFileDataSource`, `CompressedEncryptedFileDataSource`, `LoggedCompressedEncrypted...`. With *n* optional features that's up to 2ⁿ classes, and the order (compress-then-encrypt vs encrypt-then-compress) multiplies it again.\n\nInheritance fixes behaviour at compile time and combines poorly. What we want is to **attach features at runtime, in any combination and order**." },
      ],
    },
    {
      heading: "The core idea and structure",
      blocks: [
        { kind: "prose", md: "**Intent (GoF):** *Attach additional responsibilities to an object dynamically. Decorators provide a flexible alternative to subclassing for extending functionality.*\n\n- **Component** — the shared interface (`DataSource`).\n- **Concrete Component** — the core object (`FileDataSource`).\n- **Decorator** — implements Component **and** holds a Component; by default forwards every call.\n- **Concrete Decorators** — override some methods to add behaviour before/after forwarding (`CompressionDecorator`, `EncryptionDecorator`).\n\nBecause a decorator *is* a Component, it can wrap another decorator, so they stack like layers of an onion." },
        {
          kind: "diagram",
          caption: "Decorator: same interface in and out, so wrappers can stack.",
          height: 360,
          uml: {
            classes: [
              { name: "DataSource", stereotype: "interface", members: ["+write(bytes)", "+read(): bytes"] },
              { name: "FileDataSource", members: ["+write(bytes)", "+read()"] },
              { name: "DataSourceDecorator", stereotype: "abstract", members: ["#inner: DataSource"] },
              { name: "CompressionDecorator", members: ["+write: zip then inner", "+read: inner then unzip"] },
              { name: "EncryptionDecorator", members: ["+write: encrypt then inner", "+read: inner then decrypt"] },
            ],
            relations: [
              ["FileDataSource", "DataSource", "implements"],
              ["DataSourceDecorator", "DataSource", "implements"],
              ["DataSourceDecorator", "DataSource", "wraps"],
              ["CompressionDecorator", "DataSourceDecorator", "extends"],
              ["EncryptionDecorator", "DataSourceDecorator", "extends"],
            ],
          },
        },
      ],
    },
    {
      heading: "A complete Java implementation",
      blocks: [
        { kind: "code", caption: "Component, concrete component and base decorator.", code: `public interface DataSource {
    void write(byte[] data);
    byte[] read();
}

public final class FileDataSource implements DataSource {
    private final Path path;
    public FileDataSource(Path path) { this.path = path; }
    public void write(byte[] data) { Files.write(path, data); }   // (IOException handling omitted)
    public byte[] read()           { return Files.readAllBytes(path); }
}

public abstract class DataSourceDecorator implements DataSource {
    protected final DataSource inner;
    protected DataSourceDecorator(DataSource inner) { this.inner = inner; }
    public void write(byte[] data) { inner.write(data); }        // default: forward
    public byte[] read()           { return inner.read(); }
}` },
        { kind: "code", caption: "Concrete decorators add behaviour around the forwarded call.", code: `public final class CompressionDecorator extends DataSourceDecorator {
    public CompressionDecorator(DataSource inner) { super(inner); }
    @Override public void write(byte[] data) { inner.write(Gzip.compress(data)); }
    @Override public byte[] read()           { return Gzip.decompress(inner.read()); }
}

public final class EncryptionDecorator extends DataSourceDecorator {
    private final SecretKey key;
    public EncryptionDecorator(DataSource inner, SecretKey key) { super(inner); this.key = key; }
    @Override public void write(byte[] data) { inner.write(Aes.encrypt(data, key)); }
    @Override public byte[] read()           { return Aes.decrypt(inner.read(), key); }
}` },
        { kind: "code", caption: "Compose at runtime. The outermost wrapper runs first on write.", code: `DataSource ds = new CompressionDecorator(          // 1st on write: compress
                    new EncryptionDecorator(          // 2nd on write: encrypt
                        new FileDataSource(Path.of("backup.bin")), key));

ds.write(payload);     // compress -> encrypt -> disk
byte[] back = ds.read(); // disk -> decrypt -> decompress` },
      ],
    },
    {
      heading: "How it behaves internally (execution trace)",
      blocks: [
        { kind: "trace", caption: "ds.write(payload) with Compression( Encryption( File ) ).", steps: [
          "`CompressionDecorator.write(payload)` runs first because it's the outermost wrapper. It compresses, then calls `inner.write(compressed)`.",
          "`inner` is the `EncryptionDecorator`. It encrypts the compressed bytes and calls its own `inner.write(...)`.",
          "`FileDataSource.write` stores the bytes on disk. None of the three classes knows about the others; each only knows 'some DataSource' inside it.",
          "On `read()`, the order reverses naturally: File reads → Encryption decrypts → Compression decompresses → caller gets the original bytes.",
          "If you had nested them the other way round (`Encryption(Compression(File))`), you would encrypt first and then try to compress random-looking ciphertext, which barely shrinks. Same classes, different order, very different result.",
        ] },
        { kind: "callout", tone: "warn", title: "Order matters", md: "On write, the outermost decorator runs first; on read, it runs last. Compress-then-encrypt is correct (encrypted bytes don't compress). Always state the intended order in code comments or a factory method that builds the stack." },
      ],
    },
    {
      heading: "Where you see it for real",
      blocks: [
        { kind: "prose", md: "- **java.io** is the textbook: `new BufferedReader(new InputStreamReader(new GZIPInputStream(new FileInputStream(f))))`. Each layer adds one capability.\n- `Collections.unmodifiableList(list)`, `Collections.synchronizedMap(map)` — decorators adding read-only or locking behaviour.\n- **Servlet filters / Spring `OncePerRequestFilter`** and `HttpServletRequestWrapper` — wrap a request to add behaviour.\n- **Spring's `TransactionAwareDataSourceProxy`**, Spring Cache's `TransactionAwareCacheDecorator`.\n- **Resilience4j** `Decorators.ofSupplier(call).withCircuitBreaker(cb).withRetry(retry).withBulkhead(b)` — explicit decorator stacking for resilience." },
      ],
    },
    {
      heading: "Decorator vs Proxy vs inheritance",
      blocks: [
        { kind: "prose", md: "**vs Proxy** — structurally identical (same interface, holds the real object). The difference is intent and who composes it: a **decorator** is stacked by the client to **add features**, often several at once; a **proxy** usually controls **access** to the real object (lazy loading, remote calls, security) and is typically created by a framework, one per object.\n\n**vs inheritance** — subclasses are static and combine multiplicatively; decorators combine additively at runtime (n features = n classes).\n\n**vs Chain of Responsibility** — both are linked wrappers. In a chain, any handler may **stop** the request; in a decorator stack every layer normally **forwards** it." },
      ],
    },
    {
      heading: "Edge cases and when NOT to use it",
      blocks: [
        { kind: "prose", md: "- **Identity**: `decorated != original` and `equals` may behave oddly; code that checks `instanceof FileDataSource` breaks when wrapped. Don't rely on concrete types of a component.\n- **Many small objects** make stack traces and debugging harder.\n- **Wide interfaces** are painful: a decorator must forward *every* method. A base decorator class (as above) that forwards by default fixes this.\n- **When not to use**: if only one fixed combination is ever needed, a single class is simpler. If the behaviour is cross-cutting across many classes (logging every service method), AOP / Spring proxies do it without manual wrapping." },
      ],
    },
  ],
  outcomes: {
    explain: ["Why decorators avoid 2ⁿ subclasses", "Why wrapper order matters and how write/read order reverses", "Decorator vs Proxy vs Chain of Responsibility"],
    implement: ["A base forwarding decorator and concrete decorators", "Compose a stack in the correct order"],
    gaps: ["Getting compress/encrypt order wrong", "Relying on instanceof checks of decorated objects"],
  },
  exercises: [
    { level: "Implement", prompt: "Given `interface Notifier { void send(String msg); }`, write `RetryingNotifier` (retries up to 3 times on exception) and `MetricsNotifier` (counts successes), and compose them around an `SmsNotifier`.", solution: "`final class RetryingNotifier implements Notifier { private final Notifier inner; RetryingNotifier(Notifier n){ inner=n; } public void send(String m){ RuntimeException last=null; for(int i=0;i<3;i++){ try{ inner.send(m); return; } catch(RuntimeException e){ last=e; } } throw last; } }` and `final class MetricsNotifier implements Notifier { private final Notifier inner; private final LongAdder ok; ... public void send(String m){ inner.send(m); ok.increment(); } }`. Compose: `new MetricsNotifier(new RetryingNotifier(new SmsNotifier(gw)), counter)` — metrics outside counts one success per logical send, however many retries happened inside." },
    { level: "Understand", prompt: "In the composition above, what changes if you swap the order to `new RetryingNotifier(new MetricsNotifier(sms))`?", solution: "Now metrics sits inside the retry loop, so it only counts successful inner attempts — still one success per send, but if you also counted failures inside, you'd count every failed retry attempt. Placement decides what you measure: outer = per logical operation, inner = per attempt. Both can be valid; choose deliberately." },
    { level: "Design", prompt: "Why does java.io use Decorator instead of classes like `BufferedGzipFileInputStream`?", solution: "Sources (file, socket, byte array) and features (buffering, gzip, data parsing, pushback) are independent dimensions. Subclassing every combination would explode into hundreds of classes. Decorators let each feature be one class that wraps any `InputStream`, combined at runtime in any order." },
  ],
  interview: [
    { q: "What problem does Decorator solve?", a: "Adding optional responsibilities to objects without creating a subclass for every combination. Each decorator implements the same interface and wraps another component, adding behaviour before or after forwarding. They stack at runtime, so n features need n classes instead of 2ⁿ. java.io streams are the classic example.", bar: "Quantifying the subclass explosion and citing java.io." },
    { q: "How is Decorator different from Proxy?", a: "Same structure, different intent. A decorator adds behaviour and is usually composed by the client, often several layered together. A proxy controls access to the real subject — lazy initialisation, remote access, security, caching, transactions — and is usually created by infrastructure such as Spring AOP. A caller generally shouldn't know a proxy is there.", bar: "Intent plus who creates it." },
    { q: "Does the order of decorators matter?", a: "Yes. The outermost runs first on the way in and last on the way out. Compress-then-encrypt must have compression outside encryption on the write path, because encrypted data doesn't compress. Similarly, metrics outside retry counts logical operations; inside, it counts attempts.", bar: "A concrete ordering consequence." },
  ],
  references: [
    { title: "Refactoring.Guru — Decorator", url: "https://refactoring.guru/design-patterns/decorator" },
    { title: "Resilience4j (GitHub README)", url: "https://github.com/resilience4j/resilience4j", note: "See the Decorators examples for stacking retry, circuit breaker and bulkhead." },
  ],
};

const PROXY: DeepDive = {
  id: "dp-proxy",
  title: "Proxy: a stand-in that controls access to the real object",
  minutes: 24,
  goal: "Understand virtual, protection, remote and caching proxies, and exactly how Spring's @Transactional proxies work — including the self-invocation trap.",
  prereqs: ["Decorator chapter", "Interfaces & reflection basics", "Spring beans"],
  sections: [
    {
      heading: "The problem: you need to step in front of an object",
      blocks: [
        { kind: "prose", md: "Several situations share one shape:\n\n- A `HighResImage` takes 2 seconds to load from disk, but most screens never display it. You want it loaded **only when first drawn** (lazy).\n- A `ReportService` must only be callable by admins. You don't want permission checks inside every method (security).\n- An `ExchangeRateClient` calls a remote API that is slow and rate-limited. You want results **cached** for 60 seconds.\n- A `PaymentService` method must run **inside a database transaction**: begin before, commit after, roll back on exception.\n\nIn every case the client should call the object exactly as before, while something sits **in front of it** and decides when, whether and how the real call happens." },
      ],
    },
    {
      heading: "The core idea and structure",
      blocks: [
        { kind: "prose", md: "**Intent (GoF):** *Provide a surrogate or placeholder for another object to control access to it.*\n\n- **Subject** — the interface shared by the real object and the proxy.\n- **Real Subject** — the object doing the work.\n- **Proxy** — implements Subject, holds (or knows how to obtain) the Real Subject, and controls access to it.\n\nKinds of proxy: **virtual** (lazy creation), **protection** (access control), **remote** (stands in for an object in another process — gRPC/RMI stubs), **caching**, and **smart reference** (reference counting, logging, transactions)." },
        {
          kind: "diagram",
          caption: "The proxy and the real subject share an interface, so the client can't tell them apart.",
          height: 320,
          uml: {
            classes: [
              { name: "Client", members: ["-rates: RateService"] },
              { name: "RateService", stereotype: "Subject", members: ["+rate(from, to): BigDecimal"] },
              { name: "CachingRateProxy", stereotype: "Proxy", members: ["-real: RateService", "-cache", "+rate(from, to)"] },
              { name: "HttpRateService", stereotype: "Real Subject", members: ["+rate(from, to)"] },
            ],
            relations: [
              ["Client", "RateService", "uses"],
              ["CachingRateProxy", "RateService", "implements"],
              ["HttpRateService", "RateService", "implements"],
              ["CachingRateProxy", "HttpRateService", "delegates"],
            ],
          },
        },
      ],
    },
    {
      heading: "A complete Java implementation",
      blocks: [
        { kind: "code", caption: "A hand-written caching proxy.", code: `public final class CachingRateProxy implements RateService {
    private record Key(String from, String to) {}
    private record Entry(BigDecimal value, Instant at) {}

    private final RateService real;
    private final Duration ttl;
    private final ConcurrentHashMap<Key, Entry> cache = new ConcurrentHashMap<>();

    public CachingRateProxy(RateService real, Duration ttl) { this.real = real; this.ttl = ttl; }

    @Override
    public BigDecimal rate(String from, String to) {
        Key k = new Key(from, to);
        Entry e = cache.get(k);
        if (e != null && e.at().plus(ttl).isAfter(Instant.now())) return e.value();   // hit
        BigDecimal fresh = real.rate(from, to);                                         // miss: real call
        cache.put(k, new Entry(fresh, Instant.now()));
        return fresh;
    }
}` },
        { kind: "code", caption: "A virtual (lazy) proxy.", code: `public final class LazyImage implements Image {
    private final Path path;
    private HighResImage real;                       // not loaded yet

    public LazyImage(Path path) { this.path = path; }

    @Override public void draw(Canvas c) {
        if (real == null) real = new HighResImage(path);   // load on first use (single-threaded UI)
        real.draw(c);
    }
}` },
        { kind: "code", caption: "A dynamic proxy: one handler proxies any interface at runtime.", code: `@SuppressWarnings("unchecked")
static <T> T timed(T target, Class<T> iface) {
    return (T) Proxy.newProxyInstance(
        iface.getClassLoader(), new Class<?>[]{ iface },
        (proxy, method, args) -> {
            long t0 = System.nanoTime();
            try { return method.invoke(target, args); }
            finally { log.info("{} took {} µs", method.getName(), (System.nanoTime() - t0) / 1000); }
        });
}

RateService rates = timed(new HttpRateService(), RateService.class);` },
      ],
    },
    {
      heading: "How Spring's @Transactional actually works",
      blocks: [
        { kind: "prose", md: "When Spring sees `@Transactional`, `@Cacheable`, `@Async`, `@PreAuthorize` or `@Retryable` on a bean, it does **not** inject your class. It injects a **proxy** that wraps your bean. If the bean implements an interface Spring can use a JDK dynamic proxy; by default Spring Boot uses **CGLIB**, generating a runtime subclass of your class." },
        { kind: "trace", caption: "orderController calls orderService.placeOrder() with @Transactional.", steps: [
          "The controller's `orderService` field actually holds `OrderService$$SpringCGLIB$$0`, the proxy.",
          "The proxy's `placeOrder` runs the `TransactionInterceptor`: get a connection, `setAutoCommit(false)`, bind it to the current thread.",
          "The proxy calls the real `OrderService.placeOrder()` (your code). Repositories find the thread-bound connection and join the transaction.",
          "Your method returns normally → interceptor **commits**. It throws a `RuntimeException` → interceptor **rolls back** (checked exceptions do not roll back by default).",
          "The proxy returns the result to the controller, which never knew a proxy was involved.",
        ] },
        { kind: "callout", tone: "danger", title: "The self-invocation trap", md: "If `placeOrder()` (no annotation) calls `this.saveAudit()` (annotated `@Transactional(propagation = REQUIRES_NEW)`), the annotation is **ignored**. `this` is the real object, not the proxy, so the call never passes through the interceptor. The same applies to `@Async`, `@Cacheable` and `@Retryable`. Fixes: move the method to another bean, or inject the bean's own proxy. Also, `private` and `final` methods can't be proxied by CGLIB." },
      ],
    },
    {
      heading: "Proxy vs Decorator vs Adapter",
      blocks: [
        { kind: "prose", md: "- **Adapter** changes the interface. **Proxy** and **Decorator** keep it.\n- **Proxy** controls *access* and often manages the real object's lifecycle (creating it lazily, connecting remotely). **Decorator** adds *features* to an object the client already has, and is stacked by the client.\n- In practice the line blurs (a caching proxy could be called a caching decorator). In an interview, state the **intent**: 'I'm controlling access' → proxy; 'I'm layering features' → decorator." },
      ],
    },
    {
      heading: "Edge cases and when NOT to use it",
      blocks: [
        { kind: "prose", md: "- **Thread-safety of lazy proxies**: the `LazyImage` above can load twice under concurrency. For shared objects use the holder idiom, a lock, or `ConcurrentHashMap.computeIfAbsent`.\n- **Cache staleness**: a caching proxy must have a TTL or invalidation strategy, and a bounded size (Caffeine) to avoid memory leaks.\n- **Hidden cost**: a remote proxy makes a network call look like a local method call. Callers may loop over it naively (N+1 calls). Make remoteness visible in naming or API shape.\n- **Equality and `getClass()`**: proxies are different classes; Hibernate lazy proxies famously break `getClass()`-based `equals`.\n- **When not to use**: if no access control is needed, a proxy is pure indirection." },
      ],
    },
  ],
  outcomes: {
    explain: ["The kinds of proxy: virtual, protection, remote, caching, smart reference", "How Spring AOP proxies implement @Transactional", "Why self-invocation bypasses Spring annotations"],
    implement: ["A caching proxy with TTL", "A JDK dynamic proxy with an InvocationHandler"],
    gaps: ["Expecting @Transactional to work on this.method() calls", "Annotating private/final methods", "Unbounded caches in caching proxies"],
  },
  exercises: [
    { level: "Debug", prompt: "`@Service class Billing { public void runAll(){ for (var c : customers) charge(c); } @Transactional(propagation = REQUIRES_NEW) public void charge(Customer c){ ... } }`. One failed charge rolls back nothing and the others aren't isolated. Why?", solution: "`runAll()` calls `charge()` via `this`, bypassing the Spring proxy, so `@Transactional` on `charge` never applies — no new transaction per customer. Fix: move `charge` into a separate bean (e.g. `ChargeService`) injected into `Billing`, so each call goes through that bean's proxy and gets its own REQUIRES_NEW transaction." },
    { level: "Implement", prompt: "Write a protection proxy for `interface Reports { byte[] salaryReport(); }` that only allows users with role ADMIN (from `SecurityContext.currentUser()`).", solution: "`final class SecuredReports implements Reports { private final Reports real; SecuredReports(Reports r){ real = r; } public byte[] salaryReport(){ if (!SecurityContext.currentUser().hasRole(\"ADMIN\")) throw new AccessDeniedException(\"admin only\"); return real.salaryReport(); } }`. In Spring the same thing is `@PreAuthorize(\"hasRole('ADMIN')\")`, which generates the proxy for you." },
    { level: "Optimize", prompt: "Your caching proxy uses a plain `ConcurrentHashMap` with no eviction and memory grows for weeks. What do you change?", solution: "Bound it and expire it: use Caffeine (`Caffeine.newBuilder().maximumSize(10_000).expireAfterWrite(Duration.ofMinutes(1)).build(key -> real.rate(...))`), which also gives per-key loading so concurrent misses on the same key make one real call instead of many (avoids a cache stampede). Add metrics for hit rate." },
  ],
  interview: [
    { q: "How does @Transactional work under the hood?", a: "Spring wraps the bean in a proxy (CGLIB subclass by default, or a JDK dynamic proxy for interfaces). Calls through the proxy hit a `TransactionInterceptor` that starts a transaction, binds the connection to the thread, invokes the real method, then commits or rolls back on runtime exceptions. Because it's proxy-based, internal `this.method()` calls bypass it, and private/final methods can't be intercepted.", bar: "Naming the interceptor, thread-bound connection, rollback rule and the self-invocation limitation." },
    { q: "Name the different kinds of proxies.", a: "Virtual proxy (lazy creation, e.g. Hibernate lazy-loaded entities), protection proxy (access control, e.g. `@PreAuthorize`), remote proxy (local stub for a remote object, e.g. gRPC stubs or Feign clients), caching proxy (`@Cacheable`), and smart reference/logging proxies (`@Transactional`, metrics).", bar: "A real framework example for each kind." },
    { q: "JDK dynamic proxy vs CGLIB?", a: "JDK dynamic proxies are created by `java.lang.reflect.Proxy` and can only implement interfaces. CGLIB (used by Spring) generates a subclass at runtime, so it can proxy classes without interfaces, but can't intercept `final` classes/methods or `private` methods. Spring Boot defaults to CGLIB proxies.", bar: "Knowing the final/private limitation and Boot's default." },
  ],
  references: [
    { title: "Refactoring.Guru — Proxy", url: "https://refactoring.guru/design-patterns/proxy" },
    { title: "Spring — Understanding AOP proxies", url: "https://docs.spring.io/spring-framework/reference/core/aop/proxying.html", note: "Includes the self-invocation explanation." },
    { title: "java.lang.reflect.Proxy (Java SE API)", url: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/reflect/Proxy.html" },
  ],
};

const FACADE: DeepDive = {
  id: "dp-facade",
  title: "Facade: one simple front door to a complicated subsystem",
  minutes: 16,
  goal: "Give clients a small, task-oriented API over many collaborating classes, reducing coupling without hiding the subsystem from those who need it.",
  prereqs: ["Layered architecture basics", "Adapter chapter"],
  sections: [
    {
      heading: "The problem: every client must know the whole subsystem",
      blocks: [
        { kind: "prose", md: "Placing an order touches inventory, pricing, payments, shipping and notifications. Without a facade, every caller — the REST controller, the mobile API, the admin tool, a batch job — repeats the same choreography:" },
        {
          kind: "code",
          caption: "Without a facade: the choreography is duplicated in every caller.",
          code: `inventory.reserve(items);
Money total = pricing.price(items, coupon);
PaymentResult p = payments.charge(total, card);
if (!p.ok()) { inventory.release(items); throw new PaymentFailed(); }
Shipment s = shipping.schedule(address, items);
notifications.orderConfirmed(user, s.eta());`,
        },
        { kind: "prose", md: "Each caller is coupled to five services and their correct order. When the order changes (say, fraud checks must happen before payment), you edit every caller, and someone will forget the compensation step `inventory.release`." },
      ],
    },
    {
      heading: "The core idea and structure",
      blocks: [
        { kind: "prose", md: "**Intent (GoF):** *Provide a unified interface to a set of interfaces in a subsystem. Facade defines a higher-level interface that makes the subsystem easier to use.*\n\n- **Facade** — knows which subsystem classes handle a request and delegates in the right order (`OrderFacade.placeOrder`).\n- **Subsystem classes** — do the real work; they don't know the facade exists.\n- **Clients** — use the facade for common tasks, but *may still* use subsystem classes directly for advanced needs. A facade simplifies; it does not have to lock things away." },
        {
          kind: "diagram",
          caption: "Clients talk to one facade; the facade coordinates the subsystem.",
          height: 380,
          uml: {
            classes: [
              { name: "OrderController", stereotype: "Client", members: ["-orders: OrderFacade"] },
              { name: "OrderFacade", stereotype: "Facade", members: ["+placeOrder(cmd): OrderId"] },
              { name: "InventoryService", members: ["+reserve()", "+release()"] },
              { name: "PricingService", members: ["+price()"] },
              { name: "PaymentService", members: ["+charge()"] },
              { name: "ShippingService", members: ["+schedule()"] },
            ],
            relations: [
              ["OrderController", "OrderFacade", "uses"],
              ["OrderFacade", "InventoryService", "uses"],
              ["OrderFacade", "PricingService", "uses"],
              ["OrderFacade", "PaymentService", "uses"],
              ["OrderFacade", "ShippingService", "uses"],
            ],
          },
        },
      ],
    },
    {
      heading: "A complete Java implementation",
      blocks: [
        { kind: "code", caption: "The facade owns the choreography and the compensation.", code: `@Service
public class OrderFacade {
    private final InventoryService inventory;
    private final PricingService pricing;
    private final PaymentService payments;
    private final ShippingService shipping;
    private final NotificationService notifications;

    // constructor injection omitted

    public OrderConfirmation placeOrder(PlaceOrderCommand cmd) {
        inventory.reserve(cmd.items());
        try {
            Money total = pricing.price(cmd.items(), cmd.coupon());
            PaymentResult paid = payments.charge(total, cmd.card());
            if (!paid.ok()) throw new PaymentFailedException(paid.reason());
            Shipment shipment = shipping.schedule(cmd.address(), cmd.items());
            notifications.orderConfirmed(cmd.userId(), shipment.eta());
            return new OrderConfirmation(paid.txnId(), shipment.eta());
        } catch (RuntimeException e) {
            inventory.release(cmd.items());          // compensation lives in ONE place
            throw e;
        }
    }
}` },
        { kind: "code", caption: "Every client now makes one call.", code: `OrderConfirmation c = orderFacade.placeOrder(cmd);` },
        { kind: "callout", tone: "success", title: "What we bought", md: "Clients depend on one class instead of five. The order of steps and the compensation logic are defined once. Adding a fraud check is a one-line change inside the facade." },
      ],
    },
    {
      heading: "Where you see it for real",
      blocks: [
        { kind: "prose", md: "- **`JdbcTemplate`** hides connections, statements, result sets and exception translation behind `query(...)`.\n- **SLF4J** is a facade over logging frameworks (and uses adapters underneath).\n- **`RestTemplate` / `WebClient`** — a simple API over HTTP connection management, serialization and error handling.\n- **Application services** in layered or DDD architectures are facades: controllers call `OrderApplicationService`, which coordinates domain objects and repositories.\n- **API Gateway / Backend-for-Frontend** — the same idea at system-design scale: one endpoint for the mobile app that fans out to several microservices." },
      ],
    },
    {
      heading: "Facade vs Adapter vs Mediator",
      blocks: [
        { kind: "prose", md: "**vs Adapter** — adapter makes one object fit an **existing expected** interface; facade **defines a new, simpler** interface over **many** objects.\n\n**vs Mediator** — both centralise coordination. A facade is **one-directional**: clients call it, it calls the subsystem; the subsystem doesn't know it. A mediator is **bidirectional**: colleagues send events *to* the mediator, and it calls *back* into other colleagues." },
      ],
    },
    {
      heading: "Edge cases and when NOT to use it",
      blocks: [
        { kind: "callout", tone: "warn", title: "The god-facade", md: "A facade that grows to 60 methods covering every feature becomes a **god object** that everything depends on. Keep facades **task-oriented** and split them by use case (`CheckoutFacade`, `ReturnsFacade`) rather than one `EverythingFacade`." },
        { kind: "prose", md: "- **Business logic creeping in**: a facade should coordinate, not compute prices or validate rules. Real domain logic belongs in the subsystem.\n- **Transactions and distributed calls**: if the subsystem calls are remote microservices, a facade's try/catch isn't enough for consistency — you need a saga with compensations and idempotency.\n- **When not to use**: if clients genuinely need fine-grained control of each subsystem call, or there is only one client, a facade is extra indirection." },
      ],
    },
  ],
  outcomes: {
    explain: ["What a facade simplifies and why it doesn't need to hide the subsystem", "Facade vs Adapter vs Mediator", "The god-facade failure mode"],
    implement: ["A use-case facade with centralised ordering and compensation"],
    gaps: ["Putting domain rules into the facade", "One huge facade for an entire application"],
  },
  exercises: [
    { level: "Design", prompt: "A video upload requires: virus scan, transcoding to 3 resolutions, thumbnail generation, metadata DB write, CDN purge. Design the facade's public API and describe what stays out of it.", solution: "`VideoPublishingFacade.publish(UploadCommand) -> VideoId` (and maybe `status(VideoId)`). Inside it coordinates `VirusScanner`, `Transcoder`, `ThumbnailService`, `VideoRepository`, `CdnClient`, ideally by enqueueing jobs since transcoding is slow. Out of it: transcoding algorithms, codec settings, retry policies for each service — those stay in the subsystem classes. Advanced clients (an admin re-transcode tool) can still call `Transcoder` directly." },
    { level: "Understand", prompt: "Why is `JdbcTemplate` considered a facade, and what subsystem does it hide?", solution: "It offers a few high-level methods (`query`, `update`, `queryForObject`) over the JDBC subsystem: obtaining/releasing `Connection`s from a `DataSource`, creating `PreparedStatement`s, binding parameters, iterating `ResultSet`s, closing resources and translating `SQLException` into Spring's `DataAccessException` hierarchy. You can still drop to raw JDBC if needed." },
    { level: "Refactor", prompt: "Three controllers each call 4 services in the same order to register a user. A new 'send welcome coupon' step must be added. Describe the refactor.", solution: "Extract a `UserRegistrationFacade.register(cmd)` that contains the 4 calls in the correct order plus the new coupon step and any compensation. Replace the duplicated code in the three controllers with a call to the facade. Future step changes now touch one class." },
  ],
  interview: [
    { q: "What is a Facade and why use it?", a: "A facade provides a simple, task-oriented interface to a complex subsystem of many classes. It reduces coupling (clients depend on one class), centralises the ordering of calls and error handling, and makes the subsystem easier to use correctly. Clients can still access the subsystem directly when they need advanced features.", bar: "Mentioning centralised ordering/compensation, not just 'simplifies'." },
    { q: "Give a framework example of a facade.", a: "Spring's `JdbcTemplate` is a facade over raw JDBC: connections, statements, result sets and exception translation sit behind a few `query`/`update` methods. SLF4J is a facade over logging implementations. At architecture level, an API Gateway or BFF is a facade over microservices.", bar: "Connecting the code-level pattern to system design (API gateway/BFF)." },
    { q: "What's the danger with facades?", a: "They can grow into god objects that everyone depends on and that accumulate business logic. Keep them thin and split them by use case; real rules belong in the domain/subsystem.", bar: "Naming the god-object risk and the fix." },
  ],
  references: [
    { title: "Refactoring.Guru — Facade", url: "https://refactoring.guru/design-patterns/facade" },
    { title: "Spring — JdbcTemplate", url: "https://docs.spring.io/spring-framework/reference/data-access/jdbc/core.html", note: "A facade over JDBC." },
  ],
};

const COMPOSITE: DeepDive = {
  id: "dp-composite",
  title: "Composite: treat a tree and a single item the same way",
  minutes: 18,
  goal: "Model part-whole hierarchies so clients handle individual objects and groups uniformly through one interface and recursion.",
  prereqs: ["Recursion", "Interfaces & polymorphism"],
  sections: [
    {
      heading: "The problem: trees of mixed things",
      blocks: [
        { kind: "prose", md: "A file system has files and folders; folders contain files and other folders. You need `size()` for anything. Without a common abstraction the client writes type checks:" },
        {
          kind: "code",
          caption: "Naive — the client must know whether it holds a leaf or a container.",
          code: `long size(Object node) {
    if (node instanceof File f) return f.bytes();
    if (node instanceof Folder d) {
        long sum = 0;
        for (Object child : d.children()) sum += size(child);
        return sum;
    }
    throw new IllegalArgumentException();
}`,
        },
        { kind: "prose", md: "Every operation (size, search, permissions, delete) repeats this branching. The same shape appears in org charts (employee/manager), UI layouts (widget/panel), menus (item/sub-menu), product bundles (product/bundle) and expression trees (number/operation)." },
      ],
    },
    {
      heading: "The core idea and structure",
      blocks: [
        { kind: "prose", md: "**Intent (GoF):** *Compose objects into tree structures to represent part-whole hierarchies. Composite lets clients treat individual objects and compositions of objects uniformly.*\n\n- **Component** — the common interface (`FileSystemNode` with `size()`).\n- **Leaf** — has no children; does the work directly (`FileNode`).\n- **Composite** — holds children (Components) and implements operations by **delegating to its children** and combining results (`FolderNode`).\n\nThe key is that a Composite's children are typed as **Component**, so a folder can hold files or folders, and recursion falls out of polymorphism." },
        {
          kind: "diagram",
          caption: "Composite: a container is itself a component, so trees nest to any depth.",
          height: 320,
          uml: {
            classes: [
              { name: "FileSystemNode", stereotype: "Component", members: ["+name()", "+size(): long"] },
              { name: "FileNode", stereotype: "Leaf", members: ["-bytes", "+size()"] },
              { name: "FolderNode", stereotype: "Composite", members: ["-children: List<FileSystemNode>", "+add(node)", "+size()"] },
            ],
            relations: [
              ["FileNode", "FileSystemNode", "implements"],
              ["FolderNode", "FileSystemNode", "implements"],
              ["FolderNode", "FileSystemNode", "contains *"],
            ],
          },
        },
      ],
    },
    {
      heading: "A complete Java implementation",
      blocks: [
        { kind: "code", caption: "Component, Leaf and Composite.", code: `public sealed interface FileSystemNode permits FileNode, FolderNode {
    String name();
    long size();
}

public record FileNode(String name, long bytes) implements FileSystemNode {
    public long size() { return bytes; }
}

public final class FolderNode implements FileSystemNode {
    private final String name;
    private final List<FileSystemNode> children = new ArrayList<>();

    public FolderNode(String name) { this.name = name; }
    public String name() { return name; }

    public FolderNode add(FileSystemNode child) {
        if (child == this) throw new IllegalArgumentException("cycle");
        children.add(child);
        return this;
    }

    public long size() {
        return children.stream().mapToLong(FileSystemNode::size).sum();   // delegate + combine
    }
}` },
        { kind: "code", caption: "The client never checks types.", code: `FolderNode root = new FolderNode("root")
    .add(new FileNode("a.txt", 1_200))
    .add(new FolderNode("img")
        .add(new FileNode("logo.png", 40_000))
        .add(new FileNode("hero.jpg", 250_000)));

long total = root.size();            // 291,200 — same call works on a file or a folder` },
      ],
    },
    {
      heading: "How it behaves internally (execution trace)",
      blocks: [
        { kind: "trace", caption: "root.size() on the tree above.", steps: [
          "`root.size()` streams its two children and calls `size()` on each.",
          "`a.txt` is a leaf → returns 1,200 immediately.",
          "`img` is a composite → recursively calls `size()` on `logo.png` (40,000) and `hero.jpg` (250,000) and returns 290,000.",
          "`root` sums 1,200 + 290,000 = 291,200. Recursion is driven entirely by virtual dispatch; there is no `instanceof` anywhere.",
        ] },
      ],
    },
    {
      heading: "Where you see it for real",
      blocks: [
        { kind: "prose", md: "- **UI trees**: Swing's `Container extends Component`; the DOM; React component trees.\n- **Pricing a bundle**: an e-commerce `Bundle` of products and other bundles, where `price()` sums children minus a bundle discount.\n- **Org charts / permissions**: groups containing users and other groups (LDAP, IAM).\n- **Expression trees and ASTs**: `Add(Number(2), Multiply(Number(3), Number(4)))`.evaluate().\n- **Spring Security**: `CompositeFilter`; Spring's `CompositeCacheManager` and `CompositePropertySource` delegate to a list of the same type." },
      ],
    },
    {
      heading: "Design choices, edge cases and when NOT to use it",
      blocks: [
        { kind: "prose", md: "**Transparency vs safety.** Should `add()`/`remove()` be on the Component interface? Putting them there (GoF 'transparency') lets clients treat everything uniformly but leaves leaves with methods that must throw. Putting them only on Composite ('safety') is type-safe but clients must know what they hold. Modern Java usually prefers **safety**, and sealed interfaces + pattern matching make the occasional type check clean." },
        { kind: "callout", tone: "danger", title: "Cycles and depth", md: "If a folder is added (directly or indirectly) to its own descendant, `size()` recurses forever → `StackOverflowError`. Guard on insertion (check ancestors) or track visited nodes. Very deep trees can also overflow the stack; switch to an iterative traversal with an explicit stack." },
        { kind: "prose", md: "- **Performance**: recomputing `size()` on a huge tree every call is O(n). Cache the aggregate in composites and invalidate up the parent chain on change.\n- **When not to use**: if the structure isn't recursive (a flat list of items) or leaves and groups need genuinely different operations, a common interface forces awkward methods." },
      ],
    },
  ],
  outcomes: {
    explain: ["How Composite removes type-checks from tree operations", "Transparency vs safety in the Component interface", "Cycle and deep-recursion risks"],
    implement: ["A Component/Leaf/Composite hierarchy with recursive aggregation", "Cycle detection on insertion"],
    gaps: ["Adding a node to its own subtree", "Using Composite for flat, non-recursive data"],
  },
  exercises: [
    { level: "Implement", prompt: "Model a product catalogue where a `Bundle` can contain products and other bundles, and `price()` of a bundle is the sum of children minus 10%.", solution: "`sealed interface Item permits Product, Bundle { Money price(); }`, `record Product(String sku, Money price) implements Item {}`, `final class Bundle implements Item { private final List<Item> items; public Money price(){ Money sum = items.stream().map(Item::price).reduce(Money.ZERO, Money::plus); return sum.times(new BigDecimal(\"0.90\")); } }`. Nested bundles apply their own 10% recursively, which you should confirm is the business rule." },
    { level: "Debug", prompt: "A permission check `group.hasMember(user)` over nested groups throws StackOverflowError in production. Group data comes from an admin UI. What happened and how do you fix it?", solution: "An admin created a cycle (Group A contains B, B contains A), so recursion never terminates. Fixes: reject cycles when adding membership (walk ancestors / check reachability before insert), and make traversal defensive with a `visited` set so bad data can't crash the service." },
    { level: "Understand", prompt: "Why do many modern Java designs choose the 'safe' Composite (add/remove only on the composite)?", solution: "Putting `add()` on leaves forces them to throw `UnsupportedOperationException`, moving a type error to runtime. The safe variant keeps child management only where it makes sense, and sealed interfaces plus pattern-matching `switch` make the occasional need to distinguish leaf/composite exhaustive and compiler-checked." },
  ],
  interview: [
    { q: "When would you use the Composite pattern?", a: "When data forms a part-whole tree and clients should treat single items and groups the same way: file systems, UI component trees, org charts, nested product bundles, expression trees. Leaves and composites share an interface; composites implement operations by delegating to children and combining results, so client code has no type checks.", bar: "Several domains and the 'delegate and combine' mechanic." },
    { q: "What are the risks with Composite?", a: "Cycles causing infinite recursion, very deep trees overflowing the stack, O(n) recomputation of aggregates, and an awkward interface if leaf-only or composite-only operations are forced onto the common type. Guard against cycles on insert, cache aggregates, and keep child management on the composite.", bar: "Practical failure modes, not just the definition." },
    { q: "How does Composite relate to Decorator?", a: "Both use recursive composition through a shared interface. A decorator has exactly one wrapped child and adds behaviour; a composite has many children and aggregates their results. They're often used together, e.g. decorating a node in a UI tree with a border.", bar: "One child + behaviour vs many children + aggregation." },
  ],
  references: [
    { title: "Refactoring.Guru — Composite", url: "https://refactoring.guru/design-patterns/composite" },
    { title: "Oracle — Sealed classes", url: "https://docs.oracle.com/en/java/javase/21/language/sealed-classes-and-interfaces.html", note: "Useful for safe Composite hierarchies." },
  ],
};

const BRIDGE: DeepDive = {
  id: "dp-bridge",
  title: "Bridge: split two independent dimensions into two hierarchies",
  minutes: 20,
  goal: "Avoid an N×M class explosion by separating an abstraction from its implementation so both can vary independently.",
  prereqs: ["Composition over inheritance", "Strategy and Adapter chapters"],
  sections: [
    {
      heading: "The problem: two dimensions multiplied by inheritance",
      blocks: [
        { kind: "prose", md: "A notification system has **message types** (Alert, Reminder, Marketing) and **channels** (Email, SMS, Push). With inheritance you get `EmailAlert`, `SmsAlert`, `PushAlert`, `EmailReminder`, ... — 3 × 3 = 9 classes. Add WhatsApp and it's 12; add a 'Digest' type and it's 16. Each new item on one axis forces new classes across the other, and the shared logic (formatting an alert) is duplicated per channel.\n\nThe root cause is using **one** inheritance tree for **two independent** reasons to vary." },
      ],
    },
    {
      heading: "The core idea and structure",
      blocks: [
        { kind: "prose", md: "**Intent (GoF):** *Decouple an abstraction from its implementation so that the two can vary independently.*\n\n'Abstraction' and 'implementation' here don't mean interface vs class. They mean two layers:\n\n- **Abstraction** — the high-level concept the client uses (`Notification` and its refinements `AlertNotification`, `ReminderNotification`). It holds a reference to an Implementor.\n- **Implementor** — the low-level platform it runs on (`Channel` with `EmailChannel`, `SmsChannel`).\n\nThe reference from Abstraction to Implementor is the **bridge**. Each hierarchy grows on its own: N + M classes instead of N × M." },
        {
          kind: "diagram",
          caption: "Two hierarchies joined by one has-a reference: the bridge.",
          height: 380,
          uml: {
            classes: [
              { name: "Notification", stereotype: "Abstraction", members: ["#channel: Channel", "+send(user)"] },
              { name: "Channel", stereotype: "Implementor", members: ["+deliver(to, title, body)"] },
              { name: "AlertNotification", members: ["+send(user)"] },
              { name: "EmailChannel", members: ["+deliver(...)"] },
              { name: "ReminderNotification", members: ["+send(user)"] },
              { name: "SmsChannel", members: ["+deliver(...)"] },
            ],
            relations: [
              ["Notification", "Channel", "bridge (has-a)"],
              ["AlertNotification", "Notification", "extends"],
              ["ReminderNotification", "Notification", "extends"],
              ["EmailChannel", "Channel", "implements"],
              ["SmsChannel", "Channel", "implements"],
            ],
          },
        },
      ],
    },
    {
      heading: "A complete Java implementation",
      blocks: [
        { kind: "code", caption: "Implementor hierarchy: how to deliver.", code: `public interface Channel {
    void deliver(Recipient to, String title, String body);
}

public final class EmailChannel implements Channel {
    public void deliver(Recipient to, String title, String body) { smtp.send(to.email(), title, body); }
}

public final class SmsChannel implements Channel {
    public void deliver(Recipient to, String title, String body) {
        String text = title + ": " + body;
        gateway.sms(to.phone(), text.length() <= 160 ? text : text.substring(0, 157) + "...");   // SMS has no title, max 160 chars
    }
}` },
        { kind: "code", caption: "Abstraction hierarchy: what to say.", code: `public abstract class Notification {
    protected final Channel channel;                     // the bridge
    protected Notification(Channel channel) { this.channel = channel; }
    public abstract void send(Recipient to);
}

public final class AlertNotification extends Notification {
    private final String incident;
    public AlertNotification(Channel ch, String incident) { super(ch); this.incident = incident; }
    public void send(Recipient to) {
        channel.deliver(to, "ALERT", "Incident: " + incident + ". Please acknowledge.");
    }
}

public final class ReminderNotification extends Notification {
    private final LocalDateTime at;
    public ReminderNotification(Channel ch, LocalDateTime at) { super(ch); this.at = at; }
    public void send(Recipient to) {
        channel.deliver(to, "Reminder", "You have an appointment at " + at);
    }
}` },
        { kind: "code", caption: "Combine any type with any channel at runtime.", code: `new AlertNotification(new SmsChannel(), "DB latency > 2s").send(oncall);
new ReminderNotification(new EmailChannel(), tomorrow9am).send(patient);
// Adding WhatsApp = 1 new Channel class. Adding Digest = 1 new Notification class.` },
      ],
    },
    {
      heading: "Where you see it for real",
      blocks: [
        { kind: "prose", md: "- **JDBC**: the `java.sql` API (abstraction: `DriverManager`, `Connection`, `Statement`) is bridged to vendor drivers (implementation). Your code evolves independently of MySQL or Postgres drivers.\n- **SLF4J** API vs logging backends — partly Bridge, partly Adapter.\n- **Collections**: `Collections.newSetFromMap(map)` builds a `Set` abstraction on any `Map` implementation.\n- **GUI toolkits**: AWT components (abstraction) with platform-specific peers (implementation)." },
      ],
    },
    {
      heading: "Bridge vs Strategy vs Adapter",
      blocks: [
        { kind: "prose", md: "**vs Strategy** — structurally similar (an object holds an interface reference). Strategy swaps **one algorithm** inside a context. Bridge splits **a whole class hierarchy** into two that grow independently; the abstraction side has its own subclasses too.\n\n**vs Adapter** — Adapter is applied **after** the fact to make existing mismatched things work. Bridge is designed **up front** so two dimensions never get tangled.\n\n**vs Abstract Factory** — they combine: an abstract factory can create the right implementor for a bridge." },
      ],
    },
    {
      heading: "Edge cases and when NOT to use it",
      blocks: [
        { kind: "prose", md: "- **Leaky implementor interface**: if SMS can't carry a title but the `Channel` interface demands one, each implementor must decide how to degrade. Design the implementor interface around the **lowest common capabilities**, with optional capabilities queried explicitly.\n- **Premature bridging**: if only one dimension actually varies, Bridge is over-engineering — use Strategy or plain polymorphism.\n- **Recognising it in interviews**: the clue is a class name made of **two words from two lists** (`EmailAlert`, `SmsReminder`). Say: 'these are two independent dimensions, I'll split them with a bridge.'" },
      ],
    },
  ],
  outcomes: {
    explain: ["Why one inheritance tree for two dimensions causes N×M classes", "What 'abstraction' and 'implementation' mean in Bridge", "Bridge vs Strategy vs Adapter"],
    implement: ["Split a combined hierarchy into abstraction + implementor joined by composition"],
    gaps: ["Applying Bridge when only one dimension varies", "Designing an implementor interface some platforms can't honour"],
  },
  exercises: [
    { level: "Refactor", prompt: "You have `PdfInvoiceReport`, `PdfSalesReport`, `ExcelInvoiceReport`, `ExcelSalesReport`, `CsvInvoiceReport`, `CsvSalesReport`. Refactor with Bridge and count classes before/after if you add 2 report types and 1 format.", solution: "Abstraction: `abstract class Report { protected final Renderer renderer; abstract byte[] generate(); }` with `InvoiceReport`, `SalesReport`. Implementor: `interface Renderer { void title(String); void table(List<String> headers, List<List<Object>> rows); byte[] finish(); }` with `PdfRenderer`, `ExcelRenderer`, `CsvRenderer`. Before adding: 6 classes vs 2 + 3 = 5. After adding 2 report types and 1 format: inheritance needs 4 × 4 = 16; Bridge needs 4 + 4 = 8." },
    { level: "Understand", prompt: "Explain why JDBC is an example of Bridge.", solution: "Application code is written against the `java.sql` abstraction (`Connection`, `PreparedStatement`, `ResultSet`). Each database vendor provides the implementation side (a driver). The two evolve independently: apps don't change when a driver is upgraded or replaced, and drivers don't care which application uses them. `DriverManager` connects them at runtime." },
    { level: "Design", prompt: "Shapes (Circle, Square) must render on Canvas or SVG. Sketch Bridge, and name what goes in the implementor interface.", solution: "Abstraction: `abstract class Shape { protected final Renderer r; abstract void draw(); }`, `Circle` calls `r.circle(x, y, radius)`, `Square` calls `r.polygon(points)`. Implementor: `interface Renderer { void circle(double x, double y, double r); void polygon(List<Point> pts); }` with `CanvasRenderer`, `SvgRenderer`. The implementor offers low-level drawing primitives; shapes express themselves in terms of those primitives." },
  ],
  interview: [
    { q: "What problem does Bridge solve?", a: "The N×M explosion when one inheritance hierarchy is used for two independent dimensions, like message type × delivery channel. Bridge splits them into an abstraction hierarchy and an implementor hierarchy, with the abstraction holding a reference to an implementor. Each side grows independently, so you need N + M classes.", bar: "Quantifying N×M vs N+M and naming both hierarchies." },
    { q: "How does Bridge differ from Strategy?", a: "Strategy swaps a single algorithm inside one context class. Bridge separates two whole hierarchies; the abstraction side has its own subclasses that use the implementor's primitives. Structurally both use composition through an interface; the difference is scale and intent — designed-in separation of two dimensions versus pluggable behaviour.", bar: "Recognising both sides have subclasses in Bridge." },
    { q: "How do you spot a need for Bridge in a design interview?", a: "Class names that combine words from two lists (EmailAlert, SmsReminder), or a requirement like 'support these report types in these formats'. When adding one item to either list forces new classes across the other, split the dimensions with a bridge.", bar: "A practical heuristic." },
  ],
  references: [
    { title: "Refactoring.Guru — Bridge", url: "https://refactoring.guru/design-patterns/bridge" },
    { title: "java.sql package (Java SE API)", url: "https://docs.oracle.com/en/java/javase/21/docs/api/java.sql/java/sql/package-summary.html", note: "The JDBC abstraction." },
  ],
};

export const STRUCTURAL_DIVES: DeepDive[] = [ADAPTER, DECORATOR, PROXY, FACADE, COMPOSITE, BRIDGE];
