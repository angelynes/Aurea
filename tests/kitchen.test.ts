import { describe, expect, it } from "vitest";
import { buildGroceryList, combineAmounts, emptyKitchen, groceryKey, guessAisle, scaleAmount } from "@/lib/aurea/kitchen";
import { merge3 } from "@/lib/aurea/merge";
import type { KitchenState, Recipe } from "@/lib/aurea/types";

const NOW = "2026-12-01T12:00:00.000Z";
const recipe = (id: string, title: string, serves: number, ingredients: [string, string?][]): Recipe => ({
  id, title, serves, ingredients: ingredients.map(([name, amount], index) => ({ id: `${id}-${index}`, name, amount })), steps: [], createdAt: NOW, updatedAt: NOW,
});

const curry = recipe("curry", "Chicken curry", 4, [["Chicken thighs", "500 g"], ["Coconut milk", "1 can"], ["Spinach", "2 cups"], ["Onion", "1"]]);
const goreng = recipe("goreng", "Nasi goreng", 2, [["Eggs", "2"], ["Onions", "1"], ["Limes", "3"]]);
const kitchen = (extra: Partial<KitchenState> = {}): KitchenState => ({
  ...emptyKitchen(),
  recipes: [curry, goreng],
  meals: [
    { id: "m1", date: "2026-12-03", slot: "dinner", recipeId: "curry", createdAt: NOW },
    { id: "m2", date: "2026-12-05", slot: "dinner", recipeId: "goreng", servings: 4, createdAt: NOW },
    { id: "m3", date: "2026-12-12", slot: "dinner", recipeId: "curry", createdAt: NOW },
  ],
  ...extra,
});

describe("grocery amounts", () => {
  it("scales numbers and leaves words alone", () => {
    expect(scaleAmount("500 g", 1.5)).toBe("750 g");
    expect(scaleAmount("½ cup", 2)).toBe("1 cup");
    expect(scaleAmount("a pinch", 2)).toBe("a pinch");
  });
  it("adds amounts with the same unit and lists different ones", () => {
    expect(combineAmounts(["1 can", "2 cans"])).toBe("3 can");
    expect(combineAmounts(["500 g", "1 kg"])).toBe("500 g + 1 kg");
    expect(combineAmounts(["1", "2"])).toBe("3");
    expect(combineAmounts([undefined, ""])).toBeUndefined();
  });
  it("matches singular and plural names", () => {
    expect(groceryKey("Onions")).toBe(groceryKey("onion"));
    expect(groceryKey("Tomatoes")).toBe("tomato");
    expect(groceryKey("Limes")).toBe("lime");
  });
  it("guesses a sensible aisle", () => {
    expect(guessAisle("Spinach")).toBe("produce");
    expect(guessAisle("Chicken thighs")).toBe("meat");
    expect(guessAisle("Coconut milk")).toBe("pantry");
    expect(guessAisle("Curry paste")).toBe("pantry");
    expect(guessAisle("Eggs")).toBe("dairy");
    expect(guessAisle("Dish soap")).toBe("household");
  });

  it("matches whole words, so a word inside another doesn't mislead it", () => {
    expect(guessAisle("Shampoo")).toBe("household");
    expect(guessAisle("Meat")).toBe("meat");
    expect(guessAisle("Eggplant")).toBe("produce");
    expect(guessAisle("Half n half")).toBe("dairy");
    expect(guessAisle("Ice cream")).toBe("frozen");
    expect(guessAisle("Blueberries")).toBe("produce");
    expect(guessAisle("Onions")).toBe("produce");
    expect(guessAisle("Steak")).toBe("meat");
    expect(guessAisle("Peanut butter")).toBe("pantry");
    expect(guessAisle("Watermelon")).toBe("produce");
    expect(guessAisle("Candles")).toBe("other");
  });
});

