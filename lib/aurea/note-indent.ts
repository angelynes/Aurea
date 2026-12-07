import { Extension } from "@tiptap/core";
import type { NodeType } from "@tiptap/pm/model";
import { liftListItem, sinkListItem, wrapInList } from "@tiptap/pm/schema-list";
import type { Command, EditorState } from "@tiptap/pm/state";

export const MAX_INDENT = 8;
const ITEMS = new Set(["listItem", "taskItem"]);
const INDENTED = ["paragraph", "heading"];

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

/** Tab: a list item moves in a level (as many as you like); any other line steps right. */
export const indentCommand: Command = (state, dispatch) => {
  if (inside(state, ["table", "codeBlock"])) return false;
  const item = currentItem(state);
  if (item?.ownLine) {
    sinkListItem(item.node.type)(state, dispatch);
    return true; // keep Tab in the note even when the item can't go further in
  }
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
  addKeyboardShortcuts() {
    return {
      Tab: () => this.editor.commands.indent(),
      "Shift-Tab": () => this.editor.commands.outdent(),
    };
  },
});
