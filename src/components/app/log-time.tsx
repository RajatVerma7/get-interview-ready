"use client";
import * as React from "react";
import { Clock, Pause, Play } from "lucide-react";
import { useData } from "@/lib/store";
import { act } from "@/lib/hooks";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Input, Label, NativeSelect } from "@/components/ui/input";

/** Manual study-time logging (no external sync is assumed). */
export function LogTimeButton({ size = "sm" }: { size?: "sm" | "default" }) {
  const logMinutes = useData((s) => s.logMinutes);
  const [open, setOpen] = React.useState(false);
  const [minutes, setMinutes] = React.useState("30");
  const [kind, setKind] = React.useState<"dsa" | "design">("dsa");
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size={size} variant="secondary"><Clock /> Log time</Button></DialogTrigger>
      <DialogContent title="Log study time" description="Added to today's study time. Use a negative number to correct a mistake.">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label htmlFor="lt-min">Minutes</Label>
            <Input id="lt-min" type="number" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="lt-kind">Track</Label>
            <NativeSelect id="lt-kind" value={kind} onChange={(e) => setKind(e.target.value as "dsa" | "design")} className="w-full">
              <option value="dsa">DSA</option>
              <option value="design">LLD / HLD / System Design</option>
            </NativeSelect>
          </div>
        </div>
        <div className="mt-3 flex gap-1.5">{[15, 30, 45, 60, 90].map((m) => <Button key={m} size="sm" variant="secondary" onClick={() => setMinutes(String(m))}>{m}m</Button>)}</div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
          <Button
            onClick={async () => {
              const n = Math.round(Number(minutes));
              if (!Number.isFinite(n) || n === 0) return;
              if ((await act(() => logMinutes(n, kind === "design"), `Logged ${n} minutes`)) !== undefined) setOpen(false);
            }}
          >
            Log
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** A simple session timer that logs elapsed minutes when stopped. */
export function StudyTimer({ design = false, onLogged }: { design?: boolean; onLogged?: (minutes: number) => void }) {
  const logMinutes = useData((s) => s.logMinutes);
  const [startedAt, setStartedAt] = React.useState<number | null>(null);
  const [now, setNow] = React.useState(Date.now());
  React.useEffect(() => {
    if (!startedAt) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [startedAt]);
  const elapsed = startedAt ? Math.floor((now - startedAt) / 1000) : 0;
  const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const ss = String(elapsed % 60).padStart(2, "0");
  return (
    <div className="inline-flex items-center gap-2">
      <span className="font-mono text-sm tabular-nums">{mm}:{ss}</span>
      {startedAt ? (
        <Button size="sm" variant="secondary" onClick={async () => {
          const minutes = Math.max(1, Math.round(elapsed / 60));
          setStartedAt(null);
          if (onLogged) onLogged(minutes);
          else await act(() => logMinutes(minutes, design), `Logged ${minutes} minutes`);
        }}><Pause /> Stop & log</Button>
      ) : (
        <Button size="sm" variant="secondary" onClick={() => { setStartedAt(Date.now()); setNow(Date.now()); }}><Play /> Start timer</Button>
      )}
    </div>
  );
}
