import type { VisualLessonDef } from "../schema.ts";
import { e, f, n } from "./helpers.ts";

/* ───────────── Polymorphism ───────────── */

export const LLD_POLYMORPHISM: VisualLessonDef = {
  id: "lld-oop-polymorphism",
  hook: "One call, many behaviours — the trick that removes if/else chains.",
  intro: {
    what: "**Polymorphism** (\"many forms\") means the same method call does different things depending on the actual object behind the reference. You call `notifier.send(msg)`, and an SMS notifier sends an SMS while an email notifier sends an email — the caller doesn't need to know which one it has.",
    problem: "A billing system calculates discounts with `if (type == GOLD) … else if (type == SILVER) … else if (type == FESTIVE) …`. Every new discount type means editing that growing chain in several places, and one missed branch is a pricing bug. Polymorphism replaces the chain: each type knows its own rule.",
    analogy: "A universal remote's power button. Press it at the TV and the TV turns on; press it at the AC and the AC turns on. Same button, different device decides what \"power\" means.",
    useCases: [
      "Payment methods (card, UPI, wallet), discount rules, notification channels.",
      "Strategy, State, Command and most design patterns rely on it.",
      "Spring injects a `List<Validator>` and calls `validate()` on each one.",
    ],
    terms: [
      { term: "Runtime polymorphism", meaning: "Overriding: the JVM picks the method of the actual object at runtime (dynamic dispatch)." },
      { term: "Compile-time polymorphism", meaning: "Overloading: same method name, different parameters, chosen by the compiler." },
      { term: "Dynamic dispatch", meaning: "Choosing which overridden method to run based on the object's real class." },
      { term: "Override", meaning: "Child class provides its own version of a parent/interface method." },
      { term: "Overload", meaning: "Several methods with the same name but different parameter lists." },
    ],
  },
  scenes: [
    {
      title: "The if/else problem",
      text: "Every new discount type means editing this method — and every other method that switches on the type. The code grows, and forgetting a branch causes bugs.",
      nodes: [n("svc", "class", "BillingService", 480, 200, { tone: "bad", rows: ["if GOLD → 20% off", "else if SILVER → 10% off", "else if FESTIVE → flat ₹200", "else if …"], w: 260 })],
      code: "Money discount(Customer c, Money total) {\n    if (c.tier() == GOLD) return total.percent(20);\n    else if (c.tier() == SILVER) return total.percent(10);\n    else if (festiveSale) return Money.inr(200);\n    // every new rule = edit here\n    return Money.ZERO;\n}",
    },
    {
      title: "One interface, many implementations",
      text: "Define `DiscountPolicy` with one method `apply(total)`. Each rule becomes its own small class implementing it.",
      nodes: [n("i", "interface", "DiscountPolicy", 480, 70, { tone: "accent", rows: ["apply(Money): Money"], w: 210 }), n("g", "class", "GoldDiscount", 180, 300, { rows: ["20% off"], w: 160 }), n("s", "class", "SilverDiscount", 480, 300, { rows: ["10% off"], w: 170 }), n("fe", "class", "FestiveDiscount", 790, 300, { rows: ["flat ₹200"], w: 170 })],
      edges: [e("g", "i", { dashed: true }), e("s", "i", { dashed: true }), e("fe", "i", { dashed: true })],
      code: "interface DiscountPolicy { Money apply(Money total); }\n\nclass GoldDiscount implements DiscountPolicy {\n    public Money apply(Money total) { return total.percent(20); }\n}",
    },
    {
      title: "Same call, behaviour decided at runtime",
      text: "Billing calls `policy.apply(total)`. At runtime the JVM looks at the **real object** and runs its version — this is **dynamic dispatch**. Billing no longer contains any discount rules.",
      nodes: [n("b", "class", "BillingService", 180, 200, { tone: "ok", rows: ["policy.apply(total)"], w: 200 }), n("g", "object", "GoldDiscount", 700, 80), n("s", "object", "SilverDiscount", 700, 200), n("fe", "object", "FestiveDiscount", 700, 320)],
      edges: [e("b", "g", { dashed: true }), e("b", "s", { dashed: true }), e("b", "fe", { dashed: true })],
      flows: [f("b g b", "→ ₹400", { at: 0, dur: 1.6, tone: "ok" }), f("b s b", "→ ₹200", { at: 1.2, dur: 1.6, tone: "ok" }), f("b fe b", "→ ₹200", { at: 2.4, dur: 1.6, tone: "ok" })],
      code: "class BillingService {\n    Money finalAmount(Money total, DiscountPolicy policy) {\n        return total.minus(policy.apply(total));   // which apply()? decided at runtime\n    }\n}",
    },
    {
      title: "Adding a new rule touches nothing else",
      text: "New requirement: 5% off for first orders. Write `FirstOrderDiscount` — one new class. Billing and the other discounts are untouched. That's the **Open/Closed principle** in action.",
      nodes: [n("i", "interface", "DiscountPolicy", 480, 70, { tone: "accent" }), n("g", "class", "GoldDiscount", 160, 290), n("s", "class", "SilverDiscount", 380, 290), n("fe", "class", "FestiveDiscount", 600, 290), n("nw", "class", "FirstOrderDiscount", 830, 290, { tone: "ok", badge: "new" })],
      edges: [e("g", "i", { dashed: true }), e("s", "i", { dashed: true }), e("fe", "i", { dashed: true }), e("nw", "i", { dashed: true, tone: "ok" })],
    },
    {
      title: "Overloading: compile-time polymorphism",
      text: "**Overloading** is different: methods share a name but take different parameters, and the **compiler** picks one based on the arguments. Handy for convenience APIs; not a replacement for overriding.",
      nodes: [n("c", "class", "Notifier", 480, 200, { tone: "violet", rows: ["send(User, String)", "send(List<User>, String)", "send(User, Template, Map)"], w: 260 })],
      code: "void send(User u, String text) { ... }\nvoid send(List<User> users, String text) { users.forEach(u -> send(u, text)); }\nvoid send(User u, Template t, Map<String, String> vars) { send(u, t.render(vars)); }",
    },
    {
      title: "Picking the implementation",
      text: "Someone still has to choose *which* object to use — but only in **one place**: a factory, a map, or Spring injection. The rest of the code just calls the interface.",
      nodes: [n("f", "class", "DiscountFactory", 230, 200, { tone: "accent", rows: ["Map<Tier, DiscountPolicy>"], w: 230 }), n("b", "class", "BillingService", 720, 200, { rows: ["uses DiscountPolicy"], w: 200 })],
      edges: [e("f", "b", { label: "provides policy" })],
      code: "@Component\nclass DiscountFactory {\n    private final Map<Tier, DiscountPolicy> byTier;\n    DiscountPolicy forCustomer(Customer c) { return byTier.getOrDefault(c.tier(), NO_DISCOUNT); }\n}",
    },
  ],
  examples: [
    { title: "Payment methods", text: "`PaymentMethod.pay(amount)` implemented by `CardPayment`, `UpiPayment`, `WalletPayment`. Checkout calls `method.pay(total)` without knowing which one the user picked." },
    { title: "Parking fee by vehicle", text: "`vehicle.hourlyRate()` returns ₹20 for a Bike, ₹40 for a Car, ₹100 for a Truck — the exit gate just calls the method." },
    { title: "Spring validators", text: "Inject `List<OrderValidator>` and loop: `validators.forEach(v -> v.validate(order))`. Adding a validator is just adding a new `@Component`.", code: "@Service\nclass OrderService {\n    private final List<OrderValidator> validators;\n    void place(Order o) { validators.forEach(v -> v.validate(o)); ... }\n}" },
    { title: "Java's List", text: "`List<String> l = new ArrayList<>()` or `new LinkedList<>()` — `l.add(x)` runs different code for each, with the same call." },
  ],
  recap: [
    "Polymorphism: the same call behaves differently depending on the real object.",
    "Runtime (overriding + dynamic dispatch) is the powerful kind; overloading is compile-time convenience.",
    "Replace type-switching if/else chains with an interface and one class per behaviour.",
    "New behaviour = new class; existing code stays unchanged (Open/Closed).",
    "Choose the implementation in one place: factory, map or dependency injection.",
  ],
  mistakes: [
    "Using `instanceof` checks everywhere instead of putting the behaviour in the classes.",
    "Confusing overloading with overriding in interviews.",
    "Choosing the implementation with if/else in many places — centralise it.",
  ],
  interview:
    "\"Pricing rules vary, so I model DiscountPolicy as an interface with apply(total), with one class per rule. A factory picks the policy from the customer's tier and active campaigns. Billing just calls policy.apply(), so adding a new promotion is one new class with no changes to billing.\"",
  sources: [{ title: "Polymorphism — Oracle Java Tutorials", url: "https://docs.oracle.com/javase/tutorial/java/IandI/polymorphism.html", note: "Overriding and virtual method invocation." }, { title: "Interfaces and Inheritance — Oracle Java Tutorials", url: "https://docs.oracle.com/javase/tutorial/java/IandI" }],
};

