import { addDays, parseDateKey } from "./date";
import type { Chore, HomeRoom, HomeState } from "./types";

/** Cleaning chores by room. A chore is due `everyDays` after it was last done. */

export const DEFAULT_ROOMS: HomeRoom[] = [
  { id: "room-kitchen", name: "Kitchen", color: "#E9D7AE" },
  { id: "room-bathroom", name: "Bathroom", color: "#CADBE6" },
  { id: "room-bedroom", name: "Bedroom", color: "#D9CFEA" },
  { id: "room-living", name: "Living room", color: "#CFE0CC" },
];

export const ROOM_COLORS = ["#E9D7AE", "#CADBE6", "#D9CFEA", "#CFE0CC", "#EFCFC4", "#E8D3DF", "#D8D3C8", "#F3E2B8"];

export function emptyHome(): HomeState {
  return { rooms: DEFAULT_ROOMS.map((room) => ({ ...room })), chores: [], history: [] };
}

export function normalizeHome(input: Partial<HomeState> | undefined): HomeState {
  if (!input || typeof input !== "object") return emptyHome();
  const rooms = Array.isArray(input.rooms) ? input.rooms.filter((room) => room && room.id && room.name) : emptyHome().rooms;
  const chores = Array.isArray(input.chores) ? input.chores.filter((chore) => chore && chore.id).map((chore) => ({
    ...chore,
    everyDays: Math.max(1, Math.round(Number(chore.everyDays) || 7)),
    showOnToday: chore.showOnToday !== false,
  })) : [];
  return { rooms, chores, history: Array.isArray(input.history) ? input.history : [] };
}

const daysBetween = (from: string, to: string) => Math.round((parseDateKey(to).getTime() - parseDateKey(from).getTime()) / 86_400_000);
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** The day a chore is next due. Never done: the day it was added. */
export function choreDueDate(chore: Chore) {
  return chore.lastDone ? addDays(chore.lastDone, chore.everyDays) : chore.createdAt.slice(0, 10);
}

export type FreshnessTone = "fresh" | "soon" | "stale";

export type ChoreStatus = {
  due: string;
  /** Days until due: 0 today, negative when overdue. */
  daysLeft: number;
  /** True when due today or overdue. */
  isDue: boolean;
  overdue: boolean;
  doneToday: boolean;
  /** 1 right after it's done, 0 once it's due. */
  freshness: number;
  tone: FreshnessTone;
  /** "Done yesterday", "Due tomorrow", "In 12 days", "Overdue 2 days"… */
  label: string;
};

export function choreStatus(chore: Chore, today: string): ChoreStatus {
  const due = choreDueDate(chore);
  const daysLeft = daysBetween(today, due);
  const freshness = Math.min(1, Math.max(0, daysLeft / chore.everyDays));
  const tone: FreshnessTone = freshness >= 0.5 ? "fresh" : freshness >= 0.2 ? "soon" : "stale";
  const doneToday = chore.lastDone === today;
  const label = daysLeft < 0 ? `Overdue ${plural(-daysLeft, "day")}`
    : doneToday ? "Done today"
    : daysLeft === 0 ? "Due today"
    : chore.lastDone === addDays(today, -1) ? "Done yesterday"
    : daysLeft === 1 ? "Due tomorrow"
    : `In ${plural(daysLeft, "day")}`;
  return { due, daysLeft, isDue: daysLeft <= 0, overdue: daysLeft < 0, doneToday, freshness, tone, label };
}

/** Ticks a chore done today, or undoes today's tick. */
export function toggleChoreDone(home: HomeState, choreId: string, today: string): HomeState {
  const chore = home.chores.find((item) => item.id === choreId);
  if (!chore) return home;
  if (chore.lastDone === today) {
    const tick = [...home.history].reverse().find((log) => log.choreId === choreId && log.date === today);
    return {
      ...home,
      chores: home.chores.map((item) => item.id === choreId ? { ...item, lastDone: tick ? tick.previous : item.lastDone } : item),
      history: home.history.filter((log) => log !== tick),
    };
  }
  return {
    ...home,
    chores: home.chores.map((item) => item.id === choreId ? { ...item, lastDone: today } : item),
    history: [...home.history, { choreId, date: today, ...(chore.lastDone ? { previous: chore.lastDone } : {}) }],
  };
}

/** "3 chores due · 1 overdue", "Nothing due", … */
export function homeSummary(home: HomeState, today: string) {
  const statuses = home.chores.map((chore) => choreStatus(chore, today));
  const due = statuses.filter((status) => status.isDue).length;
  const overdue = statuses.filter((status) => status.overdue).length;
  if (!home.chores.length) return "No chores yet";
  if (!due) return "Nothing due · everything's fresh";
  return `${plural(due, "chore")} due${overdue ? ` · ${overdue} overdue` : ""}`;
}

/** For Today: chores set to show there that are due or overdue (most overdue first), then ones ticked today. */
export function choresForToday(home: HomeState, today: string) {
  return home.chores
    .filter((chore) => chore.showOnToday)
    .map((chore) => ({ chore, status: choreStatus(chore, today) }))
    .filter(({ status }) => status.isDue || status.doneToday)
    .sort((a, b) => Number(a.status.doneToday) - Number(b.status.doneToday) || a.status.daysLeft - b.status.daysLeft || a.chore.name.localeCompare(b.chore.name));
}

/** "today", "tomorrow", "this Saturday, Dec 12", "Mon, Jan 4". */
export function dueDayLabel(due: string, today: string) {
  const days = daysBetween(today, due);
  if (days <= 0) return days === 0 ? "today" : "already";
  if (days === 1) return "tomorrow";
  const date = parseDateKey(due);
  const weekday = date.toLocaleDateString(undefined, { weekday: "long" });
  const monthDay = date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return days < 7 ? `this ${weekday}, ${monthDay}` : `${weekday}, ${monthDay}`;
}

/** Repeat choices in the chore sheet, stored as a number of days. */
export function repeatLabel(everyDays: number) {
  if (everyDays === 1) return "Every day";
  if (everyDays === 7) return "Weekly";
  if (everyDays === 14) return "Every 2 weeks";
  if (everyDays === 30) return "Monthly";
  return `Every ${everyDays} days`;
}
