import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const updater = new URL("../update.mjs", import.meta.url).href;
const start = "2027-01-12";
const notice = "Starting January 12, 2027, cache writes on all Gemini 4 models cost 1.25x the input rate.";
const modelPrices = {
  "gemini-4-carbon": { input: 4, output: 20, cache_read: 0.2 },
  "gemini-4-neon": { input: 3, output: 15, cache_read: 0.15 },
  "gemini-4-hydrogen": { input: 1.5, output: 7.5, cache_read: 0.075 },
  "gemini-helium": { input: 1.5, output: 7.5, cache_read: 0.075 },
  "gemini-3-pro": { input: 2, output: 12, cache_read: 0.2 },
};
const writes = { "gemini-4-carbon": 5, "gemini-4-neon": 3.75, "gemini-4-hydrogen": 1.875, "gemini-helium": 1.875 };
const row = (label, amount) => `<tr>\n<td>\n\n${label}\n\n</td>\n<td>\n\nNot available\n\n</td>\n<td>\n\n$${amount}\n\n</td>\n</tr>`;
function page({ announced, explicit }) {
  return (announced ? notice : "") + Object.entries(modelPrices).map(([id, cost]) => `\n## Model {#${id}}\n\nStandard\n<table>\n${row("Input price", cost.input)}\n${row("Output price", cost.output)}\n${row("Context caching price", cost.cache_read)}\n${explicit && id in writes ? row("Cache write price", writes[id]) : ""}\n</table>`).join("");
}

async function run({ date, corroborated, announced = true, explicit = false }) {
  const cwd = await mkdtemp(join(tmpdir(), "bair-google-"));
  try {
    await mkdir(join(cwd, "v1"));
    const models = Object.fromEntries(Object.entries(modelPrices).map(([id, cost]) => [id, { name: id, cost }]));
    const upstream = Object.fromEntries(Object.entries(models).map(([id, model]) => [id, {
      ...model, tool_call: true, modalities: { output: ["text"] },
      cost: { ...model.cost, ...(corroborated && id in writes ? { cache_write: writes[id] } : {}) },
    }]));
    await writeFile(join(cwd, "additions.json"), "{}");
    await writeFile(join(cwd, "v1/models.json"), JSON.stringify({ google: { name: "Google", models }, bair: { updated: "2026-12-26" } }));
    const responses = {
      "https://models.dev/api.json": JSON.stringify({ google: { name: "Google", models: upstream }, anthropic: { models: {} }, openai: { models: {} } }),
      "https://ai.google.dev/gemini-api/docs/pricing.md.txt": page({ announced, explicit }),
    };
    execFileSync(process.execPath, ["--input-type=module"], { cwd, stdio: "pipe", input: `
      const responses = ${JSON.stringify(responses)};
      const RealDate = Date, now = RealDate.parse(${JSON.stringify(date + "T05:17:00Z")});
      globalThis.Date = class extends RealDate {
        constructor(...args) { super(...(args.length ? args : [now])); }
        static now() { return now; }
      };
      globalThis.fetch = async url => new Response(responses[url] ?? "", { status: url in responses ? 200 : 503 });
      await import(${JSON.stringify(updater)});
    ` });
    return {
      models: JSON.parse(await readFile(join(cwd, "v1/models.json"), "utf8")).google.models,
      report: await readFile(join(cwd, "price-changes.md"), "utf8"),
    };
  } finally { await rm(cwd, { recursive: true, force: true }); }
}

test("announced write prices do not apply before the effective date, even if another source reports them early", async () => {
  const { models, report } = await run({ date: "2027-01-11", corroborated: true, explicit: true });
  for (const [id, cost] of Object.entries(modelPrices)) {
    assert.deepEqual(models[id].cost, cost);
    assert.equal(models[id].bair?.cost_history, undefined);
  }
  assert.equal(report, "");
});

test("effective write prices are published only after corroboration and retain previous prices", async () => {
  const { models, report } = await run({ date: start, corroborated: true });
  for (const [id, cache_write] of Object.entries(writes)) {
    assert.deepEqual(models[id].cost, { ...modelPrices[id], cache_write });
    assert.deepEqual(models[id].bair.cost_history, [{ until: start, cost: modelPrices[id] }]);
  }
  assert.deepEqual(models["gemini-3-pro"].cost, modelPrices["gemini-3-pro"]);
  assert.equal(report, "");
});

test("unconfirmed effective write prices are reported instead of published", async () => {
  const { models, report } = await run({ date: start, corroborated: false });
  for (const [id, cost] of Object.entries(modelPrices)) assert.deepEqual(models[id].cost, cost);
  for (const [id, value] of Object.entries(writes)) {
    assert.ok(report.includes(id));
    assert.ok(report.includes(`"cache_write":${value}`));
  }
});

test("explicit write price rows still work after the announcement is removed", async () => {
  const { models } = await run({ date: "2027-01-13", corroborated: true, announced: false, explicit: true });
  for (const [id, value] of Object.entries(writes)) assert.equal(models[id].cost.cache_write, value);
});
