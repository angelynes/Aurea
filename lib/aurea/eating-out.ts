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
  return { restaurant, eaten, planned, lastVisit: eaten[0], nextVisit: planned[0], usual };
}

/** Restaurants for the list: upcoming plans first, then most recently visited, then by name. */
export function sortRestaurants(kitchen: Pick<KitchenState, "visits" | "restaurants">, today: string) {
  return (kitchen.restaurants ?? []).map((restaurant) => summarizeRestaurant(kitchen, restaurant, today)).sort((a, b) =>
    Number(Boolean(b.nextVisit)) - Number(Boolean(a.nextVisit))
    || (a.nextVisit && b.nextVisit ? a.nextVisit.date.localeCompare(b.nextVisit.date) : 0)
    || (b.lastVisit?.date ?? "").localeCompare(a.lastVisit?.date ?? "")
    || Number(Boolean(b.restaurant.favorite)) - Number(Boolean(a.restaurant.favorite))
    || a.restaurant.name.localeCompare(b.restaurant.name));
}
