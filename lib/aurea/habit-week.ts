import { addDays, habitOccursOn, parseDateKey } from "./date";
import type { Habit } from "./types";

/**
 * How one day looks in a habit's week strip on the Today page.
 * - done: checked off
 * - missed: scheduled, in the past or today, not checked off
 * - early: scheduled but before the habit existed (neutral, can still be filled in)
 * - off: not a scheduled day for this habit
 * - upcoming: after today (can't be checked yet)
 */
export type HabitDayState = "done" | "missed" | "early" | "off" | "upcoming";

export type HabitWeekDay = {
  date: string;
  state: HabitDayState;
  /** True when the day can be toggled from the strip. */
  toggleable: boolean;
};

export type HabitWeekRow = {
  days: HabitWeekDay[];
  done: number;
  /** Days a week to aim for (see habitWeeklyGoal). */
  goal: number;
  /** Scheduled days so far this week (done + missed). */
  scheduled: number;
};

/** The 7 date keys of the week containing `anchor`. */
export function weekDates(anchor: string, weekStartsMonday: boolean) {
  const day = parseDateKey(anchor).getDay();
  const offset = weekStartsMonday ? (day + 6) % 7 : day;
  const start = addDays(anchor, -offset);
  return Array.from({ length: 7 }, (_, index) => addDays(start, index));
}

/** Days per week the routine repeats on. */
export function habitDaysPerWeek(habit: Habit) {
  if (habit.weekdays?.length) return new Set(habit.weekdays).size;
  if (habit.frequency === "weekdays") return 5;
  if (habit.frequency === "weekly" || habit.frequency === "custom") return 1;
  return 7;
}

/** The weekly goal: what the routine sets, else one per repeat day; always 1 to 7. */
export function habitWeeklyGoal(habit: Habit) {
  const goal = habit.weeklyGoal ?? habitDaysPerWeek(habit);
  return Math.min(7, Math.max(1, Math.round(goal)));
}

function createdKey(habit: Habit) {
  return habit.createdAt ? habit.createdAt.slice(0, 10) : undefined;
}

export function habitWeekRow(habit: Habit, completions: string[], dates: string[], today: string): HabitWeekRow {
  const completed = new Set(completions);
  const created = createdKey(habit);
  let done = 0;
  let scheduled = 0;
  const days = dates.map((date): HabitWeekDay => {
    if (date > today) return { date, state: "upcoming", toggleable: false };
    if (completed.has(date)) {
      done += 1;
      scheduled += 1;
      return { date, state: "done", toggleable: true };
    }
    if (!habitOccursOn(habit, date)) return { date, state: "off", toggleable: false };
    if (created && date < created) return { date, state: "early", toggleable: true };
    scheduled += 1;
    return { date, state: "missed", toggleable: true };
  });
  return { days, done, scheduled, goal: habitWeeklyGoal(habit) };
}

/**
 * Streak counted over scheduled days only: days the habit isn't scheduled
 * don't break it, and an unchecked today doesn't break it yet. Days filled in
 * later count too, including ones from before the routine was added to Aurea.
 */
export function habitScheduledStreak(habit: Habit, completions: string[], today: string) {
  if (!completions.length) return 0;
  const completed = new Set(completions);
  const earliest = completions.reduce((min, date) => (date < min ? date : min));
  let cursor = today;
  if (!completed.has(cursor)) cursor = addDays(cursor, -1);
  let streak = 0;
  while (cursor >= earliest) {
    if (completed.has(cursor)) streak += 1;
    else if (habitOccursOn({ ...habit, active: true }, cursor)) break;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

/** Habits worth a row this week: active and scheduled (or checked) on at least one of its days. */
export function habitsForWeek(habits: Habit[], completions: Record<string, string[]>, dates: string[]) {
  return habits.filter((habit) => dates.some((date) => habitOccursOn(habit, date) || (completions[habit.id] ?? []).includes(date)));
}

const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** How a routine's repeat days read: "Every day", "Weekdays", "Weekends" or "Mon, Wed, Fri". */
export function repeatSummary(days: number[], weekStartsMonday = true) {
  const set = new Set(days);
  if (set.size === 0) return "No days";
  if (set.size === 7) return "Every day";
  if (set.size === 5 && [1, 2, 3, 4, 5].every((day) => set.has(day))) return "Weekdays";
  if (set.size === 2 && set.has(0) && set.has(6)) return "Weekends";
  const order = weekStartsMonday ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6];
  return order.filter((day) => set.has(day)).map((day) => DAY_SHORT[day]).join(", ");
}
