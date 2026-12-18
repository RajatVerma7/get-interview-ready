import type { VisualLessonDef } from "../schema.ts";
import { e, f, n } from "./helpers.ts";

/* ───────────── SOLID ───────────── */

export const LLD_SOLID: VisualLessonDef = {
  id: "lld-oop-solid",
  hook: "Five rules that keep code easy to change.",
  intro: {
    what: "**SOLID** is five design principles for classes, popularised by Robert C. Martin: **S**ingle responsibility, **O**pen/closed, **L**iskov substitution, **I**nterface segregation, **D**ependency inversion. Together they make code where each change touches few places and new features are added rather than hacked in.",
    problem: "An `OrderService` that validates, calculates tax, saves to MySQL, sends emails and generates PDFs works fine — until tax rules change and you accidentally break emails, or until you need to test it and must start a database and mail server. SOLID breaks such code into pieces that change for different reasons, can be swapped, and can be tested alone.",
    analogy: "A well-organised kitchen. Each cook has one station (S). New dishes come with new recipes, not by rebuilding the stove (O). Any trained cook can cover any station of their type (L). Each cook gets only the tools they need (I). The head chef asks for \"a cook\" — not for Ravi specifically (D).",
    useCases: [
      "Spring Boot apps: services depend on interfaces, injected by Spring (DIP).",
      "Payment, pricing and notification rules added as new classes (OCP).",
      "Almost every LLD interview: interviewers check whether your classes follow these.",
    ],
    terms: [
      { term: "SRP", meaning: "A class should have one reason to change (one responsibility / one stakeholder)." },
      { term: "OCP", meaning: "Open for extension, closed for modification: add behaviour without editing existing code." },
      { term: "LSP", meaning: "Subtypes must be usable wherever the parent is expected, without surprises." },
      { term: "ISP", meaning: "Many small, focused interfaces beat one fat interface." },
      { term: "DIP", meaning: "High-level code depends on abstractions, not on concrete low-level classes." },
      { term: "Coupling / cohesion", meaning: "How tied classes are to each other (keep low) / how focused a class is (keep high)." },
    ],
  },
  scenes: [
    {
      title: "S — Single responsibility",
      text: "This `OrderService` changes when tax rules change, when the database changes, when email templates change… Split it so each class has **one reason to change**: `TaxCalculator`, `OrderRepository`, `OrderNotifier`, with `OrderService` coordinating.",
      nodes: [n("god", "class", "OrderService (before)", 230, 200, { tone: "bad", rows: ["validate()", "calculateTax()", "saveToMySQL()", "sendEmail()", "generatePdf()"], w: 230 }), n("os", "class", "OrderService", 640, 70, { tone: "ok", sub: "coordinates" }), n("tc", "class", "TaxCalculator", 560, 200), n("or", "interface", "OrderRepository", 800, 200), n("on", "class", "OrderNotifier", 680, 330)],
      edges: [e("os", "tc"), e("os", "or"), e("os", "on")],
    },
    {
      title: "O — Open for extension, closed for modification",
      text: "Adding a new shipping option shouldn't mean editing a `switch` in `ShippingService`. Make `ShippingRate` an interface; each option is a new class. Existing, tested code stays untouched.",
      nodes: [n("s", "class", "ShippingService", 200, 200, { rows: ["rate.cost(order)"], w: 190 }), n("i", "interface", "ShippingRate", 520, 200, { tone: "accent" }), n("a", "class", "Standard", 830, 80), n("b", "class", "Express", 830, 200), n("c", "class", "SameDay (new)", 830, 320, { tone: "ok" })],
      edges: [e("s", "i"), e("a", "i", { dashed: true }), e("b", "i", { dashed: true }), e("c", "i", { dashed: true, tone: "ok" })],
      code: "interface ShippingRate { Money cost(Order o); }\nclass SameDay implements ShippingRate { ... }   // new feature = new class",
    },
    {
      title: "L — Liskov substitution",
      text: "Any subclass must work where its parent is expected. If `ReadOnlyAccount extends Account` throws on `withdraw()`, code written for `Account` suddenly breaks. Fix the model: separate `Withdrawable` from read-only accounts instead of throwing.",
      nodes: [n("acc", "class", "Account", 480, 70, { rows: ["withdraw(amount)"], w: 180 }), n("sa", "class", "SavingsAccount", 230, 300, { tone: "ok", sub: "withdraw works ✓" }), n("ro", "class", "FixedDeposit", 730, 300, { tone: "bad", sub: "withdraw throws ✗" })],
      edges: [e("sa", "acc"), e("ro", "acc", { tone: "bad" })],
      code: "void payBill(Account a) { a.withdraw(500); }   // must work for EVERY Account\npayBill(new FixedDeposit());                   // 💥 UnsupportedOperationException",
    },
    {
      title: "I — Interface segregation",
      text: "A fat `Worker` interface with `work()`, `eat()`, `attendMeeting()` forces a `RobotWorker` to implement `eat()`. Split into small role interfaces; classes implement only what they actually do.",
      nodes: [n("fat", "interface", "Worker (fat)", 230, 200, { tone: "bad", rows: ["work()", "eat()", "attendMeeting()"], w: 190 }), n("w", "interface", "Workable", 620, 80), n("e1", "interface", "Feedable", 620, 200), n("m", "interface", "MeetingAttendee", 620, 320), n("r", "class", "Robot", 870, 80, { tone: "ok", w: 150 })],
      edges: [e("r", "w", { dashed: true })],
    },
    {
      title: "D — Dependency inversion",
      text: "`OrderService` (high-level policy) shouldn't create `MySqlOrderDao` (low-level detail) with `new`. Both depend on an abstraction, `OrderRepository`, and the concrete class is **injected**. Swap MySQL for PostgreSQL or a fake in tests without touching the service.",
      nodes: [n("os", "class", "OrderService", 200, 200, { tone: "accent", sub: "high-level" }), n("i", "interface", "OrderRepository", 520, 200, { tone: "accent" }), n("my", "class", "JpaOrderRepository", 840, 110), n("fk", "class", "InMemoryRepository", 840, 290, { sub: "tests" })],
      edges: [e("os", "i"), e("my", "i", { dashed: true }), e("fk", "i", { dashed: true })],
      code: "@Service\nclass OrderService {\n    private final OrderRepository repo;          // abstraction\n    OrderService(OrderRepository repo) { this.repo = repo; }   // injected\n}",
    },
    {
      title: "Use them as guides, not laws",
      text: "SOLID is about making **likely changes** cheap. Don't create ten interfaces for a 50-line feature. Apply a principle when you feel the pain it solves: a class changing for many reasons, a growing switch, a test that needs a real database.",
      nodes: [n("pain", "box", "Pain you feel", 260, 200, { tone: "warn", rows: ["class changes for many reasons", "growing if/switch on type", "subclass breaks callers", "fat interface", "can't test without DB"], w: 260 }), n("fix", "box", "Principle", 720, 200, { tone: "ok", rows: ["→ SRP", "→ OCP", "→ LSP", "→ ISP", "→ DIP"], w: 150 })],
      edges: [e("pain", "fix")],
    },
  ],
  examples: [
    { title: "Parking lot fees (OCP)", text: "`FeeStrategy` interface with `HourlyFee`, `FlatWeekendFee`, `EvDiscountFee`. Introducing night rates is a new class — the exit gate code doesn't change." },
    { title: "Spring Boot (DIP)", text: "Controllers depend on service interfaces; services depend on repository interfaces; Spring wires concrete beans. That's why `@MockBean` makes testing easy." },
    { title: "Notification channels (ISP)", text: "`Sendable` for channels that send, `Trackable` only for channels with delivery receipts. SMS implements both; a simple webhook only `Sendable`." },
    { title: "Report generation (SRP)", text: "`ReportQuery` fetches data, `ReportFormatter` builds CSV/PDF, `ReportMailer` emails it. Changing the PDF layout can't break the query." },
  ],
  recap: [
    "SRP: one reason to change per class.",
    "OCP: add features with new classes behind interfaces, not edits to tested code.",
    "LSP: subclasses must honour the parent's contract.",
    "ISP: small, role-based interfaces.",
    "DIP: depend on abstractions; inject concrete implementations.",
  ],
  mistakes: [
    "Reciting definitions without an example — always show one concrete violation and its fix.",
    "Over-engineering: interfaces with exactly one implementation and no real boundary.",
    "Thinking SRP means 'one method per class'.",
  ],
  interview:
    "\"Fee calculation is behind a FeeStrategy interface so new pricing is a new class (OCP). ParkingLotService coordinates but delegates spot search to a SpotAssignmentStrategy and persistence to a TicketRepository interface (SRP + DIP), so I can test it with in-memory fakes.\"",
  sources: [{ title: "Principles of OOD — Robert C. Martin", url: "http://butunclebob.com/ArticleS.UncleBob.PrinciplesOfOod", note: "The original collection of the SOLID principles." }, { title: "SOLID — Wikipedia", url: "https://en.wikipedia.org/wiki/SOLID", note: "History and short definitions." }],
};

