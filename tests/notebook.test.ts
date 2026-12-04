import { describe, expect, it } from "vitest";
import { noteBodyHtml, notePlainText, notePreview, noteTitle } from "@/lib/aurea/notebook";
import type { Note } from "@/lib/aurea/types";

const note = (title: string, body: string): Note => ({ id: "n", title, body, createdAt: "2026-12-04T00:00:00Z", updatedAt: "2026-12-04T00:00:00Z" });

describe("notebook text", () => {
  it("turns old plain-text notes into paragraphs", () => {
    expect(noteBodyHtml("Line one\nline two\n\nNext <b>")).toBe("<p>Line one<br>line two</p><p>Next &lt;b&gt;</p>");
    expect(noteBodyHtml("<p>Already HTML</p>")).toBe("<p>Already HTML</p>");
  });
  it("reads formatted notes as plain lines for previews and search", () => {
    const html = "<h2>Questions</h2><ul data-type=\"taskList\"><li data-checked=\"false\"><label><input type=\"checkbox\"></label><div><p>Window functions &amp; joins</p></div></li></ul><table><tbody><tr><th><p>Role</p></th><th><p>Pay</p></th></tr></tbody></table>";
    expect(notePlainText(html)).toBe("Questions\nWindow functions & joins\nRole\nPay");
  });
  it("uses the first line as a title when there is none", () => {
    expect(noteTitle(note("", "<p>Gift ideas</p><p>Scarf</p>"))).toBe("Gift ideas");
    expect(notePreview(note("", "<p>Gift ideas</p><p>Scarf</p>"))).toBe("Scarf");
    expect(notePreview(note("Gifts", "<p>Scarf</p><p>Mug class</p>"))).toBe("Scarf · Mug class");
  });
});
