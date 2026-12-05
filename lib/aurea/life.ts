import { addDays, parseDateKey } from "./date";
import type { AureaState, CheckIn, ImportantDate, LifeArea, LifeGoal, LifeState, ShelfItem } from "./types";

export const MOODS = ["Low", "Meh", "Okay", "Good", "Great"] as const;
export const ENERGY = ["Low", "Steady", "High"] as const;
export const WATER_GLASSES = 8;
/** Plum, light to dark, for mood 1–5. */
export const MOOD_COLORS = ["#ece6f3", "#d9d1e6", "#c4b7dc", "#a998cf", "#8b78bd"];

export const AREAS: { id: LifeArea; label: string }[] = [
  { id: "health", label: "Health" }, { id: "career", label: "Career" }, { id: "growth", label: "Growth" },
  { id: "home", label: "Home" }, { id: "relationships", label: "Relationships" }, { id: "money", label: "Money" }, { id: "fun", label: "Fun" },
];
export const areaLabel = (area: LifeArea) => AREAS.find((item) => item.id === area)?.label ?? area;

export const SHELF_KINDS: { id: ShelfItem["kind"]; label: string; unit?: string }[] = [
  { id: "book", label: "Book", unit: "pages" }, { id: "course", label: "Course", unit: "modules" },
  { id: "watch", label: "Watch" }, { id: "listen", label: "Listen" },
];

export function emptyLife(): LifeState {
  return { years: {}, goals: [], checkins: {}, vitamins: [], workouts: [], lowDayIdeas: ["Call a friend", "Shower + clean sheets", "10 min outside", "Tea, no phone"], shelf: [], dates: [], bucket: [], months: {} };
}

export function normalizeLife(input: Partial<LifeState> | undefined): LifeState {
  const base = emptyLife();
  if (!input || typeof input !== "object") return base;
  const list = <T,>(value: T[] | undefined) => Array.isArray(value) ? value : [];
  const record = <T,>(value: Record<string, T> | undefined) => value && typeof value === "object" && !Array.isArray(value) ? value : {};
  return {
    years: record(input.years), goals: list(input.goals), checkins: record(input.checkins), vitamins: list(input.vitamins),
    workouts: list(input.workouts), lowDayIdeas: Array.isArray(input.lowDayIdeas) ? input.lowDayIdeas : base.lowDayIdeas,
    shelf: list(input.shelf), dates: list(input.dates), bucket: list(input.bucket), months: record(input.months),
  };
}