/* ───────────── Object relationships & responsibility assignment ───────────── */

export const LLD_RESPONSIBILITIES: VisualLessonDef = {
  id: "lld-oop-object-relationships",
  hook: "Which class should own this method? A repeatable way to decide.",
  intro: {
    what: "**Responsibility assignment** is deciding which class should *know* each piece of information and *do* each piece of work. The **GRASP** principles (by Craig Larman) give simple rules: give work to the class that has the data (**Information Expert**), let a class create what it contains (**Creator**), route requests through a **Controller**, and keep **coupling low** and **cohesion high**.",
    problem: "In LLD interviews many candidates draw good classes but then put all methods in one `Manager` or `Service` class that pulls data out of every other object. The result is anaemic objects plus one giant class — hard to change and a red flag for interviewers. You need a way to decide where each method belongs.",
    analogy: "A well-run office. Whoever holds the files answers questions about them (expert). The person who opens a case creates its folder (creator). The receptionist routes visitors to the right person but doesn't do their jobs (controller).",
    useCases: [
      "Every LLD problem: who calculates the bill, who finds a free spot, who validates a move?",
      "Refactoring 'god services' in Spring apps into richer domain objects.",
      "Explaining your design choices out loud in interviews.",
    ],
    terms: [
      { term: "Information Expert", meaning: "Assign a responsibility to the class that has the information to fulfil it." },
      { term: "Creator", meaning: "Class B creates A if B contains/aggregates A or closely uses it." },
      { term: "Controller", meaning: "The first object beyond the UI/API that receives a request and coordinates the work." },
      { term: "Low coupling", meaning: "Classes depend on few others, so changes don't ripple." },
      { term: "High cohesion", meaning: "Everything in a class is closely related to its purpose." },
      { term: "Tell, don't ask", meaning: "Tell an object to do something instead of pulling its data out and doing it yourself." },
    ],
  },
  scenes: [
    {
      title: "The anti-pattern: a manager that asks everyone",
      text: "`BillingManager` pulls items out of the order, prices out of each item and discounts out of the customer, then does all the maths itself. Every other class is just data; the manager knows everything and changes for every reason.",
      nodes: [n("m", "class", "BillingManager", 220, 200, { tone: "bad", rows: ["getItems() … getPrice() …", "getQty() … getDiscount() …", "computes everything"], w: 240 }), n("o", "object", "Order", 680, 80), n("i", "object", "LineItem", 680, 200), n("c", "object", "Customer", 680, 320)],
      edges: [e("m", "o", { tone: "bad" }), e("m", "i", { tone: "bad" }), e("m", "c", { tone: "bad" })],
      flows: [f("m o m", "getItems()", { at: 0, dur: 1.4 }), f("m i m", "getPrice()", { at: 0.6, dur: 1.4 }), f("m c m", "getDiscount()", { at: 1.2, dur: 1.4 })],
    },
    {
      title: "Information Expert: give the work to the data owner",
      text: "Who knows a line's price and quantity? `LineItem` → it computes `subtotal()`. Who knows all the lines? `Order` → it computes `total()` by asking each line. Logic now lives next to its data.",
      nodes: [n("o", "class", "Order", 240, 200, { tone: "accent", rows: ["total() = Σ line.subtotal()"], w: 230 }), n("l1", "class", "LineItem", 720, 110, { tone: "ok", rows: ["subtotal() = price × qty"], w: 220 }), n("l2", "class", "LineItem", 720, 290, { tone: "ok", rows: ["subtotal()"], w: 160 })],
      edges: [e("o", "l1"), e("o", "l2")],
      flows: [f("o l1 o", "subtotal()", { at: 0, dur: 1.4, tone: "ok" }), f("o l2 o", "subtotal()", { at: 0.6, dur: 1.4, tone: "ok" })],
      code: "class LineItem {\n    Money subtotal() { return price.times(qty); }\n}\nclass Order {\n    Money total() {\n        return lines.stream().map(LineItem::subtotal).reduce(Money.ZERO, Money::plus);\n    }\n}",
    },
    {
      title: "Creator: who should call `new`?",
      text: "A class should create objects it **contains** or closely uses. `Order` contains `LineItem`s, so `order.addItem(product, qty)` creates the line — callers never build lines themselves.",
      nodes: [n("c", "user", "Checkout", 180, 200), n("o", "class", "Order", 500, 200, { tone: "accent", rows: ["addItem(product, qty)"], w: 200 }), n("l", "object", "new LineItem", 830, 200, { tone: "ok" })],
      edges: [e("c", "o"), e("o", "l", { label: "creates" })],
      flows: [f("c o l", "addItem(shoes, 1)", { dur: 2, tone: "ok" })],
      code: "void addItem(Product p, int qty) {\n    lines.add(new LineItem(p, p.price(), qty));\n}",
    },
    {
      title: "Controller: one entry point that coordinates",
      text: "A request (\"place order\") arrives from the API. A controller-like service receives it, coordinates the domain objects and collaborators, and returns. It **delegates**; it doesn't contain the business rules.",
      nodes: [n("api", "gateway", "REST controller", 120, 200), n("svc", "class", "OrderService", 420, 200, { tone: "accent", sub: "coordinates" }), n("o", "class", "Order", 760, 80, { sub: "rules" }), n("pay", "interface", "PaymentGateway", 760, 200), n("repo", "interface", "OrderRepository", 760, 320)],
      edges: [e("api", "svc"), e("svc", "o"), e("svc", "pay"), e("svc", "repo")],
      flows: [f("api svc", "placeOrder", { at: 0, dur: 1 }), f("svc o", "total()", { at: 1, dur: 1 }), f("svc pay", "charge()", { at: 2, dur: 1 }), f("svc repo", "save()", { at: 3, dur: 1 })],
    },
    {
      title: "Tell, don't ask",
      text: "Instead of `if (spot.getVehicle() == null && spot.getSize() >= v.getSize()) spot.setVehicle(v)`, **tell** the spot: `spot.occupy(v)`. The spot checks its own rules. Callers get simpler, rules stay in one place.",
      nodes: [n("ask", "box", "Asking", 260, 200, { tone: "bad", rows: ["if (spot.getVehicle()==null", " && spot.getSize()>=…)", "  spot.setVehicle(v)"], w: 250 }), n("tell", "box", "Telling", 720, 200, { tone: "ok", rows: ["spot.occupy(v)"], w: 170 })],
    },
    {
      title: "Check with coupling and cohesion",
      text: "After assigning responsibilities, sanity-check: does any class talk to too many others (high coupling)? Does any class do unrelated things (low cohesion)? If so, move methods or introduce a helper class (GRASP calls this a **Pure Fabrication**, e.g. `FeeCalculator`).",
      nodes: [n("a", "class", "ParkingLot", 220, 200, { rows: ["findSpot()", "park()"], w: 170 }), n("b", "class", "FeeCalculator", 520, 90, { tone: "violet", sub: "pure fabrication" }), n("c", "class", "Spot", 520, 310), n("d", "class", "Ticket", 820, 200)],
      edges: [e("a", "c"), e("a", "d"), e("d", "b", { dashed: true })],
    },
  ],
  examples: [
    { title: "Parking lot", text: "`Spot.canFit(vehicle)` (Spot knows its size) · `Floor.findFreeSpot(vehicle)` (Floor knows its spots) · `Ticket.fee(now)` or a `FeeCalculator` (knows the rates) · `ParkingLot.park()` coordinates." },
    { title: "Chess", text: "`Piece.canMove(from, to, board)` — each piece is the expert on its own movement rules. `Game` coordinates turns; `Board` knows what's on each square." },
    { title: "Splitwise", text: "`Expense.splits()` computes who owes what (it knows amount, payer and split type). `BalanceSheet` aggregates balances. `SettleUpService` coordinates payments." },
    { title: "Library", text: "`BookCopy.isAvailable()`, `Member.canBorrow()` (knows its limit and current loans), `Loan.fine(today)` (knows due date). `LibraryService.checkout()` coordinates." },
  ],
  recap: [
    "Information Expert: put behaviour with the data it needs.",
    "Creator: containers create their parts.",
    "Controller/service coordinates; domain objects hold the rules.",
    "Tell, don't ask — avoid pulling data out to make decisions elsewhere.",
    "Check coupling and cohesion; introduce helper classes when no domain class fits.",
  ],
  mistakes: [
    "All logic in `XyzManager`/`XyzService`, with domain classes as bags of getters.",
    "Callers constructing internal parts of other objects.",
    "Controllers containing business rules.",
  ],
  interview:
    "\"I assign behaviour where the data lives: Spot decides whether a vehicle fits, Floor finds a free spot, Ticket knows its entry time, and a FeeCalculator applies the rate card. ParkingLotService just coordinates park and unpark. That keeps each class small and cohesive.\"",
  sources: [{ title: "GRASP (object-oriented design) — Wikipedia", url: "https://en.wikipedia.org/wiki/GRASP_(object-oriented_design)", note: "All nine GRASP principles." }, { title: "Assigning responsibilities — CMU 15-214 slides", url: "https://www.cs.cmu.edu/~charlie/courses/15-214/2014-spring/slides/11c-assigning%20responsibilities.pdf", note: "Worked Information Expert and Creator examples." }],
};

