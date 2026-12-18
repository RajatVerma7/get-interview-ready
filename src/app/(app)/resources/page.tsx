"use client";
import Link from "next/link";
import { ExternalLink, Star } from "lucide-react";
import { useData } from "@/lib/store";
import { TRACKS, ALL_ITEMS, REDIS_LAB_URL } from "@/content";
import { PageHeader, Section } from "@/components/app/page";
import { ItemStatusBadge } from "@/components/app/badges";
import { Button } from "@/components/ui/button";

const DSA_RESOURCES = [
  { title: "LeetCode problem set", url: "https://leetcode.com/problemset/" },
  { title: "GfG Google SDE Sheet (linked into the problem bank)", url: "https://www.geeksforgeeks.org/dsa/google-sde-sheet-interview-questions-and-answers/" },
  { title: "GeeksforGeeks practice", url: "https://www.geeksforgeeks.org/explore" },
  { title: "Java SE API documentation", url: "https://docs.oracle.com/en/java/javase/21/docs/api/" },
];

export default function ResourcesPage() {
  const itemProgress = useData((s) => s.itemProgress);
  const tracked = ALL_ITEMS.filter((i) => i.kind === "resource");
  return (
    <div>
      <PageHeader title="Learning Resources" description="External resources referenced across the tracks. Tracked resources record progress like any lesson." />
      <div className="mb-6 rounded-lg border border-accent/40 bg-accent-soft/40 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Star className="size-5 text-accent" />
          <div className="flex-1">
            <div className="text-sm font-medium">Redis Practice Lab <span className="text-xs font-normal text-muted-foreground">· mandatory</span></div>
            <p className="break-all text-xs text-muted-foreground">{REDIS_LAB_URL}</p>
          </div>
          <ItemStatusBadge s={itemProgress["redis-practice-lab"]?.status ?? "not_started"} />
          <Button variant="secondary" asChild><Link href="/learn/redis-practice-lab">Track</Link></Button>
          <Button asChild><a href={REDIS_LAB_URL} target="_blank" rel="noopener noreferrer"><ExternalLink /> Open Resource</a></Button>
        </div>
      </div>
      <Section title="Tracked resources" className="mb-4">
        <ul className="divide-y">
          {tracked.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-2 py-2">
              <Link href={`/learn/${r.id}`} className="flex-1 text-sm hover:text-accent">{r.title}</Link>
              <ItemStatusBadge s={itemProgress[r.id]?.status ?? "not_started"} />
              {r.body.type === "resource" ? <Button size="sm" variant="secondary" asChild><a href={r.body.data.url} target="_blank" rel="noopener noreferrer"><ExternalLink /> Open</a></Button> : null}
            </li>
          ))}
        </ul>
      </Section>
      <div className="grid gap-4 md:grid-cols-2">
        <Section title="DSA">
          <ul className="space-y-1.5 text-sm">{DSA_RESOURCES.map((r) => <li key={r.url}><a className="inline-flex items-center gap-1 hover:text-accent" href={r.url} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-3" />{r.title}</a></li>)}</ul>
        </Section>
        {TRACKS.map((t) => {
          const res = t.modules.flatMap((m) => (m.resources ?? []).map((r) => ({ ...r, module: m.name })));
          const unique = res.filter((r, i) => res.findIndex((x) => x.url === r.url) === i);
          if (!unique.length) return null;
          return (
            <Section key={t.id} title={t.name}>
              <ul className="space-y-1.5 text-sm">
                {unique.map((r) => (
                  <li key={r.url}>
                    <a className="inline-flex items-start gap-1 hover:text-accent" href={r.url} target="_blank" rel="noopener noreferrer"><ExternalLink className="mt-1 size-3 shrink-0" />{r.title}</a>
                    {r.note ? <span className="ml-1 text-xs text-muted-foreground">— {r.note}</span> : null}
                  </li>
                ))}
              </ul>
            </Section>
          );
        })}
      </div>
    </div>
  );
}
