import type { LessonPractice } from "../schema.ts";

export const PRACTICE_HLD_1: Record<string, LessonPractice> = {
  "hld-design-framework": {
    tryFirst: {
      prompt: "You're asked 'Design Instagram' with 45 minutes. Write the **order of steps** you'd follow and roughly how many minutes you'd spend on each, before drawing any boxes.",
      hints: ["Don't start with the database. What must you know first?", "Numbers come before architecture."],
      answer: "1) Clarify requirements — functional (post, follow, feed) and non-functional (latency, availability, scale) ~5 min. 2) Estimate scale — DAU, QPS, storage ~5 min. 3) API design ~5 min. 4) Data model ~5 min. 5) High-level design ~10 min. 6) Deep-dive the hard part (feed generation, media storage) ~10 min. 7) Bottlenecks, failures and trade-offs ~5 min.",
    },
    quiz: [
      { q: "What should you do in the first minutes of a system design interview?", options: ["Draw the architecture", "Clarify requirements and scope with the interviewer", "Pick a database", "Write code"], answer: 1, why: "Designing the wrong system well still fails. Agree on features, scale and priorities first." },
      { q: "100M DAU, each doing 10 reads/day. Average read QPS is roughly…", options: ["~1,000", "~12,000", "~1.2M", "~100M"], answer: 1, why: "100M × 10 = 1B reads/day ÷ ~86,400 s ≈ 11,600 QPS average (peak maybe 2–3×)." },
      { q: "Which is a **non-functional** requirement?", options: ["Users can follow others", "Feed loads in under 200 ms at p99", "Users can upload photos", "Users can comment"], answer: 1, why: "Non-functional requirements describe qualities: latency, availability, consistency, durability, scale." },
      { q: "When should you deep-dive into one component?", options: ["Before requirements", "After the high-level design, on the hardest or riskiest part", "Never", "Only if you finish early"], answer: 1, why: "Interviewers look for depth where it matters (e.g. feed fan-out) after you've shown the overall picture." },
    ],
  },

  "hld-client-server": {
    tryFirst: {
      prompt: "When you open a food delivery app and see nearby restaurants, list what the **client** does and what the **server** does. Why shouldn't the app talk to the database directly?",
      hints: ["Who knows your location? Who knows all restaurants?", "Think about security and secrets."],
      answer: "Client: gets your location, sends a request (`GET /restaurants?lat=..&lng=..`), renders results. Server: authenticates you, queries restaurants near you, applies business rules (open now, delivery radius), returns JSON. The app must not access the DB directly: DB credentials would be in every phone, anyone could read or change any data, and you couldn't change the schema without breaking apps.",
    },
    quiz: [
      { q: "In client-server, who usually starts the communication?", options: ["The server", "The client sends a request; the server responds", "The database", "Both at random"], answer: 1, why: "Classic request/response. Server push needs extra mechanisms (WebSockets, SSE, push notifications)." },
      { q: "Where must business rules like 'max 3 coupons per order' be enforced?", options: ["Only in the mobile app", "On the server (the client can be modified)", "In the browser cache", "In the CDN"], answer: 1, why: "Anything on the client can be tampered with; the server is the trust boundary." },
      { q: "A 'thin client' means…", options: ["A small phone", "Most logic lives on the server; the client mainly displays and sends input", "The client has no network", "The server is small"], answer: 1, why: "Thin clients are easier to update and secure; thick clients do more work locally (offline support, responsiveness)." },
      { q: "Why do servers usually keep no per-user memory between requests (stateless)?", options: ["To save electricity", "So any server can handle any request, making scaling and failover easy", "HTTP forbids state", "To avoid logging"], answer: 1, why: "State goes to shared stores (DB, Redis); servers become interchangeable behind a load balancer." },
    ],
  },

  "hld-monolith-microservices": {
    tryFirst: {
      prompt: "A 6-engineer startup is building a food delivery app. Should they start with a monolith or microservices? Give two reasons, and name one signal that would later justify splitting out a service.",
      hints: ["What does each microservice add in operations work?", "When does one part of the system have very different scaling or release needs?"],
      answer: "Start with a **modular monolith**: one deploy, simple debugging, transactions are easy, no network calls between modules, small team. Split later when a module has clearly different needs — e.g. order tracking needs to scale 10× independently, or separate teams keep blocking each other's releases.",
    },
    quiz: [
      { q: "A big cost of microservices compared to a monolith?", options: ["They can't use databases", "Network calls, distributed failures, data consistency across services and more operations work", "They're always slower to code", "They can't be tested"], answer: 1, why: "You trade in-process calls and local transactions for network calls, retries, sagas, tracing and many deployments." },
      { q: "Each microservice should ideally…", options: ["Share one database schema with all others", "Own its data and expose it only via its API/events", "Be written in a different language", "Have exactly one endpoint"], answer: 1, why: "A shared database couples services so tightly they can't change or deploy independently." },
      { q: "'Distributed monolith' means…", options: ["A well-designed system", "Services that are split but must be deployed together because they're tightly coupled", "A monolith on many servers", "A CDN"], answer: 1, why: "You get the costs of microservices without the independence — the worst of both." },
      { q: "Good boundaries for services usually follow…", options: ["Database tables", "Business capabilities (orders, payments, catalog)", "Programming languages", "Team members' names"], answer: 1, why: "Domain boundaries (bounded contexts) keep related logic and data together and minimise cross-service calls." },
    ],
  },

  "hld-rest": {
    tryFirst: {
      prompt: "Design REST endpoints for a **todo app**: list todos, create, update the title, mark done, delete. Give method + path + the success status code for each.",
      hints: ["Resources are nouns; HTTP methods are the verbs.", "Which status means 'created'? Which means 'nothing to return'?"],
      answer: "`GET /todos` → 200 · `POST /todos` → 201 (+ Location) · `PATCH /todos/{id}` with `{title}` → 200 · `PATCH /todos/{id}` with `{done:true}` (or `POST /todos/{id}/complete`) → 200 · `DELETE /todos/{id}` → 204. Errors: 400 invalid input, 404 unknown id.",
    },
    quiz: [
      { q: "Which HTTP method is **not** idempotent?", options: ["GET", "PUT", "DELETE", "POST"], answer: 3, why: "Repeating POST /orders can create two orders. PUT/DELETE give the same final state when repeated. Use idempotency keys for safe POST retries." },
      { q: "Client sends invalid JSON fields. Best status?", options: ["200 with an error message", "400 Bad Request (or 422)", "500", "404"], answer: 1, why: "4xx = client's fault; 5xx = server's fault. Never return 200 for errors." },
      { q: "A REST-style URL for a user's orders is…", options: ["`/getOrdersForUser?id=5`", "`/users/5/orders`", "`/orders/getAll`", "`/doOrders`"], answer: 1, why: "Use nouns and hierarchy for resources; the method expresses the action." },
      { q: "Why paginate list endpoints?", options: ["REST requires it", "To avoid huge responses and slow queries as data grows", "To hide data", "For caching only"], answer: 1, why: "Cursor or limit/offset pagination keeps responses fast and memory bounded." },
    ],
  },

  "hld-http-https": {
    tryFirst: {
      prompt: "You type `https://bank.com` on café Wi-Fi. What could an attacker on the same network see or change if the site used **plain HTTP**? What does HTTPS add to stop that?",
      hints: ["Three things TLS provides.", "How does the browser know it's really bank.com?"],
      answer: "With HTTP, an attacker can read everything (passwords, cookies) and modify pages (inject scripts, change the account number). HTTPS (TLS) adds **encryption** (can't read), **integrity** (can't modify undetected) and **authentication** — the server proves it's bank.com with a certificate signed by a trusted CA.",
    },
    quiz: [
      { q: "What does a TLS certificate prove?", options: ["The site is safe from bugs", "The server controls that domain (verified by a trusted certificate authority)", "The site is fast", "The user's identity"], answer: 1, why: "It binds a public key to a domain; browsers trust it because a CA they trust signed it." },
      { q: "In TLS, asymmetric crypto is mainly used to…", options: ["Encrypt all the data", "Authenticate the server and agree on a shared session key; bulk data uses fast symmetric encryption", "Compress data", "Replace DNS"], answer: 1, why: "Asymmetric is slow; it's used in the handshake, then symmetric keys (e.g. AES) encrypt traffic." },
      { q: "A response header `Cache-Control: max-age=3600` means…", options: ["Retry after an hour", "The response may be cached for an hour", "The server is down", "Cookies expire in an hour"], answer: 1, why: "Caching headers let browsers and CDNs reuse responses without asking the server again." },
      { q: "HTTP/2 improves on HTTP/1.1 mainly by…", options: ["Removing headers", "Multiplexing many requests over one connection", "Using UDP", "Removing TLS"], answer: 1, why: "Multiplexing avoids opening many connections and head-of-line blocking at the HTTP layer. HTTP/3 moves to QUIC over UDP." },
    ],
  },

  "hld-tcp-udp": {
    tryFirst: {
      prompt: "Pick TCP or UDP for each and say why: (a) a bank transfer API, (b) a live video call, (c) an online multiplayer game sending player positions 30×/sec, (d) downloading a file.",
      hints: ["Is a late packet still useful?", "Does every byte have to arrive, in order?"],
      answer: "(a) **TCP** — every byte must arrive correctly, in order. (b) **UDP** — a late frame is useless; small loss is fine. (c) **UDP** — the next update replaces the old one; retransmitting stale positions adds lag. (d) **TCP** — the file must be complete and exact.",
    },
    quiz: [
      { q: "What does TCP guarantee that UDP doesn't?", options: ["Encryption", "Reliable, ordered delivery with retransmission and flow/congestion control", "Lower latency", "Broadcasting"], answer: 1, why: "UDP just sends datagrams; any reliability must be built on top by the application (or QUIC)." },
      { q: "Why does a TCP connection need a handshake?", options: ["For encryption", "Both sides agree on starting sequence numbers and confirm they can reach each other", "To pick a port", "DNS requires it"], answer: 1, why: "SYN, SYN-ACK, ACK set up state for reliable delivery, costing one round trip before data." },
      { q: "DNS lookups usually use…", options: ["TCP only", "UDP (small, quick queries), falling back to TCP for large responses", "HTTP", "WebSockets"], answer: 1, why: "A single small request/response fits a datagram; avoiding the handshake saves time." },
      { q: "HTTP/3 runs on…", options: ["TCP", "QUIC over UDP", "Raw IP", "SCTP"], answer: 1, why: "QUIC implements reliability and encryption in user space over UDP, avoiding TCP head-of-line blocking." },
    ],
  },

  "hld-reverse-proxy": {
    tryFirst: {
      prompt: "You have 3 app servers. List four jobs you could move to an **Nginx reverse proxy** in front of them, so the app code doesn't have to do them.",
      hints: ["Think: security, traffic, speed.", "What do clients connect to?"],
      answer: "TLS termination (HTTPS certificates in one place), load balancing across the 3 servers, caching/compressing static responses, rate limiting and request size limits, hiding internal servers' IPs, routing by path (`/api` vs `/static`), and serving static files directly.",
    },
    quiz: [
      { q: "Difference between a forward proxy and a reverse proxy?", options: ["None", "A forward proxy acts for clients (e.g. corporate proxy); a reverse proxy acts for servers, receiving clients' requests", "Reverse proxies are slower", "Forward proxies only use UDP"], answer: 1, why: "Clients know they're using a forward proxy; with a reverse proxy, clients think they're talking to the site itself." },
      { q: "'TLS termination' at the proxy means…", options: ["HTTPS is disabled", "The proxy decrypts HTTPS, then forwards to backends (often over the private network)", "Certificates expire", "The proxy blocks TLS"], answer: 1, why: "It centralises certificate management and offloads crypto work from app servers." },
      { q: "Which header tells the backend the real client IP behind a proxy?", options: ["Host", "X-Forwarded-For (or Forwarded)", "Accept", "ETag"], answer: 1, why: "Otherwise the app only sees the proxy's IP in the socket address." },
      { q: "A risk of having a single reverse proxy?", options: ["None", "It's a single point of failure unless you run several behind a VIP/DNS or a managed LB", "It makes HTTPS impossible", "It disables caching"], answer: 1, why: "Every request passes through it, so it needs redundancy." },
    ],
  },

  "hld-api-gateway": {
    tryFirst: {
      prompt: "A mobile app talks to 8 microservices. What problems happen if the app calls each service directly? What would an **API gateway** take over?",
      hints: ["How many endpoints, auth checks and round trips does the app handle?", "What logic is repeated in every service?"],
      answer: "Direct calls: the app knows 8 hosts, makes many round trips on slow mobile networks, each service re-implements auth/rate limiting, and internal changes break the app. A gateway gives one entry point: routes requests, checks auth tokens once, rate limits, aggregates calls into one response, handles versioning and logging.",
    },
    quiz: [
      { q: "Which is **not** a typical API gateway job?", options: ["Authentication", "Rate limiting", "Routing to services", "Storing each service's business data"], answer: 3, why: "Gateways handle cross-cutting edge concerns; business logic and data belong in the services." },
      { q: "Backend-for-Frontend (BFF) means…", options: ["One gateway for every client", "A separate gateway/API layer per client type (mobile, web) shaped for its needs", "A database for the frontend", "A CDN"], answer: 1, why: "Mobile may need fewer fields and aggregated calls; web may need different ones." },
      { q: "Risk of putting too much logic in the gateway?", options: ["It gets faster", "It becomes a bottleneck and a 'god service' every team must change", "Nothing", "It loses TLS"], answer: 1, why: "Keep it thin: routing and cross-cutting policies, not domain rules." },
      { q: "API gateway vs load balancer?", options: ["Same thing", "A load balancer spreads traffic across copies of one service; a gateway routes to different services and applies API policies", "Gateways are layer 4 only", "Load balancers do auth"], answer: 1, why: "They often work together: gateway → per-service load balancing." },
    ],
  },

  "hld-websockets": {
    tryFirst: {
      prompt: "Design how a **chat app** shows new messages instantly. Compare polling every 2 seconds with WebSockets in terms of latency and server load for 1M online users.",
      hints: ["How many requests per second does polling create?", "With WebSockets, who sends first when a message arrives?"],
      answer: "Polling every 2 s: 1M ÷ 2 = 500k requests/sec, mostly empty, and up to 2 s delay. WebSockets: one long-lived connection per user; the server pushes new messages immediately — low latency and no empty requests. The cost: servers hold 1M open connections (memory, sticky routing, reconnect handling), and you need a pub/sub layer to reach the server that holds the recipient's connection.",
    },
    quiz: [
      { q: "How does a WebSocket connection start?", options: ["A UDP packet", "An HTTP request with an Upgrade header, then the connection switches protocol", "A DNS query", "An email"], answer: 1, why: "It reuses HTTP ports and infrastructure, then becomes a two-way message channel." },
      { q: "User A is connected to server 1, user B to server 7. How does A's message reach B?", options: ["Server 1 sends directly to B's phone", "Through a pub/sub layer (Redis, Kafka) or a connection registry so server 7 gets it and pushes to B", "Through DNS", "It can't"], answer: 1, why: "Each server only holds its own connections; a shared bus routes messages across servers." },
      { q: "When is Server-Sent Events (SSE) enough instead of WebSockets?", options: ["Two-way gaming", "One-way server→client updates like live scores or notifications", "File uploads", "Never"], answer: 1, why: "SSE is simpler (plain HTTP, auto-reconnect) when the client doesn't need to stream data back." },
      { q: "A key operational challenge of WebSockets at scale?", options: ["They can't use TLS", "Many long-lived connections: memory per connection, load balancing and graceful reconnects during deploys", "They need UDP", "Browsers don't support them"], answer: 1, why: "Stateful connections make scaling and rolling deploys harder than stateless HTTP." },
    ],
  },

  "hld-grpc": {
    tryFirst: {
      prompt: "Your `order-service` calls `inventory-service` 5,000 times a second with JSON over REST. A colleague suggests gRPC. What would get better, and why might the **public mobile API** stay REST?",
      hints: ["Binary vs text, contracts, HTTP/2.", "Who consumes the public API?"],
      answer: "gRPC: Protobuf binary messages are smaller and faster to parse, HTTP/2 multiplexes calls, `.proto` contracts generate typed clients, and streaming is built in — great for internal service-to-service calls. The public API may stay REST/JSON because browsers and third parties use it easily, it's human-readable and debuggable, and gRPC in browsers needs gRPC-Web proxies.",
    },
    quiz: [
      { q: "gRPC messages are usually encoded with…", options: ["XML", "Protocol Buffers (binary)", "CSV", "YAML"], answer: 1, why: "Protobuf is compact and schema-based, with generated code in many languages." },
      { q: "Which gRPC feature does plain REST not offer out of the box?", options: ["Status codes", "Bidirectional streaming over one call", "URLs", "Authentication"], answer: 1, why: "gRPC supports unary, server-, client- and bidirectional streaming RPCs on HTTP/2." },
      { q: "How do you safely evolve a protobuf message?", options: ["Reuse field numbers", "Add new fields with new numbers; never reuse or change existing numbers", "Rename the message", "Delete old fields freely"], answer: 1, why: "Field numbers identify data on the wire; reusing them corrupts old clients' data." },
      { q: "Where does gRPC fit best?", options: ["Public browser APIs", "Internal, high-volume service-to-service communication", "Static websites", "Email"], answer: 1, why: "Typed contracts and efficiency shine inside the system where you control both sides." },
    ],
  },

  "hld-stateless-stateful": {
    tryFirst: {
      prompt: "Your login stores the session in each app server's memory. You add a second server behind a load balancer. What breaks for users? Give two ways to fix it, and say which you'd prefer.",
      hints: ["Request 1 goes to server A, request 2 to server B…", "Move the state out, or pin the user."],
      answer: "Users get logged out randomly — server B has no session from server A. Fixes: (1) sticky sessions on the LB (simple, but uneven load and sessions lost when a server dies); (2) **move state out**: sessions in Redis, or stateless signed tokens (JWT). Prefer (2): any server can serve any request, so you can autoscale and restart freely.",
    },
    quiz: [
      { q: "Which server is stateless?", options: ["Keeps each user's cart in a local HashMap", "Reads the cart from Redis on each request", "Stores uploads on local disk", "Keeps WebSocket connections"], answer: 1, why: "State lives in a shared store, so any instance can handle the request." },
      { q: "A downside of sticky sessions?", options: ["None", "If that server dies, its users lose their sessions, and load can become uneven", "They need HTTPS", "They prevent caching"], answer: 1, why: "Stickiness ties users to one machine, weakening failover and balancing." },
      { q: "Databases are stateful by nature. How are they usually scaled?", options: ["Just add identical copies with no coordination", "Replication for reads/availability and sharding for writes/size", "Sticky sessions", "Restarting"], answer: 1, why: "Stateful systems need data copied or partitioned carefully — much harder than stateless app servers." },
      { q: "With JWT auth, what's a known trade-off?", options: ["Servers must store every token", "Revoking a token before it expires needs extra work (short expiry, denylist)", "JWT can't carry user ids", "It requires sticky sessions"], answer: 1, why: "Stateless tokens are valid until expiry by design; logout/ban needs a revocation mechanism." },
    ],
  },

  "hld-realtime-options": {
    tryFirst: {
      prompt: "Pick the best mechanism for each — short polling, long polling, SSE or WebSockets: (a) admin dashboard refreshing every 5 minutes, (b) live cricket score, (c) multiplayer drawing board, (d) notifications on a system where proxies break long-lived connections.",
      hints: ["Who needs to send: server only, or both sides?", "How fresh must the data be?"],
      answer: "(a) **Short polling** — rare, simple. (b) **SSE** — one-way stream from server, auto-reconnect. (c) **WebSockets** — two-way, low latency. (d) **Long polling** — works through almost any HTTP infrastructure while still feeling near-instant.",
    },
    quiz: [
      { q: "How does long polling work?", options: ["Client polls every second", "Server holds the request open until there's data (or a timeout), then the client immediately asks again", "Server opens a connection to the client", "UDP broadcast"], answer: 1, why: "It reduces empty responses and latency compared with short polling, using plain HTTP." },
      { q: "Which is one-directional (server → client)?", options: ["WebSockets", "Server-Sent Events", "gRPC bidi streaming", "TCP"], answer: 1, why: "SSE streams events from server to client over HTTP; clients send data with normal requests." },
      { q: "Push notifications (APNs/FCM) are used when…", options: ["The app is open in the foreground only", "The app may be closed — the OS delivers the message", "You need sub-10ms latency", "You stream video"], answer: 1, why: "Connections like WebSockets only exist while the app runs; OS push reaches closed apps." },
      { q: "Main cost of short polling at large scale?", options: ["Too few requests", "Huge numbers of mostly empty requests and delay up to the poll interval", "Needs WebSockets", "No HTTP support"], answer: 1, why: "Polling trades simplicity for wasted load and staleness." },
    ],
  },
};
