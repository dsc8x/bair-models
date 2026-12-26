// Takes the entries of three providers from models.dev unchanged and adds a `bair` section per model.
//   node update.mjs                     new models go in; a changed price only gets reported
//   node update.mjs --accept <id> ...   takes over the changed price of these models and keeps the old one with its last day
import { readFile, writeFile, mkdir } from "node:fs/promises";

const SOURCE = "https://models.dev/api.json", FILE = "v1/models.json", REPORT = "price-changes.md";
const PROVIDERS = ["anthropic", "openai", "google"];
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
  const { models, ...about } = upstream[provider] ?? {};
  if (!models || !Object.keys(models).length) throw new Error(`models.dev has no models for ${provider}`);
  const before = published[provider]?.models ?? {}, extra = additions[provider] ?? {};
  // A model that models.dev drops stays here, because past work still has its costs.
  const ids = [...new Set([...Object.keys(before), ...Object.keys(models)])].sort();
  result[provider] = { ...about, models: {} };
  for (const id of ids) {
    if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(id)) throw new Error(`Unexpected model id: ${JSON.stringify(id)}`);
    const old = before[id], { bair, ...entry } = { ...(models[id] ?? old) };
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
    const own = { ...((entry.status === "deprecated" || extra.not_offered?.includes(id)) && { offered: false }),
      ...(cost && { cost }), ...(history.length && { cost_history: history }) };
    result[provider].models[id] = { ...entry, ...(Object.keys(own).length && { bair: own }) };
  }
}

await mkdir("v1", { recursive: true });
await writeFile(FILE, JSON.stringify(result, null, 1) + "\n");
await writeFile(REPORT, changes.length ? `models.dev has a new price for these models. Compare it with the provider's own page, then run \`node update.mjs --accept <id>\`.\n\n${
  changes.map(change => `**${change.id}** (${change.provider})\n- now: \`${JSON.stringify(change.old)}\`\n- new: \`${JSON.stringify(change.new)}\``).join("\n\n")}\n` : "");
console.log(`${Object.values(result).reduce((sum, { models }) => sum + Object.keys(models).length, 0)} models, ${changes.length} changed prices waiting`);
