"use client";
import * as React from "react";
import Link from "next/link";
import {
  Bookmark, BookmarkCheck, CalendarPlus, CheckCircle2, CircleDashed, Crown, ExternalLink, MoreHorizontal, NotebookPen, RotateCcw, Search as SearchIcon, Timer,
} from "lucide-react";
import { useData } from "@/lib/store";
import { act } from "@/lib/hooks";
import { addDays, todayStr } from "@/lib/logic/dates";
import type { Problem, ProblemStatus, ProblemView } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Dropdown, DropdownContent, DropdownItem, DropdownLabel, DropdownSeparator, DropdownTrigger } from "@/components/ui/dropdown";
import { Input, Label } from "@/components/ui/input";
import { Tip } from "@/components/ui/misc";
import { cn } from "@/lib/utils";

/** LeetCode / GfG link buttons. Search links are clearly labelled. */
export function ProblemLinks({ p, compact }: { p: Problem; compact?: boolean }) {
  return (
    <div className="flex items-center gap-1">
      {p.leetcode_url ? (
        <Tip content={p.lc_url_is_search ? "No verified LeetCode URL — opens a title search" : "Open on LeetCode"}>
          <a
            href={p.leetcode_url}
            target="_blank"
            rel="noopener noreferrer"
            className={cn("inline-flex h-6 items-center gap-1 rounded border px-1.5 text-[11px] font-medium hover:bg-muted", p.lc_url_is_search && "border-dashed text-muted-foreground")}
          >
            {p.lc_url_is_search ? <SearchIcon className="size-3" /> : <ExternalLink className="size-3" />}
            {compact ? "LC" : "LeetCode"}
            {p.lc_url_is_search && !compact ? <span className="text-[10px]">(search)</span> : null}
          </a>
        </Tip>
      ) : null}
      {p.gfg_url ? (
        <Tip content={p.gfg_url_is_search ? "No verified GfG URL — opens a title search" : "Open on GeeksforGeeks"}>
          <a
            href={p.gfg_url}
            target="_blank"
            rel="noopener noreferrer"
            className={cn("inline-flex h-6 items-center gap-1 rounded border px-1.5 text-[11px] font-medium hover:bg-muted", p.gfg_url_is_search && "border-dashed text-muted-foreground")}
          >
            {p.gfg_url_is_search ? <SearchIcon className="size-3" /> : <ExternalLink className="size-3" />}
            {compact ? "GfG" : "GeeksforGeeks"}
            {p.gfg_url_is_search && !compact ? <span className="text-[10px]">(search)</span> : null}
          </a>
        </Tip>
      ) : null}
    </div>
  );
}

