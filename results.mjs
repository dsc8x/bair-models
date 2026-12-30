// node results.mjs updates each ranking independently.
// Its programs are called as in Bair: "Codex CLI" and "Codex Harness" are Codex.
import { readFile, writeFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";

const FILE = "v1/test-results.json", { bair, ...catalog } = JSON.parse(await readFile("v1/models.json"));
const offered = Object.entries(catalog).flatMap(([provider, { models }]) => Object.entries(models)
  .filter(([, entry]) => entry.bair?.offered !== false).map(([model, { name }]) => ({ provider, model, name })));
const arena = { author: "Arena", url: "https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset",
  licence: "CC BY 4.0", licence_url: "https://creativecommons.org/licenses/by/4.0/", range: "95% confidence interval",
  changes: "Selected models and columns. Mapped names to ids.", may_be_shown: true };
const web = { ...arena, unit: "rating", count: "votes" };
const tests = {
  "bug-hunt": { name: "Bug Hunt Bench", measures: "Hidden bugs repaired across two projects", unit: "bugs out of 105",
    range: "Lowest and highest run, when repeated", count: "runs", cost: "Mean list price in USD per run over both projects",
    minutes: "Mean elapsed minutes per run", author: "Pawel Huryn", url: "https://bughunt.productcompass.pm",
    licence: "MIT", licence_url: "https://github.com/phuryn/bug-hunt-bench#author-and-license",
    changes: "Selected models and columns. Matched ids and added ranges.", may_be_shown: true },
  agent: { ...arena, name: "Arena Agent", measures: "Performance in sessions with tools", unit: "score", count: "sessions", cost: "Median USD per task" },
  webdev: { ...web, name: "Arena WebDev", measures: "Which web page people prefer" },
  "webdev-react": { ...web, name: "Arena WebDev React", measures: "Which React page people prefer" },
};

async function get(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
  return response.text();
}
function required(value, field) {
  if (value == null || value === "") throw new Error(`Missing ${field}`);
  return value;
}

const programName = name => name.replace(/ (CLI|Harness)$/, "");

async function bugHunt() {
  const base = "https://raw.githubusercontent.com/phuryn/bug-hunt-bench/main/";
  const [{ meta, runs }, csv] = await Promise.all([get(base + "data/benchmark.json").then(JSON.parse), get(base + "results/runs.csv")]);
  // Some board names contain commas. The note after the model id can be empty.
  const [header, ...lines] = csv.trim().split(/\r?\n/);
  const columns = header.split(","), groups = new Map();
  for (const line of lines) {
    const cells = Array.from(line.matchAll(/(?:^|,)("(?:[^"]|"")*"|[^,]*)/g), m => m[1].replace(/^"|"$/g, ""));
    const row = Object.fromEntries(columns.map((key, i) => [key, cells[i]])), name = required(row.board_row, "board_row");
    groups.set(name, [...groups.get(name) ?? [], row]);
  }
  tests["bug-hunt"].version = "snapshot of " + required(meta.updated, "updated");
  return runs.flatMap(row => {
    if (row.superseded === undefined) throw new Error("Missing superseded");
    if (row.superseded !== null) return [];
    const group = required(groups.get(row.id), row.id), id = required(group[0].model_id, "model_id");
    const provider = required(row.vendor, "vendor").toLowerCase(), effort = required(row.effort, "effort");
    const model = provider === "google" && id.endsWith("-" + effort) ? id.slice(0, -effort.length - 1) : id;
    if (!offered.some(m => m.provider === provider && m.model === model)) return [];
    if (group.length !== row.n_runs) throw new Error(`Incomplete runs for ${row.id}`);
    const scores = group.map(r => Number(required(r.fixed_of_105, "fixed_of_105")));
    return [{ provider, model, effort, program: programName(required(row.harness, "harness")), score: row.fixed,
      ...(scores.length > 1 && { low: Math.min(...scores), high: Math.max(...scores) }),
      count: row.n_runs, cost: row.cost_usd, minutes: row.wall_min, day: row.date }];
  });
}

async function pages(config) {
  const page = offset => get(`https://datasets-server.huggingface.co/rows?dataset=lmarena-ai%2Fleaderboard-dataset&config=${config}&split=latest&offset=${offset}&length=100`).then(JSON.parse);
  const first = await page(0), total = required(first.num_rows_total, "num_rows_total");
  const rest = await Promise.all(Array.from({ length: Math.ceil(total / 100) - 1 }, (_, i) => page((i + 1) * 100)));
  return [first, ...rest].flatMap(p => p.rows.map(entry => entry.row));
}
async function ranking(source, category, agent = false) {
  const rows = await source;
  return rows.filter(r => required(r.category, "category") === category).flatMap(r => {
    const [name, settings] = required(r.model_name, "model_name").split(" (");
    const entry = offered.find(m => m.name === name);
    if (!entry) return [];
    const [effort, program] = settings?.replace(/\)$/, "").split(", ") ?? [];
    return [{ provider: entry.provider, model: entry.model, ...(effort && { effort: effort.toLowerCase() }), ...(program && { program: programName(program) }),
      ...agent ? { score: r.score, low: r.score_ci_lower, high: r.score_ci_upper, count: r.session_count, cost: r.cost_per_task_p50 }
        : { score: r.rating, low: r.rating_lower, high: r.rating_upper, count: r.vote_count }, day: r.leaderboard_publish_date }];
  });
}

const previous = JSON.parse(await readFile(FILE).catch(error => { if (error.code !== "ENOENT") throw error; return "{}"; }));
const webdev = pages("webdev");
const sources = { "bug-hunt": bugHunt(), agent: ranking(pages("agent"), "overall", true),
  webdev: ranking(webdev, "overall"), "webdev-react": ranking(webdev, "webdev-react") };
const results = (await Promise.all(Object.entries(sources).map(async ([test, source]) => {
  const last = previous.results?.filter(r => r.test === test) ?? [];
  try {
    const rows = await source;
    if (!rows.length || rows.length < last.length / 2) throw new Error(`Only ${rows.length} results`);
    for (const row of rows) {
      required(row.day, "day");
      // A source can know no cost or time for one model. A renamed column is undefined and still an error.
      for (const key of ["cost", "minutes"]) if (row[key] === null) delete row[key];
      for (const key of ["score", "low", "high", "count", "cost", "minutes"])
        if (key in row && !Number.isFinite(row[key])) throw new Error(`Missing or invalid ${key}`);
    }
    tests[test].version ??= "snapshot of " + rows[0].day;
    return rows.map(row => ({ test, ...row }));
  } catch (error) {
    console.error(`${test}: ${error.message}. Keeping ${last.length} previous results.`);
    process.exitCode = 1;
    tests[test] = previous.tests?.[test];
    return last;
  }
}))).flat();
const lines = results.map(row => JSON.stringify(row));
const unchanged = isDeepStrictEqual(tests, previous.tests) && isDeepStrictEqual(results, previous.results);
const today = new Date().toISOString().slice(0, 10), updated = unchanged ? previous.bair.updated : today;
// The last day on which all rankings could be read.
const checked = process.exitCode ? previous.bair?.checked : today;
await writeFile(FILE, `{\n "bair": ${JSON.stringify({ updated, checked })},\n "tests": ${JSON.stringify(tests, null, 2)},\n "results": [\n  ${lines.join(",\n  ")}\n ]\n}\n`);
