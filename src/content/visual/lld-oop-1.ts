import type { VisualLessonDef } from "../schema.ts";
import { e, f, n } from "./helpers.ts";

const ORACLE_CONCEPTS = { title: "Object-Oriented Programming Concepts — Oracle Java Tutorials", url: "https://docs.oracle.com/javase/tutorial/java/concepts/", note: "Objects, classes, inheritance, interfaces." };
const DEV_JAVA_OOP = { title: "Object-Oriented Programming Concepts — dev.java", url: "https://dev.java/learn/oop/", note: "State, behaviour and encapsulation with a Bicycle example." };

/* ───────────── Classes and objects ───────────── */

export const LLD_CLASSES_OBJECTS: VisualLessonDef = {
  id: "lld-oop-classes-objects",
  hook: "The two words every LLD answer is built from.",
  intro: {
    what: "A **class** is a blueprint that describes what something *has* (its data, called **fields**) and what it *can do* (its **methods**). An **object** is one real thing built from that blueprint, with its own values. `Car` is a class; *your* red Swift with number KA-01-1234 is an object.",
    problem: "A parking app deals with thousands of cars, each with a number plate, colour and entry time. Without classes you'd juggle loose variables — `car1Plate`, `car1Colour`, `car2Plate`… — and copy the same logic everywhere. Classes bundle related data and the code that works on it into one unit you can create as many times as you need.",
    analogy: "A cookie cutter and cookies. The cutter (class) defines the shape once; every cookie (object) has that shape, but each can have different toppings (field values). Breaking one cookie doesn't affect the others.",
    useCases: [
      "Every LLD problem starts by finding the classes: Parking lot → `ParkingLot`, `Floor`, `Spot`, `Vehicle`, `Ticket`.",
      "Spring Boot: `@Service`, `@Entity`, DTO classes are all classes; Spring creates objects (beans) from them.",
      "Java's own library: `String`, `ArrayList`, `HashMap` are classes you create objects from.",
    ],
    terms: [
      { term: "Class", meaning: "The blueprint: declares fields and methods." },
      { term: "Object / instance", meaning: "One concrete thing created from a class with `new`." },
      { term: "Field (state)", meaning: "A variable belonging to an object, like `plateNumber`." },
      { term: "Method (behaviour)", meaning: "A function belonging to the class, like `park()`." },
      { term: "Constructor", meaning: "Special method that runs when an object is created, to set initial values." },
      { term: "Reference", meaning: "A variable that points to an object in memory (`Car c = new Car(…)`)." },
    ],
  },
  scenes: [
    {
      title: "A class is the blueprint",
      text: "The `Car` class declares that every car has a **plate**, a **colour** and a **speed**, and can **accelerate()** and **brake()**. Nothing exists in memory yet — it's just a description.",
      nodes: [n("cls", "class", "class Car", 480, 200, { tone: "accent", rows: ["- plate: String", "- colour: String", "- speed: int", "+ accelerate(int)", "+ brake()"], w: 220 })],
      code: "class Car {\n    private final String plate;\n    private final String colour;\n    private int speed;\n\n    Car(String plate, String colour) {   // constructor\n        this.plate = plate;\n        this.colour = colour;\n    }\n    void accelerate(int by) { speed += by; }\n    void brake() { speed = 0; }\n}",
    },
    {
      title: "Objects are real instances",
      text: "`new Car(\"KA-01-1234\", \"red\")` creates an **object** in memory. Call `new` again and you get a separate object with its own values. Same blueprint, independent state.",
      nodes: [n("cls", "class", "class Car", 200, 200, { tone: "accent", rows: ["plate, colour, speed"], w: 190 }), n("o1", "object", "swift : Car", 680, 90, { tone: "ok", rows: ["plate = KA-01-1234", "colour = red", "speed = 0"], w: 210 }), n("o2", "object", "city : Car", 680, 300, { tone: "ok", rows: ["plate = MH-12-9876", "colour = white", "speed = 40"], w: 210 })],
      edges: [e("cls", "o1", { dashed: true, label: "new" }), e("cls", "o2", { dashed: true, label: "new" })],
      code: "Car swift = new Car(\"KA-01-1234\", \"red\");\nCar city  = new Car(\"MH-12-9876\", \"white\");\ncity.accelerate(40);   // only city's speed changes",
    },
    {
      title: "Methods act on that object's own data",
      text: "Calling `swift.accelerate(30)` changes **swift's** speed only. Inside the method, `this` means \"the object the method was called on\".",
      nodes: [n("caller", "user", "Your code", 160, 200), n("o1", "object", "swift : Car", 620, 110, { tone: "accent", rows: ["speed = 0 → 30"], w: 190 }), n("o2", "object", "city : Car", 620, 300, { tone: "dim", rows: ["speed = 40 (unchanged)"], w: 210 })],
      edges: [e("caller", "o1")],
      flows: [f("caller o1", "accelerate(30)", { dur: 1.6 })],
      code: "swift.accelerate(30);\n// inside: this.speed += 30  →  this == swift",
    },
    {
      title: "Variables hold references, not objects",
      text: "`Car a = swift;` doesn't copy the car — both variables now point to the **same object**. Change it through `a` and `swift` sees it too. This is the #1 source of surprising bugs for beginners.",
      nodes: [n("v1", "box", "variable swift", 180, 110), n("v2", "box", "variable a", 180, 300), n("o1", "object", "Car object", 640, 200, { tone: "warn", rows: ["speed = 90"], w: 170 })],
      edges: [e("v1", "o1", { label: "points to" }), e("v2", "o1", { label: "points to" })],
      code: "Car a = swift;      // same object, two names\na.accelerate(60);\nSystem.out.println(swift.speed()); // 90!",
    },
    {
      title: "Static: belongs to the class, not to any object",
      text: "A `static` field is shared by all objects (like a counter of cars created). Instance fields belong to each object. Use static for constants and utilities, not for per-object state.",
      nodes: [n("cls", "class", "class Car", 480, 70, { tone: "violet", rows: ["static int created = 2"], w: 220 }), n("o1", "object", "swift", 260, 290, { rows: ["speed = 30"], w: 150 }), n("o2", "object", "city", 700, 290, { rows: ["speed = 40"], w: 150 })],
      edges: [e("o1", "cls", { dashed: true, label: "shares" }), e("o2", "cls", { dashed: true, label: "shares" })],
      code: "class Car {\n    static int created = 0;        // one copy for the class\n    Car(...) { created++; }\n}",
    },
    {
      title: "In an LLD interview: nouns → classes, verbs → methods",
      text: "Read the problem and underline nouns and verbs. \"A **driver** **parks** a **vehicle** in a **spot** and gets a **ticket**\" → classes `Driver`, `Vehicle`, `Spot`, `Ticket`, `ParkingLot`; methods `park()`, `unpark()`, `issueTicket()`.",
      nodes: [n("pl", "class", "ParkingLot", 200, 110, { tone: "accent", rows: ["+ park(Vehicle): Ticket"], w: 210 }), n("sp", "class", "Spot", 200, 300, { rows: ["- id, size, free"], w: 180 }), n("v", "class", "Vehicle", 560, 110, { rows: ["- plate, type"], w: 170 }), n("t", "class", "Ticket", 560, 300, { rows: ["- spot, entryTime"], w: 180 }), n("d", "class", "Driver", 860, 200, { w: 150 })],
      edges: [e("pl", "sp", { label: "has many" }), e("pl", "t", { label: "issues" }), e("d", "v", { label: "owns" })],
    },
  ],
  examples: [
    { title: "Bank account", text: "Each customer's account is an object of class `Account` with its own balance; `deposit()` and `withdraw()` work on that object's balance only.", code: "Account a = new Account(\"ACC-1\", 5000);\na.withdraw(1200);   // a.balance = 3800" },
    { title: "Swiggy order", text: "`Order` objects hold restaurant, items, status and total. Thousands of orders exist at once, each moving through its own status changes." },
    { title: "Spring Boot service", text: "`@Service class PaymentService` is a class; Spring creates **one object** (a singleton bean) at startup and injects it wherever it's needed." },
    { title: "Java collections", text: "`new ArrayList<>()` creates an object of class `ArrayList`. Two lists are independent unless you assign one reference to another." },
  ],
  recap: [
    "Class = blueprint (fields + methods). Object = an instance with its own field values.",
    "`new` creates objects; the constructor sets their initial state.",
    "Methods operate on the object they're called on (`this`).",
    "Variables hold references — assigning one variable to another shares the same object.",
    "`static` members belong to the class and are shared by all objects.",
  ],
  mistakes: [
    "Using `static` for per-object data (all objects suddenly share one value).",
    "Thinking `a = b` copies an object.",
    "Making 'god classes' that hold everything instead of several focused classes.",
  ],
  interview:
    "\"I'll start by identifying the core entities from the requirements — ParkingLot, Floor, Spot, Vehicle, Ticket — and give each the data it owns and the behaviour that naturally belongs to it. ParkingLot exposes park() and unpark(); Spot knows its size and whether it's free.\"",
  sources: [ORACLE_CONCEPTS, DEV_JAVA_OOP],
};

