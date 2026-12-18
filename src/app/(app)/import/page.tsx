"use client";
import * as React from "react";
import Link from "next/link";
import { CheckCircle2, FileSpreadsheet, TriangleAlert, Upload } from "lucide-react";
import { toast } from "sonner";
import { useData } from "@/lib/store";
import { getSupabase } from "@/lib/supabase/client";
import { analyzeRows, detectColumns, FIELD_LABEL, toProblemRows, type Field, type ImportAnalysis, type RawCell, type RawRow } from "@/lib/logic/import";
import { TOPIC_NAME } from "@/lib/constants";
import type { Problem } from "@/lib/types";
import { EmptyState, PageHeader, Section, Stat } from "@/components/app/page";
import { DifficultyBadge } from "@/components/app/badges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { errorMessage } from "@/lib/utils";

interface ParsedSheet { name: string; headers: string[]; rows: RawRow[]; include: boolean; mapping: Record<string, Field> }

const FIELDS = Object.keys(FIELD_LABEL) as Field[];

function cellToRaw(v: unknown, hyperlink?: string): RawCell {
  if (v === null || v === undefined) return { text: "" };
  if (typeof v === "object") {
    const o = v as { text?: unknown; hyperlink?: string; richText?: { text: string }[]; result?: unknown; formula?: string };
    if (o.richText) return { text: o.richText.map((r) => r.text).join(""), link: hyperlink };
    if ("hyperlink" in o && o.hyperlink) {
      const t = typeof o.text === "object" && o.text && "richText" in (o.text as object) ? ((o.text as { richText: { text: string }[] }).richText.map((r) => r.text).join("")) : String(o.text ?? "");
      return { text: t, link: o.hyperlink };
    }
    if ("result" in o) return { text: String(o.result ?? ""), link: hyperlink };
    if (v instanceof Date) return { text: v.toISOString().slice(0, 10) };
  }
  return { text: String(v), link: hyperlink };
}

async function parseWorkbook(file: File): Promise<ParsedSheet[]> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const buf = await file.arrayBuffer();
  if (file.name.toLowerCase().endsWith(".csv")) {
    // Minimal CSV support (quoted fields allowed).
    const text = new TextDecoder().decode(buf);
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length);
    const split = (l: string) => { const out: string[] = []; let cur = "", q = false; for (let i = 0; i < l.length; i++) { const c = l[i]; if (c === '"') { if (q && l[i + 1] === '"') { cur += '"'; i++; } else q = !q; } else if (c === "," && !q) { out.push(cur); cur = ""; } else cur += c; } out.push(cur); return out.map((s) => s.trim()); };
    const headers = split(lines[0] ?? "");
    const rows = lines.slice(1).map((l, i) => { const cells = split(l); return { sheet: file.name, row: i + 2, cells: Object.fromEntries(headers.map((h, j) => [h, { text: cells[j] ?? "" }])) }; });
    return [{ name: file.name, headers, rows, include: true, mapping: detectColumns(headers) }];
  }
  await wb.xlsx.load(buf);
  const sheets: ParsedSheet[] = [];
  wb.eachSheet((ws) => {
    // Header row = first row (within 15) with ≥2 non-empty text cells.
    let headerRow = 0;
    for (let r = 1; r <= Math.min(15, ws.rowCount); r++) {
      const vals = (ws.getRow(r).values as unknown[]).slice(1).filter((v) => v !== null && v !== undefined && String(cellToRaw(v).text).trim());
      if (vals.length >= 2) { headerRow = r; break; }
    }
    if (!headerRow) return;
    const hr = ws.getRow(headerRow);
    const headers: string[] = [];
    const colIdx: number[] = [];
    hr.eachCell({ includeEmpty: false }, (cell, col) => {
      let h = cellToRaw(cell.value).text.trim() || `Column ${col}`;
      while (headers.includes(h)) h += " ";
      headers.push(h);
      colIdx.push(col);
    });
    const rows: RawRow[] = [];
    for (let r = headerRow + 1; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const cells: Record<string, RawCell> = {};
      colIdx.forEach((c, i) => { const cell = row.getCell(c); cells[headers[i]] = cellToRaw(cell.value, cell.hyperlink); });
      rows.push({ sheet: ws.name, row: r, cells });
    }
    // Drop trailing fully-empty rows (still counted as empty in the report if in the middle).
    while (rows.length && Object.values(rows[rows.length - 1].cells).every((c) => !c.text && !c.link)) rows.pop();
    sheets.push({ name: ws.name, headers, rows, include: rows.length > 0, mapping: detectColumns(headers) });
  });
  return sheets;
}

