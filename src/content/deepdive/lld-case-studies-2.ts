import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   LLD CASE STUDIES (part 2) — BookMyShow, Splitwise, Rate Limiter
   ════════════════════════════════════════════════════════════════════ */

const MOVIE_BOOKING: DeepDive = {
  id: "lld-movie-booking",
  title: "Case study: BookMyShow (movie ticket booking), worked end to end",
  minutes: 38,
  goal: "Design seat booking that never double-books under a blockbuster rush: seat holds with expiry, all-or-nothing reservation, idempotent payment confirmation.",
  prereqs: ["State and Facade chapters", "Race conditions & optimistic locking (LLD Phase 3)", "SQL transactions"],
  sections: [
    {
      heading: "Step 1: clarify requirements",
      blocks: [
        { kind: "prose", md: "- *Scope?* → Browse movies by city and date, view a show's seat map, select seats, pay, get a booking. Cancellation with refund.\n- *How long are selected seats held?* → 8 minutes, then released automatically.\n- *Pricing?* → By seat category (Silver/Gold/Recliner); weekend and premiere surcharges later.\n- *How many seats per booking?* → Up to 10; all or nothing (never book 3 of the 4 seats a family chose).\n- *Scale hint?* → Opening-day shows: thousands of users clicking the same seats within seconds.\n- *Out of scope*: search ranking, reviews, offers engine, the payment gateway internals." },
        { kind: "callout", tone: "info", title: "The one thing this question is really about", md: "**No seat is ever sold twice**, even when 5,000 people click it in the same second, and seats held by someone who abandons checkout come back automatically. Everything else is standard modelling." },
      ],
    },
    {
      heading: "Step 2: entities and the key modelling insight",
      blocks: [
        { kind: "prose", md: "Catalogue entities: **Movie**, **City**, **Theatre**, **Screen**, **Seat** (row, number, category — the physical chair), **Show** (movie + screen + start time).\n\nThe key insight: a physical `Seat` is reused by every show on that screen, so **seat availability can't live on Seat**. Introduce **ShowSeat** — one row per (show, seat) — holding the status for *that* show: `AVAILABLE → HELD → BOOKED` (and back to AVAILABLE when a hold expires or a booking is cancelled).\n\nTransactional entities: **SeatHold** (who holds which show-seats until when), **Booking** (confirmed, with payment reference), **Payment**." },
        {
          kind: "diagram",
          caption: "Show × Seat = ShowSeat. Availability is per show, not per chair.",
          height: 400,
          uml: {
            classes: [
              { name: "Show", members: ["-movie", "-screen", "-startTime"] },
              { name: "Seat", members: ["-row", "-number", "-category"] },
              { name: "ShowSeat", members: ["-status: AVAILABLE|HELD|BOOKED", "-heldBy", "-holdUntil", "-version"] },
              { name: "SeatHold", members: ["-id", "-userId", "-showSeats", "-expiresAt"] },
              { name: "Booking", members: ["-id", "-showSeats", "-amount", "-paymentRef", "-status"] },
              { name: "BookingService", stereotype: "Facade", members: ["+hold(show, seats, user)", "+confirm(holdId, paymentRef)", "+cancel(bookingId)"] },
            ],
            relations: [
              ["Show", "ShowSeat", "composition 1..*"],
              ["ShowSeat", "Seat", "refers to"],
              ["SeatHold", "ShowSeat", "association 1..10"],
              ["Booking", "ShowSeat", "association 1..10"],
              ["BookingService", "SeatHold", "creates"],
            ],
          },
        },
      ],
    },
    {
      heading: "Step 3: the booking flow",
      blocks: [
        { kind: "trace", caption: "Happy path for one user booking 2 seats.", steps: [
          "User opens the seat map → read ShowSeat statuses (a cached read is fine; the truth is checked at hold time).",
          "User picks A5, A6 → `hold(show, [A5, A6], user)`: atomically flip both from AVAILABLE (or expired HELD) to HELD with `holdUntil = now + 8 min`. Both or neither.",
          "User is sent to payment with the hold id. The price is computed and frozen on the hold.",
          "Payment gateway calls back `confirm(holdId, paymentRef)`: verify the hold is still valid and owned by the user, flip HELD → BOOKED, create the Booking — in one transaction, idempotently.",
          "If the user abandons, nothing needs to happen: the hold simply expires and the seats count as available again (plus a cleanup job tidies the rows).",
        ] },
      ],
    },
    {
      heading: "Step 4: the core code — holding seats without double booking",
      blocks: [
        { kind: "prose", md: "Two families of solution, and you should be able to discuss both:\n\n1. **Database conditional update (recommended default).** One SQL statement flips only seats that are currently free; check that the number of rows updated equals the number requested. The database's row locks make it atomic.\n2. **Optimistic locking with a version column** (`@Version` in JPA): read seats, change them, save; a concurrent change bumps the version and the second save fails.\n\nA distributed lock (Redis) per seat also works, but adds a second system that can disagree with the database. Use the database as the source of truth." },
        { kind: "code", caption: "Hold: all-or-nothing conditional UPDATE inside a transaction.", code: `@Service
public class BookingService {
    private static final Duration HOLD = Duration.ofMinutes(8);
    private final JdbcTemplate jdbc;
    private final HoldRepository holds;
    private final PricingStrategy pricing;
    private final Clock clock;

    @Transactional
    public SeatHold hold(long showId, List<Long> seatIds, long userId) {
        if (seatIds.isEmpty() || seatIds.size() > 10) throw new IllegalArgumentException("1..10 seats");
        Instant now = clock.instant();
        Instant until = now.plus(HOLD);

        int updated = jdbc.update("""
            UPDATE show_seat
               SET status = 'HELD', held_by = ?, hold_until = ?
             WHERE show_id = ?
               AND seat_id = ANY (?)
               AND (status = 'AVAILABLE' OR (status = 'HELD' AND hold_until < ?))
            """, userId, Timestamp.from(until), showId, seatIds.toArray(Long[]::new), Timestamp.from(now));

        if (updated != seatIds.size()) {
            throw new SeatsUnavailableException(showId, seatIds);   // exception -> whole transaction rolls back
        }
        Money price = pricing.price(showId, seatIds);
        return holds.save(new SeatHold(UUID.randomUUID(), showId, seatIds, userId, price, until));
    }
}` },
        { kind: "code", caption: "Confirm: idempotent, and re-checks that the hold is still valid.", code: `@Transactional
public Booking confirm(UUID holdId, String paymentRef) {
    Optional<Booking> existing = bookings.findByPaymentRef(paymentRef);
    if (existing.isPresent()) return existing.get();               // gateway retried the callback

    SeatHold h = holds.findById(holdId).orElseThrow(HoldNotFoundException::new);
    int updated = jdbc.update("""
        UPDATE show_seat SET status = 'BOOKED'
         WHERE show_id = ? AND seat_id = ANY (?)
           AND status = 'HELD' AND held_by = ? AND hold_until >= ?
        """, h.showId(), h.seatIds().toArray(Long[]::new), h.userId(), Timestamp.from(clock.instant()));

    if (updated != h.seatIds().size()) {
        refunds.request(paymentRef, h.price());                    // paid too late: hold expired
        throw new HoldExpiredException(holdId);
    }
    return bookings.save(Booking.confirmed(h, paymentRef));         // unique index on payment_ref
}` },
      ],
    },
    {
      heading: "Step 5: why this is race-free (execution trace)",
      blocks: [
        { kind: "trace", caption: "Users U1 and U2 both try to hold seat A5 at the same instant.", steps: [
          "Both transactions run the UPDATE. The database takes a row lock on A5 for whichever statement reaches it first, say U1's.",
          "U2's UPDATE waits on that row lock.",
          "U1's statement sets A5 to HELD and commits.",
          "U2's statement resumes and **re-evaluates the WHERE clause** against the committed row: status is HELD and `hold_until` is in the future, so the row no longer matches. 0 rows updated.",
          "U2 gets `SeatsUnavailableException` and sees 'seat just taken'. No seat was given to two people, without any application-level lock. (This re-check is how PostgreSQL and MySQL/InnoDB handle conflicting UPDATEs at READ COMMITTED.)",
        ] },
        { kind: "callout", tone: "warn", title: "Why all-or-nothing matters", md: "If a family picks A5–A8 and A7 was just taken, the UPDATE changes 3 rows instead of 4, the service throws, and the transaction **rolls back the other 3**. The family never ends up holding seats they don't want. Always compare the updated count with the requested count." },
      ],
    },
    {
      heading: "Step 6: patterns and supporting pieces",
      blocks: [
        { kind: "prose", md: "- **Facade**: `BookingService` is the single entry point for hold/confirm/cancel.\n- **State**: ShowSeat's lifecycle AVAILABLE → HELD → BOOKED → (cancel) AVAILABLE. An enum with allowed transitions is enough.\n- **Strategy**: pricing by category, day and demand.\n- **Observer / events**: `BookingConfirmed` → email/SMS ticket, analytics, loyalty points — asynchronously, after commit.\n- **Expired holds**: correctness doesn't depend on a cleanup job, because every query treats `HELD AND hold_until < now` as available. A scheduled job just resets old rows so the seat map looks clean.\n- **Idempotency**: a unique index on `booking.payment_ref` makes a duplicate gateway callback harmless." },
      ],
    },
    {
      heading: "Step 7: edge cases and follow-up questions",
      blocks: [
        { kind: "prose", md: "**Edge cases:** payment succeeds after the hold expired (refund automatically, as in `confirm`); same user double-clicks Hold (second call fails or returns the existing hold); show cancelled (bulk-cancel bookings, refund, notify); partial cancellation (flip only those ShowSeats back to AVAILABLE and refund their share).\n\n**Follow-ups:**\n- *Opening day, a million users* → put a **virtual waiting room** in front (admit N users per minute), serve seat maps from a cache, and keep the conditional UPDATE as the final arbiter. Hot shows can also use Redis `SET seat NX PX 480000` as a fast pre-filter, with the DB still deciding.\n- *Best-available seats* → a strategy that scores contiguous free seats by distance from the screen's centre.\n- *Why not lock the whole show?* → it serialises every booking for that show; row-level conditional updates allow different seats in parallel." },
        { kind: "callout", tone: "danger", title: "Common mistakes", md: "- Putting `isBooked` on `Seat` instead of per show.\n- Read-then-write in Java (`if (seat.isAvailable()) seat.setHeld()`) without a lock or condition — the classic double booking.\n- Holding a database lock (SELECT ... FOR UPDATE) while the user is on the payment page for minutes.\n- Non-idempotent payment callbacks creating two bookings." },
      ],
    },
  ],
  outcomes: {
    explain: ["Why availability lives on ShowSeat, not Seat", "How a conditional UPDATE prevents double booking", "Why holds expire by query condition rather than relying on a cleanup job"],
    implement: ["All-or-nothing hold with row-count check", "Idempotent confirm with expiry re-check and auto-refund"],
    gaps: ["Read-then-write seat checks in Java", "Long-held DB locks during payment", "Duplicate bookings from retried callbacks"],
  },
  exercises: [
    { level: "Implement", prompt: "Write `cancel(bookingId)` that frees the seats and refunds, safely if called twice.", solution: "`@Transactional Booking cancel(UUID id){ Booking b = bookings.findById(id).orElseThrow(); if (b.status() == CANCELLED) return b; int n = jdbc.update(\"UPDATE show_seat SET status='AVAILABLE', held_by=NULL, hold_until=NULL WHERE show_id=? AND seat_id = ANY(?) AND status='BOOKED'\", b.showId(), ids); b.markCancelled(); bookings.save(b); events.publish(new BookingCancelled(b.id(), b.amount())); return b; }`. The status check plus an idempotency key on the refund request make repeated calls harmless; the refund itself runs after commit via the event." },
    { level: "Debug", prompt: "Some users get 'booking confirmed' emails but their seats show AVAILABLE. Confirm code: `seat.setStatus(BOOKED); seatRepo.save(seat); emailService.send(...)`, and a nightly job resets HELD seats older than 8 minutes. What went wrong?", solution: "Confirm never checked that the hold was still valid. If payment completed after 8 minutes, the nightly job (or another user) had already released or re-held the seats, and confirm blindly overwrote or was overwritten. Also the email is sent inside the transaction. Fix: conditional UPDATE `WHERE status='HELD' AND held_by=? AND hold_until >= now`, check the row count, refund on failure, and send the email from an AFTER_COMMIT listener." },
    { level: "Design", prompt: "Compare the conditional UPDATE approach with Redis SETNX holds for a very hot show.", solution: "Conditional UPDATE: one source of truth, transactional, simple; the database row locks become hot under extreme contention. Redis `SET key NX PX ttl` per seat: very fast, TTL gives automatic expiry, takes load off the DB; but it's a second system — Redis and DB can diverge (failover, lost keys), so the DB must still verify on confirm. A common design: Redis as a fast pre-filter for holds, DB conditional update on confirm as the arbiter, plus a waiting room to cap concurrency." },
  ],
  interview: [
    { q: "How do you prevent double booking of a seat?", a: "Seat availability is per show in a ShowSeat row. Holding is a single conditional UPDATE that flips only rows that are AVAILABLE or have an expired hold, inside a transaction, and I compare the rows-updated count with the seats requested — if they differ I throw and roll back. Row locks plus re-evaluating the WHERE clause guarantee only one user wins. Confirm does another conditional update that requires a still-valid hold by the same user.", bar: "Mentioning the row-count check and all-or-nothing rollback." },
    { q: "How do seat holds expire?", a: "Each hold has hold_until. Queries treat HELD rows with hold_until in the past as available, so expiry is correct immediately without any job. A scheduled cleanup only resets stale rows for tidiness. If payment arrives after expiry, confirm fails the condition and triggers an automatic refund.", bar: "Correctness not depending on a cron job." },
    { q: "The payment gateway calls your webhook twice. What happens?", a: "Confirm is idempotent: it first looks up a booking by payment reference (unique index) and returns it if it exists. The second call returns the same booking; the unique constraint also protects against two concurrent callbacks.", bar: "Idempotency via a natural key with a unique constraint." },
  ],
  references: [
    { title: "PostgreSQL — Read Committed isolation (UPDATE re-check)", url: "https://www.postgresql.org/docs/current/transaction-iso.html#XACT-READ-COMMITTED" },
    { title: "Redis SET with NX and PX", url: "https://redis.io/docs/latest/commands/set/" },
  ],
};

