import type { ItemDef, LldBody } from "./schema.ts";
import type { ItemLevel } from "../lib/types.ts";

const lld = (id: string, title: string, level: ItemLevel, week: number, data: LldBody): ItemDef => ({
  id,
  title,
  kind: "design_problem",
  level,
  week,
  body: { type: "lld", data },
});

const COMMON_TESTING = [
  "Unit-test domain rules in isolation with fakes for repositories and clocks (inject `Clock`).",
  "Concurrency test: N threads hammer the critical operation, assert invariants (no double allocation).",
];

export const LLD_PROBLEMS: ItemDef[] = [
  // ─────────────────────────── Beginner ───────────────────────────
  lld("lld-parking-lot", "Parking Lot", "Beginner", 2, {
    statement: "Design a multi-floor parking lot that issues tickets, assigns spots by vehicle size, and charges on exit.",
    functional: ["Multiple floors, each with spots of types (Motorcycle, Compact, Large, EV).", "Entry gate issues a ticket and assigns the nearest suitable spot.", "Exit gate computes fee by duration and vehicle type; accepts payment.", "Display free spots per floor/type."],
    nonFunctional: ["Spot assignment must be correct under concurrent entries at multiple gates.", "Fee rules should be changeable without touching core classes.", "O(1)/O(log n) spot lookup."],
    clarifying: ["Can a small vehicle use a larger spot?", "Hourly or slab pricing? Lost-ticket penalty?", "Multiple entry/exit gates?", "Reservations or EV charging needed?"],
    entities: ["ParkingLot", "Floor", "Spot (type, occupied)", "Vehicle (type)", "Ticket", "Gate (Entry/Exit)", "FeeStrategy", "SpotAllocationStrategy", "Payment"],
    classDesign: `interface SpotAllocationStrategy { Optional<Spot> allocate(VehicleType t); }
interface FeeStrategy { Money fee(Ticket t, Instant exit); }
class ParkingLot { List<Floor> floors; Ticket park(Vehicle v); Receipt exit(String ticketId); }
class Floor { Map<SpotType, Deque<Spot>> free; }
class Ticket { String id; Vehicle v; Spot spot; Instant entry; }`,
    uml: { classes: [{ name: "ParkingLot", members: ["+park(Vehicle): Ticket", "+exit(id): Receipt"] }, { name: "Floor" }, { name: "Spot", members: ["-type", "-occupied"] }, { name: "Ticket" }, { name: "FeeStrategy", stereotype: "interface" }, { name: "HourlyFee" }],
      relations: [["ParkingLot", "Floor", "composition 1..*"], ["Floor", "Spot", "composition 1..*"], ["Ticket", "Spot", "association"], ["HourlyFee", "FeeStrategy", "implements"], ["ParkingLot", "FeeStrategy", "uses"]] },
    patterns: ["Strategy (fees, allocation)", "Singleton-ish ParkingLot (prefer DI)", "Factory for spots/vehicles", "Observer for display boards"],
    java: `public class ParkingLot {
    private final List<Floor> floors;
    private final FeeStrategy feeStrategy;
    private final Map<String, Ticket> active = new ConcurrentHashMap<>();
    private final Clock clock;

    public Ticket park(Vehicle v) {
        for (Floor f : floors) {
            Optional<Spot> spot = f.tryOccupy(v.type());   // atomic per floor
            if (spot.isPresent()) {
                Ticket t = new Ticket(UUID.randomUUID().toString(), v, spot.get(), clock.instant());
                active.put(t.id(), t);
                return t;
            }
        }
        throw new LotFullException(v.type());
    }

    public Receipt exit(String ticketId) {
        Ticket t = Optional.ofNullable(active.remove(ticketId)).orElseThrow(InvalidTicketException::new);
        Money fee = feeStrategy.fee(t, clock.instant());
        t.spot().release();
        return new Receipt(t, fee);
    }
}

class Floor {
    private final Map<SpotType, ConcurrentLinkedDeque<Spot>> free = new EnumMap<>(SpotType.class);
    Optional<Spot> tryOccupy(VehicleType vt) {
        for (SpotType st : SpotType.fitting(vt)) {           // smallest fitting first
            Spot s = free.get(st).pollFirst();                // lock-free removal
            if (s != null) { s.occupy(); return Optional.of(s); }
        }
        return Optional.empty();
    }
}`,
    edgeCases: ["Lot full for that vehicle type", "Lost/duplicate ticket", "Clock skew between gates (use server time)", "Vehicle exits within grace period (free)", "Spot under maintenance"],
    concurrency: ["Two gates must never assign the same spot — use a concurrent free-list per type (poll is atomic) or per-spot CAS.", "Ticket map is a `ConcurrentHashMap`; `remove` on exit makes double exit impossible."],
    testing: [...COMMON_TESTING, "Fee strategy table-driven tests (0 min, grace, 1h boundary, overnight)."],
    followUps: ["How would you add reservations?", "How would this change for a distributed multi-lot system?", "Add EV charging spots billed per kWh.", "How do you persist state across restarts?"],
  }),

  lld("lld-library", "Library Management System", "Beginner", 2, {
    statement: "Design a library system where members search, borrow, return and reserve books, with fines for late returns.",
    functional: ["Catalog search by title/author/subject.", "Members borrow up to N copies; due dates; renewals.", "Reservations queue when no copy is available.", "Fines for late returns; librarian adds/removes copies."],
    nonFunctional: ["Consistency: a copy can only be lent to one member.", "Extensible fine and borrowing policies per membership tier."],
    clarifying: ["Book vs BookItem (physical copy) distinction?", "Borrow limits per tier?", "Notifications on due date / reservation ready?"],
    entities: ["Book (ISBN, metadata)", "BookItem (barcode, status)", "Member / Librarian", "Loan", "Reservation", "Fine", "Catalog (search index)", "NotificationService"],
    classDesign: `class Catalog { List<Book> search(Query q); }
class LendingService { Loan checkout(Member m, String barcode); Fine checkin(String barcode); void reserve(Member m, Isbn isbn); }
interface FinePolicy { Money fine(Loan l, LocalDate returned); }`,
    uml: { classes: [{ name: "Book" }, { name: "BookItem", members: ["-barcode", "-status"] }, { name: "Member" }, { name: "Loan" }, { name: "Reservation" }, { name: "LendingService" }],
      relations: [["Book", "BookItem", "aggregation 1..*"], ["Loan", "BookItem", "association"], ["Loan", "Member", "association"], ["Reservation", "Book", "association"], ["LendingService", "Loan", "creates"]] },
    patterns: ["Strategy (FinePolicy, BorrowPolicy)", "Observer (reservation available → notify)", "Repository"],
    java: `public class LendingService {
    private final BookItemRepo items; private final LoanRepo loans;
    private final ReservationQueue reservations; private final FinePolicy finePolicy;
    private final Notifier notifier; private final Clock clock;

    public Loan checkout(Member m, String barcode) {
        if (loans.activeCount(m.id()) >= m.tier().maxLoans()) throw new LimitExceededException();
        BookItem item = items.lockForUpdate(barcode);          // DB row lock or version check
        if (item.status() != Status.AVAILABLE && !reservations.isFirst(item.isbn(), m.id()))
            throw new NotAvailableException();
        item.markLoaned();
        reservations.remove(item.isbn(), m.id());
        return loans.save(new Loan(m.id(), barcode, LocalDate.now(clock).plusDays(14)));
    }

    public Optional<Money> checkin(String barcode) {
        Loan loan = loans.findActive(barcode).orElseThrow();
        loan.close(LocalDate.now(clock));
        Money fine = finePolicy.fine(loan, loan.returnedOn());
        reservations.next(loan.isbn()).ifPresentOrElse(
            r -> { items.hold(barcode, r.memberId()); notifier.reservationReady(r); },
            () -> items.markAvailable(barcode));
        return fine.isZero() ? Optional.empty() : Optional.of(fine);
    }
}`,
    edgeCases: ["Member with unpaid fines tries to borrow", "Reserved copy not collected within hold window", "Renewal when someone else has reserved", "Lost book"],
    concurrency: ["Two members checking out the last copy: lock the BookItem row or use optimistic versioning.", "Reservation queue per ISBN must be FIFO and atomic."],
    testing: [...COMMON_TESTING, "Fine boundaries: due date, 1 day late, max fine cap."],
    followUps: ["Support e-books with concurrent licence limits.", "Search at scale — how would you index?", "Multi-branch libraries with transfers."],
  }),

  lld("lld-tic-tac-toe", "Tic-Tac-Toe", "Beginner", 2, {
    statement: "Design an N×N Tic-Tac-Toe game for two (or more) players with O(1) win detection.",
    functional: ["N×N board, configurable players and symbols.", "Players alternate moves; invalid moves rejected.", "Detect win/draw after each move.", "Undo last move (optional)."],
    nonFunctional: ["Win check O(1) per move.", "Easy to extend to AI players or different win rules."],
    clarifying: ["Board size fixed at 3 or N?", "More than two players?", "Win condition = full row/col/diagonal or K-in-a-row?"],
    entities: ["Game", "Board", "Player (Human/Bot)", "Move", "WinStrategy", "GameState"],
    classDesign: `class Game { Board board; Deque<Player> turns; GameState state; MoveResult play(int r, int c); }
interface Player { Move nextMove(Board b); }
class Board { int n; Symbol[][] cells; int[] rows, cols; int diag, anti; }`,
    uml: { classes: [{ name: "Game" }, { name: "Board" }, { name: "Player", stereotype: "interface" }, { name: "HumanPlayer" }, { name: "BotPlayer" }],
      relations: [["Game", "Board", "composition"], ["Game", "Player", "aggregation 2..*"], ["HumanPlayer", "Player", "implements"], ["BotPlayer", "Player", "implements"]] },
    patterns: ["Strategy (bot move, win rule)", "State (InProgress/Won/Draw)", "Command (undo)"],
    java: `class Board {
    private final int n; private final int[] rows, cols; private int diag, anti, filled;
    private final char[][] cells;
    Board(int n) { this.n = n; rows = new int[n]; cols = new int[n]; cells = new char[n][n]; }

    /** +1 for player A, -1 for player B: a line sums to ±n when won. */
    boolean place(int r, int c, char sym, int delta) {
        if (r < 0 || c < 0 || r >= n || c >= n || cells[r][c] != 0) throw new IllegalMoveException();
        cells[r][c] = sym; filled++;
        rows[r] += delta; cols[c] += delta;
        if (r == c) diag += delta;
        if (r + c == n - 1) anti += delta;
        int t = delta * n;
        return rows[r] == t || cols[c] == t || diag == t || anti == t;
    }
    boolean full() { return filled == n * n; }
}`,
    edgeCases: ["Move on occupied cell", "Move after game over", "Out-of-bounds input", "Simultaneous win and full board (win takes precedence)"],
    concurrency: ["Single game is turn-based; for an online server, serialise moves per game (actor/lock per game id)."],
    testing: ["Win on row/col/diag/anti-diag for n=3 and n=5.", "Draw detection; illegal move exceptions."],
    followUps: ["Support more than 2 players (counters per player).", "Add an unbeatable bot (minimax).", "Make it a networked game service."],
  }),

  lld("lld-elevator", "Elevator System", "Beginner", 4, {
    statement: "Design a controller for M elevators serving N floors that handles hall and car requests efficiently.",
    functional: ["Hall calls (up/down) on each floor; car calls inside elevators.", "Dispatch hall calls to the best elevator.", "Elevators move, stop, open/close doors; display direction/floor.", "Maintenance/emergency mode."],
    nonFunctional: ["Minimise average wait time; avoid starvation.", "Pluggable scheduling algorithm.", "Real-time responsiveness; safe state transitions."],
    clarifying: ["Number of elevators and floors?", "Capacity/weight limits?", "Optimise for wait time or energy?", "Express/zoned elevators?"],
    entities: ["ElevatorController (dispatcher)", "Elevator (state machine)", "Request (Hall/Car)", "Direction", "SchedulingStrategy", "Door", "Display"],
    classDesign: `interface DispatchStrategy { Elevator choose(HallCall call, List<Elevator> cars); }
class Elevator { int floor; Direction dir; State state; TreeSet<Integer> upStops, downStops; void step(); }
enum State { IDLE, MOVING, DOORS_OPEN, MAINTENANCE }`,
    uml: { classes: [{ name: "ElevatorController" }, { name: "Elevator", members: ["-floor", "-direction", "-state", "+step()"] }, { name: "DispatchStrategy", stereotype: "interface" }, { name: "NearestCarStrategy" }, { name: "Request" }],
      relations: [["ElevatorController", "Elevator", "aggregation 1..*"], ["ElevatorController", "DispatchStrategy", "uses"], ["NearestCarStrategy", "DispatchStrategy", "implements"]] },
    patterns: ["State (elevator states)", "Strategy (dispatch)", "Observer (displays)", "Command (requests)"],
    java: `class Elevator {
    private int floor; private Direction dir = Direction.IDLE;
    private final TreeSet<Integer> up = new TreeSet<>(), down = new TreeSet<>();

    synchronized void addStop(int f) { (f >= floor ? up : down).add(f); if (dir == Direction.IDLE) dir = f >= floor ? Direction.UP : Direction.DOWN; }

    /** SCAN/LOOK: serve all stops in current direction, then reverse. */
    synchronized void step() {
        if (dir == Direction.UP) {
            Integer next = up.ceiling(floor);
            if (next == null) { dir = down.isEmpty() ? Direction.IDLE : Direction.DOWN; return; }
            floor += Integer.compare(next, floor);
            if (floor == next) { up.remove(next); openDoors(); }
        } else if (dir == Direction.DOWN) {
            Integer next = down.floor(floor);
            if (next == null) { dir = up.isEmpty() ? Direction.IDLE : Direction.UP; return; }
            floor -= Integer.compare(floor, next);
            if (floor == next) { down.remove(next); openDoors(); }
        }
    }
}

class NearestCarStrategy implements DispatchStrategy {
    public Elevator choose(HallCall c, List<Elevator> cars) {
        return cars.stream().filter(Elevator::inService)
            .min(Comparator.comparingInt(e -> e.costTo(c))) // distance + direction penalty
            .orElseThrow();
    }
}`,
    edgeCases: ["All elevators in maintenance", "Request for current floor", "Over-capacity", "Hall call while elevator passes in opposite direction"],
    concurrency: ["Requests arrive from many threads; each Elevator guards its stop sets; controller assignment is atomic per call."],
    testing: ["Simulate ticks with a fake clock; assert order of floors served for a scripted request set.", "Starvation test: far request is eventually served."],
    followUps: ["Destination dispatch (choose floor before boarding).", "Peak-hour zoning.", "Energy-optimised scheduling."],
  }),

  lld("lld-atm", "ATM", "Beginner", 4, {
    statement: "Design an ATM that authenticates a card + PIN and supports balance enquiry, withdrawal and deposit, dispensing notes correctly.",
    functional: ["Insert card, enter PIN (3 attempts).", "Balance, withdraw, deposit, mini statement.", "Dispense cash with fewest notes from available denominations.", "Talk to bank backend for authorisation."],
    nonFunctional: ["Never dispense without a confirmed debit; never debit without dispense (compensate on failure).", "Secure PIN handling.", "Clear state transitions."],
    clarifying: ["Which denominations? Per-transaction limits?", "Offline behaviour if bank is unreachable?", "Multiple accounts per card?"],
    entities: ["ATM", "ATMState (Idle, CardInserted, Authenticated, Transaction)", "CashDispenser (chain of note dispensers)", "BankService", "Card", "Transaction"],
    classDesign: `interface AtmState { void insertCard(Atm a, Card c); void enterPin(Atm a, String pin); void withdraw(Atm a, int amt); void eject(Atm a); }
abstract class NoteDispenser { NoteDispenser next; abstract void dispense(int amount, Map<Integer,Integer> out); }`,
    uml: { classes: [{ name: "Atm" }, { name: "AtmState", stereotype: "interface" }, { name: "IdleState" }, { name: "AuthenticatedState" }, { name: "NoteDispenser", stereotype: "abstract" }, { name: "BankService", stereotype: "interface" }],
      relations: [["Atm", "AtmState", "has current"], ["IdleState", "AtmState", "implements"], ["AuthenticatedState", "AtmState", "implements"], ["Atm", "NoteDispenser", "uses chain"], ["Atm", "BankService", "uses"]] },
    patterns: ["State", "Chain of Responsibility (note dispensing)", "Facade (BankService)", "Command (transactions)"],
    java: `class AuthenticatedState implements AtmState {
    public void withdraw(Atm atm, int amount) {
        if (!atm.dispenser().canDispense(amount)) { atm.screen("Cannot dispense this amount"); return; }
        String txId = atm.bank().authoriseDebit(atm.card(), amount);       // hold funds
        try {
            atm.dispenser().dispense(amount);
            atm.bank().confirm(txId);                                        // capture
        } catch (DispenseException e) {
            atm.bank().reverse(txId);                                        // compensate
            atm.screen("Transaction failed, no money debited");
        }
        atm.setState(new IdleState()); atm.ejectCard();
    }
}

class NoteDispenser {
    private final int note; private int count; private final NoteDispenser next;
    boolean canDispense(int amt) { int use = Math.min(amt / note, count); int rest = amt - use * note;
        return rest == 0 || (next != null && next.canDispense(rest)); }
}`,
    edgeCases: ["Amount not a multiple of smallest note", "Insufficient notes of a denomination", "Network failure after debit", "Card retained after 3 wrong PINs", "Power failure mid-dispense"],
    concurrency: ["One session per ATM; bank side must make debit idempotent by transaction id (retries)."],
    testing: ["Dispense combinations (greedy correctness for given denominations).", "Failure injection: dispenser throws → reversal called once."],
    followUps: ["Why might greedy note selection fail for some denominations?", "How do you reconcile cash at end of day?", "Add cardless (UPI/QR) withdrawals."],
  }),

  // ───────────────────────── Intermediate ─────────────────────────
  lld("lld-splitwise", "Splitwise", "Intermediate", 4, {
    statement: "Design an expense-sharing app where users add expenses split equally, exactly or by percentage, and see simplified balances.",
    functional: ["Users and groups.", "Add expense with payer(s) and split type (EQUAL/EXACT/PERCENT/SHARES).", "Show who owes whom; settle up.", "Simplify debts within a group."],
    nonFunctional: ["Money precision (no floating point).", "Balances always sum to zero.", "Extensible split types."],
    clarifying: ["Multiple payers per expense?", "Multi-currency?", "Edit/delete expenses with history?"],
    entities: ["User", "Group", "Expense", "Split (Equal/Exact/Percent)", "BalanceSheet", "SplitStrategy", "Settlement"],
    classDesign: `interface SplitStrategy { Map<UserId, Money> shares(Money total, List<SplitInput> inputs); }
class BalanceSheet { Map<UserId, Map<UserId, Money>> owes; void apply(Expense e); List<Transfer> simplify(); }`,
    uml: { classes: [{ name: "Expense" }, { name: "SplitStrategy", stereotype: "interface" }, { name: "EqualSplit" }, { name: "PercentSplit" }, { name: "BalanceSheet" }, { name: "Group" }],
      relations: [["Group", "Expense", "aggregation 0..*"], ["Expense", "SplitStrategy", "uses"], ["EqualSplit", "SplitStrategy", "implements"], ["PercentSplit", "SplitStrategy", "implements"], ["Group", "BalanceSheet", "composition"]] },
    patterns: ["Strategy (split types)", "Factory (create split from type)", "Observer (notify participants)"],
    java: `class EqualSplit implements SplitStrategy {
    public Map<UserId, Long> shares(long totalPaise, List<UserId> users) {
        long base = totalPaise / users.size(), rem = totalPaise % users.size();
        Map<UserId, Long> out = new LinkedHashMap<>();
        for (int i = 0; i < users.size(); i++) out.put(users.get(i), base + (i < rem ? 1 : 0)); // distribute paise
        return out;
    }
}

/** Debt simplification: net balances, then greedily match largest creditor with largest debtor. */
List<Transfer> simplify(Map<UserId, Long> net) {
    PriorityQueue<Map.Entry<UserId, Long>> cred = new PriorityQueue<>((a, b) -> Long.compare(b.getValue(), a.getValue()));
    PriorityQueue<Map.Entry<UserId, Long>> debt = new PriorityQueue<>((a, b) -> Long.compare(a.getValue(), b.getValue()));
    net.entrySet().forEach(e -> { if (e.getValue() > 0) cred.add(e); else if (e.getValue() < 0) debt.add(e); });
    List<Transfer> out = new ArrayList<>();
    while (!cred.isEmpty() && !debt.isEmpty()) {
        var c = cred.poll(); var d = debt.poll();
        long amt = Math.min(c.getValue(), -d.getValue());
        out.add(new Transfer(d.getKey(), c.getKey(), amt));
        if (c.getValue() - amt > 0) cred.add(Map.entry(c.getKey(), c.getValue() - amt));
        if (d.getValue() + amt < 0) debt.add(Map.entry(d.getKey(), d.getValue() + amt));
    }
    return out;
}`,
    edgeCases: ["Rounding remainder paise", "Percentages not summing to 100", "Exact splits not summing to total", "User leaves group with non-zero balance"],
    concurrency: ["Concurrent expense additions to a group: update balances in one transaction per group (or event-sourced ledger)."],
    testing: ["Invariant: sum of all balances == 0 after any sequence of expenses.", "Split strategy validation tests."],
    followUps: ["Minimum number of transactions is NP-hard — why is greedy acceptable?", "Multi-currency with FX at expense time.", "Audit history / undo."],
  }),

  lld("lld-vending-machine", "Vending Machine", "Intermediate", 4, {
    statement: "Design a vending machine that accepts coins/notes, lets users select products, dispenses items and returns change.",
    functional: ["Inventory of products in slots with prices.", "Accept coins/notes; show balance.", "Select product, dispense, return change; cancel and refund.", "Admin restock and collect cash."],
    nonFunctional: ["Correct state transitions — no dispensing without payment.", "Change-making must be possible before accepting purchase."],
    clarifying: ["Accepted denominations?", "Card payments?", "What if exact change cannot be made?"],
    entities: ["VendingMachine", "State (Idle, HasMoney, Dispensing, OutOfService)", "Inventory/Slot", "Product", "CashBox", "ChangeMaker"],
    classDesign: `interface State { void insert(Coin c); void select(String slot); void cancel(); }
class VendingMachine { State state; Inventory inv; CashBox cash; long balance; }`,
    uml: { classes: [{ name: "VendingMachine" }, { name: "State", stereotype: "interface" }, { name: "IdleState" }, { name: "HasMoneyState" }, { name: "Inventory" }, { name: "CashBox" }],
      relations: [["VendingMachine", "State", "has current"], ["IdleState", "State", "implements"], ["HasMoneyState", "State", "implements"], ["VendingMachine", "Inventory", "composition"], ["VendingMachine", "CashBox", "composition"]] },
    patterns: ["State", "Strategy (change making)", "Singleton (per machine)"],
    java: `class HasMoneyState implements State {
    private final VendingMachine vm;
    public void select(String slotId) {
        Slot slot = vm.inventory().slot(slotId);
        if (slot.isEmpty()) { vm.display("Sold out"); return; }
        long change = vm.balance() - slot.price();
        if (change < 0) { vm.display("Insert " + (-change)); return; }
        Optional<Map<Coin, Integer>> coins = vm.cashBox().makeChange(change); // check BEFORE dispensing
        if (coins.isEmpty()) { vm.display("Exact change only"); return; }
        slot.dispenseOne();
        vm.cashBox().release(coins.get());
        vm.resetBalance();
        vm.setState(vm.idle());
    }
    public void cancel() { vm.cashBox().release(vm.cashBox().makeChange(vm.balance()).orElseThrow()); vm.resetBalance(); vm.setState(vm.idle()); }
}`,
    edgeCases: ["Product jam after payment (refund)", "Cannot make change", "Insert money while out of service", "Price change while user is mid-transaction"],
    concurrency: ["Single-user physical machine; for remote ordering, serialise commands through one state machine."],
    testing: ["State transition table tests for every (state, event) pair.", "Change-making with limited coins."],
    followUps: ["Add UPI/card payments.", "Remote telemetry and restock alerts.", "Dynamic pricing."],
  }),

  lld("lld-movie-booking", "Movie Ticket Booking", "Intermediate", 6, {
    statement: "Design a BookMyShow-like system to browse movies and shows and book seats without double booking.",
    functional: ["Search movies by city/theatre/date.", "View seat map for a show.", "Hold selected seats for a few minutes; pay; confirm booking.", "Cancel and refund."],
    nonFunctional: ["No double booking under heavy concurrency (blockbuster openings).", "Holds expire automatically.", "Idempotent payment confirmation."],
    clarifying: ["Seat hold duration?", "Seat categories and pricing?", "Partial cancellations?"],
    entities: ["Movie", "Theatre", "Screen", "Seat", "Show", "ShowSeat (status: FREE/HELD/BOOKED, holdExpiry, version)", "Booking", "Payment"],
    classDesign: `class BookingService { Hold hold(ShowId s, List<SeatId> seats, UserId u); Booking confirm(HoldId h, PaymentRef p); void release(HoldId h); }
class ShowSeat { SeatStatus status; Instant holdUntil; long version; }`,
    uml: { classes: [{ name: "Show" }, { name: "ShowSeat", members: ["-status", "-holdUntil", "-version"] }, { name: "Booking" }, { name: "BookingService" }, { name: "PaymentService", stereotype: "interface" }],
      relations: [["Show", "ShowSeat", "composition 1..*"], ["Booking", "ShowSeat", "association 1..*"], ["BookingService", "PaymentService", "uses"]] },
    patterns: ["State (seat status)", "Strategy (pricing)", "Observer (notifications)", "Facade (BookingService)"],
    java: `@Transactional
public Hold hold(long showId, List<Long> seatIds, long userId) {
    Instant now = clock.instant();
    // Atomic conditional update: succeeds only for seats that are FREE or whose hold expired.
    int updated = jdbc.update("""
        UPDATE show_seat SET status = 'HELD', held_by = ?, hold_until = ?
        WHERE show_id = ? AND seat_id = ANY(?) AND (status = 'FREE' OR (status = 'HELD' AND hold_until < ?))
        """, userId, now.plus(Duration.ofMinutes(8)), showId, seatIds.toArray(new Long[0]), now);
    if (updated != seatIds.size()) throw new SeatsUnavailableException();   // whole tx rolls back
    return holds.save(new Hold(showId, seatIds, userId, now.plus(Duration.ofMinutes(8))));
}`,
    edgeCases: ["Hold expires during payment (re-check on confirm)", "Payment success callback arrives twice", "User selects seats across categories", "Show cancelled after bookings"],
    concurrency: ["All-or-nothing conditional UPDATE inside a transaction prevents double booking.", "Alternative: Redis SETNX per seat with TTL for holds, DB for final booking."],
    testing: ["100 threads try to hold the same seat → exactly one succeeds.", "Expired hold can be re-held."],
    followUps: ["How do you handle a flash sale with a million users?", "Virtual waiting room.", "Seat suggestions (best available)."],
  }),

  lld("lld-food-delivery", "Food Delivery System", "Intermediate", 6, {
    statement: "Design the core domain of a Swiggy/Zomato-like app: restaurants, menus, cart, orders, delivery assignment and order tracking.",
    functional: ["Browse restaurants and menus.", "Cart (single restaurant), place order, pay.", "Restaurant accepts/prepares; assign delivery partner.", "Track order status end-to-end."],
    nonFunctional: ["Order state transitions must be valid and auditable.", "Pluggable partner assignment strategy.", "Idempotent order placement."],
    clarifying: ["Scheduled orders?", "Multiple restaurants per order?", "Cancellation rules by state?"],
    entities: ["Customer", "Restaurant", "MenuItem", "Cart", "Order (state machine)", "DeliveryPartner", "AssignmentStrategy", "Payment", "OrderEvent"],
    classDesign: `enum OrderStatus { PLACED, ACCEPTED, PREPARING, READY, PICKED_UP, DELIVERED, CANCELLED }
class Order { OrderStatus status; void transition(OrderStatus to); }
interface AssignmentStrategy { Optional<DeliveryPartner> assign(Order o, List<DeliveryPartner> nearby); }`,
    uml: { classes: [{ name: "Order", members: ["-status", "+transition()"] }, { name: "Restaurant" }, { name: "Cart" }, { name: "DeliveryPartner" }, { name: "AssignmentStrategy", stereotype: "interface" }, { name: "OrderService" }],
      relations: [["Order", "Restaurant", "association"], ["Order", "DeliveryPartner", "association 0..1"], ["OrderService", "AssignmentStrategy", "uses"], ["Cart", "Order", "converts to"]] },
    patterns: ["State (order lifecycle)", "Strategy (assignment, pricing)", "Observer (status updates)", "Builder (order)"],
    java: `public enum OrderStatus {
    PLACED, ACCEPTED, PREPARING, READY, PICKED_UP, DELIVERED, CANCELLED;
    private static final Map<OrderStatus, Set<OrderStatus>> NEXT = Map.of(
        PLACED, EnumSet.of(ACCEPTED, CANCELLED), ACCEPTED, EnumSet.of(PREPARING, CANCELLED),
        PREPARING, EnumSet.of(READY), READY, EnumSet.of(PICKED_UP), PICKED_UP, EnumSet.of(DELIVERED),
        DELIVERED, EnumSet.noneOf(OrderStatus.class), CANCELLED, EnumSet.noneOf(OrderStatus.class));
    public boolean canMoveTo(OrderStatus to) { return NEXT.get(this).contains(to); }
}

class Order {
    private OrderStatus status = OrderStatus.PLACED; private long version;
    private final List<OrderEvent> events = new ArrayList<>();
    synchronized void transition(OrderStatus to, Instant at) {
        if (!status.canMoveTo(to)) throw new IllegalStateTransition(status, to);
        events.add(new OrderEvent(status, to, at)); status = to;
    }
}`,
    edgeCases: ["Restaurant rejects after payment (refund)", "No partner available", "Partner cancels after pickup", "Item goes out of stock between cart and order"],
    concurrency: ["Optimistic versioning on Order; partner assignment must lock the partner (one active order or capacity N)."],
    testing: ["Exhaustive transition table tests.", "Assignment strategy picks nearest available partner."],
    followUps: ["Batching multiple orders per partner.", "ETA prediction.", "How does this map to microservices and events?"],
  }),

  lld("lld-ride-booking", "Ride Booking System", "Intermediate", 9, {
    statement: "Design the core of an Uber-like ride app: request ride, match driver, trip lifecycle, fare calculation and ratings.",
    functional: ["Rider requests ride (pickup, drop, vehicle type).", "Match nearby available driver; driver accepts/declines.", "Trip states: REQUESTED → ACCEPTED → ARRIVED → STARTED → COMPLETED/CANCELLED.", "Fare calculation with surge; payments; ratings."],
    nonFunctional: ["A driver can be matched to only one trip at a time.", "Matching within seconds; pluggable fare and matching strategies."],
    clarifying: ["Pooling/shared rides?", "Surge pricing model?", "Cancellation fees?"],
    entities: ["Rider", "Driver (status, location)", "Trip (state)", "Location", "MatchingStrategy", "FareStrategy", "Payment", "Rating"],
    classDesign: `interface MatchingStrategy { List<Driver> candidates(Location pickup, VehicleType t); }
interface FareStrategy { Money fare(Trip t, SurgeMultiplier s); }
class TripService { Trip request(RideRequest r); void accept(TripId t, DriverId d); void complete(TripId t); }`,
    uml: { classes: [{ name: "TripService" }, { name: "Trip", members: ["-state"] }, { name: "Driver", members: ["-status", "-location"] }, { name: "MatchingStrategy", stereotype: "interface" }, { name: "FareStrategy", stereotype: "interface" }],
      relations: [["TripService", "Trip", "creates"], ["Trip", "Driver", "association 0..1"], ["TripService", "MatchingStrategy", "uses"], ["TripService", "FareStrategy", "uses"]] },
    patterns: ["State (trip, driver)", "Strategy (matching, fare)", "Observer (location/status updates)", "Factory (vehicle types)"],
    java: `public void accept(UUID tripId, UUID driverId) {
    Driver d = drivers.get(driverId);
    // CAS on driver status guarantees one trip per driver even with parallel offers.
    if (!d.status().compareAndSet(DriverStatus.AVAILABLE, DriverStatus.ON_TRIP))
        throw new DriverBusyException();
    Trip t = trips.get(tripId);
    synchronized (t) {
        if (t.state() != TripState.REQUESTED) { d.status().set(DriverStatus.AVAILABLE); throw new TripTakenException(); }
        t.assign(d); t.moveTo(TripState.ACCEPTED);
    }
}

class TimeDistanceFare implements FareStrategy {
    public Money fare(Trip t, double surge) {
        long base = 5000 + 1200 * t.km() + 200 * t.minutes();   // paise
        return Money.paise(Math.round(base * surge));
    }
}`,
    edgeCases: ["Driver goes offline after accepting", "Rider cancels after driver arrives (fee)", "GPS drift / no location updates", "Two drivers accept the same trip"],
    concurrency: ["Atomic driver status transition; trip state guarded per trip.", "Offer requests to drivers in batches with timeouts."],
    testing: [...COMMON_TESTING, "Fare boundaries and surge rounding."],
    followUps: ["How do you find nearby drivers efficiently (geohash/quadtree)?", "Ride pooling.", "How would you scale matching across a city?"],
  }),

  // ─────────────────────────── Advanced ───────────────────────────
  lld("lld-notification-service", "Notification Service", "Advanced", 6, {
    statement: "Design an in-process notification library/service that sends messages over email, SMS and push using templates, user preferences, retries and rate limits.",
    functional: ["Send notification to a user via one or more channels.", "Templates with variables; per-user channel preferences and quiet hours.", "Retries with backoff; fallback channel.", "Track delivery status."],
    nonFunctional: ["Add new channels without modifying core.", "At-least-once delivery with idempotency (dedupe key).", "Rate-limit per user/channel."],
    clarifying: ["Transactional vs marketing?", "Priority levels?", "Scheduling (send later)?"],
    entities: ["Notification", "Channel (Email/SMS/Push)", "ChannelSender", "Template", "UserPreference", "RetryPolicy", "DeliveryRecord"],
    classDesign: `interface ChannelSender { Channel channel(); SendResult send(RenderedMessage m); }
class NotificationService { void notify(NotificationRequest r); }
class RetryPolicy { Duration backoff(int attempt); boolean retryable(Throwable t); }`,
    uml: { classes: [{ name: "NotificationService" }, { name: "ChannelSender", stereotype: "interface" }, { name: "EmailSender" }, { name: "SmsSender" }, { name: "TemplateEngine" }, { name: "PreferenceStore" }],
      relations: [["NotificationService", "ChannelSender", "uses *"], ["EmailSender", "ChannelSender", "implements"], ["SmsSender", "ChannelSender", "implements"], ["NotificationService", "TemplateEngine", "uses"], ["NotificationService", "PreferenceStore", "uses"]] },
    patterns: ["Strategy / plugin registry (channel senders)", "Template Method (render → send → record)", "Decorator (retry, rate-limit around senders)", "Observer (delivery callbacks)"],
    java: `public final class RetryingSender implements ChannelSender {      // Decorator
    private final ChannelSender delegate; private final RetryPolicy policy; private final Sleeper sleeper;
    public SendResult send(RenderedMessage m) {
        for (int attempt = 1; ; attempt++) {
            try { return delegate.send(m); }
            catch (Exception e) {
                if (!policy.retryable(e) || attempt >= policy.maxAttempts()) return SendResult.failed(e);
                sleeper.sleep(policy.backoff(attempt));             // exponential + jitter
            }
        }
    }
    public Channel channel() { return delegate.channel(); }
}

public void notify(NotificationRequest req) {
    if (!dedupe.firstTime(req.idempotencyKey())) return;          // at-least-once upstream
    Preferences p = prefs.of(req.userId());
    for (Channel c : p.channelsFor(req.type())) {
        if (p.inQuietHours(clock) && !req.urgent()) { scheduler.later(req, c, p.quietEnd()); continue; }
        if (!limiter.tryAcquire(req.userId(), c)) continue;
        senders.get(c).send(templates.render(req.template(), req.vars(), c));
    }
}`,
    edgeCases: ["Provider outage (fallback channel)", "User unsubscribed", "Invalid phone/email", "Duplicate events from upstream", "Template variable missing"],
    concurrency: ["Senders are stateless; rate limiter and dedupe store must be thread-safe (or Redis-backed when distributed)."],
    testing: ["Fake senders that fail N times → assert retries and backoff calls.", "Preference and quiet-hour rules."],
    followUps: ["Scale to millions/day: queue per channel, worker pools.", "Exactly-once is impossible — how do you minimise duplicates?", "Priority queues for OTPs vs marketing."],
  }),

  lld("lld-payment-processing", "Payment Processing System", "Advanced", 9, {
    statement: "Design the payment module of an e-commerce backend: create payment intents, route to gateways, handle callbacks, refunds and reconciliation safely.",
    functional: ["Create payment for an order (card/UPI/wallet).", "Route to a gateway; handle sync response and async webhooks.", "Refunds (full/partial).", "Ledger entries; daily reconciliation."],
    nonFunctional: ["Idempotency everywhere (client retries, webhook redelivery).", "No double charge; auditable state history.", "Gateway failover."],
    clarifying: ["Which payment methods and gateways?", "Auth+capture or direct sale?", "Multi-currency?", "PCI scope — do we store card data? (No: tokenise.)"],
    entities: ["Payment (state machine)", "PaymentAttempt", "GatewayAdapter", "Router", "Refund", "LedgerEntry", "IdempotencyRecord", "WebhookEvent"],
    classDesign: `enum PaymentState { CREATED, PENDING, AUTHORIZED, CAPTURED, FAILED, REFUNDED, PARTIALLY_REFUNDED }
interface GatewayAdapter { GatewayResponse charge(ChargeRequest r); RefundResponse refund(RefundRequest r); boolean verifyWebhook(byte[] body, String sig); }
class PaymentService { Payment create(CreatePayment cmd, String idemKey); void onWebhook(WebhookEvent e); Refund refund(PaymentId id, Money amt, String idemKey); }`,
    uml: { classes: [{ name: "PaymentService" }, { name: "Payment", members: ["-state", "-amount", "-version"] }, { name: "GatewayAdapter", stereotype: "interface" }, { name: "RazorpayAdapter" }, { name: "StripeAdapter" }, { name: "Ledger" }],
      relations: [["PaymentService", "Payment", "manages"], ["PaymentService", "GatewayAdapter", "uses via Router"], ["RazorpayAdapter", "GatewayAdapter", "implements"], ["StripeAdapter", "GatewayAdapter", "implements"], ["PaymentService", "Ledger", "writes"]] },
    patterns: ["Adapter (gateways)", "Strategy (routing)", "State (payment lifecycle)", "Command + idempotency key", "Outbox (publish payment events reliably)"],
    java: `@Transactional
public Payment create(CreatePayment cmd, String idemKey) {
    Optional<IdempotencyRecord> existing = idem.find(cmd.merchantId(), idemKey);
    if (existing.isPresent()) return existing.get().replay(Payment.class);   // same response on retry
    Payment p = payments.save(Payment.created(cmd));
    idem.save(cmd.merchantId(), idemKey, p);
    outbox.add(new PaymentCreated(p.id()));                                   // same transaction
    return p;
}

@Transactional
public void onWebhook(WebhookEvent e) {
    if (!router.adapter(e.gateway()).verifyWebhook(e.raw(), e.signature())) throw new BadSignature();
    if (!processedEvents.insertIfAbsent(e.gateway(), e.eventId())) return;    // redelivery
    Payment p = payments.lockById(e.paymentId());
    PaymentState next = e.toState();
    if (!p.state().canMoveTo(next)) { log.warn("ignoring out-of-order {}", e); return; }
    p.moveTo(next);
    ledger.record(p, e);
    outbox.add(new PaymentStateChanged(p.id(), next));
}`,
    edgeCases: ["Timeout from gateway (unknown outcome → query status, never blind retry charge)", "Webhook arrives before sync response", "Partial refunds exceeding captured amount", "Currency rounding", "Duplicate client submit"],
    concurrency: ["Row lock / version on Payment for state transitions.", "Unique constraint on (merchant, idempotency_key) and (gateway, event_id)."],
    testing: ["Idempotency: same key twice → one payment.", "Out-of-order webhooks keep valid final state.", "Gateway timeout → status poll path."],
    followUps: ["Design reconciliation with gateway settlement files.", "Saga across order, inventory and payment.", "How do you route for success rate and cost?"],
  }),

  lld("lld-logging-framework", "Logging Framework", "Advanced", 6, {
    statement: "Design a logging library like Log4j/SLF4J: loggers with levels, pluggable appenders and formatters, async logging.",
    functional: ["Log at levels TRACE..FATAL with per-logger thresholds.", "Hierarchical logger names inherit config.", "Multiple appenders (console, file, rolling file, remote) with formatters.", "Async mode with bounded buffer."],
    nonFunctional: ["Very low overhead when a level is disabled.", "Thread-safe; never block application threads indefinitely.", "Extensible appenders/formatters."],
    clarifying: ["Structured (JSON) logs?", "What to do when buffer is full — drop or block?", "MDC/trace context support?"],
    entities: ["Logger", "Level", "LogEvent", "Appender", "Formatter/Layout", "LoggerFactory/Registry", "AsyncAppender"],
    classDesign: `interface Appender { void append(LogEvent e); }
interface Layout { String format(LogEvent e); }
class Logger { String name; Level level; List<Appender> appenders; Logger parent; void log(Level l, String msg, Object... args); }`,
    uml: { classes: [{ name: "LoggerFactory" }, { name: "Logger" }, { name: "Appender", stereotype: "interface" }, { name: "ConsoleAppender" }, { name: "AsyncAppender" }, { name: "Layout", stereotype: "interface" }],
      relations: [["LoggerFactory", "Logger", "creates/caches"], ["Logger", "Appender", "aggregation *"], ["ConsoleAppender", "Appender", "implements"], ["AsyncAppender", "Appender", "decorates"], ["ConsoleAppender", "Layout", "uses"]] },
    patterns: ["Singleton/Registry (LoggerFactory)", "Chain of Responsibility (logger hierarchy)", "Decorator (AsyncAppender)", "Strategy (Layout)", "Observer"],
    java: `public final class AsyncAppender implements Appender, AutoCloseable {
    private final BlockingQueue<LogEvent> queue; private final Appender delegate;
    private final AtomicLong dropped = new AtomicLong(); private final Thread worker;
    public AsyncAppender(Appender delegate, int capacity) {
        this.delegate = delegate; this.queue = new ArrayBlockingQueue<>(capacity);
        worker = Thread.ofPlatform().daemon().name("async-log").start(this::drain);
    }
    public void append(LogEvent e) { if (!queue.offer(e)) dropped.incrementAndGet(); }   // never block callers
    private void drain() {
        try { while (true) delegate.append(queue.take()); }
        catch (InterruptedException ie) { List<LogEvent> rest = new ArrayList<>(); queue.drainTo(rest); rest.forEach(delegate::append); }
    }
    public void close() { worker.interrupt(); }
}

public void log(Level l, String fmt, Object... args) {
    if (!l.isAtLeast(effectiveLevel())) return;          // cheap check first: no formatting cost
    LogEvent e = new LogEvent(name, l, fmt, args, Instant.now(), Thread.currentThread().getName(), Mdc.copy());
    for (Logger lg = this; lg != null; lg = lg.additive ? lg.parent : null) lg.appenders.forEach(a -> a.append(e));
}`,
    edgeCases: ["Appender throws (must not break app)", "Disk full", "Shutdown with events in buffer", "Recursive logging inside appender"],
    concurrency: ["Bounded queue + single writer thread per file; file appender writes are serialised.", "Config reload must be atomic (copy-on-write)."],
    testing: ["Level filtering and hierarchy inheritance.", "Async appender flushes on close; drops counted when full."],
    followUps: ["Rolling by size/time.", "Ship logs to a central system (see Distributed Logging design).", "Sampling noisy logs."],
  }),

  lld("lld-in-memory-cache", "In-memory Cache", "Advanced", 4, {
    statement: "Design a thread-safe, generic in-memory cache with pluggable eviction (LRU/LFU), TTL and stats.",
    functional: ["get/put/delete with capacity limit.", "Eviction policies: LRU, LFU (pluggable).", "Per-entry TTL with lazy + background expiry.", "Hit/miss/eviction stats; optional loader (read-through)."],
    nonFunctional: ["O(1) get/put.", "High concurrency for reads.", "No memory leak from expired entries."],
    clarifying: ["Capacity by count or bytes?", "Single node only?", "Write-through to a backing store?"],
    entities: ["Cache<K,V>", "EvictionPolicy<K>", "CacheEntry (value, expiresAt)", "Stats", "CacheLoader"],
    classDesign: `interface EvictionPolicy<K> { void onAccess(K k); void onInsert(K k); void onRemove(K k); K victim(); }
class Cache<K,V> { Optional<V> get(K k); void put(K k, V v, Duration ttl); }`,
    uml: { classes: [{ name: "Cache<K,V>" }, { name: "EvictionPolicy<K>", stereotype: "interface" }, { name: "LruPolicy" }, { name: "LfuPolicy" }, { name: "CacheEntry" }],
      relations: [["Cache<K,V>", "EvictionPolicy<K>", "uses"], ["LruPolicy", "EvictionPolicy<K>", "implements"], ["LfuPolicy", "EvictionPolicy<K>", "implements"], ["Cache<K,V>", "CacheEntry", "composition *"]] },
    patterns: ["Strategy (eviction)", "Decorator (stats, loading)", "Template Method"],
    java: `public final class Cache<K, V> {
    private final Map<K, Entry<V>> map = new HashMap<>();
    private final EvictionPolicy<K> policy; private final int capacity; private final Clock clock;
    private final ReentrantLock lock = new ReentrantLock();   // simple & correct; stripe for scale
    record Entry<V>(V value, long expiresAtMs) {}

    public Optional<V> get(K key) {
        lock.lock();
        try {
            Entry<V> e = map.get(key);
            if (e == null) return Optional.empty();
            if (e.expiresAtMs() <= clock.millis()) { map.remove(key); policy.onRemove(key); return Optional.empty(); }
            policy.onAccess(key);
            return Optional.of(e.value());
        } finally { lock.unlock(); }
    }

    public void put(K key, V value, Duration ttl) {
        lock.lock();
        try {
            if (!map.containsKey(key) && map.size() >= capacity) { K v = policy.victim(); map.remove(v); policy.onRemove(v); }
            map.put(key, new Entry<>(value, clock.millis() + ttl.toMillis()));
            policy.onInsert(key);
        } finally { lock.unlock(); }
    }
}
// LFU in O(1): Map<K,Integer> freq + Map<Integer, LinkedHashSet<K>> buckets + int minFreq.`,
    edgeCases: ["Capacity 0", "Put existing key (update, not evict)", "All entries expired", "Loader throws / slow (stampede)"],
    concurrency: ["Single lock is correct; scale via lock striping (segments) or a concurrent map + approximate LRU (Caffeine's TinyLFU).", "Prevent stampede: one in-flight load per key (`computeIfAbsent` with futures)."],
    testing: ["Eviction order tests for LRU and LFU (ties broken by recency).", "TTL with fake clock.", "Concurrent stress test for consistency."],
    followUps: ["How does Caffeine's W-TinyLFU beat LRU?", "Make it distributed (consistent hashing).", "Memory-bounded by bytes."],
  }),

  lld("lld-rate-limiter", "Rate Limiter", "Advanced", 5, {
    statement: "Design a rate-limiting library supporting multiple algorithms, per-key limits and pluggable storage (local or Redis).",
    functional: ["`tryAcquire(key)` returns allowed/denied with retry-after.", "Algorithms: token bucket, fixed window, sliding window log/counter, leaky bucket.", "Per-client/endpoint rules from config.", "Local and distributed (Redis) backends."],
    nonFunctional: ["O(1) per check, minimal locking.", "Accurate under concurrency; fail-open vs fail-closed configurable.", "Low latency (< 1 ms local)."],
    clarifying: ["Limit by user, IP, API key, endpoint?", "Hard vs soft limits?", "Burst allowance?"],
    entities: ["RateLimiter", "Rule (limit, window, algorithm)", "LimiterAlgorithm", "Store (InMemory/Redis)", "Decision"],
    classDesign: `interface LimiterAlgorithm { Decision tryAcquire(String key, Rule rule, long nowMs); }
class RateLimiter { Decision check(Request r); } // resolves rule → algorithm`,
    uml: { classes: [{ name: "RateLimiter" }, { name: "RuleResolver" }, { name: "LimiterAlgorithm", stereotype: "interface" }, { name: "TokenBucket" }, { name: "SlidingWindowCounter" }, { name: "Store", stereotype: "interface" }],
      relations: [["RateLimiter", "RuleResolver", "uses"], ["RateLimiter", "LimiterAlgorithm", "uses"], ["TokenBucket", "LimiterAlgorithm", "implements"], ["SlidingWindowCounter", "LimiterAlgorithm", "implements"], ["TokenBucket", "Store", "uses"]] },
    patterns: ["Strategy (algorithms)", "Factory (from config)", "Decorator (metrics, fail-open)"],
    java: `final class TokenBucket implements LimiterAlgorithm {
    private static final class Bucket { double tokens; long lastMs; }
    private final ConcurrentHashMap<String, Bucket> buckets = new ConcurrentHashMap<>();

    public Decision tryAcquire(String key, Rule r, long now) {
        Bucket b = buckets.computeIfAbsent(key, k -> { Bucket nb = new Bucket(); nb.tokens = r.capacity(); nb.lastMs = now; return nb; });
        synchronized (b) {                                       // per-key lock, no global contention
            double refill = (now - b.lastMs) * r.refillPerMs();
            b.tokens = Math.min(r.capacity(), b.tokens + refill);
            b.lastMs = now;
            if (b.tokens >= 1) { b.tokens -= 1; return Decision.allow((long) b.tokens); }
            long waitMs = (long) Math.ceil((1 - b.tokens) / r.refillPerMs());
            return Decision.deny(waitMs);
        }
    }
}
// Distributed: same math in a Redis Lua script (atomic): HMGET tokens,last → compute → HMSET + PEXPIRE.`,
    edgeCases: ["Clock going backwards", "Burst at window boundary (fixed window)", "Memory growth from many keys (expire idle buckets)", "Redis unavailable"],
    concurrency: ["Per-key synchronisation; Redis Lua for atomic distributed checks.", "Evict idle keys with a scheduled sweeper or TTL."],
    testing: ["Fake clock: N requests allowed, N+1 denied, refill after interval.", "Concurrency: 1000 threads, exactly `capacity` allowed."],
    followUps: ["Compare algorithms' accuracy vs memory.", "Global limits across regions (see Global Rate Limiting design).", "Return headers: X-RateLimit-Remaining, Retry-After."],
  }),

  lld("lld-task-scheduler", "Task Scheduler", "Advanced", 9, {
    statement: "Design an in-process job scheduler supporting one-off, delayed and cron-style recurring tasks with retries and concurrency limits.",
    functional: ["Schedule at time / after delay / cron expression.", "Cancel, pause, list jobs.", "Retry failed runs with backoff; max concurrent runs.", "Job history."],
    nonFunctional: ["Accurate timing (ms-level), efficient for many jobs.", "Isolation: a slow job cannot block others.", "Graceful shutdown."],
    clarifying: ["Persistence across restarts?", "Missed-run policy (fire once / skip)?", "Overlapping runs of the same recurring job allowed?"],
    entities: ["Scheduler", "Job (id, trigger, task)", "Trigger (OneShot/FixedRate/Cron)", "JobRun", "RetryPolicy", "WorkerPool"],
    classDesign: `interface Trigger { Optional<Instant> nextFireTime(Instant after); }
class Scheduler { JobId schedule(Runnable task, Trigger t, JobOptions o); boolean cancel(JobId id); }`,
    uml: { classes: [{ name: "Scheduler" }, { name: "Job" }, { name: "Trigger", stereotype: "interface" }, { name: "CronTrigger" }, { name: "OneShotTrigger" }, { name: "WorkerPool" }],
      relations: [["Scheduler", "Job", "manages *"], ["Job", "Trigger", "has"], ["CronTrigger", "Trigger", "implements"], ["OneShotTrigger", "Trigger", "implements"], ["Scheduler", "WorkerPool", "dispatches to"]] },
    patterns: ["Strategy (triggers)", "Command (tasks)", "Observer (job listeners)", "Template Method (run with retries)"],
    java: `public final class Scheduler implements AutoCloseable {
    private final DelayQueue<ScheduledRun> queue = new DelayQueue<>();     // ordered by fire time
    private final ExecutorService workers; private final Map<UUID, Job> jobs = new ConcurrentHashMap<>();
    private final Thread dispatcher = Thread.ofPlatform().name("scheduler").start(this::loop);

    public UUID schedule(Runnable task, Trigger trigger, JobOptions o) {
        Job job = new Job(UUID.randomUUID(), task, trigger, o);
        jobs.put(job.id(), job);
        trigger.nextFireTime(clock.instant()).ifPresent(t -> queue.put(new ScheduledRun(job.id(), t)));
        return job.id();
    }

    private void loop() {
        try {
            while (!Thread.currentThread().isInterrupted()) {
                ScheduledRun run = queue.take();                          // blocks until due
                Job job = jobs.get(run.jobId());
                if (job == null || job.cancelled()) continue;
                workers.submit(() -> job.runWithRetries());               // never run tasks on dispatcher
                job.trigger().nextFireTime(run.fireAt()).ifPresent(n -> queue.put(new ScheduledRun(job.id(), n)));
            }
        } catch (InterruptedException ignored) { }
    }
}`,
    edgeCases: ["Task throws / hangs (timeouts)", "Clock change / DST for cron", "Job cancelled while running", "Thousands of jobs firing at once"],
    concurrency: ["Single dispatcher thread + bounded worker pool; per-job 'running' flag to prevent overlap."],
    testing: ["Fake clock + manual trigger advancement.", "Retry/backoff counts; cancellation semantics."],
    followUps: ["Persist jobs and run on multiple nodes without double execution (leases).", "Hierarchical timing wheel for millions of timers.", "See Distributed Job Scheduler system design."],
  }),

  lld("lld-file-storage", "File Storage System", "Advanced", 11, {
    statement: "Design an in-memory/local file system abstraction with directories, files, permissions and versioning (like a simplified Dropbox client model).",
    functional: ["Create/read/write/delete files and directories; move/rename.", "Path resolution (`/a/b/c.txt`).", "Per-user permissions (owner, shared read/write).", "File versions and restore."],
    nonFunctional: ["Consistent tree under concurrent operations.", "Efficient path lookup.", "Large files stored as chunks."],
    clarifying: ["Do we need search?", "Quotas per user?", "Soft delete / trash?"],
    entities: ["FileSystem", "Node (abstract)", "Directory", "File", "FileVersion", "Chunk", "Permission/ACL", "User"],
    classDesign: `abstract class Node { String name; Directory parent; Acl acl; }
class Directory extends Node { Map<String, Node> children; }
class File extends Node { List<FileVersion> versions; }`,
    uml: { classes: [{ name: "Node", stereotype: "abstract" }, { name: "Directory" }, { name: "File" }, { name: "FileVersion" }, { name: "Acl" }],
      relations: [["Directory", "Node", "extends"], ["File", "Node", "extends"], ["Directory", "Node", "composition *"], ["File", "FileVersion", "composition 1..*"], ["Node", "Acl", "has"]] },
    patterns: ["Composite (directory tree)", "Iterator (tree walk)", "Memento (versions)", "Proxy (permission checks)", "Visitor (size/search)"],
    java: `public final class FileSystem {
    private final Directory root = new Directory("", null);
    private final ReadWriteLock treeLock = new ReentrantReadWriteLock();

    public byte[] read(User u, String path) {
        treeLock.readLock().lock();
        try {
            File f = resolve(path).asFile();
            f.acl().require(u, Permission.READ);
            return f.latest().content();
        } finally { treeLock.readLock().unlock(); }
    }

    public void move(User u, String from, String toDir) {
        treeLock.writeLock().lock();                                  // structural change
        try {
            Node n = resolve(from); Directory target = resolve(toDir).asDirectory();
            if (target.isDescendantOf(n)) throw new IllegalArgumentException("cannot move into itself");
            n.acl().require(u, Permission.WRITE); target.acl().require(u, Permission.WRITE);
            n.parent().remove(n.name()); target.add(n);
        } finally { treeLock.writeLock().unlock(); }
    }

    private Node resolve(String path) {
        Node cur = root;
        for (String part : path.split("/")) if (!part.isEmpty()) cur = cur.asDirectory().child(part).orElseThrow(() -> new NoSuchFileException(path));
        return cur;
    }
}`,
    edgeCases: ["Moving a directory into its own subtree", "Name collisions", "Permission inheritance vs explicit ACL", "Deleting non-empty directory"],
    concurrency: ["Tree-level RW lock is simple; finer-grained: lock path components in order (hand-over-hand)."],
    testing: ["Path resolution and permission matrix.", "Version restore produces identical content."],
    followUps: ["Sync with a server (see Google Drive design).", "Content-addressed chunks for dedupe.", "Conflict resolution for offline edits."],
  }),

  lld("lld-inventory-management", "Inventory Management System", "Advanced", 9, {
    statement: "Design inventory for an e-commerce warehouse network: stock per SKU per warehouse, reservations on checkout, and replenishment.",
    functional: ["Track on-hand, reserved and available stock per SKU/warehouse.", "Reserve on checkout with expiry; commit on payment; release on cancel.", "Receive stock, transfers, adjustments with audit.", "Low-stock alerts and reorder suggestions."],
    nonFunctional: ["Never oversell; reservations must be atomic.", "Full audit trail (ledger).", "High contention on hot SKUs during sales."],
    clarifying: ["Allow backorders?", "Which warehouse fulfils (nearest, cheapest)?", "Reservation TTL?"],
    entities: ["Sku", "Warehouse", "StockLevel (onHand, reserved, version)", "Reservation", "StockMovement (ledger)", "AllocationStrategy", "ReorderPolicy"],
    classDesign: `class InventoryService { Reservation reserve(OrderId o, List<Line> lines); void commit(ReservationId r); void release(ReservationId r); }
interface AllocationStrategy { Map<WarehouseId, List<Line>> allocate(List<Line> lines, Address shipTo); }`,
    uml: { classes: [{ name: "InventoryService" }, { name: "StockLevel", members: ["-onHand", "-reserved", "-version"] }, { name: "Reservation" }, { name: "StockMovement" }, { name: "AllocationStrategy", stereotype: "interface" }],
      relations: [["InventoryService", "StockLevel", "updates"], ["InventoryService", "Reservation", "creates"], ["InventoryService", "StockMovement", "appends"], ["InventoryService", "AllocationStrategy", "uses"]] },
    patterns: ["Strategy (allocation, reorder)", "Observer (low-stock alerts)", "Unit of Work", "Event sourcing (ledger)"],
    java: `@Transactional
public Reservation reserve(UUID orderId, List<Line> lines, Address shipTo) {
    Map<UUID, List<Line>> plan = allocation.allocate(lines, shipTo);
    plan.forEach((wh, whLines) -> whLines.stream()
        .sorted(Comparator.comparing(Line::skuId))                     // consistent lock order → no deadlocks
        .forEach(l -> {
            int ok = jdbc.update("""
                UPDATE stock_level SET reserved = reserved + ?
                WHERE warehouse_id = ? AND sku_id = ? AND on_hand - reserved >= ?""",
                l.qty(), wh, l.skuId(), l.qty());
            if (ok == 0) throw new OutOfStockException(l.skuId());        // rolls back everything
            movements.append(StockMovement.reserved(wh, l, orderId));
        }));
    return reservations.save(Reservation.pending(orderId, plan, clock.instant().plus(Duration.ofMinutes(15))));
}`,
    edgeCases: ["Reservation expires after payment succeeded (commit must re-validate)", "Negative stock from manual adjustment", "Partial availability across warehouses", "Returns restocking"],
    concurrency: ["Conditional UPDATE with availability check; lock rows in SKU order.", "Hot SKUs: split stock into buckets/shards, or pre-allocate tokens in Redis."],
    testing: ["Invariant: available = onHand - reserved ≥ 0 under concurrent reservations.", "Expiry job releases only expired reservations."],
    followUps: ["Flash sale on one SKU with 1M requests.", "Multi-region inventory consistency.", "Integrate with order saga (reserve → pay → commit/compensate)."],
  }),
];
