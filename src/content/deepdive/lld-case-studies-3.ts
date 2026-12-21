import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   LLD CASE STUDIES (part 3) — Library, Tic-Tac-Toe, ATM, Vending Machine
   ════════════════════════════════════════════════════════════════════ */

const LIBRARY: DeepDive = {
  id: "lld-library",
  title: "Case study: Library Management System, worked end to end",
  minutes: 30,
  goal: "Model books vs physical copies, borrowing rules, a fair reservation queue and late fines — a classic first LLD question that tests clean modelling.",
  prereqs: ["Classes, associations and composition (LLD Phase 1)", "Strategy and Observer chapters"],
  sections: [
    {
      heading: "Step 1: clarify requirements",
      blocks: [
        { kind: "prose", md: "- *What's searchable?* → Title, author, subject, ISBN.\n- *Member types?* → Student (3 books, 14 days) and Faculty (10 books, 30 days). Rules may change.\n- *Renewals?* → Up to 2 times, only if nobody has reserved the book.\n- *Reservations?* → If no copy is free, a member joins a queue; when a copy is returned it's held for the first person in the queue for 2 days.\n- *Fines?* → ₹10 per late day, capped at the book's price; members with unpaid fines over ₹200 can't borrow.\n- *Notifications?* → Due-date reminders and 'your reservation is ready'.\n- *Out of scope*: payments integration, e-books, inter-library loans." },
      ],
    },
    {
      heading: "Step 2: the key modelling decision — Book vs BookCopy",
      blocks: [
        { kind: "prose", md: "The library owns 5 copies of *Clean Code*. Title, author and ISBN describe the **book** (one record). Barcode, shelf location and 'currently borrowed by' describe each **copy** (five records). Mixing them is the most common mistake in this question: you end up with five 'Clean Code' entries in search results, or a single record that can't be borrowed by two people.\n\n- **Book** — ISBN, title, authors, subjects. What search returns.\n- **BookCopy** — barcode, book, status (AVAILABLE, LOANED, ON_HOLD, LOST), location.\n- **Member** — id, type, active loans, fines.\n- **Loan** — copy, member, borrowed date, due date, returned date, renewals.\n- **Reservation** — book (not copy!), member, created time, status. You reserve *any* copy of a book.\n- **Policies** — `LendingPolicy` (limits, loan days per member type), `FinePolicy`." },
        {
          kind: "diagram",
          caption: "A Book has many physical copies; loans are per copy, reservations per book.",
          height: 400,
          uml: {
            classes: [
              { name: "Book", members: ["-isbn", "-title", "-authors"] },
              { name: "BookCopy", members: ["-barcode", "-status", "-location"] },
              { name: "Member", members: ["-id", "-type", "-unpaidFines"] },
              { name: "Loan", members: ["-copy", "-member", "-dueDate", "-renewals", "-returnedAt"] },
              { name: "Reservation", members: ["-book", "-member", "-createdAt", "-status"] },
              { name: "LibraryService", stereotype: "Facade", members: ["+borrow(member, barcode)", "+giveBack(barcode)", "+reserve(member, isbn)"] },
            ],
            relations: [
              ["Book", "BookCopy", "composition 1..*"],
              ["Loan", "BookCopy", "association"],
              ["Loan", "Member", "association"],
              ["Reservation", "Book", "association"],
              ["LibraryService", "Loan", "creates"],
            ],
          },
        },
      ],
    },
    {
      heading: "Step 3: the core code",
      blocks: [
        { kind: "code", caption: "Policies as strategies, so rules can change without touching the service.", code: `public interface LendingPolicy {
    int maxLoans(Member m);
    Period loanPeriod(Member m);
    int maxRenewals();
}

public final class TieredLendingPolicy implements LendingPolicy {
    public int maxLoans(Member m)     { return m.type() == MemberType.FACULTY ? 10 : 3; }
    public Period loanPeriod(Member m) { return m.type() == MemberType.FACULTY ? Period.ofDays(30) : Period.ofDays(14); }
    public int maxRenewals()           { return 2; }
}

public interface FinePolicy { Money fineFor(Loan loan, LocalDate returnedOn); }

public final class PerDayFine implements FinePolicy {
    public Money fineFor(Loan l, LocalDate returned) {
        long lateDays = Math.max(0, ChronoUnit.DAYS.between(l.dueDate(), returned));
        Money fine = Money.rupees(10).times(lateDays);
        return fine.min(l.copy().book().price());                       // capped at book price
    }
}` },
        { kind: "code", caption: "Borrow and return, including the reservation hand-off.", code: `public final class LibraryService {
    private final LendingPolicy lending; private final FinePolicy fines;
    private final CopyRepository copies; private final LoanRepository loans;
    private final ReservationRepository reservations; private final Notifier notifier;
    private final Clock clock;

    @Transactional
    public Loan borrow(Member m, String barcode) {
        if (m.unpaidFines().isGreaterThan(Money.rupees(200))) throw new BorrowBlockedException("unpaid fines");
        if (loans.countActive(m.id()) >= lending.maxLoans(m)) throw new BorrowBlockedException("loan limit");

        BookCopy copy = copies.lockByBarcode(barcode);                   // SELECT ... FOR UPDATE
        boolean heldForThisMember = copy.status() == CopyStatus.ON_HOLD
                && reservations.readyFor(copy).map(r -> r.memberId().equals(m.id())).orElse(false);
        if (copy.status() != CopyStatus.AVAILABLE && !heldForThisMember) throw new CopyUnavailableException(barcode);

        reservations.readyFor(copy).ifPresent(Reservation::fulfil);
        copy.markLoaned();
        LocalDate today = LocalDate.now(clock);
        return loans.save(new Loan(copy, m, today, today.plus(lending.loanPeriod(m))));
    }

    @Transactional
    public Money giveBack(String barcode) {
        BookCopy copy = copies.lockByBarcode(barcode);
        Loan loan = loans.activeFor(copy).orElseThrow(() -> new NoActiveLoanException(barcode));
        LocalDate today = LocalDate.now(clock);
        loan.close(today);
        Money fine = fines.fineFor(loan, today);
        loan.member().addFine(fine);

        // Fair hand-off: the oldest waiting reservation for this BOOK gets this copy.
        reservations.oldestWaiting(copy.book()).ifPresentOrElse(r -> {
            copy.markOnHold();
            r.markReady(copy, today.plusDays(2));
            notifier.reservationReady(r.memberId(), copy.book());       // Observer / event
        }, copy::markAvailable);
        return fine;
    }
}` },
        { kind: "trace", caption: "Two copies, both loaned. Asha reserves, then Ben reserves, then a copy comes back.", steps: [
          "Asha calls `reserve(isbn)` — no copy is AVAILABLE, so a WAITING reservation is created at 10:00. Ben's is created at 10:05.",
          "A copy is returned. `giveBack` finds the oldest WAITING reservation for the book: Asha's. The copy becomes ON_HOLD, Asha's reservation READY until +2 days, and Asha is notified.",
          "Ben tries to borrow that barcode: status ON_HOLD and not held for him → `CopyUnavailableException`.",
          "Asha borrows it: held for her → reservation fulfilled, copy LOANED. If she never comes, a daily job expires the hold and passes the copy to Ben.",
        ] },
      ],
    },
    {
      heading: "Step 4: patterns, concurrency and follow-ups",
      blocks: [
        { kind: "prose", md: "**Patterns:** Strategy for lending and fine rules; Observer/events for notifications (due reminders, reservation ready); Facade (`LibraryService`); a small State lifecycle for `BookCopy` (AVAILABLE → LOANED / ON_HOLD → AVAILABLE, LOST). Search is a separate read-side component (an index on title/author), not a method on `Book`.\n\n**Concurrency:** two members borrowing the last copy at two counters — lock the copy row (`FOR UPDATE`) or use a conditional update on status. Two returns creating two hand-offs — the copy lock serialises them.\n\n**Follow-ups:** renewals (allowed only if `reservations.oldestWaiting(book)` is empty and renewals < max); lost book (status LOST, fine = price, remove from circulation); waitlist position ('you are #3'); multiple branches (copy has a branch; reservations can specify pickup branch)." },
        { kind: "callout", tone: "danger", title: "Common mistakes", md: "- No Book/BookCopy split.\n- Reservations on a specific copy instead of the book (you'd wait for one copy while another sits free).\n- Fine calculation hard-coded inside `giveBack` with `if (member.isStudent())`.\n- Forgetting that a returned copy may already be promised to someone." },
      ],
    },
  ],
  outcomes: {
    explain: ["Why Book and BookCopy are separate entities", "Why reservations target a book, not a copy", "How a returned copy is handed to the oldest reservation"],
    implement: ["Lending and fine policies as strategies", "Borrow/return with locking and reservation hand-off"],
    gaps: ["Merging book and copy", "Hard-coded member-type rules"],
  },
  exercises: [
    { level: "Implement", prompt: "Write `renew(Member m, String barcode)` with the rules: max 2 renewals, not if anyone is waiting for the book, not if overdue.", solution: "`@Transactional Loan renew(Member m, String barcode){ Loan l = loans.activeFor(copies.lockByBarcode(barcode)).orElseThrow(); if (!l.member().id().equals(m.id())) throw new NotYourLoanException(); if (l.renewals() >= lending.maxRenewals()) throw new RenewalDeniedException(\"limit\"); if (LocalDate.now(clock).isAfter(l.dueDate())) throw new RenewalDeniedException(\"overdue\"); if (reservations.oldestWaiting(l.copy().book()).isPresent()) throw new RenewalDeniedException(\"reserved\"); l.extend(lending.loanPeriod(m)); return l; }`" },
    { level: "Design", prompt: "The library adds 'Premium' members: 15 books, 45 days, no fines. What changes?", solution: "Add `PREMIUM` to `MemberType`, update or replace `LendingPolicy` (or make it data-driven from a table), and wrap fines: a `FinePolicy` that returns zero for premium members (a decorator around `PerDayFine`). `LibraryService` doesn't change." },
    { level: "Debug", prompt: "Two librarians scan the last copy for two members at the same moment and both succeed. Why?", solution: "The service read the copy's status without a lock and both saw AVAILABLE (check-then-act). Fix: lock the row (`SELECT ... FOR UPDATE` via `lockByBarcode`) inside the transaction, or `UPDATE book_copy SET status='LOANED' WHERE barcode=? AND status='AVAILABLE'` and check the row count." },
  ],
  interview: [
    { q: "What are the key entities in a library system?", a: "Book (the title, ISBN, authors — what search returns), BookCopy (a physical item with barcode and status), Member, Loan (copy + member + dates), Reservation (member waiting for a book, not a specific copy), plus policies for lending limits and fines. The Book/BookCopy split is the important decision.", bar: "Leading with the Book/BookCopy distinction." },
    { q: "How do reservations work fairly?", a: "Reservations are a FIFO queue per book. When any copy is returned, it goes ON_HOLD for the oldest waiting reservation, which becomes READY with a pickup deadline and the member is notified. Others can't borrow that copy. Expired holds pass to the next in line.", bar: "Per-book queue and hold expiry." },
    { q: "How would you make lending rules easy to change?", a: "Put them behind `LendingPolicy` and `FinePolicy` interfaces injected into the service, or drive them from configuration tables. New member tiers or fine schemes become new implementations or new rows, not edits to borrow/return logic.", bar: "Strategy with a concrete reason." },
  ],
  references: [
    { title: "Refactoring.Guru — Observer", url: "https://refactoring.guru/design-patterns/observer" },
  ],
};

