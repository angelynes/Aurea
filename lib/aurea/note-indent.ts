import { Extension } from "@tiptap/core";
import type { NodeType } from "@tiptap/pm/model";
import { liftListItem, sinkListItem, wrapInList } from "@tiptap/pm/schema-list";
import { Plugin, PluginKey, TextSelection, type Command, type EditorState } from "@tiptap/pm/state";

export const MAX_INDENT = 8;
const ITEMS = new Set(["listItem", "taskItem"]);
const INDENTED = ["paragraph", "heading"];
const LISTS = new Set(["bulletList", "orderedList", "taskList"]);

/** The list item the cursor is in, and whether the cursor is on its first line (the item's own text). */
function currentItem(state: EditorState) {
  const { $from } = state.selection;
  for (let depth = $from.depth - 1; depth > 0; depth--) {
    const node = $from.node(depth);
    if (ITEMS.has(node.type.name)) return { node, depth, ownLine: depth === $from.depth - 1 && $from.index(depth) === 0 };
  }
  return null;
}

function inside(state: EditorState, names: string[]) {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth--) if (names.includes($from.node(depth).type.name)) return true;
  return false;
}

/** Move the selected lines' indent up or down a step. */
function shiftIndent(step: 1 | -1): Command {
  return (state, dispatch) => {
    const { from, to } = state.selection;
    const tr = state.tr;
    let changed = false;
    state.doc.nodesBetween(from, to, (node, pos) => {
      if (!INDENTED.includes(node.type.name)) return true;
      const indent = Math.max(0, Math.min(MAX_INDENT, (node.attrs.indent ?? 0) + step));
      if (indent !== (node.attrs.indent ?? 0)) { tr.setNodeMarkup(pos, undefined, { ...node.attrs, indent }); changed = true; }
      return false;
    });
    if (changed && dispatch) dispatch(tr);
    return changed;
  };
}

/**
 * Tuck the block at `depth` (a line, or a whole list) into the last item of
 * the list just above it, so it sits under that item, with its bullet lined up.
 */
function tuckUnderListAbove(state: EditorState, depth: number, dispatch?: (tr: ReturnType<EditorState["tr"]["scrollIntoView"]>) => void) {
  const { $from } = state.selection;
  if (depth < 1) return false;
  const index = $from.index(depth - 1);
  if (index === 0) return false;
  const above = $from.node(depth - 1).child(index - 1);
  if (!LISTS.has(above.type.name)) return false;
  const block = $from.node(depth);
  const start = $from.before(depth);
  const target = start - 2; // inside the last item of the list above, at its end
  if (dispatch) {
    const tr = state.tr.delete(start, start + block.nodeSize).insert(target, block);
    tr.setSelection(TextSelection.create(tr.doc, Math.min(tr.doc.content.size, target + ($from.pos - start))));
    dispatch(tr.scrollIntoView());
  }
  return true;
}

/** Tab: a list item moves in a level (as many as you like); a line under a list joins it; any other line steps right. */
export const indentCommand: Command = (state, dispatch) => {
  if (inside(state, ["table", "codeBlock"])) return false;
  const item = currentItem(state);
  if (item?.ownLine) {
    if (sinkListItem(item.node.type)(state, dispatch)) return true;
    // First item of its list: move the whole list under the list above (bullets under "1. Watchlist").
    if (state.selection.$from.index(item.depth - 1) === 0) tuckUnderListAbove(state, item.depth - 1, dispatch);
    return true; // keep Tab in the note even when the item can't go further in
  }
  if (!item && tuckUnderListAbove(state, state.selection.$from.depth, dispatch)) return true;
  if (item) return true; // a line under an item's text is already tucked in
  shiftIndent(1)(state, dispatch);
  return true;
};

/** Shift-Tab: a list item moves out a level; any other line steps left. */
export const outdentCommand: Command = (state, dispatch) => {
  if (inside(state, ["table", "codeBlock"])) return false;
  const item = currentItem(state);
  if (item?.ownLine) {
    liftListItem(item.node.type)(state, dispatch);
    return true;
  }
  shiftIndent(-1)(state, dispatch);
  return true;
};

/**
 * On a line inside a list item (under its text), start a list there, so you
 * can put bullets under "1. Watchlist" instead of turning the whole numbered
 * list into bullets. Returns false where the usual toggle should run.
 */
export function nestListCommand(listType: NodeType): Command {
  return (state, dispatch) => {
    const item = currentItem(state);
    if (!item || item.ownLine) return false;
    if (state.selection.$from.parent.type.name !== "paragraph") return false;
    return wrapInList(listType)(state, dispatch);
  };
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    noteIndent: {
      indent: () => ReturnType;
      outdent: () => ReturnType;
      nestList: (listType: "bulletList" | "orderedList" | "taskList") => ReturnType;
    };
  }
}

export const NoteIndent = Extension.create({
  name: "noteIndent",
  priority: 1000,
  addGlobalAttributes() {
    return [{
      types: INDENTED,
      attributes: {
        indent: {
          default: 0,
          parseHTML: (element) => Math.min(MAX_INDENT, Number(element.getAttribute("data-indent")) || 0),
          renderHTML: (attributes) => attributes.indent ? { "data-indent": attributes.indent, style: `margin-left: ${attributes.indent * 1.75}em` } : {},
        },
      },
    }];
  },
  addCommands() {
    return {
      indent: () => ({ state, dispatch }) => indentCommand(state, dispatch),
      outdent: () => ({ state, dispatch }) => outdentCommand(state, dispatch),
      nestList: (listType) => ({ state, dispatch }) => nestListCommand(state.schema.nodes[listType])(state, dispatch),
    };
  },
  addProseMirrorPlugins() {
    return [new Plugin({
      key: new PluginKey("noteIndentInLists"),
      // Inside a list the bullet carries the indent, so a line's own indent is dropped.
      appendTransaction(transactions, _old, state) {
        if (!transactions.some((tr) => tr.docChanged)) return null;
        const tr = state.tr;
        state.doc.descendants((node, pos, parent) => {
          if (node.isTextblock && node.attrs.indent && parent && ITEMS.has(parent.type.name)) tr.setNodeMarkup(pos, undefined, { ...node.attrs, indent: 0 });
          return !node.isTextblock;
        });
        return tr.docChanged ? tr : null;
      },
    })];
  },
  addKeyboardShortcuts() {
    return {
      Tab: () => this.editor.commands.indent(),
      "Shift-Tab": () => this.editor.commands.outdent(),
    };
  },
});
