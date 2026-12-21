import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   LLD CASE STUDIES (part 4) — Food Delivery, Ride Booking,
                               Notification Service, Payment Processing
   ════════════════════════════════════════════════════════════════════ */

const FOOD_DELIVERY: DeepDive = {
  id: "lld-food-delivery",
  title: "Case study: Food Delivery (Swiggy/Zomato), worked end to end",
  minutes: 34,
  goal: "Model the order lifecycle across three parties (customer, restaurant, delivery partner), assign partners with a strategy, and keep status changes legal and race-free.",
  prereqs: ["State, Strategy and Observer chapters", "BookMyShow case study (conditional updates)"],
  sections: [
    {
      heading: "Step 1: clarify requirements",
      blocks: [
        { kind: "prose", md: "- *Scope?* → Browse restaurants and menus, cart, place and pay for an order, restaurant accepts and prepares, a delivery partner is assigned, picks up and delivers, live status for the customer.\n- *One restaurant per order?* → Yes (multi-restaurant carts are a follow-up).\n- *Cancellation?* → Free before the restaurant accepts; after that, partial or no refund depending on state.\n- *Partner assignment?* → Automatic: nearest available partner who accepts within 30 s; otherwise the next one.\n- *Out of scope*: search ranking, ETA machine learning, the map provider, payouts." },
        { kind: "callout", tone: "info", title: "What's really being tested", md: "A **multi-actor state machine** (who is allowed to move the order to which state), **assignment as a pluggable strategy**, and **concurrency**: two partners accepting the same order, or the customer cancelling while the restaurant accepts." },
      ],
    },
    {
      heading: "Step 2: entities and class diagram",
      blocks: [
        { kind: "prose", md: "- **Restaurant**, **MenuItem** (price, availability), **Customer**, **DeliveryPartner** (location, status: OFFLINE/AVAILABLE/BUSY).\n- **Cart** — one restaurant, line items; becomes an Order at checkout (prices are **copied** into the order so later menu changes don't alter it).\n- **Order** — items, totals, address, status, partner, timestamps per status.\n- **OrderStatus** — PLACED → ACCEPTED → PREPARING → READY → PICKED_UP → DELIVERED, plus CANCELLED / REJECTED.\n- **AssignmentStrategy** — picks candidate partners.\n- **OrderService** — the facade that validates transitions and publishes events." },
        {
          kind: "diagram",
          caption: "Order is the aggregate; assignment and notifications are pluggable.",
          height: 400,
          uml: {
            classes: [
              { name: "OrderService", stereotype: "Facade", members: ["+place(cart, payment)", "+transition(orderId, actor, to)", "+cancel(orderId)"] },
              { name: "Order", members: ["-items (price snapshot)", "-status: OrderStatus", "-partnerId", "-version"] },
              { name: "OrderStatus", stereotype: "enum", members: ["PLACED, ACCEPTED, PREPARING", "READY, PICKED_UP, DELIVERED", "CANCELLED, REJECTED"] },
              { name: "AssignmentStrategy", stereotype: "interface", members: ["+candidates(order): List<Partner>"] },
              { name: "NearestAvailable", members: ["+candidates(...)"] },
              { name: "OrderEventListener", stereotype: "interface", members: ["+on(OrderStatusChanged)"] },
            ],
            relations: [
              ["OrderService", "Order", "manages"],
              ["Order", "OrderStatus", "has-a"],
              ["OrderService", "AssignmentStrategy", "uses"],
              ["NearestAvailable", "AssignmentStrategy", "implements"],
              ["OrderService", "OrderEventListener", "publishes to"],
            ],
          },
        },
      ],
    },
    {
      heading: "Step 3: the order state machine with actor rules",
      blocks: [
        { kind: "prose", md: "Each transition is allowed only from certain states **and** only for a certain actor. Encode this as data so it's visible in one place and testable." },
        { kind: "code", caption: "Transition table: (from, to) → who may do it.", code: `public enum Actor { CUSTOMER, RESTAURANT, PARTNER, SYSTEM }

public enum OrderStatus {
    PLACED, ACCEPTED, PREPARING, READY, PICKED_UP, DELIVERED, CANCELLED, REJECTED;

    private static final Map<OrderStatus, Map<OrderStatus, Set<Actor>>> RULES = Map.of(
        PLACED,    Map.of(ACCEPTED, Set.of(Actor.RESTAURANT), REJECTED, Set.of(Actor.RESTAURANT),
                          CANCELLED, Set.of(Actor.CUSTOMER, Actor.SYSTEM)),
        ACCEPTED,  Map.of(PREPARING, Set.of(Actor.RESTAURANT), CANCELLED, Set.of(Actor.SYSTEM)),
        PREPARING, Map.of(READY, Set.of(Actor.RESTAURANT)),
        READY,     Map.of(PICKED_UP, Set.of(Actor.PARTNER)),
        PICKED_UP, Map.of(DELIVERED, Set.of(Actor.PARTNER))
    );

    public void check(OrderStatus to, Actor actor) {
        Set<Actor> allowed = RULES.getOrDefault(this, Map.of()).get(to);
        if (allowed == null || !allowed.contains(actor))
            throw new IllegalTransitionException(this + " -> " + to + " by " + actor);
    }
}` },
        { kind: "code", caption: "Applying a transition atomically (optimistic locking) and publishing an event.", code: `@Transactional
public Order transition(UUID orderId, Actor actor, OrderStatus to) {
    Order o = orders.findById(orderId).orElseThrow();
    o.status().check(to, actor);
    o.moveTo(to, clock.instant());             // records a timestamp per status
    orders.save(o);                            // @Version: concurrent change -> OptimisticLockException
    events.publish(new OrderStatusChanged(o.id(), to));   // delivered AFTER_COMMIT to listeners
    return o;
}` },
        { kind: "trace", caption: "The customer cancels at the same moment the restaurant accepts.", steps: [
          "Both requests load the order at version 7, status PLACED.",
          "Restaurant: PLACED → ACCEPTED is legal for RESTAURANT; saves with `WHERE version = 7` → succeeds, version 8.",
          "Customer: PLACED → CANCELLED is legal for CUSTOMER; saves with `WHERE version = 7` → 0 rows → `OptimisticLockException`.",
          "The service retries the customer's request once: reloads (ACCEPTED, v8), and now ACCEPTED → CANCELLED is only allowed for SYSTEM, so the customer gets 'restaurant has already accepted; cancellation fee applies' and a support flow instead.",
          "Without the version check, the second write would silently overwrite the first and the restaurant would cook a cancelled order.",
        ] },
      ],
    },
    {
      heading: "Step 4: assigning a delivery partner",
      blocks: [
        { kind: "prose", md: "When the restaurant accepts, the system looks for a partner. The **strategy** returns a ranked list of candidates (nearest available, or 'batching-aware' that prefers a partner already picking up nearby). The **offer loop** offers the order to one candidate at a time with a 30-second timeout.\n\nThe race: two partners both tap Accept (one on a stale offer). The claim must be atomic — whoever flips the order's partner from null wins." },
        { kind: "code", caption: "Strategy + atomic claim.", code: `public interface AssignmentStrategy { List<DeliveryPartner> candidates(Order o); }

public final class NearestAvailable implements AssignmentStrategy {
    private final PartnerLocator locator;     // geo index (geohash / Redis GEO) of AVAILABLE partners
    public List<DeliveryPartner> candidates(Order o) {
        return locator.nearby(o.restaurantLocation(), 3_000 /* metres */, 10);
    }
}

@Transactional
public boolean claim(UUID orderId, String partnerId) {
    int n = jdbc.update("""
        UPDATE orders SET partner_id = ? WHERE id = ? AND partner_id IS NULL
           AND status IN ('ACCEPTED','PREPARING','READY')""", partnerId, orderId);
    if (n == 0) return false;                                       // someone else won
    jdbc.update("UPDATE partner SET status = 'BUSY' WHERE id = ? AND status = 'AVAILABLE'", partnerId);
    return true;
}` },
      ],
    },
    {
      heading: "Step 5: notifications, follow-ups and mistakes",
      blocks: [
        { kind: "prose", md: "**Observer**: every `OrderStatusChanged` event fans out to listeners — customer push notification, restaurant dashboard, analytics, ETA recalculation — without OrderService knowing them. Live tracking of the partner's location is a separate high-frequency stream (WebSocket fed by location pings), not order-status events.\n\n**Follow-ups:**\n- *Pricing* (delivery fee, surge, coupons) → `PricingStrategy` chain, totals frozen at checkout.\n- *Restaurant doesn't respond in 5 min* → scheduled timeout transitions PLACED → CANCELLED by SYSTEM with a full refund.\n- *Partner cancels after pickup* → support flow; the state machine has no automatic path, deliberately.\n- *Multi-restaurant orders* → a parent order with child orders per restaurant, each with its own state machine." },
        { kind: "callout", tone: "danger", title: "Common mistakes", md: "- Referencing live menu prices from the order (prices change after ordering).\n- Status as a free-form string any service can overwrite.\n- No actor checks: a customer marking their own order DELIVERED.\n- Assigning partners without an atomic claim.\n- One giant `OrderService` that also computes ETAs, sends SMS and pays partners." },
      ],
    },
  ],
  outcomes: {
    explain: ["The order lifecycle with actor-specific transitions", "Optimistic locking for concurrent status changes", "Assignment as strategy plus an atomic claim"],
    implement: ["A data-driven transition table", "A race-safe partner claim"],
    gaps: ["Live prices in orders", "Unchecked status updates", "Non-atomic assignment"],
  },
  exercises: [
    { level: "Implement", prompt: "Implement the restaurant-timeout rule: if an order is still PLACED after 5 minutes, cancel it with a full refund.", solution: "A scheduled job every minute: `SELECT id FROM orders WHERE status='PLACED' AND placed_at < now() - interval '5 minutes'`; for each, call `transition(id, Actor.SYSTEM, CANCELLED)` (legal from PLACED for SYSTEM) and publish `RefundRequested`. Optimistic locking makes it safe if the restaurant accepts at the same moment — one of them wins, the other reloads and re-evaluates." },
    { level: "Design", prompt: "Add 'batching': a partner can carry two orders from the same restaurant. What changes?", solution: "A new `AssignmentStrategy` that first looks for partners already assigned to an order from the same restaurant whose READY time is within a few minutes and who have capacity; partner gets `capacity` and `activeOrders` instead of a single BUSY flag; `claim` checks `active_orders < capacity` atomically. The order state machine doesn't change." },
    { level: "Debug", prompt: "Some orders show status DELIVERED but the delivery partner never picked them up. Where's the bug likely to be?", solution: "Status updates aren't validated against the transition table or actor — e.g. an endpoint that sets status directly (`order.setStatus(req.status())`), or a retried event applied out of order. Route all changes through `transition()` with `check(to, actor)`, and make event consumers ignore stale or out-of-order transitions using the version." },
  ],
  interview: [
    { q: "How do you model the order lifecycle?", a: "As a state machine with a transition table that also records which actor may perform each transition: restaurant accepts and marks ready, partner picks up and delivers, customer can cancel only before acceptance, system handles timeouts. All changes go through one method that validates and uses optimistic locking, then publishes an event.", bar: "Actor-aware transitions plus concurrency control." },
    { q: "How do you assign a delivery partner?", a: "An AssignmentStrategy ranks nearby available partners from a geo index; the order is offered one at a time with a timeout. Acceptance is an atomic conditional update that sets partner_id only if it's still null, so two partners can't both get it. Strategies can add batching or fairness without changing the order flow.", bar: "Strategy + atomic claim + offer timeout." },
    { q: "Why copy prices into the order?", a: "An order is a historical record and a contract: if the restaurant changes a price or a coupon expires after checkout, the customer must still pay what they agreed. So line items store the price, taxes and discounts at order time.", bar: "Snapshotting as a deliberate design choice." },
  ],
  references: [
    { title: "Hibernate/JPA optimistic locking (@Version)", url: "https://docs.jboss.org/hibernate/orm/6.4/userguide/html_single/Hibernate_User_Guide.html#locking-optimistic" },
    { title: "Redis GEO commands", url: "https://redis.io/docs/latest/develop/data-types/geospatial/" },
  ],
};

