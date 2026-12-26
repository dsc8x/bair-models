// Takes the models that can work as agents from models.dev, with the fields Bair uses, and adds a `bair` section per model.
//   node update.mjs                     new models go in; a changed price only gets reported
//   node update.mjs --accept <id> ...   takes over the changed price of these models and keeps the old one with its last day
import { readFile, writeFile, mkdir } from "node:fs/promises";

const SOURCE = "https://models.dev/api.json", FILE = "v1/models.json", REPORT = "price-changes.md";
const PROVIDERS = ["anthropic", "openai", "google"], FIELDS = ["name", "release_date", "reasoning_options", "limit", "cost"];
const canWork = model => model.tool_call && model.modalities?.output?.includes("text");
const accepted = new Set(process.argv.includes("--accept") ? process.argv.slice(process.argv.indexOf("--accept") + 1) : []);

const same = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
const sorted = value => Array.isArray(value) ? value.map(sorted) : value && typeof value === "object"
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, sorted(value[key])])) : value;

function checkCost(id, value, path = "cost") {
  if (typeof value === "number") { if (!Number.isFinite(value) || value < 0 || value > 10_000) throw new Error(`${id}: ${path} is ${value}`); return; }
  if (Array.isArray(value)) { value.forEach((entry, index) => checkCost(id, entry, `${path}[${index}]`)); return; }
  if (value && typeof value === "object") for (const [key, entry] of Object.entries(value)) if (key !== "tier") checkCost(id, entry, `${path}.${key}`);
}

const round = number => Number(number.toFixed(6));
function longCache(cost, factor) {
  if (!factor || typeof cost?.input !== "number" || typeof cost.cache_write !== "number") return undefined;
  const tiers = cost.tiers?.map(({ input, tier }) => ({ cache_write_1h: round(input * factor), tier }));
  return { cache_write_1h: round(cost.input * factor), ...(tiers && { tiers }) };
}

const response = await fetch(SOURCE, { headers: { "user-agent": "bair-models" }, signal: AbortSignal.timeout(60_000) });
if (!response.ok) throw new Error(`${SOURCE}: ${response.status}`);
const upstream = await response.json();
const additions = JSON.parse(await readFile("additions.json", "utf8"));
const published = JSON.parse(await readFile(FILE, "utf8").catch(() => "{}"));
const today = new Date().toISOString().slice(0, 10), result = {}, changes = [];

for (const provider of PROVIDERS) {
  const models = Object.fromEntries(Object.entries(upstream[provider]?.models ?? {}).filter(([, model]) => canWork(model)));
  if (!Object.keys(models).length) throw new Error(`models.dev has no models for ${provider}`);
  const before = published[provider]?.models ?? {}, extra = additions[provider] ?? {};
  // A model that models.dev drops stays here, because past work still has its costs.
  const ids = [...new Set([...Object.keys(before), ...Object.keys(models)])].sort();
  result[provider] = { name: upstream[provider].name, models: {} };
  for (const id of ids) {
    if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(id)) throw new Error(`Unexpected model id: ${JSON.stringify(id)}`);
    const old = before[id], source = models[id] ?? old;
    const entry = Object.fromEntries(FIELDS.filter(field => source[field] !== undefined).map(field => [field, source[field]]));
    let history = old?.bair?.cost_history ?? [];
    if (old && models[id] && !same(old.cost ?? null, entry.cost ?? null)) {
      if (accepted.has(id)) history = [...history, { until: today, cost: old.cost ?? null }];
      else {
        changes.push({ provider, id, old: old.cost ?? null, new: entry.cost ?? null });
        if (old.cost) entry.cost = old.cost; else delete entry.cost;
      }
    }
    checkCost(id, entry.cost);
    const cost = longCache(entry.cost, extra.cache_write_1h_factor);
    const own = { ...((!models[id] || source.status === "deprecated" || extra.not_offered?.includes(id)) && { offered: false }),
      ...(cost && { cost }), ...(history.length && { cost_history: history }) };
    result[provider].models[id] = { ...entry, ...(Object.keys(own).length && { bair: own }) };
  }
}

await mkdir("v1", { recursive: true });
const line = ([id, model]) => `  ${JSON.stringify(id)}: ${JSON.stringify(model)}`;
await writeFile(FILE, `{\n${Object.entries(result).map(([id, { name, models }]) =>
  ` ${JSON.stringify(id)}: { "name": ${JSON.stringify(name)}, "models": {\n${Object.entries(models).map(line).join(",\n")}\n }}`).join(",\n")}\n}\n`);
const cell = value => value === undefined ? "–" : typeof value === "number" ? `$${value}` : String(value).replace(/[|\n]/g, " ");
const row = ([id, { name, release_date, limit, cost = {} }]) => `| ${[cell(name), `\`${id}\``, limit?.context?.toLocaleString("en-US") ?? "–", cell(cost.input), cell(cost.output), cell(cost.cache_read), cell(release_date)].join(" | ")} |`;
const newest = ([, a], [, b]) => (b.release_date ?? "").localeCompare(a.release_date ?? "");
await writeFile("MODELS.md", `# Models\n\nUSD per million tokens. Long prompts can cost more; the exact steps are in [v1/models.json](v1/models.json).\n${Object.values(result).map(({ name, models }) =>
  `\n## ${name}\n\n| Model | Id | Context | Input | Output | Cached input | Since |\n|---|---|--:|--:|--:|--:|---|\n${Object.entries(models).filter(([, model]) => model.bair?.offered !== false).sort(newest).map(row).join("\n")}\n`).join("")}`);
await writeFile(REPORT, changes.length ? `models.dev has a new price for these models. Compare it with the provider's own page, then run \`node update.mjs --accept <id>\`.\n\n${
  changes.map(change => `**${change.id}** (${change.provider})\n- now: \`${JSON.stringify(change.old)}\`\n- new: \`${JSON.stringify(change.new)}\``).join("\n\n")}\n` : "");
console.log(`${Object.values(result).reduce((sum, { models }) => sum + Object.keys(models).length, 0)} models, ${changes.length} changed prices waiting`);
