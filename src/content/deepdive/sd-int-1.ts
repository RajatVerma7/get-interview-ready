import type { DeepDive } from "../schema.ts";

/* ════════════════════════════════════════════════════════════════════
   SYSTEM DESIGN — Intermediate problems (part 1): worked solutions
   Chat, news feed, Instagram, YouTube, file storage, e-commerce.
   Shown collapsed as "Worked solution" on design-problem pages; the
   workspace below each page holds the requirements and quick reference.
   ════════════════════════════════════════════════════════════════════ */

const CHAT: DeepDive = {
  id: "sd-chat-application",
  title: "Worked solution: WhatsApp-style chat",
  minutes: 35,
  goal: "Walk through a 45-minute chat design: scope, persistent connections and routing, message ids and ordering, delivery receipts, offline sync, group fan-out, and failure handling.",
  prereqs: ["WebSockets", "Kafka basics", "Cassandra / wide-column data modelling"],
  sections: [
    {
      heading: "Start here: what makes chat hard",
      blocks: [
        { kind: "prose", md: "Chat looks simple (send text, show text) but has three hard parts:\n1. **Pushing** messages to users instantly, which needs ~100M always-open connections.\n2. **Never losing or reordering** messages, even when phones go offline, switch networks or servers crash.\n3. **Groups**: one message becomes up to 500 deliveries.\n\n**Analogy.** A post office where every customer has a personal pneumatic tube (WebSocket) to their desk. The post office must know which branch each tube is connected to, keep a copy of every letter until it's confirmed received, and photocopy letters sent to groups.\n\n**Interview flow (45 min):** clarify scope (1:1 + groups, receipts, presence, media; E2E encryption?) → estimates (20B msgs/day, ~1M msgs/s peak, 100M connections) → API (WebSocket events + REST history) → high-level design → deep dives on delivery/ordering and groups → failures and trade-offs." },
        { kind: "diagram", caption: "High-level architecture", height: 300, uml: { classes: [
          { name: "Client", members: ["WebSocket", "local DB", "clientMsgId"] },
          { name: "Gateway", stereotype: "stateful fleet", members: ["holds connections", "heartbeats"] },
          { name: "SessionRegistry", stereotype: "Redis", members: ["userId -> gatewayId + deviceIds"] },
          { name: "ChatService", members: ["assign msgId", "persist", "route"] },
          { name: "MessageStore", stereotype: "Cassandra", members: ["(conv_id, bucket) -> messages"] },
          { name: "Kafka", members: ["topic per gateway / fan-out"] },
          { name: "PushService", members: ["APNs / FCM"] },
        ], relations: [
          ["Client", "Gateway", "WebSocket"],
          ["Gateway", "ChatService", "send"],
          ["ChatService", "MessageStore", "writes"],
          ["ChatService", "SessionRegistry", "lookup"],
          ["ChatService", "Kafka", "route to gateway"],
          ["Kafka", "Gateway", "deliver"],
          ["ChatService", "PushService", "offline"],
        ] } },
      ],
    },
    {
      heading: "Deep dive 1: sending, ordering and receipts",
      blocks: [
        { kind: "trace", caption: "Asha sends 'hi' to Ravi", steps: [
          "Asha's app stores the message locally with clientMsgId = uuid and shows one grey tick (pending).",
          "It sends {convId, clientMsgId, body} over its WebSocket to gateway G1.",
          "Chat service dedupes on (senderId, clientMsgId), assigns a server msgId that's monotonic per conversation (e.g. Snowflake / per-conv sequence), persists to Cassandra, and acks Asha: tick = sent.",
          "It looks up Ravi in the session registry: connected to gateway G7. It publishes to G7's topic (or calls G7 directly).",
          "G7 pushes the message to Ravi's device; Ravi's app stores it and acks; chat service records delivered and notifies Asha: double tick.",
          "When Ravi opens the chat, his app sends a read receipt with the latest msgId read → blue ticks (stored as last_read_msg_id per member, not per message).",
        ] },
        { kind: "prose", md: "**Ordering:** order is defined per conversation by the server-assigned msgId. Clients sort by it, not by their own clocks. Kafka partitions and Cassandra partitions keyed by conversation keep per-conversation order.\n\n**Delivery guarantee:** at-least-once with idempotent display (dedupe by msgId/clientMsgId on the device). A message is never considered delivered until the device acks.\n\n**Offline and multi-device sync:** each device keeps a cursor (last msgId synced per conversation, or a per-user inbox sequence). On reconnect it asks 'everything after cursor X', paged. Push notifications (APNs/FCM) wake offline phones; they're hints, not the delivery mechanism." },
      ],
    },
    {
      heading: "Deep dive 2: groups, presence and failures",
      blocks: [
        { kind: "prose", md: "**Group fan-out:** store the message **once** per group conversation; fan-out only delivery notifications. For each member, look up their gateway and route; offline members get a push and sync later. For 500-member groups at peak, fan-out workers consume from Kafka and batch per gateway. Read receipts in groups are aggregated ('read by 37') and sent lazily.\n\n**Presence:** gateways publish connect/disconnect and heartbeats; presence is stored in Redis with TTL and pushed only to users who have that contact's chat open or are in their recent list (subscribe-on-view), never broadcast to all contacts on every change.\n\n**Gateways:** each server holds ~500k–1M connections (epoll/Netty). Clients reconnect with **jittered exponential backoff** to avoid reconnect storms after a gateway or region failure. Gateway crash → session registry entries expire → clients reconnect elsewhere and resync from cursors.\n\n**Storage:** Cassandra table `messages` partitioned by `(conv_id, month_bucket)`, clustered by `msg_id DESC`, so 'latest 50 messages' is one partition read and huge groups don't create unbounded partitions.\n\n**E2E encryption** (Signal protocol): the server stores and routes only ciphertext; group messages are encrypted per member device (sender keys), which makes server-side search impossible and multi-device sync more complex." },
        { kind: "callout", tone: "success", title: "Trade-offs to say out loud", md: "WebSocket vs long polling (WebSocket for efficiency, fall back to long polling on bad networks); storing per-user inbox copies (fast sync, more storage) vs per-conversation storage (one copy, more reads); at-least-once + dedupe vs trying for exactly-once." },
      ],
    },
  ],
  outcomes: { explain: ["Connection routing via a session registry", "Per-conversation ordering with server ids", "Receipts and offline sync cursors", "Group fan-out"], implement: ["Message table partitioning by conversation and time bucket", "Client dedupe with clientMsgId"], gaps: ["Media upload follows the file storage design"] },
  exercises: [
    { level: "Design", prompt: "How do you implement read receipts in groups efficiently?", solution: "Store last_read_msg_id per (conversation, member) rather than per message; clients send updates when they read up to a point; aggregate counts on demand ('read by N'), and push receipt updates lazily or only to the sender with batching." },
    { level: "Design", prompt: "How does multi-device sync work?", solution: "Each device has its own session and sync cursor; messages are stored per conversation (or in a per-user inbox with a sequence); every device fetches everything after its cursor on connect and acks; sent messages from one device are also delivered to the sender's other devices." },
    { level: "Debug", prompt: "After a regional network blip, 30M clients reconnect at once and the gateways fall over. Fix it.", solution: "Clients use exponential backoff with full jitter on reconnect, gateways apply admission control (reject with retry-after when over capacity), sync requests are paged and rate limited, and autoscaling plus spare capacity absorb the rest." },
  ],
  interview: [
    { q: "How do you route a message to a user connected to some gateway among thousands?", a: "Maintain a session registry (userId/deviceId → gateway) in Redis updated on connect/disconnect with TTL heartbeats; the chat service looks it up and forwards via that gateway's queue or RPC.", bar: "Mentions what happens when the user is offline." },
    { q: "How do you guarantee ordering and no loss?", a: "Server assigns per-conversation monotonic ids, persists before acking, delivers at-least-once until device ack, and clients dedupe and sort by server id; offline devices sync from cursors." },
    { q: "Fan-out on write or read for groups?", a: "Store once per conversation (read-side), fan-out only notifications to online members' gateways; this avoids writing 500 copies while keeping delivery real-time." },
  ],
  references: [
    { title: "WhatsApp Engineering: 1 million is so 2011", url: "https://blog.whatsapp.com/1-million-is-so-2011" },
    { title: "Discord: How Discord stores trillions of messages", url: "https://discord.com/blog/how-discord-stores-trillions-of-messages" },
  ],
};

