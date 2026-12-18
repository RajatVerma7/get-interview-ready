import type { VisualLessonDef } from "../schema.ts";
import { e, f, n } from "./helpers.ts";

export const HLD_DESIGN_FRAMEWORK: VisualLessonDef = {
  id: "hld-design-framework",
  hook: "A repeatable 45-minute plan for any system design question.",
  intro: {
    what: "The **design framework** is a fixed order of steps you follow for *any* system design question: clarify requirements → estimate scale → define the API → sketch the high-level design → design the data model → deep-dive into the hardest parts → find bottlenecks and failure cases → summarise trade-offs. It turns an open question into a structured conversation.",
    problem: "\"Design WhatsApp\" is huge and vague. Without a plan, candidates jump into Kafka partitions in minute 3, forget the main read path, run out of time, or design something the interviewer didn't ask for. The interviewer is scoring your *process* as much as your answer — a framework keeps you on track and shows senior-level thinking.",
    analogy: "A doctor's consultation: symptoms and history first (requirements), measurements (scale), a likely diagnosis (high-level design), specific tests on the worrying parts (deep dives), then the treatment plan with risks (trade-offs). No good doctor prescribes surgery in the first minute.",
    useCases: [
      "Every HLD/system design interview at Google, Meta, Amazon and product companies.",
      "Design reviews and architecture documents at work.",
      "Breaking down any new feature before writing code.",
    ],
    terms: [
      { term: "Functional requirements", meaning: "What the system must do (post a photo, follow a user)." },
      { term: "Non-functional requirements", meaning: "How well: latency, availability, consistency, scale, cost." },
      { term: "Back-of-the-envelope estimate", meaning: "Quick maths for QPS, storage and bandwidth to size the design." },
      { term: "QPS", meaning: "Queries (requests) per second; peak is usually 2–10× the average." },
      { term: "Deep dive", meaning: "Detailed design of the 1–3 hardest or most important components." },
      { term: "Bottleneck", meaning: "The part that limits throughput or fails first as load grows." },
    ],
  },
  scenes: [
    {
      title: "Step 1 · Clarify requirements (≈5 min)",
      text: "Ask questions before drawing anything. Which features are in scope? Who are the users and how many? What matters most — latency, consistency, availability? Write the agreed list on the board; it becomes your checklist.",
      nodes: [n("q", "user", "You ask", 200, 200, { rows: ["Which features?", "How many users?", "Read or write heavy?", "Consistency needs?"], w: 220 }), n("fr", "box", "Functional", 640, 110, { tone: "accent", rows: ["post photo", "follow", "view feed"], w: 180 }), n("nfr", "box", "Non-functional", 640, 300, { tone: "violet", rows: ["feed < 200 ms", "99.99% available", "eventual OK for feed"], w: 210 })],
      edges: [e("q", "fr"), e("q", "nfr")],
    },
    {
      title: "Step 2 · Estimate scale (≈5 min)",
      text: "Turn users into numbers: daily active users → requests/second (÷ ~100,000 seconds/day), × peak factor; data per item × items/day × retention → storage. The numbers tell you whether one database is enough or you need caching and sharding.",
      nodes: [n("dau", "box", "500M DAU", 160, 200, { rows: ["2 posts/day", "100 feed views/day"], w: 190 }), n("qps", "box", "Traffic", 480, 110, { rows: ["writes ≈ 12k/s", "reads ≈ 600k/s (peak ×3)"], w: 220 }), n("st", "box", "Storage", 480, 300, { rows: ["1B posts/day × 300 KB", "≈ 300 TB/day (media)"], w: 220 }), n("dec", "box", "Implication", 820, 200, { tone: "accent", rows: ["read-heavy → cache feeds", "media → object store + CDN"], w: 230 })],
      edges: [e("dau", "qps"), e("dau", "st"), e("qps", "dec"), e("st", "dec")],
    },
    {
      title: "Step 3 · Define the API (≈3 min)",
      text: "List the main endpoints with inputs and outputs. It pins down exactly what the system does and gives names to the flows you'll design.",
      nodes: [n("api", "server", "Public API", 480, 200, { tone: "accent", rows: ["POST /v1/posts {media, caption}", "POST /v1/users/{id}/follow", "GET  /v1/feed?cursor=…", "GET  /v1/posts/{id}"], w: 320 })],
    },
    {
      title: "Step 4 · High-level design (≈10 min)",
      text: "Draw the main boxes and arrows that satisfy the requirements end to end: clients, load balancer, stateless services, databases, cache, queue, object storage, CDN. Walk through one write and one read across the diagram.",
      nodes: [n("c", "client", "Clients", 80, 200), n("cdn", "cdn", "CDN", 250, 80), n("lb", "lb", "LB / Gateway", 260, 260), n("ps", "service", "Post service", 480, 160), n("fs", "service", "Feed service", 480, 330), n("db", "db", "Posts DB", 720, 80), n("q", "queue", "Kafka", 720, 220), n("r", "cache", "Feed cache", 720, 340), n("s3", "box", "Object store", 880, 80, { w: 150 })],
      edges: [e("c", "cdn"), e("c", "lb"), e("lb", "ps"), e("lb", "fs"), e("ps", "db"), e("ps", "q"), e("ps", "s3"), e("fs", "r")],
      flows: [f("c lb ps db", "new post", { at: 0, dur: 2.4 }), f("c lb fs r", "read feed", { at: 1.2, dur: 2.4, tone: "ok" })],
    },
    {
      title: "Step 5 · Data model (≈5 min)",
      text: "Pick storage per data type and justify it: relational for users and relationships needing joins/transactions, wide-column or key-value for huge append-heavy data, object storage for media. Show key tables and the partition key.",
      nodes: [n("u", "db", "users (Postgres)", 230, 110, { rows: ["id PK, name, …"], w: 190 }), n("fol", "db", "follows (Postgres)", 230, 300, { rows: ["follower_id, followee_id"], w: 220 }), n("p", "db", "posts (Cassandra)", 700, 110, { rows: ["PK user_id, post_id DESC"], w: 230 }), n("m", "box", "media (S3)", 700, 300, { rows: ["key = post_id/size"], w: 190 })],
    },
    {
      title: "Step 6 · Deep dive the hardest parts (≈10 min)",
      text: "Pick 1–3 components that make or break the design and go deep — usually where the interviewer nudges you. For a feed: fan-out on write vs on read, the celebrity problem, cache layout.",
      nodes: [n("ps", "service", "Post service", 160, 200), n("q", "queue", "Kafka", 380, 200), n("fo", "worker", "Fan-out workers", 600, 200, { tone: "accent" }), n("r", "cache", "Followers' feeds", 860, 110), n("cel", "user", "Celebrity (50M)", 860, 300, { tone: "warn", sub: "pull on read instead" })],
      edges: [e("ps", "q"), e("q", "fo"), e("fo", "r"), e("fo", "cel", { dashed: true, tone: "warn" })],
      flows: [f("ps q fo r", "post id", { dur: 2.4, tone: "violet" })],
    },
    {
      title: "Step 7 · Bottlenecks, failures, trade-offs (≈5 min)",
      text: "Walk through what breaks first and what happens when components fail: hot keys, cache down, a region outage, queue backlog. State the trade-offs you made (consistency vs latency, push vs pull) and what you'd monitor. Finish with a 30-second summary.",
      nodes: [n("hk", "box", "Hot keys", 200, 100, { tone: "warn", sub: "celebrity posts" }), n("cd", "cache", "Cache down", 200, 300, { tone: "bad", sub: "rate-limit DB fallback" }), n("rg", "region", "Region outage", 520, 100, { tone: "bad", sub: "failover via DNS" }), n("bl", "queue", "Queue backlog", 520, 300, { tone: "warn", sub: "autoscale consumers" }), n("sum", "box", "Summary", 830, 200, { tone: "ok", rows: ["requirements met", "key trade-offs", "what to monitor"], w: 190 })],
    },
  ],
  examples: [
    { title: "Applied to a URL shortener", text: "Requirements: create + redirect + analytics · Scale: 40 writes/s vs 4,000 reads/s · API: POST /urls, GET /{code} · HLD: redirect service + Redis + DB + Kafka · Deep dive: ID generation and caching · Trade-offs: 301 vs 302." },
    { title: "Applied to WhatsApp", text: "Requirements: 1-to-1 and group chat, delivery ticks, offline delivery · Scale: messages/s and connections per server · HLD: WebSocket gateways, chat service, message store · Deep dive: delivery to offline users, group fan-out, ordering." },
    { title: "Applied to a ride-hailing app", text: "Requirements: request ride, match driver, live tracking · Scale: location updates every 4 s per driver · Deep dive: geospatial index for nearby drivers and the matching flow · Trade-offs: matching speed vs optimality." },
    { title: "Time plan to memorise", text: "5 requirements · 5 estimates · 3 API · 10 high-level · 5 data model · 10 deep dive · 5 bottlenecks & wrap-up = 43 minutes, leaving a buffer for questions." },
  ],
  recap: [
    "Requirements first — functional and non-functional — and write them down.",
    "Estimate QPS and storage to justify caching, sharding and CDNs.",
    "API and high-level design make the main read and write paths concrete.",
    "Choose storage per data type and name the partition key.",
    "Deep-dive the hardest 1–3 parts, then cover bottlenecks, failures and trade-offs.",
  ],
  mistakes: [
    "Designing before agreeing on requirements.",
    "Spending 15 minutes on estimates (rough numbers are enough).",
    "Deep-diving a minor component while the core flow is still unclear.",
    "Never mentioning failure handling or trade-offs.",
  ],
  interview:
    "\"Let me start by clarifying scope and the non-functional requirements, then do quick estimates, sketch the API and a high-level design, and then deep-dive whichever parts are most critical — probably the feed fan-out and storage. I'll finish with bottlenecks and trade-offs.\"",
  sources: [
    { title: "Dhruv Tech Bytes HLD Roadmap", url: "https://dhruvtechbytes.com/roadmaps/hld", note: "Structured HLD learning path." },
    { title: "Best practices for RESTful web API design — Azure", url: "https://learn.microsoft.com/en-us/azure/architecture/best-practices/api-design", note: "For the API step." },
  ],
};
