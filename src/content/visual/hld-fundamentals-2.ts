import type { VisualLessonDef } from "../schema.ts";
import { e, f, n } from "./helpers.ts";

/* ───────────── HTTP & HTTPS ───────────── */

export const HTTP_HTTPS: VisualLessonDef = {
  id: "hld-http-https",
  hook: "How browsers and servers talk — and how that talk is kept secret.",
  intro: {
    what: "**HTTP** is the language browsers, apps and servers use to send requests and responses. **HTTPS** is the same HTTP, but wrapped in **TLS** encryption so nobody in between can read or change it, and so you know you're really talking to the right website.",
    problem: "You type your password on café Wi-Fi. With plain HTTP that request travels as readable text through the café router, your ISP and several networks — anyone on the path can read it, or even change the page you receive (inject ads or malware). You also can't be sure the server answering is really your bank.",
    analogy: "Sending a postcard vs. a locked box. HTTP is a postcard — every postman can read it. HTTPS is a locked box with a seal from a trusted authority proving who sent it; only you and the recipient have the keys.",
    useCases: [
      "Every modern website and API — browsers mark plain HTTP pages as 'Not secure'.",
      "Logins, payments, personal data — mandatory.",
      "Service-to-service traffic inside companies (often with mutual TLS).",
    ],
    terms: [
      { term: "HTTP", meaning: "HyperText Transfer Protocol — the request/response format of the web." },
      { term: "TLS", meaning: "Transport Layer Security — the encryption layer under HTTPS (SSL is its old name)." },
      { term: "Certificate", meaning: "A file proving a server owns a domain, signed by a trusted Certificate Authority." },
      { term: "Certificate Authority (CA)", meaning: "An organisation browsers trust to vouch for websites (e.g. Let's Encrypt)." },
      { term: "Handshake", meaning: "The opening exchange where client and server agree on keys before sending data." },
      { term: "TLS termination", meaning: "Decrypting HTTPS at a load balancer/proxy so servers behind it don't have to." },
    ],
  },
  scenes: [
    {
      title: "Plain HTTP: anyone on the path can read it",
      text: "The request travels through many networks — Wi-Fi, ISP, Internet backbones. With plain HTTP it's readable text the whole way, so an eavesdropper on the café Wi-Fi sees your password.",
      nodes: [n("u", "client", "Your browser", 110, 200), n("wifi", "box", "Café Wi-Fi", 400, 200), n("s", "server", "bank.com", 820, 200), n("spy", "user", "Attacker", 400, 340, { tone: "bad" })],
      edges: [e("u", "wifi"), e("wifi", "s"), e("wifi", "spy", { dashed: true, tone: "bad", label: "can read" })],
      flows: [f("u wifi s", "POST /login password=Rajat@123", { dur: 2.8, tone: "bad" })],
    },
    {
      title: "HTTPS: the same request, encrypted",
      text: "With HTTPS the request is encrypted before it leaves your device. The attacker only sees scrambled bytes; only the real server can decrypt it.",
      nodes: [n("u", "client", "Your browser", 110, 200), n("wifi", "box", "Café Wi-Fi", 400, 200), n("s", "server", "bank.com", 820, 200, { tone: "ok" }), n("spy", "user", "Attacker", 400, 340, { tone: "dim", sub: "sees gibberish" })],
      edges: [e("u", "wifi", { tone: "ok" }), e("wifi", "s", { tone: "ok" }), e("wifi", "spy", { dashed: true })],
      flows: [f("u wifi s", "🔒 x9$kQ!7…", { dur: 2.8, tone: "ok" })],
    },
    {
      title: "The TLS handshake: agree on keys first",
      text: "Before any data, browser and server do a short **handshake**: the browser says hello, the server replies with its **certificate**, they agree on a shared secret key, and both confirm. From then on everything is encrypted with that key.",
      nodes: [n("u", "client", "Browser", 200, 200), n("s", "server", "bank.com", 760, 200)],
      edges: [e("u", "s")],
      flows: [f("u s", "ClientHello", { at: 0, dur: 1.2 }), f("s u", "ServerHello + certificate", { at: 1.3, dur: 1.2, tone: "violet" }), f("u s", "key share · Finished", { at: 2.6, dur: 1.2 }), f("s u", "Finished ✓", { at: 3.9, dur: 1.2, tone: "ok" })],
      key: "TLS 1.3 needs one round trip for this; resumed sessions can need zero.",
    },
    {
      title: "Certificates prove who you're talking to",
      text: "The certificate says \"this key belongs to bank.com\", signed by a **Certificate Authority** your browser already trusts. An impostor can't get a valid certificate for bank.com, so the browser shows a warning instead of the padlock.",
      nodes: [n("ca", "box", "Certificate Authority", 480, 60, { tone: "violet", sub: "trusted by browsers" }), n("u", "client", "Browser", 150, 200), n("s", "server", "bank.com", 800, 200, { rows: ["cert: bank.com ✓ signed by CA"], w: 230 }), n("fake", "server", "fake-bank", 480, 330, { tone: "bad", sub: "no valid cert" })],
      edges: [e("ca", "s", { dashed: true, label: "signs" }), e("u", "s", { tone: "ok" }), e("u", "fake", { dashed: true, tone: "bad" })],
      flows: [f("s u", "certificate", { dur: 1.6, tone: "ok" }), f("fake u", "⚠ not trusted", { dur: 1.4, tone: "bad" })],
    },
    {
      title: "Reusing connections keeps it fast",
      text: "Setting up a connection and handshake costs round trips, so clients keep connections open and reuse them. **HTTP/2** goes further: many requests share one connection at the same time.",
      nodes: [n("u", "client", "Browser", 150, 200), n("s", "server", "shop.in", 780, 200, { sub: "HTTP/2" })],
      edges: [e("u", "s", { label: "1 connection, many requests" })],
      flows: [f("u s", "/app.js", { at: 0, dur: 1.4 }), f("u s", "/style.css", { at: 0.2, dur: 1.4, tone: "violet" }), f("u s", "/logo.png", { at: 0.4, dur: 1.4, tone: "warn" }), f("s u", "all 3", { at: 1.8, dur: 1.4, tone: "ok" })],
    },
    {
      title: "TLS termination at the load balancer",
      text: "In most systems HTTPS is decrypted (\"terminated\") at the load balancer or CDN edge. That's where certificates are managed; traffic inside the private network may be re-encrypted (common today) or kept plain.",
      nodes: [n("u", "client", "Users", 110, 200), n("lb", "lb", "Load balancer", 400, 200, { tone: "accent", sub: "holds certificate" }), n("s1", "server", "App server 1", 760, 110), n("s2", "server", "App server 2", 760, 290)],
      edges: [e("u", "lb", { tone: "ok", label: "HTTPS" }), e("lb", "s1", { label: "private network" }), e("lb", "s2")],
      flows: [f("u lb", "🔒 HTTPS", { dur: 1.4, tone: "ok" }), f("lb s1", "HTTP / mTLS", { dur: 1.2 })],
    },
  ],
  recap: [
    "HTTP = the request/response format; HTTPS = HTTP inside TLS encryption.",
    "TLS gives encryption (privacy), integrity (no tampering) and authentication (right server).",
    "The handshake agrees on keys; the certificate, signed by a trusted CA, proves identity.",
    "Connection reuse and HTTP/2 multiplexing hide most of the setup cost.",
    "HTTPS is usually terminated at the load balancer or CDN edge.",
  ],
  mistakes: [
    "Thinking HTTPS hides *which* site you visit — the domain is still visible to the network in most setups.",
    "Letting certificates expire (automate renewal).",
    "Opening a new connection for every request instead of reusing them.",
  ],
  interview:
    "\"All external traffic is HTTPS, terminated at the load balancer with auto-renewed certificates; internal service calls use mTLS through the mesh. Clients use HTTP/2 so many API calls share one connection, which matters on high-latency mobile networks.\"",
  sources: [
    { title: "What happens in a TLS handshake? — Cloudflare", url: "https://www.cloudflare.com/learning/ssl/ssl-vs-tls/", note: "Step-by-step handshake, TLS 1.2 vs 1.3." },
    { title: "What is TLS? — Cloudflare", url: "https://cloudflare.com/learning/ssl/transport-layer-security-tls", note: "Encryption, authentication, integrity." },
    { title: "Overview of HTTP — MDN", url: "https://developer.mozilla.org/docs/Web/HTTP/Overview", note: "Messages, connections, HTTP/2." },
  ],
};

