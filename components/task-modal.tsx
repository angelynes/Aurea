"use client";

import { FormEvent, KeyboardEvent, useEffect, useMemo, useState } from "react";
import { addDays, completionMoment, dateKey, durationInputParts, durationLabel, durationToMinutes, formatTime, googleMapsUrl, parseDateKey, zonedNow, type DurationUnit } from "@/lib/aurea/date";
import { nextWeekday, parseQuickAdd, type QuickAddResult } from "@/lib/aurea/quick-add";
import { useAurea } from "./aurea-provider";
import { ReminderPicker } from "./reminder-picker";
import { reminderFields, reminderOffsets } from "@/lib/aurea/reminders";
import type { Recurrence, Task, TaskStatus, TaskSubtask } from "@/lib/aurea/types";

const weekdays = [
  [0, "Sun"], [1, "Mon"], [2, "Tue"], [3, "Wed"], [4, "Thu"], [5, "Fri"], [6, "Sat"],
] as const;

const REPEAT_LABELS: Record<Recurrence, string> = { none: "", daily: "Every day", weekdays: "Weekdays", weekends: "Weekends", weekly: "Weekly", monthly: "Monthly", yearly: "Yearly" };

const shortDate = (date: string) => new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric" }).format(parseDateKey(date));

/**
 * Adding a task starts as one quick-add line ("Call dentist tomorrow 3pm #Errands"); Enter saves it,
 * or it opens into the full editor with what was typed filled in. Editing a task opens the full editor.
 * The editor is a side panel on a computer and a bottom sheet on a phone.
 */
