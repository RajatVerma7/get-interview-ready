# Get Interview Ready

A personal preparation platform for Google SDE2 / Meta E4 / Amazon SDE2 backend interviews. It runs a **90-day DSA plan** alongside **LLD, HLD, System Design, Distributed Systems, Backend Fundamentals and Design Patterns** tracks. Every number on screen comes from your own saved progress.

Built with Next.js 16 (App Router, TypeScript), Tailwind CSS 4, shadcn-style components on Radix, Lucide, Recharts, Zustand, React Hook Form + Zod, and Supabase (Postgres + Auth + Row Level Security).

---

## Features

### DSA
- **Dashboard.** Shows today's plan, study time, streak and revisions due. It also shows the next problem, the next design topic, and preparation health (ahead / on track / falling behind). Health compares completed planned work with the schedule as originally planned. Charts cover daily, weekly, topic-wise and difficulty progress.
- **90-Day Roadmap.** Covers 12 weeks in 3 months. Each problem is scheduled into its week and spread over 6 study days; day 7 is for revision. You can mark a week complete. "Reschedule unfinished" moves only dates: the week, the original date and your progress are kept.
- **Problem Bank.** 279 shared problems: all 142 questions from the [GfG Google SDE sheet](https://www.geeksforgeeks.org/dsa/google-sde-sheet-interview-questions-and-answers/) with their verified GfG links (tagged *Google sheet*), plus a starter set of well-known LeetCode problems, plus anything you import.
  - Global search plus filters: topic, difficulty, platform, priority, status, revision due, list (Google sheet / workbook / starter), bookmarked.
  - Sorting by name, difficulty, status and priority.
  - Per-problem actions: Open LeetCode, Open GfG, Attempted, Solved, Mastered, Notes, Schedule revision, Bookmark.
- **Problem journal.** Initial approach, brute force, optimized approach, key observation, mistakes, edge cases and learnings, all in Markdown. Also personal notes, a Java solution editor, time taken and complexities. Everything autosaves.
- **Topic Sheets (10).** Each has a description, objectives, related concepts, revision notes, its problems, stats, difficulty mix and a weak-topic flag.
- **Revision Center.** Spaced repetition at +1 / +7 / +21 days after solving. You can mark revisions passed or failed, reschedule them or skip them. A failed revision schedules a revisit tomorrow, pushes the later revisions back and flags "needs practice". The center also holds the weak-topic list.
- **Import Workbook.** See below.

### Design tracks
- **LLD** (OOP → advanced Java → 18 interview problems), **HLD** (fundamentals, databases, Redis, messaging, reliability, specialised building blocks), **System Design** (31 problems), **Distributed Systems**, **Backend Fundamentals** (with debugging scenarios), **Design Patterns** (19 GoF patterns with Java, UML and trade-offs).
- Every item tracks six statuses (Not Started → Learning → Practising → Completed → Needs Revision → Mastered), plus start and completion dates, time spent (with a timer), attempts, confidence 1–5, notes, a solution editor and bookmarks.
- Design items use spaced repetition at **+1 / +7 / +21 / +45 days**.
- **System design problems** are a guided 21-step workspace. You write each step yourself, and the reference notes for that step unlock only after you've answered. Includes a drag-and-drop architecture canvas.
- **LLD problems** have a workspace with requirements revealed progressively, a class-diagram canvas and a Java editor. The reference solution stays hidden until you choose to reveal it.
- The **Redis Practice Lab** (`https://livecohortbypradeep.com/hld-notes/system-design/Week3-4/redis_practice_lab`) has an Open Resource button on the HLD track, the Redis lesson and Learning Resources, and its own progress tracking.
- The **Design Roadmap** is a second 12-week plan that runs alongside the DSA roadmap, with the same rescheduling behaviour.

### Practice & review
- **Mock interviews.** Log any mock, or run a **timed LLD/HLD session**: random problem, 45/60-minute countdown, requirements revealed one at a time, notes and a diagram canvas, then a review checklist and self-evaluation. Includes trends and statistics.
- **Analytics**, with a page per track. DSA covers solved per day, weekly and monthly progress, topic completion, success rate by difficulty, LeetCode vs GfG, average time, revision success rate and current/longest streak.
- **Study Log.** A daily Markdown log with automatic counters.
- **Settings.** Daily target, start and interview dates, language (Java default), theme (dark default), starter-set toggle, export to Excel/JSON, and reset with confirmation.
- **⌘K search** across pages, problems and every design topic.

### What it deliberately does not do
- It does not sync LeetCode or GfG submissions. Tracking is manual and reliable.
- It does not invent problem URLs. LeetCode links are canonical `https://leetcode.com/problems/<slug>/`. GfG links for the Google SDE sheet questions are the article URLs taken from that sheet. Where a verified URL is unknown (GfG links for starter problems that aren't on the sheet), the app uses a title search link and shows it dashed and labelled "(search)".

### The GfG Google SDE sheet
`src/data/gfg-google-sheet.ts` lists every question on the sheet with its GfG URL. When a question is the same problem as one already in the catalog (e.g. *Kadane's Algorithm* = *Maximum Subarray*, *Stickler Thief* = *House Robber*, *Prerequisite Tasks* = *Course Schedule*), the GfG link and GfG title are attached to that problem instead of creating a duplicate. That gives 53 linked problems and 89 new ones. Questions the sheet lists twice are merged. Every sheet problem carries `lists = {'gfg-google-sde'}` and stays visible even if you hide the starter set. When you import your own workbook, rows that are already on the sheet are recognised and not duplicated.

---

## 1. Prerequisites

- Node.js 20.9+ (22 recommended)
- A Supabase project (the free tier is fine): https://supabase.com

## 2. Install

```bash
npm install
cp .env.example .env.local
```

Fill in `.env.local` from **Supabase → Project Settings → API**:

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL, e.g. `https://abcd.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key (or the legacy **anon** key in `NEXT_PUBLIC_SUPABASE_ANON_KEY`) |

Never put the service-role key in this app; it isn't needed.

## 3. Database migrations

Apply the SQL files in `supabase/migrations/` **in order**:

1. `20261218000001_schema.sql`: tables, constraints, indexes, triggers, RLS policies, RPC functions
2. `20261218000002_catalog_seed.sql`: the 10 topic sheets, the GfG Google SDE sheet questions and the starter problem set
3. `20261218000003_design_catalog.sql`: the design-track catalog (tracks, modules, items)

You can apply them in either of two ways:

- **Supabase SQL editor:** paste each file and run it, or
- **Supabase CLI:** `supabase link --project-ref <ref>` then `supabase db push`

## 4. Auth settings

In **Authentication → URL Configuration**:

- Site URL: `http://localhost:3000` (and your production URL later)
- Redirect URLs: add `http://localhost:3000/auth/callback` and `https://<your-domain>/auth/callback`

Email confirmation can stay on: you'll get a confirmation email, the link lands on `/auth/callback`, and then you're signed in. For a purely personal deployment you can turn it off under **Authentication → Providers → Email**.

## 5. Run

```bash
npm run dev      # http://localhost:3000
npm run build && npm start
npm test         # unit tests (spaced repetition, plan/health, import)
npm run lint
npm run typecheck
```

---

## Importing your DSA workbook

Open **Import Workbook** in the sidebar and choose your `.xlsx` (or `.csv`).

1. **Sheets & columns.** Every sheet with a header row is detected. Columns are matched automatically: problem name, LeetCode/GfG titles, topic, subtopic/pattern, difficulty, priority, LeetCode URL, GfG URL, any link, platform and week. You can fix any mapping, and hyperlinks on title cells are picked up too.
2. **Topic mapping.** Topic values that don't match one of the 10 sheets are listed so you can map them. Nothing is dropped.
3. **Preview** (nothing is saved yet):
   - Rows that are the same problem are merged: same LeetCode slug, same GfG slug, or the same normalised title, across all sheets. Merged problems keep both platform-specific titles.
   - Similar but not identical titles are flagged as possible duplicates and left separate.
   - Problems already in your imported bank are skipped and shown as "already imported".
   - Every skipped row is listed with its reason (empty row, repeated header, no name or link).
4. **Import.** Problems are stored as **your own** (`owner_id = you`, `dataset = 'workbook'`), are added to your plan automatically, and show a report of imported, already-imported, merged and skipped rows.

After importing, you can hide the built-in starter set in **Settings → Show starter dataset**. Progress on hidden problems is kept.

> The starter set (190 well-known problems) is extra built-in practice. It is labelled `starter` everywhere and is not your curated sheet. Hiding it in Settings never hides problems that are on the GfG Google sheet.

---

## Data model

The problem catalog is separate from per-user progress. The design-track catalog shares the same progress, revision, plan and bookmark infrastructure.

| Table | Purpose |
|---|---|
| `users` | Profile and preferences (1:1 with `auth.users`, created by trigger) |
| `topics` | The 10 topic sheets (catalog) |
| `problems` | DSA catalog: `owner_id IS NULL` is the shared catalog (`dataset` = `gfg_google` or `starter`, `lists` marks sheet membership); otherwise problems you imported |
| `user_problem_progress` | Status, attempts, time, complexities, needs-practice, dates |
| `problem_notes` | Journal fields, personal notes, solution code |
| `tracks`, `learning_modules`, `learning_items` | Design-track catalog (LLD, HLD, SD, DS, Backend, Patterns) |
| `user_item_progress` | Six-state status, confidence, time, attempts, notes, solution, workspace JSON (step answers + diagram) |
| `problem_revisions` | Spaced-repetition rows for **either** a problem or a design item (check constraint) |
| `bookmarks` | Bookmarks for problems or items |
| `weak_topics` | Topics you've flagged |
| `study_plans`, `study_plan_weeks`, `study_plan_tasks` | One active plan; tasks for both the DSA and design tracks, with `original_date` and `scheduled_date` |
| `daily_activity` | Per-day counters, minutes and study-log Markdown (updated atomically via `bump_activity()`) |
| `mock_interviews` | DSA/LLD/HLD mocks, including timed-session notes, diagram, checklist and self-score |

### Security
- RLS is enabled on **every** table.
- Users can read and write only their own rows (`user_id = auth.uid()`).
- Progress, notes, revisions, bookmarks and tasks can point only at problems the user can see (shared or their own). Plan weeks and tasks can point only at the user's own plan.
- The catalog tables are read-only for clients; they're written by migrations.
- Imported problems are private to the importer.
- `reset_my_progress()` runs as the caller (security invoker), so it can only delete the caller's rows.

---

## Editing the curriculum

Design content lives in `src/content/*.ts` (lessons, patterns, LLD and SD problems, exercises). The shared problem catalog lives in `src/data/starter-problems.ts` and `src/data/gfg-google-sheet.ts`. After changing them, regenerate the seed SQL and apply it again. The seed files use upserts, so this is safe:

```bash
npm run db:generate   # rewrites migrations 0002 and 0003 from the TS sources
```

Item IDs are stable keys referenced by progress rows; don't rename existing IDs.

---

## Deployment (Vercel)

1. Push the repo to GitHub and import it in Vercel.
2. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` as environment variables.
3. Add `https://<your-domain>/auth/callback` to the Supabase redirect URLs and set the Site URL.
4. Deploy.

---

## Project structure

```
src/
  app/
    (app)/            authenticated pages (dashboard, roadmap, problems, topics, tracks, learn, revisions, mocks, analytics, …)
    login/ setup/     sign-in and "connect Supabase" screens
    auth/callback/    email-confirmation code exchange
  components/
    ui/               shadcn-style primitives (Radix)
    app/              app components (sidebar, tables, charts, editors, diagram canvas, item workspaces)
  content/            design-track curriculum (LLD, HLD, SD, DS, Backend, Patterns)
  data/               starter DSA problem set
  lib/
    logic/            pure, unit-tested logic: dates, revisions, plan & health, analytics, import, normalisation
    store.ts          Zustand store: all reads and writes go through Supabase with RLS
    supabase/         browser/server clients and env
  proxy.ts            session refresh + auth redirect (Next 16 "proxy", formerly middleware)
supabase/migrations/  schema + generated seeds
scripts/              seed generators
tests/                Vitest unit tests
```

## Testing notes

- `npm test` runs the unit tests: revision scheduling (1/7/21 and 1/7/21/45), no duplicate schedules, failure revisits, plan generation and rescheduling that preserves week and original date, health classification, streaks, column detection, duplicate merging, existing-row skipping, and search-link fallback.
- The schema and RLS were exercised on PostgreSQL 16 with two users: each user sees only their own progress, cannot write rows for the other user, and cannot attach rows to the other user's imported problems.
- The UI flows were exercised end to end in Chrome against the real schema: sign-up, plan creation, marking solved, journal persistence after reload, revisions, the SD and LLD workspaces, workbook import, sign-out, and a second user's isolation.

## External resources

The HLD track links to the Dhruv Tech Bytes HLD roadmap (`https://dhruvtechbytes.com/roadmaps/hld`), its course page and its simulators as optional cross-references. The lesson content in this app is original; their notes and recordings are only linked, not copied.
