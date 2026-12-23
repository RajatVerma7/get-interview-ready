"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import { ITEM_BY_ID, MODULE_BY_ID, TRACK_BY_ID, ALL_ITEMS, DESIGN_ROADMAP } from "@/content";
import { VISUAL_BY_ITEM } from "@/content/visual";
import { DEEP_DIVE_BY_ITEM } from "@/content/deepdive";
import { VisualLesson } from "@/components/app/visual-lesson";
import { VideoLesson } from "@/components/app/video-lesson";
import { VIDEO_BY_ITEM } from "@/content/videos";
import { DeepDiveView } from "@/components/app/deep-dive";
import type { ExerciseBody, LessonBody, LldBody, PatternBody, ResourceBody, SdBody } from "@/content/schema";
import { EmptyState, PageHeader, Section } from "@/components/app/page";
import { LevelBadge } from "@/components/app/badges";
import { ItemTracker } from "@/components/app/item-tracker";
import { ExerciseView, LessonView, LldView, PatternView, ResourceView, SdView } from "@/components/app/item-content";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const KIND_LABEL = { lesson: "Lesson", exercise: "Exercise", design_problem: "Design problem", resource: "Resource" } as const;

export default function LearnItemPage() {
  const { id } = useParams<{ id: string }>();
  const item = ITEM_BY_ID.get(id);
  if (!item) return <EmptyState title="Topic not found" action={<Button asChild variant="secondary"><Link href="/tracks/lld">Browse tracks</Link></Button>} />;
  const track = TRACK_BY_ID.get(item.trackId)!;
  const mod = MODULE_BY_ID.get(item.moduleId)!;
  const siblings = ALL_ITEMS.filter((i) => i.moduleId === item.moduleId);
  const idx = siblings.findIndex((i) => i.id === item.id);
  const prev = siblings[idx - 1];
  const next = siblings[idx + 1];
  const b = item.body;
  const visual = VISUAL_BY_ITEM.get(item.id);
  const deepDive = DEEP_DIVE_BY_ITEM.get(item.id);
  const video = VIDEO_BY_ITEM.get(item.id);
  return (
    <div>
      <Link href={`/tracks/${track.id}`} className="mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><ArrowLeft className="size-3" /> {track.name}</Link>
      <PageHeader
        title={item.title}
        eyebrow={<span>{mod.name}</span>}
        description={<span className="flex flex-wrap items-center gap-1.5 pt-1"><LevelBadge level={item.level} /><Badge tone="outline">{KIND_LABEL[item.kind]}</Badge><Badge tone="neutral">Design week {item.week} · {DESIGN_ROADMAP[item.week - 1]?.title}</Badge></span>}
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <div className="min-w-0">
          {video ? <VideoLesson key={video.id} video={video} /> : null}
          {visual ? <VisualLesson key={visual.id} lesson={visual} /> : null}
          {deepDive ? (
            item.kind === "design_problem" || item.kind === "exercise" ? (
              <DeepDiveView
                key={deepDive.id}
                dive={deepDive}
                defaultOpen={false}
                label="Worked solution"
                hint={item.kind === "exercise"
                  ? "Try the exercise yourself using the steps below first, then open this to compare. Click to open."
                  : "Try the problem yourself in the workspace below first, then open this to compare. Click to open."}
              />
            ) : (
              <DeepDiveView key={deepDive.id} dive={deepDive} />
            )
          ) : null}
          {visual || deepDive || video ? (
            <h2 className="mb-3 mt-8 border-t pt-6 text-sm font-semibold uppercase tracking-wide text-muted-foreground">{item.kind === "design_problem" ? "Workspace and quick reference" : item.kind === "exercise" ? "Exercise steps" : "Quick revision notes"}</h2>
          ) : null}
          {b.type === "lesson" ? <LessonView itemId={item.id} data={b.data as LessonBody} /> : null}
          {b.type === "pattern" ? <PatternView itemId={item.id} data={b.data as PatternBody} /> : null}
          {b.type === "lld" ? <LldView itemId={item.id} data={b.data as LldBody} /> : null}
          {b.type === "sd" ? <SdView itemId={item.id} data={b.data as SdBody} /> : null}
          {b.type === "exercise" ? <ExerciseView itemId={item.id} data={b.data as ExerciseBody} /> : null}
          {b.type === "resource" ? <ResourceView itemId={item.id} data={b.data as ResourceBody} /> : null}
          <div className="mt-6 flex items-center justify-between gap-2">
            {prev ? <Button variant="secondary" asChild><Link href={`/learn/${prev.id}`}><ChevronLeft /> <span className="max-w-48 truncate">{prev.title}</span></Link></Button> : <span />}
            {next ? <Button variant="secondary" asChild><Link href={`/learn/${next.id}`}><span className="max-w-48 truncate">{next.title}</span> <ChevronRight /></Link></Button> : <span />}
          </div>
        </div>
        <div className="space-y-4 lg:sticky lg:top-16 lg:self-start">
          <ItemTracker itemId={item.id} />
          {mod.resources?.length ? (
            <Section title="Related resources">
              <ul className="space-y-1.5 text-sm">
                {mod.resources.map((r) => (
                  <li key={r.url}><a href={r.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-start gap-1 hover:text-accent"><ExternalLink className="mt-1 size-3 shrink-0" />{r.title}</a></li>
                ))}
              </ul>
            </Section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
