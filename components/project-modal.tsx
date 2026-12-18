"use client";

import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";
import { useAurea } from "./aurea-provider";
import { ColorSwatches, PROJECT_COLORS } from "./color-swatches";
import { PHOTO_CENTER, PhotoEditor } from "./photo-frame";
import { readFileAsDataUrl, shrinkImageSrc } from "@/lib/aurea/photo";
import { categoryList } from "@/lib/aurea/project-cards";
import type { Project } from "@/lib/aurea/types";

/** New or edit project, as a linen sheet: side panel on a computer, bottom sheet on a phone. */
export function ProjectModal({ open, onClose, project }: { open: boolean; onClose: () => void; project?: Project | null }) {
  const { state, addProject, updateProject, deleteProject } = useAurea();
  const [color, setColor] = useState(project?.color ?? PROJECT_COLORS[0]);
  const [status, setStatus] = useState<Project["status"]>(project?.status ?? "active");
  const [photo, setPhoto] = useState<string | undefined>(project?.photo);
  const [photoPosition, setPhotoPosition] = useState(project?.photoPosition ?? PHOTO_CENTER);
  const [photoZoom, setPhotoZoom] = useState(project?.photoZoom ?? 1);
  const [photoError, setPhotoError] = useState("");
  const [category, setCategory] = useState(project?.area ?? "");
  const [newCategory, setNewCategory] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!open) return;
    setColor(project?.color ?? PROJECT_COLORS[0]);
    setStatus(project?.status ?? "active");
    setPhoto(project?.photo);
    setPhotoPosition(project?.photoPosition ?? PHOTO_CENTER);
    setPhotoZoom(project?.photoZoom ?? 1);
    setPhotoError("");
    setCategory(project?.area ?? "");
    setNewCategory(null);
  }, [open, project]);
  if (!open) return null;

  const categoryOptions = categoryList(state.projects, category);
  function addCategory() {
    const name = (newCategory ?? "").trim();
    if (name) setCategory(categoryOptions.find((option) => option.toLowerCase() === name.toLowerCase()) ?? name);
    setNewCategory(null);
  }

  async function usePhoto(file: File | undefined) {
    if (!file || !file.type.startsWith("image/")) return;
    try { setPhoto(await shrinkImageSrc(await readFileAsDataUrl(file))); setPhotoPosition(PHOTO_CENTER); setPhotoZoom(1); setPhotoError(""); }
    catch { setPhotoError("That image couldn't be opened. Try a JPEG or PNG."); }
  }
  function pickPhoto(event: ChangeEvent<HTMLInputElement>) { const file = event.target.files?.[0]; event.target.value = ""; void usePhoto(file); }
  function dropPhoto(event: React.DragEvent) { event.preventDefault(); void usePhoto(event.dataTransfer.files?.[0]); }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") || "").trim();
    if (!name) return;
    const payload = {
      name,
      description: String(data.get("description") || "").trim() || undefined,
      area: category.trim() || undefined,
      color,
      status,
      photo,
      photoPosition: photo && photoPosition !== PHOTO_CENTER ? photoPosition : undefined,
      photoZoom: photo && photoZoom !== 1 ? photoZoom : undefined,
    };
    if (project) updateProject(project.id, payload);
    else addProject(payload);
    onClose();
  }

  return (
    <div className="sheet-backdrop" role="presentation" onMouseDown={onClose}>
      <form className="task-sheet" onSubmit={submit} onMouseDown={(event) => event.stopPropagation()} onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); onClose(); } }} aria-label={project ? "Edit project" : "New project"}>
        <div className="sheet-top"><span className="eyebrow">{project ? "PROJECT" : "NEW PROJECT"}</span><button type="button" className="sheet-close" onClick={onClose} aria-label="Close">×</button></div>
        <div className="sheet-body">
          <label htmlFor="project-name" className="sr-only">Project name</label>
          <input id="project-name" name="name" className="sheet-title" defaultValue={project?.name ?? ""} autoFocus={!project} required autoComplete="off" placeholder="Project name" />
          <label htmlFor="project-description" className="sr-only">Description</label>
          <textarea id="project-description" name="description" className="sheet-notes" defaultValue={project?.description ?? ""} rows={2} placeholder="What is this project about?" />
          <div className="sheet-rows" style={{ marginTop: 14 }}>
            <div className="sheet-row stacked"><span>Category</span>
              <div className="pj-category-picker" role="radiogroup" aria-label="Category">
                <button type="button" role="radio" aria-checked={!category} className={!category ? "active" : ""} onClick={() => setCategory("")}>None</button>
                {categoryOptions.map((option) => <button key={option} type="button" role="radio" aria-checked={category === option} className={category === option ? "active" : ""} onClick={() => setCategory(option)}>{option}</button>)}
                {newCategory === null
                  ? <button type="button" className="pj-category-new" onClick={() => setNewCategory("")}>＋ New</button>
                  : <span className="pj-category-input"><label htmlFor="project-new-category" className="sr-only">New category</label><input id="project-new-category" autoFocus value={newCategory} onChange={(event) => setNewCategory(event.target.value)} onBlur={addCategory} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addCategory(); } if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); setNewCategory(null); } }} placeholder="e.g. School" maxLength={24} /></span>}
              </div>
            </div>
            <div className="sheet-row stacked"><span>Color</span><ColorSwatches value={color} onChange={setColor} /></div>
            <div className="sheet-row stacked"><span>Cover photo <small className="pj-optional">optional</small></span>
              <input ref={fileRef} type="file" accept="image/*" onChange={pickPhoto} className="sr-only" tabIndex={-1} />
              {photo
                ? <PhotoEditor src={photo} position={photoPosition} zoom={photoZoom} shape="wide" onChange={(position, zoom) => { setPhotoPosition(position); setPhotoZoom(zoom); }} onChangePhoto={() => fileRef.current?.click()} onRemove={() => setPhoto(undefined)} onDrop={dropPhoto} />
                : <button type="button" className="pj-photo-add" onClick={() => fileRef.current?.click()} onDragOver={(event) => event.preventDefault()} onDrop={dropPhoto}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="13" rx="2.5" /><circle cx="9" cy="10.5" r="1.6" /><path d="m20.5 15-4.5-4-7 7" /></svg>
                    <span>Add a photo</span><small>Without one, the card uses the colour above.</small>
                  </button>}
              {photoError && <p className="sheet-hint error">{photoError}</p>}
            </div>
            <div className="sheet-row"><span>Status</span><div className="cal-segment" role="radiogroup" aria-label="Status"><button type="button" role="radio" aria-checked={status === "active"} className={status === "active" ? "active" : ""} onClick={() => setStatus("active")}>Active</button><button type="button" role="radio" aria-checked={status === "archived"} className={status === "archived" ? "active" : ""} onClick={() => setStatus("archived")}>Archived</button></div></div>
          </div>
        </div>
        <div className="sheet-footer">
          {project ? <button type="button" className="text-button danger" onClick={() => { if (confirm("Delete this project? Its tasks will stay in Aurea, and any without a date will move to Today.")) { deleteProject(project.id); onClose(); } }}>Delete</button> : <span />}
          <div className="sheet-primary"><button type="button" className="soft-button" onClick={onClose}>Cancel</button><button className="primary-button" type="submit">{project ? "Save" : "Create project"}</button></div>
        </div>
      </form>
    </div>
  );
}
