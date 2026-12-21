import type { ItemDef, ModuleDef, PatternBody, TrackDef } from "./schema.ts";
import type { ItemLevel } from "../lib/types.ts";

const P = (id: string, title: string, level: ItemLevel, week: number, data: PatternBody): ItemDef => ({
  id: `dp-${id}`,
  title,
  kind: "lesson",
  level,
  week,
  body: { type: "pattern", data },
});

const creational: ItemDef[] = [
  P("singleton", "Singleton", "Beginner", 1, {
    category: "Creational",
    intent: "Ensure a class has exactly one instance and provide a global access point to it.",
    useCase: "A process-wide metrics registry or configuration holder. In Spring, beans are singletons by default — the container manages the single instance for you.",
    java: `public final class MetricsRegistry {
    private MetricsRegistry() {}
    private static final class Holder { static final MetricsRegistry INSTANCE = new MetricsRegistry(); }
    public static MetricsRegistry get() { return Holder.INSTANCE; }   // lazy, thread-safe (class init)
}
// Or simply: public enum Registry { INSTANCE; ... }  — serialization- and reflection-safe`,
    uml: { classes: [{ name: "MetricsRegistry", members: ["-INSTANCE", "-MetricsRegistry()", "+get(): MetricsRegistry"] }], relations: [["MetricsRegistry", "MetricsRegistry", "returns"]] },
    pros: ["Controlled single instance", "Lazy initialisation possible"],
    cons: ["Global state hurts testability", "Hidden dependencies", "Tricky with classloaders/serialization"],
    when: ["Truly one-per-process resource with no per-test variation"],
    whenNot: ["When dependency injection can provide a single scoped instance", "For anything holding request/user state"],
  }),
  P("factory-method", "Factory Method", "Beginner", 1, {
    category: "Creational",
    intent: "Define an interface for creating an object but let subclasses or a factory decide which concrete class to instantiate.",
    useCase: "Creating the right `PaymentProcessor` (Card, UPI, Wallet) from a payment method code without spreading `new` and switch statements across the codebase.",
    java: `public interface PaymentProcessor { Result pay(Order o); }
public final class PaymentProcessorFactory {
    private final Map<Method, Supplier<PaymentProcessor>> registry = Map.of(
        Method.CARD, CardProcessor::new, Method.UPI, UpiProcessor::new, Method.WALLET, WalletProcessor::new);
    public PaymentProcessor create(Method m) {
        return Optional.ofNullable(registry.get(m)).map(Supplier::get)
            .orElseThrow(() -> new IllegalArgumentException("Unsupported " + m));
    }
}`,
    uml: { classes: [{ name: "PaymentProcessorFactory", members: ["+create(Method)"] }, { name: "PaymentProcessor", stereotype: "interface" }, { name: "CardProcessor" }, { name: "UpiProcessor" }],
      relations: [["PaymentProcessorFactory", "PaymentProcessor", "creates"], ["CardProcessor", "PaymentProcessor", "implements"], ["UpiProcessor", "PaymentProcessor", "implements"]] },
    pros: ["Decouples clients from concrete classes", "Single place to add new types (OCP)"],
    cons: ["Extra classes", "Can become a switch-statement dumping ground"],
    when: ["Object type chosen at runtime from config/input", "Construction logic is non-trivial"],
    whenNot: ["Only one implementation exists and none is expected"],
  }),
  P("abstract-factory", "Abstract Factory", "Intermediate", 3, {
    category: "Creational",
    intent: "Provide an interface for creating families of related objects without specifying their concrete classes.",
    useCase: "Cloud-agnostic infrastructure: an `AwsFactory` creates `S3BlobStore` + `SqsQueue`, a `GcpFactory` creates `GcsBlobStore` + `PubSubQueue` — the family stays consistent.",
    java: `interface CloudFactory { BlobStore blobStore(); MessageQueue queue(); }
final class AwsFactory implements CloudFactory {
    public BlobStore blobStore() { return new S3BlobStore(); }
    public MessageQueue queue()  { return new SqsQueue(); }
}
final class ReportService {
    private final BlobStore store; private final MessageQueue q;
    ReportService(CloudFactory f) { this.store = f.blobStore(); this.q = f.queue(); }
}`,
    uml: { classes: [{ name: "CloudFactory", stereotype: "interface" }, { name: "AwsFactory" }, { name: "GcpFactory" }, { name: "BlobStore", stereotype: "interface" }, { name: "MessageQueue", stereotype: "interface" }],
      relations: [["AwsFactory", "CloudFactory", "implements"], ["GcpFactory", "CloudFactory", "implements"], ["CloudFactory", "BlobStore", "creates"], ["CloudFactory", "MessageQueue", "creates"]] },
    pros: ["Guarantees compatible product families", "Swap whole families at once"],
    cons: ["Adding a new product type changes every factory", "More abstraction"],
    when: ["Multiple families that must not be mixed (themes, cloud providers, DB dialects)"],
    whenNot: ["Single product type — use Factory Method"],
  }),
  P("builder", "Builder", "Beginner", 1, {
    category: "Creational",
    intent: "Separate the construction of a complex object from its representation, enabling step-by-step, readable creation.",
    useCase: "Building an immutable `HttpRequest` or `Order` with many optional fields and validation at `build()`.",
    java: `public final class Notification {
    private final String to, subject, body; private final Priority priority; private final List<String> tags;
    private Notification(Builder b) { to = b.to; subject = b.subject; body = b.body; priority = b.priority; tags = List.copyOf(b.tags); }
    public static Builder to(String to) { return new Builder(to); }
    public static final class Builder {
        private final String to; private String subject = "", body = ""; private Priority priority = Priority.NORMAL; private final List<String> tags = new ArrayList<>();
        private Builder(String to) { this.to = Objects.requireNonNull(to); }
        public Builder subject(String s) { subject = s; return this; }
        public Builder body(String b) { body = b; return this; }
        public Builder urgent() { priority = Priority.HIGH; return this; }
        public Builder tag(String t) { tags.add(t); return this; }
        public Notification build() { if (body.isBlank()) throw new IllegalStateException("body required"); return new Notification(this); }
    }
}`,
    uml: { classes: [{ name: "Notification", members: ["-to", "-subject", "-body"] }, { name: "Builder", members: ["+subject()", "+body()", "+build()"] }],
      relations: [["Builder", "Notification", "creates"]] },
    pros: ["Readable construction", "Immutable results", "Validation in one place"],
    cons: ["Boilerplate (Lombok @Builder helps)", "Mutable builder not thread-safe"],
    when: ["4+ parameters, many optional", "Immutable objects with invariants"],
    whenNot: ["Simple objects — a constructor or record is clearer"],
  }),
  P("prototype", "Prototype", "Intermediate", 3, {
    category: "Creational",
    intent: "Create new objects by copying an existing instance rather than constructing from scratch.",
    useCase: "Cloning a pre-configured `ReportTemplate` or game entity that is expensive to set up, then tweaking a few fields.",
    java: `public final class ReportTemplate {
    private final List<Section> sections; private final Style style;
    ReportTemplate(List<Section> s, Style st) { sections = s; style = st; }
    public ReportTemplate copy() {                                   // explicit deep copy; avoid Cloneable
        return new ReportTemplate(sections.stream().map(Section::copy).toList(), style);
    }
}`,
    uml: { classes: [{ name: "ReportTemplate", members: ["+copy(): ReportTemplate"] }, { name: "Section", members: ["+copy()"] }], relations: [["ReportTemplate", "Section", "composition *"]] },
    pros: ["Avoids expensive re-initialisation", "Runtime configuration of prototypes"],
    cons: ["Deep vs shallow copy pitfalls", "`Cloneable` is broken — write copy constructors"],
    when: ["Objects are costly to create and differ slightly"],
    whenNot: ["Objects are cheap or immutable (just share them)"],
  }),
];

