"use client";

import { useRouter } from "next/navigation";
import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { addDays, parseDateKey, zonedNow } from "@/lib/aurea/date";
import { AREAS, MOOD_COLORS, MOODS, SHELF_KINDS, areaLabel, checkInAverages, checkInSummary, cycleInfo, goalProgress, hasCheckIn, nextOccurrence, normalizeLife, shelfProgress, sleepLabel } from "@/lib/aurea/life";
import { recipeTint } from "@/lib/aurea/kitchen";
import type { ImportantDate, LifeArea, LifeGoal, LifeState, ShelfItem, Workout } from "@/lib/aurea/types";
import { AureaLogo } from "./aurea-logo";
import { useAurea } from "./aurea-provider";
import { CheckInSheet } from "./check-in";
import { CycleTab } from "./cycle-tab";
import { resizePhoto } from "./kitchen-modals";
import { CroppedPhoto, PHOTO_CENTER, PhotoEditor } from "./photo-frame";
import { parseVcardDates, vcardDateTitle, type VcardDate } from "@/lib/aurea/vcard";

type Tab = "year" | "wellness" | "cycle" | "reading" | "dates";
const TABS: { id: Tab; label: string }[] = [{ id: "year", label: "Year" }, { id: "wellness", label: "Wellness" }, { id: "cycle", label: "Cycle" }, { id: "reading", label: "Reading" }, { id: "dates", label: "Dates & memories" }];
const MONTHS = Array.from({ length: 12 }, (_, index) => new Date(2026, index, 1).toLocaleDateString(undefined, { month: "short" }));
const MONTHS_LONG = Array.from({ length: 12 }, (_, index) => new Date(2026, index, 1).toLocaleDateString(undefined, { month: "long" }));
const newId = () => crypto.randomUUID();
const nowIso = () => new Date().toISOString();
const pad = (value: number) => String(value).padStart(2, "0");
const dayLabel = (date: string) => parseDateKey(date).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

function Sheet({ eyebrow, title, onClose, onSubmit, children, actions }: { eyebrow: string; title?: string; onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void; children: React.ReactNode; actions: React.ReactNode }) {
  return <div className="sheet-backdrop" role="presentation" onMouseDown={onClose}>
    <form className="task-sheet" onSubmit={onSubmit} onMouseDown={(event) => event.stopPropagation()} onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); onClose(); } }} aria-label={title ?? eyebrow}>
      <div className="sheet-top"><span className="eyebrow">{eyebrow}</span><button type="button" className="sheet-close" onClick={onClose} aria-label="Close">×</button></div>
      <div className="sheet-body">{title && <h2 className="sheet-heading">{title}</h2>}{children}</div>
      <div className="sheet-footer">{actions}</div>
    </form>
  </div>;
}

const footer = (onClose: () => void, label: string, onDelete?: () => void) => <>{onDelete ? <button type="button" className="text-button danger" onClick={onDelete}>Delete</button> : <span />}<div className="sheet-primary"><button type="button" className="soft-button" onClick={onClose}>Cancel</button><button className="primary-button" type="submit">{label}</button></div></>;

export function LifePage() {
  const { state, hydrated, updateLife } = useAurea();
  const life = useMemo(() => normalizeLife(state.life), [state.life]);
  const today = zonedNow(state.settings.timeZone).dateKey;
  const [tab, setTab] = useState<Tab>("year");
  const [year, setYear] = useState(() => Number(today.slice(0, 4)));

  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get("tab") as Tab | null;
    if (param && TABS.some((item) => item.id === param)) { setTab(param); window.history.replaceState(null, "", "/life"); }
  }, []);

  if (!hydrated) return <div className="loading-screen"><span className="brand-mark"><AureaLogo size={36} />Aurea</span><p>Opening Life…</p></div>;

  const heading = tab === "year" ? String(year) : tab === "wellness" ? "Wellness" : tab === "cycle" ? "Cycle" : tab === "reading" ? "Reading & learning" : "Dates & memories";
  const word = life.years[String(year)]?.word;

  return <>
    <header className="page-header life-header">
      <div>
        <p className="mobile-brand"><AureaLogo size={24} />Aurea</p><span className="eyebrow">LIFE</span><h1>{heading}</h1>
        {tab === "year" ? <label className="life-word"><span>Word of the year:</span><input value={word ?? ""} onChange={(event) => updateLife((current) => ({ ...current, years: { ...current.years, [String(year)]: { ...current.years[String(year)], word: event.target.value || undefined } } }))} placeholder="choose one" aria-label="Word of the year" /></label> : <p className="subtitle">{subtitleFor(tab, life, today)}</p>}
      </div>
      {tab === "year" && <div className="header-actions"><div className="cal-segment cal-nav"><button aria-label="Previous year" onClick={() => setYear(year - 1)}>‹</button>{year !== Number(today.slice(0, 4)) && <button className="active" onClick={() => setYear(Number(today.slice(0, 4)))}>This year</button>}<button aria-label="Next year" onClick={() => setYear(year + 1)}>›</button></div></div>}
    </header>
    <nav className="kitchen-tabs" aria-label="Life">{TABS.map((item) => <button key={item.id} className={tab === item.id ? "active" : ""} onClick={() => setTab(item.id)}>{item.id === "dates" ? <>Dates<span className="tab-long"> &amp; memories</span></> : item.label}</button>)}</nav>
    {tab === "year" && <YearTab year={year} life={life} today={today} />}
    {tab === "wellness" && <WellnessTab life={life} today={today} onOpenCycle={() => setTab("cycle")} />}
    {tab === "cycle" && <CycleTab life={life} today={today} />}
    {tab === "reading" && <ReadingTab life={life} today={today} />}
    {tab === "dates" && <DatesTab life={life} today={today} />}
  </>;
}

