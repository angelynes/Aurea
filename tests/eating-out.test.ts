import { describe, expect, it } from "vitest";
import { findRestaurant, isPlanned, sortRestaurants, summarizeRestaurant } from "@/lib/aurea/eating-out";
import type { Restaurant, RestaurantVisit } from "@/lib/aurea/types";

const place = (id: string, name: string): Restaurant => ({ id, name, createdAt: "", updatedAt: "" });
const visit = (id: string, restaurantId: string, date: string, dishes: [string, boolean?][] = []): RestaurantVisit => ({ id, restaurantId, date, dishes: dishes.map(([name, loved], i) => ({ id: `${id}-${i}`, name, loved })), createdAt: "", updatedAt: "" });

describe("eating out", () => {
  const today = "2026-12-08";
  const restaurants = [place("a", "Tsujita"), place("b", "Bestia"), place("c", "Gjelina")];
  const visits = [
    visit("1", "a", "2026-11-01", [["Tsukemen", true], ["Gyoza"]]),
    visit("2", "a", "2026-12-02", [["tsukemen"], ["Chashu bowl", true]]),
    visit("3", "b", "2026-12-20"),
    visit("4", "c", "2026-12-08", [["Pizza"]]),
  ];

  it("counts a visit later than today as a plan, and today as eaten", () => {
    expect(isPlanned(visits[2], today)).toBe(true);
    expect(isPlanned(visits[3], today)).toBe(false);
  });
  it("finds a restaurant whatever the case or spacing", () => {
    expect(findRestaurant(restaurants, "  tsujita ")?.id).toBe("a");
    expect(findRestaurant(restaurants, "")).toBeUndefined();
  });
  it("lists your usual dishes, most ordered first, with the latest love", () => {
    const summary = summarizeRestaurant({ visits }, restaurants[0], today);
    expect(summary.eaten.map((item) => item.id)).toEqual(["2", "1"]);
    expect(summary.usual[0]).toMatchObject({ name: "tsukemen", count: 2, loved: false });
    expect(summary.usual[1]).toMatchObject({ name: "Chashu bowl", count: 1, loved: true });
  });
  it("puts upcoming plans first, then the latest visits", () => {
    expect(sortRestaurants({ restaurants, visits }, today).map((item) => item.restaurant.id)).toEqual(["b", "c", "a"]);
  });
});
