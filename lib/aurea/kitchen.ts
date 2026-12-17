import { addDays } from "./date";
import type { Aisle, BoughtItem, GroceryStore, KitchenState, MealSlot, PlannedMeal, Recipe } from "./types";

export const MEAL_SLOTS: { id: MealSlot; label: string }[] = [
  { id: "breakfast", label: "Breakfast" },
  { id: "lunch", label: "Lunch" },
  { id: "dinner", label: "Dinner" },
  { id: "snack", label: "Snack" },
];

export const mealSlotLabel = (slot: MealSlot) => MEAL_SLOTS.find((item) => item.id === slot)?.label ?? slot;

export const isMealSlot = (value: unknown): value is MealSlot => MEAL_SLOTS.some((item) => item.id === value);

type MealSettings = { mealTypes?: string[]; mealLabels?: Partial<Record<MealSlot, string>>; hiddenMeals?: MealSlot[] };

/** The four built-in meals with your names for them. */
export function mealSlots(kitchen?: MealSettings) {
  return MEAL_SLOTS.map((slot) => ({ id: slot.id, label: kitchen?.mealLabels?.[slot.id]?.trim() || slot.label, hidden: Boolean(kitchen?.hiddenMeals?.includes(slot.id)) }));
}

/** "Dinner" (or your name for it) for a built-in meal, or the name you gave your own. */
export const mealTypeLabel = (value: string, kitchen?: MealSettings) => mealSlots(kitchen).find((item) => item.id === value)?.label ?? value;

/** The meal types you added, without repeats or clashes with the built-in four. */
export function customMealTypes(kitchen: MealSettings, extra: (string | undefined)[] = []) {
  const seen = new Set(mealSlots(kitchen).flatMap((slot) => [slot.id, slot.label.toLowerCase(), MEAL_SLOTS.find((item) => item.id === slot.id)!.label.toLowerCase()]));
  const out: string[] = [];
  for (const raw of [...(kitchen.mealTypes ?? []), ...extra]) {
    const name = raw?.trim();
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push(name);
  }
  return out;
}

/** Find the meal a typed name means: a built-in (by either name) or one of yours. */
export function matchMealType(kitchen: MealSettings, name: string) {
  const key = name.trim().toLowerCase();
  const slot = mealSlots(kitchen).find((item) => item.id === key || item.label.toLowerCase() === key || MEAL_SLOTS.find((base) => base.id === item.id)!.label.toLowerCase() === key);
  if (slot) return slot.id as string;
  return customMealTypes(kitchen).find((item) => item.toLowerCase() === key);
}

/** Rename a meal type. Built-ins keep their place on the week plan; your own are renamed on every recipe. */
export function renameMealType(kitchen: KitchenState, from: string, to: string): KitchenState {
  const name = to.trim();
  if (isMealSlot(from)) {
    const labels = { ...(kitchen.mealLabels ?? {}) };
    const base = MEAL_SLOTS.find((slot) => slot.id === from)!.label;
    if (!name || name === base) delete labels[from]; else labels[from] = name;
    return { ...kitchen, mealLabels: labels };
  }
  if (!name || name === from) return kitchen;
  const target = matchMealType({ ...kitchen, mealTypes: (kitchen.mealTypes ?? []).filter((item) => item.toLowerCase() !== from.toLowerCase()) }, name) ?? name;
  const same = (value?: string) => value?.toLowerCase() === from.toLowerCase();
  return {
    ...kitchen,
    mealTypes: customMealTypes({ ...kitchen, mealTypes: (kitchen.mealTypes ?? []).map((item) => same(item) ? target : item) }).filter((item) => !isMealSlot(target) || item !== target),
    recipes: kitchen.recipes.map((recipe) => same(recipe.mealType) ? { ...recipe, mealType: target } : recipe),
  };
}

/** Remove one of your meal types (recipes that used it go back to no meal), or hide/show a built-in one. */
export function removeMealType(kitchen: KitchenState, name: string): KitchenState {
  if (isMealSlot(name)) {
    const hidden = new Set(kitchen.hiddenMeals ?? []);
    if (hidden.has(name)) hidden.delete(name); else hidden.add(name);
    return { ...kitchen, hiddenMeals: [...hidden] };
  }
  const same = (value?: string) => value?.toLowerCase() === name.toLowerCase();
  return {
    ...kitchen,
    mealTypes: (kitchen.mealTypes ?? []).filter((item) => !same(item)),
    recipes: kitchen.recipes.map((recipe) => same(recipe.mealType) ? { ...recipe, mealType: undefined } : recipe),
  };
}