const TIC_TAC_TOE: DeepDive = {
  id: "lld-tic-tac-toe",
  title: "Case study: Tic-Tac-Toe (N×N), worked end to end",
  minutes: 25,
  goal: "Design a clean, extensible game: separate board, players and rules, detect a win in O(1) per move with counters, and support undo.",
  prereqs: ["Classes & encapsulation", "Strategy and Command chapters"],
  sections: [
    {
      heading: "Step 1: clarify requirements",
      blocks: [
        { kind: "prose", md: "- *Board size?* → N×N, configurable (3 by default).\n- *Players?* → Two by default, each with a symbol; could be human or computer.\n- *Win rule?* → A full row, column or diagonal of one symbol.\n- *Undo?* → Yes, undo the last move.\n- *UI?* → Out of scope: the game is a library a console or web UI calls.\n\nThis question is about **clean separation and a clever win check**, not concurrency." },
      ],
    },
    {
      heading: "Step 2: entities and class diagram",
      blocks: [
        { kind: "prose", md: "- **Game** — orchestrates turns, holds state (IN_PROGRESS, WON, DRAW), move history.\n- **Board** — the grid; knows if a cell is empty; no game rules.\n- **Player** — name, symbol; a `MoveStrategy` decides moves for computer players.\n- **Move** — row, column, player (also used for undo).\n- **WinChecker** — decides the outcome after a move; swappable (K-in-a-row variant)." },
        {
          kind: "diagram",
          caption: "Game coordinates; board stores; the win checker judges.",
          height: 360,
          uml: {
            classes: [
              { name: "Game", members: ["-board", "-players", "-current", "-state", "-history: Deque<Move>", "+play(row, col)", "+undo()"] },
              { name: "Board", members: ["-cells: Symbol[][]", "+place(r, c, s)", "+clear(r, c)", "+isEmpty(r, c)"] },
              { name: "Player", members: ["-name", "-symbol", "-strategy: MoveStrategy"] },
              { name: "WinChecker", stereotype: "interface", members: ["+record(move): Outcome", "+undo(move)"] },
              { name: "CounterWinChecker", members: ["-rows[][]", "-cols[][]", "-diag[]", "-anti[]"] },
            ],
            relations: [
              ["Game", "Board", "composition"],
              ["Game", "Player", "aggregation 2..*"],
              ["Game", "WinChecker", "uses"],
              ["CounterWinChecker", "WinChecker", "implements"],
            ],
          },
        },
      ],
    },
    {
      heading: "Step 3: O(1) win detection",
      blocks: [
        { kind: "prose", md: "The naive check scans the whole row, column and both diagonals after each move: O(N). Fine for 3×3, but the interviewer will ask for better. Keep **counters**: for each player, how many of their symbols are in each row, each column, the main diagonal and the anti-diagonal. A move at (r, c) increments `rows[p][r]`, `cols[p][c]`, and the diagonals if `r == c` or `r + c == N − 1`. If any counter reaches N, that player wins. Each move is O(1); memory is O(players × N)." },
        { kind: "code", caption: "Counter-based win checker with undo support.", code: `public final class CounterWinChecker implements WinChecker {
    private final int n;
    private final int[][] rows, cols;      // [player][index]
    private final int[] diag, anti;        // [player]
    private int filled;

    public CounterWinChecker(int n, int players) {
        this.n = n;
        rows = new int[players][n]; cols = new int[players][n];
        diag = new int[players]; anti = new int[players];
    }

    public Outcome record(Move m) {
        int p = m.playerIndex(), r = m.row(), c = m.col();
        filled++;
        rows[p][r]++; cols[p][c]++;                                   // update every counter first...
        if (r == c) diag[p]++;
        if (r + c == n - 1) anti[p]++;
        boolean win = rows[p][r] == n || cols[p][c] == n               // ...then test
                || (r == c && diag[p] == n) || (r + c == n - 1 && anti[p] == n);
        if (win) return Outcome.win(p);
        return filled == n * n ? Outcome.DRAW : Outcome.CONTINUE;
    }

    public void undo(Move m) {
        int p = m.playerIndex(), r = m.row(), c = m.col();
        filled--; rows[p][r]--; cols[p][c]--;
        if (r == c) diag[p]--;
        if (r + c == n - 1) anti[p]--;
    }
}` },
        { kind: "callout", tone: "warn", title: "A subtle bug to avoid", md: "Writing `if (++rows[p][r] == n || ++cols[p][c] == n ...)` looks neat, but `||` stops at the first true condition and **skips the remaining increments**. Undo later decrements all of them, so the counters drift away from the board. Increment everything first, then test, as above." },
      ],
    },
    {
      heading: "Step 4: the Game and undo",
      blocks: [
        { kind: "code", caption: "Turn handling, validation and undo via a move history (Command-style).", code: `public final class Game {
    private final Board board; private final List<Player> players; private final WinChecker checker;
    private final Deque<Move> history = new ArrayDeque<>();
    private int current = 0;
    private GameState state = GameState.IN_PROGRESS;
    private Player winner;

    public Outcome play(int r, int c) {
        if (state != GameState.IN_PROGRESS) throw new IllegalStateException("game over");
        if (!board.inBounds(r, c) || !board.isEmpty(r, c)) throw new InvalidMoveException(r, c);
        Player p = players.get(current);
        Move m = new Move(r, c, current);
        board.place(r, c, p.symbol());
        history.push(m);
        Outcome o = checker.record(m);
        if (o.isWin())       { state = GameState.WON; winner = p; }
        else if (o.isDraw()) { state = GameState.DRAW; }
        else                 { current = (current + 1) % players.size(); }
        return o;
    }

    public void undo() {
        if (history.isEmpty()) return;
        Move m = history.pop();
        board.clear(m.row(), m.col());
        checker.undo(m);
        state = GameState.IN_PROGRESS; winner = null;
        current = m.playerIndex();                   // it's that player's turn again
    }
}` },
      ],
    },
    {
      heading: "Step 5: extensions and follow-ups",
      blocks: [
        { kind: "prose", md: "- **Computer player** → `MoveStrategy` per player: `RandomMove`, `WinOrBlockMove` (win if possible, else block the opponent, else centre/corner), or minimax for small boards. Human players get a strategy that waits for input.\n- **K-in-a-row on a big board (Gomoku)** → counters no longer work; a new `WinChecker` counts consecutive symbols in 4 directions from the last move: O(K). The Game doesn't change.\n- **More than two players** → already supported by indexing counters by player.\n- **Online multiplayer** → the Game becomes a server-side aggregate; concurrent moves are serialised per game (one lock or an actor per game), and moves include a turn number to reject stale ones." },
        { kind: "callout", tone: "danger", title: "Common mistakes", md: "- Putting win logic inside `Board`, so the board can't be reused for another game.\n- Scanning the whole board after every move.\n- Using `||` and silently skipping counter updates.\n- No validation for occupied cells or moves after the game ended." },
      ],
    },
  ],
  outcomes: {
    explain: ["Separating board, game flow and rules", "O(1) win detection with per-player counters", "How undo works with a move history"],
    implement: ["CounterWinChecker with undo", "Game with validation, turns and undo"],
    gaps: ["Short-circuit evaluation skipping counter updates", "Rules embedded in the board"],
  },
  exercises: [
    { level: "Implement", prompt: "Write `WinOrBlockMove`, a computer strategy that wins if it can, blocks the opponent's immediate win otherwise, else takes the centre, else any free cell.", solution: "For each empty cell: tentatively record the bot's move on a copy of the checker (or use `record` then `undo`); if it wins, return it. Then for each empty cell, simulate the opponent's move; if it would win, return that cell (block). Else return the centre if empty, else the first empty corner, else any empty cell. With the checker's `record`/`undo`, each simulation is O(1), so the whole decision is O(N²)." },
    { level: "Debug", prompt: "A player completes a row, then presses Undo, and later the game declares a win that isn't on the board. The checker uses `if (++rows[p][r] == n || ++cols[p][c] == n || ...)`. Explain.", solution: "Short-circuit `||`: when the row counter reached N, the column and diagonal increments were never executed. Undo then decremented all of them, so the column/diagonal counters are now one lower (or one higher, depending on order) than the board really is. From then on the counters disagree with the board and can report a false win. Increment every relevant counter unconditionally, then test the values." },
    { level: "Design", prompt: "How would you support a 15×15 board where 5 in a row wins?", solution: "Introduce `KInARowChecker implements WinChecker`: after a move at (r, c), for each of 4 directions (horizontal, vertical, two diagonals) count consecutive same symbols forward and backward from (r, c) using the board; if count ≥ K, win. O(K) per move. Undo just clears the cell since it keeps no counters. Game is unchanged." },
  ],
  interview: [
    { q: "How do you detect a win efficiently?", a: "Keep per-player counters for each row, each column and the two diagonals. On a move, increment the counters that cell belongs to; if any reaches N, that player has won. O(1) per move instead of scanning O(N), and undo just decrements the same counters.", bar: "Counters plus undo." },
    { q: "How do you structure the classes?", a: "Board only stores symbols and validates bounds; Game owns turn order, state and history; WinChecker decides outcomes; Player has a symbol and a move strategy for computer play. Each can change independently — e.g. a K-in-a-row checker or a minimax player — without touching the others.", bar: "Single responsibility with concrete extension points." },
    { q: "How would you implement undo?", a: "Store each move on a stack. Undo pops it, clears the cell, decrements the checker's counters, resets the state to in-progress and gives the turn back to that player. It's the Command pattern's undo with the move as the command.", bar: "Restoring all three: board, checker and turn." },
  ],
  references: [
    { title: "Refactoring.Guru — Command", url: "https://refactoring.guru/design-patterns/command" },
  ],
};

