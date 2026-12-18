import type { VisualLessonDef } from "../schema.ts";

type Examples = NonNullable<VisualLessonDef["examples"]>;

/** Extra real-world examples for HLD Phase 1 lessons, keyed by learning item id. */
export const HLD_EXAMPLES: Record<string, Examples> = {
  "hld-client-server": [
    { title: "Opening Instagram", text: "The app (client) asks the API for your feed; servers fetch posts, likes and stories from many internal systems and send back one JSON response. The app only draws it." },
    { title: "UPI payment", text: "Your banking app is the client; the bank's servers check your PIN, balance and limits and talk to NPCI. The app never holds the logic that moves money." },
    { title: "Service-to-service", text: "When Order Service calls Payment Service, Order Service is the *client* in that exchange. 'Client' and 'server' are roles in one conversation, not types of machine." },
    { title: "Thin vs thick clients", text: "A browser page that renders server-made HTML is a thin client; a mobile game that simulates physics locally and only syncs scores is a thick client — but the authoritative score still lives on the server." },
  ],
  "hld-monolith-microservices": [
    { title: "Amazon's early days", text: "Amazon started as one large application and gradually split it into services owned by small teams as the company grew — the split followed team and scaling needs." },
    { title: "Startup MVP", text: "A 5-person team building a food-ordering app ships faster as a modular monolith (one Spring Boot app, packages per domain) with one database." },
    { title: "Extracting search", text: "When product search needs Elasticsearch and 10× the instances, it's pulled out into its own service that consumes product-change events — the rest stays a monolith." },
    { title: "Distributed monolith anti-pattern", text: "Ten 'microservices' that share one database and must be deployed together give you the costs of both styles and the benefits of neither." },
  ],
  "hld-rest": [
    { title: "GitHub API", text: "`GET /repos/{owner}/{repo}/issues?state=open&per_page=50` — resource-oriented URLs, query filters and pagination headers." },
    { title: "Razorpay / Stripe", text: "Creating a payment is `POST /payments` with an idempotency key; fetching it is `GET /payments/{id}`; refunds are a sub-resource `POST /payments/{id}/refunds`." },
    { title: "Nested resources", text: "`GET /users/42/orders` lists one user's orders; `GET /orders/9001` fetches one directly — don't nest deeper than two levels." },
    { title: "Error body", text: "Return a consistent error shape with the status code:", code: "HTTP/1.1 400 Bad Request\n{\n  \"error\": \"VALIDATION_FAILED\",\n  \"message\": \"pincode must be 6 digits\",\n  \"field\": \"address.pincode\"\n}" },
  ],
  "hld-http-https": [
    { title: "Login forms", text: "Browsers warn 'Not secure' on any page with a password field over plain HTTP — HTTPS is mandatory for logins and payments." },
    { title: "Let's Encrypt", text: "Free, automated certificates (renewed every few months by a bot) made HTTPS the default for small sites too." },
    { title: "Mutual TLS inside companies", text: "Service meshes (Istio, Linkerd) give every service its own certificate so services prove their identity to each other, not just to users." },
    { title: "HTTP/2 on mobile", text: "An app loading 30 small API calls over one HTTP/2 connection avoids 30 separate handshakes — a big win on slow 4G." },
  ],
  "hld-tcp-udp": [
    { title: "Downloading a PDF (TCP)", text: "Every byte must arrive in order or the file is corrupt, so HTTP downloads use TCP." },
    { title: "Video calls (UDP)", text: "Google Meet / Zoom send media over UDP (via WebRTC); a dropped packet causes a tiny glitch instead of a frozen call." },
    { title: "DNS (UDP)", text: "A DNS query and answer usually fit in one small packet, so UDP's no-handshake speed is ideal; it retries if no answer comes." },
    { title: "YouTube on HTTP/3", text: "QUIC over UDP lets a lost packet in one video segment not stall the others, and survives switching from Wi-Fi to mobile data." },
  ],
  "hld-reverse-proxy": [
    { title: "NGINX in front of Spring Boot", text: "NGINX listens on 443, terminates TLS, serves `/static` files itself, gzips responses and forwards `/api` to the app on port 8080." },
    { title: "Cloudflare", text: "Putting a site 'behind Cloudflare' makes Cloudflare a global reverse proxy: it hides your server IP, caches content and filters attacks." },
    { title: "Kubernetes Ingress", text: "An ingress controller (NGINX/Envoy) is a reverse proxy routing `shop.in/api` and `shop.in/admin` to different services in the cluster." },
  ],
  "hld-api-gateway": [
    { title: "Netflix", text: "Netflix popularised a gateway layer that tailors responses for each device type (TV, phone, browser) — a backend-for-frontend approach." },
    { title: "Swiggy-style home screen", text: "One call to `/home` fans out to restaurants, offers, recommendations and cart services; the gateway merges the results into a single response." },
    { title: "Public API platforms", text: "AWS API Gateway or Kong enforce API keys, quotas per plan, and usage metering before requests reach your services." },
    { title: "Versioning", text: "The gateway routes `/v1/orders` to the old service and `/v2/orders` to the new one, so clients migrate at their own pace." },
  ],
  "hld-websockets": [
    { title: "WhatsApp Web / Slack", text: "Messages, typing indicators and read receipts flow over a long-lived connection in both directions." },
    { title: "Stock trading apps", text: "Zerodha-style tickers push price changes many times a second; the client also sends orders on the same connection." },
    { title: "Multiplayer games", text: "Player moves go up and game state comes down continuously; HTTP request/response would add far too much overhead." },
    { title: "Google Docs-style collaboration", text: "Each keystroke is sent as an operation and other editors receive it instantly so cursors and text stay in sync." },
  ],
  "hld-grpc": [
    { title: "Internal microservices", text: "Checkout calls Pricing, Inventory and Promotions via gRPC with shared `.proto` contracts — fast, typed and generated for Java and Go alike." },
    { title: "Kubernetes and etcd", text: "Many infrastructure tools use gRPC between components; etcd's client API is gRPC." },
    { title: "Streaming uploads", text: "A client-streaming RPC uploads a large file in chunks and gets one response at the end." },
    { title: "Proto contract", text: "A minimal contract:", code: "syntax = \"proto3\";\nservice PriceService {\n  rpc GetPrice (PriceRequest) returns (PriceReply);\n}\nmessage PriceRequest { string sku = 1; string pincode = 2; }\nmessage PriceReply   { int64 paise = 1; }" },
  ],
  "hld-stateless-stateful": [
    { title: "Spring Session + Redis", text: "Adding Spring Session moves HTTP sessions from Tomcat memory into Redis, so any instance can serve any user and deployments don't log people out." },
    { title: "JWT auth for mobile apps", text: "The app sends a short-lived signed access token with each request; servers verify it without a database lookup, and a refresh token gets a new one." },
    { title: "Kubernetes autoscaling", text: "Pods of a stateless API can be added and killed freely by the Horizontal Pod Autoscaler; stateful sets (databases) need special handling." },
    { title: "File uploads", text: "Uploads go to S3, not the server's disk — otherwise the file vanishes when that container is replaced." },
  ],
  "hld-realtime-options": [
    { title: "ChatGPT-style streaming text", text: "AI responses are typically streamed token by token with Server-Sent Events over one HTTP response." },
    { title: "Cricket score widget", text: "SSE pushes each ball's update; the browser reconnects automatically if the connection drops." },
    { title: "Order status page", text: "Polling every 15–30 s is perfectly fine for 'preparing → out for delivery' and needs no special infrastructure." },
    { title: "Chat with the delivery partner", text: "Two-way, instant messages → WebSocket (falling back to long polling on restrictive networks)." },
  ],
  "hld-load-balancers": [
    { title: "Black Friday / Big Billion Days", text: "Load balancers spread a sudden 20× traffic spike across hundreds of freshly autoscaled instances." },
    { title: "Rolling deployments", text: "Instances are taken out of the LB one at a time (connection draining), upgraded, health-checked and added back — zero downtime." },
    { title: "AWS ALB vs NLB", text: "ALB (L7) routes by path/host and terminates TLS for web apps; NLB (L4) handles millions of TCP connections with very low latency, e.g. for game servers." },
    { title: "Database read replicas", text: "Load balancing isn't only for web servers — a proxy like PgBouncer/HAProxy can spread read queries across replicas." },
  ],
  "hld-cdn": [
    { title: "Netflix Open Connect", text: "Netflix places its own caching servers inside ISPs' networks so popular shows stream from very close to viewers." },
    { title: "Hotstar during IPL", text: "Live video is cut into short segments that CDNs cache and serve to millions of concurrent viewers." },
    { title: "Product images", text: "E-commerce sites serve resized images from a CDN with long TTLs and fingerprinted URLs." },
    { title: "Edge logic", text: "CDNs can also run small functions at the edge (redirects, A/B cookies, geo-blocking) before requests reach the origin." },
  ],
  "hld-dns": [
    { title: "Blue/green deploys", text: "Switch traffic from the old to the new environment by changing a DNS record with a short TTL (or a weighted 10% → 100% shift)." },
    { title: "Multi-region failover", text: "Route 53 health checks stop returning the IP of a failed region so new lookups go to the healthy one." },
    { title: "CNAME to a CDN", text: "`www.shop.in CNAME shop.cdnprovider.net` hands traffic to the CDN, which then picks the nearest edge." },
    { title: "Email", text: "MX records tell other mail servers where to deliver email for your domain; TXT records (SPF/DKIM) prove which servers may send it." },
  ],
  "redis-cache-aside": [
    { title: "Product page", text: "`product:{id}` is cached for 10 minutes; a price update writes Postgres then deletes the key, so the next view reloads the new price." },
    { title: "User profile in Spring", text: "`@Cacheable(\"users\")` on `findById` and `@CacheEvict(\"users\", key = \"#id\")` on `update` implement cache-aside with Spring's cache abstraction backed by Redis.", code: "@Cacheable(value = \"users\", key = \"#id\")\npublic User findById(long id) { return repo.findById(id).orElseThrow(); }\n\n@CacheEvict(value = \"users\", key = \"#user.id\")\npublic User update(User user) { return repo.save(user); }" },
    { title: "Config and feature flags", text: "Rarely-changing settings are cached with a short TTL so a change propagates within a minute without explicit invalidation." },
  ],
  "redis-stampede": [
    { title: "Homepage after a deploy", text: "A fresh deployment flushes local caches; thousands of requests rebuild the same homepage at once — a classic herd. Pre-warm hot keys before shifting traffic." },
    { title: "Flash-sale product", text: "One product page gets 100k views a second when the sale opens; a rebuild lock plus a stale copy keeps the DB at one query per refresh." },
    { title: "Leaderboards", text: "A job recomputes the top-100 every 30 s and writes it to Redis, so user requests never trigger the expensive query." },
  ],
  "hld-replication": [
    { title: "Read-heavy apps", text: "A news site sends 95% of queries (article reads) to replicas and only edits to the primary." },
    { title: "Managed databases", text: "AWS RDS Multi-AZ keeps a synchronous standby in another zone and fails over automatically; read replicas are separate, asynchronous copies." },
    { title: "Analytics without hurting users", text: "Heavy reporting queries run on a dedicated replica so dashboards can't slow down checkout." },
  ],
  "hld-sharding": [
    { title: "Instagram", text: "Instagram mapped thousands of logical shards onto far fewer physical Postgres servers, so shards could be moved as the fleet grew." },
    { title: "Multi-tenant SaaS", text: "Each customer company's data lives on one shard chosen by `tenant_id`; very large tenants get dedicated shards." },
    { title: "Chat messages", text: "Messages are partitioned by `conversation_id` so a whole chat history sits together and loads with one query." },
  ],
  "kafka-consumer-groups": [
    { title: "Order events", text: "`orders` topic consumed by `billing`, `inventory`, `notifications` and `analytics` groups — each processes every event independently." },
    { title: "Scaling a slow consumer", text: "Email sending lags behind; you add consumers to the `email` group up to the partition count, and lag drains." },
    { title: "Spring Kafka", text: "`@KafkaListener(topics = \"orders\", groupId = \"billing\", concurrency = \"6\")` runs six consumers in one app instance, sharing the partitions." },
  ],
  "ds-cap": [
    { title: "Banking ledger (CP)", text: "During a network split, a bank prefers to reject a transfer rather than risk a double spend." },
    { title: "Shopping cart (AP)", text: "Amazon's Dynamo kept carts writable during failures and merged conflicting versions later — an availability-first choice." },
    { title: "Leader election (CP)", text: "ZooKeeper/etcd refuse writes without a majority, so two leaders can never be elected on both sides of a partition." },
  ],
  "ds-2pc": [
    { title: "XA transactions", text: "Older Java EE apps used XA to commit a database update and a JMS message together — correct, but slow and fragile under failures." },
    { title: "Distributed SQL", text: "Databases like Spanner and CockroachDB run commit protocols internally across shards, replicating the coordinator's state so it can't simply disappear." },
    { title: "E-commerce checkout", text: "Most product companies use a saga instead: reserve stock → charge payment → confirm, with compensations (release stock, refund) if a step fails." },
  ],
  "rel-circuit-breakers": [
    { title: "Payment provider outage", text: "When the gateway's error rate spikes, the breaker opens and orders are accepted as 'payment pending' instead of timing out." },
    { title: "Recommendations widget", text: "If the recommendation service is slow, the breaker opens and the page shows a static 'popular items' list — the rest of the page still loads." },
    { title: "Resilience4j in Spring Boot", text: "Annotate the call and give a fallback:", code: "@CircuitBreaker(name = \"payments\", fallbackMethod = \"pending\")\npublic PaymentResult charge(Order o) { return gateway.charge(o); }\n\nprivate PaymentResult pending(Order o, Throwable t) { return PaymentResult.pending(o.id()); }" },
  ],
  "rel-rate-limiting": [
    { title: "OTP endpoint", text: "Max 3 OTP requests per phone number per 10 minutes and 20 per IP per hour — stops SMS-cost abuse and brute force." },
    { title: "Public API tiers", text: "Free plan 60 requests/minute, paid plan 1,000/minute, enforced per API key at the gateway." },
    { title: "Login attempts", text: "After 5 failed logins, the account is throttled with increasing delays to slow down password guessing." },
  ],
};
