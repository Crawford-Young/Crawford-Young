import type { LanguageSlice } from "./cards.js";

const API_URL = "https://api.github.com/graphql";
export const LOGIN = "Crawford-Young";
const TOP_LANGUAGES = 6;
const LANGUAGE_WINDOW_DAYS = 365;
export const DAY_MS = 86_400_000;

/** Markup, styling, notebooks and build/shell glue — they say little about what the code is written in. */
export const EXCLUDED_LANGUAGES: ReadonlySet<string> = new Set([
  "Jupyter Notebook",
  "HTML",
  "CSS",
  "SCSS",
  "Shell",
  "PowerShell",
  "Dockerfile",
  "Makefile",
  "Batchfile",
]);

export interface LanguageRepo {
  /** Null only for a repo GitHub has never recorded a push for. */
  readonly pushedAt: string | null;
  readonly languages: {
    readonly edges: ReadonlyArray<{
      readonly size: number;
      readonly node: { readonly name: string; readonly color: string | null };
    }>;
  };
}

/** One public, owned, non-fork repo: what the languages card and the project tables read. */
export interface Repo extends LanguageRepo {
  readonly name: string;
  readonly url: string;
  readonly homepageUrl: string | null;
  readonly description: string | null;
  readonly isArchived: boolean;
}

interface ProfileQuery {
  readonly user: { readonly repositories: { readonly nodes: readonly Repo[] } };
}

/** Public data only, so the Action's own GITHUB_TOKEN can read it. */
const PROFILE_QUERY = `query($login: String!) {
  user(login: $login) {
    repositories(ownerAffiliations: OWNER, privacy: PUBLIC, isFork: false, first: 100, orderBy: { field: PUSHED_AT, direction: DESC }) {
      nodes {
        name
        url
        homepageUrl
        description
        isArchived
        pushedAt
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges { size node { name color } }
        }
      }
    }
  }
}`;

async function gql<T>(token: string, query: string, variables: Record<string, unknown>): Promise<T> {
  const res = await fetch(API_URL, {
    method: "POST",
    headers: {
      Authorization: `bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`GitHub API ${res.status}: ${await res.text()}`);
  const json = (await res.json()) as {
    data?: T;
    errors?: ReadonlyArray<{ message: string }>;
  };
  if (json.errors?.length) throw new Error(`GraphQL: ${json.errors[0]!.message}`);
  if (!json.data) throw new Error("GraphQL: empty data");
  return json.data;
}

/** Top languages by bytes across repos pushed at or after `sinceIso`, minus the excluded set. */
export function summarizeLanguages(
  repos: readonly LanguageRepo[],
  sinceIso: string,
  top: number = TOP_LANGUAGES,
): LanguageSlice[] {
  const totals = new Map<string, { color: string | null; size: number }>();
  for (const repo of repos) {
    if (repo.pushedAt === null || repo.pushedAt < sinceIso) continue;
    for (const { size, node } of repo.languages.edges) {
      if (EXCLUDED_LANGUAGES.has(node.name)) continue;
      const prev = totals.get(node.name);
      totals.set(node.name, { color: node.color, size: (prev?.size ?? 0) + size });
    }
  }
  return [...totals.entries()]
    .map(([name, v]) => ({ name, color: v.color, size: v.size }))
    .sort((a, b) => b.size - a.size)
    .slice(0, top);
}

export interface GithubData {
  readonly repos: readonly Repo[];
  readonly languages: readonly LanguageSlice[];
}

export async function fetchGithubData(token: string, now: Date = new Date()): Promise<GithubData> {
  const repos = (await gql<ProfileQuery>(token, PROFILE_QUERY, { login: LOGIN })).user.repositories.nodes;
  const since = new Date(now.getTime() - LANGUAGE_WINDOW_DAYS * DAY_MS).toISOString();
  return { repos, languages: summarizeLanguages(repos, since) };
}
