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
  return !text || note.title.toLowerCase().includes(text) || note.body.toLowerCase().includes(text);
}

/** What a list shows for a note: its title, or its first line when it has none. */
export function noteTitle(note: Note) {
  return note.title.trim() || note.body.trim().split("\n")[0]?.slice(0, 80) || "New note";
}

/** A one-line preview of the body (skipping the line already used as the title). */
export function notePreview(note: Note) {
  const lines = note.body.split("\n").map((line) => line.trim()).filter(Boolean);
  return (note.title.trim() ? lines : lines.slice(1)).join(" · ").slice(0, 140);
}