/* ───────────── Composition vs inheritance ───────────── */

export const LLD_COMPOSITION: VisualLessonDef = {
  id: "lld-oop-composition-vs-inheritance",
  hook: "Build objects from parts instead of deep family trees.",
  intro: {
    what: "**Composition** means a class *has* other objects as parts and delegates work to them, instead of *being* a subtype through inheritance. \"Favour composition over inheritance\" is one of the most quoted design rules: assemble behaviour from small, swappable pieces.",
    problem: "You model notifications with inheritance: `EmailNotifier`, `SmsNotifier`… then the business wants email with retries, SMS with retries, email with logging, SMS with retries *and* logging. With inheritance you need a class for every combination — the number explodes. With composition you plug a retry part and a logging part into any notifier.",
    analogy: "LEGO vs a carved statue. A statue (inheritance) is fixed once carved. A LEGO model (composition) is built from bricks you can swap — change the wheels without rebuilding the car.",
    useCases: [
      "Services built from injected collaborators (Spring constructor injection is composition).",
      "Adding retries, caching, logging around existing behaviour (Decorator).",
      "Game characters with pluggable movement and attack behaviours (Strategy).",
    ],
    terms: [
      { term: "Composition (has-a)", meaning: "A class holds references to other objects and uses them." },
      { term: "Delegation", meaning: "Forwarding a call to a part: `engine.start()` inside `car.start()`." },
      { term: "Class explosion", meaning: "Needing a subclass for every combination of features." },
      { term: "Fragile base class", meaning: "Changes in a parent silently break subclasses." },
      { term: "Dependency injection", meaning: "Passing the parts into the class from outside (constructor)." },
    ],
  },
  scenes: [
    {
      title: "Inheritance for every combination explodes",
      text: "Two channels × retry × logging already needs many subclasses: `RetryingEmailNotifier`, `LoggingRetryingSmsNotifier`… Add a third channel or feature and it doubles again.",
      nodes: [n("n", "class", "Notifier", 480, 50), n("a", "class", "EmailNotifier", 180, 180), n("b", "class", "SmsNotifier", 780, 180), n("c", "class", "RetryingEmailNotifier", 180, 320, { tone: "warn" }), n("d", "class", "LoggingRetryingSms…", 780, 320, { tone: "bad" }), n("x", "class", "RetryingSmsNotifier", 480, 320, { tone: "warn" })],
      edges: [e("a", "n"), e("b", "n"), e("c", "a"), e("d", "x"), e("x", "b")],
    },
    {
      title: "Composition: build from parts",
      text: "A `Notifier` is now composed of a `Channel` (email/SMS) plus optional behaviours. Each part is a small class with one job; the notifier delegates to them.",
      nodes: [n("nf", "class", "NotificationService", 480, 80, { tone: "accent", rows: ["- channel: Channel", "- retry: RetryPolicy"], w: 240 }), n("ch", "interface", "Channel", 220, 300, { rows: ["send(Message)"], w: 170 }), n("rp", "interface", "RetryPolicy", 740, 300, { rows: ["run(Runnable)"], w: 170 })],
      edges: [e("nf", "ch", { label: "has-a" }), e("nf", "rp", { label: "has-a" })],
      code: "class NotificationService {\n    private final Channel channel;\n    private final RetryPolicy retry;\n    NotificationService(Channel channel, RetryPolicy retry) { this.channel = channel; this.retry = retry; }\n\n    void notify(Message m) { retry.run(() -> channel.send(m)); }   // delegation\n}",
    },
    {
      title: "Mix and match at runtime",
      text: "Want SMS with 3 retries? Email with none? Just pass different parts. No new classes, and you can even change them while the program runs.",
      nodes: [n("n1", "object", "otpNotifier", 220, 110, { tone: "ok", rows: ["SmsChannel + Retry(3)"], w: 210 }), n("n2", "object", "newsletter", 220, 300, { tone: "ok", rows: ["EmailChannel + NoRetry"], w: 220 }), n("sms", "class", "SmsChannel", 720, 110), n("em", "class", "EmailChannel", 720, 300)],
      edges: [e("n1", "sms"), e("n2", "em")],
      flows: [f("n1 sms", "OTP", { dur: 1.4, tone: "ok" }), f("n2 em", "newsletter", { at: 0.5, dur: 1.4, tone: "violet" })],
      code: "var otpNotifier = new NotificationService(new SmsChannel(), new FixedRetry(3));\nvar newsletter  = new NotificationService(new EmailChannel(), RetryPolicy.none());",
    },
    {
      title: "Easy to test",
      text: "Because parts come in through the constructor, tests pass a fake `Channel` that just records messages. With inheritance you'd have to subclass and override real network code.",
      nodes: [n("t", "user", "Unit test", 160, 200), n("svc", "class", "NotificationService", 480, 200, { tone: "accent" }), n("fake", "class", "FakeChannel", 820, 200, { tone: "ok", rows: ["sent: [msg1]"], w: 170 })],
      edges: [e("t", "svc"), e("svc", "fake")],
      flows: [f("t svc fake", "notify(msg1)", { dur: 2, tone: "ok" })],
      code: "var fake = new FakeChannel();\nnew NotificationService(fake, RetryPolicy.none()).notify(msg);\nassertThat(fake.sent()).containsExactly(msg);",
    },
    {
      title: "Inheritance couples you to the parent's internals",
      text: "A subclass depends on how the parent works internally. Change the parent (say `addAll()` starts calling `add()`) and a subclass that counts additions suddenly double-counts — the **fragile base class** problem. A composed part only depends on the public interface.",
      nodes: [n("p", "class", "Parent v2", 260, 200, { tone: "warn", rows: ["addAll() now calls add()"], w: 220 }), n("c", "class", "CountingChild", 720, 200, { tone: "bad", rows: ["count doubled ✗"], w: 190 })],
      edges: [e("c", "p", { label: "extends" })],
    },
    {
      title: "When inheritance is still right",
      text: "Use inheritance for genuine, stable **is-a** relationships where children truly are substitutable (`SavingsAccount` is an `Account`), or for frameworks' template base classes. For reusing behaviour or combining features, compose.",
      nodes: [n("inh", "box", "Use inheritance", 260, 200, { tone: "ok", rows: ["true is-a", "stable hierarchy", "template base class"], w: 210 }), n("cmp", "box", "Use composition", 720, 200, { tone: "accent", rows: ["reuse behaviour", "mix features", "swap at runtime", "easier tests"], w: 210 })],
    },
  ],
  examples: [
    { title: "Car and engine", text: "A `Car` *has an* `Engine`; it isn't one. `car.start()` delegates to `engine.start()`, and you can fit a `PetrolEngine` or `ElectricMotor`.", code: "class Car {\n    private final Engine engine;\n    Car(Engine engine) { this.engine = engine; }\n    void start() { engine.start(); }\n}" },
    { title: "Spring services", text: "`OrderService` gets `PaymentGateway`, `InventoryClient` and `Notifier` through its constructor — that's composition, and why Spring apps are easy to unit-test." },
    { title: "Caching around a repository", text: "`CachingProductRepository` holds the real repository and a cache; `findById()` checks the cache, then delegates. No subclassing of the JPA repository needed." },
    { title: "Game characters", text: "`Character` has a `MoveBehaviour` (walk/fly/swim) and an `AttackBehaviour` (sword/bow). A flying archer is just a new combination, not a new subclass." },
  ],
  recap: [
    "Composition = has-a: classes hold parts and delegate to them.",
    "It avoids class explosion when features combine.",
    "Parts can be swapped at runtime and faked in tests.",
    "Inheritance couples children to parents' internals (fragile base class).",
    "Use inheritance for true, stable is-a relationships; compose for everything else.",
  ],
  mistakes: [
    "Extending a class only to reuse one or two methods.",
    "Creating subclasses for each combination of options.",
    "Hard-coding `new` for parts inside a class instead of injecting them.",
  ],
  interview:
    "\"I'd compose rather than subclass: NotificationService holds a Channel and a RetryPolicy injected via the constructor, so SMS-with-retry or email-without-retry are just different combinations. Inheritance stays for genuine is-a cases like Vehicle → Car.\"",
  sources: [{ title: "Composition over inheritance — Wikipedia", url: "https://en.wikipedia.org/wiki/Composition_over_inheritance", note: "Benefits, drawbacks and examples." }, { title: "Interfaces and Inheritance — Oracle Java Tutorials", url: "https://docs.oracle.com/javase/tutorial/java/IandI" }],
};

