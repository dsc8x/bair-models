# bair-models

Models and list prices of the models that Claude Code, Codex and Antigravity offer, and of older ones that past work has used. To read: [MODELS.md](MODELS.md). For Bair: [`v1/models.json`](v1/models.json), one model per line.

- The list: <https://models.bair.run/v1/models.json>
- The entries come from [models.dev](https://models.dev), with its field names (USD per million tokens) and only the fields Bair uses.
- At the top, `bair.updated` is the UTC day the models or prices last changed. `bair.checked` is the UTC day the daily check last finished with at least two readable sources. In a model, `bair` holds what models.dev doesn't have:
  - `offered: false`: no longer proposed for new choices
  - `cost.cache_write_1h`: price of the one-hour cache
  - `cost_history`: earlier prices with the last day they applied. `cache_write_1h` stands in their `cost`

An exact version such as `claude-haiku-4-5-20251001` has no entry of its own: leave out the date at the end and look for `claude-haiku-4-5`.

New models are added once a day. Prices come from six sources: the price pages of Anthropic, OpenAI and Google, [models.dev](https://models.dev), [LiteLLM](https://github.com/BerriAI/litellm) and [OpenRouter](https://openrouter.ai/models). Each of them may fail. A changed price goes in once two of them have it, the provider's own page first; otherwise it waits in an issue.

If you see a wrong entry, please report it at [models.dev](https://github.com/anomalyco/models.dev), so that everybody gets the correction.

## Test results

[Download the results](https://models.bair.run/v1/test-results.json). Run `node results.mjs` to refresh them. The file has three parts.

- `bair.updated` is the UTC day the rankings or their descriptions last changed. `bair.checked` is the last UTC day on which all four rankings could be read.
- `tests` describes four rankings. Bug Hunt Bench (`bug-hunt`) counts repairs. Arena measures work with tools (`agent`) and preferences between pages (`webdev` for all pages and `webdev-react` for React). Each entry gives its name, measure, unit, range, count, costs where available, snapshot date in `version`, source URL, author, licence and changes. `may_be_shown` says whether the result can be displayed.
- `results` is an array with one result per line. Use `test` to find its ranking in `tests`, and `provider` and `model` to find the model in `v1/models.json`. `effort` and `program` describe the run when known. `day` is the run date for Bug Hunt Bench and the publication date for Arena.

Higher `score` is better within each ranking. In Bug Hunt Bench it is the mean number of bugs repaired out of 105. `count` is the number of runs. `low` and `high` give the extremes for repeated runs. `cost` and `minutes` are means per run across both projects, at list prices in USD.

In Arena, `low` and `high` give the 95% confidence interval. `count` is sessions for Agent and votes for WebDev. Only Agent has a `cost`, the median in USD per task. Missing fields are left out. There is no combined score.

If a ranking cannot be read, loses a required field or returns less than half its previous results, it keeps its last snapshot. Other rankings still update. The command then exits with an error.

See [third-party notices](THIRD-PARTY-NOTICES) for sources and licences.
