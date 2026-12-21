import type { DeepDive } from "../schema.ts";
import { DESIGN_PATTERN_DIVES } from "./design-patterns.ts";

/** The planned Design Patterns deep-dive curriculum, in teaching order.
 *  `done` flips to true as each chapter's full deep dive ships. */
export const DESIGN_PATTERNS_CURRICULUM: { id: string; title: string; group: string; done: boolean }[] = [
  { id: "dp-foundations", title: "Foundations: what patterns are", group: "Start here", done: true },
  { id: "dp-strategy", title: "Strategy", group: "Behavioral", done: true },
  { id: "dp-observer", title: "Observer", group: "Behavioral", done: false },
  { id: "dp-factory-method", title: "Factory Method", group: "Creational", done: false },
  { id: "dp-abstract-factory", title: "Abstract Factory", group: "Creational", done: false },
  { id: "dp-builder", title: "Builder", group: "Creational", done: false },
  { id: "dp-singleton", title: "Singleton", group: "Creational", done: false },
  { id: "dp-prototype", title: "Prototype", group: "Creational", done: false },
  { id: "dp-adapter", title: "Adapter", group: "Structural", done: false },
  { id: "dp-decorator", title: "Decorator", group: "Structural", done: false },
  { id: "dp-proxy", title: "Proxy", group: "Structural", done: false },
  { id: "dp-facade", title: "Facade", group: "Structural", done: false },
  { id: "dp-composite", title: "Composite", group: "Structural", done: false },
  { id: "dp-bridge", title: "Bridge", group: "Structural", done: false },
  { id: "dp-command", title: "Command", group: "Behavioral", done: false },
  { id: "dp-state", title: "State", group: "Behavioral", done: false },
  { id: "dp-template-method", title: "Template Method", group: "Behavioral", done: false },
  { id: "dp-chain-of-responsibility", title: "Chain of Responsibility", group: "Behavioral", done: false },
  { id: "dp-iterator", title: "Iterator", group: "Behavioral", done: false },
  { id: "dp-mediator", title: "Mediator", group: "Behavioral", done: false },
];

const ALL: DeepDive[] = [...DESIGN_PATTERN_DIVES];

export const DEEP_DIVE_BY_ITEM = new Map<string, DeepDive>(ALL.map((d) => [d.id, d]));
export const DEEP_DIVES = ALL;
