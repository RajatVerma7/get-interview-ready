import type { VisualLessonDef } from "../schema.ts";
import { e, f, n } from "./helpers.ts";

/* ───────────── Load balancers ───────────── */

const users3 = [
  n("u1", "user", "User A", 90, 80),
  n("u2", "user", "User B", 90, 200),
  n("u3", "user", "User C", 90, 320),
];

export const LOAD_BALANCERS: VisualLessonDef = {
  id: "hld-load-balancers",
  hook: "Every design past one server starts here.",
  scenes: [
    {
      title: "One server hits its limit",
      text: "All traffic lands on a single machine. When it saturates, every user gets slow at once, and if it dies the whole product is down.",
      nodes: [...users3, n("s1", "server", "App server", 520, 200, { tone: "warn", sub: "the only one" })],
      edges: [e("u1", "s1"), e("u2", "s1"), e("u3", "s1")],
      flows: [f("u1 s1", "req", { at: 0 }), f("u2 s1", "req", { at: 0.3 }), f("u3 s1", "req", { at: 0.6 }), f("u1 s1", "req", { at: 1.1 }), f("u3 s1", "req", { at: 1.4 })],
      notes: [{ x: 520, y: 128, text: "CPU 95% · p99 2.4 s", tone: "bad" }],
      key: "Vertical scaling (bigger box) has a ceiling and is still a single point of failure.",
    },
    {
      title: "Put a load balancer in front of a server pool",
      text: "Clients talk to **one address** — the load balancer. It forwards each request to one of several identical, stateless app servers.",
      nodes: [...users3, n("lb", "lb", "Load balancer", 330, 200, { tone: "accent", sub: "one public address" }), n("s1", "server", "Server 1", 640, 80), n("s2", "server", "Server 2", 640, 200), n("s3", "server", "Server 3", 640, 320)],
      edges: [e("u1", "lb"), e("u2", "lb"), e("u3", "lb"), e("lb", "s1"), e("lb", "s2"), e("lb", "s3")],
      flows: [f("u1 lb s1", "req", { at: 0 }), f("u2 lb s2", "req", { at: 0.4 }), f("u3 lb s3", "req", { at: 0.8 })],
      zones: [{ x: 560, y: 30, w: 160, h: 340, label: "stateless pool" }],
      key: "Horizontal scaling only works if servers are stateless — sessions live in Redis/DB, not in server memory.",
    },
    {
      title: "Round robin: take turns",
      text: "The simplest algorithm hands requests to servers in order: 1 → 2 → 3 → 1… Great when servers are identical and requests cost about the same.",
      nodes: [n("c", "client", "Clients", 90, 200), n("lb", "lb", "Load balancer", 330, 200, { tone: "accent", sub: "round robin" }), n("s1", "server", "Server 1", 640, 80), n("s2", "server", "Server 2", 640, 200), n("s3", "server", "Server 3", 640, 320)],
      edges: [e("c", "lb"), e("lb", "s1"), e("lb", "s2"), e("lb", "s3")],
      flows: [f("c lb s1", "#1", { at: 0, dur: 1.4 }), f("c lb s2", "#2", { at: 0.7, dur: 1.4 }), f("c lb s3", "#3", { at: 1.4, dur: 1.4 }), f("c lb s1", "#4", { at: 2.1, dur: 1.4 })],
      key: "Weighted round robin gives bigger machines a larger share.",
    },
    {
      title: "Least connections: send work to the least busy",
      text: "If some requests are long (a CSV export holding a connection for 40 s), round robin keeps piling onto the busy server. **Least connections / least outstanding requests** picks the server with the fewest in-flight requests.",
      nodes: [n("c", "client", "Clients", 90, 200), n("lb", "lb", "Load balancer", 330, 200, { tone: "accent", sub: "least connections" }), n("s1", "server", "Server 1", 640, 80, { tone: "warn", badge: "9 open", sub: "2 slow exports" }), n("s2", "server", "Server 2", 640, 200, { tone: "ok", badge: "1 open" }), n("s3", "server", "Server 3", 640, 320, { badge: "3 open" })],
      edges: [e("c", "lb"), e("lb", "s1", { dashed: true }), e("lb", "s2", { tone: "ok" }), e("lb", "s3")],
      flows: [f("c lb s2", "new", { at: 0, tone: "ok" }), f("c lb s2", "new", { at: 0.6, tone: "ok" }), f("c lb s3", "new", { at: 1.2 })],
      key: "Use least-connections when request cost varies a lot; round robin when it doesn't.",
    },
    {
      title: "Health checks take dead servers out",
      text: "The LB probes each server (e.g. `GET /health` every few seconds). After a few failures it stops routing there; when the server recovers it is added back.",
      nodes: [n("c", "client", "Clients", 90, 200), n("lb", "lb", "Load balancer", 330, 200, { tone: "accent" }), n("s1", "server", "Server 1", 640, 80, { tone: "ok" }), n("s2", "server", "Server 2", 640, 200, { down: true, sub: "crashed" }), n("s3", "server", "Server 3", 640, 320, { tone: "ok" })],
      edges: [e("c", "lb"), e("lb", "s1"), e("lb", "s2", { dashed: true, tone: "bad", label: "/health ✕" }), e("lb", "s3")],
      flows: [f("c lb s1", "req", { at: 0 }), f("c lb s3", "req", { at: 0.5 }), f("c lb s1", "req", { at: 1.0 }), f("c lb s3", "req", { at: 1.5 })],
      key: "Users never see the crashed server — that's how an LB also gives you availability, not just capacity.",
    },
    {
      title: "Layer 4 vs Layer 7",
      text: "An **L4** balancer routes by IP and port — fast, but blind to HTTP. An **L7** balancer reads the request (path, headers, cookies), so it can terminate TLS and route `/api` and `/img` to different pools.",
      nodes: [n("c", "client", "Browser", 90, 200), n("lb", "lb", "L7 load balancer", 340, 200, { tone: "accent", sub: "terminates TLS" }), n("api", "server", "API pool", 660, 100, { sub: "/api/*" }), n("img", "server", "Image pool", 660, 300, { sub: "/img/*" })],
      edges: [e("c", "lb", { label: "HTTPS" }), e("lb", "api", { label: "path = /api" }), e("lb", "img", { label: "path = /img" })],
      flows: [f("c lb api", "GET /api/cart", { at: 0, dur: 2 }), f("c lb img", "GET /img/1.png", { at: 1.2, dur: 2, tone: "violet" })],
      key: "AWS ALB / NGINX / Envoy are L7; AWS NLB is L4.",
    },
    {
      title: "Don't let the load balancer become the single point of failure",
      text: "Run LBs in pairs (active/standby sharing a virtual IP) or use a managed, multi-AZ load balancer. DNS can also spread users across several LB addresses or regions.",
      nodes: [n("c", "client", "Clients", 90, 200), n("lb1", "lb", "LB (active)", 340, 110, { down: true }), n("lb2", "lb", "LB (standby)", 340, 290, { tone: "ok", sub: "took over the VIP" }), n("s1", "server", "Server 1", 660, 110), n("s2", "server", "Server 2", 660, 290)],
      edges: [e("c", "lb1", { dashed: true, tone: "bad" }), e("c", "lb2", { tone: "ok" }), e("lb2", "s1"), e("lb2", "s2"), e("lb1", "lb2", { plain: true, dashed: true, label: "heartbeat" })],
      flows: [f("c lb2 s1", "req", { at: 0, tone: "ok" }), f("c lb2 s2", "req", { at: 0.8, tone: "ok" })],
      zones: [{ x: 250, y: 40, w: 180, h: 320, label: "virtual IP 10.0.0.5" }],
    },
  ],
  recap: [
    "A load balancer gives clients one address and spreads requests across a pool of **stateless** servers.",
    "Algorithms: round robin (equal work), weighted (unequal machines), least connections (uneven request cost), hashing (stickiness / cache affinity).",
    "Health checks remove failing servers automatically — the LB buys availability as well as capacity.",
    "L4 = IP/port, fast and protocol-agnostic. L7 = HTTP-aware: path routing, TLS termination, header-based rules.",
    "Make the LB itself redundant (pair + virtual IP, or a managed multi-AZ LB).",
  ],
  mistakes: [
    "Keeping session state in server memory, then 'fixing' it with sticky sessions — a crash still logs users out. Move sessions to Redis.",
    "Drawing one LB box and forgetting it is a single point of failure.",
    "Saying 'round robin' for everything without asking whether request costs vary.",
    "Health checks that only test 'process is up' — check dependencies the request path really needs, but don't make one slow DB kill every server.",
  ],
  interview:
    "\"I'll put an L7 load balancer in front of a stateless app tier so we can scale horizontally and terminate TLS in one place. It health-checks instances and uses least-outstanding-requests because our endpoints have very different latencies. Sessions live in Redis, so any instance can serve any user, and the LB itself is a managed multi-AZ service so it isn't a single point of failure.\"",
  sources: [
    { title: "What is load balancing? — AWS", url: "https://aws.amazon.com/what-is/load-balancing", note: "Static vs dynamic algorithms, L4 vs L7." },
    { title: "How Elastic Load Balancing works — AWS docs", url: "https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works", note: "Cross-zone balancing, routing algorithms." },
    { title: "Should I switch to Least Outstanding Requests? — DAZN Engineering", url: "https://medium.com/dazn-tech/aws-application-load-balancer-algorithms-765be2eca158", note: "Round robin vs least connections with real traffic." },
  ],
};