const FEED: DeepDive = {
  id: "sd-news-feed",
  title: "Worked solution: Twitter-style home timeline",
  minutes: 32,
  goal: "Design a home timeline with fan-out on write for normal users, fan-out on read for celebrities, cached timelines of ids, hydration and ranking, and handle the celebrity and inactive-user problems.",
  prereqs: ["Redis data structures", "Kafka basics"],
  sections: [
    {
      heading: "Start here: the core trade-off",
      blocks: [
        { kind: "prose", md: "A home timeline shows recent posts from everyone you follow. Two ways to build it:\n- **Fan-out on read (pull)**: when you open the app, fetch recent posts from all 500 accounts you follow and merge them. Cheap writes, expensive reads (and reads are 50× more frequent).\n- **Fan-out on write (push)**: when someone posts, push the post id into every follower's precomputed timeline. Reads become one cache lookup, but a celebrity with 100M followers creates 100M writes per post.\n\nThe standard answer is a **hybrid**.\n\n**Analogy.** A newspaper delivered to your door each morning (push) for most sources, but for a few huge publications you check the website yourself when you want (pull), because delivering them to every house is too costly." },
      ],
    },
    {
      heading: "The hybrid design",
      blocks: [
        { kind: "trace", caption: "Posting and reading", steps: [
          "Post: tweet stored in the tweet store (sharded by tweet id, Snowflake ids are time-sortable). Event published to Kafka.",
          "Fan-out workers fetch the author's followers (social graph service) and LPUSH the tweet id into each *active* follower's Redis timeline list, trimming to ~800 entries.",
          "If the author is a celebrity (> ~100k followers), skip fan-out. Their tweets are pulled at read time.",
          "Read: fetch the user's cached timeline ids (Redis list), plus recent tweet ids from the celebrities they follow (cached per celebrity), merge by id/time.",
          "Rank (optional): score candidates with a ranking service (engagement predictions) and take the top N.",
          "Hydrate: multi-get tweet objects, author profiles and counts from caches; return a page with a cursor.",
        ] },
        { kind: "prose", md: "**Details that score points:**\n- Only maintain cached timelines for **active users** (logged in within ~30 days). Inactive users' timelines are rebuilt on demand when they return (pull from followees).\n- Store **ids only** in timelines (8 bytes each); tweet content lives once in a tweet cache. 300M users × 800 ids × 8 B ≈ 2 TB of Redis, sharded.\n- **Read-your-writes**: insert the author's own tweet into their timeline synchronously so they see it immediately.\n- **Deletes and unfollows**: filter at read time (tweet deleted → hydration drops it; unfollow → filter by current follow set) and lazily clean.\n- **Counts** (likes, retweets): sharded counters / approximate, cached.\n- **Pagination**: cursor = last tweet id (max_id), not offset." },
      ],
    },
    {
      heading: "Scaling and failure handling",
      blocks: [
        { kind: "prose", md: "- **Fan-out throughput**: 6k posts/s × ~200 average followers ≈ 1.2M timeline inserts/s; Redis pipelines and batching per shard. Kafka lets fan-out lag during spikes (eventual consistency is fine for timelines).\n- **Hot celebrities**: their tweet lists are read by millions; replicate those cache keys and serve from local caches.\n- **Cache loss**: timelines are derived data and can be rebuilt from the graph and tweet store; rebuild lazily on miss with rate limiting.\n- **Ranking**: candidate generation (follow graph + out-of-network recommendations) → feature fetch → ML model scoring → filtering (blocked, muted, seen) → mixing (ads, diversity).\n- **Social graph**: follows sharded by user id; both directions stored (followers, following) for fast lookups." },
        { kind: "callout", tone: "info", title: "Numbers to remember", md: "300M DAU, ~6k writes/s, ~350k reads/s: reads dominate by ~50×, which is why precomputing timelines pays off." },
      ],
    },
  ],
  outcomes: { explain: ["Push vs pull vs hybrid", "Why ids-only timelines", "Active-user optimisation"], implement: ["Redis list timelines with trimming", "Merge of pushed and pulled ids"], gaps: ["Ranking models in depth"] },
  exercises: [
    { level: "Design", prompt: "Where do you draw the celebrity threshold and why?", solution: "Around where fan-out cost per post outweighs read-merge cost, often ~10k–100k followers, tuned by measuring fan-out lag and read latency. Above it, tweets are pulled at read time and merged; below, pushed." },
    { level: "Design", prompt: "How do you handle a user who unfollows someone?", solution: "Update the graph immediately; filter that author's tweets from the cached timeline at read time using the current following set; optionally clean the timeline asynchronously. Future posts aren't fanned out to them." },
    { level: "Optimize", prompt: "Redis memory for timelines is too high. What do you change?", solution: "Keep timelines only for active users, reduce length (e.g. 800 → 500), store compact ids, rebuild on demand for returning users, and shard across more nodes." },
  ],
  interview: [
    { q: "Fan-out on write vs fan-out on read?", a: "Write-time fan-out makes reads cheap but celebrity posts expensive; read-time fan-out makes writes cheap but reads expensive. Use a hybrid: push for normal users, pull and merge for celebrities.", bar: "Mentions inactive users and ids-only timelines." },
    { q: "How does an author see their own tweet immediately?", a: "Write it synchronously into their own timeline (or merge their recent tweets at read time) for read-your-writes, while fan-out to followers is asynchronous." },
    { q: "How would you paginate the timeline?", a: "Cursor-based with the last seen tweet id (max_id/since_id), since ids are time-sortable; avoids offset issues as new tweets arrive." },
  ],
  references: [
    { title: "X Engineering: The infrastructure behind Twitter: scale", url: "https://blog.x.com/engineering/en_us/topics/infrastructure/2017/the-infrastructure-behind-twitter-scale" },
    { title: "Raffi Krikorian: Timelines at Scale (InfoQ talk)", url: "https://www.infoq.com/presentations/Twitter-Timeline-Scalability/" },
  ],
};

