"use client";

import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";
import { CroppedPhoto, PHOTO_CENTER, PhotoEditor } from "./photo-frame";
import { useAurea } from "./aurea-provider";
import { addDays, formatTime, parseDateKey, zonedNow } from "@/lib/aurea/date";
import { PHOTO_MAX_SIDE, readFileAsDataUrl, shrinkImageSrc } from "@/lib/aurea/photo";
import { AISLES, MEAL_SLOTS, cookTime, customMealTypes, groceryKey, isMealSlot, matchMealType, mealSlotLabel, mealSlots, mealTypeLabel, removeMealType, renameMealType, moveCheckedToRun, recipeTags, recipeTint, tagTint, type GroceryLine } from "@/lib/aurea/kitchen";
import type { Aisle, MealSlot, PlannedMeal, Recipe, RecipeIngredient } from "@/lib/aurea/types";

const newId = () => crypto.randomUUID();

/** Shrinks a photo (whole picture, no cropping) so the planner stays quick to sync. */
export async function resizePhoto(file: File, maxSide = PHOTO_MAX_SIDE) {
  return shrinkImageSrc(await readFileAsDataUrl(file), maxSide);
}

export function Modal({ eyebrow, title, onClose, onSubmit, children, actions }: { eyebrow: string; title?: string; onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void; children: React.ReactNode; actions: React.ReactNode; wide?: boolean }) {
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

export function MealModal({ open, onClose, meal, defaultDate, defaultSlot = "dinner", defaultRecipeId, onEatOut }: { open: boolean; onClose: () => void; meal?: PlannedMeal | null; defaultDate: string; defaultSlot?: MealSlot; defaultRecipeId?: string; onEatOut?: (date: string, slot: MealSlot) => void }) {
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
    if (isMealSlot(recipe.mealType) && !meal) setSlot(recipe.mealType);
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
    {chosen ? <div className="meal-picked"><RecipeThumb recipe={chosen} /><span><strong>{chosen.title}</strong><small>{[chosen.minutes ? cookTime(chosen.minutes) : null, `${chosen.ingredients.length} ingredients`].filter(Boolean).join(" · ")}</small></span><button type="button" className="text-button" onClick={() => { setRecipeId(""); setQuery(""); }}>Change</button></div>
      : <div className="meal-options">
        {matches.map((recipe) => <button type="button" key={recipe.id} className="meal-option" onClick={() => choose(recipe)}><RecipeThumb recipe={recipe} /><span><strong>{recipe.title}</strong><small>{[recipe.minutes ? cookTime(recipe.minutes) : null, recipe.mealType ? mealTypeLabel(recipe.mealType, state.kitchen) : null, recipe.favorite ? "★ Favorite" : null].filter(Boolean).join(" · ")}</small></span></button>)}
        {text && <div className="meal-option plain"><span className="meal-thumb add" aria-hidden="true">＋</span><span><strong>Just call it “{text}”</strong><small>For meals without a recipe, like Leftovers or Eat out</small></span></div>}
        {!recipes.length && !text && <p className="sheet-hint">No recipes yet. Type a name like Tacos or Eat out, or add recipes in Kitchen.</p>}
      </div>}
    <div className="sheet-rows" style={{ marginTop: 18 }}>
      <label className="sheet-row"><span>Day</span><input id="meal-date" name="date" type="date" required defaultValue={meal?.date ?? defaultDate} /></label>
      <div className="sheet-row"><span>Meal</span><div className="sheet-pills" role="radiogroup" aria-label="Meal">{mealSlots(state.kitchen).map((item) => <button type="button" role="radio" aria-checked={slot === item.id} key={item.id} className={slot === item.id ? "active" : ""} onClick={() => setSlot(item.id)}>{item.label}</button>)}</div></div>
      <label className="sheet-row"><span>Time</span><input name="time" type="time" defaultValue={meal?.time ?? ""} /></label>
      {chosen && <div className="sheet-row"><span>Servings</span><div className="cal-segment kitchen-servings"><button type="button" aria-label="Fewer servings" onClick={() => setServings(Math.max(1, (servings || chosen.serves || 1) - 1))}>−</button><span>{servings || chosen.serves || 1}</span><button type="button" aria-label="More servings" onClick={() => setServings((servings || chosen.serves || 1) + 1)}>＋</button></div></div>}
    </div>
    <p className="sheet-hint plain">{(meal?.logged || (!meal && defaultDate < plannerToday)) ? "This day has passed, so it’s logged as eaten and adds no groceries. " : chosen ? `Adds ${chosen.ingredients.length} ${chosen.ingredients.length === 1 ? "ingredient" : "ingredients"} to that week’s groceries. ` : ""}With a time it also shows on Today’s schedule.</p>
    {onEatOut && !meal && <button type="button" className="text-button eo-switch" onClick={() => onEatOut((document.getElementById("meal-date") as HTMLInputElement | null)?.value || defaultDate, slot)}>Eating out instead? Pick the restaurant →</button>}
  </Modal>;
}

function RecipeThumb({ recipe }: { recipe: Recipe }) {
  return <span className="meal-thumb" style={{ background: recipeTint(recipe) }}>{recipe.photo && <CroppedPhoto src={recipe.photo} position={recipe.photoPosition} zoom={recipe.photoZoom} />}</span>;
}

/* -------------------------------------------------------------- Recipes */

type IngredientDraft = RecipeIngredient;

export function RecipeModal({ open, onClose, recipe, onSaved }: { open: boolean; onClose: () => void; recipe?: Recipe | null; onSaved?: (id: string) => void }) {
  const { state, updateKitchen } = useAurea();
  const [ingredients, setIngredients] = useState<IngredientDraft[]>([]);
  const [steps, setSteps] = useState<{ id: string; text: string }[]>([]);
  const [photo, setPhoto] = useState<string | undefined>();
  const [photoPosition, setPhotoPosition] = useState(PHOTO_CENTER);
  const [photoZoom, setPhotoZoom] = useState(1);
  const fileRef = useRef<HTMLInputElement>(null);
  const [photoError, setPhotoError] = useState("");
  const [mealType, setMealType] = useState("");
  const [editingMeals, setEditingMeals] = useState(false);
  const [mealDraft, setMealDraft] = useState<string | null>(null);
  const [favorite, setFavorite] = useState(false);
  const [tags, setTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState("");
  const [titleError, setTitleError] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [dragStepId, setDragStepId] = useState<string | null>(null);
  const stepListRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (!open) return;
    setIngredients([...(recipe?.ingredients ?? []).map((item) => ({ ...item })), { id: newId(), name: "", amount: "" }]);
    setSteps([...(recipe?.steps ?? []).map((step) => ({ ...step })), { id: newId(), text: "" }]);
    setPhoto(recipe?.photo);
    setPhotoPosition(recipe?.photoPosition ?? PHOTO_CENTER);
    setPhotoZoom(recipe?.photoZoom ?? 1);
    setPhotoError("");
    setMealType(recipe?.mealType ?? "");
    setEditingMeals(false);
    setMealDraft(null);
    setFavorite(Boolean(recipe?.favorite));
    setTags(recipe?.tags ?? []);
    setTagDraft("");
    setTitleError(false);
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
    try { setPhoto(await resizePhoto(file)); setPhotoPosition(PHOTO_CENTER); setPhotoZoom(1); setPhotoError(""); } catch { setPhotoError("That image couldn't be opened. Try a JPEG or PNG."); }
  }

  function dropPhoto(event: React.DragEvent) {
    event.preventDefault();
    const file = event.dataTransfer.files?.[0];
    if (file?.type.startsWith("image/")) resizePhoto(file).then((url) => { setPhoto(url); setPhotoPosition(PHOTO_CENTER); setPhotoZoom(1); setPhotoError(""); }, () => setPhotoError("That image couldn't be opened. Try a JPEG or PNG."));
  }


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

  /** Move a step to a new place. The empty "Next step…" line always stays last. */
  function moveStep(id: string, to: number) {
    setSteps((items) => {
      const from = items.findIndex((item) => item.id === id);
      const target = Math.max(0, Math.min(items.length - 2, to));
      if (from < 0 || from === target || from === items.length - 1) return items;
      const next = [...items];
      const [moved] = next.splice(from, 1);
      next.splice(target, 0, moved);
      return next;
    });
  }

  function dragStep(event: React.PointerEvent, id: string) {
    if (dragStepId !== id || !stepListRef.current) return;
    const rows = [...stepListRef.current.children] as HTMLElement[];
    const from = steps.findIndex((item) => item.id === id);
    // The new place = how many other steps sit above the pointer.
    const target = rows.filter((row, i) => { if (i === from) return false; const box = row.getBoundingClientRect(); return event.clientY > box.top + box.height / 2; }).length;
    if (target !== from) moveStep(id, target);
  }

  function stepKey(event: React.KeyboardEvent<HTMLTextAreaElement>, index: number) {
    const step = steps[index];
    const isBlankLast = index === steps.length - 1;
    if (event.altKey && (event.key === "ArrowUp" || event.key === "ArrowDown") && !isBlankLast) {
      event.preventDefault();
      moveStep(step.id, index + (event.key === "ArrowUp" ? -1 : 1));
      setFocusId(`step-${step.id}`);
      return;
    }
    if (event.key === "Backspace" && !step.text && !isBlankLast && index > 0) {
      event.preventDefault();
      setSteps((items) => items.filter((item) => item.id !== step.id));
      setFocusId(`step-${steps[index - 1].id}`);
      return;
    }
    if (event.key !== "Enter" || event.shiftKey) return;
    event.preventDefault();
    const next = steps[index + 1];
    if (!step.text.trim() || !next || !next.text.trim()) { if (next) setFocusId(`step-${next.id}`); return; }
    // Enter in the middle of the list makes room for a new step right after this one.
    const fresh = { id: newId(), text: "" };
    setSteps((items) => { const copy = [...items]; copy.splice(index + 1, 0, fresh); return copy; });
    setFocusId(`step-${fresh.id}`);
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
    if (!title) { setTitleError(true); document.getElementById("recipe-title")?.focus(); return; }
    const pendingTag = tagDraft.trim();
    const allTags = pendingTag && !tags.some((tag) => tag.toLowerCase() === pendingTag.toLowerCase()) ? [...tags, pendingTag] : tags;
    const description = String(data.get("description") || "").trim();
    const now = new Date().toISOString();
    const minutes = Number(data.get("hours") || 0) * 60 + Number(data.get("minutes") || 0);
    const serves = Number(data.get("serves"));
    const next: Recipe = {
      id: recipe?.id ?? newId(),
      title,
      minutes: minutes > 0 ? minutes : undefined,
      serves: serves > 0 ? serves : undefined,
      mealType: mealType || undefined,
      description: description || undefined,
      tags: allTags.length ? allTags : undefined,
      favorite,
      photo,
      photoPosition: photo && photoPosition !== PHOTO_CENTER ? photoPosition : undefined,
      photoZoom: photo && photoZoom !== 1 ? photoZoom : undefined,
      ingredients: ingredients.filter((item) => item.name.trim()).map((item) => ({ id: item.id, name: item.name.trim(), amount: item.amount?.trim() || undefined })),
      steps: steps.map((step) => ({ id: step.id, text: step.text.replace(/^\s*\d+[.)]\s*/, "").trim() })).filter((step) => step.text),
      createdAt: recipe?.createdAt ?? now,
      updatedAt: now,
    };
    updateKitchen((kitchen) => ({
      ...kitchen,
      recipes: recipe ? kitchen.recipes.map((item) => item.id === recipe.id ? next : item) : [...kitchen.recipes, next],
      mealTypes: customMealTypes(kitchen, isMealSlot(mealType) ? [] : [mealType]),
    }));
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
    <input ref={fileRef} type="file" accept="image/*" onChange={pickPhoto} className="sr-only" tabIndex={-1} />
    {photo
      ? <PhotoEditor src={photo} position={photoPosition} zoom={photoZoom} shape="square" onChange={(position, zoom) => { setPhotoPosition(position); setPhotoZoom(zoom); }} onChangePhoto={() => fileRef.current?.click()} onRemove={() => setPhoto(undefined)} onDrop={dropPhoto} />
      : <label className="recipe-photo-drop" onDragOver={(event) => event.preventDefault()} onDrop={dropPhoto}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="13" rx="2.5" /><circle cx="9" cy="10.5" r="1.6" /><path d="m20.5 15-4.5-4-7 7" /></svg><span>Drop a photo, or click to upload</span>
          <input type="file" accept="image/*" onChange={pickPhoto} className="sr-only" />
        </label>}
    {photoError && <p className="sheet-hint error">{photoError}</p>}

    <div className="recipe-title-row">
      <label htmlFor="recipe-title" className="sr-only">Recipe name</label>
      <input id="recipe-title" name="title" className="sheet-title" autoFocus={!recipe} autoComplete="off" defaultValue={recipe?.title ?? ""} placeholder="Recipe name" aria-invalid={titleError} onChange={() => titleError && setTitleError(false)} />
      <button type="button" className={`recipe-star ${favorite ? "on" : ""}`} aria-pressed={favorite} aria-label={favorite ? "Remove from favorites" : "Add to favorites"} onClick={() => setFavorite(!favorite)}>{favorite ? "★" : "☆"}</button>
    </div>
    {titleError && <p className="sheet-hint error">Give your recipe a name.</p>}
    <input name="description" className="recipe-description-input" defaultValue={recipe?.description ?? ""} placeholder="A short description, like “braised short ribs”" aria-label="Short description" autoComplete="off" />
    <div className="recipe-quick-meta">
      <span className="recipe-time">◷ <input name="hours" type="number" min={0} inputMode="numeric" defaultValue={recipe?.minutes && recipe.minutes >= 60 ? Math.floor(recipe.minutes / 60) : ""} placeholder="–" aria-label="Hours" /> h <input name="minutes" type="number" min={0} max={59} inputMode="numeric" defaultValue={recipe?.minutes ? recipe.minutes % 60 || "" : ""} placeholder="–" aria-label="Minutes" /> min</span>
      <label>Serves <input name="serves" type="number" min={1} inputMode="numeric" defaultValue={recipe?.serves ?? ""} placeholder="–" aria-label="Serves" /></label>
    </div>

    <div className="sheet-section">
      {(() => {
        const kitchen = state.kitchen ?? { mealTypes: [] };
        const slots = mealSlots(kitchen);
        const custom = customMealTypes(kitchen, isMealSlot(mealType) ? [] : [mealType]);
        const usedBy = (id: string) => (state.kitchen?.recipes ?? []).filter((item) => item.id !== recipe?.id && item.mealType?.toLowerCase() === id.toLowerCase()).length + (mealType.toLowerCase() === id.toLowerCase() ? 1 : 0);
        const addMeal = () => {
          const name = (mealDraft ?? "").trim();
          setMealDraft(null);
          if (!name) return;
          const existing = matchMealType(kitchen, name);
          if (!existing) updateKitchen((current) => ({ ...current, mealTypes: [...(current.mealTypes ?? []), name] }));
          if (!editingMeals) setMealType(existing ?? name);
        };
        const rename = (from: string, to: string) => {
          if (!isMealSlot(from) && !to.trim()) return;
          const target = !isMealSlot(from) ? matchMealType({ ...kitchen, mealTypes: custom.filter((item) => item !== from) }, to) ?? to.trim() : from;
          updateKitchen((current) => renameMealType(current, from, to));
          if (mealType.toLowerCase() === from.toLowerCase() && !isMealSlot(from)) setMealType(target);
        };
        const remove = (id: string) => {
          updateKitchen((current) => removeMealType(current, id));
          if (!isMealSlot(id) && mealType.toLowerCase() === id.toLowerCase()) setMealType("");
        };
        const addField = mealDraft === null
          ? <button type="button" className="recipe-meal-add" onClick={() => setMealDraft("")}>＋ Add</button>
          : <input className="recipe-meal-input" autoFocus value={mealDraft} placeholder="e.g. Dessert" aria-label="New meal type" onChange={(event) => setMealDraft(event.target.value)} onBlur={addMeal} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addMeal(); } if (event.key === "Escape") { event.preventDefault(); setMealDraft(null); } }} />;
        return <>
          <div className="recipe-section-head"><span className="eyebrow">MEAL</span><button type="button" className="text-button" onClick={() => { setEditingMeals(!editingMeals); setMealDraft(null); }}>{editingMeals ? "Done" : "Edit"}</button></div>
          {editingMeals ? <div className="meal-edit-list">
            {[...slots.map((slot) => ({ id: slot.id as string, label: slot.label, hidden: slot.hidden, builtIn: true })), ...custom.map((name) => ({ id: name, label: name, hidden: false, builtIn: false }))].map((item) => {
              const uses = usedBy(item.id);
              return <div key={item.id} className={`meal-edit-row ${item.hidden ? "hidden" : ""}`}>
                <input defaultValue={item.label} aria-label={`Rename ${item.label}`} placeholder={item.builtIn ? MEAL_SLOTS.find((slot) => slot.id === item.id)?.label : "Name"} onBlur={(event) => { if (event.target.value.trim() !== item.label) rename(item.id, event.target.value); }} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } }} />
                <small>{item.hidden ? "Hidden" : uses ? `${uses} ${uses === 1 ? "recipe" : "recipes"}` : ""}</small>
                {item.builtIn
                  ? <button type="button" className="text-button" onClick={() => remove(item.id)} aria-label={item.hidden ? `Show ${item.label}` : `Hide ${item.label}`}>{item.hidden ? "Show" : "Hide"}</button>
                  : <button type="button" className="sheet-remove" onClick={() => remove(item.id)} aria-label={`Delete ${item.label}${uses ? `, used by ${uses} ${uses === 1 ? "recipe" : "recipes"}` : ""}`}>×</button>}
              </div>;
            })}
            <div className="meal-edit-add">{addField}</div>
            <p className="sheet-hint plain">Renaming Breakfast, Lunch, Dinner or Snack renames them on your week plan too. Hiding one only takes it out of recipe choices. Deleting your own type clears it from its recipes.</p>
          </div> : <div className="recipe-meal-segment" role="radiogroup" aria-label="Meal">
            {[...slots.filter((slot) => !slot.hidden || slot.id === mealType), ...custom.map((name) => ({ id: name, label: name }))].map((slot) => <button type="button" role="radio" key={slot.id} className={mealType === slot.id ? "on" : ""} aria-checked={mealType === slot.id} onClick={() => setMealType(mealType === slot.id ? "" : slot.id)}>{slot.label}</button>)}
            {addField}
          </div>}
        </>;
      })()}
    </div>

    <div className="sheet-section">
      <span className="eyebrow">TAGS</span>
      <div className="recipe-tags">
        {tags.map((tag) => <span key={tag} className="recipe-tag" style={{ background: `${tagTint(tag)}66` }}>{tag}<button type="button" aria-label={`Remove ${tag}`} onClick={() => setTags(tags.filter((other) => other !== tag))}>×</button></span>)}
        <label className="recipe-tag-add"><span aria-hidden="true">＋</span><input value={tagDraft} placeholder="Add tag" aria-label="Add a tag" onChange={(event) => setTagDraft(event.target.value)} onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== ",") return;
          event.preventDefault();
          const value = tagDraft.trim().replace(/,$/, "");
          if (value && !tags.some((tag) => tag.toLowerCase() === value.toLowerCase())) setTags([...tags, value]);
          setTagDraft("");
        }} /></label>
      </div>
      {(() => {
        const suggestions = recipeTags(state.kitchen?.recipes ?? []).filter((tag) => !tags.some((own) => own.toLowerCase() === tag.toLowerCase()) && (!tagDraft.trim() || tag.toLowerCase().includes(tagDraft.trim().toLowerCase()))).slice(0, 8);
        return suggestions.length ? <div className="recipe-tag-suggestions"><span>Your tags:</span>{suggestions.map((tag) => <button type="button" key={tag} onClick={() => { setTags([...tags, tag]); setTagDraft(""); }}>＋ {tag}</button>)}</div> : null;
      })()}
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
      <ol className="sheet-checklist recipe-steps" ref={stepListRef}>{steps.map((step, index) => { const blankLast = index === steps.length - 1; return <li key={step.id} className={dragStepId === step.id ? "dragging" : ""}>
        {blankLast ? <span className="step-handle" aria-hidden="true" /> : <button type="button" className="step-handle" aria-label={`Move step ${index + 1}. Use the arrow keys, or drag`}
          onPointerDown={(event) => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); setDragStepId(step.id); }}
          onPointerMove={(event) => dragStep(event, step.id)}
          onPointerUp={() => setDragStepId(null)} onPointerCancel={() => setDragStepId(null)}
          onKeyDown={(event) => { if (event.key === "ArrowUp" || event.key === "ArrowDown") { event.preventDefault(); moveStep(step.id, index + (event.key === "ArrowUp" ? -1 : 1)); setFocusId(`handle-${step.id}`); } }}
          id={`handle-${step.id}`}><svg width="12" height="16" viewBox="0 0 12 16" aria-hidden="true" fill="currentColor"><circle cx="3" cy="3" r="1.4" /><circle cx="9" cy="3" r="1.4" /><circle cx="3" cy="8" r="1.4" /><circle cx="9" cy="8" r="1.4" /><circle cx="3" cy="13" r="1.4" /><circle cx="9" cy="13" r="1.4" /></svg></button>}
        <span className="step-number">{index + 1}</span>
        <textarea id={`step-${step.id}`} rows={1} value={step.text} onChange={(event) => setStep(step.id, event.target.value)} onKeyDown={(event) => stepKey(event, index)} placeholder={blankLast ? "Next step…" : "Step"} aria-label={`Step ${index + 1}`} />
        {!blankLast && <button type="button" className="sheet-remove" aria-label={`Remove step ${index + 1}`} onClick={() => setSteps((items) => items.filter((other) => other.id !== step.id))}>×</button>}
      </li>; })}</ol>
      <p className="sheet-hint plain">Drag ⠿ to reorder. Enter adds a step right below; Backspace on an empty step removes it.</p>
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

