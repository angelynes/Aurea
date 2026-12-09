import type { KitchenState, Restaurant, RestaurantVisit } from "./types";

/** A visit still ahead of `today` is a plan; one on or before today is a meal you had. */
export const isPlanned = (visit: RestaurantVisit, today: string) => visit.date > today;

/** Find a restaurant by name, ignoring case and extra spaces. */
export function findRestaurant(restaurants: Restaurant[], name: string) {
  const key = name.trim().replace(/\s+/g, " ").toLowerCase();
  return key ? restaurants.find((item) => item.name.trim().replace(/\s+/g, " ").toLowerCase() === key) : undefined;
}

export type RestaurantSummary = {
  restaurant: Restaurant;
  eaten: RestaurantVisit[];
  planned: RestaurantVisit[];
  lastVisit?: RestaurantVisit;
  nextVisit?: RestaurantVisit;
  /** Dishes you've ordered here, most often first; loved ones first on a tie. */
  usual: { name: string; count: number; loved: boolean; price?: string }[];
  /** Average stars over the visits you rated, to one decimal. */
  average?: number;
  rated: number;
};

export function summarizeRestaurant(kitchen: Pick<KitchenState, "visits">, restaurant: Restaurant, today: string): RestaurantSummary {
  const visits = (kitchen.visits ?? []).filter((visit) => visit.restaurantId === restaurant.id);
  const eaten = visits.filter((visit) => !isPlanned(visit, today)).sort((a, b) => b.date.localeCompare(a.date) || (b.time ?? "").localeCompare(a.time ?? ""));
  const planned = visits.filter((visit) => isPlanned(visit, today)).sort((a, b) => a.date.localeCompare(b.date));
  const dishes = new Map<string, { name: string; count: number; loved: boolean; price?: string }>();
  // Oldest first, so the latest name spelling, love and price win.
  for (const visit of [...eaten].reverse()) for (const dish of visit.dishes) {
    const key = dish.name.trim().toLowerCase();
    if (!key) continue;
    const entry = dishes.get(key) ?? { name: dish.name.trim(), count: 0, loved: false };
    entry.count += 1;
    entry.name = dish.name.trim();
    entry.loved = Boolean(dish.loved);
    if (dish.price?.trim()) entry.price = dish.price.trim();
    dishes.set(key, entry);
  }
  const usual = [...dishes.values()].sort((a, b) => b.count - a.count || Number(b.loved) - Number(a.loved) || a.name.localeCompare(b.name));
  const ratings = eaten.map((visit) => visit.rating).filter((value): value is number => typeof value === "number" && value >= 0.5 && value <= 5);
  const average = ratings.length ? Math.round((ratings.reduce((sum, value) => sum + value, 0) / ratings.length) * 10) / 10 : undefined;
  return { restaurant, eaten, planned, lastVisit: eaten[0], nextVisit: planned[0], usual, average, rated: ratings.length };
}

/** Restaurants for the list: upcoming plans first, then most recently visited, then by name. */
export type PlaceSort = "recent" | "top" | "lowest" | "visits" | "new" | "az";

export const PLACE_SORTS: { id: PlaceSort; label: string }[] = [
  { id: "recent", label: "Recent" },
  { id: "top", label: "Top rated" },
  { id: "lowest", label: "Lowest rated" },
  { id: "visits", label: "Most visited" },
  { id: "new", label: "Not been yet" },
  { id: "az", label: "A–Z" },
];

export function sortRestaurants(kitchen: Pick<KitchenState, "visits" | "restaurants">, today: string, by: PlaceSort | "rating" = "recent") {
  const all = (kitchen.restaurants ?? []).map((restaurant) => summarizeRestaurant(kitchen, restaurant, today));
  const byName = (a: RestaurantSummary, b: RestaurantSummary) => a.restaurant.name.localeCompare(b.restaurant.name);
  // Unrated places sit after rated ones whichever way ratings are sorted.
  if (by === "top" || by === "rating") return all.sort((a, b) => Number(b.average !== undefined) - Number(a.average !== undefined) || (b.average ?? 0) - (a.average ?? 0) || b.rated - a.rated || byName(a, b));
  if (by === "lowest") return all.sort((a, b) => Number(b.average !== undefined) - Number(a.average !== undefined) || (a.average ?? 0) - (b.average ?? 0) || byName(a, b));
  if (by === "visits") return all.sort((a, b) => b.eaten.length - a.eaten.length || (b.lastVisit?.date ?? "").localeCompare(a.lastVisit?.date ?? "") || byName(a, b));
  if (by === "new") return all.sort((a, b) => Number(a.eaten.length > 0) - Number(b.eaten.length > 0) || (a.nextVisit?.date ?? "9").localeCompare(b.nextVisit?.date ?? "9") || byName(a, b));
  if (by === "az") return all.sort(byName);
  return all.sort((a, b) =>
    Number(Boolean(b.nextVisit)) - Number(Boolean(a.nextVisit))
    || (a.nextVisit && b.nextVisit ? a.nextVisit.date.localeCompare(b.nextVisit.date) : 0)
    || (b.lastVisit?.date ?? "").localeCompare(a.lastVisit?.date ?? "")
    || Number(Boolean(b.restaurant.favorite)) - Number(Boolean(a.restaurant.favorite))
    || a.restaurant.name.localeCompare(b.restaurant.name));
}

const clean = (value?: string) => value?.trim().replace(/\s+/g, " ") ?? "";

/** Every cuisine (or area) you've typed, spelled the way you used it most, with how many places have it. */
export function placeValues(restaurants: Restaurant[], field: "cuisine" | "area") {
  const counts = new Map<string, { name: string; count: number }>();
  for (const restaurant of restaurants) {
    const name = clean(restaurant[field]);
    if (!name) continue;
    const entry = counts.get(name.toLowerCase()) ?? { name, count: 0 };
    entry.count += 1;
    counts.set(name.toLowerCase(), entry);
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export type PlaceFilters = { query?: string; cuisines?: string[]; areas?: string[]; minRating?: number };

export function filterPlaces(list: RestaurantSummary[], filters: PlaceFilters) {
  const text = clean(filters.query).toLowerCase();
  const inList = (values: string[] | undefined, value?: string) => !values?.length || values.some((item) => item.toLowerCase() === clean(value).toLowerCase());
  return list.filter(({ restaurant, usual, average }) =>
    inList(filters.cuisines, restaurant.cuisine)
    && inList(filters.areas, restaurant.area)
    && (!filters.minRating || (average !== undefined && average >= filters.minRating))
    && (!text || [restaurant.name, restaurant.cuisine ?? "", restaurant.area ?? "", restaurant.notes ?? "", ...usual.map((dish) => dish.name)].some((value) => value.toLowerCase().includes(text))));
}
