import { describe, expect, it } from "vitest";
import { cycleDayKind, cycleStats, emptyCycle, periodDaySet, periods, setCycleDay, togglePeriodStart } from "@/lib/aurea/cycle";
import { emptyLife } from "@/lib/aurea/life";
import type { CycleDay, LifeState } from "@/lib/aurea/types";

const NOW = "2026-12-04T12:00:00Z";

/** A life with `flow` logged on each listed day (3 = medium unless given). */
function logged(days: Record<string, CycleDay>): LifeState {
  return { ...emptyLife(), cycle: { ...emptyCycle(), days } };
}
const run = (start: string, length: number, flow: CycleDay["flow"] = 3) => Object.fromEntries(Array.from({ length }, (_, index) => {
  const date = new Date(`${start}T12:00:00`); date.setDate(date.getDate() + index);
  return [date.toISOString().slice(0, 10), { flow }];
}));

describe("periods", () => {
  it("groups days with flow into periods; spotting alone doesn't start one", () => {
    const life = logged({ ...run("2026-11-01", 4), "2026-11-10": { flow: 1 }, ...run("2026-11-29", 5) });
    expect(periods(life)).toEqual([{ start: "2026-11-01", end: "2026-11-04", length: 4 }, { start: "2026-11-29", end: "2026-12-03", length: 5 }]);
  });

  it("keeps one period across a single missed day, and splits on 'Period started'", () => {
    expect(periods(logged({ "2026-11-01": { flow: 3 }, "2026-11-03": { flow: 2 } }))).toEqual([{ start: "2026-11-01", end: "2026-11-03", length: 3 }]);
    expect(periods(logged({ "2026-11-01": { flow: 3 }, "2026-11-02": { flow: 3, started: true } })).map((period) => period.start)).toEqual(["2026-11-01", "2026-11-02"]);
  });

  it("counts older check-ins with 'Period started'", () => {
    const life = { ...emptyLife(), checkins: { "2026-11-05": { periodStarted: true, updatedAt: NOW } } };
    expect(periods(life)).toEqual([{ start: "2026-11-05", end: "2026-11-05", length: 1 }]);
  });
});

describe("cycleStats", () => {
  it("is null before any period is logged", () => {
    expect(cycleStats(emptyLife(), "2026-12-10")).toBeNull();
  });

  it("uses 28 / 5 days as an estimate until there are two cycles", () => {
    const stats = cycleStats(logged({ ...run("2026-10-30", 4), ...run("2026-11-27", 4) }), "2026-12-10")!;
    expect(stats).toMatchObject({ estimate: true, avgCycle: 28, avgPeriod: 5, cycleCount: 1, lastStart: "2026-11-27", cycleDay: 14, nextStart: "2026-12-25", daysUntilNext: 15 });
  });

  it("averages your own cycles and periods, and predicts ovulation and the fertile window", () => {
    // Starts Oct 1, Oct 31 (30 days), Nov 28 (28 days); periods 5, 3, 4 days.
    const life = logged({ ...run("2026-10-01", 5), ...run("2026-10-31", 3), ...run("2026-11-28", 4) });
    const stats = cycleStats(life, "2026-12-10")!;
    expect(stats).toMatchObject({ estimate: false, avgCycle: 29, avgPeriod: 4, cycleDay: 13, nextStart: "2026-12-27", ovulation: "2026-12-13", fertileStart: "2026-12-08", fertileEnd: "2026-12-14" });
    expect(stats.past).toEqual([{ start: "2026-10-31", length: 28, periodLength: 3 }, { start: "2026-10-01", length: 30, periodLength: 5 }]);
  });

  it("leaves out gaps that look like missed logs", () => {
    const life = logged({ ...run("2026-06-01", 4), ...run("2026-09-01", 4), ...run("2026-09-29", 4), ...run("2026-10-27", 4) });
    expect(cycleStats(life, "2026-11-01")).toMatchObject({ avgCycle: 28, estimate: false, cycleCount: 3 });
  });

  it("goes negative when the period is late", () => {
    const stats = cycleStats(logged(run("2026-11-01", 4)), "2026-12-01")!;
    expect(stats.daysUntilNext).toBe(-2);
  });
});

describe("cycleDayKind", () => {
  const life = logged({ ...run("2026-10-30", 4), ...run("2026-11-27", 4) });
  const stats = cycleStats(life, "2026-12-10");
  const kind = (date: string) => cycleDayKind(life, stats, date, "2026-12-10");
  it("marks logged, predicted and fertile days", () => {
    expect(kind("2026-11-28")).toBe("period");
    expect(kind("2026-12-25")).toBe("predicted");
    expect(kind("2026-12-29")).toBe("predicted");
    expect(kind("2026-12-30")).toBeNull();
    // Next start Dec 25 → ovulation Dec 11 → fertile Dec 6–12.
    expect(kind("2026-12-06")).toBe("fertile");
    expect(kind("2026-12-12")).toBe("fertile");
    expect(kind("2026-12-13")).toBeNull();
    // The cycle after: start Jan 22, fertile Jan 3–9.
    expect(kind("2027-01-05")).toBe("fertile");
    expect(kind("2027-01-22")).toBe("predicted");
  });

  it("fills the days a period spans", () => {
    expect(periodDaySet(logged({ "2026-11-01": { flow: 3 }, "2026-11-03": { flow: 2 } })).has("2026-11-02")).toBe(true);
  });
});

describe("editing a day", () => {
  it("drops empty fields and empty days", () => {
    let cycle = setCycleDay(emptyCycle(), "2026-12-10", { flow: 2, symptoms: ["cramps"] });
    expect(cycle.days["2026-12-10"]).toEqual({ flow: 2, symptoms: ["cramps"] });
    cycle = setCycleDay(cycle, "2026-12-10", { flow: undefined, symptoms: [] });
    expect(cycle.days).toEqual({});
  });

  it("'Period started' adds medium flow and can be undone", () => {
    const on = togglePeriodStart(emptyCycle(), "2026-12-10");
    expect(on.days["2026-12-10"]).toEqual({ started: true, flow: 3 });
    expect(togglePeriodStart(on, "2026-12-10").days).toEqual({});
    expect(togglePeriodStart(setCycleDay(emptyCycle(), "2026-12-10", { flow: 4 }), "2026-12-10").days["2026-12-10"]).toEqual({ flow: 4, started: true });
  });
});
