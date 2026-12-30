// Collects the models of Claude Code, Codex and Antigravity and their prices from six public sources. Each of them may fail.
//   node update.mjs                     new models go in; a changed price goes in once two sources have it, else it gets reported
//   node update.mjs --accept <id> ...   takes over the reported price of these models
import { readFile, writeFile, mkdir } from "node:fs/promises";

const FILE = "v1/models.json", REPORT = "price-changes.md";
const URLS = {
  "models.dev": "https://models.dev/api.json",
  LiteLLM: "https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json",
  OpenRouter: "https://openrouter.ai/api/v1/models",
  Anthropic: "https://platform.claude.com/docs/en/about-claude/pricing.md",
  OpenAI: "https://developers.openai.com/api/docs/pricing.md",
  Google: "https://ai.google.dev/gemini-api/docs/pricing.md.txt",
};
const OWN_PAGE = { anthropic: "Anthropic", openai: "OpenAI", google: "Google" }, PROVIDERS = Object.keys(OWN_PAGE), FIELDS = ["name", "release_date", "reasoning_options", "limit", "cost"];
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

/** An earlier price keeps its one-hour cache, because later the price it was computed from is gone. */
function withLongCache(cost, longer) {
  if (!longer) return cost;
  const tiers = cost.tiers?.map((tier, index) => ({ ...tier, ...longer.tiers?.[index] }));
  return { ...cost, cache_write_1h: longer.cache_write_1h, ...(tiers && { tiers }) };
}

// Every source becomes a function (provider, id) => price, in USD per million tokens: { input, output, cache_read, cache_write, tiers: [{ size, ... }] }.
const PARTS = ["input", "output", "cache_read", "cache_write"];
const price = (parts, tiers) => ({ ...Object.fromEntries(PARTS.map((part, index) => [part, parts[index] ?? null])), ...(tiers && { tiers: tiers.map(([size, ...more]) => ({ size, ...price(more) })) }) });
const ofModelsDev = cost => cost && price(PARTS.map(part => cost[part]), (cost.tiers ?? []).map(tier => [tier.tier?.size, ...PARTS.map(part => tier[part])]));
const perMillion = value => value === undefined || value === null ? null : round(Number(value) * 1e6);
const dollars = cell => /^\$([\d.]+)/.exec(cell)?.[1] === undefined ? null : Number(/^\$([\d.]+)/.exec(cell)[1]);
/** The first table after a text, as rows of cells. */
const table = (page, after) => { const lines = page.slice(page.indexOf(after)).split("\n"), first = lines.findIndex(line => line.startsWith("|"));
  const rest = lines.slice(first), end = rest.findIndex(line => !line.startsWith("|")); return rest.slice(2, end < 0 ? undefined : end).map(line => line.split("|").slice(1, -1).map(cell => cell.trim())); };

