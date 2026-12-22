import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   HLD DATABASES (part 2) — Transactions, ACID, Isolation levels,
                            Concurrency control, Eventual consistency
   ════════════════════════════════════════════════════════════════════ */

const TRANSACTIONS: DeepDive = {
  id: "hld-transactions",
  title: "Database transactions: all or nothing, done right in Spring",
  minutes: 26,
  goal: "Use transactions to keep multi-step changes correct, keep them short, handle read-modify-write safely, and avoid the classic Spring @Transactional traps.",
  prereqs: ["SQL basics", "Spring Boot basics"],
  sections: [
    {
      heading: "Start here: what is a transaction?",
      blocks: [
        { kind: "prose", md: "A **transaction** groups several database changes so they either **all happen or none do**. Transferring ₹500 from Asha to Ravi is two updates: subtract from Asha, add to Ravi. If the server crashes between them, money vanishes, unless both run in one transaction.\n\n**Analogy.** Buying something at a shop counter: you hand over money *and* get the item, together. If the shopkeeper can't find the item, you get your money back. Nobody walks away with half a trade." },
        { kind: "code", caption: "The bare SQL", code: `BEGIN;
UPDATE accounts SET balance = balance - 500 WHERE id = 'asha' AND balance >= 500;
-- if 0 rows updated: ROLLBACK (insufficient funds)
UPDATE accounts SET balance = balance + 500 WHERE id = 'ravi';
INSERT INTO ledger(from_id, to_id, amount) VALUES ('asha', 'ravi', 500);
COMMIT;   -- all three become visible together, or none do` },
      ],
    },
    {
      heading: "Read-modify-write: the lost update",
      blocks: [
        { kind: "trace", caption: "Two requests buy the last ticket at the same time", steps: [
          "Request A: SELECT seats_left FROM shows WHERE id=1 → 1.",
          "Request B: SELECT seats_left FROM shows WHERE id=1 → 1.",
          "A: 1 > 0, so UPDATE shows SET seats_left = 0. Commit.",
          "B: 1 > 0, so UPDATE shows SET seats_left = 0. Commit.",
          "Two tickets sold for one seat. Being inside a transaction didn't help: under the default isolation level each request read a value that was valid at the time.",
        ] },
        { kind: "prose", md: "**Three standard fixes:**\n1. **Atomic conditional update**: `UPDATE shows SET seats_left = seats_left - 1 WHERE id = 1 AND seats_left > 0` and check rows affected. The database does the check and the write in one step. Simplest and fastest.\n2. **Pessimistic lock**: `SELECT ... FOR UPDATE` locks the row until commit, so B waits for A. Good when conflicts are frequent.\n3. **Optimistic lock**: a `version` column; `UPDATE ... SET version = version + 1 WHERE id = ? AND version = ?`. If 0 rows change, someone else won: retry or report a conflict. Good when conflicts are rare (JPA `@Version`)." },
      ],
    },
    {
      heading: "Spring @Transactional: what it really does",
      blocks: [
        { kind: "code", caption: "A correct service method", code: `@Service
public class TransferService {
    private final AccountRepository accounts;
    private final LedgerRepository ledger;

    @Transactional   // proxy opens a transaction before, commits after, rolls back on RuntimeException
    public void transfer(String from, String to, long amount) {
        int debited = accounts.debitIfEnough(from, amount);   // UPDATE ... WHERE balance >= :amount
        if (debited == 0) throw new InsufficientFundsException(from);
        accounts.credit(to, amount);
        ledger.save(new LedgerEntry(from, to, amount));
    }
}` },
        { kind: "callout", tone: "danger", title: "Trap 1: remote calls inside a transaction", md: "Calling a payment gateway or another service inside `@Transactional` keeps the DB connection and row locks held for the whole network call (maybe seconds, maybe a timeout). Under load the connection pool runs dry. Worse, if the commit fails after the gateway charged the card, you've charged without recording it. Do the remote call outside, and use an outbox or idempotency key to tie them together." },
        { kind: "callout", tone: "warn", title: "Trap 2: self-invocation skips the proxy", md: "`this.transfer(...)` called from another method in the same class bypasses the Spring proxy, so no transaction starts. Call it through another bean, or put the boundary on the outer public method." },
        { kind: "callout", tone: "warn", title: "Trap 3: checked exceptions don't roll back", md: "By default Spring rolls back only on unchecked exceptions (RuntimeException, Error). A checked `IOException` commits the half-done work unless you set `rollbackFor = Exception.class`." },
        { kind: "prose", md: "**Propagation** decides what happens when one transactional method calls another: `REQUIRED` (default) joins the existing transaction; `REQUIRES_NEW` suspends it and starts an independent one, useful for an audit log that must be saved even if the outer work rolls back. Use `readOnly = true` on query methods: it lets Hibernate skip dirty checking and can route to a replica." },
      ],
    },
  ],
  outcomes: {
    explain: ["Atomic commit and rollback", "The lost-update problem", "How Spring's transactional proxy works"],
    implement: ["Conditional updates, SELECT FOR UPDATE and @Version", "Keep remote calls out of transactions"],
    gaps: ["The formal guarantees are in 'ACID'", "Anomalies per isolation level are in 'Isolation levels'", "Cross-service transactions are in 'Distributed transactions' and 'Saga'"],
  },
  exercises: [
    { level: "Implement", prompt: "Write the repository query for `debitIfEnough(from, amount)` so overdrafts are impossible even with concurrent requests.", solution: "`@Modifying @Query(\"UPDATE Account a SET a.balance = a.balance - :amt WHERE a.id = :id AND a.balance >= :amt\") int debitIfEnough(...)`. The condition and the write happen atomically in one statement, and the returned row count (0 or 1) tells you whether it succeeded." },
    { level: "Debug", prompt: "Under load, an order endpoint starts failing with 'Connection is not available, request timed out after 30000ms'. The method is @Transactional and calls an inventory service over HTTP. Explain.", solution: "Each request holds a pooled DB connection for the whole transaction, including the slow HTTP call. When the inventory service slows down, connections stay checked out and the pool (say 10) is exhausted, so new requests time out waiting. Move the HTTP call outside the transaction and add timeouts." },
    { level: "Refactor", prompt: "A method saves an order and then sends a Kafka event inside the same @Transactional. Sometimes the event goes out but the order rolls back. Fix it.", solution: "Use the transactional outbox: insert the event into an outbox table in the same DB transaction as the order, and have a relay (poller or Debezium CDC) publish it after commit. Alternatively publish in an after-commit hook (`@TransactionalEventListener(phase = AFTER_COMMIT)`), accepting that a crash can lose the event; the outbox doesn't lose it." },
  ],
  interview: [
    { q: "Why is calling a payment gateway inside a DB transaction dangerous?", a: "It holds connections and locks for the network call's duration, exhausting the pool and blocking other writers. And it's not atomic with the commit: the charge can succeed while the commit fails (or the reverse). Call the gateway outside with an idempotency key, record intent and result in separate short transactions, and reconcile.", bar: "Mentions both resource holding and non-atomicity." },
    { q: "How does optimistic locking work with a version column?", a: "Each row has a version. You read it, and update with WHERE id = ? AND version = ?, setting version + 1. If someone updated in between, zero rows match; you detect the conflict and retry or tell the user. JPA does this with @Version and throws OptimisticLockException." },
    { q: "Optimistic or pessimistic locking: how do you choose?", a: "Optimistic when conflicts are rare and you'd rather not hold locks (user profile edits). Pessimistic (SELECT FOR UPDATE) when conflicts are frequent on hot rows (ticket inventory), where retries would waste work. For simple counters, an atomic conditional UPDATE beats both." },
  ],
  references: [
    { title: "Spring Framework docs: Declarative transaction management", url: "https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative.html" },
    { title: "PostgreSQL docs: Explicit locking", url: "https://www.postgresql.org/docs/current/explicit-locking.html" },
  ],
};

