import { describe, expect, it } from "vitest";
import { habitScheduledStreak, habitsForWeek, habitWeeklyGoal, habitWeekRow, repeatSummary, weekDates } from "@/lib/aurea/habit-week";
import { makeHabit } from "./factories";

// 2026-10-19 is a Monday; "today" is Thursday 2026-10-22.
const today = "2026-10-22";
const week = weekDates(today, true);

describe("weekDates", () => {
  it("starts on Monday or Sunday per the setting", () => {
    expect(week).toEqual(["2026-10-19", "2026-10-20", "2026-10-21", "2026-10-22", "2026-10-23", "2026-10-24", "2026-10-25"]);
    expect(weekDates(today, false)[0]).toBe("2026-10-18");
    expect(weekDates("2026-10-25", true)[0]).toBe("2026-10-19");
  });
});

describe("habitWeekRow", () => {
  it("marks done, missed, off and upcoming days and counts only scheduled ones", () => {
    const habit = makeHabit("h", { weekdays: [1, 2, 3, 4, 5] });
    const row = habitWeekRow(habit, ["2026-10-19", "2026-10-21"], week, today);
    expect(row.days.map((day) => day.state)).toEqual(["done", "missed", "done", "missed", "upcoming", "upcoming", "upcoming"]);
    expect(row.days.map((day) => day.toggleable)).toEqual([true, true, true, true, false, false, false]);
    expect(row.done).toBe(2);
    expect(row.scheduled).toBe(4);
  });

  it("shows unscheduled days as off, but keeps a check made on one", () => {
    const habit = makeHabit("h", { weekdays: [1, 3] });
    const row = habitWeekRow(habit, ["2026-10-20"], week, today);
    expect(row.days.slice(0, 4).map((day) => day.state)).toEqual(["missed", "done", "missed", "off"]);
  });

  it("leaves days before the habit existed neutral and outside the count", () => {
    const habit = makeHabit("h", { createdAt: "2026-10-21T09:00:00.000Z" });
    const row = habitWeekRow(habit, [], week, today);
    expect(row.days.slice(0, 4).map((day) => day.state)).toEqual(["early", "early", "missed", "missed"]);
    expect(row.days[0].toggleable).toBe(true);
    expect(row.scheduled).toBe(2);
  });
});

describe("habitScheduledStreak", () => {
  it("skips unscheduled days and doesn't break on an unchecked today", () => {
    const habit = makeHabit("h", { weekdays: [1, 3, 5] });
    // Fri 16, Mon 19, Wed 21 done; today Thu 22 is off anyway.
    expect(habitScheduledStreak(habit, ["2026-10-16", "2026-10-19", "2026-10-21"], today)).toBe(3);
  });

  it("stops at the first missed scheduled day", () => {
    const habit = makeHabit("h");
    expect(habitScheduledStreak(habit, ["2026-10-19", "2026-10-21", "2026-10-22"], today)).toBe(2);
    expect(habitScheduledStreak(habit, ["2026-10-20", "2026-10-21"], today)).toBe(2);
    expect(habitScheduledStreak(habit, [], today)).toBe(0);
  });

  it("counts days filled in from before the routine was added", () => {
    const habit = makeHabit("h", { createdAt: "2026-10-22T09:00:00.000Z" });
    expect(habitScheduledStreak(habit, ["2026-10-19", "2026-10-20", "2026-10-21", "2026-10-22"], today)).toBe(4);
    const weekdaysOnly = makeHabit("w", { weekdays: [1, 2, 3, 4, 5], createdAt: "2026-10-22T09:00:00.000Z" });
    // Fri 16 and Mon 19 to Wed 21 filled in later; the weekend in between doesn't break it.
    expect(habitScheduledStreak(weekdaysOnly, ["2026-10-16", "2026-10-19", "2026-10-20", "2026-10-21"], today)).toBe(4);
  });
});

describe("habitsForWeek", () => {
  it("keeps habits scheduled or checked at least once this week", () => {
    const weekly = makeHabit("sat", { weekdays: [6] });
    const paused = makeHabit("paused", { active: false });
    const ended = makeHabit("ended", { recurrenceEndDate: "2026-10-10" });
    expect(habitsForWeek([weekly, paused, ended], {}, week).map((habit) => habit.id)).toEqual(["sat"]);
    expect(habitsForWeek([paused], { paused: ["2026-10-20"] }, week).map((habit) => habit.id)).toEqual(["paused"]);
  });
});

describe("repeatSummary", () => {
  it("names common patterns and lists the rest in week order", () => {
    expect(repeatSummary([0, 1, 2, 3, 4, 5, 6])).toBe("Every day");
    expect(repeatSummary([5, 1, 3, 2, 4])).toBe("Weekdays");
    expect(repeatSummary([6, 0])).toBe("Weekends");
    expect(repeatSummary([0, 5, 1, 3])).toBe("Mon, Wed, Fri, Sun");
    expect(repeatSummary([0, 5, 1, 3], false)).toBe("Sun, Mon, Wed, Fri");
    expect(repeatSummary([])).toBe("No days");
  });
});

describe("habitWeeklyGoal", () => {
  it("uses the routine's goal, else one per repeat day, kept between 1 and 7", () => {
    expect(habitWeeklyGoal(makeHabit("h"))).toBe(7);
    expect(habitWeeklyGoal(makeHabit("h", { weekdays: [1, 3, 5] }))).toBe(3);
    expect(habitWeeklyGoal(makeHabit("h", { weeklyGoal: 4 }))).toBe(4);
    expect(habitWeeklyGoal(makeHabit("h", { weeklyGoal: 12 }))).toBe(7);
    expect(habitWeeklyGoal(makeHabit("h", { weeklyGoal: 0 }))).toBe(1);
  });

  it("is what the week row counts toward", () => {
    const habit = makeHabit("h", { weeklyGoal: 4 });
    const row = habitWeekRow(habit, ["2026-10-19", "2026-10-21"], week, today);
    expect(`${row.done}/${row.goal}`).toBe("2/4");
  });
});
