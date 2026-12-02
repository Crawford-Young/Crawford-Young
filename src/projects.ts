import { EXCLUDED_LANGUAGES, LOGIN, type Repo } from "./github.js";

/** A repo pushed within this many days is "Currently Working On"; anything older is "Other Projects". */
export const ACTIVE_DAYS = 60;
/** Stack fallback when no override names one: this many top languages by bytes. */
const STACK_LANGUAGES = 3;
const DAY_MS = 86_400_000;
const NO_DESCRIPTION = "—";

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
  const description = override.description ?? nonEmpty(repo.description) ?? NO_DESCRIPTION;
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
    .sort((a, b) => b.pushedAt.localeCompare(a.pushedAt));
  for (const repo of sorted) {
    const row = toProjectRow(repo, overrides[repo.name]);
    (!repo.isArchived && repo.pushedAt >= cutoff ? current : other).push(row);
  }
  return { current, other };
}

/** Table cells can't hold pipes or line breaks. */
function cell(s: string): string {
  return s.replace(/\s*[\r\n]+\s*/g, " ").replace(/\|/g, "\\|");
}

export function renderProjectTable(rows: readonly ProjectRow[], empty: string): string {
  if (rows.length === 0) return `_${empty}_`;
  const lines = rows.map((r) => {
    const live = r.homepage ? ` · [live](${r.homepage})` : "";
    return `| [${cell(r.name)}](${r.url})${live} | ${cell(r.description)} | ${cell(r.stack.join(" · ")) || NO_DESCRIPTION} |`;
  });
  return ["| Project | What | Stack |", "|---|---|---|", ...lines].join("\n");
}

/** Replaces everything between `<!-- key -->` and `<!-- /key -->`; throws if either marker is missing. */
export function replaceBlock(readme: string, key: string, content: string): string {
  const open = `<!-- ${key} -->`;
  const close = `<!-- /${key} -->`;
  const start = readme.indexOf(open);
  const end = readme.indexOf(close);
  if (start === -1 || end === -1 || end < start) throw new Error(`README is missing the ${open} … ${close} markers`);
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
