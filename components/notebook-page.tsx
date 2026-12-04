"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { normalizeNotebook, noteMatches, notePlainText, notePreview, noteTitle, sortNotes } from "@/lib/aurea/notebook";
import { NoteEditor } from "./note-editor";
import type { Note } from "@/lib/aurea/types";
import { AureaLogo } from "./aurea-logo";
import { useAurea } from "./aurea-provider";

type Scope = "all" | "pinned" | string;

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

function listDate(iso: string) {
  const date = new Date(iso);
  const now = new Date();
  if (sameDay(date, now)) return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1);
  if (sameDay(date, yesterday)) return "Yesterday";
  if (now.getTime() - date.getTime() < 6 * 86_400_000) return date.toLocaleDateString(undefined, { weekday: "short" });
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", ...(date.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}) });
}

function editedLabel(iso: string) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "Edited just now";
  if (minutes < 60) return `Edited ${minutes} min ago`;
  return `Edited ${listDate(iso).replace(/^(\d)/, "at $1")}`;
}

const FolderIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true"><path d="M3.5 7.5A1.5 1.5 0 0 1 5 6h4.2l1.8 2H19a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5z" /></svg>;
const AllIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 4.5h14v15H5z" /><path d="M8.5 9h7M8.5 12.5h7M8.5 16h4" /></svg>;
const PinIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 4h6l-1 6 3 3H7l3-3z" /><path d="M12 13v7" /></svg>;