const INSTAGRAM: DeepDive = {
  id: "sd-instagram",
  title: "Worked solution: Instagram",
  minutes: 32,
  goal: "Design photo upload with presigned URLs and async processing, CDN-backed delivery, the follow graph and feed, likes/comments at scale, and stories with TTL.",
  prereqs: ["News feed", "CDN", "Object storage"],
  sections: [
    {
      heading: "Start here: a media-heavy feed",
      blocks: [
        { kind: "prose", md: "Instagram = **upload media** + **follow people** + **feed** + **engagement** (likes, comments) + **stories** that vanish after 24 h. Compared with Twitter, the new challenges are **large binary files** (photos, videos) and **image processing**.\n\n**Analogy.** A photo lab chain: you drop off film at any counter (upload), the lab develops several print sizes in the back (processing), copies are stocked in every local shop (CDN), and your friends' albums are updated (feed).\n\nKey numbers to state: 500M DAU, ~100M uploads/day (~1,200/s, peaks ×3), each photo stored in ~4 sizes (~2 MB total) → ~200 TB/day. Reads massively dominate: serve images from CDN, never from app servers." },
      ],
    },
    {
      heading: "Upload and media pipeline",
      blocks: [
        { kind: "trace", caption: "Uploading a photo", steps: [
          "App asks POST /media/uploads → server returns a presigned S3 URL and a mediaId.",
          "App uploads the original directly to object storage (no app server bandwidth); large videos use multipart/resumable upload.",
          "Storage event → Kafka → media workers: validate, strip EXIF location (privacy), generate sizes (150px thumb, 640, 1080) in WebP/AVIF, compute a blurhash placeholder, run moderation models.",
          "App calls POST /posts {mediaIds, caption}: post saved with status PROCESSING → READY when variants exist.",
          "Post event triggers feed fan-out (hybrid push/pull as in the news feed design).",
          "Viewers fetch https://cdn.example.com/m/{mediaId}/640.webp: CDN cache hit in most cases; origin is the object store.",
        ] },
        { kind: "prose", md: "**Storage**: originals in S3 Standard; old, rarely viewed variants moved to cheaper tiers via lifecycle rules; regenerate missing sizes on demand. **Metadata**: posts, users and follows in sharded Postgres or Cassandra (Instagram famously sharded Postgres by user id, with ids encoding the shard)." },
      ],
    },
    {
      heading: "Engagement, stories and hot content",
      blocks: [
        { kind: "prose", md: "- **Likes**: store relationships `(post_id, user_id)` idempotently (unique key); counts via sharded counters or Redis INCR flushed periodically; display approximate numbers for huge posts. 'Liked by your friend X' computed at read time from a small intersection.\n- **Comments**: table partitioned by post_id, ordered by time; top comments ranked asynchronously.\n- **Stories**: separate store with **24 h TTL** (Cassandra TTL or Redis + object storage lifecycle). The story tray is built by fan-out-on-read from the people you follow, ordered by affinity; 'seen' state per viewer kept in a compact set with TTL.\n- **Hot posts** (celebrity uploads): CDN absorbs image load; metadata and counts served from replicated caches; like writes buffered.\n- **Explore/search**: separate recommendation pipeline (embeddings, candidate generation, ranking) and a search index for users/hashtags." },
        { kind: "callout", tone: "success", title: "Mention these trade-offs", md: "Presigned direct upload vs proxying through servers; eager generation of all sizes vs on-the-fly resizing at the CDN (cheaper storage, compute on first view); exact vs approximate like counts." },
      ],
    },
  ],
  outcomes: { explain: ["Presigned uploads and async processing", "CDN delivery", "Stories with TTL", "Like counting at scale"], implement: ["Media variant pipeline via events", "Idempotent likes with sharded counters"], gaps: ["Video specifics in the YouTube design"] },
  exercises: [
    { level: "Design", prompt: "Why upload directly to object storage with a presigned URL?", solution: "It keeps huge binary traffic off application servers, scales with the storage service, supports resumable/multipart uploads, and lets the server control access via short-lived signed URLs." },
    { level: "Design", prompt: "How do stories disappear after 24 hours?", solution: "Store story metadata with a TTL (Cassandra TTL or Redis expiry) and media with an object lifecycle rule (plus CDN cache TTL ≤ remaining lifetime); readers also filter by created_at > now − 24h so expired stories never show even before cleanup." },
    { level: "Optimize", prompt: "A celebrity post gets 2M likes in 10 minutes. How do you keep up?", solution: "Write like relationships to a partitioned store asynchronously via a queue, increment sharded counters or buffer increments in Redis and flush, show approximate counts, and cache the post metadata widely." },
  ],
  interview: [
    { q: "How do you serve images fast worldwide?", a: "Store variants in object storage and serve via a CDN with long cache TTLs and immutable URLs (versioned paths); use modern formats and responsive sizes; placeholders (blurhash) for perceived speed.", bar: "Keeps app servers out of the byte path." },
    { q: "How is the feed built?", a: "Like Twitter: hybrid fan-out of post ids into follower timelines for normal accounts, pull for celebrities, then ranking and hydration from caches." },
    { q: "How do you handle image processing failures?", a: "Processing is asynchronous and idempotent via a queue with retries and a DLQ; posts stay in PROCESSING until variants exist; the original is kept so variants can be regenerated." },
  ],
  references: [
    { title: "Instagram Engineering: Sharding and IDs at Instagram", url: "https://instagram-engineering.com/sharding-ids-at-instagram-1cf5a71e5a5c" },
    { title: "AWS docs: Uploading objects with presigned URLs", url: "https://docs.aws.amazon.com/AmazonS3/latest/userguide/PresignedUrlUploadObject.html" },
  ],
};