const SPLITWISE: DeepDive = {
  id: "lld-splitwise",
  title: "Case study: Splitwise (expense sharing), worked end to end",
  minutes: 34,
  goal: "Model expenses, split types and balances with exact money arithmetic, keep the zero-sum invariant, and simplify debts — with clean Strategy-based extensibility.",
  prereqs: ["Strategy and Factory chapters", "Immutability", "Greedy algorithms / heaps"],
  sections: [
    {
      heading: "Step 1: clarify requirements",
      blocks: [
        { kind: "prose", md: "- *Users and groups?* → Users can be in many groups; expenses belong to a group (or are between two friends).\n- *Split types?* → EQUAL, EXACT amounts, PERCENT, SHARES (2:1:1). More may come.\n- *Who pays?* → One payer per expense (multiple payers as a follow-up).\n- *What do users see?* → Their net balance per person ('you owe Riya ₹420'), and a 'simplify debts' option for the group.\n- *Settle up?* → Record a payment from A to B; the app doesn't move money.\n- *Currency?* → INR only for now; multi-currency later.\n- *Edit/delete expenses?* → Yes, balances must stay correct." },
        { kind: "callout", tone: "info", title: "The invariants", md: "1. **Money is exact**: use integer paise (`long`) or `BigDecimal`, never `double`.\n2. **Each expense's shares add up exactly to its total** — including the leftover paisa when ₹100 is split three ways.\n3. **Balances are zero-sum**: across a group, what people are owed equals what people owe." },
      ],
    },
    {
      heading: "Step 2: entities and class diagram",
      blocks: [
        { kind: "prose", md: "- **User**, **Group** (members, expenses).\n- **Expense** — id, description, payer, total, list of **Split** (user → amount), created by, timestamp. Immutable once created; edits create a new version.\n- **SplitStrategy** — turns (total, participants, inputs) into exact per-user amounts; one implementation per split type.\n- **BalanceLedger** — derived view: net amount per pair of users, updated as expenses are added.\n- **Settlement** — a recorded payment between two users; it is just another ledger entry.\n- **DebtSimplifier** — computes a smaller set of transfers." },
        {
          kind: "diagram",
          caption: "Splits are strategies; balances are derived from expenses and settlements.",
          height: 400,
          uml: {
            classes: [
              { name: "ExpenseService", members: ["+addExpense(cmd): Expense", "+settle(from, to, amt)", "+balances(groupId)"] },
              { name: "SplitStrategy", stereotype: "interface", members: ["+split(total, participants, inputs): Map<User, long>"] },
              { name: "EqualSplit", members: ["+split(...)"] },
              { name: "PercentSplit", members: ["+split(...)"] },
              { name: "Expense", members: ["-payer", "-totalPaise", "-splits: Map<User, long>"] },
              { name: "BalanceLedger", members: ["-net: Map<UserPair, long>", "+apply(expense)", "+simplify(): List<Transfer>"] },
            ],
            relations: [
              ["ExpenseService", "SplitStrategy", "uses"],
              ["EqualSplit", "SplitStrategy", "implements"],
              ["PercentSplit", "SplitStrategy", "implements"],
              ["ExpenseService", "Expense", "creates"],
              ["ExpenseService", "BalanceLedger", "updates"],
            ],
          },
        },
      ],
    },
    {
      heading: "Step 3: split strategies with exact rounding",
      blocks: [
        { kind: "prose", md: "₹100.00 split equally among 3 people is 10000 paise / 3 = 3333 remainder 1. If everyone owes 3333, one paisa vanishes and the zero-sum invariant breaks. The rule: compute each base share with integer division, then hand out the remainder **one paisa at a time** in a deterministic order. Every strategy must return amounts that sum exactly to the total; validate that once, centrally." },
        { kind: "code", caption: "The strategy interface and three implementations.", code: `public interface SplitStrategy {
    SplitType type();
    /** Returns paise owed by each participant; must sum exactly to totalPaise. */
    Map<UserId, Long> split(long totalPaise, List<UserId> participants, Map<UserId, BigDecimal> inputs);
}

public final class EqualSplit implements SplitStrategy {
    public SplitType type() { return SplitType.EQUAL; }
    public Map<UserId, Long> split(long total, List<UserId> users, Map<UserId, BigDecimal> ignored) {
        long base = total / users.size(), rem = total % users.size();
        Map<UserId, Long> out = new LinkedHashMap<>();
        for (int i = 0; i < users.size(); i++) out.put(users.get(i), base + (i < rem ? 1 : 0));
        return out;
    }
}

public final class ExactSplit implements SplitStrategy {
    public SplitType type() { return SplitType.EXACT; }
    public Map<UserId, Long> split(long total, List<UserId> users, Map<UserId, BigDecimal> rupees) {
        Map<UserId, Long> out = new LinkedHashMap<>();
        for (UserId u : users) out.put(u, rupees.get(u).movePointRight(2).longValueExact());
        if (out.values().stream().mapToLong(Long::longValue).sum() != total)
            throw new InvalidSplitException("exact amounts must add up to the total");
        return out;
    }
}

public final class PercentSplit implements SplitStrategy {
    public SplitType type() { return SplitType.PERCENT; }
    public Map<UserId, Long> split(long total, List<UserId> users, Map<UserId, BigDecimal> pct) {
        if (users.stream().map(pct::get).reduce(BigDecimal.ZERO, BigDecimal::add).compareTo(BigDecimal.valueOf(100)) != 0)
            throw new InvalidSplitException("percentages must add up to 100");
        Map<UserId, Long> out = new LinkedHashMap<>();
        long assigned = 0;
        for (UserId u : users) {
            long share = BigDecimal.valueOf(total).multiply(pct.get(u))
                    .divide(BigDecimal.valueOf(100), 0, RoundingMode.DOWN).longValueExact();
            out.put(u, share); assigned += share;
        }
        long rem = total - assigned;                                     // leftover paise from rounding down
        for (UserId u : users) { if (rem == 0) break; out.merge(u, 1L, Long::sum); rem--; }
        return out;
    }
}` },
        { kind: "code", caption: "Strategies looked up by type (Strategy + registry), validated centrally.", code: `public final class ExpenseService {
    private final Map<SplitType, SplitStrategy> strategies;
    private final ExpenseRepository expenses;
    private final BalanceLedger ledger;

    public ExpenseService(List<SplitStrategy> all, ExpenseRepository repo, BalanceLedger ledger) {
        this.strategies = all.stream().collect(Collectors.toMap(SplitStrategy::type, s -> s));
        this.expenses = repo; this.ledger = ledger;
    }

    public Expense addExpense(AddExpenseCommand cmd) {
        SplitStrategy s = Optional.ofNullable(strategies.get(cmd.type()))
                .orElseThrow(() -> new UnsupportedSplitException(cmd.type()));
        Map<UserId, Long> shares = s.split(cmd.totalPaise(), cmd.participants(), cmd.inputs());
        if (shares.values().stream().mapToLong(Long::longValue).sum() != cmd.totalPaise())
            throw new IllegalStateException("split does not sum to total");   // guard every strategy
        Expense e = expenses.save(new Expense(cmd.groupId(), cmd.payer(), cmd.totalPaise(), shares));
        ledger.apply(e);
        return e;
    }
}` },
      ],
    },
    {
      heading: "Step 4: balances and the zero-sum invariant",
      blocks: [
        { kind: "prose", md: "When Aman pays ₹900 for Aman, Bela and Chirag equally, Bela owes Aman ₹300 and Chirag owes Aman ₹300 (Aman's own ₹300 cancels out). Store **net balance per user** within a group: payer +600, Bela −300, Chirag −300. The sum is always 0.\n\nPairwise views ('Bela owes Aman ₹300') come from pair-level entries; the group-level **net** is what debt simplification uses. Settlements are just entries in the opposite direction." },
        { kind: "code", caption: "Applying an expense to net balances.", code: `public final class BalanceLedger {
    private final Map<UserId, Long> net = new HashMap<>();   // per group; + means is owed, - means owes

    public synchronized void apply(Expense e) {
        e.shares().forEach((user, owed) -> {
            if (user.equals(e.payer())) return;              // you don't owe yourself
            net.merge(user, -owed, Long::sum);
            net.merge(e.payer(), owed, Long::sum);
        });
        assert net.values().stream().mapToLong(Long::longValue).sum() == 0;
    }

    public synchronized void settle(UserId from, UserId to, long paise) {
        net.merge(from, paise, Long::sum);                   // debtor's debt shrinks
        net.merge(to, -paise, Long::sum);                    // creditor is owed less
    }
}` },
      ],
    },
    {
      heading: "Step 5: simplifying debts",
      blocks: [
        { kind: "prose", md: "A trip with 6 friends can produce 15 pairwise debts. Simplification uses only **net** balances: repeatedly match the person owed the most with the person who owes the most, transfer the smaller of the two amounts, and repeat. Each step settles at least one person fully, so it produces **at most n − 1 transfers**.\n\nFinding the *absolute minimum* number of transfers is NP-hard (it involves finding subsets that sum to zero). The greedy result is close and fast — O(n log n) with two heaps — which is what you say in the interview." },
        { kind: "trace", caption: "Net balances: A +700, B −400, C −200, D −100.", steps: [
          "Largest creditor A (+700), largest debtor B (−400): B pays A 400. A is now +300, B settled.",
          "A (+300) vs C (−200): C pays A 200. A is +100, C settled.",
          "A (+100) vs D (−100): D pays A 100. Everyone settled.",
          "3 transfers for 4 people (n − 1). Each transfer fully settled at least one person.",
        ] },
        { kind: "code", caption: "Greedy simplification with two heaps.", code: `public List<Transfer> simplify(Map<UserId, Long> net) {
    record Bal(UserId user, long amt) {}
    PriorityQueue<Bal> creditors = new PriorityQueue<>(Comparator.comparingLong(Bal::amt).reversed());
    PriorityQueue<Bal> debtors   = new PriorityQueue<>(Comparator.comparingLong(Bal::amt));      // most negative first
    net.forEach((u, a) -> { if (a > 0) creditors.add(new Bal(u, a)); else if (a < 0) debtors.add(new Bal(u, a)); });

    List<Transfer> out = new ArrayList<>();
    while (!creditors.isEmpty() && !debtors.isEmpty()) {
        Bal c = creditors.poll(), d = debtors.poll();
        long amt = Math.min(c.amt(), -d.amt());
        out.add(new Transfer(d.user(), c.user(), amt));
        if (c.amt() - amt > 0) creditors.add(new Bal(c.user(), c.amt() - amt));
        if (d.amt() + amt < 0) debtors.add(new Bal(d.user(), d.amt() + amt));
    }
    return out;
}` },
      ],
    },
    {
      heading: "Step 6: edits, concurrency and follow-ups",
      blocks: [
        { kind: "prose", md: "**Editing an expense**: don't mutate history. Apply the **reverse** of the old expense to the ledger, then apply the new version (or store expenses as an append-only log and rebuild balances). This keeps an audit trail and makes 'who changed this?' answerable.\n\n**Concurrency**: two members add expenses to the same group at once. Updating balances is read-modify-write on the same rows, so serialise per group: a DB transaction with `SELECT ... FOR UPDATE` on the group's balance rows, optimistic locking on a group version, or an append-only expense log with balances computed by aggregation (`SUM`), which has no update conflicts at all.\n\n**Follow-ups:**\n- *Multiple payers* → an expense has `paid: Map<User, long>` and `owed: Map<User, long>`; net effect per user = paid − owed.\n- *Multi-currency* → store each expense in its currency with the FX rate at that time; balances are kept per currency, or converted for display only.\n- *Recurring expenses (rent)* → a scheduled job creating expenses from a template (Prototype/Command).\n- *Notifications* → `ExpenseAdded` events to participants (Observer)." },
        { kind: "callout", tone: "danger", title: "Common mistakes", md: "- `double` for money, producing ₹33.333333 and balances that don't sum to zero.\n- Losing the leftover paisa in equal splits.\n- A `switch (splitType)` inside ExpenseService instead of strategies.\n- Claiming greedy simplification gives the minimum number of transactions.\n- Editing expenses in place without fixing the balances." },
      ],
    },
  ],
  outcomes: {
    explain: ["Why money must be integer paise or BigDecimal", "The zero-sum invariant and how splits preserve it", "Why greedy debt simplification gives ≤ n−1 transfers and why the true minimum is NP-hard"],
    implement: ["Equal/Exact/Percent split strategies with exact remainders", "A net-balance ledger and two-heap simplification"],
    gaps: ["Floating-point money", "Lost remainder paise", "Mutating expense history"],
  },
  exercises: [
    { level: "Implement", prompt: "Add a SHARES split (e.g. 2:1:1) without editing ExpenseService.", solution: "`final class SharesSplit implements SplitStrategy { public SplitType type(){ return SplitType.SHARES; } public Map<UserId, Long> split(long total, List<UserId> users, Map<UserId, BigDecimal> shares){ long sum = users.stream().mapToLong(u -> shares.get(u).longValueExact()).sum(); Map<UserId, Long> out = new LinkedHashMap<>(); long assigned = 0; for (UserId u : users){ long s = total * shares.get(u).longValueExact() / sum; out.put(u, s); assigned += s; } long rem = total - assigned; for (UserId u : users){ if (rem-- <= 0) break; out.merge(u, 1L, Long::sum); } return out; } }` and register it as a bean/strategy. The service's map picks it up; nothing else changes." },
    { level: "Debug", prompt: "After months, a group's balances sum to ₹0.07 instead of 0. Where would you look?", solution: "Rounding leaks: a split strategy that rounds each share independently (HALF_UP on percentages) without distributing the remainder, or `double` arithmetic somewhere (FX conversion, percentage parsing). Add the central 'shares sum to total' guard, convert all inputs to paise once at the edge, and write a property test: for random totals and participant counts, every strategy's shares sum exactly to the total." },
    { level: "Design", prompt: "Design expense editing so balances stay correct and there's an audit trail.", solution: "Expenses are immutable versions: `ExpenseVersion(expenseId, version, payer, shares, editedBy, at)`. An edit appends version n+1 and applies `ledger.apply(reverse(vn))` then `ledger.apply(vn+1)` in one transaction (with the group serialised). History lists versions with diffs. Alternatively event-source: `ExpenseAdded`, `ExpenseEdited`, `ExpenseDeleted` events with balances as a projection." },
  ],
  interview: [
    { q: "How do you split ₹100 among three people exactly?", a: "Work in paise: 10000 / 3 = 3333 remainder 1. Give everyone 3333 and distribute the remainder one paisa at a time in a deterministic order, so shares are 3334, 3333, 3333 and sum exactly to the total. Every split strategy must guarantee the sum, and the service validates it centrally.", bar: "Integer money plus deterministic remainder distribution." },
    { q: "How does debt simplification work?", a: "Compute each person's net balance, then greedily match the largest creditor with the largest debtor using two heaps, transferring the smaller amount and pushing back any remainder. Each step settles at least one person, so it takes at most n−1 transfers in O(n log n). The true minimum is NP-hard, so greedy is the practical choice.", bar: "Stating the n−1 bound and the NP-hardness of the optimum." },
    { q: "Where do design patterns appear in your Splitwise design?", a: "Strategy for split types, looked up from a map built from all implementations (Strategy + Factory/registry), so new split types don't modify the service. Observer/events for notifications. Expense history as immutable versions or an event log — close to Command/event sourcing — for edits and audit.", bar: "Patterns tied to real requirements, not listed for show." },
  ],
  references: [
    { title: "BigDecimal (Java SE API)", url: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html" },
    { title: "PriorityQueue (Java SE API)", url: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/PriorityQueue.html" },
  ],
};

const RATE_LIMITER: DeepDive = {
  id: "lld-rate-limiter",
  title: "Case study: Rate Limiter library, worked end to end",
  minutes: 36,
  goal: "Design a rate-limiting library with pluggable algorithms (token bucket, sliding window), per-key rules, thread-safe local storage and an atomic Redis backend.",
  prereqs: ["Strategy, Factory and Decorator chapters", "ConcurrentHashMap & locking (LLD Phase 3)", "HLD rate limiting lesson"],
  sections: [
    {
      heading: "Step 1: clarify requirements",
      blocks: [
        { kind: "prose", md: "- *Library or service?* → A Java library used inside API servers (a gateway can use it too).\n- *Limit by what?* → API key, user id, IP, endpoint — any combination as the key.\n- *Rules?* → From config, e.g. `free tier: 100 req/min, burst 20`; `POST /login: 5 per minute per IP`.\n- *Algorithms?* → At least token bucket and sliding window; pluggable.\n- *Single server or many?* → Both: in-memory for one instance, Redis when 20 servers share a limit.\n- *If Redis is down?* → Configurable: fail-open (allow) or fail-closed (deny).\n- *Response?* → Allowed/denied, remaining, and retry-after for `429` and `Retry-After` headers." },
      ],
    },
    {
      heading: "Step 2: choosing the algorithm",
      blocks: [
        { kind: "prose", md: "| Algorithm | Idea | Memory per key | Bursts | Accuracy |\n|---|---|---|---|---|\n| Fixed window | Count per minute bucket | 1 counter | Up to 2× at window edges | Low |\n| Sliding window log | Store each request timestamp | O(limit) | Smooth | Exact |\n| Sliding window counter | Weighted current + previous window | 2 counters | Smooth | Good approximation |\n| Token bucket | Tokens refill at rate r up to capacity b | 2 numbers | Allows bursts up to b | Exact for its model |\n| Leaky bucket | Queue drained at fixed rate | Queue | Smooths output | Exact |\n\n**Default choice: token bucket.** It's O(1) memory and time, naturally expresses 'average r per second, bursts up to b', and is what AWS API Gateway and Stripe describe for their limits. Use **sliding window counter** when product wants 'N per minute' semantics without the fixed-window edge burst." },
        { kind: "callout", tone: "warn", title: "The fixed-window edge problem", md: "Limit 100/min. A client sends 100 requests at 12:00:59 and 100 more at 12:01:00. Each window sees 100, so all 200 pass in two seconds. Sliding windows and token buckets don't have this flaw." },
      ],
    },
    {
      heading: "Step 3: classes and patterns",
      blocks: [
        {
          kind: "diagram",
          caption: "Rules resolve to an algorithm; algorithms use a store. Each axis is pluggable.",
          height: 400,
          uml: {
            classes: [
              { name: "RateLimiter", members: ["+check(RequestContext): Decision"] },
              { name: "RuleResolver", members: ["+resolve(ctx): Rule"] },
              { name: "LimiterAlgorithm", stereotype: "interface", members: ["+tryAcquire(key, rule, nowMs): Decision"] },
              { name: "TokenBucket", members: ["+tryAcquire(...)"] },
              { name: "SlidingWindowCounter", members: ["+tryAcquire(...)"] },
              { name: "RedisTokenBucket", members: ["-lua script", "+tryAcquire(...)"] },
            ],
            relations: [
              ["RateLimiter", "RuleResolver", "uses"],
              ["RateLimiter", "LimiterAlgorithm", "uses"],
              ["TokenBucket", "LimiterAlgorithm", "implements"],
              ["SlidingWindowCounter", "LimiterAlgorithm", "implements"],
              ["RedisTokenBucket", "LimiterAlgorithm", "implements"],
            ],
          },
        },
        { kind: "prose", md: "- **Strategy**: `LimiterAlgorithm` implementations, chosen per rule.\n- **Factory**: builds the algorithm for a rule from config (`algorithm: TOKEN_BUCKET, backend: REDIS`).\n- **Decorator**: `MetricsLimiter` (counts allows/denies), `FailOpenLimiter` (catches store errors and allows) wrap any algorithm.\n- **Chain of Responsibility / filter**: the HTTP filter that calls the limiter and returns 429 sits in the request chain.\n- `Decision` is an immutable value: `allowed`, `remaining`, `retryAfterMs`." },
      ],
    },
    {
      heading: "Step 4: in-memory token bucket",
      blocks: [
        { kind: "prose", md: "Instead of a timer adding tokens every second (thousands of timers for thousands of keys), refill **lazily**: on each request compute how many tokens accumulated since the last request: `tokens = min(capacity, tokens + elapsed × rate)`." },
        { kind: "code", caption: "Thread-safe per-key token bucket.", code: `public record Rule(String name, long capacity, double refillPerSecond) {
    double refillPerMs() { return refillPerSecond / 1000.0; }
}

public record Decision(boolean allowed, long remaining, long retryAfterMs) {
    static Decision allow(long remaining) { return new Decision(true, remaining, 0); }
    static Decision deny(long retryAfterMs) { return new Decision(false, 0, retryAfterMs); }
}

public final class TokenBucket implements LimiterAlgorithm {
    private static final class Bucket { double tokens; long lastMs; volatile long lastSeenMs; }
    private final ConcurrentHashMap<String, Bucket> buckets = new ConcurrentHashMap<>();

    @Override
    public Decision tryAcquire(String key, Rule rule, long nowMs) {
        Bucket b = buckets.computeIfAbsent(key, k -> {
            Bucket nb = new Bucket(); nb.tokens = rule.capacity(); nb.lastMs = nowMs; return nb;
        });
        synchronized (b) {                                  // lock only this key's bucket
            long elapsed = Math.max(0, nowMs - b.lastMs);   // guard against clock going backwards
            b.tokens = Math.min(rule.capacity(), b.tokens + elapsed * rule.refillPerMs());
            b.lastMs = Math.max(b.lastMs, nowMs);
            b.lastSeenMs = nowMs;
            if (b.tokens >= 1) {
                b.tokens -= 1;
                return Decision.allow((long) b.tokens);
            }
            long waitMs = (long) Math.ceil((1 - b.tokens) / rule.refillPerMs());
            return Decision.deny(waitMs);
        }
    }

    /** Called by a scheduled sweeper so idle keys don't leak memory. */
    void evictIdle(long nowMs, long idleMs) {
        buckets.entrySet().removeIf(e -> nowMs - e.getValue().lastSeenMs > idleMs);
    }
}` },
        { kind: "trace", caption: "Rule: capacity 5, refill 1 token/second. Client sends 7 requests at t=0, then 1 at t=2.5s.", steps: [
          "First call creates the bucket with 5 tokens. Requests 1–5 at t=0 each take a token: remaining 4, 3, 2, 1, 0 — all allowed (a burst of 5).",
          "Request 6 at t=0: tokens 0 < 1 → denied with retry-after = ceil(1 / 0.001) = 1000 ms. Request 7: same.",
          "t=2500 ms: elapsed 2500 → refill 2.5 tokens → tokens = 2.5. Take 1 → allowed, remaining 1.",
          "Long-run rate is 1/s with bursts up to 5 — exactly the rule. Only two numbers were stored for this key.",
        ] },
      ],
    },
    {
      heading: "Step 5: distributed limiting with Redis",
      blocks: [
        { kind: "prose", md: "With 20 API servers, each having its own in-memory bucket gives a client 20× the limit. Shared state goes into Redis. The naive approach — `GET` tokens, compute in Java, `SET` tokens — has the same check-then-act race across servers. The fix is to run the whole read-compute-write **inside Redis atomically** with a Lua script (Redis executes a script without interleaving other commands)." },
        { kind: "code", caption: "Atomic token bucket in Redis via a Lua script.", code: `-- KEYS[1] = bucket key; ARGV = capacity, refillPerMs, nowMs, ttlMs
local b = redis.call('HMGET', KEYS[1], 'tokens', 'last')
local capacity = tonumber(ARGV[1]); local rate = tonumber(ARGV[2]); local now = tonumber(ARGV[3])
local tokens = tonumber(b[1]) or capacity
local last = tonumber(b[2]) or now
tokens = math.min(capacity, tokens + math.max(0, now - last) * rate)
local allowed = 0
if tokens >= 1 then tokens = tokens - 1; allowed = 1 end
redis.call('HSET', KEYS[1], 'tokens', tokens, 'last', math.max(last, now))
redis.call('PEXPIRE', KEYS[1], ARGV[4])          -- idle keys disappear by themselves
return { allowed, math.floor(tokens) }` },
        { kind: "code", caption: "Java side, with a fail-open decorator.", code: `public final class RedisTokenBucket implements LimiterAlgorithm {
    private final StringRedisTemplate redis;
    private final RedisScript<List> script;     // loaded once; Redis caches it by SHA

    public Decision tryAcquire(String key, Rule r, long nowMs) {
        List<Long> res = redis.execute(script, List.of("rl:" + r.name() + ":" + key),
                String.valueOf(r.capacity()), String.valueOf(r.refillPerMs()),
                String.valueOf(nowMs), String.valueOf(ttlFor(r)));
        return res.get(0) == 1 ? Decision.allow(res.get(1)) : Decision.deny(retryAfter(r));
    }
}

public final class FailOpenLimiter implements LimiterAlgorithm {      // Decorator
    private final LimiterAlgorithm inner;
    public Decision tryAcquire(String key, Rule r, long now) {
        try { return inner.tryAcquire(key, r, now); }
        catch (RedisConnectionFailureException e) {
            metrics.increment("ratelimit.store_down");
            return Decision.allow(-1);                                // availability over strictness
        }
    }
}` },
        { kind: "callout", tone: "info", title: "Whose clock?", md: "Servers' clocks drift. Passing `nowMs` from each server can let a fast clock refill early. Options: use Redis's own time (`redis.call('TIME')` inside the script) so one clock decides, or accept small drift. Mentioning this is a strong signal." },
      ],
    },
    {
      heading: "Step 6: wiring, edge cases and follow-ups",
      blocks: [
        { kind: "code", caption: "The entry point and HTTP filter.", code: `public final class RateLimiter {
    private final RuleResolver rules;
    private final Map<String, LimiterAlgorithm> algorithmByRule;   // built by a factory from config
    private final Clock clock;

    public Decision check(RequestContext ctx) {
        Rule rule = rules.resolve(ctx);                              // e.g. "free-tier" for this API key
        if (rule == null) return Decision.allow(Long.MAX_VALUE);
        String key = rule.keyFor(ctx);                               // e.g. apiKey, or ip + path
        return algorithmByRule.get(rule.name()).tryAcquire(key, rule, clock.millis());
    }
}

// In a servlet filter (Chain of Responsibility):
Decision d = limiter.check(RequestContext.from(req));
res.setHeader("X-RateLimit-Remaining", String.valueOf(Math.max(0, d.remaining())));
if (!d.allowed()) {
    res.setHeader("Retry-After", String.valueOf((d.retryAfterMs() + 999) / 1000));
    res.sendError(429);
    return;
}
chain.doFilter(req, res);` },
        { kind: "prose", md: "**Edge cases:** clock going backwards (clamp elapsed at 0, as above); millions of distinct keys such as IPs (TTL/eviction, bounded maps); hot keys in Redis (one celebrity API key hammering one shard — local pre-limiting or key splitting); cost-based limits (an expensive endpoint consumes 5 tokens: `tryAcquire(key, rule, now, cost)`).\n\n**Follow-ups:**\n- *Limit across regions* → per-region limits with periodic sync, or a global quota split between regions; exact global limits cost a cross-region round trip.\n- *Reduce Redis calls* → each server takes a small batch of tokens locally (leases) and refills from Redis when it runs out — fewer round trips, slightly less precise.\n- *Fairness / priority* → separate buckets per tier, or a leaky-bucket queue for smoothing instead of rejecting." },
        { kind: "callout", tone: "danger", title: "Common mistakes", md: "- One global `synchronized` method — every request in the server contends on one lock.\n- `GET` + `SET` to Redis from Java (race between servers).\n- A timer per key to refill tokens.\n- Fixed window without mentioning the edge burst.\n- Keys that never expire, slowly filling memory." },
      ],
    },
  ],
  outcomes: {
    explain: ["Trade-offs of fixed window, sliding window and token bucket", "Why distributed limiting needs an atomic Lua script", "Fail-open vs fail-closed and clock-skew concerns"],
    implement: ["A lazily-refilled, per-key-locked token bucket", "A Redis Lua token bucket with TTL", "A fail-open decorator and a 429 filter"],
    gaps: ["Global locks", "Non-atomic Redis read-modify-write", "Unbounded key growth"],
  },
  exercises: [
    { level: "Implement", prompt: "Implement a sliding window counter: limit N per window W using the current and previous window counts.", hint: "Estimated count = prev × (fraction of the previous window still inside the sliding window) + current.", solution: "Per key keep `windowStart`, `curr`, `prev`. On request at `now`: `long w = now / W * W; if (w != windowStart){ prev = (w - windowStart == W) ? curr : 0; curr = 0; windowStart = w; } double weight = 1.0 - (double)(now - w) / W; double est = prev * weight + curr; if (est < N){ curr++; allow; } else deny;` — two counters per key, smooth limiting without the fixed-window edge burst, synchronised per key." },
    { level: "Debug", prompt: "With 10 servers, clients get roughly 10× their limit. Each server uses the in-memory TokenBucket. Explain and fix.", solution: "Each server has its own bucket per key, so a client load-balanced across 10 servers gets 10 independent buckets. Fix: shared state in Redis with an atomic Lua script; or sticky routing by key (fragile); or divide the limit by server count (inaccurate when traffic is uneven). Redis + Lua is the standard answer." },
    { level: "Design", prompt: "Login endpoint: 5 attempts per minute per IP, and 10 per hour per username. How do you express this?", solution: "Two rules evaluated in order for `POST /login`: `ip-login` (key = client IP, capacity 5, refill 5/min) and `user-login` (key = username from the request body, capacity 10, refill 10/hour). The request is allowed only if both allow; `RuleResolver` returns a list of rules, and denial returns the largest retry-after. Use fail-closed for login (security over availability)." },
  ],
  interview: [
    { q: "Which rate limiting algorithm would you pick and why?", a: "Token bucket by default: O(1) time and two numbers per key, supports bursts up to the capacity while enforcing the average rate, and refills lazily on each request. If the product needs strict 'N per rolling minute' semantics, a sliding window counter gives a good approximation with two counters; a sliding log is exact but O(N) memory. Fixed window is simplest but allows 2× bursts at window edges.", bar: "Comparing memory, burst behaviour and accuracy." },
    { q: "How do you rate-limit across many servers?", a: "Shared counters in Redis, updated atomically with a Lua script that reads tokens and last-refill time, refills, decrements and writes back in one step, with a TTL so idle keys expire. Consider using Redis's TIME to avoid clock skew, and decide fail-open or fail-closed when Redis is unavailable, wrapped as a decorator.", bar: "Atomicity via Lua, TTL, clock skew, failure policy." },
    { q: "How is your library thread-safe without a global lock?", a: "Buckets live in a ConcurrentHashMap; `computeIfAbsent` creates one atomically per key, and each check synchronises only on that key's bucket. Different keys never contend. Idle buckets are evicted by a sweeper to bound memory.", bar: "Per-key locking and eviction." },
  ],
  references: [
    { title: "Stripe — Scaling your API with rate limiters", url: "https://stripe.com/blog/rate-limiters" },
    { title: "Redis — Scripting with Lua", url: "https://redis.io/docs/latest/develop/programmability/eval-intro/" },
    { title: "MDN — 429 Too Many Requests", url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Status/429" },
  ],
};

export const LLD_CASE_STUDIES_2: DeepDive[] = [MOVIE_BOOKING, SPLITWISE, RATE_LIMITER];