/* ───────────── UML class diagrams ───────────── */

export const LLD_UML_CLASS: VisualLessonDef = {
  id: "lld-oop-uml-class",
  hook: "The picture every LLD interview expects you to draw.",
  intro: {
    what: "A **UML class diagram** is a standard drawing of your classes, their fields and methods, and the relationships between them (inheritance, implements, association, aggregation, composition), with numbers showing how many of each. It's the blueprint of a low-level design.",
    problem: "In an LLD round you have 45 minutes to explain a parking lot or a movie booking system. Talking through code line by line is slow and confusing. A class diagram shows the whole structure at a glance — and if you use the standard symbols correctly, the interviewer reads it instantly.",
    analogy: "An architect's floor plan. It doesn't show every brick, but anyone in the trade can read which rooms exist, how they connect, and their sizes — because everyone uses the same symbols.",
    useCases: [
      "LLD interviews (draw before you code).",
      "Design documents and code reviews.",
      "Explaining an existing codebase to new team members.",
    ],
    terms: [
      { term: "Class box", meaning: "Three parts: name, fields (attributes), methods (operations)." },
      { term: "Visibility", meaning: "`+` public, `-` private, `#` protected, `~` package." },
      { term: "Generalization", meaning: "Inheritance: solid line with a hollow triangle pointing to the parent." },
      { term: "Realization", meaning: "Implements an interface: dashed line with a hollow triangle." },
      { term: "Association / aggregation / composition", meaning: "Plain line / hollow diamond ◇ / filled diamond ◆." },
      { term: "Multiplicity", meaning: "Numbers at line ends: 1, 0..1, *, 1..*." },
    ],
  },
  scenes: [
    {
      title: "The class box",
      text: "Top: class name. Middle: fields with visibility and type (`- plate: String`). Bottom: methods with parameters and return type (`+ park(v: Vehicle): Ticket`). Interfaces are marked «interface»; abstract names are italic.",
      nodes: [n("c", "class", "ParkingLot", 480, 200, { tone: "accent", rows: ["- id: String", "- floors: List<Floor>", "+ park(v: Vehicle): Ticket", "+ unpark(t: Ticket): Money"], w: 280 })],
    },
    {
      title: "Inheritance and implementation",
      text: "**Generalization** (extends): solid line, hollow triangle at the parent. **Realization** (implements): dashed line, hollow triangle at the interface.",
      nodes: [n("v", "class", "Vehicle {abstract}", 260, 80), n("car", "class", "Car", 150, 300), n("bike", "class", "Bike", 370, 300), n("i", "interface", "«interface» FeeStrategy", 720, 80, { w: 240 }), n("h", "class", "HourlyFee", 720, 300)],
      edges: [e("car", "v", { label: "▷" }), e("bike", "v", { label: "▷" }), e("h", "i", { dashed: true, label: "▷ implements" })],
    },
    {
      title: "Has-a relationships with diamonds",
      text: "**Composition** ◆: ParkingLot owns Floors, Floors own Spots. **Aggregation** ◇: weaker whole–part. **Association**: plain line — a Ticket refers to a Spot and a Vehicle.",
      nodes: [n("pl", "class", "ParkingLot", 160, 110), n("fl", "class", "Floor", 480, 110), n("sp", "class", "Spot", 800, 110), n("t", "class", "Ticket", 480, 310), n("v", "class", "Vehicle", 800, 310)],
      edges: [e("pl", "fl", { tone: "violet", plain: true, label: "◆ 1 ── 1..*" }), e("fl", "sp", { tone: "violet", plain: true, label: "◆ 1 ── *" }), e("t", "sp", { label: "1" }), e("t", "v", { label: "1" })],
    },
    {
      title: "Multiplicity and direction",
      text: "Numbers say how many: one lot has `1..*` floors; a spot holds `0..1` vehicles. An arrowhead shows which class holds the reference (navigability) — e.g. Ticket → Spot means Ticket has a `spot` field.",
      nodes: [n("sp", "class", "Spot", 260, 200, { rows: ["- vehicle: Vehicle"], w: 190 }), n("v", "class", "Vehicle", 720, 200)],
      edges: [e("sp", "v", { label: "0..1  current vehicle" })],
    },
    {
      title: "Dependency: uses temporarily",
      text: "A **dependency** (dashed arrow) means a class uses another only temporarily — as a method parameter or local variable — without keeping a field. `ExitGate` depends on `PaymentGateway` only while collecting.",
      nodes: [n("g", "class", "ExitGate", 260, 200, { rows: ["collect(t: Ticket, p: PaymentGateway)"], w: 290 }), n("p", "interface", "PaymentGateway", 740, 200)],
      edges: [e("g", "p", { dashed: true, label: "«uses»" })],
    },
    {
      title: "Drawing it in an interview",
      text: "Start with the 5–8 core classes and their relationships, then add key fields and methods. Skip getters/setters and trivial fields. Draw enums (VehicleType, SpotSize) as small boxes. Keep talking while you draw — explain each relationship choice.",
      nodes: [n("pl", "class", "ParkingLot", 200, 70, { tone: "accent" }), n("fl", "class", "Floor", 200, 200), n("sp", "class", "Spot", 200, 330), n("t", "class", "Ticket", 520, 200), n("v", "class", "Vehicle", 520, 330), n("fs", "interface", "FeeStrategy", 840, 70), n("en", "box", "«enum» SpotSize", 840, 330, { rows: ["SMALL, MEDIUM, LARGE"], w: 200 })],
      edges: [e("pl", "fl", { plain: true, tone: "violet", label: "◆" }), e("fl", "sp", { plain: true, tone: "violet", label: "◆" }), e("t", "sp"), e("t", "v"), e("pl", "fs"), e("sp", "en", { dashed: true })],
    },
  ],
  examples: [
    { title: "Movie booking", text: "`Cinema ◆ Screen ◆ Seat`; `Show` associates a `Movie` and a `Screen`; `Booking` associates a `User`, a `Show` and `1..*` `Seat`s; `PaymentGateway` is an interface `Booking` depends on." },
    { title: "Elevator system", text: "`Building ◆ Elevator (1..*)`; `Elevator` has a `Direction` enum and a `Queue<Request>`; `Scheduler` interface with `NearestCarScheduler` implementation." },
    { title: "Splitwise", text: "`Group ◇ User (*)`; `Expense` associates a payer `User` and `1..*` `Split`s; `Split {abstract}` with `EqualSplit`, `ExactSplit`, `PercentSplit` subclasses." },
    { title: "Text form for quick notes", text: "When you can't draw, write it like PlantUML:", code: "ParkingLot *-- \"1..*\" Floor\nFloor *-- \"*\" Spot\nTicket --> Spot\nTicket --> Vehicle\nCar --|> Vehicle\nHourlyFee ..|> FeeStrategy" },
  ],
  recap: [
    "Class box = name / fields / methods, with + - # visibility.",
    "Inheritance: solid line + hollow triangle. Implements: dashed line + hollow triangle.",
    "Composition ◆, aggregation ◇, association plain line, dependency dashed arrow.",
    "Always add multiplicities on has-a relationships.",
    "In interviews: core classes and relationships first, details second.",
  ],
  mistakes: [
    "Drawing every getter and setter.",
    "Arrow heads on the wrong end (the triangle points to the parent/interface).",
    "No multiplicities, so the interviewer can't tell one-to-one from one-to-many.",
  ],
  interview:
    "\"Here's the class diagram: ParkingLot composes Floors, Floors compose Spots; Car, Bike and Truck extend Vehicle; Ticket links a Vehicle and a Spot; fee logic is behind a FeeStrategy interface with HourlyFee implementing it. Let me walk through park() against this diagram.\"",
  sources: [{ title: "UML Association reference — uml-diagrams.org", url: "https://uml-diagrams.org/association-reference.html", note: "Exact notation for associations, aggregation and composition." }, { title: "Class diagram — Wikipedia", url: "https://en.wikipedia.org/wiki/Class_diagram", note: "Members, visibility and relationships." }],
};

