"use client";
import * as React from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Boxes, Mic, Pencil, Plus, Trash2, Workflow } from "lucide-react";
import { useData } from "@/lib/store";
import { act } from "@/lib/hooks";
import { formatDate, todayStr } from "@/lib/logic/dates";
import type { MockInterview } from "@/lib/types";
import { TOPIC_NAME } from "@/lib/constants";
import { EmptyState, PageHeader } from "@/components/app/page";
import { MockAnalytics } from "@/components/app/mock-analytics";
import { DifficultyBadge } from "@/components/app/badges";
import { Markdown } from "@/components/app/markdown";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog, DialogContent } from "@/components/ui/dialog";
import { Input, Label, NativeSelect, Textarea } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const schema = z.object({
  interview_date: z.string().min(1, "Required"),
  mode: z.enum(["dsa", "lld", "hld"]),
  company: z.string().trim().min(1, "Required").max(80),
  problem_name: z.string().trim().min(1, "Required").max(200),
  topic_id: z.string().optional(),
  difficulty: z.enum(["Easy", "Medium", "Hard"]),
  time_taken_minutes: z.string().optional(),
  result: z.enum(["Strong Pass", "Pass", "Borderline", "Fail"]),
  feedback: z.string().max(5000).optional(),
  areas_to_improve: z.string().max(5000).optional(),
});
type Values = z.infer<typeof schema>;

function MockForm({ initial, onDone }: { initial?: MockInterview; onDone: () => void }) {
  const topics = useData((s) => s.topics);
  const saveMock = useData((s) => s.saveMock);
  const { register, handleSubmit, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      interview_date: initial?.interview_date ?? todayStr(), mode: initial?.mode ?? "dsa", company: initial?.company ?? "Google",
      problem_name: initial?.problem_name ?? "", topic_id: initial?.topic_id ?? "", difficulty: initial?.difficulty ?? "Medium",
      time_taken_minutes: initial?.time_taken_minutes?.toString() ?? "", result: initial?.result ?? "Pass",
      feedback: initial?.feedback ?? "", areas_to_improve: initial?.areas_to_improve ?? "",
    },
  });
  const err = (k: keyof Values) => formState.errors[k] ? <p className="text-xs text-danger">{String(formState.errors[k]?.message)}</p> : null;
  return (
    <form
      noValidate
      className="space-y-3"
      onSubmit={handleSubmit(async (v) => {
        const t = v.time_taken_minutes ? Math.round(Number(v.time_taken_minutes)) : null;
        const ok = await act(() => saveMock({
          ...(initial ? { id: initial.id } : {}), interview_date: v.interview_date, mode: v.mode, company: v.company, problem_name: v.problem_name,
          topic_id: v.topic_id || null, difficulty: v.difficulty, time_taken_minutes: t !== null && Number.isFinite(t) && t >= 0 ? t : null, result: v.result,
          feedback: v.feedback ?? "", areas_to_improve: v.areas_to_improve ?? "",
        }), initial ? "Mock updated" : "Mock interview logged");
        if (ok) onDone();
      })}
    >
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1"><Label htmlFor="m-date">Date</Label><Input id="m-date" type="date" {...register("interview_date")} />{err("interview_date")}</div>
        <div className="space-y-1"><Label htmlFor="m-mode">Type</Label><NativeSelect id="m-mode" className="w-full" {...register("mode")}><option value="dsa">DSA / coding</option><option value="lld">LLD</option><option value="hld">HLD / system design</option></NativeSelect></div>
        <div className="space-y-1"><Label htmlFor="m-co">Company</Label><Input id="m-co" {...register("company")} />{err("company")}</div>
        <div className="space-y-1"><Label htmlFor="m-diff">Difficulty</Label><NativeSelect id="m-diff" className="w-full" {...register("difficulty")}><option>Easy</option><option>Medium</option><option>Hard</option></NativeSelect></div>
      </div>
      <div className="space-y-1"><Label htmlFor="m-prob">Problem</Label><Input id="m-prob" {...register("problem_name")} placeholder="e.g. Merge k Sorted Lists" />{err("problem_name")}</div>
      <div className="grid grid-cols-3 gap-3">
        <div className="space-y-1"><Label htmlFor="m-topic">Topic</Label><NativeSelect id="m-topic" className="w-full" {...register("topic_id")}><option value="">—</option>{topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</NativeSelect></div>
        <div className="space-y-1"><Label htmlFor="m-time">Time (min)</Label><Input id="m-time" type="number" min={0} {...register("time_taken_minutes")} /></div>
        <div className="space-y-1"><Label htmlFor="m-res">Result</Label><NativeSelect id="m-res" className="w-full" {...register("result")}><option>Strong Pass</option><option>Pass</option><option>Borderline</option><option>Fail</option></NativeSelect></div>
      </div>
      <div className="space-y-1"><Label htmlFor="m-fb">Feedback (Markdown)</Label><Textarea id="m-fb" rows={3} {...register("feedback")} /></div>
      <div className="space-y-1"><Label htmlFor="m-imp">Areas to improve</Label><Textarea id="m-imp" rows={3} {...register("areas_to_improve")} /></div>
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onDone}>Cancel</Button>
        <Button type="submit" disabled={formState.isSubmitting}>{formState.isSubmitting ? "Saving…" : "Save"}</Button>
      </div>
    </form>
  );
}