/* ───────────── TCP vs UDP ───────────── */

export const TCP_UDP: VisualLessonDef = {
  id: "hld-tcp-udp",
  hook: "Reliable-and-ordered vs fast-and-loose: the two ways data crosses the Internet.",
  intro: {
    what: "Data on the Internet travels in small chunks called **packets**. **TCP** makes sure every packet arrives, in the right order, resending any that get lost. **UDP** just sends packets and doesn't check — faster and simpler, but some may never arrive.",
    problem: "Networks lose and reorder packets all the time. For a bank transfer or a web page, a missing piece means corrupted data — you need every byte. For a live video call, a packet from half a second ago is useless; waiting for it to be resent would freeze the call. Different apps need different guarantees.",
    analogy: "TCP is a registered courier: every parcel is numbered, signed for, and resent if it doesn't arrive. UDP is shouting across a busy street: quick, no ceremony — if a word gets lost you just keep talking.",
    useCases: [
      "TCP: websites (HTTP/1.1, HTTP/2), APIs, databases, email, file transfers.",
      "UDP: video calls (Zoom, Meet), online games, live streaming, DNS lookups.",
      "QUIC / HTTP/3: runs on UDP but adds its own reliability — used by Google, YouTube and Cloudflare.",
    ],
    terms: [
      { term: "Packet", meaning: "A small chunk of data sent across the network on its own." },
      { term: "Handshake (SYN / SYN-ACK / ACK)", meaning: "TCP's three-message setup before data flows." },
      { term: "ACK", meaning: "Acknowledgement — “I got it”." },
      { term: "Retransmission", meaning: "Resending a packet that wasn't acknowledged." },
      { term: "Connectionless", meaning: "UDP has no setup or ongoing connection state." },
      { term: "Head-of-line blocking", meaning: "When one lost packet holds up everything behind it." },
    ],
  },
  scenes: [
    {
      title: "Data travels as packets",
      text: "A 1 MB image isn't sent in one piece; it's cut into hundreds of small **packets** that may take different routes. Some get delayed, reordered or lost along the way.",
      nodes: [n("a", "client", "Sender", 120, 200), n("r1", "box", "Router", 420, 110), n("r2", "box", "Router", 420, 290), n("b", "server", "Receiver", 800, 200)],
      edges: [e("a", "r1"), e("a", "r2"), e("r1", "b"), e("r2", "b")],
      flows: [f("a r1 b", "#1", { at: 0, dur: 2 }), f("a r2 b", "#2", { at: 0.3, dur: 2.4 }), f("a r1 b", "#3", { at: 0.6, dur: 1.8 }), f("a r2", "#4 lost", { at: 0.9, dur: 1.2, tone: "bad" })],
    },
    {
      title: "TCP opens a connection first",
      text: "TCP starts with a **three-way handshake**: SYN (\"let's talk\"), SYN-ACK (\"OK, let's talk\"), ACK (\"great\"). Only then does data flow. This costs one round trip before the first byte.",
      nodes: [n("a", "client", "Client", 220, 200), n("b", "server", "Server", 740, 200)],
      edges: [e("a", "b")],
      flows: [f("a b", "SYN", { at: 0, dur: 1.3 }), f("b a", "SYN-ACK", { at: 1.4, dur: 1.3, tone: "violet" }), f("a b", "ACK + data", { at: 2.8, dur: 1.3, tone: "ok" })],
    },
    {
      title: "TCP guarantees delivery and order",
      text: "Every packet is numbered and acknowledged. If #4 goes missing, the receiver doesn't ACK it, the sender **resends** it, and the receiver hands data to the app strictly in order: 1, 2, 3, 4…",
      nodes: [n("a", "client", "Sender", 200, 200), n("b", "server", "Receiver", 760, 200, { rows: ["got 1 2 3 _ 5", "waiting for #4…"], w: 170 })],
      edges: [e("a", "b")],
      flows: [f("a b", "#4", { at: 0, dur: 1.2, tone: "bad" }), f("b a", "ACK 3 (missing 4)", { at: 1.4, dur: 1.3, tone: "warn" }), f("a b", "#4 again", { at: 2.9, dur: 1.3, tone: "ok" })],
      key: "Reliable, but one lost packet delays everything after it (head-of-line blocking).",
    },
    {
      title: "UDP: just send",
      text: "UDP has no handshake, no acknowledgements, no resending. Each packet is sent independently. If one is lost, it's simply gone — the application decides whether it cares.",
      nodes: [n("a", "client", "Sender", 200, 200), n("b", "server", "Receiver", 760, 200, { rows: ["got 1 2 3 5 6"], w: 160 })],
      edges: [e("a", "b")],
      flows: [f("a b", "#1", { at: 0, dur: 1 }), f("a b", "#2", { at: 0.25, dur: 1 }), f("a b", "#3", { at: 0.5, dur: 1 }), f("a b", "#4", { at: 0.75, dur: 0.5, tone: "bad" }), f("a b", "#5", { at: 1, dur: 1 })],
    },
    {
      title: "Why calls and games prefer UDP",
      text: "In a video call, a frame from 300 ms ago is worthless — resending it would freeze the picture. It's better to skip it and play the next one. Games send position updates many times a second for the same reason.",
      nodes: [n("a", "user", "You", 180, 200), n("b", "user", "Friend", 780, 200, { rows: ["frame 101 ✓", "frame 102 ✕ skip", "frame 103 ✓"], w: 160 })],
      edges: [e("a", "b", { label: "UDP" })],
      flows: [f("a b", "frame 101", { at: 0, dur: 1, tone: "ok" }), f("a b", "frame 102", { at: 0.35, dur: 0.5, tone: "bad" }), f("a b", "frame 103", { at: 0.7, dur: 1, tone: "ok" })],
    },
    {
      title: "QUIC: reliability built on UDP",
      text: "**HTTP/3** runs on **QUIC**, which sits on UDP but adds its own encryption, acknowledgements and resending — per stream. A lost packet only delays the one stream it belongs to, and connections set up faster.",
      nodes: [n("a", "client", "Browser", 180, 200), n("b", "server", "Server", 780, 200, { sub: "HTTP/3 · QUIC" })],
      edges: [e("a", "b", { label: "UDP + QUIC" })],
      flows: [f("a b", "stream A", { at: 0, dur: 1.4 }), f("a b", "stream B (lost pkt)", { at: 0.3, dur: 1.4, tone: "warn" }), f("a b", "stream C", { at: 0.6, dur: 1.4, tone: "violet" })],
    },
  ],
  recap: [
    "TCP: connection setup, guaranteed delivery, in-order bytes, congestion control. Used by HTTP/1.1, HTTP/2, databases.",
    "UDP: no setup, no guarantees, minimal overhead. Used by DNS, video calls, games, streaming.",
    "TCP's reliability costs latency: handshake round trips and head-of-line blocking.",
    "QUIC/HTTP/3 builds reliability per stream on top of UDP to avoid those costs.",
  ],
  mistakes: [
    "Saying UDP is 'always faster' — it's lighter, but your app must handle loss itself.",
    "Choosing UDP for data that must be complete and ordered (payments, files).",
    "Forgetting the TCP + TLS handshakes when estimating first-request latency.",
  ],
  interview:
    "\"Chat messages and APIs go over TCP (HTTPS/WebSockets) because every message must arrive in order. The live voice/video path uses UDP-based media (WebRTC), where dropping a late frame is better than freezing to resend it.\"",
  sources: [
    { title: "Turbo-charge gaming and streaming with Argo for UDP — Cloudflare", url: "https://blog.cloudflare.com/en-us/turbo-charge-gaming-and-streaming-with-argo-for-udp", note: "Why real-time apps use UDP instead of TCP." },
    { title: "What is UDP? — Cloudflare", url: "https://www.cloudflare.com/learning/ddos/glossary/user-datagram-protocol-udp/" },
    { title: "What is TCP/IP? — Cloudflare", url: "https://www.cloudflare.com/learning/ddos/glossary/tcp-ip/" },
  ],
};

