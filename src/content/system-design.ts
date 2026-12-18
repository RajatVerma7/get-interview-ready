import type { SdBody, TrackDef } from "./schema.ts";
import { SD_BEGINNER_INTERMEDIATE } from "./sd-problems-1.ts";
import { SD_ADVANCED } from "./sd-problems-2.ts";
import { SD_EXTRA_ADVANCED, SD_EXTRA_INTERMEDIATE } from "./sd-problems-3.ts";

const beginner = SD_BEGINNER_INTERMEDIATE.filter((i) => i.level === "Beginner");
const intermediate = [...SD_BEGINNER_INTERMEDIATE.filter((i) => i.level === "Intermediate"), ...SD_EXTRA_INTERMEDIATE];

export const SYSTEM_DESIGN_TRACK: TrackDef = {
  id: "system-design",
  name: "System Design",
  short: "System Design",
  description: "31 interview problems from beginner to advanced. Each one is a guided 21-step workspace: write your answer for a step, then reveal the reference notes for that step.",
  modules: [
    { id: "sd-beginner", name: "Beginner", description: "Core building blocks applied end to end.", items: beginner,
      resources: [{ title: "Google SRE Book — Non-Abstract Large System Design", url: "https://sre.google/workbook/non-abstract-design/" }] },
    { id: "sd-intermediate", name: "Intermediate", description: "Classic product designs with real scale and trade-offs.", items: intermediate },
    { id: "sd-advanced", name: "Advanced", description: "Correctness-critical and planet-scale systems — Google-level depth.", items: [...SD_ADVANCED, ...SD_EXTRA_ADVANCED] },
  ],
};

/** The 21 guided steps, in interview order, mapped to reference fields. */
export const SD_STEPS: { id: keyof SdBody; title: string; prompt: string }[] = [
  { id: "statement", title: "Problem statement", prompt: "Restate the problem in your own words. What is the core user value?" },
  { id: "functional", title: "Functional requirements", prompt: "List the 3–5 features you will design for. What is explicitly out of scope?" },
  { id: "nonFunctional", title: "Non-functional requirements", prompt: "Latency, availability, consistency, durability, scale — which matter most here?" },
  { id: "capacity", title: "Capacity estimation", prompt: "State your assumptions: DAU, actions per user, data sizes, retention." },
  { id: "traffic", title: "Traffic estimation", prompt: "Derive average and peak QPS for reads and writes." },
  { id: "storage", title: "Storage estimation", prompt: "Estimate storage per day/year, including replication and indexes." },
  { id: "api", title: "API design", prompt: "Define the key endpoints or RPCs with inputs/outputs. Which need idempotency?" },
  { id: "schema", title: "Database schema", prompt: "Main entities, keys, and access patterns. SQL or NoSQL, and why?" },
  { id: "architecture", title: "High-level architecture", prompt: "Draw the boxes and arrows (use the canvas). Walk a request through it." },
  { id: "components", title: "Component deep dive", prompt: "Explain the 2–3 most important components and how they work." },
  { id: "dataFlow", title: "Data flow", prompt: "Step through the read path and the write path end to end." },
  { id: "caching", title: "Caching strategy", prompt: "What do you cache, where, with what invalidation and eviction?" },
  { id: "dbScaling", title: "Database scaling", prompt: "Replication, sharding key, partitioning — how does the data tier scale?" },
  { id: "queue", title: "Message queue design", prompt: "What is asynchronous? Topics, partition keys, retries, DLQ." },
  { id: "consistency", title: "Consistency requirements", prompt: "Where do you need strong consistency, where is eventual fine?" },
  { id: "failures", title: "Failure handling", prompt: "What fails, how do you detect it, and what does the system do?" },
  { id: "security", title: "Security considerations", prompt: "AuthN/Z, abuse, data protection, compliance." },
  { id: "monitoring", title: "Monitoring & observability", prompt: "Key SLIs, dashboards and alerts." },
  { id: "bottlenecks", title: "Bottlenecks", prompt: "Where will this break first as traffic grows 10×?" },
  { id: "tradeoffs", title: "Trade-offs & alternatives", prompt: "Which decisions could have gone the other way? Why did you choose yours?" },
  { id: "followUps", title: "Interviewer follow-ups", prompt: "Anticipate follow-up questions and sketch your answers." },
];