describe("buildGroceryList", () => {
  it("collects this week's recipe ingredients, scaled and combined", () => {
    const lines = buildGroceryList(kitchen(), "2026-11-29");
    const onion = lines.find((line) => line.key === groceryKey("onion"));
    expect(onion?.amount).toBe("3"); // 1 from curry + 1 × 2 (nasi goreng doubled to 4 servings)
    expect(onion?.meals).toEqual(["Chicken curry", "Nasi goreng"]);
    expect(lines.find((line) => line.name === "Eggs")?.amount).toBe("4");
    // The curry planned for the following week doesn't count.
    expect(lines.find((line) => line.name === "Chicken thighs")?.amount).toBe("500 g");
  });

  it("drops a meal's items when the meal leaves the week", () => {
    const lines = buildGroceryList(kitchen({ meals: [] }), "2026-11-29");
    expect(lines).toEqual([]);
  });

  it("keeps check marks per week and hides cleared items", () => {
    const k = kitchen({ groceryChecks: { "2026-11-29": [groceryKey("spinach")] }, groceryCleared: { "2026-11-29": [groceryKey("limes")] } });
    const lines = buildGroceryList(k, "2026-11-29");
    expect(lines.find((line) => line.name === "Spinach")?.checked).toBe(true);
    expect(lines.some((line) => line.name === "Limes")).toBe(false);
    expect(buildGroceryList(k, "2026-12-06").find((line) => line.name === "Chicken thighs")?.checked).toBe(false);
  });

  it("includes hand-added items and remembered stores and aisles", () => {
    const k = kitchen({
      groceries: [{ id: "g1", name: "Dish soap", checked: false, createdAt: NOW }],
      stores: [{ id: "asian", name: "Asian market" }],
      itemStores: { [groceryKey("coconut milk")]: "asian", [groceryKey("dish soap")]: "gone" },
      itemAisles: { [groceryKey("spinach")]: "frozen" },
    });
    const lines = buildGroceryList(k, "2026-11-29");
    expect(lines.find((line) => line.name === "Coconut milk")?.storeId).toBe("asian");
    expect(lines.find((line) => line.name === "Dish soap")).toMatchObject({ manualId: "g1", meals: [], storeId: undefined });
    expect(lines.find((line) => line.name === "Spinach")?.aisle).toBe("frozen");
  });
});

describe("kitchen sync", () => {
  it("merges meals and recipes added on two devices", () => {
    const base = kitchen();
    const local = { ...base, meals: [...base.meals, { id: "m4", date: "2026-12-04", slot: "lunch" as const, title: "Leftovers", createdAt: NOW }] };
    const remote = { ...base, recipes: [...base.recipes, recipe("oats", "Overnight oats", 1, [["Oats", "½ cup"]])] };
    const merged = merge3(base, local, remote) as KitchenState;
    expect(merged.meals.map((meal) => meal.id)).toContain("m4");
    expect(merged.recipes.map((item) => item.id)).toContain("oats");
  });
});

describe("logged meals", () => {
  it("meals logged for a past day add no groceries", () => {
    const k = kitchen({ meals: [{ id: "m1", date: "2026-11-30", slot: "dinner", recipeId: "curry", logged: true, createdAt: NOW }] });
    expect(buildGroceryList(k, "2026-11-29")).toEqual([]);
  });
});

import { cookTime, recipeTags, tagTint } from "@/lib/aurea/kitchen";

describe("recipe tags and times", () => {
  it("lists tags by how often they're used, without duplicates", () => {
    expect(recipeTags([{ tags: ["Korean", "Comfort food"] }, { tags: ["korean"] }, {}])).toEqual(["Korean", "Comfort food"]);
  });
  it("gives a tag the same color every time", () => {
    expect(tagTint("Korean")).toBe(tagTint("korean"));
  });
  it("formats cooking time", () => {
    expect(cookTime(45)).toBe("45 min");
    expect(cookTime(90)).toBe("1 h 30");
    expect(cookTime(180)).toBe("3 h");
  });
});

import { customMealTypes, mealTypeLabel } from "@/lib/aurea/kitchen";

describe("custom meal types", () => {
  it("keeps your own meal types without repeats or built-in clashes", () => {
    expect(customMealTypes({ mealTypes: ["Dessert", "dessert", "Dinner", "Brunch"] }, ["Brunch", "snack", undefined])).toEqual(["Dessert", "Brunch"]);
  });
  it("labels built-in and custom meal types", () => {
    expect(mealTypeLabel("dinner")).toBe("Dinner");
    expect(mealTypeLabel("Dessert")).toBe("Dessert");
  });
});

import { mealSlots, removeMealType, renameMealType } from "@/lib/aurea/kitchen";

describe("editing meal types", () => {
  const recipe = (id: string, mealType?: string) => ({ id, title: id, mealType, ingredients: [], steps: [], createdAt: "", updatedAt: "" });
  const base = () => ({ ...emptyKitchen(), mealTypes: ["Sauce", "Dessert"], recipes: [recipe("a", "Sauce"), recipe("b", "dinner")] });

  it("renames your own meal type on every recipe", () => {
    const next = renameMealType(base(), "Sauce", "Sauces & dips");
    expect(next.mealTypes).toEqual(["Sauces & dips", "Dessert"]);
    expect(next.recipes[0].mealType).toBe("Sauces & dips");
  });
  it("renaming onto a built-in name merges into it", () => {
    const next = renameMealType(base(), "Sauce", "Dinner");
    expect(next.mealTypes).toEqual(["Dessert"]);
    expect(next.recipes[0].mealType).toBe("dinner");
  });
  it("renames a built-in meal by label, and resets when cleared", () => {
    const renamed = renameMealType(base(), "dinner", "Supper");
    expect(mealSlots(renamed).find((slot) => slot.id === "dinner")?.label).toBe("Supper");
    expect(renamed.recipes[1].mealType).toBe("dinner");
    expect(mealSlots(renameMealType(renamed, "dinner", "")).find((slot) => slot.id === "dinner")?.label).toBe("Dinner");
  });
  it("removes your own type from recipes, and hides or shows a built-in", () => {
    const removed = removeMealType(base(), "Sauce");
    expect(removed.mealTypes).toEqual(["Dessert"]);
    expect(removed.recipes[0].mealType).toBeUndefined();
    const hidden = removeMealType(base(), "snack");
    expect(mealSlots(hidden).find((slot) => slot.id === "snack")?.hidden).toBe(true);
    expect(mealSlots(removeMealType(hidden, "snack")).find((slot) => slot.id === "snack")?.hidden).toBe(false);
  });
});