/* ───────────── Reverse proxy ───────────── */

export const REVERSE_PROXY: VisualLessonDef = {
  id: "hld-reverse-proxy",
  hook: "The front door that every request passes through.",
  intro: {
    what: "A **reverse proxy** is a server that sits in front of your application servers. Clients send requests to it; it forwards them to the right backend server and passes the answer back. Clients never talk to your servers directly — they only ever see the proxy.",
    problem: "Exposing every app server directly to the Internet means each one must handle HTTPS certificates, compression, caching and attacks on its own, and attackers learn your servers' real addresses. Changing which server handles what means changing every client. You want one controlled entrance that does these common jobs once.",
    analogy: "A company receptionist. Visitors don't wander into offices; they speak to reception, who checks them in, sends them to the right person, and keeps unwanted visitors out. Employees can move desks without visitors ever noticing.",
    useCases: [
      "NGINX, HAProxy or Envoy in front of app servers.",
      "CDNs like Cloudflare act as a reverse proxy for whole websites.",
      "TLS termination, compression, caching static files, basic rate limiting.",
      "Routing `/api` to one service and `/` to another.",
    ],
    terms: [
      { term: "Proxy", meaning: "A middleman server that passes traffic on someone's behalf." },
      { term: "Forward proxy", meaning: "Sits in front of *clients* (e.g. office web filter); hides who the users are." },
      { term: "Reverse proxy", meaning: "Sits in front of *servers*; hides which servers exist." },
      { term: "Backend / upstream", meaning: "The servers behind the proxy that do the actual work." },
      { term: "TLS termination", meaning: "Decrypting HTTPS at the proxy so backends don't have to." },
    ],
  },
  scenes: [
    {
      title: "Without a proxy: servers face the Internet directly",
      text: "Each server is publicly reachable. Each one needs its own certificate, compression, security rules — and attackers can hit them directly.",
      nodes: [n("u", "client", "Internet users", 120, 200), n("s1", "server", "App server 1", 700, 90, { tone: "warn", sub: "public IP" }), n("s2", "server", "App server 2", 700, 200, { tone: "warn", sub: "public IP" }), n("s3", "server", "App server 3", 700, 310, { tone: "warn", sub: "public IP" })],
      edges: [e("u", "s1"), e("u", "s2"), e("u", "s3")],
      flows: [f("u s1", "", { at: 0 }), f("u s3", "attack", { at: 0.5, tone: "bad" })],
    },
    {
      title: "Put a reverse proxy in front",
      text: "Now the proxy is the only public address. It receives every request and forwards it to a backend over a private network. The backends' real addresses are hidden.",
      nodes: [n("u", "client", "Internet users", 110, 200), n("p", "gateway", "Reverse proxy", 400, 200, { tone: "accent", sub: "the only public address" }), n("s1", "server", "App server 1", 760, 90), n("s2", "server", "App server 2", 760, 200), n("s3", "server", "App server 3", 760, 310)],
      edges: [e("u", "p"), e("p", "s1"), e("p", "s2"), e("p", "s3")],
      zones: [{ x: 660, y: 40, w: 200, h: 320, label: "private network" }],
      flows: [f("u p s2", "GET /", { dur: 2 }), f("s2 p u", "200", { dur: 2, tone: "ok" })],
    },
    {
      title: "It does the common jobs once",
      text: "The proxy terminates HTTPS, compresses responses, and can serve cached static files itself — so app servers only handle real application work.",
      nodes: [n("u", "client", "Users", 110, 200), n("p", "gateway", "Reverse proxy", 430, 200, { tone: "accent", rows: ["TLS termination", "gzip / brotli", "cache /static/*"], w: 190 }), n("s", "server", "App servers", 800, 200)],
      edges: [e("u", "p", { label: "HTTPS" }), e("p", "s", { label: "plain/private" })],
      flows: [f("u p u", "/static/logo.png (cached)", { at: 0, dur: 1.8, tone: "ok" }), f("u p s", "/api/cart", { at: 1, dur: 2 })],
    },
    {
      title: "Routing and load balancing",
      text: "Based on the path or host, the proxy picks the right backend: `/api/*` to API servers, everything else to the web frontend — and spreads load across copies.",
      nodes: [n("u", "client", "Users", 110, 200), n("p", "gateway", "Reverse proxy", 400, 200, { tone: "accent" }), n("api", "server", "API servers", 760, 110, { sub: "/api/*" }), n("web", "server", "Web frontend", 760, 290, { sub: "/*" })],
      edges: [e("u", "p"), e("p", "api"), e("p", "web")],
      flows: [f("u p api", "/api/orders", { at: 0, dur: 2 }), f("u p web", "/checkout", { at: 1, dur: 2, tone: "violet" })],
    },
    {
      title: "Protection",
      text: "Attackers can only reach the proxy, which can block bad requests, limit request rates and absorb floods — the backends keep working behind it.",
      nodes: [n("bad", "user", "Attacker", 110, 90, { tone: "bad" }), n("u", "client", "Real users", 110, 310), n("p", "gateway", "Reverse proxy", 430, 200, { tone: "accent", rows: ["block bad IPs", "rate limit"], w: 170 }), n("s", "server", "App servers", 800, 200, { tone: "ok", sub: "unaffected" })],
      edges: [e("bad", "p", { tone: "bad" }), e("u", "p"), e("p", "s")],
      flows: [f("bad p", "flood ✕", { at: 0, dur: 1.2, tone: "bad" }), f("bad p", "flood ✕", { at: 0.3, dur: 1.2, tone: "bad" }), f("u p s", "normal", { at: 0.6, dur: 2, tone: "ok" })],
    },
    {
      title: "Forward proxy vs reverse proxy",
      text: "A **forward proxy** sits in front of *users* (an office web filter or VPN) and hides them from websites. A **reverse proxy** sits in front of *servers* and hides them from users. Same mechanics, opposite side.",
      nodes: [n("u", "user", "Office users", 90, 120), n("fp", "gateway", "Forward proxy", 330, 120, { tone: "violet" }), n("site", "server", "Any website", 600, 120), n("v", "user", "Visitors", 90, 300), n("rp", "gateway", "Reverse proxy", 600, 300, { tone: "accent" }), n("srv", "server", "Your servers", 850, 300)],
      edges: [e("u", "fp"), e("fp", "site"), e("v", "rp"), e("rp", "srv")],
      zones: [{ x: 10, y: 60, w: 410, h: 120, label: "hides the users" }, { x: 510, y: 240, w: 440, h: 120, label: "hides the servers" }],
      flows: [f("u fp site", "", { at: 0, dur: 1.8, tone: "violet" }), f("v rp srv", "", { at: 0.6, dur: 1.8 })],
    },
  ],
  recap: [
    "A reverse proxy is the single entrance in front of your servers.",
    "Jobs: TLS termination, compression, caching, routing, load balancing, protection.",
    "It hides backend addresses and lets you change backends without clients noticing.",
    "Forward proxy = in front of clients; reverse proxy = in front of servers.",
    "Load balancers and API gateways are specialised reverse proxies.",
  ],
  mistakes: [
    "Running one proxy instance — it becomes a single point of failure.",
    "Forgetting to pass the original client IP (`X-Forwarded-For`) to backends.",
    "Caching responses that differ per user.",
  ],
  interview:
    "\"NGINX/Envoy sits in front as a reverse proxy: it terminates TLS, compresses and caches static assets, routes `/api` to the API pool, and applies basic rate limits. App servers live in a private subnet, reachable only through the proxy.\"",
  sources: [
    { title: "What is a reverse proxy? — Cloudflare", url: "https://www.cloudflare.com/learning/cdn/glossary/reverse-proxy/", note: "Forward vs reverse proxy, with benefits." },
  ],
};

