"use client";

import { DragEvent, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  addDays,
  durationLabel,
  formatLongDate,
  formatTime,
  googleMapsUrl,
  habitOccursOn,
  minutesFromTime,
  parseDateKey,
  taskIsCompletedOn,
  taskOccursOn,
  timeFromMinutes,
  timeRangeLabel,
  zonedNow,
  resolvedTimeZone,
} from "@/lib/aurea/date";
import Link from "next/link";
import type { Habit, PlannedMeal, Task } from "@/lib/aurea/types";
import { MEAL_SLOTS, mealTitle } from "@/lib/aurea/kitchen";
import { MealModal } from "./kitchen-modals";
import { TodayCheckIn } from "./check-in";
import { nextOccurrence, normalizeLife } from "@/lib/aurea/life";
import { useAurea } from "./aurea-provider";
import { WelcomeCard } from "./welcome-card";
import { TaskModal } from "./task-modal";
import { HabitModal } from "./habit-modal";
import { AureaLogo } from "@/components/aurea-logo";

function isoParts(value: string, timeZoneSetting: string) {
  const timeZone = resolvedTimeZone(timeZoneSetting);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(value));
  const pick = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "00";
  return { date: `${pick("year")}-${pick("month")}-${pick("day")}`, time: `${pick("hour")}:${pick("minute")}` };
}

function eventDurationMinutes(start: string, end: string) {
  const minutes = Math.round((new Date(end).getTime() - new Date(start).getTime()) / 60000);
  return Math.max(15, Number.isFinite(minutes) ? minutes : 30);
}

