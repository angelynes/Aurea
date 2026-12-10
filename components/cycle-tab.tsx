"use client";

import { FormEvent, useMemo, useRef, useState } from "react";
import { getMonthGrid, parseDateKey } from "@/lib/aurea/date";
import { FLOW_LABELS, SYMPTOMS, cycleDayKind, cycleStats, daysBetween, hasSymptoms, normalizeCycle, periodDaySet, setCycleDay, togglePeriodStart, type CycleStats } from "@/lib/aurea/cycle";
import type { CycleFlow, LifeState } from "@/lib/aurea/types";
import { useAurea } from "./aurea-provider";

const shortDate = (date: string) => parseDateKey(date).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const key = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/** Simple line icons for the symptom grid (24 × 24, drawn with the current colour). */
const ICONS: Record<string, string> = {
  cramps: "M3 13c2-5 4 5 6 0s4 5 6 0 4 5 6 0",
  headache: "M8 20v-3.5A7 7 0 1 1 17 16v4M13 6l-2 4h3l-2 4",
  bloating: "M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM12 2v2M12 20v2M2 12h2M20 12h2",
  tired: "M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z",
  moody: "M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 11a3.5 3.5 0 0 0 1 7z",
  cravings: "M8 10a4 4 0 0 1 8 0zM7 10h10l-5 11zM10 6.5V5M14 6.5V5",
  acne: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9 9.5h.01M15 11h.01M10.5 15h.01",
  backpain: "M12 3v18M9 6h6M9.5 10h5M9 14h6M9.5 18h5",
  custom: "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z",
};

