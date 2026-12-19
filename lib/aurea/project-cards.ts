import type { Project, Task } from "./types";

export const SUGGESTED_AREAS = ["Work", "Personal", "Home", "Travel"];

/** The areas in use on active projects, in first-seen order. */
export function projectAreas(projects: Project[]) {
  const seen = new Map<string, string>();
  for (const project of projects) {
    const area = project.area?.trim();
    if (area && !seen.has(area.toLowerCase())) seen.set(area.toLowerCase(), area);
  }
  return [...seen.values()];
}

/** Categories to offer and filter by: the usual four, then any of your own (plus an extra one, e.g. the one being picked). */
export function categoryList(projects: Project[], extra?: string) {
  const list = [...SUGGESTED_AREAS];
  for (const name of [...projectAreas(projects), extra?.trim() ?? ""]) {
    if (name && !list.some((item) => item.toLowerCase() === name.toLowerCase())) list.push(name);
  }
  return list;
}

export type ProjectCardInfo = {
  total: number;
  done: number;
  pct: number;
  status: "not-started" | "in-progress" | "done";
  /** The next open task: one marked "Doing" first, then the first in your order. */
  next?: Task;
};

export function projectCardInfo(project: Project, tasks: Task[]): ProjectCardInfo {
  const own = tasks.filter((task) => task.projectId === project.id).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const done = own.filter((task) => task.status === "completed").length;
  const open = own.filter((task) => task.status !== "completed");
  const next = open.find((task) => task.status === "in_progress") ?? open[0];
  const started = done > 0 || open.some((task) => task.status === "in_progress");
  const status = own.length > 0 && done === own.length ? "done" : started ? "in-progress" : "not-started";
  return { total: own.length, done, pct: own.length ? Math.round((done / own.length) * 100) : 0, status, next };
}

export const PROJECT_STATUS_LABEL: Record<ProjectCardInfo["status"], string> = { "not-started": "Not started", "in-progress": "In progress", done: "Done" };

/** Pinned projects first; otherwise the order stays as it was. */
export function pinnedFirst<T extends { project: Pick<Project, "pinned"> }>(cards: T[]) {
  return [...cards.filter(({ project }) => project.pinned), ...cards.filter(({ project }) => !project.pinned)];
}

/** Thoughts caught in the capture bar that haven't been sorted yet. */
export function inboxTasks(tasks: Task[]) {
  return tasks.filter((task) => task.inbox && task.status !== "completed").sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
