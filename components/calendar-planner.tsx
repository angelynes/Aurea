"use client";

import Link from "next/link";
import { ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import { addDays, dateKey, getMonthGrid, habitOccursOn, minutesFromTime, parseDateKey, resolvedTimeZone, sameMonth, taskIsCompletedOn, taskOccursOn, zonedNow } from "@/lib/aurea/date";
import { parseIcs } from "@/lib/aurea/ics";
import type { ExternalCalendarEvent, Habit, PlannedMeal, Task } from "@/lib/aurea/types";
import { mealSlots, mealTitle } from "@/lib/aurea/kitchen";
import { MealModal } from "./kitchen-modals";
import { nextOccurrence, normalizeLife } from "@/lib/aurea/life";
import { useAurea } from "./aurea-provider";
import { TaskModal } from "./task-modal";
import { HabitModal } from "./habit-modal";
import { AureaLogo } from "@/components/aurea-logo";

function isoParts(value: string, timeZoneSetting: string) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: resolvedTimeZone(timeZoneSetting), year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(value));
  const pick = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "00";
  return { date: `${pick("year")}-${pick("month")}-${pick("day")}`, time: `${pick("hour")}:${pick("minute")}` };
}

function clockLabel(minutes: number) {
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

const GOOGLE_COLOR = "#cfd9e8";
const APPLE_COLOR = "#d6cbe6";
const FALLBACK_COLOR = "#b29ce4";

type ScheduleEntry = {
  key: string;
  /** Important dates open the Life page. */
  lifeDate?: boolean;
  title: string;
  /** Minutes after midnight; null for all-day calendar events. */
  start: number | null;
  color: string;
  legend: string;
  done: boolean;
  task?: Task;
  habit?: Habit;
  event?: ExternalCalendarEvent;
  meal?: PlannedMeal;
};

export function CalendarPlanner() {
  const { state, hydrated, toggleTask, importExternalEvents, googleCalendarConnected, connectGoogleCalendar, syncGoogleCalendar } = useAurea();
  const [view, setView] = useState<"month" | "week">("month");
  const [month, setMonth] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(dateKey());
  const [taskModal, setTaskModal] = useState<{ open: boolean; task?: Task | null }>({ open: false });
  const [habitModal, setHabitModal] = useState<{ open: boolean; habit?: Habit | null }>({ open: false });
  const [mealModal, setMealModal] = useState<{ open: boolean; meal?: PlannedMeal | null }>({ open: false });
  const [importMessage, setImportMessage] = useState("");
  const [syncing, setSyncing] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const didInitZone = useRef(false);

  useEffect(() => {
    if (!hydrated || didInitZone.current) return;
    didInitZone.current = true;
    const todayKey = zonedNow(state.settings.timeZone).dateKey;
    setSelectedDate(todayKey);
    setMonth(parseDateKey(todayKey));
  }, [hydrated, state.settings.timeZone]);

  const categoriesById = useMemo(() => new Map(state.categories.map((category) => [category.id, category])), [state.categories]);
  const projectsById = useMemo(() => new Map(state.projects.map((project) => [project.id, project])), [state.projects]);

  // Calendar events grouped by the day they start on, in the planner's time zone.
  const eventsByDay = useMemo(() => {
    const map = new Map<string, { event: ExternalCalendarEvent; start: number | null }[]>();
    for (const event of state.externalEvents) {
      const parts = isoParts(event.start, state.settings.timeZone);
      const day = event.isAllDay ? event.start.slice(0, 10) : parts.date;
      const list = map.get(day) ?? [];
      list.push({ event, start: event.isAllDay ? null : minutesFromTime(parts.time) ?? 0 });
      map.set(day, list);
    }
    return map;
  }, [state.externalEvents, state.settings.timeZone]);

  const days = useMemo(() => {
    if (view === "week") {
      const selected = parseDateKey(selectedDate);
      const offset = state.settings.weekStartsMonday ? (selected.getDay() + 6) % 7 : selected.getDay();
      const start = addDays(selectedDate, -offset);
      return Array.from({ length: 7 }, (_, index) => parseDateKey(addDays(start, index)));
    }
    const grid = getMonthGrid(month, state.settings.weekStartsMonday);
    // Drop a trailing week that belongs entirely to the next month.
    return grid.slice(35).some((day) => sameMonth(day, month)) ? grid : grid.slice(0, 35);
  }, [view, month, selectedDate, state.settings.weekStartsMonday]);

  if (!hydrated) return <div className="loading-screen"><span className="brand-mark"><AureaLogo size={36} />Aurea</span><p>Opening your calendar…</p></div>;

  const todayKey = zonedNow(state.settings.timeZone).dateKey;

  /** Only timed things go on the calendar: scheduled tasks, scheduled routines and calendar events. */
  function scheduleFor(key: string): ScheduleEntry[] {
    const entries: ScheduleEntry[] = [];
    for (const { event, start } of eventsByDay.get(key) ?? []) {
      const google = event.source === "google";
      entries.push({ key: `event-${event.id}`, title: event.title, start, color: google ? GOOGLE_COLOR : APPLE_COLOR, legend: google ? "Google Calendar" : "Apple Calendar", done: false, event });
    }
    for (const task of state.tasks) {
      if (!task.scheduledTime || !taskOccursOn(task, key)) continue;
      const category = task.categoryId ? categoriesById.get(task.categoryId) : undefined;
      const project = task.projectId ? projectsById.get(task.projectId) : undefined;
      entries.push({ key: `task-${task.id}`, title: task.title, start: minutesFromTime(task.scheduledTime) ?? 0, color: category?.color ?? project?.color ?? FALLBACK_COLOR, legend: category?.name ?? project?.name ?? "Tasks", done: taskIsCompletedOn(task, key), task });
    }
    for (const habit of state.habits) {
      if (!habit.scheduledTime || !habitOccursOn(habit, key)) continue;
      entries.push({ key: `habit-${habit.id}`, title: habit.name, start: minutesFromTime(habit.scheduledTime) ?? 0, color: habit.color ?? "#c9b7f1", legend: "Routines", done: (state.habitCompletions[habit.id] ?? []).includes(key), habit });
    }
    for (const meal of state.kitchen?.meals ?? []) {
      if (meal.date !== key || !meal.time) continue;
      const slot = mealSlots(state.kitchen).find((item) => item.id === meal.slot)?.label ?? "Meal";
      entries.push({ key: `meal-${meal.id}`, title: `${slot} · ${mealTitle(meal, state.kitchen?.recipes ?? [])}`, start: minutesFromTime(meal.time) ?? 0, color: "#f1dcd6", legend: "Meals", done: false, meal });
    }
    for (const item of normalizeLife(state.life).dates) {
      if (nextOccurrence(item, key).inDays !== 0) continue;
      entries.push({ key: `date-${item.id}`, title: item.title, start: null, color: "#e8c9d9", legend: "Important dates", done: false, lifeDate: true });
    }
    return entries.sort((a, b) => (a.start ?? -1) - (b.start ?? -1) || a.title.localeCompare(b.title));
  }

  const schedules = new Map(days.map((day) => [dateKey(day), scheduleFor(dateKey(day))]));
  const legend = new Map<string, string>();
  schedules.forEach((entries) => entries.forEach((entry) => { if (!legend.has(entry.legend)) legend.set(entry.legend, entry.color); }));

  const selectedSchedule = schedules.get(selectedDate) ?? scheduleFor(selectedDate);
  const dueTasks = state.tasks.filter((task) => !task.scheduledTime && taskOccursOn(task, selectedDate));

  function selectDate(key: string) {
    setSelectedDate(key);
    setMonth(parseDateKey(key));
  }

  function step(direction: -1 | 1) {
    if (view === "week") { selectDate(addDays(selectedDate, direction * 7)); return; }
    const next = new Date(month.getFullYear(), month.getMonth() + direction, 1);
    setMonth(next);
    setSelectedDate(dateKey(next));
  }

  function openEntry(entry: ScheduleEntry) {
    if (entry.task) setTaskModal({ open: true, task: entry.task });
    else if (entry.habit) setHabitModal({ open: true, habit: entry.habit });
    else if (entry.meal) setMealModal({ open: true, meal: entry.meal });
    else if (entry.lifeDate) window.location.assign("/life?tab=dates");
  }

  async function importIcsFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const events = parseIcs(await file.text());
    importExternalEvents(events);
    setImportMessage(events.length ? `Imported ${events.length} Apple/.ics calendar event${events.length === 1 ? "" : "s"}.` : "No supported events were found in that file.");
    event.target.value = "";
  }

  async function googleAction() {
    setSyncing(true);
    const result = googleCalendarConnected ? await syncGoogleCalendar() : await connectGoogleCalendar();
    setSyncing(false);
    setImportMessage(result.message);
  }

  const weekdayLabels = state.settings.weekStartsMonday ? ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"] : ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  const heading = (view === "week" ? parseDateKey(selectedDate) : month).toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const visibleLimit = view === "week" ? Infinity : 2;

  return (
    <>
      <header className="page-header cal-header">
        <div><p className="mobile-brand"><AureaLogo size={24} />Aurea</p><span className="eyebrow">CALENDAR</span><h1>{heading}</h1></div>
        <div className="header-actions cal-header-actions">
          <div className="cal-segment" role="group" aria-label="Calendar view"><button className={view === "month" ? "active" : ""} onClick={() => setView("month")}>Month</button><button className={view === "week" ? "active" : ""} onClick={() => setView("week")}>Week</button></div>
          <div className="cal-segment cal-nav"><button aria-label={view === "week" ? "Previous week" : "Previous month"} onClick={() => step(-1)}>‹</button><button className="active" onClick={() => selectDate(todayKey)}>Today</button><button aria-label={view === "week" ? "Next week" : "Next month"} onClick={() => step(1)}>›</button></div>
          <button className="primary-button" onClick={() => setTaskModal({ open: true })}>＋ Add</button>
        </div>
      </header>

      {importMessage && <div className="notice-bar"><span>{importMessage}</span><button onClick={() => setImportMessage("")}>×</button></div>}

      <div className="cal-layout">
        <section className="cal-main">
          {view === "week" ? <div className="cal-week-list">{days.map((day) => {
            const key = dateKey(day);
            const entries = schedules.get(key) ?? [];
            return <button type="button" key={key} className={`cal-week-row ${key === selectedDate ? "selected" : ""} ${key === todayKey ? "today" : ""} ${key < todayKey ? "past" : ""}`} onClick={() => setSelectedDate(key)} aria-label={`${day.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}, ${entries.length} scheduled`}>
              <span className="cal-week-day"><small>{day.toLocaleDateString(undefined, { weekday: "short" }).toUpperCase()}</small><span className="cal-day-number">{day.getDate()}</span></span>
              <span className="cal-week-items">{entries.length === 0 ? <span className="cal-week-empty">Nothing scheduled</span> : entries.map((entry) => <span key={entry.key} className={`cal-week-item ${entry.done ? "done" : ""}`}><time>{entry.start == null ? "All day" : clockLabel(entry.start)}</time><i style={{ background: entry.color }} /><span>{entry.title}</span></span>)}</span>
            </button>;
          })}</div> : <>
          <div className="cal-weekdays">{weekdayLabels.map((day) => <span key={day}>{day}</span>)}</div>
          <div className="cal-grid">{days.map((day) => {
            const key = dateKey(day);
            const entries = schedules.get(key) ?? [];
            const shown = entries.slice(0, visibleLimit);
            const outside = view === "month" && !sameMonth(day, month);
            return <button key={key} className={`cal-day ${outside ? "outside" : ""} ${key === selectedDate ? "selected" : ""} ${key === todayKey ? "today" : ""}`} onClick={() => setSelectedDate(key)} aria-label={`${day.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}, ${entries.length} scheduled`}>
              <span className="cal-day-number">{day.getDate()}</span>
              {!outside && shown.map((entry) => <span className={`cal-item ${entry.done ? "done" : ""}`} key={entry.key}><i style={{ background: entry.color }} /><span>{entry.title}</span></span>)}
              {!outside && entries.length > shown.length && <small className="cal-more">+{entries.length - shown.length} more</small>}
            </button>;
          })}</div></>}
          {legend.size > 0 && <div className="cal-legend">{[...legend].map(([label, color]) => <span key={label}><i style={{ background: color }} />{label}</span>)}</div>}
        </section>

        <aside className="cal-side">
          <div><span className="eyebrow">SELECTED DAY</span><h2 className="cal-side-date">{parseDateKey(selectedDate).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}</h2></div>

          <div className="cal-side-section">
            <span className="eyebrow">SCHEDULE</span>
            {selectedSchedule.length === 0 ? <p className="cal-empty">Nothing scheduled.</p> : <ol className="cal-side-list">{selectedSchedule.map((entry) => <li key={entry.key} className={entry.done ? "done" : ""}><time>{entry.start == null ? "All day" : clockLabel(entry.start)}</time><button type="button" onClick={() => openEntry(entry)} disabled={!entry.task && !entry.habit && !entry.meal && !entry.lifeDate}>{entry.title}</button></li>)}</ol>}
          </div>

          <div className="cal-side-section">
            <span className="eyebrow">DUE THIS DAY · {dueTasks.length}</span>
            {dueTasks.length === 0 ? <p className="cal-empty">No to dos due.</p> : <ul className="cal-due-list">{dueTasks.map((task) => { const completed = taskIsCompletedOn(task, selectedDate); return <li key={task.id}><button className={`checkbox ${completed ? "checked" : ""}`} onClick={() => toggleTask(task.id, selectedDate)} aria-label={`${completed ? "Reopen" : "Complete"} ${task.title}`}>{completed ? "✓" : ""}</button><button type="button" className={completed ? "complete" : ""} onClick={() => setTaskModal({ open: true, task })}>{task.title}</button></li>; })}</ul>}
            <Link className="cal-open-today" href={`/today?date=${selectedDate}`}>Open in Today →</Link>
          </div>

          <div className="cal-side-section cal-connected">
            <span className="eyebrow">CONNECTED</span>
            <div><span>Google Calendar</span><button type="button" onClick={googleAction} disabled={syncing}>{syncing ? "Syncing…" : googleCalendarConnected ? "Sync now" : "Connect"}</button></div>
            <div><span>Apple Calendar (.ics)</span><button type="button" onClick={() => fileRef.current?.click()}>Import</button></div>
            <input ref={fileRef} hidden type="file" accept=".ics,text/calendar" onChange={importIcsFile} />
          </div>
        </aside>
      </div>

      <TaskModal open={taskModal.open} onClose={() => setTaskModal({ open: false })} task={taskModal.task} defaultDate={selectedDate} occurrenceDate={selectedDate} />
      <MealModal open={mealModal.open} onClose={() => setMealModal({ open: false })} meal={mealModal.meal} defaultDate={selectedDate} />
      <HabitModal open={habitModal.open} onClose={() => setHabitModal({ open: false })} habit={habitModal.habit} occurrenceDate={selectedDate} />
    </>
  );
}