function habitStreak(completions: string[], today: string) {
  if (!completions.length) return 0;
  const set = new Set(completions);
  let cursor = today;
  let streak = 0;
  if (!set.has(cursor)) cursor = addDays(cursor, -1);
  while (set.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

function recurringLabel(task: Task) {
  if (task.recurrence === "weekly" && task.recurrenceDays?.length) return "weekly";
  return task.recurrence.replace("_", " ");
}

export function TodayPlanner() {
  const { state, hydrated, toggleTask, toggleTaskSubtask, updateTask, reorderTask, toggleHabit, toggleHabitSubtask, addTask, deleteTask } = useAurea();
  const router = useRouter();
  const searchParams = useSearchParams();
  const current = zonedNow(state.settings.timeZone);
  const todayKey = current.dateKey;
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [filter, setFilter] = useState("all");
  const [taskModal, setTaskModal] = useState<{ open: boolean; task?: Task | null; time?: string; occurrenceDate?: string }>({ open: false });
  const [habitModal, setHabitModal] = useState<{ open: boolean; habit?: Habit | null; occurrenceDate?: string }>({ open: false });
  const [mealModal, setMealModal] = useState<{ open: boolean; meal?: PlannedMeal | null; slot?: PlannedMeal["slot"] }>({ open: false });
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    if (!selecting) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") { setSelecting(false); setSelectedIds([]); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selecting]);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewTaskIds, setReviewTaskIds] = useState<string[]>([]);
  const [reviewSelection, setReviewSelection] = useState<string[]>([]);
  const [reviewDate, setReviewDate] = useState(addDays(todayKey, 1));
  const [closedHabitIds, setClosedHabitIds] = useState<string[]>([]);
  const didSetInitialDate = useRef(false);

  useEffect(() => {
    if (hydrated && !didSetInitialDate.current) {
      didSetInitialDate.current = true;
      const requested = searchParams.get("date");
      const key = requested && /^\d{4}-\d{2}-\d{2}$/.test(requested) ? requested : zonedNow(state.settings.timeZone).dateKey;
      setSelectedDate(key);
      setReviewDate(addDays(key, 1));
      if (requested) router.replace("/today", { scroll: false });
    }
  }, [hydrated, state.settings.timeZone, searchParams, router]);

  useEffect(() => {
    if (searchParams.get("compose") === "task") {
      setTaskModal({ open: true });
      router.replace("/today", { scroll: false });
    }
  }, [searchParams, router]);

  const isToday = selectedDate === todayKey;
  const categoriesById = useMemo(() => new Map(state.categories.map((category) => [category.id, category])), [state.categories]);
  const projectsById = useMemo(() => new Map(state.projects.map((project) => [project.id, project])), [state.projects]);

  const visibleTasks = useMemo(() => state.tasks.filter((task) => {
    const occurs = taskOccursOn(task, selectedDate);
    const overdue = isToday && task.recurrence === "none" && Boolean(task.dueDate) && task.dueDate! < selectedDate && !taskIsCompletedOn(task, selectedDate);
    return occurs || overdue;
  }), [state.tasks, selectedDate, isToday]);

  const filteredTasks = useMemo(() => filter === "all" ? visibleTasks : visibleTasks.filter((task) => task.categoryId === filter), [visibleTasks, filter]);
  const unscheduledTasks = useMemo(() => filteredTasks.filter((task) => !task.scheduledTime).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)), [filteredTasks]);
  const dayHabits = state.habits.filter((habit) => habitOccursOn(habit, selectedDate));
  const nextDate = addDays(selectedDate, 1);
  const nextDayVisibleEndMinutes = state.settings.dayEndHour >= 24 ? ((state.settings.dayEndHour - 24 + 1) * 60) : 0;
  const sameDayVisibleEndMinutes = state.settings.dayEndHour < 24 ? ((state.settings.dayEndHour + 1) * 60) : 24 * 60;
  const timelineStartClockMinutes = state.settings.dayStartHour * 60;

  const timelineScheduledTasks = [
    ...visibleTasks.filter((task) => {
      const minutes = minutesFromTime(task.scheduledTime);
      return minutes != null && minutes >= timelineStartClockMinutes && minutes < sameDayVisibleEndMinutes;
    }).map((task) => ({ task, occurrenceDate: selectedDate })),
    ...(nextDayVisibleEndMinutes > 0 ? state.tasks.filter((task) => {
      const minutes = minutesFromTime(task.scheduledTime);
      return minutes != null && minutes < nextDayVisibleEndMinutes && taskOccursOn(task, nextDate);
    }).map((task) => ({ task, occurrenceDate: nextDate })) : []),
  ];

  const timelineScheduledHabits = [
    ...dayHabits.filter((habit) => {
      const minutes = minutesFromTime(habit.scheduledTime);
      return minutes != null && minutes >= timelineStartClockMinutes && minutes < sameDayVisibleEndMinutes;
    }).map((habit) => ({ habit, occurrenceDate: selectedDate })),
    ...(nextDayVisibleEndMinutes > 0 ? state.habits.filter((habit) => {
      const minutes = minutesFromTime(habit.scheduledTime);
      return minutes != null && minutes < nextDayVisibleEndMinutes && habitOccursOn(habit, nextDate);
    }).map((habit) => ({ habit, occurrenceDate: nextDate })) : []),
  ];

  const timelineEvents = state.externalEvents.flatMap((event) => {
    const startParts = isoParts(event.start, state.settings.timeZone);
    const minutes = minutesFromTime(startParts.time);
    if (minutes == null) return [];
    if (startParts.date === selectedDate && minutes >= timelineStartClockMinutes && minutes < sameDayVisibleEndMinutes) return [{ event, occurrenceDate: selectedDate }];
    if (nextDayVisibleEndMinutes > 0 && startParts.date === nextDate && minutes < nextDayVisibleEndMinutes) return [{ event, occurrenceDate: nextDate }];
    return [];
  });
  const draggedTask = draggedId ? state.tasks.find((task) => task.id === draggedId) : undefined;

  const completedTaskCount = visibleTasks.filter((task) => taskIsCompletedOn(task, selectedDate)).length;
  const completedHabitCount = dayHabits.filter((habit) => (state.habitCompletions[habit.id] ?? []).includes(selectedDate)).length;
  const progressTotal = visibleTasks.length + dayHabits.length;
  const progressDone = completedTaskCount + completedHabitCount;
  const progressPercent = progressTotal ? Math.round((progressDone / progressTotal) * 100) : 0;
  const unfinished = visibleTasks.filter((task) => !taskIsCompletedOn(task, selectedDate));

  function openReview() {
    const ids = unfinished.map((task) => task.id);
    setReviewTaskIds(ids);
    setReviewSelection(ids);
    setReviewOpen(true);
  }

  useEffect(() => {
    if (!hydrated || !isToday || !unfinished.length) return;
    const dismissed = window.localStorage.getItem(`aurea-review-dismissed-${selectedDate}`);
    if (dismissed) return;
    const check = () => {
      const now = zonedNow(state.settings.timeZone);
      const [hh, mm] = state.settings.eveningReviewTime.split(":").map(Number);
      if (now.dateKey === selectedDate && now.minutes >= (hh || 20) * 60 + (mm || 30)) {
        const ids = unfinished.map((task) => task.id);
        setReviewTaskIds(ids);
        setReviewSelection(ids);
        setReviewOpen(true);
        return true;
      }
      return false;
    };
    if (check()) return;
    const timer = window.setInterval(() => { if (check()) window.clearInterval(timer); }, 30_000);
    return () => window.clearInterval(timer);
  }, [hydrated, isToday, selectedDate, state.settings.eveningReviewTime, state.settings.timeZone, unfinished.length]);

  function unscheduleDragged() {
    if (!draggedId) return;
    updateTask(draggedId, { dueDate: selectedDate, scheduledTime: undefined });
    setDraggedId(null);
  }

  function dropOnTask(targetId: string) {
    if (!draggedId || draggedId === targetId) return;
    if (draggedTask?.scheduledTime) updateTask(draggedId, { dueDate: selectedDate, scheduledTime: undefined });
    reorderTask(draggedId, targetId);
    setDraggedId(null);
  }

  function finishReview() {
    window.localStorage.setItem(`aurea-review-dismissed-${selectedDate}`, "1");
    setReviewOpen(false);
    setReviewTaskIds([]);
    setReviewSelection([]);
  }

  function applyReview(action: "tomorrow" | "date" | "overdue") {
    if (!reviewSelection.length) return;
    const chosen = new Set(reviewSelection);
    if (action !== "overdue") {
      const destination = action === "tomorrow" ? addDays(selectedDate, 1) : reviewDate;
      reviewSelection.forEach((id) => updateTask(id, { dueDate: destination }));
    }
    const remaining = reviewTaskIds.filter((id) => !chosen.has(id));
    if (!remaining.length) {
      finishReview();
      return;
    }
    setReviewTaskIds(remaining);
    setReviewSelection(remaining);
  }

  function toggleReviewSelection(id: string) {
    setReviewSelection((currentIds) => currentIds.includes(id) ? currentIds.filter((item) => item !== id) : [...currentIds, id]);
  }

  if (!hydrated) return <div className="loading-screen"><span className="brand-mark"><AureaLogo size={36} />Aurea</span><p>Opening your day…</p></div>;

  const grouped = state.categories.map((category) => ({ category, tasks: unscheduledTasks.filter((task) => task.categoryId === category.id) })).filter((group) => group.tasks.length > 0);
  const uncategorized = unscheduledTasks.filter((task) => !task.categoryId || !categoriesById.has(task.categoryId));
  const timelineStartMinutes = state.settings.dayStartHour * 60;
  const liveNow = zonedNow(state.settings.timeZone);

  function isPast(time?: string, durationMinutes?: number, occurrenceDate = selectedDate) {
    if (!time) return false;
    const start = minutesFromTime(time) ?? 0;
    const totalEnd = start + (durationMinutes ?? 0);
    const endDate = addDays(occurrenceDate, Math.floor(totalEnd / (24 * 60)));
    const endMinutes = totalEnd % (24 * 60);
    if (endDate < liveNow.dateKey) return true;
    if (endDate > liveNow.dateKey) return false;
    return liveNow.minutes >= endMinutes;
  }

  const recipesById = new Map((state.kitchen?.recipes ?? []).map((recipe) => [recipe.id, recipe]));
  const dayMeals = (state.kitchen?.meals ?? []).filter((meal) => meal.date === selectedDate);
  const life = normalizeLife(state.life);
  const monthName = parseDateKey(selectedDate).toLocaleDateString(undefined, { month: "long" });
  const intention = life.years[selectedDate.slice(0, 4)]?.intentions?.[selectedDate.slice(5, 7)]?.trim();
  // A day's dates show once any of them is within its reminder window, so birthdays that
  // fall on the same day always appear together.
  const upcomingDates = life.dates.map((item) => ({ ...item, ...nextOccurrence(item, selectedDate) }));
  const remindedDays = new Set(upcomingDates.filter((item) => item.inDays <= (item.remindDays ?? 3)).map((item) => item.inDays));
  const soonGroups = [...remindedDays].sort((a, b) => a - b).map((inDays) => ({ inDays, titles: upcomingDates.filter((item) => item.inDays === inDays).map((item) => item.title).sort((a, b) => a.localeCompare(b)) }));
  const joinTitles = (titles: string[]) => titles.length < 2 ? titles.join("") : `${titles.slice(0, -1).join(", ")} and ${titles[titles.length - 1]}`;
  const nowAbsolute = liveNow.dateKey === selectedDate ? liveNow.minutes : liveNow.dateKey === nextDate ? liveNow.minutes + 24 * 60 : null;
  const dayOffsetMinutes = (occurrenceDate: string) => occurrenceDate === selectedDate ? 0 : 24 * 60;
  type ScheduleItem = { key: string; start: number; end: number; title: string; done: boolean; open?: () => void; toggle?: () => void; toggleLabel?: string };
  const scheduleItems: ScheduleItem[] = [
    ...timelineEvents.map(({ event, occurrenceDate }) => {
      const start = (minutesFromTime(isoParts(event.start, state.settings.timeZone).time) ?? 0) + dayOffsetMinutes(occurrenceDate);
      return { key: `event-${event.id}`, start, end: start + eventDurationMinutes(event.start, event.end), title: event.title, done: new Date(event.end).getTime() <= Date.now() };
    }),
    ...timelineScheduledTasks.map(({ task, occurrenceDate }) => {
      const start = (minutesFromTime(task.scheduledTime) ?? 0) + dayOffsetMinutes(occurrenceDate);
      const completed = taskIsCompletedOn(task, occurrenceDate);
      return { key: `task-${task.id}-${occurrenceDate}`, start, end: start + (task.durationMinutes ?? 0), title: task.title, done: completed || isPast(task.scheduledTime, task.durationMinutes, occurrenceDate), open: () => setTaskModal({ open: true, task, occurrenceDate }), toggle: () => toggleTask(task.id, occurrenceDate), toggleLabel: completed ? `Reopen ${task.title}` : `Complete ${task.title}` };
    }),
    ...timelineScheduledHabits.map(({ habit, occurrenceDate }) => {
      const start = (minutesFromTime(habit.scheduledTime) ?? 0) + dayOffsetMinutes(occurrenceDate);
      const completed = (state.habitCompletions[habit.id] ?? []).includes(occurrenceDate);
      return { key: `habit-${habit.id}-${occurrenceDate}`, start, end: start + (habit.durationMinutes ?? 0), title: habit.name, done: completed, open: () => setHabitModal({ open: true, habit, occurrenceDate }), toggle: () => toggleHabit(habit.id, occurrenceDate), toggleLabel: completed ? `Uncheck ${habit.name}` : `Check off ${habit.name}` };
    }),
    ...dayMeals.filter((meal) => meal.time).map((meal) => {
      const start = minutesFromTime(meal.time) ?? 0;
      const recipe = meal.recipeId ? recipesById.get(meal.recipeId) : undefined;
      const slotLabel = MEAL_SLOTS.find((slot) => slot.id === meal.slot)?.label ?? "Meal";
      return { key: `meal-${meal.id}`, start, end: start + (recipe?.minutes ?? 30), title: `${slotLabel} · ${mealTitle(meal, recipesById)}`, done: isPast(meal.time, recipe?.minutes ?? 30, selectedDate), open: () => setMealModal({ open: true, meal }) };
    }),
  ].sort((a, b) => a.start - b.start || a.title.localeCompare(b.title));
  const lastScheduledEnd = scheduleItems.reduce((latest, item) => Math.max(latest, item.end), -1);
  const nextFreeMinutes = Math.min(23 * 60, Math.max(
    lastScheduledEnd >= 0 ? Math.ceil(lastScheduledEnd / 60) * 60 : 9 * 60,
    nowAbsolute != null && nowAbsolute < 24 * 60 ? Math.ceil((nowAbsolute + 1) / 60) * 60 : 0,
  ));

  function clockLabel(absoluteMinutes: number) {
    const minutes = ((absoluteMinutes % (24 * 60)) + 24 * 60) % (24 * 60);
    return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
  }

  function scheduleDragged() {
    if (!draggedId || draggedTask?.scheduledTime) return;
    updateTask(draggedId, { dueDate: selectedDate, scheduledTime: timeFromMinutes(nextFreeMinutes) });
    setDraggedId(null);
  }

  function taskDueLabel(task: Task) {
    if (task.dueDate && task.dueDate < selectedDate && task.recurrence === "none") return "Overdue";
    if (task.recurrence !== "none") return `↻ ${recurringLabel(task)}`;
    return isToday ? "Due today" : `Due ${parseDateKey(selectedDate).toLocaleDateString(undefined, { weekday: "long" })}`;
  }

  function moveInUnscheduled(taskId: string, list: Task[], direction: -1 | 1) {
    const index = list.findIndex((task) => task.id === taskId);
    const target = list[index + direction];
    if (target) reorderTask(taskId, target.id);
  }

  function taskSubtaskDone(task: Task, occurrenceDate = selectedDate) {
    const key = task.recurrence === "none" ? "__task" : occurrenceDate;
    return new Set(state.taskSubtaskCompletions[task.id]?.[key] ?? []);
  }

  function toggleSelected(id: string) {
    setSelectedIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  function stopSelecting() {
    setSelecting(false);
    setSelectedIds([]);
  }

  const selectedTasks = state.tasks.filter((task) => selectedIds.includes(task.id));

  function duplicateSelected() {
    selectedTasks.forEach((task) => {
      const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, completedAt: _completedAt, completedDates: _completedDates, order: _order, ...copy } = task;
      addTask({ ...copy, subtasks: (copy.subtasks ?? []).map((item) => ({ ...item, id: crypto.randomUUID() })), status: "todo", completedAt: undefined, completedDates: [] });
    });
    stopSelecting();
  }

  function completeSelected() {
    selectedTasks.forEach((task) => { if (!taskIsCompletedOn(task, selectedDate)) toggleTask(task.id, selectedDate); });
    stopSelecting();
  }

  function deleteSelected() {
    const repeating = selectedTasks.filter((task) => task.recurrence && task.recurrence !== "none").length;
    const message = `Delete ${selectedTasks.length} ${selectedTasks.length === 1 ? "task" : "tasks"}?${repeating ? ` ${repeating} ${repeating === 1 ? "repeats" : "repeat"}, so every day of ${repeating === 1 ? "it" : "them"} goes too.` : ""} This can't be undone.`;
    if (!confirm(message)) return;
    selectedTasks.forEach((task) => deleteTask(task.id));
    stopSelecting();
  }

  function renderUnscheduledTask(task: Task, list: Task[]) {
    const project = task.projectId ? projectsById.get(task.projectId) : undefined;
    const completed = taskIsCompletedOn(task, selectedDate);
    const done = taskSubtaskDone(task);
    return <div className="task-item-stack" key={task.id}>
      <article className={`task-row ${selecting ? "selecting" : ""} ${selectedIds.includes(task.id) ? "selected" : ""}`} draggable={!selecting} onDragStart={() => setDraggedId(task.id)} onDragEnd={() => setDraggedId(null)} onDragOver={(event) => { if (draggedId) event.preventDefault(); }} onDrop={(event) => { event.stopPropagation(); dropOnTask(task.id); }}>
        <span className="drag-handle" title="Drag to reorder or schedule">⋮⋮</span>
        {selecting
          ? <button type="button" className={`select-dot ${selectedIds.includes(task.id) ? "on" : ""}`} aria-pressed={selectedIds.includes(task.id)} aria-label={`Select ${task.title}`} onClick={() => toggleSelected(task.id)}>{selectedIds.includes(task.id) ? "✓" : ""}</button>
          : <button className={`checkbox ${completed ? "checked" : ""}`} onClick={() => toggleTask(task.id, selectedDate)} aria-label={`Complete ${task.title}`}>{completed ? "✓" : ""}</button>}
        <button className="task-copy" onClick={() => selecting ? toggleSelected(task.id) : setTaskModal({ open: true, task })}><span className={completed ? "task-title complete" : "task-title"}>{task.title}</span>{task.notes && <span className="task-notes-preview">{task.notes}</span>}<small>{[project?.name, taskDueLabel(task), (task.subtasks ?? []).length ? `${done.size}/${task.subtasks!.length} subtasks` : ""].filter(Boolean).join(" · ")}</small></button>
        <span className="task-order-mobile"><button type="button" disabled={list[0]?.id === task.id} onClick={() => moveInUnscheduled(task.id, list, -1)}>↑</button><button type="button" disabled={list[list.length - 1]?.id === task.id} onClick={() => moveInUnscheduled(task.id, list, 1)}>↓</button></span>
        {task.location && <a className="micro-badge" title={task.location} href={googleMapsUrl(task.location)} target="_blank" rel="noreferrer">⌖</a>}
      </article>
      {(task.subtasks ?? []).length > 0 && <div className="task-subtasks-inline">{task.subtasks!.map((subtask) => { const checked = done.has(subtask.id); return <button key={subtask.id} className={checked ? "task-subtask-inline done" : "task-subtask-inline"} onClick={() => toggleTaskSubtask(task.id, subtask.id, selectedDate)}><span>{checked ? "✓" : ""}</span><small>{subtask.title}</small></button>; })}</div>}
    </div>;
  }

  return (
    <>
      <header className="page-header">
        <div><p className="mobile-brand"><AureaLogo size={24} />Aurea</p><span className="eyebrow">TODAY</span><h1>{formatLongDate(selectedDate)}</h1><p className="subtitle day-summary">{visibleTasks.length} {visibleTasks.length === 1 ? "task" : "tasks"} · {dayHabits.length} {dayHabits.length === 1 ? "routine" : "routines"} · {progressDone} of {progressTotal} done</p>{intention && <p className="today-intention">{monthName}: {intention}</p>}{soonGroups.length > 0 && <p className="today-dates">{soonGroups.map((group) => `${group.inDays === 0 ? "Today" : group.inDays === 1 ? "Tomorrow" : `In ${group.inDays} days`}: ${joinTitles(group.titles)}`).join(" · ")}</p>}</div>
        <div className="header-actions">{unfinished.length > 0 && <button className="soft-button desktop-only" onClick={openReview}>Evening review · {unfinished.length}</button>}<button className="primary-button" onClick={() => setTaskModal({ open: true })}>＋ Add task</button></div>
      </header>

      <WelcomeCard onAddTask={() => setTaskModal({ open: true })} />


      <section className="progress-compact">
        <div className="compact-progress-copy"><strong>Today&apos;s progress</strong><span>{progressDone} of {progressTotal} complete</span></div>
        <div className="compact-progress-track" aria-label={`${progressPercent}% complete`}><i style={{ width: `${progressPercent}%` }} /></div>
        <div className="date-switcher"><button onClick={() => setSelectedDate(addDays(selectedDate, -1))}>‹</button><button className="date-today" onClick={() => setSelectedDate(todayKey)}>{isToday ? "Today" : "Back to today"}</button><button onClick={() => setSelectedDate(addDays(selectedDate, 1))}>›</button></div>
      </section>

      <div className="planner-grid">
        <section className="task-column">
          <div className="filter-row" role="group" aria-label="Task filters"><button className={filter === "all" ? "filter-chip active" : "filter-chip"} onClick={() => setFilter("all")}>All</button>{state.categories.map((category) => <button key={category.id} className={filter === category.id ? "filter-chip active" : "filter-chip"} onClick={() => setFilter(category.id)}><span className="color-dot" style={{ background: category.color }} />{category.name}</button>)}</div>
          <div className={`panel task-panel ${draggedTask?.scheduledTime ? "unschedule-drop-ready" : ""}`} onDragOver={(event) => { if (draggedId) event.preventDefault(); }} onDrop={(event) => { if (event.target === event.currentTarget || draggedTask?.scheduledTime) unscheduleDragged(); }}>
            <div className="panel-heading" onDragOver={(event) => { if (draggedTask?.scheduledTime) event.preventDefault(); }} onDrop={unscheduleDragged}><div><h2>To do</h2><span className="count-pill">{unscheduledTasks.length}</span></div><span className="panel-heading-actions">{unscheduledTasks.length > 0 && <button className="text-button" onClick={() => selecting ? stopSelecting() : setSelecting(true)}>{selecting ? "Cancel" : "Select"}</button>}{!selecting && <button className="text-button" onClick={() => setTaskModal({ open: true })}>＋ Add task</button>}</span></div>
            {draggedTask?.scheduledTime && <div className="unschedule-drop-hint" onDragOver={(event) => event.preventDefault()} onDrop={unscheduleDragged}>Drop here to move back to To do</div>}
            {unscheduledTasks.length === 0 ? <p className="empty-state" onDragOver={(event) => { if (draggedId) event.preventDefault(); }} onDrop={unscheduleDragged}>Nothing waiting here. Your day has breathing room. ✦</p> : <div className="task-groups">
              {grouped.map(({ category, tasks }) => <div className="task-group" key={category.id}><div className="task-group-heading"><span className="color-dot" style={{ background: category.color }} />{category.name}<small>{tasks.length}</small></div>{tasks.map((task) => renderUnscheduledTask(task, tasks))}</div>)}
              {uncategorized.length > 0 && <div className="task-group"><div className="task-group-heading">Other<small>{uncategorized.length}</small></div>{uncategorized.map((task) => renderUnscheduledTask(task, uncategorized))}</div>}
            </div>}
            {selecting && <div className="select-bar" role="toolbar" aria-label="Selected tasks">
              <span className="select-count">{selectedIds.length ? `${selectedIds.length} selected` : "Tap tasks to select"}</span>
              <button type="button" className="text-button" onClick={() => setSelectedIds(selectedIds.length === unscheduledTasks.length ? [] : unscheduledTasks.map((task) => task.id))}>{selectedIds.length === unscheduledTasks.length ? "Clear" : "Select all"}</button>
              <span className="select-actions">
                <button type="button" className="st-pill-button" disabled={!selectedIds.length} onClick={completeSelected}>Mark done</button>
                <button type="button" className="st-pill-button" disabled={!selectedIds.length} onClick={duplicateSelected}>Duplicate</button>
                <button type="button" className="st-pill-button danger" disabled={!selectedIds.length} onClick={deleteSelected}>Delete</button>
              </span>
            </div>}
          </div>

          <div className="panel habit-panel">
            <div className="panel-heading"><div><h2>Habits</h2><span className="count-pill">{completedHabitCount} of {dayHabits.length}</span></div><button className="text-button" onClick={() => setHabitModal({ open: true })}>＋ Add routine</button></div>
            {dayHabits.length === 0 ? <p className="empty-state compact">No routines scheduled for this day.</p> : <div className="habit-routine-list">{dayHabits.map((habit) => {
              const completed = (state.habitCompletions[habit.id] ?? []).includes(selectedDate);
              const subtaskDone = new Set(state.habitSubtaskCompletions[habit.id]?.[selectedDate] ?? []);
              return <article className="habit-routine-card" key={habit.id} style={{ "--habit-color": habit.color ?? "#C9B7F1" } as React.CSSProperties}>
                <div className="habit-routine-main"><button className={`checkbox habit-checkbox ${completed ? "checked" : ""}`} onClick={() => toggleHabit(habit.id, selectedDate)}>{completed ? "✓" : ""}</button><button className="task-copy" onClick={() => setHabitModal({ open: true, habit })}><span className={completed ? "complete" : ""}>{habit.name}</span></button>{(habit.subtasks ?? []).length > 0 && <button type="button" className="habit-steps-toggle" aria-expanded={!closedHabitIds.includes(habit.id)} onClick={() => setClosedHabitIds((ids) => ids.includes(habit.id) ? ids.filter((id) => id !== habit.id) : [...ids, habit.id])}>{subtaskDone.size} of {habit.subtasks!.length} steps</button>}</div>
                {(habit.subtasks ?? []).length > 0 && !closedHabitIds.includes(habit.id) && <div className="habit-subtasks">{habit.subtasks!.map((subtask) => { const done = subtaskDone.has(subtask.id); return <button key={subtask.id} className={done ? "habit-subtask done" : "habit-subtask"} onClick={() => toggleHabitSubtask(habit.id, subtask.id, selectedDate)}><span>{done ? "✓" : ""}</span><small>{subtask.title}</small></button>; })}</div>}
              </article>;
            })}</div>}
          </div>

          <div className="panel today-menu">
            <div className="panel-heading"><div><h2>{isToday ? "Today’s menu" : "Menu"}</h2></div><Link href="/kitchen">Open Kitchen →</Link></div>
            {MEAL_SLOTS.map((slot) => {
              const meals = dayMeals.filter((meal) => meal.slot === slot.id);
              return <div className="today-menu-row" key={slot.id}>
                <span>{slot.label}</span>
                {meals.length ? <span className="today-menu-meals">{meals.map((meal) => <button type="button" key={meal.id} className={meal.recipeId ? "recipe" : ""} onClick={() => setMealModal({ open: true, meal })}>{mealTitle(meal, recipesById)}</button>)}</span> : <button type="button" className="add" onClick={() => setMealModal({ open: true, slot: slot.id })}>＋ Plan {slot.id === "snack" ? "a snack" : slot.label.toLowerCase()}</button>}
                <small>{meals.map((meal) => meal.recipeId ? recipesById.get(meal.recipeId)?.minutes : undefined).filter(Boolean).map((minutes) => `${minutes} min`)[0] ?? ""}</small>
              </div>;
            })}
          </div>
        </section>

        <section className="panel timeline-panel schedule-panel">
          <div className="timeline-toolbar"><div><span className="eyebrow">SCHEDULE</span></div></div>
          <ol className={`schedule-list ${draggedTask && !draggedTask.scheduledTime ? "drop-ready" : ""}`} onDragOver={(event) => { if (draggedTask && !draggedTask.scheduledTime) event.preventDefault(); }} onDrop={scheduleDragged}>
            {scheduleItems.map((item) => {
              const isNow = nowAbsolute != null && item.end > item.start && nowAbsolute >= item.start && nowAbsolute < item.end && !item.done;
              return <li className={`schedule-row ${isNow ? "now" : ""} ${item.done ? "done" : ""}`} key={item.key}>
                <time>{clockLabel(item.start)}{item.start >= 24 * 60 ? <sup>+1</sup> : null}</time>
                <button type="button" className="schedule-copy" onClick={item.open} disabled={!item.open}><strong>{item.title}</strong>{isNow && <small>Now · until {clockLabel(item.end)}</small>}</button>
                {item.toggle && <button type="button" className={`schedule-check ${item.done ? "checked" : ""}`} aria-label={item.toggleLabel} onClick={item.toggle}>{item.done ? "✓" : ""}</button>}
              </li>;
            })}
            <li className="schedule-row schedule-add"><time>{clockLabel(nextFreeMinutes)}</time><button type="button" className="schedule-copy" onClick={() => setTaskModal({ open: true, time: timeFromMinutes(nextFreeMinutes) })}>＋ Schedule something</button></li>
          </ol>
          <div className="checkin-wide"><TodayCheckIn date={selectedDate} /></div>
        </section>
        <div className="checkin-narrow"><TodayCheckIn date={selectedDate} /></div>
      </div>

      <button className="mobile-fab" aria-label="Add task" onClick={() => setTaskModal({ open: true })}>＋</button>
      <TaskModal open={taskModal.open} onClose={() => setTaskModal({ open: false })} task={taskModal.task} defaultDate={selectedDate} defaultTime={taskModal.time} occurrenceDate={taskModal.occurrenceDate ?? selectedDate} />
      <MealModal open={mealModal.open} onClose={() => setMealModal({ open: false })} meal={mealModal.meal} defaultDate={selectedDate} defaultSlot={mealModal.slot} />
      <HabitModal open={habitModal.open} onClose={() => setHabitModal({ open: false })} habit={habitModal.habit} occurrenceDate={habitModal.occurrenceDate ?? selectedDate} />

      {reviewOpen && reviewTaskIds.length > 0 && <div className="modal-backdrop"><div className="modal-card review-card review-card-bulk">
        <div className="modal-heading"><div><span className="eyebrow">EVENING REVIEW</span><h2>Wrap up your day</h2><p className="subtitle">Select one or more unfinished tasks, then move them together.</p></div><button className="close-button" onClick={finishReview}>×</button></div>
        <div className="review-select-toolbar"><button className="text-button" onClick={() => setReviewSelection(reviewSelection.length === reviewTaskIds.length ? [] : [...reviewTaskIds])}>{reviewSelection.length === reviewTaskIds.length ? "Clear selection" : "Select all"}</button><span>{reviewSelection.length} selected · {reviewTaskIds.length} remaining</span></div>
        <div className="review-task-list">{reviewTaskIds.map((id) => { const task = state.tasks.find((item) => item.id === id); if (!task) return null; const selected = reviewSelection.includes(id); return <button className={selected ? "review-list-item selected" : "review-list-item"} key={id} onClick={() => toggleReviewSelection(id)}><span className={`mini-check ${selected ? "checked" : ""}`}>{selected ? "✓" : ""}</span><span><strong>{task.title}</strong><small>{task.scheduledTime ? timeRangeLabel(task.scheduledTime, task.durationMinutes) : task.projectId ? projectsById.get(task.projectId)?.name : categoriesById.get(task.categoryId ?? "")?.name ?? "Unscheduled"}</small></span></button>; })}</div>
        <div className="review-bulk-actions"><button className="soft-button" disabled={!reviewSelection.length} onClick={() => applyReview("tomorrow")}>Move selected to tomorrow</button><div className="review-date-action"><input type="date" value={reviewDate} onChange={(e) => setReviewDate(e.target.value)} /><button className="soft-button" disabled={!reviewSelection.length} onClick={() => applyReview("date")}>Move selected</button></div><button className="ghost-button" disabled={!reviewSelection.length} onClick={() => applyReview("overdue")}>Keep selected overdue</button></div>
      </div></div>}
    </>
  );
}
