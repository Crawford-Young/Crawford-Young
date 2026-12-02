import { describe, expect, it } from "vitest";
import { cardFrame, escapeXml, palette } from "../src/theme.js";

describe("escapeXml", () => {
  it("escapes XML special characters", () => {
    expect(escapeXml(`<a & "b">'`)).toBe("&lt;a &amp; &quot;b&quot;&gt;&apos;");
  });
});

describe("cardFrame", () => {
  it("wraps body in a card using the ui dark surface tokens", () => {
    const svg = cardFrame(450, 195, "Title <X>", "<g id=\"body\"/>");
    expect(svg).toContain(`width="450"`);
    expect(svg).toContain("Title &lt;X&gt;");
    expect(svg).toContain(`fill="${palette.surface}"`);
    expect(svg).toContain(`stroke="${palette.border}"`);
    expect(svg).toContain(`rx="8"`);
    expect(svg).toContain(`<g id="body"/>`);
    expect(svg).toMatchSnapshot();
  });
  it("uses the @crawfordyoung/ui dark token values", () => {
    expect(palette.surface).toBe("#18181b");
    expect(palette.surfaceRaised).toBe("#27272a");
    expect(palette.foreground).toBe("#fafafa");
    expect(palette.mutedForeground).toBe("#a1a1aa");
    expect(palette.accent).toBe("#10b981");
    expect(palette.accentSubtle).toBe("#022c22");
    expect(palette.accentActive).toBe("#6ee7b7");
  });
});
