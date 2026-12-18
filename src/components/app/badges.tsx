import { Badge } from "@/components/ui/badge";
import { STATUS_LABEL } from "@/lib/constants";
import type { Difficulty, ItemLevel, ItemStatus, Priority, ProblemStatus } from "@/lib/types";

export function DifficultyBadge({ d }: { d: Difficulty }) {
  return <Badge tone={d === "Easy" ? "easy" : d === "Medium" ? "medium" : "hard"}>{d}</Badge>;
}

export function LevelBadge({ level }: { level: ItemLevel }) {
  return <Badge tone={level === "Beginner" ? "easy" : level === "Intermediate" ? "medium" : "hard"}>{level}</Badge>;
}

export function PriorityBadge({ p }: { p: Priority }) {
  return <Badge tone={p === "Core" ? "neutral" : p === "Advanced" ? "info" : "mastered"}>{p}</Badge>;
}

export function StatusBadge({ s }: { s: ProblemStatus }) {
  const tone = s === "mastered" ? "mastered" : s === "solved" ? "success" : s === "attempted" ? "warning" : "outline";
  return <Badge tone={tone}>{STATUS_LABEL[s]}</Badge>;
}

export const ITEM_STATUS_LABEL: Record<ItemStatus, string> = {
  not_started: "Not Started",
  learning: "Learning",
  practising: "Practising",
  completed: "Completed",
  needs_revision: "Needs Revision",
  mastered: "Mastered",
};

export const ITEM_STATUSES: ItemStatus[] = ["not_started", "learning", "practising", "completed", "needs_revision", "mastered"];

export function ItemStatusBadge({ s }: { s: ItemStatus }) {
  const tone = { not_started: "outline", learning: "info", practising: "warning", completed: "success", needs_revision: "danger", mastered: "mastered" } as const;
  return <Badge tone={tone[s]}>{ITEM_STATUS_LABEL[s]}</Badge>;
}