const structural: ItemDef[] = [
  P("adapter", "Adapter", "Beginner", 2, {
    category: "Structural",
    intent: "Convert the interface of a class into another interface clients expect.",
    useCase: "Wrapping Razorpay and Stripe SDKs behind your own `PaymentGateway` interface so domain code never imports vendor classes.",
    java: `public interface PaymentGateway { ChargeResult charge(Money amount, String token); }
public final class StripeAdapter implements PaymentGateway {
    private final StripeClient client;
    public ChargeResult charge(Money amount, String token) {
        var resp = client.paymentIntents().create(Map.of("amount", amount.minorUnits(), "currency", amount.currency(), "payment_method", token));
        return new ChargeResult(resp.getId(), mapStatus(resp.getStatus()));
    }
}`,
    uml: { classes: [{ name: "PaymentGateway", stereotype: "interface" }, { name: "StripeAdapter" }, { name: "StripeClient" }], relations: [["StripeAdapter", "PaymentGateway", "implements"], ["StripeAdapter", "StripeClient", "wraps"]] },
    pros: ["Isolates third-party APIs", "Enables swapping vendors and testing with fakes"],
    cons: ["Extra layer; mapping code to maintain"],
    when: ["Integrating legacy or third-party APIs with mismatched interfaces"],
    whenNot: ["You control both sides — just change the interface"],
  }),
  P("decorator", "Decorator", "Intermediate", 2, {
    category: "Structural",
    intent: "Attach additional responsibilities to an object dynamically by wrapping it with objects of the same interface.",
    useCase: "Adding retries, caching, metrics and logging around a `UserClient` without modifying it — each concern is a separate wrapper.",
    java: `interface UserClient { User get(String id); }
final class CachingUserClient implements UserClient {
    private final UserClient inner; private final Cache<String, User> cache;
    public User get(String id) { return cache.get(id, inner::get); }
}
final class TimedUserClient implements UserClient {
    private final UserClient inner; private final Timer timer;
    public User get(String id) { return timer.record(() -> inner.get(id)); }
}
UserClient client = new TimedUserClient(new CachingUserClient(new HttpUserClient(), cache), timer);`,
    uml: { classes: [{ name: "UserClient", stereotype: "interface" }, { name: "HttpUserClient" }, { name: "CachingUserClient" }, { name: "TimedUserClient" }],
      relations: [["HttpUserClient", "UserClient", "implements"], ["CachingUserClient", "UserClient", "implements + wraps"], ["TimedUserClient", "UserClient", "implements + wraps"]] },
    pros: ["Compose behaviours at runtime", "Single responsibility per wrapper", "Avoids subclass explosion"],
    cons: ["Many small objects; order matters", "Debugging stack depth"],
    when: ["Cross-cutting concerns around an interface (Java IO streams are the classic example)"],
    whenNot: ["When AOP/framework interceptors already solve it uniformly"],
  }),
  P("facade", "Facade", "Beginner", 2, {
    category: "Structural",
    intent: "Provide a simple, unified interface to a complex subsystem.",
    useCase: "`CheckoutFacade.placeOrder()` coordinating inventory, pricing, payment and notification services so controllers stay thin.",
    java: `public final class CheckoutFacade {
    private final InventoryService inv; private final PricingService pricing; private final PaymentService pay; private final OrderRepo orders;
    public OrderConfirmation placeOrder(Cart cart, PaymentDetails pd) {
        inv.reserve(cart.lines());
        Money total = pricing.total(cart);
        PaymentResult r = pay.charge(total, pd);
        return orders.create(cart, r).confirmation();
    }
}`,
    uml: { classes: [{ name: "CheckoutFacade" }, { name: "InventoryService" }, { name: "PricingService" }, { name: "PaymentService" }],
      relations: [["CheckoutFacade", "InventoryService", "uses"], ["CheckoutFacade", "PricingService", "uses"], ["CheckoutFacade", "PaymentService", "uses"]] },
    pros: ["Simplifies client code", "Reduces coupling to subsystem internals"],
    cons: ["Can grow into a God object"],
    when: ["Clients need a coarse-grained operation over many components"],
    whenNot: ["When clients genuinely need fine-grained control"],
  }),
  P("proxy", "Proxy", "Intermediate", 3, {
    category: "Structural",
    intent: "Provide a surrogate that controls access to another object (lazy loading, access control, remoting, caching).",
    useCase: "Spring's `@Transactional` and `@Cacheable` work via proxies; Hibernate lazy associations are proxies that load on first access.",
    java: `interface Document { byte[] content(); }
final class SecureDocumentProxy implements Document {
    private final Document real; private final User user;
    public byte[] content() {
        if (!user.canRead(real)) throw new AccessDeniedException();
        return real.content();
    }
}`,
    uml: { classes: [{ name: "Document", stereotype: "interface" }, { name: "RealDocument" }, { name: "SecureDocumentProxy" }],
      relations: [["RealDocument", "Document", "implements"], ["SecureDocumentProxy", "Document", "implements"], ["SecureDocumentProxy", "RealDocument", "delegates"]] },
    pros: ["Transparent access control/lazy loading", "Same interface as real subject"],
    cons: ["Hidden behaviour (self-invocation bypasses Spring proxies!)"],
    when: ["Access control, lazy init, remote stubs, caching"],
    whenNot: ["When adding behaviour that should be explicit to callers"],
  }),
  P("composite", "Composite", "Intermediate", 3, {
    category: "Structural",
    intent: "Compose objects into tree structures and let clients treat individual objects and compositions uniformly.",
    useCase: "File systems (files and folders), org charts, UI component trees, or pricing rules made of nested rule groups.",
    java: `sealed interface FsNode permits FileNode, DirNode { long size(); }
record FileNode(String name, long bytes) implements FsNode { public long size() { return bytes; } }
record DirNode(String name, List<FsNode> children) implements FsNode {
    public long size() { return children.stream().mapToLong(FsNode::size).sum(); }
}`,
    uml: { classes: [{ name: "FsNode", stereotype: "interface" }, { name: "FileNode" }, { name: "DirNode" }],
      relations: [["FileNode", "FsNode", "implements"], ["DirNode", "FsNode", "implements"], ["DirNode", "FsNode", "composition *"]] },
    pros: ["Uniform treatment of leaves and containers", "Easy recursion"],
    cons: ["Hard to restrict which children are allowed", "Overly general interfaces"],
    when: ["Part-whole hierarchies"],
    whenNot: ["Flat structures"],
  }),
  P("bridge", "Bridge", "Advanced", 3, {
    category: "Structural",
    intent: "Decouple an abstraction from its implementation so both can vary independently.",
    useCase: "Notifications (Alert, Reminder, Marketing) × channels (Email, SMS, Push): abstraction hierarchy holds a reference to a channel implementation instead of N×M subclasses.",
    java: `interface Channel { void deliver(String to, String text); }
abstract class Message {
    protected final Channel channel;
    Message(Channel c) { channel = c; }
    abstract void send(User u);
}
final class OtpMessage extends Message {
    OtpMessage(Channel c) { super(c); }
    void send(User u) { channel.deliver(u.contact(), "Your OTP is " + Otp.generate()); }
}`,
    uml: { classes: [{ name: "Message", stereotype: "abstract" }, { name: "OtpMessage" }, { name: "Channel", stereotype: "interface" }, { name: "SmsChannel" }, { name: "EmailChannel" }],
      relations: [["OtpMessage", "Message", "extends"], ["Message", "Channel", "has"], ["SmsChannel", "Channel", "implements"], ["EmailChannel", "Channel", "implements"]] },
    pros: ["Avoids class explosion", "Independent extension of both dimensions"],
    cons: ["More indirection; harder to understand initially"],
    when: ["Two orthogonal dimensions of variation"],
    whenNot: ["Only one dimension varies"],
  }),
];