function subtitleFor(tab: Tab, life: LifeState, today: string) {
  if (tab === "wellness") {
    const week = Array.from({ length: 7 }, (_, index) => life.checkins[addDays(today, -index)]).filter(hasCheckIn).length;
    const cycle = cycleInfo(life, today);
    return `Checked in ${week} of the last 7 days${cycle ? ` · cycle day ${cycle.day}` : ""}`;
  }
  if (tab === "cycle") {
    const cycle = cycleInfo(life, today);
    if (!cycle) return "Private to you · log a period to begin";
    const days = Math.round((parseDateKey(cycle.next).getTime() - parseDateKey(today).getTime()) / 86_400_000);
    return `Day ${cycle.day} · ${days < 0 ? `period ${-days} ${days === -1 ? "day" : "days"} late` : days === 0 ? "period expected today" : `next period in ~${days} ${days === 1 ? "day" : "days"}`}`;
  }
  if (tab === "reading") {
    const year = today.slice(0, 4);
    const goal = life.years[year]?.readingGoal ?? 12;
    const read = life.shelf.filter((item) => item.kind === "book" && item.status === "done" && item.finishedOn?.startsWith(year)).length;
    const active = life.shelf.filter((item) => item.status === "active").length;
    return `${read} of ${goal} books this year · ${active} in progress`;
  }
  const soon = life.dates.filter((item) => nextOccurrence(item, today).inDays <= 30).length;
  return `${soon} ${soon === 1 ? "date" : "dates"} in the next 30 days`;
}

/* ------------------------------------------------------------------ Year */

