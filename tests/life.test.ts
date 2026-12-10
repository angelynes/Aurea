import { describe, expect, it } from "vitest";
import { checkInAverages, checkInSummary, cycleInfo, emptyLife, goalProgress, nextOccurrence } from "@/lib/aurea/life";
import { makeHabit, makeProject, makeState, makeTask } from "./factories";

const NOW = "2026-12-04T12:00:00Z";

describe("life", () => {
  it("summarises a check-in", () => {
    expect(checkInSummary({ mood: 4, sleepMinutes: 440, water: 5, steps: 8412, updatedAt: NOW })).toBe("Good · 7 h 20 · 5 of 8 water · 8,412 steps");
  });

  it("averages the last 30 days", () => {
    const life = { ...emptyLife(), checkins: { "2026-12-04": { mood: 4, sleepMinutes: 420, updatedAt: NOW }, "2026-12-03": { mood: 2, steps: 1000, updatedAt: NOW }, "2026-10-01": { mood: 1, updatedAt: NOW } } };
    expect(checkInAverages(life, "2026-12-04")).toMatchObject({ count: 2, mood: 3, sleep: 420, steps: 1000 });
  });

  it("works out the cycle day and the next start, from older check-ins too", () => {
    // One finished cycle is too few to average, so 28 days is used.
    const life = { ...emptyLife(), checkins: { "2026-10-25": { periodStarted: true, updatedAt: NOW }, "2026-11-23": { periodStarted: true, updatedAt: NOW } } };
    expect(cycleInfo(life, "2026-12-04")).toEqual({ day: 12, length: 28, next: "2026-12-21" });
    expect(cycleInfo(emptyLife(), "2026-12-04")).toBeNull();
  });

  it("reads goal progress from projects, routines and reading", () => {
    const state = makeState({
      projects: [makeProject("job")],
      tasks: [makeTask("a", { projectId: "job", status: "completed" }), makeTask("b", { projectId: "job" })],
      habits: [makeHabit("walk", { weekdays: [0, 1, 2, 3, 4, 5, 6], createdAt: "2026-12-01T12:00:00Z" })],
      habitCompletions: { walk: ["2026-12-01", "2026-12-02", "2026-12-04"] },
    });
    const life = { ...emptyLife(), years: { "2026": { readingGoal: 4 } }, shelf: [{ id: "b1", kind: "book" as const, title: "X", status: "done" as const, finishedOn: "2026-03-01", createdAt: NOW }] };
    const goal = (link: object) => ({ id: "g", year: 2026, title: "g", area: "career" as const, link: link as never, createdAt: NOW });
    expect(goalProgress(goal({ kind: "project", id: "job" }), state, life, "2026-12-04")).toBe(50);
    expect(goalProgress(goal({ kind: "habit", id: "walk" }), state, life, "2026-12-04")).toBe(75);
    expect(goalProgress(goal({ kind: "reading" }), state, life, "2026-12-04")).toBe(25);
  });

  it("finds the next birthday, rolling into next year", () => {
    expect(nextOccurrence({ month: 12, day: 12 }, "2026-12-04")).toEqual({ date: "2026-12-12", inDays: 8 });
    expect(nextOccurrence({ month: 4, day: 3 }, "2026-12-04")).toEqual({ date: "2027-04-03", inDays: 120 });
    expect(nextOccurrence({ month: 2, day: 29 }, "2026-12-04").date).toBe("2027-02-28");
  });
});

import { dueReminders } from "@/lib/aurea/reminders";
import { createSeedState } from "@/lib/aurea/seed";

describe("check-in reminder", () => {
  it("fires at the set time only while today's check-in is empty", () => {
    const base = createSeedState();
    const state = { ...base, tasks: [], habits: [], settings: { ...base.settings, checkInReminder: "21:00" } };
    expect(dueReminders(state, "2026-12-04", 21 * 60).map((r) => r.key)).toEqual(["checkin-2026-12-04"]);
    expect(dueReminders(state, "2026-12-04", 20 * 60)).toEqual([]);
    const filled = { ...state, life: { ...emptyLife(), checkins: { "2026-12-04": { mood: 4, updatedAt: "x" } } } };
    expect(dueReminders(filled, "2026-12-04", 21 * 60)).toEqual([]);
  });
});

import { sleepFromTimes } from "@/lib/aurea/life";

describe("sleepFromTimes", () => {
  it("works across midnight and same-day naps", () => {
    expect(sleepFromTimes("23:30", "07:00")).toBe(450);
    expect(sleepFromTimes("01:15", "08:45")).toBe(450);
    expect(sleepFromTimes("23:00", undefined)).toBeUndefined();
    expect(sleepFromTimes("07:00", "07:00")).toBeUndefined();
  });
});

import { parseSleep } from "@/lib/aurea/life";

describe("parseSleep", () => {
  it("reads the ways people type hours", () => {
    expect(parseSleep("7")).toBe(420);
    expect(parseSleep("7.5")).toBe(450);
    expect(parseSleep("7,5")).toBe(450);
    expect(parseSleep("7:30")).toBe(450);
    expect(parseSleep("7h30")).toBe(450);
    expect(parseSleep("7 h 30")).toBe(450);
    expect(parseSleep("9 hours 38 min")).toBe(578);
    expect(parseSleep("45m")).toBe(45);
    expect(parseSleep("abc")).toBeUndefined();
  });
});