const READ = {
  "models.dev": text => { const all = JSON.parse(text); return { all, price: (provider, id) => ofModelsDev(all[provider]?.models?.[id]?.cost) }; },
  LiteLLM: text => { const all = JSON.parse(text), KEYS = ["input_cost_per_token", "output_cost_per_token", "cache_read_input_token_cost", "cache_creation_input_token_cost"];
    return { price: (provider, id) => { const row = all[provider === "google" ? `gemini/${id}` : id]; if (row?.litellm_provider !== (provider === "google" ? "gemini" : provider)) return undefined;
      const sizes = Object.keys(row).flatMap(key => /^input_cost_per_token_above_(\d+)k_tokens$/.exec(key)?.[1] ?? []);
      return price(KEYS.map(key => perMillion(row[key])), sizes.map(size => [size * 1000, ...KEYS.map(key => perMillion(row[`${key}_above_${size}k_tokens`]))])); } }; },
  // It has no steps for long prompts.
  OpenRouter: text => { const all = new Map(JSON.parse(text).data.map(model => [model.id, model]));
    return { all, price: (provider, id) => { const row = all.get(`${provider}/${id.replace(/-(\d+)-(\d+)$/, "-$1.$2")}`)?.pricing;
      return row && price([row.prompt, row.completion, row.input_cache_read, row.input_cache_write].map(perMillion)); } }; },
  Anthropic: page => { const rows = new Map();
    for (const [name, input, write, , read, output] of table(page, "## Model pricing")) {
      const model = name.replace(/\s*\(.*$/, ""), size = /over ([\d,]+) tokens/.exec(name)?.[1], parts = [input, output, read, write].map(dollars);
      if (!size) rows.set(model, price(parts, [])); else rows.get(model)?.tiers.push({ size: Number(size.replaceAll(",", "")), ...price(parts) });
    }
    return { size: rows.size, price: (provider, id) => provider === "anthropic" ? rows.get(id.replace(/-\d{8}$/, "").replace(/^claude-(\w)(\w*)-(\d+)(?:-(\d+))?$/, (_, first, rest, major, minor) => `Claude ${first.toUpperCase()}${rest} ${major}${minor ? `.${minor}` : ""}`)) : undefined }; },
  OpenAI: page => { const long = Number(/<(\d+)K context length/.exec(page)?.[1] ?? 0) * 1000;
    const rows = new Map(table(page, "### Standard pricing data").map(([name, input, output, read, write, , input2, output2, read2, write2]) =>
      [name.replace(/\s*\(.*$/, ""), price([input, output, read, write].map(dollars), dollars(input2) === null || !long ? [] : [[long, ...[input2, output2, read2, write2].map(dollars)]])]));
    return { size: rows.size, price: (provider, id) => provider === "openai" ? rows.get(id) : undefined }; },
  // One section per model, and in it a table of its own per service level: the first is the normal one. Steps for long prompts stand in words there and aren't read.
  Google: page => {
    // Google announces the Gemini 4 write rate outside the model tables, with a future start date.
    const writeNotice = /Starting ([A-Za-z]+ \d{1,2}, \d{4}),\s*cache writes on all Gemini 4 models cost ([\d.]+)x/i.exec(page);
    const writeStart = writeNotice && Date.parse(writeNotice[1] + " UTC");
    const writeFactor = writeNotice && Number(writeNotice[2]);
    const rows = new Map(page.split(/^## /m).flatMap(section => {
      const id = /^[^\n]*\{#([a-z0-9.-]+)\}/.exec(section)?.[1], cells = (/<table>.*?<\/table>/s.exec(section)?.[0] ?? "").split("<tr>").map(row => row.replace(/<[^>]*>/g, "\n").split(/\n{2,}/).map(cell => cell.trim()).filter(Boolean));
      const paid = name => dollars(cells.find(row => row[0]?.startsWith(name))?.[2] ?? "");
      const input = paid("Input price");
      if (!id || input === null) return [];
      let write = paid("Cache write price") ?? paid("Context cache write price");
      // Helium belongs to Gemini 4 despite its unversioned endpoint ID.
      if ((id.startsWith("gemini-4-") || id === "gemini-helium") && Number.isFinite(writeStart) && Number.isFinite(writeFactor)) {
        // Future prices are not current prices, even if another source lists them early.
        write = Date.now() < writeStart ? null : write ?? round(input * writeFactor);
      }
      return [[id, price([input, paid("Output price"), paid("Context caching price"), write])]];
    }));
    return { size: rows.size, price: (provider, id) => provider === "google" ? rows.get(id) : undefined };
  },
};
const sources = Object.fromEntries((await Promise.all(Object.entries(URLS).map(async ([name, url]) => {
  try {
    const response = await fetch(url, { headers: { "user-agent": "bair-models" }, signal: AbortSignal.timeout(60_000) });
    if (!response.ok) throw new Error(`status ${response.status}`);
    const source = READ[name](await response.text());
    if (source.size === 0) throw new Error("no prices found on the page");
    return [[name, source]];
  } catch (error) { console.log(`::warning::${name} can't be read: ${error.message}`); return []; }
}))).flat());
if (Object.keys(sources).length < 2) throw new Error("Fewer than two sources can be read");

const agree = (a, b) => same(PARTS.map(part => a[part]), PARTS.map(part => b[part])) && (!a.tiers || !b.tiers || same(a.tiers, b.tiers));
const toCost = ({ tiers, ...parts }) => ({ ...known(parts), ...(tiers?.length && { tiers: tiers.map(({ size, ...more }) => ({ ...known(more), tier: { type: "context", size } })) }) });
const known = parts => Object.fromEntries(Object.entries(parts).filter(([, value]) => value !== null));
/** The provider's own page counts most, but a new price needs a second source too. */
function decide(provider, id, now) {
  const found = Object.fromEntries(Object.entries(sources).flatMap(([name, source]) => { const value = source.price(provider, id); return value ? [[name, value]] : []; }));
  const own = found[OWN_PAGE[provider]], votes = value => Object.values(found).filter(other => agree(value, other)).length;
  if (now && (own ? agree(own, now) : votes(now) >= 2 || !Object.keys(found).length)) return { found };
  const best = own ?? Object.values(found).filter(value => value.tiers).sort((a, b) => votes(b) - votes(a))[0];
  if (!best || now && agree(best, now)) return { found };
  return { found, best, sure: votes(best) >= 2 };
}
/** Stands in for models.dev when that can't be read: the models of the last 30 days. */
const fromOpenRouter = provider => Object.fromEntries([...sources.OpenRouter?.all.values() ?? []].filter(row => row.id.startsWith(`${provider}/`) && !row.id.includes(":") && Date.now() / 1000 - row.created < 30 * 86_400 && row.supported_parameters?.includes("tools") && row.architecture?.output_modalities?.every(kind => kind === "text"))
  .map(row => [row.id.slice(provider.length + 1).replace(/^(claude-.*)\.(\d+)$/, "$1-$2"), { name: row.name.replace(/^[^:]*: /, ""), release_date: new Date(row.created * 1000).toISOString().slice(0, 10),
    limit: { context: row.context_length, ...(row.top_provider?.max_completion_tokens && { output: row.top_provider.max_completion_tokens }) } }]));

const additions = JSON.parse(await readFile("additions.json", "utf8"));
const published = JSON.parse(await readFile(FILE, "utf8").catch(() => "{}"));
const today = new Date().toISOString().slice(0, 10), result = {}, changes = [];

for (const provider of PROVIDERS) {
  const extra = additions[provider] ?? {}, out = (extra.leave_out ?? []).map(pattern => new RegExp(pattern)), left = id => out.some(pattern => pattern.test(id));
  const upstream = sources["models.dev"]?.all[provider], before = published[provider]?.models ?? {};
  const models = Object.fromEntries(Object.entries(upstream ? upstream.models : fromOpenRouter(provider)).filter(([id, model]) => (!upstream || canWork(model)) && !left(id)));
  // A model that the sources drop stays here, because past work still has its costs.
  const ids = [...new Set([...Object.keys(before), ...Object.keys(models)])].filter(id => !left(id)).sort();
  result[provider] = { name: upstream?.name ?? published[provider]?.name ?? OWN_PAGE[provider], models: {} };
  for (const id of ids) {
    if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(id)) throw new Error(`Unexpected model id: ${JSON.stringify(id)}`);
    const old = before[id], source = upstream && models[id] || old || models[id];
    const entry = Object.fromEntries(FIELDS.filter(field => field !== "cost" && source[field] !== undefined).map(field => [field, source[field]]));
    let history = old?.bair?.cost_history ?? [], cost = old?.cost;
    const { found, best, sure } = decide(provider, id, ofModelsDev(old?.cost));
    // The first price of a new model needs no second source: without one, its work would have no cost at all.
    if (best && (sure || !old?.cost || accepted.has(id))) {
      const listed = models[id]?.cost;
      cost = listed && agree(best, ofModelsDev(listed)) ? listed : toCost(best);
      if (old?.cost) { history = [...history, { until: today, cost: withLongCache(old.cost, old.bair?.cost) }]; console.log(`${id}: new price`); }
    } else if (best) changes.push({ provider, id, now: old.cost, found });
    checkCost(id, cost);
    if (cost) entry.cost = cost;
    const longer = longCache(cost, extra.cache_write_1h_factor);
    const own = { ...((source.status === "deprecated" || extra.not_offered?.includes(id) || upstream && !models[id]) && { offered: false }),
      ...(longer && { cost: longer }), ...(history.length && { cost_history: history }) };
    result[provider].models[id] = { ...entry, ...(Object.keys(own).length && { bair: own }) };
  }
}

await mkdir("v1", { recursive: true });
// `updated` is the day of the last change, so that a copy can tell which of two lists is newer. `checked` is the day of the last run that could read enough sources.
const { bair, ...earlier } = published, updated = bair && same(earlier, result) ? bair.updated : today;
const line = ([id, model]) => `  ${JSON.stringify(id)}: ${JSON.stringify(model)}`;
await writeFile(FILE, `{\n "bair": { "updated": "${updated}", "checked": "${today}" },\n${Object.entries(result).map(([id, { name, models }]) =>
  ` ${JSON.stringify(id)}: { "name": ${JSON.stringify(name)}, "models": {\n${Object.entries(models).map(line).join(",\n")}\n }}`).join(",\n")}\n}\n`);
const cell = value => value === undefined ? "–" : typeof value === "number" ? `$${value}` : String(value).replace(/[|\n]/g, " ");
const row = ([id, { name, release_date, limit, cost = {} }]) => `| ${[cell(name), `\`${id}\``, limit?.context?.toLocaleString("en-US") ?? "–", cell(cost.input), cell(cost.output), cell(cost.cache_read), cell(release_date)].join(" | ")} |`;
const newest = ([, a], [, b]) => (b.release_date ?? "").localeCompare(a.release_date ?? "");
await writeFile("MODELS.md", `# Models\n\nLast checked on ${today}, last changed on ${updated}.\n\nUSD per million tokens. Long prompts can cost more; the exact steps are in [v1/models.json](v1/models.json).\n${Object.values(result).map(({ name, models }) =>
  `\n## ${name}\n\n| Model | Id | Context | Input | Output | Cached input | Since |\n|---|---|--:|--:|--:|--:|---|\n${Object.entries(models).filter(([, model]) => model.bair?.offered !== false).sort(newest).map(row).join("\n")}\n`).join("")}`);
await writeFile(REPORT, changes.length ? `The sources don't agree on the price of these models yet. Compare it with the provider's own page, then run \`node update.mjs --accept <id>\`.\n\n${
  changes.map(({ provider, id, now, found }) => `**${id}** (${provider})\n- published: \`${JSON.stringify(now)}\`${Object.entries(found).map(([name, value]) => `\n- ${name}: \`${JSON.stringify(toCost(value))}\``).join("")}`).join("\n\n")}\n` : "");
console.log(`${Object.values(result).reduce((sum, { models }) => sum + Object.keys(models).length, 0)} models, ${changes.length} prices waiting; read: ${Object.keys(sources).join(", ")}`);