/* ───────────── CDN ───────────── */

export const CDN: VisualLessonDef = {
  id: "hld-cdn",
  hook: "Physics wins: bring the bytes closer to the user.",
  scenes: [
    {
      title: "Without a CDN: every file comes from one faraway server",
      text: "Your website's files (images, videos, JavaScript) live on your own server, called the **origin**. Here the origin is in the USA and the user is in Mumbai. Every single file has to travel about 13,000 km there and back, and every user in the world asks this same one server.",
      nodes: [n("u", "user", "User", 90, 200, { sub: "Mumbai" }), n("o", "server", "Origin (your server)", 830, 200, { sub: "USA" })],
      edges: [e("u", "o", { label: "~13,000 km" })],
      flows: [f("u o", "GET logo.png", { dur: 2.6 }), f("o u", "200 · 180 KB", { dur: 2.6, tone: "ok" })],
      notes: [{ x: 475, y: 140, text: "≈ 200 ms round trip, before any work", tone: "warn" }],
    },
    {
      title: "With a CDN: a nearby server keeps a copy",
      text: "A CDN company runs servers in many cities. These are called **edge servers** (a city location is a **PoP**, point of presence). The user's request now goes to the Mumbai edge instead. The first time, the edge doesn't have the file — a **cache miss** — so it downloads it from the origin once and **saves a copy**.",
      nodes: [n("u", "user", "User", 90, 200, { sub: "Mumbai" }), n("edge", "cdn", "Edge PoP", 340, 200, { tone: "accent", sub: "Mumbai", rows: ["(empty)"] }), n("o", "server", "Origin (your server)", 830, 200, { sub: "USA" })],
      edges: [e("u", "edge"), e("edge", "o")],
      flows: [f("u edge", "GET logo.png", { dur: 0.8 }), f("edge o", "MISS → fetch", { dur: 2.2, tone: "warn" }), f("o edge", "200 + Cache-Control", { dur: 2.2, tone: "ok" }), f("edge u", "200", { dur: 0.8, tone: "ok" })],
    },
    {
      title: "Everyone after that gets the nearby copy",
      text: "The next users in that region ask the Mumbai edge, which already has the file — a **cache hit**. They get it in milliseconds, and the origin isn't even contacted. One download from the origin now serves thousands of users.",
      nodes: [n("u", "user", "User", 90, 80, { sub: "Mumbai" }), n("u2", "user", "User", 90, 200, { sub: "Pune" }), n("u3", "user", "User", 90, 320, { sub: "Chennai" }), n("edge", "cdn", "Edge PoP", 340, 200, { tone: "ok", sub: "Mumbai", rows: ["logo.png · max-age 1d"], w: 170 }), n("o", "server", "Origin", 860, 200, { tone: "dim", sub: "idle" })],
      edges: [e("u", "edge"), e("u2", "edge"), e("u3", "edge"), e("edge", "o", { dashed: true, tone: "dim" })],
      flows: [f("u2 edge u2", "HIT", { at: 0, dur: 1.2, tone: "ok" }), f("u3 edge u3", "HIT", { at: 0.5, dur: 1.2, tone: "ok" }), f("u edge u", "HIT", { at: 1, dur: 1.2, tone: "ok" })],
      notes: [{ x: 340, y: 120, text: "~10 ms", tone: "ok" }],
      key: "Cache hit ratio is the CDN's key metric: higher hit ratio = faster users and a quieter origin.",
    },
    {
      title: "The same idea, in hundreds of cities",
      text: "The CDN has edges all over the world, and each user is automatically sent to the closest one. The origin only handles the occasional miss. Bonus: if traffic suddenly spikes 100× (a sale, a viral post) or someone attacks the site with junk traffic, the CDN's huge network absorbs it instead of your one server.",
      nodes: [n("ua", "user", "Users · India", 90, 80), n("ub", "user", "Users · EU", 90, 200), n("uc", "user", "Users · US", 90, 320), n("ea", "cdn", "Edge · Mumbai", 360, 80, { tone: "ok" }), n("eb", "cdn", "Edge · Frankfurt", 360, 200, { tone: "ok" }), n("ec", "cdn", "Edge · Dallas", 360, 320, { tone: "ok" }), n("o", "server", "Origin", 780, 200)],
      edges: [e("ua", "ea"), e("ub", "eb"), e("uc", "ec"), e("ea", "o", { dashed: true }), e("eb", "o", { dashed: true }), e("ec", "o", { dashed: true })],
      flows: [f("ua ea", "", { at: 0, dur: 0.6, tone: "ok" }), f("ub eb", "", { at: 0.3, dur: 0.6, tone: "ok" }), f("uc ec", "", { at: 0.6, dur: 0.6, tone: "ok" }), f("eb o", "miss", { at: 1.2, dur: 1.4, tone: "warn" })],
    },
    {
      title: "How long does the edge keep a copy?",
      text: "The origin tells the edge how long a copy stays valid, using a header like `Cache-Control: max-age=86400` (= 1 day). This lifetime is the **TTL**. Trick used by every big site: put a fingerprint in file names (`app.3f9c.js`). When you release new code the file gets a new name, so users fetch the new one immediately while old copies simply stop being used. To remove a file urgently you can **purge** it from all edges.",
      nodes: [n("edge", "cdn", "Edge", 340, 200, { tone: "accent", rows: ["app.3f9c.js · 1 year", "app.a1b2.js · 1 year (new)"], w: 210 }), n("o", "server", "Origin", 780, 200, { sub: "deploy v2" }), n("u", "user", "User", 90, 200)],
      edges: [e("u", "edge"), e("edge", "o")],
      flows: [f("u edge", "GET index.html", { dur: 0.8 }), f("edge o", "HTML: short TTL", { dur: 1.6, tone: "warn" }), f("edge u", "→ app.a1b2.js", { dur: 0.8, tone: "ok" })],
      key: "Short TTL for HTML (it points to assets), very long TTL for fingerprinted assets.",
    },
    {
      title: "What must NOT be cached",
      text: "A page like *your cart* or *your profile* is different for each person. If the edge saved one user's cart and showed it to the next user, that's a privacy disaster. Such responses are marked `private` / `no-store` and the edge just passes them through to the origin.",
      nodes: [n("u", "user", "User", 90, 200), n("edge", "cdn", "Edge", 340, 200, { tone: "accent", sub: "bypass for /cart" }), n("o", "server", "Origin", 780, 200)],
      edges: [e("u", "edge"), e("edge", "o")],
      flows: [f("u edge o", "GET /cart", { dur: 2.4, tone: "violet" }), f("o edge u", "private, no-store", { dur: 2.4, tone: "ok" })],
      notes: [{ x: 560, y: 140, text: "never cache one user's data for another", tone: "bad" }],
    },
  ],
  recap: [
    "A CDN is a global set of edge caches; users are routed to a nearby edge.",
    "First request per edge is a MISS (fetched from origin); later ones are HITs served in milliseconds.",
    "Freshness is controlled by Cache-Control/TTL, fingerprinted file names, and purge.",
    "Benefits: lower latency, far less origin load and egress, protection against spikes and DDoS.",
    "Use it for static assets, images, video segments, and even cacheable API responses.",
  ],
  mistakes: [
    "Caching personalised responses publicly — users see each other's data.",
    "Long TTL on files that keep the same name, then waiting days for a fix to reach users.",
    "Forgetting that a cold cache (new region, after purge) sends a burst of traffic to the origin.",
  ],
  interview:
    "\"Static assets and video segments go through a CDN with fingerprinted file names and a one-year TTL, so 95%+ of bytes are served from edges near users. HTML gets a short TTL. The origin sits behind the CDN, so traffic spikes and floods hit the edge network first.\"",
  sources: [
    { title: "What is a CDN? — Cloudflare Learning Center", url: "https://cloudflare.com/learning/cdn", note: "How edges, PoPs and caching work, with diagrams." },
    { title: "Sometimes I cache — Cloudflare blog", url: "https://blog.cloudflare.com/sometimes-i-cache/", note: "Revalidation and avoiding thundering herds at the edge." },
  ],
};

