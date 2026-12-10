"use client";

/** Soft pastels for projects: light enough to stay calm, strong enough to read as a dot or progress bar. */
export const PROJECT_COLORS = ["#B8A6E0", "#E9B9B0", "#E2CF9F", "#B7CDB1", "#B4C8DD", "#E8BFD3", "#EFC9A8", "#A9D3CE"];
const NAMES: Record<string, string> = { "#B8A6E0": "Lavender", "#E9B9B0": "Rose", "#E2CF9F": "Sand", "#B7CDB1": "Sage", "#B4C8DD": "Sky", "#E8BFD3": "Blush", "#EFC9A8": "Peach", "#A9D3CE": "Mint", "#E9D7AE": "Honey", "#D9CFEA": "Lilac", "#CFE0CC": "Sage", "#CADBE6": "Sky", "#EFCFC4": "Peach", "#E8D3DF": "Blush", "#D8D3C8": "Stone" };

/**
 * A row of suggested colors plus a last swatch that opens the full color picker.
 * Submits the chosen color under `name`.
 */
export function ColorSwatches({ name, value, onChange, colors = PROJECT_COLORS }: { name?: string; value: string; onChange: (color: string) => void; colors?: string[] }) {
  const current = value.toLowerCase();
  const isCustom = !colors.some((color) => color.toLowerCase() === current);
  return <div className="color-swatches" role="radiogroup" aria-label="Color">
    {colors.map((color) => {
      const selected = color.toLowerCase() === current;
      return <button type="button" key={color} role="radio" aria-checked={selected} aria-label={NAMES[color] ?? color} title={NAMES[color] ?? color} className={`color-swatch ${selected ? "selected" : ""}`} style={{ background: color }} onClick={() => onChange(color)} />;
    })}
    <label className={`color-swatch custom ${isCustom ? "selected" : ""}`} title="Pick any color" style={isCustom ? { background: value } : undefined}>
      <span className="sr-only">Pick any color</span>
      {!isCustom && <span aria-hidden="true" className="color-swatch-plus">＋</span>}
      <input type="color" value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
    {name && <input type="hidden" name={name} value={value} />}
  </div>;
}