function YearTab({ year, life, today }: { year: number; life: LifeState; today: string }) {
  const { state, updateLife } = useAurea();
  const [editing, setEditing] = useState<LifeGoal | "new" | null>(null);
  const key = String(year);
  const info = life.years[key] ?? {};
  const goals = life.goals.filter((goal) => goal.year === year);
  const setYearInfo = (patch: Partial<typeof info>) => updateLife((current) => ({ ...current, years: { ...current.years, [key]: { ...current.years[key], ...patch } } }));
  const linkLabel = (goal: LifeGoal) => {
    if (goal.link?.kind === "project") return `Project · ${state.projects.find((project) => project.id === goal.link?.id)?.name ?? "removed"}`;
    if (goal.link?.kind === "habit") return `Routine · ${state.habits.find((habit) => habit.id === goal.link?.id)?.name ?? "removed"}`;
    if (goal.link?.kind === "reading") return "Reading goal";
    return "Set by hand";
  };
  const quarter = `Q${Math.floor((Number(today.slice(5, 7)) - 1) / 3) + 1}`;

  return <div className="life-columns">
    <section>
      <div className="life-section-head"><span className="eyebrow">GOALS · {goals.length}</span><button type="button" className="text-button" onClick={() => setEditing("new")}>＋ Add goal</button></div>
      {goals.length === 0 && <p className="life-empty">Three to five goals is plenty. Link one to a project or routine and its progress fills in by itself.</p>}
      {goals.map((goal) => { const progress = goalProgress(goal, state, life, today); return <button type="button" key={goal.id} className="life-goal" onClick={() => setEditing(goal)}>
        <span className="life-goal-area">{areaLabel(goal.area)}</span>
        <span className="life-goal-copy"><strong>{goal.title}</strong><small>{linkLabel(goal)}</small></span>
        <span className="life-goal-progress"><span className="life-bar"><i style={{ width: `${progress}%` }} /></span><small>{progress}%</small></span>
      </button>; })}

      <div className="life-section-head spaced"><span className="eyebrow">QUARTERLY CHECK-INS</span><small className="life-muted">What moved, what to drop, what's next</small></div>
      {["Q1", "Q2", "Q3", "Q4"].map((q) => <label key={q} className={`life-quarter ${String(year) === today.slice(0, 4) && q === quarter ? "current" : ""}`}><span>{q}</span><textarea rows={1} value={info.quarters?.[q] ?? ""} onChange={(event) => setYearInfo({ quarters: { ...info.quarters, [q]: event.target.value } })} placeholder={q === quarter ? "How is this quarter going?" : "—"} /></label>)}
    </section>

    <section>
      <span className="eyebrow">MONTHLY INTENTIONS</span>
      <div className="life-months">{MONTHS.map((label, index) => { const month = pad(index + 1); return <label key={month} className={`life-month ${key === today.slice(0, 4) && month === today.slice(5, 7) ? "current" : ""}`}><b>{label.toUpperCase()}</b><textarea rows={2} value={info.intentions?.[month] ?? ""} onChange={(event) => setYearInfo({ intentions: { ...info.intentions, [month]: event.target.value } })} placeholder="＋ Set intention" aria-label={`${MONTHS_LONG[index]} intention`} /></label>; })}</div>
      <p className="life-muted">This month's intention shows at the top of Today.</p>

      <span className="eyebrow spaced-top">YEAR IN PIXELS · MOOD</span>
      <div className="life-pixels" role="img" aria-label={`Mood for each day of ${year}`}>
        {MONTHS.map((label, monthIndex) => <div key={label} className="life-pixel-row"><span>{label.slice(0, 1)}</span>{Array.from({ length: 31 }, (_, dayIndex) => {
          const date = `${year}-${pad(monthIndex + 1)}-${pad(dayIndex + 1)}`;
          const valid = parseDateKey(date).getMonth() === monthIndex;
          const mood = life.checkins[date]?.mood;
          return <i key={dayIndex} title={valid ? `${dayLabel(date)}${mood ? ` · ${MOODS[mood - 1]}` : ""}` : undefined} style={{ background: !valid ? "transparent" : mood ? MOOD_COLORS[mood - 1] : date <= today ? "var(--very-light)" : "transparent", outline: valid && date > today ? "1px solid var(--line)" : undefined }} />;
        })}</div>)}
      </div>
      <p className="life-muted">One square per day from your check-ins. Darker = better day.</p>
    </section>
    {editing && <GoalSheet year={year} goal={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
  </div>;
}

function GoalSheet({ year, goal, onClose }: { year: number; goal: LifeGoal | null; onClose: () => void }) {
  const { state, updateLife } = useAurea();
  const [source, setSource] = useState(goal?.link ? `${goal.link.kind}:${goal.link.id ?? ""}` : "manual");
  const [progress, setProgress] = useState(goal?.progress ?? 0);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const title = String(data.get("title") || "").trim();
    if (!title) return;
    const [kind, id] = source.split(":");
    const next: LifeGoal = { id: goal?.id ?? newId(), year, title, area: String(data.get("area")) as LifeArea, link: kind === "manual" ? undefined : { kind: kind as "project" | "habit" | "reading", id: id || undefined }, progress: kind === "manual" ? progress : undefined, createdAt: goal?.createdAt ?? nowIso() };
    updateLife((current) => ({ ...current, goals: goal ? current.goals.map((item) => item.id === goal.id ? next : item) : [...current.goals, next] }));
    onClose();
  }
  const remove = goal ? () => { if (confirm(`Delete the goal “${goal.title}”?`)) { updateLife((current) => ({ ...current, goals: current.goals.filter((item) => item.id !== goal.id) })); onClose(); } } : undefined;
  return <Sheet eyebrow={goal ? "GOAL" : `NEW GOAL · ${year}`} onClose={onClose} onSubmit={submit} actions={footer(onClose, goal ? "Save" : "Add goal", remove)}>
    <input name="title" className="sheet-title" defaultValue={goal?.title ?? ""} placeholder="e.g. Land a data analyst role" required autoFocus={!goal} aria-label="Goal" />
    <div className="sheet-rows">
      <label className="sheet-row"><span>Area</span><select name="area" defaultValue={goal?.area ?? "growth"}>{AREAS.map((area) => <option key={area.id} value={area.id}>{area.label}</option>)}</select></label>
      <label className="sheet-row"><span>Progress from</span><select value={source} onChange={(event) => setSource(event.target.value)}>
        <option value="manual">Set by hand</option>
        <option value="reading:">Reading goal</option>
        {state.projects.filter((project) => project.status === "active").map((project) => <option key={project.id} value={`project:${project.id}`}>Project · {project.name}</option>)}
        {state.habits.filter((habit) => habit.active).map((habit) => <option key={habit.id} value={`habit:${habit.id}`}>Routine · {habit.name}</option>)}
      </select></label>
      {source === "manual" && <label className="sheet-row"><span>Progress · {progress}%</span><input type="range" min={0} max={100} step={5} value={progress} onChange={(event) => setProgress(Number(event.target.value))} /></label>}
    </div>
    <p className="sheet-hint plain">{source.startsWith("project") ? "Counts the project's finished tasks." : source.startsWith("habit") ? "Counts the days you kept the routine this year." : source.startsWith("reading") ? "Counts books finished against your reading goal." : "Slide it as you go."}</p>
  </Sheet>;
}

/* ------------------------------------------------------------------ Wellness */

function WellnessTab({ life, today, onOpenCycle }: { life: LifeState; today: string; onOpenCycle: () => void }) {
  const { updateLife } = useAurea();
  const [fillDate, setFillDate] = useState<string | null>(null);
  const [workout, setWorkout] = useState<Workout | "new" | null>(null);
  const [newVitamin, setNewVitamin] = useState("");
  const [newIdea, setNewIdea] = useState("");
  const averages = checkInAverages(life, today);
  const cycle = cycleInfo(life, today);
  const month = today.slice(0, 7);
  const workouts = life.workouts.filter((item) => item.date.startsWith(month)).sort((a, b) => b.date.localeCompare(a.date));
  const minutes = workouts.reduce((sum, item) => sum + item.minutes, 0);

  return <div className="life-columns">
    <section>
      <div className="life-section-head"><span className="eyebrow">CHECK-INS · THIS WEEK</span><a className="text-button" href="/today">Today's is on Today →</a></div>
      {Array.from({ length: 7 }, (_, index) => addDays(today, -index)).map((date) => { const entry = life.checkins[date]; const filled = hasCheckIn(entry); return <div key={date} className={`life-row life-checkin-row${filled ? " filled" : ""}`}>
        <button type="button" className="life-row-copy life-row-open" onClick={() => setFillDate(date)} aria-label={`Open the check-in for ${date === today ? "today" : dayLabel(date)}`}><strong>{date === today ? "Today" : dayLabel(date)}</strong>{entry?.line && <span className="life-day-line">{entry.line}</span>}{entry?.grateful && <span className="life-day-grateful"><b>Grateful</b>{entry.grateful}</span>}{!filled && <small>Missed</small>}</button>
        {filled ? <button type="button" className="life-row-value" onClick={() => setFillDate(date)}>{checkInSummary(entry)}</button> : <button type="button" className="soft-button small" onClick={() => setFillDate(date)}>Fill in</button>}
      </div>; })}

      <span className="eyebrow spaced-top">AVERAGES · LAST 30 DAYS</span>
      <div className="life-stats">
        <div><strong>{averages.mood ? MOODS[Math.round(averages.mood) - 1] : "—"}</strong><small>usual mood</small></div>
        <div><strong>{averages.sleep != null ? sleepLabel(Math.round(averages.sleep)) : "—"}</strong><small>sleep</small></div>
        <div><strong>{averages.steps != null ? Math.round(averages.steps).toLocaleString() : "—"}</strong><small>steps a day</small></div>
        <div><strong>{averages.water != null ? averages.water.toFixed(1) : "—"}</strong><small>glasses of water</small></div>
      </div>

      <div className="life-section-head spaced"><span className="eyebrow">CYCLE</span><button type="button" className="text-button" onClick={onOpenCycle}>Open Cycle →</button></div>
      <p className="life-line">{cycle ? `Day ${cycle.day} · next period around ${parseDateKey(cycle.next).toLocaleDateString(undefined, { month: "short", day: "numeric" })} (about every ${cycle.length} days)` : "Log your period in Cycle and Aurea works out the rest."}</p>
    </section>

    <section>
      <div className="life-section-head"><span className="eyebrow">WORKOUTS · {MONTHS_LONG[Number(month.slice(5)) - 1].toUpperCase()}</span><button type="button" className="text-button" onClick={() => setWorkout("new")}>＋ Log</button></div>
      {workouts.length === 0 && <p className="life-empty">Nothing logged this month yet.</p>}
      {workouts.map((item) => <button type="button" key={item.id} className="life-row life-row-button" onClick={() => setWorkout(item)}><span className="life-row-copy"><strong>{item.type}</strong><small>{item.date === today ? "Today" : dayLabel(item.date)}{item.feel ? ` · ${item.feel}` : ""}</small></span><span className="life-row-value">{item.minutes} min</span></button>)}
      {workouts.length > 0 && <p className="life-muted">{workouts.length} {workouts.length === 1 ? "workout" : "workouts"} · {sleepLabel(minutes).replace(" 00", "")} this month</p>}

      <span className="eyebrow spaced-top">VITAMINS &amp; MEDS</span>
      <div className="life-chips">{life.vitamins.map((item) => <span key={item.id} className="life-chip">{item.name}<button type="button" aria-label={`Remove ${item.name}`} onClick={() => updateLife((current) => ({ ...current, vitamins: current.vitamins.filter((other) => other.id !== item.id) }))}>×</button></span>)}
        <form onSubmit={(event) => { event.preventDefault(); const name = newVitamin.trim(); if (name) updateLife((current) => ({ ...current, vitamins: [...current.vitamins, { id: newId(), name }] })); setNewVitamin(""); }}><input className="life-chip-input" value={newVitamin} onChange={(event) => setNewVitamin(event.target.value)} placeholder="＋ Add" aria-label="Add a vitamin or medicine" /></form></div>
      <p className="life-muted">They show as tick boxes in your check-in.</p>

      <span className="eyebrow spaced-top">ON LOW DAYS</span>
      <p className="life-muted">Your own list. It shows on Today when you check in as Low or Meh.</p>
      <div className="life-chips">{life.lowDayIdeas.map((idea) => <span key={idea} className="life-chip">{idea}<button type="button" aria-label={`Remove ${idea}`} onClick={() => updateLife((current) => ({ ...current, lowDayIdeas: current.lowDayIdeas.filter((other) => other !== idea) }))}>×</button></span>)}
        <form onSubmit={(event) => { event.preventDefault(); const idea = newIdea.trim(); if (idea && !life.lowDayIdeas.includes(idea)) updateLife((current) => ({ ...current, lowDayIdeas: [...current.lowDayIdeas, idea] })); setNewIdea(""); }}><input className="life-chip-input" value={newIdea} onChange={(event) => setNewIdea(event.target.value)} placeholder="＋ Add" aria-label="Add something that helps on low days" /></form></div>
    </section>
    <CheckInSheet date={fillDate} onClose={() => setFillDate(null)} />
    {workout && <WorkoutSheet workout={workout === "new" ? null : workout} today={today} onClose={() => setWorkout(null)} />}
  </div>;
}

function WorkoutSheet({ workout, today, onClose }: { workout: Workout | null; today: string; onClose: () => void }) {
  const { updateLife } = useAurea();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const type = String(data.get("type") || "").trim();
    const minutes = Number(data.get("minutes"));
    if (!type || !(minutes > 0)) return;
    const next: Workout = { id: workout?.id ?? newId(), date: String(data.get("date") || today), type, minutes, feel: String(data.get("feel") || "").trim() || undefined };
    updateLife((current) => ({ ...current, workouts: workout ? current.workouts.map((item) => item.id === workout.id ? next : item) : [...current.workouts, next] }));
    onClose();
  }
  const remove = workout ? () => { updateLife((current) => ({ ...current, workouts: current.workouts.filter((item) => item.id !== workout.id) })); onClose(); } : undefined;
  return <Sheet eyebrow={workout ? "WORKOUT" : "LOG A WORKOUT"} onClose={onClose} onSubmit={submit} actions={footer(onClose, workout ? "Save" : "Log", remove)}>
    <input name="type" className="sheet-title" defaultValue={workout?.type ?? ""} placeholder="Walk, Pilates, Yoga…" required autoFocus={!workout} list="workout-types" aria-label="Workout" />
    <datalist id="workout-types"><option value="Walk" /><option value="Run" /><option value="Pilates" /><option value="Yoga" /><option value="Gym" /><option value="Swim" /><option value="Bike" /></datalist>
    <div className="sheet-rows">
      <label className="sheet-row"><span>Day</span><input name="date" type="date" defaultValue={workout?.date ?? today} max={today} /></label>
      <label className="sheet-row"><span>Minutes</span><input name="minutes" type="number" min={1} defaultValue={workout?.minutes ?? 30} required /></label>
      <label className="sheet-row"><span>How it felt</span><input name="feel" defaultValue={workout?.feel ?? ""} placeholder="＋ Add" /></label>
    </div>
  </Sheet>;
}