const YOUTUBE: DeepDive = {
  id: "sd-youtube",
  title: "Worked solution: YouTube",
  minutes: 35,
  goal: "Design resumable video upload, a transcoding DAG into adaptive bitrate (HLS/DASH) renditions, CDN-based streaming, view counting, and metadata/search, with cost-aware storage.",
  prereqs: ["Instagram", "CDN", "Distributed counters"],
  sections: [
    {
      heading: "Start here: upload once, watch everywhere on any network",
      blocks: [
        { kind: "prose", md: "YouTube's hard parts: **huge uploads** (GBs), **turning one video into many formats** so it plays smoothly on a phone on 3G and a 4K TV, and **serving enormous bandwidth** (video is most of internet traffic).\n\n**Analogy.** A film studio receives one master reel, produces versions for cinemas, TVs and phones in several languages, and ships copies to local theatres so viewers never wait for a delivery from the studio.\n\nScale to state: 500 hours of video uploaded per minute; billions of views/day; reads dominate; storage and egress cost dominate the bill." },
      ],
    },
    {
      heading: "Upload and transcoding pipeline",
      blocks: [
        { kind: "trace", caption: "From upload to playable", steps: [
          "Client starts a resumable upload session (POST /uploads → uploadId + presigned part URLs). Uploads 8–64 MB chunks in parallel; retries only failed chunks.",
          "On completion, the original lands in object storage; an event starts the processing workflow (orchestrated, e.g. a DAG on a workflow engine).",
          "Split the video into segments (e.g. 2–10 s) so transcoding runs in parallel across many workers.",
          "Transcode each segment into a ladder of renditions (240p…4K, H.264/VP9/AV1) and audio tracks; generate thumbnails, captions (speech-to-text), and content checks (copyright Content ID, moderation).",
          "Package renditions as HLS/DASH: segment files + manifest (.m3u8/.mpd) listing bitrates.",
          "Mark the video PUBLISHED; metadata indexed for search; notify subscribers.",
        ] },
        { kind: "prose", md: "**Why segments + DAG**: parallelism cuts a 1-hour video's processing from hours to minutes; failed segments retry individually; popular formats can be produced first (publish at 360p/720p quickly, add 4K/AV1 later). Workers are stateless, autoscaled, often on spot instances; GPU or dedicated hardware encoders for scale." },
      ],
    },
    {
      heading: "Streaming, views and metadata",
      blocks: [
        { kind: "prose", md: "**Playback with adaptive bitrate (ABR)**: the player downloads the manifest, then segment by segment picks a bitrate based on measured bandwidth and buffer level, switching up or down seamlessly. Segments are static files served from the **CDN** (plus ISP-embedded caches like Google Global Cache / Netflix Open Connect). Long-tail videos may miss the cache and come from regional origin shields.\n\n**View counts**: player sends view events (after N seconds watched) to an ingestion API → Kafka → stream aggregation per video per minute with fraud filtering → counters store. Display counts are cached and updated every few minutes; exact real-time counts aren't needed.\n\n**Metadata**: videos table (sharded MySQL/Vitess at YouTube) with title, owner, status, rendition list; comments partitioned by video; search via an inverted index; recommendations via a separate ML pipeline.\n\n**Cost controls**: store fewer renditions for rarely watched videos (generate on demand), move cold originals to archive tiers, use efficient codecs (AV1) for popular videos where bandwidth savings beat encode cost." },
        { kind: "callout", tone: "info", title: "Live streaming differs", md: "Live needs low-latency ingest (RTMP/SRT/WebRTC), real-time transcoding and short segments (LL-HLS), and can't rely on pre-processing. Mention it as a follow-up, not the main design." },
      ],
    },
  ],
  outcomes: { explain: ["Resumable chunked upload", "Segment-parallel transcoding DAG", "ABR streaming with HLS/DASH", "Asynchronous view counting"], implement: ["Processing workflow with retries per segment"], gaps: ["Recommendation systems"] },
  exercises: [
    { level: "Design", prompt: "How does adaptive bitrate streaming work?", solution: "Video is encoded at multiple bitrates and cut into short segments listed in a manifest; the player measures throughput and buffer level and requests each next segment at the best sustainable bitrate, switching seamlessly." },
    { level: "Design", prompt: "How do you make transcoding fast and resilient?", solution: "Split into segments processed in parallel by stateless workers orchestrated as a DAG with per-task retries and idempotent outputs; prioritise common renditions first; checkpoint progress so failures don't restart the whole job." },
    { level: "Optimize", prompt: "Storage costs are exploding. Suggest three measures.", solution: "Lifecycle cold originals to archive storage; drop or lazily generate high renditions for low-view videos; use more efficient codecs for popular content; deduplicate identical uploads by content hash." },
  ],
  interview: [
    { q: "Walk through what happens after a video upload.", a: "Resumable chunked upload to object storage, event triggers a workflow that splits, transcodes renditions in parallel, generates thumbnails/captions, runs checks, packages HLS/DASH, then publishes and indexes metadata.", bar: "Mentions parallel segments and ABR." },
    { q: "How do you serve video to millions of viewers?", a: "Static segments via a multi-tier CDN and ISP caches with origin shields; popular content pre-positioned; ABR handles varying networks." },
    { q: "How do you count views at scale?", a: "Emit view events to Kafka, aggregate with stream processing and fraud filtering, store counters, and serve cached approximate counts." },
  ],
  references: [
    { title: "Apple: HTTP Live Streaming (HLS) overview", url: "https://developer.apple.com/streaming/" },
    { title: "Netflix TechBlog: Rebuilding Netflix video processing pipeline with microservices", url: "https://netflixtechblog.com/rebuilding-netflix-video-processing-pipeline-with-microservices-4e5e6310e359" },
  ],
};

