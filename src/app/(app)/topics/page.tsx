"use client";
import Link from "next/link";
import { useData } from "@/lib/store";
import { useProblemViews } from "@/lib/hooks";
import { PageHeader } from "@/components/app/page";
import { ProgressBar } from "@/components/ui/progress";
import { SegmentBar } from "@/components/app/charts";
import { pct } from "@/lib/utils";

export default function TopicsPage() {
  const topics = useData((s) => s.topics);
  const rows = useProblemViews();
  return (
    <div>
      <PageHeader title="Topic-wise Sheets" description="Ten focused sheets covering every pattern in the 90-day plan. Open one for learning objectives, revision notes and its problems." />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {topics.map((t) => {
          const ps = rows.filter((r) => r.topic_id === t.id);
          const solved = ps.filter((r) => r.status === "solved" || r.status === "mastered").length;
          return (
            <Link key={t.id} href={`/topics/${t.id}`} className="group rounded-lg border bg-surface p-4 shadow-card transition-colors hover:border-border-strong">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-medium group-hover:text-accent">{t.sort_order}. {t.name}</h3>
                <span className="text-xs tabular-nums text-muted-foreground">{solved}/{ps.length}</span>
              </div>
              <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{t.description}</p>
              <ProgressBar value={pct(solved, ps.length)} className="mt-3" />
              <div className="mt-3">
                <SegmentBar parts={[
                  { label: "Easy", value: ps.filter((p) => p.difficulty === "Easy").length, color: "var(--easy)" },
                  { label: "Medium", value: ps.filter((p) => p.difficulty === "Medium").length, color: "var(--medium)" },
                  { label: "Hard", value: ps.filter((p) => p.difficulty === "Hard").length, color: "var(--hard)" },
                ]} />
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