const ACID: DeepDive = {
  id: "hld-acid",
  title: "ACID: the four guarantees, and how databases actually deliver them",
  minutes: 20,
  goal: "Explain atomicity, consistency, isolation and durability in plain words, and connect each to the mechanism that provides it: undo logs, constraints, locks/MVCC and the write-ahead log.",
  prereqs: ["Database transactions"],
  sections: [
    {
      heading: "Start here: four promises",
      blocks: [
        { kind: "prose", md: "ACID is the set of promises a classic database makes about a transaction:\n\n- **Atomicity**: all or nothing. A crash halfway leaves no half-done work.\n- **Consistency**: the data moves from one valid state to another. Rules (constraints, foreign keys, your business invariants) hold before and after.\n- **Isolation**: concurrent transactions don't see each other's half-finished work, as if they ran one at a time (to a configurable degree).\n- **Durability**: once the database says COMMITTED, the data survives a crash or power cut.\n\n**Analogy: a bank's paper ledger.** Atomicity: a transfer is written as one entry or not at all. Consistency: totals must balance. Isolation: two clerks don't scribble on the same line at once. Durability: the ledger is in a fireproof safe." },
      ],
    },
    {
      heading: "How each one is implemented",
      blocks: [
        { kind: "prose", md: "| Property | Mechanism | In Postgres / MySQL |\n|---|---|---|\n| Atomicity | Undo information to roll back; commit is a single atomic record | Postgres keeps old row versions (MVCC); InnoDB has undo logs |\n| Consistency | Constraints checked at write or commit, plus correct application code | `NOT NULL`, `CHECK (balance >= 0)`, `UNIQUE`, foreign keys |\n| Isolation | Locks and/or multi-version concurrency control | MVCC snapshots, row locks, predicate locks for SERIALIZABLE |\n| Durability | **Write-ahead log (WAL)** flushed to disk (fsync) before reporting commit; replicas | Postgres WAL, InnoDB redo log, `synchronous_commit` |" },
        { kind: "trace", caption: "Durability: what happens on COMMIT", steps: [
          "Your UPDATE changes the row in an in-memory page (the buffer pool). The data file on disk is NOT updated yet.",
          "A WAL record describing the change is appended to the log buffer.",
          "On COMMIT, the WAL is flushed to disk with fsync. Only then does the client get 'COMMIT OK'.",
          "Later, a checkpoint writes the dirty pages to the data files in the background.",
          "Crash before the checkpoint? On restart the database replays the WAL from the last checkpoint and redoes committed changes. Nothing committed is lost.",
          "Appending to one log sequentially is far cheaper than writing random pages, which is why WAL makes commits fast and durable.",
        ] },
        { kind: "callout", tone: "warn", title: "Durability knobs that trade safety for speed", md: "`synchronous_commit = off` in Postgres or `innodb_flush_log_at_trx_commit = 2` in MySQL reply before the fsync: faster, but a crash can lose the last fraction of a second of commits. Fine for metrics, never for payments." },
      ],
    },
    {
      heading: "The 'C' is mostly your job",
      blocks: [
        { kind: "prose", md: "The database enforces only the rules you declare. \"A booking can't overlap another booking for the same room\" is consistency too, but the database won't know unless you tell it: an exclusion constraint in Postgres, a unique index on (room, slot), or careful locking in the application. Push invariants into constraints wherever possible; the database checks them under concurrency, which application `if` statements can't do reliably." },
        { kind: "code", caption: "Let the database guard the invariants", code: `ALTER TABLE accounts ADD CONSTRAINT balance_non_negative CHECK (balance >= 0);

-- No double-booking of a room (Postgres exclusion constraint on time ranges)
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE bookings ADD CONSTRAINT no_overlap
  EXCLUDE USING gist (room_id WITH =, tstzrange(start_at, end_at) WITH &&);` },
        { kind: "callout", tone: "info", title: "ACID vs BASE", md: "Many distributed NoSQL systems describe themselves as **BASE**: Basically Available, Soft state, Eventually consistent. They favour availability and partition tolerance and let replicas converge later. Not opposites in every detail, but a useful contrast for interviews." },
      ],
    },
  ],
  outcomes: {
    explain: ["Each ACID letter in one sentence", "How the WAL provides durability", "Why consistency depends on declared constraints"],
    implement: ["CHECK, UNIQUE and exclusion constraints for invariants"],
    gaps: ["Isolation details are in 'Isolation levels'", "Distributed durability is in 'Replication'"],
  },
  exercises: [
    { level: "Understand", prompt: "Which ACID property is violated in each case? (a) a crash leaves money debited but not credited; (b) a committed order disappears after a power cut; (c) a report shows half of another transaction's updates.", solution: "(a) Atomicity: part of the transaction persisted. (b) Durability: a committed change was lost. (c) Isolation: an in-progress (or partially visible) transaction leaked into another's view." },
    { level: "Implement", prompt: "Enforce 'each user can have at most one ACTIVE subscription' in the database itself.", solution: "A partial unique index: `CREATE UNIQUE INDEX one_active_sub ON subscriptions (user_id) WHERE status = 'ACTIVE';`. Concurrent inserts of a second active row fail with a unique violation, which no application-level check can guarantee under concurrency." },
    { level: "Design", prompt: "Your metrics service writes 50k rows/second and can tolerate losing the last second of data on a crash. Which durability setting would you consider and why?", solution: "Turn off synchronous commit for that workload (per session or per transaction in Postgres) so commits don't wait for fsync; the WAL is still written and flushed every few hundred milliseconds. Throughput rises sharply; the risk is losing a small window of recent writes, which this use case accepts." },
  ],
  interview: [
    { q: "Which ACID property does a write-ahead log provide?", a: "Mainly durability, and it supports atomicity: changes are logged and flushed before commit is acknowledged, so after a crash the database redoes committed work and discards uncommitted work. It also enables replication by shipping the log.", bar: "Explains fsync before ack and replay on restart." },
    { q: "Can a NoSQL store be ACID?", a: "Yes, some are: MongoDB (multi-document transactions), DynamoDB transactions, FoundationDB, Spanner and CockroachDB. Many others give atomicity only per key or document and eventual consistency across replicas. Always ask: atomic over what scope, and isolated how?" },
    { q: "What does 'consistency' mean in ACID vs in CAP?", a: "In ACID it means invariants and constraints hold after each transaction. In CAP it means linearizability: every read sees the latest write across replicas. Same word, different concepts; interviewers like candidates who separate them." },
  ],
  references: [
    { title: "PostgreSQL docs: Write-Ahead Logging", url: "https://www.postgresql.org/docs/current/wal-intro.html" },
    { title: "PostgreSQL docs: Constraints", url: "https://www.postgresql.org/docs/current/ddl-constraints.html" },
  ],
};

