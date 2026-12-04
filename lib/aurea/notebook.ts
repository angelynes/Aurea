import type { Note, NotebookState } from "./types";

export function emptyNotebook(): NotebookState {
  return { folders: [], notes: [] };
}

/** Fills in anything an older save is missing. */
export function normalizeNotebook(input: Partial<NotebookState> | undefined): NotebookState {
  if (!input || typeof input !== "object") return emptyNotebook();
  const folders = Array.isArray(input.folders) ? input.folders : [];
  const folderIds = new Set(folders.map((folder) => folder.id));
  const notes = (Array.isArray(input.notes) ? input.notes : []).map((note) => ({
    ...note,
    title: note.title ?? "",
    body: note.body ?? "",
    // A note whose folder was deleted on another device shows under All notes.
    folderId: note.folderId && folderIds.has(note.folderId) ? note.folderId : undefined,
  }));
  return { folders, notes };
}

/** Pinned first, then most recently edited. */
export function sortNotes(notes: Note[]) {
  return [...notes].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.updatedAt.localeCompare(a.updatedAt));
}

export function noteMatches(note: Note, query: string) {
  const text = query.trim().toLowerCase();
  return !text || note.title.toLowerCase().includes(text) || notePlainText(note.body).toLowerCase().includes(text);
}

/** What a list shows for a note: its title, or its first line when it has none. */
export function noteTitle(note: Note) {
  return note.title.trim() || notePlainText(note.body).split("\n")[0]?.slice(0, 80) || "New note";
}

/** A one-line preview of the body (skipping the line already used as the title). */
export function notePreview(note: Note) {
  const lines = notePlainText(note.body).split("\n").map((line) => line.trim()).filter(Boolean);
  return (note.title.trim() ? lines : lines.slice(1)).join(" · ").slice(0, 140);
}

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Notes are saved as HTML; notes written before formatting existed are plain text. */
export function noteBodyHtml(body: string) {
  if (!body) return "";
  if (/^\s*</.test(body)) return body;
  return body.split(/\n{2,}/).map((block) => `<p>${escapeHtml(block).replace(/\n/g, "<br>")}</p>`).join("");
}

/** The note's words without formatting, one line per block, for previews and search. */
export function notePlainText(body: string) {
  if (!body) return "";
  if (!/^\s*</.test(body)) return body;
  return body
    .replace(/<(\/p|br|\/h[1-6]|\/li|\/tr|\/summary|\/div)\s*\/?>/gi, "\n")
    .replace(/<\/t[dh]>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&")
    .split("\n").map((line) => line.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n");
}