export const AISLES: { id: Aisle; label: string; color: string }[] = [
  { id: "produce", label: "Produce", color: "#dfe9dc" },
  { id: "meat", label: "Meat & fish", color: "#f1dcd6" },
  { id: "dairy", label: "Dairy & eggs", color: "#e2e8f1" },
  { id: "bakery", label: "Bakery", color: "#efe3cf" },
  { id: "pantry", label: "Pantry", color: "#efe6cc" },
  { id: "frozen", label: "Frozen", color: "#dde9ee" },
  { id: "drinks", label: "Drinks", color: "#e8e1f1" },
  { id: "household", label: "Household", color: "#ece8e1" },
  { id: "other", label: "Other", color: "#e4e0ea" },
];

export const aisleInfo = (aisle: Aisle) => AISLES.find((item) => item.id === aisle) ?? AISLES[AISLES.length - 1];

export function emptyKitchen(): KitchenState {
  return { recipes: [], meals: [], groceries: [], stores: [], groceryRuns: [], staples: ["Milk", "Bread", "Bananas", "Coffee"], groceryChecks: {}, groceryCleared: {}, itemStores: {}, itemAisles: {} };
}

/** Fills in anything an older save is missing. */
export function normalizeKitchen(input: Partial<KitchenState> | undefined): KitchenState {
  const base = emptyKitchen();
  if (!input || typeof input !== "object") return base;
  return {
    recipes: Array.isArray(input.recipes) ? input.recipes.map((recipe) => ({ ...recipe, ingredients: recipe.ingredients ?? [], steps: recipe.steps ?? [] })) : [],
    meals: Array.isArray(input.meals) ? input.meals : [],
    groceries: Array.isArray(input.groceries) ? input.groceries : [],
    stores: Array.isArray(input.stores) ? input.stores : [],
    groceryRuns: Array.isArray(input.groceryRuns) ? input.groceryRuns : [],
    staples: Array.isArray(input.staples) ? input.staples : base.staples,
    groceryChecks: input.groceryChecks ?? {},
    groceryCleared: input.groceryCleared ?? {},
    itemStores: input.itemStores ?? {},
    itemAisles: input.itemAisles ?? {},
    mealTypes: Array.isArray(input.mealTypes) ? input.mealTypes : [],
    mealLabels: input.mealLabels && typeof input.mealLabels === "object" ? input.mealLabels : {},
    hiddenMeals: Array.isArray(input.hiddenMeals) ? input.hiddenMeals : [],
    restaurants: Array.isArray(input.restaurants) ? input.restaurants : [],
    visits: Array.isArray(input.visits) ? input.visits.map((visit) => ({ ...visit, dishes: visit.dishes ?? [] })) : [],
  };
}

/** The key a grocery is remembered by: lower case, single spaces, simple plural folded. */
export function groceryKey(name: string) {
  const words = name.trim().toLowerCase().replace(/\s+/g, " ");
  return words.replace(/(?<=[a-z]{3})(es|s)$/, (ending, _group, offset, whole) => {
    // "tomatoes" -> "tomato", "onions" -> "onion"; keep words that end in "ss" ("swiss").
    if (whole[offset - 1] === "s") return ending;
    return ending === "es" && !/(o|ch|sh|x)$/.test(whole.slice(0, offset)) ? "e" : "";
  });
}

/**
 * Words that point to an aisle, checked in this order. Each matches as a whole word
 * (plurals too), so "ham" doesn't catch "shampoo" and "egg" doesn't catch "eggplant".
 */
