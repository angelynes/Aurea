"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { addDays, parseDateKey, zonedNow } from "@/lib/aurea/date";
import { weekStart as weekStartOf } from "@/lib/aurea/review";
import { buildGroceryList, normalizeKitchen } from "@/lib/aurea/kitchen";
import { ROOM_COLORS, choreStatus, dueDayLabel, homeSummary, normalizeHome, repeatLabel, toggleChoreDone } from "@/lib/aurea/home";
import type { Chore, HomeRoom, HomeState } from "@/lib/aurea/types";
import { AureaLogo } from "./aurea-logo";
import { useAurea } from "./aurea-provider";
import { ColorSwatches } from "./color-swatches";
import { KitchenPlanner } from "./kitchen-planner";

type Tab = "groceries" | "cleaning";

/** Home: Groceries (the list from Kitchen's meal plan) and Cleaning (chores by room). */
export function HomePage() {
  const { state, hydrated } = useAurea();
  const [tab, setTab] = useState<Tab>("groceries");

  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get("tab");
    if (param === "groceries" || param === "cleaning") { setTab(param); window.history.replaceState(null, "", "/home"); }
  }, []);

  const today = zonedNow(state.settings.timeZone).dateKey;
  const toBuy = useMemo(() => buildGroceryList(normalizeKitchen(state.kitchen), weekStartOf(today, state.settings.weekStartsMonday)).filter((line) => !line.checked).length, [state.kitchen, today, state.settings.weekStartsMonday]);
  const due = useMemo(() => normalizeHome(state.home).chores.filter((chore) => choreStatus(chore, today).isDue).length, [state.home, today]);

  if (!hydrated) return <div className="loading-screen"><span className="brand-mark"><AureaLogo size={36} />Aurea</span><p>Opening Home…</p></div>;

  const tabs = <nav className="kitchen-tabs" aria-label="Home">
    <button className={tab === "groceries" ? "active" : ""} aria-current={tab === "groceries" ? "page" : undefined} onClick={() => setTab("groceries")}>Groceries · {toBuy}</button>
    <button className={tab === "cleaning" ? "active" : ""} aria-current={tab === "cleaning" ? "page" : undefined} onClick={() => setTab("cleaning")}>Cleaning{due ? ` · ${due} due` : ""}</button>
  </nav>;

  return tab === "groceries" ? <KitchenPlanner section="groceries" tabs={tabs} /> : <Cleaning tabs={tabs} today={today} />;
}

/* ------------------------------------------------------------------ Cleaning */

type ChoreDraft = { chore?: Chore; roomId?: string };

