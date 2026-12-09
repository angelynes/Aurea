"use client";

import { FormEvent, useEffect, useState } from "react";
import { useAurea } from "./aurea-provider";
import { Modal } from "./kitchen-modals";
import { formatShortDate, formatTime, parseDateKey, zonedNow } from "@/lib/aurea/date";
import { findRestaurant, isPlanned, sortRestaurants, summarizeRestaurant } from "@/lib/aurea/eating-out";
import { mealSlots } from "@/lib/aurea/kitchen";
import type { DishOrder, KitchenState, MealSlot, Restaurant, RestaurantVisit } from "@/lib/aurea/types";

const newId = () => crypto.randomUUID();
const longDate = (date: string) => new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric" }).format(parseDateKey(date));

export type VisitDraft = { visit?: RestaurantVisit | null; restaurantId?: string; date?: string; slot?: MealSlot };

/* ------------------------------------------------------------ Eating out tab */

export function EatingOut({ kitchen, today, selectedId, onSelect, onVisit, onEditRestaurant }: {
  kitchen: KitchenState; today: string; selectedId: string | null; onSelect: (id: string) => void;
  onVisit: (draft: VisitDraft) => void; onEditRestaurant: (restaurant: Restaurant) => void;
}) {
  const { updateKitchen } = useAurea();
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<"recent" | "rating">("recent");
  const all = sortRestaurants(kitchen, today, sortBy);
  const text = query.trim().toLowerCase();
  const list = all.filter(({ restaurant, usual }) => !text || [restaurant.name, restaurant.cuisine ?? "", restaurant.area ?? "", ...usual.map((dish) => dish.name)].some((value) => value.toLowerCase().includes(text)));
  const selected = all.find((item) => item.restaurant.id === selectedId) ?? list[0] ?? all[0];
  const slotLabel = (slot?: MealSlot) => slot ? mealSlots(kitchen).find((item) => item.id === slot)?.label : undefined;

  if (!all.length) return <section className="kitchen-empty-state">
    <h2>Keep track of eating out</h2>
    <p>Add the places you go, what you ordered and what you loved, or plan a night out. Plans show on your week and on Today.</p>
    <button className="primary-button" onClick={() => onVisit({ date: today })}>＋ Add a restaurant</button>
  </section>;

  return <div className="kitchen-recipes-layout">
    <section className="kitchen-recipe-list">
      <div className="rf">
        <label className="rf-search">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search places, cuisines or dishes" aria-label="Search restaurants" />
        </label>
        <div className="rf-row" role="radiogroup" aria-label="Sort places">
          <button type="button" role="radio" aria-checked={sortBy === "recent"} className={`rf-menu-button ${sortBy === "recent" ? "on" : ""}`} onClick={() => setSortBy("recent")}>Recent</button>
          <button type="button" role="radio" aria-checked={sortBy === "rating"} className={`rf-menu-button ${sortBy === "rating" ? "on" : ""}`} onClick={() => setSortBy("rating")}>★ Best rated</button>
        </div>
      </div>
      {list.length === 0 && <p className="kitchen-empty">No places match.</p>}
      {list.map(({ restaurant, lastVisit, nextVisit, eaten, average }) => <button type="button" key={restaurant.id} className={`kitchen-recipe-item ${selected?.restaurant.id === restaurant.id ? "active" : ""}`} onClick={() => onSelect(restaurant.id)}>
        <span className="eo-badge" aria-hidden="true">{restaurant.name.trim().charAt(0).toUpperCase()}</span>
        <span><strong>{restaurant.favorite ? "★ " : ""}{restaurant.name}</strong><small>{average !== undefined && <b className="eo-avg">★ {average.toFixed(1)}</b>}{average !== undefined && " · "}{[
          nextVisit ? `Planned ${longDate(nextVisit.date)}` : lastVisit ? `Last ${formatShortDate(lastVisit.date)}` : "Not been yet",
          eaten.length > 1 ? `${eaten.length} visits` : null,
          restaurant.cuisine,
        ].filter(Boolean).join(" · ")}</small></span>
      </button>)}
    </section>

    {selected && <article className="kitchen-recipe-detail eo">
      <header className="eo-head">
        <div className="eo-copy">
          <span className="eyebrow">RESTAURANT</span>
          <div className="rp-title"><h2>{selected.restaurant.name}</h2><button type="button" className={`kitchen-star ${selected.restaurant.favorite ? "on" : ""}`} aria-pressed={Boolean(selected.restaurant.favorite)} aria-label={selected.restaurant.favorite ? "Remove from favorites" : "Add to favorites"} onClick={() => updateKitchen((current) => ({ ...current, restaurants: (current.restaurants ?? []).map((item) => item.id === selected.restaurant.id ? { ...item, favorite: !item.favorite } : item) }))}>{selected.restaurant.favorite ? "★" : "☆"}</button></div>
          {(selected.restaurant.cuisine || selected.restaurant.area) && <p className="rp-description">{[selected.restaurant.cuisine, selected.restaurant.area].filter(Boolean).join(" · ")}</p>}
          <p className="rp-facts">{[
            selected.eaten.length ? `Been ${selected.eaten.length} ${selected.eaten.length === 1 ? "time" : "times"}` : "Not been yet",
            selected.lastVisit ? `last on ${longDate(selected.lastVisit.date)}` : null,
            selected.nextVisit ? `next on ${longDate(selected.nextVisit.date)}` : null,
          ].filter(Boolean).join("   ·   ")}</p>
          {selected.average !== undefined && <p className="eo-rating"><Stars value={selected.average} /><b>{selected.average.toFixed(1)}</b><span>{selected.rated === 1 ? "from 1 visit" : `average of ${selected.rated} visits`}</span></p>}
          {selected.restaurant.notes && <p className="eo-notes">{selected.restaurant.notes}</p>}
        </div>
        <div className="rp-actions">
          <button className="primary-button" onClick={() => onVisit({ restaurantId: selected.restaurant.id, date: today })}>Log a meal</button>
          <button className="soft-button" onClick={() => onVisit({ restaurantId: selected.restaurant.id })}>Plan a visit</button>
          <button type="button" className="text-button" onClick={() => onEditRestaurant(selected.restaurant)}>Edit place</button>
        </div>
      </header>

      <div className="rp-body eo-body">
        <section>
          <div className="rp-section-head"><span className="eyebrow">YOUR USUAL</span></div>
          {selected.usual.length === 0
            ? <button type="button" className="rp-empty" onClick={() => onVisit({ restaurantId: selected.restaurant.id, date: today })}>Nothing logged yet. <b>＋ Log what you had</b></button>
            : <ul className="eo-usual">{selected.usual.map((dish) => <li key={dish.name}><span className={`eo-heart ${dish.loved ? "on" : ""}`} aria-label={dish.loved ? "Loved" : undefined}>{dish.loved ? "♥" : ""}</span><span className="eo-dish">{dish.name}</span>{dish.price && <small>{dish.price}</small>}{dish.count > 1 && <small className="eo-count">×{dish.count}</small>}</li>)}</ul>}
        </section>
        <section>
          {selected.planned.length > 0 && <>
            <div className="rp-section-head"><span className="eyebrow">COMING UP</span></div>
            <ul className="eo-visits">{selected.planned.map((visit) => <li key={visit.id}><button type="button" onClick={() => onVisit({ visit })}>
              <span className="eo-date">{longDate(visit.date)}{visit.slot ? ` · ${slotLabel(visit.slot)}` : ""}{visit.time ? ` · ${formatTime(visit.time)}` : ""}</span>
              <span className="eo-plan-tag">Planned</span>
              {visit.dishes.length > 0 && <span className="eo-chips">{visit.dishes.map((dish) => <i key={dish.id}>{dish.name}</i>)}</span>}
              {visit.note && <span className="eo-note">{visit.note}</span>}
            </button></li>)}</ul>
          </>}
          <div className="rp-section-head"><span className="eyebrow">VISITS{selected.eaten.length ? ` · ${selected.eaten.length}` : ""}</span></div>
          {selected.eaten.length === 0
            ? <p className="eo-muted">Meals you log here show up with what you ordered.</p>
            : <ul className="eo-visits">{selected.eaten.map((visit) => <li key={visit.id}><button type="button" onClick={() => onVisit({ visit })}>
              <span className="eo-date">{longDate(visit.date)}{visit.slot ? ` · ${slotLabel(visit.slot)}` : ""}</span>
              {visit.rating ? <Stars value={visit.rating} small /> : <span className="eo-unrated">Rate it</span>}
              {visit.dishes.length > 0 ? <span className="eo-chips">{visit.dishes.map((dish) => <i key={dish.id} className={dish.loved ? "loved" : ""}>{dish.loved ? "♥ " : ""}{dish.name}</i>)}</span> : <span className="eo-muted">Add what you had</span>}
              {visit.note && <span className="eo-note">{visit.note}</span>}
            </button></li>)}</ul>}
        </section>
      </div>
    </article>}
  </div>;
}

