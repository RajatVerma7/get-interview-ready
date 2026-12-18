import type { VisualLessonDef } from "../schema.ts";
import { e, f, n } from "./helpers.ts";

/* ───────────── URL shortener ───────────── */

export const SD_URL_SHORTENER: VisualLessonDef = {
  id: "sd-url-shortener",
  hook: "The classic first system design question, step by step.",
  intro: {
    what: "A **URL shortener** (like bit.ly) turns a long link such as `https://shop.in/products/running-shoes?color=blue&size=9&ref=insta` into a short one like `sho.rt/aZ3k9Q`. When someone opens the short link, the service instantly **redirects** them to the original long link.",
    problem: "Long links are ugly, break in SMS and print, and are impossible to type. Marketers also want to know how many people clicked. You need to create billions of unique short codes that never clash, and redirect people in milliseconds — even when one link goes viral and gets millions of clicks in an hour.",
    analogy: "A coat-check counter. You hand over a big coat (the long URL) and get a small numbered token (the short code). Anyone who shows the token gets the right coat back instantly. The counter must never give two people the same number.",
    useCases: [
      "bit.ly, TinyURL, t.co (Twitter/X), lnkd.in (LinkedIn).",
      "SMS campaigns and printed QR codes with click tracking.",
      "Interview favourite: tests ID generation, caching, read-heavy scaling and redirects.",
    ],
    terms: [
      { term: "Short code", meaning: "The few characters after the domain (`aZ3k9Q`) that identify one link." },
      { term: "Redirect (301 / 302)", meaning: "A response telling the browser “go to this other URL instead”." },
      { term: "Base62", meaning: "Writing a number using 0-9, a-z, A-Z (62 symbols) to make it short." },
      { term: "Read-heavy", meaning: "Far more reads (clicks) than writes (new links) — here about 100 : 1." },
      { term: "Cache-aside", meaning: "Check the cache first, fall back to the database on a miss." },
      { term: "Collision", meaning: "Two different long URLs accidentally getting the same short code." },
    ],
  },
  scenes: [
    {
      title: "Step 1 · What must it do?",
      text: "Start every design by agreeing on scope. **Functional**: create a short link (maybe a custom alias and expiry), redirect a short link to the long one, show click counts. **Non-functional**: redirects must be very fast and always available; codes must never collide.",
      nodes: [n("fr", "box", "Functional", 280, 200, { tone: "accent", rows: ["create short URL", "redirect short → long", "click analytics"], w: 220 }), n("nfr", "box", "Non-functional", 690, 200, { tone: "violet", rows: ["redirect p99 < 50 ms", "highly available", "no collisions", "read-heavy (100:1)"], w: 220 })],
    },
    {
      title: "Step 2 · How big is it?",
      text: "Quick maths decides the design. **100M new links/month** ≈ 40 writes/s. **10B clicks/month** ≈ 4,000 reads/s (peaks ~20k/s). Keep links 5 years → ~6B links × ~500 bytes ≈ **3 TB**. And 7 base62 characters give 62⁷ ≈ **3.5 trillion** codes — more than enough.",
      nodes: [n("w", "box", "Writes", 200, 120, { rows: ["100M / month", "≈ 40 / s"], w: 180 }), n("r", "box", "Reads (clicks)", 200, 290, { tone: "warn", rows: ["10B / month", "≈ 4,000 / s · peak 20k"], w: 210 }), n("s", "db", "Storage", 560, 120, { rows: ["6B links × 500 B", "≈ 3 TB"], w: 180 }), n("k", "box", "Code space", 560, 290, { tone: "ok", rows: ["62^7 ≈ 3.5 trillion"], w: 200 }), n("x", "box", "Conclusion", 850, 200, { tone: "accent", rows: ["optimise reads", "cache heavily"], w: 160 })],
    },
    {
      title: "Step 3 · The API",
      text: "Two core endpoints. `POST /v1/urls` with the long URL returns the short URL. `GET /{code}` answers with a **redirect** — status 302 and a `Location` header pointing to the long URL; the browser follows it automatically.",
      nodes: [n("c", "client", "Client", 120, 200), n("api", "server", "Shortener API", 520, 200, { tone: "accent", rows: ["POST /v1/urls {longUrl}", "→ 201 {shortUrl}", "GET /{code}", "→ 302 Location: longUrl"], w: 240 })],
      edges: [e("c", "api")],
      flows: [f("c api", "POST /v1/urls", { at: 0, dur: 1.3 }), f("api c", "sho.rt/aZ3k9Q", { at: 1.4, dur: 1.3, tone: "ok" })],
    },
    {
      title: "Step 4 · The core idea: number → short code",
      text: "Give every new link a unique **number** (an ID), then write that number in **base62** to make it short: ID 125,000,000,000 becomes a 7-character code. Unique numbers guarantee unique codes — no collision checks needed.",
      nodes: [n("id", "box", "Unique ID", 200, 200, { rows: ["125000000000"], w: 170 }), n("b62", "box", "Base62 encode", 500, 200, { tone: "accent", sub: "alphabet 0-9 a-z A-Z" }), n("code", "box", "Short code", 800, 200, { tone: "ok", rows: ["2crtgcg"], w: 150 })],
      edges: [e("id", "b62"), e("b62", "code")],
      flows: [f("id b62 code", "encode", { dur: 2 })],
      key: "To avoid one central counter, each server reserves a range of IDs (e.g. 1,000,000–1,999,999) and hands them out locally.",
    },
    {
      title: "Step 5 · Write path: creating a link",
      text: "The API validates the URL, takes the next ID from its locally reserved range, encodes it in base62, saves `code → long URL` in the database and returns the short link.",
      nodes: [n("c", "client", "Client", 90, 200), n("api", "server", "Shortener API", 360, 200, { tone: "accent", rows: ["range 1.0M–1.99M", "next: 1,000,042"], w: 190 }), n("ids", "box", "ID range allocator", 360, 60, { sub: "hands out ranges" }), n("db", "db", "Database", 750, 200, { rows: ["aZ3k9Q → https://shop.in/…"], w: 230 })],
      edges: [e("c", "api"), e("ids", "api", { dashed: true, label: "occasionally" }), e("api", "db")],
      flows: [f("c api", "POST long URL", { dur: 1.2 }), f("api db", "INSERT code, url", { dur: 1.2, tone: "violet" }), f("api c", "201 sho.rt/aZ3k9Q", { dur: 1.2, tone: "ok" })],
    },
    {
      title: "Step 6 · Read path: the redirect",
      text: "A click hits a **stateless redirect service**. It looks the code up in **Redis** first (cache-aside); on a miss it reads the database and fills the cache. Then it replies `302 Location: …` and the browser goes to the long URL. Click events are sent to Kafka **asynchronously** so analytics never slows the redirect.",
      nodes: [n("u", "user", "User click", 90, 200), n("rs", "server", "Redirect service", 360, 200, { tone: "accent" }), n("r", "cache", "Redis", 650, 90, { tone: "ok", rows: ["aZ3k9Q → long URL"], w: 180 }), n("db", "db", "Database", 650, 230), n("k", "queue", "Kafka: clicks", 650, 350, { tone: "violet" })],
      edges: [e("u", "rs"), e("rs", "r"), e("rs", "db", { dashed: true }), e("rs", "k", { dashed: true })],
      flows: [f("u rs", "GET /aZ3k9Q", { at: 0, dur: 1 }), f("rs r rs", "HIT", { at: 1, dur: 1.2, tone: "ok" }), f("rs u", "302 Location", { at: 2.3, dur: 1, tone: "ok" }), f("rs k", "click event", { at: 2.4, dur: 1, tone: "violet" })],
    },
    {
      title: "Step 7 · Scale for viral links",
      text: "Reads dominate, so scale the read path: many redirect servers behind a load balancer, Redis holding hot codes, and the **CDN edge** caching redirects for the most viral links. The database is a key-value lookup by code, so it shards easily by `hash(code)`.",
      nodes: [n("u", "user", "Millions of clicks", 100, 200), n("cdn", "cdn", "CDN edge", 320, 200, { tone: "ok", sub: "caches hot redirects" }), n("lb", "lb", "Load balancer", 540, 200), n("rs", "server", "Redirect × N", 760, 110), n("r", "cache", "Redis cluster", 760, 230), n("db", "db", "Sharded DB", 760, 340)],
      edges: [e("u", "cdn"), e("cdn", "lb", { dashed: true }), e("lb", "rs"), e("rs", "r"), e("rs", "db", { dashed: true })],
      flows: [f("u cdn u", "edge HIT", { at: 0, dur: 1.2, tone: "ok" }), f("u cdn lb rs", "miss", { at: 0.8, dur: 2, tone: "warn" })],
    },
    {
      title: "Step 8 · Trade-offs and failure cases",
      text: "**301 vs 302**: 301 is cached by browsers (less load, but you lose click counts); 302 always comes back to you (accurate analytics). **Sequential codes are guessable** — shuffle IDs or use random codes if links are private. If Redis fails, read the DB with rate limits; if the ID allocator fails, servers keep using ranges they already hold.",
      nodes: [n("a", "box", "301 permanent", 230, 100, { rows: ["browser caches it", "✗ lose analytics"], w: 190 }), n("b", "box", "302 temporary", 230, 300, { tone: "accent", rows: ["hits us every time", "✓ accurate clicks"], w: 190 }), n("r", "cache", "Redis", 660, 100, { down: true }), n("db", "db", "Database", 660, 300, { tone: "warn", sub: "rate-limited fallback" })],
      edges: [e("r", "db", { dashed: true, tone: "warn", label: "fallback" })],
    },
  ],
  recap: [
    "Clarify requirements, then estimate: ~40 writes/s vs ~4,000 reads/s → design for reads.",
    "Unique ID → base62 → short code; pre-allocated ID ranges avoid a central bottleneck and collisions.",
    "Redirect path: stateless service → Redis → DB on miss → 302; analytics via Kafka, off the hot path.",
    "Scale reads with CDN + cache + many stateless servers; shard the code→URL table by hash(code).",
    "Know the 301 vs 302 trade-off and the guessability issue of sequential codes.",
  ],
  mistakes: [
    "Using a hash of the long URL and ignoring collisions.",
    "Writing analytics synchronously on every redirect.",
    "Designing the write path in detail and forgetting the read path carries 99% of the traffic.",
  ],
  interview:
    "\"It's 100:1 read-heavy, so I'll optimise redirects. Each API server leases ID ranges and base62-encodes them into 7-char codes, so there are no collisions. Redirects go through a stateless service with Redis cache-aside and a CDN for viral links, returning 302 so we can count clicks; click events go to Kafka asynchronously. The code→URL table is a key-value lookup sharded by hash(code).\"",
  sources: [
    { title: "Redirections in HTTP — MDN", url: "https://developer.mozilla.org/docs/Web/HTTP/Guides/Redirections", note: "301 vs 302 vs 307/308 and how browsers treat them." },
    { title: "Ticket servers: distributed unique primary keys on the cheap — Flickr", url: "http://code.flickr.net/2010/02/08/ticket-servers-distributed-unique-primary-keys-on-the-cheap/", note: "A real ID-generation approach." },
    { title: "Sharding & IDs at Instagram", url: "https://instagram-engineering.com/sharding-ids-at-instagram-1cf5a71e5a5c", note: "How Instagram generated unique IDs across shards." },
  ],
};

