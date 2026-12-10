import { describe, expect, it } from "vitest";
import { choreStatus, choresForToday, dueDayLabel, emptyHome, homeSummary, normalizeHome, toggleChoreDone } from "@/lib/aurea/home";
import type { Chore, HomeState } from "@/lib/aurea/types";

const today = "2026-12-10";
const chore = (id: string, everyDays: number, lastDone?: string, extra: Partial<Chore> = {}): Chore => ({ id, name: id, roomId: "room-kitchen", everyDays, lastDone, showOnToday: true, createdAt: "2026-11-01T12:00:00.000Z", ...extra });
const home = (...chores: Chore[]): HomeState => ({ ...emptyHome(), chores });

describe("choreStatus", () => {
  it("labels and colours by how fresh a chore is", () => {
    expect(choreStatus(chore("a", 7, "2026-12-09"), today)).toMatchObject({ due: "2026-12-16", daysLeft: 6, label: "Done yesterday", tone: "fresh", isDue: false });
    expect(choreStatus(chore("b", 7, "2026-12-04"), today)).toMatchObject({ daysLeft: 1, label: "Due tomorrow", tone: "stale" });
    expect(choreStatus(chore("c", 30, "2026-11-22"), today)).toMatchObject({ daysLeft: 12, label: "In 12 days", tone: "soon" });
    expect(choreStatus(chore("d", 7, "2026-12-01"), today)).toMatchObject({ daysLeft: -2, label: "Overdue 2 days", overdue: true, isDue: true, freshness: 0 });
    expect(choreStatus(chore("e", 7, "2026-12-03"), today)).toMatchObject({ daysLeft: 0, label: "Due today", isDue: true, overdue: false });
    expect(choreStatus(chore("f", 7, today), today)).toMatchObject({ label: "Done today", freshness: 1, doneToday: true });
  });

  it("is due the day it was added when it's never been done", () => {
    expect(choreStatus(chore("g", 7), today)).toMatchObject({ due: "2026-11-01", overdue: true });
  });
});

describe("toggleChoreDone", () => {
  it("records today, then undoes it back to the last date", () => {
    const done = toggleChoreDone(home(chore("a", 7, "2026-12-01")), "a", today);
    expect(done.chores[0].lastDone).toBe(today);
    expect(done.history).toEqual([{ choreId: "a", date: today, previous: "2026-12-01" }]);
    const undone = toggleChoreDone(done, "a", today);
    expect(undone.chores[0].lastDone).toBe("2026-12-01");
    expect(undone.history).toEqual([]);
  });
});

describe("summaries", () => {
  const state = home(chore("late", 7, "2026-12-01"), chore("due", 7, "2026-12-03"), chore("fine", 7, "2026-12-09"), chore("hidden", 7, "2026-12-01", { showOnToday: false }), chore("ticked", 7, today));
  it("counts due and overdue chores", () => {
    expect(homeSummary(state, today)).toBe("3 chores due · 2 overdue");
    expect(homeSummary(home(chore("fine", 7, today)), today)).toBe("Nothing due · everything's fresh");
  });

  it("lists Today's chores: due ones that show on Today, most overdue first, then ones ticked today", () => {
    expect(choresForToday(state, today).map(({ chore: item }) => item.id)).toEqual(["late", "due", "ticked"]);
  });
});

describe("helpers", () => {
  it("names the first due day", () => {
    expect(dueDayLabel("2026-12-11", today)).toBe("tomorrow");
    expect(dueDayLabel("2026-12-12", today)).toMatch(/^this Saturday, Dec 12$/);
  });

  it("fills in older saves and keeps the starter rooms", () => {
    expect(normalizeHome(undefined).rooms.map((room) => room.name)).toEqual(["Kitchen", "Bathroom", "Bedroom", "Living room"]);
    expect(normalizeHome({ chores: [{ ...chore("a", 0), showOnToday: undefined as unknown as boolean }] }).chores[0]).toMatchObject({ everyDays: 7, showOnToday: true });
  });
});