/** Life → Cycle: a ring for this cycle, today's log, a month calendar and past cycles. */
export function CycleTab({ life, today }: { life: LifeState; today: string }) {
  const { state } = useAurea();
  const cycle = normalizeCycle(life.cycle);
  const stats = useMemo(() => cycleStats(life, today), [life, today]);
  const logged = useMemo(() => periodDaySet(life), [life]);
  const [selected, setSelected] = useState(today);
  const [month, setMonth] = useState(today.slice(0, 7));
  const dayCard = useRef<HTMLDivElement>(null);

  function pick(date: string) {
    setSelected(date);
    if (window.matchMedia("(max-width: 860px)").matches) dayCard.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return <div className="cy">
    <div className="cy-top">
      <section className="cy-overview" aria-label="This cycle">
        <CycleRing stats={stats} />
        <div className="cy-chips">
          <span className="cy-chip"><small>Next period</small>{stats ? `~${shortDate(stats.nextStart)}` : "—"}</span>
          <span className="cy-chip"><small>Average cycle</small>{stats ? `${stats.avgCycle} days` : "28 days"}</span>
          <span className="cy-chip"><small>Period</small>{stats ? `${stats.avgPeriod} days` : "5 days"}</span>
        </div>
        {(!stats || stats.estimate) && <p className="cy-note">{stats ? "Estimates until you've logged two cycles. After that, predictions come from your own cycles." : "Log your period and Aurea works out your cycle from there."} Only you can see this.</p>}
      </section>
      <div ref={dayCard} className="cy-day-wrap"><DayLog date={selected} today={today} life={life} /></div>
    </div>

    <div className="cy-bottom">
      <section className="cy-card cy-calendar" aria-label="Calendar">
        <MonthCalendar month={month} onMonth={setMonth} life={life} stats={stats} logged={logged} today={today} selected={selected} onPick={pick} weekStartsMonday={state.settings.weekStartsMonday} cycleDays={cycle.days} />
      </section>
      <section className="cy-card cy-past" aria-label="Past cycles">
        <span className="eyebrow">PAST CYCLES</span>
        <PastCycles stats={stats} today={today} />
      </section>
    </div>
  </div>;
}

/* ------------------------------------------------------------------ ring */

const RING = { size: 260, r: 104, stroke: 16 };

function polar(angle: number, radius = RING.r) {
  const rad = (angle - 90) * Math.PI / 180;
  return [RING.size / 2 + radius * Math.cos(rad), RING.size / 2 + radius * Math.sin(rad)];
}

function arc(from: number, to: number) {
  const [x1, y1] = polar(from);
  const [x2, y2] = polar(to);
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${RING.r} ${RING.r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

/**
 * The cycle you're in, then the predicted next period (dashed) closing the circle.
 * Day 1 is at the top; the dark dot is today.
 */
function CycleRing({ stats }: { stats: CycleStats | null }) {
  if (!stats) return <div className="cy-ring"><svg viewBox={`0 0 ${RING.size} ${RING.size}`} aria-hidden="true"><circle cx={RING.size / 2} cy={RING.size / 2} r={RING.r} className="cy-ring-track" /></svg><div className="cy-ring-center"><strong>—</strong><span>No cycle logged yet</span></div></div>;
  const length = Math.max(stats.avgCycle, stats.cycleDay);
  const total = length + stats.avgPeriod;
  const step = 360 / total;
  const gap = Math.min(1.2, step * 0.18);
  const segment = (fromDay: number, toDay: number) => arc((fromDay - 1) * step + gap, toDay * step - gap);
  const ovulationDay = daysBetween(stats.lastStart, stats.ovulation) + 1;
  const fertileFrom = Math.max(1, ovulationDay - 5), fertileTo = Math.min(length, ovulationDay + 1);
  const periodTo = Math.min(stats.currentPeriodLength, length);
  const [dotX, dotY] = polar((Math.min(stats.cycleDay, total) - 0.5) * step);
  const late = stats.daysUntilNext < 0;
  const next = late ? `Period is ${-stats.daysUntilNext} ${stats.daysUntilNext === -1 ? "day" : "days"} late` : stats.daysUntilNext === 0 ? "Period expected today" : `Next period in ~${stats.daysUntilNext} ${stats.daysUntilNext === 1 ? "day" : "days"}`;
  const label = `Cycle day ${stats.cycleDay}. ${next}. Period on days 1 to ${periodTo}, fertile window days ${fertileFrom} to ${fertileTo}.`;
  return <div className="cy-ring" role="img" aria-label={label}>
    <svg viewBox={`0 0 ${RING.size} ${RING.size}`} aria-hidden="true">
      <circle cx={RING.size / 2} cy={RING.size / 2} r={RING.r} className="cy-ring-track" />
      <path d={segment(1, periodTo)} className="cy-arc period" />
      {fertileTo >= fertileFrom && <path d={segment(fertileFrom, fertileTo)} className="cy-arc fertile" />}
      <path d={segment(length + 1, total)} className="cy-arc predicted" />
      <circle cx={dotX} cy={dotY} r={9} className="cy-ring-today" />
    </svg>
    <div className="cy-ring-center"><strong>{stats.cycleDay}</strong><span>day of your cycle</span><small className={late ? "late" : ""}>{next}</small></div>
  </div>;
}

/* ------------------------------------------------------------------ one day's log */

function DayLog({ date, today, life }: { date: string; today: string; life: LifeState }) {
  const { updateLife } = useAurea();
  const cycle = normalizeCycle(life.cycle);
  const day = cycle.days[date] ?? {};
  const [adding, setAdding] = useState(false);
  const [custom, setCustom] = useState("");
  const isToday = date === today;
  const title = parseDateKey(date).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }).toUpperCase();
  const update = (change: (current: typeof cycle) => typeof cycle) => updateLife((current) => ({ ...current, cycle: change(normalizeCycle(current.cycle)) }));
  const setDay = (patch: Parameters<typeof setCycleDay>[2]) => update((current) => setCycleDay(current, date, patch));
  const symptoms = day.symptoms ?? [];
  const toggleSymptom = (id: string) => setDay({ symptoms: symptoms.includes(id) ? symptoms.filter((item) => item !== id) : [...symptoms, id] });
  const flow = day.flow ?? 0;

  function addCustom(event: FormEvent) {
    event.preventDefault();
    const name = custom.trim();
    if (name) update((current) => {
      const exists = current.customSymptoms.some((item) => item.toLowerCase() === name.toLowerCase()) || SYMPTOMS.some((item) => item.label.toLowerCase() === name.toLowerCase());
      const id = SYMPTOMS.find((item) => item.label.toLowerCase() === name.toLowerCase())?.id ?? current.customSymptoms.find((item) => item.toLowerCase() === name.toLowerCase()) ?? name;
      const withList = exists ? current : { ...current, customSymptoms: [...current.customSymptoms, name] };
      const list = withList.days[date]?.symptoms ?? [];
      return list.includes(id) ? withList : setCycleDay(withList, date, { symptoms: [...list, id] });
    });
    setCustom("");
    setAdding(false);
  }

  const all = [...SYMPTOMS.map((item) => ({ id: item.id as string, label: item.label as string, icon: item.id as string })), ...cycle.customSymptoms.map((name) => ({ id: name, label: name, icon: "custom" }))];

  return <section className="cy-card cy-day" aria-label={`Log for ${isToday ? "today" : title}`}>
    <div className="cy-day-head">
      <span className="eyebrow">{isToday ? `TODAY · ${title}` : title}</span>
      <button type="button" className={`cy-started ${day.started ? "on" : ""}`} aria-pressed={Boolean(day.started)} onClick={() => update((current) => togglePeriodStart(current, date))}>{day.started ? "✓ " : ""}Period started {isToday ? "today" : "this day"}</button>
    </div>

    <div className="cy-field">
      <div className="cy-field-head"><span>Flow</span><strong>{FLOW_LABELS[flow]}</strong></div>
      <input type="range" className="cy-flow" min={0} max={4} step={1} value={flow} aria-valuetext={FLOW_LABELS[flow]} aria-label="Flow" onChange={(event) => setDay({ flow: Number(event.target.value) as CycleFlow || undefined })} style={{ "--flow": `${flow * 25}%` } as React.CSSProperties} />
      <div className="cy-flow-labels" aria-hidden="true">{FLOW_LABELS.map((label, index) => <button type="button" tabIndex={-1} key={label} className={index === flow ? "on" : ""} onClick={() => setDay({ flow: (index || undefined) as CycleFlow | undefined })}>{label}</button>)}</div>
    </div>

    <div className="cy-field">
      <div className="cy-field-head"><span>How you feel</span>{symptoms.length > 0 && <small>{symptoms.length} picked</small>}</div>
      <div className="cy-symptoms">
        {all.map((item) => { const on = symptoms.includes(item.id); return <button type="button" key={item.id} className={on ? "on" : ""} aria-pressed={on} onClick={() => toggleSymptom(item.id)}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[item.icon]} /></svg>
          <span>{item.label}</span>
        </button>; })}
        {adding ? <form className="cy-symptom-add" onSubmit={addCustom}><label className="sr-only" htmlFor="cy-own">Your own symptom</label><input id="cy-own" autoFocus value={custom} onChange={(event) => setCustom(event.target.value)} onBlur={() => { if (!custom.trim()) setAdding(false); }} onKeyDown={(event) => { if (event.key === "Escape") { setCustom(""); setAdding(false); } }} placeholder="e.g. Nausea" maxLength={24} /></form>
          : <button type="button" className="cy-symptom-own" onClick={() => setAdding(true)}><span aria-hidden="true">＋</span><span>Your own</span></button>}
      </div>
    </div>

    <div className="cy-field cy-energy-row">
      <span>Energy</span>
      <div className="cy-energy" role="radiogroup" aria-label="Energy, 1 to 5">{[1, 2, 3, 4, 5].map((value) => <button type="button" key={value} role="radio" aria-checked={day.energy === value} aria-label={`${value} of 5`} className={(day.energy ?? 0) >= value ? "on" : ""} onClick={() => setDay({ energy: day.energy === value ? undefined : value })} />)}</div>
    </div>
  </section>;
}

