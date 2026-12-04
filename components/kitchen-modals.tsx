"use client";

import { ChangeEvent, FormEvent, PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from "react";
import { useAurea } from "./aurea-provider";
import { zonedNow } from "@/lib/aurea/date";
import { AISLES, MEAL_SLOTS, groceryKey, mealSlotLabel, recipeTint, type GroceryLine } from "@/lib/aurea/kitchen";
import type { Aisle, MealSlot, PlannedMeal, Recipe, RecipeIngredient } from "@/lib/aurea/types";

const newId = () => crypto.randomUUID();

/** Shrinks a photo to at most 900 px wide as a JPEG so the planner stays quick to sync. */
export function resizePhoto(file: File, maxWidth = 900) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image"));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error("Could not open image"));
      image.onload = () => {
        const scale = Math.min(1, maxWidth / image.width);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(Math.min(image.height * scale, canvas.width * 0.75));
        const context = canvas.getContext("2d");
        if (!context) return reject(new Error("Canvas is unavailable"));
        // Crop to at most 4:3 from the middle.
        const sourceHeight = canvas.height / scale;
        context.drawImage(image, 0, (image.height - sourceHeight) / 2, image.width, sourceHeight, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.72));
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function Modal({ eyebrow, title, onClose, onSubmit, children, actions }: { eyebrow: string; title?: string; onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void; children: React.ReactNode; actions: React.ReactNode; wide?: boolean }) {
  return <div className="sheet-backdrop" role="presentation" onMouseDown={onClose}>
    <form className="task-sheet" onSubmit={onSubmit} onMouseDown={(event) => event.stopPropagation()} onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); onClose(); } }} aria-label={title ?? eyebrow}>
      <div className="sheet-top"><span className="eyebrow">{eyebrow}</span><button type="button" className="sheet-close" onClick={onClose} aria-label="Close">×</button></div>
      <div className="sheet-body">
        {title && <h2 className="sheet-heading">{title}</h2>}
        {children}
      </div>
      <div className="sheet-footer">{actions}</div>
    </form>
  </div>;
}

/* ---------------------------------------------------------------- Meals */

