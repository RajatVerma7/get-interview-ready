import type { ItemDef, ModuleDef, TrackDef } from "./schema.ts";
import { LLD_TRACK } from "./lld.ts";
import { PATTERNS_TRACK } from "./patterns.ts";
import { HLD_TRACK } from "./hld.ts";
import { DISTRIBUTED_TRACK } from "./distributed.ts";
import { SYSTEM_DESIGN_TRACK } from "./system-design.ts";
import { BACKEND_TRACK } from "./backend.ts";

export { REDIS_LAB_URL } from "./hld.ts";
export { SD_STEPS } from "./system-design.ts";

/** Order matches the sidebar. */
export const TRACKS: TrackDef[] = [LLD_TRACK, HLD_TRACK, SYSTEM_DESIGN_TRACK, DISTRIBUTED_TRACK, BACKEND_TRACK, PATTERNS_TRACK];

export interface IndexedItem extends ItemDef {
  trackId: string;
  moduleId: string;
  sortOrder: number;
}

export const ALL_ITEMS: IndexedItem[] = TRACKS.flatMap((t) =>
  t.modules.flatMap((m: ModuleDef) => m.items.map((i) => ({ ...i, trackId: t.id, moduleId: m.id, sortOrder: 0 }))),
).map((i, idx) => ({ ...i, sortOrder: idx }));

export const ITEM_BY_ID: Map<string, IndexedItem> = new Map(ALL_ITEMS.map((i) => [i.id, i]));
export const TRACK_BY_ID: Map<string, TrackDef> = new Map(TRACKS.map((t) => [t.id, t]));
export const MODULE_BY_ID: Map<string, ModuleDef & { trackId: string }> = new Map(
  TRACKS.flatMap((t) => t.modules.map((m) => [m.id, { ...m, trackId: t.id }] as const)),
);

export function itemsOfTrack(trackId: string): IndexedItem[] {
  return ALL_ITEMS.filter((i) => i.trackId === trackId);
}

/** Integrated 12-week design roadmap (runs alongside the DSA roadmap). */
export const DESIGN_ROADMAP: { week: number; title: string; focus: string[] }[] = [
  { week: 1, title: "OOP, SOLID & basic patterns", focus: ["OOP and SOLID", "Java design principles", "Strategy, Factory, Builder, Singleton"] },
  { week: 2, title: "UML, more patterns & first LLD problems", focus: ["UML class/sequence diagrams", "Adapter, Decorator, Observer, State", "Parking Lot, Library Management"] },
  { week: 3, title: "Advanced patterns, concurrency & databases", focus: ["Proxy, Composite, Command, Chain of Responsibility", "Java concurrency", "SQL, indexing, transactions", "Redis fundamentals + Practice Lab"] },
  { week: 4, title: "Concurrency deep dive & Redis practice", focus: ["Thread safety, executors, CompletableFuture", "Isolation levels, connection pooling", "Redis exercises", "In-memory cache, Splitwise"] },
  { week: 5, title: "Kafka, caching strategies & distributed basics", focus: ["Kafka architecture & semantics", "Cache-aside, stampede, invalidation", "CAP, consistency, idempotency", "Rate Limiter"] },
  { week: 6, title: "Event-driven systems & notifications", focus: ["Retries, DLQs, outbox", "WebSockets", "Notification Service (LLD + SD)", "Movie booking, logging framework"] },
  { week: 7, title: "Scalability, replication & sharding", focus: ["Scaling, resilience patterns", "Replication, sharding, partitioning", "URL Shortener, Pastebin"] },
  { week: 8, title: "Reliability & classic product designs", focus: ["Observability, SLOs", "Chat Application", "News Feed, Instagram, Distributed Cache"] },
  { week: 9, title: "Advanced distributed systems & payments", focus: ["Sagas, 2PC, distributed locks", "Payment System (LLD + SD)", "Ticket Booking", "E-commerce, Food Delivery"] },
  { week: 10, title: "Consensus & real-time systems", focus: ["Raft, leader election, clocks", "Ride Booking", "Job Scheduler, Web Crawler, YouTube"] },
  { week: 11, title: "Multi-region & advanced system design", focus: ["Multi-region, disaster recovery", "Google Drive, logging, analytics, ad clicks", "LLD revision"] },
  { week: 12, title: "Mocks & weak-topic revision", focus: ["Timed LLD and HLD mock interviews", "Multi-region e-commerce, messaging platform, distributed DB", "Weak-topic revision"] },
];

export const DESIGN_REVISION_OFFSETS = [1, 7, 21, 45] as const;
