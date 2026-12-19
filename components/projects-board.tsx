"use client";

import { useEffect, useMemo, useState } from "react";
import type { Project, ProjectUpdate, Task } from "@/lib/aurea/types";
import { dateKey, formatShortDate } from "@/lib/aurea/date";
import { useAurea } from "./aurea-provider";
import { ProjectModal } from "./project-modal";
import { TaskModal } from "./task-modal";
import { AureaLogo } from "@/components/aurea-logo";
import { CroppedPhoto } from "./photo-frame";
import { categoryList, inboxTasks, pinnedFirst, PROJECT_STATUS_LABEL, projectCardInfo, type ProjectCardInfo } from "@/lib/aurea/project-cards";

function formatUpdateTime(value: string) {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(value));
}

function ProgressRing({ pct, color }: { pct: number; color: string }) {
  const length = 2 * Math.PI * 21;
  return <svg className="pjc-ring" width="52" height="52" viewBox="0 0 52 52" aria-hidden="true">
    <circle cx="26" cy="26" r="21" fill="var(--card)" stroke="rgba(255,255,255,.6)" strokeWidth="5" />
    {pct > 0 && <circle cx="26" cy="26" r="21" fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${(pct / 100) * length} ${length}`} transform="rotate(-90 26 26)" />}
    <text x="26" y="30" textAnchor="middle">{pct}%</text>
  </svg>;
}

function PinIcon({ filled }: { filled: boolean }) {
  return <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">
    <path d="M9 3h6l-1 6 3.5 3.5V15H6.5v-2.5L10 9 9 3Z" /><path d="M12 15v6" />
  </svg>;
}

/** A project on the grid: a colour band by default, or the cover photo when one is added. */
function ProjectCard({ project, info, onOpen, onTick, onAdd, onPin }: { project: Project; info: ProjectCardInfo; onOpen: () => void; onTick: (task: Task) => void; onAdd: () => void; onPin: () => void }) {
  const finished = info.status === "done";
  const status = <span className={`pjc-status ${info.status}`}>{PROJECT_STATUS_LABEL[info.status]}</span>;
  const steps = info.total ? `${info.done} of ${info.total} steps done` : "No steps yet";
  const accent = `color-mix(in srgb, ${project.color} 55%, var(--ink))`;
  return <article className={`pjc ${project.photo ? "has-photo" : ""} ${project.pinned ? "pinned" : ""}`}>
    <button type="button" className="pjc-pin" aria-pressed={Boolean(project.pinned)} aria-label={project.pinned ? `Unpin ${project.name}` : `Pin ${project.name} to the top`} title={project.pinned ? "Unpin" : "Pin to the top"} onClick={onPin}><PinIcon filled={Boolean(project.pinned)} /></button>
    <button type="button" className="pjc-open" onClick={onOpen} aria-label={`Open ${project.name}`}>
      {project.photo ? <>
        <span className="pjc-photo"><CroppedPhoto src={project.photo} position={project.photoPosition} zoom={project.photoZoom} /></span>
        <span className="pjc-body">
          <strong className="pjc-title">{project.name}</strong>
          <span className="pjc-tags">{project.area && <span className="pjc-area">{project.area}</span>}{status}</span>
          {project.description && <span className="pjc-desc">{project.description}</span>}
          <span className="pjc-bar"><span><i style={{ width: `${info.pct}%`, background: finished ? "var(--accent)" : "var(--primary)" }} /></span><b>{info.pct}%</b></span>
          <small className="pjc-steps">{steps}</small>
        </span>
      </> : <>
        <span className="pjc-cover" style={{ background: `color-mix(in srgb, ${project.color} 50%, var(--card))`, color: `color-mix(in srgb, ${project.color} 30%, var(--ink))` }}>
          <span className="pjc-eyebrow">{project.area ? project.area.toUpperCase() : "\u00a0"}</span>
          <span className="pjc-cover-row"><strong className="pjc-title">{project.name}</strong><ProgressRing pct={info.pct} color={finished ? "var(--accent)" : accent} /></span>
        </span>
        <span className="pjc-body">
          <span className="pjc-meta">{status}<small>{info.total ? `${info.done} of ${info.total} steps` : "No steps yet"}</small></span>
          {project.description && <span className="pjc-desc">{project.description}</span>}
        </span>
      </>}
    </button>
    <div className="pjc-next">
      {info.next
        ? <button type="button" className="pjc-tick" aria-label={`Mark "${info.next.title}" done`} onClick={() => onTick(info.next!)} />
        : <span className={`pjc-tick ${finished ? "done" : "empty"}`} aria-hidden="true">{finished ? "✓" : ""}</span>}
      <span className="pjc-next-copy">
        <small>{info.next ? (info.next.status === "in_progress" ? "DOING NOW" : "NEXT STEP") : finished ? "FINISHED" : "NEXT STEP"}</small>
        <span>{info.next ? info.next.title : finished ? "All steps done ✨" : "Add the first step"}</span>
      </span>
      <button type="button" className="pjc-add" aria-label={`Add a task to ${project.name}`} onClick={onAdd}>＋</button>
    </div>
  </article>;
}

export function ProjectsBoard() {
  const { state, hydrated, setTaskStatus, reorderTask, toggleTaskSubtask, updateProject, addTask, updateTask, deleteTask } = useAurea();
  const activeProjects = state.projects.filter((project) => project.status === "active");
  const archivedProjects = state.projects.filter((project) => project.status === "archived");
  // The grid of cards; opening a card shows that project on its own.
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [areaFilter, setAreaFilter] = useState("all");
  const [capture, setCapture] = useState("");
  const [inboxOpen, setInboxOpen] = useState(false);
  const [taskProjectId, setTaskProjectId] = useState<string | undefined>();
  const [listFilter, setListFilter] = useState<"open" | "done" | "all">("open");
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [projectModal, setProjectModal] = useState<{ open: boolean; project?: Project | null }>({ open: false });
  const [taskModal, setTaskModal] = useState<{ open: boolean; task?: Task | null }>({ open: false });
  const [archivedOpen, setArchivedOpen] = useState(false);
  const [newUpdate, setNewUpdate] = useState("");
  const [editingUpdateId, setEditingUpdateId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");

  const selectedProject = activeProjects.find((project) => project.id === selectedProjectId);
  const projectTasks = useMemo(
    () => state.tasks.filter((task) => task.projectId === selectedProject?.id).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [state.tasks, selectedProject?.id],
  );
  const categories = useMemo(() => new Map(state.categories.map((category) => [category.id, category])), [state.categories]);
  const completed = projectTasks.filter((task) => task.status === "completed").length;
  const progress = projectTasks.length ? Math.round((completed / projectTasks.length) * 100) : 0;
  const openTasks = projectTasks.filter((task) => task.status !== "completed");
  // Open tasks: the ones in progress first, then the rest in your order.
  const visibleTasks = listFilter === "open" ? [...openTasks].sort((a, b) => Number(b.status === "in_progress") - Number(a.status === "in_progress"))
    : listFilter === "done" ? projectTasks.filter((task) => task.status === "completed")
    : projectTasks;

  const areas = useMemo(() => categoryList(activeProjects), [activeProjects]);
  const inbox = useMemo(() => inboxTasks(state.tasks), [state.tasks]);
  useEffect(() => { if (areaFilter !== "all" && !areas.includes(areaFilter)) setAreaFilter("all"); }, [areas, areaFilter]);
  useEffect(() => { if (!inbox.length) setInboxOpen(false); }, [inbox.length]);
  useEffect(() => {
    if (!inboxOpen) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setInboxOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inboxOpen]);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [selectedProjectId]);

  // Opened from search: /projects?project=<id>, or the "aurea:open-project" event when already here.
  useEffect(() => {
    if (!hydrated) return;
    const open = (id: string | null) => {
      const project = id ? state.projects.find((item) => item.id === id) : undefined;
      if (!project) return;
      if (project.status === "archived") setArchivedOpen(true);
      else setSelectedProjectId(project.id);
    };
    const requested = new URLSearchParams(window.location.search).get("project");
    if (requested) { open(requested); window.history.replaceState(null, "", "/projects"); }
    const onOpen = (event: Event) => open((event as CustomEvent<string>).detail);
    window.addEventListener("aurea:open-project", onOpen);
    return () => window.removeEventListener("aurea:open-project", onOpen);
  }, [hydrated, state.projects]);

  if (!hydrated) return <div className="loading-screen"><span className="brand-mark"><AureaLogo size={36} />Aurea</span><p>Opening your projects…</p></div>;




  const cards = pinnedFirst(activeProjects.map((project) => ({ project, info: projectCardInfo(project, state.tasks) })));
  const shownCards = areaFilter === "all" ? cards : cards.filter(({ project }) => project.area?.trim().toLowerCase() === areaFilter.toLowerCase());
  const inProgress = cards.filter(({ info }) => info.status === "in-progress").length;
  const notStarted = cards.filter(({ info }) => info.status === "not-started").length;
  const today = dateKey();

  function catchThought(event: React.FormEvent) {
    event.preventDefault();
    const title = capture.trim();
    if (!title) return;
    addTask({ title, status: "todo", recurrence: "none", inbox: true });
    setCapture("");
  }

  function openTaskModal(projectId?: string) { setTaskProjectId(projectId); setTaskModal({ open: true }); }

  function taskSubtaskDone(task: Task) {
    const key = task.recurrence === "none" ? "__task" : (task.dueDate ?? dateKey());
    return { key, done: new Set(state.taskSubtaskCompletions[task.id]?.[key] ?? []) };
  }

  function addProjectUpdate() {
    if (!selectedProject || !newUpdate.trim()) return;
    const update: ProjectUpdate = { id: crypto.randomUUID(), text: newUpdate.trim(), createdAt: new Date().toISOString() };
    updateProject(selectedProject.id, { updates: [update, ...(selectedProject.updates ?? [])] });
    setNewUpdate("");
  }

  function saveProjectUpdate(updateId: string) {
    if (!selectedProject || !editDraft.trim()) return;
    updateProject(selectedProject.id, {
      updates: (selectedProject.updates ?? []).map((item) => item.id === updateId ? { ...item, text: editDraft.trim(), updatedAt: new Date().toISOString() } : item),
    });
    setEditingUpdateId(null);
    setEditDraft("");
  }

  function deleteProjectUpdate(updateId: string) {
    if (!selectedProject) return;
    updateProject(selectedProject.id, { updates: (selectedProject.updates ?? []).filter((item) => item.id !== updateId) });
  }

  return (
    <>
      <header className="page-header">
        <div><p className="mobile-brand"><AureaLogo size={24} />Aurea</p><span className="eyebrow">PROJECTS</span><h1>Projects</h1><p className="subtitle">{!selectedProject && (inProgress || notStarted) ? [inProgress ? `${inProgress} in progress` : "", notStarted ? `${notStarted} not started` : ""].filter(Boolean).join(" · ") + " · tick the next step right from the card" : "Big things feel lighter when every next step has a home."}</p></div>
        <div className="header-actions"><button className="primary-button" onClick={() => setProjectModal({ open: true })}>＋ New project</button></div>
      </header>

      {!selectedProject && <div className="pjc-page">
        <form className="pjc-capture" onSubmit={catchThought}>
          <span aria-hidden="true">✦</span>
          <label htmlFor="pjc-capture" className="sr-only">Catch a thought</label>
          <input id="pjc-capture" value={capture} onChange={(event) => setCapture(event.target.value)} placeholder="Catch a thought, sort it later" autoComplete="off" enterKeyHint="done" />
          {capture.trim() ? <button type="submit" className="pjc-capture-save">Save</button>
            : inbox.length > 0 && <button type="button" className="pjc-inbox-button" onClick={() => setInboxOpen(true)}>Inbox · {inbox.length}</button>}
        </form>

        {activeProjects.length > 0 && <div className="pjc-filters" role="group" aria-label="Filter by category">
          {[["all", "All", cards.length] as const, ...areas.map((area) => [area, area, cards.filter(({ project }) => project.area?.trim().toLowerCase() === area.toLowerCase()).length] as const)].map(([value, label, count]) =>
            <button key={value} type="button" className={areaFilter === value ? "active" : ""} aria-pressed={areaFilter === value} onClick={() => setAreaFilter(value)}>{label}<span>{count}</span></button>)}
        </div>}

        {activeProjects.length > 0 ? <section className="pjc-grid">
          {shownCards.length === 0 && <p className="pjc-empty">No {areaFilter} projects yet. Open a project&apos;s Edit to give it this category.</p>}
          {shownCards.map(({ project, info }) => <ProjectCard key={project.id} project={project} info={info}
            onOpen={() => setSelectedProjectId(project.id)}
            onTick={(task) => setTaskStatus(task.id, "completed")}
            onAdd={() => openTaskModal(project.id)}
            onPin={() => updateProject(project.id, { pinned: !project.pinned })} />)}
          <button type="button" className="pjc-new" onClick={() => setProjectModal({ open: true })}><span aria-hidden="true">＋</span>New project</button>
        </section> : <section className="panel empty-projects"><span className="empty-illustration">✦</span><h2>Create your first project</h2><p>Projects connect directly to Today and Calendar, so you never duplicate a task.</p><button className="primary-button" onClick={() => setProjectModal({ open: true })}>Create project</button></section>}

        {archivedProjects.length > 0 && <section className="archived-projects-panel">
          <button className="archived-projects-toggle" onClick={() => setArchivedOpen((open) => !open)}><span>Archived projects</span><small>{archivedProjects.length}</small><b>{archivedOpen ? "⌃" : "⌄"}</b></button>
          {archivedOpen && <div className="archived-projects-list">{archivedProjects.map((project) => <div className="archived-project-row" key={project.id}><span className="project-color" style={{ background: project.color }} /><div><strong>{project.name}</strong><small>{project.description || "Archived project"}</small></div><button className="soft-button" onClick={() => { updateProject(project.id, { status: "active" }); setSelectedProjectId(project.id); }}>Unarchive</button><button className="ghost-button" onClick={() => setProjectModal({ open: true, project })}>Edit</button></div>)}</div>}
        </section>}
      </div>}

      {selectedProject ? <section className="project-workspace">
        <button type="button" className="project-back-link" onClick={() => setSelectedProjectId("")}>‹ All projects</button>
        {selectedProject.photo && <div className="pj-cover-photo"><CroppedPhoto src={selectedProject.photo} position={selectedProject.photoPosition} zoom={selectedProject.photoZoom} /></div>}
        <div className="pj-head">
          <div className="pj-head-copy"><div className="project-title-line"><h2>{selectedProject.name}</h2><button className="tiny-button" onClick={() => setProjectModal({ open: true, project: selectedProject })}>Edit</button><button className="tiny-button" aria-pressed={Boolean(selectedProject.pinned)} onClick={() => updateProject(selectedProject.id, { pinned: !selectedProject.pinned })}>{selectedProject.pinned ? "Unpin" : "Pin"}</button></div>{selectedProject.description ? <p>{selectedProject.description}</p> : null}</div>
          <svg className="pj-ring" width="72" height="72" viewBox="0 0 72 72" role="img" aria-label={`${progress}% complete, ${completed} of ${projectTasks.length} tasks`}>
            <circle cx="36" cy="36" r="30" fill="none" stroke="var(--very-light)" strokeWidth="6" />
            <circle cx="36" cy="36" r="30" fill="none" stroke={selectedProject.color || "var(--secondary)"} strokeWidth="6" strokeLinecap="round" strokeDasharray={`${(progress / 100) * 188.5} 188.5`} transform="rotate(-90 36 36)" />
            <text x="36" y="41" textAnchor="middle">{progress}%</text>
          </svg>
        </div>

        <div className="pj-filters" role="group" aria-label="Show tasks">
          {([["open", "Open", openTasks.length], ["done", "Done", completed], ["all", "All", projectTasks.length]] as const).map(([value, label, count]) => <button key={value} type="button" className={listFilter === value ? "active" : ""} aria-pressed={listFilter === value} onClick={() => setListFilter(value)}>{label} · {count}</button>)}
        </div>

        <div className="pj-list" onDragOver={(event) => event.preventDefault()}>
          {visibleTasks.length === 0 && <p className="pj-empty">{listFilter === "done" ? "Nothing finished yet." : "Nothing left to do here."}</p>}
          {visibleTasks.map((task) => {
            const category = task.categoryId ? categories.get(task.categoryId) : undefined;
            const { key: subtaskKey, done } = taskSubtaskDone(task);
            const isDone = task.status === "completed";
            const meta = [category?.name, task.dueDate ? formatShortDate(task.dueDate) : "Undated", task.scheduledTime, task.recurrence !== "none" ? `↻ ${task.recurrence}` : "", (task.subtasks ?? []).length ? `${done.size}/${task.subtasks!.length} subtasks` : ""].filter(Boolean).join(" · ");
            return <div key={task.id} className={`pj-task ${isDone ? "done" : ""}`} draggable onDragStart={() => setDraggedTaskId(task.id)} onDragEnd={() => setDraggedTaskId(null)} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); event.stopPropagation(); if (draggedTaskId && draggedTaskId !== task.id) reorderTask(draggedTaskId, task.id); setDraggedTaskId(null); }}>
              <button type="button" className={`checkbox ${isDone ? "checked" : ""}`} aria-label={`${isDone ? "Reopen" : "Complete"} ${task.title}`} onClick={() => setTaskStatus(task.id, isDone ? "todo" : "completed")}>{isDone ? "✓" : ""}</button>
              <button type="button" className="pj-task-copy" onClick={() => { setTaskProjectId(undefined); setTaskModal({ open: true, task }); }}><span className="pj-task-title">{task.title}</span>{meta && <small>{meta}</small>}</button>
              {!isDone && <button type="button" className={`pj-status ${task.status === "in_progress" ? "on" : ""}`} aria-pressed={task.status === "in_progress"} title={task.status === "in_progress" ? "Mark as not started" : "Mark as in progress"} onClick={() => setTaskStatus(task.id, task.status === "in_progress" ? "todo" : "in_progress")}>{task.status === "in_progress" ? "Doing" : "Start"}</button>}
              {(task.subtasks ?? []).length > 0 && !isDone && <div className="pj-subtasks">{task.subtasks!.map((subtask) => { const checked = done.has(subtask.id); return <button key={subtask.id} type="button" className={checked ? "task-subtask-inline done" : "task-subtask-inline"} onClick={() => toggleTaskSubtask(task.id, subtask.id, task.recurrence === "none" ? undefined : subtaskKey)}><span>{checked ? "✓" : ""}</span><small>{subtask.title}</small></button>; })}</div>}
            </div>;
          })}
          {listFilter !== "done" && <button type="button" className="pj-add" onClick={() => openTaskModal(selectedProject.id)}><span aria-hidden="true">＋</span>Add a task</button>}
        </div>

        <div className="project-updates-section">
          <div className="project-notes-heading"><div><span className="eyebrow">PROJECT UPDATES</span><strong>Progress history</strong></div><small>{(selectedProject.updates ?? []).length} update{(selectedProject.updates ?? []).length === 1 ? "" : "s"}</small></div>
          <div className="project-update-composer"><textarea value={newUpdate} onChange={(event) => setNewUpdate(event.target.value)} rows={3} placeholder="Add a progress update, decision, result, or note…" /><button className="soft-button" disabled={!newUpdate.trim()} onClick={addProjectUpdate}>Add update</button></div>
          <div className="project-update-feed">{(selectedProject.updates ?? []).length === 0 ? <p className="empty-mini">No updates yet.</p> : (selectedProject.updates ?? []).map((item) => <article className="project-update-card" key={item.id}>{editingUpdateId === item.id ? <><textarea value={editDraft} onChange={(event) => setEditDraft(event.target.value)} rows={3} /><div className="project-update-actions"><button className="soft-button" onClick={() => saveProjectUpdate(item.id)}>Save</button><button className="ghost-button" onClick={() => setEditingUpdateId(null)}>Cancel</button></div></> : <><p>{item.text}</p><footer><time>{formatUpdateTime(item.updatedAt ?? item.createdAt)}{item.updatedAt ? " · edited" : ""}</time><div><button className="text-button" onClick={() => { setEditingUpdateId(item.id); setEditDraft(item.text); }}>Edit</button><button className="text-button danger-text" onClick={() => { if (confirm("Delete this project update?")) deleteProjectUpdate(item.id); }}>Delete</button></div></footer></>}</article>)}</div>
        </div>

      </section> : null}

      {inboxOpen && <div className="sheet-backdrop" role="presentation" onMouseDown={() => setInboxOpen(false)}>
        <section className="task-sheet pjc-inbox" role="dialog" aria-label="Inbox" onMouseDown={(event) => event.stopPropagation()}>
          <div className="sheet-top"><span className="eyebrow">INBOX · {inbox.length}</span><button type="button" className="sheet-close" onClick={() => setInboxOpen(false)} aria-label="Close">×</button></div>
          <div className="sheet-body">
            <h2 className="sheet-heading">Sort your thoughts</h2>
            <p className="sheet-hint">Move each one into a project, put it on Today, or let it go.</p>
            <ul className="pjc-inbox-list">{inbox.map((task) => <li key={task.id}>
              <span className="pjc-inbox-title">{task.title}</span>
              <div className="pjc-inbox-actions">
                <label className="sr-only" htmlFor={`move-${task.id}`}>Move “{task.title}” to a project</label>
                <select id={`move-${task.id}`} value="" onChange={(event) => { if (event.target.value) updateTask(task.id, { projectId: event.target.value, inbox: undefined }); }}>
                  <option value="">Move to…</option>
                  {activeProjects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
                </select>
                <button type="button" className="soft-button" onClick={() => updateTask(task.id, { dueDate: today, inbox: undefined })}>Today</button>
                <button type="button" className="pjc-inbox-delete" aria-label={`Delete “${task.title}”`} onClick={() => deleteTask(task.id)}>×</button>
              </div>
            </li>)}</ul>
          </div>
        </section>
      </div>}

      <ProjectModal open={projectModal.open} onClose={() => setProjectModal({ open: false })} project={projectModal.project} />
      <TaskModal open={taskModal.open} onClose={() => setTaskModal({ open: false })} task={taskModal.task} defaultProjectId={taskProjectId ?? selectedProject?.id} />
    </>
  );
}