const AISLE_WORDS: [Aisle, string[]][] = [
  ["household", ["soap", "detergent", "paper", "paper towel", "tissue", "foil", "trash bag", "sponge", "shampoo", "conditioner", "toothpaste", "toothbrush", "cleaner", "napkin", "laundry", "bleach", "deodorant", "lotion", "razor", "battery", "batteries"]],
  ["frozen", ["frozen", "ice cream", "peas"]],
  ["meat", ["meat", "ground beef", "chicken", "beef", "pork", "lamb", "turkey", "bacon", "sausage", "ham", "mince", "steak", "salmon", "tuna", "fish", "shrimp", "prawn", "cod", "tilapia", "crab", "squid", "anchovy", "anchovies", "thigh", "breast", "fillet"]],
  ["drinks", ["juice", "coffee", "tea", "soda", "water", "sparkling water", "wine", "beer", "kombucha"]],
  ["produce", ["spinach", "lime", "lemon", "onion", "garlic", "ginger", "tomato", "tomatoes", "potato", "potatoes", "carrot", "lettuce", "cucumber", "pepper", "chili", "chilli", "chilies", "apple", "banana", "berry", "berries", "blueberries", "strawberries", "avocado", "kale", "cabbage", "broccoli", "zucchini", "mushroom", "herb", "cilantro", "coriander", "basil", "parsley", "mint", "scallion", "shallot", "celery", "orange", "grape", "mango", "bok choy", "lemongrass", "bean sprout", "eggplant", "squash", "corn", "watermelon", "melon", "pear", "peach"]],
  ["dairy", ["milk", "egg", "cheese", "yogurt", "yoghurt", "butter", "cream", "creamer", "sour cream", "half and half", "half n half", "half & half", "parmesan", "mozzarella", "feta", "ghee"]],
  ["bakery", ["bread", "bagel", "bun", "tortilla", "wrap", "croissant", "pita", "baguette", "roll"]],
  ["pantry", ["rice", "pasta", "noodle", "flour", "sugar", "salt", "oil", "vinegar", "sauce", "paste", "coconut milk", "oat", "oats", "bean", "lentil", "spice", "cumin", "curry", "stock", "broth", "honey", "syrup", "can", "canned", "cereal", "nut", "peanut", "soy", "kecap", "sambal", "chickpea", "cocoa", "baking", "baking soda"]],
];

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const AISLE_PATTERNS: [Aisle, RegExp][] = AISLE_WORDS.map(([aisle, words]) => [aisle, new RegExp(`(?:^|[^a-z])(?:${words.map(escape).join("|")})(?:e?s)?(?=[^a-z]|$)`)]);

/** A best guess at where an item lives in the shop; the person can move it and Aurea remembers. */
export function guessAisle(name: string): Aisle {
  const text = name.toLowerCase();
  // Pantry phrases that contain produce/dairy words ("coconut milk", "curry paste", "tomato paste", "peanut butter").
  if (/coconut milk|peanut butter|almond butter|paste|sauce|powder|dried|canned|stock|broth/.test(text)) return "pantry";
  for (const [aisle, pattern] of AISLE_PATTERNS) if (pattern.test(text)) return aisle;
  return "other";
}

const FRACTIONS: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3 };

function parseAmount(amount: string) {
  const match = amount.trim().match(/^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?|[½¼¾⅓⅔])\s*(.*)$/);
  if (!match) return null;
  const raw = match[1];
  let quantity: number;
  if (raw in FRACTIONS) quantity = FRACTIONS[raw];
  else if (raw.includes("/")) {
    const parts = raw.split(/\s+/);
    const [num, den] = parts[parts.length - 1].split("/").map(Number);
    quantity = (parts.length === 2 ? Number(parts[0]) : 0) + num / den;
  } else quantity = Number(raw.replace(",", "."));
  const unit = match[2].trim();
  return { quantity, unit, unitKey: unit.toLowerCase().replace(/s$/, "") };
}

function formatQuantity(value: number) {
  const rounded = Math.round(value * 100) / 100;
  return String(rounded);
}

/** "500 g" scaled by 1.5 -> "750 g"; amounts without a number stay as they are. */
export function scaleAmount(amount: string | undefined, factor: number) {
  if (!amount || factor === 1) return amount;
  const parsed = parseAmount(amount);
  if (!parsed) return amount;
  return `${formatQuantity(parsed.quantity * factor)}${parsed.unit ? ` ${parsed.unit}` : ""}`;
}