const ISOLATION: DeepDive = {
  id: "hld-isolation",
  title: "Isolation levels: the anomalies each one allows",
  minutes: 30,
  goal: "Name the five classic anomalies with a concrete example each, know which isolation level prevents which, know the Postgres and MySQL defaults, and fix write skew.",
  prereqs: ["Database transactions", "ACID"],
  sections: [
    {
      heading: "Start here: why not always run transactions one at a time?",
      blocks: [
        { kind: "prose", md: "Perfect isolation (**serializable**) means the result is the same as if transactions ran one after another. That's safe but costs throughput: more waiting, more aborts. So databases offer weaker **isolation levels** that let some odd interleavings (**anomalies**) through in exchange for speed.\n\n**Analogy.** A shared Google Doc. Read uncommitted is seeing someone's typing letter by letter, typos included. Read committed is seeing only paragraphs they've finished. Repeatable read is working on a frozen copy taken when you opened it. Serializable is one person editing at a time." },
      ],
    },
    {
      heading: "The anomalies, each with an example",
      blocks: [
        { kind: "prose", md: "- **Dirty read**: you read data another transaction wrote but hasn't committed; it then rolls back, and you acted on data that never existed.\n- **Non-repeatable read**: you read a row twice in one transaction and get different values because someone committed in between.\n- **Phantom read**: you run the same range query twice (`WHERE amount > 1000`) and new rows appear.\n- **Lost update**: two transactions read-modify-write the same row; one overwrites the other (the ticket example).\n- **Write skew**: two transactions read the same data, each makes a decision, and each writes a *different* row; individually fine, together they break a rule." },
        { kind: "trace", caption: "Write skew: the on-call doctors", steps: [
          "Rule: at least one doctor must be on call. Currently Alice and Bob both are.",
          "T1 (Alice): SELECT count(*) FROM doctors WHERE on_call → 2. OK to leave.",
          "T2 (Bob): SELECT count(*) FROM doctors WHERE on_call → 2. OK to leave.",
          "T1: UPDATE doctors SET on_call = false WHERE name = 'Alice'. Commit.",
          "T2: UPDATE doctors SET on_call = false WHERE name = 'Bob'. Commit.",
          "Nobody is on call. No row was written twice, so row locks and repeatable read don't catch it.",
          "Fixes: SERIALIZABLE isolation (one transaction aborts), or SELECT ... FOR UPDATE on the rows the decision depends on, or a materialised constraint row both must update.",
        ] },
      ],
    },
    {
      heading: "Levels vs anomalies",
      blocks: [
        { kind: "prose", md: "| Level | Dirty read | Non-repeatable | Phantom | Lost update | Write skew |\n|---|---|---|---|---|---|\n| Read uncommitted | possible | possible | possible | possible | possible |\n| **Read committed** (Postgres, Oracle, SQL Server default) | no | possible | possible | possible | possible |\n| **Repeatable read** (MySQL InnoDB default) | no | no | Postgres: no; InnoDB: mostly no | Postgres: no (aborts); InnoDB: possible for plain reads | possible |\n| Serializable | no | no | no | no | no |\n\nThe exact behaviour varies by engine. Postgres's repeatable read is really **snapshot isolation**: the whole transaction sees one snapshot and aborts on concurrent update of the same row. Its SERIALIZABLE is **SSI** (serializable snapshot isolation), which detects dangerous patterns and aborts one transaction with a serialization failure that you must **retry**." },
        { kind: "code", caption: "Running at SERIALIZABLE with retries in Spring", code: `@Retryable(retryFor = CannotSerializeTransactionException.class, maxAttempts = 3,
           backoff = @Backoff(delay = 20, multiplier = 2))
@Transactional(isolation = Isolation.SERIALIZABLE)
public void goOffCall(String doctor) {
    long onCall = doctors.countByOnCallTrue();
    if (onCall < 2) throw new IllegalStateException("Someone must stay on call");
    doctors.setOnCall(doctor, false);
}
// The retry must wrap the whole transaction (retry proxy outside the transaction proxy).` },
      ],
    },
    {
      heading: "MVCC: why readers don't block writers",
      blocks: [
        { kind: "prose", md: "Postgres, MySQL InnoDB and Oracle use **Multi-Version Concurrency Control**. An update doesn't overwrite a row in place; it creates a new version tagged with the writing transaction's id. Each transaction reads the versions that were committed as of its snapshot.\n\n- Readers never wait for writers, and writers never wait for readers.\n- Writers still lock rows against other *writers* of the same row.\n- Old versions pile up and must be cleaned (Postgres `VACUUM`, InnoDB purge). Long-running transactions stop cleanup and cause table bloat, one more reason to keep transactions short." },
      ],
    },
  ],
  outcomes: {
    explain: ["The five anomalies with examples", "Which level prevents which", "MVCC snapshots and why long transactions cause bloat"],
    implement: ["SERIALIZABLE with retries", "SELECT FOR UPDATE to prevent write skew"],
    gaps: ["Lock types and optimistic/pessimistic strategies are in 'Concurrency control'"],
  },
  exercises: [
    { level: "Understand", prompt: "At Read Committed, a report runs `SELECT SUM(balance)` then `SELECT COUNT(*)` from accounts while transfers are committing. What can go wrong?", solution: "Each statement sees a fresh snapshot, so the two queries can reflect different moments (non-repeatable read/phantoms) and the report is internally inconsistent. Run the report in one REPEATABLE READ (snapshot) transaction so both statements see the same snapshot." },
    { level: "Design", prompt: "A meeting-room booking app checks 'no overlapping booking exists' then inserts. Which anomaly can cause double-booking and give two fixes.", solution: "Write skew / phantom: both transactions see no overlap and each inserts a different row. Fix with an exclusion constraint on (room, time range), or SERIALIZABLE isolation with retries, or lock the room row (SELECT ... FOR UPDATE on rooms) before checking." },
    { level: "Debug", prompt: "After switching a service to SERIALIZABLE, about 2% of requests fail with 'could not serialize access due to read/write dependencies'. Is the database broken?", solution: "No, that's how SSI works: it aborts one of two conflicting transactions to preserve correctness. The application must retry the whole transaction (with small backoff). If the failure rate is high, reduce contention: smaller transactions, better indexes so fewer rows are read, or targeted row locks instead." },
  ],
  interview: [
    { q: "Give a write-skew example and how to prevent it.", a: "On-call doctors: two transactions each see two doctors on call, each takes a different doctor off call, leaving none. Prevent with SERIALIZABLE (SSI aborts one), with SELECT ... FOR UPDATE on the rows read, or by materialising the conflict into one row both must update.", bar: "Explains why row-level locking on written rows doesn't catch it." },
    { q: "Why might SERIALIZABLE transactions fail and need retries?", a: "Serializable implementations (SSI in Postgres, strict 2PL elsewhere) abort or deadlock-break transactions whose interleaving could not happen in a serial order. The client gets a serialization error and must rerun the transaction from the start." },
    { q: "What are the default isolation levels of Postgres and MySQL?", a: "Postgres: Read Committed. MySQL InnoDB: Repeatable Read, with next-key locks for locking reads. Oracle and SQL Server default to Read Committed. Know your default before reasoning about anomalies." },
  ],
  references: [
    { title: "PostgreSQL docs: Transaction isolation", url: "https://www.postgresql.org/docs/current/transaction-iso.html" },
    { title: "Jepsen: Consistency models", url: "https://jepsen.io/consistency", note: "Map of isolation and consistency guarantees" },
  ],
};