const ATM: DeepDive = {
  id: "lld-atm",
  title: "Case study: ATM, worked end to end",
  minutes: 30,
  goal: "Model an ATM session as a state machine, dispense cash with a chain of note dispensers, and keep the bank and the machine consistent when things fail mid-withdrawal.",
  prereqs: ["State and Chain of Responsibility chapters", "Transactions & idempotency basics"],
  sections: [
    {
      heading: "Step 1: clarify requirements",
      blocks: [
        { kind: "prose", md: "- *Operations?* → Balance enquiry, withdrawal, deposit, mini statement, PIN change.\n- *Authentication?* → Card + PIN; 3 wrong PINs retain the card.\n- *Denominations?* → ₹2000, ₹500, ₹200, ₹100; dispense the fewest notes.\n- *Limits?* → ₹10,000 per transaction, ₹40,000 per day (enforced by the bank).\n- *Who holds the money truth?* → The bank. The ATM never decides balances.\n- *Failure cases?* → Bank unreachable, cash jam, not enough notes, power loss mid-dispense." },
      ],
    },
    {
      heading: "Step 2: entities and states",
      blocks: [
        { kind: "prose", md: "- **ATM** — the context; holds current state, card reader, keypad, screen, cash dispenser, bank client.\n- **ATMState** — `Idle`, `CardInserted`, `Authenticated`, `Transaction`, `OutOfService`. Each state allows only certain actions (you can't withdraw before entering a PIN).\n- **CashDispenser** — inventory of notes, built as a chain of denomination handlers.\n- **BankClient** — authorise PIN, debit, reverse, deposit (the remote system).\n- **Transaction** — id, type, amount, status (for audit and reversal)." },
        {
          kind: "diagram",
          caption: "The ATM delegates to its current state; cash comes from a chain of dispensers.",
          height: 380,
          uml: {
            classes: [
              { name: "ATM", stereotype: "Context", members: ["-state: ATMState", "-dispenser", "-bank: BankClient", "+insertCard()", "+enterPin()", "+withdraw()"] },
              { name: "ATMState", stereotype: "interface", members: ["+insertCard()", "+enterPin()", "+withdraw()", "+eject()"] },
              { name: "IdleState", members: ["insertCard -> CardInserted"] },
              { name: "AuthenticatedState", members: ["withdraw, balance, eject"] },
              { name: "NoteDispenser", stereotype: "handler", members: ["-denomination", "-count", "-next", "+plan(amount, plan)"] },
              { name: "BankClient", stereotype: "interface", members: ["+verifyPin()", "+debit(txnId, amt)", "+reverse(txnId)"] },
            ],
            relations: [
              ["ATM", "ATMState", "has-a"],
              ["IdleState", "ATMState", "implements"],
              ["AuthenticatedState", "ATMState", "implements"],
              ["ATM", "NoteDispenser", "uses chain"],
              ["ATM", "BankClient", "uses"],
            ],
          },
        },
      ],
    },
    {
      heading: "Step 3: the state machine",
      blocks: [
        { kind: "code", caption: "States reject actions that don't make sense right now.", code: `public interface ATMState {
    default void insertCard(ATM atm, Card card)  { atm.screen("Card already inserted or machine busy"); }
    default void enterPin(ATM atm, String pin)    { atm.screen("Insert your card first"); }
    default void withdraw(ATM atm, int amount)    { atm.screen("Please authenticate first"); }
    default void eject(ATM atm)                   { }
}

public final class CardInsertedState implements ATMState {
    private int attempts = 0;
    public void enterPin(ATM atm, String pin) {
        if (atm.bank().verifyPin(atm.card(), pin)) { atm.setState(new AuthenticatedState()); return; }
        if (++attempts >= 3) { atm.retainCard(); atm.setState(new IdleState()); atm.screen("Card retained"); }
        else atm.screen("Wrong PIN, " + (3 - attempts) + " attempts left");
    }
    public void eject(ATM atm) { atm.returnCard(); atm.setState(new IdleState()); }
}

public final class AuthenticatedState implements ATMState {
    public void withdraw(ATM atm, int amount) { atm.performWithdrawal(amount); }
    public void eject(ATM atm) { atm.returnCard(); atm.setState(new IdleState()); }
}` },
      ],
    },
    {
      heading: "Step 4: dispensing with a chain",
      blocks: [
        { kind: "prose", md: "Each denomination is a handler in a chain from largest to smallest. Each takes as many of its notes as it can (limited by its stock) and passes the remainder down. If the remainder isn't zero at the end, the amount can't be dispensed. Importantly, first build a **plan** without touching stock; only after the bank approves do you commit the plan." },
        { kind: "code", caption: "Plan first, commit later.", code: `public final class NoteDispenser {
    private final int denomination; private int count; private final NoteDispenser next;

    /** Adds this denomination's share to the plan; returns the amount still to cover. */
    public int plan(int amount, Map<Integer, Integer> plan) {
        int use = Math.min(amount / denomination, count);
        if (use > 0) plan.put(denomination, use);
        int rest = amount - use * denomination;
        return (rest == 0 || next == null) ? rest : next.plan(rest, plan);
    }

    public void commit(Map<Integer, Integer> plan) {
        count -= plan.getOrDefault(denomination, 0);
        if (next != null) next.commit(plan);
    }
}

// Chain: 2000 -> 500 -> 200 -> 100
Map<Integer, Integer> plan = new LinkedHashMap<>();
if (chain.plan(2700, plan) != 0) throw new CannotDispenseException(2700);   // e.g. out of 100s
// plan = {2000=1, 500=1, 200=1}` },
        { kind: "callout", tone: "warn", title: "Greedy isn't always enough", md: "With only ₹500 and ₹200 notes, ₹600 = 3×200, but greedy takes one 500 and is left with 100 it can't make. Indian denominations with ₹100 in stock make greedy fine; for arbitrary denominations or low stock, fall back to a small DP / backtracking over note counts. Mentioning this earns credit." },
      ],
    },
    {
      heading: "Step 5: the withdrawal and its failure handling",
      blocks: [
        { kind: "trace", caption: "Withdraw ₹2,700 safely.", steps: [
          "Check the request against machine limits and build a dispense plan. If the plan fails, tell the user before contacting the bank — nothing to undo.",
          "Create a transaction id and call `bank.debit(txnId, 2700)`. The bank checks balance and daily limit and debits atomically. The txnId makes the call idempotent if the network retries.",
          "If the bank declines or times out, show an error. On timeout, the ATM doesn't know whether the debit happened, so it sends `bank.reverse(txnId)` — reversals are idempotent and harmless if no debit occurred.",
          "Commit the plan and dispense. If the mechanism jams or the user doesn't take the cash within 30 s (it's retracted), send `bank.reverse(txnId)` for the undispensed amount.",
          "Write the result to the local journal (persisted before and after dispensing) so that after a power cut the ATM can reconcile with the bank.",
        ] },
        { kind: "prose", md: "This 'debit first, reverse on failure' flow is a small **saga**: the bank and the cash cassette are two systems that can't share one database transaction, so each risky step has a compensating action, and every message carries the transaction id." },
      ],
    },
    {
      heading: "Step 6: follow-ups and mistakes",
      blocks: [
        { kind: "prose", md: "- *Deposit* → cash is counted, user confirms, bank credits with a txn id; notes go to a deposit cassette (not the dispensing chain).\n- *Bank offline* → OutOfService state, or a limited offline mode (balance from a cached value is not allowed for withdrawals).\n- *Admin refill* → a maintenance state that only technicians can enter; updates note counts.\n- *Observer* → low-cash alerts to the operations team when a denomination drops below a threshold." },
        { kind: "callout", tone: "danger", title: "Common mistakes", md: "- Storing or checking the balance inside the ATM.\n- Dispensing before the bank confirms the debit.\n- Decrementing note counts before knowing the full amount can be dispensed.\n- `if (state == ...)` ladders in every method instead of a state machine.\n- No idempotency key, so a retried debit charges the customer twice." },
      ],
    },
  ],
  outcomes: {
    explain: ["Why the ATM is a state machine", "Plan-then-commit dispensing with a chain", "Compensating reversals when the bank and cash dispenser disagree"],
    implement: ["ATM states with safe defaults", "Note dispenser chain with plan and commit", "An idempotent debit/reverse flow"],
    gaps: ["Dispensing before debit", "Greedy dispensing failures with odd denominations", "Non-idempotent bank calls"],
  },
  exercises: [
    { level: "Implement", prompt: "Make `plan` correct for arbitrary denominations and limited stock (e.g. ₹600 with 500s and 200s).", solution: "Backtracking from the largest denomination: for `use` from `min(amount/d, count)` down to 0, recurse on the next denomination with `amount - use*d`; return the first combination reaching 0 (fewest notes first because larger notes are tried first). With 4 denominations and small counts this is fast; a DP over amount is an alternative." },
    { level: "Debug", prompt: "Customers report being debited even though no cash came out during a network blip. The code calls `bank.debit(amount)` and on timeout shows 'try again'. Fix it.", solution: "On a timeout the debit may have succeeded. The ATM must send a compensating `reverse(txnId)` (idempotent) and the debit must carry a transaction id so retries don't double-debit. Persist the txn in the local journal before calling the bank so reconciliation can catch anything missed after a crash." },
    { level: "Design", prompt: "Why use State for the ATM rather than an enum and if-statements?", solution: "Each action's validity depends on the current state (PIN before withdraw, no card insert while busy). With State, each class implements only legal actions and defaults reject the rest, so invalid flows are impossible by construction and adding a state (e.g. Maintenance) is a new class rather than edits across every method. An enum with a transition table also works when behaviour per state is small." },
  ],
  interview: [
    { q: "How do you model the ATM flow?", a: "As a state machine: Idle, CardInserted, Authenticated, Transaction, OutOfService. The ATM delegates each user action to its current state; states allow only legal actions and transition the machine. Three wrong PINs retain the card and return to Idle.", bar: "State pattern with defaults rejecting illegal actions." },
    { q: "How do you dispense the right notes?", a: "A chain of responsibility from the largest denomination down: each handler takes as many notes as it can within its stock and passes the remainder on. I build a plan first and only commit stock after the bank approves the debit. Greedy fails for some denomination sets, so I'd fall back to backtracking when stock is low.", bar: "Plan/commit and greedy's limitation." },
    { q: "What if the network fails after debiting but before dispensing?", a: "Every debit carries a transaction id and is idempotent. On timeout or a dispense failure the ATM sends an idempotent reversal for that id, and it journals each step locally so it can reconcile after a crash. It's a two-step saga with compensation, since the bank and the cassette can't share a transaction.", bar: "Idempotency + compensation + journal." },
  ],
  references: [
    { title: "Refactoring.Guru — Chain of Responsibility", url: "https://refactoring.guru/design-patterns/chain-of-responsibility" },
    { title: "Refactoring.Guru — State", url: "https://refactoring.guru/design-patterns/state" },
  ],
};