export function ScheduleRevisionDialog({ problemId, itemId, open, onOpenChange }: { problemId?: string; itemId?: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [date, setDate] = React.useState(addDays(todayStr(), 1));
  const schedule = useData((s) => s.scheduleRevision);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Schedule a revision" description="Adds a one-off revision on top of the automatic spaced-repetition schedule.">
        <div className="space-y-1.5">
          <Label htmlFor="rev-date">Revision date</Label>
          <Input id="rev-date" type="date" value={date} min={todayStr()} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {[1, 3, 7, 14, 30].map((d) => (
            <Button key={d} size="sm" variant="secondary" onClick={() => setDate(addDays(todayStr(), d))}>+{d}d</Button>
          ))}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            disabled={!date}
            onClick={async () => {
              const ok = await act(() => schedule({ problem_id: problemId ?? null, item_id: itemId ?? null }, date), "Revision scheduled");
              if (ok !== undefined) onOpenChange(false);
            }}
          >
            Schedule
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const STATUS_ACTIONS: { status: ProblemStatus; label: string; icon: React.ReactNode }[] = [
  { status: "attempted", label: "Mark as Attempted", icon: <CircleDashed /> },
  { status: "solved", label: "Mark as Solved", icon: <CheckCircle2 /> },
  { status: "mastered", label: "Mark as Mastered", icon: <Crown /> },
];

/** All per-problem actions in one menu. */
export function ProblemActions({ p }: { p: ProblemView }) {
  const setStatus = useData((s) => s.setProblemStatus);
  const toggleBookmark = useData((s) => s.toggleBookmark);
  const [revOpen, setRevOpen] = React.useState(false);
  return (
    <>
      <Dropdown>
        <DropdownTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${p.title}`}><MoreHorizontal /></Button>
        </DropdownTrigger>
        <DropdownContent className="w-52">
          <DropdownLabel>Open</DropdownLabel>
          <DropdownItem disabled={!p.leetcode_url} onSelect={() => p.leetcode_url && window.open(p.leetcode_url, "_blank", "noopener,noreferrer")}>
            <ExternalLink /> Open LeetCode{p.lc_url_is_search ? " (search)" : ""}
          </DropdownItem>
          <DropdownItem disabled={!p.gfg_url} onSelect={() => p.gfg_url && window.open(p.gfg_url, "_blank", "noopener,noreferrer")}>
            <ExternalLink /> Open GeeksforGeeks{p.gfg_url_is_search ? " (search)" : ""}
          </DropdownItem>
          <DropdownSeparator />
          <DropdownLabel>Progress</DropdownLabel>
          {STATUS_ACTIONS.map((a) => (
            <DropdownItem key={a.status} disabled={p.status === a.status} onSelect={() => void act(() => setStatus(p.id, a.status), `${p.title}: ${a.label.replace("Mark as ", "")}`)}>
              {a.icon} {a.label}
            </DropdownItem>
          ))}
          {p.status !== "not_started" ? (
            <DropdownItem onSelect={() => void act(() => setStatus(p.id, "not_started"), "Progress reset")}><RotateCcw /> Reset to Pending</DropdownItem>
          ) : null}
          <DropdownSeparator />
          <DropdownItem asChild><Link href={`/problems/${p.id}`}><NotebookPen /> Notes & journal</Link></DropdownItem>
          <DropdownItem onSelect={() => setRevOpen(true)}><CalendarPlus /> Schedule revision</DropdownItem>
          <DropdownItem onSelect={() => void act(() => toggleBookmark({ problem_id: p.id, item_id: null }))}>
            {p.bookmarked ? <BookmarkCheck /> : <Bookmark />} {p.bookmarked ? "Remove bookmark" : "Add to bookmarks"}
          </DropdownItem>
        </DropdownContent>
      </Dropdown>
      <ScheduleRevisionDialog problemId={p.id} open={revOpen} onOpenChange={setRevOpen} />
    </>
  );
}

/** Quick status toggle button: cycles pending → attempted → solved → mastered. */
export function QuickStatus({ p }: { p: ProblemView }) {
  const setStatus = useData((s) => s.setProblemStatus);
  const [busy, setBusy] = React.useState(false);
  const next: Record<ProblemStatus, ProblemStatus> = { not_started: "solved", attempted: "solved", solved: "mastered", mastered: "mastered" };
  const icon = {
    not_started: <span className="block size-3.5 rounded-full border-[1.5px] border-muted-foreground/50" />,
    attempted: <CircleDashed className="size-4 text-warning" />,
    solved: <CheckCircle2 className="size-4 text-success" />,
    mastered: <Crown className="size-4 text-mastered" />,
  }[p.status];
  const label = p.status === "mastered" ? "Mastered" : `Mark ${next[p.status] === "solved" ? "solved" : "mastered"}`;
  return (
    <Tip content={label}>
      <button
        disabled={busy || p.status === "mastered"}
        aria-label={label}
        onClick={async () => { setBusy(true); await act(() => setStatus(p.id, next[p.status])); setBusy(false); }}
        className="grid size-6 place-items-center rounded hover:bg-muted disabled:cursor-default cursor-pointer"
      >
        {icon}
      </button>
    </Tip>
  );
}

export function TimeChip({ minutes }: { minutes: number | null | undefined }) {
  if (!minutes) return null;
  return <span className="inline-flex items-center gap-0.5 text-[11px] text-muted-foreground"><Timer className="size-3" />{minutes}m</span>;
}