export function MealModal({ open, onClose, meal, defaultDate, defaultSlot = "dinner", defaultRecipeId }: { open: boolean; onClose: () => void; meal?: PlannedMeal | null; defaultDate: string; defaultSlot?: MealSlot; defaultRecipeId?: string }) {
  const { state, updateKitchen } = useAurea();
  const recipes = state.kitchen?.recipes ?? [];
  const plannerToday = zonedNow(state.settings.timeZone).dateKey;
  const [query, setQuery] = useState("");
  const [recipeId, setRecipeId] = useState("");
  const [slot, setSlot] = useState<MealSlot>(defaultSlot);
  const [servings, setServings] = useState(0);
  useEffect(() => {
    if (!open) return;
    const id = meal?.recipeId ?? defaultRecipeId ?? "";
    const recipe = recipes.find((item) => item.id === id);
    setRecipeId(recipe ? id : "");
    setQuery(recipe?.title ?? meal?.title ?? "");
    setSlot(meal?.slot ?? defaultSlot);
    setServings(meal?.servings ?? recipe?.serves ?? 0);
  }, [open, meal, defaultRecipeId, defaultSlot]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!open) return null;

  const chosen = recipes.find((recipe) => recipe.id === recipeId);
  const text = query.trim();
  const matches = (chosen ? [] : recipes.filter((recipe) => !text || recipe.title.toLowerCase().includes(text.toLowerCase())))
    .sort((a, b) => Number(Boolean(b.favorite)) - Number(Boolean(a.favorite)) || a.title.localeCompare(b.title)).slice(0, 5);

  function choose(recipe: Recipe) {
    setRecipeId(recipe.id);
    setQuery(recipe.title);
    if (recipe.mealType && !meal) setSlot(recipe.mealType);
    setServings(recipe.serves ?? 0);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (!chosen && !text) return;
    const date = String(data.get("date") || defaultDate);
    const next: PlannedMeal = {
      id: meal?.id ?? newId(),
      date,
      // Added for a day that has already passed: a food log, not a plan, so no groceries.
      logged: (meal ? meal.logged && date < plannerToday : date < plannerToday) || undefined,
      slot,
      recipeId: chosen?.id,
      title: chosen ? undefined : text,
      time: String(data.get("time") || "") || undefined,
      servings: chosen && servings > 0 ? servings : undefined,
      createdAt: meal?.createdAt ?? new Date().toISOString(),
    };
    updateKitchen((kitchen) => ({ ...kitchen, meals: meal ? kitchen.meals.map((item) => item.id === meal.id ? next : item) : [...kitchen.meals, next] }));
    onClose();
  }

  function remove() {
    if (!meal) return;
    updateKitchen((kitchen) => ({ ...kitchen, meals: kitchen.meals.filter((item) => item.id !== meal.id) }));
    onClose();
  }

  return <Modal eyebrow={meal ? "MEAL" : "PLAN A MEAL"} onClose={onClose} onSubmit={submit}
    actions={<>{meal ? <button type="button" className="text-button danger" onClick={remove}>Remove from plan</button> : <span />}<div className="sheet-primary"><button type="button" className="soft-button" onClick={onClose}>Cancel</button><button className="primary-button" type="submit" disabled={!chosen && !text}>{meal ? "Save" : "Add to plan"}</button></div></>}>
    <label htmlFor="meal-query" className="sr-only">Recipe or meal name</label>
    <input id="meal-query" className="sheet-title" autoFocus={!meal} autoComplete="off" value={query} onChange={(event) => { setQuery(event.target.value); if (chosen && event.target.value !== chosen.title) setRecipeId(""); }} placeholder="Search recipes or type a meal" />
    {chosen ? <div className="meal-picked"><RecipeThumb recipe={chosen} /><span><strong>{chosen.title}</strong><small>{[chosen.minutes ? `${chosen.minutes} min` : null, `${chosen.ingredients.length} ingredients`].filter(Boolean).join(" · ")}</small></span><button type="button" className="text-button" onClick={() => { setRecipeId(""); setQuery(""); }}>Change</button></div>
      : <div className="meal-options">
        {matches.map((recipe) => <button type="button" key={recipe.id} className="meal-option" onClick={() => choose(recipe)}><RecipeThumb recipe={recipe} /><span><strong>{recipe.title}</strong><small>{[recipe.minutes ? `${recipe.minutes} min` : null, recipe.mealType ? mealSlotLabel(recipe.mealType) : null, recipe.favorite ? "★ Favorite" : null].filter(Boolean).join(" · ")}</small></span></button>)}
        {text && <div className="meal-option plain"><span className="meal-thumb add" aria-hidden="true">＋</span><span><strong>Just call it “{text}”</strong><small>For meals without a recipe, like Leftovers or Eat out</small></span></div>}
        {!recipes.length && !text && <p className="sheet-hint">No recipes yet. Type a name like Tacos or Eat out, or add recipes in Kitchen.</p>}
      </div>}
    <div className="sheet-rows" style={{ marginTop: 18 }}>
      <label className="sheet-row"><span>Day</span><input name="date" type="date" required defaultValue={meal?.date ?? defaultDate} /></label>
      <div className="sheet-row"><span>Meal</span><div className="sheet-pills" role="radiogroup" aria-label="Meal">{MEAL_SLOTS.map((item) => <button type="button" role="radio" aria-checked={slot === item.id} key={item.id} className={slot === item.id ? "active" : ""} onClick={() => setSlot(item.id)}>{item.label}</button>)}</div></div>
      <label className="sheet-row"><span>Time</span><input name="time" type="time" defaultValue={meal?.time ?? ""} /></label>
      {chosen && <div className="sheet-row"><span>Servings</span><div className="cal-segment kitchen-servings"><button type="button" aria-label="Fewer servings" onClick={() => setServings(Math.max(1, (servings || chosen.serves || 1) - 1))}>−</button><span>{servings || chosen.serves || 1}</span><button type="button" aria-label="More servings" onClick={() => setServings((servings || chosen.serves || 1) + 1)}>＋</button></div></div>}
    </div>
    <p className="sheet-hint plain">{(meal?.logged || (!meal && defaultDate < plannerToday)) ? "This day has passed, so it’s logged as eaten and adds no groceries. " : chosen ? `Adds ${chosen.ingredients.length} ${chosen.ingredients.length === 1 ? "ingredient" : "ingredients"} to that week’s groceries. ` : ""}With a time it also shows on Today’s schedule.</p>
  </Modal>;
}

