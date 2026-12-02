import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BADGES, renderBadge } from "./badges.js";
import { renderLanguagesCard } from "./cards.js";
import { fetchGithubData } from "./github.js";
import { parseOverrides, partitionProjects, renderReadme } from "./projects.js";

const ASSETS = "assets";
const BADGES_DIR = join(ASSETS, "badges");
const README = "README.md";
const OVERRIDES_FILE = join("data", "projects.json");

// The Action's own GITHUB_TOKEN: every query is public profile data, so no PAT to expire.
const token = process.env["GITHUB_TOKEN"];
if (!token) {
  console.error("GITHUB_TOKEN is not set");
  process.exit(1);
}

const now = new Date();
const data = await fetchGithubData(token, now);
mkdirSync(BADGES_DIR, { recursive: true });

writeFileSync(join(ASSETS, "languages.svg"), renderLanguagesCard(data.languages));
for (const badge of BADGES) {
  writeFileSync(join(BADGES_DIR, badge.file), renderBadge(badge));
}

const overrides = parseOverrides(JSON.parse(readFileSync(OVERRIDES_FILE, "utf8")));
const lists = partitionProjects(data.repos, overrides, now);
writeFileSync(README, renderReadme(readFileSync(README, "utf8"), lists));
console.log(`assets written; README: ${lists.current.length} current, ${lists.other.length} other`);