/* ------------------------------------------------------------ Log or plan a visit */

type DishDraft = { id: string; name: string; loved: boolean; price: string };
const blankDish = (): DishDraft => ({ id: newId(), name: "", loved: false, price: "" });

export function VisitModal({ draft, onClose, onSaved }: { draft: VisitDraft | null; onClose: () => void; onSaved?: (restaurantId: string) => void }) {
  const { state, updateKitchen } = useAurea();
  const today = zonedNow(state.settings.timeZone).dateKey;
  const restaurants = state.kitchen?.restaurants ?? [];
  const [name, setName] = useState("");
  const [date, setDate] = useState(today);
  const [slot, setSlot] = useState<MealSlot | "">("");
  const [dishes, setDishes] = useState<DishDraft[]>([]);
  const [showNew, setShowNew] = useState(false);
  const [error, setError] = useState("");
  const [rating, setRating] = useState(0);
  const visit = draft?.visit ?? null;

  useEffect(() => {
    if (!draft) return;
    const place = restaurants.find((item) => item.id === (draft.visit?.restaurantId ?? draft.restaurantId));
    setName(place?.name ?? "");
    setDate(draft.visit?.date ?? draft.date ?? addDay(today));
    setSlot(draft.visit?.slot ?? draft.slot ?? "dinner");
    setDishes([...(draft.visit?.dishes ?? []).map((dish) => ({ id: dish.id, name: dish.name, loved: Boolean(dish.loved), price: dish.price ?? "" })), blankDish()]);
    setShowNew(false);
    setError("");
    setRating(draft.visit?.rating ?? 0);
  }, [draft]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!draft) return null;

  const match = findRestaurant(restaurants, name);
  const planned = date > today;
  const suggestions = match ? summarizeRestaurant(state.kitchen ?? {}, match, today).usual.filter((dish) => !dishes.some((own) => own.name.trim().toLowerCase() === dish.name.toLowerCase())).slice(0, 8) : [];
  const placeMatches = !match && name.trim() ? restaurants.filter((item) => item.name.toLowerCase().includes(name.trim().toLowerCase())).slice(0, 4) : [];

  function setDish(id: string, patch: Partial<DishDraft>) {
    setDishes((items) => {
      const next = items.map((item) => item.id === id ? { ...item, ...patch } : item);
      return next[next.length - 1].name.trim() ? [...next, blankDish()] : next;
    });
  }

  function addSuggestion(dish: { name: string; loved: boolean; price?: string }) {
    setDishes((items) => [...items.slice(0, -1).concat(items[items.length - 1].name.trim() ? [items[items.length - 1]] : []), { id: newId(), name: dish.name, loved: dish.loved, price: dish.price ?? "" }, blankDish()]);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const placeName = name.trim();
    if (!placeName) { setError("Which restaurant?"); document.getElementById("visit-place")?.focus(); return; }
    const now = new Date().toISOString();
    const place: Restaurant = match ?? {
      id: newId(), name: placeName, createdAt: now, updatedAt: now,
      cuisine: String(data.get("cuisine") || "").trim() || undefined,
      area: String(data.get("area") || "").trim() || undefined,
    };
    const ordered: DishOrder[] = dishes.filter((dish) => dish.name.trim()).map((dish) => ({ id: dish.id, name: dish.name.trim(), loved: dish.loved || undefined, price: dish.price.trim() || undefined }));
    const next: RestaurantVisit = {
      id: visit?.id ?? newId(),
      restaurantId: place.id,
      date,
      slot: slot || undefined,
      time: String(data.get("time") || "") || undefined,
      dishes: ordered,
      note: String(data.get("note") || "").trim() || undefined,
      rating: !planned && rating ? rating : undefined,
      createdAt: visit?.createdAt ?? now,
      updatedAt: now,
    };
    updateKitchen((kitchen) => ({
      ...kitchen,
      restaurants: match ? kitchen.restaurants ?? [] : [...(kitchen.restaurants ?? []), place],
      visits: visit ? (kitchen.visits ?? []).map((item) => item.id === visit.id ? next : item) : [...(kitchen.visits ?? []), next],
    }));
    onSaved?.(place.id);
    onClose();
  }

  function remove() {
    if (!visit) return;
    updateKitchen((kitchen) => ({ ...kitchen, visits: (kitchen.visits ?? []).filter((item) => item.id !== visit.id) }));
    onClose();
  }

  return <Modal eyebrow={visit ? (planned ? "PLANNED VISIT" : "VISIT") : planned ? "PLAN A VISIT" : "LOG A MEAL OUT"} onClose={onClose} onSubmit={submit}
    actions={<>{visit ? <button type="button" className="text-button danger" onClick={remove}>Delete visit</button> : <span />}<div className="sheet-primary"><button type="button" className="soft-button" onClick={onClose}>Cancel</button><button className="primary-button" type="submit">{visit ? "Save" : planned ? "Add to plan" : "Log it"}</button></div></>}>
    <label htmlFor="visit-place" className="sr-only">Restaurant</label>
    <input id="visit-place" className="sheet-title" autoFocus={!name} autoComplete="off" value={name} placeholder="Restaurant name" aria-invalid={Boolean(error)} onChange={(event) => { setName(event.target.value); setError(""); }} />
    {error && <p className="sheet-hint error">{error}</p>}
    {placeMatches.length > 0 && <div className="recipe-tag-suggestions">{placeMatches.map((item) => <button type="button" key={item.id} onClick={() => setName(item.name)}>{item.name}</button>)}</div>}
    {name.trim() && !match && <div className="eo-new-place">
      <span>New place.</span>{showNew ? null : <button type="button" className="text-button" onClick={() => setShowNew(true)}>Add cuisine or area</button>}
      {showNew && <div className="eo-new-fields"><input name="cuisine" placeholder="Cuisine, e.g. Ramen" aria-label="Cuisine" /><input name="area" placeholder="Area, e.g. Sawtelle" aria-label="Area" /></div>}
    </div>}

    <div className="sheet-rows" style={{ marginTop: 14 }}>
      <label className="sheet-row"><span>Day</span><input name="date" type="date" required value={date} onChange={(event) => setDate(event.target.value)} /></label>
      <div className="sheet-row"><span>Meal</span><div className="sheet-pills" role="radiogroup" aria-label="Meal">{mealSlots(state.kitchen).map((item) => <button type="button" role="radio" aria-checked={slot === item.id} key={item.id} className={slot === item.id ? "active" : ""} onClick={() => setSlot(slot === item.id ? "" : item.id)}>{item.label}</button>)}</div></div>
      <label className="sheet-row"><span>Time</span><input name="time" type="time" defaultValue={visit?.time ?? ""} /></label>
    </div>

    {!planned && <div className="sheet-section">
      <span className="eyebrow">HOW WAS IT?</span>
      <div className="eo-star-input" role="radiogroup" aria-label="Rating" onKeyDown={(event) => {
        if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
        event.preventDefault();
        const next = Math.max(0.5, Math.min(5, (rating || 0) + (event.key === "ArrowRight" ? 0.5 : -0.5)));
        setRating(next);
        (event.currentTarget.querySelector(`[data-value="${next}"]`) as HTMLButtonElement | null)?.focus();
      }}>{[1, 2, 3, 4, 5].map((star) => <span key={star} className="eo-star-slot" style={{ ["--fill" as string]: `${Math.max(0, Math.min(1, rating - star + 1)) * 100}%` }}>
        <span className="eo-star-glyph" aria-hidden="true">★</span>
        {[star - 0.5, star].map((value) => <button type="button" role="radio" key={value} data-value={value} className={value % 1 ? "half left" : "half right"} aria-checked={rating === value} tabIndex={rating === value || (!rating && value === 0.5) ? 0 : -1} aria-label={`${value} ${value === 1 ? "star" : "stars"}`} onClick={() => setRating(rating === value ? 0 : value)} />)}
      </span>)}</div>
      <p className="sheet-hint plain">{rating ? `${rating} of 5 · tap the left or right half of a star for halves · tap the same spot again to clear` : "Tap the left half of a star for a half, the right half for a whole."}</p>
    </div>}

    <div className="sheet-section">
      <span className="eyebrow">{planned ? "WANT TO ORDER" : "WHAT YOU HAD"}</span>
      <ul className="eo-dish-list">{dishes.map((dish, index) => { const last = index === dishes.length - 1; return <li key={dish.id}>
        <button type="button" className={`eo-love ${dish.loved ? "on" : ""}`} aria-pressed={dish.loved} aria-label={dish.loved ? `Unlove ${dish.name || "dish"}` : `Love ${dish.name || "dish"}`} onClick={() => setDish(dish.id, { loved: !dish.loved })} disabled={last && !dish.name.trim()}>{dish.loved ? "♥" : "♡"}</button>
        <input value={dish.name} placeholder={last ? "＋ Dish" : "Dish"} aria-label={`Dish ${index + 1}`} onChange={(event) => setDish(dish.id, { name: event.target.value })} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); document.getElementById(`dish-${dishes[index + 1]?.id}`)?.focus(); } }} id={`dish-${dish.id}`} />
        <input className="eo-price" value={dish.price} placeholder="price" aria-label={`Price of dish ${index + 1}`} onChange={(event) => setDish(dish.id, { price: event.target.value })} />
        {!last && <button type="button" className="sheet-remove" aria-label={`Remove ${dish.name}`} onClick={() => setDishes((items) => items.filter((item) => item.id !== dish.id))}>×</button>}
      </li>; })}</ul>
      {suggestions.length > 0 && <div className="recipe-tag-suggestions"><span>Ordered before:</span>{suggestions.map((dish) => <button type="button" key={dish.name} onClick={() => addSuggestion(dish)}>＋ {dish.loved ? "♥ " : ""}{dish.name}</button>)}</div>}
    </div>

    <div className="sheet-section">
      <span className="eyebrow">NOTE</span>
      <textarea name="note" className="eo-note-input" rows={2} defaultValue={visit?.note ?? ""} placeholder={planned ? "Who's coming, reservation, what to try…" : "How was it? Who were you with?"} />
    </div>
    <p className="sheet-hint plain">{planned ? "A day still ahead is saved as a plan; it shows on your week and on Today." : "Logged as eaten. ♥ the dishes you'd order again."}</p>
  </Modal>;
}