const FILE_STORAGE: DeepDive = {
  id: "sd-file-storage",
  title: "Worked solution: file storage system (S3-like)",
  minutes: 32,
  goal: "Design an object storage service: separate metadata and data planes, placement and replication or erasure coding, multipart uploads, durability math, consistency of metadata, and garbage collection.",
  prereqs: ["Replication", "Consistent hashing", "Strong consistency"],
  sections: [
    {
      heading: "Start here: what an object store does",
      blocks: [
        { kind: "prose", md: "An object store keeps **blobs** (files of any size) addressed by `bucket/key`, with simple operations: PUT, GET, DELETE, LIST. Goals: **never lose data** (eleven nines of durability), scale to exabytes, and stay cheap.\n\n**Analogy.** A huge warehouse with a catalogue. The catalogue (metadata) says which shelves hold the boxes for 'invoice-2026.pdf'; the shelves (data nodes) hold the boxes; copies of each box sit in different buildings in case one burns down." },
        { kind: "diagram", caption: "Metadata and data planes", height: 260, uml: { classes: [
          { name: "APIFrontend", members: ["auth", "PUT/GET/LIST"] },
          { name: "MetadataService", stereotype: "strongly consistent", members: ["bucket/key -> version, size, chunk locations"] },
          { name: "PlacementService", members: ["choose nodes across racks/AZs"] },
          { name: "DataNodes", stereotype: "thousands", members: ["store chunks / EC fragments", "checksums"] },
          { name: "RepairGC", stereotype: "background", members: ["re-replicate", "delete orphans"] },
        ], relations: [
          ["APIFrontend", "MetadataService", "lookup/commit"],
          ["APIFrontend", "PlacementService", "where to write"],
          ["APIFrontend", "DataNodes", "stream bytes"],
          ["RepairGC", "DataNodes", "scrub/repair"],
          ["RepairGC", "MetadataService", "reads"],
        ] } },
      ],
    },
    {
      heading: "Writes, reads and durability",
      blocks: [
        { kind: "trace", caption: "PUT photos/cat.jpg (12 MB)", steps: [
          "Frontend authenticates, asks placement for target nodes (spread across 3 AZs and different racks).",
          "Streams data: either 3 full replicas, or erasure-coded fragments (e.g. 8 data + 4 parity across 12 nodes).",
          "Data nodes write to disk with checksums and fsync, then ack.",
          "Only after enough acks does the frontend commit metadata: key → version id, size, ETag, fragment locations. The commit is atomic in a strongly consistent metadata store.",
          "Response 200 to client. A crash before commit leaves orphan fragments that GC removes later; the object never appears half-written.",
        ] },
        { kind: "prose", md: "**Replication vs erasure coding:** 3× replication costs 200% overhead but reads are simple; EC 8+4 costs 50% overhead and tolerates any 4 lost fragments, but reads/repairs need more nodes and CPU. Common choice: replicate small/hot objects, EC large/cold ones.\n\n**Large files**: **multipart upload** (client uploads parts in parallel with part numbers, then CompleteMultipartUpload stitches them in metadata); resumable on failure; abandoned uploads cleaned by lifecycle rules.\n\n**Durability**: background **scrubbing** reads data and verifies checksums (bit rot); failed disks trigger re-replication from surviving copies quickly (repair speed matters as much as replica count). Spread copies across failure domains (disk, host, rack, AZ).\n\n**Metadata**: needs strong consistency (read-after-write, including LIST since S3's 2020 change) and scales by partitioning on bucket+key prefix; often a distributed KV store on consensus (e.g. per-range Raft)." },
      ],
    },
    {
      heading: "Other features",
      blocks: [
        { kind: "prose", md: "- **Versioning**: each PUT creates a new version id; DELETE writes a delete marker. Enables undo and protects against ransomware (with object lock).\n- **Lifecycle tiers**: move to infrequent-access/archive after N days; expire old versions.\n- **Garbage collection**: deleted objects and overwritten versions are removed asynchronously; reference checks before freeing fragments.\n- **Hot objects**: cache in front of data nodes or a CDN; spread popular prefixes.\n- **Security**: bucket policies/IAM, encryption at rest (per-object data keys wrapped by KMS), TLS, presigned URLs.\n- **Listing**: ordered key index per bucket supports prefix and delimiter queries ('folders' are just key prefixes)." },
        { kind: "callout", tone: "info", title: "Durability math intuition", md: "With independent failures and fast repair, the chance of losing all copies before repair is tiny: that's where '11 nines' comes from. Correlated failures (same rack, same firmware bug) are the real risk, hence diverse placement." },
      ],
    },
  ],
  outcomes: { explain: ["Metadata vs data planes", "Replication vs erasure coding", "Commit-after-write for atomic visibility", "Scrubbing and repair"], implement: ["Multipart upload flow", "Placement across failure domains"], gaps: ["Sync clients: Google Drive design"] },
  exercises: [
    { level: "Design", prompt: "Why commit metadata only after data nodes ack?", solution: "So an object becomes visible atomically and only when its bytes are durably stored; a failure mid-write leaves invisible orphan data that GC cleans, never a broken object." },
    { level: "Understand", prompt: "Replication vs erasure coding trade-offs?", solution: "Replication: 3× storage, simple fast reads and repair. Erasure coding: ~1.5× storage with similar or better fault tolerance, but reads of degraded objects and repairs need many fragments and more CPU/network. Use EC for large cold data." },
    { level: "Design", prompt: "How do you support 50 GB uploads over flaky networks?", solution: "Multipart upload: initiate, upload parts (e.g. 100 MB) in parallel with retries per part and checksums, complete with the part list; incomplete uploads expire via lifecycle rules." },
  ],
  interview: [
    { q: "How does an object store achieve high durability?", a: "Store multiple copies or erasure-coded fragments across independent failure domains with checksums, continuously scrub for corruption, and quickly repair lost copies; commit metadata atomically after durable writes.", bar: "Mentions repair speed and failure domains." },
    { q: "How do you design metadata for billions of objects?", a: "A partitioned, strongly consistent KV store keyed by bucket and key (range-partitioned for ordered listing), replicated with consensus." },
    { q: "How does multipart upload work?", a: "Initiate to get an upload id, upload numbered parts independently, then complete with the ordered list of part ETags; the service stitches them in metadata." },
  ],
  references: [
    { title: "AWS: Amazon S3 strong consistency", url: "https://aws.amazon.com/s3/consistency/" },
    { title: "AWS docs: Multipart upload overview", url: "https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpuoverview.html" },
  ],
};