const VENDING_MACHINE: DeepDive = {
  id: "lld-vending-machine",
  title: "Case study: Vending Machine, worked end to end",
  minutes: 28,
  goal: "Design a vending machine as a state machine with inventory, coin handling and correct change-making, including refusing a sale when exact change is impossible.",
  prereqs: ["State chapter", "ATM case study (similar dispensing problem)"],
  sections: [
    {
      heading: "Step 1: clarify requirements",
      blocks: [
        { kind: "prose", md: "- *Payment?* → Coins (₹1, ₹2, ₹5, ₹10) and ₹10/₹20 notes; card later.\n- *Flow?* → Insert money (balance shown) → select product → dispense + change. Or cancel → refund.\n- *If change can't be made?* → Refuse the sale and keep the user's balance (they can pick something else or cancel).\n- *Admin?* → Restock products, refill/collect coins.\n- *Out of scope*: telemetry, remote price updates." },
      ],
    },
    {
      heading: "Step 2: entities, states and diagram",
      blocks: [
        { kind: "prose", md: "- **VendingMachine** — context: current state, inventory, coin box, current balance.\n- **Inventory** — slot code → product + quantity.\n- **CoinBox** — counts per denomination (the machine's own change float) plus coins inserted in this session.\n- **States** — `Idle` (no money), `HasMoney`, `Dispensing`, `Maintenance`. Each event (insert, select, cancel) is legal only in some states." },
        {
          kind: "diagram",
          caption: "Events go to the current state; inventory and coin box are plain collaborators.",
          height: 360,
          uml: {
            classes: [
              { name: "VendingMachine", stereotype: "Context", members: ["-state", "-balance", "+insert(coin)", "+select(slot)", "+cancel()"] },
              { name: "VmState", stereotype: "interface", members: ["+insert()", "+select()", "+cancel()"] },
              { name: "IdleState", members: ["insert -> HasMoney"] },
              { name: "HasMoneyState", members: ["insert, select, cancel"] },
              { name: "Inventory", members: ["-slots: Map<String, Slot>", "+available(code)", "+take(code)"] },
              { name: "CoinBox", members: ["-counts: Map<Coin, int>", "+changeFor(amount): Optional<List<Coin>>"] },
            ],
            relations: [
              ["VendingMachine", "VmState", "has-a"],
              ["IdleState", "VmState", "implements"],
              ["HasMoneyState", "VmState", "implements"],
              ["VendingMachine", "Inventory", "uses"],
              ["VendingMachine", "CoinBox", "uses"],
            ],
          },
        },
      ],
    },
    {
      heading: "Step 3: the core code",
      blocks: [
        { kind: "code", caption: "States.", code: `public interface VmState {
    default void insert(VendingMachine vm, Coin c) { vm.reject(c); }
    default void select(VendingMachine vm, String slot) { vm.display("Insert money first"); }
    default void cancel(VendingMachine vm) { }
}

public final class IdleState implements VmState {
    public void insert(VendingMachine vm, Coin c) { vm.accept(c); vm.setState(new HasMoneyState()); }
}

public final class HasMoneyState implements VmState {
    public void insert(VendingMachine vm, Coin c) { vm.accept(c); }

    public void select(VendingMachine vm, String slot) {
        Product p = vm.inventory().product(slot);
        if (!vm.inventory().available(slot)) { vm.display("Sold out"); return; }
        if (vm.balance() < p.price()) { vm.display("Insert " + (p.price() - vm.balance()) + " more"); return; }

        Optional<List<Coin>> change = vm.coinBox().changeFor(vm.balance() - p.price());
        if (change.isEmpty()) { vm.display("Exact change only — choose another item or cancel"); return; }

        vm.setState(new DispensingState());
        vm.inventory().take(slot);
        vm.coinBox().commitSale(change.get());        // inserted coins join the float, change leaves it
        vm.dispense(p, change.get());
        vm.resetBalance();
        vm.setState(new IdleState());
    }

    public void cancel(VendingMachine vm) { vm.refundInsertedCoins(); vm.setState(new IdleState()); }
}` },
        { kind: "code", caption: "Change-making that respects the coins actually available.", code: `public final class CoinBox {
    private final EnumMap<Coin, Integer> counts = new EnumMap<>(Coin.class);   // float + inserted this session

    /** Fewest coins for 'amount' using available stock, or empty if impossible. */
    public Optional<List<Coin>> changeFor(int amount) {
        List<Coin> desc = Arrays.stream(Coin.values()).sorted(Comparator.comparingInt(Coin::value).reversed()).toList();
        List<Coin> out = new ArrayList<>();
        return solve(amount, desc, 0, new EnumMap<>(counts), out) ? Optional.of(out) : Optional.empty();
    }

    private boolean solve(int amt, List<Coin> coins, int i, EnumMap<Coin, Integer> left, List<Coin> out) {
        if (amt == 0) return true;
        if (i == coins.size()) return false;
        Coin c = coins.get(i);
        int max = Math.min(amt / c.value(), left.getOrDefault(c, 0));
        for (int use = max; use >= 0; use--) {                    // try many of the big coin first
            for (int k = 0; k < use; k++) out.add(c);
            if (solve(amt - use * c.value(), coins, i + 1, left, out)) return true;
            for (int k = 0; k < use; k++) out.remove(out.size() - 1);
        }
        return false;
    }
}` },
        { kind: "trace", caption: "Coke costs ₹15; user inserts ₹20 note; the machine has two ₹2 coins and one ₹1 coin, no ₹5.", steps: [
          "Idle → insert ₹20 → HasMoney, balance 20.",
          "Select Coke: available, balance ≥ 15, change needed = 5.",
          "`changeFor(5)`: no ₹5 coins; try ₹2: two of them = 4, then ₹1: one = 5 → success, change = [2, 2, 1].",
          "Dispense Coke and the three coins; float updated; back to Idle.",
          "If the machine had only one ₹1 and no ₹2, `changeFor` returns empty → 'exact change only'; the user's ₹20 is still credited and they can cancel for a refund.",
        ] },
      ],
    },
    {
      heading: "Step 4: follow-ups and mistakes",
      blocks: [
        { kind: "prose", md: "- *Card payments* → a `PaymentMethod` strategy; card flow skips the coin box and goes Idle → (select) → AwaitingCard → Dispensing.\n- *Dispense failure* (item stuck) → refund the price and mark the slot faulty; this is why Dispensing is its own state.\n- *Concurrency* → a physical machine is single-user, but a networked one must serialise events per machine (one event loop or a lock).\n- *Observer* → low-stock and low-change alerts to the operator." },
        { kind: "callout", tone: "danger", title: "Common mistakes", md: "- Giving change greedily from an unlimited supply that doesn't exist.\n- Taking the product out of inventory before confirming change can be made.\n- Losing the user's balance when a selection fails.\n- A giant switch on a `state` string in every method." },
      ],
    },
  ],
  outcomes: {
    explain: ["The vending machine as a state machine", "Why change must be computed from real coin stock", "Ordering: check change before taking stock"],
    implement: ["Idle/HasMoney states with defaults", "Stock-aware change-making with backtracking"],
    gaps: ["Assuming infinite change", "Losing balance on failed selection"],
  },
  exercises: [
    { level: "Implement", prompt: "Add a Maintenance state: an admin key switches the machine into it; insert/select are rejected; restock and collectCash are allowed; leaving returns to Idle.", solution: "`final class MaintenanceState implements VmState { public void insert(VendingMachine vm, Coin c){ vm.reject(c); vm.display(\"Out of service\"); } public void restock(VendingMachine vm, String slot, int qty){ vm.inventory().add(slot, qty); } public void collect(VendingMachine vm){ vm.coinBox().collectAllAbove(vm.floatLevels()); } }`. Add `restock`/`collect` to the interface with defaults that throw, and `enterMaintenance()` allowed only from Idle (refund first if HasMoney)." },
    { level: "Debug", prompt: "Users sometimes get the product and no change, and the coin box shows negative ₹2 coins. Explain.", solution: "Change was computed greedily without checking stock (`amount / 2` coins assumed available) and committed regardless, driving counts negative; the hardware dispensed what it physically had. Compute change from actual counts (as `changeFor` does) and refuse the sale when it's impossible, before dispensing anything." },
    { level: "Understand", prompt: "Why compute change before removing the product from inventory?", solution: "If change is impossible, the sale must be refused with no side effects. Taking stock first would require rolling back inventory (and on real hardware the product may already have dropped). Validating all preconditions — availability, price, change — before any state change keeps the machine consistent." },
  ],
  interview: [
    { q: "Why use the State pattern for a vending machine?", a: "The same button means different things in different states: select with no money shows a prompt, with enough money dispenses, during maintenance is rejected. States encapsulate those rules and transitions, defaults reject illegal events, and adding a state like Maintenance or AwaitingCard is a new class.", bar: "Concrete examples of state-dependent behaviour." },
    { q: "How do you make change?", a: "From the actual coins in the machine: try to use as many large coins as stock allows, backtracking when the remainder can't be made. If no combination works, refuse the sale before dispensing and keep the customer's balance so they can choose again or cancel.", bar: "Stock-aware, refuse before side effects." },
    { q: "What happens on cancel?", a: "In HasMoney, cancel refunds exactly the coins inserted in this session (tracked separately from the float) and returns to Idle. In Idle it's a no-op.", bar: "Tracking session coins vs float." },
  ],
  references: [
    { title: "Change-making problem — Wikipedia", url: "https://en.wikipedia.org/wiki/Change-making_problem" },
  ],
};

export const LLD_CASE_STUDIES_3: DeepDive[] = [LIBRARY, TIC_TAC_TOE, ATM, VENDING_MACHINE];