function RecipeThumb({ recipe }: { recipe: Recipe }) {
  return <span className="meal-thumb" style={{ background: recipeTint(recipe) }}>{recipe.photo && <img src={recipe.photo} alt="" style={{ objectPosition: recipe.photoPosition }} />}</span>;
}

/* -------------------------------------------------------------- Recipes */

type IngredientDraft = RecipeIngredient;

export function RecipeModal({ open, onClose, recipe, onSaved }: { open: boolean; onClose: () => void; recipe?: Recipe | null; onSaved?: (id: string) => void }) {
  const { updateKitchen } = useAurea();
  const [ingredients, setIngredients] = useState<IngredientDraft[]>([]);
  const [steps, setSteps] = useState<{ id: string; text: string }[]>([]);
  const [photo, setPhoto] = useState<string | undefined>();
  const [photoPosition, setPhotoPosition] = useState("50% 50%");
  const dragRef = useRef<{ x: number; y: number; px: number; py: number; w: number; h: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [photoError, setPhotoError] = useState("");
  const [mealType, setMealType] = useState<MealSlot | "">("");
  const [favorite, setFavorite] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setIngredients([...(recipe?.ingredients ?? []).map((item) => ({ ...item })), { id: newId(), name: "", amount: "" }]);
    setSteps([...(recipe?.steps ?? []).map((step) => ({ ...step })), { id: newId(), text: "" }]);
    setPhoto(recipe?.photo);
    setPhotoPosition(recipe?.photoPosition ?? "50% 50%");
    setPhotoError("");
    setMealType(recipe?.mealType ?? "");
    setFavorite(Boolean(recipe?.favorite));
    setFocusId(null);
  }, [open, recipe]);
  useEffect(() => {
    if (!focusId) return;
    document.getElementById(focusId)?.focus();
    setFocusId(null);
  }, [focusId]);
  if (!open) return null;

  async function pickPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try { setPhoto(await resizePhoto(file)); setPhotoPosition("50% 50%"); setPhotoError(""); } catch { setPhotoError("That image couldn't be opened. Try a JPEG or PNG."); }
  }

  function dropPhoto(event: React.DragEvent) {
    event.preventDefault();
    const file = event.dataTransfer.files?.[0];
    if (file?.type.startsWith("image/")) resizePhoto(file).then((url) => { setPhoto(url); setPhotoPosition("50% 50%"); setPhotoError(""); }, () => setPhotoError("That image couldn't be opened. Try a JPEG or PNG."));
  }

  // Drag the photo to choose which part shows when it's cropped.
  function startDrag(event: ReactPointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const [px, py] = photoPosition.split(" ").map((value) => parseFloat(value));
    dragRef.current = { x: event.clientX, y: event.clientY, px, py, w: rect.width, h: rect.height };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function moveDrag(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    const clamp = (value: number) => Math.max(0, Math.min(100, Math.round(value)));
    // Moving the picture down reveals more of its top, so the position goes the other way.
    const x = clamp(drag.px - ((event.clientX - drag.x) / drag.w) * 100);
    const y = clamp(drag.py - ((event.clientY - drag.y) / drag.h) * 100);
    setPhotoPosition(`${x}% ${y}%`);
  }
  function endDrag() { dragRef.current = null; }

  function setIngredient(id: string, patch: Partial<IngredientDraft>) {
    setIngredients((items) => {
      const next = items.map((item) => item.id === id ? { ...item, ...patch } : item);
      // Always keep one empty row at the end to type into.
      const last = next[next.length - 1];
      return last.name.trim() || last.amount?.trim() ? [...next, { id: newId(), name: "", amount: "" }] : next;
    });
  }

  function setStep(id: string, text: string) {
    setSteps((items) => {
      const next = items.map((item) => item.id === id ? { ...item, text } : item);
      return next[next.length - 1].text.trim() ? [...next, { id: newId(), text: "" }] : next;
    });
  }

  function enterNext(event: React.KeyboardEvent, nextId: string | undefined) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    if (nextId) setFocusId(nextId);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const title = String(data.get("title") || "").trim();
    if (!title) return;
    const now = new Date().toISOString();
    const minutes = Number(data.get("minutes"));
    const serves = Number(data.get("serves"));
    const next: Recipe = {
      id: recipe?.id ?? newId(),
      title,
      minutes: minutes > 0 ? minutes : undefined,
      serves: serves > 0 ? serves : undefined,
      mealType: mealType || undefined,
      favorite,
      photo,
      photoPosition: photo && photoPosition !== "50% 50%" ? photoPosition : undefined,
      ingredients: ingredients.filter((item) => item.name.trim()).map((item) => ({ id: item.id, name: item.name.trim(), amount: item.amount?.trim() || undefined })),
      steps: steps.map((step) => ({ id: step.id, text: step.text.replace(/^\s*\d+[.)]\s*/, "").trim() })).filter((step) => step.text),
      createdAt: recipe?.createdAt ?? now,
      updatedAt: now,
    };
    updateKitchen((kitchen) => ({ ...kitchen, recipes: recipe ? kitchen.recipes.map((item) => item.id === recipe.id ? next : item) : [...kitchen.recipes, next] }));
    onSaved?.(next.id);
    onClose();
  }

  function remove() {
    if (!recipe || !confirm(`Delete "${recipe.title}"? Meals already planned with it keep their name.`)) return;
    updateKitchen((kitchen) => ({
      ...kitchen,
      recipes: kitchen.recipes.filter((item) => item.id !== recipe.id),
      meals: kitchen.meals.map((meal) => meal.recipeId === recipe.id ? { ...meal, recipeId: undefined, title: recipe.title, servings: undefined } : meal),
    }));
    onClose();
  }

  const filled = ingredients.filter((item) => item.name.trim()).length;

  return <Modal eyebrow={recipe ? "RECIPE" : "NEW RECIPE"} onClose={onClose} onSubmit={submit}
    actions={<>{recipe ? <button type="button" className="text-button danger" onClick={remove}>Delete</button> : <span />}<div className="sheet-primary"><button type="button" className="soft-button" onClick={onClose}>Cancel</button><button className="primary-button" type="submit">{recipe ? "Save" : "Add recipe"}</button></div></>}>
    {photo
      ? <div className="recipe-photo-drop has-photo recipe-photo-frame" onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} onDragOver={(event) => event.preventDefault()} onDrop={dropPhoto}>
          <img src={photo} alt="" draggable={false} style={{ objectPosition: photoPosition }} />
          <span className="recipe-photo-hint" aria-hidden="true">Drag to reposition</span>
        </div>
      : <label className="recipe-photo-drop" onDragOver={(event) => event.preventDefault()} onDrop={dropPhoto}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="13" rx="2.5" /><circle cx="9" cy="10.5" r="1.6" /><path d="m20.5 15-4.5-4-7 7" /></svg><span>Drop a photo, or click to upload</span>
          <input type="file" accept="image/*" onChange={pickPhoto} className="sr-only" />
        </label>}
    {photo && <div className="recipe-photo-actions">
      <input ref={fileRef} type="file" accept="image/*" onChange={pickPhoto} className="sr-only" tabIndex={-1} />
      {photoPosition !== "50% 50%" && <button type="button" className="text-button" onClick={() => setPhotoPosition("50% 50%")}>Recenter</button>}
      <button type="button" className="text-button" onClick={() => fileRef.current?.click()}>Change photo</button>
      <button type="button" className="text-button" onClick={() => setPhoto(undefined)}>Remove photo</button>
    </div>}
    {photoError && <p className="sheet-hint error">{photoError}</p>}

    <label htmlFor="recipe-title" className="sr-only">Recipe name</label>
    <input id="recipe-title" name="title" className="sheet-title" required autoFocus={!recipe} autoComplete="off" defaultValue={recipe?.title ?? ""} placeholder="Recipe name" />
    <div className="sheet-chips recipe-meta">
      <label className="chip-input"><input name="minutes" type="number" min={1} inputMode="numeric" defaultValue={recipe?.minutes ?? ""} placeholder="–" aria-label="Minutes" /> min</label>
      <label className="chip-input">Serves <input name="serves" type="number" min={1} inputMode="numeric" defaultValue={recipe?.serves ?? ""} placeholder="–" aria-label="Serves" /></label>
      {MEAL_SLOTS.map((slot) => <button type="button" key={slot.id} className={mealType === slot.id ? "active" : ""} aria-pressed={mealType === slot.id} onClick={() => setMealType(mealType === slot.id ? "" : slot.id)}>{slot.label}</button>)}
      <button type="button" className={favorite ? "active" : ""} aria-pressed={favorite} onClick={() => setFavorite(!favorite)}>{favorite ? "★" : "☆"} Favorite</button>
    </div>

    <div className="sheet-section">
      <span className="eyebrow">INGREDIENTS{filled ? ` · ${filled}` : ""}</span>
      <ul className="sheet-checklist recipe-ingredients">{ingredients.map((item, index) => <li key={item.id}>
        <input id={`ing-name-${item.id}`} value={item.name} onChange={(event) => setIngredient(item.id, { name: event.target.value })} onKeyDown={(event) => enterNext(event, `ing-amount-${item.id}`)} placeholder={index === ingredients.length - 1 ? "＋ Ingredient" : "Ingredient"} aria-label="Ingredient" />
        <input id={`ing-amount-${item.id}`} className="amount" value={item.amount ?? ""} onChange={(event) => setIngredient(item.id, { amount: event.target.value })} onKeyDown={(event) => enterNext(event, ingredients[index + 1] ? `ing-name-${ingredients[index + 1].id}` : undefined)} placeholder="amount" aria-label="Amount" />
        {index < ingredients.length - 1 && <button type="button" className="sheet-remove" aria-label={`Remove ${item.name || "ingredient"}`} onClick={() => setIngredients((items) => items.filter((other) => other.id !== item.id))}>×</button>}
      </li>)}</ul>
    </div>

    <div className="sheet-section">
      <span className="eyebrow">STEPS</span>
      <ol className="sheet-checklist recipe-steps">{steps.map((step, index) => <li key={step.id}>
        <span className="step-number">{index + 1}</span>
        <textarea id={`step-${step.id}`} rows={1} value={step.text} onChange={(event) => setStep(step.id, event.target.value)} onKeyDown={(event) => { if (!event.shiftKey) enterNext(event, steps[index + 1] ? `step-${steps[index + 1].id}` : undefined); }} placeholder={index === steps.length - 1 ? "Next step…" : "Step"} aria-label={`Step ${index + 1}`} />
        {index < steps.length - 1 && <button type="button" className="sheet-remove" aria-label={`Remove step ${index + 1}`} onClick={() => setSteps((items) => items.filter((other) => other.id !== step.id))}>×</button>}
      </li>)}</ol>
      <p className="sheet-hint plain">Enter moves to the next line; numbers fill themselves in.</p>
    </div>
  </Modal>;
}

