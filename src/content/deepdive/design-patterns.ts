import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   CHAPTER 0 — Foundations of Design Patterns
   ════════════════════════════════════════════════════════════════════ */

const FOUNDATIONS: DeepDive = {
  id: "dp-foundations",
  title: "Foundations: what design patterns really are",
  minutes: 18,
  goal: "Understand what patterns are, why they exist, the three families, and when NOT to use them — before you learn any single pattern.",
  prereqs: ["Core OOP (classes, interfaces, inheritance, polymorphism)", "SOLID principles (helpful, revisited here)"],
  sections: [
    {
      heading: "The problem that creates patterns",
      blocks: [
        { kind: "prose", md: "Before defining the term, feel the problem. Imagine you join a team and open a 2,000-line `OrderService`. Adding a new payment method means editing a giant switch statement in five places. Writing a unit test means spinning up a real database because the class news-up its own dependencies. A small change in shipping logic breaks checkout. Nothing is *wrong* syntactically — it compiles, it ships — but the design resists change.\n\nNow notice something: the painful parts are not unique to this codebase. \"I need to create objects without hard-coding their concrete class.\" \"I need to add behaviour to an object without rewriting it.\" \"I need one object to react when another changes.\" These same design problems recur across projects, languages and decades. Experienced engineers kept solving them the same way. Those recurring, named solutions are **design patterns**." },
        { kind: "callout", tone: "info", title: "The one-sentence definition", md: "A **design pattern** is a named, reusable solution to a problem that recurs within a particular context in object-oriented design. It is a *description of how to arrange classes and objects* to solve that problem — not a library, not code you copy-paste, and not a finished component." },
        { kind: "prose", md: "The vocabulary comes from the 1994 book *Design Patterns: Elements of Reusable Object-Oriented Software* by Gamma, Helm, Johnson and Vlissides — the \"Gang of Four\" (GoF). They catalogued 23 patterns. The patterns themselves predate the book; the GoF's contribution was giving each a **name**, a **problem**, a **solution structure**, and its **consequences**, so engineers could communicate design intent in one word." },
      ],
    },
    {
      heading: "Why a shared vocabulary matters",
      blocks: [
        { kind: "prose", md: "The single most underrated value of patterns is **communication**. When you say \"let's put a Strategy behind the pricing logic and inject it,\" a teammate instantly knows the shape of the solution: an interface, several implementations, and a context that holds one. Without the vocabulary you would describe the same structure in three paragraphs, and probably imprecisely.\n\nIn an interview this is doubly true. Saying \"I'd use the Observer pattern so the inventory service doesn't need to know who consumes stock-change events\" signals that you recognise a *category* of problem and reach for a proven structure — which is exactly the judgment an SDE2 role is screened for." },
        { kind: "callout", tone: "warn", title: "A pattern is a solution shape, not a recipe", md: "You will almost never implement a pattern exactly as the textbook draws it. You adapt the shape to your context — collapse classes, use a lambda instead of a class, lean on your framework. Treating the UML as gospel is a classic beginner mistake. The *intent* is what you carry; the *structure* bends." },
      ],
    },
    {
      heading: "The three families",
      blocks: [
        { kind: "prose", md: "The GoF patterns split into three groups by the kind of problem they address. Internalise this mental model — it is how you'll navigate the whole track." },
        {
          kind: "diagram",
          caption: "The three families and representative members.",
          height: 320,
          uml: {
            classes: [
              { name: "Creational", stereotype: "how objects are made", members: ["Singleton", "Factory Method", "Abstract Factory", "Builder", "Prototype"] },
              { name: "Structural", stereotype: "how objects compose", members: ["Adapter", "Decorator", "Facade", "Proxy", "Composite", "Bridge"] },
              { name: "Behavioral", stereotype: "how objects collaborate", members: ["Strategy", "Observer", "Command", "State", "Template Method", "Chain", "Iterator", "Mediator"] },
            ],
            relations: [],
          },
        },
        { kind: "prose", md: "**Creational** patterns are about *object construction* — decoupling a client from the concrete classes it instantiates and from the details of *how* and *when* they're built. The recurring pain: `new ConcreteThing()` scattered everywhere welds your code to specific classes.\n\n**Structural** patterns are about *composition* — assembling objects and classes into larger structures while keeping them flexible. The recurring pain: you need to combine or adapt things whose interfaces or lifetimes don't line up.\n\n**Behavioral** patterns are about *collaboration and responsibility* — how objects communicate and how an algorithm or responsibility is divided. The recurring pain: logic that branches on type, or objects that are too tightly coupled to how they talk to each other." },
        { kind: "callout", tone: "success", title: "Mental hook", md: "Creational = **make**. Structural = **arrange**. Behavioral = **act**. When you hit a design problem, first ask which of the three it is — that alone narrows 23 patterns to a handful." },
      ],
    },
    {
      heading: "Patterns vs principles (SOLID)",
      blocks: [
        { kind: "prose", md: "Patterns don't replace design principles — they *embody* them. SOLID tells you the properties a good design has; patterns are time-tested structures that achieve those properties.\n\nThe two principles that explain almost every pattern:\n\n- **Open/Closed Principle (OCP)** — open for extension, closed for modification. Most patterns let you add new behaviour by adding a class, not editing existing ones. Strategy, Factory, Decorator and Observer are all OCP machines.\n- **Dependency Inversion Principle (DIP)** — depend on abstractions, not concretions. Every pattern that introduces an interface (nearly all of them) is applying DIP.\n\nThe design heuristics the GoF state up front are worth memorising, because they're the *why* behind the catalogue:" },
        { kind: "callout", tone: "info", title: "The two GoF maxims", md: "1. **Program to an interface, not an implementation.**\n2. **Favour object composition over class inheritance.**\n\nIf you deeply understand these two sentences, most patterns become obvious variations on them. Inheritance is rigid and fixed at compile time; composition lets you change behaviour by swapping objects at run time — which is exactly what Strategy, State, Decorator and Bridge all do." },
      ],
    },
    {
      heading: "How to recognise which pattern applies",
      blocks: [
        { kind: "prose", md: "You don't pick a pattern and look for a place to use it — that's backwards and leads to over-engineering. You recognise a *symptom* and recall the pattern that treats it. A working symptom→pattern map:" },
        { kind: "prose", md: "| Symptom in the code | Likely pattern |\n|---|---|\n| `if/else` or `switch` on a type code, repeated | **Strategy** (or polymorphism) |\n| `new ConcreteX()` chosen by a runtime value | **Factory Method** / **Abstract Factory** |\n| A constructor with 6+ parameters, many optional | **Builder** |\n| Two interfaces that should work together but don't match | **Adapter** |\n| Need to add behaviour (logging, caching) around an object | **Decorator** / **Proxy** |\n| One change must notify many interested objects | **Observer** |\n| An object's behaviour changes with its internal state | **State** |\n| A fixed algorithm skeleton with pluggable steps | **Template Method** |\n| A request should pass through a series of handlers | **Chain of Responsibility** |\n| A complex subsystem needs a simple front door | **Facade** |" },
        { kind: "callout", tone: "warn", title: "Polymorphism first", md: "Before reaching for a named pattern, ask whether plain polymorphism solves it. Many \"patterns\" in interview answers are really just *\"replace the switch with an interface and implementations.\"* That IS the Strategy pattern — but you should be able to arrive at it from first principles, not by memorising a name." },
      ],
    },
    {
      heading: "The cost: over-engineering and pattern-itis",
      blocks: [
        { kind: "prose", md: "Patterns add indirection. Every interface, every extra class, every layer is a thing a new reader must hold in their head. Used where the problem doesn't exist yet, patterns make code *harder* to change, not easier — the opposite of their purpose. This failure mode is common enough to have a name: **pattern-itis** or **cargo-cult design**." },
        { kind: "callout", tone: "danger", title: "When NOT to use a pattern", md: "- There is only one implementation and no concrete reason to expect a second. An interface with one impl is just noise.\n- The variation you're abstracting over is imaginary (\"we might support SOAP someday\").\n- The pattern adds more code than the problem it solves. A 3-line `if` beats a 4-class Strategy hierarchy for a one-off decision.\n- You're applying it to show you know it. Interviewers can tell, and it counts against you." },
        { kind: "prose", md: "The senior judgment is **YAGNI** (You Aren't Gonna Need It) balanced against the *real* cost of change. Introduce a pattern when the second variation actually arrives, or when you have strong, concrete evidence it's coming — not before. \"Make it work, make it right, make it fast,\" in that order." },
      ],
    },
    {
      heading: "Patterns in modern Java and Spring",
      blocks: [
        { kind: "prose", md: "The GoF book is from 1994 and its examples are C++. Two things have changed how patterns look in modern Java, and interviewers love to probe whether you know this:\n\n**1. Lambdas and functional interfaces (Java 8+).** Several patterns that required a class-per-behaviour now collapse to a lambda. A Strategy is just a functional interface; a Command is often a `Runnable`; a simple Factory is a `Supplier<T>`. The *pattern* is still there — the *boilerplate* is gone.\n\n**2. Dependency injection frameworks (Spring).** Spring's container is, in effect, an industrial-strength Factory + Singleton manager. You rarely write a Singleton by hand because beans are singletons by default; you rarely write a Factory because the container wires concrete classes into interface-typed fields. Knowing *which patterns your framework already implements for you* is itself SDE2-level insight." },
        { kind: "callout", tone: "info", title: "Say this in an interview", md: "\"In modern Java I'd express the Strategy as a functional interface and inject the implementations as a `Map<String, Strategy>` via Spring, rather than writing a factory and concrete strategy classes by hand. The pattern's intent is unchanged; the framework removes the boilerplate.\" — that sentence signals you understand patterns *and* how they live in a real stack." },
      ],
    },
    {
      heading: "How this track is organised",
      blocks: [
        { kind: "prose", md: "Each pattern chapter that follows is built to the same depth as this one:\n\n1. **The problem** — a concrete, realistic scenario and the naive solution.\n2. **Why the naive version hurts** — the specific principle it violates.\n3. **The core idea and structure** — intent, participants, UML.\n4. **A complete Java implementation** — production-flavoured, explained line by line.\n5. **How it behaves internally** — the execution flow traced step by step.\n6. **Modern Java & Spring** — lambdas, DI, and where the JDK itself uses it.\n7. **Comparisons** — against the patterns it's most often confused with.\n8. **Edge cases, failures, thread-safety, and when NOT to use it.**\n9. **Exercises and interview questions** with hidden solutions.\n\nWe start with **Strategy** — the most fundamental behavioural pattern, the one most other patterns build on, and the one most likely to appear (often unnamed) in your interviews." },
      ],
    },
  ],
  outcomes: {
    explain: ["What a design pattern is and is not", "The three families and what problem each addresses", "How patterns embody OCP and DIP", "Why over-using patterns is harmful"],
    implement: ["Map a code symptom to a candidate pattern", "Justify introducing — or refusing — a pattern using YAGNI"],
    gaps: ["Treating UML as a recipe to copy exactly", "Reaching for a pattern before the second variation exists", "Not knowing which patterns Spring already provides"],
  },
  exercises: [
    { level: "Understand", prompt: "Classify each into creational / structural / behavioral: **Builder**, **Observer**, **Adapter**, **Factory Method**, **Decorator**, **Strategy**.", solution: "Creational: Builder, Factory Method. Structural: Adapter, Decorator. Behavioral: Observer, Strategy. The test: Builder/Factory are about *making* objects; Adapter/Decorator about *arranging/wrapping* them; Observer/Strategy about *behaviour and collaboration*." },
    { level: "Design", prompt: "You see a service with a `switch (country)` block computing tax, duplicated in three methods. Name the smell, the principle violated, and the pattern that fixes it — and state the one condition under which you'd leave the switch alone.", hint: "What has to change every time a new country is added?", solution: "Smell: repeated type-switch. Principle: **Open/Closed** — every new country edits existing code. Fix: **Strategy** — a `TaxPolicy` interface with one implementation per country, selected via a map/factory. Leave the switch alone if the set of countries is tiny, closed, and genuinely never changes — then a `switch` (ideally a single one, or Java 21 pattern-matching switch) is simpler than four classes." },
    { level: "Understand", prompt: "Explain to a junior why `interface PaymentGateway` with a single implementation `StripeGateway` might still be justified — and when it is just noise.", solution: "Justified when: you need to **mock** it in tests, you have **concrete** plans for a second provider, or it marks a real architectural **seam** (DIP boundary to an external system). Noise when: it's an internal value object with one impl, no test or boundary reason — then the interface only adds a file to open. The deciding factor is whether the abstraction earns its indirection." },
  ],
  interview: [
    { q: "What is a design pattern, and why do we use them?", a: "A named, reusable solution to a recurring object-oriented design problem — a solution *shape*, not code. We use them for two reasons: they encode proven solutions so we don't rediscover them, and they give teams a shared vocabulary so design intent is communicated in a word. They typically make a design satisfy OCP and DIP, so it's open to extension without modification.", bar: "An SDE1 recites a definition. An SDE2 stresses *communication value* and *when not to use them*, showing judgment rather than memorisation." },
    { q: "Are design patterns still relevant with lambdas and Spring?", a: "Yes, but how they *look* changed. Lambdas remove the boilerplate of class-per-behaviour patterns (Strategy, Command, simple Factory become functional interfaces). Spring's container implements Singleton and Factory for you via DI. So the patterns' *intent* is as relevant as ever; the hand-written scaffolding is often unnecessary. Recognising which patterns your framework already provides is part of using them well.", bar: "Mentioning that the framework *is* an implementation of certain patterns (DI = Factory + Singleton) is the senior signal." },
    { q: "When would you avoid a pattern?", a: "When the variation it abstracts over doesn't exist yet and isn't concretely planned — YAGNI. Patterns add indirection, which is a real cost to readers. A single `if` beats a four-class hierarchy for a one-off decision. I introduce the pattern when the second case actually arrives or there's strong evidence it's imminent.", bar: "Naming the cost (indirection, cognitive load) and tying the decision to *concrete* future need, not vague possibility." },
  ],
  references: [
    { title: "Design Patterns: Elements of Reusable OO Software (GoF)", url: "https://en.wikipedia.org/wiki/Design_Patterns", note: "The original 1994 catalogue of 23 patterns." },
    { title: "Refactoring.Guru — Design Patterns", url: "https://refactoring.guru/design-patterns", note: "Clear diagrams and problem framing for every GoF pattern." },
    { title: "Refactoring.Guru — What's a design pattern?", url: "https://refactoring.guru/design-patterns/what-is-pattern" },
  ],
};

