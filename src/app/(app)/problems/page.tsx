"use client";
import * as React from "react";
import Link from "next/link";
import { FileUp } from "lucide-react";
import { useData } from "@/lib/store";
import { useProblemViews } from "@/lib/hooks";
import { PageHeader } from "@/components/app/page";
import { applyFilters, EMPTY_FILTERS, FilterBar, ProblemTable, type Filters } from "@/components/app/problem-table";
import { Button } from "@/components/ui/button";
import { pct } from "@/lib/utils";

export default function ProblemBankPage() {
  const rows = useProblemViews();
  const topics = useData((s) => s.topics);
  const [f, setF] = React.useState<Filters>(EMPTY_FILTERS);
  const filtered = React.useMemo(() => applyFilters(rows, f), [rows, f]);
  const solved = rows.filter((r) => r.status === "solved" || r.status === "mastered").length;
  const starter = rows.some((r) => r.dataset === "starter");
  const google = rows.filter((r) => (r.lists ?? []).includes("gfg-google-sde")).length;
  return (
    <div>
      <PageHeader
        title="DSA Problem Bank"
        description={`${rows.length} problems · ${solved} solved (${pct(solved, rows.length)}%). Links open in a new tab; dashed links are title searches where no verified URL exists.`}
        actions={<Button variant="secondary" asChild><Link href="/import"><FileUp /> Import workbook</Link></Button>}
      />
      {starter ? (
        <div className="mb-4 rounded-md border border-dashed bg-surface-2 px-3 py-2 text-xs text-muted-foreground">
          {google} problems are from the <a href="https://www.geeksforgeeks.org/dsa/google-sde-sheet-interview-questions-and-answers/" target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">GfG Google SDE sheet</a> (tagged <span className="font-medium text-foreground">Google sheet</span>, with verified GfG links). Problems tagged <span className="font-medium text-foreground">starter</span> are extra built-in practice, not your workbook — import yours from{" "}
          <Link href="/import" className="text-accent hover:underline">Import Workbook</Link>; the starter-only problems can be hidden in Settings.
        </div>
      ) : null}
      <FilterBar f={f} setF={setF} topics={topics} />
      <div className="mt-4"><ProblemTable rows={filtered} /></div>
    </div>
  );
}