function Cleaning({ tabs, today }: { tabs: React.ReactNode; today: string }) {
  const { state, updateHome } = useAurea();
  const home = useMemo(() => normalizeHome(state.home), [state.home]);
  const [choreSheet, setChoreSheet] = useState<ChoreDraft | null>(null);
  const [roomSheet, setRoomSheet] = useState<HomeRoom | "new" | null>(null);

  return <>
    <header className="page-header">
      <div><p className="mobile-brand"><AureaLogo size={24} />Aurea</p><span className="eyebrow">HOME</span><h1>Cleaning</h1><p className="subtitle">{homeSummary(home, today)}</p></div>
      <div className="header-actions cl-actions"><button className="primary-button" onClick={() => setChoreSheet({})}>＋ Chore</button></div>
    </header>
    {tabs}
    <div className="cl-rooms">
      {home.rooms.map((room) => {
        const chores = home.chores.filter((chore) => chore.roomId === room.id)
          .map((chore) => ({ chore, status: choreStatus(chore, today) }))
          .sort((a, b) => a.status.daysLeft - b.status.daysLeft || a.chore.name.localeCompare(b.chore.name));
        const dueCount = chores.filter(({ status }) => status.isDue).length;
        const overdue = chores.some(({ status }) => status.overdue);
        return <section key={room.id} className="cl-room" style={{ "--room": room.color } as React.CSSProperties} aria-label={room.name}>
          <div className="cl-room-head">
            <button type="button" className="cl-room-name" onClick={() => setRoomSheet(room)} aria-label={`Edit ${room.name}`}><i aria-hidden="true" />{room.name}</button>
            <span className={`cl-room-state ${dueCount ? "due" : ""} ${overdue ? "overdue" : ""}`}>{chores.length === 0 ? "No chores" : dueCount ? `${dueCount} due` : "All fresh"}</span>
          </div>
          {chores.length > 0 && <ul className="cl-chores">{chores.map(({ chore, status }) => <li key={chore.id} className={`cl-chore ${status.doneToday ? "done" : ""}`}>
            <button type="button" className={`cl-tick ${status.doneToday ? "on" : ""}`} aria-pressed={status.doneToday} aria-label={status.doneToday ? `Undo ${chore.name}` : `Mark ${chore.name} done`} onClick={() => updateHome((current) => toggleChoreDone(current, chore.id, today))}>{status.doneToday ? "✓" : ""}</button>
            <button type="button" className="cl-chore-name" onClick={() => setChoreSheet({ chore })}>{chore.name}</button>
            <span className={`cl-chore-status ${status.overdue ? "overdue" : ""}`}>{status.label}</span>
            <span className={`cl-fresh ${status.tone}`} role="meter" aria-label={`${chore.name} freshness`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(status.freshness * 100)}><i style={{ width: `${status.freshness * 100}%` }} /></span>
          </li>)}</ul>}
          <button type="button" className="cl-add" onClick={() => setChoreSheet({ roomId: room.id })}>＋ Add chore</button>
        </section>;
      })}
      <button type="button" className="cl-room cl-room-new" onClick={() => setRoomSheet("new")}><span aria-hidden="true">＋</span>Add a room</button>
    </div>
    {choreSheet && <ChoreSheet draft={choreSheet} home={home} today={today} onClose={() => setChoreSheet(null)} />}
    {roomSheet && <RoomSheet room={roomSheet === "new" ? null : roomSheet} home={home} onClose={() => setRoomSheet(null)} />}
  </>;
}

/* ------------------------------------------------------------------ sheets */

function Sheet({ eyebrow, onClose, onSubmit, children, footer }: { eyebrow: string; onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void; children: React.ReactNode; footer: React.ReactNode }) {
  return <div className="sheet-backdrop" role="presentation" onMouseDown={onClose}>
    <form className="task-sheet" onSubmit={onSubmit} onMouseDown={(event) => event.stopPropagation()} onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); onClose(); } }} aria-label={eyebrow}>
      <div className="sheet-top"><span className="eyebrow">{eyebrow}</span><button type="button" className="sheet-close" onClick={onClose} aria-label="Close">×</button></div>
      <div className="sheet-body">{children}</div>
      <div className="sheet-footer">{footer}</div>
    </form>
  </div>;
}

type RepeatMode = "days" | "weekly" | "monthly";
type LastDoneChoice = "today" | "lastweek" | "date";