/* ───────────── Association, aggregation, composition ───────────── */

export const LLD_RELATIONSHIPS: VisualLessonDef = {
  id: "lld-oop-relationships",
  hook: "How strongly are two objects tied together?",
  intro: {
    what: "Objects relate to each other in three increasingly strong ways. **Association**: they know about each other (a Doctor *treats* Patients). **Aggregation**: a whole *contains* parts that can exist on their own (a Team has Players). **Composition**: a whole *owns* parts that can't exist without it (an Order has OrderLines).",
    problem: "When you delete an Order, should its OrderLines be deleted? When a Team is disbanded, should its Players be deleted? Getting this wrong means orphaned data or accidentally deleting things that should survive. Naming the relationship correctly answers these lifecycle questions up front — and interviewers ask about it.",
    analogy: "A house and its rooms (composition — demolish the house, the rooms are gone). A university and its professors (aggregation — the professor can move to another university). A customer and a shopkeeper (association — they interact but neither owns the other).",
    useCases: [
      "Deciding cascade-delete rules in JPA (`orphanRemoval`, `CascadeType.ALL`).",
      "Drawing UML class diagrams in LLD interviews.",
      "Modelling domains: Library–Book–Member, Order–OrderLine–Product.",
    ],
    terms: [
      { term: "Association", meaning: "A uses/knows relationship; independent lifecycles." },
      { term: "Aggregation", meaning: "Weak whole–part: parts can exist and be shared without the whole (hollow diamond ◇)." },
      { term: "Composition", meaning: "Strong whole–part: parts live and die with the whole (filled diamond ◆)." },
      { term: "Multiplicity", meaning: "How many: 1, 0..1, *, 1..* at each end of a relationship." },
      { term: "Navigability", meaning: "Which side holds a reference to the other (arrow direction)." },
    ],
  },
  scenes: [
    {
      title: "Association: they know each other",
      text: "A `Doctor` treats many `Patient`s and a patient can see many doctors. Neither owns the other; deleting a doctor doesn't delete patients. Plain line in UML.",
      nodes: [n("d", "class", "Doctor", 260, 200, { rows: ["treat(Patient)"], w: 170 }), n("p", "class", "Patient", 720, 200, { rows: ["name, history"], w: 170 })],
      edges: [e("d", "p", { plain: true, label: "treats  * ─ *" })],
      code: "class Doctor {\n    void treat(Patient p) { ... }   // uses a patient; doesn't own it\n}",
    },
    {
      title: "Aggregation: a whole with independent parts",
      text: "A `Team` has `Player`s, but a player exists before joining and continues after the team disbands — and could even belong to two teams. Hollow diamond ◇ at the Team end.",
      nodes: [n("t", "class", "Team", 260, 200, { tone: "accent", rows: ["players: List<Player>"], w: 210 }), n("p1", "object", "Player Virat", 720, 110), n("p2", "object", "Player Rohit", 720, 290)],
      edges: [e("t", "p1", { label: "◇ has" }), e("t", "p2", { label: "◇ has" })],
      code: "class Team {\n    private final List<Player> players = new ArrayList<>();\n    void add(Player p) { players.add(p); }    // player created elsewhere\n}",
    },
    {
      title: "Composition: parts owned by the whole",
      text: "An `Order` creates and owns its `OrderLine`s. A line makes no sense without its order; deleting the order deletes its lines. Filled diamond ◆ at the Order end.",
      nodes: [n("o", "class", "Order", 260, 200, { tone: "violet", rows: ["lines: List<OrderLine>", "addItem(product, qty)"], w: 230 }), n("l1", "object", "OrderLine #1", 720, 110, { rows: ["shoes × 1"], w: 160 }), n("l2", "object", "OrderLine #2", 720, 290, { rows: ["socks × 3"], w: 160 })],
      edges: [e("o", "l1", { tone: "violet", label: "◆ owns" }), e("o", "l2", { tone: "violet", label: "◆ owns" })],
      code: "class Order {\n    private final List<OrderLine> lines = new ArrayList<>();\n    void addItem(Product p, int qty) {\n        lines.add(new OrderLine(p, qty));   // order creates its own parts\n    }\n}",
    },
    {
      title: "The lifecycle test",
      text: "Ask: **if the whole is deleted, what happens to the part?** Part dies too → composition. Part survives → aggregation (or plain association if it's not really a whole–part relationship).",
      nodes: [n("o", "class", "Order (deleted)", 230, 110, { down: true }), n("l", "object", "OrderLines", 230, 290, { tone: "bad", sub: "deleted with it" }), n("t", "class", "Team (disbanded)", 720, 110, { down: true }), n("p", "object", "Players", 720, 290, { tone: "ok", sub: "still exist" })],
      edges: [e("o", "l", { tone: "bad" }), e("t", "p", { dashed: true })],
    },
    {
      title: "Multiplicity: how many on each side",
      text: "Label each end with how many objects can be involved: `1`, `0..1`, `*` (many), `1..*`. A `Library` has `*` books; each `Book` has `0..1` current borrower.",
      nodes: [n("lib", "class", "Library", 160, 200), n("b", "class", "Book", 480, 200), n("m", "class", "Member", 800, 200)],
      edges: [e("lib", "b", { plain: true, label: "1 ◆── *" }), e("b", "m", { plain: true, label: "* ── 0..1 borrower" })],
    },
    {
      title: "In code and in JPA",
      text: "Composition usually maps to `cascade = ALL, orphanRemoval = true` (lines are saved and deleted with the order). Aggregation/association map to plain references or join tables without cascading deletes.",
      nodes: [n("o", "class", "@Entity Order", 260, 200, { tone: "violet", rows: ["@OneToMany(cascade = ALL,", "  orphanRemoval = true)"], w: 260 }), n("t", "class", "@Entity Team", 720, 200, { rows: ["@ManyToMany players", "(no cascade delete)"], w: 220 })],
      code: "@Entity class Order {\n    @OneToMany(mappedBy = \"order\", cascade = CascadeType.ALL, orphanRemoval = true)\n    private List<OrderLine> lines = new ArrayList<>();\n}",
    },
  ],
  examples: [
    { title: "Parking lot", text: "`ParkingLot` ◆ `Floor` ◆ `Spot` (composition — spots don't exist outside the lot). `Spot` — `Vehicle` is an association: the car comes and goes." },
    { title: "Library", text: "`Library` ◆ `BookCopy` (composition), `Library` ◇ `Member` (aggregation — members exist as people independently), `Loan` associates a `Member` and a `BookCopy`." },
    { title: "Chat app", text: "`Conversation` ◆ `Message` (delete the chat, messages go). `Conversation` ◇ `User` (users stay when a group is deleted)." },
    { title: "University", text: "`Department` ◇ `Professor` (professors can move departments); `Course` — `Student` is many-to-many association through `Enrollment`." },
  ],
  recap: [
    "Association: objects use/know each other, independent lifecycles.",
    "Aggregation (◇): whole–part, parts can live without the whole and may be shared.",
    "Composition (◆): whole owns parts, parts are created and destroyed with it.",
    "Use the lifecycle test to decide; add multiplicities to be precise.",
    "Composition often maps to cascade + orphanRemoval in JPA.",
  ],
  mistakes: [
    "Marking everything as composition, causing accidental cascade deletes.",
    "Forgetting multiplicities in UML.",
    "Confusing *object composition* (this lesson) with the general 'composition over inheritance' idea — related but not the same question.",
  ],
  interview:
    "\"ParkingLot composes Floors and Spots — they're created with the lot and have no life outside it. A Spot is associated with at most one Vehicle at a time. Ticket associates a Vehicle and a Spot and records entry time.\"",
  sources: [{ title: "UML Association reference — uml-diagrams.org", url: "https://uml-diagrams.org/association-reference.html", note: "Notation for association, aggregation (◇) and composition (◆)." }, { title: "Associations in UML — K-State CIS 400", url: "https://textbooks.cs.ksu.edu/cis400/1-object-orientation/05-uml/06-associations", note: "Weak vs strong has-a, multiplicity." }],
};