const ECOMMERCE: DeepDive = {
  id: "sd-ecommerce",
  title: "Worked solution: e-commerce platform",
  minutes: 35,
  goal: "Design catalogue, search, cart, checkout and order processing with inventory reservation, payments via a saga, and the consistency choices for each part.",
  prereqs: ["Saga pattern", "Idempotency", "Search engine internals"],
  sections: [
    {
      heading: "Start here: different parts need different guarantees",
      blocks: [
        { kind: "prose", md: "An e-commerce site is several systems with very different needs:\n- **Browse & search** (huge read traffic, can be slightly stale).\n- **Cart** (per user, must be available, merge-friendly).\n- **Checkout** (correctness critical: inventory, payment, order must agree).\n- **Fulfilment** (asynchronous workflows over hours/days).\n\nThe key skill: pick consistency per part. Strong where money and stock are involved; eventual everywhere else.\n\n**Analogy.** A supermarket: shelves can show a slightly outdated price tag for a minute (browse), your trolley is yours alone (cart), but the cash register must be exact (checkout)." },
        { kind: "diagram", caption: "Services", height: 280, uml: { classes: [
          { name: "CatalogService", members: ["products (Postgres)", "CDN-cached pages"] },
          { name: "SearchService", members: ["Elasticsearch, fed by CDC"] },
          { name: "CartService", members: ["Redis/DynamoDB per user"] },
          { name: "CheckoutOrchestrator", stereotype: "saga", members: ["reserve", "pay", "confirm"] },
          { name: "InventoryService", members: ["stock per SKU/warehouse"] },
          { name: "PaymentService", members: ["provider + idempotency"] },
          { name: "OrderService", members: ["order state machine", "outbox -> Kafka"] },
        ], relations: [
          ["CatalogService", "SearchService", "CDC"],
          ["CheckoutOrchestrator", "CartService", "reads"],
          ["CheckoutOrchestrator", "InventoryService", "reserve/release"],
          ["CheckoutOrchestrator", "PaymentService", "charge/refund"],
          ["CheckoutOrchestrator", "OrderService", "create/confirm"],
        ] } },
      ],
    },
    {
      heading: "Deep dive: checkout without overselling or double charging",
      blocks: [
        { kind: "trace", caption: "Checkout saga", steps: [
          "Client POST /checkout with Idempotency-Key. Orchestrator re-prices the cart from the catalogue (never trust client prices) and validates address/coupons.",
          "Create order PENDING_PAYMENT (order service, outbox event).",
          "Reserve inventory: UPDATE stock SET reserved = reserved + :q WHERE sku = :s AND available - reserved >= :q (one row per SKU/warehouse); reservation has an expiry (e.g. 15 min).",
          "Charge payment with idempotency key = orderId (redirect for 3-D Secure/UPI flows; result via webhook).",
          "On success: confirm order, convert reservation into a committed decrement, emit OrderConfirmed → fulfilment, email, analytics.",
          "On failure or timeout: release reservation, mark order PAYMENT_FAILED. A sweeper releases expired reservations and reconciles payments stuck in unknown states.",
        ] },
        { kind: "prose", md: "**Why reservations**: they hold stock during payment without locking rows for minutes. **Hot SKUs** (a popular phone): split stock into buckets or use a Redis gate in front (see Flash Sale). **Exactly-once effects**: idempotency keys on checkout and payment, guarded state transitions, outbox for events." },
      ],
    },
    {
      heading: "Browse, search, cart and scaling",
      blocks: [
        { kind: "prose", md: "- **Catalogue**: Postgres as source of truth; product pages rendered and cached at the CDN with short TTLs; price and stock badges fetched separately (fresher) or tolerate seconds of staleness.\n- **Search**: Elasticsearch/OpenSearch with facets (brand, price ranges), synonyms and typo tolerance, fed by CDC from the catalogue; ranking blends relevance with sales and margin signals.\n- **Cart**: keyed by user id in Redis (with persistence) or DynamoDB; guest carts in a cookie/device id merged on login; prices re-validated at checkout.\n- **Orders**: sharded by customer id for 'my orders'; order events to Kafka feed analytics, recommendations and notifications.\n- **Peak events** (sales): pre-scale, cache aggressively, queue checkout if needed, protect inventory with reservations, degrade recommendations first.\n- **Multi-warehouse**: inventory per (SKU, warehouse); order routing picks a warehouse by stock and distance." },
        { kind: "callout", tone: "success", title: "Consistency summary to say", md: "Catalogue and search: eventual. Cart: available, last-write per item. Inventory reservation, payment and order state: strong per key with idempotency. Notifications and analytics: asynchronous." },
      ],
    },
  ],
  outcomes: { explain: ["Consistency per subsystem", "Checkout saga with reservations", "Search fed by CDC"], implement: ["Conditional reservation update", "Idempotent checkout"], gaps: ["Flash sale specifics in its own design"] },
  exercises: [
    { level: "Design", prompt: "How do you prevent overselling?", solution: "Reserve stock atomically with a conditional update (available − reserved ≥ qty) per SKU/warehouse at checkout, with expiring reservations; commit on payment success, release on failure/expiry; buckets or a Redis gate for extremely hot SKUs." },
    { level: "Design", prompt: "Why re-price the cart at checkout?", solution: "Prices, coupons and stock may have changed since items were added, and client-supplied prices can be tampered with; the server must compute the authoritative total from current catalogue data." },
    { level: "Debug", prompt: "Some orders are paid but stay PENDING_PAYMENT. Why and how to fix?", solution: "The payment webhook or callback was lost or failed processing. Make webhook handling idempotent with retries, and run a reconciler that queries the payment provider for orders pending beyond a timeout and completes or cancels them." },
  ],
  interview: [
    { q: "Which parts of e-commerce need strong consistency?", a: "Inventory reservation/decrement, payment state and order state transitions; catalogue, search, recommendations and analytics can be eventually consistent.", bar: "Explains reservations and idempotency." },
    { q: "How do you keep search in sync with the catalogue?", a: "CDC (e.g. Debezium) or outbox events stream product changes into an idempotent indexer; full reindexes use a new index and alias swap." },
    { q: "How does the cart work for guests and logged-in users?", a: "Guest carts keyed by device/cookie id, merged into the user cart on login (union of items, latest quantities), stored in a fast KV store, re-validated at checkout." },
  ],
  references: [
    { title: "microservices.io: Saga pattern", url: "https://microservices.io/patterns/data/saga.html" },
    { title: "Shopify Engineering: Scaling to Black Friday (search their blog for BFCM)", url: "https://shopify.engineering/" },
  ],
};

export const SD_INT_DIVES_1: DeepDive[] = [CHAT, FEED, INSTAGRAM, YOUTUBE, FILE_STORAGE, ECOMMERCE];