/* ───────────── API gateway ───────────── */

export const API_GATEWAY: VisualLessonDef = {
  id: "hld-api-gateway",
  hook: "One front door for many microservices.",
  intro: {
    what: "An **API gateway** is a single entry point that sits in front of many backend services. Every client request goes to the gateway, which checks who you are, applies limits, and routes the request to the right service — sometimes combining answers from several services into one response.",
    problem: "Your app is split into 8 microservices. Without a gateway, the mobile app must know 8 addresses, make 6 calls to draw one product page over a slow mobile network, and every service must re-implement login checks, rate limits and logging. Change how services are split and every app version breaks.",
    analogy: "A hotel front desk. Guests don't phone housekeeping, the kitchen and the spa separately; they call the front desk, which checks their room key, then passes each request to the right department.",
    useCases: [
      "Microservice backends for mobile and web apps.",
      "Public APIs needing API keys, quotas and usage tracking.",
      "Products: AWS API Gateway, Kong, Apigee, Spring Cloud Gateway, NGINX/Envoy-based gateways.",
    ],
    terms: [
      { term: "Routing", meaning: "Choosing which backend service handles a request (by path, header, version)." },
      { term: "Authentication", meaning: "Checking who the caller is — e.g. validating a token." },
      { term: "Rate limiting", meaning: "Capping how many requests a caller may make." },
      { term: "Aggregation", meaning: "Calling several services and combining their results into one response." },
      { term: "BFF", meaning: "Backend-for-Frontend — a separate gateway tailored to one client type (mobile, web)." },
      { term: "Cross-cutting concern", meaning: "Something every service needs (auth, logging) that's better done in one place." },
    ],
  },
  scenes: [
    {
      title: "Without a gateway: the app calls every service",
      text: "To show one product page the mobile app calls the product, price, reviews and stock services separately — four slow round trips over mobile data, and the app must know where every service lives.",
      nodes: [n("app", "client", "Mobile app", 110, 200, { tone: "warn" }), n("p", "service", "Product service", 640, 50), n("pr", "service", "Price service", 640, 150), n("r", "service", "Reviews service", 640, 250), n("s", "service", "Stock service", 640, 350)],
      edges: [e("app", "p"), e("app", "pr"), e("app", "r"), e("app", "s")],
      flows: [f("app p", "", { at: 0 }), f("app pr", "", { at: 0.4 }), f("app r", "", { at: 0.8 }), f("app s", "", { at: 1.2 })],
      notes: [{ x: 330, y: 380, text: "4 round trips on 4G", tone: "warn" }],
    },
    {
      title: "One entry point that routes",
      text: "All requests go to the gateway. It looks at the path and forwards to the right service: `/users/*` → user service, `/orders/*` → order service.",
      nodes: [n("app", "client", "Clients", 100, 200), n("g", "gateway", "API gateway", 380, 200, { tone: "accent" }), n("u", "service", "User service", 760, 90), n("o", "service", "Order service", 760, 200), n("c", "service", "Catalog service", 760, 310)],
      edges: [e("app", "g"), e("g", "u", { label: "/users/*" }), e("g", "o", { label: "/orders/*" }), e("g", "c", { label: "/products/*" })],
      flows: [f("app g o", "GET /orders/9", { at: 0, dur: 2 }), f("app g c", "GET /products/7", { at: 1, dur: 2, tone: "violet" })],
    },
    {
      title: "Do security and limits once",
      text: "The gateway validates the login token, enforces rate limits and logs every call. Services behind it receive only authenticated requests with the user id attached.",
      nodes: [n("app", "client", "Clients", 100, 200), n("g", "gateway", "API gateway", 420, 200, { tone: "accent", rows: ["✓ verify token", "✓ rate limit", "✓ log + trace id"], w: 180 }), n("o", "service", "Order service", 800, 200, { sub: "gets X-User-Id" })],
      edges: [e("app", "g"), e("g", "o")],
      flows: [f("app g o", "valid token", { at: 0, dur: 2, tone: "ok" }), f("app g app", "401 no token", { at: 1, dur: 1.6, tone: "bad" })],
    },
    {
      title: "Aggregate: one request, one response",
      text: "For the product page the app makes **one** call. The gateway fans out to the four services in parallel inside the fast data-centre network and returns a combined response.",
      nodes: [n("app", "client", "Mobile app", 100, 200, { tone: "ok" }), n("g", "gateway", "API gateway", 380, 200, { tone: "accent", sub: "aggregates" }), n("p", "service", "Product", 740, 50), n("pr", "service", "Price", 740, 150), n("r", "service", "Reviews", 740, 250), n("s", "service", "Stock", 740, 350)],
      edges: [e("app", "g"), e("g", "p"), e("g", "pr"), e("g", "r"), e("g", "s")],
      flows: [f("app g", "GET /product-page/7", { at: 0, dur: 1.2 }), f("g p", "", { at: 1.2, dur: 0.8 }), f("g pr", "", { at: 1.2, dur: 0.8 }), f("g r", "", { at: 1.2, dur: 0.8 }), f("g s", "", { at: 1.2, dur: 0.8 }), f("g app", "combined JSON", { at: 2.3, dur: 1.2, tone: "ok" })],
    },
    {
      title: "Backends for frontends",
      text: "Mobile and web need different shapes of data. A common variation is one gateway per client type — a **BFF** — so each can evolve without breaking the other.",
      nodes: [n("m", "client", "Mobile app", 100, 110), n("w", "client", "Website", 100, 290), n("bm", "gateway", "Mobile BFF", 390, 110, { tone: "accent", sub: "small payloads" }), n("bw", "gateway", "Web BFF", 390, 290, { tone: "violet", sub: "rich pages" }), n("svc", "service", "Microservices", 790, 200)],
      edges: [e("m", "bm"), e("w", "bw"), e("bm", "svc"), e("bw", "svc")],
      flows: [f("m bm svc", "", { at: 0, dur: 2 }), f("w bw svc", "", { at: 0.6, dur: 2, tone: "violet" })],
    },
    {
      title: "Keep it thin and highly available",
      text: "Every request passes through the gateway, so run several instances behind a load balancer, keep business logic **out** of it (just routing and cross-cutting concerns), and give it strict timeouts so one slow service can't clog it.",
      nodes: [n("lb", "lb", "Load balancer", 130, 200), n("g1", "gateway", "Gateway #1", 430, 110, { tone: "ok" }), n("g2", "gateway", "Gateway #2", 430, 290, { tone: "ok" }), n("svc", "service", "Services", 790, 200)],
      edges: [e("lb", "g1"), e("lb", "g2"), e("g1", "svc"), e("g2", "svc")],
      notes: [{ x: 430, y: 200, text: "no business logic here", tone: "warn" }],
    },
  ],
  recap: [
    "An API gateway is a single, smart entry point in front of many services.",
    "It routes requests, and handles auth, rate limiting, logging and tracing once for everyone.",
    "It can aggregate several service calls into one response — big win for mobile clients.",
    "BFF: a separate gateway per client type.",
    "Keep it thin, scaled out and protected with timeouts — it's on every request's path.",
  ],
  mistakes: [
    "Putting business rules in the gateway until it becomes a new monolith.",
    "A single gateway instance (single point of failure).",
    "Sequential calls to backends when aggregation could be parallel.",
  ],
  interview:
    "\"Clients hit an API gateway that validates JWTs, applies per-user rate limits and routes by path to the services. For the home screen it aggregates feed, profile and notifications in parallel so the app makes one call. It's stateless and horizontally scaled behind the load balancer.\"",
  sources: [
    { title: "Pattern: API Gateway / Backends for Frontends — microservices.io", url: "https://microservices.io/patterns/apigateway", note: "Chris Richardson's description, with benefits and drawbacks." },
    { title: "API gateway pattern — AWS Prescriptive Guidance", url: "https://docs.aws.amazon.com/prescriptive-guidance/latest/modernization-integrating-microservices/api-gateway-pattern.html" },
  ],
};

export const FUNDAMENTALS_2 = [HTTP_HTTPS, TCP_UDP, REVERSE_PROXY, API_GATEWAY];
