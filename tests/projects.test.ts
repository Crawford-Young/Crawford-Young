import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Repo } from "../src/github.js";
import {
  parseOverrides,
  partitionProjects,
  renderProjectTable,
  renderReadme,
  replaceBlock,
  toProjectRow,
} from "../src/projects.js";

const NOW = new Date("2026-12-02T12:00:00Z");

function repo(name: string, pushedAt: string | null, extra: Partial<Repo> = {}): Repo {
  return {
    name,
    url: `https://github.com/Crawford-Young/${name}`,
    homepageUrl: null,
    description: null,
    isArchived: false,
    pushedAt,
    languages: { edges: [] },
    ...extra,
  };
}

function langs(...pairs: ReadonlyArray<readonly [string, number]>): Repo["languages"] {
  return { edges: pairs.map(([name, size]) => ({ size, node: { name, color: null } })) };
}

describe("toProjectRow", () => {
  it("falls back to GitHub's description, homepage and top three code languages", () => {
    const row = toProjectRow(
      repo("tool", "2026-12-01T00:00:00Z", {
        description: "  A tool  ",
        homepageUrl: "https://tool.example",
        languages: langs(["CSS", 9000], ["Go", 10], ["TypeScript", 500], ["Rust", 300], ["Python", 200]),
      }),
    );
    expect(row).toEqual({
      name: "tool",
      url: "https://github.com/Crawford-Young/tool",
      homepage: "https://tool.example",
      description: "A tool",
      stack: ["TypeScript", "Rust", "Python"],
    });
  });
  it("lets every override field win over GitHub's", () => {
    const row = toProjectRow(
      repo("scheduling-advisor", "2026-12-01T00:00:00Z", {
        description: "old text",
        homepageUrl: "https://old.example",
        languages: langs(["TypeScript", 1]),
      }),
      { name: "Cybond", description: "New", homepage: "https://new.example", stack: ["Next.js"] },
    );
    expect(row).toMatchObject({ name: "Cybond", description: "New", homepage: "https://new.example", stack: ["Next.js"] });
  });
  it("treats a blank GitHub homepage as none and a missing description as a dash", () => {
    const row = toProjectRow(repo("bare", "2026-12-01T00:00:00Z", { homepageUrl: "" }));
    expect(row.homepage).toBeNull();
    expect(row.description).toBe("—");
  });
  it("marks archived repos", () => {
    expect(toProjectRow(repo("old", "2020-01-01T00:00:00Z", { isArchived: true }), { description: "Thing" }).description).toBe(
      "Thing (archived)",
    );
  });
});

describe("partitionProjects", () => {
  const repos = [
    repo("stale", "2026-09-01T00:00:00Z"),
    repo("recent", "2026-11-30T00:00:00Z"),
    repo("Crawford-Young", "2026-12-02T00:00:00Z"),
    repo("newest", "2026-12-02T01:00:00Z"),
    repo("archived-but-fresh", "2026-12-01T00:00:00Z", { isArchived: true }),
    repo("older-stale", "2025-01-01T00:00:00Z"),
    repo("edge", "2026-10-03T12:00:00Z"),
    repo("never-pushed", null),
  ];
  const { current, other } = partitionProjects(repos, {}, NOW);

  it("lists repos pushed in the last 60 days, most recent first, excluding archived ones", () => {
    expect(current.map((r) => r.name)).toEqual(["newest", "recent", "edge"]);
  });
  it("puts everything older or archived under other projects, most recent first", () => {
    expect(other.map((r) => r.name)).toEqual(["archived-but-fresh", "stale", "older-stale", "never-pushed"]);
  });
  it("never lists the profile repo", () => {
    expect([...current, ...other].map((r) => r.name)).not.toContain("Crawford-Young");
  });
  it("does not depend on input order", () => {
    const again = partitionProjects([...repos].reverse(), {}, NOW);
    expect(again.current.map((r) => r.name)).toEqual(current.map((r) => r.name));
    expect(again.other.map((r) => r.name)).toEqual(other.map((r) => r.name));
  });
});

