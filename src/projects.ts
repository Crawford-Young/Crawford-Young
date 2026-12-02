import { DAY_MS, EXCLUDED_LANGUAGES, LOGIN, type Repo } from "./github.js";

/** A repo pushed within this many days is "Currently Working On"; anything older is "Other Projects". */
export const ACTIVE_DAYS = 60;
/** Stack fallback when no override names one: this many top languages by bytes. */
const STACK_LANGUAGES = 3;
/** Shown in a cell GitHub and the overrides leave empty. */
const EMPTY_CELL = "—";
const HEX = 16;

/** Per-repo corrections, keyed by GitHub repo name. Every field is optional and wins over GitHub's own. */
export interface ProjectOverride {
  readonly name?: string;
  readonly description?: string;
  readonly homepage?: string;
  readonly stack?: readonly string[];
}

export type Overrides = Readonly<Record<string, ProjectOverride>>;

export interface ProjectRow {
  readonly name: string;
  readonly url: string;
  readonly homepage: string | null;
  readonly description: string;
  readonly stack: readonly string[];
}

export interface ProjectLists {
  readonly current: readonly ProjectRow[];
  readonly other: readonly ProjectRow[];
}

const STRING_FIELDS = ["name", "description", "homepage"] as const;

/** Validates `data/projects.json`; throws naming the first bad entry so a typo fails the Action loudly. */
export function parseOverrides(json: unknown): Overrides {
  if (typeof json !== "object" || json === null || Array.isArray(json)) {
    throw new Error("projects overrides: expected an object keyed by repo name");
  }
  for (const [repo, entry] of Object.entries(json)) {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
      throw new Error(`projects overrides: ${repo} must be an object`);
    }
    for (const [key, value] of Object.entries(entry as Record<string, unknown>)) {
      const ok =
        (STRING_FIELDS as readonly string[]).includes(key)
          ? typeof value === "string" && value.trim() !== ""
          : key === "stack" && Array.isArray(value) && value.every((v) => typeof v === "string" && v.trim() !== "");
      if (!ok) throw new Error(`projects overrides: ${repo}.${key} is not a non-empty string (or string[] for stack)`);
    }
  }
  return json as Overrides;
}

function nonEmpty(s: string | null | undefined): string | null {
  const t = s?.trim();
  return t ? t : null;
}

function topLanguages(repo: Repo): string[] {
  return [...repo.languages.edges]
    .filter((e) => !EXCLUDED_LANGUAGES.has(e.node.name))
    .sort((a, b) => b.size - a.size)
    .slice(0, STACK_LANGUAGES)
    .map((e) => e.node.name);
}

export function toProjectRow(repo: Repo, override: ProjectOverride = {}): ProjectRow {
  const description = override.description ?? nonEmpty(repo.description) ?? EMPTY_CELL;
  return {
    name: override.name ?? repo.name,
    url: repo.url,
    homepage: override.homepage ?? nonEmpty(repo.homepageUrl),
    description: repo.isArchived ? `${description} (archived)` : description,
    stack: override.stack ?? topLanguages(repo),
  };
}

/** Splits public repos into active (pushed within ACTIVE_DAYS, not archived) and the rest, most
 *  recently pushed first. The profile repo itself is in neither list. */
export function partitionProjects(repos: readonly Repo[], overrides: Overrides, now: Date): ProjectLists {
  const cutoff = new Date(now.getTime() - ACTIVE_DAYS * DAY_MS).toISOString();
  const current: ProjectRow[] = [];
  const other: ProjectRow[] = [];
  const sorted = [...repos]
    .filter((r) => r.name.toLowerCase() !== LOGIN.toLowerCase())
    .sort((a, b) => (b.pushedAt ?? "").localeCompare(a.pushedAt ?? ""));
  for (const repo of sorted) {
    const row = toProjectRow(repo, overrides[repo.name]);
    (!repo.isArchived && repo.pushedAt !== null && repo.pushedAt >= cutoff ? current : other).push(row);
  }
  return { current, other };
}

/** Table cells can't hold pipes or line breaks, and a raw `<` could open an HTML comment that
 *  hides the rest of the README (or forge a block marker). */
function cell(s: string): string {
  return s.replace(/\s*[\r\n]+\s*/g, " ").replace(/\|/g, "\\|").replace(/</g, "&lt;");
}

/** Link targets: percent-encode the characters that would end a markdown link early. */
function href(url: string): string {
  return url.replace(/[\s()<>]/g, (c) => `%${c.charCodeAt(0).toString(HEX).toUpperCase().padStart(2, "0")}`);
}

export function renderProjectTable(rows: readonly ProjectRow[], empty: string): string {
  if (rows.length === 0) return `_${empty}_`;
  const lines = rows.map((r) => {
    const live = r.homepage ? ` · [live](${href(r.homepage)})` : "";
    const name = cell(r.name).replace(/[[\]]/g, "\\$&");
    return `| [${name}](${href(r.url)})${live} | ${cell(r.description)} | ${cell(r.stack.join(" · ")) || EMPTY_CELL} |`;
  });
  return ["| Project | What | Stack |", "|---|---|---|", ...lines].join("\n");
}

/** Replaces everything between `<!-- key -->` and `<!-- /key -->`; throws if either marker is
 *  missing or the opener appears twice, so a stray copy can't leave a stale block behind. */
export function replaceBlock(readme: string, key: string, content: string): string {
  const open = `<!-- ${key} -->`;
  const close = `<!-- /${key} -->`;
  const start = readme.indexOf(open);
  const end = start === -1 ? -1 : readme.indexOf(close, start);
  if (start === -1 || end === -1) throw new Error(`README is missing the ${open} … ${close} markers`);
  if (readme.indexOf(open, start + open.length) !== -1) throw new Error(`README has more than one ${open} marker`);
  return `${readme.slice(0, start + open.length)}\n${content}\n${readme.slice(end)}`;
}

export function renderReadme(readme: string, lists: ProjectLists): string {
  const withCurrent = replaceBlock(
    readme,
    "projects:current",
    renderProjectTable(lists.current, `Nothing public pushed in the last ${ACTIVE_DAYS} days.`),
  );
  return replaceBlock(withCurrent, "projects:other", renderProjectTable(lists.other, "None yet."));
}