function ChoreSheet({ draft, home, today, onClose }: { draft: ChoreDraft; home: HomeState; today: string; onClose: () => void }) {
  const { updateHome } = useAurea();
  const chore = draft.chore;
  const [name, setName] = useState(chore?.name ?? "");
  const [roomId, setRoomId] = useState(chore?.roomId ?? draft.roomId ?? home.rooms[0]?.id ?? "");
  const [everyDays, setEveryDays] = useState(chore?.everyDays ?? 7);
  const [mode, setMode] = useState<RepeatMode>(chore ? (chore.everyDays === 7 ? "weekly" : chore.everyDays === 30 ? "monthly" : "days") : "weekly");
  const [choice, setChoice] = useState<LastDoneChoice>(chore?.lastDone ? (chore.lastDone === today ? "today" : chore.lastDone === addDays(today, -7) ? "lastweek" : "date") : "today");
  const [pickedDate, setPickedDate] = useState(chore?.lastDone ?? addDays(today, -1));
  const [showOnToday, setShowOnToday] = useState(chore?.showOnToday ?? true);
  const [newRoom, setNewRoom] = useState<string | null>(null);
  const [rooms, setRooms] = useState(home.rooms);

  const lastDone = choice === "today" ? today : choice === "lastweek" ? addDays(today, -7) : pickedDate;
  const due = addDays(lastDone, everyDays);
  const dueText = due <= today ? (due === today ? "So it's due today" : "So it's due now") : `So it's ${chore ? "next" : "first"} due ${dueDayLabel(due, today)}`;
  const canSave = name.trim().length > 0 && Boolean(roomId) && everyDays >= 1 && Boolean(lastDone) && lastDone <= today;

  function pickMode(next: RepeatMode) {
    setMode(next);
    if (next === "weekly") setEveryDays(7);
    if (next === "monthly") setEveryDays(30);
  }

  function addRoom(event?: FormEvent) {
    event?.preventDefault();
    const label = newRoom?.trim();
    if (!label) { setNewRoom(null); return; }
    const existing = rooms.find((room) => room.name.toLowerCase() === label.toLowerCase());
    if (existing) { setRoomId(existing.id); setNewRoom(null); return; }
    const room: HomeRoom = { id: crypto.randomUUID(), name: label, color: ROOM_COLORS[rooms.length % ROOM_COLORS.length] };
    setRooms([...rooms, room]);
    setRoomId(room.id);
    setNewRoom(null);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave) return;
    const addedRooms = rooms.filter((room) => !home.rooms.some((existing) => existing.id === room.id));
    const next: Chore = { id: chore?.id ?? crypto.randomUUID(), name: name.trim(), roomId, everyDays: Math.round(everyDays), lastDone, showOnToday, createdAt: chore?.createdAt ?? new Date().toISOString() };
    updateHome((current) => ({ ...current, rooms: [...current.rooms, ...addedRooms], chores: chore ? current.chores.map((item) => item.id === chore.id ? next : item) : [...current.chores, next] }));
    onClose();
  }

  function remove() {
    if (!chore || !confirm(`Delete “${chore.name}”?`)) return;
    updateHome((current) => ({ ...current, chores: current.chores.filter((item) => item.id !== chore.id), history: current.history.filter((log) => log.choreId !== chore.id) }));
    onClose();
  }

  return <Sheet eyebrow={chore ? "CHORE" : "NEW CHORE"} onClose={onClose} onSubmit={submit} footer={<>
    {chore ? <button type="button" className="text-button danger" onClick={remove}>Delete</button> : <span />}
    <div className="sheet-primary"><button type="button" className="soft-button" onClick={onClose}>Cancel</button><button className="primary-button" type="submit" disabled={!canSave}>{chore ? "Save" : "Add chore"}</button></div>
  </>}>
    <label htmlFor="chore-name" className="sr-only">Chore</label>
    <input id="chore-name" className="sheet-title" value={name} onChange={(event) => setName(event.target.value)} placeholder="Wipe counters, change sheets…" autoFocus={!chore} required autoComplete="off" />

    <div className="cl-sheet-section">
      <span className="cl-sheet-label" id="chore-room-label">Room</span>
      <div className="cl-room-pills" role="radiogroup" aria-labelledby="chore-room-label">
        {rooms.map((room) => <button type="button" key={room.id} role="radio" aria-checked={roomId === room.id} className={roomId === room.id ? "on" : ""} style={{ "--room": room.color } as React.CSSProperties} onClick={() => setRoomId(room.id)}><i aria-hidden="true" />{room.name}</button>)}
        {newRoom === null ? <button type="button" className="cl-room-pill-add" onClick={() => setNewRoom("")}>＋ Room</button>
          : <input className="cl-room-input" autoFocus value={newRoom} aria-label="New room" placeholder="Room name" onChange={(event) => setNewRoom(event.target.value)} onBlur={() => addRoom()} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addRoom(); } if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); setNewRoom(null); } }} />}
      </div>
    </div>

    <div className="cl-sheet-section">
      <span className="cl-sheet-label" id="chore-repeat-label">Repeats</span>
      <div className="cl-segment" role="radiogroup" aria-labelledby="chore-repeat-label">
        {([["days", "Every few days"], ["weekly", "Weekly"], ["monthly", "Monthly"]] as const).map(([value, label]) => <button type="button" key={value} role="radio" aria-checked={mode === value} className={mode === value ? "on" : ""} onClick={() => pickMode(value)}>{label}</button>)}
      </div>
      {mode === "days" && <label className="cl-every">Every <input type="number" min={1} max={365} inputMode="numeric" value={everyDays} onChange={(event) => setEveryDays(Math.max(1, Math.min(365, Math.round(Number(event.target.value) || 1))))} aria-label="Days between" /> {everyDays === 1 ? "day" : "days"}</label>}
      {mode !== "days" && <small className="cl-sheet-hint">{repeatLabel(everyDays)}, every {everyDays} days</small>}
    </div>

    <div className="cl-sheet-section">
      <span className="cl-sheet-label" id="chore-last-label">Last done</span>
      <div className="cl-segment" role="radiogroup" aria-labelledby="chore-last-label">
        {([["today", "Today"], ["lastweek", "Last week"], ["date", "Pick a date"]] as const).map(([value, label]) => <button type="button" key={value} role="radio" aria-checked={choice === value} className={choice === value ? "on" : ""} onClick={() => setChoice(value)}>{label}</button>)}
      </div>
      {choice === "date" && <input className="cl-date" type="date" value={pickedDate} max={today} onChange={(event) => setPickedDate(event.target.value)} aria-label="Last done on" />}
      <small className="cl-sheet-hint cl-due-hint">{lastDone > today ? "Pick a day that's not in the future." : `${dueText}.`}</small>
    </div>

    <div className="cl-sheet-section cl-switch-row">
      <span><strong>Show on Today when due</strong><small>It appears under your Schedule on the day it&apos;s due</small></span>
      <button type="button" role="switch" aria-checked={showOnToday} aria-label="Show on Today when due" className={`st-switch ${showOnToday ? "on" : ""}`} onClick={() => setShowOnToday(!showOnToday)}><span /></button>
    </div>
    {chore?.lastDone && <p className="cl-sheet-hint">Last done {parseDateKey(chore.lastDone).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}.</p>}
  </Sheet>;
}

