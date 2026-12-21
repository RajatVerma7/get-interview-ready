import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   BEHAVIORAL — Observer, Command, State, Template Method,
                Chain of Responsibility, Iterator, Mediator
   (Strategy lives in design-patterns.ts)
   ════════════════════════════════════════════════════════════════════ */

const OBSERVER: DeepDive = {
  id: "dp-observer",
  title: "Observer: notify many objects when one changes",
  minutes: 26,
  goal: "Decouple an event source from the code that reacts to it, and understand sync vs async delivery, ordering, failures and memory leaks — up to Spring events and Kafka.",
  prereqs: ["Interfaces & polymorphism", "Strategy chapter", "Basic threading"],
  sections: [
    {
      heading: "The problem: one change, many reactions",
      blocks: [
        { kind: "prose", md: "When an order is placed, several things must happen: send a confirmation email, update analytics, award loyalty points, notify the warehouse. The direct approach:" },
        {
          kind: "code",
          caption: "Naive — the order service calls every interested party itself.",
          code: `public void placeOrder(Order order) {
    orderRepository.save(order);
    emailService.sendConfirmation(order);
    analytics.track("order_placed", order);
    loyalty.award(order.userId(), order.total());
    warehouse.notifyNewOrder(order);
    // next sprint: fraud scoring, recommendations, CRM sync...
}`,
        },
        { kind: "prose", md: "`OrderService` now depends on every team's service. Adding a reaction edits checkout code. If the analytics call throws, the warehouse is never notified. Testing checkout requires mocking five unrelated services. The **source of the event** is tightly coupled to **everyone who cares about it**." },
      ],
    },
    {
      heading: "The core idea and structure",
      blocks: [
        { kind: "prose", md: "**Intent (GoF):** *Define a one-to-many dependency between objects so that when one object changes state, all its dependents are notified and updated automatically.*\n\n- **Subject** (publisher) — keeps a list of observers and offers `subscribe`/`unsubscribe`; on a change it calls `notify` on each.\n- **Observer** (subscriber) — an interface with one callback, e.g. `onOrderPlaced(event)`.\n- **Concrete Observers** — each reacts in its own way.\n\nThe subject knows only the Observer **interface**, never concrete classes. New reactions are added by subscribing, with zero edits to the subject." },
        {
          kind: "diagram",
          caption: "Observer: the subject depends only on the listener interface.",
          height: 360,
          uml: {
            classes: [
              { name: "OrderEvents", stereotype: "Subject", members: ["-listeners: List<OrderListener>", "+subscribe(l)", "+publish(event)"] },
              { name: "OrderListener", stereotype: "interface", members: ["+onOrderPlaced(event)"] },
              { name: "EmailListener", members: ["+onOrderPlaced(e)"] },
              { name: "LoyaltyListener", members: ["+onOrderPlaced(e)"] },
              { name: "WarehouseListener", members: ["+onOrderPlaced(e)"] },
            ],
            relations: [
              ["OrderEvents", "OrderListener", "notifies *"],
              ["EmailListener", "OrderListener", "implements"],
              ["LoyaltyListener", "OrderListener", "implements"],
              ["WarehouseListener", "OrderListener", "implements"],
            ],
          },
        },
      ],
    },
    {
      heading: "A complete Java implementation",
      blocks: [
        { kind: "code", caption: "Event, listener interface and subject.", code: `public record OrderPlaced(String orderId, String userId, Money total, Instant at) {}

@FunctionalInterface
public interface OrderListener {
    void onOrderPlaced(OrderPlaced event);
}

public final class OrderEvents {
    private final List<OrderListener> listeners = new CopyOnWriteArrayList<>();   // safe to iterate while others subscribe

    public Runnable subscribe(OrderListener l) {
        listeners.add(l);
        return () -> listeners.remove(l);          // handle to unsubscribe
    }

    public void publish(OrderPlaced event) {
        for (OrderListener l : listeners) {
            try {
                l.onOrderPlaced(event);
            } catch (RuntimeException ex) {        // one bad listener must not stop the rest
                log.error("listener {} failed for {}", l, event.orderId(), ex);
            }
        }
    }
}` },
        { kind: "code", caption: "The order service only publishes a fact.", code: `public void placeOrder(Order order) {
    orderRepository.save(order);
    events.publish(new OrderPlaced(order.id(), order.userId(), order.total(), Instant.now()));
}

// wiring (or Spring does it for you)
events.subscribe(e -> emailService.sendConfirmation(e.orderId()));
events.subscribe(e -> loyalty.award(e.userId(), e.total()));` },
        { kind: "callout", tone: "success", title: "What we bought", md: "Checkout knows nothing about email, loyalty or the warehouse. A new team adds a listener without touching checkout. A failing listener is isolated. Checkout's test only asserts that one event was published." },
      ],
    },
    {
      heading: "How it behaves internally (execution trace)",
      blocks: [
        { kind: "trace", caption: "events.publish(orderPlaced) with three listeners (synchronous).", steps: [
          "`placeOrder` saves the order and calls `publish(event)` on the **same thread**.",
          "`publish` takes a snapshot iterator of the `CopyOnWriteArrayList`, so subscriptions added concurrently don't cause `ConcurrentModificationException`.",
          "Listener 1 (email) runs to completion. If it takes 800 ms, the HTTP request waits 800 ms.",
          "Listener 2 throws. The try/catch logs it and moves on; listener 3 still runs.",
          "`publish` returns, then `placeOrder` returns. With synchronous delivery, **total latency = sum of all listeners**, and everything ran inside the caller's transaction (if any).",
        ] },
        { kind: "callout", tone: "warn", title: "Sync vs async is the big design decision", md: "**Synchronous**: simple, ordered, same transaction — but slow listeners slow the publisher and a crash mid-loop loses later notifications. **Asynchronous** (executor or message broker): the publisher is fast and isolated — but ordering, retries, duplicates and 'did the listener see a committed order?' become your problem." },
      ],
    },
    {
      heading: "Observer in Spring and at system scale",
      blocks: [
        { kind: "code", caption: "Spring application events.", code: `// publish
@Service
class OrderService {
    private final ApplicationEventPublisher publisher;
    @Transactional
    public void placeOrder(Order o) {
        repo.save(o);
        publisher.publishEvent(new OrderPlaced(o.id(), o.userId(), o.total(), Instant.now()));
    }
}

// subscribe — only AFTER the transaction commits, on another thread
@Component
class LoyaltyListener {
    @Async
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void on(OrderPlaced e) { loyalty.award(e.userId(), e.total()); }
}` },
        { kind: "prose", md: "A plain `@EventListener` runs synchronously inside the publisher's transaction. If the transaction then rolls back, the email has already gone out for an order that doesn't exist. `@TransactionalEventListener(AFTER_COMMIT)` fixes that, and `@Async` takes it off the request thread.\n\n**Across services** the same idea becomes **publish/subscribe messaging**: the order service publishes `OrderPlaced` to a Kafka topic; email, loyalty and warehouse are independent consumer groups. To avoid losing events between the DB commit and the publish, use the **transactional outbox** pattern (write the event to an outbox table in the same transaction; a relay publishes it)." },
        { kind: "callout", tone: "info", title: "Observer vs Pub/Sub", md: "In classic Observer the subject **holds direct references** to its observers and calls them. In Pub/Sub a **broker** sits between them: publishers and subscribers don't know each other exist, may run in different processes, and need not be online at the same time. Pub/Sub is Observer with an intermediary, adding durability and scale at the cost of eventual consistency." },
      ],
    },
    {
      heading: "Observer vs Mediator vs Chain",
      blocks: [
        { kind: "prose", md: "**vs Mediator** — Observer is one-to-many broadcast: the subject doesn't care what observers do. A Mediator holds the coordination **logic**: it receives a message from one colleague and decides which other colleagues to call and how.\n\n**vs Chain of Responsibility** — in a chain, a request goes to handlers **one at a time** and one may **stop** it. In Observer, **every** observer is notified and none can stop the others." },
      ],
    },
    {
      heading: "Edge cases, failures and thread-safety",
      blocks: [
        { kind: "callout", tone: "danger", title: "The lapsed listener memory leak", md: "The subject holds a strong reference to every observer. If a short-lived object (a UI screen, a per-session handler) subscribes and never unsubscribes, it can never be garbage-collected — and keeps receiving events. Always unsubscribe on teardown (return an unsubscribe handle, as above), or scope listeners to the subject's lifetime." },
        { kind: "prose", md: "- **ConcurrentModificationException**: a listener that unsubscribes itself during notification breaks a plain `ArrayList` iteration. `CopyOnWriteArrayList` (cheap reads, rare writes) is the standard fix.\n- **Re-entrancy**: a listener that publishes another event during notification can cause deep recursion or infinite loops.\n- **Ordering**: don't make correctness depend on listener order. If it must be ordered, use `@Order` explicitly or make it one listener.\n- **Async duplicates**: with brokers you get at-least-once delivery; listeners must be **idempotent** (e.g. dedupe on `orderId`).\n- **Event payload**: publish immutable events with the data listeners need. Don't pass mutable entities that listeners could change.\n- **When not to use**: when the caller actually needs the result of the reaction, or when there's exactly one reaction that's part of the same business operation — a direct call is clearer and easier to trace." },
      ],
    },
  ],
  outcomes: {
    explain: ["How Observer decouples a publisher from its reactions", "Sync vs async delivery trade-offs", "Observer vs Pub/Sub and when you need a broker", "Why @TransactionalEventListener(AFTER_COMMIT) exists"],
    implement: ["A thread-safe subject with isolated listener failures and unsubscribe handles", "Spring events with AFTER_COMMIT + @Async"],
    gaps: ["Forgetting to unsubscribe (memory leak)", "Sending side effects from a transaction that later rolls back", "Non-idempotent async listeners"],
  },
  exercises: [
    { level: "Debug", prompt: "Users receive 'order confirmed' emails for orders that don't exist. The email is sent from an `@EventListener` on `OrderPlaced`, published inside `@Transactional placeOrder()`. Explain and fix.", solution: "`@EventListener` runs synchronously during `publishEvent`, inside the still-open transaction. If something later in `placeOrder` throws, the transaction rolls back but the email has already been sent. Fix: `@TransactionalEventListener(phase = AFTER_COMMIT)` so the listener runs only after a successful commit, plus `@Async` to keep it off the request thread. For cross-service reliability, use a transactional outbox." },
    { level: "Implement", prompt: "Write a `StockTicker` subject where observers register for a specific symbol only, and slow observers must not delay others.", solution: "`final class StockTicker { private final Map<String, List<PriceListener>> bySymbol = new ConcurrentHashMap<>(); private final ExecutorService pool = Executors.newVirtualThreadPerTaskExecutor(); public Runnable subscribe(String sym, PriceListener l){ bySymbol.computeIfAbsent(sym, k -> new CopyOnWriteArrayList<>()).add(l); return () -> bySymbol.getOrDefault(sym, List.of()).remove(l); } public void publish(String sym, BigDecimal price){ for (var l : bySymbol.getOrDefault(sym, List.of())) pool.submit(() -> { try { l.onPrice(sym, price); } catch (RuntimeException e){ log.warn(\"listener failed\", e); } }); } }`. Async per-listener delivery isolates slow ones; note that per-symbol ordering is no longer guaranteed unless you use one serial executor per listener." },
    { level: "Design", prompt: "When would you move from in-process Observer (Spring events) to Kafka?", solution: "When listeners live in other services, when events must survive restarts (durability), when you need replay or multiple independent consumers at their own pace, or when load requires buffering. Costs: eventual consistency, at-least-once delivery (idempotent consumers), schema evolution, and the dual-write problem (solved with a transactional outbox)." },
  ],
  interview: [
    { q: "Explain the Observer pattern with a backend example.", a: "Observer defines a one-to-many dependency: a subject keeps a list of observers behind an interface and notifies all of them when something happens. In a backend, the order service publishes `OrderPlaced`; email, loyalty and warehouse listeners react independently. The publisher doesn't know them, so new reactions are added without editing checkout. In Spring that's `ApplicationEventPublisher` plus `@EventListener`; across services it's Kafka pub/sub.", bar: "Connecting in-process Observer to Spring events and to broker-based pub/sub." },
    { q: "What can go wrong with Observer?", a: "Synchronous delivery adds every listener's latency to the publisher; one throwing listener can stop the rest unless isolated; listeners that never unsubscribe leak memory; concurrent modification during iteration; re-entrant events causing loops; and with async delivery you face ordering, duplicates and transactional consistency — e.g. sending an email for an order whose transaction rolled back.", bar: "The rollback/side-effect problem and the lapsed-listener leak are senior signals." },
    { q: "Observer vs Pub/Sub?", a: "Observer: the subject holds direct references to observers and calls them, usually in-process and synchronously. Pub/Sub: a broker decouples them completely — they don't know each other, can be in different processes, and needn't be online at the same time. Pub/Sub adds durability and scale but brings eventual consistency and at-least-once semantics.", bar: "Naming the broker as the structural difference and its consequences." },
  ],
  references: [
    { title: "Refactoring.Guru — Observer", url: "https://refactoring.guru/design-patterns/observer" },
    { title: "Spring — Transaction-bound events", url: "https://docs.spring.io/spring-framework/reference/data-access/transaction/event.html", note: "@TransactionalEventListener." },
    { title: "microservices.io — Transactional outbox", url: "https://microservices.io/patterns/data/transactional-outbox.html" },
  ],
};