/* ───────────── Pastebin ───────────── */

export const SD_PASTEBIN: VisualLessonDef = {
  id: "sd-pastebin",
  hook: "Store text, share a link — learn where big blobs belong.",
  intro: {
    what: "**Pastebin** is a service where you paste a chunk of text or code, get a unique link, and share it. Anyone with the link can view it; pastes can be public, unlisted or private, and can expire after a set time.",
    problem: "Developers share logs, configs and code snippets constantly — too big for chat, too temporary for a document. The service has to store millions of pastes (some several MB), serve popular ones fast, keep private ones private, and automatically clean up expired ones without someone deleting them by hand.",
    analogy: "A cloakroom for documents. You leave a folder (the text), get a ticket (the link), and the folder is stored in a big warehouse (object storage) while a small index card (metadata) records where it is, who owns it, and when to throw it away.",
    useCases: [
      "pastebin.com, GitHub Gists, hastebin.",
      "Sharing logs or stack traces with teammates.",
      "Interview favourite: tests separating metadata from blob storage, expiry, and read-heavy access.",
    ],
    terms: [
      { term: "Paste", meaning: "One stored piece of text with its own id and link." },
      { term: "Metadata", meaning: "Small facts about the paste: id, owner, size, visibility, expiry — kept in a database." },
      { term: "Object storage (S3)", meaning: "Cheap, durable storage for large files (“blobs”), addressed by a key." },
      { term: "Presigned URL", meaning: "A temporary link that lets a client upload/download directly to S3." },
      { term: "TTL / expiry", meaning: "When the paste should be deleted automatically." },
      { term: "Unlisted", meaning: "Not shown publicly, but anyone with the link can open it." },
    ],
  },
  scenes: [
    {
      title: "Step 1 · What must it do?",
      text: "Create a paste (text, language, expiry, visibility), read it by link, and delete or expire it. Reads are about 10× writes, pastes can be up to ~10 MB, and content must never be lost before it expires.",
      nodes: [n("fr", "box", "Functional", 280, 200, { tone: "accent", rows: ["create paste", "read by link", "expire / delete", "public · unlisted · private"], w: 230 }), n("nfr", "box", "Non-functional", 690, 200, { tone: "violet", rows: ["fast reads", "durable content", "max ~10 MB", "reads ≈ 10× writes"], w: 210 })],
    },
    {
      title: "Step 2 · How big is it?",
      text: "**1M pastes/day** ≈ 12 writes/s, ~120 reads/s on average. At ~10 KB each that's **10 GB/day ≈ 3.6 TB/year** of text — but the metadata per paste is tiny. That split is the key insight.",
      nodes: [n("w", "box", "Writes", 200, 120, { rows: ["1M / day ≈ 12 / s"], w: 190 }), n("r", "box", "Reads", 200, 290, { rows: ["≈ 120 / s (peaks 10×)"], w: 200 }), n("c", "db", "Content", 560, 120, { tone: "warn", rows: ["10 GB / day", "≈ 3.6 TB / year"], w: 170 }), n("m", "db", "Metadata", 560, 290, { tone: "ok", rows: ["~200 B per paste"], w: 170 }), n("x", "box", "Insight", 850, 200, { tone: "accent", rows: ["blobs ≠ metadata"], w: 160 })],
    },
    {
      title: "Step 3 · The API",
      text: "`POST /pastes` with content, TTL and visibility returns an id and URL. `GET /pastes/{id}` returns the paste. `DELETE /pastes/{id}` removes it (owner only).",
      nodes: [n("c", "client", "Client", 120, 200), n("api", "server", "Paste API", 520, 200, { tone: "accent", rows: ["POST /pastes {content, ttl, visibility}", "→ {id, url}", "GET /pastes/{id}", "DELETE /pastes/{id}"], w: 290 })],
      edges: [e("c", "api")],
      flows: [f("c api", "POST", { at: 0, dur: 1.2 }), f("api c", "pb.in/k8Ft2", { at: 1.3, dur: 1.2, tone: "ok" })],
    },
    {
      title: "Step 4 · Core idea: blobs in S3, metadata in a database",
      text: "Big text goes to **object storage** (S3) — cheap, durable, effectively unlimited. A small **metadata row** (id, owner, S3 key, size, visibility, expiry) goes to a database you can query and index. Databases hate multi-MB rows; S3 hates queries — so use each for what it's good at.",
      nodes: [n("api", "server", "Paste API", 200, 200, { tone: "accent" }), n("db", "db", "Metadata DB", 650, 100, { rows: ["k8Ft2 · user 7 · 12 KB · exp 7d"], w: 250 }), n("s3", "box", "S3 bucket", 650, 300, { tone: "ok", rows: ["pastes/k8Ft2 → (12 KB text)"], w: 240 })],
      edges: [e("api", "db"), e("api", "s3")],
    },
    {
      title: "Step 5 · Write path",
      text: "Get a unique id (from a pre-generated pool of random ids), upload the content to S3 under that key, then insert the metadata row and return the URL. For big pastes the client can upload straight to S3 with a **presigned URL**, so the API servers don't carry the bytes.",
      nodes: [n("c", "client", "Client", 90, 200), n("api", "server", "Paste API", 340, 200, { tone: "accent" }), n("kg", "box", "Key pool", 340, 60, { rows: ["k8Ft2, Qz71m, …"], w: 170 }), n("s3", "box", "S3", 700, 110, { tone: "ok" }), n("db", "db", "Metadata DB", 700, 300)],
      edges: [e("c", "api"), e("kg", "api", { dashed: true }), e("api", "s3"), e("api", "db")],
      flows: [f("c api", "content", { dur: 1.1 }), f("api s3", "PUT k8Ft2", { dur: 1.2, tone: "ok" }), f("api db", "INSERT metadata", { dur: 1.2, tone: "violet" }), f("api c", "URL", { dur: 1.1, tone: "ok" })],
      key: "Write the blob first, metadata second — a paste is never visible without its content.",
    },
    {
      title: "Step 6 · Read path",
      text: "Look up metadata (from cache, then DB), check visibility/expiry, then fetch the content. Popular **public** pastes are served through a **CDN** so S3 and your servers barely see them.",
      nodes: [n("u", "user", "Reader", 90, 200), n("cdn", "cdn", "CDN", 300, 200, { tone: "ok" }), n("api", "server", "Paste API", 520, 200, { tone: "accent" }), n("r", "cache", "Redis", 790, 80, { sub: "metadata" }), n("db", "db", "Metadata DB", 790, 200), n("s3", "box", "S3", 790, 320, { tone: "ok" })],
      edges: [e("u", "cdn"), e("cdn", "api", { dashed: true }), e("api", "r"), e("api", "db", { dashed: true }), e("api", "s3")],
      flows: [f("u cdn u", "hot paste: HIT", { at: 0, dur: 1.2, tone: "ok" }), f("u cdn api r", "miss → metadata", { at: 1, dur: 2 }), f("api s3 api", "content", { at: 3, dur: 1.4, tone: "ok" })],
    },
    {
      title: "Step 7 · Expiry without a giant DELETE",
      text: "Don't scan the whole table every minute. Store `expires_at`, make reads treat expired pastes as gone immediately, and let a background worker (plus **S3 lifecycle rules**) delete expired objects in batches during quiet hours.",
      nodes: [n("w", "worker", "Expiry worker", 220, 200, { tone: "accent", sub: "every 10 min, batches" }), n("db", "db", "Metadata DB", 620, 100, { rows: ["WHERE expires_at < now()"], w: 220 }), n("s3", "box", "S3 lifecycle rule", 620, 300, { tone: "ok", sub: "auto-delete prefix" })],
      edges: [e("w", "db"), e("w", "s3")],
      flows: [f("w db", "batch of 1,000", { dur: 1.4, tone: "warn" }), f("w s3", "delete objects", { dur: 1.4, tone: "bad" })],
    },
    {
      title: "Step 8 · Privacy, abuse and failures",
      text: "**Unlisted** pastes rely on unguessable random ids; **private** ones require login. Rate-limit creation and scan for leaked secrets. If the S3 upload fails, don't write metadata; orphaned blobs are cleaned up by lifecycle rules.",
      nodes: [n("c", "client", "Client", 120, 200), n("api", "server", "Paste API", 450, 200, { tone: "accent", rows: ["rate limit", "secret scanner", "auth for private"], w: 190 }), n("s3", "box", "S3", 800, 120, { down: true }), n("db", "db", "Metadata DB", 800, 290, { sub: "not written" })],
      edges: [e("c", "api"), e("api", "s3", { tone: "bad", dashed: true }), e("api", "db", { dashed: true })],
      flows: [f("api c", "503 try again", { dur: 1.4, tone: "bad" })],
    },
  ],
  recap: [
    "Separate large content (S3/object storage) from small metadata (database).",
    "Write the blob first, then metadata; use presigned URLs for large uploads.",
    "Read: metadata from cache/DB, content from S3, popular public pastes via CDN.",
    "Expiry: check on read, delete lazily in batches, use S3 lifecycle rules.",
    "Random, unguessable ids for unlisted pastes; auth for private ones.",
  ],
  mistakes: [
    "Storing multi-MB text in database rows.",
    "Deleting expired pastes with one huge query that locks the table.",
    "Sequential ids for unlisted pastes — anyone can enumerate them.",
  ],
  interview:
    "\"Paste content goes to S3 under a random 8-char id; metadata — owner, size, visibility, expiry — lives in Postgres and is cached in Redis. Public pastes are served via CDN. Expiry is enforced on read and cleaned by a batch worker plus S3 lifecycle rules. Large pastes upload directly to S3 with presigned URLs.\"",
  sources: [
    { title: "Uploading objects with presigned URLs — Amazon S3 docs", url: "https://docs.aws.amazon.com/AmazonS3/latest/userguide/PresignedUrlUploadObject.html", note: "Letting clients upload directly to object storage." },
    { title: "Uploading to Amazon S3 directly from a web or mobile app — AWS Compute Blog", url: "https://aws.amazon.com/tw/blogs/compute/uploading-to-amazon-s3-directly-from-a-web-or-mobile-application/" },
  ],
};

export const SD_BEGINNER_1 = [SD_URL_SHORTENER, SD_PASTEBIN];