/** Adds up amounts that share a unit ("1 can" + "1 can" -> "2 can"); different units are listed together. */
export function combineAmounts(amounts: (string | undefined)[]) {
  const totals = new Map<string, { quantity: number; unit: string }>();
  const loose: string[] = [];
  for (const amount of amounts) {
    if (!amount?.trim()) continue;
    const parsed = parseAmount(amount);
    if (!parsed) { if (!loose.includes(amount.trim())) loose.push(amount.trim()); continue; }
    const existing = totals.get(parsed.unitKey);
    if (existing) existing.quantity += parsed.quantity;
    else totals.set(parsed.unitKey, { quantity: parsed.quantity, unit: parsed.unit });
  }
  const parts = [...totals.values()].map(({ quantity, unit }) => `${formatQuantity(quantity)}${unit ? ` ${unit}` : ""}`);
  return [...parts, ...loose].join(" + ") || undefined;
}

export function weekDates(start: string) {
  return Array.from({ length: 7 }, (_, index) => addDays(start, index));
}

export function mealsInWeek(kitchen: KitchenState, start: string) {
  const end = addDays(start, 6);
  return kitchen.meals.filter((meal) => meal.date >= start && meal.date <= end);
}

export function mealTitle(meal: PlannedMeal, recipes: Map<string, Recipe> | Recipe[]) {
  const recipe = meal.recipeId ? (Array.isArray(recipes) ? recipes.find((item) => item.id === meal.recipeId) : recipes.get(meal.recipeId)) : undefined;
  return recipe?.title ?? meal.title ?? "Meal";
}

export type GroceryLine = {
  /** Meal ingredients use their grocery key; hand-added items use "manual:<id>". */
  key: string;
  name: string;
  amount?: string;
  aisle: Aisle;
  storeId?: string;
  checked: boolean;
  /** Recipe titles this item is for; empty for items added by hand. */
  meals: string[];
  manualId?: string;
};

/** This week's shopping: every ingredient of the planned recipes (scaled and combined) plus items added by hand. */
export function buildGroceryList(kitchen: KitchenState, start: string): GroceryLine[] {
  const recipes = new Map(kitchen.recipes.map((recipe) => [recipe.id, recipe]));
  const checks = new Set(kitchen.groceryChecks[start] ?? []);
  const cleared = new Set(kitchen.groceryCleared[start] ?? []);
  const fromMeals = new Map<string, { name: string; amounts: (string | undefined)[]; meals: string[] }>();

  for (const meal of mealsInWeek(kitchen, start).sort((a, b) => a.date.localeCompare(b.date))) {
    const recipe = meal.recipeId ? recipes.get(meal.recipeId) : undefined;
    if (!recipe || meal.logged) continue;
    const factor = recipe.serves && meal.servings ? meal.servings / recipe.serves : 1;
    for (const ingredient of recipe.ingredients) {
      if (!ingredient.name.trim()) continue;
      const key = groceryKey(ingredient.name);
      const line = fromMeals.get(key) ?? { name: ingredient.name.trim(), amounts: [], meals: [] };
      line.amounts.push(scaleAmount(ingredient.amount, factor));
      if (!line.meals.includes(recipe.title)) line.meals.push(recipe.title);
      fromMeals.set(key, line);
    }
  }

  const lines: GroceryLine[] = [];
  for (const [key, line] of fromMeals) {
    if (cleared.has(key)) continue;
    lines.push({ key, name: line.name, amount: combineAmounts(line.amounts), aisle: kitchen.itemAisles[key] ?? guessAisle(line.name), storeId: validStore(kitchen.stores, kitchen.itemStores[key]), checked: checks.has(key), meals: line.meals });
  }
  for (const item of kitchen.groceries) {
    const key = groceryKey(item.name);
    lines.push({ key: `manual:${item.id}`, name: item.name, amount: item.amount, aisle: kitchen.itemAisles[key] ?? guessAisle(item.name), storeId: validStore(kitchen.stores, kitchen.itemStores[key]), checked: item.checked, meals: [], manualId: item.id });
  }
  const aisleOrder = new Map(AISLES.map((aisle, index) => [aisle.id, index]));
  return lines.sort((a, b) => (aisleOrder.get(a.aisle)! - aisleOrder.get(b.aisle)!) || Number(a.checked) - Number(b.checked) || a.name.localeCompare(b.name));
}

function validStore(stores: GroceryStore[], id: string | undefined) {
  return id && stores.some((store) => store.id === id) ? id : undefined;
}

