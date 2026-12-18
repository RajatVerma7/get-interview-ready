import type { VisualLessonDef } from "../schema.ts";
import { e, f, n } from "./helpers.ts";

/* ───────────── WebSockets ───────────── */

export const WEBSOCKETS: VisualLessonDef = {
  id: "hld-websockets",
  hook: "A phone line that stays open, so both sides can talk any time.",
  intro: {
    what: "A **WebSocket** is a connection between a browser/app and a server that **stays open**, letting either side send messages whenever it wants. Normal HTTP is ask-and-answer; a WebSocket is a two-way conversation.",
    problem: "In a chat app, Alice sends Bob a message. With normal HTTP the server can't contact Bob — it can only answer when Bob asks. Bob's app would have to ask \"anything new?\" every second, wasting battery and server capacity, and still show messages late. You need the server to push the message the instant it arrives.",
    analogy: "HTTP is sending letters: you write, wait for a reply, write again. A WebSocket is a phone call: once connected, both people can speak whenever they like until someone hangs up.",
    useCases: [
      "Chat and messaging (WhatsApp Web, Slack, Discord).",
      "Multiplayer games and collaborative editors (Google Docs-style live cursors).",
      "Live trading prices, sports scores, ride tracking on the map.",
    ],
    terms: [
      { term: "Persistent connection", meaning: "A connection kept open for a long time instead of closing after one response." },
      { term: "Upgrade handshake", meaning: "The WebSocket starts as an HTTP request asking to switch protocols." },
      { term: "101 Switching Protocols", meaning: "The server's reply accepting the upgrade." },
      { term: "Full duplex", meaning: "Both sides can send at the same time." },
      { term: "Heartbeat / ping", meaning: "Small periodic messages to check the connection is still alive." },
      { term: "Pub/Sub", meaning: "A messaging layer (e.g. Redis) used to pass messages between WebSocket servers." },
    ],
  },
  scenes: [
    {
      title: "Plain HTTP: Bob has to keep asking",
      text: "Alice sends a message; it's stored on the server. Bob only gets it when his app next asks. Ask too rarely and messages are late; ask too often and you waste battery and servers.",
      nodes: [n("a", "user", "Alice", 110, 110), n("s", "server", "Chat server", 470, 200, { rows: ["msg for Bob (waiting)"], w: 190 }), n("b", "user", "Bob", 830, 290)],
      edges: [e("a", "s"), e("b", "s")],
      flows: [f("a s", "\"Hi Bob\"", { at: 0, dur: 1.3 }), f("b s", "anything new?", { at: 1.5, dur: 1.2 }), f("s b", "no", { at: 2.7, dur: 1.2, tone: "dim" }), f("b s", "anything new?", { at: 4, dur: 1.2 }), f("s b", "\"Hi Bob\"", { at: 5.2, dur: 1.2, tone: "ok" })],
    },
    {
      title: "Upgrade: start as HTTP, become a WebSocket",
      text: "The client sends a normal HTTP request with `Upgrade: websocket`. The server answers **101 Switching Protocols**, and the same TCP connection now carries WebSocket messages instead of HTTP.",
      nodes: [n("b", "client", "Bob's app", 200, 200), n("s", "server", "Chat server", 760, 200)],
      edges: [e("b", "s")],
      flows: [f("b s", "GET /chat · Upgrade: websocket", { at: 0, dur: 1.6 }), f("s b", "101 Switching Protocols", { at: 1.7, dur: 1.6, tone: "ok" })],
    },
    {
      title: "Now either side can send at any time",
      text: "The connection stays open. The client can send, the server can send — no new request needed for each message, and only a few bytes of overhead per message.",
      nodes: [n("b", "client", "Bob's app", 200, 200), n("s", "server", "Chat server", 760, 200, { tone: "accent" })],
      edges: [e("b", "s", { plain: true, label: "open connection", tone: "accent" })],
      flows: [f("s b", "typing…", { at: 0, dur: 1.1, tone: "violet" }), f("b s", "\"hey!\"", { at: 0.6, dur: 1.1 }), f("s b", "\"Hi Bob\"", { at: 1.3, dur: 1.1, tone: "ok" }), f("s b", "seen ✓✓", { at: 2.1, dur: 1.1, tone: "violet" })],
    },
    {
      title: "Chat: pushed the moment it's sent",
      text: "Alice and Bob each hold an open WebSocket. Alice's message arrives at the server, which immediately pushes it down Bob's connection. Delivery in milliseconds, no polling.",
      nodes: [n("a", "user", "Alice", 110, 200), n("s", "server", "Chat server", 480, 200, { tone: "accent" }), n("b", "user", "Bob", 850, 200)],
      edges: [e("a", "s", { plain: true }), e("s", "b", { plain: true })],
      flows: [f("a s b", "\"Hi Bob\"", { dur: 2, tone: "ok" })],
    },
    {
      title: "Scaling: users on different servers",
      text: "With millions of users you need many WebSocket servers, and Alice and Bob may be connected to different ones. Servers pass messages between each other through a **pub/sub** layer (Redis, Kafka) and a registry of who is connected where.",
      nodes: [n("a", "user", "Alice", 90, 100), n("b", "user", "Bob", 90, 300), n("w1", "server", "WS server 1", 380, 100, { sub: "Alice connected" }), n("w2", "server", "WS server 2", 380, 300, { sub: "Bob connected" }), n("ps", "cache", "Redis pub/sub", 760, 200, { tone: "accent", rows: ["channel user:bob"], w: 180 })],
      edges: [e("a", "w1", { plain: true }), e("b", "w2", { plain: true }), e("w1", "ps"), e("ps", "w2")],
      flows: [f("a w1 ps w2 b", "\"Hi Bob\"", { dur: 3, tone: "ok" })],
    },
    {
      title: "Keeping long-lived connections healthy",
      text: "Each server holds tens of thousands of open connections. Clients send **heartbeats** so dead connections are noticed, **reconnect** automatically (with backoff) after network drops, and the load balancer must support long-lived connections.",
      nodes: [n("c", "client", "Phone (on 4G)", 180, 200, { tone: "warn", sub: "network blip" }), n("lb", "lb", "Load balancer", 480, 200, { sub: "long-lived OK" }), n("w", "server", "WS server", 800, 200, { sub: "50k connections" })],
      edges: [e("c", "lb", { plain: true, dashed: true }), e("lb", "w", { plain: true })],
      flows: [f("c lb w", "ping", { at: 0, dur: 1.6, tone: "violet" }), f("w lb c", "pong", { at: 1.7, dur: 1.6, tone: "ok" }), f("c lb w", "reconnect + last msg id", { at: 3.5, dur: 1.8, tone: "warn" })],
    },
  ],
  recap: [
    "WebSockets keep one connection open so client and server can both send at any time.",
    "They start as an HTTP request with an Upgrade header; the server replies 101.",
    "Ideal for chat, games, collaboration and live dashboards.",
    "Scaling needs pub/sub between servers and tracking which server holds which user.",
    "Plan for heartbeats, reconnection with the last-seen message id, and long-lived connections at the load balancer.",
  ],
  mistakes: [
    "Using WebSockets when the server only needs to push (Server-Sent Events are simpler).",
    "Assuming both users are on the same server.",
    "No resume logic — messages sent during a reconnect are lost.",
  ],
  interview:
    "\"Each client keeps a WebSocket to a gateway fleet. A presence store in Redis maps user → gateway node. When a message is persisted, the chat service publishes it to that node, which pushes it down the socket. On reconnect, the client sends its last message id and we replay anything missed from storage.\"",
  sources: [
    { title: "Stream updates with server-sent events — web.dev", url: "https://web.dev/eventsource-basics/", note: "Includes a comparison with WebSockets." },
    { title: "SSE vs WebSockets — websocket.org", url: "https://websocket.org/comparisons/sse/", note: "When to choose each." },
  ],
};

