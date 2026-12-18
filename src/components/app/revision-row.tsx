"use client";
import * as React from "react";
import Link from "next/link";
import { CalendarPlus, Check, Flag, RefreshCcw, SkipForward, TriangleAlert, X } from "lucide-react";
import { useData } from "@/lib/store";
import { act, useToday } from "@/lib/hooks";

import { addDays, formatDate, relativeDay } from "@/lib/logic/dates";
import type { Revision } from "@/lib/types";
import { ITEM_BY_ID, TRACK_BY_ID } from "@/content";
import { TOPIC_NAME } from "@/lib/constants";
import { DifficultyBadge, LevelBadge } from "./badges";
import { ProblemLinks } from "./problem-bits";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Dropdown, DropdownContent, DropdownItem, DropdownTrigger } from "@/components/ui/dropdown";
import { Input, Label } from "@/components/ui/input";
import { MoreHorizontal } from "lucide-react";

function RescheduleDialog({ rev, open, onOpenChange }: { rev: Revision; open: boolean; onOpenChange: (o: boolean) => void }) {
  const today = useToday();
  const [date, setDate] = React.useState(rev.due_date < today ? addDays(today, 1) : rev.due_date);
  const reschedule = useData((s) => s.rescheduleRevision);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Reschedule revision">
        <Label htmlFor="rr-date">New due date</Label>
        <Input id="rr-date" type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} className="mt-1" />
        <div className="mt-3 flex gap-1.5">{[1, 2, 3, 7].map((d) => <Button key={d} size="sm" variant="secondary" onClick={() => setDate(addDays(today, d))}>+{d}d</Button>)}</div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={async () => { if ((await act(() => reschedule(rev.id, date), "Revision rescheduled")) !== undefined) onOpenChange(false); }}>Save</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function RevisionRow({ rev }: { rev: Revision }) {
  const s = useData();
  const today = useToday();
  const [resOpen, setResOpen] = React.useState(false);
  const problem = rev.problem_id ? s.problems.find((p) => p.id === rev.problem_id) : null;
  const item = rev.item_id ? ITEM_BY_ID.get(rev.item_id) : null;
  if (!problem && !item) return null;
  const pending = rev.outcome === "pending";
  const failedBefore = s.revisions.some((r) => r.outcome === "failed" && ((rev.problem_id && r.problem_id === rev.problem_id) || (rev.item_id && r.item_id === rev.item_id)));
  return (
    <li className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <Link href={problem ? `/problems/${problem.id}` : `/learn/${item!.id}`} className="truncate text-sm font-medium hover:text-accent">{problem ? problem.title : item!.title}</Link>
          {problem ? <DifficultyBadge d={problem.difficulty} /> : <LevelBadge level={item!.level} />}
          <Badge tone="outline">{problem ? "DSA" : TRACK_BY_ID.get(item!.trackId)?.short}</Badge>
          {rev.kind === "revisit" ? <Badge tone="danger">Revisit</Badge> : <Badge tone="neutral">Rev #{rev.revision_number}</Badge>}
          {failedBefore && pending ? <Badge tone="warning"><TriangleAlert className="size-3" />failed before</Badge> : null}
        </div>
        <div className="mt-0.5 text-[11px] text-muted-foreground">
          {problem ? TOPIC_NAME[problem.topic_id] : item ? item.body.type : ""} · due {formatDate(rev.due_date)}{pending ? ` (${relativeDay(rev.due_date, today)})` : ` · ${rev.outcome}`}
        </div>
      </div>
      {problem ? <ProblemLinks p={problem} compact /> : null}
      {pending ? (
        <div className="flex items-center gap-1">
          <Button size="sm" variant="secondary" onClick={() => void act(() => s.completeRevision(rev.id, "passed"), "Revision passed")}><Check className="text-success" /> Passed</Button>
          <Button size="sm" variant="secondary" onClick={() => void act(() => s.completeRevision(rev.id, "failed"), "Marked failed — a revisit is scheduled for tomorrow")}><X className="text-danger" /> Failed</Button>
          <Dropdown>
            <DropdownTrigger asChild><Button variant="ghost" size="icon-sm" aria-label="More revision actions"><MoreHorizontal /></Button></DropdownTrigger>
            <DropdownContent>
              <DropdownItem onSelect={() => setResOpen(true)}><CalendarPlus /> Reschedule</DropdownItem>
              <DropdownItem onSelect={() => void act(() => s.skipRevision(rev.id), "Revision skipped")}><SkipForward /> Skip</DropdownItem>
              {problem ? <DropdownItem onSelect={() => void act(() => s.updateProgress(problem.id, { needs_practice: true }), "Flagged for more practice")}><RefreshCcw /> Needs more practice</DropdownItem> : null}
              {problem ? <DropdownItem onSelect={() => void act(() => s.toggleWeakTopic(problem.topic_id, true), `${TOPIC_NAME[problem.topic_id]} added to weak topics`)}><Flag /> Add topic to weak list</DropdownItem> : null}
              {item ? <DropdownItem onSelect={() => void act(() => s.setItemStatus(item.id, "needs_revision"), "Marked as needs revision")}><RefreshCcw /> Mark needs revision</DropdownItem> : null}
            </DropdownContent>
          </Dropdown>
        </div>
      ) : (
        <Badge tone={rev.outcome === "passed" ? "success" : rev.outcome === "failed" ? "danger" : "neutral"}>{rev.outcome}</Badge>
      )}
      {resOpen ? <RescheduleDialog rev={rev} open={resOpen} onOpenChange={setResOpen} /> : null}
    </li>
  );
}