/**
 * Moves an item to an aisle and remembers it for next time. Moving it back to
 * Aurea's own guess forgets the override, so the item follows the guess again.
 */
export function setItemAisle(kitchen: KitchenState, name: string, aisle: Aisle): KitchenState {
  const key = groceryKey(name);
  const itemAisles = { ...kitchen.itemAisles };
  if (aisle === guessAisle(name)) delete itemAisles[key]; else itemAisles[key] = aisle;
  return { ...kitchen, itemAisles };
}

/**
 * Takes the ticked items off this week's list and records them as bought on a run
 * (adding to what that run already has). Unticked items stay on the list.
 */
export function moveCheckedToRun(kitchen: KitchenState, start: string, runId: string, lines: GroceryLine[]): KitchenState {
  const checked = lines.filter((line) => line.checked);
  if (!checked.length) return kitchen;
  const bought: BoughtItem[] = checked.map((line) => ({ name: line.name, ...(line.amount ? { amount: line.amount } : {}) }));
  const manualIds = new Set(checked.map((line) => line.manualId).filter(Boolean));
  const mealKeys = checked.filter((line) => !line.manualId).map((line) => line.key);
  return {
    ...kitchen,
    groceries: kitchen.groceries.filter((item) => !manualIds.has(item.id)),
    groceryCleared: mealKeys.length ? { ...kitchen.groceryCleared, [start]: [...new Set([...(kitchen.groceryCleared[start] ?? []), ...mealKeys])] } : kitchen.groceryCleared,
    groceryRuns: kitchen.groceryRuns.map((run) => run.id === runId ? { ...run, items: [...(run.items ?? []), ...bought] } : run),
  };
}

/** The list as plain text to send someone: what's left to buy, grouped by aisle or store. */
export function groceryListText(lines: GroceryLine[], options: { title: string; by?: "aisle" | "store"; stores?: GroceryStore[] }) {
  const left = lines.filter((line) => !line.checked);
  if (!left.length) return `${options.title}\n\nNothing left to buy.`;
  const item = (line: GroceryLine) => `☐ ${line.name}${line.amount ? ` (${line.amount})` : ""}`;
  const groups = options.by === "store"
    ? [...(options.stores ?? []).map((store) => ({ label: store.name, items: left.filter((line) => line.storeId === store.id) })), { label: options.stores?.length ? "Any store" : "", items: left.filter((line) => !line.storeId) }]
    : AISLES.map((aisle) => ({ label: aisle.label, items: left.filter((line) => line.aisle === aisle.id) }));
  const body = groups.filter((group) => group.items.length).map((group) => [group.label, ...group.items.map(item)].filter(Boolean).join("\n")).join("\n\n");
  return `${options.title}\n\n${body}`;
}

/** The key under which a line's aisle and store are remembered. */
export function memoryKey(line: GroceryLine) {
  return groceryKey(line.name);
}

const TILE_COLORS = ["#f8ded6", "#efe3cc", "#e1ebdd", "#dde6ef", "#ece3f3", "#f5e6d8"];

/** A soft color for a recipe without a photo, steady for the same recipe. */
export function recipeTint(recipe: Pick<Recipe, "id">) {
  let hash = 0;
  for (const char of recipe.id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return TILE_COLORS[hash % TILE_COLORS.length];
}

const TAG_TINTS = ["#E9B8A8", "#E6CFA8", "#C9D8E8", "#D6E3CF", "#F0C9DA", "#D8C9F0", "#E8DDB0", "#CFE3E0"];

/** A steady pastel for a recipe tag, picked from its name. */
export function tagTint(name: string) {
  let hash = 0;
  for (const char of name.toLowerCase()) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return TAG_TINTS[hash % TAG_TINTS.length];
}

/** Every tag used across your recipes, most used first. */
export function recipeTags(recipes: { tags?: string[] }[]) {
  const counts = new Map<string, { name: string; count: number }>();
  for (const recipe of recipes) for (const tag of recipe.tags ?? []) {
    const key = tag.toLowerCase();
    const entry = counts.get(key) ?? { name: tag, count: 0 };
    entry.count += 1;
    counts.set(key, entry);
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).map((entry) => entry.name);
}

/** "45 min", "1 h 30", "3 h". */
export function cookTime(minutes?: number) {
  if (!minutes) return "";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest}` : `${hours} h`;
}