/* ------------------------------------------------------------------ Reading & learning */

function ReadingTab({ life, today }: { life: LifeState; today: string }) {
  const { state, updateLife, updateNotebook } = useAurea();
  const router = useRouter();
  const [editing, setEditing] = useState<ShelfItem | "new" | null>(null);
  const [logging, setLogging] = useState<string | null>(null);
  const [logValue, setLogValue] = useState("");
  const year = today.slice(0, 4);
  const goal = life.years[year]?.readingGoal ?? 12;
  const finishedThisYear = life.shelf.filter((item) => item.status === "done" && item.finishedOn?.startsWith(year)).sort((a, b) => (b.finishedOn ?? "").localeCompare(a.finishedOn ?? ""));
  const booksRead = finishedThisYear.filter((item) => item.kind === "book").length;
  const active = life.shelf.filter((item) => item.status === "active");
  const want = life.shelf.filter((item) => item.status === "want");
  const kindLabel = (kind: ShelfItem["kind"]) => SHELF_KINDS.find((item) => item.id === kind)?.label ?? kind;
  const unit = (item: ShelfItem) => item.kind === "course" ? "module" : "page";
  const patch = (id: string, change: Partial<ShelfItem>) => updateLife((current) => ({ ...current, shelf: current.shelf.map((item) => item.id === id ? { ...item, ...change } : item) }));

  function openNotes(item: ShelfItem) {
    const exists = item.noteId && state.notebook?.notes.some((note) => note.id === item.noteId);
    let noteId = item.noteId;
    if (!exists) {
      noteId = newId();
      const created = nowIso();
      const id = noteId;
      updateNotebook((current) => {
        let folder = current.folders.find((entry) => entry.name.toLowerCase() === "reading");
        const folders = folder ? current.folders : [...current.folders, (folder = { id: newId(), name: "Reading", createdAt: created })];
        return { folders, notes: [...current.notes, { id, title: item.title, body: "", folderId: folder.id, createdAt: created, updatedAt: created }] };
      });
      patch(item.id, { noteId: id });
    }
    router.push(`/notebook?note=${noteId}`);
  }

  function saveLog(item: ShelfItem) {
    const value = Math.max(0, Math.round(Number(logValue)));
    if (Number.isFinite(value)) patch(item.id, item.total && value >= item.total ? { current: item.total } : { current: value });
    setLogging(null);
  }

  return <div className="life-columns">
    <section>
      <div className="life-section-head"><span className="eyebrow">IN PROGRESS</span><button type="button" className="text-button" onClick={() => setEditing("new")}>＋ Add</button></div>
      {active.length === 0 && <p className="life-empty">Nothing in progress. Add a book or course, or start one from your list.</p>}
      {active.map((item) => { const progress = shelfProgress(item); return <article key={item.id} className="life-book">
        <button type="button" className="life-cover" style={{ background: recipeTint(item) }} onClick={() => setEditing(item)}>{item.title}</button>
        <div className="life-book-copy">
          <span className="life-kind">{kindLabel(item.kind).toUpperCase()}{item.projectId ? ` · ${state.projects.find((project) => project.id === item.projectId)?.name ?? ""}` : ""}</span>
          <button type="button" className="life-book-title" onClick={() => setEditing(item)}>{item.title}</button>
          {item.by && <small>{item.by}</small>}
          {item.total ? <><span className="life-bar"><i style={{ width: `${progress}%` }} /></span><small>{item.current ?? 0} of {item.total} {unit(item)}s · {progress}%</small></> : null}
          <div className="life-book-actions">
            {logging === item.id ? <form className="life-log" onSubmit={(event) => { event.preventDefault(); saveLog(item); }}><input autoFocus type="number" min={0} value={logValue} onChange={(event) => setLogValue(event.target.value)} aria-label={`Current ${unit(item)}`} /><span>{item.total ? `of ${item.total}` : unit(item)}</span><button className="soft-button small" type="submit">Save</button></form>
              : item.total ? <button type="button" className="soft-button small" onClick={() => { setLogging(item.id); setLogValue(String(item.current ?? 0)); }}>{item.kind === "course" ? "Log module" : "Log pages"}</button> : null}
            <button type="button" className="soft-button small" onClick={() => patch(item.id, { status: "done", finishedOn: today, current: item.total ?? item.current })}>Finished</button>
            <button type="button" className="text-button" onClick={() => openNotes(item)}>Notes</button>
          </div>
        </div>
      </article>; })}
    </section>

    <section>
      <label className="life-section-head"><span className="eyebrow">{year} GOAL · {booksRead} OF</span><input className="life-goal-input" type="number" min={1} max={365} value={goal} onChange={(event) => updateLife((current) => ({ ...current, years: { ...current.years, [year]: { ...current.years[year], readingGoal: Math.max(1, Number(event.target.value) || 1) } } }))} aria-label="Books to read this year" /><span className="eyebrow">BOOKS</span></label>
      <div className="life-goal-blocks" style={{ gridTemplateColumns: `repeat(${Math.min(goal, 24)}, minmax(0, 1fr))` }}>{Array.from({ length: Math.min(goal, 24) }, (_, index) => <i key={index} className={index < booksRead ? "on" : ""} />)}</div>

      <span className="eyebrow spaced-top">WANT TO</span>
      {want.length === 0 && <p className="life-empty">Books, courses, shows and podcasts you want to get to.</p>}
      {want.map((item) => <div key={item.id} className="life-row"><span className="life-kind wide">{kindLabel(item.kind).toUpperCase()}</span><button type="button" className="life-row-title" onClick={() => setEditing(item)}>{item.title}{item.by ? <small> · {item.by}</small> : null}</button><button type="button" className="text-button" onClick={() => patch(item.id, { status: "active" })}>Start</button></div>)}

      <span className="eyebrow spaced-top">FINISHED IN {year}</span>
      {finishedThisYear.length === 0 && <p className="life-empty">Nothing finished yet this year.</p>}
      {finishedThisYear.map((item) => <div key={item.id} className="life-row"><span className="life-kind wide">{kindLabel(item.kind).toUpperCase()}</span><button type="button" className="life-row-title" onClick={() => setEditing(item)}>{item.title}</button><span className="life-stars" role="radiogroup" aria-label={`Rating for ${item.title}`}>{[1, 2, 3, 4, 5].map((star) => <button type="button" role="radio" aria-checked={item.rating === star} key={star} className={(item.rating ?? 0) >= star ? "on" : ""} onClick={() => patch(item.id, { rating: item.rating === star ? undefined : star })} aria-label={`${star} star${star > 1 ? "s" : ""}`}>★</button>)}</span><small className="life-muted">{MONTHS[Number(item.finishedOn!.slice(5, 7)) - 1]}</small></div>)}
    </section>
    {editing && <ShelfSheet item={editing === "new" ? null : editing} today={today} onClose={() => setEditing(null)} />}
  </div>;
}

