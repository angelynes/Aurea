"use client";

import { FormEvent, useEffect, useState } from "react";
import { useAurea } from "./aurea-provider";
import { ColorSwatches, PROJECT_COLORS } from "./color-swatches";
import type { Project } from "@/lib/aurea/types";

/** New or edit project, as a linen sheet: side panel on a computer, bottom sheet on a phone. */
export function ProjectModal({ open, onClose, project }: { open: boolean; onClose: () => void; project?: Project | null }) {
  const { addProject, updateProject, deleteProject } = useAurea();
  const [color, setColor] = useState(project?.color ?? PROJECT_COLORS[0]);
  const [status, setStatus] = useState<Project["status"]>(project?.status ?? "active");
  useEffect(() => {
    if (!open) return;
    setColor(project?.color ?? PROJECT_COLORS[0]);
    setStatus(project?.status ?? "active");
  }, [open, project]);
  if (!open) return null;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") || "").trim();
    if (!name) return;
    const payload = { name, description: String(data.get("description") || "").trim() || undefined, color, status };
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
            <div className="sheet-row stacked"><span>Color</span><ColorSwatches value={color} onChange={setColor} /></div>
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