/* ───────────── gRPC ───────────── */

export const GRPC: VisualLessonDef = {
  id: "hld-grpc",
  hook: "Fast, typed calls between services.",
  intro: {
    what: "**gRPC** is a way for one service to call a function on another service over the network as if it were a local function. You describe the available functions and their inputs/outputs in a `.proto` file, and gRPC generates the client and server code. Messages are sent in a compact binary format over HTTP/2.",
    problem: "Inside your company, hundreds of services call each other millions of times per second. With JSON over REST each call sends bulky text, every team hand-writes request/response classes, and a renamed field silently breaks another team's service at runtime. You want small, fast messages and a strict contract checked at compile time.",
    analogy: "A standard plug and socket. Both sides are manufactured to the same specification (the `.proto` contract), so anything built to it fits perfectly — and a wrong plug simply won't go in, instead of sparking later.",
    useCases: [
      "Service-to-service communication inside microservice backends (Google, Netflix, Uber, many fintechs).",
      "Low-latency, high-volume internal APIs.",
      "Streaming data between services (live updates, uploads).",
    ],
    terms: [
      { term: "RPC", meaning: "Remote Procedure Call — calling a function that runs on another machine." },
      { term: "Protocol Buffers (protobuf)", meaning: "Google's compact binary data format and schema language used by gRPC." },
      { term: ".proto file", meaning: "The contract: services, methods and message fields." },
      { term: "Stub", meaning: "Generated client code you call like a normal function." },
      { term: "HTTP/2", meaning: "Newer HTTP that runs many requests in parallel over one connection." },
      { term: "Streaming", meaning: "Sending a sequence of messages instead of a single request/response." },
    ],
  },
  scenes: [
    {
      title: "The contract comes first",
      text: "You write a `.proto` file describing the service: method names, request and response messages with typed, numbered fields. This file is the single source of truth both teams share.",
      nodes: [n("proto", "box", "order.proto", 480, 200, { tone: "accent", rows: ["service OrderService {", "  rpc GetOrder(OrderReq) returns (Order);", "}", "message Order { int64 id = 1; … }"], w: 330 })],
    },
    {
      title: "Code is generated for each language",
      text: "The gRPC tools generate a **client stub** (for the caller) and a **server interface** (for the implementer) in Java, Go, Python… Types match exactly, so mistakes show up at compile time.",
      nodes: [n("proto", "box", "order.proto", 480, 70, { tone: "accent" }), n("j", "service", "Checkout (Java)", 200, 300, { rows: ["OrderServiceStub"], w: 190 }), n("g", "service", "Orders (Go)", 760, 300, { rows: ["OrderServiceServer"], w: 190 })],
      edges: [e("proto", "j", { label: "generate" }), e("proto", "g", { label: "generate" })],
    },
    {
      title: "Call it like a local function",
      text: "In Checkout, the code is just `orderStub.getOrder(req)`. Under the hood gRPC encodes the request, sends it, and decodes the response into a typed object.",
      nodes: [n("j", "service", "Checkout service", 200, 200, { rows: ["order = stub.getOrder(id=42)"], w: 240 }), n("g", "service", "Order service", 760, 200, { rows: ["getOrder(req) { … }"], w: 200 })],
      edges: [e("j", "g")],
      flows: [f("j g", "GetOrder(42)", { dur: 1.4 }), f("g j", "Order{…}", { dur: 1.4, tone: "ok" })],
    },
    {
      title: "Smaller messages, one shared connection",
      text: "Protobuf sends field numbers and binary values instead of field names and text — typically much smaller than JSON. HTTP/2 lets many calls run in parallel over a single connection.",
      nodes: [n("j", "service", "Checkout", 180, 200), n("g", "service", "Order service", 780, 200), n("json", "box", "JSON", 480, 80, { tone: "warn", rows: ["{\"id\":42,\"status\":\"PAID\",…} 120 B"], w: 260 }), n("pb", "box", "Protobuf", 480, 320, { tone: "ok", rows: ["08 2A 10 02 … 18 B"], w: 200 })],
      edges: [e("j", "g", { label: "1 HTTP/2 connection" })],
      flows: [f("j g", "#1", { at: 0, dur: 1.2 }), f("j g", "#2", { at: 0.15, dur: 1.2, tone: "violet" }), f("j g", "#3", { at: 0.3, dur: 1.2, tone: "warn" })],
    },
    {
      title: "Streaming in either direction",
      text: "Besides single request/response, gRPC supports **server streaming** (one request, many responses — e.g. live order status), **client streaming** (upload chunks) and **bidirectional** streams.",
      nodes: [n("c", "client", "Tracking client", 200, 200), n("s", "service", "Order service", 760, 200, { tone: "accent" })],
      edges: [e("c", "s")],
      flows: [f("c s", "WatchOrder(42)", { at: 0, dur: 1.2 }), f("s c", "PACKED", { at: 1.3, dur: 1.1, tone: "ok" }), f("s c", "SHIPPED", { at: 2.3, dur: 1.1, tone: "ok" }), f("s c", "DELIVERED", { at: 3.3, dur: 1.1, tone: "ok" })],
    },
    {
      title: "REST outside, gRPC inside",
      text: "Browsers can't speak native gRPC easily and public developers expect JSON. A common design: **REST/JSON** at the edge for apps and partners, **gRPC** between internal services.",
      nodes: [n("app", "client", "Apps / partners", 100, 200), n("gw", "gateway", "API gateway", 380, 200, { tone: "accent" }), n("a", "service", "Order service", 700, 100), n("b", "service", "Payment service", 700, 300)],
      edges: [e("app", "gw", { label: "REST / JSON" }), e("gw", "a", { label: "gRPC" }), e("a", "b", { label: "gRPC" })],
      flows: [f("app gw a b", "", { dur: 2.6 })],
    },
  ],
  recap: [
    "gRPC = contract-first RPC: define services in `.proto`, generate typed client and server code.",
    "Protobuf binary messages are compact; HTTP/2 multiplexes many calls on one connection.",
    "Supports unary calls and three kinds of streaming.",
    "Best for internal service-to-service traffic; REST/JSON stays common at the public edge.",
  ],
  mistakes: [
    "Reusing or renumbering protobuf field numbers — breaks old clients.",
    "Exposing gRPC directly to browsers without grpc-web or a gateway.",
    "No deadlines on calls — always set a timeout (gRPC calls them deadlines).",
  ],
  interview:
    "\"External clients use REST through the gateway; internally services talk gRPC with protobuf contracts in a shared repo, giving compile-time checks and small payloads. Every call carries a deadline, and the order-status feed uses a server-streaming RPC.\"",
  sources: [
    { title: "Introduction to gRPC — grpc.io", url: "https://grpc.io/docs/what-is-grpc/introduction/", note: "Services, protocol buffers and generated code." },
    { title: "Introducing gRPC, a new open source HTTP/2 RPC framework — Google", url: "https://developers.googleblog.com/en/introducing-grpc-a-new-open-source-http2-rpc-framework/", note: "Why Google built it on HTTP/2." },
  ],
};

