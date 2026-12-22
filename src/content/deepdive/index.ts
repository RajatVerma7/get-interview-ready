import type { DeepDive } from "../schema.ts";
import { DESIGN_PATTERN_DIVES } from "./design-patterns.ts";
import { CREATIONAL_DIVES } from "./dp-creational.ts";
import { STRUCTURAL_DIVES } from "./dp-structural.ts";
import { BEHAVIORAL_DIVES } from "./dp-behavioral.ts";
import { LLD_CASE_STUDIES_1 } from "./lld-case-studies-1.ts";
import { LLD_CASE_STUDIES_2 } from "./lld-case-studies-2.ts";
import { LLD_CASE_STUDIES_3 } from "./lld-case-studies-3.ts";
import { LLD_CASE_STUDIES_4 } from "./lld-case-studies-4.ts";
import { LLD_CASE_STUDIES_5 } from "./lld-case-studies-5.ts";
import { HLD_DB_DIVES_1 } from "./hld-db-1.ts";
import { HLD_DB_DIVES_2 } from "./hld-db-2.ts";
import { HLD_DB_DIVES_3 } from "./hld-db-3.ts";
import { KAFKA_DIVES_1 } from "./kafka-1.ts";
import { KAFKA_DIVES_2 } from "./kafka-2.ts";
import { MESSAGING_DIVES } from "./kafka-3.ts";
import { REDIS_DIVES_1 } from "./redis-1.ts";
import { REDIS_DIVES_2 } from "./redis-2.ts";
import { REDIS_DIVES_3 } from "./redis-3.ts";
import { REDIS_DIVES_4 } from "./redis-4.ts";
import { REL_DIVES_1 } from "./rel-1.ts";
import { REL_DIVES_2 } from "./rel-2.ts";
import { REL_DIVES_3, SPECIALIZED_DIVES } from "./rel-3.ts";
import { DS_DIVES_1 } from "./ds-1.ts";
import { DS_DIVES_2 } from "./ds-2.ts";
import { DS_DIVES_3 } from "./ds-3.ts";
import { DS_DIVES_4 } from "./ds-4.ts";
import { BE_DIVES_1 } from "./be-1.ts";
import { BE_DIVES_2 } from "./be-2.ts";
import { BE_DIVES_3 } from "./be-3.ts";
import { BE_DIVES_4 } from "./be-4.ts";
import { SD_INT_DIVES_1 } from "./sd-int-1.ts";
import { SD_INT_DIVES_2 } from "./sd-int-2.ts";
import { SD_ADV_DIVES_1 } from "./sd-adv-1.ts";
import { SD_ADV_DIVES_2 } from "./sd-adv-2.ts";
import { SD_ADV_DIVES_3 } from "./sd-adv-3.ts";
import { LEFTOVER_DIVES } from "./leftovers-1.ts";

/** The planned Design Patterns deep-dive curriculum, in teaching order.
 *  `done` flips to true as each chapter's full deep dive ships. */
export const DESIGN_PATTERNS_CURRICULUM: { id: string; title: string; group: string; done: boolean }[] = [
  { id: "dp-foundations", title: "Foundations: what patterns are", group: "Start here", done: true },
  { id: "dp-strategy", title: "Strategy", group: "Behavioral", done: true },
  { id: "dp-observer", title: "Observer", group: "Behavioral", done: true },
  { id: "dp-factory-method", title: "Factory Method", group: "Creational", done: true },
  { id: "dp-abstract-factory", title: "Abstract Factory", group: "Creational", done: true },
  { id: "dp-builder", title: "Builder", group: "Creational", done: true },
  { id: "dp-singleton", title: "Singleton", group: "Creational", done: true },
  { id: "dp-prototype", title: "Prototype", group: "Creational", done: true },
  { id: "dp-adapter", title: "Adapter", group: "Structural", done: true },
  { id: "dp-decorator", title: "Decorator", group: "Structural", done: true },
  { id: "dp-proxy", title: "Proxy", group: "Structural", done: true },
  { id: "dp-facade", title: "Facade", group: "Structural", done: true },
  { id: "dp-composite", title: "Composite", group: "Structural", done: true },
  { id: "dp-bridge", title: "Bridge", group: "Structural", done: true },
  { id: "dp-command", title: "Command", group: "Behavioral", done: true },
  { id: "dp-state", title: "State", group: "Behavioral", done: true },
  { id: "dp-template-method", title: "Template Method", group: "Behavioral", done: true },
  { id: "dp-chain-of-responsibility", title: "Chain of Responsibility", group: "Behavioral", done: true },
  { id: "dp-iterator", title: "Iterator", group: "Behavioral", done: true },
  { id: "dp-mediator", title: "Mediator", group: "Behavioral", done: true },
];

const ALL: DeepDive[] = [...DESIGN_PATTERN_DIVES, ...CREATIONAL_DIVES, ...STRUCTURAL_DIVES, ...BEHAVIORAL_DIVES, ...LLD_CASE_STUDIES_1, ...LLD_CASE_STUDIES_2, ...LLD_CASE_STUDIES_3, ...LLD_CASE_STUDIES_4, ...LLD_CASE_STUDIES_5, ...HLD_DB_DIVES_1, ...HLD_DB_DIVES_2, ...HLD_DB_DIVES_3, ...KAFKA_DIVES_1, ...KAFKA_DIVES_2, ...MESSAGING_DIVES, ...REDIS_DIVES_1, ...REDIS_DIVES_2, ...REDIS_DIVES_3, ...REDIS_DIVES_4, ...REL_DIVES_1, ...REL_DIVES_2, ...REL_DIVES_3, ...SPECIALIZED_DIVES, ...DS_DIVES_1, ...DS_DIVES_2, ...DS_DIVES_3, ...DS_DIVES_4, ...BE_DIVES_1, ...BE_DIVES_2, ...BE_DIVES_3, ...BE_DIVES_4, ...SD_INT_DIVES_1, ...SD_INT_DIVES_2, ...SD_ADV_DIVES_1, ...SD_ADV_DIVES_2, ...SD_ADV_DIVES_3, ...LEFTOVER_DIVES];

export const DEEP_DIVE_BY_ITEM = new Map<string, DeepDive>(ALL.map((d) => [d.id, d]));
export const DEEP_DIVES = ALL;