/* ------------------------------------------------------------ Groceries */

export function GroceryItemModal({ line, onClose, weekStart }: { line: GroceryLine | null; onClose: () => void; weekStart: string }) {
  const { state, updateKitchen } = useAurea();
  if (!line) return null;
  const stores = state.kitchen?.stores ?? [];
  const current = line;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? current.name).trim() || current.name;
    const amount = String(data.get("amount") ?? "").trim() || undefined;
    const aisle = String(data.get("aisle")) as Aisle;
    const storeId = String(data.get("store") || "");
    const key = groceryKey(name);
    updateKitchen((kitchen) => {
      const itemStores = { ...kitchen.itemStores };
      if (storeId) itemStores[key] = storeId; else delete itemStores[key];
      return {
        ...kitchen,
        itemAisles: { ...kitchen.itemAisles, [key]: aisle },
        itemStores,
        groceries: current.manualId ? kitchen.groceries.map((item) => item.id === current.manualId ? { ...item, name, amount } : item) : kitchen.groceries,
      };
    });
    onClose();
  }

  function remove() {
    updateKitchen((kitchen) => current.manualId
      ? { ...kitchen, groceries: kitchen.groceries.filter((item) => item.id !== current.manualId) }
      : { ...kitchen, groceryCleared: { ...kitchen.groceryCleared, [weekStart]: [...(kitchen.groceryCleared[weekStart] ?? []), current.key] } });
    onClose();
  }

  return <Modal eyebrow="GROCERY" title={current.name} onClose={onClose} onSubmit={submit}
    actions={<><button type="button" className="danger-button" onClick={remove}>{current.manualId ? "Delete item" : "Remove this week"}</button><button className="primary-button" type="submit">Save</button></>}>
    {current.manualId ? <div className="form-grid two">
      <label className="field"><span>Item</span><input name="name" defaultValue={current.name} required /></label>
      <label className="field"><span>Amount</span><input name="amount" defaultValue={current.amount ?? ""} placeholder="e.g. 2" /></label>
    </div> : <p className="kitchen-modal-note">{current.amount ? `${current.amount} · ` : ""}For {current.meals.join(", ")}. Change the amount in the recipe or the meal&apos;s servings.</p>}
    <div className="form-grid two">
      <label className="field"><span>Aisle</span><select name="aisle" defaultValue={current.aisle}>{AISLES.map((aisle) => <option key={aisle.id} value={aisle.id}>{aisle.label}</option>)}</select></label>
      <label className="field"><span>Store</span><select name="store" defaultValue={current.storeId ?? ""}><option value="">Any store</option>{stores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}</select></label>
    </div>
    <p className="kitchen-modal-note">Aurea remembers the aisle and store for next time.</p>
  </Modal>;
}

