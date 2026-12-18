"use client";
import * as React from "react";
import Link from "next/link";
import { Bookmark, BookmarkCheck, CalendarPlus, CheckCircle2, Star } from "lucide-react";
import { useData } from "@/lib/store";
import { act } from "@/lib/hooks";
import { formatDate, relativeDay, todayStr } from "@/lib/logic/dates";
import type { ItemStatus } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { NativeSelect } from "@/components/ui/input";
import { ITEM_STATUSES, ITEM_STATUS_LABEL, ItemStatusBadge } from "./badges";
import { ScheduleRevisionDialog } from "./problem-bits";
import { StudyTimer } from "./log-time";
import { formatMinutes, cn } from "@/lib/utils";
import { Section } from "./page";

/** Progress panel for any design-track item: status, confidence, time, attempts, revisions, bookmark. */
export function ItemTracker({ itemId }: { itemId: string }) {
  const p = useData((s) => s.itemProgress[itemId]);
  const allRevs = useData((s) => s.revisions);
  const bookmarks = useData((s) => s.bookmarks);
  const { setItemStatus, updateItem, toggleBookmark } = useData.getState();
  const [revOpen, setRevOpen] = React.useState(false);
  const revisions = React.useMemo(() => allRevs.filter((r) => r.item_id === itemId).sort((a, b) => a.due_date.localeCompare(b.due_date)), [allRevs, itemId]);
  const bookmarked = bookmarks.some((b) => b.item_id === itemId);
  const status: ItemStatus = p?.status ?? "not_started";
  const next = revisions.find((r) => r.outcome === "pending");
  const today = todayStr();

  return (
    <Section title="Your progress" actions={<ItemStatusBadge s={status} />}>
      <div className="space-y-4">
        <div className="space-y-1">
          <label htmlFor={`st-${itemId}`} className="text-xs font-medium text-muted-foreground">Status</label>
          <NativeSelect id={`st-${itemId}`} className="w-full" value={status} onChange={(e) => void act(() => setItemStatus(itemId, e.target.value as ItemStatus), `Status: ${ITEM_STATUS_LABEL[e.target.value as ItemStatus]}`)}>
            {ITEM_STATUSES.map((s) => <option key={s} value={s}>{ITEM_STATUS_LABEL[s]}</option>)}
          </NativeSelect>
        </div>
        {status !== "completed" && status !== "mastered" ? (
          <Button className="w-full" onClick={() => void act(() => setItemStatus(itemId, "completed"), "Marked complete — revisions scheduled at +1, +7, +21, +45 days")}><CheckCircle2 /> Mark complete</Button>
        ) : status === "completed" ? (
          <Button variant="secondary" className="w-full" onClick={() => void act(() => setItemStatus(itemId, "mastered"), "Mastered")}><Star /> Mark mastered</Button>
        ) : null}

        <div>
          <div className="mb-1 text-xs font-medium text-muted-foreground">Confidence</div>
          <div className="flex gap-1" role="radiogroup" aria-label="Confidence rating">
            {[1, 2, 3, 4, 5].map((c) => (
              <button
                key={c}
                role="radio"
                aria-checked={p?.confidence === c}
                onClick={() => void act(() => updateItem(itemId, { confidence: p?.confidence === c ? null : c }))}
                className={cn("grid size-8 place-items-center rounded-md border text-sm tabular-nums cursor-pointer", p?.confidence && c <= p.confidence ? "border-accent bg-accent-soft text-accent" : "hover:bg-muted")}
              >{c}</button>
            ))}
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-y-1.5 text-xs">
          <dt className="text-muted-foreground">Started</dt><dd className="text-right">{p?.started_at ? formatDate(p.started_at.slice(0, 10)) : "—"}</dd>
          <dt className="text-muted-foreground">Completed</dt><dd className="text-right">{p?.completed_at ? formatDate(p.completed_at.slice(0, 10)) : "—"}</dd>
          <dt className="text-muted-foreground">Time spent</dt><dd className="text-right tabular-nums">{formatMinutes(p?.time_spent_minutes ?? 0)}</dd>
          <dt className="text-muted-foreground">Attempts</dt><dd className="text-right tabular-nums">{p?.attempts ?? 0}</dd>
          <dt className="text-muted-foreground">Next revision</dt><dd className="text-right">{next ? relativeDay(next.due_date, today) : "—"}</dd>
        </dl>

        <div className="space-y-2">
          <StudyTimer onLogged={(m) => void act(() => updateItem(itemId, { addMinutes: m }), `Logged ${m} minutes`)} />
          <div className="flex flex-wrap gap-1.5">
            {[15, 30, 60].map((m) => <Button key={m} size="sm" variant="secondary" onClick={() => void act(() => updateItem(itemId, { addMinutes: m }), `+${m} min`)}>+{m}m</Button>)}
            <Button size="sm" variant="secondary" onClick={() => void act(() => updateItem(itemId, { addAttempt: true }), "Attempt recorded")}>+1 attempt</Button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => setRevOpen(true)}><CalendarPlus /> Schedule revision</Button>
          <Button size="sm" variant="secondary" onClick={() => void act(() => toggleBookmark({ problem_id: null, item_id: itemId }))}>
            {bookmarked ? <BookmarkCheck className="text-accent" /> : <Bookmark />}{bookmarked ? "Bookmarked" : "Bookmark"}
          </Button>
        </div>

        {revisions.length ? (
          <div>
            <div className="mb-1 text-xs font-medium text-muted-foreground">Revisions</div>
            <ul className="space-y-1 text-xs">
              {revisions.map((r) => (
                <li key={r.id} className="flex items-center justify-between">
                  <span>#{r.revision_number}{r.kind === "revisit" ? " revisit" : ""} · {formatDate(r.due_date, "d MMM")}</span>
                  {r.outcome === "pending" ? <Badge tone={r.due_date <= today ? "warning" : "outline"}>{relativeDay(r.due_date, today)}</Badge> : <Badge tone={r.outcome === "passed" ? "success" : r.outcome === "failed" ? "danger" : "neutral"}>{r.outcome}</Badge>}
                </li>
              ))}
            </ul>
            <Link href="/revisions" className="mt-1 inline-block text-xs text-accent hover:underline">Revision Center</Link>
          </div>
        ) : null}
      </div>
      <ScheduleRevisionDialog itemId={itemId} open={revOpen} onOpenChange={setRevOpen} />
    </Section>
  );
}