export default function MocksPage() {
  const mocks = useData((s) => s.mocks);
  const deleteMock = useData((s) => s.deleteMock);
  const [editing, setEditing] = React.useState<MockInterview | "new" | null>(null);
  const [expanded, setExpanded] = React.useState<string | null>(null);
  return (
    <div>
      <PageHeader
        title="Mock Interviews"
        description="Log every mock, or run a timed LLD / HLD interview here. Trends below update as you add entries."
        actions={
          <>
            <Button variant="secondary" asChild><Link href="/mocks/session?mode=lld"><Boxes /> Start LLD interview</Link></Button>
            <Button variant="secondary" asChild><Link href="/mocks/session?mode=hld"><Workflow /> Start HLD interview</Link></Button>
            <Button onClick={() => setEditing("new")}><Plus /> Log mock</Button>
          </>
        }
      />
      <Tabs defaultValue="log">
        <TabsList><TabsTrigger value="log">Log ({mocks.length})</TabsTrigger><TabsTrigger value="stats">Statistics & trends</TabsTrigger></TabsList>
        <TabsContent value="log">
          {mocks.length === 0 ? (
            <EmptyState icon={<Mic />} title="No mock interviews yet" description="Log one from a peer mock, or start a timed LLD/HLD session." action={<Button onClick={() => setEditing("new")}><Plus /> Log mock</Button>} />
          ) : (
            <div className="overflow-hidden rounded-lg border bg-surface">
              <ul className="divide-y">
                {[...mocks].reverse().map((m) => (
                  <li key={m.id} className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <button className="min-w-0 flex-1 text-left cursor-pointer" onClick={() => setExpanded(expanded === m.id ? null : m.id)}>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-medium">{m.problem_name}</span>
                          <Badge tone="outline">{m.mode.toUpperCase()}</Badge>
                          <DifficultyBadge d={m.difficulty} />
                          <Badge tone={m.result === "Fail" ? "danger" : m.result === "Borderline" ? "warning" : "success"}>{m.result}</Badge>
                        </div>
                        <div className="text-[11px] text-muted-foreground">{formatDate(m.interview_date)} · {m.company}{m.topic_id ? ` · ${TOPIC_NAME[m.topic_id]}` : ""}{m.time_taken_minutes ? ` · ${m.time_taken_minutes} min` : ""}{m.self_score ? ` · self ${m.self_score}/5` : ""}</div>
                      </button>
                      <Button variant="ghost" size="icon-sm" onClick={() => setEditing(m)} aria-label="Edit"><Pencil /></Button>
                      <ConfirmDialog trigger={<Button variant="ghost" size="icon-sm" aria-label="Delete"><Trash2 /></Button>} title="Delete this mock interview?" description="This cannot be undone." confirmLabel="Delete" onConfirm={async () => { await act(() => deleteMock(m.id), "Deleted"); }} />
                    </div>
                    {expanded === m.id ? (
                      <div className="mt-3 grid gap-3 md:grid-cols-2">
                        <div><div className="mb-1 text-xs font-medium text-muted-foreground">Feedback</div><Markdown>{m.feedback || "_None_"}</Markdown></div>
                        <div><div className="mb-1 text-xs font-medium text-muted-foreground">Areas to improve</div><Markdown>{m.areas_to_improve || "_None_"}</Markdown></div>
                        {m.notes ? <div className="md:col-span-2"><div className="mb-1 text-xs font-medium text-muted-foreground">Session notes</div><Markdown>{m.notes}</Markdown></div> : null}
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </TabsContent>
        <TabsContent value="stats"><MockAnalytics /></TabsContent>
      </Tabs>
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        {editing !== null ? (
          <DialogContent title={editing === "new" ? "Log mock interview" : "Edit mock interview"}>
            <MockForm initial={editing === "new" ? undefined : editing} onDone={() => setEditing(null)} />
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}
