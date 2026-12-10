"use client";

import { useEffect, useMemo, useState } from "react";
import { addDays, formatShortDate, parseDateKey } from "@/lib/aurea/date";
import { habitScheduledStreak, habitsForWeek, habitWeekRow, weekDates, type HabitWeekDay } from "@/lib/aurea/habit-week";
import type { Habit } from "@/lib/aurea/types";
import { useAurea } from "./aurea-provider";

const SHORT_DAYS = ["S", "M", "T", "W", "T", "F", "S"];

function weekLabel(dates: string[]) {
  const first = parseDateKey(dates[0]);
  const last = parseDateKey(dates[6]);
  const month = (date: Date) => new Intl.DateTimeFormat(undefined, { month: "short" }).format(date);
  return first.getMonth() === last.getMonth()
    ? `${month(first)} ${first.getDate()} – ${last.getDate()}`
    : `${month(first)} ${first.getDate()} – ${month(last)} ${last.getDate()}`;
}

function dayLabel(habit: Habit, day: HabitWeekDay) {
  const when = `${new Intl.DateTimeFormat(undefined, { weekday: "long" }).format(parseDateKey(day.date))}, ${formatShortDate(day.date)}`;
  const status = day.state === "done" ? "done" : day.state === "upcoming" ? "not yet" : day.state === "off" ? "not scheduled" : "not done";
  return `${habit.name}, ${when}: ${status}`;
}

type Props = {
  selectedDate: string;
  todayKey: string;
  doneCount: number;
  dayCount: number;
  onOpenHabit: (habit: Habit) => void;
  onAddHabit: () => void;
};

/** Today page Habits panel: one row per routine with a tappable week of days. */
export function HabitWeekPanel({ selectedDate, todayKey, doneCount, dayCount, onOpenHabit, onAddHabit }: Props) {
  const { state, toggleHabit, toggleHabitSubtask } = useAurea();
  const [weekOffset, setWeekOffset] = useState(0);
  const [closedHabitIds, setClosedHabitIds] = useState<string[]>([]);

  useEffect(() => { setWeekOffset(0); }, [selectedDate]);

  const dates = useMemo(() => weekDates(addDays(selectedDate, weekOffset * 7), state.settings.weekStartsMonday), [selectedDate, weekOffset, state.settings.weekStartsMonday]);
  const habits = useMemo(() => habitsForWeek(state.habits, state.habitCompletions, dates), [state.habits, state.habitCompletions, dates]);
  const latestWeek = dates[6] >= todayKey || dates[6] >= selectedDate;

  return <div className="panel habit-panel">
    <div className="panel-heading">
      <div><h2>Habits</h2><span className="count-pill">{doneCount} of {dayCount}</span></div>
      <button className="text-button" onClick={onAddHabit}>＋ Add routine</button>
    </div>
    <div className="habit-week">
      <div className="habit-week-nav">
        <button type="button" className="habit-week-arrow" aria-label="Previous week" onClick={() => setWeekOffset((value) => value - 1)}>‹</button>
        <span>{weekLabel(dates)}</span>
        <button type="button" className="habit-week-arrow" aria-label="Next week" disabled={latestWeek} onClick={() => setWeekOffset((value) => value + 1)}>›</button>
      </div>
      {habits.length === 0 ? <p className="empty-state compact">No routines this week.</p> : <>
        <div className="habit-week-head" aria-hidden="true">
          <span className="habit-week-hint">Tap a day to fill it in</span>
          <div className="habit-week-days">{dates.map((date) => <span key={date} className={date === selectedDate ? "selected" : ""}>{SHORT_DAYS[parseDateKey(date).getDay()]}</span>)}</div>
          <span />
        </div>
        {habits.map((habit) => {
          const completions = state.habitCompletions[habit.id] ?? [];
          const row = habitWeekRow(habit, completions, dates, todayKey);
          const streak = habitScheduledStreak(habit, completions, todayKey);
          const subtasks = habit.subtasks ?? [];
          const showSteps = subtasks.length > 0 && row.days.some((day) => day.date === selectedDate && day.state !== "off");
          const stepsOpen = showSteps && !closedHabitIds.includes(habit.id);
          const subtaskDone = new Set(state.habitSubtaskCompletions[habit.id]?.[selectedDate] ?? []);
          return <article className="habit-week-row" key={habit.id} style={{ "--habit-color": habit.color ?? "#C9B7F1" } as React.CSSProperties}>
            <div className="habit-week-name">
              <button type="button" className="habit-week-title" onClick={() => onOpenHabit(habit)}>{habit.name}</button>
              <span className="habit-week-meta">
                {streak > 0 ? `${streak}-day streak` : "No streak yet"}
                {showSteps && <button type="button" className="habit-steps-toggle" aria-expanded={stepsOpen} onClick={() => setClosedHabitIds((ids) => ids.includes(habit.id) ? ids.filter((id) => id !== habit.id) : [...ids, habit.id])}>· {subtaskDone.size} of {subtasks.length} steps</button>}
              </span>
            </div>
            <div className="habit-week-days">
              {row.days.map((day) => <button
                key={day.date}
                type="button"
                className={`habit-day ${day.state}${day.date === selectedDate ? " selected" : ""}`}
                disabled={!day.toggleable}
                aria-pressed={day.toggleable ? day.state === "done" : undefined}
                aria-label={dayLabel(habit, day)}
                title={dayLabel(habit, day)}
                onClick={() => toggleHabit(habit.id, day.date)}
              ><span>{day.state === "off" ? "" : parseDateKey(day.date).getDate()}</span></button>)}
            </div>
            <span className={`habit-week-count${row.done >= row.goal ? " met" : ""}`} aria-label={`${row.done} of ${row.goal} days done this week${row.done >= row.goal ? ", goal met" : ""}`} title={`Goal: ${row.goal} ${row.goal === 1 ? "day" : "days"} a week`}>{row.done}/{row.goal}</span>
            {stepsOpen && <div className="habit-subtasks">{subtasks.map((subtask) => { const done = subtaskDone.has(subtask.id); return <button key={subtask.id} className={done ? "habit-subtask done" : "habit-subtask"} onClick={() => toggleHabitSubtask(habit.id, subtask.id, selectedDate)}><span>{done ? "✓" : ""}</span><small>{subtask.title}</small></button>; })}</div>}
          </article>;
        })}
      </>}
    </div>
  </div>;
}