function ShelfSheet({ item, today, onClose }: { item: ShelfItem | null; today: string; onClose: () => void }) {
  const { state, updateLife } = useAurea();
  const [kind, setKind] = useState<ShelfItem["kind"]>(item?.kind ?? "book");
  const [status, setStatus] = useState<ShelfItem["status"]>(item?.status ?? "active");
  const counted = kind === "book" || kind === "course";
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const title = String(data.get("title") || "").trim();
    if (!title) return;
    const total = Number(data.get("total")) || undefined;
    const current = Number(data.get("current")) || undefined;
    const next: ShelfItem = { ...(item ?? {}), id: item?.id ?? newId(), kind, title, by: String(data.get("by") || "").trim() || undefined, status, total: counted ? total : undefined, current: counted ? current : undefined, finishedOn: status === "done" ? item?.finishedOn ?? today : undefined, projectId: String(data.get("projectId") || "") || undefined, createdAt: item?.createdAt ?? nowIso() };
    updateLife((life) => ({ ...life, shelf: item ? life.shelf.map((entry) => entry.id === item.id ? next : entry) : [...life.shelf, next] }));
    onClose();
  }
  const remove = item ? () => { if (confirm(`Remove “${item.title}”?`)) { updateLife((life) => ({ ...life, shelf: life.shelf.filter((entry) => entry.id !== item.id) })); onClose(); } } : undefined;
  return <Sheet eyebrow={item ? "READING & LEARNING" : "ADD TO YOUR LIST"} onClose={onClose} onSubmit={submit} actions={footer(onClose, item ? "Save" : "Add", remove)}>
    <div className="sheet-chips" role="radiogroup" aria-label="Kind">{SHELF_KINDS.map((option) => <button type="button" role="radio" aria-checked={kind === option.id} key={option.id} className={kind === option.id ? "active" : ""} onClick={() => setKind(option.id)}>{option.label}</button>)}</div>
    <input name="title" className="sheet-title" defaultValue={item?.title ?? ""} placeholder="Title" required autoFocus={!item} aria-label="Title" />
    <div className="sheet-rows">
      <label className="sheet-row"><span>{kind === "book" ? "Author" : kind === "course" ? "From" : "By"}</span><input name="by" defaultValue={item?.by ?? ""} placeholder="＋ Add" /></label>
      <div className="sheet-row"><span>Status</span><div className="sheet-pills">{(["want", "active", "done"] as const).map((value) => <button type="button" key={value} className={status === value ? "active" : ""} onClick={() => setStatus(value)}>{value === "want" ? "Want to" : value === "active" ? "In progress" : "Finished"}</button>)}</div></div>
      {counted && <label className="sheet-row"><span>{kind === "course" ? "Modules" : "Pages"}</span><input name="total" type="number" min={1} defaultValue={item?.total ?? ""} placeholder="＋ Add" /></label>}
      {counted && <label className="sheet-row"><span>{kind === "course" ? "Modules done" : "Current page"}</span><input name="current" type="number" min={0} defaultValue={item?.current ?? ""} placeholder="0" /></label>}
      <label className="sheet-row"><span>For a project</span><select name="projectId" defaultValue={item?.projectId ?? ""}><option value="">None</option>{state.projects.filter((project) => project.status === "active").map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
    </div>
  </Sheet>;
}