/* ───────────── Stateless vs stateful ───────────── */

export const STATELESS_STATEFUL: VisualLessonDef = {
  id: "hld-stateless-stateful",
  hook: "Why scalable servers remember nothing.",
  intro: {
    what: "A **stateful** server keeps information about users in its own memory between requests (for example, who's logged in). A **stateless** server keeps nothing between requests — every request carries what's needed, and anything that must be remembered lives in a shared store like Redis or a database.",
    problem: "You log in and server 1 stores your session in its memory. Your next request is sent by the load balancer to server 2, which has never heard of you — \"please log in again\". And if server 1 restarts during a deployment, everyone whose session lived there is logged out. Stateful servers make scaling and deploying painful.",
    analogy: "A bank where each cashier keeps customers' details in a personal notebook: you must always go back to the same cashier, and if they go home you start over. A stateless bank keeps all records in a central system, so any cashier can serve you.",
    useCases: [
      "Web and API servers behind load balancers — designed to be stateless.",
      "Auto-scaling: adding and removing servers freely.",
      "Rolling deployments with no user impact.",
      "Stateful parts that remain: databases, caches, WebSocket connection servers.",
    ],
    terms: [
      { term: "State", meaning: "Data remembered between requests — sessions, carts, progress." },
      { term: "Session", meaning: "Information about a logged-in user, identified by a cookie or token." },
      { term: "Sticky session", meaning: "Load balancer always sends a user to the same server (a workaround)." },
      { term: "Session store", meaning: "Shared storage for sessions, usually Redis." },
      { term: "JWT", meaning: "A signed token carrying the user's identity, so servers can verify it without lookup." },
      { term: "Auto-scaling", meaning: "Automatically adding or removing servers based on load." },
    ],
  },
  scenes: [
    {
      title: "Stateful: the session lives in one server's memory",
      text: "You log in on Server 1; it keeps your session in memory. The load balancer sends your next request to Server 2, which doesn't know you.",
      nodes: [n("u", "user", "You", 100, 200), n("lb", "lb", "Load balancer", 340, 200), n("s1", "server", "Server 1", 700, 100, { rows: ["session: you ✓"], w: 160 }), n("s2", "server", "Server 2", 700, 300, { tone: "bad", rows: ["session: ?"], w: 160 })],
      edges: [e("u", "lb"), e("lb", "s1"), e("lb", "s2")],
      flows: [f("u lb s1", "login", { at: 0, dur: 1.8 }), f("u lb s2", "GET /cart", { at: 2, dur: 1.8 }), f("s2 lb u", "401 please log in", { at: 3.9, dur: 1.6, tone: "bad" })],
    },
    {
      title: "Sticky sessions: a fragile workaround",
      text: "You can make the load balancer always send you to Server 1. But load becomes uneven, and when Server 1 restarts or crashes, every session on it is gone.",
      nodes: [n("u", "user", "You", 100, 200), n("lb", "lb", "Load balancer", 340, 200, { sub: "sticky: you → S1" }), n("s1", "server", "Server 1", 700, 100, { down: true, rows: ["sessions lost"], w: 160 }), n("s2", "server", "Server 2", 700, 300)],
      edges: [e("u", "lb"), e("lb", "s1", { tone: "bad", dashed: true }), e("lb", "s2", { dashed: true })],
      notes: [{ x: 520, y: 360, text: "deploy / crash = everyone on S1 logged out", tone: "bad" }],
    },
    {
      title: "Stateless: keep state in a shared store",
      text: "Servers keep nothing between requests. The session lives in **Redis**; each request carries a session id cookie (or a signed token). Any server can look it up and serve you.",
      nodes: [n("u", "user", "You", 100, 200), n("lb", "lb", "Load balancer", 330, 200), n("s1", "server", "Server 1", 610, 100, { tone: "ok" }), n("s2", "server", "Server 2", 610, 300, { tone: "ok" }), n("r", "cache", "Redis", 860, 200, { tone: "accent", rows: ["sess:9f3 → you"], w: 150 })],
      edges: [e("u", "lb"), e("lb", "s1"), e("lb", "s2"), e("s1", "r"), e("s2", "r")],
      flows: [f("u lb s2 r", "cookie sess=9f3", { dur: 2.4 }), f("r s2 lb u", "200 · your cart", { dur: 2.4, tone: "ok" })],
    },
    {
      title: "Now scaling and deploying are easy",
      text: "Add servers when traffic rises, remove them when it falls, restart them one by one for a deploy — nobody notices, because no server holds anything unique.",
      nodes: [n("lb", "lb", "Load balancer", 160, 200), n("s1", "server", "Server 1", 480, 60, { tone: "ok" }), n("s2", "server", "Server 2", 480, 160, { tone: "ok" }), n("s3", "server", "Server 3 (new)", 480, 260, { tone: "accent" }), n("s4", "server", "Server 4 (new)", 480, 355, { tone: "accent" }), n("r", "cache", "Redis", 820, 200)],
      edges: [e("lb", "s1"), e("lb", "s2"), e("lb", "s3"), e("lb", "s4"), e("s1", "r", { plain: true, dashed: true }), e("s4", "r", { plain: true, dashed: true })],
      key: "Stateless servers are interchangeable — that's what makes horizontal scaling work.",
    },
    {
      title: "Alternative: put the state in the token",
      text: "With a **JWT**, the server signs a token containing your user id and expiry. Servers just verify the signature — no lookup at all. Trade-off: you can't easily revoke a token before it expires, so keep them short-lived.",
      nodes: [n("u", "user", "You", 120, 200, { rows: ["JWT {user:42, exp:15m} ✍"], w: 210 }), n("s", "server", "Any server", 720, 200, { tone: "ok", sub: "verifies signature" })],
      edges: [e("u", "s")],
      flows: [f("u s", "Authorization: Bearer …", { dur: 1.6 }), f("s u", "200", { dur: 1.2, tone: "ok" })],
    },
    {
      title: "State doesn't disappear — it moves",
      text: "Databases, caches, queues and WebSocket servers are inherently stateful. The design goal is to **concentrate** state in a few components built to handle it (replicated, backed up) and keep everything else stateless.",
      nodes: [n("a", "server", "Stateless app tier", 220, 200, { tone: "ok", sub: "scale freely" }), n("db", "db", "Database", 650, 90, { tone: "accent", sub: "replicated" }), n("r", "cache", "Redis", 650, 200, { tone: "accent", sub: "sessions, cache" }), n("q", "queue", "Kafka", 650, 310, { tone: "accent", sub: "events" })],
      edges: [e("a", "db"), e("a", "r"), e("a", "q")],
      zones: [{ x: 540, y: 40, w: 220, h: 320, label: "stateful, carefully managed" }],
    },
  ],
  recap: [
    "Stateful servers remember users in memory; stateless servers don't remember anything between requests.",
    "Stateful servers force sticky sessions and lose data on restarts.",
    "Make app servers stateless: sessions in Redis or in signed tokens (JWT).",
    "Stateless servers can be added, removed and restarted freely.",
    "Keep state in a few purpose-built components: databases, caches, queues.",
  ],
  mistakes: [
    "Storing uploaded files or sessions on the server's local disk.",
    "Long-lived JWTs with no way to revoke them.",
    "Relying on sticky sessions as the scaling strategy.",
  ],
  interview:
    "\"App servers are stateless — the session id cookie maps to a session in Redis — so the load balancer can use any instance and we can autoscale and roll deployments freely. All durable state lives in Postgres, Redis and S3, which are replicated.\"",
  sources: [
    { title: "The Twelve-Factor App — VI. Processes", url: "https://12factor.net/processes", note: "Stateless, share-nothing processes; why sticky sessions are a smell." },
  ],
};