export function StoresModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, updateKitchen } = useAurea();
  const [names, setNames] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => { if (open) setNames((state.kitchen?.stores ?? []).map((store) => ({ ...store }))); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!open) return null;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const stores = names.map((store) => ({ ...store, name: store.name.trim() })).filter((store) => store.name);
    const kept = new Set(stores.map((store) => store.id));
    updateKitchen((kitchen) => ({
      ...kitchen,
      stores,
      itemStores: Object.fromEntries(Object.entries(kitchen.itemStores).filter(([, storeId]) => kept.has(storeId))),
    }));
    onClose();
  }

  return <Modal eyebrow="GROCERIES" title="Your stores" onClose={onClose} onSubmit={submit} actions={<><span /><button className="primary-button" type="submit">Save stores</button></>}>
    <div className="kitchen-list-editor">
      {names.map((store) => <div key={store.id} className="kitchen-ingredient-row two"><input value={store.name} onChange={(event) => setNames((items) => items.map((item) => item.id === store.id ? { ...item, name: event.target.value } : item))} placeholder="Store name" aria-label="Store name" /><button type="button" className="text-button" aria-label={`Remove ${store.name}`} onClick={() => setNames((items) => items.filter((item) => item.id !== store.id))}>×</button></div>)}
      {names.length === 0 && <p className="kitchen-modal-note">No stores yet. Add the places you shop, like Supermarket or Asian market.</p>}
      <button type="button" className="text-button kitchen-add-row" onClick={() => setNames((items) => [...items, { id: newId(), name: "" }])}>＋ Add store</button>
    </div>
  </Modal>;
}

