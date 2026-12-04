"use client";

import { useEffect, useMemo, useState } from "react";
import type { Project, ProjectUpdate, Task } from "@/lib/aurea/types";
import { dateKey, formatShortDate } from "@/lib/aurea/date";
import { useAurea } from "./aurea-provider";
import { ProjectModal } from "./project-modal";
import { TaskModal } from "./task-modal";
import { AureaLogo } from "@/components/aurea-logo";

function formatUpdateTime(value: string) {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(value));
}

export function ProjectsBoard() {
  const { state, hydrated, setTaskStatus, reorderTask, toggleTaskSubtask, updateProject } = useAurea();
  const activeProjects = state.projects.filter((project) => project.status === "active");
  const archivedProjects = state.projects.filter((project) => project.status === "archived");
  const [selectedProjectId, setSelectedProjectId] = useState(() => activeProjects[0]?.id ?? "");
  const [listFilter, setListFilter] = useState<"open" | "done" | "all">("open");
  // On phones the list and the open project are separate screens.
  const [mobileDetail, setMobileDetail] = useState(false);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [projectModal, setProjectModal] = useState<{ open: boolean; project?: Project | null }>({ open: false });
  const [taskModal, setTaskModal] = useState<{ open: boolean; task?: Task | null }>({ open: false });
  const [archivedOpen, setArchivedOpen] = useState(false);
  const [newUpdate, setNewUpdate] = useState("");
  const [editingUpdateId, setEditingUpdateId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");

  const selectedProject = activeProjects.find((project) => project.id === selectedProjectId) ?? activeProjects[0];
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

  useEffect(() => {
    if (!selectedProjectId && activeProjects[0]) setSelectedProjectId(activeProjects[0].id);
    if (selectedProjectId && !activeProjects.some((project) => project.id === selectedProjectId) && activeProjects[0]) setSelectedProjectId(activeProjects[0].id);
  }, [activeProjects, selectedProjectId]);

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
        <div><p className="mobile-brand"><AureaLogo size={24} />Aurea</p><span className="eyebrow">PROJECTS</span><h1>Projects</h1><p className="subtitle">Big things feel lighter when every next step has a home.</p></div>
        <div className="header-actions"><button className="primary-button" onClick={() => setProjectModal({ open: true })}>＋ New project</button></div>
      </header>

      <div className={`projects-layout ${mobileDetail ? "mobile-show-detail" : "mobile-show-list"}`}>
      <div className="projects-list-column">
      <span className="eyebrow projects-list-label">ALL PROJECTS · {activeProjects.length}</span>
      <section className="project-strip">
        {activeProjects.map((project) => {
          const tasks = state.tasks.filter((task) => task.projectId === project.id);
          const done = tasks.filter((task) => task.status === "completed").length;
          const pct = tasks.length ? Math.round(done / tasks.length * 100) : 0;
          return <button key={project.id} className={`project-summary-card ${selectedProject?.id === project.id ? "active" : ""}`} onClick={() => { setSelectedProjectId(project.id); setMobileDetail(true); }}><span className="project-color" style={{ background: project.color }} /><div className="project-summary-copy"><strong>{project.name}</strong><small>{done}/{tasks.length} tasks</small></div><span className="project-mini-progress"><i style={{ width: `${pct}%`, background: project.color }} /></span><b>{pct}%</b></button>;
        })}
        <button className="project-summary-card add-project-card" onClick={() => setProjectModal({ open: true })}><span className="project-add-icon">＋</span><strong>New project</strong></button>
      </section>

      {archivedProjects.length > 0 && <section className="archived-projects-panel">
        <button className="archived-projects-toggle" onClick={() => setArchivedOpen((open) => !open)}><span>Archived projects</span><small>{archivedProjects.length}</small><b>{archivedOpen ? "⌃" : "⌄"}</b></button>
        {archivedOpen && <div className="archived-projects-list">{archivedProjects.map((project) => <div className="archived-project-row" key={project.id}><span className="project-color" style={{ background: project.color }} /><div><strong>{project.name}</strong><small>{project.description || "Archived project"}</small></div><button className="soft-button" onClick={() => { updateProject(project.id, { status: "active" }); setSelectedProjectId(project.id); }}>Unarchive</button><button className="ghost-button" onClick={() => setProjectModal({ open: true, project })}>Edit</button></div>)}</div>}
      </section>}

      </div>

      {selectedProject ? <section className="project-workspace">
        <button type="button" className="project-back-link" onClick={() => setMobileDetail(false)}>‹ Projects</button>
        <div className="pj-head">
          <div className="pj-head-copy"><div className="project-title-line"><h2>{selectedProject.name}</h2><button className="tiny-button" onClick={() => setProjectModal({ open: true, project: selectedProject })}>Edit</button></div>{selectedProject.description ? <p>{selectedProject.description}</p> : null}</div>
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
              <button type="button" className="pj-task-copy" onClick={() => setTaskModal({ open: true, task })}><span className="pj-task-title">{task.title}</span>{meta && <small>{meta}</small>}</button>
              {!isDone && <button type="button" className={`pj-status ${task.status === "in_progress" ? "on" : ""}`} aria-pressed={task.status === "in_progress"} title={task.status === "in_progress" ? "Mark as not started" : "Mark as in progress"} onClick={() => setTaskStatus(task.id, task.status === "in_progress" ? "todo" : "in_progress")}>{task.status === "in_progress" ? "Doing" : "Start"}</button>}
              {(task.subtasks ?? []).length > 0 && !isDone && <div className="pj-subtasks">{task.subtasks!.map((subtask) => { const checked = done.has(subtask.id); return <button key={subtask.id} type="button" className={checked ? "task-subtask-inline done" : "task-subtask-inline"} onClick={() => toggleTaskSubtask(task.id, subtask.id, task.recurrence === "none" ? undefined : subtaskKey)}><span>{checked ? "✓" : ""}</span><small>{subtask.title}</small></button>; })}</div>}
            </div>;
          })}
          {listFilter !== "done" && <button type="button" className="pj-add" onClick={() => setTaskModal({ open: true })}><span aria-hidden="true">＋</span>Add a task</button>}
        </div>

        <div className="project-updates-section">
          <div className="project-notes-heading"><div><span className="eyebrow">PROJECT UPDATES</span><strong>Progress history</strong></div><small>{(selectedProject.updates ?? []).length} update{(selectedProject.updates ?? []).length === 1 ? "" : "s"}</small></div>
          <div className="project-update-composer"><textarea value={newUpdate} onChange={(event) => setNewUpdate(event.target.value)} rows={3} placeholder="Add a progress update, decision, result, or note…" /><button className="soft-button" disabled={!newUpdate.trim()} onClick={addProjectUpdate}>Add update</button></div>
          <div className="project-update-feed">{(selectedProject.updates ?? []).length === 0 ? <p className="empty-mini">No updates yet.</p> : (selectedProject.updates ?? []).map((item) => <article className="project-update-card" key={item.id}>{editingUpdateId === item.id ? <><textarea value={editDraft} onChange={(event) => setEditDraft(event.target.value)} rows={3} /><div className="project-update-actions"><button className="soft-button" onClick={() => saveProjectUpdate(item.id)}>Save</button><button className="ghost-button" onClick={() => setEditingUpdateId(null)}>Cancel</button></div></> : <><p>{item.text}</p><footer><time>{formatUpdateTime(item.updatedAt ?? item.createdAt)}{item.updatedAt ? " · edited" : ""}</time><div><button className="text-button" onClick={() => { setEditingUpdateId(item.id); setEditDraft(item.text); }}>Edit</button><button className="text-button danger-text" onClick={() => { if (confirm("Delete this project update?")) deleteProjectUpdate(item.id); }}>Delete</button></div></footer></>}</article>)}</div>
        </div>

      </section> : <section className="panel empty-projects"><span className="empty-illustration">✦</span><h2>Create your first project</h2><p>Projects connect directly to Today and Calendar, so you never duplicate a task.</p><button className="primary-button" onClick={() => setProjectModal({ open: true })}>Create project</button></section>}

      </div>

      <ProjectModal open={projectModal.open} onClose={() => setProjectModal({ open: false })} project={projectModal.project} />
      <TaskModal open={taskModal.open} onClose={() => setTaskModal({ open: false })} task={taskModal.task} defaultProjectId={selectedProject?.id} />
    </>
  );
}
