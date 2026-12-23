"use client";
import * as React from "react";
import { PlayCircle } from "lucide-react";
import type { VideoDef } from "@/content/videos";
import { Section } from "./page";
import { cn } from "@/lib/utils";

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function VideoLesson({ video }: { video: VideoDef }) {
  const ref = React.useRef<HTMLVideoElement>(null);
  const [now, setNow] = React.useState(0);
  const current = video.chapters.reduce((acc, c, i) => (now >= c.at ? i : acc), 0);

  const seek = (at: number) => {
    const v = ref.current;
    if (!v) return;
    v.currentTime = at;
    void v.play().catch(() => {});
  };

  return (
    <Section
      title="Animated explainer"
      description={`${video.title} · ${fmt(video.durationSec)} · narrated, with captions`}
      actions={<PlayCircle className="size-4 text-muted-foreground" />}
      className="mb-4"
    >
      <video
        ref={ref}
        className="aspect-video w-full rounded-md bg-black"
        controls
        preload="metadata"
        playsInline
        poster={video.poster}
        onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)}
      >
        <source src={video.src} type="video/mp4" />
        {video.captions ? <track kind="captions" src={video.captions} srcLang="en" label="English" /> : null}
        Your browser can&apos;t play this video. <a href={video.src}>Download it</a> instead.
      </video>
      <ol className="mt-3 flex flex-wrap gap-1.5" aria-label="Chapters">
        {video.chapters.map((c, i) => (
          <li key={c.at}>
            <button
              type="button"
              onClick={() => seek(c.at)}
              aria-current={i === current ? "true" : undefined}
              className={cn(
                "rounded-md border px-2 py-1 text-xs transition-colors hover:border-accent hover:text-foreground",
                i === current ? "border-accent bg-accent-soft text-foreground" : "text-muted-foreground",
              )}
            >
              <span className="tabular-nums opacity-70">{fmt(c.at)}</span> {c.label}
            </button>
          </li>
        ))}
      </ol>
    </Section>
  );
}
