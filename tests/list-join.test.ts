import { describe, expect, it } from "vitest";
import { getSchema } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { EditorState } from "@tiptap/pm/state";
import { JoinAdjacentLists, listJoinPositions } from "@/lib/aurea/list-join";

const schema = getSchema([StarterKit, JoinAdjacentLists]);
const item = (text: string) => ({ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
const ol = (...texts: string[]) => ({ type: "orderedList", content: texts.map(item) });

describe("joining split lists", () => {
  it("finds two numbered lists that touch", () => {
    const doc = schema.nodeFromJSON({ type: "doc", content: [ol("Watchlist"), ol("Price Chart", "Technical Snapshot")] });
    expect(listJoinPositions(doc)).toHaveLength(1);
  });
  it("leaves lists apart when something sits between them", () => {
    const doc = schema.nodeFromJSON({ type: "doc", content: [ol("A"), { type: "paragraph", content: [{ type: "text", text: "x" }] }, ol("B")] });
    expect(listJoinPositions(doc)).toEqual([]);
  });
  it("joins them after an edit so numbering continues", () => {
    const doc = schema.nodeFromJSON({ type: "doc", content: [ol("Watchlist"), ol("Price Chart", "Technical Snapshot")] });
    const plugins = JoinAdjacentLists.config.addProseMirrorPlugins!.call({} as never);
    const state = EditorState.create({ doc, plugins });
    const result = state.applyTransaction(state.tr.insertText("!", 3)).state;
    expect(result.doc.childCount).toBe(1);
    expect(result.doc.firstChild?.childCount).toBe(3);
  });
});