export const sleepLabel = (minutes?: number) => minutes == null ? "" : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}`;

/** "Good · 7 h 20 · 5 of 8 water · 8,412 steps" */
export function checkInSummary(checkIn?: CheckIn) {
  if (!checkIn) return "";
  return [
    checkIn.mood ? MOODS[checkIn.mood - 1] : null,
    checkIn.sleepMinutes != null ? sleepLabel(checkIn.sleepMinutes) : null,
    checkIn.water != null ? `${checkIn.water} of ${WATER_GLASSES} water` : null,
    checkIn.steps != null ? `${checkIn.steps.toLocaleString()} steps` : null,
  ].filter(Boolean).join(" · ");
}

export const hasCheckIn = (checkIn?: CheckIn) => Boolean(checkIn && (checkIn.mood || checkIn.sleepMinutes != null || checkIn.water || checkIn.steps || checkIn.line));

/** Averages over the days that have a value, for the `days` days ending at `today`. */
export function checkInAverages(life: LifeState, today: string, days = 30) {
  const entries = Array.from({ length: days }, (_, index) => life.checkins[addDays(today, -index)]).filter(Boolean) as CheckIn[];
  const avg = (values: (number | undefined)[]) => { const nums = values.filter((value): value is number => typeof value === "number"); return nums.length ? nums.reduce((sum, value) => sum + value, 0) / nums.length : null; };
  return {
    count: entries.filter(hasCheckIn).length,
    mood: avg(entries.map((entry) => entry.mood)),
    sleep: avg(entries.map((entry) => entry.sleepMinutes)),
    steps: avg(entries.map((entry) => entry.steps)),
    water: avg(entries.map((entry) => entry.water)),
  };
}

/** Period start days, newest first. */
export function periodStarts(life: LifeState) {
  return Object.entries(life.checkins).filter(([, entry]) => entry.periodStarted).map(([date]) => date).sort().reverse();
}

/** Cycle day today and an estimate of the next start, from the average gap between logged starts (28 days by default). */
export function cycleInfo(life: LifeState, today: string) {
  const starts = periodStarts(life).filter((date) => date <= today);
  if (!starts.length) return null;
  const gaps = starts.slice(0, 6).map((date, index, all) => index + 1 < all.length ? Math.round((parseDateKey(date).getTime() - parseDateKey(all[index + 1]).getTime()) / 86_400_000) : null).filter((gap): gap is number => gap != null && gap >= 15 && gap <= 60);
  const length = gaps.length ? Math.round(gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length) : 28;
  const day = Math.round((parseDateKey(today).getTime() - parseDateKey(starts[0]).getTime()) / 86_400_000) + 1;
  return { day, length, next: addDays(starts[0], length) };
}

/** 0–100 for a goal: from its project's tasks, its routine's check-offs this year, the reading goal, or set by hand. */
export function goalProgress(goal: LifeGoal, state: AureaState, life: LifeState, today: string): number {
  const link = goal.link;
  if (link?.kind === "project" && link.id) {
    const tasks = state.tasks.filter((task) => task.projectId === link.id);
    return tasks.length ? Math.round((tasks.filter((task) => task.status === "completed").length / tasks.length) * 100) : 0;
  }
  if (link?.kind === "habit" && link.id) {
    const habit = state.habits.find((item) => item.id === link.id);
    if (!habit) return 0;
    const start = `${goal.year}-01-01`;
    const end = today < `${goal.year}-12-31` ? today : `${goal.year}-12-31`;
    if (end < start) return 0;
    const done = new Set(state.habitCompletions[habit.id] ?? []);
    let scheduled = 0, kept = 0;
    for (let date = start; date <= end; date = addDays(date, 1)) {
      const weekday = parseDateKey(date).getDay();
      if (habit.weekdays?.length && !habit.weekdays.includes(weekday)) continue;
      if (habit.createdAt && date < habit.createdAt.slice(0, 10)) continue;
      scheduled += 1;
      if (done.has(date)) kept += 1;
    }
    return scheduled ? Math.round((kept / scheduled) * 100) : 0;
  }
  if (link?.kind === "reading") {
    const goalCount = life.years[String(goal.year)]?.readingGoal ?? 12;
    const read = life.shelf.filter((item) => item.kind === "book" && item.status === "done" && item.finishedOn?.startsWith(String(goal.year))).length;
    return Math.min(100, Math.round((read / Math.max(1, goalCount)) * 100));
  }
  return Math.max(0, Math.min(100, Math.round(goal.progress ?? 0)));
}

export function shelfProgress(item: ShelfItem) {
  if (item.status === "done") return 100;
  return item.total ? Math.min(100, Math.round(((item.current ?? 0) / item.total) * 100)) : 0;
}

/** The next time an important date comes round, on or after `today`, and how many days away. */
export function nextOccurrence(date: Pick<ImportantDate, "month" | "day">, today: string) {
  const year = Number(today.slice(0, 4));
  const pad = (value: number) => String(value).padStart(2, "0");
  const make = (y: number) => {
    // 29 Feb falls on 28 Feb in other years.
    const day = date.month === 2 && date.day === 29 && new Date(y, 1, 29).getMonth() !== 1 ? 28 : date.day;
    return `${y}-${pad(date.month)}-${pad(day)}`;
  };
  const key = make(year) >= today ? make(year) : make(year + 1);
  return { date: key, inDays: Math.round((parseDateKey(key).getTime() - parseDateKey(today).getTime()) / 86_400_000) };
}

/** Minutes asleep between a bed time and a wake time, crossing midnight when needed. */
export function sleepFromTimes(bedTime?: string, wakeTime?: string): number | undefined {
  const toMinutes = (value?: string) => {
    const match = value?.match(/^(\d{1,2}):(\d{2})$/);
    return match ? Number(match[1]) * 60 + Number(match[2]) : null;
  };
  const bed = toMinutes(bedTime);
  const wake = toMinutes(wakeTime);
  if (bed == null || wake == null) return undefined;
  const minutes = (wake - bed + 24 * 60) % (24 * 60);
  return minutes === 0 ? undefined : minutes;
}

/** Hours slept typed by hand: "7", "7.5", "7:30", "7h30", "7 h 30", "7h", "45m". Returns minutes. */
export function parseSleep(text: string): number | undefined {
  const value = text.trim().toLowerCase().replace(/hours?|hrs?/g, "h").replace(/mins?|minutes?/g, "m").replace(/\s+/g, "");
  if (!value) return undefined;
  let match: RegExpMatchArray | null;
  let minutes: number | undefined;
  if ((match = value.match(/^(\d{1,2})[:h](\d{1,2})m?$/))) minutes = Number(match[1]) * 60 + Number(match[2]);
  else if ((match = value.match(/^(\d{1,2}(?:[.,]\d+)?)h?$/))) minutes = Math.round(Number(match[1].replace(",", ".")) * 60);
  else if ((match = value.match(/^(\d{1,3})m$/))) minutes = Number(match[1]);
  if (minutes == null || !Number.isFinite(minutes) || minutes > 24 * 60) return undefined;
  return minutes;
}
