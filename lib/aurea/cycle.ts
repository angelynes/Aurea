import { addDays, parseDateKey } from "./date";
import type { CycleDay, CycleFlow, CycleState, LifeState } from "./types";

/** Period tracker logic. Everything is worked out from your own logs; nothing leaves the planner. */

export const FLOW_LABELS = ["None", "Spotting", "Light", "Medium", "Heavy"] as const;

/** Built-in symptoms, in the order they show. Your own come after these. */
export const SYMPTOMS = [
  { id: "cramps", label: "Cramps" },
  { id: "headache", label: "Headache" },
  { id: "bloating", label: "Bloating" },
  { id: "tired", label: "Tired" },
  { id: "moody", label: "Moody" },
  { id: "cravings", label: "Cravings" },
  { id: "acne", label: "Acne" },
  { id: "backpain", label: "Back pain" },
] as const;

/** Used until there are at least this many logged cycles. */
export const MIN_CYCLES_FOR_AVERAGE = 2;
export const DEFAULT_CYCLE = 28;
export const DEFAULT_PERIOD = 5;
/** How many recent cycles the averages use. */
const RECENT = 6;
/** Gaps outside this range are likely missed logs, so they're left out of the average. */
const MIN_GAP = 15;
const MAX_GAP = 60;

export function emptyCycle(): CycleState {
  return { days: {}, customSymptoms: [] };
}

export function normalizeCycle(input: Partial<CycleState> | undefined): CycleState {
  if (!input || typeof input !== "object") return emptyCycle();
  const days = input.days && typeof input.days === "object" && !Array.isArray(input.days) ? input.days : {};
  return { days, customSymptoms: Array.isArray(input.customSymptoms) ? input.customSymptoms.filter((item) => typeof item === "string") : [] };
}

export const daysBetween = (from: string, to: string) => Math.round((parseDateKey(to).getTime() - parseDateKey(from).getTime()) / 86_400_000);

/** Light, medium or heavy flow counts as a period day. Spotting is logged but doesn't start one. */
export function isPeriodDay(day?: CycleDay) {
  return Boolean(day && ((day.flow ?? 0) >= 2 || day.started));
}

export function hasSymptoms(day?: CycleDay) {
  return Boolean(day?.symptoms?.length);
}

/** Whether anything is logged on a day. */
export function hasCycleLog(day?: CycleDay) {
  return Boolean(day && ((day.flow ?? 0) > 0 || day.started || day.symptoms?.length || day.energy));
}

export type Period = { start: string; end: string; length: number };

/**
 * Periods, oldest first. A period starts on a day with flow and runs over the following
 * days with flow; one missed day in the middle doesn't split it. A day marked "Period
 * started" always begins a new one. Older check-ins with "Period started" ticked count too.
 */
export function periods(life: Pick<LifeState, "cycle" | "checkins">): Period[] {
  const days = normalizeCycle(life.cycle).days;
  const marked = new Set(Object.entries(days).filter(([, day]) => isPeriodDay(day)).map(([date]) => date));
  const starts = new Set(Object.entries(days).filter(([, day]) => day.started).map(([date]) => date));
  for (const [date, entry] of Object.entries(life.checkins ?? {})) {
    if (entry?.periodStarted && !(date in days)) { marked.add(date); starts.add(date); }
  }
  const sorted = [...marked].sort();
  const result: Period[] = [];
  for (const date of sorted) {
    const last = result[result.length - 1];
    if (last && !starts.has(date) && daysBetween(last.end, date) <= 2) {
      last.end = date;
      last.length = daysBetween(last.start, date) + 1;
    } else {
      result.push({ start: date, end: date, length: 1 });
    }
  }
  return result;
}

export type PastCycle = { start: string; length: number; periodLength: number };

