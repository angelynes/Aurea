"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { addDays, dateKey, durationInputParts, durationLabel, durationToMinutes, formatTime, parseDateKey, type DurationUnit } from "@/lib/aurea/date";
import { repeatSummary, weekDates } from "@/lib/aurea/habit-week";
import { HABIT_COLOR, HABIT_COLORS } from "@/lib/aurea/theme";
import { useAurea } from "./aurea-provider";
import { ColorSwatches } from "./color-swatches";
import { ReminderPicker } from "./reminder-picker";
import { formatReminder, reminderFields, reminderOffsets } from "@/lib/aurea/reminders";
import type { Habit, HabitSubtask } from "@/lib/aurea/types";

const WEEKDAYS = [
  [0, "S", "Sunday"], [1, "M", "Monday"], [2, "T", "Tuesday"], [3, "W", "Wednesday"], [4, "T", "Thursday"], [5, "F", "Friday"], [6, "S", "Saturday"],
] as const;
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const WEEKDAYS_ONLY = [1, 2, 3, 4, 5];

type Detail = "time" | "duration" | "reminders";

function initialDays(habit?: Habit | null) {
  if (habit?.weekdays?.length) return [...habit.weekdays].sort();
  if (habit?.frequency === "weekdays") return WEEKDAYS_ONLY;
  if (habit?.frequency === "weekly") return [new Date().getDay()];
  return EVERY_DAY;
}

const icons: Record<Detail, string> = {
  time: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
  duration: "M5 12h14M13 6l6 6-6 6",
  reminders: "M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 21h4",
};

/**
 * New or edit routine, as a linen sheet: a side panel on a computer,
 * a bottom sheet with settings rows on a phone.
 */