/** Five stars, filled to `value` (halves shown by a partly filled star). */
function Stars({ value, small }: { value: number; small?: boolean }) {
  return <span className={`eo-stars ${small ? "small" : ""}`} role="img" aria-label={`${value % 1 ? value.toFixed(1) : value} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((index) => <span key={index} aria-hidden="true" style={{ ["--fill" as string]: `${Math.max(0, Math.min(1, value - index + 1)) * 100}%` }}>★</span>)}
  </span>;
}

function addDay(date: string) {
  const next = parseDateKey(date);
  next.setDate(next.getDate() + 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`;
}

/* ------------------------------------------------------------ Edit a place */

export function RestaurantModal({ restaurant, onClose }: { restaurant: Restaurant | null; onClose: () => void }) {
  const { state, updateKitchen } = useAurea();
  const [confirming, setConfirming] = useState(false);
  useEffect(() => setConfirming(false), [restaurant]);
  if (!restaurant) return null;
  const visitCount = (state.kitchen?.visits ?? []).filter((visit) => visit.restaurantId === restaurant.id).length;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!restaurant) return;
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") || "").trim();
    if (!name) return;
    const text = (key: string) => String(data.get(key) || "").trim() || undefined;
    updateKitchen((kitchen) => ({ ...kitchen, restaurants: (kitchen.restaurants ?? []).map((item) => item.id === restaurant.id ? { ...item, name, cuisine: text("cuisine"), area: text("area"), notes: text("notes"), updatedAt: new Date().toISOString() } : item) }));
    onClose();
  }

  function remove() {
    if (!restaurant) return;
    if (visitCount && !confirming) { setConfirming(true); return; }
    updateKitchen((kitchen) => ({ ...kitchen, restaurants: (kitchen.restaurants ?? []).filter((item) => item.id !== restaurant.id), visits: (kitchen.visits ?? []).filter((visit) => visit.restaurantId !== restaurant.id) }));
    onClose();
  }

  return <Modal eyebrow="RESTAURANT" onClose={onClose} onSubmit={submit}
    actions={<><button type="button" className="text-button danger" onClick={remove}>{confirming ? `Delete it and ${visitCount} ${visitCount === 1 ? "visit" : "visits"}` : "Delete place"}</button><div className="sheet-primary"><button type="button" className="soft-button" onClick={onClose}>Cancel</button><button className="primary-button" type="submit">Save</button></div></>}>
    <label htmlFor="place-name" className="sr-only">Name</label>
    <input id="place-name" name="name" className="sheet-title" required defaultValue={restaurant.name} placeholder="Restaurant name" />
    <div className="sheet-rows" style={{ marginTop: 14 }}>
      <label className="sheet-row"><span>Cuisine</span><input name="cuisine" defaultValue={restaurant.cuisine ?? ""} placeholder="e.g. Ramen" /></label>
      <label className="sheet-row"><span>Area</span><input name="area" defaultValue={restaurant.area ?? ""} placeholder="Neighborhood or address" /></label>
    </div>
    <div className="sheet-section">
      <span className="eyebrow">NOTES</span>
      <textarea name="notes" className="eo-note-input" rows={3} defaultValue={restaurant.notes ?? ""} placeholder="Parking, best seats, what to skip…" />
    </div>
    {confirming && <p className="sheet-hint error">This also deletes the {visitCount} {visitCount === 1 ? "visit" : "visits"} you logged here. Tap again to confirm.</p>}
  </Modal>;
}

export { isPlanned };
