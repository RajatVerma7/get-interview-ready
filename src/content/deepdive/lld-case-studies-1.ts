import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   LLD CASE STUDIES (part 1) — Parking Lot, Elevator
   Each case study follows the 45-minute LLD round:
   clarify → entities → class diagram → patterns → code → concurrency → follow-ups
   ════════════════════════════════════════════════════════════════════ */

const PARKING_LOT: DeepDive = {
  id: "lld-parking-lot",
  title: "Case study: Parking Lot, worked end to end",
  minutes: 35,
  goal: "Walk through a complete LLD interview answer for a multi-floor parking lot: requirements, classes, patterns, working Java, and a race-free spot allocation.",
  prereqs: ["OOP fundamentals (LLD Phase 1)", "Strategy, Factory, Singleton, Observer chapters", "ConcurrentHashMap & locks (LLD Phase 3)"],
  sections: [
    {
      heading: "How to use this case study",
      blocks: [
        { kind: "prose", md: "An LLD round is 45–60 minutes and the interviewer grades the **process** as much as the final code. The usual time budget:\n\n| Minutes | What you do |\n|---|---|\n| 0–5 | Clarify requirements and scope (say out loud what you will *not* build) |\n| 5–12 | Identify entities and their relationships |\n| 12–20 | Draw the class diagram; name the patterns and why |\n| 20–40 | Write the core classes and the 2–3 key methods |\n| 40–45 | Concurrency, edge cases, extensions |\n\nTry each step yourself first (the workspace below the deep dive has space for that), then read the reference." },
        { kind: "callout", tone: "info", title: "What the interviewer is looking for", md: "Clean separation of responsibilities, extensibility where the requirements will change (pricing, spot types), correct handling of the one hard part (two cars getting the same spot), and the ability to explain trade-offs. Not a complete production system." },
      ],
    },
    {
      heading: "Step 1: clarify requirements",
      blocks: [
        { kind: "prose", md: "Don't start drawing. Ask questions, then write down the answers as the agreed scope. A good set for this problem:\n\n- *How many floors and entry/exit gates?* → Multiple floors, multiple gates operating at the same time.\n- *Vehicle and spot types?* → Bike, Car, Truck; spots Small, Medium, Large, plus EV-charging spots.\n- *Can a small vehicle use a bigger spot?* → Yes, if no exact-size spot is free (a bike can take a car spot, never the other way).\n- *How is the fee computed?* → Hourly by vehicle type, first hour flat; must be changeable (weekend pricing is coming).\n- *Payment?* → Cash or card at exit; the payment provider is out of scope.\n- *Display boards?* → Each floor shows free spots per type, updated live.\n- *Out of scope*: reservations, monthly passes, number-plate recognition." },
        { kind: "callout", tone: "success", title: "Agreed scope", md: "**Functional:** park (issue ticket, assign spot), unpark (compute fee, pay, free spot), live free-spot counts. **Non-functional:** no two vehicles ever get the same spot even with many gates; pricing and allocation rules changeable without editing core classes; spot lookup fast (not a full scan of thousands of spots)." },
      ],
    },
    {
      heading: "Step 2: identify entities",
      blocks: [
        { kind: "prose", md: "Underline the nouns in the requirements; keep the ones with **state or behaviour**:\n\n- **ParkingLot** — the whole system; entry point for park/unpark.\n- **Floor** — owns its spots; can find a free spot of a type.\n- **ParkingSpot** — id, type, occupied-by.\n- **Vehicle** — plate, type (Bike/Car/Truck).\n- **Ticket** — id, vehicle, spot, entry time.\n- **Gate** (Entry/Exit) — a thin client of ParkingLot; mostly a UI concept.\n- **Payment / Receipt** — amount, method, status.\n- **Policies that vary**: how to pick a spot (**SpotAllocationStrategy**) and how to price (**PricingStrategy**).\n\nNouns like 'attendant' or 'customer' carry no behaviour in this scope, so leave them out. Saying why you left something out scores points." },
      ],
    },
    {
      heading: "Step 3: class diagram",
      blocks: [
        {
          kind: "diagram",
          caption: "Core classes. ParkingLot coordinates; floors own spots; policies are injected strategies.",
          height: 420,
          uml: {
            classes: [
              { name: "ParkingLot", members: ["-floors: List<Floor>", "-active: Map<id, Ticket>", "+park(Vehicle): Ticket", "+unpark(ticketId, method): Receipt"] },
              { name: "Floor", members: ["-free: Map<SpotType, Deque<Spot>>", "+tryOccupy(type): Optional<Spot>", "+release(spot)"] },
              { name: "ParkingSpot", members: ["-id", "-type: SpotType", "-vehicle: Vehicle"] },
              { name: "Ticket", members: ["-id", "-vehicle", "-spot", "-entryTime"] },
              { name: "PricingStrategy", stereotype: "interface", members: ["+fee(ticket, exitTime): Money"] },
              { name: "SpotAllocationStrategy", stereotype: "interface", members: ["+allocate(floors, vehicle): Optional<Spot>"] },
            ],
            relations: [
              ["ParkingLot", "Floor", "composition 1..*"],
              ["Floor", "ParkingSpot", "composition 1..*"],
              ["Ticket", "ParkingSpot", "association"],
              ["ParkingLot", "PricingStrategy", "uses"],
              ["ParkingLot", "SpotAllocationStrategy", "uses"],
            ],
          },
        },
        { kind: "prose", md: "Relationship choices worth saying out loud:\n\n- **ParkingLot ◆— Floor ◆— Spot** is composition: a spot doesn't exist without its floor.\n- **Ticket → Spot** is a plain association: the ticket refers to a spot it doesn't own.\n- **Strategies are injected**, so the lot depends on interfaces (DIP), and new pricing is a new class (OCP)." },
      ],
    },
    {
      heading: "Step 4: patterns and why",
      blocks: [
        { kind: "prose", md: "| Where | Pattern | Why it's justified here |\n|---|---|---|\n| Pricing | **Strategy** | Weekend/EV/event pricing is explicitly expected to change |\n| Spot choice | **Strategy** | 'Nearest to entrance', 'fill lowest floor first', 'EV only for EVs' are business choices |\n| Spot-type fallback | Simple ordered list | A bike tries SMALL → MEDIUM → LARGE; no pattern needed |\n| Free-spot display | **Observer** | Boards react to park/unpark without ParkingLot knowing about displays |\n| Ticket/spot ids | Factory (optional) | Only if creation rules grow |\n| One lot instance | **Not** a hand-written Singleton | Create one and inject it; singletons hurt testing |\n\nResist adding more. Using a State pattern for a spot with two states (free/occupied) would be over-engineering, and interviewers notice." },
      ],
    },
    {
      heading: "Step 5: the core code",
      blocks: [
        { kind: "code", caption: "Enums, value types and the vehicle-to-spot fallback rule.", code: `public enum VehicleType { BIKE, CAR, TRUCK }
public enum SpotType { SMALL, MEDIUM, LARGE }

public record Vehicle(String plate, VehicleType type) {}

final class Fit {
    /** Spot types a vehicle may use, best fit first. */
    static List<SpotType> candidates(VehicleType v) {
        return switch (v) {
            case BIKE  -> List.of(SpotType.SMALL, SpotType.MEDIUM, SpotType.LARGE);
            case CAR   -> List.of(SpotType.MEDIUM, SpotType.LARGE);
            case TRUCK -> List.of(SpotType.LARGE);
        };
    }
}` },
        { kind: "code", caption: "Floor: free spots kept in per-type queues, so finding one is O(1).", code: `public final class Floor {
    private final int number;
    private final Map<SpotType, Deque<ParkingSpot>> free = new EnumMap<>(SpotType.class);
    private final ReentrantLock lock = new ReentrantLock();

    public Floor(int number, List<ParkingSpot> spots) {
        this.number = number;
        for (SpotType t : SpotType.values()) free.put(t, new ArrayDeque<>());
        spots.forEach(s -> free.get(s.type()).addLast(s));
    }

    /** Atomically take a free spot of this type, or empty. */
    public Optional<ParkingSpot> tryOccupy(SpotType type, Vehicle v) {
        lock.lock();
        try {
            ParkingSpot s = free.get(type).pollFirst();
            if (s != null) s.occupy(v);
            return Optional.ofNullable(s);
        } finally { lock.unlock(); }
    }

    public void release(ParkingSpot s) {
        lock.lock();
        try { s.vacate(); free.get(s.type()).addFirst(s); }
        finally { lock.unlock(); }
    }

    public int freeCount(SpotType t) { lock.lock(); try { return free.get(t).size(); } finally { lock.unlock(); } }
}` },
        { kind: "code", caption: "Strategies.", code: `public interface SpotAllocationStrategy {
    Optional<ParkingSpot> allocate(List<Floor> floors, Vehicle v);
}

/** Lowest floor first, best-fitting spot type first. */
public final class LowestFloorFirst implements SpotAllocationStrategy {
    public Optional<ParkingSpot> allocate(List<Floor> floors, Vehicle v) {
        for (SpotType t : Fit.candidates(v.type()))
            for (Floor f : floors) {
                Optional<ParkingSpot> s = f.tryOccupy(t, v);
                if (s.isPresent()) return s;
            }
        return Optional.empty();
    }
}

public interface PricingStrategy { Money fee(Ticket t, Instant exit); }

public final class HourlyPricing implements PricingStrategy {
    private final Map<VehicleType, Money> perHour;
    public HourlyPricing(Map<VehicleType, Money> perHour) { this.perHour = Map.copyOf(perHour); }
    public Money fee(Ticket t, Instant exit) {
        long minutes = Duration.between(t.entryTime(), exit).toMinutes();
        long hours = Math.max(1, (minutes + 59) / 60);           // round up, minimum one hour
        return perHour.get(t.vehicle().type()).times(hours);
    }
}` },
        { kind: "code", caption: "ParkingLot: the coordinator (a facade over floors and policies).", code: `public final class ParkingLot {
    private final List<Floor> floors;
    private final SpotAllocationStrategy allocation;
    private final PricingStrategy pricing;
    private final PaymentProcessor payments;
    private final Clock clock;
    private final Map<String, Ticket> active = new ConcurrentHashMap<>();
    private final List<SpotListener> listeners = new CopyOnWriteArrayList<>();

    // constructor injection of all collaborators omitted

    public Ticket park(Vehicle v) {
        ParkingSpot spot = allocation.allocate(floors, v)
                .orElseThrow(() -> new LotFullException(v.type()));
        Ticket t = new Ticket(UUID.randomUUID().toString(), v, spot, clock.instant());
        active.put(t.id(), t);
        listeners.forEach(l -> l.onChange(spot.floor(), spot.type()));
        return t;
    }

    public Receipt unpark(String ticketId, PaymentMethod method) {
        Ticket t = active.get(ticketId);
        if (t == null) throw new InvalidTicketException(ticketId);
        Money fee = pricing.fee(t, clock.instant());
        PaymentResult paid = payments.charge(fee, method);        // may fail: ticket stays active
        if (!paid.ok()) throw new PaymentFailedException(paid.reason());
        if (active.remove(ticketId) == null) throw new InvalidTicketException(ticketId);  // double exit
        floorOf(t.spot()).release(t.spot());
        listeners.forEach(l -> l.onChange(t.spot().floor(), t.spot().type()));
        return new Receipt(t, fee, paid.txnId());
    }
}` },
      ],
    },
    {
      heading: "Step 6: the hard part — concurrency",
      blocks: [
        { kind: "prose", md: "Two cars arrive at two gates at the same instant and the lot has one free MEDIUM spot. With a naive `if (!spot.isOccupied()) spot.occupy(v)` both threads can pass the check before either writes — **check-then-act race**, and two tickets point to one spot." },
        { kind: "trace", caption: "Why tryOccupy can't double-allocate.", steps: [
          "Gate A and Gate B threads both call `allocation.allocate(...)` and reach `floor1.tryOccupy(MEDIUM)`.",
          "Gate A acquires `floor1.lock`; Gate B blocks on the same lock.",
          "Gate A polls the last MEDIUM spot from the deque (removing it) and marks it occupied, then unlocks.",
          "Gate B acquires the lock, polls the now-empty deque, gets `null`, unlocks, and the strategy moves on to LARGE or another floor.",
          "Checking and taking happen inside one critical section, so the race is impossible. Locks are **per floor**, so gates parking on different floors don't block each other.",
        ] },
        { kind: "callout", tone: "warn", title: "Other concurrency points to mention", md: "- `active` is a `ConcurrentHashMap`; `remove()` returning null detects a ticket used twice at two exit gates.\n- Charge **before** releasing the spot and removing the ticket, so a failed payment doesn't let the car leave for free.\n- In a real deployment with a database, the same idea becomes a conditional `UPDATE spot SET vehicle=? WHERE id=? AND vehicle IS NULL` and checking the row count." },
      ],
    },
    {
      heading: "Step 7: edge cases and follow-up questions",
      blocks: [
        { kind: "prose", md: "**Edge cases to raise yourself:** lot full (clear exception, display shows FULL); lost ticket (flat penalty fee, look up by plate); payment fails (ticket stays active, retry); same car parks twice (check plate in active tickets); clock changes (inject `Clock`, never `Instant.now()` directly).\n\n**Likely follow-ups and short answers:**\n- *Add EV spots* → new `SpotType.EV`, EV vehicles list it first in `Fit.candidates`; pricing adds per-kWh via a new strategy or a decorator on pricing.\n- *Weekend pricing* → `WeekendPricing implements PricingStrategy`, or a `CompositePricing` choosing by day.\n- *Reservations* → a spot gets a `RESERVED` state with expiry; now a State/enum lifecycle *is* justified.\n- *Thousands of spots, nearest to entrance* → per floor a `PriorityQueue` or `TreeSet` ordered by distance instead of a deque.\n- *Multiple lots in a city* → `ParkingLot` becomes an aggregate with an id; a service locates lots; state moves to a DB with the conditional update." },
        { kind: "callout", tone: "danger", title: "Common mistakes", md: "- God class: `ParkingLot` computing fees, choosing spots, printing tickets and handling payments.\n- Scanning every spot of every floor on each entry (O(total spots)).\n- `static` Singleton `ParkingLot.getInstance()` making tests share state.\n- Using `double` for money.\n- Ignoring the concurrent-gates race entirely — often the single biggest signal the interviewer is waiting for." },
      ],
    },
  ],
  outcomes: {
    explain: ["The 45-minute LLD process and time budget", "Why pricing and allocation are strategies and nothing else needs a pattern", "How per-floor locking prevents double allocation"],
    implement: ["Floor with O(1) per-type free-spot queues", "ParkingLot park/unpark with correct payment ordering", "Pricing and allocation strategies"],
    gaps: ["Check-then-act race on spots", "God-class ParkingLot", "Hand-written static singleton"],
  },
  exercises: [
    { level: "Implement", prompt: "Add a lost-ticket flow: the driver gives the plate number, pays a flat ₹500 penalty plus the normal fee, and leaves. What changes?", solution: "Add a secondary index `Map<String, String> ticketByPlate` (plate → ticketId) maintained in `park`/`unpark`. `unparkLostTicket(plate, method)` looks up the ticket id, computes `pricing.fee(t, now).plus(PENALTY)` (or wrap pricing in a `LostTicketPricing` decorator), then follows the same charge → remove → release order. Edge: plate not found → manual handling exception." },
    { level: "Design", prompt: "The business wants 'nearest spot to the entrance on the lowest floor'. Change only what's needed.", solution: "Write a new `SpotAllocationStrategy` and give each `Floor` per-type `TreeSet<ParkingSpot>` (or `PriorityQueue`) ordered by `distanceToEntrance` instead of a deque; `tryOccupy` polls the first (closest) element. ParkingLot is unchanged because it depends only on the strategy interface — that's the payoff of the earlier design." },
    { level: "Debug", prompt: "Under load testing, two tickets sometimes reference the same spot. The allocation code is `for (Spot s : floor.spots()) if (!s.isOccupied()) { s.occupy(v); return s; }`. Explain and fix.", solution: "Check-then-act race: two threads see the same spot unoccupied before either occupies it. Fix by making check-and-take atomic — a per-floor lock around find-and-occupy (as in `tryOccupy`), or `AtomicReference<Vehicle>` per spot with `compareAndSet(null, v)`. Also replace the linear scan with per-type free queues." },
    { level: "Understand", prompt: "Why should unpark charge before removing the ticket and freeing the spot?", solution: "If the spot is freed first and payment then fails, the ticket is gone and the car leaves without paying, while another car may already have been given the spot. Charging first keeps the system consistent: on failure nothing changed and the driver can retry. Removing the ticket with `remove()` after payment also catches a double exit." },
  ],
  interview: [
    { q: "Walk me through your parking lot design.", a: "I'd clarify scope first: floors, vehicle/spot types, size fallback, pricing, gates. Entities: ParkingLot, Floor, ParkingSpot, Vehicle, Ticket, plus two policies — spot allocation and pricing — as strategies because they change. Floors keep per-type queues of free spots for O(1) allocation and guard take/release with a per-floor lock so concurrent gates can't double-allocate. ParkingLot coordinates park and unpark, charging before releasing the spot. Displays subscribe as observers.", bar: "A structured answer that names the concurrency risk and why each pattern is there." },
    { q: "How do you prevent two cars getting the same spot?", a: "Make 'find free spot and mark it occupied' one atomic operation: a per-floor lock around polling from the free queue, or a CAS on the spot's occupant. In a DB-backed system, a conditional UPDATE where the spot is still free, checking the affected row count, or optimistic locking with a version column.", bar: "Covers both in-memory and database versions." },
    { q: "How would you add a new pricing model without touching ParkingLot?", a: "Pricing is a `PricingStrategy` injected into ParkingLot. A new model is a new implementation; to combine rules (weekend + EV surcharge) I'd compose strategies or decorate the base pricing. ParkingLot is closed for modification.", bar: "Ties OCP to a concrete mechanism." },
  ],
  references: [
    { title: "Refactoring.Guru — Strategy", url: "https://refactoring.guru/design-patterns/strategy" },
    { title: "ReentrantLock (Java SE API)", url: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/locks/ReentrantLock.html" },
  ],
};

const ELEVATOR: DeepDive = {
  id: "lld-elevator",
  title: "Case study: Elevator System, worked end to end",
  minutes: 35,
  goal: "Design a multi-elevator controller: model each car as a state machine, dispatch hall calls with a pluggable strategy, serve stops with the LOOK algorithm, and keep it thread-safe.",
  prereqs: ["State and Strategy chapters", "TreeSet / NavigableSet", "synchronized & executors (LLD Phase 3)"],
  sections: [
    {
      heading: "Step 1: clarify requirements",
      blocks: [
        { kind: "prose", md: "Elevators look simple and hide two real problems: **scheduling** (which car answers which call, in what order are stops served) and **state** (a car must never move with doors open). Clarify:\n\n- *How many cars and floors?* → M cars, N floors (say 4 cars, 20 floors).\n- *Request types?* → **Hall calls** (someone on floor 7 presses UP) and **car calls** (someone inside presses 12).\n- *Goal?* → Minimise waiting time; never starve a far floor.\n- *Capacity?* → Weight limit; a full car skips hall calls.\n- *Special modes?* → Maintenance (car out of service), fire mode (all cars to ground floor).\n- *Out of scope*: destination dispatch kiosks, energy optimisation, the physical motor control." },
        { kind: "callout", tone: "info", title: "Hall call vs car call", md: "A **hall call** has a floor and a direction but no car — the controller must choose a car (dispatching). A **car call** belongs to the car it was pressed in — no dispatching needed, it's simply added to that car's stops." },
      ],
    },
    {
      heading: "Step 2: entities and class diagram",
      blocks: [
        { kind: "prose", md: "- **ElevatorController** — receives hall calls, picks a car via a strategy, runs the simulation clock.\n- **ElevatorCar** — current floor, direction, state, its stop sets; moves one floor per tick.\n- **CarState** — IDLE, MOVING_UP, MOVING_DOWN, DOORS_OPEN, MAINTENANCE.\n- **HallCall** (floor, direction) / **CarCall** (floor).\n- **DispatchStrategy** — chooses the car for a hall call.\n- **Display / Panel** — observers of car position." },
        {
          kind: "diagram",
          caption: "Controller dispatches; each car is its own state machine.",
          height: 400,
          uml: {
            classes: [
              { name: "ElevatorController", members: ["-cars: List<ElevatorCar>", "-dispatch: DispatchStrategy", "+onHallCall(HallCall)", "+tick()"] },
              { name: "ElevatorCar", members: ["-floor", "-direction", "-state: CarState", "-upStops, downStops: TreeSet", "+addStop(f)", "+step()"] },
              { name: "DispatchStrategy", stereotype: "interface", members: ["+choose(call, cars): ElevatorCar"] },
              { name: "NearestSuitableCar", members: ["+choose(...)"] },
              { name: "CarState", stereotype: "enum", members: ["IDLE", "MOVING", "DOORS_OPEN", "MAINTENANCE"] },
              { name: "CarListener", stereotype: "interface", members: ["+onFloor(car, floor)"] },
            ],
            relations: [
              ["ElevatorController", "ElevatorCar", "aggregation 1..*"],
              ["ElevatorController", "DispatchStrategy", "uses"],
              ["NearestSuitableCar", "DispatchStrategy", "implements"],
              ["ElevatorCar", "CarState", "has-a"],
              ["ElevatorCar", "CarListener", "notifies"],
            ],
          },
        },
      ],
    },
    {
      heading: "Step 3: the scheduling algorithm (LOOK)",
      blocks: [
        { kind: "prose", md: "How should a single car order its stops? Options:\n\n- **FCFS** (first come, first served): the car zig-zags (floor 2 → 18 → 3 → 17). Terrible wait times.\n- **Nearest first (SSTF)**: efficient, but a far floor can **starve** if nearby requests keep coming.\n- **SCAN / LOOK** (the 'elevator algorithm', also used for disk heads): keep going in the current direction serving every stop on the way, and reverse only when there are no more stops ahead (LOOK) or at the end of the shaft (SCAN). No starvation, few direction changes.\n\nData structure: two sorted sets. `upStops` holds floors to serve going up, `downStops` going down. `upStops.ceiling(current)` gives the next stop above in O(log n)." },
        { kind: "trace", caption: "Car at floor 5 going UP; stops up={7, 12}, down={3}; a car call for 9 arrives.", steps: [
          "Tick: next up-stop is `ceiling(5)` = 7 → move to 6.",
          "Car call 9 arrives. 9 ≥ current floor and direction is UP → add to `upStops` = {7, 9, 12}.",
          "Ticks: 7 (stop, doors open, remove), 8, 9 (stop), 10, 11, 12 (stop). `upStops` is now empty.",
          "`downStops` isn't empty → switch direction to DOWN. Travel to 3 and stop.",
          "Both sets empty → IDLE. Every request was served in one sweep up and one sweep down; nothing starved.",
        ] },
      ],
    },
    {
      heading: "Step 4: the core code",
      blocks: [
        { kind: "code", caption: "ElevatorCar: a state machine with LOOK scheduling.", code: `public final class ElevatorCar {
    public enum Direction { UP, DOWN, IDLE }
    public enum State { IDLE, MOVING, DOORS_OPEN, MAINTENANCE }

    private final int id, minFloor, maxFloor;
    private int floor;
    private Direction dir = Direction.IDLE;
    private State state = State.IDLE;
    private int doorTicksLeft;
    private final TreeSet<Integer> up = new TreeSet<>(), down = new TreeSet<>();
    private final List<CarListener> listeners = new CopyOnWriteArrayList<>();

    public synchronized void addStop(int f) {
        if (f < minFloor || f > maxFloor) throw new IllegalArgumentException("floor " + f);
        if (state == State.MAINTENANCE) throw new IllegalStateException("car " + id + " out of service");
        if (f == floor && state != State.MOVING) { openDoors(); return; }
        (f > floor ? up : down).add(f);
        if (dir == Direction.IDLE) dir = f > floor ? Direction.UP : Direction.DOWN;
    }

    /** One simulation tick. */
    public synchronized void step() {
        switch (state) {
            case MAINTENANCE -> { return; }
            case DOORS_OPEN -> { if (--doorTicksLeft <= 0) state = State.IDLE; return; }  // never move with doors open
            default -> { }
        }
        Integer target = nextTarget();
        if (target == null) { dir = Direction.IDLE; state = State.IDLE; return; }
        state = State.MOVING;
        floor += Integer.compare(target, floor);                // move one floor toward target
        listeners.forEach(l -> l.onFloor(this, floor));
        if (floor == target) { up.remove(target); down.remove(target); openDoors(); }
    }

    private Integer nextTarget() {
        if (dir == Direction.UP) {
            Integer n = up.ceiling(floor);
            if (n != null) return n;
            dir = down.isEmpty() ? Direction.IDLE : Direction.DOWN;   // LOOK: reverse only when nothing ahead
        }
        if (dir == Direction.DOWN) {
            Integer n = down.floor(floor);
            if (n != null) return n;
            dir = up.isEmpty() ? Direction.IDLE : Direction.UP;
            return up.ceiling(floor);
        }
        return null;
    }

    private void openDoors() { state = State.DOORS_OPEN; doorTicksLeft = 3; }

    public synchronized int floor() { return floor; }
    public synchronized Direction direction() { return dir; }
    public synchronized boolean inService() { return state != State.MAINTENANCE; }
    public synchronized int pendingStops() { return up.size() + down.size(); }
}` },
        { kind: "code", caption: "Dispatch strategy: cost = distance, with a penalty for cars going the wrong way.", code: `public interface DispatchStrategy { ElevatorCar choose(HallCall call, List<ElevatorCar> cars); }

public final class NearestSuitableCar implements DispatchStrategy {
    private final int floors;                       // building height, used for the wrong-direction penalty
    public NearestSuitableCar(int floors) { this.floors = floors; }

    public ElevatorCar choose(HallCall call, List<ElevatorCar> cars) {
        return cars.stream()
                .filter(ElevatorCar::inService)
                .min(Comparator.comparingInt(c -> cost(c, call)))
                .orElseThrow(() -> new NoCarAvailableException(call));
    }

    private int cost(ElevatorCar c, HallCall call) {
        int distance = Math.abs(c.floor() - call.floor());
        boolean onTheWay = switch (c.direction()) {
            case IDLE -> true;
            case UP   -> call.direction() == Direction.UP && call.floor() >= c.floor();
            case DOWN -> call.direction() == Direction.DOWN && call.floor() <= c.floor();
        };
        return distance + (onTheWay ? 0 : 2 * floors) + c.pendingStops();   // prefer cars already heading there
    }
}` },
        { kind: "code", caption: "Controller: dispatch hall calls, drive the clock.", code: `public final class ElevatorController {
    private final List<ElevatorCar> cars;
    private final DispatchStrategy dispatch;
    private final ScheduledExecutorService clock = Executors.newSingleThreadScheduledExecutor();

    public void start() { clock.scheduleAtFixedRate(this::tick, 0, 1, TimeUnit.SECONDS); }

    public void onHallCall(HallCall call) {          // called from any button-panel thread
        dispatch.choose(call, cars).addStop(call.floor());
    }

    public void onCarCall(int carId, int floor) { cars.get(carId).addStop(floor); }

    private void tick() { cars.forEach(ElevatorCar::step); }
}` },
      ],
    },
    {
      heading: "Step 5: concurrency and safety",
      blocks: [
        { kind: "prose", md: "Button presses arrive on many threads while the clock thread calls `step()`. Each car's state (floor, direction, stop sets) is guarded by the car's own monitor (`synchronized` methods), so `addStop` and `step` never interleave inside one car, and different cars never block each other.\n\nThe dispatcher reads several cars' positions to compute costs. Those reads are individually consistent but not a global snapshot — a car may move one floor between reads. That's acceptable: dispatching is a heuristic, and the call will still be served. Say this explicitly; it shows you know where strict consistency matters (doors and motion) and where it doesn't (choosing a car)." },
        { kind: "callout", tone: "danger", title: "Safety invariant", md: "**A car never moves while its doors are open.** The `step()` method returns early in `DOORS_OPEN`, and the only way out of that state is the door timer. Making illegal states unreachable by construction is exactly why the car is modelled as a state machine." },
      ],
    },
    {
      heading: "Step 6: edge cases and follow-up questions",
      blocks: [
        { kind: "prose", md: "**Edge cases:** request for the floor the car is on (open doors, no movement); all cars in maintenance (queue the call or report an error); invalid floor; car full (filter out of dispatch with a weight check); hall call while a car passes the floor in the opposite direction (don't stop — it would carry the passenger the wrong way).\n\n**Follow-ups:**\n- *Re-assign when a car breaks down* → on entering MAINTENANCE, return its unserved hall calls to the controller for re-dispatch (car calls are lost with the passengers' consent — they'll press again in another car).\n- *Peak hours* → swap the strategy: morning up-peak sends idle cars to the lobby; zoning assigns floors 1–10 to cars A/B.\n- *Fire mode* → controller clears all stops, sends every car to the ground floor, ignores hall calls: a controller-level state.\n- *Destination dispatch* → passengers enter the destination in the lobby; the strategy groups people by destination. Only the strategy changes." },
        { kind: "callout", tone: "danger", title: "Common mistakes", md: "- A single queue of requests served FCFS.\n- No direction concept, so the car reverses for every new call.\n- Mixing controller and car logic in one class.\n- Moving with doors open because state isn't modelled.\n- Global lock over all cars, serialising everything." },
      ],
    },
  ],
  outcomes: {
    explain: ["Hall calls vs car calls", "Why LOOK avoids starvation and zig-zagging", "Why each car is a state machine with its own lock"],
    implement: ["LOOK scheduling with two TreeSets", "A cost-based dispatch strategy", "A tick-driven controller"],
    gaps: ["FCFS scheduling", "Moving with doors open", "One global lock for all cars"],
  },
  exercises: [
    { level: "Implement", prompt: "Implement maintenance mode: `car.enterMaintenance()` must return the car's unserved hall calls so the controller can re-dispatch them.", hint: "The car must remember which stops came from hall calls.", solution: "Track hall-call stops separately: `Map<Integer, HallCall> hallStops`. `synchronized List<HallCall> enterMaintenance(){ state = State.MAINTENANCE; dir = Direction.IDLE; var pending = new ArrayList<>(hallStops.values()); up.clear(); down.clear(); hallStops.clear(); return pending; }`. Controller: `car.enterMaintenance().forEach(this::onHallCall);` — the dispatcher already filters out cars not in service." },
    { level: "Understand", prompt: "Why use TreeSet for stops instead of a List or a PriorityQueue?", solution: "We need 'next stop at or above the current floor' (`ceiling`) and 'next at or below' (`floor`) — both O(log n) on a `NavigableSet`. A `List` needs a scan; a `PriorityQueue` only exposes the minimum and can't answer ceiling/floor queries. A set also deduplicates repeated presses of the same floor." },
    { level: "Design", prompt: "Mornings, 80% of traffic goes from the lobby up. How do you improve wait times without changing ElevatorCar?", solution: "Add a `LobbyUpPeakStrategy` (or a time-aware composite strategy): idle cars are parked at the lobby, lobby up-calls go to the car with the most remaining capacity, and upper-floor down-calls get lower priority. Only the dispatch strategy changes; ElevatorCar and the controller are untouched." },
  ],
  interview: [
    { q: "How does your elevator decide the order of stops?", a: "LOOK, a variant of SCAN: each car keeps two sorted sets, stops above to serve going up and stops below going down. It continues in its direction serving every stop on the way and reverses only when nothing is left ahead. That minimises direction changes and prevents starvation, unlike nearest-first.", bar: "Naming LOOK/SCAN, the data structure, and why it avoids starvation." },
    { q: "How do you assign a hall call to a car?", a: "A pluggable `DispatchStrategy`. My default computes a cost per in-service car: distance plus a penalty if the car is moving away or in the opposite direction, plus its pending stops. The lowest cost wins. Because it's a strategy, peak-hour or zoning policies plug in without touching the cars.", bar: "Cost function details plus extensibility." },
    { q: "What concurrency issues exist?", a: "Button presses on many threads and the clock thread stepping cars. Each car synchronises its own state so adds and steps don't interleave; cars don't share locks. Dispatch reads car positions without a global snapshot, which is fine because assignment is a heuristic. The safety invariant — no motion with doors open — is enforced by the car's state machine.", bar: "Distinguishing where consistency matters and where it doesn't." },
  ],
  references: [
    { title: "Elevator algorithm (SCAN/LOOK) — Wikipedia", url: "https://en.wikipedia.org/wiki/Elevator_algorithm" },
    { title: "NavigableSet (Java SE API)", url: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/NavigableSet.html" },
  ],
};

export const LLD_CASE_STUDIES_1: DeepDive[] = [PARKING_LOT, ELEVATOR];
