"use client";
import * as React from "react";
import { useData } from "@/lib/store";
import { useToday } from "@/lib/hooks";
import { addDays, formatDate } from "@/lib/logic/dates";
import { PageHeader, Section } from "@/components/app/page";
import { MarkdownEditor } from "@/components/app/editors";
import { Markdown } from "@/components/app/markdown";
import { LogTimeButton } from "@/components/app/log-time";
import { Input, Label } from "@/components/ui/input";
import { formatMinutes } from "@/lib/utils";

export default function StudyLogPage() {
  const today = useToday();
  const [date, setDate] = React.useState(today);
  const activity = useData((s) => s.activity);
  const saveDailyLog = useData((s) => s.saveDailyLog);
  const day = activity.find((a) => a.activity_date === date);
  const past = [...activity].filter((a) => a.log?.trim() || a.problems_solved || a.items_completed || a.minutes_studied || a.design_minutes).sort((a, b) => b.activity_date.localeCompare(a.activity_date)).slice(0, 60);
  return (
    <div>
      <PageHeader title="Daily Study Log" description="What you studied, what clicked and what didn't. Counters are filled automatically as you mark progress." actions={<LogTimeButton />} />
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <Section title={formatDate(date, "EEEE, d MMM yyyy")} actions={
          <div className="flex items-center gap-2"><Label htmlFor="log-date" className="sr-only">Date</Label><Input id="log-date" type="date" max={today} value={date} onChange={(e) => setDate(e.target.value || today)} className="w-40" /></div>
        }>
          <div className="mb-4 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
            <div className="rounded border p-2"><div className="text-muted-foreground">DSA solved</div><div className="text-base font-semibold">{day?.problems_solved ?? 0}</div></div>
            <div className="rounded border p-2"><div className="text-muted-foreground">Design items</div><div className="text-base font-semibold">{day?.items_completed ?? 0}</div></div>
            <div className="rounded border p-2"><div className="text-muted-foreground">Revisions</div><div className="text-base font-semibold">{day?.revisions_done ?? 0}</div></div>
            <div className="rounded border p-2"><div className="text-muted-foreground">Time</div><div className="text-base font-semibold">{formatMinutes((day?.minutes_studied ?? 0) + (day?.design_minutes ?? 0))}</div></div>
          </div>
          <MarkdownEditor key={date} label="Log" value={day?.log ?? ""} onSave={(v) => saveDailyLog(date, v)} placeholder="- Solved…\n- Learned…\n- Stuck on…" minRows={10} />
        </Section>
        <Section title="Recent days">
          {past.length === 0 ? <p className="text-xs text-muted-foreground">Nothing logged yet.</p> : (
            <ul className="space-y-3">
              {past.map((a) => (
                <li key={a.activity_date}>
                  <button className="text-left text-xs font-medium hover:text-accent cursor-pointer" onClick={() => setDate(a.activity_date)}>
                    {formatDate(a.activity_date, "EEE d MMM")}{a.activity_date === addDays(today, 0) ? " · today" : ""}
                  </button>
                  <div className="text-[11px] text-muted-foreground">{a.problems_solved} solved · {a.items_completed} design · {formatMinutes(a.minutes_studied + a.design_minutes)}</div>
                  {a.log ? <div className="mt-1 line-clamp-3 text-xs"><Markdown>{a.log}</Markdown></div> : null}
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}
