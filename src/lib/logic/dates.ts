import { addDays as dfAddDays, differenceInCalendarDays, format, parseISO } from "date-fns";

/** All "dates" in the app are local calendar days in yyyy-MM-dd form. */
export type DateStr = string;

export function toDateStr(d: Date): DateStr {
  return format(d, "yyyy-MM-dd");
}

export function todayStr(now: Date = new Date()): DateStr {
  return toDateStr(now);
}

export function parseDate(s: DateStr): Date {
  return parseISO(s);
}

export function addDays(s: DateStr, n: number): DateStr {
  return toDateStr(dfAddDays(parseISO(s), n));
}

/** b - a in whole days. */
export function daysBetween(a: DateStr, b: DateStr): number {
  return differenceInCalendarDays(parseISO(b), parseISO(a));
}

/** Local date of an ISO timestamp (e.g. solved_at). */
export function dateOfTimestamp(ts: string | null | undefined): DateStr | null {
  return ts ? toDateStr(new Date(ts)) : null;
}

export function formatDate(s: DateStr | null | undefined, pattern = "d MMM yyyy"): string {
  return s ? format(parseISO(s), pattern) : "—";
}

export function relativeDay(s: DateStr, today: DateStr = todayStr()): string {
  const d = daysBetween(today, s);
  if (d === 0) return "Today";
  if (d === 1) return "Tomorrow";
  if (d === -1) return "Yesterday";
  if (d < 0) return `${-d} days overdue`;
  if (d < 7) return format(parseISO(s), "EEEE");
  return format(parseISO(s), "d MMM");
}

export function dateRange(from: DateStr, to: DateStr): DateStr[] {
  const out: DateStr[] = [];
  for (let d = from; daysBetween(d, to) >= 0; d = addDays(d, 1)) out.push(d);
  return out;
}
