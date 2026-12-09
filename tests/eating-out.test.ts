import { describe, expect, it } from "vitest";
import { filterPlaces, findRestaurant, isPlanned, placeValues, sortRestaurants, summarizeRestaurant } from "@/lib/aurea/eating-out";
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

describe("restaurant ratings", () => {
  const rated = (id: string, restaurantId: string, date: string, rating?: number): RestaurantVisit => ({ id, restaurantId, date, rating, dishes: [], createdAt: "", updatedAt: "" });
  const restaurants = [place("a", "Tsujita"), place("b", "Bestia"), place("c", "Gjelina")];
  const visits = [rated("1", "a", "2026-12-06", 4), rated("2", "a", "2026-11-14", 5), rated("3", "a", "2026-10-02", 4), rated("4", "b", "2026-12-01", 5), rated("5", "c", "2026-12-01"), rated("6", "b", "2026-12-30", 1)];
  it("averages the stars of meals you had, ignoring plans and unrated visits", () => {
    expect(summarizeRestaurant({ visits }, restaurants[0], "2026-12-08")).toMatchObject({ average: 4.3, rated: 3 });
    expect(summarizeRestaurant({ visits }, restaurants[1], "2026-12-08")).toMatchObject({ average: 5, rated: 1 });
    expect(summarizeRestaurant({ visits }, restaurants[2], "2026-12-08").average).toBeUndefined();
  });
  it("sorts by best rated", () => {
    expect(sortRestaurants({ restaurants, visits }, "2026-12-08", "rating").map((item) => item.restaurant.id)).toEqual(["b", "a", "c"]);
  });
});

describe("half stars", () => {
  it("averages half-star ratings", () => {
    const v = (id: string, rating: number): RestaurantVisit => ({ id, restaurantId: "a", date: "2026-12-01", rating, dishes: [], createdAt: "", updatedAt: "" });
    expect(summarizeRestaurant({ visits: [v("1", 4.5), v("2", 0.5)] }, place("a", "Tsujita"), "2026-12-08")).toMatchObject({ average: 2.5, rated: 2 });
  });
});

describe("finding a place", () => {
  const p = (id: string, name: string, cuisine?: string, area?: string): Restaurant => ({ id, name, cuisine, area, createdAt: "", updatedAt: "" });
  const v = (id: string, restaurantId: string, rating?: number): RestaurantVisit => ({ id, restaurantId, date: "2026-12-01", rating, dishes: [], createdAt: "", updatedAt: "" });
  const restaurants = [p("a", "Tsujita", "Ramen", "Sawtelle"), p("b", "Daikokuya", "ramen ", "Little Tokyo"), p("c", "Bestia", "Italian", "Arts District"), p("d", "New spot", "Thai")];
  const visits = [v("1", "a", 4.5), v("2", "b", 3.5), v("3", "c", 4), v("4", "c", 5)];
  const list = sortRestaurants({ restaurants, visits }, "2026-12-08", "top");
  it("lists cuisines once each, most common first", () => {
    expect(placeValues(restaurants, "cuisine")).toEqual([{ name: "Ramen", count: 2 }, { name: "Italian", count: 1 }, { name: "Thai", count: 1 }]);
  });
  it("filters by cuisine, area and a minimum rating", () => {
    expect(filterPlaces(list, { cuisines: ["Ramen"] }).map((item) => item.restaurant.id)).toEqual(["a", "b"]);
    expect(filterPlaces(list, { cuisines: ["ramen"], minRating: 4 }).map((item) => item.restaurant.id)).toEqual(["a"]);
    expect(filterPlaces(list, { areas: ["Arts District"] }).map((item) => item.restaurant.id)).toEqual(["c"]);
  });
  it("sorts top and lowest rated with unrated places last", () => {
    expect(list.map((item) => item.restaurant.id)).toEqual(["c", "a", "b", "d"]);
    expect(sortRestaurants({ restaurants, visits }, "2026-12-08", "lowest").map((item) => item.restaurant.id)).toEqual(["b", "c", "a", "d"]);
    expect(sortRestaurants({ restaurants, visits }, "2026-12-08", "new")[0].restaurant.id).toBe("d");
  });
});