describe("renderProjectTable", () => {
  it("renders name, repo link, live link, description and stack", () => {
    const md = renderProjectTable(
      [
        { name: "A", url: "https://github.com/x/a", homepage: "https://a.dev", description: "Does a", stack: ["Rust", "Tauri"] },
        { name: "B", url: "https://github.com/x/b", homepage: null, description: "Does b", stack: [] },
      ],
      "none",
    );
    expect(md.split("\n")).toEqual([
      "| Project | What | Stack |",
      "|---|---|---|",
      "| [A](https://github.com/x/a) · [live](https://a.dev) | Does a | Rust · Tauri |",
      "| [B](https://github.com/x/b) | Does b | — |",
    ]);
  });
  it("escapes pipes and flattens line breaks so a description can't break the table", () => {
    const md = renderProjectTable(
      [{ name: "A", url: "u", homepage: null, description: "x | y\nz", stack: ["C"] }],
      "none",
    );
    expect(md).toContain("| x \\| y z |");
  });
  it("keeps link syntax intact for odd names and URLs", () => {
    const md = renderProjectTable(
      [{ name: "a [b]", url: "https://x/a b", homepage: "https://h/(c)", description: "d", stack: ["s"] }],
      "none",
    );
    expect(md).toContain("| [a \\[b\\]](https://x/a%20b) · [live](https://h/%28c%29) |");
  });
  it("renders the empty message when there are no rows", () => {
    expect(renderProjectTable([], "Nothing here.")).toBe("_Nothing here._");
  });
});

describe("replaceBlock", () => {
  it("replaces only the content between the markers, idempotently", () => {
    const doc = "top\n<!-- k -->\nold\n<!-- /k -->\nbottom";
    const once = replaceBlock(doc, "k", "new");
    expect(once).toBe("top\n<!-- k -->\nnew\n<!-- /k -->\nbottom");
    expect(replaceBlock(once, "k", "new")).toBe(once);
  });
  it("throws when a marker is missing", () => {
    expect(() => replaceBlock("<!-- k -->", "k", "x")).toThrow(/markers/);
  });
  it("throws when the opener appears twice instead of leaving a stale second block", () => {
    expect(() => replaceBlock("<!-- k -->\na\n<!-- /k -->\n<!-- k -->\nb\n<!-- /k -->", "k", "x")).toThrow(
      /more than one/,
    );
  });
  it("ignores a closer that sits before the opener", () => {
    expect(replaceBlock("<!-- /k -->\n<!-- k -->\nold\n<!-- /k -->", "k", "new")).toBe(
      "<!-- /k -->\n<!-- k -->\nnew\n<!-- /k -->",
    );
  });
  it("stays stable when generated content tries to carry a marker", () => {
    const content = renderProjectTable(
      [{ name: "x", url: "u", homepage: null, description: "a <!-- /k --> b", stack: [] }],
      "none",
    );
    const once = replaceBlock("<!-- k -->\n<!-- /k -->", "k", content);
    expect(replaceBlock(once, "k", content)).toBe(once);
    expect(once).not.toContain("a <!--");
  });
});

describe("parseOverrides", () => {
  it("accepts the repo's overrides file", () => {
    const overrides = parseOverrides(JSON.parse(readFileSync("data/projects.json", "utf8")));
    expect(overrides["scheduling-advisor"]?.name).toBe("Cybond");
  });
  it.each([
    ["an array", []],
    ["a non-object entry", { a: "x" }],
    ["an empty description", { a: { description: " " } }],
    ["a non-string stack item", { a: { stack: [1] } }],
    ["an unknown field", { a: { colour: "red" } }],
  ])("rejects %s", (_label, json) => {
    expect(() => parseOverrides(json)).toThrow(/projects overrides/);
  });
});

describe("first generated content (fixture: tests/fixtures/repos.json)", () => {
  const fixture = JSON.parse(readFileSync("tests/fixtures/repos.json", "utf8")) as { repos: Repo[] };
  const overrides = parseOverrides(JSON.parse(readFileSync("data/projects.json", "utf8")));
  const lists = partitionProjects(fixture.repos, overrides, NOW);
  const readme = renderReadme(readFileSync("README.md", "utf8"), lists);
  const current = readme.slice(readme.indexOf("<!-- projects:current -->"), readme.indexOf("<!-- /projects:current -->"));

  it("shows Cybond as active with its live link, never archived", () => {
    expect(current).toContain(
      "[Cybond](https://github.com/Crawford-Young/scheduling-advisor) · [live](https://cybond.crawfordyoung.dev)",
    );
    expect(readme).not.toMatch(/Cybond.*archived/);
  });
  it("lists edge-deck", () => {
    expect(current).toContain("[edge-deck](https://github.com/Crawford-Young/edge-deck)");
  });
  it("describes strate as watching agents, not steering them", () => {
    const strate = current.split("\n").find((l) => l.startsWith("| [strate]"));
    expect(strate).toMatch(/watching/);
    expect(strate).not.toMatch(/steer/i);
  });
  it("leaves the profile repo out", () => {
    expect(readme).not.toContain("](https://github.com/Crawford-Young/Crawford-Young)");
  });
});
