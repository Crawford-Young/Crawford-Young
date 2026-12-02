import { describe, expect, it } from "vitest";
import { renderLanguagesCard } from "../src/cards.js";
import { palette } from "../src/theme.js";

describe("renderLanguagesCard", () => {
  it("shows language names and percentages", () => {
    const svg = renderLanguagesCard([
      { name: "TypeScript", color: "#3178c6", size: 7000 },
      { name: "Python", color: "#3572A5", size: 3000 },
    ]);
    expect(svg).toContain(">TypeScript<");
    expect(svg).toContain(">70.0%<");
    expect(svg).toContain(">30.0%<");
    expect(svg).toContain(`width="375"`);
    expect(svg).toMatchSnapshot();
  });
  it("right-aligns each column's percentages, the right column at the card's 24px inset", () => {
    const svg = renderLanguagesCard(
      ["A", "B", "C", "D", "E", "F"].map((name, i) => ({ name, color: "#123456", size: 60 - i * 10 })),
    );
    const pctX = [...svg.matchAll(/<text x="([\d.]+)" y="\d+" text-anchor="end"[^>]*>[\d.]+%</g)].map((m) =>
      Number(m[1]),
    );
    expect(pctX).toHaveLength(6);
    const [left, right] = [pctX.slice(0, 3), pctX.slice(3)];
    expect(new Set(left).size).toBe(1);
    expect(right).toEqual([375 - 24, 375 - 24, 375 - 24]);
    // The left column's percentages end before the right column's dots begin.
    const dotCx = [...svg.matchAll(/<circle cx="([\d.]+)"/g)].map((m) => Number(m[1]));
    expect(left[0]!).toBeLessThan(dotCx.at(-1)! - 5);
  });
  it("falls back to the accent colour for a language without one", () => {
    const svg = renderLanguagesCard([{ name: "Zig", color: null, size: 100 }]);
    expect(svg).toContain(`fill="${palette.accent}"`);
  });
  it("renders an empty list without NaN", () => {
    expect(renderLanguagesCard([])).not.toMatch(/NaN|Infinity|undefined/);
  });
});
