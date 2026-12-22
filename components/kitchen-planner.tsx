"use client";

import Link from "next/link";
import { DragEvent, FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { addDays, formatShortDate, formatTime, parseDateKey, zonedNow } from "@/lib/aurea/date";
import { weekStart as weekStartOf } from "@/lib/aurea/review";
import { AISLES, MEAL_SLOTS, setItemAisle, groceryListText, aisleInfo, buildGroceryList, cookTime, customMealTypes, isMealSlot, mealSlots, mealTypeLabel, recipeTags, tagTint, emptyKitchen, groceryKey, mealTitle, mealsInWeek, normalizeKitchen, recipeTint, scaleAmount, weekDates, type GroceryLine } from "@/lib/aurea/kitchen";
import type { Aisle, MealSlot, PlannedMeal, Recipe, Restaurant, Task } from "@/lib/aurea/types";
import { AureaLogo } from "./aurea-logo";
import { CroppedPhoto } from "./photo-frame";
import { useAurea } from "./aurea-provider";
import { TaskModal } from "./task-modal";
import { EatingOut, RestaurantModal, VisitModal, type VisitDraft } from "./eating-out";
import { GroceryItemModal, GroceryRunModal, MealModal, RecipeModal, StaplesModal, StoresModal } from "./kitchen-modals";

type Tab = "week" | "recipes" | "groceries" | "out";
type GroceryView = "aisle" | "store" | "meal";

const weekday = (date: string, style: "short" | "long" = "short") => new Intl.DateTimeFormat(undefined, { weekday: style }).format(parseDateKey(date));

export function rangeLabel(start: string) {
  const end = addDays(start, 6);
  const a = parseDateKey(start), b = parseDateKey(end);
  return a.getMonth() === b.getMonth() ? `${formatShortDate(start)} – ${b.getDate()}` : `${formatShortDate(start)} – ${formatShortDate(end)}`;
}

/**
 * Kitchen (This week, Recipes, Eating out). With `section="groceries"` it shows only the
 * grocery list, for Home › Groceries, with Home's own tabs under the header.
 */
export function KitchenPlanner({ section = "kitchen", tabs }: { section?: "kitchen" | "groceries"; tabs?: React.ReactNode } = {}) {
  const { state, hydrated, updateKitchen } = useAurea();
  const kitchen = useMemo(() => state.kitchen ? normalizeKitchen(state.kitchen) : emptyKitchen(), [state.kitchen]);
  const [tab, setTab] = useState<Tab>(section === "groceries" ? "groceries" : "week");
  const [offset, setOffset] = useState(0);
  const [groceryView, setGroceryView] = useState<GroceryView>("aisle");
  const [mealModal, setMealModal] = useState<{ open: boolean; meal?: PlannedMeal | null; date?: string; slot?: MealSlot; recipeId?: string }>({ open: false });
  const [recipeModal, setRecipeModal] = useState<{ open: boolean; recipe?: Recipe | null }>({ open: false });
  const [groceryLine, setGroceryLine] = useState<GroceryLine | null>(null);
  const [storesOpen, setStoresOpen] = useState(false);
  const [staplesOpen, setStaplesOpen] = useState(false);
  const [runModal, setRunModal] = useState<{ open: boolean; storeId?: string }>({ open: false });
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [selectedRecipeId, setSelectedRecipeId] = useState<string | null>(null);
  const [recipeQuery, setRecipeQuery] = useState("");
  const [mealFilter, setMealFilter] = useState("");
  const [tagFilter, setTagFilter] = useState<string[]>([]);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [quickOnly, setQuickOnly] = useState(false);
  const [filterMenu, setFilterMenu] = useState<"meal" | "tags" | null>(null);
  const [showAllRecipes, setShowAllRecipes] = useState(false);
  const [servings, setServings] = useState<number | null>(null);
  const [gathered, setGathered] = useState<string[]>([]);
  const [cooking, setCooking] = useState(false);
  const [newItem, setNewItem] = useState("");
  const [visitDraft, setVisitDraft] = useState<VisitDraft | null>(null);
  const [editingPlace, setEditingPlace] = useState<Restaurant | null>(null);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [addingItem, setAddingItem] = useState(false);
  const [draggedKey, setDraggedKey] = useState<string | null>(null);
  const [overAisle, setOverAisle] = useState<Aisle | null>(null);

  const [shareState, setShareState] = useState<"idle" | "copied">("idle");
  const [shareText, setShareText] = useState<string | null>(null);

  // Arriving from the phone's ＋ › Meal.
  useEffect(() => {
    if (!hydrated || section === "groceries") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("plan")) {
      window.history.replaceState(null, "", "/kitchen");
      setMealModal({ open: true });
    }
    if (params.has("out")) {
      window.history.replaceState(null, "", "/kitchen");
      setTab("out");
      if (params.get("out")) setSelectedPlaceId(params.get("out"));
    }
  }, [hydrated, section]);

  if (!hydrated) return <div className="loading-screen"><span className="brand-mark"><AureaLogo size={36} />Aurea</span><p>{section === "groceries" ? "Opening your groceries…" : "Opening your kitchen…"}</p></div>;

  const today = zonedNow(state.settings.timeZone).dateKey;
  const currentStart = weekStartOf(today, state.settings.weekStartsMonday);
  const start = addDays(currentStart, offset * 7);
  const dates = weekDates(start);
  const recipesById = new Map(kitchen.recipes.map((recipe) => [recipe.id, recipe]));
  const weekMeals = mealsInWeek(kitchen, start);
  const lines = buildGroceryList(kitchen, start);
  const toBuy = lines.filter((line) => !line.checked);
  const inCart = lines.length - toBuy.length;
  const tasksById = new Map(state.tasks.map((task) => [task.id, task]));
  const upcomingRuns = kitchen.groceryRuns
    .map((run) => ({ run, task: tasksById.get(run.taskId) }))
    .filter((item): item is { run: typeof item.run; task: Task } => Boolean(item.task?.dueDate && item.task.dueDate >= today && item.task.status !== "completed"))
    .sort((a, b) => `${a.task.dueDate}${a.task.scheduledTime}`.localeCompare(`${b.task.dueDate}${b.task.scheduledTime}`));
  const nextRun = upcomingRuns[0];
  /** Runs with things recorded as bought, newest first. */
  const pastRuns = kitchen.groceryRuns
    .filter((run) => run.items?.length)
    .map((run) => ({ run, task: tasksById.get(run.taskId) }))
    .sort((a, b) => `${b.task?.dueDate ?? b.run.weekStart}${b.task?.scheduledTime ?? ""}`.localeCompare(`${a.task?.dueDate ?? a.run.weekStart}${a.task?.scheduledTime ?? ""}`))
    .slice(0, 8);
  const defaultPlanDate = today >= start && today <= addDays(start, 6) ? today : start;
  const weekTitle = offset === 0 ? "This week" : offset === -1 ? "Last week" : offset === 1 ? "Next week" : `Week of ${formatShortDate(start)}`;
  const favorites = kitchen.recipes.filter((recipe) => recipe.favorite).length;
  const storesUsed = new Set(toBuy.map((line) => line.storeId ?? "any")).size;

  /* ------------------------------------------------------------ actions */
  function toggleLine(line: GroceryLine) {
    updateKitchen((current) => {
      if (line.manualId) return { ...current, groceries: current.groceries.map((item) => item.id === line.manualId ? { ...item, checked: !item.checked } : item) };
      const checks = new Set(current.groceryChecks[start] ?? []);
      if (checks.has(line.key)) checks.delete(line.key); else checks.add(line.key);
      return { ...current, groceryChecks: { ...current.groceryChecks, [start]: [...checks] } };
    });
  }

  function addManual(name: string) {
    const clean = name.trim();
    if (!clean) return;
    const key = groceryKey(clean);
    if (lines.some((line) => !line.checked && line.manualId && groceryKey(line.name) === key)) return;
    updateKitchen((current) => ({ ...current, groceries: [...current.groceries, { id: crypto.randomUUID(), name: clean, checked: false, createdAt: new Date().toISOString() }] }));
  }

  function submitNewItem(event: FormEvent) {
    event.preventDefault();
    addManual(newItem);
    setNewItem("");
  }

  /** Send what's left to buy: the share sheet on a phone, otherwise copied to paste anywhere. */
  async function shareList() {
    const title = `Groceries · ${rangeLabel(start)}`;
    const text = groceryListText(lines, { title, by: groceryView === "store" ? "store" : "aisle", stores: kitchen.stores });
    if (typeof navigator.share === "function") {
      try { await navigator.share({ title, text }); return; } catch (error) { if ((error as Error).name === "AbortError") return; }
    }
    try {
      await navigator.clipboard.writeText(text);
      setShareState("copied");
      window.setTimeout(() => setShareState("idle"), 2200);
    } catch {
      setShareText(text);
    }
  }

  function clearChecked() {
    const checkedMealKeys = lines.filter((line) => line.checked && !line.manualId).map((line) => line.key);
    updateKitchen((current) => ({
      ...current,
      groceries: current.groceries.filter((item) => !item.checked),
      groceryCleared: { ...current.groceryCleared, [start]: [...new Set([...(current.groceryCleared[start] ?? []), ...checkedMealKeys])] },
    }));
  }

  function assignAisle(key: string | null, aisle: Aisle) {
    const line = key ? lines.find((item) => item.key === key) : undefined;
    if (!line || line.aisle === aisle) return;
    updateKitchen((current) => setItemAisle(current, line.name, aisle));
  }

  function assignStore(key: string | null, storeId: string | null) {
    if (!key) return;
    const line = lines.find((item) => item.key === key);
    if (!line) return;
    const memory = groceryKey(line.name);
    updateKitchen((current) => {
      const itemStores = { ...current.itemStores };
      if (storeId) itemStores[memory] = storeId; else delete itemStores[memory];
      return { ...current, itemStores };
    });
  }

  /* ------------------------------------------------------------ pieces */
  const groceryRow = (line: GroceryLine, draggable = false) => <div key={line.key} className={`kitchen-grocery-row ${line.checked ? "checked" : ""} ${draggedKey === line.key ? "dragging" : ""}`} draggable={draggable} title={draggable ? "Drag to another section" : undefined} onDragStart={(event: DragEvent) => { event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", line.name); setDraggedKey(line.key); }} onDragEnd={() => { setDraggedKey(null); setOverAisle(null); }}>
    <button type="button" className={`checkbox ${line.checked ? "checked" : ""}`} onClick={() => toggleLine(line)} aria-label={`${line.checked ? "Uncheck" : "Check off"} ${line.name}`}>{line.checked ? "✓" : ""}</button>
    <button type="button" className="kitchen-grocery-copy" onClick={() => setGroceryLine(line)}>
      <span>{line.name}</span>
      <small>{[line.amount, line.meals.length ? line.meals.join(", ") : "Added by you"].filter(Boolean).join(" · ")}</small>
    </button>
  </div>;

  /** Items grouped by aisle. With `droppable`, items can be dragged to another aisle; every aisle shows as a drop spot while dragging. */
  const aisleGroups = (items: GroceryLine[], small = false, droppable = false) => {
    const dragging = droppable && draggedKey !== null;
    return AISLES.map((aisle) => ({ aisle, items: items.filter((line) => line.aisle === aisle.id) })).filter((group) => group.items.length || dragging).map(({ aisle, items: group }) => <div key={aisle.id}
      className={`kitchen-aisle ${small ? "small" : ""} ${dragging ? "drop-ready" : ""} ${dragging && overAisle === aisle.id ? "drop-over" : ""}`}
      onDragOver={droppable ? (event: DragEvent) => { if (!draggedKey) return; event.preventDefault(); event.dataTransfer.dropEffect = "move"; if (overAisle !== aisle.id) setOverAisle(aisle.id); } : undefined}
      onDragLeave={droppable ? (event: DragEvent) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOverAisle((current) => current === aisle.id ? null : current); } : undefined}
      onDrop={droppable ? (event: DragEvent) => { event.preventDefault(); assignAisle(draggedKey, aisle.id); setDraggedKey(null); setOverAisle(null); } : undefined}>
      <div className="kitchen-aisle-heading">{!small && <i style={{ background: aisle.color }} />}<span>{aisle.label}</span>{!small && <small>{group.filter((line) => !line.checked).length}</small>}</div>
      {group.map((line) => groceryRow(line, groceryView === "store" || droppable))}
      {dragging && group.length === 0 && <p className="kitchen-aisle-drop">Drop here</p>}
    </div>);
  };

  const weekPill = <div className="cal-segment cal-nav">
    <button onClick={() => setOffset(offset - 1)} aria-label="Previous week">‹</button>
    {offset !== 0 && <button className="active" onClick={() => setOffset(0)}>This week</button>}
    <button onClick={() => setOffset(offset + 1)} aria-label="Next week">›</button>
  </div>;

  const runLine = nextRun ? <div className="kitchen-run"><span>{weekday(nextRun.task.dueDate!)}</span><strong>{formatTime(nextRun.task.scheduledTime)} · on Today</strong></div> : null;

  /* ------------------------------------------------------------ header */
  const heading = tab === "recipes" ? "Recipes" : tab === "groceries" ? "Groceries" : tab === "out" ? "Eating out" : weekTitle;
  const places = kitchen.restaurants ?? [];
  const pastVisits = (kitchen.visits ?? []).filter((visit) => visit.date <= today).length;
  const subtitle = tab === "out"
    ? `${places.length} ${places.length === 1 ? "place" : "places"} · ${pastVisits} ${pastVisits === 1 ? "meal" : "meals"} logged`
    : tab === "recipes"
    ? `${kitchen.recipes.length} ${kitchen.recipes.length === 1 ? "recipe" : "recipes"} · ${favorites} ${favorites === 1 ? "favorite" : "favorites"}`
    : tab === "groceries"
      ? groceryView === "store" ? `${toBuy.length} to buy across ${storesUsed} ${storesUsed === 1 ? "store" : "stores"} · for ${rangeLabel(start)}` : `${toBuy.length} to buy · ${inCart} in the cart · for ${rangeLabel(start)}`
      : `${rangeLabel(start)} · ${weekMeals.length} ${weekMeals.length === 1 ? "meal" : "meals"} planned · ${toBuy.length} ${toBuy.length === 1 ? "grocery" : "groceries"} to buy`;

  /* ------------------------------------------------------------ recipes */
  const filteredRecipes = kitchen.recipes.filter((recipe) => {
    if (quickOnly && (recipe.minutes ?? Infinity) > 20) return false;
    if (favoritesOnly && !recipe.favorite) return false;
    if (mealFilter && recipe.mealType?.toLowerCase() !== mealFilter.toLowerCase()) return false;
    if (tagFilter.length && !tagFilter.every((wanted) => (recipe.tags ?? []).some((tag) => tag.toLowerCase() === wanted.toLowerCase()))) return false;
    const query = recipeQuery.trim().toLowerCase();
    if (query && ![recipe.title, recipe.description ?? "", ...(recipe.tags ?? []), ...recipe.ingredients.map((item) => item.name)].some((text) => text.toLowerCase().includes(query))) return false;
    return true;
  }).sort((a, b) => Number(Boolean(b.favorite)) - Number(Boolean(a.favorite)) || a.title.localeCompare(b.title));
  const visibleRecipes = showAllRecipes ? filteredRecipes : filteredRecipes.slice(0, 8);
  const selectedRecipe = (selectedRecipeId && recipesById.get(selectedRecipeId)) || filteredRecipes[0] || kitchen.recipes[0];
  const recipeServings = selectedRecipe ? (servings ?? selectedRecipe.serves ?? null) : null;
  const scaleFactor = selectedRecipe?.serves && recipeServings ? recipeServings / selectedRecipe.serves : 1;
  const nextPlanned = selectedRecipe ? kitchen.meals.filter((meal) => meal.recipeId === selectedRecipe.id && meal.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0] : undefined;

  function selectRecipe(id: string) {
    setSelectedRecipeId(id);
    setServings(null);
    setGathered([]);
    setCooking(false);
  }

  return <>
    <header className="page-header kitchen-header">
      <div><p className="mobile-brand"><AureaLogo size={24} />Aurea</p><span className="eyebrow">{section === "groceries" ? "HOME" : "KITCHEN"}</span><h1>{heading}</h1><p className="subtitle">{subtitle}</p></div>
      <div className="header-actions kitchen-actions">
        {tab !== "recipes" && tab !== "out" && weekPill}
        {tab === "week" && <button className="primary-button" onClick={() => setMealModal({ open: true, date: defaultPlanDate })}>＋ Plan a meal</button>}
        {tab === "recipes" && <button className="primary-button" onClick={() => setRecipeModal({ open: true })}>＋ New recipe</button>}
        {tab === "out" && <button className="primary-button" onClick={() => setVisitDraft({ date: today })}>＋ Log or plan a meal out</button>}
        {tab === "groceries" && <>{groceryView === "store" ? <button className="soft-button" onClick={() => setStoresOpen(true)}>Manage stores</button> : <button className="soft-button" onClick={clearChecked} disabled={!inCart}>Clear checked</button>}<button className="primary-button" onClick={() => setRunModal({ open: true })}>Plan a grocery run</button></>}
      </div>
    </header>

    {section === "groceries" ? tabs : <nav className="kitchen-tabs" aria-label="Kitchen">
      <button className={tab === "week" ? "active" : ""} onClick={() => setTab("week")}>This week</button>
      <button className={tab === "recipes" ? "active" : ""} onClick={() => setTab("recipes")}>Recipes · {kitchen.recipes.length}</button>
      <button className={tab === "out" ? "active" : ""} onClick={() => setTab("out")}>Eating out{places.length ? ` · ${places.length}` : ""}</button>
    </nav>}

    {tab === "week" && <div className="kitchen-week-layout">
      <section>
        <div className="kitchen-plan" role="table" aria-label="Meal plan">
          <div className="kitchen-plan-row head" role="row"><span role="columnheader">DAY</span>{mealSlots(kitchen).map((slot) => <span role="columnheader" key={slot.id}>{slot.label.toUpperCase()}</span>)}</div>
          {dates.map((date) => {
            const slotLabels = new Map(mealSlots(kitchen).map((slot) => [slot.id, slot.label]));
            const past = date < today;
            const isToday = date === today;
            return <div role="row" key={date} className={`kitchen-plan-row ${past ? "past" : ""} ${isToday ? "today" : ""}`}>
              <span role="rowheader" className="kitchen-plan-day">{weekday(date)} {parseDateKey(date).getDate()}{isToday ? " · today" : ""}</span>
              {MEAL_SLOTS.map((slot) => {
                const meals = weekMeals.filter((meal) => meal.date === date && meal.slot === slot.id);
                const outings = (kitchen.visits ?? []).filter((visit) => visit.date === date && (visit.slot ?? "dinner") === slot.id);
                return <span role="cell" key={slot.id} className="kitchen-plan-cell">
                  <span className="kitchen-plan-slot" aria-hidden="true">{slotLabels.get(slot.id) ?? slot.label}</span>
                  {outings.map((visit) => <button type="button" key={visit.id} className="kitchen-meal out" onClick={() => setVisitDraft({ visit })}>{places.find((place) => place.id === visit.restaurantId)?.name ?? "Eating out"}{visit.time ? <small>{formatTime(visit.time)}</small> : null}</button>)}
                  {meals.map((meal) => <button type="button" key={meal.id} className={`kitchen-meal ${meal.recipeId ? "recipe" : ""}`} onClick={() => setMealModal({ open: true, meal })}>{mealTitle(meal, recipesById)}{meal.time ? <small>{formatTime(meal.time)}</small> : null}</button>)}
                  {!meals.length && !outings.length && <button type="button" className="kitchen-plan-add" onClick={() => setMealModal({ open: true, date, slot: slot.id })}>{past ? "＋ Log" : "＋ Add"}</button>}
                </span>;
              })}
            </div>;
          })}
        </div>
        <p className="kitchen-note">Meals with a time also show on Today&apos;s schedule. On past days you can log what you ate; those meals don&apos;t add groceries.</p>
      </section>

      <aside className="kitchen-side">
        <div className="kitchen-side-heading"><span className="eyebrow">GROCERIES · {toBuy.length} LEFT</span><button type="button" className="text-button" onClick={() => setAddingItem(true)}>＋ Add item</button></div>
        {addingItem && <form className="kitchen-add-item compact" onSubmit={(event) => { submitNewItem(event); }}><input autoFocus value={newItem} onChange={(event) => setNewItem(event.target.value)} onBlur={() => { if (!newItem.trim()) setAddingItem(false); }} placeholder="Add an item, e.g. oat milk" aria-label="New grocery item" /></form>}
        {lines.length === 0 ? <p className="kitchen-empty">Plan meals with recipes and their ingredients land here, or add items yourself.</p> : aisleGroups(lines)}
        <Link className="kitchen-link" href="/home?tab=groceries">Open Groceries in Home →</Link>
        {nextRun ? <button type="button" className="kitchen-link" onClick={() => setEditingTask(nextRun.task)}>Grocery run {weekday(nextRun.task.dueDate!)} {formatTime(nextRun.task.scheduledTime)} · on Today →</button> : <button type="button" className="kitchen-link" onClick={() => setRunModal({ open: true })}>Add a grocery run to Today →</button>}
      </aside>
    </div>}

    {tab === "recipes" && (kitchen.recipes.length === 0 ? <section className="kitchen-empty-state">
      <h2>Your recipe box is empty</h2><p>Add the recipes you cook. Plan them into your week and their ingredients go straight onto the grocery list.</p>
      <button className="primary-button" onClick={() => setRecipeModal({ open: true })}>＋ New recipe</button>
    </section> : <div className="kitchen-recipes-layout">
      <section className="kitchen-recipe-list">
        <RecipeFilters
          recipes={kitchen.recipes}
          mealTypes={customMealTypes(kitchen, kitchen.recipes.map((recipe) => isMealSlot(recipe.mealType) ? undefined : recipe.mealType))}
          slots={mealSlots(kitchen)}
          query={recipeQuery} onQuery={(value) => { setRecipeQuery(value); setShowAllRecipes(false); }}
          meal={mealFilter} onMeal={(value) => { setMealFilter(value); setShowAllRecipes(false); }}
          tags={tagFilter} onTags={(value) => { setTagFilter(value); setShowAllRecipes(false); }}
          favoritesOnly={favoritesOnly} onFavoritesOnly={setFavoritesOnly}
          quickOnly={quickOnly} onQuickOnly={setQuickOnly}
          menu={filterMenu} onMenu={setFilterMenu}
        />
        {(recipeQuery.trim() || mealFilter || tagFilter.length > 0 || favoritesOnly || quickOnly) && <p className="rf-count"><span>{filteredRecipes.length} {filteredRecipes.length === 1 ? "recipe" : "recipes"}</span><button type="button" className="text-button" onClick={() => { setRecipeQuery(""); setMealFilter(""); setTagFilter([]); setFavoritesOnly(false); setQuickOnly(false); }}>Clear</button></p>}
        {filteredRecipes.length === 0 && <p className="kitchen-empty">No recipes match.</p>}
        {visibleRecipes.map((recipe) => <button type="button" key={recipe.id} className={`kitchen-recipe-item ${selectedRecipe?.id === recipe.id ? "active" : ""}`} onClick={() => selectRecipe(recipe.id)}>
          <span className="kitchen-thumb" style={{ background: recipeTint(recipe) }}>{recipe.photo && <CroppedPhoto src={recipe.photo} position={recipe.photoPosition} zoom={recipe.photoZoom} />}</span>
          <span><strong>{recipe.title}</strong><small>{[cookTime(recipe.minutes) || null, recipe.favorite ? "★ Favorite" : recipe.mealType ? mealTypeLabel(recipe.mealType, kitchen) : null, recipe.tags?.[0]].filter(Boolean).join(" · ")}</small></span>
        </button>)}
        {!showAllRecipes && filteredRecipes.length > visibleRecipes.length && <button type="button" className="kitchen-link" onClick={() => setShowAllRecipes(true)}>Show all {filteredRecipes.length}</button>}
      </section>

      {selectedRecipe && <article className="kitchen-recipe-detail rp">
        <header className="rp-head">
          <button type="button" className="rp-photo" style={{ background: recipeTint(selectedRecipe) }} onClick={() => setRecipeModal({ open: true, recipe: selectedRecipe })} aria-label={selectedRecipe.photo ? "Edit photo" : "Add a photo"}>
            {selectedRecipe.photo ? <CroppedPhoto src={selectedRecipe.photo} alt="" position={selectedRecipe.photoPosition} zoom={selectedRecipe.photoZoom} /> : <span>＋ Photo</span>}
          </button>
          <div className="rp-copy">
            <span className="eyebrow">RECIPE</span>
            <div className="rp-title"><h2>{selectedRecipe.title}</h2><button type="button" className={`kitchen-star ${selectedRecipe.favorite ? "on" : ""}`} aria-pressed={Boolean(selectedRecipe.favorite)} aria-label={selectedRecipe.favorite ? "Remove from favorites" : "Add to favorites"} onClick={() => updateKitchen((current) => ({ ...current, recipes: current.recipes.map((item) => item.id === selectedRecipe.id ? { ...item, favorite: !item.favorite } : item) }))}>{selectedRecipe.favorite ? "★" : "☆"}</button></div>
            {selectedRecipe.description && <p className="rp-description">{selectedRecipe.description}</p>}
            {(selectedRecipe.mealType || (selectedRecipe.tags ?? []).length > 0) && <p className="rp-categories">{[selectedRecipe.mealType ? mealTypeLabel(selectedRecipe.mealType, kitchen) : null, ...(selectedRecipe.tags ?? [])].filter(Boolean).join(" · ")}</p>}
            <p className="rp-facts">{[selectedRecipe.minutes ? `◷ ${cookTime(selectedRecipe.minutes)}` : null, selectedRecipe.serves ? `Serves ${selectedRecipe.serves}` : null, selectedRecipe.ingredients.length ? `${selectedRecipe.ingredients.length} ingredients` : null, nextPlanned ? `On your plan ${nextPlanned.date === today ? "today" : weekday(nextPlanned.date, "long")}` : null].filter(Boolean).join("   ·   ")}</p>
          </div>
          <div className="rp-actions">
            <button className="primary-button" onClick={() => setMealModal({ open: true, date: defaultPlanDate, slot: isMealSlot(selectedRecipe.mealType) ? selectedRecipe.mealType : "dinner", recipeId: selectedRecipe.id })}>Add to week</button>
            <button className="soft-button rp-cook" onClick={() => setCooking(true)} disabled={!selectedRecipe.steps.length} title={selectedRecipe.steps.length ? "One step at a time, big enough to read from the counter" : "Add steps to cook along"}>Start cooking</button>
            <button type="button" className="text-button" onClick={() => setRecipeModal({ open: true, recipe: selectedRecipe })}>Edit recipe</button>
          </div>
        </header>
        <div className="rp-body">
          <section>
            <div className="rp-section-head"><span className="eyebrow">INGREDIENTS · {selectedRecipe.ingredients.length}</span>
              {recipeServings ? <div className="rp-servings"><button type="button" aria-label="Fewer servings" onClick={() => setServings(Math.max(1, recipeServings - 1))}>−</button><span>for {recipeServings}</span><button type="button" aria-label="More servings" onClick={() => setServings(recipeServings + 1)}>＋</button></div> : null}
            </div>
            {selectedRecipe.ingredients.length === 0 ? <button type="button" className="rp-empty" onClick={() => setRecipeModal({ open: true, recipe: selectedRecipe })}>No ingredients yet. <b>＋ Add ingredients</b></button> : <ul className="rp-ingredients">{selectedRecipe.ingredients.map((item) => { const got = gathered.includes(item.id); return <li key={item.id}><label className={got ? "got" : ""}><input type="checkbox" checked={got} onChange={() => setGathered(got ? gathered.filter((id) => id !== item.id) : [...gathered, item.id])} /><span>{item.name}</span><small>{scaleAmount(item.amount, scaleFactor) || "—"}</small></label></li>; })}</ul>}
          </section>
          <section>
            <div className="rp-section-head"><span className="eyebrow">STEPS{selectedRecipe.steps.length ? ` · ${selectedRecipe.steps.length}` : ""}</span></div>
            {selectedRecipe.steps.length === 0 ? <button type="button" className="rp-empty" onClick={() => setRecipeModal({ open: true, recipe: selectedRecipe })}>No steps yet. <b>＋ Add the first step</b></button> : <ol className="rp-steps">{selectedRecipe.steps.map((step, index) => <li key={step.id}><span>{index + 1}</span><p>{step.text}</p></li>)}</ol>}
          </section>
        </div>
        {cooking && <CookMode recipe={selectedRecipe} scale={scaleFactor} onClose={() => setCooking(false)} />}
      </article>}
    </div>)}

    {tab === "out" && <EatingOut kitchen={kitchen} today={today} selectedId={selectedPlaceId} onSelect={setSelectedPlaceId} onVisit={setVisitDraft} onEditRestaurant={setEditingPlace} />}
    {tab === "groceries" && <div className={`kitchen-groceries-layout ${groceryView === "store" ? "full" : ""}`}>
      <section>
        <div className="kitchen-grocery-toolbar">
          <form className="kitchen-add-item" onSubmit={submitNewItem}><span aria-hidden="true">＋</span><input value={newItem} onChange={(event) => setNewItem(event.target.value)} placeholder="Add an item, e.g. oat milk" aria-label="New grocery item" /></form>
          <button type="button" className="kitchen-share" onClick={shareList} disabled={!toBuy.length} aria-live="polite"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 15V3M7 8l5-5 5 5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></svg>{shareState === "copied" ? "Copied to paste" : "Share list"}</button>
          <div className="cal-segment" role="group" aria-label="Group groceries">{(["aisle", "store", "meal"] as GroceryView[]).map((view) => <button key={view} className={groceryView === view ? "active" : ""} onClick={() => setGroceryView(view)}>By {view}</button>)}</div>
        </div>

        {lines.length === 0 && <p className="kitchen-empty">Nothing on the list for {rangeLabel(start)}. Plan meals with recipes, or add items above.</p>}

        {groceryView === "aisle" && lines.length > 0 && <div className="kitchen-columns">{aisleGroups(lines, false, true)}</div>}

        {groceryView === "meal" && lines.length > 0 && <div className="kitchen-columns">{[...new Set(lines.flatMap((line) => line.meals))].map((meal) => <div key={meal} className="kitchen-aisle"><div className="kitchen-aisle-heading"><span>{meal}</span><small>{lines.filter((line) => line.meals.includes(meal) && !line.checked).length}</small></div>{lines.filter((line) => line.meals.includes(meal)).map((line) => groceryRow(line))}</div>)}
          {lines.some((line) => !line.meals.length) && <div className="kitchen-aisle"><div className="kitchen-aisle-heading"><span>Added by you</span><small>{lines.filter((line) => !line.meals.length && !line.checked).length}</small></div>{lines.filter((line) => !line.meals.length).map((line) => groceryRow(line))}</div>}
        </div>}

        {groceryView === "store" && <>
          {kitchen.stores.length === 0 && <p className="kitchen-empty">Add the places you shop with <button type="button" className="text-button inline" onClick={() => setStoresOpen(true)}>Manage stores</button>, then drag items onto a store (or tap an item to pick one).</p>}
          <div className="kitchen-stores">
            {[...kitchen.stores.map((store) => ({ id: store.id as string | null, name: store.name })), { id: null, name: "Any store" }].map((store) => {
              const items = lines.filter((line) => (line.storeId ?? null) === store.id);
              if (store.id === null && !items.length && kitchen.stores.length) return null;
              const run = store.id ? upcomingRuns.find((item) => item.run.storeId === store.id) : undefined;
              return <div key={store.id ?? "any"} className={`kitchen-store ${store.id === null ? "any" : ""} ${draggedKey ? "drop-ready" : ""}`} onDragOver={(event: DragEvent) => { if (draggedKey) event.preventDefault(); }} onDrop={(event: DragEvent) => { event.preventDefault(); assignStore(draggedKey, store.id); setDraggedKey(null); }}>
                <div className="kitchen-store-heading"><h3>{store.name}</h3><small>{items.filter((line) => !line.checked).length} {items.filter((line) => !line.checked).length === 1 ? "item" : "items"}</small></div>
                {store.id === null ? <p className="kitchen-store-sub">Not assigned yet. Drag onto a store.</p> : run ? <button type="button" className="kitchen-store-sub" onClick={() => setEditingTask(run.task)}>Run planned {weekday(run.task.dueDate!)} {formatTime(run.task.scheduledTime)}</button> : <button type="button" className="kitchen-store-sub action" onClick={() => setRunModal({ open: true, storeId: store.id ?? undefined })}>＋ Plan a run</button>}
                {items.length > 3 ? aisleGroups(items, true) : items.map((line) => groceryRow(line, true))}
              </div>;
            })}
          </div>
          <p className="kitchen-note">Aurea remembers where you buy each item, so next time it lands under the right store automatically.</p>
        </>}
      </section>

      {groceryView !== "store" && <aside className="kitchen-side">
        <div className="kitchen-side-block"><span className="eyebrow">NEXT GROCERY RUN</span>
          {runLine ?? <p className="kitchen-empty">None planned yet.</p>}
          {nextRun ? <button type="button" className="kitchen-link small" onClick={() => setEditingTask(nextRun.task)}>Change time</button> : <button type="button" className="kitchen-link small" onClick={() => setRunModal({ open: true })}>＋ Plan a grocery run</button>}
        </div>
        {pastRuns.length > 0 && <div className="kitchen-side-block"><span className="eyebrow">PAST RUNS</span>
          <ul className="kitchen-past-runs">{pastRuns.map(({ run, task }) => { const store = kitchen.stores.find((item) => item.id === run.storeId); const count = run.items!.length; return <li key={run.id}><details>
            <summary><span>{task?.dueDate ? parseDateKey(task.dueDate).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }) : `Week of ${formatShortDate(run.weekStart)}`}{store ? ` · ${store.name}` : ""}</span><small>{count} {count === 1 ? "item" : "items"}</small></summary>
            <ul>{run.items!.map((item, index) => <li key={`${item.name}-${index}`}>{item.name}{item.amount ? <small> · {item.amount}</small> : null}</li>)}</ul>
          </details></li>; })}</ul>
        </div>}
        <div className="kitchen-side-block"><span className="eyebrow">QUICK ADD · STAPLES</span>
          <div className="kitchen-chip-row">{kitchen.staples.map((staple) => <button type="button" key={staple} className="kitchen-chip" onClick={() => addManual(staple)}>＋ {staple}</button>)}<button type="button" className="kitchen-chip dashed" onClick={() => setStaplesOpen(true)}>Edit staples</button></div>
        </div>
        <div className="kitchen-side-block"><span className="eyebrow">FROM THIS WEEK&apos;S MEALS</span>
          {(() => {
            const counts = new Map<string, number>();
            lines.forEach((line) => line.meals.forEach((meal) => counts.set(meal, (counts.get(meal) ?? 0) + 1)));
            return counts.size === 0 ? <p className="kitchen-empty">No recipes planned this week.</p> : <ul className="kitchen-meal-counts">{[...counts].map(([meal, count]) => <li key={meal}><span>{meal}</span><small>{count} {count === 1 ? "item" : "items"}</small></li>)}</ul>;
          })()}
          <p className="kitchen-note">Remove a meal from the week and its items leave the list too.</p>
        </div>
      </aside>}
    </div>}

    {shareText && <div className="sheet-backdrop" role="presentation" onMouseDown={() => setShareText(null)}><div className="task-sheet" role="dialog" aria-label="Grocery list to send" onMouseDown={(event) => event.stopPropagation()}>
      <div className="sheet-top"><span className="eyebrow">SHARE LIST</span><button type="button" className="sheet-close" onClick={() => setShareText(null)} aria-label="Close">×</button></div>
      <div className="sheet-body"><p className="kitchen-modal-note">Select it all and copy it into a message.</p><textarea className="kitchen-share-text" readOnly value={shareText} rows={16} onFocus={(event) => event.currentTarget.select()} autoFocus /></div>
    </div></div>}
    <MealModal open={mealModal.open} onClose={() => setMealModal({ open: false })} meal={mealModal.meal} defaultDate={mealModal.date ?? defaultPlanDate} defaultSlot={mealModal.slot} defaultRecipeId={mealModal.recipeId} onEatOut={(date, slot) => { setMealModal({ open: false }); setVisitDraft({ date, slot }); }} />
    <VisitModal draft={visitDraft} onClose={() => setVisitDraft(null)} onSaved={(id) => setSelectedPlaceId(id)} />
    <RestaurantModal restaurant={editingPlace} onClose={() => setEditingPlace(null)} />
    <RecipeModal open={recipeModal.open} onClose={() => setRecipeModal({ open: false })} recipe={recipeModal.recipe} onSaved={(id) => { setSelectedRecipeId(id); setServings(null); }} />
    <GroceryItemModal line={groceryLine} onClose={() => setGroceryLine(null)} weekStart={start} />
    <StoresModal open={storesOpen} onClose={() => setStoresOpen(false)} />
    <StaplesModal open={staplesOpen} onClose={() => setStaplesOpen(false)} />
    <GroceryRunModal open={runModal.open} onClose={() => setRunModal({ open: false })} weekStart={start} defaultDate={defaultPlanDate} storeId={runModal.storeId} lines={lines} />
    <TaskModal open={Boolean(editingTask)} onClose={() => setEditingTask(null)} task={editingTask} />
  </>;
}