/* ------------------------------------------------------------------ calendar */

function MonthCalendar({ month, onMonth, life, stats, logged, today, selected, onPick, weekStartsMonday, cycleDays }: {
  month: string; onMonth: (month: string) => void; life: LifeState; stats: CycleStats | null; logged: Set<string>; today: string; selected: string; onPick: (date: string) => void; weekStartsMonday: boolean; cycleDays: ReturnType<typeof normalizeCycle>["days"];
}) {
  const first = parseDateKey(`${month}-01`);
  const grid = getMonthGrid(first, weekStartsMonday);
  const shift = (amount: number) => { const next = new Date(first.getFullYear(), first.getMonth() + amount, 1, 12); onMonth(key(next).slice(0, 7)); };
  const letters = (weekStartsMonday ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6]).map((day) => ["S", "M", "T", "W", "T", "F", "S"][day]);
  return <>
    <div className="cy-cal-head">
      <h3>{first.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h3>
      <div className="cy-cal-nav"><button type="button" aria-label="Previous month" onClick={() => shift(-1)}>‹</button>{month !== today.slice(0, 7) && <button type="button" className="cy-cal-today" onClick={() => onMonth(today.slice(0, 7))}>Today</button>}<button type="button" aria-label="Next month" onClick={() => shift(1)}>›</button></div>
    </div>
    <div className="cy-cal-grid" role="grid">
      {letters.map((letter, index) => <span key={index} className="cy-cal-letter" aria-hidden="true">{letter}</span>)}
      {grid.map((cell) => {
        const date = key(cell);
        const outside = date.slice(0, 7) !== month;
        const kind = cycleDayKind(life, stats, date, today, logged);
        const symptoms = hasSymptoms(cycleDays[date]);
        const future = date > today;
        const label = `${parseDateKey(date).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}${kind === "period" ? ", period" : kind === "predicted" ? ", predicted period" : kind === "fertile" ? ", fertile window" : ""}${symptoms ? ", symptoms logged" : ""}`;
        return <button type="button" key={date} className={`cy-cal-day ${kind ?? ""} ${outside ? "outside" : ""} ${date === today ? "today" : ""} ${date === selected ? "selected" : ""}`} disabled={future} aria-label={label} aria-pressed={date === selected} onClick={() => onPick(date)}>
          <span className="cy-cal-num">{cell.getDate()}</span>
          {symptoms && <i className="cy-cal-dot" aria-hidden="true" />}
        </button>;
      })}
    </div>
    <div className="cy-legend" aria-hidden="true"><span><i className="period" />Period</span><span><i className="predicted" />Predicted</span><span><i className="fertile" />Fertile window</span><span><i className="dot" />Symptoms</span></div>
  </>;
}

