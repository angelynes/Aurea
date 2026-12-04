"use client";

import { useEffect, useMemo, useState } from "react";
import { addDays, formatShortDate, formatTime, parseDateKey, zonedNow } from "@/lib/aurea/date";
import { buildWeeklyReview, weekStart } from "@/lib/aurea/review";
import type { Task } from "@/lib/aurea/types";
import { AureaLogo } from "./aurea-logo";
import { useAurea } from "./aurea-provider";
import { TaskModal } from "./task-modal";

const weekdayShort = (date: string) => new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(parseDateKey(date));
const dayHeading = (date: string) => new Intl.DateTimeFormat(undefined, { weekday: "long", month: "short", day: "numeric" }).format(parseDateKey(date));

function listJoin(items: string[]) {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

export function WeeklyReview() {
  const { state, hydrated, updateTask, saveWeeklyReview } = useAurea();
  const today = zonedNow(state.settings.timeZone).dateKey;
  const currentStart = weekStart(today, state.settings.weekStartsMonday);
  // Weeks away from the current one, so the page follows the week-start setting once it loads.
  const [offset, setOffset] = useState(0);
  const start = addDays(currentStart, offset * 7);
  const [editing, setEditing] = useState<Task | null>(null);
  const [pickedDay, setPickedDay] = useState<string | null>(null);
  const review = useMemo(() => buildWeeklyReview(state, start, today), [state, start, today]);
  const notes = state.weeklyReviews?.[start];
  const [wins, setWins] = useState(notes?.wins ?? "");
  const [focus, setFocus] = useState(notes?.focus ?? "");

  // Load the notes when the week changes (or arrive from another device).
  useEffect(() => { setWins(notes?.wins ?? ""); setFocus(notes?.focus ?? ""); }, [start, notes?.wins, notes?.focus]);
  useEffect(() => { setPickedDay(null); }, [start]);

  if (!hydrated) return <div className="loading-screen"><span className="brand-mark"><AureaLogo size={36} />Aurea</span><p>Opening your week…</p></div>;

  const isCurrent = start === currentStart;
  const routineRate = review.routineScheduled ? Math.round((review.routineDone / review.routineScheduled) * 100) : null;
  const maxDone = Math.max(1, ...review.days.map((day) => day.doneCount));
  const title = isCurrent ? "This week" : start === addDays(currentStart, -7) ? "Last week" : start === addDays(currentStart, 7) ? "Next week" : `Week of ${formatShortDate(start)}`;
  // The day whose finished tasks are listed: the one tapped, else today if anything is done, else the best day.
  const todayInWeek = review.days.find((day) => day.date === today && day.doneCount > 0);
  const shownDay = review.days.find((day) => day.date === pickedDay) ?? todayInWeek ?? review.bestDay;

  type NextWeekRow = { date: string; task?: Task; first: boolean; repeating: number };
  const nextWeekRows = review.nextWeek.flatMap(({ date, tasks }): NextWeekRow[] => {
    const oneOff = tasks.filter((task) => task.recurrence === "none");
    const repeating = tasks.length - oneOff.length;
    if (oneOff.length) return oneOff.map((task, index) => ({ date, task, first: index === 0, repeating: 0 }));
    if (repeating) return [{ date, task: undefined, first: true, repeating }];
    return [];
  });
  const freeDays = review.nextWeek.filter(({ tasks }) => tasks.length === 0).map(({ date }) => weekdayShort(date));
  const dayLabel = (date: string) => `${weekdayShort(date)} ${parseDateKey(date).getDate()}`;

  return <>
    <header className="page-header wk-header">
      <div><p className="mobile-brand"><AureaLogo size={24} />Aurea</p><span className="eyebrow">WEEKLY REVIEW</span><h1>{title}</h1><p className="subtitle">{formatShortDate(review.start)} – {formatShortDate(review.end)}</p></div>
      <div className="header-actions">
        <div className="cal-segment cal-nav">
          <button onClick={() => setOffset(offset - 1)} aria-label="Previous week">‹</button>
          {!isCurrent && <button className="active" onClick={() => setOffset(0)}>This week</button>}
          <button onClick={() => setOffset(offset + 1)} aria-label="Next week">›</button>
        </div>
      </div>
    </header>

    <section className="wk-stats">
      <div><strong>{review.doneCount}</strong><span>{review.doneCount === 1 ? "task done" : "tasks done"}</span></div>
      <div><strong>{routineRate == null ? "—" : `${routineRate}%`}</strong><span>routines kept{review.routineScheduled ? ` · ${review.routineDone} of ${review.routineScheduled}` : ""}</span></div>
      <div><strong>{review.slipped.length}</strong><span>{review.slipped.length === 1 ? "task slipped" : "tasks slipped"}</span></div>
      <div><strong>{review.bestDay ? weekdayShort(review.bestDay.date) : "—"}</strong><span>{review.bestDay ? `best day · ${review.bestDay.doneCount} done` : "best day"}</span></div>
    </section>

    <div className="wk-columns">
      <div className="wk-column">
        <section className="wk-section">
          <span className="eyebrow">DONE · {review.doneCount}</span>
          <div className="wk-bars">{review.days.map((day) => <button type="button" key={day.date} className={`wk-bar ${shownDay?.date === day.date ? "active" : ""}`} onClick={() => setPickedDay(day.date)} aria-label={`${dayHeading(day.date)}: ${day.doneCount} done`}>
            <span className="wk-bar-track"><i style={{ height: `${Math.max(day.doneCount ? 8 : 4, (day.doneCount / maxDone) * 100)}%` }} /></span>
            <span className="wk-bar-label">{weekdayShort(day.date).slice(0, 2)}</span>
          </button>)}</div>
          {review.doneCount === 0 ? <p className="wk-empty">{start > today ? "This week hasn’t started yet." : "Nothing checked off this week yet."}</p> : shownDay && <div className="wk-day-done">
            <span className="wk-day-title">{dayHeading(shownDay.date).toUpperCase()}</span>
            {shownDay.done.length === 0 ? <p className="wk-empty">Nothing finished this day.</p> : shownDay.done.map((task, index) => <button type="button" key={`${task.id}-${index}`} className="wk-row wk-done-row" onClick={() => setEditing(task)}><span className="wk-check">✓</span><span>{task.title}</span></button>)}
          </div>}
        </section>

        <section className="wk-section">
          <span className="eyebrow">SLIPPED · {review.slipped.length}</span>
          {review.slipped.length === 0 ? <p className="wk-empty">{start > today ? "Nothing can slip yet." : "Nothing slipped. Nice work. ✦"}</p> : review.slipped.map((task) => <div key={task.id} className="wk-row">
            <button type="button" className="wk-row-title" onClick={() => setEditing(task)}>{task.title}</button>
            <button type="button" className="wk-row-action" onClick={() => updateTask(task.id, { dueDate: addDays(task.dueDate ?? today, 7) })}>Move to next week</button>
          </div>)}
        </section>

        <section className="wk-section">
          <span className="eyebrow">ROUTINES · {review.routines.length}</span>
          {review.routines.length === 0 ? <p className="wk-empty">No routines this week.</p> : review.routines.map(({ habit, days, done, scheduled }) => <div key={habit.id} className="wk-row">
            <span className="wk-row-title">{habit.name}</span>
            <span className="wk-dots">{days.map((day) => <i key={day.date} title={`${dayHeading(day.date)}: ${!day.scheduled ? "not scheduled" : day.done ? "done" : day.future ? "upcoming" : "missed"}`} className={!day.scheduled ? "off" : day.done ? "done" : ""} />)}</span>
            <span className="wk-row-count">{done}/{scheduled}</span>
          </div>)}
        </section>
      </div>

      <div className="wk-column">
        <section className="wk-section">
          <span className="eyebrow">PROJECTS · {review.projects.length}</span>
          {review.projects.length === 0 ? <p className="wk-empty">No active projects with tasks.</p> : review.projects.map(({ project, doneThisWeek, open, total }) => <div key={project.id} className="wk-row wk-project">
            <i className="wk-project-dot" style={{ background: project.color }} />
            <div><strong>{project.name}</strong><small>{open} open · {Math.round(((total - open) / total) * 100)}%</small></div>
            <span className={doneThisWeek ? "wk-project-gain" : "wk-row-count"}>{doneThisWeek ? `+${doneThisWeek} done` : "No progress"}</span>
          </div>)}
        </section>

        <section className="wk-section">
          <span className="eyebrow">COMING UP NEXT WEEK</span>
          {nextWeekRows.length === 0 ? <p className="wk-empty">Nothing planned yet.</p> : nextWeekRows.map(({ date, task, first, repeating }) => <div key={task ? `${date}-${task.id}` : date} className="wk-row wk-next-row">
            <span className="wk-next-day">{first ? dayLabel(date) : ""}</span>
            {task ? <button type="button" className="wk-row-title" onClick={() => setEditing(task)}>{task.title}{task.scheduledTime ? <small> · {formatTime(task.scheduledTime)}</small> : null}</button> : <span className="wk-row-count">{repeating} repeating</span>}
          </div>)}
          {freeDays.length > 0 && freeDays.length < 7 && <p className="wk-note">{listJoin(freeDays)} {freeDays.length === 1 ? "is" : "are"} free.</p>}
        </section>
      </div>
    </div>

    <section className="wk-reflect">
      <h2>Reflect</h2>
      <div className="wk-reflect-fields">
        <label><span className="eyebrow">WHAT WENT WELL?</span><textarea rows={3} value={wins} onChange={(event) => setWins(event.target.value)} onBlur={() => wins !== (notes?.wins ?? "") && saveWeeklyReview(start, { wins })} placeholder="A small win counts…" /></label>
        <label><span className="eyebrow">FOCUS FOR NEXT WEEK</span><textarea rows={3} value={focus} onChange={(event) => setFocus(event.target.value)} onBlur={() => focus !== (notes?.focus ?? "") && saveWeeklyReview(start, { focus })} placeholder="One thing that matters most…" /></label>
      </div>
      <p className="wk-note">Saved with your planner when you click away.</p>
    </section>

    <TaskModal open={Boolean(editing)} task={editing} onClose={() => setEditing(null)} />
  </>;
}
