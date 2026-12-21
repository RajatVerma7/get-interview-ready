import type { LessonPractice } from "../schema.ts";

export const PRACTICE_LLD_OOP: Record<string, LessonPractice> = {
  "lld-oop-classes-objects": {
    tryFirst: {
      prompt: "You're modelling a **library**. Name 3 classes you'd create, and for one of them list 2 fields (state) and 2 methods (behaviour). Then: if the library has 5,000 books, how many `Book` classes and how many `Book` objects exist?",
      hints: ["Think of the nouns in the problem: what *things* exist in a library?", "A class is the blueprint, written once. Objects are the instances created from it at runtime."],
      answer: "Classes: `Book`, `Member`, `Loan` (also `Library`, `Librarian`). `Book` fields: `isbn`, `title`, `available`; methods: `checkOut()`, `returnBook()`.\n\nThere is **one** `Book` class and **5,000** `Book` objects — each with its own field values but sharing the same methods.",
    },
    quiz: [
      { q: "`Car a = new Car(\"red\"); Car b = a; b.setColor(\"blue\");` — what is `a.getColor()`?", options: ["\"red\" — `b = a` copies the object, so `b` changes only its own copy", "\"blue\" — `a` and `b` point to the same object", "It doesn't compile: you can't assign one object variable to another", "null — `b = a` moves the object out of `a`"], answer: 1, why: "Assigning an object variable copies the **reference**, not the object. Both variables point to the one Car, so changing it through `b` is visible through `a`." },
      { q: "Where should a `static` field be used?", options: ["For data that differs per object, like each car's colour and mileage", "For data shared by all instances, like a counter of cars created", "For any field that should be hidden from other classes", "For fields that should never change after the object is constructed"], answer: 1, why: "A static field belongs to the class itself, so there is one copy shared by every object. Per-object data belongs in instance fields; 'never changes' is what `final` is for." },
      { q: "Which is the best sign that something should be its **own class** rather than a String field?", options: ["It has a long name or is passed around in many places in the code", "It has its own data **and** rules, e.g. an `Address` with validation", "It is only read in one method, so a class keeps that method tidy", "It is stored in its own database column, so it needs its own type"], answer: 1, why: "When a concept carries its own state and behaviour (validation, formatting, comparison), giving it a class keeps those rules in one place instead of scattered String handling." },
      { q: "What does the constructor's main job tend to be in good OOP design?", options: ["Start the background threads the object will need, so it's ready", "Put the object into a **valid** starting state", "Log the creation and register the object in a global registry", "Load all related data from the database so later calls are fast"], answer: 1, why: "A constructor should guarantee that every object starts valid. Heavy I/O or threads in constructors make objects hard to test and can leak a half-built `this`." },
    ],
  },

  "lld-oop-encapsulation": {
    tryFirst: {
      prompt: "A `BankAccount` class has a **public** `balance` field. List two bugs that could happen because of that, and describe how you'd redesign the class so they can't happen.",
      hints: ["What stops someone writing `account.balance = -500`?", "Think of operations (deposit, withdraw) instead of raw access to data."],
      answer: "Bugs: any code can set a negative balance, or change the balance without a transaction record or overdraft check; two places can implement withdraw rules differently.\n\nRedesign: make `balance` **private**, expose `deposit(amount)` and `withdraw(amount)` that validate (positive amount, sufficient funds) and record the transaction, plus a read-only `getBalance()`. No `setBalance()`.",
    },
    quiz: [
      { q: "Which design best follows encapsulation for an `Order` status?", options: ["`public Status status;` so any service can update it directly", "`getStatus()` + `setStatus(Status s)` over a private field", "`getStatus()` plus `pay()`/`ship()`/`cancel()` that guard transitions", "Keep each order's status in a shared static map keyed by order id"], answer: 2, why: "Encapsulation means the object protects its own rules. Intention-revealing methods enforce valid transitions (you can't ship an unpaid order); a plain setter lets anyone set any status." },
      { q: "A getter returns `this.items` (a `List`). What's the risk?", options: ["None — getters are read-only by definition, so the list is safe", "Callers can modify the internal list directly, bypassing the class's rules", "It makes the class immutable, so you can no longer add items", "The JVM copies the list on every call, which is slow for big lists"], answer: 1, why: "Returning the internal mutable list leaks it. Return `List.copyOf(items)` or `Collections.unmodifiableList(items)` so the class stays in control." },
      { q: "What is the main benefit of hiding fields behind methods?", options: ["Fewer lines of code, since callers never touch the fields", "You can change internals or add checks later without breaking callers", "Private fields are faster for the JVM to read than public ones", "The Java compiler requires fields to be accessed through methods"], answer: 1, why: "Callers depend only on the methods, so you can switch a `double` to `BigDecimal`, add caching or validation, and no caller has to change." },
      { q: "Tell, don't ask: which call is better?", options: ["`if (acct.getBalance() >= amt) acct.setBalance(acct.getBalance() - amt);`", "`acct.withdraw(amt);`", "Both are equivalent", "Neither — use reflection"], answer: 1, why: "The first spreads the account's rule (balance check) into the caller and is a race under concurrency. Telling the object what to do keeps the rule inside the class." },
    ],
  },

  "lld-oop-abstraction": {
    tryFirst: {
      prompt: "Your checkout code needs to send a confirmation via **email today**, and the product team says SMS and WhatsApp are coming next quarter. Sketch the abstraction you'd introduce and what the checkout code would depend on.",
      hints: ["What does checkout actually need to know? Only that a message gets sent.", "One interface, several implementations."],
      answer: "Introduce `interface Notifier { void send(User to, Message m); }` with `EmailNotifier` now and `SmsNotifier`, `WhatsAppNotifier` later. Checkout depends only on `Notifier` (injected), so adding a channel means a new class — checkout code never changes and is easy to test with a fake notifier.",
    },
    quiz: [
      { q: "Abstraction is mainly about…", options: ["Hiding fields with `private` so other classes can't change them", "Exposing *what* something does while hiding *how* it does it", "Making every class abstract so it can't be instantiated directly", "Using inheritance so child classes reuse the parent's code"], answer: 1, why: "Abstraction is a simpler view of a concept (send a payment) that hides the messy details (gateway API, retries). `private` fields are encapsulation, a related but different idea." },
      { q: "Which method signature is the better abstraction for a payment gateway?", options: ["`charge(Money amount, PaymentMethod method)`", "`postToStripeV3Endpoint(String json)`", "`callHttp(String url, Map headers)`", "`charge(double amount, String stripeToken, int retries)`"], answer: 0, why: "It talks in domain terms and leaks no provider details, so you can swap Stripe for Razorpay behind it. The others leak HTTP or one vendor's concepts into callers." },
      { q: "A 'leaky abstraction' is one where…", options: ["The interface has so many implementations that callers get confused", "Callers still need hidden details, e.g. catching `StripeException`", "Objects behind the interface are never freed, so memory slowly leaks", "The interface uses generics, so type information is lost at runtime"], answer: 1, why: "If callers must understand the hidden layer (vendor exceptions, SQL quirks), the abstraction isn't really hiding anything. Translate details into domain-level errors." },
      { q: "When is adding an interface probably over-engineering?", options: ["When there's a real second implementation, or you need a fake in tests", "When a plain value class like `Money` has one obvious implementation", "When the class calls an external service such as a payment gateway", "When different teams own the calling code and the implementation"], answer: 1, why: "Interfaces pay off at seams: external systems, swappable strategies, test doubles. Wrapping a plain value object in an interface adds indirection with no benefit." },
    ],
  },

  "lld-oop-inheritance": {
    tryFirst: {
      prompt: "In a parking lot you have `Car`, `Bike` and `Truck`. What would a parent class contain, and what would each child override? Then name one situation where adding a new vehicle type would **break** an inheritance-based design.",
      hints: ["What do all vehicles share? Licence plate, size…", "What if a new type behaves differently in a way the parent assumed was common?"],
      answer: "Parent `Vehicle` holds `licensePlate`, `size()` and maybe `parkingFee(hours)`; children override `size()` (SMALL/MEDIUM/LARGE) and fee rules.\n\nIt can break when a new type doesn't fit the parent's assumptions — e.g. an `ElectricCar` needs charging behaviour that only some vehicles have, or a `Trailer` that isn't independently driveable. Deep hierarchies then grow awkward flags; composition (a `ChargingCapability`) handles this better.",
    },
    quiz: [
      { q: "What is the 'is-a' test for?", options: ["Deciding if inheritance fits: the subclass must truly be a kind of the parent", "Checking whether two objects are equal, the way `equals()` does", "Testing whether a class is abstract before you try to instantiate it", "Checking an object's type at runtime, the same as `instanceof`"], answer: 0, why: "Inherit only when 'B is a kind of A' holds everywhere A is used. 'A `Stack` is a `Vector`' fails that test, which is why `java.util.Stack` is a classic mistake." },
      { q: "`class Square extends Rectangle` with `setWidth` changing both sides. What goes wrong?", options: ["Nothing — a square is a rectangle in maths, so the model is correct", "Code that sets width then height and expects area = w×h breaks for Squares", "Square can't call `super()` because Rectangle's constructor takes two sides", "It won't compile: Square can't override both setters at once"], answer: 1, why: "This violates Liskov substitution: a Square can't honour Rectangle's contract that width and height change independently, so code written for Rectangles misbehaves." },
      { q: "What does `super.method()` do in an overriding method?", options: ["Calls the parent class's version of the method", "Creates a parent object and calls the method on that new object", "Makes the method static so all subclasses share one copy", "Marks the method so that no further subclass can override it"], answer: 0, why: "It invokes the inherited implementation, useful when the child adds behaviour around the parent's logic instead of replacing it entirely." },
      { q: "Why mark a class `final` (like `String`)?", options: ["So the JVM can compile and load it faster than normal classes", "To stop subclasses overriding methods and breaking its guarantees", "So the class can hold only constants and no instance methods", "To make all of its fields static so every instance shares them"], answer: 1, why: "A final class can't be extended, so nobody can override methods and break invariants (e.g. String's immutability). Design for inheritance, or prohibit it." },
    ],
  },

  "lld-oop-polymorphism": {
    tryFirst: {
      prompt: "A `FareCalculator` has a big `if/else` on `vehicleType` (CAR, BIKE, TRUCK) and a new type, EV, must be added. Rewrite the idea using polymorphism: what classes/methods exist, and what does the calculator's code become?",
      hints: ["Move the type-specific part into the types themselves.", "The calculator should call one method and not care which type it has."],
      answer: "Each vehicle (or a `FareRule` strategy per type) implements `Money fare(Duration d)`. The calculator becomes `return vehicle.fare(duration);` — no conditionals. Adding EV means adding `class ElectricCar implements Vehicle` with its own `fare()`; existing code is untouched.",
    },
    quiz: [
      { q: "`Shape s = new Circle(2); s.area();` — which `area()` runs?", options: ["`Shape.area()`, because the variable is declared as `Shape`", "`Circle.area()`, because the actual object is a Circle", "Whichever `area()` was declared first in the source file", "A compile error, because `Shape` may not define `area()`"], answer: 1, why: "Runtime (dynamic) polymorphism: Java picks the overriding method based on the object's actual class, not the reference type." },
      { q: "Method **overloading** is…", options: ["A subclass replacing a parent's method with its own version", "Same name, different parameter lists, chosen at compile time", "The JVM picking a method at runtime from the object's real type", "Calling a method so often that the JIT compiler inlines it"], answer: 1, why: "Overloading (`print(int)`, `print(String)`) is resolved at compile time from argument types. Overriding is the runtime kind." },
      { q: "Which code smell does polymorphism usually remove?", options: ["Long parameter lists that are hard to read at call sites", "`switch`/`if` chains on a type field, repeated across the code", "Comments that explain what each branch of the code does", "Unused imports and dead helper methods left in classes"], answer: 1, why: "Each type switch must be updated whenever a type is added. Moving the varying behaviour into polymorphic methods puts each type's logic in one place." },
      { q: "In Spring, `List<PaymentHandler> handlers` is injected and each handler has `supports(method)` and `pay(...)`. What does this give you?", options: ["Nothing over a switch — the same logic is just spread over more files", "A new payment method is a new `@Component`; no existing class changes", "Payments get faster because Spring caches every handler's result", "Handlers are guaranteed to run in the order the files were written"], answer: 1, why: "Spring injects all implementations; the service picks the one that supports the method. That's polymorphism plus Open/Closed in practice." },
    ],
  },

  "lld-oop-composition-vs-inheritance": {
    tryFirst: {
      prompt: "You have `Robot` classes: `CleaningRobot`, `CookingRobot`, and now someone wants a robot that **both cleans and cooks**, plus one that can switch tasks at runtime. Why does inheritance struggle here, and how would composition model it?",
      hints: ["Java has single class inheritance — you can't extend two classes.", "What if a robot *has* abilities instead of *being* a type?"],
      answer: "Inheritance forces a class per combination (`CleaningCookingRobot`…) and can't change at runtime. With composition, a `Robot` **has** a `List<Skill>` (`CleaningSkill`, `CookingSkill`), injected via the constructor; add or swap skills freely, combine any set, and test each skill alone.",
    },
    quiz: [
      { q: "What does 'favour composition over inheritance' mean?", options: ["Never use inheritance; Java's `extends` is a legacy feature", "Prefer has-a (holding objects) unless a true, stable is-a exists", "Use interfaces only, and copy shared code into each class", "Put related behaviour in one big class to avoid extra objects"], answer: 1, why: "Inheritance is fine for genuine is-a hierarchies; composition is more flexible for reusing behaviour, changing it at runtime and avoiding fragile base classes." },
      { q: "A subclass overrides `add()` to count items, and the parent's `addAll()` internally calls `add()`. The count doubles. This is called…", options: ["Diamond problem", "Fragile base class problem", "Liskov violation", "Deadlock"], answer: 1, why: "Subclasses depend on the parent's hidden implementation details; a change (or an internal call) in the parent silently breaks them. Composition with forwarding avoids it." },
      { q: "Which is composition?", options: ["`class Car extends Engine implements Drivable`", "`class Car { private final Engine engine; }`", "`class Car implements Engine, Drivable`", "`class Engine extends Car { }`"], answer: 1, why: "Car *has* an Engine and delegates to it. A car isn't a kind of engine, so extending Engine would be wrong." },
      { q: "Strategy pattern is a common use of composition because…", options: ["The context extends each algorithm class, so behaviour is inherited", "The algorithm is a held object, so it can be swapped at runtime", "It avoids interfaces, so calls are direct and need no lookup", "It loads the chosen algorithm by class name using reflection"], answer: 1, why: "The context holds a `PricingStrategy` reference; changing behaviour means passing a different object, not creating a subclass." },
    ],
  },

  "lld-oop-relationships": {
    tryFirst: {
      prompt: "Classify each relationship as **association, aggregation, composition or dependency**: (1) `Order` and its `OrderLine`s, (2) `Team` and `Player`, (3) `Doctor` and `Patient`, (4) `ReportService.generate(Formatter f)` using a formatter only as a parameter.",
      hints: ["Does the part die with the whole? That's composition.", "Is it only used inside a method, not stored as a field? That's dependency."],
      answer: "(1) **Composition** — order lines don't exist without the order. (2) **Aggregation** — players exist independently and can change teams. (3) **Association** — two independent objects that know each other (often many-to-many). (4) **Dependency** — a temporary 'uses' relationship via a parameter.",
    },
    quiz: [
      { q: "Which pair is best modelled as **composition**?", options: ["University and Student", "House and Room", "Driver and Car", "Author and Book"], answer: 1, why: "A room is part of the house and has no meaning without it; deleting the house deletes its rooms. The others are independent objects that are associated." },
      { q: "In UML, a filled (black) diamond means…", options: ["Aggregation", "Composition", "Inheritance", "Dependency"], answer: 1, why: "Filled diamond = composition (strong ownership); hollow diamond = aggregation; hollow triangle = inheritance; dashed arrow = dependency." },
      { q: "How is a many-to-many association like Student–Course usually modelled when it has its own data (grade, enrolledOn)?", options: ["Two lists, `Student.courses` and `Course.students`, kept in sync", "An association class like `Enrollment` with student, course, grade", "Make Course a subclass of Student so it can store the grade", "A static map from student id to course id to grade"], answer: 1, why: "When the link has attributes, it deserves its own class — exactly what a join table becomes in the database." },
      { q: "Why does it matter which side 'owns' a relationship in LLD?", options: ["It doesn't — both compile to the same fields in Java", "It decides who creates and deletes the parts, and where the rules live", "It changes Java syntax: composition needs the `final` keyword", "It controls when the garbage collector frees the objects"], answer: 1, why: "The owner (aggregate root) controls the lifecycle and invariants, e.g. `Order.addLine()` updates the total, instead of anyone creating lines directly." },
    ],
  },

  "lld-oop-interfaces-abstract": {
    tryFirst: {
      prompt: "For a **notification system**, decide: what would be an **interface**, and what (if anything) an **abstract class**? Hint at the shared code you'd want to reuse across email, SMS and push.",
      hints: ["Interfaces define *what*; abstract classes can also share *how*.", "Shared steps: render template, log, retry…"],
      answer: "`interface Notifier { void send(Notification n); }` is the contract used by callers. An `abstract class TemplatedNotifier implements Notifier` can implement `send()` as: render template → `deliver(rendered)` (abstract) → log; `EmailNotifier`, `SmsNotifier` only implement `deliver()`. That's the Template Method pattern on top of an interface.",
    },
    quiz: [
      { q: "What can an abstract class have that an interface can't?", options: ["Methods with bodies, via `default`", "Instance fields (state) and constructors", "Static methods with full bodies", "Several implementing classes"], answer: 1, why: "Since Java 8 interfaces can have default and static methods, but they still can't hold per-instance state or constructors. Abstract classes can." },
      { q: "A class can…", options: ["Extend many classes and implement one interface", "Extend one class and implement many interfaces", "Implement only one interface", "Extend an interface"], answer: 1, why: "Java allows single class inheritance but multiple interface implementation — one reason interfaces are the preferred way to define roles." },
      { q: "Best use of a **default method** in an interface?", options: ["Holding mutable state that all implementations share", "Evolving a published interface without breaking implementers", "Replacing abstract classes entirely in modern Java", "Making the interface final so nobody can extend it"], answer: 1, why: "Default methods were introduced to evolve interfaces (e.g. `Collection.stream()`) while keeping old implementations compiling." },
      { q: "Callers and Spring beans should usually depend on…", options: ["The abstract base class, since it holds the shared code", "The interface", "The concrete class, so they can use all of its methods", "Whichever type name is shortest to type"], answer: 1, why: "Depending on the narrowest contract (interface) keeps callers decoupled and makes swapping or mocking implementations easy (Dependency Inversion)." },
    ],
  },

  "lld-oop-solid": {
    tryFirst: {
      prompt: "An `InvoiceService` validates orders, computes tax with a `switch` on country, saves to MySQL with raw JDBC and emails a PDF. Name **which SOLID principles** it violates and outline the classes you'd split it into.",
      hints: ["How many different reasons might this class change?", "What happens when a new country's tax rule arrives?"],
      answer: "**SRP**: four reasons to change. **OCP**: each new country edits the `switch`. **DIP**: it depends on concrete MySQL and mail code.\n\nSplit into `OrderValidator`, `TaxPolicy` interface with per-country implementations (OCP), `InvoiceRepository` interface (DIP, MySQL impl), `InvoiceMailer`/`PdfRenderer`, and a slim `InvoiceService` orchestrating them via constructor-injected interfaces.",
    },
    quiz: [
      { q: "`Penguin extends Bird` and `Bird.fly()` throws `UnsupportedOperationException` for penguins. Which principle is violated?", options: ["Single responsibility", "Liskov substitution", "Interface segregation", "Open/closed"], answer: 1, why: "Code that works with any `Bird` breaks with a Penguin. Fix: don't put `fly()` on every Bird — e.g. a separate `Flyer` interface." },
      { q: "A `Worker` interface has `work()`, `eat()`, `sleep()` and `RobotWorker` must implement empty `eat()`/`sleep()`. Which principle helps?", options: ["Interface segregation", "Dependency inversion", "Single responsibility", "DRY"], answer: 0, why: "Split fat interfaces into small, focused ones (`Workable`, `Feedable`) so classes implement only what they truly support." },
      { q: "Dependency inversion means high-level modules should depend on…", options: ["Low-level modules like the MySQL repository, directly", "Abstractions, with details also depending on abstractions", "Static utility classes that hide the low-level calls", "The database schema, since it's the most stable part"], answer: 1, why: "`OrderService` depends on `PaymentGateway` (interface); `StripeGateway` implements it. The policy doesn't know the detail — which also makes it testable." },
      { q: "Single responsibility is best described as…", options: ["A class should expose only one public method to callers", "A class should have one reason to change (one actor it serves)", "A class should stay under roughly 100 lines of code", "Each method in the class should do exactly one step"], answer: 1, why: "SRP is about cohesion around one concern — tax rules and email templates change for different reasons and different people." },
    ],
  },

  "lld-oop-object-relationships": {
    tryFirst: {
      prompt: "In a **ride-hailing** app, who should be responsible for: (a) calculating the fare, (b) finding the nearest driver, (c) creating a `Trip` object? Use the idea 'give the job to the class that has the information'.",
      hints: ["Information Expert: who has the data needed to do the job?", "Creator: who contains or closely uses the new object?"],
      answer: "(a) A `FareCalculator`/`PricingPolicy` that has rate cards (and gets distance/time from the Trip) — or `Trip.fare(policy)`. (b) A `DriverMatcher`/`DispatchService` that owns the driver locations index. (c) `TripService` (or `Ride Request` aggregate) that has the rider, driver and pickup — the **Creator** pattern. Keep `Rider`/`Driver` free of matching logic.",
    },
    quiz: [
      { q: "GRASP 'Information Expert' says assign a responsibility to…", options: ["The biggest class, since it already knows most of the system", "The class that has the information needed to fulfil it", "A static helper, so any class can reuse the logic", "The controller, since it receives the request first"], answer: 1, why: "E.g. `Order.total()` belongs in `Order` because it holds the lines; this keeps data and behaviour together." },
      { q: "Which is a sign of low coupling?", options: ["A class calls `a.getB().getC().getD().doX()` to reach what it needs", "A class talks only to direct collaborators through small interfaces", "Every class imports every other class it might need", "Classes share global static state instead of passing objects"], answer: 1, why: "Long call chains (Law of Demeter violations) and global state tie classes together; narrow, direct dependencies keep changes local." },
      { q: "A 'Controller' in GRASP (not Spring MVC specifically) is…", options: ["The view class that renders the HTML page shown to the user", "The first non-UI object that receives a system event and coordinates it", "The repository class that saves every change to the database", "The thread scheduler that decides which incoming request runs next"], answer: 1, why: "E.g. `ParkingController.park()` receives the request and delegates to domain objects, keeping the UI free of business logic." },
      { q: "High cohesion means…", options: ["A class's responsibilities are closely related", "A class depends on many other classes", "All classes live in the same package", "Its methods are long and do several steps each"], answer: 0, why: "A cohesive class does one coherent job; low cohesion (a `Utils` doing dates, emails and pricing) is hard to name, understand and change." },
    ],
  },

  "lld-oop-uml-class": {
    tryFirst: {
      prompt: "Draw (on paper or in words) a class diagram for **Parking Lot**: `ParkingLot`, `Floor`, `Spot`, `Vehicle` (Car/Bike), `Ticket`. Mark multiplicities (1, *) and which relationships are composition vs association vs inheritance.",
      hints: ["A lot has many floors; a floor has many spots.", "Does a Ticket own the Vehicle, or just refer to it?"],
      answer: "`ParkingLot 1 ◆— * Floor` (composition), `Floor 1 ◆— * Spot` (composition), `Car ▷ Vehicle`, `Bike ▷ Vehicle` (inheritance or an enum type), `Spot 0..1 —— 0..1 Vehicle` (association: currently parked), `Ticket —— 1 Vehicle` and `Ticket —— 1 Spot` (association). `ParkingLot` creates `Ticket`s.",
    },
    quiz: [
      { q: "In a UML class box, `- balance: Money` means…", options: ["A public field `balance` of type Money", "A private field `balance` of type Money", "A method `balance()` that returns Money", "A static constant `BALANCE` of type Money"], answer: 1, why: "Visibility markers: `+` public, `-` private, `#` protected, `~` package. Fields are `name: Type`, methods `name(params): ReturnType`." },
      { q: "A hollow triangle arrow from `Car` to `Vehicle` means…", options: ["Car depends on Vehicle", "Car inherits from (is a) Vehicle", "Car contains Vehicle", "Car is composed of Vehicles"], answer: 1, why: "Generalisation (inheritance) uses a hollow triangle at the parent. A dashed line with a hollow triangle means 'implements' an interface." },
      { q: "`Order 1 —— 1..* OrderLine` reads as…", options: ["Every order has at least one line, each line belongs to one order", "Every order has at most one line, and lines can be shared", "Lines are optional: an order may have zero or more", "Each line belongs to many orders, an order to one line"], answer: 0, why: "Multiplicity is read from each end: an order has 1..* lines; a line belongs to exactly 1 order." },
      { q: "In an LLD interview, how detailed should the class diagram be?", options: ["Every getter, setter and private helper method", "Main classes, key fields/methods and relationships", "Only the class names, with no fields or arrows", "Full Java code instead of a diagram"], answer: 1, why: "Interviewers want the structure and responsibilities clearly; boilerplate getters add noise and eat time." },
    ],
  },

  "lld-oop-uml-sequence": {
    tryFirst: {
      prompt: "Write the sequence of calls (who calls whom, in order) for **'user books a movie seat'**: `User → BookingController → BookingService → SeatLockService → PaymentService → BookingRepository`. Where could it fail, and what happens to the seat lock then?",
      hints: ["Lock first, pay second, confirm last.", "What if payment fails or times out?"],
      answer: "User → Controller.book() → BookingService.book() → SeatLockService.lock(seats, 10min) → PaymentService.charge() → (success) BookingRepository.save(confirmed) → SeatLockService.release/convert → response.\n\nFailures: lock fails → 'seats taken'; payment fails/times out → release the lock (or let the TTL expire) and return an error; save fails → refund/compensate.",
    },
    quiz: [
      { q: "In a sequence diagram, time flows…", options: ["Left to right", "Top to bottom", "Bottom to top", "In a circle"], answer: 1, why: "Participants are across the top with lifelines going down; messages lower on the diagram happen later." },
      { q: "A dashed arrow back to the caller usually means…", options: ["An asynchronous call", "A return / response message", "An inheritance relationship", "An error or exception"], answer: 1, why: "Solid arrows are calls; dashed arrows show the return value. Open arrowheads are often used for async messages." },
      { q: "What is an `alt` fragment for?", options: ["Repeating a step in a loop, e.g. retries", "Alternative paths, e.g. payment success vs failure", "Steps that run in parallel, e.g. two API calls", "Notes and comments attached to a message"], answer: 1, why: "`alt` boxes show if/else branches; `loop` shows repetition; `par` shows parallel paths." },
      { q: "When is a sequence diagram more useful than a class diagram?", options: ["To show the static structure of classes and fields", "To show the order of interactions for one use case", "To show the database tables and their keys", "Never — class diagrams cover everything"], answer: 1, why: "Class diagrams show who exists and how they relate; sequence diagrams show what happens over time for a specific scenario." },
    ],
  },
};
