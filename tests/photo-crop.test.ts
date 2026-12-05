import { describe, expect, it } from "vitest";
import { cropLayout, minZoom, parsePoint } from "@/lib/aurea/photo-crop";

describe("photo crop", () => {
  it("zooms out only until the whole photo fits", () => {
    // A tall 800×1000 poster in a square frame: whole photo at 0.8 of "fill".
    expect(minZoom(300, 300, 800, 1000)).toBeCloseTo(0.8);
    const layout = cropLayout(300, 300, 800, 1000, parsePoint(), 0.1);
    expect(layout.zoom).toBeCloseTo(0.8);
    expect(layout.height).toBeCloseTo(300);
    expect(layout.left).toBeCloseTo(30);
  });
  it("never leaves a gap when moved to an edge", () => {
    const layout = cropLayout(300, 300, 800, 1000, { x: 0.5, y: 0 }, 1);
    expect(layout.top).toBe(0);
    const bottom = cropLayout(300, 300, 800, 1000, { x: 0.5, y: 1 }, 1);
    expect(bottom.top + bottom.height).toBeCloseTo(300);
  });
  it("keeps the chosen point in the middle when there is room", () => {
    const layout = cropLayout(300, 300, 800, 1000, { x: 0.5, y: 0.3 }, 2);
    expect(layout.top + 0.3 * layout.height).toBeCloseTo(150);
  });
});