/* ───────────── UML sequence diagrams ───────────── */

const L = { lifeline: true } as const;
const lifelines = [
  n("u", "user", "Driver", 90, 45, L),
  n("g", "gateway", "EntryGate", 270, 45, L),
  n("pl", "class", "ParkingLot", 470, 45, L),
  n("st", "interface", "SpotStrategy", 680, 45, L),
  n("t", "class", "Ticket", 870, 45, L),
];

export const LLD_UML_SEQUENCE: VisualLessonDef = {
  id: "lld-oop-uml-sequence",
  hook: "Show how objects talk to each other, step by step in time.",
  intro: {
    what: "A **UML sequence diagram** shows how objects work together to handle one scenario, in time order. Each participant is a column (a **lifeline**); arrows between them are **messages** (method calls) read top to bottom, with return arrows for results.",
    problem: "A class diagram shows *what exists*, not *what happens*. When an interviewer asks \"walk me through what happens when a car enters\", you need to show the order of calls: gate → parking lot → spot strategy → spot → ticket. Sequence diagrams make that flow — and missing steps or bad responsibilities — obvious.",
    analogy: "A cricket scorecard of a single over, ball by ball: who bowled to whom, what happened, in order. You can replay exactly how the over unfolded.",
    useCases: [
      "Walking through park/unpark, book seat, place order in LLD interviews.",
      "Documenting API flows across microservices (client → gateway → services → DB).",
      "Spotting design problems: too many calls, wrong owner of a decision.",
    ],
    terms: [
      { term: "Lifeline", meaning: "A participant (object or actor) with a dashed line going down = its existence over time." },
      { term: "Message", meaning: "An arrow from caller to receiver: a method call or event." },
      { term: "Synchronous call", meaning: "Solid line, filled arrowhead: caller waits for the result." },
      { term: "Return", meaning: "Dashed arrow back with the result." },
      { term: "Activation bar", meaning: "Thin box on a lifeline while that object is busy handling a call." },
      { term: "Fragments (alt / opt / loop)", meaning: "Boxes showing if/else, optional and repeated parts." },
    ],
  },
  scenes: [
    {
      title: "Lifelines: who takes part",
      text: "List the participants left to right in the order they get involved: the **Driver** (actor), **EntryGate**, **ParkingLot**, **SpotStrategy** and **Ticket**. Time flows downward.",
      nodes: lifelines,
      notes: [{ x: 480, y: 250, text: "time flows ↓ — read messages top to bottom", tone: "accent" }],
    },
    {
      title: "1 · Driver arrives: gate asks the lot to park",
      text: "The driver presses the button; `EntryGate` calls `parkingLot.park(vehicle)` and **waits** (synchronous call — solid arrow, filled head).",
      nodes: lifelines,
      flows: [f("u g", "press button", { at: 0, dur: 1.2 }), f("g pl", "park(vehicle)", { at: 1.3, dur: 1.2 })],
      notes: [{ x: 180, y: 120, text: "1. press() →", tone: "accent" }, { x: 370, y: 160, text: "2. park(vehicle) →", tone: "accent" }],
      code: "Ticket t = parkingLot.park(vehicle);   // gate waits for the result",
    },
    {
      title: "2 · The lot asks the strategy for a spot",
      text: "`ParkingLot` delegates the search to `SpotStrategy.findSpot(vehicle)`, which returns a free spot (dashed return arrow).",
      nodes: lifelines,
      flows: [f("pl st", "findSpot(vehicle)", { at: 0, dur: 1.2 }), f("st pl", "spot B-12", { at: 1.3, dur: 1.2, tone: "ok" })],
      notes: [{ x: 575, y: 200, text: "3. findSpot(vehicle) →", tone: "accent" }, { x: 575, y: 240, text: "⇠ 4. spot B-12", tone: "ok" }],
    },
    {
      title: "3 · Occupy the spot and create the ticket",
      text: "`ParkingLot` tells the spot to `occupy(vehicle)`, then **creates** a `Ticket` (a create message) with the spot and entry time.",
      nodes: lifelines,
      flows: [f("pl t", "new Ticket(spot, now)", { at: 0.4, dur: 1.4, tone: "violet" })],
      notes: [{ x: 470, y: 280, text: "5. spot.occupy(vehicle)  ↻", tone: "accent" }, { x: 670, y: 320, text: "6. «create» Ticket →", tone: "violet" }],
    },
    {
      title: "4 · Results flow back",
      text: "The ticket returns to `ParkingLot`, then to `EntryGate`, which prints it and opens the barrier for the driver.",
      nodes: lifelines,
      flows: [f("pl g", "ticket", { at: 0, dur: 1.2, tone: "ok" }), f("g u", "print + open barrier", { at: 1.3, dur: 1.2, tone: "ok" })],
      notes: [{ x: 370, y: 340, text: "⇠ 7. ticket", tone: "ok" }, { x: 180, y: 370, text: "⇠ 8. open barrier", tone: "ok" }],
    },
    {
      title: "Alternatives: the alt fragment",
      text: "What if the lot is full? Draw an **alt** box: `[spot found]` → normal flow; `[no spot]` → return \"LOT FULL\" and keep the barrier closed. Use **opt** for optional steps and **loop** for repeats.",
      nodes: lifelines,
      flows: [f("st pl", "empty", { at: 0, dur: 1.2, tone: "bad" }), f("pl g", "LotFullException", { at: 1.3, dur: 1.2, tone: "bad" }), f("g u", "show FULL", { at: 2.6, dur: 1.2, tone: "bad" })],
      zones: [{ x: 20, y: 150, w: 920, h: 220, label: "alt  [spot found] … / [no spot]" }],
      notes: [{ x: 480, y: 260, text: "[no spot] → LOT FULL, barrier stays closed", tone: "bad" }],
    },
  ],
  examples: [
    { title: "Movie seat booking", text: "User → BookingService: `book(show, seats)` → SeatLockService: `lock(seats, 10min)` → PaymentGateway: `charge()` → alt [success] Booking: `confirm()` / [failure] SeatLockService: `release()`." },
    { title: "Placing an order (microservices)", text: "App → API Gateway → OrderService: `create()` → InventoryService: `reserve()` → PaymentService: `charge()` → OrderService publishes `OrderPlaced` (async arrow, open arrowhead)." },
    { title: "Login with OTP", text: "User → AuthController: `requestOtp(phone)` → OtpService: `generate()` → SmsGateway (async). Then `verify(phone, otp)` → alt [valid] issue JWT / [invalid] increment attempts." },
    { title: "Text form (PlantUML / Mermaid)", text: "Quick to write in a doc or whiteboard tool:", code: "Driver -> EntryGate: press()\nEntryGate -> ParkingLot: park(vehicle)\nParkingLot -> SpotStrategy: findSpot(vehicle)\nSpotStrategy --> ParkingLot: spot\nParkingLot -> Ticket: <<create>>\nParkingLot --> EntryGate: ticket" },
  ],
  recap: [
    "Lifelines across the top, time flowing down.",
    "Solid arrow = call (filled head = synchronous, open head = async); dashed arrow = return.",
    "Activation bars show when an object is busy.",
    "alt / opt / loop fragments show branches, optional steps and repetition.",
    "Draw one sequence per key scenario (park, unpark, failure case).",
  ],
  mistakes: [
    "Trying to show every scenario in one diagram.",
    "Calls that skip the object that should own the decision (reveals poor responsibility assignment).",
    "Forgetting the failure path (lot full, payment failed).",
  ],
  interview:
    "\"For park(): the gate calls ParkingLot.park(vehicle); ParkingLot asks the SpotStrategy for a spot, tells the spot to occupy it, creates a Ticket and returns it to the gate. In the alt branch where no spot is free, ParkingLot throws LotFullException and the gate shows FULL.\"",
  sources: [{ title: "Sequence diagram tutorial — Lucidchart", url: "https://lucid.co/diagram/uml/sequence-diagram-tutorial", note: "Lifelines, activation boxes, message types, fragments." }, { title: "How to read a UML sequence diagram — Oracle JDeveloper docs", url: "https://download.oracle.com/otn_hosted_doc/jdeveloper/j2ee101302/umlmodeling/umlmodeling/mod_notationumlsequencediagram.html", note: "Lifeline, activation and message notation." }],
};

export const LLD_OOP_3 = [LLD_SOLID, LLD_RESPONSIBILITIES, LLD_UML_CLASS, LLD_UML_SEQUENCE];
