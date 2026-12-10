"use client";

import { useState } from "react";
import { ENERGY, MOODS, WATER_GLASSES, checkInSummary, hasCheckIn, normalizeLife, parseSleep, sleepFromTimes, sleepLabel } from "@/lib/aurea/life";
import { parseDateKey } from "@/lib/aurea/date";
import { cycleStats, normalizeCycle, togglePeriodStart } from "@/lib/aurea/cycle";
import type { CheckIn } from "@/lib/aurea/types";
import { useAurea } from "./aurea-provider";

function useCheckIn(date: string) {
  const { state, updateLife } = useAurea();
  const life = normalizeLife(state.life);
  const entry = life.checkins[date];
  const set = (patch: Partial<CheckIn>) => updateLife((current) => ({
    ...current,
    checkins: { ...current.checkins, [date]: { ...(current.checkins[date] ?? {}), ...patch, updatedAt: new Date().toISOString() } },
  }));
  return { entry, set, life };
}

function Pills({ options, value, onChange, label }: { options: readonly string[]; value?: number; onChange: (value: number | undefined) => void; label: string }) {
  return <div className="ci-pills" role="radiogroup" aria-label={label}>{options.map((option, index) => <button type="button" role="radio" aria-checked={value === index + 1} key={option} className={value === index + 1 ? "on" : ""} onClick={() => onChange(value === index + 1 ? undefined : index + 1)}>{option}</button>)}</div>;
}

function Sleep({ value, onChange }: { value?: number; onChange: (value: number) => void }) {
  const current = value ?? 420;
  // Type the hours ("7.5", "7:30", "7h30") or use − / +.
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft == null) return;
    const minutes = parseSleep(draft);
    if (minutes != null) onChange(minutes);
    setDraft(null);
  };
  return <div className="ci-stepper">
    <button type="button" aria-label="Less sleep" onClick={() => onChange(Math.max(0, current - 15))}>−</button>
    <input className="ci-sleep-input" inputMode="decimal" aria-label="Hours slept, like 7.5 or 7:30" value={draft ?? (value == null ? "" : sleepLabel(value))} placeholder="—"
      onFocus={(event) => { setDraft(value == null ? "" : `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}`); requestAnimationFrame(() => event.target.select()); }}
      onChange={(event) => setDraft(event.target.value)} onBlur={commit} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); (event.target as HTMLInputElement).blur(); } if (event.key === "Escape") setDraft(null); }} />
    <button type="button" aria-label="More sleep" onClick={() => onChange(Math.min(16 * 60, value == null ? 420 : current + 15))}>＋</button>
  </div>;
}

function Water({ value = 0, onChange }: { value?: number; onChange: (value: number) => void }) {
  return <div className="ci-water" role="group" aria-label={`Water, ${value} of ${WATER_GLASSES} glasses`}>{Array.from({ length: WATER_GLASSES }, (_, index) => <button type="button" key={index} className={index < value ? "full" : ""} aria-label={`${index + 1} glass${index ? "es" : ""}`} onClick={() => onChange(value === index + 1 ? index : index + 1)} />)}</div>;
}

/** Everything a check-in can hold, as quiet rows. `full` adds energy, period, vitamins and the two lines. */
export function CheckInRows({ date, full }: { date: string; full?: boolean }) {
  const { entry, set, life } = useCheckIn(date);
  return <div className="ci-rows">
    <div className="ci-row"><span>Mood</span><Pills label="Mood" options={MOODS} value={entry?.mood} onChange={(mood) => set({ mood })} /></div>
    <div className="ci-row ci-sleep">
      <div className="ci-sleep-top"><span>Sleep</span><Sleep value={entry?.sleepMinutes} onChange={(sleepMinutes) => set(entry?.bedTime && entry?.wakeTime ? { sleepMinutes, bedTime: undefined, wakeTime: undefined } : { sleepMinutes })} /></div>
      <div className="ci-sleep-times">
        <label><span>Bed</span><input type="time" value={entry?.bedTime ?? ""} onChange={(event) => { const bedTime = event.target.value || undefined; const sleepMinutes = sleepFromTimes(bedTime, entry?.wakeTime); set(sleepMinutes != null ? { bedTime, sleepMinutes } : { bedTime }); }} /></label>
        <span aria-hidden="true">→</span>
        <label><span>Woke</span><input type="time" value={entry?.wakeTime ?? ""} onChange={(event) => { const wakeTime = event.target.value || undefined; const sleepMinutes = sleepFromTimes(entry?.bedTime, wakeTime); set(sleepMinutes != null ? { wakeTime, sleepMinutes } : { wakeTime }); }} /></label>
      </div>
      <small className="ci-sleep-hint">{entry?.bedTime && entry?.wakeTime ? "Worked out from your times" : "Add your times, or just set the hours"}</small>
    </div>
    <div className="ci-row"><span>Water</span><Water value={entry?.water} onChange={(water) => set({ water })} /></div>
    <label className="ci-row"><span>Steps</span><input className="ci-number" type="number" min={0} inputMode="numeric" value={entry?.steps ?? ""} onChange={(event) => set({ steps: event.target.value === "" ? undefined : Math.max(0, Math.round(Number(event.target.value))) })} placeholder="—" /></label>
    {full && <>
      <div className="ci-row"><span>Energy</span><Pills label="Energy" options={ENERGY} value={entry?.energy} onChange={(energy) => set({ energy })} /></div>
      {life.vitamins.length > 0 && <div className="ci-row"><span>Vitamins &amp; meds</span><div className="ci-pills">{life.vitamins.map((item) => { const taken = entry?.taken?.includes(item.id); return <button type="button" key={item.id} className={taken ? "on" : ""} aria-pressed={Boolean(taken)} onClick={() => set({ taken: taken ? (entry?.taken ?? []).filter((id) => id !== item.id) : [...(entry?.taken ?? []), item.id] })}>{taken ? "✓ " : ""}{item.name}</button>; })}</div></div>}
      <label className="ci-line"><span>One line about the day</span><input value={entry?.line ?? ""} onChange={(event) => set({ line: event.target.value || undefined })} placeholder="Anything worth remembering…" /></label>
      <label className="ci-line"><span>Grateful for</span><input value={entry?.grateful ?? ""} onChange={(event) => set({ grateful: event.target.value || undefined })} placeholder="One small thing…" /></label>
    </>}
  </div>;
}