function RoomSheet({ room, home, onClose }: { room: HomeRoom | null; home: HomeState; onClose: () => void }) {
  const { updateHome } = useAurea();
  const [name, setName] = useState(room?.name ?? "");
  const [color, setColor] = useState(room?.color ?? ROOM_COLORS[home.rooms.length % ROOM_COLORS.length]);
  const choreCount = room ? home.chores.filter((chore) => chore.roomId === room.id).length : 0;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const label = name.trim();
    if (!label) return;
    if (room) updateHome((current) => ({ ...current, rooms: current.rooms.map((item) => item.id === room.id ? { ...item, name: label, color } : item) }));
    else updateHome((current) => ({ ...current, rooms: [...current.rooms, { id: crypto.randomUUID(), name: label, color }] }));
    onClose();
  }

  function remove() {
    if (!room) return;
    if (!confirm(choreCount ? `Delete ${room.name} and its ${choreCount} ${choreCount === 1 ? "chore" : "chores"}?` : `Delete ${room.name}?`)) return;
    const gone = new Set(home.chores.filter((chore) => chore.roomId === room.id).map((chore) => chore.id));
    updateHome((current) => ({ rooms: current.rooms.filter((item) => item.id !== room.id), chores: current.chores.filter((chore) => !gone.has(chore.id)), history: current.history.filter((log) => !gone.has(log.choreId)) }));
    onClose();
  }

  return <Sheet eyebrow={room ? "ROOM" : "NEW ROOM"} onClose={onClose} onSubmit={submit} footer={<>
    {room ? <button type="button" className="text-button danger" onClick={remove}>Delete room</button> : <span />}
    <div className="sheet-primary"><button type="button" className="soft-button" onClick={onClose}>Cancel</button><button className="primary-button" type="submit" disabled={!name.trim()}>{room ? "Save" : "Add room"}</button></div>
  </>}>
    <label htmlFor="room-name" className="sr-only">Room name</label>
    <input id="room-name" className="sheet-title" value={name} onChange={(event) => setName(event.target.value)} placeholder="Laundry, Office, Balcony…" autoFocus required autoComplete="off" />
    <div className="sheet-rows"><div className="sheet-row stacked"><span>Colour</span><ColorSwatches value={color} onChange={setColor} colors={ROOM_COLORS} /></div></div>
  </Sheet>;
}
