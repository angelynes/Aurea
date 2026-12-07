import { describe, expect, it } from "vitest";
import { getSchema } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { EditorState, TextSelection, type Command } from "@tiptap/pm/state";
import { NoteIndent, indentCommand, nestListCommand, outdentCommand } from "@/lib/aurea/note-indent";

const schema = getSchema([StarterKit, TaskList, TaskItem.configure({ nested: true }), NoteIndent]);
const p = (text?: string) => ({ type: "paragraph", content: text ? [{ type: "text", text }] : [] });
const li = (...content: object[]) => ({ type: "listItem", content });

function stateAt(json: object, find: (text: string) => boolean, offset = 0) {
  const doc = schema.nodeFromJSON(json);
  let at = -1;
  doc.descendants((node, pos) => { if (at < 0 && node.isTextblock && find(node.textContent)) at = pos + 1 + offset; });
  return EditorState.create({ doc, selection: TextSelection.create(doc, at) });
}
const run = (state: EditorState, command: Command) => { let next = state; command(state, (tr) => { next = state.apply(tr); }); return next; };

describe("bullets under a numbered item", () => {
  const doc = { type: "doc", content: [{ type: "orderedList", content: [li(p("Watchlist"), p()), li(p("Price Chart"))] }] };
  it("starts a bullet list under item 1 instead of turning the numbers into bullets", () => {
    const next = run(stateAt(doc, (text) => text === ""), nestListCommand(schema.nodes.bulletList));
    const first = next.doc.firstChild!;
    expect(first.type.name).toBe("orderedList");
    expect(first.childCount).toBe(2);
    expect(first.firstChild!.child(1).type.name).toBe("bulletList");
  });
  it("leaves the item's own line to the usual toggle", () => {
    expect(nestListCommand(schema.nodes.bulletList)(stateAt(doc, (text) => text === "Watchlist"))).toBe(false);
  });
});

describe("indent", () => {
  it("indents a list item more than one level", () => {
    const doc = { type: "doc", content: [{ type: "bulletList", content: [li(p("a")), li(p("b")), li(p("c"))] }] };
    let state = run(stateAt(doc, (text) => text === "b"), indentCommand);
    state = run(state.apply(state.tr.setSelection(TextSelection.create(state.doc, (() => { let at = 0; state.doc.descendants((n, pos) => { if (n.isTextblock && n.textContent === "c") at = pos + 1; }); return at; })()))), indentCommand);
    state = run(state, indentCommand);
    // c sits two levels deep, under b
    const b = state.doc.firstChild!.child(0).child(1).child(0);
    expect(b.firstChild!.textContent).toBe("b");
    expect(b.child(1).firstChild!.firstChild!.textContent).toBe("c");
  });
  it("steps a plain line right and back, several times", () => {
    let state = stateAt({ type: "doc", content: [p("Hello")] }, () => true);
    state = run(state, indentCommand); state = run(state, indentCommand); state = run(state, indentCommand);
    expect(state.doc.firstChild!.attrs.indent).toBe(3);
    state = run(state, outdentCommand);
    expect(state.doc.firstChild!.attrs.indent).toBe(2);
  });
});

describe("Tab under a list", () => {
  const ol = (...items: object[]) => ({ type: "orderedList", content: items });
  it("tucks a bullet list that sits between two numbered lists under the item above", () => {
    const doc = { type: "doc", content: [ol(li(p("Watchlist"))), { type: "bulletList", content: [li(p("All stocks"))] }, ol(li(p("Price Chart")))] };
    const next = run(stateAt(doc, (text) => text === "All stocks"), indentCommand);
    const watch = next.doc.firstChild!.firstChild!;
    expect(watch.child(1).type.name).toBe("bulletList");
    expect(watch.child(1).textContent).toBe("All stocks");
    expect(next.selection.$from.parent.textContent).toBe("All stocks");
  });
  it("tucks a plain line right after a list into its last item", () => {
    const doc = { type: "doc", content: [ol(li(p("Watchlist"))), p("note")] };
    const next = run(stateAt(doc, (text) => text === "note"), indentCommand);
    expect(next.doc.childCount).toBe(1);
    expect(next.doc.firstChild!.firstChild!.child(1).textContent).toBe("note");
  });
});
