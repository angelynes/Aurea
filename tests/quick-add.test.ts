import { describe, expect, it } from "vitest";
import { parseQuickAdd } from "@/lib/aurea/quick-add";

// 2026-12-04 is a Friday.
const context = {
  today: "2026-12-04",
  categories: [{ id: "work", name: "Work" }, { id: "home", name: "Home & Family" }, { id: "errands", name: "Errands" }],
  projects: [{ id: "shop", name: "Brocoli Shop Project" }],
};
const parse = (text: string) => parseQuickAdd(text, context);

describe("parseQuickAdd", () => {
  it("reads a date, time and category and keeps the rest as the title", () => {
    expect(parse("Call dentist tomorrow 3pm #Errands")).toMatchObject({ title: "Call dentist", dueDate: "2026-12-05", scheduledTime: "15:00", categoryId: "errands" });
  });
  it("understands weekdays, next week and month names", () => {
    expect(parse("Pay rent monday").dueDate).toBe("2026-12-07");
    expect(parse("Pay rent next friday").dueDate).toBe("2026-12-11");
    expect(parse("Pay rent next monday").dueDate).toBe("2026-12-07");
    expect(parse("Pay rent friday").dueDate).toBe("2026-12-04");
    expect(parse("Plan trip next week").dueDate).toBe("2026-12-06");
    expect(parse("Holiday party dec 18").dueDate).toBe("2026-12-18");
    expect(parse("Taxes 15 april").dueDate).toBe("2027-04-15");
    expect(parse("Dentist 1/9").dueDate).toBe("2027-01-09");
  });
  it("reads time ranges and durations", () => {
    expect(parse("Deep work 9am-10:30am")).toMatchObject({ title: "Deep work", scheduledTime: "09:00", durationMinutes: 90 });
    expect(parse("Gym at 6:30pm for 1h")).toMatchObject({ title: "Gym", scheduledTime: "18:30", durationMinutes: 60 });
    expect(parse("Lunch noon")).toMatchObject({ title: "Lunch", scheduledTime: "12:00" });
  });
  it("reads ranges whose start is a bare hour", () => {
    expect(parse("Morning pages today 8-8:30am")).toMatchObject({ title: "Morning pages", scheduledTime: "08:00", durationMinutes: 30 });
    expect(parse("Standup fri 9-10:30am")).toMatchObject({ title: "Standup", scheduledTime: "09:00", durationMinutes: 90 });
    expect(parse("Call 3-4pm")).toMatchObject({ title: "Call", scheduledTime: "15:00", durationMinutes: 60 });
    expect(parse("Brunch 11-1pm")).toMatchObject({ title: "Brunch", scheduledTime: "11:00", durationMinutes: 120 });
    expect(parse("Shift 9-17:00")).toMatchObject({ title: "Shift", scheduledTime: "09:00", durationMinutes: 480 });
    expect(parse("Pick up 3 - 4 kids").scheduledTime).toBeUndefined();
  });
  it("matches multi-word categories and projects", () => {
    expect(parse("Wage calculation app @Brocoli Shop Project #Work")).toMatchObject({ title: "Wage calculation app", projectId: "shop", categoryId: "work" });
    expect(parse("Dinner with mom #Home & Family")).toMatchObject({ title: "Dinner with mom", categoryId: "home" });
    expect(parse("Email #unknown tag").title).toBe("Email #unknown tag");
  });
  it("reads repeats, and weekdays inside a repeat are not dates", () => {
    expect(parse("Water plants every day")).toMatchObject({ title: "Water plants", recurrence: "daily" });
    const sync = parse("Team sync every tue and thu 10am");
    expect(sync).toMatchObject({ title: "Team sync", recurrence: "weekly", recurrenceDays: [2, 4], scheduledTime: "10:00" });
    expect(sync.dueDate).toBeUndefined();
    expect(parse("Pay rent monthly")).toMatchObject({ title: "Pay rent", recurrence: "monthly" });
  });
  it("leaves numbers that aren't times alone", () => {
    for (const text of ["Buy 3 apples", "Read chapter 12"]) {
      const result = parse(text);
      expect(result.title).toBe(text);
      expect(result.scheduledTime).toBeUndefined();
      expect(result.dueDate).toBeUndefined();
    }
  });
});
