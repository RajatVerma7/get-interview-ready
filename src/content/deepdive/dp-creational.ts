import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   CREATIONAL — Factory Method, Abstract Factory, Builder, Singleton, Prototype
   ════════════════════════════════════════════════════════════════════ */

const FACTORY_METHOD: DeepDive = {
  id: "dp-factory-method",
  title: "Factory Method: let a method decide which class to create",
  minutes: 24,
  goal: "Remove hard-coded `new ConcreteX()` from client code so new product types can be added without editing the code that uses them.",
  prereqs: ["Interfaces & polymorphism", "Strategy chapter", "Open/Closed Principle"],
  sections: [
    {
      heading: "The problem: `new` welds you to a concrete class",
      blocks: [
        { kind: "prose", md: "You run a notification service. Version one only sends email, so the code is direct:" },
        {
          kind: "code",
          caption: "Naive v1 — the client decides the concrete class with a switch.",
          code: `public class NotificationService {
    public void notify(User user, String msg, Channel channel) {
        Notifier notifier;
        switch (channel) {
            case EMAIL -> notifier = new EmailNotifier(smtpClient);
            case SMS   -> notifier = new SmsNotifier(twilioClient, user.phone());
            case PUSH  -> notifier = new PushNotifier(fcmClient);
            default    -> throw new IllegalArgumentException("Unknown " + channel);
        }
        notifier.send(user, msg);
    }
}`,
        },
        { kind: "prose", md: "It works. Then product adds WhatsApp. Then Slack for internal alerts. Each new channel edits `NotificationService`, and the same switch has been copied into `RetryJob` and `DigestScheduler` because they also need to build notifiers. The *using* code and the *creating* code are tangled: to change how an SMS notifier is constructed (a new constructor argument), you hunt down every `new SmsNotifier(...)` in the codebase." },
        { kind: "callout", tone: "info", title: "Two separate jobs in one place", md: "Code that **uses** an object should not also have to know **which class to build and how to build it**. Creation logic changes for different reasons (new types, new constructor arguments, pooling, caching) than usage logic does. Factory patterns pull creation out into its own place." },
      ],
    },
    {
      heading: "Simple factory vs the GoF Factory Method",
      blocks: [
        { kind: "prose", md: "There are three things people call a factory. Knowing the difference is an easy interview win.\n\n1. **Simple factory** (not a GoF pattern, but the most common in practice): one class with a static or instance method that contains the switch. `NotifierFactory.create(channel)`. The switch still exists, but it exists **once**, in one place, instead of being copied around.\n2. **Static factory method** (Effective Java, Item 1): a named static method on the class itself instead of a constructor, e.g. `List.of(...)`, `Optional.empty()`, `Integer.valueOf(42)`. It can return a cached instance or a subtype.\n3. **GoF Factory Method**: a base class defines an abstract `createX()` method that its **subclasses override** to decide which concrete product to instantiate. The base class contains logic that *uses* the product but never names its concrete class." },
        { kind: "callout", tone: "warn", title: "Don't mix them up in an interview", md: "If an interviewer asks for Factory Method and you show a static `create(type)` with a switch, you showed a *simple factory*. That is fine to use, but name it correctly, then explain that the GoF version replaces the switch with **subclass overriding** (inheritance) so adding a product means adding a subclass." },
      ],
    },
    {
      heading: "The core idea and structure",
      blocks: [
        { kind: "prose", md: "**Intent (GoF):** *Define an interface for creating an object, but let subclasses decide which class to instantiate. Factory Method lets a class defer instantiation to subclasses.*\n\nFour participants:\n\n- **Product** — the interface for objects the factory method creates (`Notifier`).\n- **Concrete Product** — real implementations (`EmailNotifier`, `SmsNotifier`).\n- **Creator** — declares the factory method `createNotifier()` and contains the business logic that uses it (`NotificationSender`).\n- **Concrete Creator** — overrides the factory method to return one concrete product (`EmailSender`)." },
        {
          kind: "diagram",
          caption: "Factory Method: the Creator uses a Product it never names; subclasses choose which one.",
          height: 400,
          uml: {
            classes: [
              { name: "NotificationSender", stereotype: "Creator", members: ["+send(user, msg)", "#createNotifier(): Notifier"] },
              { name: "Notifier", stereotype: "interface", members: ["+send(user, msg)"] },
              { name: "EmailSender", members: ["#createNotifier()"] },
              { name: "SmsSender", members: ["#createNotifier()"] },
              { name: "EmailNotifier", members: ["+send(user, msg)"] },
              { name: "SmsNotifier", members: ["+send(user, msg)"] },
            ],
            relations: [
              ["NotificationSender", "Notifier", "uses"],
              ["EmailSender", "NotificationSender", "extends"],
              ["SmsSender", "NotificationSender", "extends"],
              ["EmailNotifier", "Notifier", "implements"],
              ["SmsNotifier", "Notifier", "implements"],
            ],
          },
        },
        { kind: "prose", md: "Notice the parallel hierarchies: one creator subclass per product. That is the signature shape of Factory Method, and also its main cost." },
      ],
    },
    {
      heading: "A complete Java implementation",
      blocks: [
        { kind: "code", caption: "Step 1 — the Product interface and concrete products.", code: `public interface Notifier {
    void send(User user, String message);
}

public final class EmailNotifier implements Notifier {
    private final SmtpClient smtp;
    public EmailNotifier(SmtpClient smtp) { this.smtp = smtp; }
    public void send(User user, String message) { smtp.send(user.email(), message); }
}

public final class SmsNotifier implements Notifier {
    private final SmsGateway gateway;
    public SmsNotifier(SmsGateway gateway) { this.gateway = gateway; }
    public void send(User user, String message) { gateway.sms(user.phone(), message); }
}` },
        { kind: "code", caption: "Step 2 — the Creator: shared logic around a product it doesn't name.", code: `public abstract class NotificationSender {

    /** The factory method. Subclasses decide the concrete Notifier. */
    protected abstract Notifier createNotifier();

    /** Business logic shared by every channel: rate-limit, log, send, audit. */
    public final void send(User user, String message) {
        if (user.optedOut()) return;
        Notifier notifier = createNotifier();          // <- no 'new ConcreteX' here
        notifier.send(user, message);
        audit.record(user.id(), getClass().getSimpleName());
    }
}` },
        { kind: "code", caption: "Step 3 — Concrete Creators override only the factory method.", code: `public final class EmailSender extends NotificationSender {
    private final SmtpClient smtp;
    public EmailSender(SmtpClient smtp) { this.smtp = smtp; }
    @Override protected Notifier createNotifier() { return new EmailNotifier(smtp); }
}

public final class SmsSender extends NotificationSender {
    private final SmsGateway gateway;
    public SmsSender(SmsGateway gateway) { this.gateway = gateway; }
    @Override protected Notifier createNotifier() { return new SmsNotifier(gateway); }
}` },
        { kind: "code", caption: "Step 4 — the client depends on the abstract Creator only.", code: `NotificationSender sender = new SmsSender(gateway);   // chosen once, at wiring time
sender.send(user, "Your OTP is 482913");               // client never sees SmsNotifier` },
        { kind: "callout", tone: "success", title: "What we bought", md: "Adding WhatsApp means adding `WhatsAppNotifier` and `WhatsAppSender`. `NotificationSender.send()` — the opt-out check, the audit — is untouched and reused. Creation rules for SMS live in exactly one method." },
      ],
    },
    {
      heading: "How it behaves internally (execution trace)",
      blocks: [
        { kind: "trace", caption: "sender.send(user, msg) where sender is an SmsSender.", steps: [
          "Client calls `send()`. It is declared `final` in `NotificationSender`, so the base-class logic always runs; subclasses can't skip the opt-out check.",
          "`send()` calls `createNotifier()`. This is a virtual call: the JVM dispatches to `SmsSender.createNotifier()` because that is the runtime type.",
          "`SmsSender.createNotifier()` executes `new SmsNotifier(gateway)` and returns it typed as `Notifier`.",
          "Back in the base class, `notifier.send(...)` is another virtual call, landing in `SmsNotifier.send`.",
          "The base class audits and returns. It used a concrete product without ever naming its class.",
        ] },
        { kind: "prose", md: "This is the **Hollywood Principle** (\"don't call us, we'll call you\"): the base class owns the flow and calls *down* into a subclass hook. Factory Method is really a Template Method whose hook happens to create an object." },
      ],
    },
    {
      heading: "Modern Java and Spring",
      blocks: [
        { kind: "prose", md: "**Supplier as a factory.** When subclassing is too heavy, pass the factory method in as a function. `Supplier<Notifier>` is a one-method factory. This trades inheritance for composition, which is usually the better default." },
        { kind: "code", caption: "Factory method as an injected Supplier.", code: `public final class NotificationSender {
    private final Supplier<Notifier> factory;
    public NotificationSender(Supplier<Notifier> factory) { this.factory = factory; }
    public void send(User u, String m) { factory.get().send(u, m); }
}

var sms = new NotificationSender(() -> new SmsNotifier(gateway));` },
        { kind: "callout", tone: "info", title: "Factories you already use", md: "- `Calendar.getInstance()`, `NumberFormat.getInstance(locale)` — static factories returning a locale-specific subclass.\n- `Collection.iterator()` — a true GoF Factory Method: each collection subclass overrides it to return its own `Iterator`.\n- `List.of()`, `Optional.of()`, `Path.of()` — static factory methods.\n- Spring's `FactoryBean<T>` and `@Bean` methods — a method whose job is to build an object for the container.\n- `ThreadFactory` passed to an `ExecutorService` — the pool calls your factory to create threads." },
        { kind: "prose", md: "In Spring you rarely write the switch at all: as in the Strategy chapter, inject `List<Notifier>`, index by `channel()`, and the container has done the creating. The factory still exists — it's just the container." },
      ],
    },
    {
      heading: "Factory Method vs its neighbours",
      blocks: [
        { kind: "prose", md: "**vs Simple factory** — simple factory centralises the switch; Factory Method removes it by letting subclasses override. Simple factory is fine (and more common) when the set of types is small and owned by you.\n\n**vs Abstract Factory** — Factory Method creates **one** product through inheritance. Abstract Factory creates a **family** of related products through an object you pass around. An Abstract Factory is often implemented *using* several factory methods.\n\n**vs Template Method** — Factory Method is a specialisation: the template's hook step is \"create the object\".\n\n**vs Builder** — Factory decides *which* class; Builder decides *how* to assemble one complex instance step by step." },
      ],
    },
    {
      heading: "Edge cases, failures and when NOT to use it",
      blocks: [
        { kind: "callout", tone: "danger", title: "Calling the factory method from a constructor", md: "If the base class constructor calls `createNotifier()`, the subclass override runs **before the subclass's own fields are initialised** (Java initialises superclass first). `SmsSender.gateway` is still `null`, and you get an NPE that looks impossible. Never call overridable methods from constructors — call the factory method lazily, as in `send()` above." },
        { kind: "prose", md: "- **Class explosion.** One creator subclass per product doubles your class count. If the only difference is which product is created, a `Supplier` or a `Map<Key, Supplier>` is lighter.\n- **Unknown key.** A simple factory must fail loudly on an unknown type (typed exception), never return `null`.\n- **Expensive products.** A factory is the natural place to add caching or pooling later (return a shared instance) without changing callers — a real benefit over `new`.\n- **When not to use:** there is one product and no realistic second; or the object is a plain value (`new Money(10)` is fine). Don't hide trivial constructors behind factories." },
      ],
    },
  ],
  outcomes: {
    explain: ["The difference between simple factory, static factory method and GoF Factory Method", "Why separating creation from use supports OCP", "Why calling overridable methods in constructors is dangerous"],
    implement: ["Refactor a creation switch into a Factory Method hierarchy", "Replace subclassing with an injected Supplier<T>", "Recognise Factory Method in the JDK (Collection.iterator)"],
    gaps: ["Calling a simple factory 'Factory Method'", "Creating parallel class hierarchies when a lambda would do", "Returning null from a factory for unknown types"],
  },
  exercises: [
    { level: "Implement", prompt: "A `ReportExporter` base class has `export(data)` that formats a header, writes rows, then closes. The writer differs: CSV, Excel, PDF. Design it with Factory Method.", hint: "Which step varies? Which steps are shared?", solution: "Product: `interface RowWriter { void header(List<String>); void row(List<Object>); byte[] finish(); }` with `CsvWriter`, `ExcelWriter`, `PdfWriter`. Creator: `abstract class ReportExporter { protected abstract RowWriter createWriter(); public final byte[] export(Report r){ var w = createWriter(); w.header(r.columns()); r.rows().forEach(w::row); return w.finish(); } }`. Concrete creators: `CsvExporter`, `ExcelExporter`, `PdfExporter` each override `createWriter()`. Adding JSON = one writer + one exporter, no edits to `export()`." },
    { level: "Debug", prompt: "`abstract class Base { Base() { init(createClient()); } abstract Client createClient(); }` and `class Impl extends Base { private final Config cfg; Impl(Config c){ super(); this.cfg = c; } Client createClient(){ return new Client(cfg.url()); } }` throws NullPointerException. Explain exactly why.", solution: "Java runs the superclass constructor before the subclass's field initialisers and constructor body. `Base()` calls the overridden `createClient()`, which runs in `Impl` while `cfg` is still `null` (it is assigned only after `super()` returns). So `cfg.url()` throws NPE. Fix: don't call overridable methods from constructors — create the client lazily on first use, or pass the client into the constructor (dependency injection)." },
    { level: "Refactor", prompt: "You have `DocumentParserFactory.create(String ext)` with a 9-case switch that grows monthly, and it lives in a shared library other teams extend. Propose a design where other teams can add parsers without editing your class.", solution: "Turn the switch into a **registry**: `Map<String, Supplier<Parser>>`. Expose `register(String ext, Supplier<Parser> s)`, or discover parsers with `java.util.ServiceLoader` (each team ships a `Parser` implementation and a `META-INF/services` entry), or in Spring inject `List<Parser>` with a `supports(ext)` method. Creation is now open for extension and closed for modification; unknown extensions throw `UnsupportedFormatException`." },
  ],
  interview: [
    { q: "What is the Factory Method pattern and how is it different from a simple factory?", a: "Factory Method defines an abstract creation method in a base class and lets subclasses override it to choose the concrete product, so the base class can use the product without naming its class. A simple factory is one method with a switch over types — it centralises creation but doesn't remove the switch. Factory Method replaces the switch with polymorphism (subclass per product). `Collection.iterator()` is the classic JDK example.", bar: "Distinguishing the two precisely, and citing `iterator()` rather than only `getInstance()`." },
    { q: "Why not just call `new` everywhere?", a: "`new` couples the caller to a concrete class and its constructor. When you add a type, change constructor arguments, or want caching/pooling, every call site changes. Routing creation through a factory gives one place to change and lets callers depend on an interface (DIP). For simple value objects, though, `new` is perfectly fine.", bar: "Mentioning that factories are where caching/pooling can be added later without touching callers, and admitting `new` is fine for values." },
    { q: "How does Spring relate to the factory pattern?", a: "The Spring container is a large, configurable factory: `BeanFactory`/`ApplicationContext` creates and wires objects so application code depends only on interfaces. `@Bean` methods are factory methods, and `FactoryBean<T>` lets you plug custom creation logic into the container. So in Spring apps you seldom hand-write factories; you declare beans and inject `List<T>` or `Map<String, T>` to choose among implementations.", bar: "Naming `BeanFactory`, `@Bean` and `FactoryBean` shows real framework depth." },
  ],
  references: [
    { title: "Refactoring.Guru — Factory Method", url: "https://refactoring.guru/design-patterns/factory-method", note: "Problem, structure and pseudocode." },
    { title: "Collection.iterator() (Java SE API)", url: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Collection.html#iterator()", note: "A Factory Method in the JDK." },
    { title: "Spring — FactoryBean", url: "https://docs.spring.io/spring-framework/reference/core/beans/factory-extension.html", note: "Customising instantiation logic in the container." },
  ],
};

const ABSTRACT_FACTORY: DeepDive = {
  id: "dp-abstract-factory",
  title: "Abstract Factory: create families of objects that belong together",
  minutes: 22,
  goal: "Guarantee that related objects are created as a consistent family, and switch the whole family by swapping one factory object.",
  prereqs: ["Factory Method chapter", "Interfaces & polymorphism"],
  sections: [
    {
      heading: "The problem: objects that must match",
      blocks: [
        { kind: "prose", md: "Your app runs on two clouds. On AWS it stores files in S3, sends messages through SQS and reads secrets from Secrets Manager. On GCP it uses Cloud Storage, Pub/Sub and Secret Manager. The naive code checks the provider everywhere:" },
        {
          kind: "code",
          caption: "Naive — a provider check in every place that creates a client.",
          code: `BlobStore store = cloud == AWS ? new S3BlobStore(...) : new GcsBlobStore(...);
MessageQueue queue = cloud == AWS ? new SqsQueue(...) : new PubSubQueue(...);
SecretStore secrets = cloud == AWS ? new AwsSecrets(...) : new GcpSecrets(...);`,
        },
        { kind: "prose", md: "Two problems. First, the `cloud == AWS` check is repeated in every class that builds a client, and adding Azure means editing all of them. Second, and worse, nothing stops a bug that **mixes families**: an S3 store paired with a Pub/Sub queue because one ternary was written the wrong way round. That compiles and fails only in production." },
      ],
    },
    {
      heading: "The core idea and structure",
      blocks: [
        { kind: "prose", md: "**Intent (GoF):** *Provide an interface for creating families of related or dependent objects without specifying their concrete classes.*\n\nParticipants:\n\n- **Abstract Factory** — an interface with one creation method per product in the family (`CloudFactory` with `blobStore()`, `queue()`, `secrets()`).\n- **Concrete Factory** — one per family (`AwsFactory`, `GcpFactory`). Each returns only products from its family.\n- **Abstract Products** — interfaces for each kind of product (`BlobStore`, `MessageQueue`).\n- **Concrete Products** — `S3BlobStore`, `SqsQueue`, `GcsBlobStore`...\n- **Client** — receives one factory and only ever talks to the abstract interfaces." },
        {
          kind: "diagram",
          caption: "One factory object per family. Swapping the factory swaps every product at once.",
          height: 400,
          uml: {
            classes: [
              { name: "CloudFactory", stereotype: "interface", members: ["+blobStore(): BlobStore", "+queue(): MessageQueue"] },
              { name: "AwsFactory", members: ["+blobStore() -> S3", "+queue() -> SQS"] },
              { name: "GcpFactory", members: ["+blobStore() -> GCS", "+queue() -> PubSub"] },
              { name: "BlobStore", stereotype: "interface", members: ["+put(key, bytes)"] },
              { name: "MessageQueue", stereotype: "interface", members: ["+publish(msg)"] },
              { name: "UploadService", stereotype: "Client", members: ["-factory: CloudFactory"] },
            ],
            relations: [
              ["AwsFactory", "CloudFactory", "implements"],
              ["GcpFactory", "CloudFactory", "implements"],
              ["UploadService", "CloudFactory", "has-a"],
              ["CloudFactory", "BlobStore", "creates"],
              ["CloudFactory", "MessageQueue", "creates"],
            ],
          },
        },
        { kind: "callout", tone: "info", title: "The key guarantee", md: "Because `AwsFactory` can only return AWS products, **a client holding one factory can never mix families**. Consistency is enforced by the type structure, not by every developer remembering to check the provider." },
      ],
    },
    {
      heading: "A complete Java implementation",
      blocks: [
        { kind: "code", caption: "Step 1 — abstract products and the abstract factory.", code: `public interface BlobStore     { void put(String key, byte[] data); }
public interface MessageQueue  { void publish(String topic, String msg); }

public interface CloudFactory {
    BlobStore blobStore();
    MessageQueue queue();
}` },
        { kind: "code", caption: "Step 2 — one concrete factory per family.", code: `public final class AwsFactory implements CloudFactory {
    private final AwsConfig cfg;
    public AwsFactory(AwsConfig cfg) { this.cfg = cfg; }
    public BlobStore blobStore()  { return new S3BlobStore(cfg.region(), cfg.bucket()); }
    public MessageQueue queue()   { return new SqsQueue(cfg.region()); }
}

public final class GcpFactory implements CloudFactory {
    private final GcpConfig cfg;
    public GcpFactory(GcpConfig cfg) { this.cfg = cfg; }
    public BlobStore blobStore()  { return new GcsBlobStore(cfg.project(), cfg.bucket()); }
    public MessageQueue queue()   { return new PubSubQueue(cfg.project()); }
}` },
        { kind: "code", caption: "Step 3 — the client gets a factory and never sees a concrete class.", code: `public final class UploadService {
    private final BlobStore store;
    private final MessageQueue queue;

    public UploadService(CloudFactory factory) {
        this.store = factory.blobStore();     // same family...
        this.queue = factory.queue();         // ...guaranteed
    }

    public void upload(String key, byte[] data) {
        store.put(key, data);
        queue.publish("uploads", key);
    }
}

// Composition root: the ONLY place that knows the provider
CloudFactory factory = switch (env.cloud()) {
    case AWS -> new AwsFactory(awsCfg);
    case GCP -> new GcpFactory(gcpCfg);
};
var service = new UploadService(factory);` },
        { kind: "callout", tone: "success", title: "What we bought", md: "The provider decision happens **once**, at startup. Adding Azure is one new factory plus its products; `UploadService` and every other client are untouched. Tests pass an `InMemoryFactory` that returns fakes for the whole family." },
      ],
    },
    {
      heading: "How it behaves internally (execution trace)",
      blocks: [
        { kind: "trace", caption: "Building UploadService on AWS, then uploading.", steps: [
          "At startup the composition root reads config and builds `new AwsFactory(cfg)` — the single provider decision.",
          "`UploadService` constructor calls `factory.blobStore()`: virtual dispatch to `AwsFactory.blobStore()`, which returns an `S3BlobStore` typed as `BlobStore`.",
          "`factory.queue()` dispatches to `AwsFactory.queue()` and returns an `SqsQueue`. Both products come from the same factory, so they're from the same family.",
          "`upload()` calls `store.put` and `queue.publish` through the interfaces. No branch on provider exists anywhere in the call path.",
        ] },
      ],
    },
    {
      heading: "Where you see it for real",
      blocks: [
        { kind: "prose", md: "- **JDBC**: a `Connection` is a factory for a family of driver-specific objects — `createStatement()`, `prepareStatement()`, `getMetaData()` all return MySQL objects on a MySQL connection and Postgres objects on a Postgres one. You never mix them.\n- **`javax.xml.parsers.DocumentBuilderFactory`** and **`XPathFactory`** — pick an implementation family at runtime.\n- **UI toolkits** — the GoF example: a `WidgetFactory` producing matching `Button`, `Scrollbar`, `Window` for Mac or Windows look-and-feel.\n- **Test doubles** — an `InMemoryInfraFactory` that returns fakes for every infrastructure dependency is a very practical Abstract Factory.\n- **Spring profiles** — `@Profile(\"aws\")` and `@Profile(\"gcp\")` configuration classes are each effectively a concrete factory for a family of beans." },
      ],
    },
    {
      heading: "Abstract Factory vs Factory Method",
      blocks: [
        { kind: "prose", md: "| | Factory Method | Abstract Factory |\n|---|---|---|\n| Creates | One product | A family of related products |\n| Mechanism | Inheritance: subclass overrides a method | Composition: client is given a factory object |\n| Variation chosen by | Which subclass you instantiate | Which factory object you pass in |\n| Typical use | A framework base class with one creation hook | Swapping a whole platform, vendor or environment |\n\nThey combine naturally: each method on an Abstract Factory is itself a factory method." },
      ],
    },
    {
      heading: "Edge cases, trade-offs and when NOT to use it",
      blocks: [
        { kind: "callout", tone: "danger", title: "The weakness: adding a new product kind", md: "Adding a new **family** (Azure) is easy. Adding a new **product type** (say `cache()`) is painful: you must change the `CloudFactory` interface and **every** concrete factory. Abstract Factory is open for new families, closed for new product kinds. Choose it when the product list is stable and families vary." },
        { kind: "prose", md: "- **Over-engineering risk.** If you only ever run on one cloud, this is ceremony. Introduce it when a second family is real (a second provider, or test fakes that genuinely need a coherent set).\n- **Factories are usually singletons** — one per application, created at the composition root. Keep them stateless.\n- **Default methods.** In Java 8+ you can add a new product method with a `default` implementation that throws `UnsupportedOperationException`, easing the 'new product kind' pain at the cost of runtime instead of compile-time safety." },
      ],
    },
  ],
  outcomes: {
    explain: ["Why Abstract Factory prevents mixing product families", "The difference from Factory Method", "Why adding a new product type is expensive"],
    implement: ["Design a factory interface for a set of related infrastructure clients", "Wire the family choice once, at the composition root"],
    gaps: ["Using Abstract Factory when only one family exists", "Not realising JDBC Connection is an Abstract Factory"],
  },
  exercises: [
    { level: "Design", prompt: "A payments module must support Razorpay and Stripe. Each needs a `PaymentClient`, a `RefundClient` and a `WebhookVerifier`, and they must never be mixed. Sketch the Abstract Factory.", solution: "`interface PaymentProviderFactory { PaymentClient payments(); RefundClient refunds(); WebhookVerifier webhooks(); }` with `RazorpayFactory` and `StripeFactory`, each returning its own provider's three products configured with that provider's keys. The checkout service receives one `PaymentProviderFactory`; a Stripe webhook can never be verified with a Razorpay verifier because both came from one factory. Selection happens once per merchant/config at the composition root." },
    { level: "Understand", prompt: "Your team wants to add a `cache()` product to an Abstract Factory with 4 concrete factories. What changes, and what is the cheaper alternative if only one provider supports caching yet?", solution: "The interface gains `Cache cache()` and all 4 concrete factories must implement it — that's the known weakness. Cheaper options: add it as a `default` method throwing `UnsupportedOperationException` (or returning a no-op cache, a Null Object) and override only where supported; or keep cache creation outside this factory until a second provider needs it." },
    { level: "Implement", prompt: "Write an `InMemoryCloudFactory` for tests and show one test using it.", solution: "`final class InMemoryCloudFactory implements CloudFactory { final Map<String, byte[]> blobs = new HashMap<>(); final List<String> published = new ArrayList<>(); public BlobStore blobStore(){ return blobs::put; } public MessageQueue queue(){ return (t, m) -> published.add(t + \":\" + m); } }`. Test: `var f = new InMemoryCloudFactory(); new UploadService(f).upload(\"a.png\", bytes); assertArrayEquals(bytes, f.blobs.get(\"a.png\")); assertEquals(List.of(\"uploads:a.png\"), f.published);` — no network, whole family faked consistently." },
  ],
  interview: [
    { q: "When would you choose Abstract Factory over Factory Method?", a: "When I need several related objects that must be used together and come from the same variant — a platform, vendor or environment. Abstract Factory hands the client one object that creates the entire family, so it can't mix variants. Factory Method is for a single product chosen by subclass override. If I only create one kind of object, Factory Method or a simple factory is enough.", bar: "Stating the 'family consistency' guarantee as the reason, not just 'it makes many things'." },
    { q: "What is the main drawback of Abstract Factory?", a: "Adding a new product type forces a change to the factory interface and every concrete factory — it's closed against new product kinds even though it's open to new families. It also adds a layer of indirection that isn't worth it with only one family.", bar: "Knowing the asymmetry (easy new families, hard new products)." },
    { q: "Give a JDK example of Abstract Factory.", a: "A JDBC `Connection`: it creates `Statement`, `PreparedStatement`, `CallableStatement` and `DatabaseMetaData` objects, all from the same driver. Code written against `java.sql` interfaces works with any driver because the connection acts as the factory for the whole driver-specific family.", bar: "JDBC is a strong, practical example most candidates miss." },
  ],
  references: [
    { title: "Refactoring.Guru — Abstract Factory", url: "https://refactoring.guru/design-patterns/abstract-factory" },
    { title: "java.sql.Connection (Java SE API)", url: "https://docs.oracle.com/en/java/javase/21/docs/api/java.sql/java/sql/Connection.html", note: "A family factory for driver objects." },
  ],
};

const BUILDER: DeepDive = {
  id: "dp-builder",
  title: "Builder: assemble complex objects step by step",
  minutes: 22,
  goal: "Construct objects with many optional parts readably and safely, producing immutable results that are validated once.",
  prereqs: ["Immutability (LLD Phase 3)", "Constructors and overloading"],
  sections: [
    {
      heading: "The problem: the telescoping constructor",
      blocks: [
        { kind: "prose", md: "An `HttpRequest` has a URL (required), and optionally a method, headers, a body, a timeout, retries, and a proxy. The first attempt is overloaded constructors:" },
        {
          kind: "code",
          caption: "Naive — telescoping constructors.",
          code: `new HttpRequest(url);
new HttpRequest(url, "POST");
new HttpRequest(url, "POST", headers, body);
new HttpRequest(url, "POST", headers, body, 5000, 3, null);
//                                          ^^^^  ^  ^^^^ what do these mean?`,
        },
        { kind: "prose", md: "Every call site is a guessing game: which `int` is the timeout and which is the retry count? Swapping them compiles fine and becomes a production bug. The alternative, a no-arg constructor plus setters (the JavaBeans style), is readable but creates an object that is **mutable** and **temporarily invalid**: between `new HttpRequest()` and `setUrl(...)` the object exists without its required field, and another thread could see it half-built." },
        { kind: "callout", tone: "info", title: "What we want", md: "Readable named steps (like setters), **plus** an object that is complete, validated and immutable the moment it exists (like a constructor). Builder gives both." },
      ],
    },
    {
      heading: "The core idea and structure",
      blocks: [
        { kind: "prose", md: "**Intent (GoF):** *Separate the construction of a complex object from its representation so the same construction process can create different representations.*\n\nIn day-to-day Java the dominant form is Joshua Bloch's **static nested Builder** (Effective Java, Item 2):\n\n- The **product** has a `private` constructor that takes the builder, and only `final` fields.\n- A nested **Builder** holds the same fields as mutable state, with one fluent method per field that returns `this`.\n- `build()` validates everything and calls the private constructor once.\n\nThe classic GoF version adds a **Director** that runs a fixed sequence of builder steps, so the same steps can produce different products (e.g. an HTML report vs a PDF report). That form is rarer in business code but appears in document and query generators." },
        {
          kind: "diagram",
          caption: "Bloch-style Builder: the product can only be created through build().",
          height: 340,
          uml: {
            classes: [
              { name: "HttpRequest", stereotype: "immutable product", members: ["-final url", "-final method", "-final timeout", "-HttpRequest(Builder)"] },
              { name: "Builder", stereotype: "static nested", members: ["+method(m): Builder", "+header(k, v): Builder", "+timeout(d): Builder", "+build(): HttpRequest"] },
              { name: "Client", members: ["uses fluent calls"] },
            ],
            relations: [
              ["Builder", "HttpRequest", "creates"],
              ["Client", "Builder", "uses"],
            ],
          },
        },
      ],
    },
    {
      heading: "A complete Java implementation",
      blocks: [
        { kind: "code", caption: "The product and its builder.", code: `public final class HttpRequest {
    private final URI url;
    private final String method;
    private final Map<String, String> headers;
    private final Duration timeout;
    private final int retries;

    private HttpRequest(Builder b) {                       // only the builder can call this
        this.url = b.url;
        this.method = b.method;
        this.headers = Map.copyOf(b.headers);              // defensive, immutable copy
        this.timeout = b.timeout;
        this.retries = b.retries;
    }

    public static Builder builder(URI url) { return new Builder(url); }   // required arg up front

    public static final class Builder {
        private final URI url;
        private String method = "GET";                     // sensible defaults
        private final Map<String, String> headers = new LinkedHashMap<>();
        private Duration timeout = Duration.ofSeconds(10);
        private int retries = 0;

        private Builder(URI url) { this.url = Objects.requireNonNull(url, "url"); }

        public Builder method(String m)            { this.method = m; return this; }
        public Builder header(String k, String v)  { headers.put(k, v); return this; }
        public Builder timeout(Duration t)         { this.timeout = t; return this; }
        public Builder retries(int r)              { this.retries = r; return this; }

        public HttpRequest build() {
            if (retries < 0 || retries > 5) throw new IllegalStateException("retries must be 0..5");
            if (timeout.isNegative() || timeout.isZero()) throw new IllegalStateException("timeout must be > 0");
            return new HttpRequest(this);
        }
    }
}` },
        { kind: "code", caption: "The call site reads like a sentence.", code: `HttpRequest req = HttpRequest.builder(URI.create("https://api.example.com/orders"))
        .method("POST")
        .header("Content-Type", "application/json")
        .timeout(Duration.ofSeconds(3))
        .retries(2)
        .build();` },
        { kind: "callout", tone: "success", title: "What we bought", md: "Named steps, defaults for everything optional, required arguments enforced by the `builder(url)` signature, **one** validation point in `build()`, and a fully immutable result that is thread-safe to share." },
      ],
    },
    {
      heading: "How it behaves internally (execution trace)",
      blocks: [
        { kind: "trace", caption: "From builder(url) to an immutable HttpRequest.", steps: [
          "`HttpRequest.builder(url)` creates a mutable `Builder` with defaults. No `HttpRequest` exists yet, so nothing half-built can leak.",
          "Each fluent call mutates the builder and returns the same builder (`return this`), which is what allows chaining.",
          "`build()` runs every cross-field validation in one place. If anything is wrong it throws, and no product is ever created.",
          "`build()` calls the private constructor, which copies values into `final` fields and makes defensive copies of collections.",
          "The returned object can never change. The builder could be reused or discarded; changing the builder later does not affect the built object because of the copies.",
        ] },
      ],
    },
    {
      heading: "Modern Java, Lombok and the JDK",
      blocks: [
        { kind: "prose", md: "- **JDK builders**: `StringBuilder`, `java.net.http.HttpRequest.newBuilder()`, `Stream.builder()`, `Locale.Builder`, `ProcessBuilder`.\n- **Lombok `@Builder`** generates exactly the code above. Fine to use, but know what it generates — interviewers ask you to write it by hand.\n- **Records (Java 16+)** remove the boilerplate for small immutable data; with 3 required fields a record constructor is better than a builder. With many optional fields, a builder for a record still helps.\n- **Spring**: `UriComponentsBuilder`, `ResponseEntity.ok().header(...).body(...)`, `WebClient.builder()`, `MockMvcRequestBuilders` — all fluent builders.\n- **Step builder** (advanced): each step returns a *different* interface, so the compiler forces required steps in order: `builder().url(u).method(m).build()` won't compile without `url`." },
      ],
    },
    {
      heading: "Builder vs its neighbours",
      blocks: [
        { kind: "prose", md: "**vs Factory** — a factory chooses **which** class in one call; a builder controls **how** one instance is assembled over several calls.\n\n**vs telescoping constructors** — builder wins once you have about 4+ parameters or several optional ones.\n\n**vs setters (JavaBeans)** — setters give readability but lose immutability and allow invalid intermediate states.\n\n**vs Prototype** — Prototype copies an existing configured object; a builder can also be seeded from an existing object (`toBuilder()`) to create a modified copy, which is often cleaner." },
      ],
    },
    {
      heading: "Edge cases, failures and when NOT to use it",
      blocks: [
        { kind: "callout", tone: "danger", title: "Builders are not thread-safe", md: "A builder is mutable scratch space. Never share one builder between threads or store it in a field of a singleton; build per use. The *product* is what is safe to share." },
        { kind: "prose", md: "- **Leaking mutable collections**: if the constructor stores `b.headers` directly instead of copying, later `builder.header(...)` calls mutate an already-built 'immutable' object.\n- **Validation scattered in setters**: cross-field rules (\"body not allowed with GET\") belong in `build()`, where all fields are known.\n- **Forgetting required fields**: put required fields in `builder(...)`'s parameters, or validate in `build()`.\n- **When not to use**: 1-3 fields, all required → constructor or record. Builders for tiny objects are noise." },
      ],
    },
  ],
  outcomes: {
    explain: ["The telescoping constructor problem and why setters are not a fix", "Why build() is the single validation point", "How a builder produces an immutable, thread-safe object"],
    implement: ["Write a Bloch-style builder by hand with defaults, required args and validation", "Use toBuilder() to create modified copies"],
    gaps: ["Sharing a builder across threads", "Storing the builder's mutable collection in the product", "Using a builder for a 2-field object"],
  },
  exercises: [
    { level: "Implement", prompt: "Write a builder for `Pizza` with required `size`, optional toppings (a list), `extraCheese` (default false) and `crust` (default THIN). `build()` must reject more than 8 toppings.", solution: "`public final class Pizza { private final Size size; private final List<String> toppings; private final boolean extraCheese; private final Crust crust; private Pizza(Builder b){ size=b.size; toppings=List.copyOf(b.toppings); extraCheese=b.extraCheese; crust=b.crust; } public static Builder builder(Size s){ return new Builder(s); } public static final class Builder { private final Size size; private final List<String> toppings=new ArrayList<>(); private boolean extraCheese=false; private Crust crust=Crust.THIN; private Builder(Size s){ size=Objects.requireNonNull(s); } public Builder topping(String t){ toppings.add(t); return this; } public Builder extraCheese(){ extraCheese=true; return this; } public Builder crust(Crust c){ crust=c; return this; } public Pizza build(){ if(toppings.size()>8) throw new IllegalStateException(\"max 8 toppings\"); return new Pizza(this); } } }`" },
    { level: "Debug", prompt: "After `var r1 = b.header(\"A\",\"1\").build(); b.header(\"B\",\"2\");`, `r1.headers()` unexpectedly contains B. Why, and what's the fix?", solution: "The product's constructor stored the builder's `headers` map by reference, so the product and builder share one mutable map. Adding B to the builder mutates r1. Fix: defensively copy in the private constructor (`this.headers = Map.copyOf(b.headers)`), which also makes the product's map unmodifiable." },
    { level: "Design", prompt: "When would you prefer a Java record over a builder, and when both together?", solution: "Prefer a plain record when there are few fields, all required, with no meaningful defaults — the canonical constructor (with validation in a compact constructor) is clear enough. Use a builder for a record when there are many optional fields or defaults: the builder collects values and `build()` calls the record's canonical constructor, keeping the record immutable while call sites stay readable." },
  ],
  interview: [
    { q: "Why use Builder instead of a constructor?", a: "When an object has many parameters, especially optional ones, constructors become telescoping and error-prone (same-typed arguments get swapped). Setters fix readability but make the object mutable and allow invalid intermediate states. A builder gives named, fluent steps with defaults, validates all fields together in `build()`, and returns an immutable object.", bar: "Naming both failure modes (telescoping and mutable JavaBeans) and the immutability benefit." },
    { q: "Is a builder thread-safe? Is the product?", a: "The builder is mutable and not thread-safe; it's local scratch space used by one thread. The product, if built with final fields and defensive copies of collections, is immutable and therefore safe to share across threads without synchronisation.", bar: "Separating the two clearly and mentioning defensive copies." },
    { q: "Give examples of Builder in the JDK or Spring.", a: "`StringBuilder`, `java.net.http.HttpRequest.newBuilder()`, `ProcessBuilder`, `Stream.builder()`, `Locale.Builder`; in Spring, `UriComponentsBuilder`, `WebClient.builder()` and `ResponseEntity`'s fluent API. Lombok's `@Builder` generates the Bloch pattern.", bar: "More than just StringBuilder." },
  ],
  references: [
    { title: "Refactoring.Guru — Builder", url: "https://refactoring.guru/design-patterns/builder" },
    { title: "java.net.http.HttpRequest.Builder (Java SE API)", url: "https://docs.oracle.com/en/java/javase/21/docs/api/java.net.http/java/net/http/HttpRequest.Builder.html", note: "A real JDK builder." },
    { title: "Project Lombok — @Builder", url: "https://projectlombok.org/features/Builder", note: "What the annotation generates." },
  ],
};

const SINGLETON: DeepDive = {
  id: "dp-singleton",
  title: "Singleton: exactly one instance, and why it's usually a smell",
  minutes: 24,
  goal: "Implement a correct thread-safe singleton four ways, understand why double-checked locking needs volatile, and know why DI-managed singletons are preferred.",
  prereqs: ["synchronized & volatile (LLD Phase 3)", "Class loading basics", "Dependency injection"],
  sections: [
    {
      heading: "The problem: some things should exist once",
      blocks: [
        { kind: "prose", md: "A connection pool, a metrics registry, an in-process cache, a configuration snapshot. Creating two of these is a bug: two pools double your database connections; two caches disagree. You want **exactly one instance** and **a global way to reach it**.\n\nThose are the two halves of Singleton's intent, and the second half — global access — is where most of its problems come from." },
      ],
    },
    {
      heading: "The core idea and structure",
      blocks: [
        { kind: "prose", md: "**Intent (GoF):** *Ensure a class only has one instance, and provide a global point of access to it.*\n\nMechanics: a `private` constructor (nobody else can `new` it), a `static` field holding the one instance, and a `static` accessor `getInstance()`." },
        {
          kind: "diagram",
          caption: "Singleton: a private constructor and a static accessor.",
          height: 220,
          uml: {
            classes: [
              { name: "MetricsRegistry", stereotype: "singleton", members: ["-static INSTANCE: MetricsRegistry", "-MetricsRegistry()", "+static getInstance()", "+increment(name)"] },
              { name: "Client", members: ["MetricsRegistry.getInstance()"] },
            ],
            relations: [["Client", "MetricsRegistry", "uses"]],
          },
        },
      ],
    },
    {
      heading: "Four implementations, and which to pick",
      blocks: [
        { kind: "code", caption: "1. Eager initialisation — simplest, thread-safe by the JVM.", code: `public final class MetricsRegistry {
    private static final MetricsRegistry INSTANCE = new MetricsRegistry();
    private MetricsRegistry() {}
    public static MetricsRegistry getInstance() { return INSTANCE; }
}` },
        { kind: "prose", md: "The JVM runs static initialisers exactly once, under a class-initialisation lock, so this is thread-safe without any code from you. The only cost: the instance is created when the class is initialised even if never used — usually irrelevant." },
        { kind: "code", caption: "2. Initialization-on-demand holder — lazy AND lock-free.", code: `public final class MetricsRegistry {
    private MetricsRegistry() {}

    private static final class Holder {               // not loaded until first access
        static final MetricsRegistry INSTANCE = new MetricsRegistry();
    }

    public static MetricsRegistry getInstance() { return Holder.INSTANCE; }
}` },
        { kind: "prose", md: "`Holder` is only initialised the first time `getInstance()` touches it, so creation is lazy, and the JVM's class-initialisation guarantee makes it thread-safe. No `synchronized`, no `volatile`. This is the best general-purpose lazy singleton." },
        { kind: "code", caption: "3. Double-checked locking — lazy, but needs volatile.", code: `public final class MetricsRegistry {
    private static volatile MetricsRegistry instance;   // volatile is REQUIRED
    private MetricsRegistry() {}

    public static MetricsRegistry getInstance() {
        MetricsRegistry local = instance;               // one volatile read on the fast path
        if (local == null) {
            synchronized (MetricsRegistry.class) {
                local = instance;
                if (local == null) {
                    instance = local = new MetricsRegistry();
                }
            }
        }
        return local;
    }
}` },
        { kind: "code", caption: "4. Enum singleton — Bloch's recommendation.", code: `public enum MetricsRegistry {
    INSTANCE;
    private final ConcurrentHashMap<String, LongAdder> counters = new ConcurrentHashMap<>();
    public void increment(String name) { counters.computeIfAbsent(name, k -> new LongAdder()).increment(); }
}

MetricsRegistry.INSTANCE.increment("orders.created");` },
        { kind: "callout", tone: "success", title: "Which one?", md: "**Enum** if it fits (no need to extend a class): it is thread-safe, serialization-safe and reflection-proof for free. **Holder idiom** if you need a normal class with lazy creation. **Eager** if laziness doesn't matter. Write double-checked locking only when asked — and then you must get `volatile` right." },
      ],
    },
    {
      heading: "Why double-checked locking needs volatile",
      blocks: [
        { kind: "prose", md: "`instance = new MetricsRegistry()` is not one step. Roughly it is: (1) allocate memory, (2) run the constructor to initialise fields, (3) publish the reference into `instance`. Without `volatile`, the compiler and CPU may **reorder** 2 and 3." },
        { kind: "trace", caption: "The broken interleaving without volatile.", steps: [
          "Thread A enters the synchronized block, sees `instance == null`, starts `new MetricsRegistry()`.",
          "Due to reordering, A publishes the reference to `instance` **before** the constructor has finished initialising `counters`.",
          "Thread B calls `getInstance()`, does the first unsynchronised check, sees `instance != null`, and returns it without ever taking the lock.",
          "B calls `increment()` and reads `counters`, which is still `null` — NullPointerException, or worse, a silently half-initialised object.",
          "With `volatile`, the write to `instance` has a **happens-before** edge to every later read of it: all constructor writes are visible before the reference is. The bug disappears.",
        ] },
      ],
    },
    {
      heading: "How singletons get broken",
      blocks: [
        { kind: "prose", md: "- **Reflection**: `Constructor.setAccessible(true)` calls the private constructor. Defence: throw from the constructor if `INSTANCE != null`, or use an enum (reflection can't instantiate enums).\n- **Serialization**: deserialising creates a new object. Defence: implement `readResolve()` returning `INSTANCE`, or use an enum.\n- **Multiple class loaders**: 'one per class loader', not one per JVM. Two web apps in one Tomcat each get their own — normally what you want, occasionally a surprise.\n- **Cloning**: don't implement `Cloneable`." },
      ],
    },
    {
      heading: "Why Singleton is often called an anti-pattern",
      blocks: [
        { kind: "callout", tone: "danger", title: "Global state in disguise", md: "`X.getInstance()` called from inside a method is a **hidden dependency**: the method signature doesn't show it. You can't substitute a fake in a unit test, tests leak state into each other, and every class becomes coupled to the concrete singleton class (a DIP violation)." },
        { kind: "prose", md: "The fix is to keep the **one-instance** half and drop the **global-access** half: let a DI container create one instance and **inject** it through constructors.\n\nIn Spring, every `@Component`/`@Service`/`@Bean` is a **singleton scope** bean by default: one instance per application context, created by the container, passed to whoever needs it. You get the single instance without `static`, and tests can inject a fake. This is why you almost never hand-write Singleton in a Spring service." },
        { kind: "callout", tone: "warn", title: "Spring singletons must be thread-safe", md: "One bean instance serves every request thread at once. Instance fields that hold per-request data are a race condition. Keep singleton beans **stateless**, or use thread-safe structures (`ConcurrentHashMap`, `AtomicLong`, `LongAdder`) for shared state." },
      ],
    },
  ],
  outcomes: {
    explain: ["The two halves of Singleton's intent and which one causes trouble", "Why DCL needs volatile (reordering and happens-before)", "How reflection and serialization break naive singletons", "Why Spring singleton-scoped beans are preferred"],
    implement: ["Eager, holder-idiom, DCL and enum singletons from memory", "A thread-safe stateless Spring singleton bean"],
    gaps: ["Writing DCL without volatile", "Using getInstance() inside business logic, making it untestable", "Storing request state in a singleton bean's fields"],
  },
  exercises: [
    { level: "Debug", prompt: "A teammate's lazy singleton is `if (instance == null) instance = new Config();` with no synchronisation. Describe two distinct failures under concurrency.", solution: "1) **Two instances**: threads A and B both see `null` and both construct; one assignment overwrites the other, and callers hold different objects (e.g. two connection pools). 2) **Unsafe publication**: without `volatile` or a lock, a thread may see a non-null reference to an object whose constructor writes aren't visible yet, reading default/null fields. Fix with the holder idiom or an enum." },
    { level: "Refactor", prompt: "`OrderService.place()` calls `PricingCache.getInstance().get(sku)`. Tests can't control prices. Refactor so tests can inject a fake while production still has one cache.", solution: "Extract an interface `PriceLookup { Money get(String sku); }`, make `PricingCache` implement it, and inject it: `class OrderService { private final PriceLookup prices; OrderService(PriceLookup p){ prices = p; } }`. Production wiring (or Spring, with `@Component` singleton scope) passes the one `PricingCache`; tests pass `sku -> Money.of(100)`. Single instance kept, global access removed." },
    { level: "Understand", prompt: "Why is the enum singleton immune to both reflection and serialization attacks?", solution: "The JVM forbids reflective instantiation of enum types (`Constructor.newInstance` throws `IllegalArgumentException` for enums), and enum serialization is special-cased: only the constant's name is written, and deserialisation calls `Enum.valueOf`, returning the existing constant instead of creating a new object." },
  ],
  interview: [
    { q: "Write a thread-safe lazy singleton.", a: "The cleanest is the initialization-on-demand holder: private constructor, a private static nested `Holder` class with `static final INSTANCE = new X()`, and `getInstance()` returning `Holder.INSTANCE`. The JVM only initialises `Holder` on first access and class initialisation is thread-safe, so it's lazy without locks. Alternatively an enum singleton, or double-checked locking with a `volatile` field.", bar: "Leading with the holder idiom or enum, not with a `synchronized getInstance()` that locks on every call." },
    { q: "Why must the field be volatile in double-checked locking?", a: "Object construction and publishing the reference can be reordered. Without volatile, another thread can see a non-null reference before the constructor's writes are visible and use a half-initialised object. Volatile creates a happens-before relationship between the write of the reference and subsequent reads, so a thread that sees the reference also sees the fully constructed object.", bar: "Explaining reordering and happens-before, not just 'for visibility'." },
    { q: "Is Singleton an anti-pattern?", a: "The one-instance idea is fine; the static global access is the problem. It hides dependencies, couples code to a concrete class and makes tests share state. I prefer letting a DI container own a single instance and inject it — Spring beans are singleton-scoped by default — so I get one instance with testability. The remaining caveat is that those shared beans must be thread-safe.", bar: "Separating the two halves of the intent and linking to Spring scope plus thread-safety." },
  ],
  references: [
    { title: "Refactoring.Guru — Singleton", url: "https://refactoring.guru/design-patterns/singleton" },
    { title: "JLS §12.4.2 — Detailed initialization procedure", url: "https://docs.oracle.com/javase/specs/jls/se21/html/jls-12.html#jls-12.4.2", note: "Why the holder idiom is thread-safe." },
    { title: "Spring — Bean scopes", url: "https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html", note: "Singleton is the default scope." },
  ],
};

const PROTOTYPE: DeepDive = {
  id: "dp-prototype",
  title: "Prototype: create new objects by copying a configured one",
  minutes: 18,
  goal: "Create objects by cloning a pre-configured prototype, and get deep vs shallow copies right without Java's Cloneable pitfalls.",
  prereqs: ["References vs values in Java", "Immutability"],
  sections: [
    {
      heading: "The problem: expensive or fiddly setup, repeated",
      blocks: [
        { kind: "prose", md: "A game spawns hundreds of enemies. Each `Monster` needs its sprite decoded, its stats loaded from config and its AI tree built — 40 ms each. Or a document editor where a user picks a template ('Invoice', 'Offer letter') and gets a fresh editable copy. Or a test suite that needs 50 slightly different `Order` objects that are all *mostly* the same.\n\nIn each case you already **have** a fully-configured object. Building another one from scratch repeats work and duplicates configuration code. It would be simpler to say: *give me a copy of that one, then I'll tweak it*." },
      ],
    },
    {
      heading: "The core idea and structure",
      blocks: [
        { kind: "prose", md: "**Intent (GoF):** *Specify the kinds of objects to create using a prototypical instance, and create new objects by copying this prototype.*\n\n- **Prototype** — declares a copy operation (`copy()`).\n- **Concrete Prototype** — implements copying of itself.\n- **Client / Registry** — keeps ready-made prototypes (often in a map by name) and asks them to copy themselves.\n\nThe client doesn't need to know the concrete class: it calls `copy()` on whatever prototype it holds and gets back the same runtime type." },
        {
          kind: "diagram",
          caption: "Prototype with a registry of ready-made templates.",
          height: 340,
          uml: {
            classes: [
              { name: "Shape", stereotype: "interface", members: ["+copy(): Shape"] },
              { name: "Circle", members: ["-radius", "+copy()"] },
              { name: "Rectangle", members: ["-w, -h", "+copy()"] },
              { name: "ShapeRegistry", members: ["-templates: Map<String, Shape>", "+create(name): Shape"] },
            ],
            relations: [
              ["Circle", "Shape", "implements"],
              ["Rectangle", "Shape", "implements"],
              ["ShapeRegistry", "Shape", "has-a"],
            ],
          },
        },
      ],
    },
    {
      heading: "Shallow vs deep copy — the heart of this pattern",
      blocks: [
        { kind: "prose", md: "A **shallow copy** copies the object's fields as-is. For primitives and immutable objects (`String`, `Integer`, `LocalDate`) that's fine. For **mutable** referenced objects (a `List`, a `Map`, another entity) the copy and the original now **share** the same inner object. Change the copy's list, and the original changes too.\n\nA **deep copy** recursively copies mutable referenced objects so the copy is fully independent." },
        { kind: "trace", caption: "The shallow-copy bug.", steps: [
          "Template `invoice` has `lineItems = [A, B]` (an `ArrayList`).",
          "`copy = invoice.shallowCopy()` copies the reference: both now point to the *same* list.",
          "`copy.lineItems.add(C)` — the user edits their new invoice.",
          "The template `invoice.lineItems` is now `[A, B, C]`. Every future invoice created from it starts with item C.",
        ] },
        { kind: "callout", tone: "warn", title: "Rule of thumb", md: "Copy every **mutable** field you own deeply; share **immutable** fields freely. This is a strong argument for making inner objects immutable — then shallow copies are safe and cheap." },
      ],
    },
    {
      heading: "A complete Java implementation (without Cloneable)",
      blocks: [
        { kind: "code", caption: "Copy constructor + copy() method: explicit and type-safe.", code: `public final class Invoice {
    private final String templateName;
    private final Address billingAddress;          // immutable record -> safe to share
    private final List<LineItem> lineItems;        // mutable -> must deep copy
    private String notes;

    public Invoice(String templateName, Address addr, List<LineItem> items, String notes) {
        this.templateName = templateName;
        this.billingAddress = addr;
        this.lineItems = new ArrayList<>(items);
        this.notes = notes;
    }

    /** Copy constructor: the actual copying logic. */
    private Invoice(Invoice other) {
        this.templateName = other.templateName;
        this.billingAddress = other.billingAddress;                    // shared: immutable
        this.lineItems = new ArrayList<>();
        for (LineItem li : other.lineItems) this.lineItems.add(li.copy());  // deep
        this.notes = other.notes;
    }

    public Invoice copy() { return new Invoice(this); }
}` },
        { kind: "code", caption: "A registry of prototypes.", code: `public final class InvoiceTemplates {
    private final Map<String, Invoice> templates = new ConcurrentHashMap<>();

    public void register(String name, Invoice prototype) { templates.put(name, prototype); }

    public Invoice create(String name) {
        Invoice proto = templates.get(name);
        if (proto == null) throw new IllegalArgumentException("No template " + name);
        return proto.copy();                       // never hand out the prototype itself
    }
}` },
      ],
    },
    {
      heading: "Why Java's Cloneable is a trap",
      blocks: [
        { kind: "prose", md: "Java has built-in support: implement `Cloneable` and call `super.clone()`. Effective Java (Item 13) recommends avoiding it:\n\n- `Cloneable` has **no methods**; it just changes how `Object.clone()` behaves — a strange design.\n- `Object.clone()` is **shallow** and creates the object **without calling a constructor**, so invariants established in constructors are skipped.\n- It doesn't work with `final` fields that need a new value (you can't reassign them after `super.clone()`).\n- It throws a checked `CloneNotSupportedException` you have to handle.\n\nPrefer a **copy constructor** or a **static copy factory** (`Invoice.copyOf(other)`). They're explicit, type-safe and work with final fields. (Arrays are the exception: `array.clone()` is fine and idiomatic.)" },
        { kind: "callout", tone: "info", title: "Prototype in the wild", md: "- **Spring `prototype` scope** — `@Scope(\"prototype\")` makes the container create a new bean instance on every lookup (by re-running creation, not literally cloning, but the same idea: one definition, many fresh instances).\n- **JavaScript** — the whole object model is prototype-based.\n- **Test data builders / fixtures** — `baseOrder().copy()` then tweak one field." },
      ],
    },
    {
      heading: "Edge cases and when NOT to use it",
      blocks: [
        { kind: "prose", md: "- **Cycles**: deep copying an object graph with back-references (parent ↔ child) can loop forever. Track already-copied objects in an `IdentityHashMap`.\n- **Handing out the prototype**: returning the template itself instead of a copy lets callers corrupt it. Always copy in `create()`.\n- **Copying resources**: never 'copy' a socket, file handle or DB connection. Those fields should be re-created or excluded.\n- **Serialization-based deep copy** (serialize then deserialize) works generically but is slow and requires `Serializable` everywhere — fine for tests, not for hot paths.\n- **When not to use**: if construction is cheap and simple, a constructor or builder is clearer. Prototype pays off when setup is expensive or the configured instances are data (templates chosen at runtime)." },
      ],
    },
  ],
  outcomes: {
    explain: ["When copying beats constructing", "The difference between shallow and deep copy and the bug shallow copies cause", "Why Cloneable/Object.clone() is discouraged"],
    implement: ["A copy constructor with correct deep-copying of mutable fields", "A prototype registry that never leaks the template"],
    gaps: ["Sharing a mutable list between a template and its copies", "Relying on Object.clone() and skipping constructor invariants"],
  },
  exercises: [
    { level: "Debug", prompt: "Every new `Order` created from the 'default' template already contains items from previous orders. The copy method is `return new Order(this.customer, this.items);`. Explain and fix.", solution: "The copy passes the template's `items` list by reference, so all copies share one `ArrayList`; adding to any copy adds to the template. Fix: deep-copy mutable state — `new Order(customer, new ArrayList<>(items))` (and copy each item too if `Item` is mutable). Better still, have the constructor always defensively copy the list." },
    { level: "Implement", prompt: "Write a copy constructor for `Team { String name; Employee lead; List<Employee> members; }` where `Employee` is mutable and `lead` is also inside `members`. The copy's lead must be the copied member, not a separate copy.", hint: "Map originals to copies by identity.", solution: "`Team(Team o){ name = o.name; Map<Employee, Employee> copies = new IdentityHashMap<>(); members = new ArrayList<>(); for (Employee e : o.members){ Employee c = e.copy(); copies.put(e, c); members.add(c); } lead = copies.getOrDefault(o.lead, o.lead == null ? null : o.lead.copy()); }`. The identity map preserves the shared-reference structure in the copy." },
    { level: "Understand", prompt: "Compare Prototype with Builder.toBuilder() for creating a modified copy of an immutable object.", solution: "For immutable objects, `toBuilder()` (seed a builder from an existing instance, change a field, `build()`) is usually cleaner: it reuses validation in `build()` and the result is a new immutable object. Prototype/copy is more natural for mutable objects or when the configured template's concrete class must be preserved without the client knowing it." },
  ],
  interview: [
    { q: "What is the Prototype pattern and when is it useful?", a: "It creates new objects by copying an existing, configured instance instead of constructing from scratch. It's useful when construction is expensive (loading, parsing), when the objects to create are chosen at runtime from a set of templates, or when you need many variations of a base configuration. The client calls `copy()` without knowing the concrete class.", bar: "Mentioning a registry of templates and that the client doesn't know the concrete type." },
    { q: "Shallow vs deep copy — what goes wrong with shallow?", a: "A shallow copy copies references, so mutable inner objects (lists, maps, nested entities) are shared between original and copy. Changing one changes the other — for example a template's line-item list growing every time a copy is edited. Deep copy mutable fields; immutable ones can be shared safely.", bar: "Giving a concrete bug, and noting immutable fields can be shared." },
    { q: "Why avoid Object.clone()?", a: "`Cloneable` is a marker interface with no methods, `Object.clone()` is shallow and bypasses constructors, it conflicts with final fields, and it throws a checked exception. A copy constructor or static copy factory is explicit, type-safe and works with final fields. Arrays' `clone()` is the one place it's fine.", bar: "Citing the constructor-bypass and final-field problems." },
  ],
  references: [
    { title: "Refactoring.Guru — Prototype", url: "https://refactoring.guru/design-patterns/prototype" },
    { title: "Spring — Prototype scope", url: "https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html#beans-factory-scopes-prototype" },
  ],
};

export const CREATIONAL_DIVES: DeepDive[] = [FACTORY_METHOD, ABSTRACT_FACTORY, BUILDER, SINGLETON, PROTOTYPE];