export function HabitModal({
  open,
  onClose,
  habit,
  occurrenceDate,
}: {
  open: boolean;
  onClose: () => void;
  habit?: Habit | null;
  occurrenceDate?: string;
}) {
  const { state, addHabit, updateHabit, deleteHabit } = useAurea();
  const [name, setName] = useState("");
  const [days, setDays] = useState<number[]>(EVERY_DAY);
  const [color, setColor] = useState(HABIT_COLOR);
  const [showColors, setShowColors] = useState(false);
  const [time, setTime] = useState("");
  const [durationValue, setDurationValue] = useState("");
  const [durationUnit, setDurationUnit] = useState<DurationUnit>("minutes");
  const [reminders, setReminders] = useState<number[]>([]);
  const [openDetail, setOpenDetail] = useState<Detail | null>(null);
  const [subtasks, setSubtasks] = useState<HabitSubtask[]>([]);
  const [newSubtask, setNewSubtask] = useState("");
  const [deletePrompt, setDeletePrompt] = useState(false);
  /** null follows the number of repeat days. */
  const [goal, setGoal] = useState<number | null>(null);
  const onReminders = useCallback((offsets: number[]) => setReminders(offsets), []);

  useEffect(() => {
    if (!open) return;
    setName(habit?.name ?? "");
    setDays(initialDays(habit));
    setColor(habit?.color ?? HABIT_COLOR);
    setShowColors(false);
    setTime(habit?.scheduledTime ?? "");
    const duration = durationInputParts(habit?.durationMinutes);
    setDurationValue(duration.value);
    setDurationUnit(duration.unit);
    setReminders(habit ? reminderOffsets(habit) : []);
    setOpenDetail(null);
    setSubtasks(habit?.subtasks ?? []);
    setNewSubtask("");
    setDeletePrompt(false);
    setGoal(habit?.weeklyGoal ?? null);
  }, [open, habit]);

  if (!open) return null;

  const weekStartsMonday = state.settings.weekStartsMonday;
  const durationMinutes = durationToMinutes(durationValue, durationUnit);
  const canSave = name.trim().length > 0 && days.length > 0;
  const shownGoal = Math.min(7, Math.max(1, goal ?? days.length));
  const dayOrder = weekStartsMonday ? [1, 2, 3, 4, 5, 6, 0] : EVERY_DAY;
  const today = dateKey();
  const previewDates = weekDates(today, weekStartsMonday);

  const details: { key: Detail; label: string; value?: string; empty: string }[] = [
    { key: "time", label: "Time", value: time ? formatTime(time) : undefined, empty: "Add time" },
    { key: "duration", label: "Duration", value: durationMinutes ? durationLabel(durationMinutes) : undefined, empty: "Add duration" },
    { key: "reminders", label: "Reminder", value: reminders.length ? `${formatReminder(reminders[0])}${reminders.length > 1 ? ` +${reminders.length - 1}` : ""}` : undefined, empty: "Add reminder" },
  ];

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || !days.length) return;
    const pending = newSubtask.trim();
    const steps = [...subtasks, ...(pending ? [{ id: crypto.randomUUID(), title: pending }] : [])];
    const payload = {
      name: trimmed,
      frequency: "custom" as const,
      weekdays: [...days].sort(),
      weeklyGoal: goal ?? undefined,
      scheduledTime: time || undefined,
      durationMinutes,
      ...reminderFields(reminders),
      color,
      subtasks: steps.filter((item) => item.title.trim()).map((item) => ({ ...item, title: item.title.trim() })),
      recurrenceEndDate: habit?.recurrenceEndDate,
      excludedDates: habit?.excludedDates ?? [],
      active: true,
    };
    if (habit) updateHabit(habit.id, payload);
    else addHabit(payload);
    onClose();
  }

  function toggleDay(day: number) {
    setDays((current) => current.includes(day) ? current.filter((item) => item !== day) : [...current, day].sort());
  }

  function addSubtask() {
    const title = newSubtask.trim();
    if (!title) return;
    setSubtasks((current) => [...current, { id: crypto.randomUUID(), title }]);
    setNewSubtask("");
  }

  function deleteThisOccurrence() {
    if (!habit) return;
    const target = occurrenceDate ?? dateKey();
    updateHabit(habit.id, { excludedDates: [...new Set([...(habit.excludedDates ?? []), target])] });
    onClose();
  }

  function deleteFuture() {
    if (!habit) return;
    const target = occurrenceDate ?? dateKey();
    updateHabit(habit.id, { recurrenceEndDate: addDays(target, -1) });
    onClose();
  }

  function duplicateCurrentRoutine() {
    if (!habit) return;
    const { id: _id, createdAt: _createdAt, ...copy } = habit;
    addHabit({ ...copy, excludedDates: [], recurrenceEndDate: undefined, active: true, subtasks: (copy.subtasks ?? []).map((item) => ({ ...item, id: crypto.randomUUID() })) });
    onClose();
  }

  const title = habit ? "Edit routine" : "New routine";

  return (
    <div className="sheet-backdrop" role="presentation" onMouseDown={onClose}>
      <form className="task-sheet routine-sheet" onSubmit={submit} onMouseDown={(event) => event.stopPropagation()} onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); onClose(); } }} aria-label={title}>
        <div className="sheet-top routine-top-desktop"><span className="eyebrow">{habit ? "ROUTINE" : "NEW ROUTINE"}</span><button type="button" className="sheet-close" onClick={onClose} aria-label="Close">×</button></div>
        <div className="routine-top-phone">
          <button type="button" onClick={onClose}>Cancel</button>
          <strong>{title}</strong>
          <button type="submit" className="routine-top-save" disabled={!canSave}>{habit ? "Save" : "Add"}</button>
        </div>

        <div className="sheet-body routine-body">
          <div className="routine-card routine-identity">
            <div className="routine-name-row">
              <button type="button" className="routine-color-button" style={{ background: color }} aria-label="Choose colour" aria-expanded={showColors} onClick={() => setShowColors((value) => !value)} />
              <label htmlFor="routine-name" className="sr-only">Routine name</label>
              <input id="routine-name" className="sheet-title" value={name} onChange={(event) => setName(event.target.value)} autoFocus={!habit} required autoComplete="off" placeholder="Name your routine" />
            </div>
            <div className={`routine-colors${showColors ? " open" : ""}`}><ColorSwatches value={color} onChange={(value) => { setColor(value); setShowColors(false); }} colors={HABIT_COLORS} /></div>
          </div>

          <div className="routine-card routine-repeat">
            <div className="routine-repeat-head"><span>Repeat</span><span className="routine-repeat-summary">{repeatSummary(days, weekStartsMonday)}</span></div>
            <div className="routine-days" role="group" aria-label="Repeat on">
              {dayOrder.map((day) => <button key={day} type="button" className={days.includes(day) ? "on" : ""} aria-pressed={days.includes(day)} aria-label={WEEKDAYS[day][2]} onClick={() => toggleDay(day)}>{WEEKDAYS[day][1]}</button>)}
            </div>
            <div className="routine-day-presets">
              <button type="button" onClick={() => setDays(EVERY_DAY)}>Every day</button>
              <button type="button" onClick={() => setDays(WEEKDAYS_ONLY)}>Weekdays</button>
              <button type="button" onClick={() => setDays([0, 6])}>Weekends</button>
            </div>
            {!days.length && <p className="sheet-hint error">Pick at least one day.</p>}
            <div className="routine-goal">
              <span id="routine-goal-label">Weekly goal</span>
              <div className="routine-goal-stepper" role="group" aria-labelledby="routine-goal-label">
                <button type="button" aria-label="Fewer days" disabled={shownGoal <= 1} onClick={() => setGoal(shownGoal - 1)}>−</button>
                <output aria-live="polite">{shownGoal}</output>
                <button type="button" aria-label="More days" disabled={shownGoal >= 7} onClick={() => setGoal(shownGoal + 1)}>+</button>
              </div>
              <span className="routine-goal-unit">{shownGoal === 1 ? "day" : "days"} a week</span>
            </div>

            <div className="routine-details">
              {details.map((detail) => <button key={detail.key} type="button" className={`routine-detail${detail.value ? " set" : ""}${openDetail === detail.key ? " open" : ""}`} aria-expanded={openDetail === detail.key} onClick={() => setOpenDetail((current) => current === detail.key ? null : detail.key)}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[detail.key]} /></svg>
                <span className="routine-detail-label">{detail.label}</span>
                <span className="routine-detail-value">{detail.value ?? <><span className="routine-detail-empty-desktop">{detail.empty}</span><span className="routine-detail-empty-phone">None</span></>}</span>
                <span className="routine-detail-chevron" aria-hidden="true">›</span>
              </button>)}
            </div>

            {openDetail === "time" && <div className="routine-editor">
              <label className="sr-only" htmlFor="routine-time">Time</label>
              <input id="routine-time" type="time" value={time} onChange={(event) => setTime(event.target.value)} autoFocus />
              {time && <button type="button" className="text-button" onClick={() => setTime("")}>Clear</button>}
              <small>With a time, it shows on your schedule and reminders can go off.</small>
            </div>}
            {openDetail === "duration" && <div className="routine-editor">
              <label className="sr-only" htmlFor="routine-duration">Duration</label>
              <input id="routine-duration" type="number" min="0" step="0.25" inputMode="decimal" value={durationValue} onChange={(event) => setDurationValue(event.target.value)} placeholder="Amount" autoFocus />
              <select value={durationUnit} onChange={(event) => setDurationUnit(event.target.value as DurationUnit)} aria-label="Duration unit"><option value="minutes">minutes</option><option value="hours">hours</option><option value="days">days</option></select>
              {durationValue && <button type="button" className="text-button" onClick={() => setDurationValue("")}>Clear</button>}
            </div>}
            <div className="routine-editor routine-reminders sheet-reminders" hidden={openDetail !== "reminders"}>
              <ReminderPicker key={habit?.id ?? "new"} initial={habit ? reminderOffsets(habit) : []} onChange={onReminders} />
            </div>
          </div>

          <div className="routine-section">
            <div className="routine-section-head"><span>Steps <small>(optional)</small></span><small>{subtasks.length || ""}</small></div>
            <ul className="sheet-checklist routine-card routine-steps">
              {subtasks.map((subtask) => <li key={subtask.id}>
                <span className="sheet-box" aria-hidden="true" />
                <input aria-label="Step" value={subtask.title} onChange={(event) => setSubtasks((items) => items.map((item) => item.id === subtask.id ? { ...item, title: event.target.value } : item))} onKeyDown={(event) => { if (event.key === "Backspace" && !subtask.title) { event.preventDefault(); setSubtasks((items) => items.filter((item) => item.id !== subtask.id)); } }} />
                <button type="button" className="sheet-remove" aria-label={`Remove ${subtask.title || "step"}`} onClick={() => setSubtasks((items) => items.filter((item) => item.id !== subtask.id))}>×</button>
              </li>)}
              <li>
                <span className="sheet-plus" aria-hidden="true">+</span>
                <input aria-label="Add a step" value={newSubtask} onChange={(event) => setNewSubtask(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addSubtask(); } }} placeholder="Add a step" />
              </li>
            </ul>
          </div>

          <div className="routine-section routine-preview" aria-hidden="true">
            <div className="routine-section-head"><span>This week</span></div>
            <div className="routine-preview-strip">
              {previewDates.map((date) => {
                const day = parseDateKey(date).getDay();
                const on = days.includes(day);
                return <div key={date}><small>{WEEKDAYS[day][1]}</small><span className={`${on ? "on" : "off"}${date === today ? " today" : ""}${date > today ? " ahead" : ""}`}>{on ? parseDateKey(date).getDate() : ""}</span></div>;
              })}
            </div>
          </div>
        </div>

        {deletePrompt && habit ? (
          <div className="sheet-footer delete">
            <strong>Delete repeating routine</strong>
            <p>Skip just this day, stop it from this day on, or delete it completely.</p>
            <div className="sheet-delete-actions">
              <button type="button" className="soft-button" onClick={deleteThisOccurrence}>This day only</button>
              <button type="button" className="soft-button" onClick={deleteFuture}>This day and after</button>
              <button type="button" className="danger-button" onClick={() => { deleteHabit(habit.id); onClose(); }}>Delete entire routine</button>
              <button type="button" className="ghost-button" onClick={() => setDeletePrompt(false)}>Cancel</button>
            </div>
          </div>
        ) : (
          <div className={`sheet-footer routine-footer${habit ? "" : " new"}`}>
            {habit ? <div className="sheet-secondary"><button type="button" className="text-button danger" onClick={() => setDeletePrompt(true)}>Delete</button><button type="button" className="text-button" onClick={duplicateCurrentRoutine}>Duplicate</button></div> : <span className="routine-footer-hint">Esc to close</span>}
            <div className="sheet-primary"><button type="button" className="soft-button" onClick={onClose}>Cancel</button><button className="primary-button" type="submit" disabled={!canSave}>{habit ? "Save routine" : "Add routine"}</button></div>
          </div>
        )}
      </form>
    </div>
  );
}