const CONCURRENCY: DeepDive = {
  id: "hld-concurrency-control",
  title: "Concurrency control: locks, optimistic versions and deadlocks in the database",
  minutes: 26,
  goal: "Choose between atomic updates, pessimistic row locks and optimistic versioning for hot rows; understand shared/exclusive locks, SKIP LOCKED queues and database deadlocks.",
  prereqs: ["Database transactions", "Isolation levels"],
  sections: [
    {
      heading: "Start here: many writers, one row",
      blocks: [
        { kind: "prose", md: "Whenever two requests may change the same data at the same time, you need a rule for who goes first. **Concurrency control** is that rule. There are two broad attitudes:\n\n- **Pessimistic**: assume conflicts happen; lock first, then work. Others wait.\n- **Optimistic**: assume conflicts are rare; work freely, then check at write time whether someone else changed it, and retry if so.\n\n**Analogy.** Pessimistic is locking the bathroom door. Optimistic is a shared whiteboard where you write your name and version number, and if someone changed it while you were drafting, you redo your part." },
      ],
    },
    {
      heading: "The toolbox",
      blocks: [
        { kind: "code", caption: "Four ways to handle a hot inventory row", code: `-- 1) Atomic conditional update: no explicit lock held across statements
UPDATE inventory SET qty = qty - 1 WHERE sku = 'X1' AND qty > 0;   -- check rowcount

-- 2) Pessimistic: lock the row, decide, write
BEGIN;
SELECT qty FROM inventory WHERE sku = 'X1' FOR UPDATE;   -- others block here
-- business logic...
UPDATE inventory SET qty = qty - 1 WHERE sku = 'X1';
COMMIT;

-- 3) Optimistic: version check
UPDATE inventory SET qty = :newQty, version = version + 1
WHERE sku = 'X1' AND version = :readVersion;              -- 0 rows -> conflict, retry

-- 4) Fail fast instead of waiting
SELECT * FROM inventory WHERE sku = 'X1' FOR UPDATE NOWAIT;` },
        { kind: "prose", md: "**Lock modes.** A **shared** lock (`FOR SHARE`) lets many readers hold it but blocks writers; an **exclusive** lock (`FOR UPDATE`) blocks other lockers. Under MVCC, plain SELECTs take no row locks at all.\n\n**Lock scope.** Row locks are the norm. **Gap / next-key locks** (MySQL InnoDB at Repeatable Read) also lock the space between index entries, preventing phantom inserts, and are a common surprise source of lock waits. Table locks come from DDL such as `ALTER TABLE`." },
        { kind: "code", caption: "A job queue in Postgres with SKIP LOCKED", code: `-- Many workers can grab different jobs at once without blocking each other.
WITH next AS (
  SELECT id FROM jobs
  WHERE status = 'READY' AND run_at <= now()
  ORDER BY run_at
  LIMIT 10
  FOR UPDATE SKIP LOCKED
)
UPDATE jobs SET status = 'RUNNING', locked_at = now()
FROM next WHERE jobs.id = next.id
RETURNING jobs.*;` },
      ],
    },
    {
      heading: "Deadlocks in the database",
      blocks: [
        { kind: "trace", caption: "Two transfers in opposite directions", steps: [
          "T1 transfers A → B: locks row A.",
          "T2 transfers B → A: locks row B.",
          "T1 now wants B: waits for T2.",
          "T2 now wants A: waits for T1. Cycle.",
          "The database's deadlock detector (Postgres checks after deadlock_timeout, 1 s by default) aborts one transaction with a deadlock error. The app must retry it.",
          "Prevention: always lock rows in a consistent order, e.g. by account id: lock min(A,B) first, then max(A,B).",
        ] },
        { kind: "callout", tone: "warn", title: "Lock waits are latency", md: "Even without deadlocks, a hot row (a global counter, a popular product, a celebrity's like count) serialises every writer. If p99 latency spikes under load, check lock waits (`pg_locks`, `pg_stat_activity` wait_event). Fixes: shorter transactions, sharded counters (N rows summed on read), or buffering increments in Redis." },
      ],
    },
    {
      heading: "Choosing",
      blocks: [
        { kind: "prose", md: "| Situation | Choose |\n|---|---|\n| Simple counter or stock decrement | Atomic conditional UPDATE |\n| Complex logic on a row, conflicts frequent | `SELECT ... FOR UPDATE` in a short transaction |\n| User edits a form for minutes, conflicts rare | Optimistic `@Version`, show 'someone else changed this' |\n| Worker queue on a table | `FOR UPDATE SKIP LOCKED` |\n| Invariant across rows | Constraint, or SERIALIZABLE with retry |\n| Many app instances coordinating non-DB work | Distributed lock with a fencing token (see 'Distributed locking') |" },
      ],
    },
  ],
  outcomes: {
    explain: ["Pessimistic vs optimistic control", "Shared, exclusive and gap locks", "How database deadlocks are detected"],
    implement: ["SKIP LOCKED job queues", "Ordered locking to prevent deadlocks", "Optimistic version checks"],
    gaps: ["Locks across services or machines are in 'Distributed locking'"],
  },
  exercises: [
    { level: "Implement", prompt: "Write the transfer logic so two opposite transfers between the same accounts can never deadlock.", solution: "Sort the two account ids and lock them in that order: `SELECT ... FROM accounts WHERE id IN (:a, :b) ORDER BY id FOR UPDATE`, then apply the debit and credit. Both transactions request locks in the same order, so a cycle can't form." },
    { level: "Optimize", prompt: "A 'likes' counter on a viral post is updated 5,000 times/second and lock waits explode. Redesign it.", solution: "Shard the counter: N rows (post_id, shard 0..N-1); each like increments a random shard, and reads sum the shards. Or increment in Redis (INCR) and flush the total to the DB periodically. Both remove the single hot row." },
    { level: "Design", prompt: "Build a reliable email-sending queue on Postgres for 20 worker pods without Kafka.", solution: "A jobs table with status, run_at, attempts. Workers claim batches with `FOR UPDATE SKIP LOCKED`, mark them RUNNING with locked_at, send, then mark DONE. A sweeper resets RUNNING jobs whose locked_at is too old (crashed worker). Make sends idempotent by job id, because a retry may resend." },
  ],
  interview: [
    { q: "How would you prevent overselling the last item under high concurrency?", a: "Use a single atomic statement: UPDATE stock SET qty = qty - 1 WHERE sku = ? AND qty > 0, and treat 0 rows as sold out. For flash sales, front it with a Redis counter or queue to absorb the spike, then confirm in the DB.", bar: "Avoids read-then-write without a lock." },
    { q: "What does SKIP LOCKED do and when is it useful?", a: "It makes a locking SELECT skip rows already locked by other transactions instead of waiting. It turns a table into a work queue where many workers grab different rows concurrently." },
    { q: "How does a database handle deadlocks?", a: "It builds a wait-for graph and, on finding a cycle, aborts one transaction (the victim) with an error. Applications should retry deadlock errors and prevent them by locking in a consistent order and keeping transactions short." },
  ],
  references: [
    { title: "PostgreSQL docs: Explicit locking (row locks, deadlocks)", url: "https://www.postgresql.org/docs/current/explicit-locking.html" },
    { title: "PostgreSQL docs: SELECT ... FOR UPDATE / SKIP LOCKED", url: "https://www.postgresql.org/docs/current/sql-select.html" },
  ],
};