/* ───────────── DNS ───────────── */

export const DNS: VisualLessonDef = {
  id: "hld-dns",
  hook: "The phone book of the Internet — and a powerful routing tool.",
  scenes: [
    {
      title: "The browser asks a recursive resolver",
      text: "You type `example.com`. After checking its own and the OS cache, the browser asks a **recursive resolver** (your ISP's, or a public one like 1.1.1.1) to find the IP for it.",
      nodes: [n("b", "client", "Browser", 90, 200, { sub: "cache: empty" }), n("r", "dns", "Recursive resolver", 330, 200, { tone: "accent", sub: "1.1.1.1" })],
      edges: [e("b", "r")],
      flows: [f("b r", "example.com ?", { dur: 1.2 })],
      key: "The resolver does the legwork so the browser makes one request.",
    },
    {
      title: "Root server: \"ask the .com servers\"",
      text: "The resolver starts at a **root nameserver**. Root servers don't know the IP; they point to the name servers for the top-level domain `.com`.",
      nodes: [n("b", "client", "Browser", 90, 200), n("r", "dns", "Recursive resolver", 330, 200, { tone: "accent" }), n("root", "dns", "Root server", 650, 70, { tone: "accent" }), n("tld", "dns", ".com TLD server", 650, 200, { tone: "dim" }), n("auth", "dns", "Authoritative NS", 650, 330, { tone: "dim", sub: "ns1.example.com" })],
      edges: [e("b", "r"), e("r", "root")],
      flows: [f("r root", "example.com ?", { dur: 1.2 }), f("root r", "ask .com servers", { dur: 1.2, tone: "violet" })],
    },
    {
      title: "TLD server: \"ask example.com's nameserver\"",
      text: "The `.com` TLD server knows which **authoritative nameservers** are responsible for `example.com` (set at your domain registrar).",
      nodes: [n("b", "client", "Browser", 90, 200), n("r", "dns", "Recursive resolver", 330, 200, { tone: "accent" }), n("root", "dns", "Root server", 650, 70), n("tld", "dns", ".com TLD server", 650, 200, { tone: "accent" }), n("auth", "dns", "Authoritative NS", 650, 330, { tone: "dim", sub: "ns1.example.com" })],
      edges: [e("b", "r"), e("r", "root", { dashed: true }), e("r", "tld")],
      flows: [f("r tld", "example.com ?", { dur: 1.2 }), f("tld r", "ask ns1.example.com", { dur: 1.2, tone: "violet" })],
    },
    {
      title: "Authoritative server: the real answer",
      text: "The authoritative nameserver holds the records: `A example.com → 93.184.216.34, TTL 300`. The resolver now has the answer.",
      nodes: [n("b", "client", "Browser", 90, 200), n("r", "dns", "Recursive resolver", 330, 200, { tone: "accent" }), n("root", "dns", "Root server", 650, 70), n("tld", "dns", ".com TLD server", 650, 200), n("auth", "dns", "Authoritative NS", 650, 330, { tone: "accent", rows: ["A 93.184.216.34 · TTL 300"], w: 190 })],
      edges: [e("b", "r"), e("r", "root", { dashed: true }), e("r", "tld", { dashed: true }), e("r", "auth")],
      flows: [f("r auth", "example.com ?", { dur: 1.2 }), f("auth r", "A 93.184.216.34", { dur: 1.2, tone: "ok" })],
    },
    {
      title: "Cache, answer, connect",
      text: "The resolver caches the answer for its **TTL** and returns it; the browser opens a connection to that IP. The next lookup for 5 minutes is answered from cache in ~1 ms.",
      nodes: [n("b", "client", "Browser", 90, 200, { sub: "cached for 300 s" }), n("r", "dns", "Recursive resolver", 330, 200, { tone: "ok", rows: ["example.com → 93.184.216.34"], w: 200 }), n("web", "server", "example.com server", 780, 200, { sub: "93.184.216.34" })],
      edges: [e("b", "r"), e("b", "web", { label: "TCP + TLS + HTTP" })],
      flows: [f("r b", "93.184.216.34", { dur: 1, tone: "ok" }), f("b web", "GET /", { dur: 1.8 })],
      key: "Root → TLD → authoritative happens rarely; caching at every level makes DNS fast.",
    },
    {
      title: "DNS as a system design tool",
      text: "Authoritative DNS can return **different answers**: the nearest region (geo-DNS), weighted splits for canary releases, or only healthy endpoints for failover. Low TTLs make changes take effect quickly — at the cost of more lookups.",
      nodes: [n("ui", "user", "User · India", 90, 110), n("ue", "user", "User · EU", 90, 290), n("auth", "dns", "Geo-DNS", 360, 200, { tone: "accent", sub: "TTL 60 s" }), n("ap", "region", "ap-south-1", 720, 110, { tone: "ok" }), n("eu", "region", "eu-central-1", 720, 290, { tone: "ok" })],
      edges: [e("ui", "auth"), e("ue", "auth"), e("auth", "ap", { dashed: true, label: "answer for India" }), e("auth", "eu", { dashed: true, label: "answer for EU" })],
      flows: [f("ui ap", "→ Mumbai IP", { at: 0, dur: 1.8, tone: "ok" }), f("ue eu", "→ Frankfurt IP", { at: 0.6, dur: 1.8, tone: "ok" })],
      notes: [{ x: 360, y: 290, text: "clients may ignore TTL — failover is not instant", tone: "warn" }],
    },
  ],
  recap: [
    "Lookup chain: browser/OS cache → recursive resolver → root → TLD → authoritative.",
    "Records you should know: A/AAAA (IP), CNAME (alias), NS (delegation), MX (mail), TXT (verification).",
    "TTL controls caching: high TTL = fewer lookups, slow changes; low TTL = fast failover, more queries.",
    "DNS is used for global traffic steering: geo routing, weighted/canary routing, health-based failover.",
  ],
  mistakes: [
    "Assuming a DNS change is instant — resolvers and clients cache answers, some beyond the TTL.",
    "Relying on DNS alone for fast failover between servers; use a load balancer for that and DNS between regions.",
    "Forgetting DNS is in the critical path of the first request (and can itself be a dependency to make redundant).",
  ],
  interview:
    "\"Users resolve our domain through geo-DNS, which returns the closest healthy region with a 60-second TTL. Inside a region, a load balancer handles instance-level failover, because DNS caching makes it too slow for that.\"",
  sources: [
    { title: "DNS server types — Cloudflare", url: "https://www.cloudflare.com/learning/dns/dns-server-types", note: "Resolver, root, TLD and authoritative servers explained." },
    { title: "What is recursive DNS? — Cloudflare", url: "https://www.cloudflare.com/learning/dns/what-is-recursive-dns", note: "The lookup sequence and caching." },
  ],
};

export const NETWORKING_VISUALS = [LOAD_BALANCERS, CDN, DNS];