/**
 * Plan a grocery run. Items already ticked off can go with it: they're recorded as bought on
 * that run and leave the list, while unticked items stay. With a run already planned this week,
 * the ticked items can be added to it instead of planning a new one.
 */
export function GroceryRunModal({ open, onClose, weekStart, defaultDate, storeId, lines }: { open: boolean; onClose: () => void; weekStart: string; defaultDate: string; storeId?: string; lines: GroceryLine[] }) {
  const { state, addTask, updateKitchen } = useAurea();
  const [target, setTarget] = useState("new");
  const [attach, setAttach] = useState(true);
  useEffect(() => { if (open) { setTarget("new"); setAttach(true); } }, [open]);
  if (!open) return null;
  const stores = state.kitchen?.stores ?? [];
  const checked = lines.filter((line) => line.checked);
  const tasksById = new Map(state.tasks.map((task) => [task.id, task]));
  const weekRuns = (state.kitchen?.groceryRuns ?? [])
    .map((run) => ({ run, task: tasksById.get(run.taskId) }))
    .filter((item) => item.task?.dueDate && item.task.dueDate >= weekStart && item.task.dueDate <= addDays(weekStart, 6))
    .sort((x, y) => `${x.task!.dueDate}${x.task!.scheduledTime ?? ""}`.localeCompare(`${y.task!.dueDate}${y.task!.scheduledTime ?? ""}`));
  const runLabel = (item: (typeof weekRuns)[number]) => {
    const store = stores.find((entry) => entry.id === item.run.storeId);
    const day = parseDateKey(item.task!.dueDate!).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
    return [day, item.task!.scheduledTime ? formatTime(item.task!.scheduledTime) : "", store?.name].filter(Boolean).join(" · ");
  };
  const existing = target !== "new" && checked.length > 0;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (existing) {
      updateKitchen((kitchen) => moveCheckedToRun(kitchen, weekStart, target, lines));
      onClose();
      return;
    }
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
    const runId = newId();
    updateKitchen((kitchen) => {
      const withRun = { ...kitchen, groceryRuns: [...kitchen.groceryRuns, { id: runId, taskId, storeId: chosenStore, weekStart }] };
      return attach ? moveCheckedToRun(withRun, weekStart, runId, lines) : withRun;
    });
    onClose();
  }

  return <Modal eyebrow="GROCERIES" title={existing ? "Add to a grocery run" : "Plan a grocery run"} onClose={onClose} onSubmit={submit} actions={<><span /><button className="primary-button" type="submit">{existing ? `Add ${checked.length} ${checked.length === 1 ? "item" : "items"}` : "Add to Today"}</button></>}>
    {checked.length > 0 && weekRuns.length > 0 && <label className="field full-field"><span>Run</span><select value={target} onChange={(event) => setTarget(event.target.value)}>
      <option value="new">A new run</option>
      {weekRuns.map((item) => <option key={item.run.id} value={item.run.id}>{runLabel(item)}</option>)}
    </select></label>}
    {!existing && <>
      <div className="form-grid two">
        <label className="field"><span>Day</span><input name="date" type="date" required defaultValue={defaultDate} /></label>
        <label className="field"><span>Time</span><input name="time" type="time" required defaultValue="17:30" /></label>
      </div>
      {stores.length > 0 && <label className="field full-field"><span>Store</span><select name="store" defaultValue={storeId ?? ""}><option value="">Any store</option>{stores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}</select></label>}
    </>}
    {checked.length > 0 && <div className="kitchen-run-bought">
      {existing ? <p className="kitchen-run-bought-title">These ticked items are recorded as bought on that run and leave the list:</p>
        : <label className="kitchen-run-attach"><input type="checkbox" checked={attach} onChange={(event) => setAttach(event.target.checked)} /><span>Record the {checked.length} ticked {checked.length === 1 ? "item" : "items"} as bought on this run<small>They leave the list; unticked items stay.</small></span></label>}
      {(existing || attach) && <ul>{checked.map((line) => <li key={line.key}>{line.name}{line.amount ? <small> · {line.amount}</small> : null}</li>)}</ul>}
    </div>}
    {!existing && <p className="kitchen-modal-note">It goes on your schedule as a task, with what&apos;s left to buy in its notes.</p>}
  </Modal>;
}

export { mealSlotLabel };