export function NotebookPage() {
  const { state, hydrated, updateNotebook } = useAurea();
  const notebook = useMemo(() => normalizeNotebook(state.notebook), [state.notebook]);
  const [scope, setScope] = useState<Scope>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [mobileView, setMobileView] = useState<"folders" | "notes" | "note">("folders");
  const [folderDraft, setFolderDraft] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [focusTitle, setFocusTitle] = useState(false);
  const previousId = useRef<string | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  const folderName = (id?: string) => notebook.folders.find((folder) => folder.id === id)?.name;
  const scopeName = scope === "all" ? "All notes" : scope === "pinned" ? "Pinned" : folderName(scope) ?? "All notes";
  const inScope = notebook.notes.filter((note) => scope === "all" ? true : scope === "pinned" ? note.pinned : note.folderId === scope);
  const list = sortNotes(inScope.filter((note) => noteMatches(note, query)));
  const selected = notebook.notes.find((note) => note.id === selectedId) ?? null;
  // On a computer the first note opens by itself; on a phone the list shows first.
  const shown = selected ?? list[0] ?? null;

  function createNote(folderId?: string, pinned?: boolean) {
    const now = new Date().toISOString();
    const note: Note = { id: crypto.randomUUID(), title: "", body: "", folderId, pinned: pinned || undefined, createdAt: now, updatedAt: now };
    updateNotebook((current) => ({ ...current, notes: [...current.notes, note] }));
    setQuery("");
    setSelectedId(note.id);
    setMobileView("note");
    setFocusTitle(true);
  }

  const newNoteHere = () => createNote(scope !== "all" && scope !== "pinned" ? scope : undefined, scope === "pinned");

  // Arriving from the phone's ＋ › Note.
  useEffect(() => {
    if (!hydrated) return;
    const params = new URLSearchParams(window.location.search);
    const noteParam = params.get("note");
    if (noteParam) {
      window.history.replaceState(null, "", "/notebook");
      setSelectedId(noteParam);
      setMobileView("note");
      return;
    }
    if (params.get("new")) {
      window.history.replaceState(null, "", "/notebook");
      createNote();
    }
  }, [hydrated]); // eslint-disable-line react-hooks/exhaustive-deps

  // A new note left empty is removed when you move on from it.
  useEffect(() => {
    const previous = previousId.current;
    previousId.current = shown?.id ?? null;
    if (!previous || previous === shown?.id) return;
    const note = notebook.notes.find((item) => item.id === previous);
    if (note && !note.title.trim() && !notePlainText(note.body).trim()) updateNotebook((current) => ({ ...current, notes: current.notes.filter((item) => item.id !== previous) }));
  }, [shown?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (focusTitle && titleRef.current) { titleRef.current.focus(); setFocusTitle(false); }
  }, [focusTitle, shown?.id]);

  if (!hydrated) return <div className="loading-screen"><span className="brand-mark"><AureaLogo size={36} />Aurea</span><p>Opening your notebook…</p></div>;

  function updateNote(id: string, patch: Partial<Note>) {
    updateNotebook((current) => ({ ...current, notes: current.notes.map((note) => note.id === id ? { ...note, ...patch, updatedAt: new Date().toISOString() } : note) }));
  }

  function deleteNote(note: Note) {
    if ((note.title.trim() || notePlainText(note.body).trim()) && !confirm(`Delete “${noteTitle(note)}”?`)) return;
    updateNotebook((current) => ({ ...current, notes: current.notes.filter((item) => item.id !== note.id) }));
    setSelectedId(null);
    setMobileView("notes");
  }

  function chooseScope(next: Scope) {
    setScope(next);
    setSelectedId(null);
    setQuery("");
    setMobileView("notes");
  }

  function addFolder() {
    const name = folderDraft?.trim();
    setFolderDraft(null);
    if (!name) return;
    const folder = { id: crypto.randomUUID(), name, createdAt: new Date().toISOString() };
    updateNotebook((current) => ({ ...current, folders: [...current.folders, folder] }));
    chooseScope(folder.id);
  }

  function saveRename() {
    if (!renaming) return;
    const name = renaming.name.trim();
    if (name) updateNotebook((current) => ({ ...current, folders: current.folders.map((folder) => folder.id === renaming.id ? { ...folder, name } : folder) }));
    setRenaming(null);
  }

  function deleteFolder(id: string) {
    const count = notebook.notes.filter((note) => note.folderId === id).length;
    if (!confirm(`Delete the folder “${folderName(id)}”?${count ? ` Its ${count} ${count === 1 ? "note stays" : "notes stay"} in All notes.` : ""}`)) return;
    updateNotebook((current) => ({ folders: current.folders.filter((folder) => folder.id !== id), notes: current.notes.map((note) => note.folderId === id ? { ...note, folderId: undefined } : note) }));
    chooseScope("all");
    setMobileView("folders");
  }

  const scopeButton = (key: Scope, label: string, count: number, icon: React.ReactNode) => <button type="button" key={key} className={`nb-scope ${scope === key ? "active" : ""}`} aria-current={scope === key ? "true" : undefined} onClick={() => chooseScope(key)}>{icon}<span>{label}</span><small>{count}<span className="nb-chevron" aria-hidden="true"> ›</span></small></button>;

  return <div className={`notebook-layout show-${mobileView}`}>
    <section className="nb-folders" aria-label="Folders">
      <p className="mobile-brand"><AureaLogo size={24} />Aurea</p>
      <span className="eyebrow">NOTEBOOK</span>
      <h1>Notes</h1>
      {scopeButton("all", "All notes", notebook.notes.length, <AllIcon />)}
      {scopeButton("pinned", "Pinned", notebook.notes.filter((note) => note.pinned).length, <PinIcon />)}
      <span className="eyebrow nb-folders-label">FOLDERS</span>
      {notebook.folders.map((folder) => renaming?.id === folder.id
        ? <form key={folder.id} className="nb-folder-form" onSubmit={(event) => { event.preventDefault(); saveRename(); }}><FolderIcon /><input autoFocus value={renaming.name} onChange={(event) => setRenaming({ id: folder.id, name: event.target.value })} onBlur={saveRename} onKeyDown={(event) => { if (event.key === "Escape") setRenaming(null); }} aria-label="Folder name" /></form>
        : scopeButton(folder.id, folder.name, notebook.notes.filter((note) => note.folderId === folder.id).length, <FolderIcon />))}
      {folderDraft === null
        ? <button type="button" className="nb-scope nb-new-folder" onClick={() => setFolderDraft("")}><span aria-hidden="true" className="nb-plus">＋</span><span>New folder</span></button>
        : <form className="nb-folder-form" onSubmit={(event) => { event.preventDefault(); addFolder(); }}><FolderIcon /><input autoFocus value={folderDraft} onChange={(event) => setFolderDraft(event.target.value)} onBlur={addFolder} onKeyDown={(event) => { if (event.key === "Escape") setFolderDraft(null); }} placeholder="Folder name" aria-label="New folder name" /></form>}
    </section>

    <section className="nb-list" aria-label={`Notes in ${scopeName}`}>
      <button type="button" className="nb-back" onClick={() => setMobileView("folders")}>‹ Notes</button>
      <div className="nb-list-head">
        <h2>{scopeName}</h2>
        <div className="nb-list-actions">
          {scope !== "all" && scope !== "pinned" && <details className="nb-menu"><summary aria-label="Folder options">⋯</summary><div><button type="button" onClick={(event) => { (event.currentTarget.closest("details") as HTMLDetailsElement).open = false; setRenaming({ id: scope, name: folderName(scope) ?? "" }); setMobileView("folders"); }}>Rename folder</button><button type="button" className="danger" onClick={(event) => { (event.currentTarget.closest("details") as HTMLDetailsElement).open = false; deleteFolder(scope); }}>Delete folder</button></div></details>}
          <button type="button" className="nb-new-note" aria-label={`New note in ${scopeName}`} onClick={newNoteHere}>＋</button>
        </div>
      </div>
      <label className="nb-search"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></svg><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={scope === "all" ? "Search notes" : `Search ${scopeName}`} aria-label="Search notes" /></label>
      <div className="nb-notes">
        {list.map((note) => <button type="button" key={note.id} className={`nb-note ${shown?.id === note.id ? "active" : ""}`} onClick={() => { setSelectedId(note.id); setMobileView("note"); }}>
          <strong>{note.pinned && scope !== "pinned" ? <span className="nb-pin" aria-label="Pinned"><PinIcon /></span> : null}{noteTitle(note)}</strong>
          {notePreview(note) && <span>{notePreview(note)}</span>}
          <small>{listDate(note.updatedAt)}{scope === "all" && folderName(note.folderId) ? ` · ${folderName(note.folderId)}` : ""}</small>
        </button>)}
        {!list.length && <div className="nb-empty">{query ? <p>No notes match “{query}”.</p> : <><p>{scope === "pinned" ? "Pin a note to keep it here." : "No notes here yet."}</p><button type="button" className="text-button" onClick={newNoteHere}>＋ New note</button></>}</div>}
      </div>
    </section>

    <article className="nb-editor" aria-label="Note">
      {shown ? <>
        <button type="button" className="nb-back" onClick={() => { if (!shown.title.trim() && !notePlainText(shown.body).trim()) { updateNotebook((current) => ({ ...current, notes: current.notes.filter((item) => item.id !== shown.id) })); setSelectedId(null); } setMobileView("notes"); }}>‹ {scopeName}</button>
        <div className="nb-editor-meta">
          <span>{[folderName(shown.folderId), editedLabel(shown.updatedAt)].filter(Boolean).join(" · ")}</span>
          <div className="nb-editor-actions">
            <button type="button" aria-pressed={Boolean(shown.pinned)} onClick={() => updateNote(shown.id, { pinned: !shown.pinned || undefined })}>{shown.pinned ? "Unpin" : "Pin"}</button>
            <label className="nb-move"><span className="sr-only">Move to folder</span><select value={shown.folderId ?? ""} onChange={(event) => updateNote(shown.id, { folderId: event.target.value || undefined })}><option value="">No folder</option>{notebook.folders.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}</select></label>
            <button type="button" className="danger" onClick={() => deleteNote(shown)}>Delete</button>
          </div>
        </div>
        <label htmlFor="note-title" className="sr-only">Title</label>
        <input id="note-title" ref={titleRef} key={`title-${shown.id}`} className="nb-title" value={shown.title} onChange={(event) => updateNote(shown.id, { title: event.target.value })} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); (document.querySelector(".nb-editor .ProseMirror") as HTMLElement | null)?.focus(); } }} placeholder="Title" autoComplete="off" />
        <NoteEditor key={`body-${shown.id}`} content={shown.body} onChange={(html) => updateNote(shown.id, { body: html })} />
      </> : <div className="nb-editor-empty"><p>{notebook.notes.length ? "Pick a note, or start a new one." : "Your notebook is empty."}</p><button type="button" className="primary-button" onClick={newNoteHere}>＋ New note</button></div>}
    </article>
  </div>;
}
