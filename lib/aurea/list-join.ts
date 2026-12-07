import { Extension } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { canJoin } from "@tiptap/pm/transform";

const LISTS = new Set(["orderedList", "bulletList", "taskList"]);

/**
 * Where two lists of the same kind sit right next to each other. Pressing
 * Enter on an empty item splits a list in two; typing "1. " again then
 * starts a fresh list at 1. Joining them back keeps the numbering going.
 */
export function listJoinPositions(doc: Node) {
  const out: number[] = [];
  const walk = (parent: Node, start: number) => {
    let previous: Node | null = null;
    parent.forEach((child, offset) => {
      const pos = start + offset;
      if (previous && previous.type === child.type && LISTS.has(child.type.name)) out.push(pos);
      if (!child.isTextblock && !child.isLeaf) walk(child, pos + 1);
      previous = child;
    });
  };
  walk(doc, 0);
  return out;
}

export const JoinAdjacentLists = Extension.create({
  name: "joinAdjacentLists",
  addProseMirrorPlugins() {
    return [new Plugin({
      key: new PluginKey("joinAdjacentLists"),
      appendTransaction(transactions, _old, state) {
        if (!transactions.some((tr) => tr.docChanged)) return null;
        const positions = listJoinPositions(state.doc);
        if (!positions.length) return null;
        const tr = state.tr;
        // Back to front, so earlier positions stay put.
        for (const pos of positions.reverse()) if (canJoin(tr.doc, pos)) tr.join(pos);
        return tr.docChanged ? tr : null;
      },
    })];
  },
});
