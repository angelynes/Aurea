"use client";

import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { Details, DetailsContent, DetailsSummary } from "@tiptap/extension-details";
import { Placeholder } from "@tiptap/extensions";
import { noteBodyHtml } from "@/lib/aurea/notebook";
import { JoinAdjacentLists } from "@/lib/aurea/list-join";
import { NoteIndent } from "@/lib/aurea/note-indent";

type Props = { content: string; onChange: (html: string) => void };

/**
 * The note's writing area: headings, bullet and numbered lists, checklists,
 * tables and toggles (a line that folds its content away). Markdown shortcuts
 * work too: "# " heading, "- " bullets, "1. " numbers, "[] " checklist.
 */
export function NoteEditor({ content, onChange }: Props) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: { openOnClick: true, autolink: true } }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      Details.configure({ persist: true, HTMLAttributes: { class: "note-toggle" } }),
      DetailsSummary,
      DetailsContent,
      JoinAdjacentLists,
      NoteIndent,
      Placeholder.configure({
        includeChildren: true,
        // The long writing hint only goes on top-level lines; an empty table cell,
        // list item or toggle body stays blank instead of overflowing.
        placeholder: ({ editor: current, node, pos }) => {
          if (node.type.name === "detailsSummary") return "Toggle title";
          if (node.type.name === "heading") return "Heading";
          return current.state.doc.resolve(pos).depth === 0 ? "Start writing…  Try # heading, - bullets, [] checklist" : "";
        },
      }),
    ],
    content: noteBodyHtml(content),
    editorProps: { attributes: { class: "nb-body", "aria-label": "Note" } },
    onUpdate: ({ editor: current }) => onChange(current.isEmpty ? "" : current.getHTML()),
  });

  const active = useEditorState({
    editor,
    selector: ({ editor: current }) => current ? {
      h1: current.isActive("heading", { level: 1 }),
      h2: current.isActive("heading", { level: 2 }),
      h3: current.isActive("heading", { level: 3 }),
      bullet: current.isActive("bulletList"),
      ordered: current.isActive("orderedList"),
      task: current.isActive("taskList"),
      toggle: current.isActive("details"),
      table: current.isActive("table"),
      bold: current.isActive("bold"),
      italic: current.isActive("italic"),
    } : null,
  });

  if (!editor) return <div className="nb-body" />;
  const chain = () => editor.chain().focus();
  const tool = (label: string, on: boolean | undefined, run: () => void, title: string) => <button type="button" className={on ? "active" : ""} aria-pressed={Boolean(on)} title={title} aria-label={title} onMouseDown={(event) => event.preventDefault()} onClick={run}>{label}</button>;

  return <div className="note-editor">
    <div className="note-toolbar" role="toolbar" aria-label="Formatting">
      {tool("H1", active?.h1, () => chain().toggleHeading({ level: 1 }).run(), "Big heading")}
      {tool("H2", active?.h2, () => chain().toggleHeading({ level: 2 }).run(), "Heading")}
      {tool("H3", active?.h3, () => chain().toggleHeading({ level: 3 }).run(), "Small heading")}
      <span className="note-toolbar-gap" aria-hidden="true" />
      {tool("B", active?.bold, () => chain().toggleBold().run(), "Bold")}
      {tool("I", active?.italic, () => chain().toggleItalic().run(), "Italic")}
      <span className="note-toolbar-gap" aria-hidden="true" />
      {tool("•", active?.bullet, () => { if (!editor.commands.nestList("bulletList")) chain().toggleBulletList().run(); }, "Bullet list")}
      {tool("1.", active?.ordered, () => { if (!editor.commands.nestList("orderedList")) chain().toggleOrderedList().run(); }, "Numbered list")}
      {tool("☐", active?.task, () => { if (!editor.commands.nestList("taskList")) chain().toggleTaskList().run(); }, "Checklist")}
      {tool("⇤", false, () => chain().outdent().run(), "Outdent (Shift-Tab)")}
      {tool("⇥", false, () => chain().indent().run(), "Indent (Tab)")}
      {tool("▸", active?.toggle, () => active?.toggle ? chain().unsetDetails().run() : chain().setDetails().run(), "Toggle (fold-open section)")}
      {tool("▦", active?.table, () => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(), "Table")}
    </div>
    {active?.table && <div className="note-table-tools" role="toolbar" aria-label="Table">
      <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => chain().addRowAfter().run()}>＋ Row</button>
      <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => chain().addColumnAfter().run()}>＋ Column</button>
      <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => chain().deleteRow().run()}>− Row</button>
      <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => chain().deleteColumn().run()}>− Column</button>
      <button type="button" className="danger" onMouseDown={(event) => event.preventDefault()} onClick={() => chain().deleteTable().run()}>Delete table</button>
    </div>}
    <EditorContent editor={editor} />
  </div>;
}