/* ───────────── Encapsulation ───────────── */

export const LLD_ENCAPSULATION: VisualLessonDef = {
  id: "lld-oop-encapsulation",
  hook: "Protect an object's data so it can never become invalid.",
  intro: {
    what: "**Encapsulation** means an object keeps its data **private** and only lets the outside world change it through its own methods. Those methods can check the rules before changing anything, so the object is always in a valid state.",
    problem: "If `balance` is a public field, any code anywhere can write `account.balance = -50000`. No rule stops it, nothing logs it, and when the bug appears you have to search the whole codebase for who changed it. Encapsulation puts one guard at the door.",
    analogy: "An ATM. You can't open the cash box and take notes yourself; you use the buttons (methods). The machine checks your PIN and balance before giving money, so the cash count is always correct.",
    useCases: [
      "Bank accounts, wallets, inventory counts — values that must never go negative.",
      "Parking spot occupancy, seat booking status — must follow allowed transitions.",
      "Immutable value objects like `Money` or `LocalDate`.",
    ],
    terms: [
      { term: "private", meaning: "Visible only inside the class." },
      { term: "public", meaning: "Visible to everyone." },
      { term: "Invariant", meaning: "A rule that must always be true (balance ≥ 0)." },
      { term: "Getter / setter", meaning: "Methods to read / change a field. Setters are often a smell." },
      { term: "Immutable", meaning: "Cannot change after creation (fields `final`, no setters)." },
      { term: "Defensive copy", meaning: "Returning a copy of internal data so callers can't modify it." },
    ],
  },
  scenes: [
    {
      title: "Public fields: anyone can break the object",
      text: "With a public `balance`, any code can set any value. The account can go negative, and there's no single place to add checks or logging.",
      nodes: [n("a", "service", "Some other code", 180, 200, { tone: "bad" }), n("acc", "object", "account", 640, 200, { tone: "bad", rows: ["public balance = -50000 ✗"], w: 240 })],
      edges: [e("a", "acc", { tone: "bad" })],
      flows: [f("a acc", "balance = -50000", { dur: 1.6, tone: "bad" })],
      code: "class Account {\n    public double balance;          // ✗ anyone can write anything\n}\naccount.balance = -50000;          // compiles, corrupts state",
    },
    {
      title: "Make the data private, expose behaviour",
      text: "Make `balance` **private**. The only ways to change it are `deposit()` and `withdraw()` — methods named after real actions, not `setBalance()`.",
      nodes: [n("a", "service", "Other code", 160, 200), n("acc", "object", "account", 600, 200, { tone: "accent", rows: ["private balance = 5000", "+ deposit(amount)", "+ withdraw(amount)"], w: 240 })],
      edges: [e("a", "acc")],
      flows: [f("a acc", "withdraw(1200)", { dur: 1.6, tone: "ok" })],
      code: "class Account {\n    private long balancePaise;\n\n    public void deposit(long paise) { ... }\n    public void withdraw(long paise) { ... }\n    public long balance() { return balancePaise; }\n}",
    },
    {
      title: "Methods enforce the rules (invariants)",
      text: "`withdraw()` checks the amount is positive and the balance is enough *before* changing anything. A bad request is rejected; the object never enters an invalid state.",
      nodes: [n("a", "service", "Other code", 160, 200), n("acc", "object", "account", 600, 200, { tone: "ok", rows: ["balance = 3800", "rule: balance ≥ 0"], w: 210 })],
      edges: [e("a", "acc")],
      flows: [f("a acc a", "withdraw(9000) → rejected", { dur: 2.2, tone: "bad" })],
      code: "public void withdraw(long paise) {\n    if (paise <= 0) throw new IllegalArgumentException(\"amount must be > 0\");\n    if (paise > balancePaise) throw new InsufficientFundsException();\n    balancePaise -= paise;\n}",
    },
    {
      title: "Don't leak internals: return copies or read-only views",
      text: "If a getter returns your internal `List`, callers can add or remove items behind your back. Return an **unmodifiable view** or a copy.",
      nodes: [n("o", "object", "order", 220, 200, { tone: "accent", rows: ["private items: List<Item>"], w: 230 }), n("c", "service", "Caller", 700, 200)],
      edges: [e("o", "c", { label: "List.copyOf(items)" })],
      flows: [f("c o", "getItems()", { at: 0, dur: 1.2 }), f("o c", "read-only copy", { at: 1.3, dur: 1.2, tone: "ok" })],
      code: "public List<Item> items() {\n    return List.copyOf(items);   // caller can't modify our list\n}",
    },
    {
      title: "Go further: make it immutable",
      text: "For value-like objects (money, dates, coordinates), make all fields `final` and return a **new object** for every change. Immutable objects can't be corrupted and are automatically thread-safe.",
      nodes: [n("m1", "object", "Money(500, INR)", 220, 200, { rows: ["final amount = 500"], w: 210 }), n("m2", "object", "Money(700, INR)", 700, 200, { tone: "ok", rows: ["new object"], w: 190 })],
      edges: [e("m1", "m2", { label: "plus(200)" })],
      code: "public record Money(long paise, Currency currency) {\n    public Money plus(Money other) {\n        return new Money(paise + other.paise, currency);\n    }\n}",
    },
    {
      title: "Encapsulation is about behaviour, not getters and setters",
      text: "A class with private fields plus a public setter for every field isn't really encapsulated — callers can still set nonsense. Ask: *what actions make sense?* `spot.occupy(vehicle)` and `spot.release()`, not `setOccupied(true)`.",
      nodes: [n("bad", "class", "Spot (anaemic)", 230, 200, { tone: "bad", rows: ["setOccupied(boolean)", "setVehicle(Vehicle)"], w: 210 }), n("good", "class", "Spot (encapsulated)", 700, 200, { tone: "ok", rows: ["occupy(Vehicle)", "release()", "isFree()"], w: 210 })],
      code: "public void occupy(Vehicle v) {\n    if (!isFree()) throw new IllegalStateException(\"spot taken\");\n    if (!fits(v)) throw new IllegalArgumentException(\"too big\");\n    this.vehicle = v;\n}",
    },
  ],
  examples: [
    { title: "Wallet (Paytm/PhonePe)", text: "The wallet balance is private. `credit()` and `debit()` validate amounts and record every transaction, so the balance always matches the transaction history." },
    { title: "Movie seat booking", text: "`Seat` exposes `hold(user)`, `book(user)` and `release()`. Each method checks the current status, so a seat can never jump from AVAILABLE straight to BOOKED by someone else.", code: "public void book(User u) {\n    if (status != HELD || !heldBy.equals(u)) throw new IllegalStateException();\n    status = BOOKED;\n}" },
    { title: "Inventory stock", text: "`Product.reserve(qty)` refuses to go below zero; the warehouse can't oversell because nobody can write `stock = stock - 5` directly." },
    { title: "Java's own classes", text: "`String`, `LocalDate` and `BigDecimal` are immutable — every \"change\" returns a new object. That's why you can share them freely between threads." },
  ],
  recap: [
    "Keep fields private; expose meaningful behaviour (methods) instead.",
    "Methods validate input and protect invariants, so objects are always valid.",
    "Don't leak mutable internals — return copies or unmodifiable views.",
    "Prefer immutability for value objects (records, final fields).",
    "A setter for every field is not encapsulation.",
  ],
  mistakes: [
    "Generating getters and setters for everything by habit.",
    "Returning internal collections directly.",
    "Validating in the controller/UI instead of inside the object that owns the rule.",
  ],
  interview:
    "\"Spot keeps its state private and exposes occupy() and release(), which check that the spot is free and the vehicle fits. Ticket and Money are immutable records. No class exposes setters for fields that have business rules.\"",
  sources: [DEV_JAVA_OOP, ORACLE_CONCEPTS],
};

