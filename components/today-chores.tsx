"use client";

import Link from "next/link";
import { useMemo } from "react";
import { choresForToday, normalizeHome, toggleChoreDone } from "@/lib/aurea/home";
import { useAurea } from "./aurea-provider";

/** Today, under the Schedule: chores due today or overdue that are set to show here. Hidden when none are. */
export function TodayChores({ today }: { today: string }) {
  const { state, updateHome } = useAurea();
  const home = useMemo(() => normalizeHome(state.home), [state.home]);
  const rows = choresForToday(home, today);
  if (!rows.length) return null;
  const roomsById = new Map(home.rooms.map((room) => [room.id, room]));
  const left = rows.filter(({ status }) => !status.doneToday).length;
  return <section className="today-chores" aria-label="Chores">
    <div className="today-chores-head"><span className="eyebrow">CHORES · {left ? `${left} DUE` : "ALL DONE"}</span><Link href="/home?tab=cleaning">Open Cleaning →</Link></div>
    <ul>{rows.map(({ chore, status }) => { const room = roomsById.get(chore.roomId); return <li key={chore.id} className={status.doneToday ? "done" : ""}>
      <button type="button" className={`cl-tick ${status.doneToday ? "on" : ""}`} aria-pressed={status.doneToday} aria-label={status.doneToday ? `Undo ${chore.name}` : `Mark ${chore.name} done`} onClick={() => updateHome((current) => toggleChoreDone(current, chore.id, today))}>{status.doneToday ? "✓" : ""}</button>
      <span className="today-chore-name">{chore.name}</span>
      {room && <span className="today-chore-room" style={{ "--room": room.color } as React.CSSProperties}>{room.name}</span>}
      <span className={`today-chore-when ${status.overdue ? "late" : ""}`}>{status.doneToday ? "Done" : status.overdue ? `${-status.daysLeft} ${status.daysLeft === -1 ? "day" : "days"} late` : "Today"}</span>
    </li>; })}</ul>
  </section>;
}