/* ───────────── Real-time options ───────────── */

export const REALTIME_OPTIONS: VisualLessonDef = {
  id: "hld-realtime-options",
  hook: "Four ways to get fresh data to the screen — and when to use each.",
  intro: {
    what: "When something changes on the server (a new message, a price update, a delivery location), there are four common ways to get it to the user's screen: **short polling**, **long polling**, **Server-Sent Events (SSE)** and **WebSockets**. They trade simplicity against speed and efficiency.",
    problem: "HTTP lets clients ask, but servers can't start a conversation. Your food-delivery app must show the rider moving, your notification bell must light up, your chat must deliver instantly. Pick the wrong technique and you either show stale data, drain batteries, or build complex infrastructure you didn't need.",
    analogy: "Waiting for a parcel. Short polling: checking the door every minute. Long polling: standing at the door until the courier arrives, then going back to wait again. SSE: the courier company texts you updates. WebSocket: an open phone call with the courier — you can talk both ways.",
    useCases: [
      "Short polling: dashboards that refresh every 30 s, order status pages.",
      "Long polling: older chat systems, fallback when WebSockets are blocked.",
      "SSE: notifications, live scores, stock tickers, AI text streaming.",
      "WebSockets: chat, multiplayer games, collaborative editing.",
    ],
    terms: [
      { term: "Polling", meaning: "The client repeatedly asks the server if anything changed." },
      { term: "Long polling", meaning: "The server holds the request open until there is news (or a timeout)." },
      { term: "SSE", meaning: "Server-Sent Events — one long HTTP response the server keeps writing events into." },
      { term: "WebSocket", meaning: "A persistent two-way connection." },
      { term: "Latency", meaning: "Delay between the change happening and the user seeing it." },
    ],
  },
  scenes: [
    {
      title: "Short polling: ask every few seconds",
      text: "The client asks \"anything new?\" on a timer. Simple and works everywhere, but most answers are \"no\" (wasted requests), and updates arrive up to one interval late.",
      nodes: [n("c", "client", "App", 180, 200, { sub: "every 3 s" }), n("s", "server", "Server", 760, 200)],
      edges: [e("c", "s")],
      flows: [f("c s c", "new? → no", { at: 0, dur: 1.2, tone: "dim" }), f("c s c", "new? → no", { at: 1.4, dur: 1.2, tone: "dim" }), f("c s c", "new? → yes!", { at: 2.8, dur: 1.2, tone: "ok" })],
    },
    {
      title: "Long polling: the server waits before answering",
      text: "The client asks, and the server **holds the request open** until there's news (or ~30 s pass). The client immediately asks again. Near-instant updates with plain HTTP, but each update costs a new request.",
      nodes: [n("c", "client", "App", 180, 200), n("s", "server", "Server", 760, 200, { rows: ["holding request…"], w: 170 })],
      edges: [e("c", "s")],
      flows: [f("c s", "new? (wait)", { at: 0, dur: 1.2 }), f("s c", "message!", { at: 3, dur: 1.2, tone: "ok" }), f("c s", "new? (wait)", { at: 4.3, dur: 1.2 })],
    },
    {
      title: "Server-Sent Events: one stream, server → client",
      text: "The client opens one HTTP request; the server keeps the response open and writes events into it whenever they happen. Built into browsers (`EventSource`), auto-reconnects — but one direction only.",
      nodes: [n("c", "client", "Browser", 180, 200, { sub: "EventSource" }), n("s", "server", "Server", 760, 200, { tone: "accent" })],
      edges: [e("s", "c", { label: "text/event-stream", tone: "accent" })],
      flows: [f("c s", "GET /events", { at: 0, dur: 1.1 }), f("s c", "score 1–0", { at: 1.3, dur: 1.1, tone: "ok" }), f("s c", "score 2–0", { at: 2.6, dur: 1.1, tone: "ok" }), f("s c", "full time", { at: 3.9, dur: 1.1, tone: "ok" })],
    },
    {
      title: "WebSockets: two-way, any time",
      text: "A persistent connection where both client and server can send whenever they like. Best for truly interactive features — but more work to scale and operate.",
      nodes: [n("c", "client", "App", 180, 200), n("s", "server", "Server", 760, 200, { tone: "accent" })],
      edges: [e("c", "s", { plain: true, tone: "accent" })],
      flows: [f("c s", "move ←", { at: 0, dur: 1 }), f("s c", "enemy at (4,7)", { at: 0.5, dur: 1, tone: "ok" }), f("c s", "fire!", { at: 1.2, dur: 1 }), f("s c", "hit +10", { at: 1.7, dur: 1, tone: "ok" })],
    },
    {
      title: "How to choose",
      text: "Ask two questions: **how fresh** must it be, and **who needs to send**? Minutes-old is fine → poll. Server pushes only → SSE. Both sides chat constantly → WebSocket. Long polling is mainly a fallback.",
      nodes: [n("p", "box", "Short polling", 160, 110, { rows: ["freshness: seconds+", "simplest"], w: 190 }), n("lp", "box", "Long polling", 160, 290, { rows: ["near real-time", "fallback option"], w: 190 }), n("sse", "box", "SSE", 520, 110, { tone: "accent", rows: ["server → client", "notifications, feeds"], w: 200 }), n("ws", "box", "WebSocket", 520, 290, { tone: "violet", rows: ["two-way", "chat, games, editing"], w: 200 }), n("q", "user", "You decide", 850, 200, { sub: "freshness? direction?" })],
      edges: [e("q", "sse", { dashed: true }), e("q", "ws", { dashed: true })],
    },
    {
      title: "Real products mix them",
      text: "A food-delivery app might use SSE (or push notifications) for order-status changes, a WebSocket for live chat with the rider, and simple polling every 30 s for the restaurant list.",
      nodes: [n("app", "client", "Delivery app", 140, 200), n("st", "server", "Order status", 640, 80, { sub: "SSE" }), n("ch", "server", "Rider chat", 640, 200, { sub: "WebSocket" }), n("li", "server", "Restaurant list", 640, 320, { sub: "poll / 30 s" })],
      edges: [e("st", "app"), e("app", "ch", { plain: true }), e("app", "li")],
      flows: [f("st app", "OUT FOR DELIVERY", { at: 0, dur: 1.6, tone: "ok" }), f("app ch", "\"near gate 2\"", { at: 0.8, dur: 1.4, tone: "violet" }), f("app li", "refresh", { at: 1.6, dur: 1.4, tone: "dim" })],
    },
  ],
  recap: [
    "Short polling: simple, wasteful, delayed by the interval.",
    "Long polling: near real-time over plain HTTP, one request per update.",
    "SSE: one-way server push over HTTP, auto-reconnect, great for feeds and notifications.",
    "WebSockets: two-way and low-latency, more to scale and operate.",
    "Choose by freshness needed and direction of messages; mixing is normal.",
  ],
  mistakes: [
    "Reaching for WebSockets when the server only needs to push.",
    "Polling every second from millions of clients.",
    "Forgetting mobile apps in the background can't keep connections — use push notifications there.",
  ],
  interview:
    "\"Order status only flows server → client, so I'd use SSE with the last event id for resume; chat with the rider needs two-way messaging, so that's a WebSocket. When the app is backgrounded we fall back to push notifications.\"",
  sources: [
    { title: "Using SSE instead of WebSockets for unidirectional data flow — Smashing Magazine", url: "https://smashingmagazine.com/2018/02/sse-websockets-data-flow-http2", note: "Polling, long polling, WebSockets and SSE compared on a real case." },
    { title: "Stream updates with server-sent events — web.dev", url: "https://web.dev/eventsource-basics/" },
    { title: "SSE vs WebSockets — websocket.org", url: "https://websocket.org/comparisons/sse/" },
  ],
};

export const FUNDAMENTALS_3 = [WEBSOCKETS, GRPC, STATELESS_STATEFUL, REALTIME_OPTIONS];