/* ───────────── Abstraction ───────────── */

export const LLD_ABSTRACTION: VisualLessonDef = {
  id: "lld-oop-abstraction",
  hook: "Show what something does, hide how it does it.",
  intro: {
    what: "**Abstraction** means exposing only the essential operations of something and hiding the complicated details behind them. Callers work with a simple idea — \"send a notification\", \"charge a payment\" — without knowing or caring how it's done.",
    problem: "Your checkout code talks directly to Razorpay's API: building signatures, HTTP calls, retry logic, error codes. Then the business adds Stripe for international users. Now every place that charges money must change, and checkout logic is tangled with payment-gateway details. Abstraction lets checkout say just `payments.charge(order)`.",
    analogy: "Driving a car. You use the steering wheel, accelerator and brake. You don't need to know about fuel injection or ABS controllers — and you can drive a petrol car or an electric one the same way.",
    useCases: [
      "Payment gateways, SMS providers, storage (S3 vs local disk) behind one interface.",
      "Spring's `JpaRepository` — you call `save()`/`findById()` without writing SQL.",
      "JDBC, SLF4J logging, `java.util.List` — all abstractions over many implementations.",
    ],
    terms: [
      { term: "Abstraction", meaning: "A simplified view exposing what something does, hiding how." },
      { term: "Interface", meaning: "Java's way to declare operations without implementation." },
      { term: "Implementation", meaning: "A concrete class that does the actual work." },
      { term: "Coupling", meaning: "How much one piece of code depends on another's details." },
      { term: "Leaky abstraction", meaning: "When hidden details still force callers to know about them." },
    ],
  },
  scenes: [
    {
      title: "Without abstraction: checkout knows every detail",
      text: "Checkout builds Razorpay requests, signs them, handles their error codes. It's coupled to one provider and full of code that has nothing to do with checkout.",
      nodes: [n("co", "class", "CheckoutService", 260, 200, { tone: "bad", rows: ["buildRazorpayRequest()", "signHmac()", "parseRazorpayError()", "retryRazorpay()"], w: 230 }), n("rz", "service", "Razorpay API", 740, 200)],
      edges: [e("co", "rz", { tone: "bad" })],
      code: "class CheckoutService {\n    void checkout(Order o) {\n        var req = new RazorpayOrderRequest(o.total(), \"INR\", sign(...));\n        var res = razorpayHttp.post(\"/v1/orders\", req);\n        if (res.code() == \"BAD_REQUEST_ERROR\") { ... }\n    }\n}",
    },
    {
      title: "Define what you need: an abstraction",
      text: "Describe the operation in business terms: a `PaymentGateway` can `charge(amount, method)` and `refund(paymentId)`. No provider names, no HTTP.",
      nodes: [n("pg", "interface", "interface PaymentGateway", 480, 200, { tone: "accent", rows: ["charge(Money, PaymentMethod): PaymentResult", "refund(String paymentId)"], w: 330 })],
      code: "public interface PaymentGateway {\n    PaymentResult charge(Money amount, PaymentMethod method);\n    void refund(String paymentId);\n}",
    },
    {
      title: "Hide the details in implementations",
      text: "`RazorpayGateway` and `StripeGateway` each implement the interface. All the provider-specific code — signing, endpoints, error mapping — lives inside them.",
      nodes: [n("pg", "interface", "PaymentGateway", 480, 70, { tone: "accent" }), n("rz", "class", "RazorpayGateway", 240, 290, { rows: ["HMAC signing", "Razorpay error codes"], w: 210 }), n("st", "class", "StripeGateway", 720, 290, { rows: ["PaymentIntents API", "Stripe error codes"], w: 210 })],
      edges: [e("rz", "pg", { dashed: true, label: "implements" }), e("st", "pg", { dashed: true, label: "implements" })],
      code: "class RazorpayGateway implements PaymentGateway {\n    public PaymentResult charge(Money amount, PaymentMethod m) {\n        // all Razorpay-specific code lives here\n    }\n}",
    },
    {
      title: "Callers depend only on the abstraction",
      text: "Checkout now holds a `PaymentGateway` and calls `charge()`. It reads like the business process. Swapping providers doesn't touch checkout at all.",
      nodes: [n("co", "class", "CheckoutService", 200, 200, { tone: "ok", rows: ["gateway.charge(total, card)"], w: 230 }), n("pg", "interface", "PaymentGateway", 560, 200, { tone: "accent" }), n("rz", "class", "RazorpayGateway", 850, 110), n("st", "class", "StripeGateway", 850, 290)],
      edges: [e("co", "pg"), e("rz", "pg", { dashed: true }), e("st", "pg", { dashed: true })],
      flows: [f("co pg rz", "charge(₹1,999)", { dur: 2.2 })],
      code: "class CheckoutService {\n    private final PaymentGateway gateway;   // the abstraction\n    CheckoutService(PaymentGateway gateway) { this.gateway = gateway; }\n\n    void checkout(Order o) { gateway.charge(o.total(), o.paymentMethod()); }\n}",
    },
    {
      title: "Abstraction vs encapsulation",
      text: "**Abstraction** decides *what* to show (a small set of meaningful operations). **Encapsulation** *protects* the data behind those operations. They work together: a clean interface, with private state behind it.",
      nodes: [n("ab", "box", "Abstraction", 260, 200, { tone: "accent", rows: ["what callers see", "charge(), refund()"], w: 200 }), n("en", "box", "Encapsulation", 700, 200, { tone: "violet", rows: ["how data is protected", "private fields + checks"], w: 220 })],
    },
    {
      title: "Keep abstractions honest",
      text: "A good abstraction speaks the caller's language and doesn't leak details. If callers must catch `RazorpayException` or pass Stripe-specific flags, the abstraction is leaking — translate those into your own types.",
      nodes: [n("bad", "interface", "Leaky", 250, 200, { tone: "bad", rows: ["charge(..., razorpayKeyId)", "throws RazorpayException"], w: 250 }), n("good", "interface", "Clean", 720, 200, { tone: "ok", rows: ["charge(Money, PaymentMethod)", "throws PaymentDeclinedException"], w: 260 })],
    },
  ],
  examples: [
    { title: "Spring Data repositories", text: "You write `interface UserRepository extends JpaRepository<User, Long>` and call `findById()`. Hibernate generates SQL for MySQL or PostgreSQL — your service code doesn't change." },
    { title: "File storage", text: "`interface FileStorage { String put(byte[] data); byte[] get(String key); }` with `S3Storage` in production and `LocalDiskStorage` in tests." },
    { title: "Notifications", text: "`interface Notifier { void send(User u, Message m); }` implemented by `SmsNotifier`, `EmailNotifier`, `PushNotifier`. The order service just calls `notifier.send(...)`." },
    { title: "Java collections", text: "Code written against `List<T>` works with `ArrayList`, `LinkedList` or `List.of(...)`. That's abstraction in the standard library." },
  ],
  recap: [
    "Abstraction exposes what an object does and hides how.",
    "In Java it's usually an interface (or abstract class) named in business terms.",
    "Callers depend on the abstraction, so implementations can change freely.",
    "Abstraction chooses what to expose; encapsulation protects what's behind it.",
    "Avoid leaky abstractions: translate provider-specific errors and options.",
  ],
  mistakes: [
    "Creating an interface for every class 'just in case' — add one when there are real alternatives or a boundary.",
    "Interfaces that mirror one vendor's API exactly.",
    "Exposing implementation exceptions through the abstraction.",
  ],
  interview:
    "\"Checkout depends on a PaymentGateway interface with charge and refund, expressed in our own Money and PaymentResult types. Razorpay and Stripe adapters implement it and map provider errors to our exceptions, so we can add a provider without touching checkout.\"",
  sources: [{ title: "Interfaces and Inheritance — Oracle Java Tutorials", url: "https://docs.oracle.com/javase/tutorial/java/IandI", note: "Interfaces as contracts between a class and the outside world." }, ORACLE_CONCEPTS],
};