const RIDE_BOOKING: DeepDive = {
  id: "lld-ride-booking",
  title: "Case study: Ride Booking (Uber/Ola), worked end to end",
  minutes: 34,
  goal: "Design ride matching with a pluggable strategy, a trip state machine, fare calculation with surge as composable rules, and guarantees that one driver never gets two trips.",
  prereqs: ["Food Delivery case study", "State, Strategy and Decorator chapters", "Geospatial indexing (HLD)"],
  sections: [
    {
      heading: "Step 1: clarify requirements",
      blocks: [
        { kind: "prose", md: "- *Flow?* → Rider requests (pickup, drop, vehicle type) → sees fare estimate → system matches a driver → driver accepts → arrives → trip starts with OTP → ends → payment → ratings.\n- *Vehicle types?* → Bike, Auto, Mini, Sedan, each with its own rates.\n- *Surge?* → Multiplier when demand exceeds supply in an area.\n- *Cancellation?* → Free within 2 minutes of acceptance; fee after that or if the rider isn't at the pickup.\n- *Out of scope*: pooling, routing engine, driver payouts." },
      ],
    },
    {
      heading: "Step 2: entities and class diagram",
      blocks: [
        { kind: "prose", md: "- **Rider**, **Driver** (vehicle, location, status: OFFLINE / AVAILABLE / ON_TRIP), **Vehicle** (type, plate).\n- **Trip** — rider, driver, pickup, drop, status, OTP, fare quote, actual fare, timestamps.\n- **TripStatus** — REQUESTED → DRIVER_ASSIGNED → DRIVER_ARRIVED → IN_PROGRESS → COMPLETED, plus CANCELLED / NO_DRIVER_FOUND.\n- **MatchingStrategy** — ranks drivers.\n- **FareCalculator** — base fare + composable rules (surge, night, tolls, discounts)." },
        {
          kind: "diagram",
          caption: "Trip is the aggregate; matching and fares are pluggable.",
          height: 400,
          uml: {
            classes: [
              { name: "RideService", stereotype: "Facade", members: ["+requestRide(req): Trip", "+accept(tripId, driverId)", "+start(tripId, otp)", "+end(tripId)"] },
              { name: "Trip", members: ["-status: TripStatus", "-driverId", "-otp", "-quote", "-version"] },
              { name: "MatchingStrategy", stereotype: "interface", members: ["+rank(trip): List<Driver>"] },
              { name: "NearestEtaMatching", members: ["+rank(...)"] },
              { name: "FareRule", stereotype: "interface", members: ["+apply(ctx, fare): Money"] },
              { name: "SurgeRule", members: ["+apply(...)"] },
            ],
            relations: [
              ["RideService", "Trip", "manages"],
              ["RideService", "MatchingStrategy", "uses"],
              ["NearestEtaMatching", "MatchingStrategy", "implements"],
              ["RideService", "FareRule", "uses chain"],
              ["SurgeRule", "FareRule", "implements"],
            ],
          },
        },
      ],
    },
    {
      heading: "Step 3: fares as a pipeline of rules",
      blocks: [
        { kind: "prose", md: "Fare = base + per-km + per-minute, then adjustments in a fixed order: surge multiplier, night charge, tolls, promo discount, minimum fare, rounding. Each adjustment is a small `FareRule`, applied in sequence — a mix of Strategy and Decorator/Chain. New rules (airport fee) are new classes. The **quote** shown before booking is stored with the trip; the final fare uses actual distance/time but the same surge multiplier the rider agreed to." },
        { kind: "code", caption: "Composable fare rules.", code: `public record FareContext(VehicleType type, double km, long minutes, double surge, LocalTime at, Optional<Promo> promo) {}

public interface FareRule { Money apply(FareContext ctx, Money fare); }

public final class BaseFare implements FareRule {
    private final Map<VehicleType, RateCard> cards;
    public Money apply(FareContext c, Money ignored) {
        RateCard r = cards.get(c.type());
        return r.base().plus(r.perKm().times(c.km())).plus(r.perMinute().times(c.minutes()));
    }
}
public final class SurgeRule   implements FareRule { public Money apply(FareContext c, Money f) { return f.times(c.surge()); } }
public final class NightRule   implements FareRule { public Money apply(FareContext c, Money f) { return c.at().isAfter(LocalTime.of(23, 0)) || c.at().isBefore(LocalTime.of(5, 0)) ? f.times(1.2) : f; } }
public final class PromoRule   implements FareRule { public Money apply(FareContext c, Money f) { return c.promo().map(p -> p.applyTo(f)).orElse(f); } }
public final class MinimumFare implements FareRule { public Money apply(FareContext c, Money f) { return f.max(Money.rupees(30)); } }

public final class FareCalculator {
    private final List<FareRule> rules;   // order matters: base, surge, night, promo, minimum
    public Money fare(FareContext c) {
        Money f = Money.ZERO;
        for (FareRule r : rules) f = r.apply(c, f);
        return f.roundToRupee();
    }
}` },
      ],
    },
    {
      heading: "Step 4: matching without double-assigning a driver",
      blocks: [
        { kind: "prose", md: "Matching ranks nearby AVAILABLE drivers (geo index such as geohash cells or Redis GEO) by ETA, then offers the trip to the best one with a 15-second timeout, then the next. Two dangers: a driver could be offered two trips at once, and two drivers could accept the same trip. Both are solved with atomic state changes on **both** sides." },
        { kind: "code", caption: "Reserve the driver, then assign the trip, atomically.", code: `@Transactional
public boolean accept(UUID tripId, String driverId) {
    // 1) the driver must still be available — flip to ON_TRIP atomically
    int d = jdbc.update("UPDATE driver SET status='ON_TRIP', trip_id=? WHERE id=? AND status='AVAILABLE'",
                        tripId, driverId);
    if (d == 0) return false;

    // 2) the trip must still be unassigned
    int t = jdbc.update("""
        UPDATE trip SET driver_id=?, status='DRIVER_ASSIGNED', otp=?, assigned_at=now()
         WHERE id=? AND status='REQUESTED'""", driverId, Otp.fourDigits(), tripId);
    if (t == 0) throw new TripNoLongerAvailableException(tripId);   // rolls back step 1 too
    return true;
}` },
        { kind: "trace", caption: "Driver D1 accepts trip T1 while D2 also taps accept on a stale offer of T1.", steps: [
          "D1's transaction flips D1 to ON_TRIP, then T1 from REQUESTED to DRIVER_ASSIGNED. Commits.",
          "D2's transaction flips D2 to ON_TRIP (D2 was available), then tries T1 `WHERE status='REQUESTED'` → 0 rows.",
          "Exception → D2's whole transaction rolls back, so D2 is AVAILABLE again and can receive other trips.",
          "Exactly one driver got T1, and no driver is stuck in ON_TRIP without a trip — because both updates are in one transaction.",
        ] },
      ],
    },
    {
      heading: "Step 5: trip lifecycle, follow-ups and mistakes",
      blocks: [
        { kind: "prose", md: "The trip is a state machine like the food order: `start(otp)` is allowed only in DRIVER_ARRIVED and only with the right OTP (prevents starting a trip without the rider); `end()` only in IN_PROGRESS; cancellation fee rules depend on state and elapsed time (a `CancellationPolicy` strategy). On COMPLETED, the driver flips back to AVAILABLE, a `TripCompleted` event triggers payment, receipt and rating prompts (Observer).\n\n**Follow-ups:** no driver accepts within N attempts → NO_DRIVER_FOUND with a widening search radius first; driver location updates every few seconds go to the geo index, not to the trip table; surge computed per geo cell from (open requests / available drivers) every minute; ratings average with a minimum count before display." },
        { kind: "callout", tone: "danger", title: "Common mistakes", md: "- Fare computed with a giant if/else (night, surge, promos tangled together).\n- Recomputing surge at the end of the trip so the rider pays more than quoted.\n- Updating driver and trip status in separate transactions.\n- Scanning all drivers to find the nearest one instead of using a geo index." },
      ],
    },
  ],
  outcomes: {
    explain: ["Matching as a ranking strategy plus sequential offers", "Why driver and trip updates must be in one transaction", "Fare rules as an ordered pipeline"],
    implement: ["FareRule pipeline", "Atomic accept that reserves the driver and assigns the trip"],
    gaps: ["Double-assigning drivers", "Surge changing after the quote"],
  },
  exercises: [
    { level: "Implement", prompt: "Write a `CancellationPolicy` for: free within 2 minutes of assignment; ₹50 after that; ₹75 if the driver had already arrived and waited more than 5 minutes.", solution: "`interface CancellationPolicy { Money fee(Trip t, Instant now); }` with `final class StandardCancellation implements CancellationPolicy { public Money fee(Trip t, Instant now){ if (t.status() == DRIVER_ARRIVED && Duration.between(t.arrivedAt(), now).toMinutes() > 5) return Money.rupees(75); if (t.status() == DRIVER_ASSIGNED || t.status() == DRIVER_ARRIVED) return Duration.between(t.assignedAt(), now).toMinutes() < 2 ? Money.ZERO : Money.rupees(50); return Money.ZERO; } }`. Inject it so city-specific policies can differ." },
    { level: "Debug", prompt: "Some drivers show ON_TRIP forever with no trip. The code flips the driver in one call and the trip in another HTTP call to the trip service. Explain and fix.", solution: "If the second call fails (trip already taken, timeout, crash), the driver remains ON_TRIP. Either do both updates in one local transaction (same database), or, across services, use a saga: reserve driver with a TTL, assign trip, and on failure send a compensating 'release driver'; plus a periodic sweeper that frees drivers whose trip_id is null or terminal." },
    { level: "Design", prompt: "Add an 'airport pickup fee' and make the promo apply before the minimum fare but after surge.", solution: "Add `AirportFeeRule` (adds a fixed amount if pickup is in an airport geofence). Configure the rule order: Base → Surge → Night → AirportFee → Promo → MinimumFare. Because rules are an ordered list, it's a configuration change plus one class; FareCalculator is untouched." },
  ],
  interview: [
    { q: "How do you match riders with drivers?", a: "Drivers' locations live in a geo index. For a request, a MatchingStrategy pulls available drivers near the pickup and ranks them by ETA (and possibly rating or acceptance rate). The trip is offered to the top driver with a timeout, then the next. Acceptance atomically flips the driver to ON_TRIP and the trip to DRIVER_ASSIGNED in one transaction, so neither can be double-booked.", bar: "Geo index, sequential offers, atomic two-sided update." },
    { q: "How do you calculate fares extensibly?", a: "An ordered list of FareRules — base, surge, night, airport fee, promo, minimum — each transforming the running fare. New rules are new classes and the order is configuration. The quote, including the surge multiplier, is stored on the trip so the final fare honours what the rider agreed to.", bar: "Pipeline plus quote snapshot." },
    { q: "What prevents starting a trip without the rider?", a: "The start transition requires DRIVER_ARRIVED and the OTP the rider holds; the state machine rejects start from any other state or with a wrong OTP.", bar: "State + OTP guard." },
  ],
  references: [
    { title: "Uber Engineering — H3 hexagonal spatial index", url: "https://www.uber.com/blog/h3/" },
  ],
};