export { aisleInfo };

/** Cook along: one step at a time, big enough to read from the counter. */
function CookMode({ recipe, scale, onClose }: { recipe: Recipe; scale: number; onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const [showIngredients, setShowIngredients] = useState(false);
  const step = recipe.steps[index];
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight") setIndex((current) => Math.min(recipe.steps.length - 1, current + 1));
      if (event.key === "ArrowLeft") setIndex((current) => Math.max(0, current - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [recipe.steps.length, onClose]);
  if (!step) return null;
  const last = index === recipe.steps.length - 1;
  return <div className="cook-mode" role="dialog" aria-label={`Cooking ${recipe.title}`}>
    <div className="cook-top"><span className="eyebrow">COOKING · {recipe.title.toUpperCase()}</span><button type="button" className="sheet-close" onClick={onClose} aria-label="Close">×</button></div>
    <div className="cook-progress" aria-hidden="true">{recipe.steps.map((item, i) => <i key={item.id} className={i <= index ? "on" : ""} />)}</div>
    <div className="cook-step"><span className="cook-count">Step {index + 1} of {recipe.steps.length}</span><p>{step.text}</p></div>
    {showIngredients && <ul className="cook-ingredients">{recipe.ingredients.map((item) => <li key={item.id}><span>{item.name}</span><small>{scaleAmount(item.amount, scale)}</small></li>)}</ul>}
    <div className="cook-controls">
      <button type="button" className="soft-button" onClick={() => setIndex(Math.max(0, index - 1))} disabled={index === 0}>← Back</button>
      <button type="button" className="text-button" onClick={() => setShowIngredients(!showIngredients)}>{showIngredients ? "Hide ingredients" : "Ingredients"}</button>
      {last ? <button type="button" className="primary-button" onClick={onClose}>Done</button> : <button type="button" className="primary-button" onClick={() => setIndex(index + 1)}>Next →</button>}
    </div>
  </div>;
}

type RecipeFiltersProps = {
  recipes: Recipe[]; mealTypes: string[]; slots: { id: MealSlot; label: string; hidden: boolean }[];
  query: string; onQuery: (value: string) => void;
  meal: string; onMeal: (value: string) => void;
  tags: string[]; onTags: (value: string[]) => void;
  favoritesOnly: boolean; onFavoritesOnly: (value: boolean) => void;
  quickOnly: boolean; onQuickOnly: (value: boolean) => void;
  menu: "meal" | "tags" | null; onMenu: (value: "meal" | "tags" | null) => void;
};

/** Search, a Meal menu, a Tags menu, and Favorites / Quick toggles. */
function RecipeFilters({ recipes, mealTypes, slots, query, onQuery, meal, onMeal, tags, onTags, favoritesOnly, onFavoritesOnly, quickOnly, onQuickOnly, menu, onMenu }: RecipeFiltersProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const onDown = (event: MouseEvent | TouchEvent) => { if (!ref.current?.contains(event.target as Node)) onMenu(null); };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onMenu(null); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("touchstart", onDown); document.removeEventListener("keydown", onKey); };
  }, [menu, onMenu]);
  const allTags = recipeTags(recipes);
  const count = (test: (recipe: Recipe) => boolean) => recipes.filter(test).length;
  const meals = [...slots.filter((slot) => !slot.hidden || slot.id === meal).map((slot) => ({ id: slot.id as string, label: slot.label })), ...mealTypes.map((name) => ({ id: name, label: name }))];
  const mealLabel = meal ? (slots.find((slot) => slot.id === meal)?.label ?? meal) : "All";
  const tagsLabel = tags.length === 0 ? "All" : tags.length === 1 ? tags[0] : `${tags[0]} +${tags.length - 1}`;
  return <div className="rf" ref={ref}>
    <label className="rf-search">
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      <input type="search" value={query} onChange={(event) => onQuery(event.target.value)} placeholder="Search recipes or ingredients" aria-label="Search recipes" />
    </label>
    <div className="rf-row">
      <div className="rf-menu-wrap">
        <button type="button" className={`rf-menu-button ${meal ? "on" : ""}`} aria-haspopup="true" aria-expanded={menu === "meal"} onClick={() => onMenu(menu === "meal" ? null : "meal")}>Meal: <b>{mealLabel}</b><span aria-hidden="true">▾</span></button>
        {menu === "meal" && <div className="rf-menu" role="menu">
          <button type="button" role="menuitemradio" aria-checked={!meal} className={!meal ? "on" : ""} onClick={() => { onMeal(""); onMenu(null); }}><span className="rf-menu-label">All meals</span><small>{recipes.length}</small></button>
          {meals.map((item) => <button type="button" role="menuitemradio" key={item.id} aria-checked={meal === item.id} className={meal === item.id ? "on" : ""} onClick={() => { onMeal(meal === item.id ? "" : item.id); onMenu(null); }}><span className="rf-menu-label">{item.label}</span><small>{count((recipe) => recipe.mealType?.toLowerCase() === item.id.toLowerCase())}</small></button>)}
        </div>}
      </div>
      <div className="rf-menu-wrap">
        <button type="button" className={`rf-menu-button ${tags.length ? "on" : ""}`} aria-haspopup="true" aria-expanded={menu === "tags"} onClick={() => onMenu(menu === "tags" ? null : "tags")} disabled={!allTags.length} title={allTags.length ? undefined : "Add tags to a recipe to filter by them"}>Tags: <b>{tagsLabel}</b><span aria-hidden="true">▾</span></button>
        {menu === "tags" && <div className="rf-menu" role="menu">
          {allTags.map((tag) => { const on = tags.some((other) => other.toLowerCase() === tag.toLowerCase()); return <label key={tag} className={on ? "on" : ""}><input type="checkbox" checked={on} onChange={() => onTags(on ? tags.filter((other) => other.toLowerCase() !== tag.toLowerCase()) : [...tags, tag])} /><i aria-hidden="true" style={{ background: tagTint(tag) }} /><span className="rf-menu-label">{tag}</span><small>{count((recipe) => (recipe.tags ?? []).some((other) => other.toLowerCase() === tag.toLowerCase()))}</small></label>; })}
          {tags.length > 0 && <button type="button" className="rf-menu-clear" onClick={() => onTags([])}>Clear tags</button>}
        </div>}
      </div>
      <span className="rf-spacer" />
      <button type="button" className={`rf-toggle star ${favoritesOnly ? "on" : ""}`} aria-pressed={favoritesOnly} aria-label="Favorites only" title="Favorites only" onClick={() => onFavoritesOnly(!favoritesOnly)}>★</button>
      <button type="button" className={`rf-toggle ${quickOnly ? "on" : ""}`} aria-pressed={quickOnly} aria-label="Under 20 minutes" title="Under 20 minutes" onClick={() => onQuickOnly(!quickOnly)}>◷</button>
    </div>
  </div>;
}