/* ------------------------------------------------------------------ Dates & memories */

function DatesTab({ life, today }: { life: LifeState; today: string }) {
  const { updateLife } = useAurea();
  const [editing, setEditing] = useState<ImportantDate | "new" | null>(null);
  const [month, setMonth] = useState<string | null>(null);
  const [newItem, setNewItem] = useState("");
  const [importMessage, setImportMessage] = useState("");
  const [pending, setPending] = useState<{ found: VcardDate[]; contacts: number; unread: { name: string; value: string }[] } | null>(null);
  const year = today.slice(0, 4);

  async function importContacts(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const { dates: found, contacts, unread } = parseVcardDates(await file.text());
      if (!contacts) { setImportMessage("That file doesn’t look like a contacts (.vcf) file."); return; }
      if (!found.length && !unread.length) { setImportMessage(`None of the ${contacts} contacts had a birthday or other date saved.`); return; }
      setImportMessage("");
      setPending({ found, contacts, unread });
    } catch {
      setImportMessage("That file couldn’t be read.");
    }
  }

  const dates = life.dates.map((item) => ({ item, ...nextOccurrence(item, today) })).sort((a, b) => a.inDays - b.inDays);
  const bucket = [...life.bucket].sort((a, b) => Number(Boolean(a.doneOn)) - Number(Boolean(b.doneOn)) || a.createdAt.localeCompare(b.createdAt));

  return <div className="life-columns">
    <section>
      <div className="life-section-head"><span className="eyebrow">IMPORTANT DATES</span><span className="life-head-actions"><label className="text-button life-import">Import from contacts<input type="file" accept=".vcf,text/vcard,text/x-vcard" className="sr-only" onChange={importContacts} /></label><button type="button" className="text-button" onClick={() => setEditing("new")}>＋ Add</button></span></div>
      {importMessage && <p className="life-import-note" role="status">{importMessage}</p>}
      {dates.length === 0 && <p className="life-empty">Birthdays, anniversaries, renewals. They repeat every year, show on the Calendar, and remind you on Today. Use Import from contacts to bring them in from a contacts (.vcf) file.</p>}
      {dates.map(({ item, inDays }) => <button type="button" key={item.id} className="life-date" onClick={() => setEditing(item)}>
        <b>{item.day}<small>{MONTHS[item.month - 1].toUpperCase()}</small></b>
        <span className="life-row-copy"><strong>{item.title}</strong>{item.note && <small>{item.note}</small>}</span>
        <span className="life-muted">{inDays === 0 ? "today" : inDays === 1 ? "tomorrow" : inDays <= 60 ? `in ${inDays} days` : MONTHS[item.month - 1]}</span>
      </button>)}

      <div className="life-section-head spaced"><span className="eyebrow">BUCKET LIST · {life.bucket.filter((item) => item.doneOn).length} OF {life.bucket.length}</span></div>
      {bucket.map((item) => <div key={item.id} className="life-row">
        <button type="button" className={`checkbox ${item.doneOn ? "checked" : ""}`} aria-label={`${item.doneOn ? "Undo" : "Done:"} ${item.title}`} onClick={() => updateLife((current) => ({ ...current, bucket: current.bucket.map((entry) => entry.id === item.id ? { ...entry, doneOn: entry.doneOn ? undefined : today } : entry) }))}>{item.doneOn ? "✓" : ""}</button>
        <span className={`life-row-copy ${item.doneOn ? "done" : ""}`}><strong>{item.title}</strong></span>
        {item.doneOn && <small className="life-muted">{MONTHS[Number(item.doneOn.slice(5, 7)) - 1]} {item.doneOn.slice(0, 4)}</small>}
        <button type="button" className="sheet-remove" aria-label={`Remove ${item.title}`} onClick={() => updateLife((current) => ({ ...current, bucket: current.bucket.filter((entry) => entry.id !== item.id) }))}>×</button>
      </div>)}
      <form className="life-add-line" onSubmit={(event) => { event.preventDefault(); const title = newItem.trim(); if (title) updateLife((current) => ({ ...current, bucket: [...current.bucket, { id: newId(), title, createdAt: nowIso() }] })); setNewItem(""); }}><span aria-hidden="true">＋</span><input value={newItem} onChange={(event) => setNewItem(event.target.value)} placeholder="Something to do someday" aria-label="Add to bucket list" /></form>
    </section>

    <section>
      <div className="life-section-head"><span className="eyebrow">{year} IN MONTHS</span><small className="life-muted">One photo and one line a month</small></div>
      <div className="life-memories">{MONTHS.map((label, index) => { const key = `${year}-${pad(index + 1)}`; const memory = life.months[key]; const future = key > today.slice(0, 7); return <button type="button" key={key} disabled={future} className={`life-memory ${memory?.photo ? "has-photo" : ""}`} style={{ background: memory?.photo ? undefined : future ? "transparent" : recipeTint({ id: key }) }} onClick={() => setMonth(key)} aria-label={`${MONTHS_LONG[index]}${memory?.line ? `: ${memory.line}` : ""}`}>
        {memory?.photo && <CroppedPhoto src={memory.photo} position={memory.photoPosition} zoom={memory.photoZoom} />}<span>{label.toUpperCase()}</span>
      </button>; })}</div>
      {(() => {
        // Every month's line, newest first.
        const lines = Object.entries(life.months).filter(([key, value]) => key.startsWith(year) && value.line).sort(([a], [b]) => b.localeCompare(a));
        return lines.length ? <div className="life-month-lines">{lines.map(([key, value]) => <button type="button" key={key} className="life-line serif" onClick={() => setMonth(key)}><span className="life-kind">{MONTHS[Number(key.slice(5)) - 1].toUpperCase()} · </span>{value.line}</button>)}</div> : <p className="life-muted">Tap a month to add a photo and a line.</p>;
      })()}
    </section>
    {editing && <DateSheet item={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    {month && <MonthSheet monthKey={month} onClose={() => setMonth(null)} />}
    {pending && <ImportDatesSheet found={pending.found} contacts={pending.contacts} unread={pending.unread} existing={life.dates} onClose={() => setPending(null)} onDone={(message) => { setPending(null); setImportMessage(message); }} />}
  </div>;
}

function DateSheet({ item, onClose }: { item: ImportantDate | null; onClose: () => void }) {
  const { updateLife } = useAurea();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const title = String(data.get("title") || "").trim();
    const month = Number(data.get("month"));
    const day = Number(data.get("day"));
    if (!title || !(day >= 1 && day <= 31)) return;
    const next: ImportantDate = { id: item?.id ?? newId(), title, month, day, note: String(data.get("note") || "").trim() || undefined, remindDays: Number(data.get("remindDays")) };
    updateLife((life) => ({ ...life, dates: item ? life.dates.map((entry) => entry.id === item.id ? next : entry) : [...life.dates, next] }));
    onClose();
  }
  const remove = item ? () => { updateLife((life) => ({ ...life, dates: life.dates.filter((entry) => entry.id !== item.id) })); onClose(); } : undefined;
  return <Sheet eyebrow={item ? "IMPORTANT DATE" : "NEW DATE"} onClose={onClose} onSubmit={submit} actions={footer(onClose, item ? "Save" : "Add", remove)}>
    <input name="title" className="sheet-title" defaultValue={item?.title ?? ""} placeholder="e.g. Mom’s birthday" required autoFocus={!item} aria-label="What" />
    <div className="sheet-rows">
      <label className="sheet-row"><span>Month</span><select name="month" defaultValue={item?.month ?? 1}>{MONTHS_LONG.map((label, index) => <option key={label} value={index + 1}>{label}</option>)}</select></label>
      <label className="sheet-row"><span>Day</span><input name="day" type="number" min={1} max={31} defaultValue={item?.day ?? 1} required /></label>
      <label className="sheet-row"><span>Remind me</span><select name="remindDays" defaultValue={String(item?.remindDays ?? 3)}><option value="0">On the day</option><option value="1">1 day before</option><option value="3">3 days before</option><option value="7">A week before</option><option value="14">Two weeks before</option></select></label>
      <label className="sheet-row"><span>Note</span><input name="note" defaultValue={item?.note ?? ""} placeholder="Gift ideas, plans…" /></label>
    </div>
    <p className="sheet-hint plain">Repeats every year, shows on the Calendar, and appears on Today when it's close.</p>
  </Sheet>;
}