const NOTIFICATION_SERVICE: DeepDive = {
  id: "lld-notification-service",
  title: "Case study: Notification Service, worked end to end",
  minutes: 32,
  goal: "Design a multi-channel notification system with templates, user preferences, priority queues, retries with backoff, provider fallback and idempotency.",
  prereqs: ["Strategy, Template Method, Chain of Responsibility, Decorator chapters", "System Design: notification service (beginner)"],
  sections: [
    {
      heading: "Step 1: clarify requirements",
      blocks: [
        { kind: "prose", md: "- *Channels?* → Email, SMS, push; WhatsApp later.\n- *Who calls it?* → Other services: `send(userId, templateId, params, channels?)`.\n- *Types?* → Transactional (OTP, order updates) and marketing (offers). OTPs must never wait behind a marketing blast.\n- *Preferences?* → Users can opt out per channel and per category; quiet hours (no marketing 10 PM–8 AM). Transactional ignores marketing opt-outs.\n- *Reliability?* → Retries with backoff; fallback provider per channel; at-least-once delivery without duplicate sends to the user.\n- *Tracking?* → Status per notification: QUEUED, SENT, DELIVERED, FAILED." },
      ],
    },
    {
      heading: "Step 2: the processing pipeline",
      blocks: [
        { kind: "trace", caption: "Life of one notification.", steps: [
          "**Accept**: validate the request, check the idempotency key (`eventId`), store a Notification row QUEUED, enqueue by priority. Return immediately.",
          "**Filter chain**: preferences (opt-out), quiet hours (reschedule), rate limit per user (max 3 marketing/day), dedupe. Any filter can drop or delay — Chain of Responsibility.",
          "**Render**: load the template for the channel and user locale, fill parameters.",
          "**Send**: pick the channel sender (Strategy); the sender uses a primary provider and falls back to a secondary on failure.",
          "**Retry**: transient failures are retried with exponential backoff and jitter; after max attempts → FAILED and a dead-letter entry.",
          "**Track**: provider callbacks (delivered, bounced) update the status.",
        ] },
        {
          kind: "diagram",
          caption: "A filter chain in front of channel strategies, each wrapped with retry and fallback.",
          height: 400,
          uml: {
            classes: [
              { name: "NotificationService", members: ["+send(request): id"] },
              { name: "NotificationFilter", stereotype: "interface", members: ["+apply(n): FilterResult"] },
              { name: "TemplateRenderer", members: ["+render(templateId, channel, locale, params)"] },
              { name: "ChannelSender", stereotype: "interface", members: ["+channel()", "+send(msg): SendResult"] },
              { name: "FallbackSender", stereotype: "decorator", members: ["-primary", "-secondary"] },
              { name: "RetryingSender", stereotype: "decorator", members: ["-inner", "-policy"] },
            ],
            relations: [
              ["NotificationService", "NotificationFilter", "chain"],
              ["NotificationService", "TemplateRenderer", "uses"],
              ["NotificationService", "ChannelSender", "uses"],
              ["FallbackSender", "ChannelSender", "implements"],
              ["RetryingSender", "ChannelSender", "implements"],
            ],
          },
        },
      ],
    },
    {
      heading: "Step 3: the core code",
      blocks: [
        { kind: "code", caption: "Filters (Chain of Responsibility).", code: `public sealed interface FilterResult permits Pass, Drop, Delay {}
public record Pass() implements FilterResult {}
public record Drop(String reason) implements FilterResult {}
public record Delay(Instant until) implements FilterResult {}

public interface NotificationFilter { FilterResult apply(Notification n); }

public final class PreferenceFilter implements NotificationFilter {
    public FilterResult apply(Notification n) {
        if (n.category() == Category.TRANSACTIONAL) return new Pass();       // can't opt out of OTPs
        return prefs.optedOut(n.userId(), n.channel(), n.category()) ? new Drop("opted out") : new Pass();
    }
}

public final class QuietHoursFilter implements NotificationFilter {
    public FilterResult apply(Notification n) {
        if (n.category() != Category.MARKETING) return new Pass();
        ZonedDateTime local = clock.instant().atZone(users.zone(n.userId()));
        return isQuiet(local.toLocalTime()) ? new Delay(nextMorning(local).toInstant()) : new Pass();
    }
}` },
        { kind: "code", caption: "Channel senders with fallback and retry as decorators.", code: `public interface ChannelSender { Channel channel(); SendResult send(RenderedMessage m); }

public final class FallbackSender implements ChannelSender {
    private final ChannelSender primary, secondary;
    public Channel channel() { return primary.channel(); }
    public SendResult send(RenderedMessage m) {
        SendResult r = primary.send(m);
        return r.isRetryableFailure() ? secondary.send(m) : r;     // e.g. Twilio down -> backup SMS provider
    }
}

public final class RetryingSender implements ChannelSender {
    private final ChannelSender inner; private final int maxAttempts; private final Duration base;
    public Channel channel() { return inner.channel(); }
    public SendResult send(RenderedMessage m) {
        SendResult r = null;
        for (int attempt = 1; attempt <= maxAttempts; attempt++) {
            r = inner.send(m);
            if (!r.isRetryableFailure()) return r;                     // success or permanent failure (bad number)
            sleep(backoff(attempt));                                    // base * 2^(attempt-1) + random jitter
        }
        return r;
    }
    private Duration backoff(int attempt) {
        long ms = base.toMillis() * (1L << (attempt - 1));
        return Duration.ofMillis(ms + ThreadLocalRandom.current().nextLong(ms / 2 + 1));
    }
}
// In production, the retry is better done by re-enqueueing with a delay than by sleeping a worker thread.` },
        { kind: "code", caption: "Accepting a request idempotently and routing by priority.", code: `@Transactional
public UUID send(NotificationRequest req) {
    return repo.findByIdempotencyKey(req.eventId())                    // caller retried: same result
        .map(Notification::id)
        .orElseGet(() -> {
            Notification n = repo.save(Notification.queued(req));     // unique index on idempotency_key
            queues.forPriority(req.category() == Category.TRANSACTIONAL ? HIGH : LOW)
                  .enqueueAfterCommit(n.id());
            return n.id();
        });
}` },
      ],
    },
    {
      heading: "Step 4: follow-ups and mistakes",
      blocks: [
        { kind: "prose", md: "- **Priority**: separate queues and worker pools for transactional vs marketing, so a 10-million-user campaign can't delay OTPs.\n- **Duplicate sends**: at-least-once queues redeliver. Before calling the provider, mark the notification SENDING with a conditional update; pass our notification id as the provider's idempotency key where supported.\n- **Templates**: versioned, per channel (SMS 160 chars, email HTML), per locale, with missing-parameter validation at render time.\n- **Scheduling**: 'send at 9 AM' → delayed queue or a scheduler that enqueues when due.\n- **Observability**: per-provider success rate and latency; a circuit breaker that switches to fallback proactively." },
        { kind: "callout", tone: "danger", title: "Common mistakes", md: "- Sending synchronously inside the caller's request.\n- One queue for everything.\n- Retrying permanent failures (invalid phone number) forever.\n- No idempotency, so retries text the user twice.\n- if/else per channel inside one big `send()`." },
      ],
    },
  ],
  outcomes: {
    explain: ["The accept → filter → render → send → retry → track pipeline", "Why transactional and marketing traffic need separate queues", "Idempotency at the API and at the provider"],
    implement: ["Filters as a chain with Pass/Drop/Delay", "Fallback and retry decorators around channel senders"],
    gaps: ["Synchronous sending", "Retrying permanent errors", "Duplicate deliveries"],
  },
  exercises: [
    { level: "Implement", prompt: "Write a `FrequencyCapFilter`: at most 3 marketing notifications per user per day.", solution: "`final class FrequencyCapFilter implements NotificationFilter { public FilterResult apply(Notification n){ if (n.category() != Category.MARKETING) return new Pass(); String key = \"cap:\" + n.userId() + \":\" + LocalDate.now(clock); long c = redis.opsForValue().increment(key); if (c == 1) redis.expire(key, Duration.ofDays(2)); return c > 3 ? new Drop(\"daily cap\") : new Pass(); } }` — atomic INCR with expiry; transactional messages bypass it." },
    { level: "Debug", prompt: "During a marketing campaign, OTP SMS take 20 minutes to arrive. Why and how do you fix it?", solution: "OTPs share a queue and worker pool with the campaign, so they wait behind millions of marketing messages (and may also hit the same provider rate limit). Fix: separate high-priority queue and workers for transactional traffic, separate provider accounts or reserved rate-limit capacity, and throttle campaigns." },
    { level: "Design", prompt: "Add WhatsApp as a channel. List every change.", solution: "New `WhatsAppSender implements ChannelSender` (wrapped with retry/fallback decorators via configuration), WhatsApp templates (they require pre-approved templates), a `Channel.WHATSAPP` value, preference options for it. Filters, the service and queues don't change." },
  ],
  interview: [
    { q: "How does your notification service avoid sending duplicates?", a: "Requests carry an idempotency key from the caller; a unique index means a retried request returns the existing notification. Workers mark a notification SENDING with a conditional update before calling the provider, so a redelivered queue message for an already-sent notification is skipped, and our id is passed as the provider's idempotency key where supported.", bar: "Idempotency at both the API and delivery stages." },
    { q: "How do you handle provider failures?", a: "Classify errors: permanent (invalid number, unsubscribed) fail immediately; transient (timeouts, 5xx, rate limits) are retried with exponential backoff and jitter by re-enqueueing with a delay. A fallback decorator switches to a secondary provider, and a circuit breaker stops calling a provider that's clearly down. Exhausted retries go to a dead-letter queue for inspection.", bar: "Error classification, backoff with jitter, fallback, DLQ." },
    { q: "Which patterns did you use and why?", a: "Chain of Responsibility for filters (preferences, quiet hours, caps) because each can drop or delay and the list changes; Strategy for channel senders; Decorator for retry and fallback so they compose around any sender; Template Method or a renderer for templates; Observer for status callbacks feeding analytics.", bar: "Each pattern tied to a requirement." },
  ],
  references: [
    { title: "AWS Architecture Blog — Exponential backoff and jitter", url: "https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/" },
  ],
};