/* ───────────── Interfaces and abstract classes ───────────── */

export const LLD_INTERFACES_ABSTRACT: VisualLessonDef = {
  id: "lld-oop-interfaces-abstract",
  hook: "Two tools for abstraction — and how to pick between them.",
  intro: {
    what: "An **interface** is a pure contract: it lists methods a class promises to provide (what it *can do*). An **abstract class** is a partially built class: it can hold fields and finished methods, and leaves some methods for subclasses to fill in (what it *is*, with shared code). A class can implement **many** interfaces but extend only **one** class.",
    problem: "You're designing payments and notifications. Some things need only a common capability (`Refundable`, `Sendable`), others share real code and state (every report job fetches, formats and exports the same way). Using the wrong tool leads to duplicated code or rigid hierarchies — and \"interface vs abstract class\" is one of the most common Java interview questions.",
    analogy: "An interface is a job description: \"must be able to drive and speak English\" — anyone who meets it can apply. An abstract class is a half-trained apprentice: already knows the company's processes (shared code) but still needs to learn a specialisation.",
    useCases: [
      "Interfaces: `PaymentGateway`, `Comparable`, `Runnable`, Spring `JpaRepository`.",
      "Abstract classes: `AbstractList`, `HttpServlet`, template base classes for jobs and handlers.",
      "Both together: `HashMap extends AbstractMap implements Map, Cloneable, Serializable`.",
    ],
    terms: [
      { term: "interface", meaning: "Declares methods (and constants); since Java 8 may have `default` and `static` methods." },
      { term: "abstract class", meaning: "Can't be instantiated; may have fields, constructors, finished and abstract methods." },
      { term: "implements / extends", meaning: "Implement any number of interfaces; extend one class." },
      { term: "default method", meaning: "Interface method with a body, so new methods don't break old implementers." },
      { term: "Template method", meaning: "Abstract class fixes the steps of an algorithm and lets subclasses fill some in." },
    ],
  },
  scenes: [
    {
      title: "Interface: a capability contract",
      text: "`Refundable` says \"I can refund\". Card payments, UPI payments and wallet top-ups can all implement it, even though they're otherwise unrelated.",
      nodes: [n("i", "interface", "interface Refundable", 480, 70, { tone: "accent", rows: ["refund(Money)"], w: 220 }), n("a", "class", "CardPayment", 200, 300), n("b", "class", "UpiPayment", 480, 300), n("c", "class", "WalletTopUp", 760, 300)],
      edges: [e("a", "i", { dashed: true, label: "implements" }), e("b", "i", { dashed: true }), e("c", "i", { dashed: true })],
      code: "public interface Refundable {\n    void refund(Money amount);\n}",
    },
    {
      title: "A class can implement many interfaces",
      text: "`CardPayment` can be `Refundable`, `Auditable` and `Comparable<CardPayment>` at once. Interfaces describe independent capabilities you can combine freely.",
      nodes: [n("r", "interface", "Refundable", 200, 80), n("au", "interface", "Auditable", 480, 80), n("cm", "interface", "Comparable", 760, 80), n("cp", "class", "CardPayment", 480, 300, { tone: "accent" })],
      edges: [e("cp", "r", { dashed: true }), e("cp", "au", { dashed: true }), e("cp", "cm", { dashed: true })],
      code: "class CardPayment implements Refundable, Auditable, Comparable<CardPayment> { ... }",
    },
    {
      title: "Abstract class: shared code + blanks to fill",
      text: "Every report job does **fetch → transform → export** in the same order with the same logging. `ReportJob` implements `run()` once and leaves `fetch()` abstract for subclasses — the **template method** pattern.",
      nodes: [n("ab", "class", "abstract ReportJob", 480, 90, { tone: "violet", rows: ["final run(): fetch→transform→export", "abstract fetch()", "transform(), export()"], w: 300 }), n("s", "class", "SalesReport", 260, 310, { rows: ["fetch(): sales data"], w: 190 }), n("iv", "class", "InventoryReport", 720, 310, { rows: ["fetch(): stock data"], w: 200 })],
      edges: [e("s", "ab", { label: "extends" }), e("iv", "ab", { label: "extends" })],
      code: "abstract class ReportJob {\n    public final void run() {           // fixed algorithm\n        var rows = fetch();\n        var csv = transform(rows);\n        export(csv);\n    }\n    protected abstract List<Row> fetch();            // subclasses fill this in\n    protected String transform(List<Row> rows) { ... }\n    protected void export(String csv) { ... }\n}",
    },
    {
      title: "Key differences",
      text: "Interfaces: no instance fields, many per class, define *what*. Abstract classes: fields, constructors, `protected` helpers, one per class, share *how*. Neither can be created with `new`.",
      nodes: [n("i", "interface", "Interface", 260, 200, { tone: "accent", rows: ["constants only (no state)", "implement many", "default methods (Java 8+)", "“can do”"], w: 240 }), n("a", "class", "Abstract class", 720, 200, { tone: "violet", rows: ["fields + constructors", "extend only one", "protected helpers", "“is a” + shared code"], w: 240 })],
    },
    {
      title: "Default methods: evolving interfaces safely",
      text: "Adding a new abstract method to an interface breaks every implementer. A `default` method provides a body, so existing classes keep compiling — that's how Java added `List.forEach` and `Map.getOrDefault`.",
      nodes: [n("i", "interface", "Notifier", 480, 90, { tone: "accent", rows: ["send(Message)", "default sendAll(List<Message>)"], w: 280 }), n("a", "class", "SmsNotifier", 260, 300, { tone: "ok", sub: "still compiles" }), n("b", "class", "EmailNotifier", 720, 300, { tone: "ok", sub: "still compiles" })],
      edges: [e("a", "i", { dashed: true }), e("b", "i", { dashed: true })],
      code: "interface Notifier {\n    void send(Message m);\n    default void sendAll(List<Message> ms) { ms.forEach(this::send); }\n}",
    },
    {
      title: "Use both together",
      text: "A common design: an **interface** as the public contract, an **abstract base class** with shared plumbing, and concrete classes. Callers depend only on the interface.",
      nodes: [n("i", "interface", "PaymentGateway", 480, 60, { tone: "accent" }), n("ab", "class", "AbstractHttpGateway", 480, 200, { tone: "violet", rows: ["retries, logging, timeouts"], w: 240 }), n("rz", "class", "RazorpayGateway", 260, 340), n("st", "class", "StripeGateway", 700, 340)],
      edges: [e("ab", "i", { dashed: true, label: "implements" }), e("rz", "ab", { label: "extends" }), e("st", "ab", { label: "extends" })],
    },
  ],
  examples: [
    { title: "Java collections", text: "`List` is an interface; `AbstractList` is an abstract class with shared code; `ArrayList` extends `AbstractList` and implements `List`. You declare variables as `List<T>`." },
    { title: "Spring MVC", text: "`HandlerInterceptor` is an interface with default methods, so you only override the hooks you need (`preHandle`)." },
    { title: "Parking spot assignment", text: "`interface SpotAssignmentStrategy { Optional<Spot> find(Vehicle v); }` with `NearestFirst` and `LowestFloorFirst` implementations — no shared state needed, so an interface is right." },
    { title: "Message handlers", text: "`abstract class KafkaHandler<T>` deserialises, validates, logs and acks; subclasses implement only `handle(T event)`.", code: "abstract class KafkaHandler<T> {\n    public final void onMessage(byte[] raw) {\n        T event = deserialize(raw);\n        validate(event);\n        handle(event);\n    }\n    protected abstract void handle(T event);\n}" },
  ],
  recap: [
    "Interface = contract of capabilities; a class can implement many.",
    "Abstract class = partial implementation with state; a class extends only one.",
    "Template method: abstract class fixes the algorithm, subclasses fill in steps.",
    "Default methods let interfaces grow without breaking implementers.",
    "Common combo: interface for callers + abstract base for shared plumbing.",
  ],
  mistakes: [
    "Using an abstract class just to group constants or for a single capability.",
    "Putting state or heavy logic into default methods.",
    "Depending on the abstract base class in callers instead of the interface.",
  ],
  interview:
    "\"Callers depend on a PaymentGateway interface. Since every HTTP-based gateway needs the same retry, timeout and logging code, I'd add an AbstractHttpGateway that implements the interface and leaves the provider-specific request building abstract. Unrelated capabilities like Refundable stay as separate small interfaces.\"",
  sources: [{ title: "Abstract Methods and Classes — Oracle Java Tutorials", url: "https://docs.oracle.com/javase/tutorial/java/IandI/abstract.html", note: "Includes 'which should you use?' guidance." }, { title: "What Is an Interface? — Oracle Java Tutorials", url: "https://docs.oracle.com/javase/tutorial/java/concepts/", note: "Interfaces as contracts." }],
};

export const LLD_OOP_2 = [LLD_POLYMORPHISM, LLD_COMPOSITION, LLD_RELATIONSHIPS, LLD_INTERFACES_ABSTRACT];