/** On Today: the check-in to fill in, which folds to one line once you press Done. */
export function TodayCheckIn({ date }: { date: string }) {
  const { entry, set } = useCheckIn(date);
  const [more, setMore] = useState(false);
  const [editing, setEditing] = useState(false);
  const { life } = useCheckIn(date);
  const { state, updateSettings } = useAurea();
  const lowDay = entry?.mood != null && entry.mood <= 2 && life.lowDayIdeas.length > 0
    ? <p className="ci-low">Go gently today. Maybe: {life.lowDayIdeas.join(" · ")}</p> : null;
  if (entry?.done && !editing) {
    return <>{lowDay}<button type="button" className="ci-done" onClick={() => setEditing(true)}>
      <span className="ci-done-mark" aria-hidden="true">✓</span>
      <span><strong>Checked in</strong><small>{checkInSummary(entry) || "Tap to add details"}</small></span>
      <span className="ci-done-edit">Edit</span>
    </button></>;
  }
  return <section className="ci-card" aria-label="Daily check-in">
    <div className="ci-card-head"><h2>How are you today?</h2><small>Check-in · 20 seconds</small></div>
    <CheckInRows date={date} full={more} />
    {lowDay}
    <div className="ci-card-foot">
      <span className="ci-foot-left"><button type="button" className="text-button" onClick={() => setMore(!more)}>{more ? "− Fewer" : "＋ Energy, vitamins, a line about today"}</button>
      {!state.settings.checkInReminder && <button type="button" className="text-button" onClick={() => updateSettings({ checkInReminder: "21:00" })}>Remind me at 9 PM</button>}</span>
      <button type="button" className="primary-button" disabled={!hasCheckIn(entry)} onClick={() => { set({ done: true }); setEditing(false); setMore(false); }}>Done</button>
    </div>
  </section>;
}

/** A check-in for any day, in the side panel (to fill in a missed day). */
export function CheckInSheet({ date, onClose }: { date: string | null; onClose: () => void }) {
  if (!date) return null;
  return <div className="sheet-backdrop" role="presentation" onMouseDown={onClose}>
    <div className="task-sheet" role="dialog" aria-label="Check-in" onMouseDown={(event) => event.stopPropagation()} onKeyDown={(event) => { if (event.key === "Escape") onClose(); }}>
      <div className="sheet-top"><span className="eyebrow">CHECK-IN</span><button type="button" className="sheet-close" onClick={onClose} aria-label="Close">×</button></div>
      <div className="sheet-body"><h2 className="sheet-heading">{parseDateKey(date).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}</h2><CheckInRows date={date} full /></div>
      <div className="sheet-footer"><span /><button type="button" className="primary-button" onClick={onClose}>Done</button></div>
    </div>
  </div>;
}

/** On Today, only when turned on in Settings: cycle day and a one-tap "Period started". */
export function TodayCycle({ date }: { date: string }) {
  const { state, updateLife } = useAurea();
  if (!state.settings.showCycleOnToday) return null;
  const life = normalizeLife(state.life);
  const stats = cycleStats(life, date);
  const started = Boolean(life.cycle?.days[date]?.started);
  const next = stats ? (stats.daysUntilNext < 0 ? `period ${-stats.daysUntilNext} ${stats.daysUntilNext === -1 ? "day" : "days"} late` : stats.daysUntilNext === 0 ? "period expected today" : `next period ~${parseDateKey(stats.nextStart).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`) : "";
  return <div className="today-cycle">
    <a href="/life?tab=cycle" className="today-cycle-copy"><span className="today-cycle-dot" aria-hidden="true" />{stats ? <><strong>Cycle day {stats.cycleDay}</strong><span>{next}</span></> : <strong>Cycle</strong>}</a>
    <button type="button" className={`cy-started ${started ? "on" : ""}`} aria-pressed={started} onClick={() => updateLife((current) => ({ ...current, cycle: togglePeriodStart(normalizeCycle(current.cycle), date) }))}>{started ? "✓ " : ""}Period started</button>
  </div>;
}