/* ════════════════════════════════════════════════════════════════════
   CHAPTER 1 — Strategy
   ════════════════════════════════════════════════════════════════════ */

const STRATEGY: DeepDive = {
  id: "dp-strategy",
  title: "Strategy: swap an algorithm at run time",
  minutes: 26,
  goal: "Replace branching behaviour with interchangeable, injectable algorithms — and know how it differs from State, Factory and Template Method.",
  prereqs: ["Interfaces & polymorphism", "Dependency injection basics", "Foundations chapter"],
  sections: [
    {
      heading: "The problem: a shipping-cost calculator that keeps growing",
      blocks: [
        { kind: "prose", md: "You're building checkout. Shipping cost depends on the method the customer picks. The first version is honest and direct:" },
        {
          kind: "code",
          caption: "Naive v1 — a switch on the shipping method.",
          code: `public class ShippingCalculator {
    public BigDecimal cost(Cart cart, ShippingMethod method) {
        switch (method) {
            case STANDARD:
                return BigDecimal.valueOf(5);
            case EXPRESS:
                return BigDecimal.valueOf(5)
                    .add(cart.weightKg().multiply(BigDecimal.valueOf(2)));
            case SAME_DAY:
                return BigDecimal.valueOf(20)
                    .add(cart.weightKg().multiply(BigDecimal.valueOf(3)));
            default:
                throw new IllegalArgumentException("Unknown method " + method);
        }
    }
}`,
        },
        { kind: "prose", md: "This works. Ship it. The problem only appears *over time*. Next sprint: add INTERNATIONAL shipping (depends on destination zone). Then: a FREE tier for orders over a threshold. Then: a promotional carrier with its own rules. Each change edits this method. Then marketing wants to A/B test two express-pricing formulas simultaneously — now a single `switch` can't even express the requirement, because the choice isn't a fixed enum anymore." },
      ],
    },
    {
      heading: "Why the naive version hurts",
      blocks: [
        { kind: "prose", md: "Name the damage precisely — this is what an interviewer wants to hear:\n\n- **Open/Closed violation.** Every new shipping method *modifies* `ShippingCalculator`. Code that was tested and working is reopened and risked on every change.\n- **Single Responsibility erosion.** One class now knows the pricing rules of every carrier. Its reasons to change multiply.\n- **Poor testability.** To test express pricing you instantiate the whole calculator and route through the switch. You can't unit-test one algorithm in isolation.\n- **No runtime flexibility.** The algorithm is chosen by a hard-coded `switch`. You can't pick it from config, inject a test double, or hold two variants at once for an experiment.\n- **Duplication risk.** The `weight × rate` logic is copy-pasted across cases and will drift." },
        { kind: "callout", tone: "info", title: "The root cause", md: "A single object is trying to *be* many algorithms. The fix is to make each algorithm its **own object** behind a common interface, and let the calculator *hold one* instead of *branching between all*. That is the Strategy pattern — and you can derive it purely from \"program to an interface\" + \"favour composition.\"" },
      ],
    },
    {
      heading: "The core idea and structure",
      blocks: [
        { kind: "prose", md: "**Intent (GoF):** *Define a family of algorithms, encapsulate each one, and make them interchangeable. Strategy lets the algorithm vary independently from the clients that use it.*\n\nThree participants:\n\n- **Strategy** — the interface common to all algorithms (`ShippingStrategy`). The context talks only to this.\n- **Concrete Strategy** — each algorithm as its own class (`StandardShipping`, `ExpressShipping`, …).\n- **Context** — the object that holds a Strategy reference and delegates to it (`ShippingCalculator`). It doesn't know *which* concrete strategy it has." },
        {
          kind: "diagram",
          caption: "Strategy: the Context depends only on the interface; each algorithm is a concrete strategy.",
          height: 360,
          uml: {
            classes: [
              { name: "ShippingCalculator", stereotype: "Context", members: ["-strategy: ShippingStrategy", "+cost(Cart): BigDecimal"] },
              { name: "ShippingStrategy", stereotype: "interface", members: ["+cost(Cart): BigDecimal"] },
              { name: "StandardShipping", members: ["+cost(Cart)"] },
              { name: "ExpressShipping", members: ["+cost(Cart)"] },
              { name: "SameDayShipping", members: ["+cost(Cart)"] },
            ],
            relations: [
              ["ShippingCalculator", "ShippingStrategy", "has-a"],
              ["StandardShipping", "ShippingStrategy", "implements"],
              ["ExpressShipping", "ShippingStrategy", "implements"],
              ["SameDayShipping", "ShippingStrategy", "implements"],
            ],
          },
        },
        { kind: "prose", md: "The crucial arrow is **Context → Strategy interface** (\"has-a\"). The context is *composed with* an algorithm, not *branching among* algorithms. Adding SameDaySaver tomorrow means adding one class and zero edits to the context — OCP achieved." },
      ],
    },
    {
      heading: "A complete Java implementation",
      blocks: [
        { kind: "code", caption: "Step 1 — the Strategy interface.", code: `public interface ShippingStrategy {
    BigDecimal cost(Cart cart);
}` },
        { kind: "code", caption: "Step 2 — each algorithm as its own, independently testable class.", code: `public final class StandardShipping implements ShippingStrategy {
    public BigDecimal cost(Cart cart) {
        return BigDecimal.valueOf(5);
    }
}

public final class ExpressShipping implements ShippingStrategy {
    private final BigDecimal perKg;
    public ExpressShipping(BigDecimal perKg) { this.perKg = perKg; }   // strategies can carry config

    public BigDecimal cost(Cart cart) {
        return BigDecimal.valueOf(5).add(cart.weightKg().multiply(perKg));
    }
}

public final class SameDayShipping implements ShippingStrategy {
    public BigDecimal cost(Cart cart) {
        return BigDecimal.valueOf(20).add(cart.weightKg().multiply(BigDecimal.valueOf(3)));
    }
}` },
        { kind: "code", caption: "Step 3 — the Context holds a strategy and delegates. No switch anywhere.", code: `public class ShippingCalculator {
    private ShippingStrategy strategy;

    public ShippingCalculator(ShippingStrategy strategy) {   // inject the choice
        this.strategy = Objects.requireNonNull(strategy);
    }

    public void setStrategy(ShippingStrategy strategy) {     // or swap at runtime
        this.strategy = Objects.requireNonNull(strategy);
    }

    public BigDecimal cost(Cart cart) {
        return strategy.cost(cart);                          // delegate — context stays tiny
    }
}` },
        { kind: "code", caption: "Step 4 — the client composes the behaviour it wants.", code: `ShippingCalculator calc = new ShippingCalculator(new ExpressShipping(BigDecimal.valueOf(2)));
BigDecimal price = calc.cost(cart);          // express pricing

calc.setStrategy(new StandardShipping());    // swap algorithm at runtime
BigDecimal flat = calc.cost(cart);           // now flat pricing` },
        { kind: "callout", tone: "success", title: "What we bought", md: "Adding a carrier = add one class. Testing express pricing = `new ExpressShipping(..).cost(cart)` with no calculator at all. Running an A/B test = construct two calculators with two strategies. All three were impossible — or ugly — with the switch." },
      ],
    },
    {
      heading: "How it behaves internally (execution trace)",
      blocks: [
        { kind: "trace", caption: "A call to calc.cost(cart) with an ExpressShipping strategy.", steps: [
          "Client calls `calc.cost(cart)`. The context holds a reference whose *static* type is `ShippingStrategy` but whose *runtime* type is `ExpressShipping`.",
          "The context does **not** inspect the type. It calls `strategy.cost(cart)` — a single polymorphic (virtual) dispatch.",
          "The JVM resolves the call via the object's method table to `ExpressShipping.cost`. This is the same mechanism as any interface call — no reflection, no cost beyond a normal virtual call.",
          "`ExpressShipping.cost` runs its own formula using its own `perKg` field, returns a `BigDecimal`.",
          "Control returns to the context, which returns the value unchanged. The context never knew which algorithm ran.",
        ] },
        { kind: "prose", md: "The \"magic\" is ordinary polymorphism. Strategy is not a language feature — it's a *discipline* of using polymorphism to represent interchangeable algorithms as objects. That's why it costs nothing at runtime beyond one virtual dispatch." },
      ],
    },
    {
      heading: "Modern Java: a strategy is a lambda",
      blocks: [
        { kind: "prose", md: "`ShippingStrategy` has a single abstract method, so it's a **functional interface**. That means every concrete strategy can be a lambda or method reference — no class needed for simple cases." },
        { kind: "code", caption: "The same strategies as lambdas.", code: `ShippingStrategy standard = cart -> BigDecimal.valueOf(5);
ShippingStrategy express  = cart -> BigDecimal.valueOf(5)
        .add(cart.weightKg().multiply(BigDecimal.valueOf(2)));

ShippingCalculator calc = new ShippingCalculator(express);` },
        { kind: "callout", tone: "info", title: "You already use Strategy constantly", md: "`Comparator<T>` is the textbook Strategy in the JDK — `list.sort(comparator)` lets the sorting algorithm's *comparison* vary independently of the sort. `Collections.sort`, `Stream.filter(Predicate)`, `Stream.map(Function)`, and `ThreadPoolExecutor`'s `RejectedExecutionHandler` are all Strategy. When an interviewer asks for an example, cite `Comparator` — it proves you see the pattern in real APIs, not just slides." },
        { kind: "prose", md: "**When to still use a class instead of a lambda:** when the strategy needs state/configuration (like `ExpressShipping`'s `perKg`), a name for readability, its own tests, or dependency injection. Lambdas shine for small, stateless, locally-defined algorithms." },
      ],
    },
    {
      heading: "Strategy in Spring: inject a map of strategies",
      blocks: [
        { kind: "prose", md: "In a real backend the open question is *how does the context get the right strategy at runtime?* For a user-chosen value (shipping method, payment type), the idiomatic Spring answer is to let the container collect every implementation and look it up by key — no hand-written factory or switch." },
        { kind: "code", caption: "Each strategy is a bean that declares the key it serves.", code: `public interface ShippingStrategy {
    ShippingMethod method();        // the key this strategy handles
    BigDecimal cost(Cart cart);
}

@Component
class ExpressShipping implements ShippingStrategy {
    public ShippingMethod method() { return ShippingMethod.EXPRESS; }
    public BigDecimal cost(Cart cart) { /* ... */ }
}` },
        { kind: "code", caption: "Spring injects all implementations; index them once by key.", code: `@Service
public class ShippingService {
    private final Map<ShippingMethod, ShippingStrategy> strategies;

    public ShippingService(List<ShippingStrategy> all) {   // Spring injects every bean
        this.strategies = all.stream()
            .collect(Collectors.toMap(ShippingStrategy::method, s -> s));
    }

    public BigDecimal cost(Cart cart, ShippingMethod method) {
        ShippingStrategy s = strategies.get(method);
        if (s == null) throw new UnsupportedShippingException(method);
        return s.cost(cart);
    }
}` },
        { kind: "callout", tone: "success", title: "The payoff", md: "Adding SAME_DAY is now a *new file* annotated `@Component`. `ShippingService` is never touched, never re-tested, never risked. This map-of-strategies idiom is one of the highest-value things to show in an LLD interview — it's Strategy + Factory + OCP + DI in ten lines." },
      ],
    },
    {
      heading: "Strategy vs the patterns it's confused with",
      blocks: [
        { kind: "prose", md: "Interviewers probe these boundaries because they separate memorisation from understanding." },
        { kind: "prose", md: "**Strategy vs State** — structurally almost identical (context delegates to an interface). The difference is *intent and who drives the switch*:\n\n- **Strategy**: the client picks the algorithm; strategies are independent and unaware of each other; the choice usually doesn't change on its own.\n- **State**: the object's behaviour changes with its *internal state*, and states often **transition to each other** (a `PaidOrder` becomes a `ShippedOrder`). The object drives its own transitions.\n\nRule of thumb: if the implementations know about and switch to one another, it's State; if they're independent and chosen from outside, it's Strategy." },
        { kind: "prose", md: "**Strategy vs Factory** — they solve different halves and often pair up. A **Factory** *creates* an object; a **Strategy** *is* a behaviour you plug in. You frequently use a factory (or Spring's map) to *produce* the right strategy. They're collaborators, not alternatives." },
        { kind: "prose", md: "**Strategy vs Template Method** — both vary an algorithm, but via different mechanisms:\n\n- **Template Method** uses **inheritance**: a base class fixes the algorithm's skeleton and subclasses override specific steps. The variation is chosen at *compile time* by which subclass you instantiate.\n- **Strategy** uses **composition**: the whole algorithm is an injected object, swappable at *run time*.\n\nPrefer Strategy when you need runtime flexibility or want to avoid inheritance; Template Method when there's a genuine fixed skeleton with a few holes." },
        {
          kind: "diagram",
          caption: "Template Method (inheritance, compile-time) vs Strategy (composition, run-time).",
          height: 300,
          uml: {
            classes: [
              { name: "AbstractSort", stereotype: "Template Method", members: ["+sort()", "#compare()  «override»"] },
              { name: "NameSort", members: ["#compare()"] },
              { name: "Context", stereotype: "Strategy", members: ["-s: Comparator", "+sort()"] },
              { name: "Comparator", stereotype: "interface", members: ["+compare()"] },
            ],
            relations: [
              ["NameSort", "AbstractSort", "extends"],
              ["Context", "Comparator", "has-a (runtime)"],
            ],
          },
        },
      ],
    },
    {
      heading: "Edge cases, failures and thread-safety",
      blocks: [
        { kind: "prose", md: "The depth questions that separate SDE2 from SDE1:" },
        { kind: "callout", tone: "danger", title: "Thread-safety of strategies", md: "A strategy injected as a Spring singleton is shared by **every request thread**. If a strategy keeps **mutable per-call state in a field**, concurrent requests corrupt each other — a classic production race. Keep strategies **stateless** (compute from the argument, like `cost(cart)`), or make any configuration **immutable** and set once at construction (like `ExpressShipping`'s final `perKg`). Stateless strategies are free to share." },
        { kind: "prose", md: "- **Null / unknown strategy.** Selecting by a key that has no strategy must fail loudly (a typed exception → HTTP 4xx), never silently return null or a default that hides a bug. Validate at the lookup.\n- **Strategy explosion.** Dozens of near-identical strategies is a smell. If they differ only by a number, you probably want *one* parameterised strategy (config-driven), not twenty classes.\n- **A default / Null Object.** When \"no strategy\" is a valid case, a **Null Object** strategy (returns zero cost, does nothing) is cleaner than scattering null checks.\n- **Context leaking into strategies.** If a strategy needs lots of the context's internals, passing them all is awkward — sometimes a sign the boundary is drawn wrong, or that Template Method fits better." },
      ],
    },
    {
      heading: "Trade-offs and when NOT to use it",
      blocks: [
        { kind: "prose", md: "**Benefits:** eliminates type-switching; OCP for new behaviours; each algorithm independently testable; runtime swapping and A/B testing; composition over inheritance.\n\n**Costs:** more classes/objects; the client must know enough to choose a strategy; overkill when there's one algorithm; indirection can obscure a trivial decision." },
        { kind: "callout", tone: "warn", title: "Don't use Strategy when…", md: "…there is exactly one algorithm and no concrete second on the horizon — a plain method is clearer. …the \"variation\" is a tiny branch used in one place — an `if` wins. …the set of behaviours is fixed and closed and you're on Java 21 — a **pattern-matching switch** over a sealed type can be clearer than a class hierarchy. The pattern earns its keep when variation is real, open-ended, or must be chosen at runtime." },
      ],
    },
  ],
  outcomes: {
    explain: ["The intent of Strategy and its three participants", "Why it satisfies OCP where a switch doesn't", "How it differs from State, Factory and Template Method", "Why strategies must be stateless when shared"],
    implement: ["Refactor a type-switch into injected strategies", "Wire a map-of-strategies in Spring keyed by a runtime value", "Express a simple strategy as a lambda / method reference"],
    gaps: ["Confusing Strategy with State (who drives the switch?)", "Putting mutable per-call state in a shared strategy", "Creating twenty classes that should be one parameterised strategy"],
  },
  exercises: [
    { level: "Implement", prompt: "Refactor a `DiscountService` with `switch (type)` over `PERCENTAGE`, `FLAT`, `BOGO` into Strategy. Give the interface and one concrete strategy, and show how the service selects one at runtime.", hint: "What's the common method signature? What does each need as input — the cart/order and maybe config?", solution: "Interface: `interface DiscountStrategy { Money apply(Order order); }`. Concrete: `class PercentageDiscount implements DiscountStrategy { private final BigDecimal pct; … Money apply(Order o){ return o.subtotal().multiply(pct); } }`. Selection: inject `List<DiscountStrategy>` into the service and build a `Map<DiscountType, DiscountStrategy>` keyed by a `type()` method on each strategy, then `map.get(type).apply(order)`. Adding BOGO is a new class, no service edit." },
    { level: "Debug", prompt: "A teammate's `ExpressShipping` strategy (a Spring singleton) has a field `private BigDecimal runningTotal;` it mutates inside `cost()` for logging. Under load, express prices are occasionally wrong. Diagnose and fix.", hint: "How many threads share one singleton bean?", solution: "The singleton is shared by all request threads; `runningTotal` is mutable shared state, so concurrent `cost()` calls interleave reads/writes — a data race producing wrong values. Fix: remove the mutable field. A strategy must be stateless (compute purely from its argument) or hold only immutable config set at construction. If a running total is genuinely needed, it belongs outside the strategy (e.g. a thread-safe metric), not in a shared instance field." },
    { level: "Design", prompt: "Marketing wants to run an A/B test: 50% of users get express-pricing formula A, 50% formula B, chosen per request by a feature flag. Show how Strategy makes this a one-line change and why a switch-based design couldn't.", solution: "With Strategy, pricing is an injected object, so you select it per request: `var strategy = flags.isOn(\"expr_b\", userId) ? expressB : expressA; calc.cost(cart, strategy);` — two strategies coexist and the choice is data. A switch hard-codes a single formula per enum value, so holding *two* express formulas simultaneously isn't expressible without adding fake enum values and branching — the choice can't be data-driven per request." },
    { level: "Refactor", prompt: "You have 12 shipping strategies that differ only in a flat base fee and a per-kg rate. Is 12 classes right? Propose a better design and state the trade-off.", solution: "Twelve near-identical classes is strategy explosion. Collapse to **one** parameterised strategy: `class LinearShipping implements ShippingStrategy { LinearShipping(BigDecimal base, BigDecimal perKg){…} cost = base + weight*perKg; }`, configured from data (a DB table or config). Trade-off: you lose the ability to give each a unique *name/type* and bespoke logic — so keep distinct classes only for carriers whose logic genuinely differs, and parameterise the ones that are just different numbers." },
  ],
  interview: [
    { q: "Explain the Strategy pattern with a real example.", a: "Strategy defines a family of interchangeable algorithms behind a common interface and lets a context hold one and delegate to it, so the algorithm varies independently of the client. Real example: `Comparator` in Java — `list.sort(cmp)` lets the comparison algorithm vary without changing the sort. In a backend, shipping or discount calculation: an interface with one implementation per method, selected at runtime, instead of a growing switch.", bar: "Citing a JDK example (`Comparator`) and tying it to OCP, rather than only describing shapes, marks the SDE2 answer." },
    { q: "How is Strategy different from the State pattern?", a: "Structurally they're nearly identical — a context delegating to an interface. The difference is intent and control of switching. In Strategy the client picks the algorithm; implementations are independent and don't know about each other; the choice is usually stable. In State the object's behaviour changes with its internal state and the states transition *to each other* (the object drives its own transitions). Litmus test: if implementations switch to one another, it's State; if chosen from outside and independent, it's Strategy.", bar: "The SDE1 says 'they look the same.' The SDE2 pinpoints *who drives the transition* and whether implementations reference each other." },
    { q: "How do you choose the right strategy at runtime in a Spring app, for a user-selected value?", a: "Give each strategy a `type()`/`supports()` key and make it a `@Component`. Inject `List<Strategy>` into the service and index them into a `Map<Key, Strategy>` in the constructor; look up by the user's value and throw a typed exception on a miss. This is Strategy + Factory + DI together: adding a new behaviour is a new bean with zero edits to the service.", bar: "Knowing Spring injects all implementations of an interface as a `List`, and turning that into a keyed map, is a concrete senior signal." },
    { q: "What thread-safety concern does Strategy introduce in a web app?", a: "Strategies are usually singletons shared by all request threads. Any mutable per-call state in a strategy field is a data race. Keep strategies stateless — compute purely from the method arguments — or hold only immutable configuration set at construction. Stateless strategies are safe to share without locks.", bar: "Spotting the singleton-sharing race unprompted is exactly the production judgment SDE2 screens for." },
  ],
  references: [
    { title: "Refactoring.Guru — Strategy", url: "https://refactoring.guru/design-patterns/strategy", note: "Problem, structure, and pseudocode." },
    { title: "Comparator (Java SE API)", url: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Comparator.html", note: "The JDK's canonical Strategy." },
    { title: "Oracle — Functional interfaces & lambdas", url: "https://docs.oracle.com/javase/tutorial/java/javaOO/lambdaexpressions.html", note: "Why a single-method Strategy becomes a lambda." },
  ],
};

export const DESIGN_PATTERN_DIVES: DeepDive[] = [FOUNDATIONS, STRATEGY];