const COMMAND: DeepDive = {
  id: "dp-command",
  title: "Command: turn a request into an object",
  minutes: 22,
  goal: "Encapsulate an action as an object so it can be queued, logged, retried, scheduled and undone, separating who asks from who executes.",
  prereqs: ["Strategy chapter", "Functional interfaces (Runnable, Callable)"],
  sections: [
    {
      heading: "The problem: you need to do more with an action than just call it",
      blocks: [
        { kind: "prose", md: "A text editor's toolbar has Bold, Paste and Undo buttons; the same actions exist in menus and keyboard shortcuts. A job system must run 'send invoice' now, 'recompute report' at 2 AM, and retry failures. A bank must keep an audit log of every operation and be able to reverse some.\n\nIf the button directly calls `document.bold(selection)`, the action happens and is gone. You can't **queue** it, **log** it, **undo** it, **retry** it or **schedule** it, because there is no object representing it. The invoker is also coupled to the receiver's API." },
      ],
    },
    {
      heading: "The core idea and structure",
      blocks: [
        { kind: "prose", md: "**Intent (GoF):** *Encapsulate a request as an object, thereby letting you parameterize clients with different requests, queue or log requests, and support undoable operations.*\n\n- **Command** — interface with `execute()` (and optionally `undo()`).\n- **Concrete Command** — stores the **receiver** and the **parameters**, and calls the receiver in `execute()`.\n- **Receiver** — the object that does the real work (`Document`, `AccountService`).\n- **Invoker** — triggers commands without knowing what they do (a button, a job scheduler, an undo stack).\n- **Client** — creates commands and hands them to the invoker." },
        {
          kind: "diagram",
          caption: "Command: the invoker only knows execute()/undo().",
          height: 360,
          uml: {
            classes: [
              { name: "Editor", stereotype: "Invoker", members: ["-history: Deque<Command>", "+run(cmd)", "+undo()"] },
              { name: "Command", stereotype: "interface", members: ["+execute()", "+undo()"] },
              { name: "InsertTextCommand", members: ["-doc, -pos, -text", "+execute()", "+undo()"] },
              { name: "DeleteTextCommand", members: ["-doc, -pos, -removed", "+execute()", "+undo()"] },
              { name: "Document", stereotype: "Receiver", members: ["+insert(pos, s)", "+delete(pos, len)"] },
            ],
            relations: [
              ["Editor", "Command", "invokes"],
              ["InsertTextCommand", "Command", "implements"],
              ["DeleteTextCommand", "Command", "implements"],
              ["InsertTextCommand", "Document", "acts on"],
              ["DeleteTextCommand", "Document", "acts on"],
            ],
          },
        },
      ],
    },
    {
      heading: "A complete Java implementation (with undo)",
      blocks: [
        { kind: "code", caption: "Command interface and two concrete commands.", code: `public interface Command {
    void execute();
    void undo();
}

public final class InsertTextCommand implements Command {
    private final Document doc; private final int pos; private final String text;
    public InsertTextCommand(Document doc, int pos, String text) { this.doc = doc; this.pos = pos; this.text = text; }
    public void execute() { doc.insert(pos, text); }
    public void undo()    { doc.delete(pos, text.length()); }
}

public final class DeleteTextCommand implements Command {
    private final Document doc; private final int pos; private final int len;
    private String removed;                                  // captured during execute, needed by undo
    public DeleteTextCommand(Document doc, int pos, int len) { this.doc = doc; this.pos = pos; this.len = len; }
    public void execute() { removed = doc.substring(pos, pos + len); doc.delete(pos, len); }
    public void undo()    { doc.insert(pos, removed); }
}` },
        { kind: "code", caption: "The invoker keeps undo and redo stacks.", code: `public final class Editor {
    private final Deque<Command> undo = new ArrayDeque<>();
    private final Deque<Command> redo = new ArrayDeque<>();

    public void run(Command c) { c.execute(); undo.push(c); redo.clear(); }

    public void undo() {
        if (undo.isEmpty()) return;
        Command c = undo.pop(); c.undo(); redo.push(c);
    }

    public void redo() {
        if (redo.isEmpty()) return;
        Command c = redo.pop(); c.execute(); undo.push(c);
    }
}` },
      ],
    },
    {
      heading: "How it behaves internally (execution trace)",
      blocks: [
        { kind: "trace", caption: "Type 'Hello', delete 2 chars, then undo twice.", steps: [
          "`run(Insert(0, \"Hello\"))` → document is `Hello`; undo stack = [Insert].",
          "`run(Delete(3, 2))` → `execute()` captures `removed = \"lo\"`, document is `Hel`; undo stack = [Delete, Insert].",
          "`undo()` pops Delete, calls `undo()` → inserts `lo` at 3 → `Hello`; redo stack = [Delete].",
          "`undo()` pops Insert → deletes 5 chars at 0 → empty document; redo stack = [Insert, Delete].",
          "Every step was an object, so the editor could reverse it without knowing what 'insert' or 'delete' mean.",
        ] },
      ],
    },
    {
      heading: "Command in modern Java and backends",
      blocks: [
        { kind: "prose", md: "- **`Runnable` and `Callable` are commands.** `executor.submit(task)` — the executor is the invoker, the task is the command; it can be queued, run on another thread, scheduled (`ScheduledExecutorService`) or cancelled.\n- **Job queues**: a message like `{type: \"SEND_INVOICE\", invoiceId: 42}` on SQS/Kafka is a **serialized command**. Workers are invokers. This gives retries, rate limiting and durability.\n- **CQRS**: the 'C' is commands — `PlaceOrderCommand` objects handled by a `CommandHandler`, separate from queries.\n- **Spring Batch steps, Quartz jobs, `TaskExecutor`** — all command-style.\n- **Audit / event sourcing**: storing every command (or the event it produced) gives a complete history and the ability to replay." },
        { kind: "code", caption: "A durable command handled by a worker.", code: `public record SendInvoiceCommand(UUID commandId, long invoiceId) {}

@Component
class SendInvoiceHandler {
    @KafkaListener(topics = "commands.send-invoice")
    void handle(SendInvoiceCommand cmd) {
        if (!processed.markIfNew(cmd.commandId())) return;   // idempotency: safe on redelivery
        invoices.send(cmd.invoiceId());
    }
}` },
      ],
    },
    {
      heading: "Command vs Strategy vs Memento",
      blocks: [
        { kind: "prose", md: "**vs Strategy** — both wrap behaviour in an object. A **strategy** is *how* to do something (an interchangeable algorithm a context uses repeatedly). A **command** is *a specific request* to do something, carrying its parameters, usually executed once, possibly later, possibly undone.\n\n**vs Memento** — two ways to implement undo. Command stores **the operation and how to reverse it** (small, but every command needs a correct inverse). Memento stores **a snapshot of state** before the change (simple and always correct, but can be memory-heavy). Many editors combine them." },
      ],
    },
    {
      heading: "Edge cases and when NOT to use it",
      blocks: [
        { kind: "prose", md: "- **Undo correctness**: the inverse must restore exactly the prior state. Capture what you need during `execute()` (like `removed` above); don't compute it in `undo()` from current state, which may have changed.\n- **Non-reversible actions**: you can't 'unsend' an email or a payment. Model a **compensating command** (send a correction, issue a refund) instead of pretending to undo.\n- **Idempotency for queued commands**: queues redeliver. Give each command an id and make handlers idempotent.\n- **Memory**: unbounded undo history grows forever; cap it.\n- **When not to use**: if you only ever call the action immediately with no queueing, logging or undo, a direct method call (or a lambda) is enough." },
      ],
    },
  ],
  outcomes: {
    explain: ["Why turning a request into an object enables queueing, logging, retry and undo", "Command vs Strategy, Command vs Memento for undo", "Why Runnable/executors and job queues are Command"],
    implement: ["Undo/redo with two stacks", "An idempotent handler for a queued command"],
    gaps: ["Computing undo from current state instead of captured state", "Pretending irreversible actions can be undone instead of compensating"],
  },
  exercises: [
    { level: "Implement", prompt: "Implement `MacroCommand` that runs a list of commands as one, and undoes them correctly.", hint: "What order must undo use?", solution: "`final class MacroCommand implements Command { private final List<Command> steps; MacroCommand(List<Command> s){ steps = List.copyOf(s); } public void execute(){ steps.forEach(Command::execute); } public void undo(){ for (int i = steps.size() - 1; i >= 0; i--) steps.get(i).undo(); } }`. Undo runs in **reverse** order, because later steps may depend on earlier ones. For robustness, if step k fails during execute, undo steps k-1..0." },
    { level: "Design", prompt: "Design 'transfer money' as a command in a banking system that needs an audit trail and can be reversed by support staff.", solution: "`record TransferCommand(UUID id, AccountId from, AccountId to, Money amount, String requestedBy)` persisted before execution (audit). The handler executes it in a DB transaction, recording a ledger entry tied to the command id (idempotent). Reversal is a **new** `ReverseTransferCommand(originalId)` — a compensating transaction that creates opposite ledger entries — never a deletion of history." },
    { level: "Understand", prompt: "Explain how `ExecutorService` implements the Command pattern.", solution: "The client wraps work in a `Runnable`/`Callable` (the command, carrying everything it needs). The executor is the invoker: it queues tasks and runs them later on worker threads without knowing what they do. `Future` lets the client track or cancel the request. `ScheduledExecutorService` adds 'execute later', a classic Command benefit." },
  ],
  interview: [
    { q: "What is the Command pattern and what does it enable?", a: "It encapsulates a request — the receiver, the operation and its parameters — as an object with `execute()`. Because the request is now data, you can queue it, schedule it, log it, retry it, send it over a network and undo it. The invoker (a button, an executor, a queue consumer) is decoupled from the receiver. `Runnable` with an `ExecutorService` is the everyday Java example.", bar: "Listing what object-ification enables, with a JDK example." },
    { q: "How would you implement undo/redo?", a: "Each command implements `execute()` and `undo()`, capturing whatever it needs to reverse itself during execute. The invoker keeps an undo stack and a redo stack: run pushes to undo and clears redo; undo pops, reverses and pushes to redo; redo re-executes. Composite operations use a macro command undone in reverse order. Alternatively, Memento snapshots state.", bar: "Two stacks, clearing redo on new commands, reverse-order macro undo." },
    { q: "How does Command show up in distributed systems?", a: "As messages on queues: a serialized command is consumed by workers, which gives durability, retries and load levelling. In CQRS, writes are commands handled by command handlers. Because brokers redeliver, handlers must be idempotent using a command id. Irreversible effects are undone with compensating commands, as in sagas.", bar: "Idempotency and compensation." },
  ],
  references: [
    { title: "Refactoring.Guru — Command", url: "https://refactoring.guru/design-patterns/command" },
    { title: "ExecutorService (Java SE API)", url: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ExecutorService.html" },
  ],
};

const STATE: DeepDive = {
  id: "dp-state",
  title: "State: behaviour that changes with internal state",
  minutes: 24,
  goal: "Replace sprawling status checks with one class per state that owns its behaviour and its legal transitions — and know when an enum state machine is enough.",
  prereqs: ["Strategy chapter", "Enums and switch"],
  sections: [
    {
      heading: "The problem: status checks everywhere",
      blocks: [
        { kind: "prose", md: "An order moves through CREATED → PAID → SHIPPED → DELIVERED, and can be CANCELLED before shipping. Every operation checks the status:" },
        {
          kind: "code",
          caption: "Naive — every method branches on status.",
          code: `public void pay(Payment p) {
    if (status == CREATED) { charge(p); status = PAID; }
    else if (status == CANCELLED) throw new IllegalStateException("cancelled");
    else throw new IllegalStateException("already paid");
}

public void cancel() {
    if (status == CREATED) { status = CANCELLED; }
    else if (status == PAID) { refund(); status = CANCELLED; }
    else if (status == SHIPPED || status == DELIVERED) throw new IllegalStateException("too late");
}
// ship(), deliver(), returnItem() ... each with its own if-ladder`,
        },
        { kind: "prose", md: "The rules for one state (what PAID allows) are scattered across every method. Adding a state such as `RETURN_REQUESTED` means editing every method, and it's easy to forget one, creating an illegal transition. The lifecycle — the most important business rule — is nowhere visible in one place." },
      ],
    },
    {
      heading: "The core idea and structure",
      blocks: [
        { kind: "prose", md: "**Intent (GoF):** *Allow an object to alter its behavior when its internal state changes. The object will appear to change its class.*\n\n- **Context** — the object clients use (`Order`). Holds a reference to its current state object and delegates to it.\n- **State** — interface with one method per event (`pay`, `ship`, `cancel`).\n- **Concrete States** — one class per state (`CreatedState`, `PaidState`...). Each implements what's legal in that state and **decides the next state**.\n\nThe difference from Strategy: states **know about each other** and drive their own transitions." },
        {
          kind: "diagram",
          caption: "State: the context delegates; each state decides the next state.",
          height: 380,
          uml: {
            classes: [
              { name: "Order", stereotype: "Context", members: ["-state: OrderState", "+pay()", "+ship()", "+cancel()", "~transitionTo(s)"] },
              { name: "OrderState", stereotype: "interface", members: ["+pay(order)", "+ship(order)", "+cancel(order)"] },
              { name: "CreatedState", members: ["pay -> Paid", "cancel -> Cancelled"] },
              { name: "PaidState", members: ["ship -> Shipped", "cancel -> refund, Cancelled"] },
              { name: "ShippedState", members: ["deliver -> Delivered", "cancel -> error"] },
            ],
            relations: [
              ["Order", "OrderState", "has-a"],
              ["CreatedState", "OrderState", "implements"],
              ["PaidState", "OrderState", "implements"],
              ["ShippedState", "OrderState", "implements"],
            ],
          },
        },
      ],
    },
    {
      heading: "A complete Java implementation",
      blocks: [
        { kind: "code", caption: "State interface with safe defaults.", code: `public interface OrderState {
    String name();
    default void pay(Order o, Payment p) { throw illegal("pay"); }
    default void ship(Order o)           { throw illegal("ship"); }
    default void deliver(Order o)        { throw illegal("deliver"); }
    default void cancel(Order o)         { throw illegal("cancel"); }

    private IllegalStateException illegal(String action) {
        return new IllegalStateException("Cannot " + action + " an order in state " + name());
    }
}` },
        { kind: "code", caption: "Each state overrides only what it allows.", code: `public final class CreatedState implements OrderState {
    public String name() { return "CREATED"; }
    public void pay(Order o, Payment p) { o.charge(p); o.transitionTo(new PaidState()); }
    public void cancel(Order o)         { o.transitionTo(new CancelledState()); }
}

public final class PaidState implements OrderState {
    public String name() { return "PAID"; }
    public void ship(Order o)   { o.createShipment(); o.transitionTo(new ShippedState()); }
    public void cancel(Order o) { o.refund(); o.transitionTo(new CancelledState()); }
}

public final class ShippedState implements OrderState {
    public String name() { return "SHIPPED"; }
    public void deliver(Order o) { o.transitionTo(new DeliveredState()); }
    // cancel() not overridden -> default throws "Cannot cancel an order in state SHIPPED"
}` },
        { kind: "code", caption: "The context just delegates.", code: `public class Order {
    private OrderState state = new CreatedState();

    public void pay(Payment p) { state.pay(this, p); }
    public void ship()         { state.ship(this); }
    public void deliver()      { state.deliver(this); }
    public void cancel()       { state.cancel(this); }

    void transitionTo(OrderState next) {
        log.info("order {} {} -> {}", id, state.name(), next.name());
        this.state = next;
    }
    public String status() { return state.name(); }
}` },
      ],
    },
    {
      heading: "How it behaves internally (execution trace)",
      blocks: [
        { kind: "trace", caption: "order.pay(p), then order.cancel(), then order.ship().", steps: [
          "`pay(p)` → delegates to `CreatedState.pay` → charges → `transitionTo(PaidState)`. Status is now PAID.",
          "`cancel()` → delegates to `PaidState.cancel` → refunds → `transitionTo(CancelledState)`.",
          "`ship()` → delegates to `CancelledState.ship`, which doesn't override it → the default throws `Cannot ship an order in state CANCELLED`.",
          "No method in `Order` contains an `if (status == ...)`. Each state's rules sit in one class, and the transition log shows the full lifecycle.",
        ] },
      ],
    },
    {
      heading: "Persistence, enums and state machines in practice",
      blocks: [
        { kind: "prose", md: "**Persisting state**: databases store a status **column**, not an object. Store the state's `name()` and map it back on load (`OrderState.of(\"PAID\")`). Stateless state objects can be singletons, e.g. an enum." },
        { kind: "code", caption: "An enum-based state machine — often the best fit in Java.", code: `public enum OrderStatus {
    CREATED   { Set<OrderStatus> next() { return EnumSet.of(PAID, CANCELLED); } },
    PAID      { Set<OrderStatus> next() { return EnumSet.of(SHIPPED, CANCELLED); } },
    SHIPPED   { Set<OrderStatus> next() { return EnumSet.of(DELIVERED); } },
    DELIVERED { Set<OrderStatus> next() { return EnumSet.noneOf(OrderStatus.class); } },
    CANCELLED { Set<OrderStatus> next() { return EnumSet.noneOf(OrderStatus.class); } };

    abstract Set<OrderStatus> next();

    public OrderStatus moveTo(OrderStatus target) {
        if (!next().contains(target)) throw new IllegalStateException(this + " -> " + target + " not allowed");
        return target;
    }
}` },
        { kind: "prose", md: "Use the **enum transition table** when states differ mainly in *which transitions are legal*. Use **State classes** when each state has substantial **different behaviour** (different pricing, different side effects). For complex workflows (guards, nested states, timers) consider a library like **Spring Statemachine** or a workflow engine (Temporal, Camunda).\n\n**Concurrency**: two requests can both read PAID and both try to ship. Protect transitions with **optimistic locking** (`@Version`) or a conditional update: `UPDATE orders SET status='SHIPPED' WHERE id=? AND status='PAID'` and check the affected row count." },
      ],
    },
    {
      heading: "State vs Strategy",
      blocks: [
        { kind: "prose", md: "Same structure, different intent:\n\n| | Strategy | State |\n|---|---|---|\n| Who chooses the implementation | The client, from outside | The states themselves, via transitions |\n| Do implementations know each other | No | Yes (they create the next state) |\n| Changes over the object's life | Rarely | Constantly — that's the point |\n| Example | Shipping-cost algorithm | Order lifecycle, TCP connection, vending machine |" },
      ],
    },
    {
      heading: "Edge cases and when NOT to use it",
      blocks: [
        { kind: "prose", md: "- **Illegal transitions must fail loudly** with the current state and attempted action in the message — invaluable in production logs.\n- **Side effects before transition**: if `charge()` succeeds but the save fails, you've charged without recording PAID. Do both in one transaction, or use an outbox/idempotent payment ids.\n- **State explosion**: dozens of states with tiny differences → prefer a data-driven transition table.\n- **When not to use**: two or three states with one simple rule each — a field and a guard clause are clearer." },
      ],
    },
  ],
  outcomes: {
    explain: ["How State localises each state's rules and transitions", "State vs Strategy (who drives the switch)", "When an enum transition table beats State classes"],
    implement: ["State classes with default 'illegal' behaviour", "An enum state machine with legal transitions", "A race-safe transition with a conditional UPDATE"],
    gaps: ["Forgetting concurrent transitions", "Scattering status ifs instead of centralising the lifecycle"],
  },
  exercises: [
    { level: "Implement", prompt: "Model a vending machine with states Idle, HasCoin, Dispensing, OutOfStock and events insertCoin, selectItem, refund.", solution: "`interface VmState { default void insertCoin(VM m){ throw illegal(); } default void select(VM m, String item){ throw illegal(); } default void refund(VM m){ throw illegal(); } }`. Idle: insertCoin → HasCoin. HasCoin: select → if in stock, Dispensing (dispense then → Idle or OutOfStock if last item); refund → return coin, Idle. OutOfStock: insertCoin → return coin immediately. Each state overrides only legal events; the machine delegates." },
    { level: "Debug", prompt: "Two warehouse workers click 'Ship' on the same order at the same moment; two shipments are created. The code is `if (order.status()==PAID){ createShipment(); order.setStatus(SHIPPED); save(order); }`. Fix it.", solution: "Classic check-then-act race: both read PAID. Fix with an atomic conditional transition: `int n = jdbc.update(\"UPDATE orders SET status='SHIPPED' WHERE id=? AND status='PAID'\", id); if (n == 0) throw new IllegalStateException(\"already shipped\"); createShipment();` — or JPA `@Version` optimistic locking, which makes the second save fail with `OptimisticLockException`." },
    { level: "Understand", prompt: "A teammate says State and Strategy are the same pattern. How do you respond?", solution: "Structurally yes — context delegating to an interface. But intent differs: in Strategy the client selects an algorithm and the strategies are independent; in State the object's own state objects trigger transitions to one another as events occur. If implementations reference and switch to each other, it's State." },
  ],
  interview: [
    { q: "When would you use the State pattern?", a: "When an object's behaviour depends heavily on its current state and the same status checks appear in many methods — order lifecycles, payment flows, TCP connections, document approval. Each state becomes a class that implements what's legal in that state and decides the next state; the context delegates. Illegal operations fail loudly by default.", bar: "Mentioning the default-throws approach and lifecycle examples." },
    { q: "How do you persist and protect state transitions in a real system?", a: "Store the state name in a status column and rebuild the state object on load. Guard transitions against concurrency with optimistic locking (`@Version`) or a conditional `UPDATE ... WHERE status = 'PAID'` that checks the affected row count. Make side effects idempotent or use an outbox so a crash between effect and save doesn't corrupt state.", bar: "Bringing in concurrency and persistence, not just the class diagram." },
    { q: "Enum state machine or State classes?", a: "An enum with a transition table is concise and great when states differ mostly in which transitions are allowed. State classes are better when each state has substantially different behaviour. For complex workflows with timers, retries and long-running steps, use a workflow engine or Spring Statemachine.", bar: "Choosing based on how much behaviour varies." },
  ],
  references: [
    { title: "Refactoring.Guru — State", url: "https://refactoring.guru/design-patterns/state" },
    { title: "Spring Statemachine", url: "https://spring.io/projects/spring-statemachine" },
  ],
};

const TEMPLATE_METHOD: DeepDive = {
  id: "dp-template-method",
  title: "Template Method: fix the skeleton, vary the steps",
  minutes: 18,
  goal: "Put an algorithm's invariant sequence in a base class and let subclasses fill in specific steps, and know when to replace it with Strategy or callbacks.",
  prereqs: ["Inheritance & abstract classes", "Strategy chapter"],
  sections: [
    {
      heading: "The problem: same flow, different details, copied code",
      blocks: [
        { kind: "prose", md: "You import data from CSV, Excel and a partner API. Each importer does the same five things: open the source, parse records, validate them, save valid ones, write a summary. Only *open* and *parse* differ. Written separately, the validate/save/summary code is copy-pasted three times. When the rule 'skip records with negative amounts' changes, someone updates two of the three importers." },
      ],
    },
    {
      heading: "The core idea and structure",
      blocks: [
        { kind: "prose", md: "**Intent (GoF):** *Define the skeleton of an algorithm in an operation, deferring some steps to subclasses. Template Method lets subclasses redefine certain steps without changing the algorithm's structure.*\n\n- **Abstract Class** — has a `final` **template method** that calls steps in order. Steps are of three kinds:\n  - **abstract steps** subclasses must implement,\n  - **concrete steps** shared by all,\n  - **hooks**: optional steps with a default (often empty) implementation subclasses may override.\n- **Concrete Classes** — implement the abstract steps and optionally hooks." },
        {
          kind: "diagram",
          caption: "Template Method: the base class owns the sequence.",
          height: 320,
          uml: {
            classes: [
              { name: "DataImporter", stereotype: "abstract", members: ["+final importAll()", "#open()  «abstract»", "#parse()  «abstract»", "#validate()", "#afterImport()  «hook»"] },
              { name: "CsvImporter", members: ["#open()", "#parse()"] },
              { name: "ApiImporter", members: ["#open()", "#parse()", "#afterImport()"] },
            ],
            relations: [
              ["CsvImporter", "DataImporter", "extends"],
              ["ApiImporter", "DataImporter", "extends"],
            ],
          },
        },
      ],
    },
    {
      heading: "A complete Java implementation",
      blocks: [
        { kind: "code", caption: "The abstract class with a final template method.", code: `public abstract class DataImporter {

    /** The template method: final so subclasses can't reorder or skip steps. */
    public final ImportSummary importAll(Source src) {
        try (RecordStream in = open(src)) {
            int ok = 0, bad = 0;
            for (RawRecord raw : parse(in)) {
                Optional<Txn> txn = validate(raw);
                if (txn.isPresent()) { repo.save(txn.get()); ok++; } else bad++;
            }
            ImportSummary s = new ImportSummary(ok, bad);
            afterImport(s);                                  // hook
            return s;
        }
    }

    protected abstract RecordStream open(Source src);          // varies
    protected abstract Iterable<RawRecord> parse(RecordStream in); // varies

    protected Optional<Txn> validate(RawRecord r) {            // shared default
        return r.amount().signum() < 0 ? Optional.empty() : Optional.of(Txn.from(r));
    }

    protected void afterImport(ImportSummary s) { }            // hook: no-op by default
}` },
        { kind: "code", caption: "Subclasses fill in only what differs.", code: `public final class CsvImporter extends DataImporter {
    protected RecordStream open(Source s)            { return RecordStream.ofFile(s.path()); }
    protected Iterable<RawRecord> parse(RecordStream in) { return CsvParser.parse(in); }
}

public final class ApiImporter extends DataImporter {
    protected RecordStream open(Source s)            { return RecordStream.ofHttp(client, s.url()); }
    protected Iterable<RawRecord> parse(RecordStream in) { return JsonParser.records(in); }
    @Override protected void afterImport(ImportSummary s) { partnerApi.ack(s); }   // uses the hook
}` },
      ],
    },
    {
      heading: "How it behaves internally (execution trace)",
      blocks: [
        { kind: "trace", caption: "new ApiImporter().importAll(src).", steps: [
          "`importAll` is defined once in `DataImporter`; being `final`, it always runs the same sequence.",
          "`open(src)` is a virtual call → `ApiImporter.open` opens an HTTP stream.",
          "`parse(in)` → `ApiImporter.parse` yields records; `validate` runs the shared base-class rule for each.",
          "`afterImport(s)` → overridden in `ApiImporter`, so it acknowledges to the partner. `CsvImporter` inherits the empty hook.",
          "This is the **Hollywood Principle**: the base class calls the subclass ('don't call us, we'll call you'), not the other way round.",
        ] },
      ],
    },
    {
      heading: "Where you see it for real",
      blocks: [
        { kind: "prose", md: "- **`java.util.AbstractList`**: implement `get(i)` and `size()`, and you inherit `indexOf`, `contains`, `iterator`, `equals`... built on them.\n- **`java.io.InputStream.read(byte[], int, int)`** is built on the abstract `read()`.\n- **`HttpServlet.service()`** dispatches to `doGet`/`doPost` that you override.\n- **Spring's `JdbcTemplate`, `RestTemplate`, `TransactionTemplate`** — the 'template' name comes from this pattern, but they use **callbacks** (`RowMapper`, `TransactionCallback`) instead of subclassing: the fixed skeleton is in the template, the varying step is a lambda you pass in.\n- **JUnit lifecycle** (`@BeforeEach` → test → `@AfterEach`) is a framework-owned skeleton with hooks." },
      ],
    },
    {
      heading: "Template Method vs Strategy (and callbacks)",
      blocks: [
        { kind: "prose", md: "Template Method varies steps through **inheritance**, decided at compile time by which subclass you create. Strategy varies the algorithm through **composition**, swappable at run time.\n\nModern Java often prefers a **template with callbacks** — the skeleton stays in one class and the varying steps are passed in as functional interfaces. That's how `JdbcTemplate.query(sql, rowMapper)` works, and it avoids inheritance's tight coupling." },
        { kind: "code", caption: "The same importer as a template with callbacks.", code: `public final class Importer {
    public ImportSummary importAll(Supplier<RecordStream> open,
                                   Function<RecordStream, Iterable<RawRecord>> parse) { /* same skeleton */ }
}

importer.importAll(() -> RecordStream.ofFile(path), CsvParser::parse);` },
      ],
    },
    {
      heading: "Edge cases and when NOT to use it",
      blocks: [
        { kind: "prose", md: "- **Make the template method `final`**, otherwise a subclass can override it and break the invariant sequence.\n- **Fragile base class**: changes to the base class's skeleton affect every subclass; keep the template small and stable.\n- **Too many hooks** make it hard to know what a subclass may change. Document each hook.\n- **Liskov**: subclasses must honour each step's contract (e.g. `parse` must not close the stream the template will close).\n- **When not to use**: if steps need to vary independently at runtime, or you'd need multiple inheritance to mix behaviours, prefer Strategy or callbacks." },
      ],
    },
  ],
  outcomes: {
    explain: ["Abstract steps, concrete steps and hooks", "The Hollywood Principle", "Template Method vs Strategy vs template-with-callbacks"],
    implement: ["A final template method with abstract steps and a hook", "The same skeleton using functional-interface callbacks"],
    gaps: ["Leaving the template method overridable", "Using inheritance where runtime-swappable behaviour is needed"],
  },
  exercises: [
    { level: "Implement", prompt: "Write an abstract `PaymentFlow` whose template is: validate → reserveFunds → capture → notify, where capture varies by provider and notify is an optional hook.", solution: "`abstract class PaymentFlow { public final Receipt pay(PaymentRequest r){ validate(r); Reservation res = reserve(r); Receipt rc = capture(res); onPaid(rc); return rc; } private void validate(PaymentRequest r){ if (r.amount().signum() <= 0) throw new IllegalArgumentException(); } protected Reservation reserve(PaymentRequest r){ return ledger.hold(r); } protected abstract Receipt capture(Reservation res); protected void onPaid(Receipt rc){} }`. `StripeFlow`/`RazorpayFlow` implement `capture`; one overrides `onPaid` to send a webhook." },
    { level: "Refactor", prompt: "Convert the `PaymentFlow` above to a template-with-callback design. When is that better?", solution: "`final class PaymentFlow { private final Function<Reservation, Receipt> capture; private final Consumer<Receipt> onPaid; ... public Receipt pay(PaymentRequest r){ validate(r); var res = reserve(r); var rc = capture.apply(res); onPaid.accept(rc); return rc; } }`. Better when providers are chosen at runtime (per merchant), when you want to test steps in isolation, or when a class would otherwise need to inherit from two templates." },
    { level: "Understand", prompt: "Why is `AbstractList` a Template Method example?", solution: "`AbstractList` implements many `List` operations (`iterator`, `indexOf`, `contains`, `equals`, `hashCode`, `subList`) as fixed algorithms built on two primitive steps, `get(int)` and `size()`, which subclasses must provide. Subclasses supply the steps; the base class owns the algorithms." },
  ],
  interview: [
    { q: "Explain Template Method.", a: "A base class defines an algorithm's skeleton in a final method that calls a sequence of steps; some steps are abstract and implemented by subclasses, some are shared, and some are optional hooks. It removes duplicated flow code while enforcing the order. Examples: `HttpServlet.service` calling `doGet`, `AbstractList` built on `get` and `size`.", bar: "Mentioning hooks and making the template final." },
    { q: "Template Method or Strategy?", a: "Template Method uses inheritance: variation fixed at compile time per subclass, good for a stable skeleton with a few holes. Strategy uses composition: whole algorithms swappable at runtime and testable alone. In modern Java I often use a template with callbacks — like `JdbcTemplate` with a `RowMapper` — which keeps the fixed skeleton but passes varying steps as lambdas.", bar: "Recognising Spring's *Template classes use callbacks, not subclassing." },
    { q: "What is the Hollywood Principle?", a: "'Don't call us, we'll call you': high-level framework code controls the flow and calls into low-level application code at defined points, rather than the application calling the framework step by step. Template Method, servlet lifecycles and Spring callbacks all follow it.", bar: "Linking it to inversion of control." },
  ],
  references: [
    { title: "Refactoring.Guru — Template Method", url: "https://refactoring.guru/design-patterns/template-method" },
    { title: "AbstractList (Java SE API)", url: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/AbstractList.html" },
  ],
};

const CHAIN: DeepDive = {
  id: "dp-chain-of-responsibility",
  title: "Chain of Responsibility: pass a request along a line of handlers",
  minutes: 20,
  goal: "Build pipelines of independent handlers where each may process, modify or stop a request — the model behind servlet filters, Spring Security and middleware.",
  prereqs: ["Decorator chapter", "Interfaces"],
  sections: [
    {
      heading: "The problem: a growing list of checks",
      blocks: [
        { kind: "prose", md: "Every API request must pass authentication, rate limiting, input validation and a fraud check before reaching the business logic. Written as one method:" },
        {
          kind: "code",
          caption: "Naive — one method with every check, in a fixed order.",
          code: `public Response handle(Request req) {
    if (!auth.valid(req.token())) return Response.unauthorized();
    if (rateLimiter.exceeded(req.clientId())) return Response.tooMany();
    if (!validator.ok(req.body())) return Response.badRequest();
    if (fraud.suspicious(req)) return Response.forbidden();
    return business.process(req);
}`,
        },
        { kind: "prose", md: "Different endpoints need different subsets (health checks skip auth; admin endpoints add an IP allow-list). Order changes need code edits. Each check can't be tested or reused alone. The sender (the router) is coupled to every receiver." },
      ],
    },
    {
      heading: "The core idea and structure",
      blocks: [
        { kind: "prose", md: "**Intent (GoF):** *Avoid coupling the sender of a request to its receiver by giving more than one object a chance to handle the request. Chain the receiving objects and pass the request along the chain until an object handles it.*\n\n- **Handler** — interface with `handle(request)` and a link to the next handler.\n- **Concrete Handlers** — each decides: handle and stop, handle and pass on, or just pass on.\n- **Client** — builds the chain and sends the request to its first handler.\n\nTwo flavours: the **classic GoF** chain stops at the first handler that can handle the request (e.g. support tiers, approval limits); the **pipeline/filter** chain lets every handler act and pass along, with any one able to short-circuit (e.g. HTTP middleware)." },
        {
          kind: "diagram",
          caption: "Each handler knows only the next one.",
          height: 340,
          uml: {
            classes: [
              { name: "Handler", stereotype: "interface", members: ["+handle(req, chain)"] },
              { name: "AuthHandler", members: ["+handle(): 401 or next"] },
              { name: "RateLimitHandler", members: ["+handle(): 429 or next"] },
              { name: "ValidationHandler", members: ["+handle(): 400 or next"] },
              { name: "Chain", members: ["-handlers: List<Handler>", "-index", "+proceed(req)"] },
            ],
            relations: [
              ["AuthHandler", "Handler", "implements"],
              ["RateLimitHandler", "Handler", "implements"],
              ["ValidationHandler", "Handler", "implements"],
              ["Chain", "Handler", "calls next"],
            ],
          },
        },
      ],
    },
    {
      heading: "A complete Java implementation",
      blocks: [
        { kind: "code", caption: "Filter-style chain (like servlet filters).", code: `public interface Handler {
    Response handle(Request req, Chain chain);
}

public final class Chain {
    private final List<Handler> handlers;
    private final Function<Request, Response> terminal;     // the business logic at the end
    private int index = 0;

    public Chain(List<Handler> handlers, Function<Request, Response> terminal) {
        this.handlers = handlers; this.terminal = terminal;
    }

    public Response proceed(Request req) {
        if (index < handlers.size()) return handlers.get(index++).handle(req, this);
        return terminal.apply(req);
    }
}` },
        { kind: "code", caption: "Handlers decide to stop or continue.", code: `public final class AuthHandler implements Handler {
    public Response handle(Request req, Chain chain) {
        if (!tokens.valid(req.header("Authorization"))) return Response.status(401);   // stop
        return chain.proceed(req.withUser(tokens.user(req)));                           // enrich + continue
    }
}

public final class TimingHandler implements Handler {
    public Response handle(Request req, Chain chain) {
        long t0 = System.nanoTime();
        Response r = chain.proceed(req);                    // code after proceed runs on the way back
        metrics.record(req.path(), System.nanoTime() - t0);
        return r;
    }
}

// per-request chain (Chain holds an index, so it isn't shared between requests)
Response r = new Chain(List.of(timing, auth, rateLimit, validation), business::process).proceed(req);` },
      ],
    },
    {
      heading: "How it behaves internally (execution trace)",
      blocks: [
        { kind: "trace", caption: "A request with an invalid token through timing → auth → rateLimit → validation.", steps: [
          "`proceed` calls `TimingHandler` (index 0). It records the start time and calls `chain.proceed`.",
          "`AuthHandler` (index 1) finds the token invalid and **returns 401 without calling proceed**. Rate limiting, validation and the business logic never run.",
          "Control unwinds back into `TimingHandler`, which records the latency of the short-circuited request and returns 401.",
          "With a valid token, the request would flow through every handler to `business::process`, and the response would travel back through them in reverse order.",
        ] },
      ],
    },
    {
      heading: "Where you see it for real",
      blocks: [
        { kind: "prose", md: "- **Servlet `Filter` / `FilterChain.doFilter()`** — exactly the structure above.\n- **Spring Security's `SecurityFilterChain`** — a dozen-plus filters (CORS, CSRF, authentication, authorization, exception translation) in a defined order.\n- **Spring MVC `HandlerInterceptor`** (`preHandle` can return false to stop).\n- **OkHttp / Feign interceptors**, gRPC `ServerInterceptor`, Netty `ChannelPipeline`, Express/Koa middleware.\n- **Exception handling in Java** itself: an exception propagates up the call stack until some frame catches it — a chain.\n- **Approval workflows**: Team lead approves up to ₹10k, manager up to ₹1L, director above (classic GoF 'first capable handler wins')." },
      ],
    },
    {
      heading: "Chain vs Decorator vs Observer",
      blocks: [
        { kind: "prose", md: "**vs Decorator** — very similar linked structure. Decorators normally **always** forward and add behaviour; chain handlers may **stop** the request. Middleware chains sit in between and are often described with both names.\n\n**vs Observer** — Observer notifies **all** subscribers independently; a chain processes **sequentially** and a handler can prevent later ones from running.\n\n**vs Command** — chains are often used to route **commands** to the handler that can process them." },
      ],
    },
    {
      heading: "Edge cases and when NOT to use it",
      blocks: [
        { kind: "prose", md: "- **Unhandled requests**: in a 'first handler wins' chain, define what happens when nobody handles it (a default terminal handler or explicit error) — otherwise requests vanish silently.\n- **Order is a correctness concern**: rate limiting before authentication lets unauthenticated clients consume quota; auth before CORS preflight can break browsers. Make order explicit (`@Order`, a configured list) and test it.\n- **Debuggability**: long chains hide where a request was stopped. Log the handler that short-circuited.\n- **Shared mutable chain state** (like `index`) must be per request.\n- **When not to use**: a fixed, short sequence that never varies is clearer as straight-line code." },
      ],
    },
  ],
  outcomes: {
    explain: ["Classic 'first handler wins' vs filter pipeline chains", "How handlers short-circuit and post-process", "Why handler order is a correctness and security concern"],
    implement: ["A filter chain with a terminal handler", "Handlers that stop, enrich or time requests"],
    gaps: ["Requests silently unhandled", "Rate limiting before authentication by accident", "Sharing per-request chain state"],
  },
  exercises: [
    { level: "Implement", prompt: "Implement an expense approval chain: TeamLead (≤ ₹10,000), Manager (≤ ₹1,00,000), Director (anything). Each approves if within its limit, else passes up.", solution: "`abstract class Approver { private Approver next; Approver then(Approver n){ next = n; return n; } final Decision approve(Expense e){ if (canApprove(e)) return decide(e); if (next == null) return Decision.rejected(\"no approver\"); return next.approve(e); } abstract boolean canApprove(Expense e); Decision decide(Expense e){ return Decision.approvedBy(getClass().getSimpleName()); } }` with `TeamLead.canApprove = amount <= 10_000`, `Manager <= 1_00_000`, `Director = true`. Build: `lead.then(manager).then(director); lead.approve(expense);`" },
    { level: "Debug", prompt: "After adding a logging filter, some responses are missing CORS headers and browsers fail. The logging filter calls `chain.proceed` only when the path isn't `/health`, else returns `Response.ok()`. What's wrong?", solution: "The logging filter short-circuits `/health` but sits **before** the CORS filter, so CORS never runs for those responses — and if it also mishandles OPTIONS preflights, browsers block requests. A logging filter should never short-circuit; it should always call `proceed`. Also review ordering: CORS handling should run early so preflights and errors carry the headers." },
    { level: "Design", prompt: "Order these Spring Security-style filters and justify: authentication, rate limiting per user, CORS, request logging, authorization.", solution: "Logging (outermost, to see everything incl. rejected requests) → CORS (answer preflights early, add headers to all responses) → authentication (identify the user) → rate limiting per user (needs the identity; an IP-based limiter could go before auth to protect the auth endpoint) → authorization (needs user and roles) → controller." },
  ],
  interview: [
    { q: "Explain Chain of Responsibility with a real example.", a: "Handlers are linked in a chain; each gets the request and either handles it, passes it on, or both. The sender only knows the first handler. Servlet filters and Spring Security's filter chain are the standard examples: authentication can return 401 and stop the chain, while a timing filter calls the next handler and measures on the way back.", bar: "Showing both short-circuit and post-processing behaviour." },
    { q: "How is it different from Decorator?", a: "Structurally both wrap the next object. A decorator always forwards and adds behaviour; a chain handler may decide not to forward at all, ending processing. Intent: decorators add features to one object; chains route or filter a request across independent handlers.", bar: "Short-circuiting as the key difference." },
    { q: "What are common bugs with chains?", a: "Wrong ordering (authorization before authentication, rate limiting that runs too late or too early), requests that no handler processes, handlers that forget to call the next one, and shared per-request state in a reused chain. Make order explicit and test it, and always have a terminal handler.", bar: "Order as a security issue." },
  ],
  references: [
    { title: "Refactoring.Guru — Chain of Responsibility", url: "https://refactoring.guru/design-patterns/chain-of-responsibility" },
    { title: "Spring Security — Architecture (filter chain)", url: "https://docs.spring.io/spring-security/reference/servlet/architecture.html" },
  ],
};

const ITERATOR: DeepDive = {
  id: "dp-iterator",
  title: "Iterator: traverse a collection without exposing its insides",
  minutes: 18,
  goal: "Understand how Java's Iterator/Iterable work, write a custom iterator, and know fail-fast vs weakly consistent iteration and lazy pagination.",
  prereqs: ["Collections (LLD Phase 3)", "Generics"],
  sections: [
    {
      heading: "The problem: clients coupled to the data structure",
      blocks: [
        { kind: "prose", md: "A `Playlist` stores songs in an array today. Clients loop with `for (int i = 0; i < p.songs.length; i++)`. Tomorrow it becomes a linked list, or a tree sorted by rating, or songs are fetched page by page from an API. Every client loop breaks, because each one knew **how** the data was stored. Also, you may want several traversals — in order, shuffled, only favourites — without adding a method per traversal to `Playlist`." },
      ],
    },
    {
      heading: "The core idea and structure",
      blocks: [
        { kind: "prose", md: "**Intent (GoF):** *Provide a way to access the elements of an aggregate object sequentially without exposing its underlying representation.*\n\n- **Iterator** — `hasNext()`, `next()` (and optionally `remove()`). Tracks the current position.\n- **Aggregate (Iterable)** — `iterator()` creates a fresh iterator. This is a Factory Method.\n- **Concrete Iterator** — knows the aggregate's internals; clients don't.\n\nIn Java, implementing `Iterable<T>` makes your type work with the enhanced `for` loop, and `Spliterator` makes it work with streams." },
        {
          kind: "diagram",
          caption: "Iterator in Java: Iterable creates an Iterator; clients only see the interfaces.",
          height: 320,
          uml: {
            classes: [
              { name: "Iterable<T>", stereotype: "interface", members: ["+iterator(): Iterator<T>"] },
              { name: "Iterator<T>", stereotype: "interface", members: ["+hasNext()", "+next(): T"] },
              { name: "Playlist", members: ["-songs: Song[]", "+iterator()"] },
              { name: "PlaylistIterator", members: ["-cursor", "+hasNext()", "+next()"] },
            ],
            relations: [
              ["Playlist", "Iterable<T>", "implements"],
              ["PlaylistIterator", "Iterator<T>", "implements"],
              ["Playlist", "PlaylistIterator", "creates"],
            ],
          },
        },
      ],
    },
    {
      heading: "A complete Java implementation",
      blocks: [
        { kind: "code", caption: "A custom Iterable with an inner iterator.", code: `public final class Playlist implements Iterable<Song> {
    private Song[] songs = new Song[8];
    private int size;
    private int modCount;                                  // for fail-fast detection

    public void add(Song s) {
        if (size == songs.length) songs = Arrays.copyOf(songs, size * 2);
        songs[size++] = s; modCount++;
    }

    @Override public Iterator<Song> iterator() { return new Itr(); }

    private final class Itr implements Iterator<Song> {
        private int cursor = 0;
        private final int expectedModCount = modCount;

        public boolean hasNext() { return cursor < size; }

        public Song next() {
            if (modCount != expectedModCount) throw new ConcurrentModificationException();
            if (!hasNext()) throw new NoSuchElementException();
            return songs[cursor++];
        }
    }
}

for (Song s : playlist) play(s);       // enhanced for = iterator() + hasNext()/next()` },
        { kind: "code", caption: "A lazy iterator over a paginated API.", code: `public final class PagedIterator<T> implements Iterator<T> {
    private final Function<String, Page<T>> fetch;   // cursor -> page
    private Iterator<T> current = Collections.emptyIterator();
    private String nextCursor = "";                    // "" = first page, null = no more pages

    public PagedIterator(Function<String, Page<T>> fetch) { this.fetch = fetch; }

    public boolean hasNext() {
        while (!current.hasNext() && nextCursor != null) {   // fetch only when needed
            Page<T> p = fetch.apply(nextCursor);
            current = p.items().iterator();
            nextCursor = p.nextCursor();
        }
        return current.hasNext();
    }

    public T next() {
        if (!hasNext()) throw new NoSuchElementException();
        return current.next();
    }
}` },
      ],
    },
    {
      heading: "How it behaves internally (execution trace)",
      blocks: [
        { kind: "trace", caption: "for (Song s : playlist) { if (s.isBad()) playlist.add(x); }", steps: [
          "The compiler turns the for-each into `Iterator<Song> it = playlist.iterator(); while (it.hasNext()) { Song s = it.next(); ... }`.",
          "The new `Itr` snapshots `expectedModCount = modCount` (say 3).",
          "Inside the loop, `playlist.add(x)` increments `modCount` to 4.",
          "The next `it.next()` sees 4 ≠ 3 and throws `ConcurrentModificationException`. This is **fail-fast** behaviour: better to crash immediately than iterate over a structure that changed underneath.",
          "The safe ways: collect changes and apply after the loop, use `Iterator.remove()` for removals, or `removeIf(...)`.",
        ] },
      ],
    },
    {
      heading: "Fail-fast vs weakly consistent iterators",
      blocks: [
        { kind: "prose", md: "- **Fail-fast** (`ArrayList`, `HashMap`): detect structural modification via `modCount` and throw `ConcurrentModificationException`. Best-effort only — not a thread-safety mechanism.\n- **Weakly consistent** (`ConcurrentHashMap`, `ConcurrentLinkedQueue`): never throw CME; they may or may not reflect changes made during iteration, and never return an element twice.\n- **Snapshot** (`CopyOnWriteArrayList`): iterate over the array as it was when the iterator was created; later writes are invisible to it.\n\nInternal vs external iteration: with an `Iterator` the **client** drives the loop (external). With `forEach(lambda)` or streams, the **collection** drives it (internal), which allows optimisations like parallelism." },
      ],
    },
    {
      heading: "Edge cases and when NOT to write your own",
      blocks: [
        { kind: "prose", md: "- `next()` must throw `NoSuchElementException` when exhausted — not return `null`.\n- `hasNext()` must be **idempotent**: calling it twice without `next()` must not skip elements (the paged iterator above only fetches when the current page is empty).\n- An iterator holding a DB cursor or file must be closed; prefer a `Stream` with `onClose` and try-with-resources, or Spring Data's `Stream<T>` query methods inside a transaction.\n- **When not to write one**: if you can expose a `Stream<T>` or return an unmodifiable view of an existing collection, do that instead." },
      ],
    },
  ],
  outcomes: {
    explain: ["How for-each compiles to Iterator calls", "Fail-fast vs weakly consistent vs snapshot iterators", "Internal vs external iteration"],
    implement: ["A custom Iterable/Iterator with fail-fast checks", "A lazy iterator over a paginated API"],
    gaps: ["Modifying a collection inside a for-each loop", "Non-idempotent hasNext()", "Returning null instead of throwing NoSuchElementException"],
  },
  exercises: [
    { level: "Debug", prompt: "`for (User u : users) if (u.inactive()) users.remove(u);` throws ConcurrentModificationException. Give two correct fixes.", solution: "1) `users.removeIf(User::inactive);` 2) Use the iterator explicitly: `for (Iterator<User> it = users.iterator(); it.hasNext();) if (it.next().inactive()) it.remove();` — `Iterator.remove()` updates the expected mod count. (Collecting to a new list with a stream filter is also fine.)" },
    { level: "Implement", prompt: "Write a `Range` class so that `for (int i : new Range(2, 10, 3))` yields 2, 5, 8.", solution: "`record Range(int start, int end, int step) implements Iterable<Integer> { public Iterator<Integer> iterator(){ return new Iterator<>() { int cur = start; public boolean hasNext(){ return cur < end; } public Integer next(){ if (!hasNext()) throw new NoSuchElementException(); int v = cur; cur += step; return v; } }; } }`" },
    { level: "Design", prompt: "You must process 50 million rows from a table without loading them into memory. How does the Iterator idea help, and what must you watch for?", solution: "Iterate lazily: keyset pagination (`WHERE id > :last ORDER BY id LIMIT 1000`) wrapped in a `PagedIterator`, or a streaming JDBC cursor / Spring Data `Stream<T>` with a fetch size. Only one page is in memory. Watch for: holding a long transaction/cursor open, closing resources, and consistency if rows change during iteration (keyset pagination tolerates inserts better than OFFSET)." },
  ],
  interview: [
    { q: "What is the Iterator pattern and how does Java implement it?", a: "It provides sequential access to elements without exposing the collection's internal structure. Java has `Iterable<T>` (with `iterator()`, a factory method) and `Iterator<T>` (`hasNext`, `next`, optional `remove`). The enhanced for loop compiles to these calls, so any `Iterable` works in a for-each.", bar: "Mentioning that for-each desugars to the iterator." },
    { q: "What is a fail-fast iterator?", a: "An iterator that detects structural modification of its collection during iteration (via a modification counter) and throws `ConcurrentModificationException`. `ArrayList` and `HashMap` iterators are fail-fast on a best-effort basis. Concurrent collections like `ConcurrentHashMap` use weakly consistent iterators that never throw CME, and `CopyOnWriteArrayList` iterates over a snapshot.", bar: "Contrasting with weakly consistent and snapshot iterators." },
    { q: "Internal vs external iteration?", a: "External: the client controls the loop with `hasNext`/`next`. Internal: the client passes behaviour (`forEach`, streams) and the collection controls traversal, which enables laziness, short-circuiting and parallelism.", bar: "Linking internal iteration to streams and parallelism." },
  ],
  references: [
    { title: "Refactoring.Guru — Iterator", url: "https://refactoring.guru/design-patterns/iterator" },
    { title: "Iterator (Java SE API)", url: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Iterator.html" },
    { title: "ConcurrentHashMap — weakly consistent iteration", url: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/package-summary.html#Weakly", note: "java.util.concurrent package docs." },
  ],
};

const MEDIATOR: DeepDive = {
  id: "dp-mediator",
  title: "Mediator: centralise how many objects talk to each other",
  minutes: 18,
  goal: "Replace a web of direct object-to-object references with one coordinator, reducing coupling from many-to-many to many-to-one.",
  prereqs: ["Observer chapter", "Facade chapter"],
  sections: [
    {
      heading: "The problem: everyone knows everyone",
      blocks: [
        { kind: "prose", md: "A checkout form has a country dropdown, a state dropdown, a payment-method selector, a COD checkbox, a coupon field and a Pay button. Rules: changing country reloads states and may disable COD; COD hides the card fields; a coupon changes the total, which may make COD unavailable; the Pay button enables only when everything is valid.\n\nIf each widget calls the others directly, you get a **mesh**: with *n* components up to n×(n−1) dependencies. No widget is reusable elsewhere, and the rules are smeared across six classes. The same mesh appears among microservices that call each other ad hoc, or aircraft that would talk to each other without an air-traffic controller." },
      ],
    },
    {
      heading: "The core idea and structure",
      blocks: [
        { kind: "prose", md: "**Intent (GoF):** *Define an object that encapsulates how a set of objects interact. Mediator promotes loose coupling by keeping objects from referring to each other explicitly, and it lets you vary their interaction independently.*\n\n- **Mediator** — interface through which colleagues report events (`changed(component, event)`).\n- **Concrete Mediator** — holds references to all colleagues and contains the coordination rules.\n- **Colleagues** — know only the mediator. They report 'something happened to me', and the mediator decides what others should do." },
        {
          kind: "diagram",
          caption: "Mediator: colleagues talk only to the hub.",
          height: 380,
          uml: {
            classes: [
              { name: "CheckoutMediator", stereotype: "Mediator", members: ["+changed(component, event)"] },
              { name: "CountrySelect", stereotype: "Colleague", members: ["-mediator", "+onChange()"] },
              { name: "PaymentSelect", stereotype: "Colleague", members: ["-mediator", "+onChange()"] },
              { name: "CouponField", stereotype: "Colleague", members: ["-mediator", "+onApply()"] },
              { name: "PayButton", stereotype: "Colleague", members: ["+setEnabled(b)"] },
            ],
            relations: [
              ["CountrySelect", "CheckoutMediator", "notifies"],
              ["PaymentSelect", "CheckoutMediator", "notifies"],
              ["CouponField", "CheckoutMediator", "notifies"],
              ["CheckoutMediator", "PayButton", "updates"],
            ],
          },
        },
      ],
    },
    {
      heading: "A complete Java implementation",
      blocks: [
        { kind: "code", caption: "Colleagues only report events.", code: `public interface CheckoutMediator {
    void changed(Object source, String event);
}

public final class CountrySelect {
    private final CheckoutMediator mediator;
    private String value;
    public CountrySelect(CheckoutMediator m) { this.mediator = m; }
    public void select(String country) { this.value = country; mediator.changed(this, "country"); }
    public String value() { return value; }
}

public final class CodCheckbox {
    private final CheckoutMediator mediator;
    private boolean enabled = true, checked;
    public CodCheckbox(CheckoutMediator m) { this.mediator = m; }
    public void toggle() { if (enabled) { checked = !checked; mediator.changed(this, "cod"); } }   // user action
    public void setEnabled(boolean e) { enabled = e; if (!e) checked = false; }                       // programmatic: no notify
    public boolean checked() { return checked; }
}` },
        { kind: "code", caption: "All coordination rules live in one class.", code: `public final class CheckoutForm implements CheckoutMediator {
    final CountrySelect country = new CountrySelect(this);
    final StateSelect state = new StateSelect(this);
    final CodCheckbox cod = new CodCheckbox(this);
    final CardFields card = new CardFields(this);
    final CouponField coupon = new CouponField(this);
    final PayButton pay = new PayButton();

    @Override
    public void changed(Object source, String event) {
        if (source == country) {
            state.load(regions.statesOf(country.value()));
            cod.setEnabled(codPolicy.allowed(country.value(), total()));
        } else if (source == coupon) {
            cod.setEnabled(codPolicy.allowed(country.value(), total()));
        } else if (source == cod) {
            card.setVisible(!cod.checked());
        }
        pay.setEnabled(isComplete());          // one place decides when Pay is allowed
    }
}` },
        { kind: "callout", tone: "success", title: "What we bought", md: "`CountrySelect` and `CodCheckbox` no longer know about each other and can be reused in other forms. Every interaction rule is readable in one method. Changing a rule touches one class." },
      ],
    },
    {
      heading: "How it behaves internally (execution trace)",
      blocks: [
        { kind: "trace", caption: "The user picks a country where COD is not allowed.", steps: [
          "`country.select(\"AE\")` stores the value and calls `mediator.changed(this, \"country\")`. It knows nothing else.",
          "The mediator loads the states for AE into `state`.",
          "It asks `codPolicy` and disables `cod`, which also unchecks it.",
          "It recomputes `isComplete()` and enables or disables `pay`.",
          "Four components changed in response to one event, but each component has only one dependency: the mediator.",
        ] },
      ],
    },
    {
      heading: "Where you see it for real",
      blocks: [
        { kind: "prose", md: "- **Chat rooms**: users send messages to the room, which delivers them to other users — users never hold references to each other.\n- **Air-traffic control**: planes talk to the tower, not to each other.\n- **Spring MVC's `DispatcherServlet`** coordinates handler mappings, adapters, view resolvers and exception resolvers, none of which call each other directly.\n- **MediatR-style command buses** in CQRS (`mediator.send(new PlaceOrder(...))` routed to one handler).\n- **Saga orchestrators** in microservices: an orchestrator tells Payment, Inventory and Shipping what to do and reacts to their replies, instead of services calling each other in a chain (choreography)." },
      ],
    },
    {
      heading: "Mediator vs Observer vs Facade",
      blocks: [
        { kind: "prose", md: "**vs Observer** — Observer is a broadcast with no coordination logic: the subject doesn't decide what observers do. A Mediator contains the **rules** about who reacts and how. Mediators are often *implemented* with Observer-style notifications.\n\n**vs Facade** — a Facade is one-directional (clients → facade → subsystem; the subsystem doesn't know it exists). A Mediator is two-directional: colleagues call the mediator and the mediator calls colleagues.\n\n**Orchestration vs choreography** — the system-design version of this choice: a central orchestrator (Mediator) is easy to understand and change but is a central dependency; choreography via events (Observer/pub-sub) is more decoupled but the overall flow is harder to see." },
      ],
    },
    {
      heading: "Edge cases and when NOT to use it",
      blocks: [
        { kind: "callout", tone: "warn", title: "The god-mediator", md: "All complexity moves into the mediator, which can grow into a giant class nobody understands. Split mediators by feature or workflow, and keep business rules in domain objects — the mediator should coordinate, not calculate." },
        { kind: "prose", md: "- **Event loops**: the mediator updates component A, which notifies the mediator, which updates B, which notifies... Guard against re-entrant updates (ignore programmatic changes or use an 'updating' flag).\n- **Single point of failure** at system scale: an orchestrator service must be highly available and its state persisted.\n- **When not to use**: two or three components with a simple relationship — direct calls are clearer." },
      ],
    },
  ],
  outcomes: {
    explain: ["How Mediator turns many-to-many coupling into many-to-one", "Mediator vs Observer vs Facade", "Orchestration vs choreography as the system-scale version"],
    implement: ["A mediator holding all interaction rules for a set of components"],
    gaps: ["Letting the mediator become a god object", "Infinite notification loops between mediator and colleagues"],
  },
  exercises: [
    { level: "Implement", prompt: "Implement a chat room mediator: users can send to the room (everyone else receives) or to a specific user by name; users never reference each other.", solution: "`final class ChatRoom { private final Map<String, User> users = new ConcurrentHashMap<>(); void join(User u){ users.put(u.name(), u); } void broadcast(User from, String msg){ users.values().stream().filter(u -> u != from).forEach(u -> u.receive(from.name(), msg)); } void direct(User from, String to, String msg){ User t = users.get(to); if (t == null) from.receive(\"system\", to + \" not online\"); else t.receive(from.name(), msg); } }` and `final class User { private final ChatRoom room; void send(String m){ room.broadcast(this, m); } void sendTo(String to, String m){ room.direct(this, to, m); } void receive(String from, String m){ ... } }`." },
    { level: "Design", prompt: "An order flow spans Payment, Inventory and Shipping services. Compare a saga orchestrator (Mediator) with event choreography (Observer).", solution: "Orchestrator: one service holds the workflow state machine, sends commands (reserve stock, charge, ship) and handles failures with compensations. Pros: the flow is visible and changeable in one place, easier to monitor. Cons: central dependency, risk of a god service. Choreography: each service listens for events and emits its own. Pros: highly decoupled, no central component. Cons: the end-to-end flow is implicit, harder to debug, risk of cyclic event chains. Many teams orchestrate complex, business-critical flows and choreograph simple notifications." },
    { level: "Debug", prompt: "Selecting a country triggers a StackOverflowError in your form mediator. What likely happened?", solution: "A re-entrant loop: the mediator programmatically changes the state dropdown, whose setter calls `mediator.changed(...)`, which changes the country or state again, and so on. Fix: colleagues should notify only on **user-originated** changes (separate `setValue` for programmatic updates), or the mediator sets an `updating` flag and ignores notifications while it is applying changes." },
  ],
  interview: [
    { q: "What problem does the Mediator pattern solve?", a: "When many objects interact directly, you get many-to-many coupling: each knows the others and the rules are scattered. A mediator becomes the single hub: colleagues only report events to it, and it contains the coordination logic that updates the others. Coupling becomes many-to-one, components become reusable, and the interaction rules live in one place.", bar: "Quantifying the coupling reduction and naming 'rules in one place'." },
    { q: "Mediator vs Observer?", a: "Observer broadcasts a change to subscribers without deciding what they do. A Mediator encapsulates the interaction logic — it decides which colleagues react and how. Mediators are often built on top of observer-style notifications from colleagues to the mediator.", bar: "Coordination logic as the distinguishing feature." },
    { q: "How does Mediator relate to microservices?", a: "It's the orchestration style of sagas: a central orchestrator directs services and handles compensations, versus choreography where services react to each other's events. Orchestration gives visibility and easier change at the cost of a central component; choreography maximises decoupling but hides the overall flow.", bar: "Mapping the pattern to orchestration vs choreography." },
  ],
  references: [
    { title: "Refactoring.Guru — Mediator", url: "https://refactoring.guru/design-patterns/mediator" },
    { title: "microservices.io — Saga", url: "https://microservices.io/patterns/data/saga.html", note: "Orchestration vs choreography." },
  ],
};

export const BEHAVIORAL_DIVES: DeepDive[] = [OBSERVER, COMMAND, STATE, TEMPLATE_METHOD, CHAIN, ITERATOR, MEDIATOR];