export default function ImportPage() {
  const problems = useData((s) => s.problems);
  const userId = useData((s) => s.userId);
  const addImportedProblems = useData((s) => s.addImportedProblems);
  const [fileName, setFileName] = React.useState("");
  const [sheets, setSheets] = React.useState<ParsedSheet[]>([]);
  const [parsing, setParsing] = React.useState(false);
  const [overrides, setOverrides] = React.useState<Record<string, string>>({});
  const [fallback, setFallback] = React.useState("matrices-patterns");
  const [committing, setCommitting] = React.useState(false);
  const [report, setReport] = React.useState<{ imported: number; existing: number; merged: number; skipped: number; file: string } | null>(null);
  const [view, setView] = React.useState<"all" | "flagged" | "existing" | "duplicates">("all");

  const analysis: ImportAnalysis | null = React.useMemo(() => {
    const inc = sheets.filter((s) => s.include);
    if (!inc.length) return null;
    // Analyse all included sheets together so cross-sheet duplicates are detected.
    const rows: RawRow[] = [];
    const mapping: Record<string, Field> = {};
    for (const s of inc) {
      for (const r of s.rows) {
        const cells: Record<string, RawCell> = {};
        for (const [h, c] of Object.entries(r.cells)) {
          const f = s.mapping[h];
          if (!f || f === "ignore") continue;
          const key = f === "url" ? `url:${h}` : f;
          cells[key] = c;
          mapping[key] = f;
        }
        rows.push({ ...r, cells });
      }
    }
    return analyzeRows(rows, mapping, problems);
  }, [sheets, problems]);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setParsing(true); setReport(null); setSheets([]);
    try {
      const parsed = await parseWorkbook(file);
      if (!parsed.length) throw new Error("No sheets with a header row were found.");
      setSheets(parsed);
      setFileName(file.name);
    } catch (e) {
      toast.error(`Could not read the file: ${errorMessage(e)}`);
    } finally {
      setParsing(false);
    }
  };

  const commit = async () => {
    if (!analysis || !userId) return;
    setCommitting(true);
    try {
      const batch = crypto.randomUUID();
      const all = toProblemRows(analysis.records, userId, batch, overrides, fallback);
      const seen = new Set<string>();
      const rows = all.filter((r) => (seen.has(r.normalized_key) ? false : (seen.add(r.normalized_key), true)));
      const inserted: Problem[] = [];
      for (let i = 0; i < rows.length; i += 200) {
        const { data, error } = await getSupabase().from("problems").insert(rows.slice(i, i + 200)).select();
        if (error) throw new Error(`${error.message} (after ${inserted.length} problems were saved)`);
        inserted.push(...((data ?? []) as Problem[]));
      }
      addImportedProblems(inserted);
      setReport({ imported: inserted.length, existing: analysis.records.filter((r) => r.status === "existing").length, merged: analysis.mergedCount, skipped: analysis.skipped.length, file: fileName });
      setSheets([]);
      toast.success(`Imported ${inserted.length} problems`);
    } catch (e) {
      toast.error(`Import failed: ${errorMessage(e)}`);
    } finally {
      setCommitting(false);
    }
  };

  const newCount = analysis?.records.filter((r) => r.status === "new").length ?? 0;
  const shownRecords = (analysis?.records ?? []).filter((r) => view === "all" || (view === "flagged" ? r.flags.length : view === "existing" ? r.status === "existing" : r.possibleDuplicateOf || r.sources.length > 1));

  return (
    <div>
      <PageHeader
        title="Import DSA Workbook"
        description="Upload your Excel workbook (.xlsx) or a CSV. Columns are detected automatically; review the mapping and preview before anything is saved. Duplicates are merged, equivalent LeetCode/GfG entries keep both titles, and every skipped row is listed with a reason."
      />

      {report ? (
        <div className="mb-6 rounded-lg border border-success/40 bg-success/5 p-4">
          <div className="flex items-center gap-2 text-sm font-medium"><CheckCircle2 className="size-4 text-success" /> Imported from {report.file}</div>
          <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Imported" value={report.imported} tone="success" />
            <Stat label="Already in your bank" value={report.existing} />
            <Stat label="Duplicate rows merged" value={report.merged} />
            <Stat label="Rows skipped" value={report.skipped} tone={report.skipped ? "warning" : undefined} />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button asChild size="sm"><Link href="/problems">Open problem bank</Link></Button>
            <Button asChild size="sm" variant="secondary"><Link href="/settings">Hide starter dataset</Link></Button>
          </div>
        </div>
      ) : null}

      {!sheets.length ? (
        <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed bg-surface px-6 py-14 text-center hover:border-border-strong">
          <FileSpreadsheet className="size-8 text-muted-foreground" />
          <span className="mt-3 text-sm font-medium">{parsing ? "Reading workbook…" : "Choose your DSA workbook"}</span>
          <span className="mt-1 text-xs text-muted-foreground">.xlsx or .csv · parsed in your browser, nothing is uploaded until you confirm</span>
          <input type="file" accept=".xlsx,.csv" className="sr-only" disabled={parsing} onChange={(e) => void onFile(e.target.files?.[0])} />
          <span className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-md bg-accent px-3 text-sm font-medium text-accent-foreground"><Upload className="size-4" /> Select file</span>
        </label>
      ) : (
        <div className="space-y-4">
          <Section title={`1 · Sheets in ${fileName}`} description="Choose which sheets to import and check the detected columns." actions={<Button size="sm" variant="ghost" onClick={() => setSheets([])}>Choose another file</Button>}>
            <div className="space-y-4">
              {sheets.map((s, si) => (
                <div key={s.name} className="rounded-md border p-3">
                  <label className="flex items-center gap-2 text-sm font-medium">
                    <input type="checkbox" checked={s.include} onChange={(e) => setSheets((all) => all.map((x, i) => (i === si ? { ...x, include: e.target.checked } : x)))} />
                    {s.name} <span className="text-xs font-normal text-muted-foreground">· {s.rows.length} rows</span>
                  </label>
                  {s.include ? (
                    <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {s.headers.map((h) => (
                        <div key={h} className="flex items-center gap-2">
                          <span className="min-w-0 flex-1 truncate text-xs" title={h}>{h}</span>
                          <NativeSelect value={s.mapping[h]} onChange={(e) => setSheets((all) => all.map((x, i) => (i === si ? { ...x, mapping: { ...x.mapping, [h]: e.target.value as Field } } : x)))} className="h-7 w-40 text-xs" aria-label={`Field for ${h}`}>
                            {FIELDS.map((f) => <option key={f} value={f}>{FIELD_LABEL[f]}</option>)}
                          </NativeSelect>
                        </div>
                      ))}
                    </div>
                  ) : null}
                  {s.include && !Object.values(s.mapping).some((f) => f === "title" || f === "lc_title" || f === "gfg_title" || f === "lc_url" || f === "gfg_url" || f === "url") ? (
                    <p className="mt-2 flex items-center gap-1 text-xs text-warning"><TriangleAlert className="size-3.5" />No problem-name or link column selected for this sheet.</p>
                  ) : null}
                </div>
              ))}
            </div>
          </Section>

          {analysis ? (
            <>
              {analysis.unmappedTopics.length ? (
                <Section title="2 · Map unrecognised topics" description="These topic values didn't match a topic sheet automatically. Choose where they belong.">
                  <div className="grid gap-2 sm:grid-cols-2">
                    {analysis.unmappedTopics.map((t) => (
                      <div key={t} className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate text-sm">{t}</span>
                        <NativeSelect value={overrides[t] ?? fallback} onChange={(e) => setOverrides((o) => ({ ...o, [t]: e.target.value }))} className="w-56" aria-label={`Topic for ${t}`}>
                          {Object.entries(TOPIC_NAME).map(([id, n]) => <option key={id} value={id}>{n}</option>)}
                        </NativeSelect>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
                    Default for anything else:
                    <NativeSelect value={fallback} onChange={(e) => setFallback(e.target.value)} className="h-7 w-56 text-xs">{Object.entries(TOPIC_NAME).map(([id, n]) => <option key={id} value={id}>{n}</option>)}</NativeSelect>
                  </div>
                </Section>
              ) : null}

              <Section title={`${analysis.unmappedTopics.length ? 3 : 2} · Preview`} description="Nothing has been saved yet.">
                <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
                  <Stat label="Rows read" value={analysis.totalRows} />
                  <Stat label="Will import" value={newCount} tone="success" />
                  <Stat label="Already in catalog" value={analysis.records.filter((r) => r.status === "existing").length} sub="imported or on GfG sheet" />
                  <Stat label="Duplicates merged" value={analysis.mergedCount} />
                  <Stat label="Skipped" value={analysis.skipped.length} tone={analysis.skipped.length ? "warning" : undefined} />
                </div>
                <Tabs defaultValue="records">
                  <TabsList>
                    <TabsTrigger value="records">Problems ({analysis.records.length})</TabsTrigger>
                    <TabsTrigger value="skipped">Skipped rows ({analysis.skipped.length})</TabsTrigger>
                  </TabsList>
                  <TabsContent value="records">
                    <div className="mb-2 flex flex-wrap gap-1.5">
                      {(["all", "flagged", "duplicates", "existing"] as const).map((v) => <Button key={v} size="sm" variant={view === v ? "default" : "secondary"} onClick={() => setView(v)}>{v === "all" ? "All" : v === "flagged" ? "Flagged" : v === "duplicates" ? "Merged / possible duplicates" : "Already in catalog"}</Button>)}
                    </div>
                    {shownRecords.length === 0 ? <EmptyState title="Nothing in this view" /> : (
                      <div className="max-h-[480px] overflow-auto rounded-md border scroll-thin">
                        <table className="w-full text-xs">
                          <thead className="sticky top-0 bg-surface-2 text-left text-muted-foreground"><tr><th className="px-2 py-1.5">Problem</th><th className="px-2 py-1.5">Topic</th><th className="px-2 py-1.5">Difficulty</th><th className="px-2 py-1.5">Links</th><th className="px-2 py-1.5">Notes</th></tr></thead>
                          <tbody>
                            {shownRecords.slice(0, 400).map((r) => (
                              <tr key={r.sources.map((s) => `${s.sheet}:${s.row}`).join("|")} className="border-t align-top">
                                <td className="px-2 py-1.5">
                                  <div className="font-medium">{r.title}</div>
                                  {r.lc_title && r.lc_title !== r.title ? <div className="text-muted-foreground">LC: {r.lc_title}</div> : null}
                                  {r.gfg_title && r.gfg_title !== r.title ? <div className="text-muted-foreground">GfG: {r.gfg_title}</div> : null}
                                  <div className="text-[10px] text-muted-foreground">{r.sources.map((s) => `${s.sheet} r${s.row}`).join(", ")}</div>
                                </td>
                                <td className="px-2 py-1.5">{TOPIC_NAME[r.topic_id ?? overrides[r.topic_raw] ?? fallback]}{!r.topic_id ? <span className="text-warning"> *</span> : null}</td>
                                <td className="px-2 py-1.5"><DifficultyBadge d={r.difficulty} /></td>
                                <td className="px-2 py-1.5 whitespace-nowrap">{r.leetcode_url ? <Badge tone="info">LC</Badge> : null} {r.gfg_url ? <Badge tone="success">GfG</Badge> : null}{!r.leetcode_url && !r.gfg_url ? <span className="text-muted-foreground">search link</span> : null}</td>
                                <td className="px-2 py-1.5">
                                  {r.status === "existing" ? <Badge tone="neutral">{r.existingReason ?? "already imported"} — skipped</Badge> : null}
                                  {r.sources.length > 1 ? <Badge tone="accent">{r.sources.length} rows merged</Badge> : null}
                                  {r.possibleDuplicateOf ? <div className="text-warning">Similar to “{r.possibleDuplicateOf}” (kept separate)</div> : null}
                                  {r.flags.map((f) => <div key={f} className="text-muted-foreground">{f}</div>)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </TabsContent>
                  <TabsContent value="skipped">
                    {analysis.skipped.length === 0 ? <p className="text-xs text-muted-foreground">No rows skipped.</p> : (
                      <ul className="max-h-[400px] divide-y overflow-auto rounded-md border text-xs scroll-thin">
                        {analysis.skipped.map((s) => <li key={`${s.sheet}:${s.row}`} className="px-3 py-1.5"><span className="font-medium">{s.sheet} row {s.row}</span> — {s.reason}{s.preview ? <span className="text-muted-foreground"> · {s.preview}</span> : null}</li>)}
                      </ul>
                    )}
                  </TabsContent>
                </Tabs>
                <div className="mt-4 flex items-center justify-end gap-2">
                  <span className="text-xs text-muted-foreground">Imported problems are private to your account and tagged “from workbook”.</span>
                  <Button disabled={!newCount || committing} onClick={commit}>{committing ? "Importing…" : `Import ${newCount} problems`}</Button>
                </div>
              </Section>
            </>
          ) : <EmptyState title="Select at least one sheet to preview" />}
        </div>
      )}
    </div>
  );
}