const PAYMENT_PROCESSING: DeepDive = {
  id: "lld-payment-processing",
  title: "Case study: Payment Processing module, worked end to end",
  minutes: 36,
  goal: "Design payments that never double-charge and never lose money: payment intents, gateway routing, idempotency, webhooks, refunds and a double-entry ledger.",
  prereqs: ["State, Strategy and Adapter chapters", "BookMyShow and Notification case studies (idempotency)"],
  sections: [
    {
      heading: "Step 1: clarify requirements",
      blocks: [
        { kind: "prose", md: "- *Methods?* → Card, UPI, wallet, net banking — through external gateways (Razorpay, Stripe, PayU). We never store raw card numbers; gateways tokenise them (keeps us out of most PCI scope).\n- *Flow?* → Create a payment for an order, redirect/collect, gateway confirms synchronously or via webhook later.\n- *Refunds?* → Full and partial, possibly several partial refunds.\n- *Routing?* → Choose a gateway by method, cost and current success rate; fail over if one is down.\n- *Accounting?* → Every money movement recorded; daily reconciliation against gateway settlement reports.\n- *Non-negotiables*: no double charge on retries; no order marked paid without money; every rupee traceable." },
      ],
    },
    {
      heading: "Step 2: entities and states",
      blocks: [
        { kind: "prose", md: "- **PaymentIntent** — our record of 'collect ₹X for order Y': amount, currency, idempotency key, status, attempts.\n- **PaymentAttempt** — one try at one gateway (a user may retry with another card): gateway, gateway reference, status, raw responses.\n- **Refund** — amount, status, gateway refund id, linked to the intent.\n- **LedgerEntry** — double-entry lines (debit/credit accounts) for every movement.\n- **GatewayAdapter** — one per gateway, translating our interface to theirs.\n- **RoutingStrategy** — picks a gateway for an attempt." },
        { kind: "code", caption: "Intent state machine.", code: `CREATED --(attempt started)--> PROCESSING --(gateway success)--> SUCCEEDED --(refunds)--> PARTIALLY_REFUNDED / REFUNDED
                                  |--(gateway failure)---> FAILED (user may retry -> new attempt -> PROCESSING)
                                  |--(no answer yet)-----> PROCESSING (resolved by webhook or status poll)
CREATED / FAILED --(expired after 30 min)--> CANCELLED` },
        {
          kind: "diagram",
          caption: "Gateways are adapters behind one interface; routing picks one per attempt.",
          height: 400,
          uml: {
            classes: [
              { name: "PaymentService", members: ["+createIntent(orderId, amount, key)", "+attempt(intentId, method)", "+onWebhook(gateway, payload)", "+refund(intentId, amount, key)"] },
              { name: "PaymentIntent", members: ["-status", "-amount", "-idempotencyKey", "-version"] },
              { name: "RoutingStrategy", stereotype: "interface", members: ["+choose(method, amount): Gateway"] },
              { name: "PaymentGateway", stereotype: "interface", members: ["+charge(req)", "+refund(req)", "+verifyWebhook(sig, body)"] },
              { name: "RazorpayAdapter", stereotype: "Adapter", members: ["-sdk"] },
              { name: "Ledger", members: ["+post(entries)"] },
            ],
            relations: [
              ["PaymentService", "PaymentIntent", "manages"],
              ["PaymentService", "RoutingStrategy", "uses"],
              ["PaymentService", "PaymentGateway", "uses"],
              ["RazorpayAdapter", "PaymentGateway", "implements"],
              ["PaymentService", "Ledger", "posts to"],
            ],
          },
        },
      ],
    },
    {
      heading: "Step 3: idempotency — the heart of it",
      blocks: [
        { kind: "prose", md: "Networks fail in the worst place: the client sends 'pay', the gateway charges the card, and the response is lost. The client retries. Without protection, the customer is charged twice. Defences at every hop:\n\n1. **Client → us**: the client sends an `Idempotency-Key` header (generated once per checkout). We store the key with the result; a repeat returns the stored result instead of acting again.\n2. **Us → gateway**: we pass our attempt id as the gateway's idempotency key / receipt id, so a retried call doesn't create a second charge there.\n3. **Gateway → us (webhooks)**: webhooks are delivered at least once and can arrive before our synchronous response. Handlers must be idempotent and accept out-of-order events." },
        { kind: "code", caption: "Creating an intent and handling a webhook idempotently.", code: `@Transactional
public PaymentIntent createIntent(UUID orderId, Money amount, String idempotencyKey) {
    return intents.findByIdempotencyKey(idempotencyKey)               // unique index
        .map(existing -> {
            if (!existing.amount().equals(amount)) throw new IdempotencyKeyReusedException();  // same key, different body
            return existing;
        })
        .orElseGet(() -> intents.save(PaymentIntent.created(orderId, amount, idempotencyKey)));
}

@Transactional
public void onWebhook(String gateway, String signature, String body) {
    PaymentGateway gw = gateways.get(gateway);
    if (!gw.verifyWebhook(signature, body)) throw new InvalidSignatureException();   // never trust unsigned callbacks
    GatewayEvent e = gw.parse(body);
    if (!processedEvents.insertIfAbsent(gateway, e.eventId())) return;                 // duplicate delivery

    PaymentAttempt a = attempts.findByGatewayRef(e.paymentRef()).orElseThrow();
    PaymentIntent intent = intents.lock(a.intentId());                                 // SELECT ... FOR UPDATE
    switch (e.type()) {
        case PAYMENT_CAPTURED -> {
            if (intent.status() == SUCCEEDED) return;                                  // already applied
            intent.markSucceeded(a);
            ledger.post(Entries.capture(intent, a));                                   // debit gateway receivable, credit merchant
            events.publishAfterCommit(new PaymentSucceeded(intent.orderId(), intent.id()));
        }
        case PAYMENT_FAILED -> { if (intent.status() == PROCESSING) intent.markFailed(a, e.reason()); }
        default -> { }
    }
}` },
      ],
    },
    {
      heading: "Step 4: routing, refunds and the ledger",
      blocks: [
        { kind: "code", caption: "Routing by success rate with failover.", code: `public final class SuccessRateRouting implements RoutingStrategy {
    private final List<PaymentGateway> gateways;     // all support the method
    private final HealthStats stats;                 // rolling success rate per gateway+method, circuit state
    public PaymentGateway choose(PaymentMethod m, Money amount) {
        return gateways.stream()
            .filter(g -> g.supports(m) && !stats.circuitOpen(g, m))
            .max(Comparator.comparingDouble((PaymentGateway g) -> stats.successRate(g, m))
                           .thenComparing(g -> -g.feeFor(m, amount).paise()))
            .orElseThrow(NoGatewayAvailableException::new);
    }
}` },
        { kind: "prose", md: "**Refunds**: allowed only from SUCCEEDED or PARTIALLY_REFUNDED; the sum of refunds may never exceed the captured amount — check under the intent's row lock. Each refund has its own idempotency key and its own lifecycle (PENDING → SUCCEEDED/FAILED), because gateway refunds are asynchronous.\n\n**Double-entry ledger**: every movement is recorded as balanced debit and credit lines, so the books always balance and any rupee can be traced. Never update a balance in place; append entries.\n\n| Event | Debit | Credit |\n|---|---|---|\n| Capture ₹1,000 | Gateway receivable 1,000 | Merchant payable 1,000 |\n| Gateway fee ₹20 | Fees expense 20 | Gateway receivable 20 |\n| Refund ₹300 | Merchant payable 300 | Gateway receivable 300 |\n\n**Reconciliation**: a daily job compares our SUCCEEDED attempts and refunds with the gateway's settlement file. Mismatches — captured at the gateway but unknown to us (a lost webhook), or vice versa — go to an exceptions queue; payments stuck in PROCESSING are resolved by polling the gateway's status API." },
      ],
    },
    {
      heading: "Step 5: follow-ups and mistakes",
      blocks: [
        { kind: "prose", md: "- *Auth and capture* → authorise at checkout, capture on shipment; uncaptured authorisations expire — another state pair (AUTHORIZED → CAPTURED / VOIDED).\n- *Multi-currency* → amounts in minor units with currency code; FX recorded at capture.\n- *Order service integration* → the order listens for `PaymentSucceeded` (outbox pattern) rather than the payment service calling the order service inside its transaction.\n- *Security* → verify webhook signatures, never log card data, store only gateway tokens." },
        { kind: "callout", tone: "danger", title: "Common mistakes", md: "- No idempotency key, so a retried 'pay' charges twice.\n- Trusting the redirect from the browser ('payment success page') instead of the signed webhook or a server-side status check.\n- Updating `balance = balance - x` in place with no ledger.\n- Assuming webhooks arrive once and in order.\n- Using `double` for amounts." },
      ],
    },
  ],
  outcomes: {
    explain: ["Idempotency at client, gateway and webhook boundaries", "Intent vs attempt and their state machines", "Why a double-entry ledger and reconciliation are needed"],
    implement: ["Idempotent intent creation and webhook handling", "Success-rate routing with circuit breaking", "Refund limits under a row lock"],
    gaps: ["Double charges on retry", "Trusting browser redirects", "In-place balance updates"],
  },
  exercises: [
    { level: "Implement", prompt: "Write `refund(intentId, amount, key)` so concurrent partial refunds can never exceed the captured amount.", solution: "`@Transactional Refund refund(UUID id, Money amt, String key){ Optional<Refund> prev = refunds.findByKey(key); if (prev.isPresent()) return prev.get(); PaymentIntent i = intents.lock(id); if (i.status() != SUCCEEDED && i.status() != PARTIALLY_REFUNDED) throw new IllegalStateException(); Money already = refunds.sumNonFailed(id); if (already.plus(amt).isGreaterThan(i.capturedAmount())) throw new RefundExceedsCaptureException(); Refund r = refunds.save(Refund.pending(i, amt, key)); outbox.add(new RefundRequested(r.id())); return r; }` — the row lock serialises refunds on one intent; a worker calls the gateway and a webhook settles the refund." },
    { level: "Debug", prompt: "Some orders are marked paid but the money never arrived. The frontend calls `/orders/{id}/mark-paid` when the gateway redirects back with `status=success`. What's wrong?", solution: "The redirect URL is controlled by the browser and can be forged or replayed; it isn't proof of payment. Mark orders paid only from a signature-verified webhook or a server-to-server status check with the gateway, via the PaymentSucceeded event. Remove the client-callable mark-paid endpoint." },
    { level: "Design", prompt: "Explain how you'd find payments that succeeded at the gateway but are stuck PROCESSING in your system.", solution: "Two mechanisms: (1) a poller that queries the gateway's status API for attempts in PROCESSING older than N minutes and applies the result through the same idempotent handler; (2) daily reconciliation against the settlement report, flagging captures we don't have as SUCCEEDED. Both feed the same idempotent state transition, so applying them twice is harmless." },
  ],
  interview: [
    { q: "How do you prevent double charging?", a: "Idempotency keys end to end: the client sends one per checkout and we store it with a unique index, returning the stored result on retries; we pass our attempt id as the gateway's idempotency key; webhook handlers dedupe on event id and check the current state before applying. Plus a row lock or version on the intent so concurrent paths serialise.", bar: "All three boundaries, not just the API." },
    { q: "Why do you need a ledger if the gateway already has records?", a: "We need our own source of truth for every movement — captures, fees, refunds, chargebacks — that always balances and can be audited and reconciled. A double-entry ledger records each movement as balanced debits and credits, append-only, so balances are derived and any discrepancy with the gateway's settlement file is detectable.", bar: "Double-entry + reconciliation." },
    { q: "How do you integrate multiple gateways?", a: "Each gateway sits behind a common PaymentGateway interface implemented by an adapter that translates requests, responses, errors and webhook formats. A routing strategy picks a gateway per attempt using method support, fees and live success rates, with circuit breakers for failover.", bar: "Adapter + Strategy + health-based routing." },
  ],
  references: [
    { title: "Stripe — Idempotent requests", url: "https://docs.stripe.com/api/idempotent_requests" },
    { title: "Martin Fowler — Accounting patterns (ledger)", url: "https://martinfowler.com/eaaDev/AccountingNarrative.html" },
  ],
};

export const LLD_CASE_STUDIES_4: DeepDive[] = [FOOD_DELIVERY, RIDE_BOOKING, NOTIFICATION_SERVICE, PAYMENT_PROCESSING];
