"use client";
import type { DataState } from "./store";
import { ALL_ITEMS, TRACK_BY_ID } from "@/content";
import { TOPIC_NAME } from "./constants";
import { todayStr } from "./logic/dates";

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Full JSON backup of everything the user owns. */
export function exportJson(s: DataState) {
  const data = {
    exported_at: new Date().toISOString(),
    app: "Get Interview Ready",
    profile: s.profile,
    imported_problems: s.problems.filter((p) => p.owner_id),
    progress: Object.values(s.progress),
    notes: Object.values(s.notes),
    revisions: s.revisions,
    bookmarks: s.bookmarks,
    weak_topics: s.weakTopics,
    plan: s.plan,
    plan_weeks: s.planWeeks,
    plan_tasks: s.tasks,
    daily_activity: s.activity,
    mock_interviews: s.mocks,
    item_progress: Object.values(s.itemProgress),
  };
  download(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), `get-interview-ready-backup-${todayStr()}.json`);
}

/** Excel workbook with one sheet per area, built in the browser. */
export async function exportExcel(s: DataState) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Get Interview Ready";

  const ps = wb.addWorksheet("DSA Problems");
  ps.columns = [
    { header: "Problem", key: "title", width: 40 }, { header: "Topic", key: "topic", width: 26 }, { header: "Subtopic", key: "subtopic", width: 22 },
    { header: "Difficulty", key: "difficulty", width: 10 }, { header: "Priority", key: "priority", width: 11 }, { header: "Source", key: "source", width: 14 },
    { header: "Status", key: "status", width: 12 }, { header: "Attempts", key: "attempts", width: 9 }, { header: "Time (min)", key: "time", width: 10 },
    { header: "Time complexity", key: "tc", width: 16 }, { header: "Space complexity", key: "sc", width: 16 }, { header: "Date solved", key: "solved", width: 12 },
    { header: "LeetCode URL", key: "lc", width: 50 }, { header: "GfG URL", key: "gfg", width: 50 }, { header: "Dataset", key: "dataset", width: 12 }, { header: "Lists", key: "lists", width: 16 },
  ];
  for (const p of s.problems) {
    const pr = s.progress[p.id];
    ps.addRow({
      title: p.title, topic: TOPIC_NAME[p.topic_id] ?? p.topic_id, subtopic: p.subtopic, difficulty: p.difficulty, priority: p.priority, source: p.source,
      status: pr?.status ?? "not_started", attempts: pr?.attempts ?? 0, time: pr?.time_taken_minutes ?? "", tc: pr?.time_complexity ?? "", sc: pr?.space_complexity ?? "",
      solved: pr?.solved_at?.slice(0, 10) ?? "", lc: p.leetcode_url ?? "", gfg: p.gfg_url ?? "", dataset: p.dataset, lists: (p.lists ?? []).join(", "),
    });
  }

  const ds = wb.addWorksheet("Design Topics");
  ds.columns = [
    { header: "Track", key: "track", width: 22 }, { header: "Topic", key: "title", width: 46 }, { header: "Type", key: "kind", width: 14 }, { header: "Level", key: "level", width: 12 },
    { header: "Status", key: "status", width: 14 }, { header: "Confidence", key: "conf", width: 10 }, { header: "Time (min)", key: "time", width: 10 }, { header: "Attempts", key: "att", width: 9 },
    { header: "Completed", key: "done", width: 12 },
  ];
  for (const i of ALL_ITEMS) {
    const p = s.itemProgress[i.id];
    ds.addRow({ track: TRACK_BY_ID.get(i.trackId)?.name, title: i.title, kind: i.kind, level: i.level, status: p?.status ?? "not_started", conf: p?.confidence ?? "", time: p?.time_spent_minutes ?? 0, att: p?.attempts ?? 0, done: p?.completed_at?.slice(0, 10) ?? "" });
  }

  const rv = wb.addWorksheet("Revisions");
  rv.columns = [{ header: "Target", key: "t", width: 46 }, { header: "#", key: "n", width: 5 }, { header: "Kind", key: "k", width: 10 }, { header: "Due", key: "d", width: 12 }, { header: "Outcome", key: "o", width: 10 }];
  for (const r of s.revisions) {
    const title = r.problem_id ? s.problems.find((p) => p.id === r.problem_id)?.title : ALL_ITEMS.find((i) => i.id === r.item_id)?.title;
    rv.addRow({ t: title ?? "", n: r.revision_number, k: r.kind, d: r.due_date, o: r.outcome });
  }

  const mk = wb.addWorksheet("Mock Interviews");
  mk.columns = [{ header: "Date", key: "d", width: 12 }, { header: "Type", key: "m", width: 6 }, { header: "Company", key: "c", width: 18 }, { header: "Problem", key: "p", width: 36 }, { header: "Difficulty", key: "df", width: 10 }, { header: "Minutes", key: "t", width: 8 }, { header: "Result", key: "r", width: 12 }, { header: "Feedback", key: "f", width: 50 }, { header: "Improve", key: "i", width: 50 }];
  for (const m of s.mocks) mk.addRow({ d: m.interview_date, m: m.mode, c: m.company, p: m.problem_name, df: m.difficulty, t: m.time_taken_minutes ?? "", r: m.result, f: m.feedback, i: m.areas_to_improve });

  const ac = wb.addWorksheet("Daily Activity");
  ac.columns = [{ header: "Date", key: "d", width: 12 }, { header: "Solved", key: "s", width: 8 }, { header: "Attempted", key: "a", width: 10 }, { header: "Revisions", key: "r", width: 10 }, { header: "DSA min", key: "m", width: 9 }, { header: "Design items", key: "i", width: 12 }, { header: "Design min", key: "dm", width: 10 }, { header: "Log", key: "l", width: 60 }];
  for (const a of s.activity) ac.addRow({ d: a.activity_date, s: a.problems_solved, a: a.problems_attempted, r: a.revisions_done, m: a.minutes_studied, i: a.items_completed, dm: a.design_minutes, l: a.log });

  for (const ws of wb.worksheets) {
    ws.getRow(1).font = { bold: true };
    ws.views = [{ state: "frozen", ySplit: 1 }];
  }
  const buf = await wb.xlsx.writeBuffer();
  download(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `get-interview-ready-${todayStr()}.xlsx`);
}