export type CycleStats = {
  /** Start of the cycle you're in. */
  lastStart: string;
  /** 1 on the first day of your period. */
  cycleDay: number;
  avgCycle: number;
  avgPeriod: number;
  /** True while there are fewer than two cycles to average, so 28 / 5 days are used. */
  estimate: boolean;
  nextStart: string;
  /** Negative when the period is late. */
  daysUntilNext: number;
  ovulation: string;
  fertileStart: string;
  fertileEnd: string;
  /** Length of the period in this cycle, as logged so far (or the average if not logged). */
  currentPeriodLength: number;
  /** Finished cycles, newest first. */
  past: PastCycle[];
  /** Number of finished cycles. */
  cycleCount: number;
};

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** Today's cycle and predictions, or null before the first logged period. */
export function cycleStats(life: Pick<LifeState, "cycle" | "checkins">, today: string): CycleStats | null {
  const all = periods(life).filter((period) => period.start <= today);
  if (!all.length) return null;
  const current = all[all.length - 1];
  const past: PastCycle[] = all.slice(0, -1).map((period, index) => ({ start: period.start, length: daysBetween(period.start, all[index + 1].start), periodLength: period.length })).reverse();
  const usable = past.filter((cycle) => cycle.length >= MIN_GAP && cycle.length <= MAX_GAP).slice(0, RECENT);
  const estimate = usable.length < MIN_CYCLES_FOR_AVERAGE;
  const avgCycle = estimate ? DEFAULT_CYCLE : Math.round(mean(usable.map((cycle) => cycle.length)));
  const avgPeriod = estimate ? DEFAULT_PERIOD : Math.round(mean(usable.map((cycle) => cycle.periodLength)));
  const nextStart = addDays(current.start, avgCycle);
  const ovulation = addDays(nextStart, -14);
  return {
    lastStart: current.start,
    cycleDay: daysBetween(current.start, today) + 1,
    avgCycle,
    avgPeriod,
    estimate,
    nextStart,
    daysUntilNext: daysBetween(today, nextStart),
    ovulation,
    fertileStart: addDays(ovulation, -5),
    fertileEnd: addDays(ovulation, 1),
    currentPeriodLength: current.end >= addDays(today, -1) ? Math.max(current.length, avgPeriod) : current.length,
    past,
    cycleCount: past.length,
  };
}

export type CycleDayKind = "period" | "predicted" | "fertile" | null;

/**
 * How a calendar day reads: a logged period day, a predicted one (today onward, this
 * cycle and the next few), or in a fertile window (this cycle and the next few).
 */
export function cycleDayKind(life: Pick<LifeState, "cycle" | "checkins">, stats: CycleStats | null, date: string, today: string, loggedPeriodDays?: Set<string>): CycleDayKind {
  const logged = loggedPeriodDays ?? periodDaySet(life);
  if (logged.has(date)) return "period";
  if (!stats || date < stats.lastStart) return null;
  for (let index = 0; index < 6; index += 1) {
    const start = addDays(stats.nextStart, index * stats.avgCycle);
    if (date >= today && date >= start && date <= addDays(start, stats.avgPeriod - 1)) return "predicted";
    const ovulation = addDays(start, -14);
    if (date >= addDays(ovulation, -5) && date <= addDays(ovulation, 1)) return "fertile";
    if (start > date) break;
  }
  return null;
}

/** Every logged period day, including the days between logs that a period spans. */
export function periodDaySet(life: Pick<LifeState, "cycle" | "checkins">) {
  const set = new Set<string>();
  for (const period of periods(life)) for (let index = 0; index < period.length; index += 1) set.add(addDays(period.start, index));
  return set;
}

/** Sets or clears fields on one day's log; an empty log is removed. */
export function setCycleDay(cycle: CycleState, date: string, patch: Partial<CycleDay>): CycleState {
  const next: CycleDay = { ...(cycle.days[date] ?? {}), ...patch };
  (Object.keys(next) as (keyof CycleDay)[]).forEach((key) => {
    const value = next[key];
    if (value === undefined || value === false || (Array.isArray(value) && !value.length)) delete next[key];
  });
  const days = { ...cycle.days };
  if (Object.keys(next).length) days[date] = next; else delete days[date];
  return { ...cycle, days };
}

/** "Period started" on a day: marks it and gives it medium flow if none is logged. Pressing it again undoes it. */
export function togglePeriodStart(cycle: CycleState, date: string): CycleState {
  const day = cycle.days[date];
  if (day?.started) return setCycleDay(cycle, date, { started: undefined, flow: day.flow === 3 ? undefined : day.flow });
  return setCycleDay(cycle, date, { started: true, flow: ((day?.flow ?? 0) >= 2 ? day!.flow : 3) as CycleFlow });
}
