import { cardFrame, escapeXml, FONT, palette } from "./theme.js";

const HALF_WIDTH = 375;
const HALF_HEIGHT = 195;
const PAD_X = 24;

function text(x: number, y: number, content: string, opts: { fill?: string; anchor?: "end" } = {}): string {
  const anchor = opts.anchor ? ` text-anchor="${opts.anchor}"` : "";
  return `  <text x="${x}" y="${y}"${anchor} fill="${opts.fill ?? palette.mutedForeground}" font-family="${FONT}" font-size="13">${escapeXml(content)}</text>`;
}

// ── Languages ───────────────────────────────────────────────────────────────

export interface LanguageSlice {
  readonly name: string;
  readonly color: string | null;
  readonly size: number;
}

const LANG_BAR_Y = 52;
const LANG_BAR_HEIGHT = 8;
const LANG_BAR_WIDTH = HALF_WIDTH - 2 * PAD_X;
const LANG_ROWS = 3;
const LANG_ROW_START_Y = 92;
const LANG_ROW_GAP = 32;
const LANG_COL_GAP = 18;
/** Two columns spanning the bar's width, so the right column's percentages end at the 24px inset. */
const LANG_COL_WIDTH = (LANG_BAR_WIDTH - LANG_COL_GAP) / 2;
const LANG_DOT_R = 5;
const LANG_NAME_OFFSET = 16;
const PERCENT = 100;

export function renderLanguagesCard(langs: readonly LanguageSlice[]): string {
  const total = langs.reduce((sum, l) => sum + l.size, 0) || 1;
  let x = PAD_X;
  const segments = langs.map((l) => {
    const w = (l.size / total) * LANG_BAR_WIDTH;
    const rect = `    <rect x="${x.toFixed(1)}" y="${LANG_BAR_Y}" width="${w.toFixed(1)}" height="${LANG_BAR_HEIGHT}" fill="${l.color ?? palette.accent}"/>`;
    x += w;
    return rect;
  });
  const bar = `  <clipPath id="lang-bar"><rect x="${PAD_X}" y="${LANG_BAR_Y}" width="${LANG_BAR_WIDTH}" height="${LANG_BAR_HEIGHT}" rx="${LANG_BAR_HEIGHT / 2}"/></clipPath>
  <rect x="${PAD_X}" y="${LANG_BAR_Y}" width="${LANG_BAR_WIDTH}" height="${LANG_BAR_HEIGHT}" rx="${LANG_BAR_HEIGHT / 2}" fill="${palette.surfaceRaised}"/>
  <g clip-path="url(#lang-bar)">
${segments.join("\n")}
  </g>`;
  const legend = langs.map((l, i) => {
    const colX = PAD_X + Math.floor(i / LANG_ROWS) * (LANG_COL_WIDTH + LANG_COL_GAP);
    const y = LANG_ROW_START_Y + (i % LANG_ROWS) * LANG_ROW_GAP;
    const pct = `${((l.size / total) * PERCENT).toFixed(1)}%`;
    return [
      `  <circle cx="${colX + LANG_DOT_R}" cy="${y - 4}" r="${LANG_DOT_R}" fill="${l.color ?? palette.accent}"/>`,
      text(colX + LANG_NAME_OFFSET, y, l.name, { fill: palette.foreground }),
      text(colX + LANG_COL_WIDTH, y, pct, { anchor: "end" }),
    ].join("\n");
  });
  return cardFrame(HALF_WIDTH, HALF_HEIGHT, "Top Languages", [bar, ...legend].join("\n"));
}
