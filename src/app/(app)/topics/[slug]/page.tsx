"use client";
import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Flag } from "lucide-react";
import { useData } from "@/lib/store";
import { act, useProblemViews } from "@/lib/hooks";
import { EmptyState, PageHeader, Section, Stat } from "@/components/app/page";
import { applyFilters, EMPTY_FILTERS, FilterBar, ProblemTable, type Filters } from "@/components/app/problem-table";
import { SegmentBar } from "@/components/app/charts";
import { Markdown } from "@/components/app/markdown";
import { ProgressBar } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { pct } from "@/lib/utils";

export default function TopicPage() {
  const { slug } = useParams<{ slug: string }>();
  const topic = useData((s) => s.topics.find((t) => t.id === slug));
  const weak = useData((s) => s.weakTopics.some((w) => w.topic_id === slug));
  const toggleWeak = useData((s) => s.toggleWeakTopic);
  const rows = useProblemViews();
  const [f, setF] = React.useState<Filters>(EMPTY_FILTERS);
  const ps = React.useMemo(() => rows.filter((r) => r.topic_id === slug), [rows, slug]);
  const filtered = React.useMemo(() => applyFilters(ps, f), [ps, f]);
  if (!topic) return <EmptyState title="Topic not found" action={<Button asChild variant="secondary"><Link href="/topics">All topics</Link></Button>} />;
  const solved = ps.filter((p) => p.status === "solved" || p.status === "mastered").length;
  const mastered = ps.filter((p) => p.status === "mastered").length;
  const lc = ps.filter((p) => p.source !== "GeeksforGeeks").length;
  const gfg = ps.filter((p) => p.source !== "LeetCode").length;
  return (
    <div>
      <Link href="/topics" className="mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><ArrowLeft className="size-3" /> Topic sheets</Link>
      <PageHeader
        title={topic.name}
        description={topic.description}
        actions={
          <Button variant={weak ? "default" : "secondary"} size="sm" onClick={() => void act(() => toggleWeak(topic.id), weak ? "Removed from weak topics" : "Added to weak topics")}>
            <Flag /> {weak ? "Weak topic" : "Mark as weak topic"}
          </Button>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Problems" value={ps.length} sub={`${lc} LeetCode · ${gfg} GfG`} />
        <Stat label="Solved" value={solved} sub={`${pct(solved, ps.length)}% complete`} />
        <Stat label="Mastered" value={mastered} />
        <Stat label="Revision due" value={ps.filter((p) => p.revisionDue).length} tone={ps.some((p) => p.revisionDue) ? "warning" : undefined} />
      </div>
      <ProgressBar value={pct(solved, ps.length)} className="mb-6" />
      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <Section title="Learning objectives">
          <ul className="list-disc space-y-1 pl-4 text-sm">{topic.objectives.map((o) => <li key={o}>{o}</li>)}</ul>
        </Section>
        <Section title="Related concepts">
          <div className="flex flex-wrap gap-1.5">{topic.related_concepts.map((c) => <Badge key={c} tone="neutral">{c}</Badge>)}</div>
          <div className="mt-4">
            <div className="mb-1.5 text-xs text-muted-foreground">Difficulty distribution</div>
            <SegmentBar parts={[
              { label: "Easy", value: ps.filter((p) => p.difficulty === "Easy").length, color: "var(--easy)" },
              { label: "Medium", value: ps.filter((p) => p.difficulty === "Medium").length, color: "var(--medium)" },
              { label: "Hard", value: ps.filter((p) => p.difficulty === "Hard").length, color: "var(--hard)" },
            ]} />
          </div>
        </Section>
        <Section title="Topic revision notes">
          <Markdown>{topic.revision_notes || "_No notes._"}</Markdown>
        </Section>
      </div>
      <FilterBar f={f} setF={setF} hideTopic topics={[]} />
      <div className="mt-4"><ProblemTable rows={filtered} showTopic={false} /></div>
    </div>
  );
}