const EVENTUAL: DeepDive = {
  id: "hld-eventual-consistency",
  title: "Eventual consistency: living with stale reads, safely",
  minutes: 24,
  goal: "Explain what eventual consistency guarantees and what it doesn't, spot where it appears in a design (replicas, caches, search indexes, events), and apply read-your-writes, monotonic reads and idempotent consumers to hide it from users.",
  prereqs: ["Replication", "ACID"],
  sections: [
    {
      heading: "Start here: what does 'eventually' mean?",
      blocks: [
        { kind: "prose", md: "**Eventual consistency** promises only this: if writes stop, all copies of the data will *eventually* agree. It doesn't say when, and in the meantime different readers may see different (older) values.\n\n**Analogy.** You change your profile photo. Your friend in another city sees the old photo for a few seconds because their request hit a server that hasn't received the update yet. Annoying for a photo, unacceptable for a bank balance.\n\nIt appears whenever data is copied asynchronously: **read replicas**, **caches**, **search indexes** fed by CDC, **CQRS read models**, **multi-region** setups and anything driven by **events**." },
      ],
    },
    {
      heading: "The user-visible problems, and the fixes",
      blocks: [
        { kind: "trace", caption: "Read-your-writes failure", steps: [
          "User edits their bio. The write goes to the primary.",
          "The page reloads and the read goes to a replica that's 300 ms behind.",
          "The user sees the old bio and thinks the save failed, so they edit again.",
          "Fix A: route that user's reads to the primary for a few seconds after they write (a 'recently wrote' flag in the session).",
          "Fix B: store the write's log position (LSN) in the session and read only from a replica that has caught up to it.",
          "Fix C: update the UI optimistically from the write response instead of re-reading.",
        ] },
        { kind: "prose", md: "**Session guarantees** that make eventual consistency tolerable:\n- **Read-your-writes**: you always see your own updates.\n- **Monotonic reads**: you never see data go back in time (pin a user to one replica, or track the last version seen).\n- **Consistent prefix**: you see events in the order they happened (a reply never before its question); keep related events in one partition.\n- **Causal consistency**: if B depends on A, everyone who sees B also sees A." },
      ],
    },
    {
      heading: "Designing with it in the backend",
      blocks: [
        { kind: "prose", md: "- **Decide per feature.** Balances, inventory, bookings and uniqueness need strong consistency (a single primary or consensus). Feeds, like counts, recommendations, search results and analytics are fine eventually.\n- **Idempotent consumers.** Event delivery is usually at-least-once, so the same event can arrive twice. Store processed event ids or use upserts.\n- **Conflict resolution** when two replicas accept writes (multi-leader, Dynamo-style): last-writer-wins (simple, loses data), version vectors to detect conflicts, or CRDTs that merge automatically (counters, sets).\n- **Reconciliation jobs.** For money-adjacent flows, run periodic jobs that compare sources and fix drift.\n- **Show it honestly in the UI**: \"Processing…\" states, pending badges, \"updated a few seconds ago\"." },
        { kind: "callout", tone: "info", title: "Quorums in Dynamo-style stores", md: "Cassandra and DynamoDB-like systems let you tune per request: with N replicas, write to W and read from R. If R + W > N (e.g. N=3, W=2, R=2), every read overlaps the latest write and sees it (ignoring edge cases like sloppy quorums). Lower R or W gets you speed and availability at the cost of staleness." },
      ],
    },
  ],
  outcomes: {
    explain: ["What eventual consistency does and doesn't promise", "Session guarantees: read-your-writes, monotonic reads", "R + W > N quorums"],
    implement: ["Primary routing after writes", "Idempotent event consumers"],
    gaps: ["Formal models are in 'Consistency models' and CAP/PACELC", "Conflict-free replicated data types deserve their own study"],
  },
  exercises: [
    { level: "Design", prompt: "After posting a comment, users sometimes don't see it on reload. Reads go to replicas. Give two fixes with trade-offs.", solution: "(1) Route the author's reads to the primary for N seconds after a write: simple, small extra primary load. (2) Return the created comment in the POST response and insert it client-side: no extra load, but other devices of the same user may still lag. Option 3: replica selection by LSN, more precise but more complex." },
    { level: "Understand", prompt: "With N=3 replicas, which (R, W) settings guarantee reads see the latest acknowledged write? Which favour write availability?", solution: "Any with R + W > 3: (2,2), (1,3), (3,1). (1,3) makes writes wait for all replicas (one node down blocks writes); (3,1) makes writes very available but reads need all three. (2,2) balances, tolerating one node down for both. (1,1) is fastest but can return stale data." },
    { level: "Implement", prompt: "An 'OrderPaid' event can be delivered twice. Make the loyalty-points consumer safe.", solution: "In one DB transaction: `INSERT INTO processed_events(event_id) VALUES (?) ON CONFLICT DO NOTHING`; if it inserted a row, add the points; otherwise skip. The unique key on event_id makes duplicates no-ops even with concurrent consumers." },
  ],
  interview: [
    { q: "Where is eventual consistency acceptable, and where not?", a: "Acceptable: social feeds, like and view counts, search indexes, recommendations, analytics, profile pictures. Not acceptable: account balances, inventory at checkout, seat booking, unique usernames, anything where a stale read causes an irreversible wrong action. Many systems mix both.", bar: "Gives concrete examples on both sides." },
    { q: "How do you provide read-your-writes on top of async replicas?", a: "Send a user's reads to the primary for a short window after they write, or track the write's replication position and only use replicas that have reached it, or serve the just-written data from the write response or cache." },
    { q: "What is a CRDT?", a: "A conflict-free replicated data type: a data structure (counter, set, register, text) designed so replicas can be updated independently and merged in any order to the same result. Used in collaborative editors and multi-region counters." },
  ],
  references: [
    { title: "Werner Vogels: Eventually Consistent (Revisited)", url: "https://www.allthingsdistributed.com/2008/12/eventually_consistent.html" },
    { title: "Jepsen: Consistency models", url: "https://jepsen.io/consistency" },
  ],
};

export const HLD_DB_DIVES_2: DeepDive[] = [TRANSACTIONS, ACID, ISOLATION, CONCURRENCY, EVENTUAL];
