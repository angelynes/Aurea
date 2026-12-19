import { describe, expect, it } from "vitest";
import { categoryList, inboxTasks, pinnedFirst, projectAreas, projectCardInfo } from "@/lib/aurea/project-cards";
import type { Project, Task } from "@/lib/aurea/types";

const project = (id: string, area?: string): Project => ({ id, name: id, color: "#B8A6E0", status: "active", createdAt: "2026-01-01", area });
const task = (id: string, extra: Partial<Task> = {}): Task => ({ id, title: id, status: "todo", recurrence: "none", createdAt: "2026-01-01", updatedAt: "2026-01-01", projectId: "p", ...extra } as Task);

describe("project cards", () => {
  it("counts progress and picks the next step in order", () => {
    const info = projectCardInfo(project("p"), [task("b", { order: 2 }), task("a", { order: 1, status: "completed" }), task("c", { order: 3 }), task("x", { projectId: "other" })]);
    expect(info).toMatchObject({ total: 3, done: 1, pct: 33, status: "in-progress" });
    expect(info.next?.id).toBe("b");
  });
  it("puts a task you're doing first", () => {
    const info = projectCardInfo(project("p"), [task("a", { order: 1 }), task("b", { order: 2, status: "in_progress" })]);
    expect(info.next?.id).toBe("b");
    expect(info.status).toBe("in-progress");
  });
  it("knows not started and done", () => {
    expect(projectCardInfo(project("p"), [task("a")]).status).toBe("not-started");
    expect(projectCardInfo(project("p"), []).status).toBe("not-started");
    const done = projectCardInfo(project("p"), [task("a", { status: "completed" })]);
    expect(done.status).toBe("done");
    expect(done.next).toBeUndefined();
  });
  it("lists areas once, keeping the first spelling", () => {
    expect(projectAreas([project("a", "Work"), project("b", "work "), project("c"), project("d", "Home")])).toEqual(["Work", "Home"]);
  });
  it("offers the usual categories, then your own", () => {
    expect(categoryList([project("a", "work"), project("b", "School")], "Gifts")).toEqual(["Work", "Personal", "Home", "Travel", "School", "Gifts"]);
  });
  it("keeps only open inbox thoughts", () => {
    expect(inboxTasks([task("a", { inbox: true, projectId: undefined }), task("b", { inbox: true, status: "completed" }), task("c")]).map((t) => t.id)).toEqual(["a"]);
  });
  it("puts pinned projects first and keeps the rest in order", () => {
    const cards = [project("a"), { ...project("b"), pinned: true }, project("c"), { ...project("d"), pinned: true }].map((item) => ({ project: item }));
    expect(pinnedFirst(cards).map(({ project: item }) => item.id)).toEqual(["b", "d", "a", "c"]);
  });
});