export function StaplesModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, updateKitchen } = useAurea();
  const [items, setItems] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  useEffect(() => { if (open) { setItems([...(state.kitchen?.staples ?? [])]); setDraft(""); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!open) return null;

  function add() {
    const name = draft.trim();
    if (name && !items.some((item) => item.toLowerCase() === name.toLowerCase())) setItems([...items, name]);
    setDraft("");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const finalItems = draft.trim() && !items.includes(draft.trim()) ? [...items, draft.trim()] : items;
    updateKitchen((kitchen) => ({ ...kitchen, staples: finalItems }));
    onClose();
  }

  return <Modal eyebrow="GROCERIES" title="Staples" onClose={onClose} onSubmit={submit} actions={<><span /><button className="primary-button" type="submit">Save staples</button></>}>
    <p className="kitchen-modal-note">Things you buy often. They show as one-tap chips on Groceries.</p>
    <div className="kitchen-chip-row">{items.map((item) => <button type="button" key={item} className="kitchen-chip removable" onClick={() => setItems(items.filter((other) => other !== item))} aria-label={`Remove ${item}`}>{item} ×</button>)}</div>
    <div className="kitchen-ingredient-row two"><input value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); add(); } }} placeholder="Add a staple, e.g. Eggs" aria-label="New staple" /><button type="button" className="text-button" onClick={add}>Add</button></div>
  </Modal>;
}