function MonthSheet({ monthKey, onClose }: { monthKey: string; onClose: () => void }) {
  const { state, updateLife } = useAurea();
  const memory = normalizeLife(state.life).months[monthKey] ?? {};
  const [photo, setPhoto] = useState(memory.photo);
  const [position, setPosition] = useState(memory.photoPosition ?? PHOTO_CENTER);
  const [zoom, setZoom] = useState(memory.photoZoom ?? 1);
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try { setPhoto(await resizePhoto(file)); setPosition(PHOTO_CENTER); setZoom(1); setError(""); } catch { setError("That image couldn't be opened. Try a JPEG or PNG."); }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const line = String(new FormData(event.currentTarget).get("line") || "").trim() || undefined;
    updateLife((life) => ({ ...life, months: { ...life.months, [monthKey]: { line, photo, photoPosition: photo && position !== PHOTO_CENTER ? position : undefined, photoZoom: photo && zoom !== 1 ? zoom : undefined } } }));
    onClose();
  }
  const index = Number(monthKey.slice(5)) - 1;
  return <Sheet eyebrow="MEMORIES" title={`${MONTHS_LONG[index]} ${monthKey.slice(0, 4)}`} onClose={onClose} onSubmit={submit} actions={footer(onClose, "Save")}>
    <input ref={fileRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} onChange={pick} />
    {photo
      ? <PhotoEditor src={photo} position={position} zoom={zoom} onChange={(nextPosition, nextZoom) => { setPosition(nextPosition); setZoom(nextZoom); }} onChangePhoto={() => fileRef.current?.click()} onRemove={() => setPhoto(undefined)} />
      : <label className="recipe-photo-drop memory-photo-empty"><span>Add a photo for {MONTHS_LONG[index]}</span><input type="file" accept="image/*" className="sr-only" onChange={pick} /></label>}
    {error && <p className="sheet-hint error">{error}</p>}
    <input name="line" className="sheet-notes" defaultValue={memory.line ?? ""} placeholder="One line about this month…" aria-label="One line about this month" />
  </Sheet>;
}

