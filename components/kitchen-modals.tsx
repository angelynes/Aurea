"use client";

import { ChangeEvent, FormEvent, useEffect, useState } from "react";
import { useAurea } from "./aurea-provider";
import { AISLES, MEAL_SLOTS, groceryKey, mealSlotLabel, type GroceryLine } from "@/lib/aurea/kitchen";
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

function Modal({ eyebrow, title, onClose, onSubmit, children, actions, wide }: { eyebrow: string; title: string; onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void; children: React.ReactNode; actions: React.ReactNode; wide?: boolean }) {
  return <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
    <form className={`modal-card ${wide ? "kitchen-modal-wide" : ""}`} onSubmit={onSubmit} onMouseDown={(event) => event.stopPropagation()}>
      <div className="modal-heading"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2></div><button type="button" className="close-button" onClick={onClose}>×</button></div>
      {children}
      <div className="modal-actions">{actions}</div>
    </form>
  </div>;
}

/* ---------------------------------------------------------------- Meals */

export function MealModal({ open, onClose, meal, defaultDate, defaultSlot = "dinner", defaultRecipeId }: { open: boolean; onClose: () => void; meal?: PlannedMeal | null; defaultDate: string; defaultSlot?: MealSlot; defaultRecipeId?: string }) {
  const { state, updateKitchen } = useAurea();
  const recipes = state.kitchen?.recipes ?? [];
  const [recipeId, setRecipeId] = useState("");
  const [servings, setServings] = useState("");
  useEffect(() => {
    if (!open) return;
    const id = meal?.recipeId ?? defaultRecipeId ?? "";
    setRecipeId(id);
    setServings(String(meal?.servings ?? recipes.find((recipe) => recipe.id === id)?.serves ?? ""));
  }, [open, meal, defaultRecipeId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!open) return null;

  function chooseRecipe(id: string) {
    setRecipeId(id);
    const serves = recipes.find((recipe) => recipe.id === id)?.serves;
    if (serves) setServings(String(serves));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const title = String(data.get("title") || "").trim();
    if (!recipeId && !title) return;
    const next: PlannedMeal = {
      id: meal?.id ?? newId(),
      date: String(data.get("date") || defaultDate),
      slot: String(data.get("slot") || defaultSlot) as MealSlot,
      recipeId: recipeId || undefined,
      title: recipeId ? undefined : title,
      time: String(data.get("time") || "") || undefined,
      servings: recipeId && Number(servings) > 0 ? Number(servings) : undefined,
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

  return <Modal eyebrow="KITCHEN" title={meal ? "Edit meal" : "Plan a meal"} onClose={onClose} onSubmit={submit}
    actions={<>{meal ? <button type="button" className="danger-button" onClick={remove}>Remove from plan</button> : <span />}<button className="primary-button" type="submit">{meal ? "Save meal" : "Add to plan"}</button></>}>
    <div className="form-grid two">
      <label className="field"><span>Day</span><input name="date" type="date" required defaultValue={meal?.date ?? defaultDate} /></label>
      <label className="field"><span>Meal</span><select name="slot" defaultValue={meal?.slot ?? defaultSlot}>{MEAL_SLOTS.map((slot) => <option key={slot.id} value={slot.id}>{slot.label}</option>)}</select></label>
    </div>
    <label className="field full-field"><span>Recipe</span><select value={recipeId} onChange={(event) => chooseRecipe(event.target.value)}><option value="">No recipe, just a name</option>{[...recipes].sort((a, b) => a.title.localeCompare(b.title)).map((recipe) => <option key={recipe.id} value={recipe.id}>{recipe.title}</option>)}</select></label>
    {!recipeId && <label className="field full-field"><span>Name</span><input name="title" defaultValue={meal?.title ?? ""} placeholder="e.g. Leftovers, Eat out, Tacos" autoFocus /></label>}
    <div className="form-grid two">
      <label className="field"><span>Time (optional)</span><input name="time" type="time" defaultValue={meal?.time ?? ""} /><small className="field-hint">With a time it also shows on Today&apos;s schedule.</small></label>
      {recipeId && <label className="field"><span>Servings</span><input type="number" min={1} max={40} value={servings} onChange={(event) => setServings(event.target.value)} /><small className="field-hint">Grocery amounts scale to this.</small></label>}
    </div>
  </Modal>;
}

/* -------------------------------------------------------------- Recipes */

type IngredientDraft = RecipeIngredient;

export function RecipeModal({ open, onClose, recipe, onSaved }: { open: boolean; onClose: () => void; recipe?: Recipe | null; onSaved?: (id: string) => void }) {
  const { updateKitchen } = useAurea();
  const [ingredients, setIngredients] = useState<IngredientDraft[]>([]);
  const [photo, setPhoto] = useState<string | undefined>();
  const [photoError, setPhotoError] = useState("");
  useEffect(() => {
    if (!open) return;
    setIngredients(recipe?.ingredients.length ? recipe.ingredients.map((item) => ({ ...item })) : [{ id: newId(), name: "", amount: "" }]);
    setPhoto(recipe?.photo);
    setPhotoError("");
  }, [open, recipe]);
  if (!open) return null;

  async function pickPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try { setPhoto(await resizePhoto(file)); setPhotoError(""); } catch { setPhotoError("That image couldn't be opened. Try a JPEG or PNG."); }
  }

  function setIngredient(id: string, patch: Partial<IngredientDraft>) {
    setIngredients((items) => items.map((item) => item.id === id ? { ...item, ...patch } : item));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const title = String(data.get("title") || "").trim();
    if (!title) return;
    const now = new Date().toISOString();
    const minutes = Number(data.get("minutes"));
    const serves = Number(data.get("serves"));
    const steps = String(data.get("steps") || "").split("\n").map((line) => line.replace(/^\s*\d+[.)]\s*/, "").trim()).filter(Boolean);
    const next: Recipe = {
      id: recipe?.id ?? newId(),
      title,
      minutes: minutes > 0 ? minutes : undefined,
      serves: serves > 0 ? serves : undefined,
      mealType: (String(data.get("mealType") || "") || undefined) as MealSlot | undefined,
      favorite: data.get("favorite") === "on",
      photo,
      ingredients: ingredients.filter((item) => item.name.trim()).map((item) => ({ id: item.id, name: item.name.trim(), amount: item.amount?.trim() || undefined })),
      steps: steps.map((text, index) => ({ id: recipe?.steps[index]?.id ?? newId(), text })),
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

  return <Modal wide eyebrow="RECIPE" title={recipe ? "Edit recipe" : "New recipe"} onClose={onClose} onSubmit={submit}
    actions={<>{recipe ? <button type="button" className="danger-button" onClick={remove}>Delete</button> : <span />}<button className="primary-button" type="submit">{recipe ? "Save recipe" : "Add recipe"}</button></>}>
    <label className="field full-field"><span>Name</span><input name="title" required autoFocus defaultValue={recipe?.title ?? ""} placeholder="e.g. Chicken curry" /></label>
    <div className="form-grid kitchen-three">
      <label className="field"><span>Minutes</span><input name="minutes" type="number" min={1} defaultValue={recipe?.minutes ?? ""} placeholder="45" /></label>
      <label className="field"><span>Serves</span><input name="serves" type="number" min={1} defaultValue={recipe?.serves ?? ""} placeholder="4" /></label>
      <label className="field"><span>Meal</span><select name="mealType" defaultValue={recipe?.mealType ?? ""}><option value="">Any</option>{MEAL_SLOTS.map((slot) => <option key={slot.id} value={slot.id}>{slot.label}</option>)}</select></label>
    </div>
    <label className="kitchen-checkbox"><input type="checkbox" name="favorite" defaultChecked={recipe?.favorite ?? false} /> Favorite</label>

    <div className="field full-field"><span>Photo</span>
      <div className="kitchen-photo-field">
        {photo ? <img src={photo} alt="" /> : <div className="kitchen-photo-empty">No photo</div>}
        <div><label className="soft-button kitchen-file-button">{photo ? "Change photo" : "Upload photo"}<input hidden type="file" accept="image/*" onChange={pickPhoto} /></label>{photo && <button type="button" className="text-button" onClick={() => setPhoto(undefined)}>Remove</button>}</div>
      </div>
      {photoError && <small className="field-hint error">{photoError}</small>}
    </div>

    <div className="field full-field"><span>Ingredients</span>
      <div className="kitchen-ingredient-rows">{ingredients.map((item) => <div key={item.id} className="kitchen-ingredient-row">
        <input value={item.name} onChange={(event) => setIngredient(item.id, { name: event.target.value })} placeholder="Ingredient, e.g. Chicken thighs" aria-label="Ingredient" />
        <input value={item.amount ?? ""} onChange={(event) => setIngredient(item.id, { amount: event.target.value })} placeholder="500 g" aria-label="Amount" />
        <button type="button" className="text-button" aria-label="Remove ingredient" onClick={() => setIngredients((items) => items.filter((other) => other.id !== item.id))}>×</button>
      </div>)}</div>
      <button type="button" className="text-button kitchen-add-row" onClick={() => setIngredients((items) => [...items, { id: newId(), name: "", amount: "" }])}>＋ Add ingredient</button>
    </div>

    <label className="field full-field"><span>Steps (one per line)</span><textarea name="steps" rows={6} defaultValue={recipe?.steps.map((step) => step.text).join("\n") ?? ""} placeholder={"Brown the chicken in a hot pan, then set aside.\nSoften the onion…"} /></label>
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
