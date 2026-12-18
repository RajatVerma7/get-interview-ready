import type { VisualLessonDef } from "../schema.ts";
import { e, f, n } from "./helpers.ts";

/* ───────────── Client–server ───────────── */

export const CLIENT_SERVER: VisualLessonDef = {
  id: "hld-client-server",
  hook: "The shape of almost every app you'll ever design.",
  intro: {
    what: "In the **client–server** model, one program (the **client** — your browser or phone app) *asks* for something, and another program running on a computer elsewhere (the **server**) *does the work and answers*. The client shows things to the user; the server holds the data and the business rules.",
    problem: "Your phone can't store every product on Flipkart, every user's orders, or calculate prices with live discounts — and you wouldn't want every phone to have a copy of everyone's data anyway. So the data and logic live in one central place that many devices can reach over the Internet.",
    analogy: "A restaurant. You (the client) read the menu and place an order. The kitchen (the server) has the ingredients and the recipes, cooks, and sends the dish back. You never walk into the kitchen; you only talk through the waiter using an agreed format — the order slip.",
    useCases: [
      "Every website: the browser is the client, the web server is the server.",
      "Mobile apps calling their backend APIs (Swiggy, Paytm, Instagram).",
      "Services calling other services — the caller is the client in that conversation.",
    ],
    terms: [
      { term: "Client", meaning: "The program that sends a request — browser, mobile app, or another service." },
      { term: "Server", meaning: "The program that waits for requests, does the work and sends a response." },
      { term: "Request", meaning: "What the client sends: an action, an address (URL), headers and maybe data." },
      { term: "Response", meaning: "What the server sends back: a status code, headers and data." },
      { term: "HTTP", meaning: "The common language web clients and servers use for requests and responses." },
      { term: "Status code", meaning: "A number in the response: 200 = OK, 404 = not found, 500 = server error." },
    ],
  },
  scenes: [
    {
      title: "The client asks, the server answers",
      text: "You open a product page. Your browser (**client**) sends a **request** — \"give me product 7\". The **server** looks it up and sends back a **response** with the data. That's one round trip.",
      nodes: [n("c", "client", "Browser (client)", 150, 200), n("s", "server", "Shop server", 760, 200)],
      edges: [e("c", "s", { label: "Internet" })],
      flows: [f("c s", "GET /products/7", { dur: 1.8 }), f("s c", "200 OK · {name, price}", { dur: 1.8, tone: "ok" })],
    },
    {
      title: "What's inside a request and a response",
      text: "A request says **what to do** (the method, like GET), **to what** (the path), plus extra details called **headers** (who you are, what format you want). The response starts with a **status code** (200 means success), then headers, then the body (often JSON).",
      nodes: [n("req", "client", "Request", 230, 200, { rows: ["GET /products/7", "Host: shop.in", "Accept: application/json"], w: 230 }), n("res", "server", "Response", 720, 200, { rows: ["200 OK", "Content-Type: application/json", "{ \"name\": \"Shoes\", \"price\": 1999 }"], w: 270 })],
      edges: [e("req", "res")],
      flows: [f("req res", "request", { dur: 1.6 }), f("res req", "response", { dur: 1.6, tone: "ok" })],
    },
    {
      title: "Many clients, one service",
      text: "The same server answers the website, the Android app, the iPhone app — even other companies' systems. Each is just a client speaking the same request/response language.",
      nodes: [n("w", "client", "Website", 130, 80), n("a", "client", "Android app", 130, 200), n("i", "client", "iPhone app", 130, 320), n("s", "server", "Shop server", 700, 200)],
      edges: [e("w", "s"), e("a", "s"), e("i", "s")],
      flows: [f("w s", "GET", { at: 0 }), f("a s", "POST", { at: 0.5, tone: "violet" }), f("i s", "GET", { at: 1 })],
    },
    {
      title: "The server does the real work",
      text: "To answer, the server may run business rules and talk to other things it owns — a database for stored data, a cache for speed. The client never sees these; it only sees the final response.",
      nodes: [n("c", "client", "Browser", 110, 200), n("s", "server", "Shop server", 450, 200, { tone: "accent", sub: "business logic" }), n("db", "db", "Database", 800, 110), n("ca", "cache", "Cache", 800, 300)],
      edges: [e("c", "s"), e("s", "db"), e("s", "ca")],
      flows: [f("c s", "GET /cart", { dur: 1.2 }), f("s ca", "lookup", { dur: 1 }), f("s db", "SELECT", { dur: 1 }), f("s c", "200 · cart", { dur: 1.2, tone: "ok" })],
      zones: [{ x: 360, y: 30, w: 580, h: 340, label: "server side (hidden from the user)" }],
    },
    {
      title: "The client always starts the conversation",
      text: "In plain HTTP the server can't suddenly call your browser — it can only answer. If the server has news (a new chat message, an order update), it must wait to be asked. Real-time tools like **WebSockets** and **Server-Sent Events** exist to get around this.",
      nodes: [n("c", "client", "Browser", 150, 200), n("s", "server", "Server", 760, 200, { tone: "warn", sub: "has a new message" })],
      edges: [e("c", "s")],
      flows: [f("s c", "push? ✕ not possible", { dur: 2, tone: "bad" }), f("c s", "anything new?", { dur: 1.4 }), f("s c", "yes: 1 message", { dur: 1.4, tone: "ok" })],
    },
    {
      title: "Where this goes next",
      text: "Real systems put more pieces between client and server — DNS to find the server, a load balancer to spread traffic, many server copies, caches and databases. Every one of them still follows the same idea: something asks, something answers.",
      nodes: [n("c", "client", "Client", 90, 200), n("dns", "dns", "DNS", 280, 80), n("lb", "lb", "Load balancer", 300, 260), n("s1", "server", "App server 1", 560, 170), n("s2", "server", "App server 2", 560, 320), n("db", "db", "Database", 840, 240)],
      edges: [e("c", "dns", { dashed: true }), e("c", "lb"), e("lb", "s1"), e("lb", "s2"), e("s1", "db"), e("s2", "db")],
      flows: [f("c lb s1 db", "request", { dur: 2.4 }), f("db s1 lb c", "response", { dur: 2.4, tone: "ok" })],
    },
  ],
  recap: [
    "Client = asks (browser, app, another service). Server = does the work and answers.",
    "A request has a method, a path, headers and maybe a body; a response has a status code, headers and a body.",
    "One server can serve many kinds of clients because they all speak HTTP.",
    "Data and business rules live on the server side, out of the user's reach.",
    "In plain HTTP the client always starts; real-time push needs extra techniques.",
  ],
  mistakes: [
    "Putting important rules (prices, permissions) only in the client — anyone can change client code.",
    "Thinking 'server' means one physical machine — it's a role; it can be thousands of machines.",
    "Forgetting the network is slow and can fail between client and server.",
  ],
  interview:
    "\"Clients — web and mobile — talk to our backend over HTTPS using a JSON API. All business logic and data stay server-side; clients just render. Behind the API we'll have stateless app servers, a cache and a database, which I'll scale independently.\"",
  sources: [
    { title: "Client-server overview — MDN", url: "https://developer.mozilla.org/docs/Learn/Server-side/First_steps/Client-Server_overview", note: "Requests, responses and status codes with real examples." },
    { title: "A typical HTTP session — MDN", url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Session", note: "Connection, request, response — and why servers can't push." },
  ],
};

/* ───────────── Monolith vs microservices ───────────── */

export const MONOLITH_MICROSERVICES: VisualLessonDef = {
  id: "hld-monolith-microservices",
  hook: "One big app or many small ones — and what each really costs.",
  intro: {
    what: "A **monolith** is one application that contains every feature (users, orders, payments, search) and is deployed as a single unit. **Microservices** split those features into separate small applications that run independently and talk to each other over the network.",
    problem: "Your startup's single app is now worked on by 200 engineers. Every release needs everyone's changes to be ready. A bug in the search code crashes checkout too. Search needs 10× more servers than the rest, but you can only scale the whole app. Splitting it up fixes these — but brings new problems of its own.",
    analogy: "A monolith is a big joint family in one house: easy to talk (just shout across the room), but one kitchen fire affects everyone and renovating one room disturbs the whole house. Microservices are separate flats in a building: each family is independent, but now you need phones, a building manager and rules to coordinate.",
    useCases: [
      "Monolith: early startups, small teams, products still finding their shape.",
      "Microservices: large companies (Amazon, Netflix, Uber, Swiggy) with many teams owning separate areas.",
      "Hybrid: a 'modular monolith' with clean internal boundaries, split later where needed.",
    ],
    terms: [
      { term: "Monolith", meaning: "One codebase, one deployable application containing all features." },
      { term: "Microservice", meaning: "A small, independently deployable service owning one business area." },
      { term: "Deploy", meaning: "Releasing a new version of code to production." },
      { term: "Service boundary", meaning: "The line deciding which data and logic belong to which service." },
      { term: "Database per service", meaning: "Each microservice owns its own data; others ask via its API." },
      { term: "Network call", meaning: "One service asking another over the network — slower and can fail." },
    ],
  },
  scenes: [
    {
      title: "A monolith: everything in one application",
      text: "All features live in one codebase and run as one process, sharing one database. Calling another feature is just a function call — fast and simple.",
      nodes: [n("c", "client", "Users", 110, 200), n("m", "server", "Shop app (monolith)", 450, 200, { tone: "accent", rows: ["Users module", "Orders module", "Payments module", "Search module"], w: 230 }), n("db", "db", "One database", 810, 200)],
      edges: [e("c", "m"), e("m", "db")],
      flows: [f("c m", "checkout", { dur: 1.2 }), f("m db", "1 transaction", { dur: 1.2, tone: "ok" })],
    },
    {
      title: "Growing pains of a big monolith",
      text: "With many teams, one bug can crash everything, every release waits for everyone, and if Search needs more capacity you must run more copies of the *whole* app.",
      nodes: [n("m", "server", "Shop app (monolith)", 300, 200, { tone: "bad", rows: ["Users", "Orders", "Payments", "Search ✕ bug"], w: 210 }), n("t", "user", "12 teams", 740, 80, { sub: "1 shared release" }), n("x", "server", "+ 9 copies of everything", 740, 300, { tone: "warn", sub: "just for search load" })],
      edges: [e("t", "m", { dashed: true }), e("m", "x", { dashed: true, tone: "warn" })],
      notes: [{ x: 300, y: 330, text: "search bug → checkout down too", tone: "bad" }],
    },
    {
      title: "Microservices: split by business area",
      text: "Each area becomes its own service with its **own database**. Teams own services end to end. Services talk through APIs or events, never by reading each other's tables.",
      nodes: [n("c", "client", "Users", 90, 200), n("u", "service", "User service", 390, 60), n("o", "service", "Order service", 390, 160), n("p", "service", "Payment service", 390, 260), n("s", "service", "Search service", 390, 355), n("du", "db", "users DB", 760, 60), n("do", "db", "orders DB", 760, 160), n("dp", "db", "payments DB", 760, 260), n("ds", "db", "search index", 760, 355)],
      edges: [e("c", "u"), e("c", "o"), e("c", "p"), e("c", "s"), e("u", "du"), e("o", "do"), e("p", "dp"), e("s", "ds")],
      flows: [f("c o do", "order", { dur: 1.8 })],
    },
    {
      title: "Benefit: deploy and scale each part independently",
      text: "Search gets 5 instances because it's busy; payments ships a fix at 3 pm without waiting for anyone; a crash in search doesn't take checkout down.",
      nodes: [n("o", "service", "Order service", 230, 110, { tone: "ok", badge: "×2" }), n("p", "service", "Payment service", 230, 290, { tone: "ok", badge: "v1.8 → v1.9" }), n("s1", "service", "Search #1", 700, 60, { tone: "accent" }), n("s2", "service", "Search #2", 700, 140, { tone: "accent" }), n("s3", "service", "Search #3", 700, 220, { tone: "accent" }), n("s4", "service", "Search #4", 700, 300, { tone: "accent" }), n("s5", "service", "Search #5", 700, 375, { tone: "accent" })],
      key: "Independence is the whole point — for teams and for scaling.",
    },
    {
      title: "Cost: everything is now a network call",
      text: "Checkout used to be one function call and one database transaction. Now Order calls Payment over the network — it can be slow or fail, and there's no single transaction across both databases. You need timeouts, retries, sagas, tracing and much more operational work.",
      nodes: [n("o", "service", "Order service", 220, 200), n("p", "service", "Payment service", 560, 200, { tone: "bad", sub: "timeout" }), n("i", "service", "Inventory service", 860, 200)],
      edges: [e("o", "p", { tone: "bad" }), e("p", "i", { dashed: true })],
      flows: [f("o p", "charge ₹1,999", { dur: 2.2, tone: "warn" }), f("p o", "504 timeout", { dur: 1.2, tone: "bad" })],
      notes: [{ x: 560, y: 120, text: "charged or not? 🤔", tone: "bad" }],
    },
    {
      title: "Start simple, split when it hurts",
      text: "Many teams start with a **modular monolith** — one deployable, but with clean internal boundaries — and pull out a service when a specific part needs independent scaling or a separate team. Splitting too early buys all the costs before any of the benefits.",
      nodes: [n("m", "server", "Modular monolith", 260, 200, { tone: "accent", rows: ["users/ (clean API)", "orders/ (clean API)", "payments/ (clean API)"], w: 220 }), n("s", "service", "Search service", 730, 200, { tone: "ok", sub: "extracted when needed" })],
      edges: [e("m", "s", { label: "split out" })],
      flows: [f("m s", "search API", { dur: 1.6, tone: "ok" })],
    },
  ],
  recap: [
    "Monolith: one deployable, simple calls and transactions, but teams and scaling are coupled.",
    "Microservices: independent deploys, scaling and failure isolation, at the price of network calls and distributed data.",
    "Each microservice should own its data; sharing a database defeats the purpose.",
    "Split along business boundaries (orders, payments), not technical layers (controllers, DAOs).",
    "A modular monolith is a strong default; extract services where there's a clear reason.",
  ],
  mistakes: [
    "Microservices from day one with a 4-person team.",
    "Several services reading and writing the same database tables ('distributed monolith').",
    "Ignoring network failure — no timeouts, retries or idempotency between services.",
  ],
  interview:
    "\"I'd split by business capability — orders, payments, catalog, search — each owning its own database and exposing an API or events. Search scales separately because its load is 10× the rest. I'd keep the number of services small and avoid synchronous chains: order placement publishes an event that payment and inventory consume.\"",
  sources: [
    { title: "Microservices — James Lewis & Martin Fowler", url: "https://www.martinfowler.com/articles/microservices.html", note: "The article that defined the style, monolith comparison included." },
    { title: "Microservices Guide (incl. 'Monolith First') — Martin Fowler", url: "https://www.martinfowler.com/microservices/", note: "When microservices are — and aren't — worth it." },
  ],
};

/* ───────────── REST APIs ───────────── */

export const REST: VisualLessonDef = {
  id: "hld-rest",
  hook: "The most common way services expose their data.",
  intro: {
    what: "A **REST API** is a set of web addresses (URLs) that represent things in your system — users, orders, products — and you act on them with standard HTTP **methods**: GET to read, POST to create, PUT/PATCH to update, DELETE to remove. Responses usually come back as JSON.",
    problem: "Your mobile app, website and partner companies all need to read and change orders. If every team invents its own style (`/getOrderNow`, `/do_create_order?id=`), nobody can guess how anything works and mistakes multiply. REST gives everyone one predictable pattern built on what HTTP already offers.",
    analogy: "A library catalogue system. Every book has a shelf address (`/books/42`). You can *look* at it (GET), *add* a new book (POST to `/books`), *replace its record* (PUT) or *remove* it (DELETE). The same few actions work on every kind of item.",
    useCases: [
      "Public APIs: Stripe, GitHub, Razorpay, Google Maps.",
      "Backends for web and mobile apps.",
      "Communication between microservices (gRPC is the common alternative internally).",
    ],
    terms: [
      { term: "Resource", meaning: "A thing exposed by the API, identified by a URL — e.g. `/orders/123`." },
      { term: "HTTP method", meaning: "The action: GET read, POST create, PUT replace, PATCH change part, DELETE remove." },
      { term: "Status code", meaning: "Result number: 200 OK, 201 Created, 400 bad input, 404 not found, 500 server error." },
      { term: "JSON", meaning: "A simple text format for data: `{ \"id\": 1, \"total\": 499 }`." },
      { term: "Idempotent", meaning: "Doing it twice has the same effect as once (GET, PUT, DELETE are; POST usually isn't)." },
      { term: "Stateless", meaning: "Each request carries everything needed (e.g. auth token); the server keeps no conversation memory." },
    ],
  },
  scenes: [
    {
      title: "Everything is a resource with an address",
      text: "Design URLs around **nouns** (things), not actions: `/users/42`, `/orders`, `/orders/9001/items`. The HTTP method supplies the verb.",
      nodes: [n("c", "client", "App", 110, 200), n("api", "server", "Shop API", 480, 200, { tone: "accent", rows: ["/users/42", "/orders", "/orders/9001/items"], w: 210 }), n("bad", "box", "Avoid", 830, 200, { tone: "bad", rows: ["/getUser?id=42", "/createOrderNow"], w: 180 })],
      edges: [e("c", "api")],
      flows: [f("c api", "GET /users/42", { dur: 1.4 }), f("api c", "{ id: 42, … }", { dur: 1.4, tone: "ok" })],
    },
    {
      title: "Methods say what to do",
      text: "Same address, different action: **GET** reads, **POST** creates a new item in a collection, **PUT** replaces, **PATCH** changes some fields, **DELETE** removes.",
      nodes: [n("c", "client", "App", 110, 200), n("api", "server", "/orders", 560, 200, { tone: "accent", w: 170 })],
      edges: [e("c", "api")],
      flows: [f("c api", "GET /orders", { at: 0, dur: 1.4 }), f("c api", "POST /orders", { at: 1, dur: 1.4, tone: "violet" }), f("c api", "PATCH /orders/9001", { at: 2, dur: 1.4, tone: "warn" }), f("c api", "DELETE /orders/9001", { at: 3, dur: 1.4, tone: "bad" })],
    },
    {
      title: "Status codes tell the client what happened",
      text: "**2xx** success (200 OK, 201 Created), **4xx** the client did something wrong (400 bad data, 401 not logged in, 404 not found, 429 too many requests), **5xx** the server failed (500, 503). Clients decide what to do from the code.",
      nodes: [n("c", "client", "App", 110, 200), n("api", "server", "Shop API", 560, 200, { tone: "accent" })],
      edges: [e("c", "api")],
      flows: [f("api c", "201 Created", { at: 0, dur: 1.3, tone: "ok" }), f("api c", "400 missing address", { at: 1.1, dur: 1.3, tone: "warn" }), f("api c", "404 not found", { at: 2.2, dur: 1.3, tone: "warn" }), f("api c", "503 try later", { at: 3.3, dur: 1.3, tone: "bad" })],
    },
    {
      title: "Stateless: every request stands alone",
      text: "The server doesn't remember earlier requests. Each one carries what it needs — like `Authorization: Bearer <token>`. That's why any of many identical servers can answer it.",
      nodes: [n("c", "client", "App", 110, 200), n("lb", "lb", "Load balancer", 380, 200), n("s1", "server", "API server 1", 720, 100), n("s2", "server", "API server 2", 720, 300)],
      edges: [e("c", "lb"), e("lb", "s1"), e("lb", "s2")],
      flows: [f("c lb s1", "GET /cart + token", { at: 0, dur: 2 }), f("c lb s2", "GET /orders + token", { at: 1.2, dur: 2, tone: "violet" })],
    },
    {
      title: "Retries and idempotency",
      text: "Networks fail, so clients retry. Retrying **GET, PUT, DELETE** is safe — same result. Retrying **POST /payments** could charge twice, so clients send an **Idempotency-Key**; the server remembers it and returns the first result for duplicates.",
      nodes: [n("c", "client", "App", 110, 200), n("api", "server", "Payments API", 480, 200, { tone: "accent", rows: ["key abc-123 → payment #77"], w: 220 }), n("db", "db", "Database", 820, 200, { rows: ["payment #77 (once)"], w: 170 })],
      edges: [e("c", "api"), e("api", "db")],
      flows: [f("c api db", "POST key=abc-123", { at: 0, dur: 2 }), f("c api", "retry key=abc-123", { at: 2.2, dur: 1.4, tone: "warn" }), f("api c", "same result #77", { at: 3.6, dur: 1.4, tone: "ok" })],
    },
    {
      title: "Big lists and changing APIs",
      text: "Never return a million rows: **paginate** (`?limit=20&cursor=…`). When you must break compatibility, add a **version** (`/v2/orders`) so old apps keep working.",
      nodes: [n("c", "client", "App", 110, 200), n("api", "server", "Shop API", 520, 200, { tone: "accent", rows: ["GET /v1/orders?limit=20", "→ 20 items + next_cursor"], w: 250 })],
      edges: [e("c", "api")],
      flows: [f("c api", "page 1", { at: 0, dur: 1.2 }), f("api c", "20 items", { at: 1.2, dur: 1.2, tone: "ok" }), f("c api", "cursor=…", { at: 2.4, dur: 1.2 }), f("api c", "next 20", { at: 3.6, dur: 1.2, tone: "ok" })],
    },
  ],
  recap: [
    "Resources are nouns with URLs; HTTP methods are the verbs.",
    "Use status codes correctly: 2xx success, 4xx client error, 5xx server error.",
    "Stateless requests let any server answer — that's what makes REST APIs easy to scale.",
    "Make retries safe: GET/PUT/DELETE are idempotent; use idempotency keys for POSTs that create or charge.",
    "Paginate large collections and version breaking changes.",
  ],
  mistakes: [
    "Verbs in URLs (`/createOrder`) and returning 200 for errors.",
    "No pagination on list endpoints.",
    "POST endpoints for payments without idempotency — retries cause double charges.",
  ],
  interview:
    "\"The API is resource-based: `POST /orders` creates an order and returns 201 with its id, `GET /orders/{id}` reads it, `GET /users/{id}/orders?cursor=` lists with cursor pagination. Requests carry a bearer token so servers stay stateless, and `POST /payments` requires an Idempotency-Key so client retries can't double-charge.\"",
  sources: [
    { title: "Best practices for RESTful web API design — Azure Architecture Center", url: "https://learn.microsoft.com/en-us/azure/architecture/best-practices/api-design", note: "Resources, methods, status codes, pagination, versioning." },
    { title: "Overview of HTTP — MDN", url: "https://developer.mozilla.org/docs/Web/HTTP/Overview" },
  ],
};

export const FUNDAMENTALS_1 = [CLIENT_SERVER, MONOLITH_MICROSERVICES, REST];