function ImportDatesSheet({ found, contacts, unread, existing, onClose, onDone }: { found: VcardDate[]; contacts: number; unread: { name: string; value: string }[]; existing: ImportantDate[]; onClose: () => void; onDone: (message: string) => void }) {
  const { updateLife } = useAurea();
  const rows = useMemo(() => {
    const have = new Set(existing.map((item) => `${item.title.toLowerCase()}|${item.month}|${item.day}`));
    return found.map((item, index) => {
      const title = vcardDateTitle(item);
      return { ...item, key: `${index}`, title, exists: have.has(`${title.toLowerCase()}|${item.month}|${item.day}`) };
    }).sort((a, b) => a.month - b.month || a.day - b.day || a.title.localeCompare(b.title));
  }, [found, existing]);
  const [kind, setKind] = useState<"all" | VcardDate["kind"]>("all");
  const [picked, setPicked] = useState<Set<string>>(() => new Set(rows.filter((row) => !row.exists).map((row) => row.key)));
  const shown = rows.filter((row) => kind === "all" || row.kind === kind);
  const addable = shown.filter((row) => !row.exists);
  const allShownPicked = addable.length > 0 && addable.every((row) => picked.has(row.key));
  const counts = { all: rows.length, birthday: rows.filter((row) => row.kind === "birthday").length, anniversary: rows.filter((row) => row.kind === "anniversary").length, other: rows.filter((row) => row.kind === "other").length };
  const toggle = (key: string) => setPicked((current) => { const next = new Set(current); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  const toggleAll = () => setPicked((current) => { const next = new Set(current); addable.forEach((row) => allShownPicked ? next.delete(row.key) : next.add(row.key)); return next; });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const chosen = rows.filter((row) => picked.has(row.key) && !row.exists);
    if (!chosen.length) { onClose(); return; }
    updateLife((current) => ({ ...current, dates: [...current.dates, ...chosen.map((row) => ({ id: newId(), title: row.title, month: row.month, day: row.day, note: row.year ? (row.kind === "birthday" ? `Born ${row.year}` : `Since ${row.year}`) : undefined, remindDays: 3 }))] }));
    onDone(`Added ${chosen.length} ${chosen.length === 1 ? "date" : "dates"} from your contacts.`);
  }
  const KINDS = [["all", "All"], ["birthday", "Birthdays"], ["anniversary", "Anniversaries"], ["other", "Other dates"]] as const;
  return <Sheet eyebrow="IMPORT FROM CONTACTS" title={`${rows.length} ${rows.length === 1 ? "date" : "dates"} in ${contacts} contacts`} onClose={onClose} onSubmit={submit} actions={<><span className="life-muted">{picked.size} selected</span><div className="sheet-primary"><button type="button" className="soft-button" onClick={onClose}>Cancel</button><button className="primary-button" type="submit" disabled={!picked.size}>Add {picked.size || ""} {picked.size === 1 ? "date" : "dates"}</button></div></>}>
    <div className="sheet-chips" role="group" aria-label="Show">{KINDS.filter(([value]) => value === "all" || counts[value] > 0).map(([value, label]) => <button type="button" key={value} className={kind === value ? "active" : ""} aria-pressed={kind === value} onClick={() => setKind(value)}>{label} · {counts[value]}</button>)}</div>
    <div className="life-import-head"><span className="life-muted">Uncheck anything you don’t want. Each one repeats yearly with a reminder 3 days before.</span>{addable.length > 0 && <button type="button" className="text-button" onClick={toggleAll}>{allShownPicked ? "Select none" : "Select all"}</button>}</div>
    <div className="life-import-list">
      {shown.map((row) => <label key={row.key} className={`life-import-row ${row.exists ? "exists" : ""}`}>
        <input type="checkbox" checked={row.exists ? false : picked.has(row.key)} disabled={row.exists} onChange={() => toggle(row.key)} />
        <b>{row.day}<small>{MONTHS[row.month - 1].toUpperCase()}</small></b>
        <span className="life-row-copy"><strong>{row.title}</strong><small>{row.exists ? "Already in your dates" : row.year ? (row.kind === "birthday" ? `Born ${row.year}` : `Since ${row.year}`) : row.kind === "other" ? row.label : "No year saved"}</small></span>
      </label>)}
    </div>
    {unread.length > 0 && <details className="life-import-unread"><summary>{unread.length} {unread.length === 1 ? "date" : "dates"} couldn’t be read</summary><p className="life-muted">These are saved in a format Aurea doesn’t understand yet. You can add them with ＋ Add.</p><ul>{unread.map((item, index) => <li key={index}><strong>{item.name}</strong> · {item.value}</li>)}</ul></details>}
  </Sheet>;
}