const behavioral: ItemDef[] = [
  P("strategy", "Strategy", "Beginner", 1, {
    category: "Behavioral",
    intent: "Define a family of algorithms, encapsulate each one, and make them interchangeable at runtime.",
    useCase: "Pricing (regular, festive, membership), parking fee calculation, or rate-limiting algorithms selected from config.",
    java: `interface PricingStrategy { Money price(Cart c); }
final class FestivePricing implements PricingStrategy { public Money price(Cart c) { return c.subtotal().times(0.9); } }
final class CheckoutService {
    private final Map<String, PricingStrategy> strategies;   // Spring injects all beans by name
    Money total(Cart c, String campaign) { return strategies.getOrDefault(campaign, strategies.get("regular")).price(c); }
}`,
    uml: { classes: [{ name: "CheckoutService" }, { name: "PricingStrategy", stereotype: "interface" }, { name: "RegularPricing" }, { name: "FestivePricing" }],
      relations: [["CheckoutService", "PricingStrategy", "uses"], ["RegularPricing", "PricingStrategy", "implements"], ["FestivePricing", "PricingStrategy", "implements"]] },
    pros: ["Eliminates conditionals", "Open/closed for new algorithms", "Easy to test each strategy"],
    cons: ["Clients must know which strategy to pick", "More classes"],
    when: ["Several interchangeable algorithms; behaviour chosen by config/input"],
    whenNot: ["Algorithm never varies — a lambda or plain method is enough"],
  }),
  P("observer", "Observer", "Beginner", 2, {
    category: "Behavioral",
    intent: "Define a one-to-many dependency so that when one object changes state, all dependents are notified.",
    useCase: "Order placed → notify email, analytics and loyalty modules. Spring `ApplicationEventPublisher`, and at system level Kafka topics, are observer at scale.",
    java: `interface OrderListener { void onPlaced(OrderPlaced e); }
final class OrderEvents {
    private final List<OrderListener> listeners = new CopyOnWriteArrayList<>();
    void subscribe(OrderListener l) { listeners.add(l); }
    void publish(OrderPlaced e) { listeners.forEach(l -> { try { l.onPlaced(e); } catch (Exception ex) { log.error("listener failed", ex); } }); }
}`,
    uml: { classes: [{ name: "OrderEvents", members: ["+subscribe()", "+publish()"] }, { name: "OrderListener", stereotype: "interface" }, { name: "EmailListener" }, { name: "LoyaltyListener" }],
      relations: [["OrderEvents", "OrderListener", "notifies *"], ["EmailListener", "OrderListener", "implements"], ["LoyaltyListener", "OrderListener", "implements"]] },
    pros: ["Loose coupling between publisher and subscribers", "Add reactions without changing the publisher"],
    cons: ["Notification order and failures are implicit", "Memory leaks if listeners never unsubscribe"],
    when: ["Multiple independent reactions to an event"],
    whenNot: ["When the caller needs the result or transactional guarantees across reactions"],
  }),
  P("command", "Command", "Intermediate", 3, {
    category: "Behavioral",
    intent: "Encapsulate a request as an object, enabling queuing, logging, undo and retries.",
    useCase: "Editor undo/redo, job queues where each task is a serialisable command, or ATM transactions logged for audit.",
    java: `interface Command { void execute(); void undo(); }
final class AddTextCommand implements Command {
    private final Document doc; private final String text; private final int pos;
    public void execute() { doc.insert(pos, text); }
    public void undo() { doc.delete(pos, text.length()); }
}
final class Editor {
    private final Deque<Command> history = new ArrayDeque<>();
    void run(Command c) { c.execute(); history.push(c); }
    void undo() { if (!history.isEmpty()) history.pop().undo(); }
}`,
    uml: { classes: [{ name: "Command", stereotype: "interface" }, { name: "AddTextCommand" }, { name: "Editor" }, { name: "Document" }],
      relations: [["AddTextCommand", "Command", "implements"], ["Editor", "Command", "invokes *"], ["AddTextCommand", "Document", "receiver"]] },
    pros: ["Undo/redo, queuing, auditing", "Decouples invoker from receiver"],
    cons: ["Many small command classes"],
    when: ["Operations must be queued, logged, retried or undone"],
    whenNot: ["Simple direct calls with none of the above needs"],
  }),
  P("state", "State", "Intermediate", 2, {
    category: "Behavioral",
    intent: "Let an object change its behaviour when its internal state changes, as if it changed class.",
    useCase: "Vending machines, order lifecycles, payment states, elevator controllers — anywhere a switch on status appears in many methods.",
    java: `interface TrafficState { TrafficState next(); Duration duration(); }
enum Light implements TrafficState {
    RED { public TrafficState next() { return GREEN; } public Duration duration() { return Duration.ofSeconds(30); } },
    GREEN { public TrafficState next() { return YELLOW; } public Duration duration() { return Duration.ofSeconds(25); } },
    YELLOW { public TrafficState next() { return RED; } public Duration duration() { return Duration.ofSeconds(5); } }
}`,
    uml: { classes: [{ name: "Context" }, { name: "State", stereotype: "interface" }, { name: "IdleState" }, { name: "ActiveState" }],
      relations: [["Context", "State", "has current"], ["IdleState", "State", "implements"], ["ActiveState", "State", "implements"]] },
    pros: ["Removes large conditionals", "Explicit, testable transitions"],
    cons: ["Many state classes", "Transitions spread across classes"],
    when: ["Behaviour differs significantly by state and transitions are well-defined"],
    whenNot: ["Two or three trivial states — an enum + transition table is enough"],
  }),
  P("template-method", "Template Method", "Beginner", 2, {
    category: "Behavioral",
    intent: "Define the skeleton of an algorithm in a base class and let subclasses override specific steps.",
    useCase: "A data import pipeline: read → validate → transform → persist, where CSV and Excel importers override `read` only. Spring's `JdbcTemplate` uses callbacks for the same idea.",
    java: `abstract class Importer<T> {
    public final ImportReport run(InputStream in) {          // the template
        List<T> rows = read(in);
        List<T> valid = rows.stream().filter(this::validate).toList();
        persist(valid);
        return new ImportReport(rows.size(), valid.size());
    }
    protected abstract List<T> read(InputStream in);
    protected boolean validate(T row) { return true; }          // hook
    protected abstract void persist(List<T> rows);
}`,
    uml: { classes: [{ name: "Importer<T>", stereotype: "abstract", members: ["+run() final", "#read()", "#validate()", "#persist()"] }, { name: "CsvImporter" }, { name: "ExcelImporter" }],
      relations: [["CsvImporter", "Importer<T>", "extends"], ["ExcelImporter", "Importer<T>", "extends"]] },
    pros: ["Reuses invariant algorithm structure", "Clear extension points"],
    cons: ["Inheritance coupling", "Harder to compose than strategies"],
    when: ["Fixed algorithm with a few varying steps"],
    whenNot: ["Steps vary independently — prefer Strategy/composition"],
  }),
  P("chain-of-responsibility", "Chain of Responsibility", "Intermediate", 3, {
    category: "Behavioral",
    intent: "Pass a request along a chain of handlers; each decides to handle it or pass it on.",
    useCase: "Servlet filters / Spring Security filter chain, request validation pipelines, ATM note dispensing, support ticket escalation.",
    java: `interface Handler { Optional<Response> handle(Request r, Chain next); }
final class AuthHandler implements Handler {
    public Optional<Response> handle(Request r, Chain next) {
        return r.hasValidToken() ? next.proceed(r) : Optional.of(Response.unauthorized());
    }
}
final class Chain {
    private final List<Handler> handlers; private final int idx;
    Optional<Response> proceed(Request r) { return idx < handlers.size() ? handlers.get(idx).handle(r, new Chain(handlers, idx + 1)) : Optional.empty(); }
}`,
    uml: { classes: [{ name: "Handler", stereotype: "interface" }, { name: "AuthHandler" }, { name: "RateLimitHandler" }, { name: "Chain" }],
      relations: [["AuthHandler", "Handler", "implements"], ["RateLimitHandler", "Handler", "implements"], ["Chain", "Handler", "iterates"]] },
    pros: ["Decouples sender from receivers", "Reorder/add handlers easily"],
    cons: ["No guarantee a request is handled", "Debugging flow is harder"],
    when: ["Pipelines of independent checks/processing steps"],
    whenNot: ["When exactly one known handler should process the request"],
  }),
  P("iterator", "Iterator", "Beginner", 3, {
    category: "Behavioral",
    intent: "Provide a way to traverse elements of an aggregate without exposing its representation.",
    useCase: "Paginating through a REST API or database cursor lazily; iterating a custom tree in-order (BST iterator).",
    java: `final class PagedIterator<T> implements Iterator<T> {
    private final Function<String, Page<T>> fetch; private Iterator<T> current = Collections.emptyIterator(); private String token = ""; private boolean done;
    public boolean hasNext() {
        while (!current.hasNext() && !done) { Page<T> p = fetch.apply(token); current = p.items().iterator(); token = p.next(); done = token == null; }
        return current.hasNext();
    }
    public T next() { if (!hasNext()) throw new NoSuchElementException(); return current.next(); }
}`,
    uml: { classes: [{ name: "Iterator<T>", stereotype: "interface" }, { name: "PagedIterator<T>" }, { name: "ApiClient" }],
      relations: [["PagedIterator<T>", "Iterator<T>", "implements"], ["PagedIterator<T>", "ApiClient", "fetches from"]] },
    pros: ["Uniform traversal; lazy evaluation", "Hides internal structure"],
    cons: ["Concurrent modification concerns", "Stateful iterators are not thread-safe"],
    when: ["Custom collections, lazy/paginated sources"],
    whenNot: ["Standard collections — use the built-in iterators/streams"],
  }),
  P("mediator", "Mediator", "Advanced", 3, {
    category: "Behavioral",
    intent: "Define an object that encapsulates how a set of objects interact, so they don't refer to each other directly.",
    useCase: "A chat room routing messages between users, an air-traffic controller, or an orchestrator in a saga coordinating services.",
    java: `interface ChatRoom { void send(String from, String to, String msg); void join(Participant p); }
final class SimpleChatRoom implements ChatRoom {
    private final Map<String, Participant> members = new ConcurrentHashMap<>();
    public void join(Participant p) { members.put(p.name(), p); }
    public void send(String from, String to, String msg) {
        Optional.ofNullable(members.get(to)).ifPresent(p -> p.receive(from, msg));
    }
}`,
    uml: { classes: [{ name: "ChatRoom", stereotype: "interface" }, { name: "SimpleChatRoom" }, { name: "Participant" }],
      relations: [["SimpleChatRoom", "ChatRoom", "implements"], ["Participant", "ChatRoom", "talks via"], ["SimpleChatRoom", "Participant", "routes to *"]] },
    pros: ["Reduces many-to-many coupling", "Centralised interaction logic"],
    cons: ["Mediator can become a God object"],
    when: ["Complex interaction rules among many peers"],
    whenNot: ["Few objects with simple interactions"],
  }),
];