import { setItemAisle } from "@/lib/aurea/kitchen";

describe("moving an item to another aisle", () => {
  it("remembers the new aisle for that item, and forgets it when moved back to the guess", () => {
    const moved = setItemAisle(emptyKitchen(), "Candles", "household");
    expect(moved.itemAisles).toEqual({ [groceryKey("Candles")]: "household" });
    expect(buildGroceryList({ ...moved, groceries: [{ id: "g", name: "candle", checked: false, createdAt: "2026-12-01T12:00:00Z" }] }, "2026-12-07")[0].aisle).toBe("household");
    expect(setItemAisle(moved, "candles", "other").itemAisles).toEqual({});
  });
});

import { groceryListText, moveCheckedToRun } from "@/lib/aurea/kitchen";

describe("grocery runs keep what was bought", () => {
  const kitchen = (): KitchenState => ({
    ...emptyKitchen(),
    recipes: [recipe("r1", "Soup", 2, [["Onion", "1"], ["Stock", "500 ml"]])],
    meals: [{ id: "m1", date: "2026-12-15", slot: "dinner", recipeId: "r1", createdAt: NOW }],
    groceries: [{ id: "g1", name: "Milk", checked: true, createdAt: NOW }, { id: "g2", name: "Shampoo", checked: false, createdAt: NOW }],
    groceryChecks: { "2026-12-14": [groceryKey("Onion")] },
    groceryRuns: [{ id: "run1", taskId: "t1", weekStart: "2026-12-14" }],
  });

  it("moves ticked items onto the run and keeps the unticked ones on the list", () => {
    const before = kitchen();
    const after = moveCheckedToRun(before, "2026-12-14", "run1", buildGroceryList(before, "2026-12-14"));
    expect(after.groceryRuns[0].items).toEqual([{ name: "Onion", amount: "1" }, { name: "Milk" }]);
    expect(buildGroceryList(after, "2026-12-14").map((line) => line.name).sort()).toEqual(["Shampoo", "Stock"]);
    expect(buildGroceryList(after, "2026-12-14").every((line) => !line.checked)).toBe(true);
  });

  it("adds to what a run already has, and does nothing when nothing is ticked", () => {
    const first = moveCheckedToRun(kitchen(), "2026-12-14", "run1", buildGroceryList(kitchen(), "2026-12-14"));
    const ticked = { ...first, groceries: first.groceries.map((item) => ({ ...item, checked: true })) };
    const second = moveCheckedToRun(ticked, "2026-12-14", "run1", buildGroceryList(ticked, "2026-12-14"));
    expect(second.groceryRuns[0].items?.map((item) => item.name)).toEqual(["Onion", "Milk", "Shampoo"]);
    const untouched = { ...emptyKitchen(), groceries: [{ id: "x", name: "Eggs", checked: false, createdAt: NOW }] };
    expect(moveCheckedToRun(untouched, "2026-12-14", "run1", buildGroceryList(untouched, "2026-12-14"))).toBe(untouched);
  });
});

describe("sharing the list", () => {
  it("lists what's left to buy by aisle, with amounts", () => {
    const state: KitchenState = { ...emptyKitchen(), groceries: [
      { id: "1", name: "Onion", amount: "2", checked: false, createdAt: NOW },
      { id: "2", name: "Milk", checked: false, createdAt: NOW },
      { id: "3", name: "Bread", checked: true, createdAt: NOW },
    ] };
    expect(groceryListText(buildGroceryList(state, "2026-12-14"), { title: "Groceries · Dec 14 – 20" })).toBe("Groceries · Dec 14 – 20\n\nProduce\n☐ Onion (2)\n\nDairy & eggs\n☐ Milk");
  });

  it("can group by store", () => {
    const state: KitchenState = { ...emptyKitchen(), stores: [{ id: "s1", name: "Trader Joe's" }], itemStores: { [groceryKey("Milk")]: "s1" }, groceries: [
      { id: "1", name: "Onion", checked: false, createdAt: NOW },
      { id: "2", name: "Milk", checked: false, createdAt: NOW },
    ] };
    expect(groceryListText(buildGroceryList(state, "2026-12-14"), { title: "List", by: "store", stores: state.stores })).toBe("List\n\nTrader Joe's\n☐ Milk\n\nAny store\n☐ Onion");
  });
});