/* ------------------------------------------------------------------ past cycles */

function PastCycles({ stats, today }: { stats: CycleStats | null; today: string }) {
  if (!stats) return <p className="life-empty">Your cycles show here once you&apos;ve logged a period.</p>;
  const longest = Math.max(35, stats.avgCycle, stats.cycleDay, ...stats.past.map((cycle) => cycle.length));
  const rows = [
    { start: stats.lastStart, length: stats.cycleDay, periodLength: Math.min(stats.currentPeriodLength, stats.cycleDay), now: true },
    ...stats.past.map((cycle) => ({ ...cycle, now: false })),
  ];
  return <>
    <ul className="cy-past-list">{rows.map((row) => <li key={row.start}>
      <span className="cy-past-date">{row.now ? "Now" : shortDate(row.start)}<small>{row.now ? `since ${shortDate(row.start)}` : parseDateKey(row.start).getFullYear() !== parseDateKey(today).getFullYear() ? String(parseDateKey(row.start).getFullYear()) : ""}</small></span>
      <span className={`cy-past-bar ${row.now ? "now" : ""}`} aria-hidden="true"><i style={{ width: `${row.length / longest * 100}%` }}><b style={{ width: `${Math.min(1, row.periodLength / row.length) * 100}%` }} /></i></span>
      <span className="cy-past-len"><strong>{row.now ? `Day ${row.length}` : `${row.length} days`}</strong><small>Period {row.periodLength} {row.periodLength === 1 ? "day" : "days"}</small></span>
    </li>)}</ul>
    {stats.past.length === 0 && <p className="life-muted">Finished cycles appear here after your next period.</p>}
  </>;
}

export function cycleTodayLine(life: LifeState, today: string) {
  const stats = cycleStats(life, today);
  if (!stats) return null;
  const next = stats.daysUntilNext < 0 ? `period ${-stats.daysUntilNext} ${stats.daysUntilNext === -1 ? "day" : "days"} late` : `next period ~${shortDate(stats.nextStart)}`;
  return `Cycle day ${stats.cycleDay} · ${next}`;
}