const resources = [{ title: "Refactoring.Guru — Design Patterns catalogue", url: "https://refactoring.guru/design-patterns/catalog" }];

const foundations: ItemDef[] = [
  {
    id: "dp-foundations",
    title: "Foundations of Design Patterns",
    kind: "lesson",
    level: "Beginner",
    week: 1,
    body: {
      type: "lesson",
      data: {
        summary: "Start here. What design patterns are (and are not), the three families, how they embody SOLID, and — crucially — when NOT to use them. Open the deep dive above for the full chapter.",
        points: [
          "A pattern is a named, reusable *solution shape* to a recurring OO design problem — not code you copy.",
          "Three families: Creational (make objects), Structural (arrange objects), Behavioral (objects collaborate).",
          "Patterns embody two maxims: program to an interface, and favour composition over inheritance.",
          "Over-using patterns (pattern-itis) adds indirection and harms readability — apply them when real variation exists, not before.",
          "Modern Java (lambdas) and Spring (DI) already implement several patterns for you.",
        ],
        checks: [
          "Can you classify a pattern into the right family from its intent?",
          "Can you name the symptom that each common pattern treats?",
          "Can you argue *against* introducing a pattern using YAGNI?",
        ],
      },
    },
  },
];

const modules: ModuleDef[] = [
  { id: "dp-intro", name: "Foundations", description: "What patterns are, the three families, and when not to use them — read before any individual pattern.", resources, items: foundations },
  { id: "dp-creational", name: "Creational Patterns", description: "How objects get created — decoupling clients from concrete classes.", resources, items: creational },
  { id: "dp-structural", name: "Structural Patterns", description: "How classes and objects compose into larger structures.", resources, items: structural },
  { id: "dp-behavioral", name: "Behavioral Patterns", description: "How objects communicate and divide responsibilities.", resources, items: behavioral },
];

export const PATTERNS_TRACK: TrackDef = {
  id: "design-patterns",
  name: "Design Patterns",
  short: "Patterns",
  description: "LLD Phase 2 — the 19 GoF patterns that come up most in interviews, each with a real backend use case, Java implementation, UML and trade-offs.",
  modules,
};