export function GroceryRunModal({ open, onClose, weekStart, defaultDate, storeId, lines }: { open: boolean; onClose: () => void; weekStart: string; defaultDate: string; storeId?: string; lines: GroceryLine[] }) {
  const { state, addTask, updateKitchen } = useAurea();
  if (!open) return null;
  const stores = state.kitchen?.stores ?? [];

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const chosenStore = String(data.get("store") || "") || undefined;
    const store = stores.find((item) => item.id === chosenStore);
    const toBuy = lines.filter((line) => !line.checked && (!chosenStore || line.storeId === chosenStore || !line.storeId));
    const errands = state.categories.find((category) => /errand/i.test(category.name));
    const taskId = addTask({
      title: store ? `Grocery run · ${store.name}` : "Grocery run",
      notes: toBuy.length ? toBuy.map((line) => `${line.name}${line.amount ? ` (${line.amount})` : ""}`).join("\n") : undefined,
      categoryId: errands?.id,
      status: "todo",
      dueDate: String(data.get("date") || defaultDate),
      scheduledTime: String(data.get("time") || "17:30"),
      durationMinutes: 60,
      recurrence: "none",
    });
    updateKitchen((kitchen) => ({ ...kitchen, groceryRuns: [...kitchen.groceryRuns, { id: newId(), taskId, storeId: chosenStore, weekStart }] }));
    onClose();
  }

  return <Modal eyebrow="GROCERIES" title="Plan a grocery run" onClose={onClose} onSubmit={submit} actions={<><span /><button className="primary-button" type="submit">Add to Today</button></>}>
    <div className="form-grid two">
      <label className="field"><span>Day</span><input name="date" type="date" required defaultValue={defaultDate} /></label>
      <label className="field"><span>Time</span><input name="time" type="time" required defaultValue="17:30" /></label>
    </div>
    {stores.length > 0 && <label className="field full-field"><span>Store</span><select name="store" defaultValue={storeId ?? ""}><option value="">Any store</option>{stores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}</select></label>}
    <p className="kitchen-modal-note">It goes on your schedule as a task, with the shopping list in its notes.</p>
  </Modal>;
}

export { mealSlotLabel };
