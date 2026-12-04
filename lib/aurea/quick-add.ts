import { addDays, parseDateKey } from "./date";
import type { Category, Project, Recurrence } from "./types";

export type QuickAddResult = {
  title: string;
  dueDate?: string;
  scheduledTime?: string;
  durationMinutes?: number;
  categoryId?: string;
  projectId?: string;
  recurrence?: Recurrence;
  recurrenceDays?: number[];
  /** Character ranges of the text that were understood, for highlighting. */
  tokens: { start: number; end: number; kind: "date" | "time" | "category" | "project" | "repeat" }[];
};

type Context = { today: string; categories: Pick<Category, "id" | "name">[]; projects: Pick<Project, "id" | "name">[]; weekStartsMonday?: boolean };

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const DAY_RE = "(?:sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:rs|rsday)?|fri(?:day)?|sat(?:urday)?)";
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH_RE = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const TIME_RE = "(?:noon|midnight|\\d{1,2}(?::\\d{2})?\\s?(?:am|pm)|\\d{1,2}:\\d{2})";

const dayIndex = (word: string) => DAYS.findIndex((day) => day.startsWith(word.toLowerCase().slice(0, 3)));
const pad = (value: number) => String(value).padStart(2, "0");

function toMinutes(text: string): number | null {
  const value = text.toLowerCase().replace(/\s+/g, "");
  if (value === "noon") return 12 * 60;
  if (value === "midnight") return 0;
  const match = value.match(/^(\d{1,2})(?::(\d{2}))?(am|pm)?$/);
  if (!match) return null;
  let hours = Number(match[1]);
  const minutes = Number(match[2] ?? 0);
  if (match[3]) {
    if (hours < 1 || hours > 12) return null;
    if (match[3] === "pm" && hours !== 12) hours += 12;
    if (match[3] === "am" && hours === 12) hours = 0;
  } else if (!match[2]) return null;
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

const clock = (minutes: number) => `${pad(Math.floor(minutes / 60) % 24)}:${pad(minutes % 60)}`;

/** The coming `weekday` (today counts); with `nextWeek`, that day in the week after this one. */
export function nextWeekday(today: string, weekday: number, nextWeek = false, weekStartsMonday = false) {
  const current = parseDateKey(today).getDay();
  if (!nextWeek) return addDays(today, (weekday - current + 7) % 7);
  const startDay = weekStartsMonday ? 1 : 0;
  const nextWeekStart = addDays(today, 7 - ((current - startDay + 7) % 7));
  return addDays(nextWeekStart, (weekday - startDay + 7) % 7);
}

/** Longest category/project name that the text continues with after the # or @. */
function matchName<T extends { id: string; name: string }>(items: T[], rest: string) {
  const lower = rest.toLowerCase();
  return [...items].sort((a, b) => b.name.length - a.name.length).find((item) => {
    const name = item.name.toLowerCase();
    return lower.startsWith(name) && !/[\p{L}\p{N}]/u.test(lower.charAt(name.length));
  });
}

/**
 * Reads a quick-add line such as "Call dentist tomorrow 3pm #Errands every 6 months"
 * into a task's fields. Anything not understood stays in the title.
 */
export function parseQuickAdd(text: string, context: Context): QuickAddResult {
  const result: QuickAddResult = { title: text, tokens: [] };
  const taken: [number, number][] = [];
  const free = (start: number, end: number) => taken.every(([a, b]) => end <= a || start >= b);
  const take = (start: number, end: number, kind: QuickAddResult["tokens"][number]["kind"]) => { taken.push([start, end]); result.tokens.push({ start, end, kind }); };
  const find = (pattern: string, flags = "gi") => [...text.matchAll(new RegExp(pattern, flags))].filter((match) => free(match.index!, match.index! + match[0].length));

  // #Category and @Project (names may have spaces).
  for (const [symbol, list, kind] of [["#", context.categories, "category"], ["@", context.projects, "project"]] as const) {
    for (let index = text.indexOf(symbol); index !== -1; index = text.indexOf(symbol, index + 1)) {
      if (index > 0 && !/\s/.test(text[index - 1])) continue;
      const item = matchName(list as { id: string; name: string }[], text.slice(index + 1));
      if (!item || !free(index, index + 1 + item.name.length)) continue;
      if (kind === "category" && !result.categoryId) result.categoryId = item.id;
      if (kind === "project" && !result.projectId) result.projectId = item.id;
      take(index, index + 1 + item.name.length, kind);
    }
  }

  // Repeats.
  const repeatRules: [string, (match: RegExpMatchArray) => void][] = [
    ["\\b(?:every ?day|daily)\\b", () => { result.recurrence = "daily"; }],
    ["\\b(?:every )?weekdays?\\b", () => { result.recurrence = "weekdays"; }],
    ["\\b(?:every )?weekends?\\b", () => { result.recurrence = "weekends"; }],
    [`\\bevery (${DAY_RE}(?:(?:,\\s*|\\s+and\\s+|\\s*&\\s*)${DAY_RE})*)\\b`, (match) => { result.recurrence = "weekly"; result.recurrenceDays = [...new Set(match[1].split(/,|\band\b|&/).map((word) => dayIndex(word.trim())).filter((day) => day >= 0))].sort(); }],
    ["\\b(?:every week|weekly)\\b", () => { result.recurrence = "weekly"; }],
    ["\\b(?:every month|monthly)\\b", () => { result.recurrence = "monthly"; }],
    ["\\b(?:every year|yearly|annually)\\b", () => { result.recurrence = "yearly"; }],
  ];
  for (const [pattern, apply] of repeatRules) {
    if (result.recurrence) break;
    const match = find(pattern)[0];
    if (match) { apply(match); take(match.index!, match.index! + match[0].length, "repeat"); }
  }

  // Time ranges ("9am-10:30am", "from 3pm to 4pm"), then single times ("at 3pm", "15:00").
  // The start may be a bare hour ("8-8:30am", "3-4pm"); it then takes the end's am/pm.
  const range = find(`\\b(?:from\\s+)?(${TIME_RE}|\\d{1,2})\\s*(?:-|–|to)\\s*(${TIME_RE})\\b`)[0];
  if (range) {
    let start = toMinutes(range[1]);
    const end = toMinutes(range[2]);
    // "3-4pm": borrow the meridiem from the end time.
    if (start == null && end != null && /^\d{1,2}$/.test(range[1].trim())) {
      const meridiem = range[2].toLowerCase().match(/am|pm/)?.[0];
      start = meridiem ? toMinutes(`${range[1].trim()}${meridiem}`) : toMinutes(`${range[1].trim()}:00`);
      // "11-1pm" means 11am to 1pm.
      if (start != null && start >= end && start - 12 * 60 >= 0) start -= 12 * 60;
    }
    if (start != null && end != null && end > start) {
      result.scheduledTime = clock(start);
      result.durationMinutes = end - start;
      take(range.index!, range.index! + range[0].length, "time");
    }
  }
  if (!result.scheduledTime) {
    const single = find(`\\b(?:at\\s+)?(${TIME_RE})(?![\\w:])`)[0];
    const minutes = single ? toMinutes(single[1]) : null;
    if (single && minutes != null) { result.scheduledTime = clock(minutes); take(single.index!, single.index! + single[0].length, "time"); }
  }
  const duration = find("\\bfor\\s+(\\d+(?:\\.\\d+)?)\\s*(h|hrs?|hours?|m|mins?|minutes?)\\b")[0];
  if (duration) {
    const amount = Number(duration[1]);
    result.durationMinutes = Math.round(/^h/i.test(duration[2]) ? amount * 60 : amount);
    take(duration.index!, duration.index! + duration[0].length, "time");
  }

  // Dates.
  const { today } = context;
  const dateRules: [string, (match: RegExpMatchArray) => string | undefined][] = [
    ["\\b(?:today|tonight)\\b", () => today],
    ["\\b(?:tomorrow|tmrw?|tmr)\\b", () => addDays(today, 1)],
    ["\\bnext week\\b", () => nextWeekday(today, context.weekStartsMonday ? 1 : 0, true, context.weekStartsMonday)],
    ["\\bin (\\d{1,3}) days?\\b", (match) => addDays(today, Number(match[1]))],
    ["\\bin (\\d{1,2}) weeks?\\b", (match) => addDays(today, Number(match[1]) * 7)],
    [`\\b(?:(next|this|on)\\s+)?(${DAY_RE})\\b`, (match) => nextWeekday(today, dayIndex(match[2]), match[1]?.toLowerCase() === "next", context.weekStartsMonday)],
    [`\\b(${MONTH_RE})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, (match) => onDate(today, MONTHS.indexOf(match[1].slice(0, 3).toLowerCase()), Number(match[2]))],
    [`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTH_RE})\\b`, (match) => onDate(today, MONTHS.indexOf(match[2].slice(0, 3).toLowerCase()), Number(match[1]))],
    ["\\b(\\d{1,2})/(\\d{1,2})\\b", (match) => onDate(today, Number(match[1]) - 1, Number(match[2]))],
  ];
  // Weekdays named inside a repeat ("every monday") are not dates.
  if (result.recurrence !== "weekly" || !result.recurrenceDays?.length) {
    for (const [pattern, resolve] of dateRules) {
      const match = find(pattern)[0];
      const date = match ? resolve(match) : undefined;
      if (match && date) { result.dueDate = date; take(match.index!, match.index! + match[0].length, "date"); break; }
    }
  }

  // The title is what's left, tidied.
  let title = "";
  let cursor = 0;
  for (const [start, end] of [...taken].sort((a, b) => a[0] - b[0])) { title += text.slice(cursor, start); cursor = Math.max(cursor, end); }
  title += text.slice(cursor);
  result.title = title.replace(/\s+(?:on|at|by|for|from)\s*$/i, "").replace(/\s{2,}/g, " ").trim();
  result.tokens.sort((a, b) => a.start - b.start);
  return result;
}

/** The next time this month/day comes round (this year, or next year if it has passed). */
function onDate(today: string, month: number, day: number) {
  if (month < 0 || month > 11 || day < 1 || day > 31) return undefined;
  const year = Number(today.slice(0, 4));
  const pick = (y: number) => { const date = new Date(y, month, day, 12); return date.getMonth() === month ? `${y}-${pad(month + 1)}-${pad(day)}` : undefined; };
  const thisYear = pick(year);
  return thisYear && thisYear >= today ? thisYear : pick(year + 1);
}
