"use client";
import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Download, FileJson, FileSpreadsheet, RotateCcw, Save } from "lucide-react";
import { useData } from "@/lib/store";
import { act } from "@/lib/hooks";
import { exportExcel, exportJson } from "@/lib/export";
import type { Theme } from "@/lib/types";
import { PageHeader, Section } from "@/components/app/page";
import { applyTheme } from "@/components/app/theme";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Input, Label, NativeSelect } from "@/components/ui/input";
import { Switch } from "@/components/ui/misc";

const schema = z.object({
  display_name: z.string().trim().max(60),
  daily_target: z.coerce.number().int().min(1, "At least 1").max(30, "At most 30"),
  daily_minutes_goal: z.coerce.number().int().min(15).max(720),
  start_date: z.string().min(1, "Required"),
  target_date: z.string().optional(),
  preferred_language: z.string().min(1),
  theme: z.enum(["dark", "light", "system"]),
}).refine((v) => !v.target_date || v.target_date >= v.start_date, { message: "Target date must be after the start date", path: ["target_date"] });
type Values = z.input<typeof schema>;
type Output = z.output<typeof schema>;

export default function SettingsPage() {
  const state = useData();
  const { profile, updateProfile, resetProgress } = state;
  const { register, handleSubmit, formState, reset } = useForm<Values, unknown, Output>({
    resolver: zodResolver(schema),
    defaultValues: {
      display_name: profile?.display_name ?? "", daily_target: profile?.daily_target ?? 4, daily_minutes_goal: profile?.daily_minutes_goal ?? 150,
      start_date: profile?.start_date ?? "", target_date: profile?.target_date ?? "", preferred_language: profile?.preferred_language ?? "Java", theme: profile?.theme ?? "dark",
    },
  });
  const [exporting, setExporting] = React.useState(false);
  const err = (k: keyof Values) => formState.errors[k] ? <p className="text-xs text-danger">{String(formState.errors[k]?.message)}</p> : null;

  return (
    <div className="space-y-4">
      <PageHeader title="Settings" />
      <Section title="Preparation" description="Used by the plan, dashboard targets and rescheduling.">
        <form
          noValidate
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={handleSubmit(async (v) => {
            const ok = await act(() => updateProfile({ ...v, display_name: v.display_name || null, target_date: v.target_date || null, theme: v.theme as Theme }), "Settings saved");
            if (ok !== undefined) { applyTheme(v.theme as Theme); reset(v); }
          })}
        >
          <div className="space-y-1"><Label htmlFor="s-name">Display name</Label><Input id="s-name" {...register("display_name")} /></div>
          <div className="space-y-1"><Label htmlFor="s-lang">Preferred language</Label>
            <NativeSelect id="s-lang" className="w-full" {...register("preferred_language")}><option>Java</option><option>Python</option><option>C++</option><option>Go</option><option>Kotlin</option><option>JavaScript</option></NativeSelect>
          </div>
          <div className="space-y-1"><Label htmlFor="s-target">Daily problem target</Label><Input id="s-target" type="number" min={1} max={30} {...register("daily_target")} />{err("daily_target")}</div>
          <div className="space-y-1"><Label htmlFor="s-min">Daily study goal (minutes)</Label><Input id="s-min" type="number" min={15} max={720} {...register("daily_minutes_goal")} />{err("daily_minutes_goal")}</div>
          <div className="space-y-1"><Label htmlFor="s-start">Preparation start date</Label><Input id="s-start" type="date" {...register("start_date")} />{err("start_date")}
            <p className="text-[11px] text-muted-foreground">Changing this doesn&apos;t move an existing plan — restart the plan from the roadmap to apply it.</p></div>
          <div className="space-y-1"><Label htmlFor="s-int">Target interview date</Label><Input id="s-int" type="date" {...register("target_date")} />{err("target_date")}</div>
          <div className="space-y-1"><Label htmlFor="s-theme">Theme</Label>
            <NativeSelect id="s-theme" className="w-full" {...register("theme")}><option value="dark">Dark</option><option value="light">Light</option><option value="system">System</option></NativeSelect>
          </div>
          <div className="flex items-end justify-end sm:col-span-2">
            <Button type="submit" disabled={formState.isSubmitting || !formState.isDirty}><Save /> {formState.isSubmitting ? "Saving…" : "Save settings"}</Button>
          </div>
        </form>
      </Section>

      <Section title="Problem catalog">
        <label className="flex items-center justify-between gap-4">
          <span>
            <span className="block text-sm">Show starter dataset</span>
            <span className="block text-xs text-muted-foreground">Extra built-in practice problems (not your workbook). Problems on the GfG Google SDE sheet always stay visible. Progress on hidden problems is kept.</span>
          </span>
          <Switch checked={profile?.show_starter ?? true} onCheckedChange={(c) => void act(async () => { await updateProfile({ show_starter: c }); await useData.getState().syncPlan(); }, c ? "Starter problems shown" : "Starter problems hidden")} />
        </label>
      </Section>

      <Section title="Data export" description="Your data, downloadable at any time.">
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={exporting} onClick={async () => { setExporting(true); await act(() => exportExcel(useData.getState()), "Excel export downloaded"); setExporting(false); }}><FileSpreadsheet /> Export to Excel</Button>
          <Button variant="secondary" onClick={() => void act(async () => exportJson(useData.getState()), "Backup downloaded")}><FileJson /> Export JSON backup</Button>
        </div>
        <p className="mt-2 flex items-center gap-1 text-[11px] text-muted-foreground"><Download className="size-3" />Files are generated in your browser.</p>
      </Section>

      <Section title="Danger zone">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-sm">Reset all progress</div>
            <div className="text-xs text-muted-foreground">Deletes progress, notes, revisions, bookmarks, plan, activity, mock interviews and design-track progress. Imported problems and settings are kept.</div>
          </div>
          <ConfirmDialog
            trigger={<Button variant="destructive"><RotateCcw /> Reset progress</Button>}
            title="Reset all progress?"
            description="This permanently deletes all of your progress, notes, revisions, plan, study log, mock interviews and design-track work. Export a backup first if you might want it. This cannot be undone."
            confirmLabel="Yes, reset everything"
            onConfirm={async () => { await act(() => resetProgress(), "Progress reset"); }}
          />
        </div>
      </Section>
    </div>
  );
}
