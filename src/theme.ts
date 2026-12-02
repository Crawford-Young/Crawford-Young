/** @crawfordyoung/ui dark tokens (component-library src/styles/tokens.css, `.dark`). */
export const palette = {
  surface: "#18181b",
  surfaceRaised: "#27272a",
  border: "#27272a",
  foreground: "#fafafa",
  mutedForeground: "#a1a1aa",
  accent: "#10b981",
  accentHover: "#34d399",
  accentActive: "#6ee7b7",
  accentSubtle: "#022c22",
} as const;

export const FONT = `-apple-system, 'Segoe UI', system-ui, sans-serif`;

const CARD_RADIUS = 8;

export function escapeXml(s: string): string {
  const map: Record<string, string> = {
    "<": "&lt;",
    ">": "&gt;",
    "&": "&amp;",
    '"': "&quot;",
    "'": "&apos;",
  };
  return s.replace(/[<>&"']/g, (c) => map[c] ?? c);
}

export function cardFrame(width: number, height: number, title: string, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" fill="none" role="img" aria-label="${escapeXml(title)}">
  <rect width="${width - 1}" height="${height - 1}" x="0.5" y="0.5" rx="${CARD_RADIUS}" fill="${palette.surface}" stroke="${palette.border}"/>
  <text x="24" y="33" fill="${palette.foreground}" font-family="${FONT}" font-size="16" font-weight="600">${escapeXml(title)}</text>
${body}
</svg>`;
}