export function TaskModal({
  open,
  onClose,
  task,
  defaultDate,
  defaultProjectId,
  defaultTime,
  occurrenceDate,
}: {
  open: boolean;
  onClose: () => void;
  task?: Task | null;
  defaultDate?: string;
  defaultProjectId?: string;
  defaultTime?: string;
  occurrenceDate?: string;
}) {
  const { state, addTask, updateTask, deleteTask } = useAurea();
  const [stage, setStage] = useState<"quick" | "details">(task ? "details" : "quick");
  const [quickText, setQuickText] = useState("");
  const [seed, setSeed] = useState<QuickAddResult | null>(null);
  const [recurrence, setRecurrence] = useState<Recurrence>(task?.recurrence ?? "none");
  const [recurrenceDays, setRecurrenceDays] = useState<number[]>(task?.recurrenceDays ?? []);
  const [deletePrompt, setDeletePrompt] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState(task?.projectId ?? defaultProjectId ?? "");
  const [location, setLocation] = useState(task?.location ?? "");
  const [dueDate, setDueDate] = useState(task?.dueDate ?? defaultDate ?? "");
  const [subtasks, setSubtasks] = useState<TaskSubtask[]>(task?.subtasks ?? []);
  const [newSubtask, setNewSubtask] = useState("");
  const initialDuration = durationInputParts(task?.durationMinutes);
  const [durationValue, setDurationValue] = useState(initialDuration.value);
  const [durationUnit, setDurationUnit] = useState<DurationUnit>(initialDuration.unit);
  const [statusValue, setStatusValue] = useState<TaskStatus>(task?.status ?? "todo");

  useEffect(() => {
    if (!open) return;
    setStage(task ? "details" : "quick");
    setQuickText("");
    setSeed(null);
    setRecurrence(task?.recurrence ?? "none");
    const anchor = task?.dueDate ?? defaultDate ?? dateKey();
    const anchorDay = parseDateKey(anchor).getDay();
    setRecurrenceDays(task?.recurrenceDays?.length ? task.recurrenceDays : [anchorDay]);
    setDeletePrompt(false);
    setSelectedProjectId(task?.projectId ?? defaultProjectId ?? "");
    setLocation(task?.location ?? "");
    setDueDate(task?.dueDate ?? defaultDate ?? "");
    setSubtasks(task?.subtasks ?? []);
    setNewSubtask("");
    const duration = durationInputParts(task?.durationMinutes);
    setDurationValue(duration.value);
    setDurationUnit(duration.unit);
    setStatusValue(task?.status ?? "todo");
  }, [open, task, defaultDate, defaultProjectId]);

  const plannerToday = zonedNow(state.settings.timeZone).dateKey;
  const parsed = useMemo(() => parseQuickAdd(quickText, { today: plannerToday, categories: state.categories, projects: state.projects.filter((project) => project.status === "active"), weekStartsMonday: state.settings.weekStartsMonday }), [quickText, plannerToday, state.categories, state.projects, state.settings.weekStartsMonday]);

  const key = `${task?.id ?? "new"}-${stage}-${defaultDate ?? ""}-${defaultProjectId ?? ""}-${defaultTime ?? ""}`;

  const initial = useMemo(() => ({
    title: task?.title ?? seed?.title ?? "",
    scheduledTime: task?.scheduledTime ?? seed?.scheduledTime ?? defaultTime ?? "",
    categoryId: task ? task.categoryId ?? state.categories[0]?.id ?? "" : seed?.categoryId ?? state.categories[0]?.id ?? "",
    reminders: task ? reminderOffsets(task) : [],
    travelTimeMinutes: task?.travelTimeMinutes,
    notes: task?.notes ?? "",
  }), [task, seed, defaultTime, state.categories]);

  if (!open) return null;

  const completedDay = task?.completedAt ? zonedNow(state.settings.timeZone, new Date(task.completedAt)).dateKey : plannerToday;
  const showDoneOn = recurrence === "none" && (selectedProjectId ? statusValue === "completed" : task?.status === "completed");
  const categoryName = (id?: string) => state.categories.find((category) => category.id === id)?.name;
  const projectName = (id?: string) => state.projects.find((project) => project.id === id)?.name;

  /* ---------------------------------------------------------------- quick add */

  function quickTask(): Omit<Task, "id" | "createdAt" | "updatedAt"> | null {
    if (!parsed.title) return null;
    const projectId = parsed.projectId ?? (defaultProjectId || undefined);
    const repeat = parsed.recurrence ?? "none";
    let due = parsed.dueDate ?? defaultDate;
    if (!projectId && !due) due = plannerToday;
    if (repeat !== "none" && !due) due = plannerToday;
    return {
      title: parsed.title,
      status: "todo",
      recurrence: repeat,
      recurrenceDays: repeat === "weekly" ? (parsed.recurrenceDays?.length ? parsed.recurrenceDays : [parseDateKey(due ?? plannerToday).getDay()]) : undefined,
      dueDate: due,
      scheduledTime: parsed.scheduledTime ?? (defaultTime || undefined),
      durationMinutes: parsed.durationMinutes,
      categoryId: parsed.categoryId ?? state.categories[0]?.id,
      projectId,
      subtasks: [],
      excludedDates: [],
    };
  }

  function submitQuick(event?: FormEvent) {
    event?.preventDefault();
    const next = quickTask();
    if (!next) return;
    addTask(next);
    onClose();
  }

  function openDetails() {
    const next = quickTask();
    setSeed(parsed);
    if (next) {
      setDueDate(next.dueDate ?? "");
      setRecurrence(next.recurrence);
      if (next.recurrenceDays) setRecurrenceDays(next.recurrenceDays);
      setSelectedProjectId(next.projectId ?? "");
      const duration = durationInputParts(next.durationMinutes);
      setDurationValue(duration.value);
      setDurationUnit(duration.unit);
    }
    setStage("details");
  }

  function quickKeys(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") { event.preventDefault(); onClose(); }
    if (event.key === "Tab" && !event.shiftKey) { event.preventDefault(); openDetails(); }
    if (event.key === "Enter" && event.shiftKey) { event.preventDefault(); openDetails(); }
  }

  if (stage === "quick") {
    const preview = quickTask();
    const chips: string[] = [];
    if (preview?.dueDate) chips.push(preview.dueDate === plannerToday ? "Today" : preview.dueDate === addDays(plannerToday, 1) ? "Tomorrow" : shortDate(preview.dueDate));
    else if (preview?.projectId) chips.push("Undated");
    if (preview?.scheduledTime) chips.push(`${formatTime(preview.scheduledTime)}${preview.durationMinutes ? ` · ${durationLabel(preview.durationMinutes)}` : ""}`);
    if (preview?.recurrence && preview.recurrence !== "none") chips.push(`↻ ${preview.recurrence === "weekly" && preview.recurrenceDays?.length ? `Every ${preview.recurrenceDays.map((day) => weekdays[day][1]).join(", ")}` : REPEAT_LABELS[preview.recurrence]}`);
    if (preview?.categoryId) chips.push(categoryName(preview.categoryId) ?? "");
    if (preview?.projectId) chips.push(projectName(preview.projectId) ?? "");

    return (
      <div className="sheet-backdrop quick" role="presentation" onMouseDown={onClose}>
        <form className="quick-add" onSubmit={submitQuick} onMouseDown={(event) => event.stopPropagation()} aria-label="Quick add task">
          <div className="quick-add-main">
            <div className="quick-add-top"><span className="eyebrow">NEW TASK</span><button type="button" className="sheet-close" onClick={onClose} aria-label="Close">×</button></div>
            <label htmlFor="quick-add-input" className="sr-only">What do you need to do?</label>
            <input id="quick-add-input" className="quick-add-input" autoFocus autoComplete="off" value={quickText} onChange={(event) => setQuickText(event.target.value)} onKeyDown={quickKeys} placeholder="Call dentist tomorrow 3pm #Errands" />
            <div className="quick-add-chips" aria-live="polite">
              {quickText.trim() && chips.filter(Boolean).map((chip) => <span key={chip} className="quick-chip">{chip}</span>)}
              <button type="button" className="quick-chip add" onClick={openDetails}>＋ Details</button>
            </div>
            {!quickText.trim() && <p className="quick-add-help">Try <b>tomorrow 3pm</b>, <b>fri 9-10:30am</b>, <b>#Work</b>, <b>@Project</b>, <b>every monday</b></p>}
          </div>
          <div className="quick-add-footer">
            <span className="quick-add-keys"><kbd>Enter</kbd> add · <kbd>Tab</kbd> details · <kbd>Esc</kbd> close</span>
            <button className="primary-button" type="submit" disabled={!parsed.title}>Add task</button>
          </div>
        </form>
      </div>
    );
  }

  /* ---------------------------------------------------------------- full editor */

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const title = String(data.get("title") || "").trim();
    if (!title) return;

    const projectId = String(data.get("projectId") || "") || undefined;
    let status: TaskStatus;
    if (projectId) status = statusValue;
    else if (task?.status === "completed") status = "completed";
    else status = "todo";

    let savedDueDate = dueDate || undefined;
    // Only project tasks may stay undated. Standalone tasks need a day so they remain reachable from Today.
    if (!projectId && !savedDueDate) savedDueDate = defaultDate ?? plannerToday;
    if (recurrence !== "none" && !savedDueDate) savedDueDate = defaultDate ?? plannerToday;
    const scheduledTime = String(data.get("scheduledTime") || "") || undefined;
    const travelRaw = String(data.get("travelTimeMinutes") || "");
    const durationMinutes = durationToMinutes(durationValue, durationUnit);
    const reminderChoice = data.getAll("reminders").map(Number).filter((value) => Number.isFinite(value) && value >= 0);
    const travelTimeMinutes = travelRaw ? Number(travelRaw) : undefined;
    const pendingSubtask = newSubtask.trim();
    const allSubtasks = pendingSubtask ? [...subtasks, { id: crypto.randomUUID(), title: pendingSubtask }] : subtasks;

    // Keep the original finish time unless the person picked another day.
    function doneMoment(chosen: string) {
      if (chosen && chosen !== completedDay) return completionMoment(chosen, state.settings.timeZone);
      return task?.completedAt ?? new Date().toISOString();
    }

    const payload = {
      title,
      notes: String(data.get("notes") || "").trim() || undefined,
      subtasks: allSubtasks.filter((item) => item.title.trim()).map((item) => ({ ...item, title: item.title.trim() })),
      categoryId: String(data.get("categoryId") || "") || undefined,
      projectId,
      status,
      dueDate: savedDueDate,
      scheduledTime,
      durationMinutes,
      recurrence,
      recurrenceDays: recurrence === "weekly" ? recurrenceDays : undefined,
      recurrenceEndDate: task?.recurrenceEndDate,
      excludedDates: task?.excludedDates ?? [],
      location: location.trim() || undefined,
      travelTimeMinutes: Number.isFinite(travelTimeMinutes) && (travelTimeMinutes ?? 0) > 0 ? travelTimeMinutes : undefined,
      ...reminderFields(reminderChoice),
      completedAt: status === "completed" ? doneMoment(String(data.get("completedOn") || "")) : undefined,
      completedDates: task?.completedDates ?? [],
      order: task?.order,
    };

    if (task) updateTask(task.id, payload);
    else addTask(payload);
    onClose();
  }

  function addSubtask() {
    const title = newSubtask.trim();
    if (!title) return;
    setSubtasks((current) => [...current, { id: crypto.randomUUID(), title }]);
    setNewSubtask("");
  }

  function toggleRecurrenceDay(day: number) {
    setRecurrenceDays((days) => days.includes(day) ? days.filter((item) => item !== day) : [...days, day].sort());
  }

  function handleDeleteClick() {
    if (!task) return;
    if (task.recurrence !== "none" || task.scheduledTime) {
      setDeletePrompt(true);
      return;
    }
    if (confirm("Delete this task?")) {
      deleteTask(task.id);
      onClose();
    }
  }

  function deleteOccurrenceOnly() {
    if (!task) return;
    const date = occurrenceDate ?? defaultDate ?? dateKey();
    updateTask(task.id, { excludedDates: [...new Set([...(task.excludedDates ?? []), date])] });
    onClose();
  }

  function deleteFutureOccurrences() {
    if (!task) return;
    const date = occurrenceDate ?? defaultDate ?? dateKey();
    updateTask(task.id, { recurrenceEndDate: addDays(date, -1) });
    onClose();
  }

  function moveToUnscheduled() {
    if (!task) return;
    updateTask(task.id, { dueDate: occurrenceDate ?? defaultDate ?? task.dueDate ?? dateKey(), scheduledTime: undefined });
    onClose();
  }

  function duplicateCurrentTask() {
    if (!task) return;
    const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, completedAt: _completedAt, completedDates: _completedDates, order: _order, ...copy } = task;
    addTask({ ...copy, subtasks: (copy.subtasks ?? []).map((item) => ({ ...item, id: crypto.randomUUID() })), status: "todo", completedAt: undefined, completedDates: [] });
    onClose();
  }

  const quickDates = [
    { label: "Today", value: plannerToday },
    { label: "Tomorrow", value: addDays(plannerToday, 1) },
    { label: "Next week", value: nextWeekday(plannerToday, state.settings.weekStartsMonday ? 1 : 0, true, state.settings.weekStartsMonday) },
  ];

  return (
    <div className="sheet-backdrop" role="presentation" onMouseDown={onClose}>
      <form key={key} className="task-sheet" onSubmit={submit} onMouseDown={(event) => event.stopPropagation()} onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); onClose(); } }} aria-label={task ? "Edit task" : "New task"}>
        <div className="sheet-top">
          <span className="eyebrow">{task ? "TASK" : "NEW TASK"}</span>
          <button type="button" className="sheet-close" onClick={onClose} aria-label="Close">×</button>
        </div>

        <div className="sheet-body">
          <label htmlFor="task-title" className="sr-only">What do you need to do?</label>
          <input id="task-title" name="title" className="sheet-title" autoFocus={!task} defaultValue={initial.title} placeholder="What do you need to do?" required autoComplete="off" />

          <div className="sheet-chips" role="group" aria-label="Quick dates">
            {quickDates.map((item) => <button type="button" key={item.label} className={dueDate === item.value ? "active" : ""} onClick={() => setDueDate(item.value)}>{item.label}</button>)}
            {selectedProjectId && <button type="button" className={!dueDate ? "active" : ""} onClick={() => setDueDate("")}>No date</button>}
          </div>

          <div className="sheet-rows">
            <label className="sheet-row"><span>Date</span><input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} /></label>
            {selectedProjectId && !dueDate && recurrence === "none" && <p className="sheet-hint">Stays in the project backlog, off Today, until it has a date.</p>}
            <label className="sheet-row"><span>Time</span><input name="scheduledTime" type="time" defaultValue={initial.scheduledTime} /></label>
            <div className="sheet-row"><span id="duration-label">Duration</span><div className="sheet-inline" role="group" aria-labelledby="duration-label"><input type="number" min="0" step="0.25" inputMode="decimal" value={durationValue} onChange={(event) => setDurationValue(event.target.value)} placeholder="None" aria-label="Duration amount" /><select value={durationUnit} onChange={(event) => setDurationUnit(event.target.value as DurationUnit)} aria-label="Duration unit"><option value="minutes">min</option><option value="hours">hours</option><option value="days">days</option></select></div></div>
            <label className="sheet-row"><span>Category</span><select name="categoryId" defaultValue={initial.categoryId}><option value="">None</option>{state.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
            <label className="sheet-row"><span>Project</span><select name="projectId" value={selectedProjectId} onChange={(event) => setSelectedProjectId(event.target.value)}><option value="">None</option>{state.projects.filter((project) => project.status === "active" || project.id === selectedProjectId).map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
            {selectedProjectId && <label className="sheet-row"><span>Status</span><select name="status" value={statusValue} onChange={(event) => setStatusValue(event.target.value as TaskStatus)}><option value="todo">To do</option><option value="in_progress">In progress</option><option value="completed">Completed</option></select></label>}
            {showDoneOn && <label className="sheet-row"><span>Done on</span><input type="date" name="completedOn" defaultValue={completedDay} max={plannerToday} /></label>}
            <label className="sheet-row"><span>Repeat</span><select name="recurrence" value={recurrence} onChange={(event) => setRecurrence(event.target.value as Recurrence)}><option value="none">Never</option><option value="daily">Every day</option><option value="weekdays">Weekdays</option><option value="weekends">Weekends</option><option value="weekly">Weekly, on…</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select></label>
            {recurrence === "weekly" && <div className="sheet-weekdays weekday-picker" role="group" aria-label="Repeat on">{weekdays.map(([day, label]) => <label key={day}><input type="checkbox" checked={recurrenceDays.includes(day)} onChange={() => toggleRecurrenceDay(day)} /><span>{label}</span></label>)}</div>}
            <label className="sheet-row"><span>Place</span><span className="sheet-inline"><input name="location" value={location} onChange={(event) => setLocation(event.target.value)} placeholder="＋ Add" />{location.trim() && <a href={googleMapsUrl(location.trim())} target="_blank" rel="noreferrer">Maps ↗</a>}</span></label>
            <label className="sheet-row"><span>Travel time</span><select name="travelTimeMinutes" defaultValue={initial.travelTimeMinutes ? String(initial.travelTimeMinutes) : ""}><option value="">None</option>{initial.travelTimeMinutes && ![5, 10, 15, 20, 30, 45, 60].includes(initial.travelTimeMinutes) && <option value={String(initial.travelTimeMinutes)}>{initial.travelTimeMinutes} min</option>}<option value="5">5 min</option><option value="10">10 min</option><option value="15">15 min</option><option value="20">20 min</option><option value="30">30 min</option><option value="45">45 min</option><option value="60">1 hour</option></select></label>
          </div>

          <div className="sheet-section sheet-reminders"><ReminderPicker key={key} initial={initial.reminders} /></div>

          <div className="sheet-section">
            <span className="eyebrow">CHECKLIST{subtasks.length ? ` · ${subtasks.length}` : ""}</span>
            <ul className="sheet-checklist">
              {subtasks.map((subtask) => <li key={subtask.id}><span className="sheet-box" aria-hidden="true" /><input value={subtask.title} onChange={(event) => setSubtasks((items) => items.map((item) => item.id === subtask.id ? { ...item, title: event.target.value } : item))} aria-label="Checklist step" /><button type="button" className="sheet-remove" aria-label={`Remove ${subtask.title}`} onClick={() => setSubtasks((items) => items.filter((item) => item.id !== subtask.id))}>×</button></li>)}
              <li><span className="sheet-plus" aria-hidden="true">＋</span><input value={newSubtask} onChange={(event) => setNewSubtask(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addSubtask(); } }} placeholder="Add a step — Enter adds the next" aria-label="New checklist step" /></li>
            </ul>
          </div>

          <label className="sheet-section"><span className="eyebrow">NOTES</span><textarea name="notes" className="sheet-notes" defaultValue={initial.notes} rows={3} placeholder="Anything you want to remember…" /></label>
        </div>

        {deletePrompt && task ? (
          <div className="sheet-footer delete">
            <strong>{task.recurrence !== "none" ? "Delete repeating task" : "Remove scheduled task"}</strong>
            <p>{task.recurrence !== "none" ? "Only this one, or the series?" : "Keep it on its day without a time, or delete it completely."}</p>
            <div className="sheet-delete-actions">
              {task.recurrence !== "none" ? <><button type="button" className="soft-button" onClick={deleteOccurrenceOnly}>This one only</button><button type="button" className="soft-button" onClick={deleteFutureOccurrences}>This & future</button><button type="button" className="danger-button" onClick={() => { deleteTask(task.id); onClose(); }}>Whole series</button></> : <><button type="button" className="soft-button" onClick={moveToUnscheduled}>Remove the time</button><button type="button" className="danger-button" onClick={() => { deleteTask(task.id); onClose(); }}>Delete task</button></>}
              <button type="button" className="text-button" onClick={() => setDeletePrompt(false)}>Cancel</button>
            </div>
          </div>
        ) : (
          <div className="sheet-footer">
            {task ? <div className="sheet-secondary"><button type="button" className="text-button danger" onClick={handleDeleteClick}>Delete</button><button type="button" className="text-button" onClick={duplicateCurrentTask}>Duplicate</button></div> : <span />}
            <div className="sheet-primary"><button type="button" className="soft-button" onClick={onClose}>Cancel</button><button className="primary-button" type="submit">{task ? "Save" : "Add task"}</button></div>
          </div>
        )}
      </form>
    </div>
  );
}