/* ───────────── Inheritance ───────────── */

export const LLD_INHERITANCE: VisualLessonDef = {
  id: "lld-oop-inheritance",
  hook: "Reuse a parent's code — when the child truly is a kind of the parent.",
  intro: {
    what: "**Inheritance** lets a class (the **child** or subclass) take the fields and methods of another class (the **parent** or superclass) using `extends`, then add or change behaviour. It models an **is-a** relationship: a `Car` *is a* `Vehicle`.",
    problem: "Car, Bike and Truck all have a plate number, an owner and an entry time, and all calculate a parking fee in mostly the same way. Writing those fields and methods three times means three places to fix every bug. Inheritance lets you write the shared part once in `Vehicle`.",
    analogy: "A family recipe passed down. The child gets the full recipe from the parent and can add their own twist (extra spice) or replace one step — without rewriting the whole recipe.",
    useCases: [
      "Vehicle types in parking lots, account types in banking (Savings, Current).",
      "Java's own hierarchy: every class extends `Object`; `ArrayList` extends `AbstractList`.",
      "Spring: custom exceptions extend `RuntimeException`.",
    ],
    terms: [
      { term: "Superclass / parent", meaning: "The class being inherited from." },
      { term: "Subclass / child", meaning: "The class that `extends` the parent." },
      { term: "is-a", meaning: "The test for inheritance: “a Car is a Vehicle” must be true." },
      { term: "Override", meaning: "A child replacing a parent's method with its own version (`@Override`)." },
      { term: "super", meaning: "Keyword to call the parent's constructor or method." },
      { term: "protected", meaning: "Visible to the class, its subclasses and the same package." },
    ],
  },
  scenes: [
    {
      title: "The shared parts go in the parent",
      text: "`Vehicle` holds what every vehicle has — plate, entry time — and the common behaviour, like computing how long it's been parked.",
      nodes: [n("v", "class", "abstract class Vehicle", 480, 200, { tone: "accent", rows: ["# plate: String", "# entryTime: Instant", "+ parkedMinutes(): long", "+ fee(): Money"], w: 260 })],
      code: "abstract class Vehicle {\n    protected final String plate;\n    protected final Instant entryTime = Instant.now();\n\n    Vehicle(String plate) { this.plate = plate; }\n    long parkedMinutes() { return Duration.between(entryTime, Instant.now()).toMinutes(); }\n    abstract Money hourlyRate();\n    Money fee() { return hourlyRate().times(Math.max(1, (parkedMinutes() + 59) / 60)); }\n}",
    },
    {
      title: "Children extend and inherit everything",
      text: "`Car`, `Bike` and `Truck` **extend** `Vehicle`. They get `plate`, `entryTime`, `parkedMinutes()` and `fee()` for free, and only define what's different — their hourly rate.",
      nodes: [n("v", "class", "Vehicle", 480, 70, { tone: "accent" }), n("c", "class", "Car", 200, 290, { rows: ["rate ₹40/h"], w: 150 }), n("b", "class", "Bike", 480, 290, { rows: ["rate ₹20/h"], w: 150 }), n("t", "class", "Truck", 760, 290, { rows: ["rate ₹100/h"], w: 150 })],
      edges: [e("c", "v", { label: "extends" }), e("b", "v", { label: "extends" }), e("t", "v", { label: "extends" })],
      code: "class Car extends Vehicle {\n    Car(String plate) { super(plate); }   // call parent constructor\n    @Override Money hourlyRate() { return Money.inr(40); }\n}",
    },
    {
      title: "Overriding: change one behaviour",
      text: "A child can **override** a parent method. Electric cars might get the first hour free: `ElectricCar` overrides `fee()` and reuses the parent's logic with `super.fee()`.",
      nodes: [n("c", "class", "Car", 300, 100, { rows: ["fee(): rate × hours"], w: 190 }), n("ec", "class", "ElectricCar", 300, 300, { tone: "violet", rows: ["@Override fee()", "first hour free"], w: 190 }), n("call", "user", "Caller", 760, 200)],
      edges: [e("ec", "c", { label: "extends" }), e("call", "ec")],
      flows: [f("call ec", "fee()", { dur: 1.4 }), f("ec call", "₹40 (not ₹80)", { dur: 1.4, tone: "ok" })],
      code: "class ElectricCar extends Car {\n    @Override Money fee() {\n        Money normal = super.fee();\n        return normal.minus(hourlyRate()).atLeastZero();   // first hour free\n    }\n}",
    },
    {
      title: "A parent reference can hold any child",
      text: "Because a Car *is a* Vehicle, a `Vehicle` variable can point to a Car, Bike or Truck. Code like the exit gate works with `Vehicle` and handles all types the same way.",
      nodes: [n("gate", "class", "ExitGate", 200, 200, { tone: "accent", rows: ["collect(Vehicle v)"], w: 200 }), n("c", "object", "Car", 700, 80), n("b", "object", "Bike", 700, 200), n("t", "object", "Truck", 700, 320)],
      edges: [e("gate", "c", { dashed: true }), e("gate", "b", { dashed: true }), e("gate", "t", { dashed: true })],
      flows: [f("gate c", "fee()", { at: 0, dur: 1.1 }), f("gate b", "fee()", { at: 0.5, dur: 1.1 }), f("gate t", "fee()", { at: 1, dur: 1.1 })],
      code: "List<Vehicle> parked = List.of(new Car(\"KA01\"), new Bike(\"KA02\"), new Truck(\"KA03\"));\nfor (Vehicle v : parked) System.out.println(v.fee());",
    },
    {
      title: "The is-a test — and when it fails",
      text: "Only inherit when the child really **is a** parent in every situation. A `Square` extending `Rectangle` breaks if code sets width and height separately. A `Stack` extending `ArrayList` exposes `add(index)` — not a stack operation. When in doubt, prefer composition.",
      nodes: [n("ok", "box", "Good", 260, 200, { tone: "ok", rows: ["Car is a Vehicle ✓", "SavingsAccount is an Account ✓"], w: 260 }), n("bad", "box", "Bad", 720, 200, { tone: "bad", rows: ["Stack extends ArrayList ✗", "Engine extends Car ✗"], w: 250 })],
    },
    {
      title: "Keep hierarchies shallow",
      text: "Deep chains (`A → B → C → D → E`) are hard to follow — a change in `B` silently affects everything below. Aim for 1–2 levels; Java allows only **one** parent class anyway, but any number of interfaces.",
      nodes: [n("a", "class", "Vehicle", 160, 200), n("b", "class", "Car", 380, 200), n("c", "class", "SedanCar", 600, 200, { tone: "warn" }), n("d", "class", "LuxurySedan…", 820, 200, { tone: "bad" })],
      edges: [e("b", "a"), e("c", "b"), e("d", "c")],
    },
  ],
  examples: [
    { title: "Bank accounts", text: "`SavingsAccount` and `CurrentAccount` extend `Account`. Both inherit deposit/withdraw; Savings overrides `monthEnd()` to add interest, Current overrides `withdraw()` to allow an overdraft." },
    { title: "Custom exceptions", text: "`class InsufficientFundsException extends RuntimeException` — a true is-a relationship, and the classic everyday use of inheritance in Spring apps.", code: "public class InsufficientFundsException extends RuntimeException {\n    public InsufficientFundsException(String msg) { super(msg); }\n}" },
    { title: "Template for jobs", text: "`abstract class ReportJob` implements the steps `fetch → transform → export`; `SalesReportJob` and `InventoryReportJob` override only `fetch()`." },
    { title: "Where it went wrong", text: "`java.util.Stack extends Vector` is a famous mistake: stacks inherit methods like `insertElementAt` that break stack behaviour. Modern code uses `ArrayDeque` instead." },
  ],
  recap: [
    "Inheritance (`extends`) shares fields and methods from a parent to children.",
    "Use it only for true is-a relationships.",
    "Children override methods to specialise behaviour; `super` reuses the parent's version.",
    "A parent-typed reference can hold any child — the basis for polymorphism.",
    "Prefer shallow hierarchies; when unsure, use composition instead.",
  ],
  mistakes: [
    "Inheriting just to reuse a few methods (use composition).",
    "Deep hierarchies where small parent changes break distant children.",
    "Overriding a method in a way that breaks what the parent promised (violates Liskov substitution).",
  ],
  interview:
    "\"Vehicle is an abstract class holding plate and entry time, with fee() implemented once using an abstract hourlyRate(). Car, Bike and Truck extend it and only supply the rate. I keep the hierarchy one level deep, and spot-size rules live in a separate SpotAssignmentStrategy rather than in the hierarchy.\"",
  sources: [{ title: "What Is Inheritance? — Oracle Java Tutorials", url: "https://docs.oracle.com/javase/tutorial/java/concepts/", note: "Superclasses, subclasses and extends." }, { title: "Interfaces and Inheritance — Oracle Java Tutorials", url: "https://docs.oracle.com/javase/tutorial/java/IandI", note: "Overriding, super, and Object as the root." }],
};

export const LLD_OOP_1 = [LLD_CLASSES_OBJECTS, LLD_ENCAPSULATION, LLD_ABSTRACTION, LLD_INHERITANCE];
